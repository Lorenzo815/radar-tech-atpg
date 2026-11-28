import type { Metadata } from "next";
import { run, runFile } from "@/lib/data";
import { formatDate, hostname } from "@/lib/format";
import {
  categoryLabel,
  formatLabel,
  inferredValueLabel,
  languageLabel,
  missingFieldLabel,
  qualityCheckLabel,
  REGION_ORDER,
  regionLabel,
  rejectionReasonLabel,
  statusLabel,
} from "@/lib/labels";
import type { Candidate } from "@/lib/types";

export const metadata: Metadata = {
  title: "Qualidade dos dados",
  description:
    "Verificações de qualidade, campos pendentes e eventos em análise na atualização semanal do Radar Tech ATPG.",
};

type BarItem = { label: string; value: number };

function Bars({ items, total }: { items: BarItem[]; total?: number }) {
  const max = total ?? Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className="bars">
      {items.map((item) => (
        <li key={item.label}>
          <span className="bars__label">{item.label}</span>
          <span className="bars__track">
            <span style={{ width: `${max ? (item.value / max) * 100 : 0}%` }} />
          </span>
          <span className="bars__value">{item.value}</span>
        </li>
      ))}
    </ul>
  );
}

function toBars(record: Record<string, number>, label: (key: string) => string | null): BarItem[] {
  return Object.entries(record)
    .map(([key, value]) => ({ label: label(key) ?? key, value }))
    .sort((a, b) => b.value - a.value);
}

