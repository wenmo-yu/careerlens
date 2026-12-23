import { MarketingFooter } from "@/components/marketing/site-footer";
import { MarketingHeader } from "@/components/marketing/site-header";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-x-clip bg-bg text-ink antialiased">
      <MarketingHeader />
      {children}
      <MarketingFooter />
    </div>
  );
}
