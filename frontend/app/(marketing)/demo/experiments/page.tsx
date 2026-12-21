import type { Metadata } from "next";
import { DemoExperiments } from "@/components/demo-experiments";
import { SiteFooter } from "@/components/site-chrome";
import { siteHref } from "@/lib/workspace-routes";

export const metadata: Metadata = {
  title: "四关互动实验 · CareerLens",
  description: "用虚构案例做证据判断、动态计分、开发者视角与 Agent 执行回放。",
};

export default function DemoExperimentsPage() {
  return <main className="site-page product-landing">
    <section className="learn-page">
      <p className="landing-label">林澈 · 互动实验</p>
      <h1>四个可以做决策的小实验</h1>
      <p>不用安装、不用登录、不调用模型。所有数字按当前案例公式实算；Agent 回放是预录事件，明确标注为模拟执行。</p>
      <div className="landing-actions">
        <a className="site-button site-button-dark" href={siteHref("/demo/guide")}>走完整案例引导</a>
        <a className="site-button site-button-outline" href={siteHref("/demo")}>返回案例首页</a>
      </div>
    </section>
    <section className="landing-section">
      <DemoExperiments />
    </section>
    <SiteFooter />
  </main>;
}
