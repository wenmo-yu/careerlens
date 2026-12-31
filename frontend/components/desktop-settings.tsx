"use client";

import { siteHref } from "@/lib/workspace-routes";

import { SiteFooter } from "@/components/site-chrome";
import { SectionTabs } from "@/components/product/section-tabs";
import { setNavigationCollapsed, useNavigationCollapsed, WorkspaceTabs } from "@/components/site-sidebar";
import { useTheme, type ThemePreference } from "@/components/theme/theme-provider";
import {
  connectDesktopServer,
  getDesktopModel,
  getRuntimeStatus,
  saveDesktopModel,
  selectLocalDesktopServer,
  type DesktopModelSettings,
} from "@/lib/api";
import {
  desktopAvailable,
  desktopServer,
  getAutostartStatus,
  setAutostart,
  type AutostartStatus,
} from "@/lib/desktop";
import { useDemoMode, useLocalWorkspaceUser } from "@/lib/local-workspace";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";

const noopSubscribe = () => () => {};

function SettingsTabs({ active, onSelect }: { active: string; onSelect: (id: string) => void }) {
  const tabs = [
    { id: "local", label: "本机与模型" },
    { id: "appearance", label: "外观与导航" },
    { id: "runtime", label: "运行状态" },
  ];
  return (
    <SectionTabs idPrefix="settings" className="settings-tabs" label="设置分区" tabs={tabs}
      active={active} onSelect={onSelect} note="设置只影响当前浏览器或本机客户端" />
  );
}

function BrowserNotice() {
  return (
    <div className="input-panel settings-notice-panel">
      <div className="panel-title"><h3>当前是浏览器模式</h3><span>WEB</span></div>
      <p>连接服务器、本机模型与开机自启需要真正的桌面宿主才能修改。你现在仍可以调整外观、查看运行状态，并前往工作台的数据控制导出或删除资料。</p>
      <div className="settings-links">
        <a href={siteHref("/workspace#privacy")}>数据控制 ↗</a>
        <a href={siteHref("/architecture")}>系统设计 ↗</a>
        <a href="https://wenmo-yu.github.io/careerlens/" target="_blank" rel="noreferrer">在线教程 ↗</a>
      </div>
    </div>
  );
}

const appearanceOptions: { value: ThemePreference; label: string }[] = [
  { value: "dark", label: "深色 · 暖墨黑" },
  { value: "light", label: "浅色 · 暖纸白" },
  { value: "system", label: "跟随系统" },
];

function Appearance() {
  const navCollapsed = useNavigationCollapsed();
  const { preference: themePreference, setTheme } = useTheme();
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== "undefined" && window.localStorage.getItem("careerlens-motion") === "reduced",
  );

  function applyMotion(nextMotion: boolean) {
    window.localStorage.setItem("careerlens-motion", nextMotion ? "reduced" : "normal");
    document.documentElement.dataset.motion = nextMotion ? "reduced" : "normal";
    setReducedMotion(nextMotion);
  }

  return (
    <div className="settings-grid">
      <section className="input-panel">
        <div className="panel-title"><h3>外观主题</h3><span>{themePreference === "system" ? "跟随系统" : themePreference === "light" ? "浅色" : "深色"}</span></div>
        <p>深色沿用暖墨黑配色，浅色采用暖纸白配色；偏好保存在当前设备，重新打开时自动应用。网页可点顶栏的太阳 / 月亮图标快速切换，Windows 客户端也可从托盘菜单切换。</p>
        <div className="settings-options" role="group" aria-label="外观主题">
          {appearanceOptions.map((option) => (
            <button key={option.value} type="button"
              className={themePreference === option.value ? "" : "secondary"}
              aria-pressed={themePreference === option.value}
              onClick={() => setTheme(option.value)}>{option.label}</button>
          ))}
        </div>
      </section>
      <section className="input-panel">
        <div className="panel-title"><h3>侧边导航</h3><span>{navCollapsed ? "已收起" : "完整展开"}</span></div>
        <p>收起后用「展开导航」按钮找回侧栏。选择会立即生效并被记住。</p>
        <div className="settings-options">
          <button type="button" className={!navCollapsed ? "" : "secondary"}
            onClick={() => setNavigationCollapsed(false)}>完整展开</button>
          <button type="button" className={navCollapsed ? "" : "secondary"}
            onClick={() => setNavigationCollapsed(true)}>收起侧栏</button>
        </div>
      </section>
      <section className="input-panel">
        <div className="panel-title"><h3>动效</h3><span>{reducedMotion ? "已减弱" : "标准"}</span></div>
        <p>标准模式会给分区切换和面板出现加入轻微淡入。若系统启用了“减少动态效果”，页面也会自动尊重该偏好。</p>
        <div className="settings-options">
          <button type="button" className={!reducedMotion ? "" : "secondary"}
            onClick={() => applyMotion(false)}>标准动效</button>
          <button type="button" className={reducedMotion ? "" : "secondary"}
            onClick={() => applyMotion(true)}>减弱动效</button>
        </div>
      </section>
    </div>
  );
}

