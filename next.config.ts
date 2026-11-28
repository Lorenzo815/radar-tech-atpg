import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Run files are read with fs at runtime (hourly revalidation), so ship them with every server route.
  outputFileTracingIncludes: {
    "/*": ["./data/runs/**/*.json"],
    "/**": ["./data/runs/**/*.json"],
  },
};

export default nextConfig;
