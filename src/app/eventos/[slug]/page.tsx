import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";
import { Suspense } from "react";
import { EventCard, EventVisual } from "@/components/EventCard";
import { ShareButton } from "@/components/ShareButton";
import {
  anchorDateOf,
  endDateOf,
  events,
  getEventBySlug,
  getToday,
  hasEnded,
  isHappeningNow,
  openDeadline,
  toSummary,
} from "@/lib/data";
import {
  formatDate,
  formatDateRange,
  formatPriceRange,
  formatScore,
  formatShortDate,
  formatTimeRange,
  formatWeekday,
  googleCalendarUrl,
  hostname,
  locationLine,
  mapsUrl,
  relativeDays,
  timeZoneLabel,
  utcOffset,
} from "@/lib/format";
import {
  audienceLabel,
  availabilityLabel,
  categoryColor,
  categoryLabel,
  changeStatusLabel,
  confidenceLabel,
  eventTypeLabel,
  factLabel,
  formatLabel,
  imageTypeLabel,
  isDisruptedStatus,
  languageLabel,
  missingFieldLabel,
  organizerTypeLabel,
  priceLabel,
  recurrenceLabel,
  regionLabel,
  sourceTypeLabel,
  statusLabel,
} from "@/lib/labels";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import type { PublishedEvent } from "@/lib/types";

export function generateStaticParams() {
  return events.map((event) => ({ slug: event.slug }));
}

export async function generateMetadata({ params }: PageProps<"/eventos/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const event = getEventBySlug(slug);
  if (!event) return { title: "Evento não encontrado" };
  const where = locationLine(event);
  const when = event.schedule.start_date
    ? formatDateRange(event.schedule.start_date, event.schedule.end_date)
    : `prazo ${formatDate(anchorDateOf(event))}`;
  const description = event.descriptions.short_pt_br ?? `${event.event_name} · ${when}${where ? ` · ${where}` : ""}`;
  const image = event.media.primary_event_image_url ?? event.media.official_logo_url;
  return {
    title: event.event_name,
    description,
    alternates: { canonical: `/eventos/${event.slug}` },
    openGraph: {
      title: event.event_name,
      description,
      type: "article",
      ...(image ? { images: [{ url: image, alt: event.media.image_alternative_text ?? event.event_name }] } : {}),
    },
  };
}

function jsonLd(event: PublishedEvent) {
  const { schedule, location, links, organizer, commercial } = event;
  // Open calls without a start date are not events in the schema.org sense.
  if (!schedule.start_date) return null;
  const withTime = (date: string, time: string | null) =>
    time ? `${date}T${time.length === 5 ? `${time}:00` : time}${utcOffset(schedule.official_time_zone, date)}` : date;
  const attendanceMode = {
    physical: "https://schema.org/OfflineEventAttendanceMode",
    online: "https://schema.org/OnlineEventAttendanceMode",
    hybrid: "https://schema.org/MixedEventAttendanceMode",
  }[event.format];
  const status = {
    canceled: "https://schema.org/EventCancelled",
    cancelled: "https://schema.org/EventCancelled",
    postponed: "https://schema.org/EventPostponed",
    rescheduled: "https://schema.org/EventRescheduled",
  }[event.event_status] ?? "https://schema.org/EventScheduled";
  const place = location.city
    ? {
        "@type": "Place",
        name: location.venue_name ?? location.city,
        address: {
          "@type": "PostalAddress",
          streetAddress: location.full_address ?? undefined,
          addressLocality: location.city,
          addressRegion: location.state_abbreviation ?? undefined,
          postalCode: location.postal_code ?? undefined,
          addressCountry: "BR",
        },
        ...(location.verified_latitude != null && location.verified_longitude != null
          ? { geo: { "@type": "GeoCoordinates", latitude: location.verified_latitude, longitude: location.verified_longitude } }
          : {}),
      }
    : undefined;
  const virtual = links.online_event_url ? { "@type": "VirtualLocation", url: links.online_event_url } : undefined;
  const image = event.media.primary_event_image_url ?? event.media.official_logo_url;
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.event_name,
    description: event.descriptions.detailed_pt_br ?? event.descriptions.short_pt_br ?? undefined,
    startDate: withTime(schedule.start_date, schedule.start_time),
    endDate: withTime(schedule.end_date ?? schedule.start_date, schedule.end_time),
    eventStatus: status,
    eventAttendanceMode: attendanceMode,
    location: [place, virtual].filter(Boolean),
    image: image ? [image] : undefined,
    url: links.official_event_website ?? `${SITE_URL}/eventos/${event.slug}`,
    inLanguage: event.event_language,
    isAccessibleForFree: commercial.free_or_paid_status === "free" ? true : undefined,
    organizer: organizer.name
      ? { "@type": "Organization", name: organizer.name, url: organizer.website ?? undefined }
      : undefined,
    offers:
      links.registration_url || commercial.minimum_ticket_price != null
        ? {
            "@type": "Offer",
            url: links.registration_url ?? undefined,
            price: commercial.minimum_ticket_price ?? undefined,
            priceCurrency: commercial.currency ?? undefined,
          }
        : undefined,
  };
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === false || children === "") return null;
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function ExternalLink({ href, children, className }: { href: string; children?: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children ?? hostname(href)}
    </a>
  );
}

