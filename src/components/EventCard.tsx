import Image from "next/image";
import Link from "next/link";
import {
  availabilityLabel,
  categoryColor,
  categoryLabel,
  formatLabel,
  isDisruptedStatus,
  priceLabel,
  statusLabel,
} from "@/lib/labels";
import { dateParts, formatDateRange, formatShortDate, formatTime } from "@/lib/format";
import type { EventSummary } from "@/lib/types";
import type { CSSProperties } from "react";

export function EventVisual({
  category,
  startDate,
  imageUrl,
  imageAlt,
  name,
  size = "card",
}: {
  category: string;
  startDate: string;
  imageUrl: string | null;
  imageAlt: string | null;
  name: string;
  size?: "card" | "hero";
}) {
  const { day, month, year } = dateParts(startDate);
  const style = { "--category": categoryColor(category) } as CSSProperties;
  return (
    <div className={`event-visual event-visual--${size}`} style={style}>
      {imageUrl ? (
        <Image
          src={imageUrl}
          alt={imageAlt ?? `Imagem de ${name}`}
          fill
          unoptimized
          sizes={size === "hero" ? "100vw" : "(max-width: 700px) 100vw, 380px"}
          className="event-visual__image"
        />
      ) : (
        <span className="event-visual__category" aria-hidden="true">
          {categoryLabel(category)}
        </span>
      )}
      <span className="date-tile" aria-hidden="true">
        <span className="date-tile__day">{day}</span>
        <span className="date-tile__month">{month}</span>
        <span className="date-tile__year">{year}</span>
      </span>
    </div>
  );
}

export function EventCard({ event }: { event: EventSummary }) {
  const time = formatTime(event.startTime);
  const disrupted = isDisruptedStatus(event.status);
  return (
    <article className={`event-card${disrupted ? " event-card--disrupted" : ""}`}>
      <Link href={`/eventos/${event.slug}`} className="event-card__link">
        <EventVisual
          category={event.category}
          startDate={event.startDate}
          imageUrl={event.imageUrl}
          imageAlt={event.imageAlt}
          name={event.name}
        />
        <div className="event-card__body">
          <div className="chip-row">
            <span className="chip chip--category" style={{ "--category": categoryColor(event.category) } as CSSProperties}>
              {categoryLabel(event.category)}
            </span>
            {disrupted && <span className="chip chip--alert">{statusLabel(event.status)}</span>}
            {event.isCamposGerais && <span className="chip chip--local">Campos Gerais</span>}
          </div>
          <h3 className="event-card__title">{event.name}</h3>
          <p className="event-card__meta">
            <span>
              {formatDateRange(event.startDate, event.endDate)}
              {time ? ` · ${time}` : ""}
            </span>
            <span>
              {[event.city, event.stateAbbreviation].filter(Boolean).join(", ") || formatLabel(event.format)}
              {event.format !== "physical" ? ` · ${formatLabel(event.format)}` : ""}
            </span>
          </p>
          {event.shortDescription && <p className="event-card__summary">{event.shortDescription}</p>}
          <div className="chip-row chip-row--footer">
            {event.typeLabels.slice(0, 2).map((type) => (
              <span key={type} className="chip">
                {type}
              </span>
            ))}
            {event.priceStatus && (
              <span className={`chip${event.priceStatus === "free" ? " chip--free" : ""}`}>
                {priceLabel(event.priceStatus)}
              </span>
            )}
            {event.availability && <span className="chip chip--info">{availabilityLabel(event.availability)}</span>}
            {event.openDeadline && (
              <span className="chip chip--deadline">
                {event.openDeadline.kind === "registration" ? "Inscrições até" : "Submissões até"}{" "}
                {formatShortDate(event.openDeadline.date)}
              </span>
            )}
            {event.confidence === "medium" && <span className="chip chip--muted">Confiança média</span>}
          </div>
        </div>
      </Link>
    </article>
  );
}
