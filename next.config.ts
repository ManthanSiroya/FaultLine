import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        os: false,
        crypto: false,
        module: false,
        perf_hooks: false,
        inspector: false,
        buffer: false,
        child_process: false,
        readline: false,
      };
    }
    return config;
  },
};

export default nextConfig;
