import Link from "next/link";
import { EventCard, eventWhen } from "@/components/EventCard";
import { EventExplorer } from "@/components/EventExplorer";
import { getToday, run, toSummary, upcomingEvents } from "@/lib/data";
import { daysBetween, formatDate, formatShortDate, relativeDays } from "@/lib/format";
import { REGION_ORDER, regionLabel } from "@/lib/labels";

const LIVE_LIMIT = 6;
const DEADLINE_WINDOW_DAYS = 21;
const DEADLINE_LIMIT = 12;

export default async function HomePage() {
  const today = await getToday();
  const summaries = upcomingEvents(today).map((event) => toSummary(event, today));
  const happeningNow = summaries.filter((event) => event.isLive);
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
  const maxRegion = Math.max(1, ...byRegion.map((item) => item.count));
  const review = run.review_candidates;

  return (
    <>
      <section className="hero">
        <div className="hero__content">
          <span className="eyebrow eyebrow--light">Associação de Tecnologia de Ponta Grossa</span>
          <h1>Radar Tech: os eventos de tecnologia do Brasil em um só lugar</h1>
          <p className="hero__lead">
            Conferências, meetups, hackathons, eventos acadêmicos, chamadas e programas públicos verificados
            semanalmente em fontes oficiais, com olhar especial para Ponta Grossa, Campos Gerais e Paraná.
          </p>
          <div className="hero__actions">
            <a href="#eventos" className="button button--accent">
              Explorar {summaries.length} eventos
            </a>
            <a href="#campos-gerais" className="button button--outline-light">
              Destaques dos Campos Gerais
            </a>
          </div>
        </div>
        <aside className="hero__panel" aria-label="Resumo da atualização">
          <p className="hero__panel-title">Atualização de {formatDate(meta.execution_date)}</p>
          <dl className="stat-grid">
            <div>
              <dt>Eventos na agenda</dt>
              <dd>{summaries.length}</dd>
            </div>
            <div>
              <dt>Estados</dt>
              <dd>{states.size}</dd>
            </div>
            <div>
              <dt>Cidades</dt>
              <dd>{cities.size}</dd>
            </div>
            <div>
              <dt>Buscas realizadas</dt>
              <dd>{meta.approximate_queries_run ?? "—"}</dd>
            </div>
            <div>
              <dt>Duplicatas unificadas</dt>
              <dd>{meta.duplicate_records_merged}</dd>
            </div>
            <div>
              <dt>Em análise</dt>
              <dd>{review.length}</dd>
            </div>
          </dl>
          <ul className="region-bars" aria-label="Eventos por região">
            {byRegion.map(({ region, count }) => (
              <li key={region}>
                <span>{regionLabel(region)}</span>
                <span className="region-bars__track">
                  <span style={{ width: `${(count / maxRegion) * 100}%` }} />
                </span>
                <strong>{count}</strong>
              </li>
            ))}
          </ul>
          <p className="hero__panel-foot">
            Janela de cobertura: {formatShortDate(meta.coverage_start_date)} a {formatShortDate(meta.coverage_end_date)}
            {meta.updated_events + meta.canceled_events + meta.postponed_events > 0 &&
              ` · ${meta.new_events} novos, ${meta.updated_events} atualizados, ${meta.canceled_events} cancelados, ${meta.postponed_events} adiados`}
          </p>
        </aside>
      </section>

      <section className="section section--local" id="campos-gerais">
        <div className="section__head">
          <span className="eyebrow">Na nossa região</span>
          <h2>Ponta Grossa e Campos Gerais</h2>
          <p>
            Busca dedicada a universidades, parques tecnológicos, comunidades e órgãos públicos da região, além de{" "}
            {parana.length} eventos confirmados em todo o Paraná.
          </p>
        </div>
        {camposGerais.length > 0 ? (
          <div className="event-grid">
            {camposGerais.map((event) => (
              <EventCard key={event.slug} event={event} />
            ))}
          </div>
        ) : (
          <p className="empty-state">Nenhum evento confirmado nos Campos Gerais nesta atualização.</p>
        )}
      </section>

      {happeningNow.length > 0 && (
        <section className="section">
          <div className="section__head">
            <span className="eyebrow">Agora</span>
            <h2>Acontecendo agora</h2>
            {happeningNow.length > LIVE_LIMIT && (
              <p>
                {happeningNow.length} eventos em andamento. Use o filtro “Acontecendo agora” na agenda para ver todos.
              </p>
            )}
          </div>
          <div className="event-grid">
            {happeningNow.slice(0, LIVE_LIMIT).map((event) => (
              <EventCard key={event.slug} event={event} />
            ))}
          </div>
        </section>
      )}

      {deadlines.length > 0 && (
        <section className="section">
          <div className="section__head">
            <span className="eyebrow">Fique atento</span>
            <h2>Prazos nas próximas semanas</h2>
            <p>
              {deadlines.length} inscrições e chamadas encerram nos próximos {DEADLINE_WINDOW_DAYS} dias.
              {deadlines.length > DEADLINE_LIMIT && " Veja todas com o filtro “Inscrições e chamadas com prazo”."}
            </p>
          </div>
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
                      {event.openDeadline!.kind === "registration" ? "Encerramento das inscrições" : "Prazo de submissão"}
                      {event.startDate ? ` · evento: ${eventWhen(event)}` : ""}
                      {event.city ? ` · ${[event.city, event.stateAbbreviation].filter(Boolean).join(", ")}` : ""}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section" id="eventos">
        <div className="section__head">
          <span className="eyebrow">Agenda</span>
          <h2>Todos os eventos</h2>
          <p>Filtre por região, estado, tema, formato e tipo de evento.</p>
        </div>
        <EventExplorer events={summaries} />
      </section>

      {review.length > 0 && (
        <section className="section">
          <div className="callout">
            <div>
              <span className="eyebrow">Em breve?</span>
              <h2>{review.length} eventos aguardando confirmação</h2>
              <p>
                Candidatos que ainda precisam de data, local ou fonte oficial confirmados, como{" "}
                {review
                  .slice(0, 3)
                  .map((item) => item.name)
                  .join(", ")}
                . Eles só entram na agenda depois de verificados.
              </p>
            </div>
            <Link href="/qualidade#em-analise" className="button">
              Ver eventos em análise
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
