import { events, run } from "@/lib/data";
import { SITE_URL } from "@/lib/site";

// Open data endpoint with the cleaned dataset currently published on the site.
export function GET() {
  return Response.json({
    run_metadata: run.run_metadata,
    searched_geographies: run.searched_geographies,
    search_coverage: run.search_coverage,
    data_quality_summary: run.data_quality_summary,
    rejected_candidates_summary: run.rejected_candidates_summary,
    events: events.map(({ slug, ...event }) => ({ ...event, page_url: `${SITE_URL}/eventos/${slug}` })),
  });
}
