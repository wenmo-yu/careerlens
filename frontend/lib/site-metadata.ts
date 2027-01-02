import type { Metadata } from "next";

// Public origin used for social cards and canonical metadata. Self-hosted
// deployments can override it with NEXT_PUBLIC_SITE_URL at build time.
export const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://wenmo-yu.github.io/careerlens"
).replace(/\/$/, "");

export const siteName = "CareerLens";
export const siteTitle = "CareerLens · 从证据到职业决策";
export const siteDescription =
  "从个人证据到职业画像、岗位匹配、职业报告与可追问的决策工作台。";

export const socialImage = {
  url: `${siteUrl}/docs/assets/social-preview.png`,
  width: 1280,
  height: 640,
  alt: "CareerLens：从证据到职业决策的开源工程实战项目",
};

export const sharedOpenGraph: NonNullable<Metadata["openGraph"]> = {
  type: "website",
  locale: "zh_CN",
  siteName,
  // 公开站实际部署在 Pages 的 /demo-case/ 子路径下；根路径是教程文档站，
  // og:url 不能指向那里。各页面用 { ...sharedOpenGraph, url: 子页 } 覆盖。
  url: `${siteUrl}/demo-case/`,
  title: siteTitle,
  description: siteDescription,
  images: [socialImage],
};

export const sharedTwitter: NonNullable<Metadata["twitter"]> = {
  card: "summary_large_image",
  title: siteTitle,
  description: siteDescription,
  images: [socialImage.url],
};
