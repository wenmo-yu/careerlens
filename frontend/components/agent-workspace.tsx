"use client";

import { siteHref } from "@/lib/workspace-routes";
import { WorkspaceTabs } from "@/components/site-sidebar";

import { AgentMessageBody } from "@/components/agent-message-body";
import { SectionTabs } from "@/components/product/section-tabs";
import { SiteFooter } from "@/components/site-chrome";
import {
  ApiError,
  SESSION_CHANGE,
  cancelAgentTask,
  cancelRun,
  createAgentSession,
  createUploadRun,
  decideAgentApproval,
  decideFileEffect,
  getEvidence,
  getRun,
  getRuntimeCapabilities,
  getRuntimeStatus,
  getWorkspaceSession,
  inspectFileEffect,
  listAgentApprovals,
  listAgentMessages,
  listAgentNotifications,
  listAgentSchedules,
  listAgentSessions,
  listFileEffects,
  listRuns,
  listTeamTasks,
  markAgentNotificationsRead,
  previewAgentApproval,
  retryAgentTask,
  searchAgentFacts,
  streamRun,
  submitAgentTurn,
  terminalRun,
  workspaceRequestSignal,
  type AgentApproval,
  type AgentMessage,
  type AgentNotification,
  type AgentSchedule,
  type AgentSearchResult,
  type AgentSession,
  type AgentTask,
  type ApprovalPreview,
  type BackgroundRun,
  type EvidenceItem,
  type FileEffect,
  type RunEvent,
} from "@/lib/api";
import { desktopServer, notify } from "@/lib/desktop";
import { useDemoMode, useLocalWorkspaceUser } from "@/lib/local-workspace";
import { RunEventProtocolError } from "@/lib/run-events";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";

const statusLabel: Record<string, string> = {
  queued: "排队中", running: "执行中", waiting: "等待专家",
  waiting_confirmation: "待审批", interrupted: "等待恢复",
  succeeded: "已完成", failed: "失败", cancelled: "已取消",
};
const HISTORY_PAGE = 40;
const outputLinks = {
  analysis: { label: "岗位分析与学习计划", section: "matching" },
  report: { label: "正式报告", section: "report" },
  proposal: { label: "待审核的画像建议", section: "copilot" },
};

function mergeMessages(first: AgentMessage[], second: AgentMessage[]) {
  const bySequence = new Map([...first, ...second].map((message) => [message.message_seq, message]));
  return [...bySequence.values()].sort((left, right) => left.message_seq - right.message_seq);
}
const approvalLabel: Record<string, string> = {
  save_career_note: "保存职业笔记",
  write_workspace_file: "写入工作区文件",
  save_career_report: "保存正式职业报告",
  save_job_analysis: "保存岗位分析和学习计划",
  save_profile_proposal: "保存待审核的画像建议",
  update_learning_progress: "更新学习进度",
  save_career_document: "保存简介或简历",
};
const eventLabel: Record<string, string> = {
  "run.queued": "加入队列", "run.started": "开始执行", "run.acknowledged": "已连接执行进程",
  "tool.requested": "准备调用工具", "tool.completed": "工具已返回",
  "approval.requested": "等待确认操作", "approval.resolved": "审批已处理",
  "team.waiting": "已委派专家", "team.resumed": "已收齐专家结果",
  "run.interrupted": "后台任务中断", "run.committed": "已完成并保存回答",
  "run.failed": "任务失败", "run.cancelled": "任务已取消",
};
const errors: Record<string, string> = {
  model_interrupted: "模型调用中断。可重新提问以发起新任务。",
  budget_exhausted: "本轮已达到执行预算。",
  cli_timeout: "执行超时。可缩小问题范围后再试。",
  output_truncated: "模型输出达到长度上限。",
  needs_review: "文件状态需要核对，请先检查目标文件。",
  revoked: "本轮执行权限已撤销。",
};
const describeError = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;
function subscribeStorage(listener: () => void) {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

async function submissionSlot(userId: string, sessionId: string, text: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  const fingerprint = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const storageKey = ["careerlens-agent-submit", desktopServer() ?? "default", userId, sessionId].join(":");
  const storage = window.sessionStorage;
  const unresolved = JSON.parse(storage.getItem(storageKey) ?? "{}") as Record<string, string>;
  const key = unresolved[fingerprint] ?? crypto.randomUUID();
  unresolved[fingerprint] = key;
  storage.setItem(storageKey, JSON.stringify(Object.fromEntries(Object.entries(unresolved).slice(-20))));
  return {
    key,
    clear() {
      const current = JSON.parse(storage.getItem(storageKey) ?? "{}") as Record<string, string>;
      if (current[fingerprint] !== key) return;
      delete current[fingerprint];
      storage.setItem(storageKey, JSON.stringify(current));
    },
  };
}

export default function AgentPage() {
  const caseActive = useDemoMode();
  const [identity, setIdentity] = useState("");
  const [demo, setDemo] = useState(false);
  const demoUser = useLocalWorkspaceUser();
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let controller: AbortController;
    function readIdentity() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      setIdentity("");
      setDemo(false);
      setError("");
      setRevision((value) => value + 1);
      void getWorkspaceSession(signal).then((session) => {
        if (signal.aborted) return;
        if (session.user_id) setIdentity(session.user_id);
        else if (session.mode !== "required" && !desktopServer()) setDemo(true);
        else setError("请先连接工作台账号。");
      }, (caught: unknown) => {
        if (!signal.aborted) setError(describeError(caught, "无法连接工作区。"));
      });
    }
    queueMicrotask(() => { if (!controller) readIdentity(); });
    window.addEventListener(SESSION_CHANGE, readIdentity);
    return () => {
      if (!controller) controller = new AbortController();
      controller.abort();
      window.removeEventListener(SESSION_CHANGE, readIdentity);
    };
  }, []);

  const userId = identity || (demo ? demoUser.trim() : "");
  return <main className="site-page workspace-page">
    <WorkspaceTabs pane="agent" canOperate={false} caseMode={caseActive} />
    <section className="workspace agent-workspace" aria-label="Agent 工作台">
      <div className="section-heading light">
        <div><h1>职业 Agent</h1></div>
      </div>
      <h2 className="sr-only">Agent 会话、通知与任务</h2>
      {error && <p role="alert">{error} <a href={siteHref("/workspace")}>打开工作台</a></p>}
      {!userId && !error && !demo && <p role="status">正在确认工作区身份…</p>}
      {userId && <Workbench key={revision + ":" + userId} userId={userId} />}
    </section>
    <SiteFooter />
  </main>;
}

