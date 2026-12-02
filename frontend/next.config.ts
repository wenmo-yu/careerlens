import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "standalone",
  // Local preview links use 127.0.0.1; Next 16 blocks dev resources from
  // cross-origin hosts unless the host is explicitly allow-listed.
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
