import { events, run, runFile } from "@/lib/data";
import { SITE_URL } from "@/lib/site";

// Open data endpoint with the cleaned dataset currently published on the site.
export function GET() {
  return Response.json({
    source_file: runFile,
    run_metadata: run.run_metadata,
    coverage_flags: run.coverage_flags,
    search_coverage: run.search_coverage,
    data_quality: run.data_quality,
    review_candidates: run.review_candidates,
    rejected_by_reason: run.rejected_by_reason,
    events: events.map(({ slug, ...event }) => ({ ...event, page_url: `${SITE_URL}/eventos/${slug}` })),
  });
}
