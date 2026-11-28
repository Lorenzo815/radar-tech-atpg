import type { Metadata } from "next";
import { CoverageSection } from "@/components/about/CoverageSection";
import { QualitySection, RejectedSection, ReviewSection } from "@/components/about/QualitySection";
import { run } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Sobre os dados",
  description:
    "Como o Radar Tech ATPG encontra e verifica eventos de tecnologia: cobertura da busca, qualidade dos dados e candidatos em análise.",
  alternates: { canonical: "/sobre" },
};

const SECTIONS = [
  { id: "cobertura", label: "Cobertura" },
  { id: "qualidade", label: "Qualidade" },
  { id: "em-analise", label: "Em análise", count: run.review_candidates.length },
  { id: "rejeitados", label: "Rejeitados", count: run.rejected_candidates.length },
];

export default function AboutPage() {
  return (
    <div className="page page--about">
      <header className="page-head">
        <span className="eyebrow">Transparência</span>
        <h1>Sobre os dados</h1>
        <p>
          O Radar Tech é atualizado semanalmente por um agente de pesquisa que busca, verifica e organiza eventos de
          tecnologia em fontes públicas. Última atualização em {formatDate(run.run_metadata.execution_date)}.
        </p>
      </header>

      <nav className="section-tabs" aria-label="Seções desta página">
        {SECTIONS.map((section) => (
          <a key={section.id} href={`#${section.id}`}>
            {section.label}
            {section.count != null && <span className="badge badge--soft">{section.count}</span>}
          </a>
        ))}
      </nav>

      <section id="cobertura" className="about-section" aria-labelledby="cobertura-title">
        <h2 id="cobertura-title">Cobertura da busca</h2>
        <CoverageSection />
      </section>

      <section id="qualidade" className="about-section" aria-labelledby="qualidade-title">
        <h2 id="qualidade-title">Qualidade dos dados</h2>
        <QualitySection />
      </section>

      <section id="em-analise" className="about-section" aria-labelledby="em-analise-title">
        <h2 id="em-analise-title">Eventos em análise ({run.review_candidates.length})</h2>
        <ReviewSection />
      </section>

      {run.rejected_candidates.length > 0 && (
        <section id="rejeitados" className="about-section" aria-labelledby="rejeitados-title">
          <h2 id="rejeitados-title">Candidatos rejeitados ({run.rejected_candidates.length})</h2>
          <RejectedSection />
        </section>
      )}
    </div>
  );
}
