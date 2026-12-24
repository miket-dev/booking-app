import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Project docs are maintained by hand; keep `next dev` from generating AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
