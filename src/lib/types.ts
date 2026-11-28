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
  format: string;
  schedule: {
    start_date: string;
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
    image_alternative_text: string | null;
    image_rights_notes: string | null;
  };
  source_records: SourceRecord[];
  discovery_geography: string | null;
  discovery_theme: string | null;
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
  search_completed: boolean;
  themes_searched: string[];
  languages_used: string[];
  qualifying_publishable_results_found: boolean;
}

export interface RejectedCandidate {
  candidate_name: string;
  location: string | null;
  reason: string;
  details: string | null;
  source_url: string | null;
}

export interface RadarRun {
  run_metadata: {
    execution_date: string;
    coverage_start_date: string;
    coverage_end_date: string;
    language: string;
    country: string;
    total_events: number;
    new_events: number;
    updated_events: number;
    canceled_events: number;
    postponed_events: number;
    duplicate_records_merged: number;
    previous_run_data_available?: boolean;
  };
  searched_geographies: Record<string, boolean | string[]>;
  search_coverage: {
    theme_catalog: string[];
    geographies: CoverageGeography[];
  };
  events: RadarEvent[];
  rejected_candidates_summary: {
    total: number;
    candidates: RejectedCandidate[];
  };
  data_quality_summary: {
    events_by_region: Record<string, number>;
    events_by_primary_category: Record<string, number>;
    high_confidence_events: number;
    medium_confidence_events: number;
    events_with_official_or_institutional_primary_source: number;
    events_with_verified_event_image: number;
    missing_field_counts: Record<string, number>;
    quality_checks: Record<string, boolean>;
    limitations: string[];
  };
}

/** Compact, serializable shape passed to the client-side explorer. */
export interface EventSummary {
  slug: string;
  name: string;
  edition: string | null;
  shortDescription: string | null;
  status: string;
  startDate: string;
  endDate: string;
  startTime: string | null;
  city: string | null;
  stateAbbreviation: string | null;
  region: string | null;
  venue: string | null;
  format: string;
  category: string;
  categories: string[];
  typeLabels: string[];
  priceStatus: string | null;
  availability: string | null;
  confidence: ConfidenceLabel;
  imageUrl: string | null;
  imageAlt: string | null;
  openDeadline: { kind: "registration" | "submission"; date: string } | null;
  isCamposGerais: boolean;
  searchText: string;
}
