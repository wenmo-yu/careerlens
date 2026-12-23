import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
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
