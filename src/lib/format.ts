import type { RadarEvent } from "./types";

const LOCALE = "pt-BR";

// Dates in the dataset are calendar dates (YYYY-MM-DD); format them in UTC so they never shift.
function toUtcDate(isoDate: string): Date {
  return new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
}

function format(isoDate: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC", ...options })
    .format(toUtcDate(isoDate))
    .replace(/\./g, "");
}

export function formatDate(isoDate: string | null | undefined): string | null {
  if (!isoDate) return null;
  return format(isoDate, { day: "numeric", month: "long", year: "numeric" });
}

export function formatShortDate(isoDate: string): string {
  return format(isoDate, { day: "2-digit", month: "short", year: "numeric" });
}

export function formatWeekday(isoDate: string): string {
  return format(isoDate, { weekday: "long" });
}

export function dateParts(isoDate: string) {
  return {
    day: format(isoDate, { day: "2-digit" }),
    month: format(isoDate, { month: "short" }),
    year: format(isoDate, { year: "numeric" }),
  };
}

export function formatDateRange(start: string, end: string | null): string {
  if (!end || end === start) return format(start, { day: "numeric", month: "short", year: "numeric" });
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  const sameMonth = sameYear && start.slice(5, 7) === end.slice(5, 7);
  if (sameMonth) {
    return `${format(start, { day: "numeric" })}–${format(end, { day: "numeric", month: "short", year: "numeric" })}`;
  }
  if (sameYear) {
    return `${format(start, { day: "numeric", month: "short" })} – ${format(end, { day: "numeric", month: "short", year: "numeric" })}`;
  }
  return `${formatShortDate(start)} – ${formatShortDate(end)}`;
}

export function monthKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function formatMonth(key: string): string {
  const label = format(`${key}-01`, { month: "long", year: "numeric" });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatTime(time: string | null | undefined): string | null {
  if (!time) return null;
  const [hours, minutes] = time.split(":");
  return minutes && minutes !== "00" ? `${hours}h${minutes}` : `${hours}h`;
}

export function formatTimeRange(start: string | null, end: string | null): string | null {
  const from = formatTime(start);
  const to = formatTime(end);
  if (from && to) return `${from} às ${to}`;
  if (from) return `A partir das ${from}`;
  if (to) return `Até ${to}`;
  return null;
}

export function formatPrice(value: number, currency: string | null): string {
  if (value === 0) return "Gratuito";
  return new Intl.NumberFormat(LOCALE, { style: "currency", currency: currency ?? "BRL" }).format(value);
}

export function formatPriceRange(event: RadarEvent): string | null {
  const { minimum_ticket_price: min, maximum_ticket_price: max, currency } = event.commercial;
  if (min == null && max == null) return null;
  if (min != null && max != null && min !== max) {
    return `${formatPrice(min, currency)} a ${formatPrice(max, currency)}`;
  }
  if (min != null && max == null && min > 0) return `A partir de ${formatPrice(min, currency)}`;
  return formatPrice((min ?? max) as number, currency);
}

/** Current calendar date in Brazil's official time zone, as YYYY-MM-DD. */
export function isoDateInSaoPaulo(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((toUtcDate(toIso).getTime() - toUtcDate(fromIso).getTime()) / 86_400_000);
}

export function relativeDays(todayIso: string, targetIso: string): string {
  const days = daysBetween(todayIso, targetIso);
  if (days === 0) return "hoje";
  if (days === 1) return "amanhã";
  if (days > 1) return `em ${days} dias`;
  return `há ${Math.abs(days)} dias`;
}

export function formatScore(score: number | null): string | null {
  if (score == null) return null;
  return `${Math.round(score * 100)}%`;
}

export function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function locationLine(event: RadarEvent): string | null {
  const { city, state_abbreviation } = event.location;
  if (city && state_abbreviation) return `${city}, ${state_abbreviation}`;
  return city ?? state_abbreviation ?? (event.format === "online" ? "Online" : null);
}

export function mapsUrl(event: RadarEvent): string | null {
  const { verified_latitude: lat, verified_longitude: lng } = event.location;
  if (lat != null && lng != null) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  const query = [
    event.location.venue_name,
    event.location.full_address,
    event.location.city,
    event.location.state_abbreviation,
  ]
    .filter(Boolean)
    .join(", ");
  if (!query || event.format === "online") return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function compactDate(isoDate: string): string {
  return isoDate.slice(0, 10).replace(/-/g, "");
}

function addDays(isoDate: string, days: number): string {
  const date = toUtcDate(isoDate);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Calendar link. Open calls without a start date become an all-day reminder on their
 * deadline; returns null when there is no usable date.
 */
export function googleCalendarUrl(event: RadarEvent, pageUrl?: string): string | null {
  const { end_date, end_time, official_time_zone } = event.schedule;
  const deadline =
    event.schedule.registration_closing_date ?? event.schedule.call_for_papers_or_submission_deadline;
  const start = event.schedule.start_date ?? deadline;
  if (!start) return null;
  const start_time = event.schedule.start_date ? event.schedule.start_time : null;
  const end = event.schedule.start_date ? (end_date ?? start) : start;
  const title = event.schedule.start_date ? event.event_name : `Prazo: ${event.event_name}`;
  let dates: string;
  if (start_time) {
    const startStamp = `${compactDate(start)}T${start_time.replace(/:/g, "").padEnd(6, "0")}`;
    const endStamp = `${compactDate(end)}T${(end_time ?? start_time).replace(/:/g, "").padEnd(6, "0")}`;
    dates = `${startStamp}/${endStamp}`;
  } else {
    dates = `${compactDate(start)}/${compactDate(addDays(end, 1))}`;
  }
  const details = [
    event.descriptions.short_pt_br,
    event.links.official_event_website,
    pageUrl ? `Radar Tech ATPG: ${pageUrl}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");
  const location = [event.location.venue_name, event.location.full_address, locationLine(event)]
    .filter(Boolean)
    .join(", ");
  const params = new URLSearchParams({ action: "TEMPLATE", text: title, dates, details });
  if (location) params.set("location", location);
  if (start_time) params.set("ctz", official_time_zone ?? "America/Sao_Paulo");
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** UTC offset such as "-03:00" for an IANA time zone on a given date. */
export function utcOffset(timeZone: string | null, isoDate: string): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: timeZone ?? "America/Sao_Paulo", timeZoneName: "longOffset" })
      .formatToParts(toUtcDate(isoDate))
      .find((item) => item.type === "timeZoneName")?.value;
    const match = part?.match(/GMT([+-]\d{2}:\d{2})/);
    return match ? match[1] : "-03:00";
  } catch {
    return "-03:00";
  }
}

/** Human label for the event's time zone: Brasília time or the local UTC offset. */
export function timeZoneLabel(timeZone: string | null, isoDate: string | null): string {
  const offset = utcOffset(timeZone, isoDate ?? "2027-01-01");
  if (offset === "-03:00") return "Horário de Brasília";
  return `Horário local (UTC${offset.replace(":00", "").replace(/^([+-])0/, "$1")})`;
}
