import type {
  Candidate,
  ConfidenceLabel,
  CoverageFlag,
  CoverageGeography,
  RadarEvent,
  RadarRun,
  Stat,
} from "./types";

// Raw shapes produced by the discovery agent (flat event schema).
type Nullable<T> = T | null | undefined;

interface RawSource {
  url: string;
  source_title?: Nullable<string>;
  source_type?: Nullable<string>;
  publisher?: Nullable<string>;
  published_or_updated?: Nullable<string>;
  accessed?: Nullable<string>;
  facts_verified?: Nullable<string[]>;
}

interface RawEvent {
  event_id: string;
  event_status?: Nullable<string>;
  change_status?: Nullable<string>;
  event_name: string;
  normalized_event_name?: Nullable<string>;
  edition?: Nullable<string>;
  short_description_pt?: Nullable<string>;
  detailed_description_pt?: Nullable<string>;
  primary_category?: Nullable<string>;
  secondary_categories?: Nullable<string[]>;
  tags?: Nullable<string[]>;
  event_types?: Nullable<string[]>;
  intended_audiences?: Nullable<string[]>;
  format?: Nullable<string>;
  start_date?: Nullable<string>;
  end_date?: Nullable<string>;
  start_time?: Nullable<string>;
  end_time?: Nullable<string>;
  timezone?: Nullable<string>;
  recurrence?: Nullable<string>;
  registration_opens?: Nullable<string>;
  registration_closes?: Nullable<string>;
  submission_deadline?: Nullable<string>;
  venue_name?: Nullable<string>;
  full_address?: Nullable<string>;
  neighborhood?: Nullable<string>;
  city?: Nullable<string>;
  state_name?: Nullable<string>;
  state_abbreviation?: Nullable<string>;
  region?: Nullable<string>;
  country?: Nullable<string>;
  postal_code?: Nullable<string>;
  latitude?: Nullable<number>;
  longitude?: Nullable<number>;
  coordinates_verified?: Nullable<boolean>;
  online_event_url?: Nullable<string>;
  streaming_url?: Nullable<string>;
  official_website?: Nullable<string>;
  registration_url?: Nullable<string>;
  organizer_name?: Nullable<string>;
  organizer_type?: Nullable<string>;
  organizer_website?: Nullable<string>;
  contact_email?: Nullable<string>;
  contact_phone?: Nullable<string>;
  pricing_status?: Nullable<string>;
  price_min?: Nullable<number>;
  price_max?: Nullable<number>;
  currency?: Nullable<string>;
  discounts?: Nullable<string>;
  event_languages?: Nullable<string[]>;
  accessibility?: Nullable<string>;
  availability_status?: Nullable<string>;
  speakers?: Nullable<string[]>;
  sponsors?: Nullable<string[]>;
  partners?: Nullable<string[]>;
  official_logo_url?: Nullable<string>;
  primary_image_url?: Nullable<string>;
  image_source_page?: Nullable<string>;
  image_type?: Nullable<string>;
  image_width?: Nullable<number>;
  image_height?: Nullable<number>;
  image_format?: Nullable<string>;
  image_alt_text?: Nullable<string>;
  image_rights_notes?: Nullable<string>;
  sources?: Nullable<RawSource[]>;
  discovery_geography?: Nullable<string | string[]>;
  discovery_theme?: Nullable<string | string[]>;
  first_discovered_date?: Nullable<string>;
  last_verified_date?: Nullable<string>;
  confidence_score?: Nullable<number>;
  confidence_label?: Nullable<string>;
  verification_notes?: Nullable<string>;
  missing_fields?: Nullable<string[]>;
}

interface RawCoverage {
  geography: string;
  level?: Nullable<string>;
  state_abbreviation?: Nullable<string>;
  search_completed?: Nullable<boolean>;
  themes_searched?: Nullable<string[]>;
  themes_not_searched?: Nullable<string[]>;
  languages?: Nullable<string[]>;
  queries_run?: Nullable<number>;
  example_queries?: Nullable<string[]>;
  source_types_checked?: Nullable<string[]>;
  sources_produced_results?: Nullable<boolean>;
  verified_candidates_found?: Nullable<number>;
  published_events_located_here?: Nullable<number>;
  notes?: Nullable<string>;
}

