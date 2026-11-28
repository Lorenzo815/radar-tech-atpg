import type { MetadataRoute } from "next";
import { events, run } from "@/lib/data";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = run.run_metadata.execution_date;
  return [
    { url: SITE_URL, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/cobertura`, lastModified, changeFrequency: "weekly", priority: 0.4 },
    { url: `${SITE_URL}/qualidade`, lastModified, changeFrequency: "weekly", priority: 0.4 },
    ...events.map((event) => ({
      url: `${SITE_URL}/eventos/${event.slug}`,
      lastModified: event.last_verified_date ?? lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
