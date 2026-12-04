"""Autoteste da instalação: python -m radar.verificar

Sobe a aplicação em memória (sem abrir porta) com um acervo temporário e confere o que a página
precisa para funcionar: dependências, HTML, CSS e JS com o tipo certo, fontes e critérios.
Sai com código 1 se algo falhar; os instaladores usam isso para reparar a instalação.
"""
from __future__ import annotations

import os
import sys
import tempfile
import warnings

warnings.filterwarnings("ignore", message=".*httpx.*")


def main() -> int:
    falhas: list[str] = []

    def conferir(nome: str, ok: bool, detalhe: str = "") -> None:
        print(f"  {'ok ' if ok else 'ERRO'}  {nome}{f' · {detalhe}' if detalhe else ''}")
        if not ok:
            falhas.append(nome)

    try:
        from .config import config  # carrega o .env

        acervo_real = config().acervo
    except Exception as erro:
        conferir("configuração (.env)", False, f"{type(erro).__name__}: {erro}")
        return 1
    with tempfile.TemporaryDirectory(prefix="radartech-verificacao-") as temporario:
        # Acervo temporário: a verificação não toca nos dados nem nas execuções em andamento.
        os.environ["RADAR_ACERVO"] = temporario
        config.cache_clear()
        try:
            from fastapi.testclient import TestClient

            from . import web
        except Exception as erro:  # dependência faltando ou quebrada
            conferir("importar a aplicação", False, f"{type(erro).__name__}: {erro}")
            return 1
        conferir("importar a aplicação", True, f"Python {sys.version.split()[0]}")

        with TestClient(web.app) as cliente:
            pagina = cliente.get("/")
            conferir("página inicial", pagina.status_code == 200 and "/static/app.js" in pagina.text,
                     f"HTTP {pagina.status_code}")
            conferir("página sem cache antigo", "no-cache" in pagina.headers.get("cache-control", ""),
                     pagina.headers.get("cache-control", "sem Cache-Control"))
            for arquivo, tipo in [("estilo.css", "text/css"), ("app.js", "javascript"), ("json.js", "javascript"),
                                  ("atpg-logo.png", "image/png")]:
                resposta = cliente.get(f"/static/{arquivo}")
                recebido = resposta.headers.get("content-type", "")
                conferir(f"/static/{arquivo}", resposta.status_code == 200 and tipo in recebido,
                         f"HTTP {resposta.status_code} · {recebido or 'sem tipo'}")
            for colecao in ("noticias", "eventos", "licitacoes"):
                resposta = cliente.get(f"/api/fontes/{colecao}")
                conferir(f"fontes de {colecao}", resposta.status_code == 200 and bool(resposta.json()),
                         f"{len(resposta.json())} fonte(s)" if resposta.status_code == 200 else f"HTTP {resposta.status_code}")
            resposta = cliente.get("/api/criterios/noticias")
            conferir("critérios", resposta.status_code == 200, f"HTTP {resposta.status_code}")
            resposta = cliente.post("/api/abrir/env")
            conferir("abrir arquivos só pela página", resposta.status_code == 403, f"HTTP {resposta.status_code}")

    try:
        acervo_real.mkdir(parents=True, exist_ok=True)
        teste = acervo_real / ".verificacao"
        teste.write_text("ok", encoding="utf-8")
        teste.unlink()
        conferir("acervo gravável", True, str(acervo_real))
    except OSError as erro:
        conferir("acervo gravável", False, f"{acervo_real}: {erro}")

    if falhas:
        print(f"\nFalhou: {', '.join(falhas)}")
        return 1
    print("\nInstalação conferida.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
