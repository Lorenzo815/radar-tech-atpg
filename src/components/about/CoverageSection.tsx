import { getToday, isCamposGerais, run, upcomingEvents } from "@/lib/data";
import { categoryLabel, languageLabel, LEVEL_ORDER, levelLabel, sourceTypeLabel } from "@/lib/labels";
import type { CoverageGeography, PublishedEvent } from "@/lib/types";

const REGION_HINTS: [RegExp, string][] = [
  [/nordeste|northeast/i, "Northeast"],
  [/norte|north/i, "North"],
  [/centro-oeste|central-west/i, "Central-West"],
  [/sudeste|southeast/i, "Southeast"],
  [/sul|south/i, "South"],
];

const STATE_NAMES: Record<string, string> = {
  PR: "Paraná",
  SP: "São Paulo",
  SC: "Santa Catarina",
  RS: "Rio Grande do Sul",
  MG: "Minas Gerais",
  RJ: "Rio de Janeiro",
};

function baseName(geography: string): string {
  return geography.replace(/\s*\(.*\)\s*$/, "").trim().toLowerCase();
}

// Prefer the agent's own count; otherwise count currently published events located there.
function eventsFor(row: CoverageGeography, pool: PublishedEvent[]): number {
  if (row.published_events != null) return row.published_events;
  switch (row.level) {
    case "national":
      return pool.length;
    case "region": {
      const region = REGION_HINTS.find(([pattern]) => pattern.test(row.geography))?.[1];
      return region ? pool.filter((event) => event.location.brazilian_region === region).length : 0;
    }
    case "state":
      return pool.filter((event) =>
        row.state_abbreviation
          ? event.location.state_abbreviation === row.state_abbreviation
          : event.location.state_name?.toLowerCase() === baseName(row.geography),
      ).length;
    case "microregion":
      return /campos gerais/i.test(row.geography) ? pool.filter(isCamposGerais).length : 0;
    default:
      return pool.filter(
        (event) =>
          event.location.city?.toLowerCase() === baseName(row.geography) &&
          (!row.state_abbreviation || event.location.state_abbreviation === row.state_abbreviation),
      ).length;
  }
}

function groupsOf(geographies: CoverageGeography[]) {
  const groups: { key: string; title: string; rows: CoverageGeography[] }[] = [];
  for (const level of [...LEVEL_ORDER, ...new Set(geographies.map((row) => row.level))]) {
    if (groups.some((group) => group.key.startsWith(`${level}:`) || group.key === level)) continue;
    const rows = geographies.filter((row) => row.level === level);
    if (rows.length === 0) continue;
    if (level !== "city") {
      groups.push({ key: level, title: levelLabel(level), rows });
      continue;
    }
    const byState = new Map<string, CoverageGeography[]>();
    for (const row of rows) {
      const state = row.state_abbreviation ?? "";
      byState.set(state, [...(byState.get(state) ?? []), row]);
    }
    for (const [state, stateRows] of [...byState.entries()].sort((a, b) => b[1].length - a[1].length)) {
      groups.push({
        key: `city:${state}`,
        title: state ? `Cidades — ${STATE_NAMES[state] ?? state}` : "Cidades",
        rows: stateRows,
      });
    }
  }
  return groups;
}

