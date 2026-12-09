import { SiteSidebar } from "@/components/site-sidebar";

export default function ProductLayout({ children }: { children: React.ReactNode }) {
  return <div className="product-shell">
    <a className="skip-link" href="#product-content">跳到工作区内容</a>
    <SiteSidebar />
    <div className="product-content" id="product-content" tabIndex={-1}>{children}</div>
  </div>;
}
