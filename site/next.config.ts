import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Artwork hosts already serve sized images; optimising them again would only cost quota.
  images: { unoptimized: true },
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
