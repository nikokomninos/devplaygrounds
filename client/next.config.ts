import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    // monaco-vim still imports the path used before Monaco 0.57's package exports.
    resolveAlias: {
      "monaco-editor/esm/vs/editor/editor.api":
        "monaco-editor/editor/editor.api.js",
    },
    rules: {
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/ws/executions/:id",
          destination: `${process.env.API_URL}/ws/executions/:id`,
        },
      ],
      fallback: [
        {
          source: "/api/:path*",
          destination: `${process.env.API_URL}/api/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
