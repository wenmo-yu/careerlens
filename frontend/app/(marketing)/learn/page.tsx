import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-chrome";
import { siteHref } from "@/lib/workspace-routes";

export const metadata: Metadata = { title: "开发学习中心 · CareerLens" };
const course = "https://wenmo-yu.github.io/careerlens/#/tutorials/";

export default function LearnPage() {
  return <main className="site-page product-landing">
    <section className="learn-page">
      <p className="landing-label">开发学习中心</p>
      <h1>从零搭一个 Agent 项目，再把它变成自己的作品。</h1>
      <p>先概念后实践。已有 Python 和 Web 基础的读者可以从主线开始，已跑通项目的读者可以直接挑一个改造任务。</p>
      <div className="learning-entry-grid">
        <article><h2>打基础</h2><p>18 节概念预备课讲清证据、RAG、工具调用、任务恢复和桌面运行。</p>
          <a href={course + "C00-概念篇导读"}>读概念篇导读 →</a></article>
        <article><h2>自己搭一遍</h2><p>58 节贯穿课按九个里程碑搭建 my-careerlens，每一步保留可复跑的产物。</p>
          <a href={course + "README"}>查看 01–58 主线 →</a></article>
        <article><h2>做个人作品</h2><p>路线 A 扩展教学产物，路线 B 改造完整源码。完成需求、设计、验证和交付后，保存真实贡献证据。</p>
          <a href={course + "个人作品/README"}>选择改造路线 →</a>
          <a href={course + "个人作品/改造任务库"}>查看 A1–A8 任务 →</a></article>
      </div>
      <p><a href={course + "附/面试问答参考"}>项目讲解与面试问答</a> · <a href={siteHref("/architecture")}>项目架构</a></p>
    </section>
    <SiteFooter />
  </main>;
}
