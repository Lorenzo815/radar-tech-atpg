import { notFound } from "next/navigation";
import { anchorDateOf, events, getEventBySlug } from "@/lib/data";
import { locationLine, utcOffset } from "@/lib/format";
import { SITE_URL } from "@/lib/site";

export function generateStaticParams() {
  return events.map((event) => ({ slug: event.slug }));
}

function escapeText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

// RFC 5545 lines must be folded at 75 octets; folding by characters is a safe approximation.
function fold(line: string): string {
  const parts: string[] = [];
  for (let index = 0; index < line.length; index += 72) parts.push(line.slice(index, index + 72));
  return parts.join("\r\n ");
}

function compactDate(isoDate: string): string {
  return isoDate.replace(/-/g, "");
}

function nextDay(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function utcStamp(isoDate: string, time: string, timeZone: string | null): string {
  const normalized = time.length === 5 ? `${time}:00` : time;
  const date = new Date(`${isoDate}T${normalized}${utcOffset(timeZone, isoDate)}`);
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export async function GET(_request: Request, { params }: RouteContext<"/eventos/[slug]/agenda.ics">) {
  const { slug } = await params;
  const event = getEventBySlug(slug);
  if (!event) notFound();

  const { schedule } = event;
  const isDeadlineOnly = !schedule.start_date;
  const start = schedule.start_date ?? anchorDateOf(event);
  const end = isDeadlineOnly ? start : (schedule.end_date ?? start);
  const timed = !isDeadlineOnly && Boolean(schedule.start_time);
  const pageUrl = `${SITE_URL}/eventos/${event.slug}`;
  const location = [event.location.venue_name, event.location.full_address, locationLine(event)].filter(Boolean).join(", ");
  const description = [event.descriptions.short_pt_br, event.links.official_event_website, `Radar Tech ATPG: ${pageUrl}`]
    .filter(Boolean)
    .join("\n\n");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ATPG//Radar Tech//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.slug}@radar-tech-atpg`,
    `DTSTAMP:${utcStamp(event.last_verified_date ?? start, "00:00", "UTC")}`,
    timed
      ? `DTSTART:${utcStamp(start, schedule.start_time as string, schedule.official_time_zone)}`
      : `DTSTART;VALUE=DATE:${compactDate(start)}`,
    timed
      ? `DTEND:${utcStamp(end, (schedule.end_time ?? schedule.start_time) as string, schedule.official_time_zone)}`
      : `DTEND;VALUE=DATE:${compactDate(nextDay(end))}`,
    `SUMMARY:${escapeText(isDeadlineOnly ? `Prazo: ${event.event_name}` : event.event_name)}`,
    `DESCRIPTION:${escapeText(description)}`,
    location ? `LOCATION:${escapeText(location)}` : null,
    `URL:${event.links.official_event_website ?? pageUrl}`,
    event.event_status === "canceled" ? "STATUS:CANCELLED" : "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter((line): line is string => Boolean(line));

  return new Response(`${lines.map(fold).join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${event.slug.slice(0, 60)}.ics"`,
    },
  });
}
