import type { Metadata } from "next";
import { getToday, isCamposGerais, run, upcomingEvents } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { categoryLabel, languageLabel, LEVEL_ORDER, levelLabel } from "@/lib/labels";
import type { CoverageGeography, PublishedEvent } from "@/lib/types";

export const metadata: Metadata = {
  title: "Cobertura da busca",
  description:
    "Quais regiões, estados, cidades e temas foram pesquisados na atualização semanal do Radar Tech ATPG.",
};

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

export default async function CoveragePage() {
  const today = await getToday();
  const pool = upcomingEvents(today);
  const { theme_catalog: themes, geographies } = run.search_coverage;
  const searched = geographies.filter((geography) => geography.search_completed).length;
  const withResults = geographies.filter((geography) => eventsFor(geography, pool) > 0).length;
  const queries = geographies.reduce((total, geography) => total + (geography.queries_run ?? 0), 0);

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Metodologia</span>
        <h1>Cobertura da busca</h1>
        <p>
          A cada semana, o Radar Tech pesquisa {geographies.length} recortes geográficos e {themes.length} temas de
          tecnologia, em português e inglês. Cada recorte é pesquisado de forma independente, para que um resultado
          vazio seja diferente de uma busca não realizada. Atualização de {formatDate(run.run_metadata.execution_date)}.
        </p>
      </header>

      <section className="section section--flush">
        <ul className="check-grid">
          {run.coverage_flags.map((flag) => (
            <li key={flag.label} className={flag.done ? "is-ok" : "is-missing"}>
              <span aria-hidden="true">{flag.done ? "✓" : "✕"}</span>
              <span className="check-grid__text">
                {flag.label}
                {flag.detail && <small>{flag.detail}</small>}
              </span>
              <span className="visually-hidden">{flag.done ? ": concluída" : ": pendente"}</span>
            </li>
          ))}
        </ul>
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
      </section>

      <section className="section section--flush">
        <h2 className="section-title">Temas pesquisados</h2>
        <ol className="theme-legend">
          {themes.map((theme, index) => (
            <li key={theme}>
              <span className="theme-legend__index">{index + 1}</span>
              {categoryLabel(theme)}
            </li>
          ))}
        </ol>
      </section>

      {groupsOf(geographies).map((group) => (
        <section key={group.key} className="section section--flush">
          <h2 className="section-title">
            {group.title} <span className="muted">({group.rows.length})</span>
          </h2>
          <div className="table-wrap">
            <table className="coverage-table">
              <thead>
                <tr>
                  <th scope="col">Recorte</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Eventos</th>
                  <th scope="col">Buscas</th>
                  <th scope="col">Temas pesquisados</th>
                  <th scope="col">Idiomas</th>
                  <th scope="col">Observações</th>
                </tr>
              </thead>
              <tbody>
                {group.rows.map((row) => (
                  <CoverageRow key={row.geography} row={row} themes={themes} count={eventsFor(row, pool)} />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

function CoverageRow({ row, themes, count }: { row: CoverageGeography; themes: string[]; count: number }) {
  const status = !row.search_completed
    ? { label: "Não pesquisado", className: "status status--missing" }
    : count > 0
      ? { label: "Com eventos", className: "status status--ok" }
      : { label: "Pesquisado, sem eventos", className: "status status--empty" };
  return (
    <tr>
      <th scope="row">{row.geography}</th>
      <td>
        <span className={status.className}>{status.label}</span>
      </td>
      <td className="num">{count}</td>
      <td className="num num--muted">{row.queries_run ?? "—"}</td>
      <td>
        <span className="theme-dots" aria-label={`${row.themes_searched.length} de ${themes.length} temas`}>
          {themes.map((theme, index) => {
            const done = row.themes_searched.includes(theme);
            return (
              <span key={theme} className={done ? "is-on" : "is-off"} title={`${index + 1}. ${categoryLabel(theme)}`} />
            );
          })}
        </span>
      </td>
      <td>{row.languages_used.map(languageLabel).join(", ")}</td>
      <td className="notes">{row.notes}</td>
    </tr>
  );
}
