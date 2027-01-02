import type { Readable, Writable } from "node:stream";
import {
  decodeFrame,
  encodeFrame,
  FrameDecoder,
  FrameError,
  type EventFrame,
  type RequestFrame,
  type ResponseFrame,
  type RuntimeFrame,
} from "./jsonl.ts";
import {
  SeenRequestIds,
  assertEventShape,
  lookupMethod,
  missingParams,
  runtimeError,
  type RuntimeErrorBody,
} from "./methods.ts";

export interface RuntimeHandlers {
  bind(params: Record<string, unknown>): Promise<unknown> | unknown;
  start(
    params: Record<string, unknown>,
    signal: AbortSignal,
    host: RuntimeHost,
  ): Promise<unknown> | unknown;
  cancel(params: Record<string, unknown>): Promise<unknown> | unknown;
  invoke?(params: Record<string, unknown>): Promise<unknown> | unknown;
}

interface PendingRequest {
  resolve: (frame: ResponseFrame) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * CLI-side stdio adapter.
 *
 * The reader loop never awaits a handler, so a long model stream cannot block
 * cancellation or gateway responses. Scheduler requests use `s-` IDs and CLI
 * requests use `c-` IDs; the spaces are validated in both directions.
 */
export class RuntimeHost {
  private input: Readable;
  private output: Writable;
  private handlers: RuntimeHandlers;
  private pending = new Set<Promise<unknown>>();
  private waiters = new Map<string, PendingRequest>();
  private schedulerSeq = 0;
  private cliSeq = 0;
  private controller: AbortController | undefined;
  private session: Record<string, unknown> | undefined;
  private seen = new SeenRequestIds();
  private pingSeq = 0;
  private highestGeneration = 0;

  constructor(input: Readable, output: Writable, handlers: RuntimeHandlers) {
    this.input = input;
    this.output = output;
    this.handlers = handlers;
  }

  get abortSignal(): AbortSignal | undefined {
    return this.controller?.signal;
  }

  get boundSession(): Record<string, unknown> | undefined {
    return this.session;
  }

  async run(): Promise<void> {
    // Chunked decoding with a hard line limit (audit D7): readline would
    // buffer an unterminated frame without bound.
    const decoder = new FrameDecoder();
    let disconnect = false;
    try {
      for await (const chunk of this.input) {
        let lines: string[];
        try {
          lines = decoder.push(chunk as Uint8Array);
        } catch (error) {
          if (error instanceof FrameError && error.code === "frame_too_large") {
            // 断开并报协议错误: the oversized line is dropped and the
            // connection is torn down instead of buffering without bound.
            this.log("frame exceeded the line limit; disconnecting");
            disconnect = true;
            break;
          }
          throw error; // invalid UTF-8 stays fatal
        }
        for (const line of lines) {
          let frame: RuntimeFrame;
          try {
            frame = decodeFrame(line);
          } catch (error) {
            if (error instanceof FrameError && error.code === "frame_too_large") {
              this.log("frame exceeded the line limit; disconnecting");
              disconnect = true;
              break;
            }
            this.log("discarded malformed frame");
            continue;
          }
          if (frame.type === "request") {
            this.dispatch(frame);
          } else if (frame.type === "response") {
            this.resolve(frame);
          }
        }
        if (disconnect) break;
      }
    } finally {
      if (disconnect) this.input.destroy();
      // EOF cancels the active Run (audit D8): the scheduler must observe a
      // cancelled/aborted settlement instead of a run that keeps going with
      // nobody listening, and unconfirmed CLI requests stay unconfirmed.
      this.controller?.abort();
      await Promise.allSettled(this.pending);
      for (const waiter of this.waiters.values()) {
        clearTimeout(waiter.timer);
        waiter.reject(new Error("runtime host closed before response"));
      }
      this.waiters.clear();
    }
  }

