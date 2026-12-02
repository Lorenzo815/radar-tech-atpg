from __future__ import annotations

import hashlib
from datetime import date, datetime, timedelta

from . import acervo
from .config import ano_alvo, config, consultas, temas, territorios, uf_de
from .rede import Navegador
from .texto import normalizar

ENDPOINT = "https://api.search.brave.com/res/v1/web/search"
MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]


class OrcamentoEsgotado(Exception):
    pass


def _arquivo_orcamento() -> str:
    return f"orcamento/{datetime.now():%Y-%m}.json"


def uso_do_mes() -> int:
    return int((acervo.ler_json(acervo.raiz() / _arquivo_orcamento(), {}) or {}).get("brave", 0))


def limite_do_mes() -> int:
    return int(consultas().get("orcamento", {}).get("consultas_por_mes", 3000))


def _cache(consulta: str) -> tuple[str, int]:
    dias = int(consultas().get("orcamento", {}).get("cache_dias", 7))
    return f"buscas/cache/{hashlib.sha1(normalizar(consulta).encode()).hexdigest()}.json", dias


def buscar(nav: Navegador, consulta: str, *, quantidade: int = 10, recencia: str | None = None) -> tuple[list[dict], bool]:
    """Busca na Brave. Retorna (resultados, veio_do_cache). Respeita cache e orçamento mensal."""
    chave = config().brave_key
    if not chave:
        raise OrcamentoEsgotado("BRAVE_API_KEY não configurada")
    caminho, dias = _cache(consulta)
    guardado = acervo.ler_json(acervo.raiz() / caminho)
    if guardado and datetime.fromisoformat(guardado["em"]) > datetime.now().astimezone() - timedelta(days=dias):
        return guardado["resultados"], True
    if uso_do_mes() >= limite_do_mes():
        raise OrcamentoEsgotado(f"limite de {limite_do_mes()} consultas no mês atingido")
    parametros = {
        "q": consulta,
        "country": "BR",
        "search_lang": "pt-br",
        "ui_lang": "pt-BR",
        "count": quantidade,
        "text_decorations": "false",
    }
    if recencia:
        parametros["freshness"] = recencia
    resposta = nav.get(
        ENDPOINT,
        robots=False,
        params=parametros,
        headers={"Accept": "application/json", "X-Subscription-Token": chave},
    )
    resposta.raise_for_status()
    with acervo._trava:
        uso = acervo.ler_json(acervo.raiz() / _arquivo_orcamento(), {}) or {}
        uso["brave"] = int(uso.get("brave", 0)) + 1
        acervo.escrever_json(acervo.raiz() / _arquivo_orcamento(), uso)
    resultados = [
        {
            "titulo": r.get("title"),
            "url": r.get("url"),
            "descricao": r.get("description"),
            "trechos_extras": r.get("extra_snippets", []),
            "idade": r.get("age"),
        }
        for r in resposta.json().get("web", {}).get("results", [])
    ]
    acervo.escrever_json(acervo.raiz() / caminho, {"consulta": consulta, "em": acervo.agora(), "resultados": resultados})
    return resultados, False


def registrar_busca(consulta: str, celula: str, resultados: int, do_cache: bool, publicaveis: int = 0) -> None:
    acervo.anexar_jsonl(
        f"buscas/{datetime.now():%Y-%m}.jsonl",
        {"em": acervo.agora(), "consulta": consulta, "celula": celula, "resultados": resultados, "cache": do_cache, "publicaveis": publicaveis},
    )


def gerar_consultas_eventos(quantidade: int, hoje: date | None = None) -> list[dict]:
    """territórios (prioridade) × temas (peso) × formatos × modelos, ordenado por prioridade × peso,
    no máximo uma consulta por célula (território, tema) por rodada e respeitando o limite mensal por célula."""
    hoje = hoje or date.today()
    conf = consultas()
    eventos = conf["colecoes"]["eventos"]
    limite_celula = int(conf.get("orcamento", {}).get("limite_por_celula", 6))
    feitas_mes = acervo.ler_jsonl(f"buscas/{datetime.now():%Y-%m}.jsonl")
    ja_feitas = {normalizar(b["consulta"]) for b in feitas_mes}
    uso_celula: dict[str, int] = {}
    for b in feitas_mes:
        uso_celula[b.get("celula", "")] = uso_celula.get(b.get("celula", ""), 0) + 1

    proximo_mes = MESES[hoje.month % 12]
    candidatas = []
    modelos = eventos["modelos"]
    for indice, modelo in enumerate(modelos):
        filtro = modelo.get("territorios", {})
        tipos = filtro.get("tipo", [])
        minimo = filtro.get("prioridade_minima", 1)
        idioma = modelo.get("idioma", "pt")
        alvos = [t for t in territorios() if t.tipo in tipos and t.prioridade >= minimo]
        formatos = eventos.get("formatos", []) if "{formato}" in modelo["texto"] else [None]
        for territorio in alvos:
            for tema_id, tema in temas().items():
                termos = tema.get("termos_en" if idioma == "en" else "termos_pt") or tema.get("termos_pt", [])
                celula = f"{territorio.id}|{tema_id}"
                usos = uso_celula.get(celula, 0)
                # Alterna formatos e termos a cada uso da célula, para não repetir sempre a mesma consulta.
                formato = formatos[(usos + len(celula)) % len(formatos)]
                termo = termos[usos % len(termos)]
                texto = modelo["texto"].format(
                    tema=termo,
                    cidade=territorio.nome,
                    uf=uf_de(territorio) or territorio.id,
                    regiao=territorio.nome,
                    formato=formato or "",
                    mes=proximo_mes,
                    ano=ano_alvo(hoje),
                )
                candidatas.append(
                    {
                        "consulta": " ".join(texto.split()),
                        "celula": celula,
                        "pontuacao": territorio.prioridade * tema.get("peso", 1) / (1 + usos) - 0.01 * ((indice - usos) % len(modelos)),
                        "modelo": modelo["id"],
                    }
                )
    candidatas.sort(key=lambda c: c["pontuacao"], reverse=True)
    escolhidas: list[dict] = []
    celulas_rodada: set[str] = set()
    for c in candidatas:
        if len(escolhidas) >= quantidade:
            break
        if normalizar(c["consulta"]) in ja_feitas or c["celula"] in celulas_rodada:
            continue
        if uso_celula.get(c["celula"], 0) >= limite_celula:
            continue
        escolhidas.append(c)
        celulas_rodada.add(c["celula"])
        ja_feitas.add(normalizar(c["consulta"]))
    return escolhidas
