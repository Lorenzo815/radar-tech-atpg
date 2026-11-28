import Link from "next/link";
import type { CSSProperties } from "react";
import { CoverImage } from "./CoverImage";
import {
  availabilityLabel,
  categoryColor,
  categoryLabel,
  formatLabel,
  isDisruptedStatus,
  priceLabel,
  regionLabel,
  statusLabel,
} from "@/lib/labels";
import { dateParts, formatDateRange, formatShortDate, formatTime } from "@/lib/format";
import type { EventSummary } from "@/lib/types";

export function EventVisual({
  category,
  date,
  imageUrl,
  imageAlt,
  name,
  caption,
  size = "card",
}: {
  category: string;
  date: string;
  imageUrl: string | null;
  imageAlt: string | null;
  name: string;
  caption?: string;
  size?: "card" | "hero";
}) {
  const { day, month, year } = dateParts(date);
  const style = { "--category": categoryColor(category) } as CSSProperties;
  return (
    <div className={`event-visual event-visual--${size}${imageUrl ? " event-visual--image" : ""}`} style={style}>
      <span className="event-visual__category" aria-hidden="true">
        {categoryLabel(category)}
      </span>
      {imageUrl && (
        <CoverImage
          src={imageUrl}
          alt={imageAlt ?? `Imagem de divulgação de ${name}`}
          sizes={size === "hero" ? "(max-width: 720px) 100vw, 480px" : "(max-width: 720px) 96px, 400px"}
          priority={size === "hero"}
        />
      )}
      <span className="date-tile" aria-hidden="true">
        {caption && <span className="date-tile__caption">{caption}</span>}
        <span className="date-tile__day">{day}</span>
        <span className="date-tile__month">{month}</span>
        <span className="date-tile__year">{year}</span>
      </span>
    </div>
  );
}

export function eventWhen(event: Pick<EventSummary, "startDate" | "endDate" | "openDeadline" | "anchorDate">) {
  if (event.startDate) return formatDateRange(event.startDate, event.endDate);
  return `Prazo: ${formatShortDate(event.openDeadline?.date ?? event.anchorDate)}`;
}

export function EventCard({ event }: { event: EventSummary }) {
  const time = event.startDate ? formatTime(event.startTime) : null;
  const disrupted = isDisruptedStatus(event.status);
  const place =
    [event.city, event.stateAbbreviation].filter(Boolean).join(", ") ||
    (event.region === "National" ? regionLabel(event.region) : formatLabel(event.format));
  const showStatus = disrupted || event.status === "call_open";
  // Long free-text availability notes stay on the detail page to keep cards scannable.
  const availability = event.availability && event.availability.length <= 28 ? availabilityLabel(event.availability) : null;
  return (
    <article className={`event-card${disrupted ? " event-card--disrupted" : ""}`}>
      <Link href={`/eventos/${event.slug}`} className="event-card__link">
        <EventVisual
          category={event.category}
          date={event.anchorDate}
          caption={!event.startDate ? "prazo" : event.isLive ? (event.isLongRunning ? "até" : "agora") : undefined}
          imageUrl={event.imageUrl}
          imageAlt={event.imageAlt}
          name={event.name}
        />
        <div className="event-card__body">
          <div className="chip-row">
            <span className="chip chip--category" style={{ "--category": categoryColor(event.category) } as CSSProperties}>
              {categoryLabel(event.category)}
            </span>
            {showStatus && (
              <span className={`chip ${disrupted ? "chip--alert" : "chip--deadline"}`}>{statusLabel(event.status)}</span>
            )}
            {event.isLive && !event.isLongRunning && <span className="chip chip--live">Acontecendo agora</span>}
            {event.isCamposGerais && <span className="chip chip--local">Campos Gerais</span>}
          </div>
          <h3 className="event-card__title">{event.name}</h3>
          <p className="event-card__meta">
            <span>
              {eventWhen(event)}
              {time ? ` · ${time}` : ""}
            </span>
            <span>
              {place}
              {event.format !== "physical" && place !== formatLabel(event.format) ? ` · ${formatLabel(event.format)}` : ""}
            </span>
          </p>
          {event.shortDescription && <p className="event-card__summary">{event.shortDescription}</p>}
          <div className="chip-row chip-row--footer">
            {event.typeLabels[0] && <span className="chip">{event.typeLabels[0]}</span>}
            {event.priceStatus && (
              <span className={`chip${event.priceStatus === "free" ? " chip--free" : ""}`}>
                {priceLabel(event.priceStatus)}
              </span>
            )}
            {availability && <span className="chip chip--info">{availability}</span>}
            {event.openDeadline && event.startDate && (
              <span className="chip chip--deadline">
                {event.openDeadline.kind === "registration" ? "Inscrições até" : "Submissões até"}{" "}
                {formatShortDate(event.openDeadline.date)}
              </span>
            )}
          </div>
        </div>
      </Link>
    </article>
  );
}
