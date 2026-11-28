import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { EventCard, eventWhen } from "@/components/EventCard";
import { getToday, run, toSummary, upcomingEvents } from "@/lib/data";
import { agendaHref, applyFilters, EMPTY_FILTERS } from "@/lib/filters";
import { daysBetween, formatDate, formatShortDate, relativeDays } from "@/lib/format";
import { categoryColor, categoryLabel, CATEGORY_LABELS, REGION_ORDER, regionLabel } from "@/lib/labels";
import { ATPG_URL } from "@/lib/site";

const PREVIEW = 6;
const DEADLINE_WINDOW_DAYS = 21;
const DEADLINE_LIMIT = 5;

const SHORTCUTS = [
  { label: "Próximos 7 dias", href: agendaHref({ quando: "semana" }) },
  { label: "Fim de semana", href: agendaHref({ quando: "fimdesemana" }) },
  { label: "Campos Gerais", href: agendaHref({ local: "campos-gerais" }) },
  { label: "Paraná", href: agendaHref({ local: "parana" }) },
  { label: "Gratuitos", href: agendaHref({ preco: "gratuito" }) },
  { label: "Online", href: agendaHref({ formato: "online" }) },
  { label: "Prazos abertos", href: agendaHref({ prazo: true, ordem: "prazo" }) },
];

