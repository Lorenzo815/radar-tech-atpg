import type { Metadata } from "next";
import { events, getToday, isCamposGerais, upcomingEvents } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { categoryLabel, geographyFlagLabel, geographyNameLabel, languageLabel } from "@/lib/labels";
import type { CoverageGeography, PublishedEvent } from "@/lib/types";
import { run } from "@/lib/data";

export const metadata: Metadata = {
  title: "Cobertura da busca",
  description:
    "Quais regiões, estados, cidades e temas foram pesquisados na atualização semanal do Radar Tech ATPG.",
};

const STATES = new Set([
  "Acre", "Alagoas", "Amapá", "Amazonas", "Bahia", "Ceará", "Distrito Federal", "Espírito Santo", "Goiás",
  "Maranhão", "Mato Grosso", "Mato Grosso do Sul", "Minas Gerais", "Pará", "Paraíba", "Paraná", "Pernambuco",
  "Piauí", "Rio de Janeiro", "Rio Grande do Norte", "Rio Grande do Sul", "Rondônia", "Roraima", "Santa Catarina",
  "São Paulo", "Sergipe", "Tocantins",
]);

const REGION_BY_GEOGRAPHY: Record<string, string> = {
  "North Region": "North",
  "Northeast Region": "Northeast",
  "Central-West Region": "Central-West",
  "Southeast Region": "Southeast",
  "South Region": "South",
};

function groupOf(geography: string): "national" | "state" | "local" {
  if (geography === "Brazil nationwide" || geography in REGION_BY_GEOGRAPHY) return "national";
  if (STATES.has(geography)) return "state";
  return "local";
}

function eventsFor(geography: string, pool: PublishedEvent[]): number {
  if (geography === "Brazil nationwide") return pool.length;
  const region = REGION_BY_GEOGRAPHY[geography];
  if (region) return pool.filter((event) => event.location.brazilian_region === region).length;
  if (STATES.has(geography)) return pool.filter((event) => event.location.state_name === geography).length;
  if (geography === "Campos Gerais") return pool.filter(isCamposGerais).length;
  return pool.filter((event) => event.location.city === geography).length;
}

const GROUPS = [
  { key: "national", title: "Brasil e regiões" },
  { key: "state", title: "Estados e Distrito Federal" },
  { key: "local", title: "Paraná: cidades e Campos Gerais" },
] as const;

export default async function CoveragePage() {
  const today = await getToday();
  const pool = upcomingEvents(today);
  const { theme_catalog: themes, geographies } = run.search_coverage;
  const flags = Object.entries(run.searched_geographies).filter(
    (entry): entry is [string, boolean] => typeof entry[1] === "boolean",
  );
  const searched = geographies.filter((geography) => geography.search_completed).length;
  const withResults = geographies.filter((geography) => geography.qualifying_publishable_results_found).length;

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
          {flags.map(([key, done]) => (
            <li key={key} className={done ? "is-ok" : "is-missing"}>
              <span aria-hidden="true">{done ? "✓" : "✕"}</span>
              {geographyFlagLabel(key)}
              <span className="visually-hidden">{done ? ": concluída" : ": pendente"}</span>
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
            <dt>Com eventos publicáveis</dt>
            <dd>{withResults}</dd>
          </div>
          <div>
            <dt>Temas por recorte</dt>
            <dd>{themes.length}</dd>
          </div>
          <div>
            <dt>Eventos publicados</dt>
            <dd>{events.length}</dd>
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

      {GROUPS.map((group) => {
        const rows = geographies.filter((geography) => groupOf(geography.geography) === group.key);
        if (rows.length === 0) return null;
        return (
          <section key={group.key} className="section section--flush">
            <h2 className="section-title">{group.title}</h2>
            <div className="table-wrap">
              <table className="coverage-table">
                <thead>
                  <tr>
                    <th scope="col">Recorte</th>
                    <th scope="col">Situação</th>
                    <th scope="col">Eventos</th>
                    <th scope="col">Temas pesquisados</th>
                    <th scope="col">Idiomas</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <CoverageRow key={row.geography} row={row} themes={themes} count={eventsFor(row.geography, pool)} />
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}

function CoverageRow({ row, themes, count }: { row: CoverageGeography; themes: string[]; count: number }) {
  const status = !row.search_completed
    ? { label: "Não pesquisado", className: "status status--missing" }
    : row.qualifying_publishable_results_found
      ? { label: "Com eventos", className: "status status--ok" }
      : { label: "Pesquisado, sem eventos", className: "status status--empty" };
  return (
    <tr>
      <th scope="row">{geographyNameLabel(row.geography)}</th>
      <td>
        <span className={status.className}>{status.label}</span>
      </td>
      <td className="num">{count}</td>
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
    </tr>
  );
}
