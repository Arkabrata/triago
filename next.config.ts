import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Room for 2 MB attachments plus form overhead.
    serverActions: { bodySizeLimit: "3mb" },
  },
};

export default nextConfig;
