"""Notícias: RSS curados → filtro por termos (N0) → IA classifica, resume, cita entidades e sugere novas passadas."""

from __future__ import annotations

import hashlib
from typing import Literal
from urllib.parse import urlsplit

import feedparser
from pydantic import BaseModel, Field

from .. import acervo, ia
from ..config import feeds_noticias, temas, territorios
from ..execucoes import Contexto
from ..texto import contem_evidencia, extrair_html, limpar_html, normalizar, termos_encontrados
from .licitacoes import TEMAS_IDS


class Entidade(BaseModel):
    nome: str
    tipo: Literal["organizacao", "empresa", "evento", "programa", "edital", "licitacao", "local"]
    evidencia: str = Field(description="trecho literal do texto onde a entidade aparece")


class Passo(BaseModel):
    tipo: Literal["buscar", "crawlear", "consultar_cnpj", "consultar_api"]
    alvo: str = Field(description="consulta de busca, URL citada no texto, nome da empresa ou do órgão")
    colecao: Literal["eventos", "noticias", "licitacoes", "info_publica", "empresas"]
    motivo: str
    evidencia: str = Field(description="trecho literal do texto que justifica o passo")


class AnaliseNoticia(BaseModel):
    relevante: bool = Field(description="true se é sobre tecnologia, inovação ou ciência com ligação ao Brasil")
    tipo: Literal["investimento", "lancamento", "evento", "edital_programa", "politica_publica", "pesquisa", "premio", "outro"]
    temas: list[TEMAS_IDS]
    territorios: list[str] = Field(description="cidades ou estados citados")
    resumo: str = Field(description="2 a 3 frases próprias, factuais, em português")
    entidades: list[Entidade]
    proximos_passos: list[Passo] = Field(description="até 3 coletas que completariam o que a notícia cita (ex.: página oficial de um evento citado)")


SISTEMA = (
    "Você analisa notícias para o Radar Tech, da Associação de Tecnologia de Ponta Grossa (PR). "
    "Responda só com JSON no esquema pedido, usando apenas o texto fornecido. Toda evidência deve ser um trecho "
    "copiado literalmente do texto. O resumo deve ser seu, factual e sem opinião. "
    "Em proximos_passos, sugira no máximo 3 coletas úteis e concretas (por exemplo, buscar a página oficial de um "
    "evento, edital ou programa citado sem link); se nada for útil, deixe a lista vazia."
)


def _termos_tecnologia() -> list[str]:
    termos = ["tecnologia", "inovacao", "startup", "software", "inteligencia artificial", "ciencia", "hackathon", "programacao"]
    for tema in temas().values():
        termos.extend(tema.get("termos_pt", []))
    return termos


def _territorios_citados(texto: str) -> list[str]:
    nomes = []
    for t in territorios():
        if t.tipo in ("municipio", "regiao") and t.nome in texto:
            nomes.append(t.nome)
    return nomes