function RuntimePanel() {
  const demoUser = useLocalWorkspaceUser();
  const [status, setStatus] = useState<Awaited<ReturnType<typeof getRuntimeStatus>> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    void getRuntimeStatus(demoUser).then((next) => {
      if (live) setStatus(next);
    }, (caught: unknown) => {
      if (live) setError(caught instanceof Error ? caught.message : "运行状态读取失败。");
    });
    return () => { live = false; };
  }, [demoUser]);

  const worker = status?.heartbeats?.worker;
  const scheduler = status?.heartbeats?.scheduler;
  const deployment = status?.deployment;
  const deploymentIssues = [...(deployment?.errors ?? []), ...(deployment?.warnings ?? [])];
  return (
    <div className="settings-grid">
      <section className="input-panel">
        <div className="panel-title"><h3>后台服务</h3><span>协议 v{status?.protocol ?? "—"}</span></div>
        <div className="settings-status-list">
          <div><span>业务 Worker</span><b className={worker?.healthy ? "is-ok" : "is-idle"}>{worker?.healthy ? "healthy" : "未连接"}</b></div>
          <div><span>Agent 调度器</span><b className={scheduler?.healthy ? "is-ok" : "is-idle"}>{scheduler?.healthy ? "healthy" : "未连接"}</b></div>
          <div><span>活跃 Run</span><b>{status ? Object.keys(status.runs).length : "—"}</b></div>
          <div><span>待审批</span><b>{status?.pending_approvals ?? "—"}</b></div>
        </div>
        {error && <p role="alert">{error}</p>}
        {status?.runtime_profile && <div className="settings-status-list">
          <div><span>运行组合</span><b>{status.runtime_profile.profile}</b></div>
          <div><span>Embedding</span><b className={status.runtime_profile.retrieval.semantic_embeddings ? "is-ok" : "is-idle"}>
            {status.runtime_profile.retrieval.embedding}
            {status.runtime_profile.retrieval.semantic_embeddings ? " · 语义向量" : " · 词法近似"}
          </b></div>
          <div><span>检索后端</span><b>{status.runtime_profile.retrieval.configured_backend}</b></div>
          <div><span>生成模型</span><b>{status.runtime_profile.model.configured_provider}
            {status.runtime_profile.model.requires_key
              ? status.runtime_profile.model.key_present ? " · 已配置密钥" : " · 缺少密钥"
              : " · 无需密钥"}
          </b></div>
        </div>}
        {!!status?.runtime_profile?.warnings.length && <ul className="insight-note">
          {status.runtime_profile.warnings.map((warning) => <li key={warning.code}>{warning.message}</li>)}
        </ul>}
        {deployment && <div className="settings-status-list">
          <div><span>部署预检</span><b className={deployment.status === "passed" ? "is-ok" : "is-idle"}>
            {deployment.status === "passed" ? "通过" : "未通过"} · {deployment.summary.errors} 错误 / {deployment.summary.warnings} 提示
          </b></div>
        </div>}
        {!!deploymentIssues.length && <ul className="insight-note">
          {deploymentIssues.map((issue) => <li key={`deployment-${issue.code}`}>{issue.message}</li>)}
        </ul>}
        <p>浏览器和桌面预览共用同一套 API。这里显示的是最近一次心跳与配置自检，不代表真实模型供应商已验收；每次回答的实际检索后端以对话内的诊断为准。部署前可在后端运行 <code>python -m app.core.preflight</code> 检查生产配置。</p>
      </section>
      <section className="input-panel">
        <div className="panel-title"><h3>数据说明</h3><span>LOCAL</span></div>
        <p>当前演示使用合成账号 <code>{demoUser}</code> 和本地业务库。资料、会话与 Run 事件保存在本机，不随页面刷新消失。</p>
        <div className="settings-links">
          <a href={siteHref("/workspace#privacy")}>导出与删除 ↗</a>
          <a href={siteHref("/workspace#runs")}>后台任务 ↗</a>
        </div>
      </section>
    </div>
  );
}