interface RawCandidate {
  name: string;
  url?: Nullable<string>;
  geography?: Nullable<string>;
  reason?: Nullable<string>;
}

interface RawCompleted {
  completed?: Nullable<boolean>;
}

export interface RawRun {
  run_metadata: {
    execution_date: string;
    execution_datetime?: Nullable<string>;
    coverage_start_date: string;
    coverage_end_date: string;
    language?: Nullable<string>;
    search_languages?: Nullable<string[]>;
    country?: Nullable<string>;
    country_name?: Nullable<string>;
    previous_run_data_available?: Nullable<boolean>;
    total_events?: Nullable<number>;
    new_events?: Nullable<number>;
    updated_events?: Nullable<number>;
    canceled_events?: Nullable<number>;
    postponed_events?: Nullable<number>;
    duplicate_records_merged?: Nullable<number>;
    review_candidates?: Nullable<number>;
    rejected_candidates?: Nullable<number>;
    approximate_queries_run?: Nullable<number>;
    reference_timezone?: Nullable<string>;
    event_id_scheme?: Nullable<string>;
  };
  searched_geographies?: {
    nationwide?: Nullable<RawCompleted>;
    regions?: Nullable<Record<string, RawCompleted>>;
    states?: Nullable<Record<string, RawCompleted>>;
    all_states_and_df_searched?: Nullable<boolean>;
    parana?: Nullable<{
      state_search_completed?: Nullable<boolean>;
      additional_priority_coverage?: Nullable<boolean>;
      cities?: Nullable<Record<string, RawCompleted>>;
      additional_cities_searched?: Nullable<string[]>;
    }>;
    south_region_additional_coverage?: Nullable<boolean>;
    campos_gerais?: Nullable<RawCompleted & { municipalities_searched?: Nullable<string[]> }>;
    ponta_grossa?: Nullable<RawCompleted & { dedicated_queries?: Nullable<number> }>;
  };
  search_coverage?: Nullable<RawCoverage[]>;
  events: RawEvent[];
  rejected_candidates_summary?: Nullable<{
    total_rejected?: Nullable<number>;
    by_reason?: Nullable<Record<string, number>>;
    manual_review?: Nullable<{ total?: Nullable<number>; items?: Nullable<RawCandidate[]> }>;
    rejected_items?: Nullable<RawCandidate[]>;
  }>;
  data_quality_summary?: Nullable<Record<string, unknown>>;
}

export const THEME_ORDER = [
  "ai",
  "software",
  "data",
  "cloud_infra",
  "security",
  "hardware",
  "startups",
  "govtech",
  "academic",
  "community",
  "verticals",
  "careers",
];

const REGION_KEYS: Record<string, string> = {
  norte: "North",
  nordeste: "Northeast",
  "centro-oeste": "Central-West",
  sudeste: "Southeast",
  sul: "South",
  "nacional/online": "National",
  nacional: "National",
  online: "National",
};

export function regionKey(value: Nullable<string>): string {
  if (!value) return "National";
  return REGION_KEYS[value.trim().toLowerCase()] ?? value;
}

const FORMAT_KEYS: Record<string, string> = { in_person: "physical", presencial: "physical" };

const arr = <T>(value: Nullable<T[]>): T[] => (Array.isArray(value) ? value : []);
const val = <T>(value: Nullable<T>): T | null => (value === undefined ? null : value);
const num = (value: unknown): number => (typeof value === "number" ? value : 0);

function toConfidence(value: Nullable<string>): ConfidenceLabel {
  return value === "high" || value === "medium" || value === "low" ? value : "medium";
}

