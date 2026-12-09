import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-chrome";
import { siteHref } from "@/lib/workspace-routes";

export const metadata: Metadata = { title: "AI Agent 工程实战 · CareerLens 学习中心" };
const course = "https://wenmo-yu.github.io/careerlens/#/tutorials/";

export default function LearnPage() {
  return <main className="site-page product-landing">
    <section className="learn-page">
      <p className="landing-label">AI Agent 工程实战</p>
      <h1>选择你的学习目标，从技术理解走向能独立交付的个人作品。</h1>
      <p>18 节概念课建立直觉，58 节贯穿课搭出完整工程，8 类改造任务让你做出能讲清、能追问的作品。三条路线共用同一套课程，不重写教程。</p>
      <div className="learning-entry-grid">
        <article><h2>系统学习</h2><p>概念 C00–C18 → 58 课主线，九个里程碑逐步搭出 my-careerlens。</p>
          <a href={course + "学习路线选择"}>三条学习路线 →</a>
          <a href={course + "C00-概念篇导读"}>从概念篇开始 →</a></article>
        <article><h2>准备面试</h2><p>源码精读索引 + 54 题面试问答，用你自己的改造内容组织回答。</p>
          <a href={course + "附/面试问答参考"}>面试问答参考 →</a>
          <a href={siteHref("/architecture")}>项目架构 →</a></article>
        <article><h2>打造项目</h2><p>A1–A8 改造任务，每项区分教学版与完整源码版，按 L1/L2/L3 选深度。</p>
          <a href={course + "个人作品/改造任务库"}>查看 A1–A8 任务 →</a>
          <a href={course + "个人作品/README"}>个人作品路线 →</a></article>
      </div>

      <h2>按目标岗位选择方向</h2>
      <div className="learning-entry-grid">
        <article><h3>AI Agent 应用开发</h3><p>Agent · RAG · 工具调用 · FastAPI</p>
          <a href={course + "26-从空目录写一个证据助手"}>Agent 核心 26–33 →</a></article>
        <article><h3>RAG 与知识库开发</h3><p>文档解析 · 检索 · 重排 · 评测</p>
          <a href={course + "10-相似不等于支持"}>检索与知识 10–17 →</a></article>
        <article><h3>Agent Harness 开发</h3><p>运行时 · 上下文 · MCP · IPC</p>
          <a href={course + "34-为什么需要Run长任务不可靠"}>可靠运行时 34–41 →</a></article>
        <article><h3>AI 全栈应用开发</h3><p>前后端 · 数据库 · SSE · 部署</p>
          <a href={course + "42-模型网关与流式SSE"}>完整产品 42–49 →</a></article>
      </div>

      <h2>从一个可验证的项目需求开始</h2>
      <p><strong>RAG 检索质量优化</strong>：选定固定评测集，记录基线，设计自己的检索增强策略，完成实验对照与面试讲解。课程会先核对项目已有能力，再找真正的增量点。</p>
      <p><a href={course + "个人作品/改造任务库"}>查看改造任务与对应课程 →</a></p>
      <p>时间有限的读者可看<a href={course + "学习路线选择"}>面试冲刺路线</a>：3–4 周、约 40–70 小时的初始建议，尚未经学习者实测。</p>
    </section>
    <SiteFooter />
  </main>;
}
