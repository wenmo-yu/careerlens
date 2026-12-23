import { SiteSidebar } from "@/components/site-sidebar";
import { CommandPalette } from "@/components/product/command-palette";
import { ProductTopbar } from "@/components/product/topbar";
import { TooltipProvider } from "@/components/ui/tooltip";

export default function ProductLayout({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider delayDuration={200}>
      <div className="product-shell">
        <a className="skip-link" href="#product-content">跳到工作区内容</a>
        <SiteSidebar />
        <div className="product-content" id="product-content" tabIndex={-1}>
          <ProductTopbar />
          <CommandPalette />
          {children}
        </div>
      </div>
    </TooltipProvider>
  );
}
