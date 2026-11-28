// Internal model used by the UI. Agent run files (flat schema, see data/runs) are converted
// to this shape by src/lib/normalize.ts.

export type ConfidenceLabel = "high" | "medium" | "low";

export interface SourceRecord {
  url: string;
  source_title: string | null;
  source_type: string | null;
  publisher_or_organization: string | null;
  publication_or_update_date: string | null;
  access_date: string | null;
  specific_facts_verified: string[];
}

export interface RadarEvent {
  stable_event_id: string;
  event_status: string;
  change_status: string | null;
  event_name: string;
  normalized_event_name: string | null;
  edition: string | null;
  descriptions: {
    short_pt_br: string | null;
    detailed_pt_br: string | null;
  };
  classification: {
    primary_category: string;
    secondary_categories: string[];
    keywords_and_tags: string[];
    event_types: string[];
    intended_audiences: string[];
  };
  /** physical | online | hybrid | unknown */
  format: string;
  schedule: {
    /** Null for open calls/programs whose only confirmed date is a deadline. */
    start_date: string | null;
    end_date: string | null;
    start_time: string | null;
    end_time: string | null;
    official_time_zone: string | null;
    recurrence_information: string | null;
    registration_opening_date: string | null;
    registration_closing_date: string | null;
    call_for_papers_or_submission_deadline: string | null;
  };
  location: {
    venue_name: string | null;
    full_address: string | null;
    neighborhood: string | null;
    city: string | null;
    state_name: string | null;
    state_abbreviation: string | null;
    /** North | Northeast | Central-West | Southeast | South | National */
    brazilian_region: string | null;
    country: string | null;
    postal_code: string | null;
    verified_latitude: number | null;
    verified_longitude: number | null;
  };
  links: {
    online_event_url: string | null;
    streaming_url: string | null;
    official_event_website: string | null;
    registration_url: string | null;
  };
  organizer: {
    name: string | null;
    type: string | null;
    website: string | null;
    contact_email: string | null;
    contact_telephone: string | null;
  };
  commercial: {
    free_or_paid_status: string | null;
    minimum_ticket_price: number | null;
    maximum_ticket_price: number | null;
    currency: string | null;
    student_or_community_discounts: string | null;
  };
  event_language: string[];
  accessibility_details: string | null;
  capacity_or_availability_status: string | null;
  speakers: string[];
  sponsors: string[];
  partners: string[];
  media: {
    official_logo_url: string | null;
    primary_event_image_url: string | null;
    image_source_page: string | null;
    image_type: string | null;
    image_width: number | null;
    image_height: number | null;
    image_format: string | null;
    image_alternative_text: string | null;
    image_rights_notes: string | null;
  };
  source_records: SourceRecord[];
  discovery_geography: string | null;
  discovery_themes: string[];
  first_discovered_date: string | null;
  last_verified_date: string | null;
  confidence_score: number | null;
  confidence_label: ConfidenceLabel;
  verification_notes: string | null;
  missing_fields: string[];
}

/** Event enriched with a URL-safe slug derived from its stable identifier. */
export interface PublishedEvent extends RadarEvent {
  slug: string;
}

export interface CoverageGeography {
  geography: string;
  /** national | region | state | microregion | city */
  level: string;
  state_abbreviation: string | null;
  search_completed: boolean;
  themes_searched: string[];
  languages_used: string[];
  qualifying_publishable_results_found: boolean;
  queries_run: number | null;
  published_events: number | null;
  notes: string | null;
  themes_not_searched: string[];
  example_queries: string[];
  source_types_checked: string[];
  verified_candidates_found: number | null;
  sources_produced_results: boolean | null;
}

export interface Candidate {
  name: string;
  location: string | null;
  reason: string;
  details: string | null;
  source_url: string | null;
}

export interface CoverageFlag {
  label: string;
  done: boolean;
  detail: string | null;
  items: string[];
}

export interface Stat {
  label: string;
  value: number;
  total?: number;
}

export interface RadarRun {
  run_metadata: {
    execution_date: string;
    execution_datetime: string | null;
    coverage_start_date: string;
    coverage_end_date: string;
    language: string;
    search_languages: string[];
    country: string;
    total_events: number;
    new_events: number;
    updated_events: number;
    canceled_events: number;
    postponed_events: number;
    duplicate_records_merged: number;
    review_candidates: number;
    rejected_candidates: number;
    approximate_queries_run: number | null;
    previous_run_data_available: boolean | null;
    reference_timezone: string | null;
    event_id_scheme: string | null;
  };
  coverage_flags: CoverageFlag[];
  search_coverage: {
    theme_catalog: string[];
    geographies: CoverageGeography[];
  };
  events: RadarEvent[];
  review_candidates: Candidate[];
  rejected_candidates: Candidate[];
  rejected_by_reason: Record<string, number>;
  data_quality: {
    stats: Stat[];
    events_by_region: Record<string, number>;
    events_by_primary_category: Record<string, number>;
    events_by_status: Record<string, number>;
    events_by_format: Record<string, number>;
    missing_field_counts: Record<string, number>;
    inferred_values_removed: Record<string, number>;
    quality_checks: Record<string, boolean>;
    limitations: string[];
  };
}

/** Compact, serializable shape passed to the client-side explorer. */
export interface EventSummary {
  slug: string;
  name: string;
  shortDescription: string | null;
  status: string;
  changeStatus: string | null;
  startDate: string | null;
  endDate: string | null;
  /** Date used to sort, group and show in the date tile. */
  anchorDate: string;
  startTime: string | null;
  city: string | null;
  stateAbbreviation: string | null;
  region: string | null;
  format: string;
  category: string;
  categories: string[];
  typeLabels: string[];
  audiences: string[];
  organizerType: string | null;
  languages: string[];
  priceStatus: string | null;
  availability: string | null;
  confidence: ConfidenceLabel;
  imageUrl: string | null;
  imageAlt: string | null;
  openDeadline: { kind: "registration" | "submission"; date: string } | null;
  /** Last relevant day: end date, start date, or the latest deadline for calls. */
  lastDate: string;
  isLive: boolean;
  /** Runs for weeks or months (exhibitions, courses, programs). */
  isLongRunning: boolean;
  isCamposGerais: boolean;
  searchText: string;
}
