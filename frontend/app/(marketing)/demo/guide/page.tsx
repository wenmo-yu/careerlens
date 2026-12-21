"use client";

import { useSyncExternalStore } from "react";
import { useCaseGuide } from "@/lib/demo-guide";
import { SiteFooter } from "@/components/site-chrome";
import { caseGuide, readWorkspaceLocation, siteHref, subscribeWorkspaceLocation } from "@/lib/workspace-routes";

export default function DemoGuide() {
  const location = useSyncExternalStore(subscribeWorkspaceLocation, readWorkspaceLocation, () => "http://localhost/demo/guide");
  const complete = new URL(location).searchParams.get("complete") === "1";
  const receipts = useCaseGuide();
  const done = caseGuide.filter(({ id }) => receipts[id]?.status === "done").length;
  const skipped = caseGuide.filter(({ id }) => receipts[id]?.status === "skipped").length;
  return <main className="site-page product-landing">
    <section className="learn-page">
      <p className="landing-label">林澈 · 案例引导</p>
      <h1>{complete ? "回顾你的案例体验" : "从证据走到一次投递准备"}</h1>
      <p>{complete ? "你可以继续查看刚保存的案例资料、用自己的材料开始，或跟着源码课程复现整个过程。"
        : "下面六步会带你使用同一份林澈案例。每一步都可以回到上一步，或切换为自由探索。"}</p>
      {complete && <p role="status">已体验 {done} / {caseGuide.length} · 已跳过 {skipped} · 未体验 {caseGuide.length - done - skipped}</p>}
      <ol className="guide-checklist">{caseGuide.map((step) => <li key={step.id}>
        <strong>{step.title}</strong>
        {complete && <> · {receipts[step.id]?.status === "done" ? "已体验" : receipts[step.id]?.status === "skipped" ? "已跳过" : "未体验"}</>}
        <p>{step.task}</p>
      </li>)}</ol>
      <div className="landing-actions">
        <a className="site-button site-button-dark" href={siteHref(complete ? "/workspace?demo=1" : "/workspace/profile?demo=1&guide=1")}>
          {complete ? "继续探索案例" : "开始案例引导"}
        </a>
        <a className="site-button site-button-outline" href={siteHref(complete ? "/learn" : "/workspace?demo=1")}>
          {complete ? "进入开发学习中心" : "自由探索"}
        </a>
        <a className="site-button site-button-outline" href={siteHref("/demo/experiments")}>做四个互动实验</a>
        {complete && <a href={siteHref("/start")}>用自己的资料开始 →</a>}
      </div>
    </section>
    <SiteFooter />
  </main>;
}
