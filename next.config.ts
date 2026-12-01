import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Logo and estimate attachments are uploaded through server actions (default limit is 1 MB).
    // Vercel accepts at most about 4.5 MB per request, so 4 MB is the ceiling.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
