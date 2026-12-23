import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { MotionRoot } from "@/components/motion/motion-root";
import { Toaster } from "@/components/ui/toaster";
import "./globals.css";

// Latin/digits come from the bundled Geist font files (next/font/local); CJK
// uses system stacks. No remote font requests, so offline and air-gapped
// builds stay deterministic.
export const metadata: Metadata = {
  title: "CareerLens",
  description: "从个人证据到职业画像、岗位匹配、职业报告与可追问的决策工作台。",
};

export const viewport: Viewport = {
  themeColor: "#0b0a08",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="zh-CN"
      className={`${GeistSans.variable} ${GeistMono.variable}`}
      style={{ backgroundColor: "#0b0a08", colorScheme: "dark" }}
    >
      <body>
        <MotionRoot />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
