"use client";

import dynamic from "next/dynamic";
import { ImportResultCard } from "@/components/import-result-card";
import { AssessmentCard } from "@/components/assessment-card";
import { CareerDocuments } from "@/components/career-documents";
import { ImportHub } from "@/components/import-hub";
import { CapabilityCards, ProfileModes } from "@/components/profile-enhancements";
import { CourseCatalog, LearningBoard, LearningEvidenceCandidates, RoleSuggestions } from "@/components/learning-board";
import { EvidenceTimeline, ProfileRadar, SkillMatrix } from "@/components/profile-insights";
import { ProfileVisuals } from "@/components/profile-visual";
import { EvidenceInsights } from "@/components/evidence-insights";
import { DocumentShowcase } from "@/components/document-showcase";
import { PaneOverview, type Metric } from "@/components/pane-overview";
import { ProjectPracticeRecommendations } from "@/components/project-practice-recommendations";
import { EvidenceReference, matchStatus, ReportOverview, ScoreBreakdown } from "@/components/score-breakdown";
import { RunCenter } from "@/components/run-center";
import { GoalPanel, ApplicationPanel } from "@/components/career-tracking";
import { WorkspaceHome, SchedulePreview } from "@/components/workspace-home";
import { WorkspaceTabs, useWorkspaceView } from "@/components/site-sidebar";
import { recordGuideStep, useCaseGuide } from "@/lib/demo-guide";
import { caseGuide, openWorkspacePane, siteHref, workspaceHref } from "@/lib/workspace-routes";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  SESSION_CHANGE, clearAccessToken, getEvaluationRuns, getObservabilitySummary,
  getWorkspaceSession, listAssessmentResults, registerOwner, runBenchmarkRegression, setAccessToken,
  workspaceRequestSignal,
  type AssessmentResult, type EvaluationRun, type LearningPlanStep, type ObservabilitySummary,
  type JobSelfAssessment, type Match, type SavedJob, type WorkspaceSession,
} from "@/lib/api";
import { useWorkspace } from "@/lib/use-workspace";
import { DEMO_INTRO_KEY, enterDemoCase, useDemoMode, useLocalWorkspaceUser } from "@/lib/local-workspace";
import { caseStorageWarning, publicDemoForced } from "@/lib/demo-case";
import { CareerCopilot } from "@/components/career-copilot";
import { EmptyState, StatusPill, type StatusTone } from "@/components/product/status";

const AgentWorkspace = dynamic(() => import("@/components/agent-workspace"));
const DesktopSettings = dynamic(() => import("@/components/desktop-settings"));

export default function CareerWorkspace() {
  // 案例状态完全由 sessionStorage 决定，渲染期不写任何标记，
  // 避免 React 重渲染把刚退出时清掉的状态重新写回。
  const demoUser = useLocalWorkspaceUser();
  const storedDemo = useDemoMode();
  const [session, setSession] = useState<WorkspaceSession | null>(null);
  const [revision, setRevision] = useState(0);
  const [connectionError, setConnectionError] = useState("");
  const [connectionNotice, setConnectionNotice] = useState("");
  const [connecting, setConnecting] = useState(false);
  const { pane } = useWorkspaceView();
  const independentPage = pane === "agent" || pane === "settings";
  // 案例状态以 sessionStorage 为唯一来源；切换分区（含整页导航）都不会误关。
  const demoActive = storedDemo;

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("demo") === "1") enterDemoCase();
  }, []);

  useEffect(() => {
    function resetSession() {
      setSession(null);
      setConnectionError("");
      setRevision((version) => version + 1);
    }
    window.addEventListener(SESSION_CHANGE, resetSession);
    return () => window.removeEventListener(SESSION_CHANGE, resetSession);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    if (independentPage) return;
    void getWorkspaceSession(controller.signal).then((verified) => {
      if (controller.signal.aborted) return;
      setSession(verified);
      if (window.sessionStorage.getItem("careerlens-exit-notice") === "1") {
        window.sessionStorage.removeItem("careerlens-exit-notice");
        setConnectionNotice("已退出林澈案例，现在显示你自己的工作区。");
      }
    }, (error: unknown) => {
      if (!controller.signal.aborted) {
        setConnectionError(error instanceof Error ? error.message : "无法连接工作台。");
      }
    });
    return () => controller.abort();
  }, [revision, independentPage]);

  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = String(new FormData(event.currentTarget).get("token") ?? "").trim();
    if (!token) return;
    event.currentTarget.reset();
    setConnectionNotice("");
    setAccessToken(token);
  }

  async function bootstrap(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const signal = workspaceRequestSignal();
    setConnecting(true);
    setConnectionError("");
    try {
      const created = await registerOwner(
        String(values.get("user_id") || demoUser), String(values.get("secret") ?? ""),
      );
      if (signal.aborted) return;
      form.reset();
      setConnectionNotice("凭证已创建并保存在本次浏览器会话。");
      setAccessToken(created.token);
    } catch (error) {
      if (!signal.aborted) {
        setConnectionError(error instanceof Error ? error.message : "创建凭证失败。");
      }
    } finally {
      setConnecting(false);
    }
  }

  const demo = !!session && !session.user_id && (
    session.mode === "disabled" || (session.mode === "optional" && !session.can_operate)
  );
  const userId = session?.user_id ?? (demo ? demoUser : "");

  if (pane === "agent") return <AgentWorkspace />;
  if (pane === "settings") return <DesktopSettings />;

  return <main className="site-page workspace-page">
    <section className="identity-bar" aria-label="工作台身份">
      {session && (session.user_id || session.mode !== "disabled" && session.can_operate) && !demo &&
        <button type="button" className="secondary" onClick={clearAccessToken}>退出会话</button>}
      {session && session.mode !== "disabled" && !session.user_id && !session.can_operate &&
        <form className="identity-login" onSubmit={login}>
          <label>访问令牌<input name="token" type="password" required /></label>
          <button type="submit">连接工作台</button>
        </form>}
      {session?.registration_enabled && !session.user_id && session.mode !== "disabled" &&
        <details className="identity-advanced"><summary>首次部署：创建 Owner Token</summary>
          <form onSubmit={bootstrap}>
            <label>账号标识<input name="user_id" required maxLength={128} /></label>
            <label>注册密钥<input name="secret" type="password" autoComplete="off" /></label>
            <button type="submit" disabled={connecting}>创建并连接</button>
          </form>
        </details>}
      {publicDemoForced() && <p className="public-demo-notice" role="status">
        林澈案例演示模式 · 所有数据均为虚构且只保存在本窗口；不连接任何后端或模型服务。
      </p>}
      {!session && !connectionError && <p role="status">正在确认工作台身份…</p>}
      {connectionError && <p role="alert">{connectionError} <button type="button" className="secondary"
        onClick={() => { setConnectionError(""); setRevision((version) => version + 1); }}>重试</button></p>}
      {connectionError && <div className="connection-options">
        <a href={siteHref("/start")}>查看本地启动说明</a>
        <a href={siteHref("/workspace?demo=1")}>先试用林澈案例</a>
      </div>}
      {connectionNotice && <p role="status">{connectionNotice}</p>}
    </section>
    {session && userId.trim() && <WorkspaceContent
      key={`${revision}:${userId}:${demoActive}`} userId={userId} canOperate={session.can_operate} demo={demo}
      demoActive={demoActive}
      onDeleted={(message) => {
        setConnectionNotice(message);
        clearAccessToken();
      }}
    />}
    {session?.can_operate && !demo && !userId && <OperationsOnly key={revision} />}
    <footer className="workspace-footer">
      <a href={siteHref("/start")}>打开帮助</a><a href={siteHref("/learn")}>开发学习中心</a>
    </footer>
  </main>;
}