function toEvent(raw: RawEvent): RadarEvent {
  const coordinatesOk = raw.coordinates_verified === true && raw.latitude != null && raw.longitude != null;
  return {
    stable_event_id: raw.event_id,
    event_status: raw.event_status ?? "scheduled",
    change_status: val(raw.change_status),
    event_name: raw.event_name,
    normalized_event_name: val(raw.normalized_event_name),
    edition: val(raw.edition),
    descriptions: {
      short_pt_br: val(raw.short_description_pt),
      detailed_pt_br: val(raw.detailed_description_pt),
    },
    classification: {
      primary_category: raw.primary_category ?? "other",
      secondary_categories: arr(raw.secondary_categories),
      keywords_and_tags: arr(raw.tags),
      event_types: arr(raw.event_types),
      intended_audiences: arr(raw.intended_audiences),
    },
    format: raw.format ? (FORMAT_KEYS[raw.format] ?? raw.format) : "unknown",
    schedule: {
      start_date: val(raw.start_date),
      end_date: val(raw.end_date),
      start_time: val(raw.start_time),
      end_time: val(raw.end_time),
      official_time_zone: val(raw.timezone),
      recurrence_information: val(raw.recurrence),
      registration_opening_date: val(raw.registration_opens),
      registration_closing_date: val(raw.registration_closes),
      call_for_papers_or_submission_deadline: val(raw.submission_deadline),
    },
    location: {
      venue_name: val(raw.venue_name),
      full_address: val(raw.full_address),
      neighborhood: val(raw.neighborhood),
      city: val(raw.city),
      state_name: val(raw.state_name),
      state_abbreviation: val(raw.state_abbreviation),
      brazilian_region: raw.region ? regionKey(raw.region) : raw.state_abbreviation ? null : "National",
      country: val(raw.country),
      postal_code: val(raw.postal_code),
      verified_latitude: coordinatesOk ? (raw.latitude as number) : null,
      verified_longitude: coordinatesOk ? (raw.longitude as number) : null,
    },
    links: {
      online_event_url: val(raw.online_event_url),
      streaming_url: val(raw.streaming_url),
      official_event_website: val(raw.official_website),
      registration_url: val(raw.registration_url),
    },
    organizer: {
      name: val(raw.organizer_name),
      type: val(raw.organizer_type),
      website: val(raw.organizer_website),
      contact_email: val(raw.contact_email),
      contact_telephone: val(raw.contact_phone),
    },
    commercial: {
      free_or_paid_status: val(raw.pricing_status),
      minimum_ticket_price: val(raw.price_min),
      maximum_ticket_price: val(raw.price_max),
      currency: val(raw.currency),
      student_or_community_discounts: val(raw.discounts),
    },
    event_language: arr(raw.event_languages),
    accessibility_details: val(raw.accessibility),
    capacity_or_availability_status: val(raw.availability_status),
    speakers: arr(raw.speakers),
    sponsors: arr(raw.sponsors),
    partners: arr(raw.partners),
    media: {
      official_logo_url: val(raw.official_logo_url),
      primary_event_image_url: val(raw.primary_image_url),
      image_source_page: val(raw.image_source_page),
      image_type: val(raw.image_type),
      image_width: val(raw.image_width),
      image_height: val(raw.image_height),
      image_format: val(raw.image_format),
      image_alternative_text: val(raw.image_alt_text),
      image_rights_notes: val(raw.image_rights_notes),
    },
    source_records: arr(raw.sources)
      .filter((source) => Boolean(source?.url))
      .map((source) => ({
        url: source.url,
        source_title: val(source.source_title),
        source_type: val(source.source_type),
        publisher_or_organization: val(source.publisher),
        publication_or_update_date: val(source.published_or_updated),
        access_date: val(source.accessed),
        specific_facts_verified: arr(source.facts_verified),
      })),
    discovery_geography: Array.isArray(raw.discovery_geography)
      ? raw.discovery_geography.filter(Boolean).join(" · ") || null
      : val(raw.discovery_geography),
    discovery_themes: (Array.isArray(raw.discovery_theme) ? raw.discovery_theme : String(raw.discovery_theme ?? "").split(","))
      .map((theme) => String(theme).trim())
      .filter(Boolean),
    first_discovered_date: val(raw.first_discovered_date),
    last_verified_date: val(raw.last_verified_date),
    confidence_score: val(raw.confidence_score),
    confidence_label: toConfidence(raw.confidence_label),
    verification_notes: val(raw.verification_notes),
    missing_fields: arr(raw.missing_fields),
  };
}

function allCompleted(entries: Nullable<Record<string, RawCompleted>>): { done: number; total: number } {
  const values = Object.values(entries ?? {});
  return { done: values.filter((entry) => entry?.completed).length, total: values.length };
}