export default async function HomePage() {
  const today = await getToday();
  const summaries = upcomingEvents(today).map((event) => toSummary(event, today));
  const thisWeek = applyFilters(summaries, { ...EMPTY_FILTERS, quando: "semana" }, today);
  const ongoingLong = summaries.filter((event) => event.isLive && event.isLongRunning);
  const camposGerais = summaries.filter((event) => event.isCamposGerais);
  const parana = summaries.filter((event) => event.stateAbbreviation === "PR");
  const deadlines = summaries
    .filter((event) => event.openDeadline && daysBetween(today, event.openDeadline.date) <= DEADLINE_WINDOW_DAYS)
    .sort((a, b) => a.openDeadline!.date.localeCompare(b.openDeadline!.date));

  const meta = run.run_metadata;
  const states = new Set(summaries.map((event) => event.stateAbbreviation).filter(Boolean));
  const cities = new Set(summaries.filter((event) => event.city).map((event) => `${event.city}-${event.stateAbbreviation}`));
  const byRegion = REGION_ORDER.map((region) => ({
    region,
    count: summaries.filter((event) => event.region === region).length,
  })).filter((item) => item.count > 0);
  const byTheme = Object.keys(CATEGORY_LABELS)
    .map((theme) => ({ theme, count: summaries.filter((event) => event.categories.includes(theme)).length }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count);
  const review = run.review_candidates;

  return (
    <>
      <section className="hero">
        <div className="hero__content">
          <a href={ATPG_URL} className="initiative-badge" target="_blank" rel="noopener noreferrer">
            <span className="initiative-badge__logo">
              <Image src="/atpg-logo.png" alt="" width={84} height={30} />
            </span>
            <span>
              Uma iniciativa da <strong>Associação de Tecnologia de Ponta Grossa</strong>
            </span>
          </a>
          <h1>Eventos de tecnologia no Brasil, verificados toda semana</h1>
          <p className="hero__lead">
            O <strong>Radar Tech</strong> conecta a comunidade aos eventos de tecnologia do Brasil: conferências,
            meetups, hackathons, eventos acadêmicos e chamadas abertas, verificados em fontes oficiais, com atenção
            especial a Ponta Grossa, Campos Gerais e Paraná.
          </p>
          <form className="hero-search" action="/eventos" role="search">
            <label htmlFor="hero-q" className="visually-hidden">
              Buscar eventos
            </label>
            <input
              id="hero-q"
              name="q"
              type="search"
              inputMode="search"
              enterKeyHint="search"
              placeholder="Buscar evento, cidade ou tema"
            />
            <button type="submit" className="button button--accent">
              Buscar
            </button>
          </form>
          <nav className="shortcut-row" aria-label="Atalhos da agenda">
            {SHORTCUTS.map((shortcut) => (
              <Link key={shortcut.label} href={shortcut.href} className="shortcut">
                {shortcut.label}
              </Link>
            ))}
          </nav>
        </div>
        <aside className="hero__panel" aria-label="Resumo da atualização">
          <p className="hero__panel-title">Atualizado em {formatDate(meta.execution_date)}</p>
          <dl className="stat-grid">
            <div>
              <dt>Eventos</dt>
              <dd>{summaries.length}</dd>
            </div>
            <div>
              <dt>Nos próximos 7 dias</dt>
              <dd>{thisWeek.length}</dd>
            </div>
            <div>
              <dt>Estados</dt>
              <dd>{states.size}</dd>
            </div>
            <div>
              <dt>Cidades</dt>
              <dd>{cities.size}</dd>
            </div>
          </dl>
          <ul className="region-bars" aria-label="Eventos por região">
            {byRegion.map(({ region, count }) => (
              <li key={region}>
                <Link href={agendaHref({ regiao: region })}>
                  <span>{regionLabel(region)}</span>
                  <span className="region-bars__track">
                    <span style={{ width: `${(count / Math.max(...byRegion.map((item) => item.count))) * 100}%` }} />
                  </span>
                  <strong>{count}</strong>
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      </section>

      {thisWeek.length > 0 && (
        <section className="section">
          <SectionHead
            eyebrow="Para já"
            title="Nos próximos 7 dias"
            href={agendaHref({ quando: "semana" })}
            linkLabel={`Ver todos (${thisWeek.length})`}
          />
          <div className="event-grid">
            {thisWeek.slice(0, PREVIEW).map((event) => (
              <EventCard key={event.slug} event={event} />
            ))}
          </div>
          {ongoingLong.length > 0 && (
            <p className="section__note">
              Além disso, {ongoingLong.length} exposições, cursos e programas estão em andamento.{" "}
              <Link href={agendaHref({ quando: "andamento" })}>Ver em andamento</Link>
            </p>
          )}
        </section>
      )}

      <section className="section section--local" id="campos-gerais">
        <SectionHead
          eyebrow="Na nossa região"
          title="Ponta Grossa e Campos Gerais"
          href={agendaHref({ local: "campos-gerais" })}
          linkLabel={`Ver todos (${camposGerais.length})`}
        >
          Busca dedicada a universidades, parques tecnológicos, comunidades e órgãos públicos da região.{" "}
          <Link href={agendaHref({ local: "parana" })}>Ver os {parana.length} eventos do Paraná</Link>.
        </SectionHead>
        {camposGerais.length > 0 ? (
          <div className="scroller">
            {camposGerais.map((event) => (
              <EventCard key={event.slug} event={event} />
            ))}
          </div>
        ) : (
          <p className="empty-state">Nenhum evento confirmado nos Campos Gerais nesta atualização.</p>
        )}
      </section>

      <section className="section" aria-labelledby="sobre-radar">
        <div className="about-strip">
          <div className="about-strip__intro">
            <span className="eyebrow">Sobre o portal</span>
            <h2 id="sobre-radar">O que é o Radar Tech</h2>
            <p>
              O Radar Tech é uma iniciativa da <strong>Associação de Tecnologia de Ponta Grossa (ATPG)</strong> para
              conectar a comunidade aos eventos de tecnologia do Brasil. A agenda é gratuita, aberta a todos e
              atualizada semanalmente.
            </p>
            <div className="about-strip__actions">
              <a href={ATPG_URL} className="button" target="_blank" rel="noopener noreferrer">
                Conheça a ATPG
              </a>
              <Link href="/sobre" className="button button--ghost">
                Como verificamos
              </Link>
            </div>
          </div>
          <ul className="about-strip__points">
            <li>
              <span className="about-strip__icon" aria-hidden="true">✓</span>
              <strong>Verificado em fontes oficiais</strong>
              <span>Cada evento tem ao menos uma fonte confiável. Quando uma informação não foi publicada, ela fica em branco.</span>
            </li>
            <li>
              <span className="about-strip__icon" aria-hidden="true">◎</span>
              <strong>Foco em Ponta Grossa e Campos Gerais</strong>
              <span>Buscas dedicadas a universidades, parques tecnológicos e comunidades da região, sem deixar de cobrir todo o Brasil.</span>
            </li>
            <li>
              <span className="about-strip__icon" aria-hidden="true">↻</span>
              <strong>Atualizado toda semana</strong>
              <span>Novos eventos, mudanças de data e cancelamentos são revisados a cada atualização.</span>
            </li>
          </ul>
        </div>
      </section>

      {deadlines.length > 0 && (
        <section className="section">
          <SectionHead
            eyebrow="Não perca"
            title="Prazos se encerrando"
            href={agendaHref({ prazo: true, ordem: "prazo" })}
            linkLabel={`Ver todos (${deadlines.length})`}
          >
            Inscrições e chamadas que encerram nos próximos {DEADLINE_WINDOW_DAYS} dias.
          </SectionHead>
          <ul className="deadline-list">
            {deadlines.slice(0, DEADLINE_LIMIT).map((event) => (
              <li key={event.slug}>
                <Link href={`/eventos/${event.slug}`}>
                  <span className="deadline-list__date">
                    {formatShortDate(event.openDeadline!.date)}
                    <small>{relativeDays(today, event.openDeadline!.date)}</small>
                  </span>
                  <span className="deadline-list__body">
                    <strong>{event.name}</strong>
                    <span>
                      {event.openDeadline!.kind === "registration" ? "Inscrições" : "Submissões"}
                      {event.startDate ? ` · evento ${eventWhen(event)}` : ""}
                      {event.city ? ` · ${event.city}` : ""}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section">
        <SectionHead eyebrow="Explore" title="Por tema" href="/eventos" linkLabel="Abrir agenda completa" />
        <ul className="tile-grid">
          {byTheme.map(({ theme, count }) => (
            <li key={theme}>
              <Link
                href={agendaHref({ tema: theme })}
                className="tile"
                style={{ "--category": categoryColor(theme) } as CSSProperties}
              >
                <span className="tile__label">{categoryLabel(theme)}</span>
                <span className="tile__count">{count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {review.length > 0 && (
        <section className="section">
          <div className="callout">
            <div>
              <span className="eyebrow">Em breve?</span>
              <h2>{review.length} eventos aguardando confirmação</h2>
              <p>Edições anunciadas que só entram na agenda quando data, local e fonte oficial forem confirmados.</p>
            </div>
            <Link href="/sobre#em-analise" className="button button--ghost">
              Ver em análise
            </Link>
          </div>
        </section>
      )}
    </>
  );
}

function SectionHead({
  eyebrow,
  title,
  href,
  linkLabel,
  children,
}: {
  eyebrow: string;
  title: string;
  href: string;
  linkLabel: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="section__head section__head--split">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        {children && <p>{children}</p>}
      </div>
      <Link href={href} className="section__link">
        {linkLabel} <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