def coletar(ctx: Contexto) -> None:
    usar_ia = bool(ctx.parametros.get("usar_ia", True))
    max_ia = int(ctx.parametros.get("max_ia", 8))
    modelo = ctx.parametros.get("modelo") or None
    reanalisar = bool(ctx.parametros.get("reanalisar", False))
    termos = _termos_tecnologia()

    candidatas = []
    for feed in feeds_noticias():
        ctx.checar()
        ctx.log(f"RSS · {feed['nome']}")
        try:
            resposta = ctx.nav.get(feed["url"])
            resposta.raise_for_status()
        except Exception as erro:
            ctx.log(f"  falhou: {erro}")
            ctx.contar("feeds_com_erro")
            continue
        bruto = acervo.salvar_bruto(resposta.content, "xml")
        acervo.registrar_documento(feed["url"], feed["id"], "noticias", bruto)
        entradas = feedparser.parse(resposta.content).entries
        ctx.contar("entradas_rss", len(entradas))
        for entrada in entradas:
            link = entrada.get("link")
            if not link:
                continue
            resumo_feed = limpar_html(entrada.get("summary"))
            texto = f"{entrada.get('title', '')}. {resumo_feed}"
            achados = termos_encontrados(normalizar(texto), termos)
            if feed.get("filtrar_por_termos", True) and not achados:
                continue
            fonte = entrada.get("source", {}).get("title") if entrada.get("source") else None
            candidatas.append(
                {
                    "item_id": "noticia-" + hashlib.sha1(link.encode()).hexdigest()[:16],
                    "status": "candidata",
                    "title": entrada.get("title", "").strip(),
                    "territory_code": None,
                    "data": {
                        "titulo": entrada.get("title", "").strip(),
                        "veiculo": fonte or feed["nome"],
                        "publicado_em": entrada.get("published") or entrada.get("updated"),
                        "url": link,
                        "resumo_feed": resumo_feed[:600],
                        "termos": achados,
                        "territorios_citados": _territorios_citados(texto),
                        "feed": feed["id"],
                    },
                    "sources": [{"url": link, "source_type": "rss", "accessed_at": acervo.agora()[:10]}],
                    "schema_version": "noticias@1",
                    "_texto_completo": feed.get("texto_completo", True),
                }
            )
    ctx.log(f"{len(candidatas)} notícias passaram no filtro de termos.")

    usadas_ia = 0
    for item in candidatas:
        ctx.checar()
        buscar_texto = item.pop("_texto_completo")
        anterior = acervo.ler_item("noticias", item["item_id"])
        if anterior and anterior.get("analise") and not reanalisar:
            item["analise"] = anterior["analise"]
            item["status"] = anterior.get("status", item["status"])
        elif usar_ia and usadas_ia < max_ia:
            usadas_ia += 1
            _analisar(ctx, item, buscar_texto, modelo)
        ctx.contar(acervo.salvar_item("noticias", item))


def _analisar(ctx: Contexto, item: dict, buscar_texto: bool, modelo: str | None) -> None:
    dados = item["data"]
    texto = f"{dados['titulo']}\n\n{dados['resumo_feed']}"
    if buscar_texto:
        try:
            resposta = ctx.nav.get(dados["url"])
            if resposta.status_code == 200 and "html" in resposta.headers.get("content-type", ""):
                bruto = acervo.salvar_bruto(resposta.content, "html")
                acervo.registrar_documento(dados["url"], dados["feed"], "noticias", bruto)
                pagina = extrair_html(resposta.content, str(resposta.url))
                if len(pagina["texto"]) > 200:
                    texto = f"{dados['titulo']}\n\n{pagina['texto']}"
                    dados["imagem"] = pagina["opengraph"].get("image")
        except Exception as erro:
            ctx.log(f"  texto completo indisponível ({erro})")
    texto = texto[:7000]
    texto_norm = normalizar(texto)
    ctx.log(f"IA · {dados['titulo'][:90]}")
    try:
        analise = ia.gerar_json(
            "noticias.analisar",
            SISTEMA,
            f"Veículo: {dados['veiculo']}\nData: {dados['publicado_em']}\nURL: {dados['url']}\n\nTexto:\n{texto}",
            AnaliseNoticia,
            modelo=modelo,
        )
    except ia.ErroIA as erro:
        ctx.log(f"  falha na IA: {erro}")
        ctx.contar("falhas_ia")
        return
    ctx.contar("analisadas_ia")
    entidades = [e.model_dump() for e in analise.entidades if contem_evidencia(texto_norm, e.evidencia)]
    descartadas = len(analise.entidades) - len(entidades)
    item["analise"] = {
        **analise.model_dump(exclude={"entidades", "proximos_passos"}),
        "entidades": entidades,
        "entidades_sem_evidencia": descartadas,
        "modelo": modelo or "padrão",
    }
    item["status"] = "relevante" if analise.relevante else "irrelevante"
    if not analise.relevante:
        return
    for passo in analise.proximos_passos[:3]:
        if not contem_evidencia(texto_norm, passo.evidencia):
            ctx.contar("passos_sem_evidencia")
            continue
        if passo.tipo == "crawlear" and urlsplit(passo.alvo).scheme not in ("http", "https"):
            continue
        novo = acervo.enfileirar_tarefa(
            {
                **passo.model_dump(),
                "gerador": "sugestao_ia",
                "geracao": 1,
                "origem": item["item_id"],
                "origem_titulo": dados["titulo"],
            }
        )
        if novo:
            ctx.contar("novas_passadas_sugeridas")