function WorkspaceContent({ userId, canOperate: propCanOperate, demo, demoActive,
  onDeleted }: {
  userId: string;
  canOperate: boolean;
  demo: boolean;
  demoActive: boolean;
  onDeleted: (message: string) => void;
}) {
  // 案例模式用预设数据把全部分区填满，因此按“可操作”渲染治理分区。
  const canOperate = propCanOperate || demo;
  const [selectedJobIds, setSelectedJobIds] = useState<string[]>([]);
  const [savedSearch, setSavedSearch] = useState(demoActive ? "Agent" : "");
  const [historySearch, setHistorySearch] = useState(demoActive ? "AI Agent" : "");
  const [savedEdit, setSavedEdit] = useState<SavedJob | null>(null);
  const [assessmentChoices, setAssessmentChoices] = useState<AssessmentResult[] | null>(null);
  const [selectedAssessmentIds, setSelectedAssessmentIds] = useState<string[]>([]);
  const [budgetSuggestion, setBudgetSuggestion] = useState<{ planId: string; hours: number } | null>(null);
  const [documentsVersion, setDocumentsVersion] = useState(0);
  const location = useWorkspaceView();
  const { pane: activePane, guided, anchor } = location;
  useEffect(() => {
    if (anchor) document.getElementById(anchor)?.scrollIntoView({ block: "start" });
  }, [activePane, anchor]);
  // 外部深链（如 /workspace#profile）按 hash 滚到对应分区。
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash || hash === anchor) return;
    const timer = window.setTimeout(() => {
      document.getElementById(hash)?.scrollIntoView({ block: "start" });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [activePane, anchor]);
  const workspace = useWorkspace(userId, canOperate, onDeleted, demoActive, location, activePane);
  const {
    recordAvailable, recordError, retryRecord, learningPlan, applySchedule, addCaseEvidence,
    evidenceText, setEvidenceText, profile, overview, evidenceList, jobTitle, setJobTitle, jdText, setJdText, weeklyHours, setWeeklyHours, education, setEducation, confirmedGaps, setConfirmedGaps, analysis, analysisChanged, roleSuggestions, courses, savedJobs, savedJobView, savedJobTitle, setSavedJobTitle, report, memoryInput, setMemoryInput, proposal, evaluation, telemetry, deleteEvidenceId, setDeleteEvidenceId, accountDeletionConfirm, setAccountDeletionConfirm, auditEvents, busy, notice, setNotice, resourceStatus, retryResources, browserDraft, setBrowserDraft, selectedCaptureItems, setSelectedCaptureItems, latestRun, importResult, setImportResult, tasksVersion, openRunResult, handleBuildProfile, handleJob, handleSaveJob, handleCompareJobs, handleOpenJob, jobComparison, savedFilter, setSavedFilter, handleEditSavedJob, handleDeleteSavedJob, jobHistory, loadJobHistory, handleRecommendRoles, planProgress, handleProgress, handleReport, handleReportRevision, handleReportDownload, handleProposal, handleDecision, handleBilibili, handleWeibo, handleBrowserCapture, handleConfirmBrowserCapture, handleMedia, handleDocument, handleEvaluation, handleExport, handleLoadAudit, handleDeleteEvidence, handleDeleteEvidenceById, handleDeleteAccount, skills,
  } = workspace;
  const { focusedRequirement, focusedApplication, focusedGoalId } = workspace;
  // A2: the server projection decides whether an analysis can drive current
  // actions; the form comparison only describes an unsaved local draft.
  const serverAnalysisHistorical = analysis?.availability?.freshness === "historical";
  const availabilityUnknown = Boolean(analysis && !analysis.availability);
  const currentAnalysis = analysisChanged || serverAnalysisHistorical || availabilityUnknown
    ? null : analysis;
  // a saved analysis remains readable as history; only current actions are gated.
  const historyAnalysis = serverAnalysisHistorical || availabilityUnknown ? analysis : null;
  const planWeeks = Math.max(1, ...(learningPlan?.effective_schedule?.stages ?? currentAnalysis?.learning_path ?? []).map(
    (step) => (step.start_week ?? 1) + step.weeks - 1,
  ));
  const demoMode = demoActive;
  const storageWarning = demoMode && caseStorageWarning();
  const guideIndex = demoMode && guided ? caseGuide.findIndex((step) => step.pane === activePane) : -1;
  // 引导第 2/4 步的目标入口不在首屏：进入对应页时滚到目标附近，减少盲滚。
  const guideReceipts = useCaseGuide();
  useEffect(() => {
    if (!demoMode || !guided || guideIndex < 0) return;
    const step = caseGuide[guideIndex];
    if (guideReceipts[step.id]?.status === "done") return;
    const timer = window.setTimeout(() => {
      if (step.id === "job") document.querySelector('.match-row:not(.head) details > summary')
        ?.scrollIntoView({ block: "center" });
      if (step.id === "report") document.querySelector("#report .report-actions")
        ?.scrollIntoView({ block: "center" });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [demoMode, guided, guideIndex, guideReceipts]);

  const goPane = openWorkspacePane;

  return (
    <>
      {!demoMode && <CaseLauncher onEnter={() => {
        enterDemoCase();
        window.sessionStorage.setItem(DEMO_INTRO_KEY, "done");
        window.location.assign(new URL(siteHref("/workspace?demo=1"), window.location.href));
      }} />}
      {storageWarning && <p className="workspace" role="status">{storageWarning}</p>}
      <WorkspaceTabs pane={activePane} canOperate={canOperate} caseMode={demoMode} />
      {guideIndex >= 0 && <CaseGuideProgress index={guideIndex} />}
      {activePane === "home" && <WorkspaceHome userId={userId} caseMode={demoMode}
        profile={profile} evidenceCount={evidenceList.length} analysis={currentAnalysis} report={report}
        planProgress={planProgress} canOperate={canOperate} onNavigate={goPane}
        focusedGoalId={focusedGoalId} />}
      {!recordAvailable && <p className="workspace" role="status">正在读取所选记录…</p>}
      {recordError && <p className="workspace" role="alert">{recordError}{" "}
        <button className="secondary" type="button" onClick={retryRecord}>重新读取</button></p>}
      {notice && <div className={`notice ${notice.kind}`} role="status">{notice.text}</div>}
      {latestRun && activePane !== "runs" && <div className="workspace">
        <button type="button" className="secondary" onClick={() => goPane("runs")}>查看后台任务</button>
      </div>}
      {(resourceStatus.loading || resourceStatus.errors.length > 0) && <div className="workspace resource-feedback">
        {resourceStatus.loading && <p role="status">正在读取工作台资料…</p>}
        {resourceStatus.errors.length > 0 && <p role="alert">
          {resourceStatus.errors.join("、")}读取失败。 <button type="button" className="secondary"
            onClick={retryResources}>重试读取</button>
        </p>}
      </div>}
      <Pane id="profile" active={activePane === "profile"}>
      <section className="workspace" id="profile">
        <div className="section-heading">
          <div><h1>个人档案</h1></div>
          <p>从经历材料建立可回查的技能画像，再按需核对原文与展示设置。</p>
        </div>
        <h2 className="sr-only">画像导入与核对</h2>
        {importResult && <ImportResultCard result={importResult} onDismiss={() => setImportResult(null)}
          onDeleteEvidence={(id) => {
            // F3: 真正删除证据并复用统一的删除数据流，删除后同步移除卡内条目。
            if (!window.confirm("确认删除这条 Evidence？关联的解析块、Wiki 专题和版本也可能被删除。")) return;
            void workspace.handleDeleteEvidenceById(id).then(() => {
              setImportResult((current) => current ? {
                ...current,
                items: current.items?.filter((item) => item.id !== id),
                evidenceIds: current.evidenceIds?.filter((value) => value !== id),
              } : current);
            });
          }} />}
        <div className="two-column">
          {demoMode ? <section id="import-form" className="panel input-panel" aria-label="林澈的经历">
            <h3>林澈的经历</h3>
            <p>展开原文核对能力来源。林澈的成果可以加入本窗口的资料，供练习引用。</p>
            {evidenceList.slice(0, 4).map((item) => <EvidenceReference key={item.id} id={item.id}
              label={item.source_name} onOpened={(id) => recordGuideStep("evidence", id)} />)}
            <button type="button" disabled={busy !== null} onClick={addCaseEvidence}>添加林澈的成果</button>
            <details><summary>查看已收录的 GitHub 示例</summary>
              <EvidenceReference id="ev-lc-05" label="CareerLens 仓库简介" onOpened={(id) => recordGuideStep("evidence", id)} />
              <p>仓库简介能说明项目做了什么，个人贡献需要另外核对。</p>
            </details>
          </section> : <form id="import-form" className="panel input-panel" onSubmit={handleBuildProfile}>
            <div className="form-intro"><span>STEP 01 / 从一段经历开始</span>
              <h3>写下你做过的项目或工作</h3>
              <p>不用写完整简历。先写一段自己熟悉的项目描述，系统会抽成带证据引用的技能画像。</p>
            </div>
            <label>个人经历与自述<textarea rows={5}
              placeholder="例如：用 FastAPI 做了一个检索接口，把文档切块后存入 Qdrant，并用 LangGraph 编排多轮问答……"
              value={evidenceText} onChange={(event) => setEvidenceText(event.target.value)} required /></label>
            <div className="import-form-actions">
              <button disabled={busy !== null}>{busy === "profile" ? "正在构建…" : "导入并生成画像"}<span>↗</span></button>
              <button type="button" className="secondary" onClick={() => handleBuildProfile()}
                disabled={busy !== null || (profile?.freshness?.status === "needs_evidence" && evidenceList.length === 0)}>
                根据已导入的资料更新画像
              </button>
            </div>
            {profile?.freshness?.status === "needs_evidence" && <small>请先导入可读资料。扫描件有待 OCR 时可以另传带文字层的文件。</small>}
            {(["stale", "needs_build", "legacy_unknown"] as const).some((status) => status === profile?.freshness?.status)
              && <small>资料尚未纳入当前画像。更新后可用于岗位技能分析。</small>}
          </form>}
          <div className="panel profile-panel">
            <div className="panel-title"><h3>技能画像</h3><span>{profile ? `${profile.count} 项技能` : "待导入"}</span></div>
            {skills.length ? <div className="skill-list" tabIndex={0} role="region" aria-label="画像技能明细">{skills.map((skill) => (
              <article key={skill.id}>
                <div><strong>{skill.name}</strong><small>{skill.evidence_ids.length} 条证据</small></div>
                <LevelScale level={skill.level} />
                <span className="skill-meta">等级 {skill.level}/5<em>可信度{confidenceBand(skill.confidence)}</em></span>
              </article>
            ))}</div> : (
              <Empty
                text="导入经历后，这里会显示带等级、证据条数与 Evidence ID 的技能画像。"
                action={<a className="empty-action" href="#import-form">填入第一段经历 ↑</a>}
              />
            )}
            {skills.length > 0 && <p className="profile-score-note">刻度是抽取器给出的等级（1–5）；可信度只分高/中/低三档，因为同分证据的细微差别不可信。两者都不是“具备该能力”的概率，请结合 Evidence 原文核对。</p>}
          </div>
        </div>
        {profile ? (
          <>
            <details className="profile-fold">
              <summary>证据覆盖与原文回查</summary>
              <ProfileVisuals profile={profile} overview={overview} />
            </details>
            <details className="profile-fold">
              <summary>画像分布与技能矩阵</summary>
              <div className="insight-grid">
                <ProfileRadar profile={profile} />
                <SkillMatrix profile={profile} />
              </div>
            </details>
            <details className="profile-fold">
              <summary>证据分布、时间线与能力卡</summary>
              <EvidenceInsights evidence={evidenceList} profile={profile} analysis={currentAnalysis} />
              <div className="insight-grid insight-grid-single"><EvidenceTimeline evidence={evidenceList} /></div>
              <CapabilityCards profile={profile} evidence={evidenceList} />
            </details>
          </>
        ) : (
          <div className="insight-placeholder">
            <strong>导入第一段经历后，这里会生成画像洞察</strong>
            <p>包括能力雷达、证据覆盖度、技能矩阵与证据时间线；每个条目都绑定可回看原文的 Evidence。能力卡只在有证据支撑时出现。</p>
          </div>
        )}
        <details className="profile-fold">
          <summary>展示设置与面试故事</summary>
        <ProfileModes userId={userId} demo={demoMode} onNotice={(text) => setNotice({ kind: "ok", text })} />
        {!demoMode && <div className={`memory-panel${proposal ? " has-proposal" : ""}`}>
          <div><span>HUMAN IN THE LOOP</span><h3>长期画像纠正</h3><p>模型只生成变更草案；只有你确认后，系统才把它作为新证据写入画像。</p></div>
          <form onSubmit={handleProposal}><textarea aria-label="需要核对的长期信息" rows={3} value={memoryInput} onChange={(event) => setMemoryInput(event.target.value)} required /><button disabled={busy !== null}>{busy === "proposal" ? "解析中…" : "生成变更草案"}</button></form>
          {proposal && <div className={`proposal ${proposal.status}`}><b>{proposal.status === "pending" ? "等待确认" : proposal.status === "approved" ? "已写入" : "已拒绝"}</b>{proposal.changes.map((change, index) => <p key={`${change.name}-${index}`}><code>{change.action}</code> {change.category} · {change.name}</p>)}{proposal.status === "pending" && <div><button type="button" onClick={() => handleDecision(true)} disabled={busy !== null}>确认写入</button><button type="button" className="secondary" onClick={() => handleDecision(false)} disabled={busy !== null}>拒绝</button></div>}</div>}
        </div>}
        </details>
        {demoMode && <p className="insight-note">案例使用已备好的虚构经历。处理自己的文件时，请打开本地工作区。</p>}
        {!demoMode && <details className="workspace-source-panel" id="sources"><summary>上传文件或补充其他来源</summary>
        <ImportHub userId={userId} onImported={retryResources}
          onNotice={(text) => setNotice({ kind: "ok", text })} />
        <div className="connector-strip">
          <div><span>IMPORT HUB / 用户主动提供</span><h3>从个人数据源继续补充证据</h3><p>只支持用户上传文件、平台导出文件与当前页手动采集；不读取 Cookie、不自动翻页、不后台爬取。点赞/收藏/关注只作兴趣线索，不会变成能力事实。</p></div>
          <label className="upload-card"><b>Bilibili Export</b><small>JSON · 视频标题 / 简介 / 字幕 / 标签</small><input type="file" accept="application/json,.json" onChange={handleBilibili} disabled={busy !== null} /><i>{busy === "bilibili" ? "导入中…" : "选择导出文件 ↗"}</i></label>
          <label className="upload-card"><b>Weibo Export</b><small>JSON / CSV · 正文 / 话题 / 转发 / 时间</small><input type="file" accept="application/json,text/csv,.json,.csv" onChange={handleWeibo} disabled={busy !== null} /><i>{busy === "weibo" ? "导入中…" : "选择导出文件 ↗"}</i></label>
          <label className="upload-card"><b>Browser Capture</b><small>B站 / 微博 / 抖音 / 掘金 / CSDN / 知乎 / 小红书 / GitHub · 发布/贡献=自报，互动=兴趣线索 · JSON</small><input type="file" accept="application/json,.json" onChange={handleBrowserCapture} disabled={busy !== null} /><i>{busy === "browser-preview" ? "读取中…" : "选择采集文件并核对 ↗"}</i></label>
          <label className="upload-card"><b>OCR / ASR</b><small>PNG / JPG / MP3 / WAV / MP4 / WEBM</small><input type="file" accept="image/*,audio/*,video/*" onChange={handleMedia} disabled={busy !== null} /><i>{busy === "media" ? "解析中…" : "选择媒体文件 ↗"}</i></label>
          <label className="upload-card"><b>文档 · PDF / Word .docx / 表格</b><small>PDF / DOCX / XLSX / TXT / MD / CSV · 保留页码与表格；扫描页需 OCR，旧 .doc 请另存为 .docx 或带文字层 PDF</small><input type="file" accept=".pdf,.docx,.xlsx,.txt,.md,.markdown,.csv,.tsv" onChange={handleDocument} disabled={busy !== null} /><i>{busy === "document" ? "解析中…" : "选择文档 ↗"}</i></label>
          <label className="upload-card"><b>HTML / 导出 ZIP</b><small>网页另存为 HTML、个人数据下载 ZIP · 只本地解析，不联网、不登录平台</small><input type="file" accept=".html,.htm,.zip" onChange={handleDocument} disabled={busy !== null} /><i>{busy === "document" ? "解析中…" : "选择导出文件 ↗"}</i></label>
        </div>
        {browserDraft && <div className="capture-review" aria-label="页面采集审核">
          <div className="capture-review-head">
            <div><span>REVIEW BEFORE IMPORT</span><h3>核对页面采集内容</h3><p>目标用户：{browserDraft.userId} · {browserDraft.capture.platform} / {browserDraft.capture.kind} · 已选 {selectedCaptureItems.length} / {browserDraft.capture.items.length} 条</p></div>
            <div className="capture-review-actions"><button type="button" className="secondary" onClick={() => setSelectedCaptureItems(browserDraft.capture.items.map((_, index) => index))}>全选</button><button type="button" className="secondary" onClick={() => setSelectedCaptureItems([])}>全不选</button></div>
          </div>
          <p className="capture-review-note">只导入勾选的条目。请核对内容确实来自自己的页面，且没有不希望保存的文字。发布内容按用户自报处理；点赞、收藏与关注仅用于兴趣线索。</p>
          <div className="capture-review-list">{browserDraft.capture.items.map((item, index) => <label key={`${item.url}-${index}`} className="capture-review-item">
            <input type="checkbox" checked={selectedCaptureItems.includes(index)} onChange={(event) => setSelectedCaptureItems((current) => event.target.checked ? [...current, index] : current.filter((value) => value !== index))} />
            <span><strong>{item.title || `条目 ${index + 1}`}</strong><small>{item.text.slice(0, 240)}</small><em>{item.url}</em></span>
          </label>)}</div>
          <div className="capture-review-actions"><button type="button" onClick={handleConfirmBrowserCapture} disabled={busy !== null || selectedCaptureItems.length === 0}>{busy === "browser-capture" ? "导入中…" : `确认导入 ${selectedCaptureItems.length} 条`}</button><button type="button" className="secondary" disabled={busy !== null} onClick={() => { setBrowserDraft(null); setSelectedCaptureItems([]); setNotice({ kind: "ok", text: "已取消，本次采集内容没有写入。" }); }}>取消</button></div>
        </div>}
          </details>}
      </section>
      </Pane>

      <Pane id="matching" active={activePane === "matching"}>
      <section className="workspace dark-section" id="matching">
        <div className="section-heading light">
          <div><h1>岗位逐项匹配</h1></div>
          <p>逐项识别岗位要求，与带证据引用的职业画像对照。</p>
        </div>
        <h2 className="sr-only">岗位匹配结果与下一步</h2>
        {demoMode && <p className="workspace-case-note">林澈案例 · 可切换两份案例岗位。要调整每周时间，请到「学习与成长」重排。</p>}
        <form className="jd-form" onSubmit={handleJob}>
          <div className="jd-fields">
            <label>岗位名称<input value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} readOnly={demoMode} required /></label>
            {!demoMode && <label className="hours">每周学习小时<input type="number" min="1" max="80" value={weeklyHours} onChange={(event) => setWeeklyHours(Number(event.target.value))} /></label>}
            <label className="wide">岗位描述<textarea rows={4} value={jdText} onChange={(event) => setJdText(event.target.value)} readOnly={demoMode} required /></label>
            {!demoMode && <details className="wide">
              <summary>补充自己确认过的信息（可选）</summary>
              <label>最高学历<select value={education ?? ""} onChange={(event) =>
                setEducation(event.target.value as JobSelfAssessment["education"])}>
                <option value="">暂不填写</option><option value="associate">大专</option>
                <option value="bachelor">本科</option><option value="master">硕士</option>
                <option value="doctorate">博士</option>
              </select></label>
              <label>我确定还没掌握的岗位技能<input value={confirmedGaps} maxLength={1600}
                onChange={(event) => setConfirmedGaps(event.target.value)} placeholder="例如 Docker、SQL" /></label>
            </details>}
            <button disabled={busy !== null}>{busy === "job" ? "处理中…" : demoMode ? "查看案例岗位" : "分析匹配度"}</button>
          </div>
          <div className="score-card">
            <span>证据支持的匹配</span>
            <strong>{currentAnalysis?.skill_match_score != null
              ? <>{currentAnalysis.skill_match_score}<small>%</small></>
              : <span className="score-empty">{currentAnalysis?.score_applicable === false
                ? "本次无技能分" : currentAnalysis ? "历史分析" : "待分析"}</span>}</strong>
            <p>{analysisChanged ? "岗位输入已变化，请重新分析。"
              : historyAnalysis ? "服务端资料或可用性已变化，此记录仅供历史查看，请重新分析。"
              : currentAnalysis?.report.recommendation ?? "完成画像后提交岗位描述"}</p>
            {historyAnalysis && <small className="score-disclaimer">
              历史分析 {historyAnalysis.id.slice(0, 8)} · 原分数 {historyAnalysis.score}
              {historyAnalysis.availability?.freshness_reasons.length
                ? ` · ${historyAnalysis.availability.freshness_reasons.join("、")}` : " · 可用性待校验"}
            </small>}
            {currentAnalysis && <small className="score-disclaimer">
              规则匹配分，不是录用概率
              {currentAnalysis.report.required_unknown_count !== undefined && ` · 待核实的必需能力 ${currentAnalysis.report.required_unknown_count} 项`}
            </small>}
          </div>
        </form>
        {currentAnalysis && <ScoreBreakdown analysis={currentAnalysis} focusedRequirementId={focusedRequirement}
          onNavigate={(pane) => goPane(pane)} />}
        {historyAnalysis && <ScoreBreakdown analysis={historyAnalysis} focusedRequirementId={focusedRequirement} />}
        {currentAnalysis && <div className="match-grid">
          <div className="match-table">
            <div className="match-row head"><span>岗位要求</span><span>状态</span><span>证据</span></div>
            {currentAnalysis.matches.map((match, index) => <div className="match-row" key={match.id ?? index}>
              <span>{match.name}<small>{match.priority === "preferred" ? "加分项" : "必需"}{match.alternative_group && " · 同组任选其一"}</small></span>
              <StatusPill tone={matchTone(match)} label={matchStatus(match)} />
              <div>{match.evidence_ids.map((id, index) => <EvidenceReference key={id}
                id={id} label={`证据 ${index + 1}`} />)}
                {match.conflicting_evidence_ids?.map((id) => <EvidenceReference key={id}
                  id={id} label="核对与自陈冲突的旧证据" />)}
                {!match.evidence_ids.length && !match.conflicting_evidence_ids?.length && <span>暂无</span>}
                {(match.status === "unknown" || match.status === "gap") && <details onToggle={(event) => {
                  if (event.currentTarget.open) recordGuideStep("job", match.id ?? match.name);
                }}>
                  <summary>查看 {match.name} 的判断依据</summary>
                  <p>{match.unresolved_group ? "这个条件还需要人工对照招聘原文，再决定要核对哪项能力。"
                    : match.assessment_source === "user_confirmed" ? "已有个人确认的能力缺口，可以按计划补齐。"
                    : "已有材料不足以判断是否满足。先核对原始岗位要求，再决定要补充什么证据。"}</p>
                </details>}
              </div>
            </div>)}
          </div>
          <section className="path-card" aria-label="下一步">
            <h3>下一步</h3>
            <p className="path-disclaimer">{currentAnalysis.learning_path.length
              ? `当前排期约 ${planWeeks} 周 · 每周 ${learningPlan?.effective_schedule?.weekly_hours ?? currentAnalysis.report.weekly_hours ?? weeklyHours} 小时`
              : "先核对待确认的要求，再决定是否补证或学习。"}</p>
            <button type="button" className="secondary" onClick={() => goPane("growth", { analysis: currentAnalysis.id })}>查看学习与成长</button>
            <button type="button" className="secondary" onClick={() => goPane("applications", { analysis: currentAnalysis.id })}>准备投递</button>
          </section>
        </div>}
        {!!currentAnalysis?.report.unplanned_gaps?.length && <p className="insight-note">
          本轮尚未排入学习计划的技能 · {currentAnalysis.report.unplanned_gaps.join("、")}
        </p>}
        <div className="jd-save-row">
          <label>保存当前 JD 用于对比<input value={savedJobTitle} placeholder={jobTitle || "岗位名称"} onChange={(event) => setSavedJobTitle(event.target.value)} /></label>
          <button type="button" onClick={handleSaveJob} disabled={busy !== null}>保存 JD</button>
          <span>可选择两到三份进行对比</span>
        </div>
        <details open><summary>岗位收藏与对比</summary>
          <form className="input-panel" onSubmit={(event) => {
            event.preventDefault();
            setSavedFilter({ q: savedSearch.trim(), offset: 0 });
          }}>
            <label>搜索收藏<input value={savedSearch} maxLength={160}
              onChange={(event) => setSavedSearch(event.target.value)} /></label>
            <button disabled={busy !== null}>查找岗位</button>
          </form>
          {/* F9: 匹配页列表用搜索视图；目标/投递选择器继续用未过滤的 savedJobs。 */}
          {!savedJobView.length && <p>当前页没有匹配的岗位。</p>}
          {!!savedJobView.length && <div className="saved-jobs-grid">
            {savedJobView.slice(0, 10).map((job) => <div key={job.id} className="saved-job-card">
              <label className="saved-job-choice"><input type="checkbox" checked={selectedJobIds.includes(job.id)}
                disabled={busy !== null || (selectedJobIds.length >= 3 && !selectedJobIds.includes(job.id))}
                onChange={(event) => setSelectedJobIds((prior) => event.target.checked
                  ? [...prior, job.id] : prior.filter((id) => id !== job.id))} />{job.title}</label>
              <div className="saved-job-actions">
                <button className="secondary" type="button" disabled={busy !== null}
                  onClick={() => handleOpenJob(job)}>打开 JD</button>
                <button className="secondary" type="button" disabled={busy !== null}
                  onClick={() => setSavedEdit(job)}>编辑收藏</button>
                <button className="secondary" type="button" disabled={busy !== null}
                  onClick={() => {
                    if (window.confirm(`从收藏移除「${job.title}」？`)) void handleDeleteSavedJob(job.id, () => {
                      setSelectedJobIds((prior) => prior.filter((id) => id !== job.id));
                      setSavedEdit((prior) => prior?.id === job.id ? null : prior);
                    });
                  }}>移除收藏</button>
              </div>
            </div>)}
          </div>}
          {savedFilter.offset > 0 && <button type="button" className="secondary" disabled={busy !== null}
            onClick={() => setSavedFilter({ ...savedFilter, offset: savedFilter.offset - 10 })}>上一页收藏</button>}
          {savedJobView.length > 10 && <button type="button" className="secondary" disabled={busy !== null}
            onClick={() => setSavedFilter({ ...savedFilter, offset: savedFilter.offset + 10 })}>下一页收藏</button>}
          {savedEdit && <form className="input-panel" onSubmit={(event) => {
            event.preventDefault();
            void handleEditSavedJob(savedEdit, () => setSavedEdit(null));
          }}>
            <label>收藏标题<input maxLength={255} required value={savedEdit.title}
              onChange={(event) => setSavedEdit({ ...savedEdit, title: event.target.value })} /></label>
            <label>收藏原文<textarea maxLength={40000} required value={savedEdit.jd_text}
              onChange={(event) => setSavedEdit({ ...savedEdit, jd_text: event.target.value })} /></label>
            <label>收藏备注<textarea maxLength={4000} value={savedEdit.notes}
              onChange={(event) => setSavedEdit({ ...savedEdit, notes: event.target.value })} /></label>
            <button disabled={busy !== null}>保存收藏修改</button>
            <button type="button" className="secondary" onClick={() => setSavedEdit(null)}>取消编辑</button>
          </form>}
          {selectedJobIds.length > 0 && <p>已选 {selectedJobIds.length} 份
            <button type="button" className="secondary" disabled={busy !== null}
              onClick={() => setSelectedJobIds([])}>清除选择</button></p>}
          <button type="button" disabled={busy !== null || selectedJobIds.length < 2}
            onClick={() => handleCompareJobs(selectedJobIds)}>对比所选 JD</button>
          {selectedJobIds.length > 0 && selectedJobIds.length < 2 &&
            <small className="insight-note">对比需要先勾选两条以上岗位收藏。</small>}
          {jobComparison.length === selectedJobIds.length && jobComparison.length > 0 &&
            jobComparison.every((job) => selectedJobIds.includes(job.id)) &&
            <div className="role-grid">{jobComparison.map((job) => {
              const comparison = job.analysis;
              return <article key={job.id}>
                <h4>{job.title}</h4>
                {comparison?.freshness === "current" ? <>
                  <p>技能匹配 {comparison.skill_match_score == null ? "无适用技能分" : `${comparison.skill_match_score}%`}</p>
                  <p>技能组有证据 {comparison.coverage.assessed_groups} / {comparison.coverage.total_skill_groups}</p>
                  <p>必需技能待核实 {comparison.required_unknown_count} 项 · 确认缺口 {comparison.required_gap_count} 项</p>
                  <p>必需资格待核实 {comparison.qualification_summary.required_unknown} 项 · 暂不符合 {comparison.qualification_summary.required_not_met} 项</p>
                  {comparison.unresolved_required && <p>有必需条件需对照原文核实。</p>}
                  <p>已排入学习计划 {comparison.estimated_hours} 小时</p>
                  <p>{comparison.recommendation}</p>
                  <a href={siteHref(`/workspace?analysis=${encodeURIComponent(comparison.analysis_id)}#matching`)}>查看分析详情</a>
                </> : <p>{comparison?.freshness === "stale" ? "分析已过期。请打开 JD 重新分析。" : "请打开 JD 并完成岗位分析。"}</p>}
                <details><summary>查看 JD 原文</summary><p style={{ whiteSpace: "pre-wrap" }}>{job.jd_text}</p></details>
              </article>;
            })}</div>}
        </details>
        <details onToggle={(event) => {
          if (event.currentTarget.open && !jobHistory) loadJobHistory();
        }}><summary>岗位分析历史</summary>
          <form className="input-panel" onSubmit={(event) => {
            event.preventDefault();
            loadJobHistory(historySearch.trim());
          }}>
            <label>搜索分析标题<input maxLength={160} value={historySearch}
              onChange={(event) => setHistorySearch(event.target.value)} /></label>
            <button disabled={busy !== null}>查找分析</button>
          </form>
          {jobHistory && <>
            {!jobHistory.items.length && <p>当前页没有岗位分析。</p>}
            <ul>{jobHistory.items.map((item) => <li key={item.id}>
              <button type="button" className="linklike" onClick={() => goPane("matching", { analysis: item.id })}>{item.title}</button>
              {" · "}{item.freshness === "current" ? "当前" : "历史"}{" · "}{item.created_at.slice(0, 10)}
            </li>)}</ul>
            {jobHistory.offset > 0 && <button type="button" className="secondary" disabled={busy !== null}
              onClick={() => loadJobHistory(jobHistory.q, jobHistory.offset - 15)}>上一页分析</button>}
            {jobHistory.has_more && <button type="button" className="secondary" disabled={busy !== null}
              onClick={() => loadJobHistory(jobHistory.q, jobHistory.offset + 15)}>下一页分析</button>}
          </>}
        </details>
        <div className="role-actions">
          <button type="button" onClick={handleRecommendRoles} disabled={busy !== null}>{busy === "roles" ? "生成中…" : "查看相邻职业方向"}</button>
          <small>方向来自本地教学模板；理由必须回到真实技能与证据，不使用人格测评结果排序。</small>
        </div>
        <RoleSuggestions rows={roleSuggestions} />
        <CourseCatalog courses={courses} />
      </section>
      </Pane>

      <Pane id="dossier" active={activePane === "dossier"}>
      <PaneOverview kicker="DOSSIER OVERVIEW / 档案概览" title="档案是产出的唯一来源"
        summary="先确认经历，再从档案生成简历和自我介绍；每条都保留来源。"
        metrics={([
          { label: "证据条目", value: evidenceList.length, hint: "可起草资料", tone: "brand" },
          { label: "画像条目", value: profile?.count ?? 0, hint: "项", tone: "good" },
          { label: "岗位分析", value: analysis ? 1 : 0, hint: analysis?.title ?? "尚未分析", tone: "brand" },
          { label: "已确认缺口", value: confirmedGaps.split(/[,，、\n]+/).filter(Boolean).length, hint: "项", tone: "warn" },
        ] satisfies Metric[])} />
      {/* F7: 产出保存/删除后通知展示区重新读取最新版本。 */}
      <DocumentShowcase userId={userId} demo={demoMode} refreshKey={documentsVersion} />
      <CareerDocuments userId={userId} evidence={evidenceList}
        analysisId={currentAnalysis?.id} onDossierSaved={retryResources}
        onVersionsChanged={() => setDocumentsVersion((version) => version + 1)} />
      </Pane>

      <Pane id="report" active={activePane === "report"}>
      <section className="workspace report-section" id="report">
        <div className="section-heading">
          <div><h1>完整职业报告</h1></div>
          <p>将画像、岗位证据、能力缺口和学习路线固化为可追溯版本。</p>
        </div>
        <PaneOverview kicker="REPORT OVERVIEW / 报告概览" title="报告现在说到哪一步"
          summary="按固定八章固化结论；版本号、Provider 与证据引用都会保留。"
          metrics={([
            { label: "报告版本", value: report ? `v${report.version}` : "—", hint: report?.title ?? "尚未生成", tone: "brand" },
            { label: "证据引用", value: report?.content.referenced_evidence_ids.length ?? 0, hint: "条 Evidence", tone: "good" },
            { label: "核心能力", value: report?.content.core_capabilities.length ?? 0, hint: "项已入报告", tone: "brand" },
            { label: "行动建议", value: report?.content.action_plan.length ?? 0, hint: "条下一步", tone: "good" },
          ] satisfies Metric[])} />
        <div className="report-shell">
          <div className="report-intro">
            <span>REPORT BUILDER</span>
            <h3>{report?.title ?? "等待岗位分析"}</h3>
            <p>{report?.content.executive_summary ?? "先完成目标 JD 分析，再生成八个固定章节的职业报告。模型只负责在证据边界内润色；不可用时自动生成确定性版本。"}</p>
            <div className="report-actions">
              <button type="button" onClick={() => handleReport(selectedAssessmentIds)} disabled={busy !== null || !currentAnalysis || Boolean(currentAnalysis.learning_path.length && !learningPlan)}>{busy === "report" ? "生成中…" : report ? "生成新版本" : "生成职业报告"}</button>
              <button type="button" className="secondary" onClick={handleReportDownload} disabled={busy !== null || !report}>{busy === "report-download" ? "导出中…" : "下载 Markdown"}</button>
            </div>
            <details open><summary>选择要加入报告的自我探索记录（可选）</summary>
              <button type="button" className="secondary" onClick={() => void listAssessmentResults(userId)
                .then((rows) => {
                  setAssessmentChoices(rows);
                  setSelectedAssessmentIds((ids) => ids.filter((id) => rows.some((row) => row.id === id)));
                }).catch(() => setNotice({ kind: "error", text: "无法读取自我探索记录。" }))}>读取记录</button>
              {assessmentChoices?.length === 0 && <p>还没有自我探索记录。</p>}
              {assessmentChoices?.map((item) => <label key={item.id}>
                <input type="checkbox" checked={selectedAssessmentIds.includes(item.id)}
                  disabled={selectedAssessmentIds.length >= 3 && !selectedAssessmentIds.includes(item.id)}
                  onChange={(event) => setSelectedAssessmentIds((ids) => event.target.checked
                    ? [...ids, item.id] : ids.filter((id) => id !== item.id))} />
                {item.instrument} · {item.taken_at.slice(0, 10)}
              </label>)}
            </details>
            {currentAnalysis && <small>生成依据为 {currentAnalysis.title}（分析 {currentAnalysis.id.slice(0, 8)}）</small>}
            {(analysisChanged || serverAnalysisHistorical) && <small>{analysisChanged ? "岗位输入已变化，请先重新分析。" : "服务端资料已变化，请重新分析后再用于当前任务。"}</small>}
            {report && <div className="report-meta"><span>VERSION {report.version}</span><span>{report.model_diagnostics.provider} / {report.model_diagnostics.model}</span><span>{report.content.referenced_evidence_ids.length} 条证据</span>
              <span>{report.content.learning_schedule_version ? `依据排期 v${report.content.learning_schedule_version}` : "依据原始安排"}</span>{report.is_stale && <span className="stale">STALE</span>}</div>}
            {report && learningPlan?.effective_schedule
              && (report.content.learning_schedule_version ?? 0) !== learningPlan.effective_schedule.version
              && <p className="insight-note">报告保留生成时的安排。当前排期已有更新，可以生成新报告。</p>}
          </div>
          <div className="report-preview">
            {report ? <>
              <article><b>01</b><div><span>个人职业画像</span><strong>{report.content.core_capabilities.slice(0, 4).map((item) => item.name).join(" · ") || "等待画像"}</strong>
                <p>{report.content.core_capabilities.length} 项核心能力，其中 {report.content.core_capabilities.filter((item) => item.evidence_ids.length > 0).length} 项附有证据引用。</p></div></article>
              <article><b>02</b><div><span>推荐就业方向</span><strong>{report.content.career_direction.primary_role} · {report.content.career_direction.match_score == null
                ? "本次无技能分" : `${report.content.career_direction.match_score}%`}</strong>
                <p>{report.content.career_direction.recommendation}</p></div></article>
              <article><b>03</b><div><span>能力缺口</span><strong>{report.content.skill_gaps.map((item) => item.name).join(" · ") || "当前 JD 无明确缺口"}</strong>
                <p>在岗位匹配中可分别核对已确认的缺口和待核实项。学习路线列出本次建议安排的练习。</p></div></article>
              <article><b>04</b><div><span>下一步行动</span><strong>{report.content.action_plan[0]}</strong>
                <ol>{report.content.action_plan.slice(1).map((item, index) => <li key={index}>{item}</li>)}</ol></div></article>
              <article><b>05</b><div><span>证据边界</span><strong>{report.content.claim_policy}</strong>
                <p>发布与贡献按自报处理，互动只作兴趣线索，不推断为能力事实。</p></div></article>
              <article><b>06</b><div><span>学习路线</span><strong>{report.content.learning_path.length} 个阶段 · 约 {report.content.learning_path.reduce((sum, step) => sum + (step.weeks ?? 0), 0)} 周</strong>
                <p>{report.content.learning_path.map((step) => `${step.skill} ${step.weeks} 周`).join(" → ") || "当前无待补技能"}</p></div></article>
              <article><b>07</b><div><span>面试陈述</span><strong>{report.content.interview_pitch}</strong></div></article>
              <article><b>08</b><div><span>方法与口径</span><strong>规则匹配分不是录用概率</strong>
                <p>可信度只分高/中/低，用于排序和补证提醒；版本与 Provider 诊断随报告保留。</p></div></article>
              <blockquote>{report.content.executive_summary}</blockquote>
            </> : (
              <Empty
                text="报告会保留版本号、Provider 诊断与 Evidence 引用。先完成一次岗位匹配，再生成报告。"
                action={<button className="secondary" type="button" onClick={() => goPane("matching")}>去岗位匹配 ↓</button>}
              />
            )}
          </div>
        </div>
        {report && <ReportOverview key={report.id} content={report.content}
          busy={busy !== null} onSave={handleReportRevision} />}
      </section>
      </Pane>

      <Pane id="copilot" active={activePane === "copilot"}>
        <CareerCopilot userId={userId} demoMode={demoMode} state={workspace} />
      </Pane>

      <Pane id="runs" active={activePane === "runs"}>
      <h1 className="sr-only">后台任务与运行记录</h1>
      <PaneOverview kicker="RUN OVERVIEW / 任务概览" title="后台任务做到哪一步"
        summary="前台关闭后任务仍会运行；点“打开结果”会跳到对应分区查看。"
        metrics={([
          { label: "最近任务", value: latestRun ? latestRun.status : "—", hint: latestRun?.operation ?? "尚无提交", tone: "brand" },
          { label: "图片/文档证据", value: evidenceList.length, hint: "条可回查", tone: "good" },
          { label: "画像条目", value: profile?.count ?? 0, hint: "项", tone: "brand" },
          { label: "可打开结果", value: latestRun?.result ? 1 : 0, hint: "份", tone: "good" },
        ] satisfies Metric[])} />
      <RunCenter key={`${userId}:${latestRun?.id ?? ""}:${tasksVersion}`} userId={userId}
        latest={latestRun} refresh={tasksVersion}
        onOpen={openRunResult}
        onRefreshed={() => setNotice({ kind: "ok", text: "任务列表已刷新。" })} />
      </Pane>

      <Pane id="assessment" active={activePane === "assessment"}>
      <section className="workspace assessment-section" id="assessment">
        <div className="section-heading">
          <div><h1>自我探索</h1></div>
          <p>{demoMode ? "先体验两道兴趣题，再查看结果和补充画像。" : "量表可跳过，结果随时回看。"}</p>
        </div>
        <AssessmentCard userId={userId} caseMode={demoMode} onProfileApplied={retryResources}
          onNotice={(text) => setNotice({ kind: "ok", text })} />
      </section>
      </Pane>

      {canOperate && !demoMode && <Pane id="quality" active={activePane === "quality"}>
        <h1 className="sr-only">质量评测与观测</h1>
        <PaneOverview kicker="QUALITY OVERVIEW / 质量概览" title="用基准衡量，不用模型自评"
          summary="四项目标指标与最近请求观测放在一起；门禁结果不改变你的画像。"
          metrics={([
            { label: "画像抽取 F1", value: evaluation ? `${Math.round(evaluation.profile_extraction_f1 * 100)}%` : "—", ratio: evaluation?.profile_extraction_f1, tone: "good" },
            { label: "证据召回", value: evaluation ? `${Math.round(evaluation.evidence_recall_at_k * 100)}%` : "—", ratio: evaluation?.evidence_recall_at_k, tone: "brand" },
            { label: "支持率", value: evaluation ? `${Math.round(evaluation.supported_claim_rate * 100)}%` : "—", ratio: evaluation?.supported_claim_rate, tone: "good" },
            { label: "成功率", value: telemetry ? `${Math.round(telemetry.success_rate * 100)}%` : "—", ratio: telemetry?.success_rate, tone: "brand" },
          ] satisfies Metric[])} />
        <QualityPanel evaluation={evaluation} telemetry={telemetry}
          busy={busy !== null} running={busy === "evaluation"} onEvaluate={handleEvaluation} />
      </Pane>}

      {!demoMode && <Pane id="privacy" active={activePane === "privacy"}>
      <section className="workspace privacy-section" id="privacy">
        <div className="section-heading light">
          <div><h1>隐私与数据控制</h1></div>
          <p>Token 只返回一次；导出和删除会留下不包含原文的审计记录。</p>
        </div>
        <PaneOverview kicker="DATA CONTROL / 数据概览" title="你的资料现在在哪里"
          summary="导入来源、证据条目与审计记录都集中在这里；删除会同时清理派生结果。"
          metrics={([
            { label: "Evidence", value: evidenceList.length, hint: "条当前证据", tone: "brand" },
            { label: "来源文档", value: overview?.source_document_count ?? 0, hint: "份", tone: "good" },
            { label: "审计事件", value: auditEvents.length, hint: "条", tone: "brand" },
            { label: "导入来源", value: 6, hint: "种方式", tone: "muted" },
          ] satisfies Metric[])} />
        <div className="privacy-grid">
          <article><span>02 / PORTABILITY</span><h3>导出我的数据</h3><p>导出 Evidence、画像、JD 分析、职业报告、画像纠正和审计日志，不包含 Token 哈希。</p><button type="button" onClick={handleExport} disabled={busy !== null}>{busy === "export" ? "导出中…" : "下载 JSON 数据副本"}</button></article>
          <article><span>03 / ERASURE</span><h3>删除数据</h3><p>可删除单条 Evidence；永久删除账号会同时清理数据库、向量、对话状态和全部 Token。</p><input value={deleteEvidenceId} onChange={(event) => setDeleteEvidenceId(event.target.value)} placeholder="Evidence ID" /><button type="button" className="danger" onClick={handleDeleteEvidence} disabled={busy !== null || !deleteEvidenceId}>{busy === "delete" ? "删除中…" : "删除 Evidence"}</button><div className="erasure-divider" /><input value={accountDeletionConfirm} onChange={(event) => setAccountDeletionConfirm(event.target.value)} placeholder={`输入 ${userId} 确认永久删除`} /><button type="button" className="danger" onClick={handleDeleteAccount} disabled={busy !== null || accountDeletionConfirm !== userId}>{busy === "delete-account" ? "正在永久删除…" : "永久删除账号"}</button></article>
          <article className="audit-card"><span>04 / AUDIT</span><h3>最近操作</h3><button type="button" className="secondary" onClick={handleLoadAudit} disabled={busy !== null}>{busy === "audit" ? "读取中…" : "刷新审计日志"}</button>{auditEvents.length ? <div>{auditEvents.map((event) => <p key={event.id}><b>{event.action}</b><small>{event.resource_id ?? event.resource_type}</small></p>)}</div> : <p>尚未读取审计事件。</p>}</article>
        </div>
      </section>
      </Pane>}
      {demoMode && ["privacy", "quality"].includes(activePane) && <section className="workspace" id={activePane}>
        <div className="section-heading"><div><h1>案例能力说明</h1>
          <p>这一页的能力在本地工作区完整开放，演示窗口保留说明与入口。</p></div></div>
        <div className="two-column">
          <section className="panel">
            <h3>{activePane === "privacy" ? "数据控制" : "质量评测"}</h3>
            {activePane === "privacy" ? <p>导出个人数据副本、删除单条证据或整份画像、回看审计日志。这些操作直接作用在你自己的数据库上，案例窗口不做真实数据的读写。</p>
              : <p>运行离线评测脚本（仓库 eval/ 目录）查看检索、匹配与证据引用的质量，再配合可观测面板定位具体环节。</p>}
            <p className="insight-note">演示窗口只使用虚构资料，侧栏的重置案例即可清空本窗口全部内容。</p>
          </section>
          <section className="panel">
            <h3>在本地体验完整能力</h3>
            <p>用 Docker Compose 启动 Web、API 与数据库后，同一个界面会开放这里列出的全部能力，无需改动前端。</p>
            <div className="import-form-actions">
              <a className="site-button" href={siteHref("/start")}>查看本地使用方法</a>
              <a className="site-button site-button-dark" href={siteHref("/demo/guide")}>回到案例引导</a>
            </div>
          </section>
        </div>
      </section>}
      {!canOperate && !demoMode && activePane === "quality" && <section className="workspace" role="status">
        <h1>质量评测</h1><p>需要实例运维权限才能使用质量评测。</p>
      </section>}
      <Pane id="growth" active={activePane === "growth"}>
        <section className="workspace growth-page" id="growth">
          <div className="section-heading"><div><h1>学习与成长</h1></div>
            <p>把目标关联到收藏岗位，再从岗位要求安排练习和验收成果。</p></div>
          <h2 className="sr-only">目标、排期与学习计划</h2>
          <GoalPanel userId={userId} busy={busy !== null} savedJobs={savedJobs} analysis={currentAnalysis}
            onPreviewBudget={(hours) => {
              if (currentAnalysis) setBudgetSuggestion({ planId: currentAnalysis.id, hours });
              else setNotice({ kind: "ok", text: "先在「岗位匹配」完成一次岗位分析，预算预览才会出现在这里。" });
            }} onOpenJob={(job) => { if (!demoMode) goPane("matching"); handleOpenJob(job); }}
            onNotice={(text) => setNotice({ kind: "ok", text })} />
          {analysis && learningPlan?.effective_schedule?.stages.length ? <SchedulePreview
            key={`${analysis.id}:${budgetSuggestion?.planId === analysis.id ? budgetSuggestion.hours : ""}`}
            initialHours={budgetSuggestion?.planId === analysis.id ? budgetSuggestion.hours : undefined}
            planId={analysis.id} userId={userId} schedule={learningPlan.effective_schedule} onApply={(saved) => {
              applySchedule(saved);
              setBudgetSuggestion(null);
            }} /> : null}
          <section className="growth-plan" aria-label="已保存的学习计划">
            <h3>已保存的学习计划</h3>
            {analysis ? <>
              <p>{analysis.title} · 每周 {learningPlan?.effective_schedule?.weekly_hours ?? analysis.report.weekly_hours ?? "未记录"} 小时
                {learningPlan?.effective_schedule?.version ? ` · 排期 v${learningPlan.effective_schedule.version}` : ""}</p>
              <LearningBoard key={analysis.id} steps={learningPlan?.effective_schedule?.stages ?? analysis.learning_path as LearningPlanStep[]}
                originalSteps={analysis.learning_path}
                items={planProgress} busy={busy !== null} evidenceChoices={evidenceList}
                onAddEvidence={() => goPane("profile", { anchor: "import-form" })} onProgress={handleProgress} />
              {planProgress && <LearningEvidenceCandidates key={analysis.id} userId={userId} planId={analysis.id}
                steps={analysis.learning_path} items={planProgress} evidence={evidenceList}
                busy={busy !== null} onProgress={handleProgress} />}
            </> : <p>先完成一次岗位分析，学习计划会出现在这里。
              <button type="button" className="secondary" onClick={() => goPane("matching")}>去分析岗位</button>
            </p>}
            {analysis && <ProjectPracticeRecommendations matches={analysis.matches} groups={analysis.report.group_results} />}
          </section>
        </section>
      </Pane>
      <Pane id="applications" active={activePane === "applications"}>
        <section className="workspace" id="applications">
          <ApplicationPanel userId={userId} busy={busy !== null || Boolean(location.analysisId && !currentAnalysis)}
            analysis={location.analysisId ? currentAnalysis : null} savedJobs={savedJobs}
            focusedApplication={focusedApplication}
            onNotice={(text) => setNotice({ kind: "ok", text })} />
        </section>
      </Pane>

    </>
  );
}

function CaseLauncher({ onEnter }: { onEnter: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <div className="workspace-case-entry">
      <button type="button" className="secondary" onClick={() => dialog.current?.showModal()}
        aria-label="体验虚拟案例">案例实操</button>
    </div>
    <dialog ref={dialog} className="case-modal" aria-labelledby="case-modal-title">
      <div className="case-modal-head"><span>林澈案例</span>
        <button type="button" aria-label="关闭" onClick={() => dialog.current?.close()}>×</button></div>
      <h2 id="case-modal-title">先用一个完整例子，把流程走一遍</h2>
      <p>核对林澈的岗位证据，调整学习安排，再试着保存报告和投递跟进。练习在当前窗口进行。</p>
      <div className="case-modal-actions">
        <button type="button" onClick={onEnter}>进入林澈案例</button>
        <button type="button" className="secondary" onClick={() => dialog.current?.close()}>取消</button>
      </div>
    </dialog>
  </>;
}

function CaseGuideProgress({ index }: { index: number }) {
  const receipts = useCaseGuide();
  const step = caseGuide[index];
  const done = receipts[step.id]?.status === "done";
  const next = caseGuide[index + 1];
  return <section className="case-guide-panel" aria-label="案例进度">
    <div><small>案例引导 {index + 1} / {caseGuide.length}</small>
      <h2>{step.title}</h2><p>{step.task}</p>
      <p className="case-guide-lesson">想看这一步背后的实现：<a
        href={step.lesson.href} target="_blank" rel="noreferrer">{step.lesson.label} ↗</a></p>
      {done && <strong role="status">已体验</strong>}</div>
    <div className="case-guide-actions">
      {index > 0 && <button type="button" className="secondary" onClick={() => openWorkspacePane(caseGuide[index - 1].pane)}>上一步</button>}
      {next ? <button type="button" onClick={() => {
        if (!done) recordGuideStep(step.id);
        openWorkspacePane(next.pane);
      }}>{done ? "下一步" : "跳过并继续"} · {next.title}</button>
        : <a className="site-button site-button-dark" href={siteHref("/demo/guide?complete=1")}
          onClick={() => { if (!done) recordGuideStep(step.id); }}>查看案例小结</a>}
      <a href={workspaceHref(step.pane)}>自由探索</a>
    </div>
  </section>;
}

function Pane({ id, active, children }: { id: string; active: boolean; children: ReactNode }) {
  if (!active) return null;
  return <div className="workspace-pane is-active" data-pane={id}>{children}</div>;
}

function QualityPanel({ evaluation, telemetry, busy, running, onEvaluate }: {
  evaluation: EvaluationRun | null;
  telemetry: ObservabilitySummary | null;
  busy: boolean;
  running: boolean;
  onEvaluate: () => void;
}) {
  return (
<section className="workspace quality-section" id="quality">
        <div className="section-heading">
          <div><h2>质量评测与观测</h2></div>
          <p>使用人工标注基准衡量抽取、检索和匹配，不让模型自己给自己打分。</p>
        </div>
        <div className="quality-grid">
          <div className="quality-main">
            <div className="quality-title"><div><span>CONTINUOUS REGRESSION GATE</span><h3>{evaluation?.dataset_name ?? "等待首次评测"}</h3></div><button type="button" onClick={onEvaluate} disabled={busy}>{running ? "评测中…" : "运行质量门禁"}</button></div>
            <div className="metric-grid">
              <Metric label="Profile Extraction F1" value={evaluation?.profile_extraction_f1} />
              <Metric label={`Evidence Recall@${evaluation?.metrics.recall_k ?? "K"}`} value={evaluation?.evidence_recall_at_k} />
              <Metric label="Supported Claim Rate" value={evaluation?.supported_claim_rate} />
              <Metric label="Requirement Matching F1" value={evaluation?.requirement_matching_f1} />
            </div>
            {evaluation?.details.regression && <div className={`gate-strip ${evaluation.details.regression.status}`}><strong>{evaluation.details.regression.status === "passed" ? "PASS" : "FAIL"}</strong><span>{evaluation.details.regression.status === "passed" ? "全部核心指标达到冻结基线" : `${evaluation.details.regression.failures.length} 项指标未达到最低阈值`}</span></div>}
            <p className="sample-note">{evaluation ? `${evaluation.metrics.case_count} 个场景 · ${evaluation.metrics.query_count} 个检索问题 · ${evaluation.metrics.claim_count} 个画像结论` : "开发基准用于持续回归；生产场景指标基于脱敏标注集另行统计。"} {evaluation?.dataset_name.includes("dev-benchmark") && "当前为冻结开发基准，用于持续回归。"}</p>
          </div>
          <section className="telemetry-card" aria-label="模型请求观测">
            <span>MODEL OBSERVABILITY</span><h3>当前进程 · 最近请求</h3>
            <dl><div><dt>请求数</dt><dd>{telemetry?.request_count ?? 0}</dd></div><div><dt>成功率</dt><dd>{Math.round((telemetry?.success_rate ?? 0) * 100)}%</dd></div><div><dt>平均延迟</dt><dd>{telemetry?.average_latency_ms ?? 0}<small> ms</small></dd></div><div><dt>P95 延迟</dt><dd>{telemetry?.p95_latency_ms ?? 0}<small> ms</small></dd></div><div><dt>Token</dt><dd>{(telemetry?.prompt_tokens ?? 0) + (telemetry?.completion_tokens ?? 0)}</dd></div><div><dt>估算成本</dt><dd>{telemetry?.pricing_status === "configured" ? `$${telemetry.estimated_cost_usd.toFixed(4)}` : "缺少完整价格"}</dd></div></dl>
            <p>成本由环境变量中的每百万 Token 单价估算；OTLP Span 只记录模型、耗时、Token 和状态，不记录 Prompt、API Key 或 Evidence 原文。</p>
          </section>
        </div>
      </section>
  );
}

function OperationsOnly() {
  const [evaluation, setEvaluation] = useState<EvaluationRun | null>(null);
  const [telemetry, setTelemetry] = useState<ObservabilitySummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void getEvaluationRuns().then((runs) => { if (active) setEvaluation(runs[0] ?? null); },
      () => { if (active) setError("评测记录读取失败。"); });
    void getObservabilitySummary().then((summary) => { if (active) setTelemetry(summary); },
      () => { if (active) setError("模型观测读取失败。"); });
    return () => { active = false; };
  }, []);
  async function evaluate() {
    setBusy(true);
    setError("");
    try {
      setEvaluation((await runBenchmarkRegression()).run);
      setTelemetry(await getObservabilitySummary());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "运行评测失败。");
    } finally {
      setBusy(false);
    }
  }
  return <>
    {error && <p role="alert">{error}</p>}
    <QualityPanel evaluation={evaluation} telemetry={telemetry} busy={busy} running={busy}
      onEvaluate={() => void evaluate()} />
  </>;
}

function Empty({ text, action }: { text: string; action?: ReactNode }) {
  return <EmptyState className="empty" title={text} action={action} />;
}

const matchTone = (match: Match): StatusTone => {
  const label = matchStatus(match);
  if (label === "确认缺口") return "gap";
  if (label === "有证据支持") return "confirmed";
  if (label === "部分支持") return "unverified";
  return "unknown";
};

/** Skill level as five discrete marks: a 1/5 and a 5/5 must never look alike. */
function LevelScale({ level }: { level: number }) {
  return (
    <span className="level-scale" role="img" aria-label={`等级 ${level} / 5`}>
      {[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= level ? "on" : ""} />)}
    </span>
  );
}

const confidenceBand = (value: number) => (value >= .9 ? "高" : value >= .8 ? "中" : "低");

function Metric({ label, value }: { label: string; value?: number }) {
  return <article><span>{label}</span><strong>{value === undefined ? "—" : Math.round(value * 100)}<small>{value === undefined ? "" : "%"}</small></strong><i><b style={{ width: `${(value ?? 0) * 100}%` }} /></i></article>;
}