function ServerConnection({ server }: { server: string | null }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      await connectDesktopServer(
        String(values.get("address")).trim(), String(values.get("token")).trim(),
      );
      window.location.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "服务器连接失败。");
      setPending(false);
    }
  }

  return <div className="input-panel">
    <div className="panel-title"><h3>工作区连接</h3><span>{server ? "服务器" : "本机"}</span></div>
    <p>{server || "资料、会话和任务保存在这台电脑上的工作区。"}</p>
    {server && <button type="button" className="secondary" disabled={pending} onClick={() => {
      selectLocalDesktopServer();
      window.location.reload();
    }}>切回本机工作区</button>}
    <details>
      <summary>连接 CareerLens 服务器</summary>
      <p>输入服务器的 HTTPS 地址和对应账号的访问令牌。连接后使用服务器上的资料和历史，本机资料继续保存在本机。</p>
      <form className="agent-form" onSubmit={connect}>
        <label>服务器地址<input name="address" type="url" defaultValue={server ?? ""} placeholder="https://career.example.com" required /></label>
        <label>访问令牌<input name="token" type="password" autoComplete="off" required /></label>
        <button type="submit" disabled={pending}>{pending ? "正在验证…" : "验证并切换"}</button>
      </form>
    </details>
    {error && <p role="alert">{error}</p>}
  </div>;
}

