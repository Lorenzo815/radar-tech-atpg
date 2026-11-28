import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Event images are served through /imagens/[slug] (see src/app/imagens), so no remote hosts are allowed.
    localPatterns: [
      { pathname: "/imagens/**", search: "" },
      { pathname: "/atpg-logo.png", search: "" },
    ],
    minimumCacheTTL: 60 * 60 * 24 * 7,
  },
  redirects() {
    return [
      { source: "/cobertura", destination: "/sobre#cobertura", permanent: true },
      { source: "/qualidade", destination: "/sobre#qualidade", permanent: true },
    ];
  },
  // Run and enrichment files are read with fs at runtime (hourly revalidation), so ship them with every server route.
  outputFileTracingIncludes: {
    "/*": ["./data/runs/**/*.json", "./data/enrichment/**/*.json"],
    "/**": ["./data/runs/**/*.json", "./data/enrichment/**/*.json"],
  },
};

export default nextConfig;
