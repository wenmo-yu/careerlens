import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-chrome";
import { caseMatches, caseScore, demoStory } from "@/lib/demo-story";
import { siteHref } from "@/lib/workspace-routes";

export const metadata: Metadata = { title: "林澈案例 · CareerLens" };

export default function DemoPage() {
  return <main className="site-page product-landing">
    <section className="product-hero case-landing">
      <div className="product-hero-copy">
        <p className="landing-label">免安装 · 虚构资料</p>
        <h1>跟林澈走一遍完整案例</h1>
        <p>{demoStory.summary} 你会核对一条项目证据、调整每周时间，并带走一份可下载的报告。</p>
        <div className="landing-actions">
          <a className="site-button site-button-dark" href={siteHref("/demo/guide")}>用虚构资料走一遍</a>
          <a className="site-button site-button-outline" href={siteHref("/demo/experiments")}>做四个互动实验</a>
          <a className="site-button site-button-outline" href={siteHref("/workspace?demo=1")}>自由探索</a>
        </div>
        <p className="landing-boundary">练习在当前窗口保存。无需登录、密钥或上传个人资料。</p>
      </div>
      <aside className="product-hero-example">
        <p className="landing-label">目标岗位</p><h2>{demoStory.role}</h2>
        <div className="hero-example-score"><strong>{caseScore}%</strong><span>岗位要求的证据支持度</span></div>
        <ul>{caseMatches.filter((item) => item.status === "unknown" || item.status === "gap").map((item) =>
          <li key={item.name}><b>{item.name}</b><span className={`pill ${item.status}`}>{item.status === "gap" ? "已确认缺口" : "待核实"}</span></li>)}</ul>
        <details><summary>查看完整岗位要求</summary><p>{demoStory.jd}</p></details>
      </aside>
    </section>
    <section className="product-paths" aria-label="案例练习内容">
      <article><h2>先看证据，再下判断</h2><p>对照原文理解为什么有些技能已经有依据，有些还需核实。</p>
        <a href={siteHref("/workspace/profile?demo=1")}>打开案例画像 →</a></article>
      <article><h2>把分析用在下一步</h2><p>根据投入时间调整计划，下载报告，试着保存一次投递跟进。</p>
        <a href={siteHref("/workspace/jobs?demo=1")}>查看案例岗位 →</a></article>
    </section>
    <SiteFooter />
  </main>;
}
