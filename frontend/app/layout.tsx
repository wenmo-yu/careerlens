import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { THEME_INIT_SCRIPT, ThemeProvider } from "@/components/theme/theme-provider";
import { MotionRoot } from "@/components/motion/motion-root";
import { Toaster } from "@/components/ui/toaster";
import {
  sharedOpenGraph,
  sharedTwitter,
  siteDescription,
  siteUrl,
} from "@/lib/site-metadata";
import "./globals.css";

// Latin/digits come from the bundled Geist font files (next/font/local); CJK
// uses system stacks. No remote font requests, so offline and air-gapped
// builds stay deterministic.
export const metadata: Metadata = {
  metadataBase: new URL(`${siteUrl}/`),
  title: "CareerLens",
  description: siteDescription,
  openGraph: sharedOpenGraph,
  twitter: sharedTwitter,
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0a08" },
    { media: "(prefers-color-scheme: light)", color: "#f6f2e9" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" data-theme="dark" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <head>
        {/* 在首次绘制前写 data-theme 与 colorScheme，杜绝刷新闪色。 */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <ThemeProvider>
          <MotionRoot />
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