export async function CoverageSection() {
  const today = await getToday();
  const pool = upcomingEvents(today);
  const { theme_catalog: themes, geographies } = run.search_coverage;
  const searched = geographies.filter((geography) => geography.search_completed).length;
  const withResults = geographies.filter((geography) => eventsFor(geography, pool) > 0).length;
  const queries = geographies.reduce((total, geography) => total + (geography.queries_run ?? 0), 0);

  return (
    <>
      <p className="lead">
        A cada semana, o Radar Tech pesquisa {geographies.length} recortes geográficos e {themes.length} temas de
        tecnologia, em português e inglês. Cada recorte é pesquisado de forma independente, para que um resultado vazio
        seja diferente de uma busca não realizada.
      </p>
      <dl className="stat-strip">
        <div>
          <dt>Recortes pesquisados</dt>
          <dd>
            {searched}/{geographies.length}
          </dd>
        </div>
        <div>
          <dt>Com eventos na agenda</dt>
          <dd>{withResults}</dd>
        </div>
        <div>
          <dt>Buscas realizadas</dt>
          <dd>{run.run_metadata.approximate_queries_run ?? queries}</dd>
        </div>
        <div>
          <dt>Eventos na agenda</dt>
          <dd>{pool.length}</dd>
        </div>
      </dl>
      <ul className="check-grid">
        {run.coverage_flags.map((flag) => (
          <li key={flag.label} className={flag.done ? "is-ok" : "is-missing"}>
            <span aria-hidden="true">{flag.done ? "✓" : "✕"}</span>
            <span className="check-grid__text">
              {flag.label}
              {flag.detail && <small>{flag.detail}</small>}
              {flag.items.length > 0 && (
                <details className="mini-disclosure">
                  <summary>Ver municípios</summary>
                  <span>{flag.items.join(", ")}</span>
                </details>
              )}
            </span>
            <span className="visually-hidden">{flag.done ? ": concluída" : ": pendente"}</span>
          </li>
        ))}
      </ul>

      <h3 className="subsection-title">Temas pesquisados</h3>
      <ol className="theme-legend">
        {themes.map((theme, index) => (
          <li key={theme}>
            <span className="theme-legend__index">{index + 1}</span>
            {categoryLabel(theme)}
          </li>
        ))}
      </ol>

      <h3 className="subsection-title">Recortes geográficos</h3>
      {groupsOf(geographies).map((group, index) => (
        <details key={group.key} className="disclosure" open={index < 2}>
          <summary>
            {group.title} <span className="muted">({group.rows.length})</span>
          </summary>
          <div className="geo-head" aria-hidden="true">
            <span>Recorte</span>
            <span>Situação</span>
            <span>Eventos</span>
            <span>Buscas</span>
            <span>Temas</span>
          </div>
          <ul className="geo-list">
            {group.rows.map((row) => (
              <CoverageRow key={row.geography} row={row} themes={themes} count={eventsFor(row, pool)} />
            ))}
          </ul>
        </details>
      ))}
    </>
  );
}
function CoverageRow({ row, themes, count }: { row: CoverageGeography; themes: string[]; count: number }) {
  const status = !row.search_completed
    ? { label: "Não pesquisado", tone: "missing" }
    : count > 0
      ? { label: "Com eventos", tone: "ok" }
      : { label: "Sem eventos", tone: "empty" };
  const hasDetails =
    Boolean(row.notes) || row.example_queries.length > 0 || row.source_types_checked.length > 0 || row.languages_used.length > 0;
  return (
    <li>
      <details className="geo-row" aria-label={`${row.geography}: ${status.label}, ${count} eventos`}>
        <summary>
          <span className="geo-row__name">{row.geography}</span>
          <span className={`status status--${status.tone}`}>{status.label}</span>
          <span className="geo-row__meta">
            <span className="geo-row__num">
              <strong>{count}</strong>
              <small> eventos</small>
            </span>
            <span className="geo-row__num geo-row__num--muted">
              <strong>{row.queries_run ?? "—"}</strong>
              <small> buscas</small>
            </span>
            <span className="theme-dots" aria-label={`${row.themes_searched.length} de ${themes.length} temas pesquisados`}>
              {themes.map((theme, index) => (
                <span
                  key={theme}
                  className={row.themes_searched.includes(theme) ? "is-on" : "is-off"}
                  title={`${index + 1}. ${categoryLabel(theme)}`}
                />
              ))}
            </span>
            <span className="geo-row__themes">
              {row.themes_searched.length}/{themes.length} temas
            </span>
          </span>
          {hasDetails && <span className="geo-row__chevron" aria-hidden="true" />}
        </summary>
        {hasDetails && (
          <div className="geo-row__details">
            {row.notes && <p>{row.notes}</p>}
            <dl className="search-details">
              {row.languages_used.length > 0 && (
                <>
                  <dt>Idiomas</dt>
                  <dd>{row.languages_used.map(languageLabel).join(", ")}</dd>
                </>
              )}
              {row.verified_candidates_found != null && (
                <>
                  <dt>Candidatos verificados</dt>
                  <dd>{row.verified_candidates_found}</dd>
                </>
              )}
              {row.source_types_checked.length > 0 && (
                <>
                  <dt>Fontes consultadas</dt>
                  <dd>{row.source_types_checked.map((type) => sourceTypeLabel(type)).join(", ")}</dd>
                </>
              )}
              {row.themes_not_searched.length > 0 && (
                <>
                  <dt>Temas não pesquisados</dt>
                  <dd>{row.themes_not_searched.map((theme) => categoryLabel(theme)).join(", ")}</dd>
                </>
              )}
              {row.example_queries.length > 0 && (
                <>
                  <dt>Exemplos de busca</dt>
                  <dd>
                    <ul>
                      {row.example_queries.map((query) => (
                        <li key={query}>
                          <code>{query}</code>
                        </li>
                      ))}
                    </ul>
                  </dd>
                </>
              )}
            </dl>
          </div>
        )}
      </details>
    </li>
  );
}