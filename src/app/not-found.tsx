import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page page--center">
      <span className="eyebrow">Página não encontrada</span>
      <h1>Não encontramos este evento</h1>
      <p>Ele pode ter sido removido da agenda ou o endereço pode estar incorreto.</p>
      <Link href="/#eventos" className="button">
        Ver todos os eventos
      </Link>
    </div>
  );
}