function toCoverageFlags(raw: RawRun["searched_geographies"]): CoverageFlag[] {
  if (!raw) return [];
  const regions = allCompleted(raw.regions);
  const states = allCompleted(raw.states);
  const priorityCities = Object.keys(raw.parana?.cities ?? {}).length;
  const extraCities = arr(raw.parana?.additional_cities_searched).length;
  const municipalities = arr(raw.campos_gerais?.municipalities_searched).length;
  const queries = raw.ponta_grossa?.dedicated_queries;
  return [
    { label: "Busca nacional", done: Boolean(raw.nationwide?.completed), detail: null, items: [] },
    {
      label: "As cinco regiões",
      done: regions.total > 0 && regions.done === regions.total,
      detail: `${regions.done}/${regions.total} regiões`,
      items: [],
    },
    {
      label: "Todos os estados e o DF",
      done: Boolean(raw.all_states_and_df_searched),
      detail: `${states.done}/${states.total} unidades federativas`,
      items: [],
    },
    { label: "Cobertura adicional do Sul", done: Boolean(raw.south_region_additional_coverage), detail: null, items: [] },
    {
      label: "Paraná: estado e cidades",
      done: Boolean(raw.parana?.state_search_completed && raw.parana?.additional_priority_coverage),
      detail: `${priorityCities} cidades prioritárias + ${extraCities} adicionais`,
      items: [...Object.keys(raw.parana?.cities ?? {}), ...arr(raw.parana?.additional_cities_searched)],
    },
    {
      label: "Campos Gerais (busca dedicada)",
      done: Boolean(raw.campos_gerais?.completed),
      detail: municipalities ? `${municipalities} municípios pesquisados` : null,
      items: arr(raw.campos_gerais?.municipalities_searched),
    },
    {
      label: "Ponta Grossa (busca dedicada)",
      done: Boolean(raw.ponta_grossa?.completed),
      detail: queries ? `${queries} buscas dedicadas` : null,
      items: [],
    },
  ];
}

function toCoverage(raw: Nullable<RawCoverage[]>): RadarRun["search_coverage"] {
  const geographies: CoverageGeography[] = arr(raw).map((entry) => ({
    geography: entry.geography,
    level: entry.level ?? "city",
    state_abbreviation: val(entry.state_abbreviation),
    search_completed: Boolean(entry.search_completed),
    themes_searched: arr(entry.themes_searched),
    languages_used: arr(entry.languages),
    qualifying_publishable_results_found:
      (entry.published_events_located_here ?? entry.verified_candidates_found ?? 0) > 0,
    queries_run: val(entry.queries_run),
    published_events: val(entry.published_events_located_here),
    notes: val(entry.notes),
    themes_not_searched: arr(entry.themes_not_searched),
    example_queries: arr(entry.example_queries),
    source_types_checked: arr(entry.source_types_checked),
    verified_candidates_found: val(entry.verified_candidates_found),
    sources_produced_results: val(entry.sources_produced_results),
  }));
  const seen = new Set(
    arr(raw).flatMap((entry) => [...arr(entry.themes_searched), ...arr(entry.themes_not_searched)]),
  );
  const theme_catalog = [...THEME_ORDER.filter((theme) => seen.has(theme)), ...[...seen].filter((t) => !THEME_ORDER.includes(t))];
  return { theme_catalog, geographies };
}

function toCandidate(raw: RawCandidate, reason: string | null): Candidate {
  return {
    name: raw.name,
    location: val(raw.geography),
    reason: reason ?? raw.reason ?? "rejected",
    details: reason ? val(raw.reason) : null,
    source_url: val(raw.url),
  };
}

const STAT_KEYS: [key: string, label: string, ofTotal: boolean][] = [
  ["published_events", "Eventos publicados", false],
  ["confidence_high", "Confiança alta", true],
  ["confidence_medium", "Confiança média", true],
  ["events_with_multiple_sources", "Com mais de uma fonte", true],
  ["events_with_official_website", "Com site oficial", true],
  ["events_with_registration_url", "Com link de inscrição", true],
  ["events_with_price_information", "Com informação de preço", true],
  ["events_with_verified_coordinates", "Com coordenadas verificadas", true],
  ["events_with_verified_image", "Com imagem verificada", true],
  ["events_without_start_date_call_or_program", "Chamadas e programas sem data de início", true],
  ["events_ending_or_closing_within_7_days", "Terminam ou fecham inscrições em 7 dias", true],
];

