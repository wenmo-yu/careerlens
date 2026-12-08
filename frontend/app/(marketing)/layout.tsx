import { siteHref } from "@/lib/workspace-routes";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return <div className="marketing-shell">
    <header className="marketing-header">
      <a href={siteHref("/")} className="marketing-brand" aria-label="CareerLens 首页">
        <span className="site-brand-mark" aria-hidden="true">C</span><strong>CareerLens</strong>
      </a>
      <nav aria-label="网站导航">
        <a href={siteHref("/demo")}>案例体验</a>
        <a href={siteHref("/learn")}>开发学习</a>
        <a href={siteHref("/start")}>本地使用</a>
      </nav>
    </header>
    {children}
  </div>;
}
