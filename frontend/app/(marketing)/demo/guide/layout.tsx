import type { Metadata } from "next";

export const metadata: Metadata = { title: "案例闯关 · CareerLens" };

export default function DemoGuideLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
