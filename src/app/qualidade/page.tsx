import type { Metadata } from "next";
import { run, runFile } from "@/lib/data";
import { formatDate, hostname } from "@/lib/format";
import {
  categoryLabel,
  missingFieldLabel,
  NEGATIVE_QUALITY_CHECKS,
  qualityCheckLabel,
  REGION_ORDER,
  regionLabel,
  rejectionReasonLabel,
} from "@/lib/labels";

export const metadata: Metadata = {
  title: "Qualidade dos dados",
  description:
    "Verificações de qualidade, campos pendentes e eventos em análise na atualização semanal do Radar Tech ATPG.",
};

function Bars({ items, total }: { items: { label: string; value: number }[]; total: number }) {
  return (
    <ul className="bars">
      {items.map((item) => (
        <li key={item.label}>
          <span className="bars__label">{item.label}</span>
          <span className="bars__track">
            <span style={{ width: `${total ? (item.value / total) * 100 : 0}%` }} />
          </span>
          <span className="bars__value">{item.value}</span>
        </li>
      ))}
    </ul>
  );
}

export default function QualityPage() {
  const meta = run.run_metadata;
  const quality = run.data_quality_summary;
  const total = meta.total_events;
  const candidates = run.rejected_candidates_summary.candidates;
  const review = candidates.filter((candidate) => candidate.reason === "review");
  const rejected = candidates.filter((candidate) => candidate.reason !== "review");

  const byCategory = Object.entries(quality.events_by_primary_category)
    .map(([key, value]) => ({ label: categoryLabel(key) ?? key, value }))
    .sort((a, b) => b.value - a.value);
  const byRegion = REGION_ORDER.filter((region) => region in quality.events_by_region).map((region) => ({
    label: regionLabel(region) ?? region,
    value: quality.events_by_region[region],
  }));
  const missing = Object.entries(quality.missing_field_counts)
    .map(([key, value]) => ({ label: missingFieldLabel(key), value }))
    .sort((a, b) => b.value - a.value);

  const runFacts: [string, string | number][] = [
    ["Data da execução", formatDate(meta.execution_date) ?? meta.execution_date],
    ["Janela de cobertura", `${formatDate(meta.coverage_start_date)} a ${formatDate(meta.coverage_end_date)}`],
    ["País e idioma", `${meta.country} · ${meta.language}`],
    ["Eventos publicados", meta.total_events],
    ["Novos", meta.new_events],
    ["Atualizados", meta.updated_events],
    ["Cancelados", meta.canceled_events],
    ["Adiados", meta.postponed_events],
    ["Duplicatas unificadas", meta.duplicate_records_merged],
    ["Comparado com execução anterior", meta.previous_run_data_available ? "Sim" : "Não (primeira execução)"],
    ["Arquivo de origem", runFile],
  ];

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Transparência</span>
        <h1>Qualidade dos dados</h1>
        <p>
          Cada evento só é publicado com nome, data confirmada, local no Brasil (ou formato online) e ao menos uma
          fonte confiável. Nada é inventado: quando uma informação não foi publicada pela organização, ela fica em
          branco. Veja abaixo o resultado das verificações desta semana.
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
            {Object.entries(quality.quality_checks).map(([key, value]) => {
              const ok = NEGATIVE_QUALITY_CHECKS.has(key) ? !value : value;
              return (
                <li key={key} className={ok ? "is-ok" : "is-missing"}>
                  <span aria-hidden="true">{ok ? "✓" : "✕"}</span>
                  {NEGATIVE_QUALITY_CHECKS.has(key) && !value ? "Nenhum valor sem evidência foi inventado" : qualityCheckLabel(key)}
                </li>
              );
            })}
          </ul>
        </div>
        <div className="panel">
          <h2>Confiança e fontes</h2>
          <dl className="stat-strip stat-strip--stacked">
            <div>
              <dt>Confiança alta</dt>
              <dd>{quality.high_confidence_events}</dd>
            </div>
            <div>
              <dt>Confiança média</dt>
              <dd>{quality.medium_confidence_events}</dd>
            </div>
            <div>
              <dt>Fonte oficial ou institucional</dt>
              <dd>
                {quality.events_with_official_or_institutional_primary_source}/{total}
              </dd>
            </div>
            <div>
              <dt>Com imagem verificada</dt>
              <dd>
                {quality.events_with_verified_event_image}/{total}
              </dd>
            </div>
          </dl>
          <p className="muted">
            Eventos de confiança baixa nunca são publicados: eles aparecem na lista de análise abaixo.
          </p>
        </div>
      </section>

      <section className="section section--flush quality-grid">
        <div className="panel">
          <h2>Eventos por tema</h2>
          <Bars items={byCategory} total={Math.max(...byCategory.map((item) => item.value), 1)} />
        </div>
        <div className="panel">
          <h2>Eventos por região</h2>
          <Bars items={byRegion} total={Math.max(...byRegion.map((item) => item.value), 1)} />
        </div>
      </section>

      <section className="section section--flush">
        <div className="panel">
          <h2>Informações ainda não publicadas</h2>
          <p className="muted">
            Quantos dos {total} eventos ainda não têm cada informação disponível em fonte oficial.
          </p>
          <Bars items={missing} total={total} />
        </div>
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
        <h2 className="section-title">Eventos em análise ({review.length})</h2>
        <p className="muted">
          Edições anunciadas que ainda precisam de data, local ou fonte oficial para entrar na agenda.
        </p>
        <div className="candidate-grid">
          {review.map((candidate) => (
            <Candidate key={candidate.candidate_name} candidate={candidate} />
          ))}
        </div>
      </section>

      {rejected.length > 0 && (
        <section className="section section--flush" id="rejeitados">
          <h2 className="section-title">Candidatos rejeitados ({rejected.length})</h2>
          <div className="candidate-grid">
            {rejected.map((candidate) => (
              <Candidate key={candidate.candidate_name} candidate={candidate} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Candidate({ candidate }: { candidate: (typeof run.rejected_candidates_summary.candidates)[number] }) {
  return (
    <article className={`candidate candidate--${candidate.reason === "review" ? "review" : "rejected"}`}>
      <span className="chip">{rejectionReasonLabel(candidate.reason)}</span>
      <h3>{candidate.candidate_name}</h3>
      {candidate.location && <p className="candidate__location">{candidate.location}</p>}
      {candidate.details && <p>{candidate.details}</p>}
      {candidate.source_url && (
        <a href={candidate.source_url} target="_blank" rel="noopener noreferrer">
          Fonte: {hostname(candidate.source_url)}
        </a>
      )}
    </article>
  );
}
