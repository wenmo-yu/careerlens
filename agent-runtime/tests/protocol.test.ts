import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import test from "node:test";
import {
  decodeFrame,
  FrameDecoder,
  FrameError,
  MAX_FRAME_BYTES,
  encodeFrame,
  type RequestFrame,
  type ResponseFrame,
  type RuntimeFrame,
} from "../src/protocol/jsonl.ts";
import { RuntimeHost } from "../src/protocol/runtime-host.ts";

function waitFor(predicate: () => boolean, timeoutMs = 5_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (predicate()) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - started > timeoutMs) {
        clearInterval(timer);
        reject(new Error("condition timed out"));
      }
    }, 5);
  });
}

function collectFrames(output: PassThrough): RuntimeFrame[] {
  const frames: RuntimeFrame[] = [];
  let buffer = "";
  output.on("data", (chunk: Buffer) => {
    buffer += chunk.toString("utf8");
    let index = buffer.indexOf("\n");
    while (index >= 0) {
      const line = buffer.slice(0, index);
      buffer = buffer.slice(index + 1);
      frames.push(decodeFrame(line));
      index = buffer.indexOf("\n");
    }
  });
  return frames;
}

function send(input: PassThrough, frame: RuntimeFrame): void {
  input.write(`${encodeFrame(frame)}\n`);
}

test("v1 frame codec rejects CRLF, invalid JSON and oversized frames", () => {
  assert.throws(() => decodeFrame('{"v":1,"type":"event"}\r'), FrameError);
  assert.throws(() => decodeFrame("not json"), FrameError);
  assert.throws(() => decodeFrame(`{"v":1,"type":"request","id":"s-1","method":"m","params":{},"pad":"${"x".repeat(MAX_FRAME_BYTES)}"}`), FrameError);
  const frame: RequestFrame = {
    v: 1,
    type: "request",
    id: "s-1",
    method: "runtime.bind",
    params: { session_id: "s1" },
  };
  assert.deepEqual(decodeFrame(encodeFrame(frame)), frame);
});

test("streaming decoder buffers half lines and rejects invalid UTF-8", () => {
  const decoder = new FrameDecoder();
  const first = '{"v":1,"type":"request","id":"s-1","method":"runtime.bind","params":{';
  const second = '"session_id":"s1"}}\n';
  assert.deepEqual(decoder.push(Buffer.from(first)), []);
  const lines = decoder.push(Buffer.from(second));
  assert.equal(lines.length, 1);
  assert.equal((decodeFrame(lines[0] as string) as RequestFrame).method, "runtime.bind");
  assert.throws(() => decoder.push(Buffer.from([0xff, 0xfe])), /fatal|encoded|UTF-8|invalid/i);
});

test("reader handles cancel while start handler is still awaiting", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const frames = collectFrames(output);
  let release: (() => void) | undefined;
  let observedAbort = false;
  const host = new RuntimeHost(input, output, {
    bind: (params) => ({ bound: params.session_id }),
    async start(_params, signal) {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      observedAbort = signal.aborted;
      return { started: true };
    },
    cancel: () => {
      release?.();
      return { cancelled: true };
    },
  });
  const running = host.run();
  send(input, { v: 1, type: "request", id: "s-1", method: "runtime.bind", params: { session_id: "s1" } });
  send(input, { v: 1, type: "request", id: "s-2", method: "run.start", params: { run_id: "r1" } });
  send(input, { v: 1, type: "request", id: "s-3", method: "run.cancel", params: { run_id: "r1" } });
  await waitFor(() => frames.length >= 3);
  const ids = frames.map((frame) => (frame as ResponseFrame).id);
  assert.deepEqual(ids, ["s-1", "s-3", "s-2"]);
  assert.equal(observedAbort, true);
  input.end();
  await running;
});

test("CLI-originated gateway.invoke is paired by c- namespace", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const frames = collectFrames(output);
  const host = new RuntimeHost(input, output, {
    bind: () => ({ bound: true }),
    async start(_params, _signal, runtime) {
      const response = await runtime.request("gateway.invoke", { tool: "search_evidence" });
      return { result: response.result };
    },
    cancel: () => ({ cancelled: true }),
  });
  const running = host.run();
  send(input, { v: 1, type: "request", id: "s-1", method: "run.start", params: { run_id: "r1" } });
  await waitFor(() => frames.some((frame) => frame.type === "request"));
  const request = frames.find((frame) => frame.type === "request") as RequestFrame;
  assert.match(request.id, /^c-[0-9]+$/);
  assert.equal(request.method, "gateway.invoke");
  send(input, { v: 1, type: "response", id: request.id, ok: true, result: { evidenceIds: ["E01"] } });
  await waitFor(() => frames.some((frame) => frame.type === "response" && frame.id === "s-1"));
  const startResponse = frames.find(
    (frame) => frame.type === "response" && frame.id === "s-1",
  ) as ResponseFrame;
  assert.deepEqual(startResponse.result, { result: { evidenceIds: ["E01"] } });
  input.end();
  await running;
});

test("scheduler request ids from the CLI namespace are rejected", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const frames = collectFrames(output);
  const host = new RuntimeHost(input, output, {
    bind: () => ({ bound: true }),
    start: () => ({ started: true }),
    cancel: () => ({ cancelled: true }),
  });
  const running = host.run();
  send(input, { v: 1, type: "request", id: "c-99", method: "runtime.bind", params: {} });
  await waitFor(() => frames.length >= 1);
  const response = frames[0] as ResponseFrame;
  assert.equal(response.ok, false);
  assert.equal(response.error?.code, "invalid_id_space");
  input.end();
  await running;
});

