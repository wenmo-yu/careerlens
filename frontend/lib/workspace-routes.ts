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
  if (path === "/workspace") {
    // 总览页上的深链参数（/workspace?analysis=… 等）指向具体分区，优先于总览本身。
    if (url.searchParams.get("report")) return "report";
    if (url.searchParams.get("proposal")) return "profile";
    if (url.searchParams.get("savedJob") || url.searchParams.get("requirement")) return "matching";
    if (url.searchParams.get("application")) return "applications";
    if (url.searchParams.get("goal") || url.searchParams.get("action")) return "growth";
    if (url.searchParams.get("analysis")) return "matching";
    const id = url.hash.slice(1);
    if (id === "tracking") return "applications";
    if (id === "outputs" || id === "dossier") return "dossier";
    if (id === "import-form" || id === "sources") return "profile";
    if (entries.some((entry) => entry.id === id)) return id as WorkspacePane;
    return "home";
  }
  // F1: 先按路径匹配分区，再考虑查询参数。
  // /workspace/growth?savedJob=… 属于「目标与学习计划」，不能因 savedJob 参数判成岗位匹配页。
  const match = entries.filter((entry) => entry.href.split("?")[0] === path);
  if (match.length) {
    return match.find((entry) => {
      const query = entry.href.split("?")[1];
      return query && new URLSearchParams(query).get("tab") === url.searchParams.get("tab");
    })?.id ?? match[0].id;
  }
  // 未知路径兜底：仍按参数猜测一次，避免旧深链直接落回总览。
  if (path.startsWith("/workspace")) {
    if (url.searchParams.get("report")) return "report";
    if (url.searchParams.get("proposal")) return "profile";
    if (url.searchParams.get("savedJob") || url.searchParams.get("requirement")) return "matching";
    if (url.searchParams.get("application")) return "applications";
    if (url.searchParams.get("goal") || url.searchParams.get("action")) return "growth";
    if (url.searchParams.get("analysis")) return "matching";
  }
  return "home";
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
  { id: "evidence", pane: "profile", title: "核对一条经历", task: "打开林澈一段经历的原文，核对实际做过什么。",
    lesson: { label: "06 写入第一条证据", href: "https://wenmo-yu.github.io/careerlens/#/tutorials/06-%E5%86%99%E5%85%A5%E7%AC%AC%E4%B8%80%E6%9D%A1%E8%AF%81%E6%8D%AE.md" } },
  { id: "job", pane: "matching", title: "判断一个岗位", task: "展开一条待核实或确认缺口的理由。",
    lesson: { label: "23 匹配分与缺口", href: "https://wenmo-yu.github.io/careerlens/#/tutorials/23-%E5%8C%B9%E9%85%8D%E5%88%86%E4%B8%8E%E7%BC%BA%E5%8F%A3.md" } },
  { id: "schedule", pane: "growth", title: "安排学习", task: "预览并保存一个排期版本。你也可以选一项实践任务。",
    lesson: { label: "24 学习排期改一个变量看计划怎么变", href: "https://wenmo-yu.github.io/careerlens/#/tutorials/24-%E5%AD%A6%E4%B9%A0%E6%8E%92%E6%9C%9F%E6%94%B9%E4%B8%80%E4%B8%AA%E5%8F%98%E9%87%8F%E7%9C%8B%E8%AE%A1%E5%88%92%E6%80%8E%E4%B9%88%E5%8F%98.md" } },
  { id: "report", pane: "report", title: "带走报告", task: "下载一份已保存的 Markdown 报告。",
    lesson: { label: "49 里程碑 M6 完整演示", href: "https://wenmo-yu.github.io/careerlens/#/tutorials/49-%E9%87%8C%E7%A8%8B%E7%A2%91M6%E5%AE%8C%E6%95%B4%E4%BA%A7%E5%93%81%E6%BC%94%E7%A4%BA.md" } },
  { id: "resume", pane: "dossier", title: "检查简历", task: "从产出预览打开已保存的个人简历版本。",
    lesson: { label: "56 讲清楚这个项目", href: "https://wenmo-yu.github.io/careerlens/#/tutorials/56-%E8%AE%B2%E6%B8%85%E6%A5%9A%E8%BF%99%E4%B8%AA%E9%A1%B9%E7%9B%AE.md" } },
  { id: "followup", pane: "applications", title: "记录下一次跟进", task: "新建一条虚构投递，保存后可继续更新阶段与跟进日期。",
    lesson: { label: "49 里程碑 M6 完整演示", href: "https://wenmo-yu.github.io/careerlens/#/tutorials/49-%E9%87%8C%E7%A8%8B%E7%A2%91M6%E5%AE%8C%E6%95%B4%E4%BA%A7%E5%93%81%E6%BC%94%E7%A4%BA.md" } },
] as const;

export function caseGuideHref(pane: (typeof caseGuide)[number]["pane"]) {
  const target = new URL(workspaceHref(pane), "http://localhost");
  target.searchParams.set("demo", "1");
  target.searchParams.set("guide", "1");
  return target.pathname + target.search;
}
