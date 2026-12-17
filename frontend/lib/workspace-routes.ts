const basePath = process.env.NEXT_PUBLIC_DEMO_BASE_PATH || "";

export function siteHref(path: string) {
  return basePath + path;
}

export const workspaceAreas = [
  { label: "工作台", entries: [{ id: "home", label: "总览", href: "/workspace" }] },
  { label: "个人档案", entries: [
    { id: "profile", label: "经历与画像", href: "/workspace/profile" },
    { id: "assessment", label: "自我探索", href: "/workspace/profile?tab=explore" },
  ] },
  { label: "求职与岗位", entries: [
    { id: "matching", label: "岗位匹配", href: "/workspace/jobs" },
    { id: "applications", label: "投递跟进", href: "/workspace/jobs?tab=applications" },
  ] },
  { label: "学习与成长", entries: [{ id: "growth", label: "目标与学习计划", href: "/workspace/growth" }] },
  { label: "简历与面试", entries: [
    { id: "dossier", label: "档案与产出", href: "/workspace/materials" },
    { id: "report", label: "职业报告", href: "/workspace/materials?tab=report" },
  ] },
  { label: "职业助手", entries: [
    { id: "copilot", label: "问答与引用", href: "/workspace/assistant" },
    { id: "agent", label: "任务与审批", href: "/agent" },
  ] },
  { label: "设置与管理", entries: [
    { id: "runs", label: "后台任务", href: "/workspace/manage" },
    { id: "privacy", label: "数据控制", href: "/workspace/manage?tab=privacy" },
    { id: "quality", label: "质量评测", href: "/workspace/manage?tab=quality" },
    { id: "settings", label: "桌面设置", href: "/settings" },
  ] },
] as const;

const entries = workspaceAreas.flatMap((area) => [...area.entries]);
export type WorkspacePane = typeof entries[number]["id"];

export function workspaceHref(pane: WorkspacePane) {
  return siteHref(entries.find((entry) => entry.id === pane)!.href);
}

export function plainPath(path: string) {
  const relative = basePath && (path === basePath || path.startsWith(basePath + "/"))
    ? path.slice(basePath.length) : path;
  return relative.replace(/\/+$/, "") || "/";
}

export function workspacePane(url: URL): WorkspacePane {
  const path = plainPath(url.pathname);
  if (path === "/workspace/assistant" && url.searchParams.get("mode") === "task") return "agent";
  if (path === "/workspace/manage" && url.searchParams.get("tab") === "settings") return "settings";
  if (path === "/workspace" || path.startsWith("/workspace/")) {
    if (url.searchParams.get("report")) return "report";
    if (url.searchParams.get("proposal")) return "profile";
    if (url.searchParams.get("savedJob") || url.searchParams.get("requirement")) return "matching";
    if (url.searchParams.get("application")) return "applications";
    if (url.searchParams.get("goal") || url.searchParams.get("action")) return "growth";
    if (url.searchParams.get("analysis") && (path === "/workspace" || path === "/workspace/jobs" && !url.searchParams.get("tab"))) return "matching";
  }
  if (path === "/workspace") {
    const id = url.hash.slice(1);
    if (id === "tracking") return "applications";
    if (id === "outputs" || id === "dossier") return "dossier";
    if (id === "import-form" || id === "sources") return "profile";
    if (entries.some((entry) => entry.id === id)) return id as WorkspacePane;
    return "home";
  }
  const match = entries.filter((entry) => entry.href.split("?")[0] === path);
  return match.find((entry) => {
    const query = entry.href.split("?")[1];
    return query && new URLSearchParams(query).get("tab") === url.searchParams.get("tab");
  })?.id ?? match[0]?.id ?? "home";
}

const navigationEvent = "careerlens-workspace-navigation";

export function subscribeWorkspaceLocation(listener: () => void) {
  for (const event of ["hashchange", "popstate", navigationEvent]) window.addEventListener(event, listener);
  return () => {
    for (const event of ["hashchange", "popstate", navigationEvent]) window.removeEventListener(event, listener);
  };
}

export function readWorkspaceLocation() {
  return window.location.href;
}

export function workspaceRecord(url: URL) {
  const pane = workspacePane(url);
  const reportId = pane === "report" ? url.searchParams.get("report") : null;
  return {
    analysisId: reportId ? null : url.searchParams.get("analysis"),
    reportId,
    proposalId: pane === "profile" ? url.searchParams.get("proposal") : null,
    savedJob: url.searchParams.get("savedJob"),
    requirement: url.searchParams.get("requirement"),
    goal: url.searchParams.get("goal"),
    application: url.searchParams.get("application"),
    action: url.searchParams.get("action"),
    anchor: pane === "profile" && ["#import-form", "#sources"].includes(url.hash) ? url.hash.slice(1) : null,
  };
}

const unsavedEditors = new Set<symbol>();

export function registerWorkspaceDraft() {
  const id = Symbol();
  const warn = (event: BeforeUnloadEvent) => {
    event.preventDefault();
    event.returnValue = "";
  };
  unsavedEditors.add(id);
  window.addEventListener("beforeunload", warn);
  return () => {
    unsavedEditors.delete(id);
    window.removeEventListener("beforeunload", warn);
  };
}

export function openWorkspacePane(pane: WorkspacePane, details?: {
  analysis?: string; report?: string; proposal?: string;
  savedJob?: string; requirement?: string; goal?: string; application?: string;
  action?: string; anchor?: "import-form" | "sources";
}) {
  const current = new URL(window.location.href);
  const target = new URL(workspaceHref(pane), current);
  for (const flag of ["demo", "guide"]) {
    if (current.searchParams.get(flag) === "1") target.searchParams.set(flag, "1");
  }
  if (details?.analysis) target.searchParams.set("analysis", details.analysis);
  if (details?.report) target.searchParams.set("report", details.report);
  if (details?.proposal) target.searchParams.set("proposal", details.proposal);
  for (const key of ["savedJob", "requirement", "goal", "application", "action"] as const) {
    const value = details?.[key];
    if (value) target.searchParams.set(key, value);
  }
  if (details?.anchor) target.hash = details.anchor;
  const path = plainPath(current.pathname);
  if (current.pathname.endsWith("/")) target.pathname += "/";
  if (target.href !== current.href && unsavedEditors.size
    && !window.confirm("当前表单还有未保存的修改。要放弃修改并离开吗？")) return;
  if (path === "/workspace" || path.startsWith("/workspace/")) {
    if (target.href !== current.href) window.history.pushState(null, "", target);
    window.dispatchEvent(new Event(navigationEvent));
    window.scrollTo(0, 0);
    document.getElementById("product-content")?.focus({ preventScroll: true });
    return;
  }
  window.location.assign(target);
}

export const caseGuide = [
  { id: "evidence", pane: "profile", title: "核对一条经历", task: "打开一条示例经历的原文，核对林澈实际做过什么。" },
  { id: "job", pane: "matching", title: "判断一个岗位", task: "展开一条待核实或确认缺口的理由。" },
  { id: "schedule", pane: "growth", title: "安排学习", task: "预览并保存一个排期版本。你也可以选一项实践任务。" },
  { id: "report", pane: "report", title: "带走报告", task: "下载一份已保存的 Markdown 报告。" },
  { id: "resume", pane: "dossier", title: "检查简历", task: "从产出预览打开已保存的个人简历版本。" },
  { id: "followup", pane: "applications", title: "记录下一次跟进", task: "新建或更新一条虚构投递，查看保存后的跟进日期。" },
] as const;