test("audit D7: an oversized line tears the connection down instead of buffering forever", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  let startCalls = 0;
  const host = new RuntimeHost(input, output, {
    bind: () => ({ sessionId: "s1" }),
    start: () => {
      startCalls += 1;
      return { started: true };
    },
    cancel: () => ({ cancelled: true }),
  });
  const running = host.run();
  const oversized = JSON.stringify({
    v: 1, type: "request", id: "s-1", method: "runtime.bind",
    params: { session_id: "x".repeat(MAX_FRAME_BYTES) },
  });
  input.write(`${oversized}\n`);
  await waitFor(() => input.destroyed);
  await running;
  assert.equal(startCalls, 0);
});

test("audit D7: output backpressure pauses stdin until the pipe drains", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const frames = collectFrames(output);
  const host = new RuntimeHost(input, output, {
    bind: () => ({ sessionId: "s1" }),
    start: () => ({ started: true }),
    cancel: () => ({ cancelled: true }),
  });
  const running = host.run();
  const writeChunk = output.write.bind(output);
  output.write = (chunk: unknown) => {
    writeChunk(chunk as Buffer);
    return false; // every write reports backpressure, like a full OS pipe
  };
  const originalPause = input.pause.bind(input);
  const originalResume = input.resume.bind(input);
  let paused = false;
  let resumed = false;
  input.pause = () => {
    paused = true;
    return originalPause();
  };
  input.resume = () => {
    resumed = true;
    return originalResume();
  };
  send(input, { v: 1, type: "request", id: "s-1", method: "runtime.bind", params: { session_id: "s1" } });
  await waitFor(() => paused);
  output.emit("drain"); // consumer caught up
  await waitFor(() => resumed);
  input.end();
  await running;
  const bind = frames.find((frame) => frame.type === "response") as ResponseFrame | undefined;
  assert.equal(bind?.ok, true);
});

test("audit D8: EOF while a run is active aborts the run", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const frames = collectFrames(output);
  let entered = false;
  let observedAbort = false;
  const host = new RuntimeHost(input, output, {
    bind: () => ({ sessionId: "s1" }),
    async start(_params, signal) {
      entered = true;
      await new Promise<void>((resolve) => {
        signal.addEventListener("abort", () => resolve(), { once: true });
      });
      observedAbort = signal.aborted;
      return { started: true };
    },
    cancel: () => ({ cancelled: true }),
  });
  const running = host.run();
  send(input, { v: 1, type: "request", id: "s-1", method: "runtime.bind", params: { session_id: "s1" } });
  send(input, { v: 1, type: "request", id: "s-2", method: "run.start", params: { run_id: "r1" } });
  await waitFor(() => entered);
  input.end();
  await running;
  assert.equal(observedAbort, true);
  const start = frames.find(
    (frame) => frame.type === "response" && (frame as ResponseFrame).id === "s-2",
  ) as ResponseFrame | undefined;
  assert.equal(start?.ok, true);
});

test("audit D8: an oversized event text degrades instead of failing the run", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const frames = collectFrames(output);
  const host = new RuntimeHost(input, output, {
    bind: () => ({ sessionId: "s1" }),
    start(_params, _signal, runtime) {
      runtime.emit("message.completed", {
        turnId: "t1",
        text: "x".repeat(MAX_FRAME_BYTES * 4),
        invocationIds: [],
      }, "r1");
      return { started: true };
    },
    cancel: () => ({ cancelled: true }),
  });
  const running = host.run();
  send(input, { v: 1, type: "request", id: "s-1", method: "run.start", params: { run_id: "r1" } });
  await waitFor(() => frames.some((frame) => frame.type === "response"));
  const start = frames.find(
    (frame) => frame.type === "response" && (frame as ResponseFrame).id === "s-1",
  ) as ResponseFrame | undefined;
  assert.equal(start?.ok, true);
  const events = frames.filter((frame) => frame.type === "event") as Array<{ payload: { text: string } }>;
  assert.equal(events.length, 1);
  assert.ok(events[0].payload.text.length < MAX_FRAME_BYTES);
  input.end();
  await running;
});

test("audit D11: run.cancel answers cancelled + hadActiveRun per the contract", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const frames = collectFrames(output);
  let release: (() => void) | undefined;
  const host = new RuntimeHost(input, output, {
    bind: () => ({ sessionId: "s1" }),
    async start() {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return { started: true };
    },
    cancel: () => {
      release?.();
      return { cancelled: true };
    },
  });
  const running = host.run();
  send(input, { v: 1, type: "request", id: "s-1", method: "runtime.bind", params: { session_id: "s1" } });
  send(input, { v: 1, type: "request", id: "s-2", method: "run.start", params: { run_id: "r1" } });
  send(input, { v: 1, type: "request", id: "s-3", method: "run.cancel", params: {} });
  await waitFor(() => frames.length >= 3);
  const cancel = frames.find(
    (frame) => frame.type === "response" && (frame as ResponseFrame).id === "s-3",
  ) as ResponseFrame | undefined;
  assert.equal(cancel?.ok, true);
  assert.deepEqual(cancel?.result, { cancelled: true, hadActiveRun: true });
  input.end();
  await running;
});

test("audit D11: runtime.bind answers sessionId per the contract", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const frames = collectFrames(output);
  const host = new RuntimeHost(input, output, {
    bind: (params) => ({ sessionId: params.session_id }),
    start: () => ({ started: true }),
    cancel: () => ({ cancelled: true }),
  });
  const running = host.run();
  send(input, { v: 1, type: "request", id: "s-1", method: "runtime.bind", params: { session_id: "s1" } });
  await waitFor(() => frames.length >= 1);
  const bind = frames[0] as ResponseFrame;
  assert.equal(bind.ok, true);
  assert.deepEqual(bind.result, { sessionId: "s1" });
  input.end();
  await running;
});