function CandidateTable({ items, showDetails }: { items: Candidate[]; showDetails: boolean }) {
  return (
    <div className="table-wrap">
      <table className="coverage-table candidate-table">
        <thead>
          <tr>
            <th scope="col">Candidato</th>
            <th scope="col">Recorte</th>
            {showDetails && <th scope="col">O que falta confirmar</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={`${item.name}-${index}`}>
              <th scope="row">
                {item.source_url ? (
                  <a href={item.source_url} target="_blank" rel="noopener noreferrer" title={hostname(item.source_url)}>
                    {item.name}
                  </a>
                ) : (
                  item.name
                )}
              </th>
              <td>{item.location}</td>
              {showDetails && <td className="notes">{item.details}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function QualityPage() {
  const meta = run.run_metadata;
  const quality = run.data_quality;
  const total = meta.total_events;

  const byRegion = REGION_ORDER.filter((region) => region in quality.events_by_region).map((region) => ({
    label: regionLabel(region) ?? region,
    value: quality.events_by_region[region],
  }));
  const rejectedReasons = Object.entries(run.rejected_by_reason).sort((a, b) => b[1] - a[1]);

  const runFacts: [string, string | number][] = [
    ["Data da execução", formatDate(meta.execution_date) ?? meta.execution_date],
    ["Janela de cobertura", `${formatDate(meta.coverage_start_date)} a ${formatDate(meta.coverage_end_date)}`],
    ["País e idioma", `${meta.country} · ${meta.language}`],
    ["Idiomas de busca", meta.search_languages.map(languageLabel).join(", ") || "—"],
    ["Buscas realizadas (aprox.)", meta.approximate_queries_run ?? "—"],
    ["Eventos publicados", meta.total_events],
    ["Novos", meta.new_events],
    ["Atualizados", meta.updated_events],
    ["Cancelados", meta.canceled_events],
    ["Adiados", meta.postponed_events],
    ["Duplicatas unificadas", meta.duplicate_records_merged],
    ["Candidatos em análise", meta.review_candidates],
    ["Candidatos rejeitados", meta.rejected_candidates],
    ["Comparado com execução anterior", meta.previous_run_data_available ? "Sim" : "Não (primeira execução)"],
    ["Arquivo de origem", runFile],
  ];

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Transparência</span>
        <h1>Qualidade dos dados</h1>
        <p>
          Cada evento só é publicado com nome, data ou prazo confirmado, local no Brasil (ou formato online) e ao
          menos uma fonte confiável. Nada é inventado: quando uma informação não foi publicada pela organização, ela
          fica em branco. Veja abaixo o resultado das verificações desta semana.
        </p>
      </header>

      <section className="section section--flush">
        <h2 className="section-title">Resumo da execução</h2>
        <dl className="run-facts">
          {runFacts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="section section--flush quality-grid">
        <div className="panel">
          <h2>Verificações finais</h2>
          <ul className="checklist">
            {Object.entries(quality.quality_checks).map(([key, ok]) => (
              <li key={key} className={ok ? "is-ok" : "is-missing"}>
                <span aria-hidden="true">{ok ? "✓" : "✕"}</span>
                {qualityCheckLabel(key)}
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h2>Completude dos eventos</h2>
          <ul className="bars">
            {quality.stats
              .filter((stat) => stat.total)
              .map((stat) => (
                <li key={stat.label}>
                  <span className="bars__label">{stat.label}</span>
                  <span className="bars__track">
                    <span style={{ width: `${(stat.value / (stat.total ?? 1)) * 100}%` }} />
                  </span>
                  <span className="bars__value">{stat.value}</span>
                </li>
              ))}
          </ul>
          <p className="muted">Eventos de confiança baixa nunca são publicados: eles vão para a lista de análise.</p>
        </div>
      </section>

      <section className="section section--flush quality-grid">
        <div className="panel">
          <h2>Eventos por tema</h2>
          <Bars items={toBars(quality.events_by_primary_category, categoryLabel)} />
        </div>
        <div className="panel">
          <h2>Eventos por região</h2>
          <Bars items={byRegion} />
          <h2 className="panel__subtitle">Por situação</h2>
          <Bars items={toBars(quality.events_by_status, statusLabel)} />
          <h2 className="panel__subtitle">Por formato</h2>
          <Bars items={toBars(quality.events_by_format, formatLabel)} />
        </div>
      </section>

      <section className="section section--flush quality-grid">
        <div className="panel">
          <h2>Informações ainda não publicadas</h2>
          <p className="muted">Em quantos dos {total} eventos cada informação ainda não está disponível em fonte oficial.</p>
          <Bars items={toBars(quality.missing_field_counts, missingFieldLabel)} total={total} />
        </div>
        {Object.keys(quality.inferred_values_removed).length > 0 && (
          <div className="panel">
            <h2>Valores removidos por falta de evidência</h2>
            <p className="muted">
              Informações que pareciam prováveis, mas não estavam confirmadas na fonte, e por isso foram deixadas em
              branco.
            </p>
            <Bars items={toBars(quality.inferred_values_removed, inferredValueLabel)} />
          </div>
        )}
      </section>

      {quality.limitations.length > 0 && (
        <section className="section section--flush">
          <div className="panel">
            <h2>Limitações conhecidas</h2>
            <ul className="limitations">
              {quality.limitations.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="section section--flush" id="em-analise">
        <h2 className="section-title">Eventos em análise ({run.review_candidates.length})</h2>
        <p className="muted">
          Candidatos encontrados que ainda precisam de data, local, edição ou fonte oficial confirmados para entrar na
          agenda.
        </p>
        <CandidateTable items={run.review_candidates} showDetails />
      </section>

      {run.rejected_candidates.length > 0 && (
        <section className="section section--flush" id="rejeitados">
          <h2 className="section-title">Candidatos rejeitados ({run.rejected_candidates.length})</h2>
          <div className="panel">
            <Bars items={rejectedReasons.map(([reason, value]) => ({ label: rejectionReasonLabel(reason), value }))} />
          </div>
          {rejectedReasons.map(([reason, count]) => {
            const items = run.rejected_candidates.filter((item) => item.reason === reason);
            if (items.length === 0) return null;
            return (
              <details key={reason} className="rejected-group">
                <summary>
                  {rejectionReasonLabel(reason)} <span className="muted">({count})</span>
                </summary>
                <CandidateTable items={items} showDetails={false} />
              </details>
            );
          })}
        </section>
      )}
    </div>
  );
}