function LocalModel() {
  const [saved, setSaved] = useState<DesktopModelSettings | null>(null);
  const [active, setActive] = useState("");
  const [error, setError] = useState("");
  const [restart, setRestart] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void getDesktopModel(controller.signal).then((next) => {
      if (controller.signal.aborted) return;
      setSaved(next);
      setActive(next.active_model || next.active_provider);
    }, () => {
      if (!controller.signal.aborted) {
        setError("请在已安装的 Windows 客户端中配置，源码版可使用环境变量。");
      }
    });
    return () => controller.abort();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!saved) return;
    const values = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try {
      await saveDesktopModel(saved, String(values.get("key") ?? ""));
      setRestart(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存失败。");
    } finally {
      setBusy(false);
      const input = event.target instanceof HTMLFormElement ? event.target.elements.namedItem("key") : null;
      if (input instanceof HTMLInputElement) input.value = "";
    }
  }

  return <div className="input-panel">
    <div className="panel-title"><h3>本机模型</h3>{active && <span>当前 {active}</span>}</div>
    {saved ? <form className="agent-form" onSubmit={save}>
      <label>模型来源
        <select value={saved.provider} onChange={(event) => {
          const provider = event.target.value as DesktopModelSettings["provider"];
          setSaved({
            provider,
            base_url: provider === "local" ? "http://127.0.0.1:11434/v1" : "",
            model: "",
          });
        }}>
          <option value="demo">Demo（离线演示）</option>
          <option value="local">Ollama 或其他本机兼容服务</option>
          <option value="openai_compatible">OpenAI 兼容 API</option>
        </select>
      </label>
      {saved.provider !== "demo" && <>
        <p>{saved.provider === "local"
          ? "先启动本机模型服务。Ollama 的模型名称可在 ollama list 中查看。"
          : "模型 API 会收到本轮输入和检索到的片段。请确认服务商后再使用个人资料。"}</p>
        <label>模型 API 地址<input name="base_url" type="url" required value={saved.base_url}
          onChange={(event) => setSaved({ ...saved, base_url: event.target.value })} /></label>
        <label>模型名称<input name="model" required value={saved.model}
          onChange={(event) => setSaved({ ...saved, model: event.target.value })} /></label>
        {saved.provider === "openai_compatible" &&
          <label>API 密钥<input name="key" type="password" required autoComplete="off" /></label>}
      </>}
      <button type="submit" disabled={busy}>保存本机模型</button>
    </form> : !error && <p role="status">正在读取模型设置…</p>}
    {restart && <p role="status">设置已保存。等后台任务结束后，从托盘退出并重新打开客户端。</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

export default function SettingsPage() {
  const caseActive = useDemoMode();
  const { preference: demoThemePreference, setTheme: setDemoTheme } = useTheme();
  if (caseActive) return <main className="site-page workspace-page">
    <section className="workspace">
      <div className="section-heading"><div><h1>案例中的设置</h1>
        <p>完整的设置中心在本地工作区或 Windows 桌面客户端开放。</p></div></div>
      <div className="two-column">
        <section className="panel">
          <h3>外观主题</h3>
          <p>深色沿用暖墨黑配色，浅色采用暖纸白配色；偏好保存在当前浏览器窗口。</p>
          <div className="settings-options" role="group" aria-label="外观主题">
            {appearanceOptions.map((option) => (
              <button key={option.value} type="button"
                className={demoThemePreference === option.value ? "" : "secondary"}
                aria-pressed={demoThemePreference === option.value}
                onClick={() => setDemoTheme(option.value)}>{option.label}</button>
            ))}
          </div>
        </section>
        <section className="panel">
          <h3>桌面端与本地部署提供的能力</h3>
          <ul className="settings-points">
            <li>本机与模型：切换模型提供方、配置密钥与上下文参数</li>
            <li>外观与导航：侧栏折叠、减少动效等偏好会被记住</li>
            <li>运行状态：worker 与 scheduler 心跳、活跃 Run 与事件流</li>
          </ul>
          <p className="insight-note">演示窗口不提供这些设置，演示数据只保存在当前浏览器窗口。</p>
        </section>
        <section className="panel">
          <h3>开始使用</h3>
          <p>用 Docker Compose 启动本地全栈，或安装 Windows 桌面客户端后，这个页面会变成完整的设置中心。</p>
          <div className="import-form-actions">
            <a className="site-button" href={siteHref("/start")}>查看本地使用方法</a>
            <a className="site-button site-button-dark" href={siteHref("/demo")}>回到案例首页</a>
          </div>
        </section>
      </div>
    </section>
  </main>;
  return <SettingsContent />;
}

function SettingsContent() {
  const inDesktop = useSyncExternalStore(noopSubscribe, desktopAvailable, () => false);
  const server = useSyncExternalStore(noopSubscribe, desktopServer, () => null);
  const [status, setStatus] = useState<AutostartStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [settingsTab, setSettingsTab] = useState("local");

  useEffect(() => {
    if (!inDesktop) return;
    let live = true;
    void getAutostartStatus().then((next) => {
      if (live) setStatus(next);
    });
    return () => { live = false; };
  }, [inDesktop]);

  async function toggle(next: boolean) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = await setAutostart(next);
      if (!updated) {
        setError("写入启动项失败；请确认应用有当前用户注册表写权限。");
        return;
      }
      setStatus(updated);
      setNotice(next ? "已开启：下次登录会自动在托盘启动。" : "已关闭：登录时不再自动启动。");
    } finally {
      setBusy(false);
    }
  }

  const enabled = status?.enabled ?? false;
  return (
    <main className="site-page workspace-page">
      <WorkspaceTabs pane="settings" canOperate={false} caseMode={false} />
      <section className="workspace settings-page" aria-label="设置">
        <div className="section-heading light">
          <div><h1>设置</h1></div>
          <p>{inDesktop ? "本机客户端设置" : "浏览器模式 · 外观与运行状态"}</p>
        </div>
        <SettingsTabs active={settingsTab} onSelect={setSettingsTab} />

        <div className="settings-pane" hidden={settingsTab !== "local"}>
          {!inDesktop && <BrowserNotice />}
          {inDesktop && <div className="two-column">
            <ServerConnection server={server} />
            {server
              ? <div className="input-panel"><h3>服务器模型</h3><p>模型和工具由服务器管理员配置。</p></div>
              : <LocalModel />}
          </div>}
          <div className="two-column">
            <div className="input-panel">
              <div className="panel-title"><h3>开机自启</h3><span>{enabled ? "已开启" : "已关闭"}</span></div>
              <p>开启后，登录 Windows 时会在托盘启动 CareerLens；关闭时只有手动打开应用后才会补跑错过的计划。</p>
              {inDesktop ? (
                <button type="button" role="switch" aria-checked={enabled} aria-label="开机自启"
                  className={enabled ? "" : "secondary"} disabled={busy} onClick={() => void toggle(!enabled)}>
                  {enabled ? "关闭开机自启" : "开启开机自启"}
                </button>
              ) : <p className="settings-hint">仅在桌面应用中可修改；当前是浏览器访问。</p>}
              {status && !status.matchesCurrentExe && enabled && <p className="settings-hint">启动路径与当前程序位置不一致，关闭再开启即可刷新。</p>}
              {status?.command ? <pre className="settings-command">{status.command}</pre> : null}
              {error ? <p className="settings-error" role="alert">{error}</p> : null}
              {notice ? <p className="settings-notice" role="status">{notice}</p> : null}
            </div>
            <div className="input-panel">
              <div className="panel-title"><h3>计划与唤醒</h3><span>未注册</span></div>
              <p><code>WakeToRun</code> 只提供任务定义，不会自动注册 Windows 计划任务；真实睡眠/唤醒尚未验收。睡眠期间到期的计划会在下次启动时按策略对账。</p>
            </div>
          </div>
        </div>

        {settingsTab === "appearance" && <div className="settings-pane"><Appearance /></div>}
        <div className="settings-pane" hidden={settingsTab !== "runtime"}><RuntimePanel /></div>
      </section>
      <SiteFooter />
    </main>
  );
}