function record(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, number] => typeof entry[1] === "number"));
}

function toDataQuality(raw: Nullable<Record<string, unknown>>, totalEvents: number): RadarRun["data_quality"] {
  const source = raw ?? {};
  const total = typeof source.published_events === "number" ? source.published_events : totalEvents;
  const stats: Stat[] = STAT_KEYS.filter(([key]) => typeof source[key] === "number").map(([key, label, ofTotal]) => ({
    label,
    value: source[key] as number,
    ...(ofTotal ? { total } : {}),
  }));
  const regions = record(source.region_breakdown);
  const checks = source.checks && typeof source.checks === "object" ? source.checks : {};
  return {
    stats,
    events_by_region: Object.fromEntries(Object.entries(regions).map(([key, value]) => [regionKey(key), value])),
    events_by_primary_category: record(source.primary_category_breakdown),
    events_by_status: record(source.status_breakdown),
    events_by_format: Object.fromEntries(
      Object.entries(record(source.format_breakdown)).map(([key, value]) => [
        key === "null" ? "unknown" : (FORMAT_KEYS[key] ?? key),
        value,
      ]),
    ),
    missing_field_counts: record(source.most_frequent_missing_fields),
    inferred_values_removed: record(source.inferred_values_removed),
    quality_checks: Object.fromEntries(
      Object.entries(checks).filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
    ),
    limitations: arr(source.known_limitations as Nullable<string[]>).filter((item) => typeof item === "string"),
  };
}

export function assertRawRun(raw: RawRun, file: string): void {
  const problems: string[] = [];
  if (!raw?.run_metadata?.execution_date) problems.push("run_metadata.execution_date ausente");
  if (!Array.isArray(raw?.events)) problems.push("events ausente");
  for (const event of arr(raw?.events)) {
    const label = event?.event_name ?? event?.event_id ?? "sem nome";
    if (!event?.event_id) problems.push(`${label}: event_id ausente`);
    if (!event?.event_name) problems.push(`${label}: event_name ausente`);
    if (!event?.start_date && !event?.end_date && !event?.registration_closes && !event?.submission_deadline) {
      problems.push(`${label}: nenhuma data ou prazo`);
    }
  }
  if (problems.length > 0) {
    throw new Error(`data/runs/${file} inválido: ${problems.slice(0, 10).join("; ")}`);
  }
}

export function normalizeRun(raw: RawRun): RadarRun {
  const meta = raw.run_metadata;
  const events = raw.events.map(toEvent);
  const rejected = raw.rejected_candidates_summary;
  const review = arr(rejected?.manual_review?.items).map((item) => toCandidate(item, "review"));
  const rejectedItems = arr(rejected?.rejected_items).map((item) => toCandidate(item, null));
  return {
    run_metadata: {
      execution_date: meta.execution_date,
      execution_datetime: val(meta.execution_datetime),
      coverage_start_date: meta.coverage_start_date,
      coverage_end_date: meta.coverage_end_date,
      language: meta.language ?? "pt-BR",
      search_languages: arr(meta.search_languages),
      country: meta.country_name ?? meta.country ?? "Brasil",
      total_events: meta.total_events ?? events.length,
      new_events: num(meta.new_events),
      updated_events: num(meta.updated_events),
      canceled_events: num(meta.canceled_events),
      postponed_events: num(meta.postponed_events),
      duplicate_records_merged: num(meta.duplicate_records_merged),
      review_candidates: meta.review_candidates ?? review.length,
      rejected_candidates: meta.rejected_candidates ?? rejected?.total_rejected ?? rejectedItems.length,
      approximate_queries_run: val(meta.approximate_queries_run),
      previous_run_data_available: val(meta.previous_run_data_available),
      reference_timezone: val(meta.reference_timezone),
      event_id_scheme: val(meta.event_id_scheme),
    },
    coverage_flags: toCoverageFlags(raw.searched_geographies),
    search_coverage: toCoverage(raw.search_coverage),
    events,
    review_candidates: review,
    rejected_candidates: rejectedItems,
    rejected_by_reason: record(rejected?.by_reason),
    data_quality: toDataQuality(raw.data_quality_summary, events.length),
  };
}
