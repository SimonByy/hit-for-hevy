import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Pages ending in .dev.tsx are for the browser tests and are never in a build.
  pageExtensions: ["tsx", "ts", "jsx", "js", ...(process.env.NODE_ENV === "development" ? ["dev.tsx"] : [])],
  devIndicators: false,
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
