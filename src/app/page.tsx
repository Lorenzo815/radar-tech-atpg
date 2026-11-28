import Link from "next/link";
import { EventCard } from "@/components/EventCard";
import { EventExplorer } from "@/components/EventExplorer";
import { getToday, isHappeningNow, run, toSummary, upcomingEvents } from "@/lib/data";
import { formatDate, formatShortDate, relativeDays } from "@/lib/format";
import { REGION_ORDER, regionLabel } from "@/lib/labels";

export default async function HomePage() {
  const today = await getToday();
  const upcoming = upcomingEvents(today);
  const summaries = upcoming.map((event) => toSummary(event, today));
  const happeningNow = summaries.filter((_, index) => isHappeningNow(upcoming[index], today));
  const camposGerais = summaries.filter((event) => event.isCamposGerais);
  const parana = summaries.filter((event) => event.stateAbbreviation === "PR");
  const deadlines = summaries
    .filter((event) => event.openDeadline)
    .sort((a, b) => a.openDeadline!.date.localeCompare(b.openDeadline!.date));

  const meta = run.run_metadata;
  const states = new Set(summaries.map((event) => event.stateAbbreviation).filter(Boolean));
  const cities = new Set(summaries.map((event) => `${event.city}-${event.stateAbbreviation}`));
  const byRegion = REGION_ORDER.map((region) => ({
    region,
    count: summaries.filter((event) => event.region === region).length,
  }));
  const maxRegion = Math.max(1, ...byRegion.map((item) => item.count));
  const underReview = run.rejected_candidates_summary.candidates.filter((item) => item.reason === "review");

  return (
    <>
      <section className="hero">
        <div className="hero__content">
          <span className="eyebrow eyebrow--light">Associação de Tecnologia de Ponta Grossa</span>
          <h1>
            Radar Tech: os eventos de tecnologia do Brasil em um só lugar
          </h1>
          <p className="hero__lead">
            Conferências, meetups, hackathons, eventos acadêmicos e programas públicos verificados semanalmente em
            fontes oficiais, com olhar especial para Ponta Grossa, Campos Gerais e Paraná.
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
          <p className="hero__panel-title">
            Atualização de {formatDate(meta.execution_date)}
          </p>
          <dl className="stat-grid">
            <div>
              <dt>Eventos publicados</dt>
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
              <dt>Duplicatas unificadas</dt>
              <dd>{meta.duplicate_records_merged}</dd>
            </div>
            <div>
              <dt>Novos nesta semana</dt>
              <dd>{meta.new_events}</dd>
            </div>
            <div>
              <dt>Em análise</dt>
              <dd>{underReview.length}</dd>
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
              ` · ${meta.updated_events} atualizados, ${meta.canceled_events} cancelados, ${meta.postponed_events} adiados`}
          </p>
        </aside>
      </section>

      {happeningNow.length > 0 && (
        <section className="section">
          <div className="section__head">
            <span className="eyebrow">Agora</span>
            <h2>Acontecendo hoje</h2>
          </div>
          <div className="event-grid">
            {happeningNow.map((event) => (
              <EventCard key={event.slug} event={event} />
            ))}
          </div>
        </section>
      )}

      <section className="section section--local" id="campos-gerais">
        <div className="section__head">
          <span className="eyebrow">Na nossa região</span>
          <h2>Ponta Grossa e Campos Gerais</h2>
          <p>
            Busca dedicada a universidades, parques tecnológicos, comunidades e órgãos públicos da região, além de{" "}
            {parana.length} eventos confirmados no Paraná.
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

      {deadlines.length > 0 && (
        <section className="section">
          <div className="section__head">
            <span className="eyebrow">Fique atento</span>
            <h2>Prazos de inscrição e submissão</h2>
          </div>
          <ul className="deadline-list">
            {deadlines.map((event) => (
              <li key={event.slug}>
                <Link href={`/eventos/${event.slug}`}>
                  <span className="deadline-list__date">
                    {formatShortDate(event.openDeadline!.date)}
                    <small>{relativeDays(today, event.openDeadline!.date)}</small>
                  </span>
                  <span className="deadline-list__body">
                    <strong>{event.name}</strong>
                    <span>
                      {event.openDeadline!.kind === "registration"
                        ? "Encerramento das inscrições"
                        : "Prazo de submissão de trabalhos"}{" "}
                      · {[event.city, event.stateAbbreviation].filter(Boolean).join(", ")}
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

      {underReview.length > 0 && (
        <section className="section">
          <div className="callout">
            <div>
              <span className="eyebrow">Em breve?</span>
              <h2>{underReview.length} eventos aguardando confirmação</h2>
              <p>
                Edições anunciadas que ainda não têm data, local ou fonte oficial confirmados, como{" "}
                {underReview
                  .slice(0, 3)
                  .map((item) => item.candidate_name)
                  .join(", ")}
                . Elas só entram na agenda depois de verificadas.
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
