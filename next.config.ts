import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // PDF fonts are read from disk at runtime; ship them with the server build.
  outputFileTracingIncludes: { "/**": ["./src/assets/fonts/**"] },
  experimental: {
    // ID photos from the traveller form are up to 5 MB.
    serverActions: { bodySizeLimit: "6mb" },
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
