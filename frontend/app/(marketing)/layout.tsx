import { MarketingFooter } from "@/components/marketing/site-footer";
import { MarketingHeader } from "@/components/marketing/site-header";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-x-clip bg-bg text-ink antialiased">
      <noscript>
        <div className="mx-auto max-w-[1200px] px-6 py-4 text-sm text-ink-2">
          当前浏览器未启用 JavaScript，交互案例无法运行。可改用
          <a className="mx-1 underline" href="https://wenmo-yu.github.io/careerlens/">
            在线教程站
          </a>
          阅读全部课程，或查看
          <a className="mx-1 underline" href="https://github.com/wenmo-yu/careerlens/blob/main/README.md">
            GitHub README
          </a>
          。
        </div>
      </noscript>
      <MarketingHeader />
      {children}
      <MarketingFooter />
    </div>
  );
}
