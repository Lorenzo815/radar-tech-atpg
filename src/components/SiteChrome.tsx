import Image from "next/image";
import Link from "next/link";
import { ATPG_INSTAGRAM, ATPG_URL } from "@/lib/site";
import { formatDate } from "@/lib/format";
import { run } from "@/lib/data";

export function SiteHeader() {
  return (
    <header className="site-header">
      <Link href="/" className="brand" aria-label="Radar Tech ATPG — página inicial">
        <span className="brand__logo">
          <Image src="/atpg-logo.png" alt="ATPG — Associação de Tecnologia de Ponta Grossa" width={700} height={252} priority />
        </span>
        <span className="brand__name">
          Radar <strong>Tech</strong>
        </span>
      </Link>
      <nav className="site-nav" aria-label="Principal">
        <Link href="/#eventos">Eventos</Link>
        <Link href="/cobertura">Cobertura</Link>
        <Link href="/qualidade">Qualidade dos dados</Link>
        <a href={ATPG_URL} className="site-nav__cta" target="_blank" rel="noopener noreferrer">
          Portal ATPG
        </a>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <div>
          <Image
            src="/atpg-logo.png"
            alt="ATPG — Associação de Tecnologia de Ponta Grossa"
            width={180}
            height={65}
            className="site-footer__logo"
          />
          <p>
            O Radar Tech é uma iniciativa da Associação de Tecnologia de Ponta Grossa para conectar a comunidade aos
            eventos de tecnologia do Brasil.
          </p>
        </div>
        <div>
          <h2>Radar Tech</h2>
          <ul>
            <li>
              <Link href="/#eventos">Agenda de eventos</Link>
            </li>
            <li>
              <Link href="/cobertura">Cobertura da busca</Link>
            </li>
            <li>
              <Link href="/qualidade">Qualidade e eventos em análise</Link>
            </li>
            <li>
              <a href="/api/eventos">Dados abertos (JSON)</a>
            </li>
          </ul>
        </div>
        <div>
          <h2>ATPG</h2>
          <ul>
            <li>
              <a href={ATPG_URL} target="_blank" rel="noopener noreferrer">
                atpg.net.br
              </a>
            </li>
            <li>
              <a href={ATPG_INSTAGRAM} target="_blank" rel="noopener noreferrer">
                Instagram @atpg_br
              </a>
            </li>
          </ul>
        </div>
      </div>
      <p className="site-footer__note">
        Dados atualizados em {formatDate(run.run_metadata.execution_date)}. As informações são coletadas e verificadas
        automaticamente em fontes públicas; confirme sempre datas, locais e valores no site oficial de cada evento.
      </p>
    </footer>
  );
}
