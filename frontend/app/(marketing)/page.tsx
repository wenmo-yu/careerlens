import { SiteFooter } from "@/components/site-chrome";
import { caseMatches, caseScore, demoStory } from "@/lib/demo-story";
import { siteHref } from "@/lib/workspace-routes";

export default function Home() {
  return <main className="site-page product-landing">
    <section className="product-hero">
      <div className="product-hero-copy">
        <p className="landing-label">职业成长工作台 · 开源项目</p>
        <h1>让职业成长有方向、<br />有证据、有行动。</h1>
        <p>把你的经历整理成职业档案，逐项核对想投的岗位。用学习和项目实践补足差距，再从真实成果写出简历和面试回答。</p>
        <div className="landing-actions">
          <a className="site-button site-button-dark" href={siteHref("/demo")}>体验林澈案例</a>
          <a className="site-button site-button-outline" href={siteHref("/start")}>本地使用</a>
        </div>
        <p className="landing-boundary">免安装案例使用虚构资料。个人档案可在本地或你自己的服务上维护。</p>
      </div>
      <aside className="product-hero-example" aria-label="林澈的虚构岗位分析">
        <div className="hero-example-top"><span>案例预览</span><span>林澈</span></div>
        <h2>{demoStory.role}</h2>
        <div className="hero-example-score"><strong>{caseScore}%</strong><span>岗位要求的证据支持度</span></div>
        <ul>{caseMatches.filter((item) => ["Python", "Docker", "MCP", "Kubernetes"].includes(item.name)).map((item) =>
          <li key={item.name}><b>{item.name}</b><span className={`pill ${item.status}`}>{
            { strong: "证据充分", partial: "部分支持", unknown: "待核实", gap: "已确认缺口" }[item.status]
          }</span></li>)}</ul>
        <a href={siteHref("/demo/guide")}>看看如何核对这些结论 →</a>
      </aside>
    </section>
    <section className="product-paths" aria-label="选择使用方式">
      <article><h2>我在准备求职</h2><p>从一段经历开始，决定该补哪项证据、什么时候跟进投递。每个求职材料都有保存版本。</p>
        <a href={siteHref("/workspace")}>进入工作台 →</a></article>
      <article><h2>我想学习 Agent 开发</h2><p>从概念、检索和工具调用开始，搭建自己的项目，再用测试和交付记录证明你的改造。</p>
        <a href={siteHref("/learn")}>进入开发学习中心 →</a></article>
    </section>
    <SiteFooter />
  </main>;
}
