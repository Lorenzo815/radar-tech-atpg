import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cacheLife } from "next/cache";
import { eventTypeLabel } from "./labels";
import { isoDateInSaoPaulo } from "./format";
import type { EventSummary, PublishedEvent, RadarEvent, RadarRun } from "./types";

const RUNS_DIR = join(process.cwd(), "data", "runs");

const CITE_TOKEN = /<cite>[\s\S]*?<\/cite>/g;
const INTERNAL_KEYS = new Set(["citation"]);

// Strips research-tool artifacts (e.g. "<cite>turn1search601</cite>") and internal keys,
// and turns empty strings into null so the UI only deals with real values.
function sanitize(value: unknown): unknown {
  if (typeof value === "string") {
    const cleaned = value.replace(CITE_TOKEN, "").replace(/\s{2,}/g, " ").trim();
    return cleaned === "" ? null : cleaned;
  }
  if (Array.isArray(value)) {
    return value.map(sanitize).filter((item) => item !== null);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !INTERNAL_KEYS.has(key))
        .map(([key, item]) => [key, sanitize(item)]),
    );
  }
  return value;
}

function assertValidRun(run: RadarRun, file: string): void {
  const problems: string[] = [];
  if (!run.run_metadata?.execution_date) problems.push("run_metadata.execution_date");
  if (!Array.isArray(run.events)) problems.push("events");
  if (!Array.isArray(run.search_coverage?.geographies)) problems.push("search_coverage.geographies");
  for (const event of run.events ?? []) {
    if (!event.stable_event_id || !event.event_name || !event.schedule?.start_date) {
      problems.push(`evento inválido: ${event.event_name ?? event.stable_event_id ?? "sem nome"}`);
    }
  }
  if (problems.length > 0) {
    throw new Error(`data/runs/${file} inválido: ${problems.join(", ")}`);
  }
}

/**
 * Picks the most recent run in data/runs by its run_metadata.execution_date,
 * regardless of file name. Ties are broken by file name so the choice is deterministic.
 */
function loadLatestRun(): { run: RadarRun; file: string } {
  const files = readdirSync(RUNS_DIR).filter((file) => file.toLowerCase().endsWith(".json"));
  let latest: { run: RadarRun; file: string; date: string } | null = null;
  for (const file of files) {
    let parsed: RadarRun;
    try {
      parsed = JSON.parse(readFileSync(join(RUNS_DIR, file), "utf8")) as RadarRun;
    } catch (error) {
      throw new Error(`data/runs/${file} não é um JSON válido: ${(error as Error).message}`);
    }
    const date = parsed.run_metadata?.execution_date ?? "";
    if (!latest || date > latest.date || (date === latest.date && file > latest.file)) {
      latest = { run: parsed, file, date };
    }
  }
  if (!latest) throw new Error("Nenhuma execução encontrada em data/runs");
  return latest;
}

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildEvents(source: RadarEvent[]): PublishedEvent[] {
  const used = new Map<string, number>();
  return [...source]
    .filter((event) => event.confidence_label !== "low")
    .sort(
      (a, b) =>
        a.schedule.start_date.localeCompare(b.schedule.start_date) ||
        a.event_name.localeCompare(b.event_name, "pt-BR"),
    )
    .map((event) => {
      const base = slugify(event.stable_event_id) || slugify(event.event_name);
      const count = used.get(base) ?? 0;
      used.set(base, count + 1);
      return { ...event, slug: count === 0 ? base : `${base}-${count + 1}` };
    });
}

const latest = loadLatestRun();

export const run = sanitize(latest.run) as RadarRun;
assertValidRun(run, latest.file);

/** File name of the run currently published, e.g. for display or debugging. */
export const runFile = latest.file;

export const events: PublishedEvent[] = buildEvents(run.events);

export function getEventBySlug(slug: string): PublishedEvent | undefined {
  return events.find((event) => event.slug === slug);
}

/** Today's date in Brazil, cached so pages stay static and refresh hourly. */
export async function getToday(): Promise<string> {
  "use cache";
  cacheLife("hours");
  return isoDateInSaoPaulo(new Date());
}

export function endDateOf(event: RadarEvent): string {
  return event.schedule.end_date ?? event.schedule.start_date;
}

export function hasEnded(event: RadarEvent, today: string): boolean {
  return endDateOf(event) < today;
}

export function isHappeningNow(event: RadarEvent, today: string): boolean {
  return event.schedule.start_date <= today && endDateOf(event) >= today;
}

export function upcomingEvents(today: string): PublishedEvent[] {
  return events.filter((event) => !hasEnded(event, today));
}

const CAMPOS_GERAIS_CITIES = new Set(
  [
    "Ponta Grossa",
    "Carambeí",
    "Castro",
    "Palmeira",
    "Tibagi",
    "Telêmaco Borba",
    "Jaguariaíva",
    "Piraí do Sul",
    "Arapoti",
    "Sengés",
    "Ipiranga",
    "Imbaú",
    "Ortigueira",
    "Reserva",
    "Ventania",
    "Porto Amazonas",
  ].map((city) => city.toLowerCase()),
);

export function isCamposGerais(event: RadarEvent): boolean {
  const city = event.location.city?.toLowerCase();
  if (city && CAMPOS_GERAIS_CITIES.has(city)) return true;
  return /campos gerais|ponta grossa/i.test(event.discovery_geography ?? "");
}

export function openDeadline(event: RadarEvent, today: string): EventSummary["openDeadline"] {
  const candidates: NonNullable<EventSummary["openDeadline"]>[] = [];
  const { registration_closing_date: registration, call_for_papers_or_submission_deadline: submission } =
    event.schedule;
  if (registration && registration >= today) candidates.push({ kind: "registration", date: registration });
  if (submission && submission >= today) candidates.push({ kind: "submission", date: submission });
  return candidates.sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
}

export function toSummary(event: PublishedEvent, today: string): EventSummary {
  const typeLabels = [...new Set(event.classification.event_types.map(eventTypeLabel))];
  const searchText = [
    event.event_name,
    event.edition,
    event.descriptions.short_pt_br,
    event.descriptions.detailed_pt_br,
    event.location.venue_name,
    event.location.city,
    event.location.state_name,
    event.location.state_abbreviation,
    event.organizer.name,
    ...event.classification.keywords_and_tags,
    ...event.classification.intended_audiences,
    ...event.partners,
    ...typeLabels,
  ]
    .filter(Boolean)
    .join(" ")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  return {
    slug: event.slug,
    name: event.event_name,
    edition: event.edition,
    shortDescription: event.descriptions.short_pt_br,
    status: event.event_status,
    startDate: event.schedule.start_date,
    endDate: endDateOf(event),
    startTime: event.schedule.start_time,
    city: event.location.city,
    stateAbbreviation: event.location.state_abbreviation,
    region: event.location.brazilian_region,
    venue: event.location.venue_name,
    format: event.format,
    category: event.classification.primary_category,
    categories: [event.classification.primary_category, ...event.classification.secondary_categories],
    typeLabels,
    priceStatus: event.commercial.free_or_paid_status,
    availability: event.capacity_or_availability_status,
    confidence: event.confidence_label,
    imageUrl: event.media.primary_event_image_url ?? event.media.official_logo_url,
    imageAlt: event.media.image_alternative_text,
    openDeadline: openDeadline(event, today),
    isCamposGerais: isCamposGerais(event),
    searchText,
  };
}
