import type { NextConfig } from "next";

// Two build modes share one config:
//   - Default: standalone server for local/Docker/Desktop builds.
//   - DEMO_STATIC=1: static export for the public, install-free case at the
//     GitHub Pages subpath /careerlens/demo-case/. No backend is contacted;
//     the case data is intercepted entirely in the browser (demo-case.ts).
const DEMO_STATIC = process.env.DEMO_STATIC === "1";
const DEMO_BASE_PATH = process.env.DEMO_BASE_PATH || "/careerlens/demo-case";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: DEMO_STATIC ? "export" : "standalone",
  ...(DEMO_STATIC ? {
    basePath: DEMO_BASE_PATH,
    images: { unoptimized: true },
    // Inlined at build time into the client bundle: force case mode forever
    // and give exit/reset a base path that does not depend on runtime URL.
    env: {
      NEXT_PUBLIC_PUBLIC_DEMO: "1",
      NEXT_PUBLIC_DEMO_BASE_PATH: DEMO_BASE_PATH,
    },
  } : {}),
  // Local preview links use 127.0.0.1; Next 16 blocks dev resources from
  // cross-origin hosts unless the host is explicitly allow-listed.
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