function Panel({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section className="panel" id={id} aria-labelledby={id ? `${id}-title` : undefined}>
      <h2 id={id ? `${id}-title` : undefined}>{title}</h2>
      {children}
    </section>
  );
}

function TagList({ items, variant }: { items: string[]; variant?: string }) {
  if (items.length === 0) return null;
  return (
    <ul className="tag-list">
      {items.map((item) => (
        <li key={item} className={variant ? `chip ${variant}` : "chip"}>
          {item}
        </li>
      ))}
    </ul>
  );
}

export default function EventPage({ params }: PageProps<"/eventos/[slug]">) {
  return (
    <Suspense fallback={<EventSkeleton />}>
      <EventContent params={params} />
    </Suspense>
  );
}

function EventSkeleton() {
  return (
    <div className="event-page" aria-busy="true">
      <div className="event-hero event-hero--skeleton">
        <div className="event-hero__inner">
          <span className="skeleton skeleton--chip" />
          <span className="skeleton skeleton--title" />
          <span className="skeleton skeleton--line" />
          <span className="skeleton skeleton--line skeleton--short" />
        </div>
      </div>
    </div>
  );
}

async function EventContent({ params }: { params: PageProps<"/eventos/[slug]">["params"] }) {
  const { slug } = await params;
  const event = getEventBySlug(slug);
  if (!event) notFound();

  const today = await getToday();
  const { schedule, location, links, organizer, commercial, media, classification } = event;
  const ended = hasEnded(event, today);
  const live = isHappeningNow(event, today);
  const disrupted = isDisruptedStatus(event.event_status);
  const where = locationLine(event);
  const map = mapsUrl(event);
  const pageUrl = `${SITE_URL}/eventos/${event.slug}`;
  const calendar = googleCalendarUrl(event, pageUrl);
  const anchor = anchorDateOf(event);
  const deadline = openDeadline(event, today);
  const structuredData = jsonLd(event);
  const canRegister = Boolean(links.registration_url) && !ended && !disrupted;
  const canSchedule = !ended && !disrupted;
  const icsHref = `/eventos/${event.slug}/agenda.ics`;
  const sourceCount = event.source_records.length;
  const officialSources = event.source_records.filter((source) =>
    ["official_event_site", "organizer_site", "government", "university", "research_institution", "registration_platform"].includes(
      source.source_type ?? "",
    ),
  ).length;
  const shareWhen = schedule.start_date
    ? formatDateRange(schedule.start_date, schedule.end_date)
    : `prazo ${formatShortDate(anchor)}`;
  const shareText = `${event.event_name} · ${shareWhen}${where ? ` · ${where}` : ""}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${pageUrl}`)}`;
  const price = formatPriceRange(event);
  const time = schedule.start_date ? formatTimeRange(schedule.start_time, schedule.end_time) : null;
  const image = media.primary_event_image_url ? `/imagens/${event.slug}` : null;
  const hasPeople = event.speakers.length + event.sponsors.length + event.partners.length > 0;
  const related = events
    .filter(
      (other) =>
        other.slug !== event.slug &&
        !hasEnded(other, today) &&
        other.classification.primary_category === classification.primary_category &&
        (other.location.state_abbreviation === location.state_abbreviation || !location.state_abbreviation),
    )
    .slice(0, 3)
    .map((other) => toSummary(other, today));

  return (
    <>
      {structuredData && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
        />
      )}
      <article className="event-page">
        <header className="event-hero" style={{ "--category": categoryColor(classification.primary_category) } as CSSProperties}>
          <div className="event-hero__inner">
            <nav className="breadcrumb" aria-label="Navegação estrutural">
              <Link href="/">Início</Link>
              <span aria-hidden="true">/</span>
              <Link href="/eventos">Agenda</Link>
              <span aria-hidden="true">/</span>
              <span>{categoryLabel(classification.primary_category)}</span>
            </nav>
            <div className="chip-row">
              <span className="chip chip--on-dark">{categoryLabel(classification.primary_category)}</span>
              <span className={`chip ${disrupted ? "chip--alert" : "chip--on-dark"}`}>
                {statusLabel(event.event_status)}
              </span>
              <span className="chip chip--on-dark">{formatLabel(event.format)}</span>
              {live && <span className="chip chip--live">Acontecendo agora</span>}
            </div>
            <h1>{event.event_name}</h1>
            {event.edition && !event.event_name.toLowerCase().includes(event.edition.toLowerCase()) && (
              <p className="event-hero__edition">{event.edition}</p>
            )}
            {event.descriptions.short_pt_br && <p className="event-hero__lead">{event.descriptions.short_pt_br}</p>}
            <a href="#verificacao" className={`trust-badge trust-badge--${event.confidence_label}`}>
              <span aria-hidden="true">✓</span>
              Verificado em {sourceCount} {sourceCount === 1 ? "fonte" : "fontes"}
              {officialSources > 0 && ` (${officialSources} ${officialSources === 1 ? "oficial" : "oficiais"})`} ·{" "}
              {confidenceLabel(event.confidence_label)?.toLowerCase()}
            </a>
            <ul className="event-hero__facts">
              {schedule.start_date ? (
                <li>
                  <strong>{formatDateRange(schedule.start_date, schedule.end_date)}</strong>
                  <span>
                    {formatWeekday(schedule.start_date)}
                    {!ended && !live ? ` · ${relativeDays(today, schedule.start_date)}` : ""}
                  </span>
                </li>
              ) : (
                <li>
                  <strong>Prazo: {formatShortDate(deadline?.date ?? anchor)}</strong>
                  <span>
                    {deadline
                      ? `${deadline.kind === "registration" ? "Inscrições" : "Submissões"} encerram ${relativeDays(today, deadline.date)}`
                      : "Prazo encerrado"}
                  </span>
                </li>
              )}
              {time && (
                <li>
                  <strong>{time}</strong>
                  <span>{timeZoneLabel(schedule.official_time_zone, schedule.start_date)}</span>
                </li>
              )}
              {where && (
                <li>
                  <strong>{where}</strong>
                  <span>{location.venue_name ?? regionLabel(location.brazilian_region)}</span>
                </li>
              )}
              <li>
                <strong>{priceLabel(commercial.free_or_paid_status) ?? "Ingresso a confirmar"}</strong>
                <span>
                  {(price !== priceLabel(commercial.free_or_paid_status) ? price : null) ??
                    availabilityLabel(event.capacity_or_availability_status) ??
                    "Consulte o site oficial"}
                </span>
              </li>
            </ul>
            <div className="event-hero__actions">
              {canRegister && (
                <ExternalLink href={links.registration_url as string} className="button button--accent">
                  Inscrever-se
                </ExternalLink>
              )}
              {links.official_event_website && (
                <ExternalLink href={links.official_event_website} className="button button--outline-light">
                  Site oficial
                </ExternalLink>
              )}
              {canSchedule && (
                <details className="calendar-menu">
                  <summary className="button button--outline-light">Adicionar à agenda</summary>
                  <div className="calendar-menu__list">
                    <a href={icsHref} download>
                      Apple, Outlook e outros (.ics)
                    </a>
                    {calendar && <ExternalLink href={calendar}>Google Agenda</ExternalLink>}
                  </div>
                </details>
              )}
              {map && (
                <ExternalLink href={map} className="button button--outline-light">
                  Ver no mapa
                </ExternalLink>
              )}
              <ShareButton title={event.event_name} text={shareText} url={pageUrl} className="button button--outline-light" />
              <ExternalLink href={whatsappHref} className="button button--outline-light">
                WhatsApp
              </ExternalLink>
            </div>
          </div>
          <figure className={`event-hero__visual${image ? " event-hero__visual--image" : ""}`}>
            <EventVisual
              category={classification.primary_category}
              date={anchor}
              caption={schedule.start_date ? undefined : "prazo"}
              imageUrl={image}
              imageAlt={media.image_alternative_text}
              name={event.event_name}
              size="hero"
            />
            {image && media.image_source_page && (
              <figcaption>
                Imagem de divulgação ·{" "}
                <ExternalLink href={media.image_source_page}>{hostname(media.image_source_page)}</ExternalLink>
              </figcaption>
            )}
          </figure>
        </header>

        {(ended || disrupted) && (
          <p className="notice" role="status">
            {ended
              ? `Este evento foi encerrado em ${formatDate(endDateOf(event))}. A página permanece disponível para consulta.`
              : `Status atual: ${statusLabel(event.event_status)}. Confirme as novas informações no site oficial.`}
          </p>
        )}

        <div className="event-layout">
          <div className="event-layout__main">
            {(event.descriptions.detailed_pt_br || event.descriptions.short_pt_br) && (
              <Panel title="Sobre o evento">
                <p className="prose">{event.descriptions.detailed_pt_br ?? event.descriptions.short_pt_br}</p>
              </Panel>
            )}

            <Panel title="Datas e prazos" id="datas">
              <dl className="facts">
                <Fact label="Início">{formatDate(schedule.start_date) ?? "Não se aplica (chamada ou programa)"}</Fact>
                <Fact label="Término">{formatDate(schedule.end_date ?? schedule.start_date)}</Fact>
                <Fact label="Horário">{schedule.start_date ? (time ?? "A confirmar") : null}</Fact>
                <Fact label="Fuso horário oficial">
                  {schedule.official_time_zone &&
                    `${schedule.official_time_zone} · ${timeZoneLabel(schedule.official_time_zone, schedule.start_date)}`}
                </Fact>
                <Fact label="Recorrência">{recurrenceLabel(schedule.recurrence_information)}</Fact>
                <Fact label="Abertura das inscrições">{formatDate(schedule.registration_opening_date)}</Fact>
                <Fact label="Encerramento das inscrições">
                  {schedule.registration_closing_date && (
                    <>
                      {formatDate(schedule.registration_closing_date)}
                      {schedule.registration_closing_date >= today && (
                        <span className="chip chip--deadline">{relativeDays(today, schedule.registration_closing_date)}</span>
                      )}
                    </>
                  )}
                </Fact>
                <Fact label="Prazo de submissão">
                  {schedule.call_for_papers_or_submission_deadline && (
                    <>
                      {formatDate(schedule.call_for_papers_or_submission_deadline)}
                      {schedule.call_for_papers_or_submission_deadline >= today && (
                        <span className="chip chip--deadline">
                          {relativeDays(today, schedule.call_for_papers_or_submission_deadline)}
                        </span>
                      )}
                    </>
                  )}
                </Fact>
              </dl>
            </Panel>

            <Panel title={event.format === "online" ? "Onde assistir" : "Local"} id="local">
              <dl className="facts">
                <Fact label="Local">{location.venue_name ?? (event.format !== "online" ? "A confirmar" : null)}</Fact>
                <Fact label="Endereço">{location.full_address}</Fact>
                <Fact label="Bairro">{location.neighborhood}</Fact>
                <Fact label="Cidade">
                  {location.city && [location.city, location.state_name].filter(Boolean).join(" · ")}
                </Fact>
                <Fact label="CEP">{location.postal_code}</Fact>
                <Fact label="Região">{regionLabel(location.brazilian_region)}</Fact>
                <Fact label="País">{location.country}</Fact>
                <Fact label="Coordenadas">
                  {location.verified_latitude != null &&
                    location.verified_longitude != null &&
                    `${location.verified_latitude}, ${location.verified_longitude}`}
                </Fact>
                <Fact label="Formato">{formatLabel(event.format)}</Fact>
                <Fact label="Participação online">
                  {links.online_event_url && <ExternalLink href={links.online_event_url} />}
                </Fact>
                <Fact label="Transmissão">{links.streaming_url && <ExternalLink href={links.streaming_url} />}</Fact>
              </dl>
              {map && (
                <p className="panel__foot">
                  <ExternalLink href={map}>Abrir no Google Maps</ExternalLink>
                </p>
              )}
            </Panel>

            <Panel title="Ingressos e inscrição" id="ingressos">
              <dl className="facts">
                <Fact label="Entrada">{priceLabel(commercial.free_or_paid_status) ?? "Não informado"}</Fact>
                <Fact label="Valores">{price}</Fact>
                <Fact label="Moeda">{commercial.currency}</Fact>
                <Fact label="Descontos">{commercial.student_or_community_discounts}</Fact>
                <Fact label="Disponibilidade">{availabilityLabel(event.capacity_or_availability_status)}</Fact>
                <Fact label="Inscrição">{links.registration_url && <ExternalLink href={links.registration_url} />}</Fact>
                <Fact label="Site oficial">
                  {links.official_event_website && <ExternalLink href={links.official_event_website} />}
                </Fact>
              </dl>
            </Panel>

            <Panel title="Para quem é" id="publico">
              <dl className="facts">
                <Fact label="Público">
                  {classification.intended_audiences.length > 0 && (
                    <TagList items={classification.intended_audiences.map(audienceLabel)} />
                  )}
                </Fact>
                <Fact label="Idiomas">{event.event_language.map(languageLabel).join(", ")}</Fact>
                <Fact label="Acessibilidade">{event.accessibility_details ?? "Não informada pela organização"}</Fact>
              </dl>
            </Panel>

            <Panel title="Organização" id="organizacao">
              <dl className="facts">
                <Fact label="Organizador">{organizer.name}</Fact>
                <Fact label="Tipo">{organizerTypeLabel(organizer.type)}</Fact>
                <Fact label="Site">{organizer.website && <ExternalLink href={organizer.website} />}</Fact>
                <Fact label="E-mail">
                  {organizer.contact_email && <a href={`mailto:${organizer.contact_email}`}>{organizer.contact_email}</a>}
                </Fact>
                <Fact label="Telefone">
                  {organizer.contact_telephone && (
                    <a href={`tel:${organizer.contact_telephone.replace(/[^\d+]/g, "")}`}>{organizer.contact_telephone}</a>
                  )}
                </Fact>
              </dl>
            </Panel>

            {hasPeople && (
              <Panel title="Palestrantes, patrocinadores e parceiros" id="pessoas">
                <dl className="facts">
                  <Fact label="Palestrantes">{event.speakers.length > 0 && <TagList items={event.speakers} />}</Fact>
                  <Fact label="Patrocinadores">{event.sponsors.length > 0 && <TagList items={event.sponsors} />}</Fact>
                  <Fact label="Parceiros">{event.partners.length > 0 && <TagList items={event.partners} />}</Fact>
                </dl>
              </Panel>
            )}

            <Panel title="Temas e formato" id="temas">
              <dl className="facts">
                <Fact label="Tema principal">{categoryLabel(classification.primary_category)}</Fact>
                <Fact label="Outros temas">
                  {classification.secondary_categories.length > 0 && (
                    <TagList items={classification.secondary_categories.map((item) => categoryLabel(item) ?? item)} />
                  )}
                </Fact>
                <Fact label="Tipo de evento">
                  {classification.event_types.length > 0 && (
                    <TagList items={[...new Set(classification.event_types.map(eventTypeLabel))]} />
                  )}
                </Fact>
                <Fact label="Palavras-chave">
                  {classification.keywords_and_tags.length > 0 && (
                    <TagList items={classification.keywords_and_tags} variant="chip--tag" />
                  )}
                </Fact>
              </dl>
            </Panel>
          </div>

          <aside className="event-layout__side">
            <Panel title="Verificação" id="verificacao">
              <div className={`confidence confidence--${event.confidence_label}`}>
                <div className="confidence__head">
                  <strong>{confidenceLabel(event.confidence_label)}</strong>
                  <span>{formatScore(event.confidence_score)}</span>
                </div>
                <span className="confidence__track">
                  <span style={{ width: formatScore(event.confidence_score) ?? "0%" }} />
                </span>
              </div>
              <dl className="facts facts--compact">
                <Fact label="Descoberto em">{formatDate(event.first_discovered_date)}</Fact>
                <Fact label="Última verificação">{formatDate(event.last_verified_date)}</Fact>
                <Fact label="Busca de origem">{event.discovery_geography}</Fact>
                <Fact label="Tema da busca">
                  {event.discovery_themes.length > 0 &&
                    event.discovery_themes.map((theme) => categoryLabel(theme)).join(", ")}
                </Fact>
                <Fact label="Nesta atualização">{changeStatusLabel(event.change_status)}</Fact>
                <Fact label="Identificador">
                  <code>{event.stable_event_id}</code>
                </Fact>
              </dl>
              {event.verification_notes && (
                <div className="verification-note">
                  <strong>Nota de verificação</strong>
                  <p>{event.verification_notes}</p>
                </div>
              )}
              {event.missing_fields.length > 0 && (
                <details className="missing">
                  <summary>{event.missing_fields.length} informações ainda não publicadas pela organização</summary>
                  <TagList items={event.missing_fields.map(missingFieldLabel)} variant="chip--muted" />
                </details>
              )}
            </Panel>

            <Panel title={`Fontes (${event.source_records.length})`} id="fontes">
              <ol className="sources">
                {event.source_records.map((source) => (
                  <li key={source.url}>
                    <ExternalLink href={source.url}>{source.source_title ?? hostname(source.url)}</ExternalLink>
                    <span className="sources__meta">
                      {[
                        sourceTypeLabel(source.source_type),
                        source.publisher_or_organization,
                        source.publication_or_update_date && `publicado em ${formatDate(source.publication_or_update_date)}`,
                        source.access_date && `acessado em ${formatDate(source.access_date)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    {source.specific_facts_verified.length > 0 && (
                      <span className="sources__facts">
                        Confirma: {source.specific_facts_verified.map(factLabel).join(", ")}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </Panel>

            {(media.official_logo_url || media.primary_event_image_url) && (
              <Panel title="Imagem" id="imagem">
                {media.official_logo_url && (
                  <div className="logo-box">
                    <Image
                      src={media.official_logo_url}
                      alt={`Logo de ${event.event_name}`}
                      width={240}
                      height={120}
                      unoptimized
                    />
                  </div>
                )}
                <dl className="facts facts--compact">
                  <Fact label="Tipo">{imageTypeLabel(media.image_type)}</Fact>
                  <Fact label="Formato">{media.image_format}</Fact>
                  <Fact label="Dimensões">
                    {media.image_width && media.image_height && `${media.image_width} × ${media.image_height} px`}
                  </Fact>
                  <Fact label="Fonte">{media.image_source_page && <ExternalLink href={media.image_source_page} />}</Fact>
                  <Fact label="Direitos de uso">{media.image_rights_notes}</Fact>
                </dl>
              </Panel>
            )}
          </aside>
        </div>

        {related.length > 0 && (
          <section className="section">
            <div className="section__head">
              <span className="eyebrow">Veja também</span>
              <h2>Eventos relacionados</h2>
            </div>
            <div className="event-grid">
              {related.map((item) => (
                <EventCard key={item.slug} event={item} />
              ))}
            </div>
          </section>
        )}
        <p className="section disclaimer">
          Informações coletadas pelo {SITE_NAME} em fontes públicas. Confirme datas, locais e valores no site oficial
          antes de se programar.
        </p>
        <div className="action-bar" role="group" aria-label="Ações do evento">
          {canRegister ? (
            <ExternalLink href={links.registration_url as string} className="button button--accent">
              Inscrever-se
            </ExternalLink>
          ) : links.official_event_website ? (
            <ExternalLink href={links.official_event_website} className="button button--accent">
              Site oficial
            </ExternalLink>
          ) : null}
          {canSchedule && (
            <a href={icsHref} download className="button button--ghost">
              Agenda
            </a>
          )}
          <ShareButton title={event.event_name} text={shareText} url={pageUrl} className="button button--ghost" />
        </div>
      </article>
    </>
  );
}
