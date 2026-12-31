"use client";

import type { KnowledgeMode } from "@/lib/api";
import { EmptyState } from "@/components/product/status";
import { caseQuestions } from "@/lib/demo-story";
import type { useWorkspace } from "@/lib/use-workspace";

type AssistantState = Pick<ReturnType<typeof useWorkspace>,
  "busy" | "skills" | "chat" | "chatInput" | "setChatInput" | "handleChat" | "askCaseQuestion" | "knowledgeMode" | "setKnowledgeMode" | "wikiSources" | "wikiSelection" | "setWikiSelection" | "wikiTitle" | "setWikiTitle" | "confirmWiki" | "setConfirmWiki" | "openedWiki" | "loadWikiSources" | "handleWikiCompile" | "openWiki">;

export function CareerCopilot({ userId, demoMode, state }: { userId: string; demoMode: boolean; state: AssistantState }) {
  const { busy, skills, chat, chatInput, setChatInput, handleChat, askCaseQuestion, knowledgeMode, setKnowledgeMode, wikiSources, wikiSelection, setWikiSelection, wikiTitle, setWikiTitle, confirmWiki, setConfirmWiki, openedWiki, loadWikiSources, handleWikiCompile, openWiki } = state;
  return (
      <section className="workspace copilot" id="copilot">
        <div className="section-heading"><div><h1>职业助手</h1></div><p>{demoMode ? "演示模式提供预设问题，回答与引用是固定样例。本地部署后可自由提问，打开引用核对回答依据。" : "围绕目标岗位或自己的经历提问。打开引用可以核对回答的依据。"}</p></div>
        {demoMode ? <details className="wiki-controls"><summary>已编译的 Wiki 示例</summary>
          <p>打开林澈已有的检索证据专题，核对其中的引用。</p>
          <button type="button" className="secondary" disabled={busy !== null} onClick={() => openWiki("topic-rag-evidence")}>打开示例专题</button>
        </details> : <details className="wiki-controls">
          <summary>从证据编译 Wiki 专题</summary>
          <form onSubmit={handleWikiCompile}>
            <label>专题标题<input value={wikiTitle} maxLength={255} onChange={(event) => setWikiTitle(event.target.value)} required /></label>
            <label className="run-confirm"><input type="checkbox" checked={confirmWiki}
              onChange={(event) => setConfirmWiki(event.target.checked)} /> 先创建任务，确认后编译</label>
            <button type="button" className="secondary" disabled={busy !== null} onClick={() => loadWikiSources(0, true)}>加载证据</button>
            {wikiSources?.userId === userId && <>
              <p>已选 {wikiSelection.length} / 50 条证据。{wikiSources.items.length === 0 && "本页没有证据。"}</p>
              <div className="wiki-source-list">
                {wikiSources.items.map((item) => <label key={item.id}>
                  <input type="checkbox" checked={wikiSelection.includes(item.id)}
                    disabled={wikiSelection.length >= 50 && !wikiSelection.includes(item.id)}
                    onChange={(event) => setWikiSelection((current) => event.target.checked
                      ? [...current, item.id] : current.filter((id) => id !== item.id))} />
                  <span>{item.source_name} · {item.content.slice(0, 100)}</span>
                </label>)}
              </div>
              <div className="report-actions">
                {wikiSources.offset > 0 && <button type="button" className="secondary" disabled={busy !== null} onClick={() => loadWikiSources(wikiSources.offset - 50)}>上一页</button>}
                {wikiSources.items.length === 50 && <button type="button" className="secondary" disabled={busy !== null} onClick={() => loadWikiSources(wikiSources.offset + 50)}>下一页</button>}
                <button disabled={busy !== null || !wikiSelection.length}>{busy === "wiki-compile" ? "编译中…" : "编译 Wiki"}</button>
              </div>
            </>}
          </form>
        </details>}
        {openedWiki?.userId === userId && <article className="wiki-controls">
          <h3>{openedWiki.page.title} · v{openedWiki.page.version}</h3>
          <p className="wiki-markdown">{openedWiki.page.content}</p>
          <p>证据 ID：{openedWiki.page.chunk_refs.join(" · ")}</p>
        </article>}
        {!demoMode && <label className="knowledge-mode">检索模式
          <select value={knowledgeMode} onChange={(event) => setKnowledgeMode(event.target.value as KnowledgeMode)}>
            <option value="rag">RAG · 原始证据</option>
            <option value="wiki">Wiki · 已编译专题</option>
            <option value="hybrid">混合 · 证据和专题</option>
          </select>
        </label>}
        <div className="chat-shell">
          <div className="chat-context"><span>当前工作区</span><strong>{demoMode ? "林澈案例" : userId}</strong><p>{skills.slice(0, 4).map((item) => item.name).join(" · ") || "等待画像"}</p></div>
          <div className="conversation">
            {chat ? <>
              {chat.messages.map((message, index) => (
                <div key={`${message.created_at ?? "msg"}-${index}`} className={`bubble ${message.role === "user" ? "user" : "agent"}`}>
                  {message.role === "assistant" && <small>{demoMode ? "案例回答" : "职业助手"}</small>}
                  <p>{message.content}</p>
                  {message.role === "assistant" && index === chat.messages.length - 1 && <details><summary>查阅检索和模型信息</summary><div className="retrieval-badges"><span>{chat.model.provider} / {chat.model.model}</span><span>{chat.retrieval.backend}</span><span>{chat.retrieval.fusion}</span><span>{chat.retrieval.reranker}</span>{chat.model.fallback && <span className="fallback">model fallback</span>}{chat.retrieval.fallback && <span className="fallback">retrieval fallback</span>}</div></details>}
                </div>
              ))}
              {chat.evidence.length > 0 && <div className="evidence-stack">
                <b>引用来源</b>
                {chat.evidence.map((item) => item.source_kind === "wiki"
                  ? <details key={item.page_id}><summary>{item.title}<span>Wiki</span></summary>
                    <p>{item.content}</p>
                    <button type="button" className="secondary" disabled={busy !== null} onClick={() => openWiki(item.slug)}>打开 Wiki 全文</button>
                    <p>证据 ID：{item.chunk_refs.join(" · ")}</p>
                  </details>
                  : <details key={item.evidence_id}><summary>{item.source_name}<span>RAG</span></summary>
                    <p>{item.content}</p><code>{item.evidence_id}</code>
                  </details>)}
              </div>}
            </> : demoMode ? (
              <div className="bubble agent">
                <small>案例助手</small>
                <p>我是林澈案例的演示助手。点下面的预设问题，会展示对应的固定回答与它的引用来源；回答里的 Evidence 都可以展开核对原文。正式部署后，这里由模型结合你的画像回答，不可用时自动回退为检索式摘要。</p>
              </div>
            ) : (
              <EmptyState className="empty" title="可以先问一条与你的经历或目标岗位相关的问题。"
                action={<button type="button" className="empty-action" onClick={() => setChatInput("为什么认为我适合 Agent 开发？")}>
                  用这个问题开始 ↑
                </button>} />
            )}
            {demoMode ? <div className="case-guide-actions" aria-label="案例预设问题">
              <p>选择一个预设问题。案例会展示对应的固定回答与引用。</p>
              {caseQuestions.map(({ id, question }) => <button type="button" className="secondary" key={id}
                disabled={busy !== null} onClick={() => askCaseQuestion(id)}>{question}</button>)}
            </div> : <form className="chat-input" onSubmit={handleChat}><input value={chatInput} onChange={(event) => setChatInput(event.target.value)} placeholder="询问你的职业画像…" required /><button aria-label="发送" disabled={busy !== null}>↑</button></form>}
          </div>
        </div>
      </section>
  );
}