function Workbench({ userId }: { userId: string }) {
  const caseActive = useDemoMode();
  const [title, setTitle] = useState("");
  const [input, setInput] = useState("");
  const [sessions, setSessions] = useState<AgentSession[]>([]);
  const [selected, setSelected] = useState("");
  const [history, setHistory] = useState<{
    key: string; messages: AgentMessage[]; older: boolean;
  } | null>(null);
  const [loadingEarlier, setLoadingEarlier] = useState("");
  const historyPane = useRef<HTMLDivElement>(null);
  const followHistory = useRef(true);
  const scrollAnchor = useRef<{ key: string; height: number; top: number } | null>(null);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [runs, setRuns] = useState<BackgroundRun[]>([]);
  const [manualRun, setManualRun] = useState("");
  const [runtime, setRuntime] = useState({ ready: false, model: "" });
  const [approvals, setApprovals] = useState<AgentApproval[]>([]);
  const [preview, setPreview] = useState<{ id: string; data: ApprovalPreview } | null>(null);
  const [confirmedFactsFor, setConfirmedFactsFor] = useState("");
  const [fileEffect, setFileEffect] = useState<FileEffect | null>(null);
  const [pendingFileEffects, setPendingFileEffects] = useState<{ id: string; run_id: string }[] | null>(null);
  const [notifications, setNotifications] = useState<AgentNotification[]>([]);
  const [schedules, setSchedules] = useState<AgentSchedule[]>([]);
  const [evidence, setEvidence] = useState<EvidenceItem | null>(null);
  const [results, setResults] = useState<AgentSearchResult | null>(null);
  const [live, setLive] = useState<{
    id: string; run?: BackgroundRun; steps: RunEvent[];
    draft: string; turn?: number; team: string; offline: boolean;
  } | null>(null);
  const [teamOverride, setTeamOverride] = useState("");
  const [tasks, setTasks] = useState<AgentTask[]>([]);
  const storedDnd = useSyncExternalStore(
    subscribeStorage, () => window.localStorage.getItem("careerlens-dnd") === "1", () => false,
  );
  const [dndOverride, setDndOverride] = useState<boolean | null>(null);
  const dnd = dndOverride ?? storedDnd;
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [error, setError] = useState("");
  // F10: 轮询刷新的连续失败计数与独立错误条；瞬时失败静默重试，连续失败才提示且可关闭。
  const [refreshError, setRefreshError] = useState("");
  const pollFailures = useRef(0);
  const messageFailures = useRef(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [agentTab, setAgentTab] = useState("chat");
  const submitting = useRef(false);
  const openedEvidence = useRef("");
  const seen = useRef(new Set<string>());

  const selectedSession = sessions.find((session) => session.id === selected);
  const historyKey = JSON.stringify([userId, selected, selectedSession?.history_epoch ?? 0]);
  const displayedHistory = history?.key === historyKey ? history : null;
  const runId = manualRun || (selected && runs.find((run) => run.session_id === selected)?.id) || "";
  const current = live?.id === runId ? live : null;
  const teamId = teamOverride || current?.team || "";

  useLayoutEffect(() => {
    const pane = historyPane.current;
    if (!pane) return;
    const anchor = scrollAnchor.current;
    if (anchor?.key === historyKey) {
      scrollAnchor.current = null;
      pane.scrollTop = anchor.top + pane.scrollHeight - anchor.height;
    } else if (followHistory.current) {
      pane.scrollTop = pane.scrollHeight;
    }
  }, [displayedHistory, historyKey, current?.draft]);

  useEffect(() => {
    let mounted = true;
    let pending = false;
    async function refresh() {
      if (pending || !mounted) return;
      pending = true;
      // F10: 任一接口失败不再让整页停更；成功的部分照常更新。
      const results = await Promise.allSettled([
        listAgentSessions(userId), listAgentApprovals(userId), getRuntimeCapabilities(userId),
        getRuntimeStatus(userId), listAgentNotifications(userId), listAgentSchedules(userId),
      ]);
      if (mounted) {
        const [nextSessions, nextApprovals, capabilities, status, inbox, upcoming] = results;
        if (nextSessions.status === "fulfilled") setSessions(nextSessions.value);
        if (nextApprovals.status === "fulfilled") setApprovals(nextApprovals.value);
        if (capabilities.status === "fulfilled" && status.status === "fulfilled") {
          setRuntime({
            ready: capabilities.value.agent_runtime_enabled
              && Boolean(status.value.heartbeats?.scheduler?.healthy),
            model: capabilities.value.model_provider,
          });
        }
        if (inbox.status === "fulfilled") setNotifications(inbox.value);
        if (upcoming.status === "fulfilled") setSchedules(upcoming.value);
        if (results.every((item) => item.status === "fulfilled")) {
          pollFailures.current = 0;
          setRefreshError("");
        } else {
          pollFailures.current += 1;
          if (pollFailures.current >= 3) {
            setRefreshError("工作区状态刷新连续失败，显示的可能不是最新数据。");
          }
        }
      }
      pending = false;
    }
    queueMicrotask(() => void refresh());
    const timer = setInterval(refresh, 2500);
    return () => { mounted = false; clearInterval(timer); };
  }, [userId]);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    let polling = false;
    let cursor: number | undefined;
    async function refresh() {
      if (controller.signal.aborted || polling) return;
      polling = true;
      // F10: 消息与任务列表逐项容错，任一失败不阻塞另一项的更新。
      const [page, nextRuns] = await Promise.allSettled([
        listAgentMessages(userId, selected, {
          after: cursor, latest: cursor === undefined, limit: HISTORY_PAGE, signal: controller.signal,
        }),
        listRuns(userId, controller.signal, selected),
      ]);
      if (controller.signal.aborted) return;
      const firstPage = cursor === undefined;
      if (page.status === "fulfilled") {
        const messages = page.value;
        cursor = messages.at(-1)?.message_seq ?? cursor ?? 0;
        if (firstPage) {
          setHistory({ key: historyKey, messages, older: (messages[0]?.message_seq ?? 0) > 1 });
        } else if (messages.length) {
          setHistory((active) => active?.key === historyKey
            ? { ...active, messages: mergeMessages(active.messages, messages) } : active);
        }
      }
      if (nextRuns.status === "fulfilled") setRuns(nextRuns.value);
      if (page.status === "rejected" && nextRuns.status === "rejected") {
        messageFailures.current += 1;
        if (messageFailures.current >= 3) {
          setRefreshError("会话消息刷新连续失败，显示的可能不是最新记录。");
        }
      } else if (page.status === "fulfilled" && nextRuns.status === "fulfilled") {
        messageFailures.current = 0;
        setRefreshError("");
      }
      polling = false;
    }
    queueMicrotask(() => void refresh());
    const timer = setInterval(refresh, 2000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [selected, userId, historyKey]);

  async function loadEarlier() {
    const first = displayedHistory?.messages[0];
    if (!first || loadingEarlier === historyKey) return;
    setLoadingEarlier(historyKey);
    try {
      const page = await listAgentMessages(userId, selected, {
        before: first.message_seq, limit: HISTORY_PAGE,
      });
      const pane = historyPane.current;
      if (pane) scrollAnchor.current = { key: historyKey, height: pane.scrollHeight, top: pane.scrollTop };
      setHistory((active) => active?.key === historyKey ? {
        ...active, messages: mergeMessages(active.messages, page),
        older: page.length === HISTORY_PAGE && page[0].message_seq > 1,
      } : active);
    } catch (caught) {
      setError(describeError(caught, "无法加载较早的消息，请重试。"));
    } finally {
      setLoadingEarlier((active) => active === historyKey ? "" : active);
    }
  }

  useEffect(() => {
    if (!runId) return;
    const controller = new AbortController();
    const { signal } = controller;
    let cursor = 0;
    let confirmedSeq = -1;
    let terminal = false;
    let failures = 0;
    let reconnect: ReturnType<typeof setTimeout> | undefined;
    const update = (apply: (state: NonNullable<typeof live>) => NonNullable<typeof live>) => {
      if (!signal.aborted) setLive((state) => apply(state?.id === runId ? state : {
        id: runId, steps: [], draft: "", team: "", offline: false,
      }));
    };
    const sync = async () => {
      const run = await getRun(userId, runId, signal);
      if (signal.aborted || run.event_seq < confirmedSeq) return;
      confirmedSeq = run.event_seq;
      terminal = terminalRun(run.status);
      update((state) => ({ ...state, run }));
    };
    const poll = setInterval(() => void sync().catch(() => undefined), 2200);
    async function consume() {
      try {
        await streamRun(userId, runId, cursor, AbortSignal.any([
          signal, AbortSignal.timeout(55_000),
        ]), (event) => {
          if (signal.aborted || event.seq <= cursor) return;
          if (event.run_id !== runId || event.seq !== cursor + 1) {
            throw new RunEventProtocolError("任务事件序号不连续");
          }
          cursor = event.seq;
          failures = 0;
          update((state) => {
            const base = { ...state, offline: false };
            if (event.event_type === "message.delta") return {
              ...base,
              draft: ((state.turn === event.data.turn ? state.draft : "") + (event.data.text ?? "")).slice(-32000),
              turn: event.data.turn,
            };
            return {
              ...base,
              steps: eventLabel[event.event_type] ? [...state.steps, event].slice(-30) : state.steps,
              team: event.data.team_id ?? state.team,
            };
          });
        });
        await sync();
      } catch (caught) {
        if (signal.aborted) return;
        if (caught instanceof ApiError && [401, 403, 404, 410].includes(caught.status)) {
          clearInterval(poll);
          setError(caught.message);
          return;
        }
        failures += 1;
        update((state) => ({ ...state, offline: true }));
      }
      if (signal.aborted) return;
      if (terminal && cursor >= confirmedSeq) {
        clearInterval(poll);
        update((state) => ({ ...state, offline: false }));
      } else {
        reconnect = setTimeout(consume, Math.min(8000, 500 * 2 ** failures));
      }
    }
    void sync().catch(() => undefined);
    void consume();
    return () => {
      controller.abort();
      clearInterval(poll);
      clearTimeout(reconnect);
    };
  }, [runId, userId]);

  useEffect(() => {
    if (!teamId) return;
    let mounted = true;
    async function refresh() {
      const team = await listTeamTasks(userId, teamId).catch(() => []);
      if (mounted) setTasks(team);
    }
    queueMicrotask(() => void refresh());
    const timer = setInterval(refresh, 2200);
    return () => { mounted = false; clearInterval(timer); };
  }, [teamId, userId]);

  useEffect(() => {
    if (dnd || caseActive) return;
    const key = "careerlens-toast-seen:" + (desktopServer() ?? "default") + ":" + userId;
    for (const value of JSON.parse(window.localStorage.getItem(key) ?? "[]") as string[]) {
      seen.current.add(value);
    }
    for (const item of notifications) {
      if (item.read || seen.current.has(item.fact_key)) continue;
      seen.current.add(item.fact_key);
      window.localStorage.setItem(key, JSON.stringify([...seen.current].slice(-200)));
      void notify(item.title, item.detail);
      break;
    }
  }, [notifications, dnd, userId, caseActive]);

  function select(id: string) {
    if (id === selected) return;
    followHistory.current = true;
    scrollAnchor.current = null;
    setSelected(id);
    setLive(null);
    setManualRun("");
    setTeamOverride("");
    setEvidence(null);
    openedEvidence.current = "";
    setRuns([]);
    setInput("");
    setAttachment(null);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const session = await createAgentSession(userId, title.trim() || "新会话");
      setSessions((items) => [session, ...items.filter((item) => item.id !== session.id)]);
      setTitle("");
      select(session.id);
    } catch (caught) {
      setError(describeError(caught, "创建会话失败。"));
    } finally { setBusy(false); }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!runtime.ready || !selected || !text || busy || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    const signal = workspaceRequestSignal();
    try {
      const submission = await submissionSlot(userId, selected, text);
      signal.throwIfAborted();
      const run = await submitAgentTurn(userId, selected, text, submission.key);
      submission.clear();
      setInput("");
      setTeamOverride("");
      setManualRun(run.id);
      setNotice("消息已提交。可关闭窗口，稍后查看进度。");
    } catch (caught) {
      if (!signal.aborted) setError(caught instanceof ApiError
        ? caught.message
        : "尚未确认提交结果。保留当前消息重试可找回同一提交。");
    } finally { setBusy(false); submitting.current = false; }
  }

  async function importAttachment() {
    if (!attachment || busy || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const hash = await crypto.subtle.digest("SHA-256", await attachment.arrayBuffer());
      const digest = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const identity = JSON.stringify(["file", attachment.name, digest]);
      const submission = await submissionSlot(userId, selected, identity);
      const task = await createUploadRun(userId, attachment, false, submission.key);
      submission.clear();
      setAttachment(null);
      setManualRun(task.id);
      setNotice("附件已交给后台导入。完成后可在资料与结果中核对证据。");
    } catch (caught) {
      setError(describeError(caught, "附件导入失败，可保留文件重试。"));
    } finally {
      setBusy(false);
      submitting.current = false;
    }
  }

  async function inspectApproval(item: AgentApproval) {
    setPreview(null);
    setConfirmedFactsFor("");
    setError("");
    try {
      setPreview({ id: item.id, data: await previewAgentApproval(userId, item.id) });
    } catch (caught) { setError(describeError(caught, "读取审批预览失败。")); }
  }

  async function decide(item: AgentApproval, approve: boolean) {
    if (approve && preview?.id !== item.id) return;
    setBusy(true);
    setError("");
    try {
      await decideAgentApproval(userId, item, approve, confirmedFactsFor === item.id);
      setApprovals((items) => items.filter((record) => item.id !== record.id));
      setPreview(null);
      setNotice(approve ? "已批准所展示的操作，等待后台执行。" : "已拒绝该操作。");
    } catch (caught) { setError(describeError(caught, "处理审批失败。")); }
    finally { setBusy(false); }
  }

  async function inspectEvidence(id: string) {
    openedEvidence.current = id;
    setEvidence(null);
    setError("");
    setAgentTab("files");
    try {
      const item = await getEvidence(id);
      if (openedEvidence.current === id) setEvidence(item);
    } catch (caught) { setError(describeError(caught, "证据已不可访问。")); }
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("query") ?? "").trim();
    if (!query) return;
    try { setResults(await searchAgentFacts(userId, query)); }
    catch (caught) { setError(describeError(caught, "搜索失败。")); }
  }

  async function acknowledge(item: AgentNotification) {
    if (item.ref_id && (item.kind === "approval_pending" || item.kind === "run_failed")) {
      setTeamOverride("");
      setManualRun(item.ref_id);
    }
    if (item.read) return;
    try {
      await markAgentNotificationsRead(userId, [item.fact_key]);
      setNotifications((items) => items.map((row) => row.fact_key === item.fact_key ? { ...row, read: true } : row));
    } catch (caught) { setError(describeError(caught, "标记已读失败。")); }
  }

  async function actOnTask(task: AgentTask, retry: boolean) {
    try {
      if (retry) setTeamOverride((await retryAgentTask(userId, task.id)).team_id);
      else await cancelAgentTask(userId, task.id);
    } catch (caught) { setError(describeError(caught, "操作专家任务失败。")); }
  }

  async function loadFileEffects() {
    try {
      setPendingFileEffects(await listFileEffects(userId));
    } catch (caught) { setError(describeError(caught, "读取待核对文件失败。")); }
  }

  async function openFileEffect(id: string) {
    try {
      setFileEffect(await inspectFileEffect(userId, id));
    } catch (caught) { setError(describeError(caught, "文件核对失败。")); }
  }

  async function resolveFileEffect(effect: FileEffect, confirm: boolean) {
    try {
      await decideFileEffect(userId, effect.id, confirm);
      setFileEffect(null);
      setPendingFileEffects((items) => items?.filter((item) => item.id !== effect.id) ?? null);
    } catch (caught) { setError(describeError(caught, "保存核对决定失败。")); }
  }

  async function markAllRead() {
    const ids = notifications.filter((item) => !item.read).map((item) => item.fact_key);
    if (!ids.length) return;
    try {
      await markAgentNotificationsRead(userId, ids);
      setNotifications((items) => items.map((item) => ids.includes(item.fact_key) ? { ...item, read: true } : item));
    } catch (caught) { setError(describeError(caught, "标记已读失败。")); }
  }

  const status = current?.run?.status;
  const unreadCount = notifications.filter((item) => !item.read).length;
  const activeTaskCount = approvals.length + (status && !terminalRun(status) ? 1 : 0);
  const waitingForExperts = current?.run?.error_code === "awaiting_experts";
  const rootTaskIds = new Set(tasks.filter((task) => task.team_id === teamId).map(({ id }) => id));
  const nestedTeams = new Set(tasks.filter(
    (task) => task.owner_task_id && rootTaskIds.has(task.owner_task_id),
  ).map(({ team_id }) => team_id));
  return <>
    {refreshError && <p className="agent-feedback" role="alert">{refreshError}{" "}
      <button type="button" className="secondary" onClick={() => setRefreshError("")}>关闭</button></p>}
    {error && <p className="agent-feedback" role="alert">{error}</p>}
    {notice && <p className="agent-feedback" role="status">{notice}</p>}
    {!caseActive && <AgentTabs
      active={agentTab}
      sessions={sessions.length}
      unread={unreadCount}
      tasks={activeTaskCount}
      files={pendingFileEffects?.length ?? 0}
      onSelect={setAgentTab}
    />}
    <div className="agent-workbench" data-tab={agentTab}>
      <div className="agent-pane" data-pane="chat" hidden={agentTab !== "chat"}>
        <section className="input-panel agent-rail" aria-label="会话列表">
          <h3>会话</h3>
          <div className="agent-shortcuts">
            <a href={siteHref("/workspace#profile")}>导入资料与查看画像</a>
            <a href={siteHref("/workspace#matching")}>手动分析岗位</a>
            <a href={siteHref("/workspace?demo=1#profile")}>体验林澈案例</a>
          </div>
          {!caseActive && <form className="agent-form" onSubmit={create}>
            <label>会话标题<input value={title} onChange={(event) => setTitle(event.target.value)}
              maxLength={200} placeholder="例如，准备数据分析岗位" /></label>
            <button type="submit" disabled={busy}>新建会话</button>
          </form>}
          <ul className="agent-list">
            {sessions.map((session) => <li key={session.id}>
              <button type="button" className="secondary" aria-pressed={selected === session.id}
                disabled={busy} onClick={() => select(session.id)}>{session.title || "未命名会话"}</button>
            </li>)}
          </ul>
        </section>
        <section className="input-panel agent-conversation" aria-label="对话">
          <div className="panel-title">
            <h3>{selectedSession?.title || "对话"}</h3>
            {!!runtime.model && <span>{runtime.model === "demo" ? "Demo" : "已配置模型"}</span>}
          </div>
          {!selected && <div className="agent-welcome">
            <p>从左侧打开一个会话，继续整理职业资料。会话与后台任务可以：</p>
            <ul>
              <li>在回答里引用证据原文，逐条核对</li>
              <li>把导入、岗位分析、报告生成交给后台任务</li>
              <li>涉及文件写入时先展示预期效果，等你确认</li>
            </ul>
          </div>}
          {selected && <div ref={historyPane} className="agent-history" aria-live="polite" onScroll={(event) => {
            const pane = event.currentTarget;
            followHistory.current = pane.scrollHeight - pane.scrollTop - pane.clientHeight < 64;
          }}>
            {displayedHistory?.older && <button type="button" className="secondary"
              disabled={loadingEarlier === historyKey} onClick={() => void loadEarlier()}>
              {loadingEarlier === historyKey ? "正在加载…" : "加载较早的消息"}
            </button>}
            {displayedHistory?.messages.filter((message) => message.role !== "tool").map((message) => (
              <article key={message.id} className={"agent-message agent-message-" + message.role}>
                <strong>{message.role === "user" ? "你" : "Agent"}</strong>
                {message.role === "assistant" ? <AgentMessageBody text={message.content} /> : <p>{message.content}</p>}
                {message.citations.map((ref, index) => typeof ref.evidence_id === "string" && (
                  <div key={index} className="agent-citation">
                    {typeof ref.quote === "string" && ref.quote && <q>{ref.quote}</q>}
                    <button type="button" className="linklike" onClick={() => void inspectEvidence(String(ref.evidence_id))}>
                      {ref.support === "exact_quote" ? "查看证据原文" : "查看关联证据"} {index + 1}
                    </button>
                    {typeof ref.reference_check === "string" && <small>
                      {ref.reference_check === "exact_quote"
                        ? "引文可在原文逐字回查"
                        : "仅关联记录，未截取到原文"}
                      {ref.semantic_review === "not_reviewed" && " · 尚未语义审查"}
                    </small>}
                  </div>
                ))}
              </article>
            ))}
            {status === "running" && current?.draft && <article className="agent-message">
              <strong>正在生成</strong><AgentMessageBody text={current.draft} />
            </article>}
          </div>}
          {caseActive && <p>可以回看示例会话并核对引用。提交新对话和导入附件需要自己的工作区。</p>}
          {selected && !caseActive && <form className="agent-form" onSubmit={send}>
            {!input && <div className="agent-shortcuts" aria-label="常用任务">
              <button type="button" className="secondary" onClick={() =>
                setInput("从我的经历中找出适合写进简历的项目证据，并列出需要补充的细节。")
              }>整理简历证据</button>
              <button type="button" className="secondary" onClick={() =>
                setInput("查看我已保存的岗位，先请我选择要对比的岗位。")
              }>对比收藏岗位</button>
            </div>}
            <label>消息<textarea value={input} rows={4} maxLength={20000} disabled={busy}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }} placeholder="例如，找出我能写进项目经历的三条证据" /></label>
            <button type="submit" disabled={busy || !runtime.ready || !input.trim()}>提交一轮</button>
            <details>
              <summary>导入附件</summary>
              <label>选择简历或项目文档<input type="file" accept=".pdf,.docx,.txt,.md,.html,.xlsx,.csv"
                key={attachment === null ? "empty" : "selected"} onChange={(event) => setAttachment(event.target.files?.[0] ?? null)} /></label>
              {attachment && <span>{attachment.name}</span>}
              <button type="button" className="secondary" disabled={!attachment || busy}
                onClick={() => void importAttachment()}>导入到资料库</button>
            </details>
            {!runtime.ready && <small>后台调度器暂不可用。检查客户端连接或服务器状态后再提交。</small>}
          </form>}
        </section>
      </div>

      <div className="agent-pane" data-pane="inbox" hidden={agentTab !== "inbox"}>
        <section className="input-panel agent-rail" aria-label="搜索与通知">
          <h3>搜索工作区</h3>
          <form className="agent-form" onSubmit={search}>
            <label>关键词<input name="query" required /></label><button type="submit">搜索</button>
          </form>
          {results && <ul className="agent-list">
            {results.sessions.map((item) => <li key={item.id}>
              <button type="button" className="secondary" onClick={() => select(item.id)}>{item.title || "会话"}</button>
            </li>)}
            {results.tasks.map((item) => <li key={item.id}>
              <button type="button" className="secondary" onClick={() => { setTeamOverride(item.team_id); setAgentTab("tasks"); }}>
                查看专家团队 · {item.title || item.status}
              </button>
            </li>)}
            {results.schedules.map((item) => <li key={item.id}>{item.name}</li>)}
            {results.roles.map((item) => <li key={item.id}>{item.name}</li>)}
          </ul>}
          <div className="agent-divider" />
          <div className="panel-title"><h3>通知</h3><span>{unreadCount} 未读</span></div>
          <label className="agent-toggle"><input type="checkbox" checked={dnd} onChange={(event) => {
            setDndOverride(event.target.checked);
            window.localStorage.setItem("careerlens-dnd", event.target.checked ? "1" : "0");
          }} />免打扰</label>
          <label className="agent-toggle"><input type="checkbox" checked={unreadOnly} onChange={(event) => setUnreadOnly(event.target.checked)} />只看未读</label>
          <ul className="agent-list">
            {notifications.filter((item) => !unreadOnly || !item.read).slice(0, 20).map((item) => <li key={item.fact_key}>
              <button type="button" className="secondary" onClick={() => void acknowledge(item)}>{item.title}</button>
              <small>{item.detail}</small>
            </li>)}
          </ul>
          {!!notifications.length && <button type="button" className="secondary" onClick={() => void markAllRead()}>全部标记已读</button>}
          {!!schedules.length && <>
            <div className="agent-divider" />
            <div className="panel-title"><h3>计划</h3><span>{schedules.length}</span></div>
            <ul className="agent-list">{schedules.map((item) => <li key={item.id}>
              <strong>{item.name}</strong>
              <small>{item.state === "active" ? "已启用" : item.state} · {new Date(item.next_due * 1000).toLocaleString()}</small>
            </li>)}</ul>
          </>}
        </section>
        <section className="input-panel agent-placeholder">
          <span className="site-kicker">INBOX / SEARCH</span>
          <h3>所有异步消息集中在这里</h3>
          <p>通知、计划和工作区搜索不再混在会话列表里。检查完再回到“会话”继续提问。</p>
          <button type="button" onClick={() => setAgentTab("chat")}>回到会话 ↗</button>
        </section>
      </div>

      <div className="agent-pane" data-pane="tasks" hidden={agentTab !== "tasks"}>
        <section className="input-panel agent-rail" aria-label="任务记录">
          <div className="panel-title"><h3>历史任务</h3><span>{runs.length}</span></div>
          {runs.length ? <ul className="agent-list">{runs.map((run) => <li key={run.id}>
            <button type="button" className="secondary" aria-pressed={runId === run.id} onClick={() => {
              setManualRun(run.id); setTeamOverride("");
            }}>{statusLabel[run.status]} · {new Date(run.created_at).toLocaleTimeString()}</button>
          </li>)}</ul> : <p>还没有运行记录。提交一轮对话后会出现在这里。</p>}
        </section>
        <section className="agent-inspector" aria-label="任务进度、审批和专家任务">
          <section className="input-panel">
            <div className="panel-title"><h3>任务进度</h3>{status && <span>{waitingForExperts ? "等待专家" : statusLabel[status]}</span>}</div>
            {runId && status && !terminalRun(status) && <button type="button" className="secondary" onClick={() => {
              void cancelRun(userId, runId).catch((caught: unknown) => setError(describeError(caught, "取消任务失败。")));
            }}>取消本轮</button>}
            {current?.offline && <small role="status">实时连接已断开，正在续读。</small>}
            {current?.run?.error_code && !waitingForExperts && <p role="status">{errors[current.run.error_code] ?? "任务未完成，可查看执行步骤。"}</p>}
            {!!current?.run?.result?.saved_outputs?.length && <ul className="agent-list">
              {current.run.result.saved_outputs.map((output) => <li key={output.id}>
                <a href={siteHref(`/workspace?${output.kind}=${encodeURIComponent(output.id)}#${outputLinks[output.kind].section}`)}>
                  {outputLinks[output.kind].label}{output.title && ` · ${output.title}`}
                </a>
              </li>)}
            </ul>}
            {current?.steps.length ? <ol className="agent-steps">
              {current.steps.map((step) => <li key={step.seq}>
                {eventLabel[step.event_type]}{step.data.tool && <small>{step.data.tool}</small>}
              </li>)}
            </ol> : <p>{runId ? "正在读取任务记录…" : "提交消息后可查看执行步骤。"}</p>}
          </section>
          {!!approvals.length && <section className="input-panel">
            <div className="panel-title"><h3>待审批</h3><span>{approvals.length}</span></div>
            <ul className="agent-list">{approvals.map((item) => <li key={item.id}>
              <strong>{approvalLabel[item.tool] ?? item.tool}</strong>
              <small>{sessions.find((session) => session.id === item.session_id)?.title ?? "后台会话"}</small>
              {preview?.id === item.id ? <div className="agent-preview">
                <p>目标 {preview.data.target}</p>
                {preview.data.tool === "write_workspace_file" &&
                  <small>{preview.data.expected_version ? "替换已核对版本 " + preview.data.expected_version : "创建新文件"}</small>}
                <pre tabIndex={0}>{preview.data.content}</pre>
                {preview.data.requires_self_assessment_confirmation && <label>
                  <input type="checkbox" checked={confirmedFactsFor === item.id} onChange={(event) =>
                    setConfirmedFactsFor(event.target.checked ? item.id : "")} />
                  我确认预览中列出的已取得学历及尚未掌握的能力。
                </label>}
                <button type="button" disabled={busy || (preview.data.requires_self_assessment_confirmation
                  && confirmedFactsFor !== item.id)} onClick={() => void decide(item, true)}>批准此操作</button>
              </div> : <button type="button" className="secondary" onClick={() => void inspectApproval(item)}>核对操作内容</button>}
              <button type="button" className="secondary" disabled={busy} onClick={() => void decide(item, false)}>拒绝</button>
            </li>)}</ul>
          </section>}
          {teamId && <section className="input-panel">
            <div className="panel-title"><h3>专家任务</h3><span>{tasks.filter((task) => task.team_id === teamId || nestedTeams.has(task.team_id)).length}</span></div>
            <ul className="agent-list">{tasks.filter((task) => task.team_id === teamId || nestedTeams.has(task.team_id)).map((task) => <li key={task.id} className={task.parent_id ? "agent-child" : undefined}>
              <strong>{task.title || task.role}</strong>
              {task.owner_task_id && <small>由 {tasks.find((item) => item.id === task.owner_task_id)?.title ?? "上一级专家"} 委派</small>}
              {(() => {
                const deps = Array.isArray(task.budget?.depends_on)
                  ? task.budget.depends_on.map(String)
                  : [];
                return <>
                  {deps.length > 0 && <small>前置专家：{deps.join("、")}</small>}
                  <small>{task.status === "waiting" && deps.length > 0
                    ? "等待前置专家"
                    : statusLabel[task.status] || task.status}</small>
                </>;
              })()}
              {typeof task.result.text === "string" && task.result.text && <details><summary>查看结果</summary><p>{task.result.text}</p></details>}
              {task.parent_id && ["queued", "running", "waiting"].includes(task.status) &&
                <button type="button" className="secondary" onClick={() => void actOnTask(task, false)}>取消专家任务</button>}
              {["failed", "cancelled"].includes(task.status) &&
                <button type="button" className="secondary" onClick={() => void actOnTask(task, true)}>重跑任务</button>}
            </li>)}</ul>
          </section>}
        </section>
      </div>

      <div className="agent-pane" data-pane="files" hidden={agentTab !== "files"}>
        <section className="input-panel">
          <div className="panel-title"><h3>文件核对</h3><span>{pendingFileEffects?.length ?? 0} 待核对</span></div>
          <p>Agent 写入文件前会记录版本预期。这里只处理需要人工确认的写入，不影响已经批准的业务操作。</p>
          <button type="button" className="secondary" onClick={() => void loadFileEffects()}>读取待核对记录</button>
          {pendingFileEffects?.length === 0 && <p>当前没有待核对记录。</p>}
          <ul className="agent-list">{pendingFileEffects?.map((item) => <li key={item.id}>
            <button type="button" className="secondary" onClick={() => void openFileEffect(item.id)}>
              任务 {item.run_id.slice(0, 8)} · 记录 {item.id.slice(0, 8)}
            </button>
          </li>)}</ul>
          {fileEffect && <div className="agent-preview">
            <p>{fileEffect.path}</p>
            <small>写入前版本 {fileEffect.before_version ?? "无"}</small>
            <small>预期版本 {fileEffect.expected_version ?? "无"}</small>
            <small>当前版本 {fileEffect.actual_version ?? "无"}</small>
            {fileEffect.content !== null && <pre tabIndex={0}>{fileEffect.content}</pre>}
            <button type="button" disabled={!fileEffect.actual_version || fileEffect.actual_version !== fileEffect.expected_version}
              onClick={() => void resolveFileEffect(fileEffect, true)}>确认写入结果</button>
            <button type="button" className="secondary" onClick={() => void resolveFileEffect(fileEffect, false)}>放弃此次写入</button>
          </div>}
        </section>
        {evidence && <section className="input-panel agent-preview" aria-label="证据原文">
          <div className="panel-title"><h3>证据原文</h3><button type="button" className="secondary" onClick={() => setEvidence(null)}>关闭</button></div>
          <p>{evidence.source_name} · {evidence.source_type}</p>
          <pre tabIndex={0}>{evidence.content}</pre>
        </section>}
        {!evidence && <section className="input-panel agent-placeholder">
          <span className="site-kicker">EVIDENCE PREVIEW</span>
          <h3>从回答里的引用打开证据</h3>
          <p>回到“会话”，点开回答下方的“查看证据原文”，内容会在这里展开。</p>
          <button type="button" onClick={() => setAgentTab("chat")}>回到会话 ↗</button>
        </section>}
      </div>
    </div>
  </>;
}

function AgentTabs({ active, sessions, unread, tasks, files, onSelect }: {
  active: string;
  sessions: number;
  unread: number;
  tasks: number;
  files: number;
  onSelect: (id: string) => void;
}) {
  const tabs = [
    { id: "chat", label: "会话", count: sessions },
    { id: "inbox", label: "通知与搜索", count: unread },
    { id: "tasks", label: "任务与审批", count: tasks },
    { id: "files", label: "文件与证据", count: files },
  ];
  return (
    <SectionTabs idPrefix="agent" className="agent-tabs" label="Agent 分区" tabs={tabs}
      active={active} onSelect={onSelect} note="当前会话与任务由本机工作区保存" />
  );
}