  /** CLI -> Scheduler request, e.g. gateway.invoke during a model stream. */
  request(method: string, params: Record<string, unknown>): Promise<ResponseFrame> {
    const id = `c-${++this.cliSeq}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters.delete(id);
        reject(new Error(`timeout waiting for ${method}`));
      }, 10_000);
      this.waiters.set(id, { resolve, reject, timer });
      this.write({ v: 1, type: "request", id, method, params });
    });
  }

  /** Scheduler -> CLI event projection. local_seq is host-local and not a DB seq. */
  emit(
    kind: string,
    payload: Record<string, unknown>,
    runId: string,
    attempt = 1,
    runtimeGeneration = 1,
  ): void {
    assertEventShape(kind, payload);
    const frame: EventFrame = {
      v: 1,
      type: "event",
      run_id: runId,
      attempt,
      runtime_generation: runtimeGeneration,
      local_seq: ++this.schedulerSeq,
      kind,
      payload,
    };
    try {
      this.write(frame);
    } catch (error) {
      // A huge model payload must not turn a successful Run into a
      // handler_error (audit D8): degrade the event instead of failing it.
      if (error instanceof FrameError && error.code === "frame_too_large"
          && typeof payload.text === "string") {
        try {
          this.write({ ...frame, payload: { ...payload, text: payload.text.slice(0, 4096) } });
          return;
        } catch {
          /* fall through to the diagnostic below */
        }
      }
      this.log(`event ${kind} could not be delivered: ${
        error instanceof Error ? error.message : String(error)
      }`);
    }
  }

  private dispatch(frame: RequestFrame): void {
    if (!/^s-[0-9]+$/.test(frame.id)) {
      this.writeError(
        frame.id,
        runtimeError("invalid_id_space", "scheduler request must use an s-<n> id"),
      );
      return;
    }
    if (this.seen.has(frame.id)) {
      this.writeError(
        frame.id,
        runtimeError("duplicate_request", `request id already used: ${frame.id}`, {
          request_id: frame.id,
        }),
      );
      return;
    }
    const spec = lookupMethod(frame.method);
    if (!spec) {
      this.writeError(frame.id, runtimeError("unknown_method", `unknown method: ${frame.method}`));
      return;
    }
    const missing = missingParams(spec, frame.params);
    if (missing.length > 0) {
      this.writeError(
        frame.id,
        runtimeError("invalid_params", `missing required params for ${frame.method}`, { missing }),
      );
      return;
    }
    if (frame.method === "run.start") {
      const generation = frame.params.runtime_generation;
      if (typeof generation === "number" && generation < this.highestGeneration) {
        this.writeError(
          frame.id,
          runtimeError("stale_generation", "runtime_generation is behind the highest seen generation", {
            requested: generation,
            highest: this.highestGeneration,
          }),
        );
        return;
      }
    }
    if (frame.method === "run.start" && this.activeRun()) {
      this.writeError(
        frame.id,
        runtimeError("run_busy", "a run is already active in this runtime", { active: true }),
      );
      return;
    }
    this.seen.add(frame.id);
    const task = (async () => {
      try {
        let result: unknown;
        if (frame.method === "runtime.bind") {
          this.session = { ...frame.params };
          result = await this.handlers.bind(frame.params);
        } else if (frame.method === "runtime.ping") {
          this.pingSeq += 1;
          result = { pong: true, ping_seq: this.pingSeq, bound: Boolean(this.session) };
        } else if (frame.method === "run.start") {
          const generation = frame.params.runtime_generation;
          if (typeof generation === "number" && generation > this.highestGeneration) {
            this.highestGeneration = generation;
          }
          const controller = new AbortController();
          this.controller = controller;
          try {
            result = await this.handlers.start(frame.params, controller.signal, this);
          } finally {
            if (this.controller === controller) this.controller = undefined;
          }
        } else if (frame.method === "run.cancel") {
          const hadActiveRun = Boolean(this.activeRun());
          this.controller?.abort();
          result = { ...(await this.handlers.cancel(frame.params)), hadActiveRun };
        } else if (frame.method === "gateway.invoke") {
          result = this.handlers.invoke
            ? await this.handlers.invoke(frame.params)
            : { error: "gateway_not_available" };
        } else {
          throw new Error(`unreachable method: ${frame.method}`);
        }
        this.writeResponse(frame.id, true, result);
      } catch (error) {
        this.writeError(
          frame.id,
          runtimeError("handler_error", error instanceof Error ? error.message : String(error)),
        );
      }
    })();
    this.pending.add(task);
    void task.finally(() => this.pending.delete(task));
  }

  private activeRun(): AbortController | undefined {
    return this.controller && !this.controller.signal.aborted ? this.controller : undefined;
  }

  private resolve(frame: ResponseFrame): void {
    if (!/^c-[0-9]+$/.test(frame.id)) {
      this.log("discarded response with invalid id space");
      return;
    }
    const waiter = this.waiters.get(frame.id);
    if (!waiter) {
      this.log("discarded response with no matching request");
      return;
    }
    this.waiters.delete(frame.id);
    clearTimeout(waiter.timer);
    waiter.resolve(frame);
  }

  private writeResponse(id: string, ok: boolean, result?: unknown): void {
    const frame: ResponseFrame = { v: 1, type: "response", id, ok, result };
    this.write(frame);
  }

  private writeError(id: string, error: RuntimeErrorBody): void {
    const frame: ResponseFrame = { v: 1, type: "response", id, ok: false, error };
    this.write(frame);
  }

  private write(frame: RuntimeFrame): void {
    const line = `${encodeFrame(frame)}\n`;
    // Backpressure (audit D7): when the pipe is full, stop reading until the
    // consumer drains, instead of letting writes queue without bound.
    if (this.output.write(line)) return;
    this.input.pause();
    this.output.once("drain", () => this.input.resume());
  }

  private log(message: string): void {
    process.stderr.write(`[runtime-host] ${message}\n`);
  }
}
