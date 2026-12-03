import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Fully static site: every tool page is pre-rendered and served from Cloudflare Pages.
  output: "export",
  trailingSlash: false,
  images: { unoptimized: true },
  // Some browser bundles (e.g. @prettier/plugin-php) reference Node built-ins they never call in the browser.
  webpack: (config, { isServer }) => {
    if (!isServer) config.resolve.fallback = { ...config.resolve.fallback, fs: false, path: false, module: false, url: false };
    return config;
  },
};

export default nextConfig;
