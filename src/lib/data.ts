import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cacheLife } from "next/cache";
import { audienceLabel, eventTypeLabel, organizerTypeLabel } from "./labels";
import { daysBetween, isoDateInSaoPaulo } from "./format";
import { assertRawRun, normalizeRun, type RawRun } from "./normalize";
import type { EventSummary, PublishedEvent, RadarEvent, RadarRun } from "./types";

const RUNS_DIR = join(process.cwd(), "data", "runs");
const IMAGES_FILE = join(process.cwd(), "data", "enrichment", "images.json");
const CITE_TOKEN = /<cite>[\s\S]*?<\/cite>/g;

// Strips research-tool artifacts (e.g. "<cite>turn1search601</cite>") and turns empty
// strings into null so the UI only deals with real values.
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
        .filter(([key]) => key !== "citation")
        .map(([key, item]) => [key, sanitize(item)]),
    );
  }
  return value;
}

/**
 * Picks the most recent run in data/runs by its run_metadata.execution_date (then
 * execution_datetime), regardless of file name. Ties fall back to the file name.
 */
function loadLatestRun(): { raw: RawRun; file: string } {
  const files = readdirSync(RUNS_DIR).filter((file) => file.toLowerCase().endsWith(".json"));
  let latest: { raw: RawRun; file: string; key: string } | null = null;
  for (const file of files) {
    let parsed: RawRun;
    try {
      parsed = JSON.parse(readFileSync(join(RUNS_DIR, file), "utf8")) as RawRun;
    } catch (error) {
      throw new Error(`data/runs/${file} não é um JSON válido: ${(error as Error).message}`);
    }
    const meta = parsed.run_metadata;
    // Runs without a timestamp count as midnight of their execution date.
    const stamp = meta?.execution_datetime ?? `${meta?.execution_date ?? ""}T00:00:00`;
    const key = `${meta?.execution_date ?? ""}|${stamp}|${file}`;
    if (!latest || key > latest.key) latest = { raw: parsed, file, key };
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

function deadlinesOf(event: RadarEvent): string[] {
  const { registration_closing_date: registration, call_for_papers_or_submission_deadline: submission } =
    event.schedule;
  return [registration, submission].filter((date): date is string => Boolean(date)).sort();
}

/** Date that represents the event in lists: its start, or its deadline for open calls. */
export function anchorDateOf(event: RadarEvent): string {
  return (event.schedule.start_date ?? deadlinesOf(event)[0] ?? event.schedule.end_date) as string;
}

/** Last day the event (or its call) is still relevant. */
export function endDateOf(event: RadarEvent): string {
  const { start_date, end_date } = event.schedule;
  return (end_date ?? start_date ?? deadlinesOf(event).at(-1)) as string;
}

function buildEvents(source: RadarEvent[]): PublishedEvent[] {
  const used = new Map<string, number>();
  return [...source]
    .filter((event) => event.confidence_label !== "low")
    .sort(
      (a, b) =>
        anchorDateOf(a).localeCompare(anchorDateOf(b)) || a.event_name.localeCompare(b.event_name, "pt-BR"),
    )
    .map((event) => {
      const base = slugify(event.stable_event_id) || slugify(event.event_name);
      const count = used.get(base) ?? 0;
      used.set(base, count + 1);
      return { ...event, slug: count === 0 ? base : `${base}-${count + 1}` };
    });
}

const latest = loadLatestRun();
const sanitized = sanitize(latest.raw) as RawRun;
assertRawRun(sanitized, latest.file);

interface EnrichedImage {
  url: string;
  source_page: string;
  width: number | null;
  height: number | null;
  format: string | null;
  alt: string | null;
}

const IMAGE_FIELDS = new Set([
  "primary_image_url",
  "image_source_page",
  "image_type",
  "image_width",
  "image_height",
  "image_format",
  "image_alt_text",
  "image_rights_notes",
]);

function loadEnrichedImages(): Record<string, EnrichedImage> {
  if (!existsSync(IMAGES_FILE)) return {};
  try {
    const data = JSON.parse(readFileSync(IMAGES_FILE, "utf8")) as { images?: Record<string, EnrichedImage> };
    return data.images ?? {};
  } catch {
    return {};
  }
}

// Adds promotional images found on each event's own pages (scripts/enrich-images.mjs)
// to events that the agent left without an image. Agent-provided images always win.
function withEnrichedImages(source: RadarRun): RadarRun {
  const images = loadEnrichedImages();
  return {
    ...source,
    events: source.events.map((event) => {
      const image = images[event.stable_event_id];
      if (!image?.url?.startsWith("https://") || event.media.primary_event_image_url) return event;
      return {
        ...event,
        media: {
          ...event.media,
          primary_event_image_url: image.url,
          image_source_page: image.source_page,
          image_type: "promotional_image",
          image_width: image.width,
          image_height: image.height,
          image_format: image.format,
          image_alternative_text: image.alt ?? `Imagem de divulgação de ${event.event_name}`,
          image_rights_notes:
            "Imagem de divulgação publicada pela organização na página do evento; direitos reservados aos respectivos titulares.",
        },
        missing_fields: event.missing_fields.filter((field) => !IMAGE_FIELDS.has(field)),
      };
    }),
  };
}

export const run: RadarRun = withEnrichedImages(normalizeRun(sanitized));

/** Number of events whose image came from the enrichment step rather than the agent. */
export const enrichedImageCount = run.events.filter((event) => event.media.image_type === "promotional_image").length;

/** File name of the run currently published. */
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

export function hasEnded(event: RadarEvent, today: string): boolean {
  return endDateOf(event) < today;
}

export function isHappeningNow(event: RadarEvent, today: string): boolean {
  const start = event.schedule.start_date;
  return Boolean(start && start <= today && endDateOf(event) >= today) && event.event_status !== "canceled";
}

const LONG_RUNNING_DAYS = 14;

export function isLongRunning(event: RadarEvent): boolean {
  const { start_date, end_date } = event.schedule;
  return Boolean(start_date && end_date && daysBetween(start_date, end_date) > LONG_RUNNING_DAYS);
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
    "Imbituva",
    "Ortigueira",
    "Reserva",
    "Ventania",
    "Porto Amazonas",
    "Teixeira Soares",
  ].map((city) => city.toLowerCase()),
);

export function isCamposGerais(event: RadarEvent): boolean {
  const city = event.location.city?.toLowerCase();
  return Boolean(city && CAMPOS_GERAIS_CITIES.has(city));
}

export function openDeadline(event: RadarEvent, today: string): EventSummary["openDeadline"] {
  const candidates: NonNullable<EventSummary["openDeadline"]>[] = [];
  const { registration_closing_date: registration, call_for_papers_or_submission_deadline: submission } =
    event.schedule;
  if (registration && registration >= today) candidates.push({ kind: "registration", date: registration });
  if (submission && submission >= today) candidates.push({ kind: "submission", date: submission });
  return candidates.sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
}

function normalizeText(text: string): string {
  return text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function toSummary(event: PublishedEvent, today: string): EventSummary {
  const typeLabels = [...new Set(event.classification.event_types.map(eventTypeLabel))];
  const isLive = isHappeningNow(event, today);
  const anchor = anchorDateOf(event);
  const searchText = normalizeText(
    [
      event.event_name,
      event.descriptions.short_pt_br,
      event.descriptions.detailed_pt_br,
      event.edition,
      event.location.venue_name,
      event.location.neighborhood,
      event.location.city,
      event.location.state_name,
      event.location.state_abbreviation,
      event.organizer.name,
      organizerTypeLabel(event.organizer.type),
      ...event.classification.keywords_and_tags,
      ...event.classification.intended_audiences.map(audienceLabel),
      ...event.partners,
      ...event.speakers,
      ...typeLabels,
    ]
      .filter(Boolean)
      .join(" "),
  );

  return {
    slug: event.slug,
    name: event.event_name,
    shortDescription: event.descriptions.short_pt_br,
    status: event.event_status,
    changeStatus: event.change_status,
    startDate: event.schedule.start_date,
    endDate: event.schedule.end_date,
    // Ongoing events are listed under the current month rather than their past start.
    anchorDate: isLive && anchor < today ? today : anchor,
    startTime: event.schedule.start_time,
    city: event.location.city,
    stateAbbreviation: event.location.state_abbreviation,
    region: event.location.brazilian_region,
    format: event.format,
    category: event.classification.primary_category,
    categories: [event.classification.primary_category, ...event.classification.secondary_categories],
    typeLabels,
    audiences: event.classification.intended_audiences,
    organizerType: event.organizer.type,
    languages: event.event_language,
    priceStatus: event.commercial.free_or_paid_status,
    availability: event.capacity_or_availability_status,
    confidence: event.confidence_label,
    imageUrl: event.media.primary_event_image_url ? `/imagens/${event.slug}` : null,
    imageAlt: event.media.image_alternative_text,
    openDeadline: openDeadline(event, today),
    lastDate: endDateOf(event),
    isLive,
    isLongRunning: isLongRunning(event),
    isCamposGerais: isCamposGerais(event),
    searchText,
  };
}
