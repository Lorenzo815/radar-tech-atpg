import { enrichedImageCount, run, runFile } from "@/lib/data";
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

type BarItem = { label: string; value: number };

const REVIEW_PREVIEW = 12;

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
    <ul className="cand-list">
      {items.map((item, index) => (
        <li key={`${item.name}-${index}`}>
          {showDetails && item.details ? (
            <details className="cand-row">
              <summary>
                <span className="cand-row__name">{item.name}</span>
                <span className="cand-row__place">{item.location}</span>
                <span className="cand-row__reason">{item.details}</span>
                <span className="geo-row__chevron" aria-hidden="true" />
              </summary>
              <div className="cand-row__details">
                <p>{item.details}</p>
                {item.source_url && (
                  <a href={item.source_url} target="_blank" rel="noopener noreferrer">
                    Ver fonte ({hostname(item.source_url)})
                  </a>
                )}
              </div>
            </details>
          ) : (
            <div className="cand-row cand-row--static">
              {item.source_url ? (
                <a className="cand-row__name" href={item.source_url} target="_blank" rel="noopener noreferrer" title={hostname(item.source_url)}>
                  {item.name}
                </a>
              ) : (
                <span className="cand-row__name">{item.name}</span>
              )}
              <span className="cand-row__place">{item.location}</span>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
export function QualitySection() {
  const meta = run.run_metadata;
  const quality = run.data_quality;
  const total = meta.total_events;
  const byRegion = REGION_ORDER.filter((region) => region in quality.events_by_region).map((region) => ({
    label: regionLabel(region) ?? region,
    value: quality.events_by_region[region],
  }));

  const runFacts: [string, string | number][] = [
    ["Data da execução", formatDate(meta.execution_date) ?? meta.execution_date],
    ["Janela de cobertura", `${formatDate(meta.coverage_start_date)} a ${formatDate(meta.coverage_end_date)}`],
    ["Idiomas de busca", meta.search_languages.map(languageLabel).join(", ") || "—"],
    ["Buscas realizadas (aprox.)", meta.approximate_queries_run ?? "—"],
    ["Eventos publicados", meta.total_events],
    ["Novos / atualizados", `${meta.new_events} / ${meta.updated_events}`],
    ["Cancelados / adiados", `${meta.canceled_events} / ${meta.postponed_events}`],
    ["Duplicatas unificadas", meta.duplicate_records_merged],
    ["Em análise / rejeitados", `${meta.review_candidates} / ${meta.rejected_candidates}`],
    ["Comparado com execução anterior", meta.previous_run_data_available ? "Sim" : "Não (primeira execução)"],
    ["Fuso horário de referência", meta.reference_timezone ?? "—"],
    ["Imagens de divulgação", `${enrichedImageCount} obtidas nas páginas dos eventos`],
    ["Arquivo de origem", runFile],
  ];

  return (
    <>
      <p className="lead">
        Cada evento só é publicado com nome, data ou prazo confirmado, local no Brasil (ou formato online) e ao menos
        uma fonte confiável. Nada é inventado: quando uma informação não foi publicada pela organização, ela fica em
        branco.
      </p>
      <dl className="run-facts">
        {runFacts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <div className="quality-grid">
        <div className="panel">
          <h3>Verificações finais</h3>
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
          <h3>Completude dos eventos</h3>
          <Bars
            items={quality.stats.filter((stat) => stat.total).map((stat) => ({ label: stat.label, value: stat.value }))}
            total={total}
          />
          <p className="muted">Eventos de confiança baixa nunca são publicados: eles vão para a lista de análise.</p>
        </div>
        <div className="panel">
          <h3>Eventos por tema</h3>
          <Bars items={toBars(quality.events_by_primary_category, categoryLabel)} />
        </div>
        <div className="panel">
          <h3>Eventos por região</h3>
          <Bars items={byRegion} />
          <h4 className="panel__subtitle">Por situação</h4>
          <Bars items={toBars(quality.events_by_status, statusLabel)} />
          <h4 className="panel__subtitle">Por formato</h4>
          <Bars items={toBars(quality.events_by_format, formatLabel)} />
        </div>
        <div className="panel">
          <h3>Informações ainda não publicadas</h3>
          <p className="muted">Em quantos dos {total} eventos cada informação ainda não está em fonte oficial.</p>
          <Bars items={toBars(quality.missing_field_counts, missingFieldLabel)} total={total} />
        </div>
        {Object.keys(quality.inferred_values_removed).length > 0 && (
          <div className="panel">
            <h3>Valores removidos por falta de evidência</h3>
            <p className="muted">Informações prováveis, mas não confirmadas na fonte, deixadas em branco.</p>
            <Bars items={toBars(quality.inferred_values_removed, inferredValueLabel)} />
          </div>
        )}
      </div>

      {quality.limitations.length > 0 && (
        <div className="panel panel--spaced">
          <h3>Limitações conhecidas</h3>
          <ul className="limitations">
            {quality.limitations.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export function ReviewSection() {
  return (
    <>
      <p className="lead">
        Candidatos encontrados que ainda precisam de data, local, edição ou fonte oficial confirmados para entrar na
        agenda. Eles são verificados novamente a cada semana.
      </p>
      <CandidateTable items={run.review_candidates.slice(0, REVIEW_PREVIEW)} showDetails />
      {run.review_candidates.length > REVIEW_PREVIEW && (
        <details className="disclosure">
          <summary>Ver mais {run.review_candidates.length - REVIEW_PREVIEW} candidatos</summary>
          <CandidateTable items={run.review_candidates.slice(REVIEW_PREVIEW)} showDetails />
        </details>
      )}
    </>
  );
}

export function RejectedSection() {
  const reasons = Object.entries(run.rejected_by_reason).sort((a, b) => b[1] - a[1]);
  return (
    <>
      <p className="lead">Resultados encontrados nas buscas que não atendem aos critérios de publicação.</p>
      <div className="panel">
        <Bars items={reasons.map(([reason, value]) => ({ label: rejectionReasonLabel(reason), value }))} />
      </div>
      {reasons.map(([reason, count]) => {
        const items = run.rejected_candidates.filter((item) => item.reason === reason);
        if (items.length === 0) return null;
        return (
          <details key={reason} className="disclosure">
            <summary>
              {rejectionReasonLabel(reason)} <span className="muted">({count})</span>
            </summary>
            <CandidateTable items={items} showDetails={false} />
          </details>
        );
      })}
    </>
  );
}