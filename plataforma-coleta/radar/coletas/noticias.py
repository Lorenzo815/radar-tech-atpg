"""Notícias: RSS curados → filtro por termos (N0) → IA classifica, resume, cita entidades e sugere novas passadas."""

from __future__ import annotations

import hashlib
import re
import time
from typing import Literal
from urllib.parse import urlsplit

import feedparser
from pydantic import BaseModel, Field, model_validator

from .. import acervo, ajustes, ia
from ..config import temas, territorios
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
    justificativa: str = Field(description="1 a 2 frases: por que a notícia é ou não relevante, aplicando os critérios")
    relevante: bool = Field(description="true SOMENTE se atende aos critérios de RELEVANTE e a nenhum de NÃO relevante")
    evidencia_tecnologia: str | None = Field(default=None, description="se relevante: trecho curto copiado literalmente do texto que mostra o assunto de tecnologia; senão null")
    tipo: Literal["outro", "investimento", "lancamento", "evento", "edital_programa", "politica_publica", "pesquisa", "premio"] = "outro"
    temas: list[TEMAS_IDS] = Field(default_factory=list, max_length=3, description="até 3 temas diferentes; vazio se não relevante")
    territorios: list[str] = Field(default_factory=list, max_length=5, description="até 5 cidades ou estados citados")
    resumo: str = Field(default="", description="2 a 3 frases próprias, factuais, em português")
    entidades: list[Entidade] = Field(default_factory=list, max_length=6, description="até 6; vazio se não relevante")
    proximos_passos: list[Passo] = Field(default_factory=list, max_length=3, description="até 3 coletas que completariam o que a notícia cita; vazio se não relevante")

    @model_validator(mode="before")
    @classmethod
    def _limitar_listas(cls, valores: object) -> object:
        """Se a gramática do Ollama não impuser maxItems, remove repetições e corta em vez de falhar."""
        if isinstance(valores, dict):
            limites = {"temas": 3, "territorios": 5, "entidades": 6, "proximos_passos": 3}
            for campo, limite in limites.items():
                lista = valores.get(campo)
                if isinstance(lista, list):
                    unicos = []
                    for valor in lista:
                        if valor not in unicos:
                            unicos.append(valor)
                    valores[campo] = unicos[:limite]
        return valores


SISTEMA_BASE = (
    "Você analisa notícias para o Radar Tech, da Associação de Tecnologia de Ponta Grossa (PR). "
    "Responda só com JSON no esquema pedido, usando apenas o texto fornecido, sem repetir itens. "
    "Escreva primeiro a justificativa, aplicando os critérios abaixo; depois decida relevante. "
    "Se relevante = false: temas, entidades e proximos_passos vazios e resumo de 1 frase. "
    "tipo = evento só se a notícia anuncia um evento específico. Toda evidência deve ser um trecho copiado literalmente "
    "do texto. O resumo deve ser seu, factual, sem opinião e SEMPRE em português, mesmo que a notícia esteja em inglês. Em proximos_passos, sugira no máximo 3 coletas úteis e "
    "concretas (por exemplo, buscar a página oficial de um evento, edital ou programa citado sem link)."
)


def _sistema(c: dict) -> str:
    return f"{SISTEMA_BASE}\n\n{ajustes.texto_criterios(c)}"

# Termos genéricos demais ficam fora (ex.: "redes" casa com "redes sociais"; "ciência" com "tomar ciência").
TERMOS_BASE = ["tecnologia", "inovacao", "startup", "software", "inteligencia artificial", "hackathon", "programacao", "pesquisa cientifica"]


ABRANGENCIAS = ("local", "parana", "brasil", "mundo")
BONUS_ABRANGENCIA = {"local": 6, "parana": 4, "brasil": 2, "mundo": 0}


def _termos_tecnologia(extras: list[str] | None = None, ingles: bool = False) -> list[str]:
    termos = list(TERMOS_BASE) + list(extras or [])
    for tema in temas().values():
        termos.extend(tema.get("termos_pt", []))
        if ingles:
            termos.extend(tema.get("termos_en", []))
    if ingles:
        termos += ["technology", "startup", "software", "artificial intelligence", "AI", "cybersecurity", "chip", "robotics"]
    return termos


def _territorios_citados(texto: str) -> list[str]:
    nomes = []
    for t in territorios():
        if t.tipo in ("municipio", "regiao") and t.nome in texto:
            nomes.append(t.nome)
    return nomes


def _frase_com_termo(texto: str, termos: list[str]) -> str | None:
    """Primeira frase do texto que contém um dos termos do filtro (é literal por construção)."""
    alvos = [normalizar(t) for t in termos if normalizar(t)]
    for frase in re.split(r"(?<=[.!?])\s+|\n+", texto):
        if any(re.search(rf"(?<![a-z0-9]){re.escape(a)}(?![a-z0-9])", normalizar(frase)) for a in alvos):
            return frase.strip()[:300]
    return None


def _pontuacao(item: dict) -> int:
    """Ordena o que vai para a IA: mais termos distintos e menção a territórios prioritários primeiro."""
    prioridade = {t.nome: t.prioridade for t in territorios()}
    dados = item["data"]
    return (2 * len(set(dados["termos"])) + max((prioridade.get(n, 1) for n in dados["territorios_citados"]), default=0)
            + BONUS_ABRANGENCIA.get(dados.get("abrangencia"), 0))


def coletar(ctx: Contexto) -> None:
    usar_ia = bool(ctx.parametros.get("usar_ia", True))
    max_ia = int(ctx.parametros.get("max_ia", 8))
    modelo = ctx.parametros.get("modelo") or None
    reanalisar = bool(ctx.parametros.get("reanalisar", False))
    criterios = ajustes.criterios("noticias")
    sistema = _sistema(criterios)
    termos = _termos_tecnologia(criterios["termos_extras"])
    termos_en = _termos_tecnologia(criterios["termos_extras"], ingles=True)
    abrangencias = ctx.parametros.get("abrangencias") or list(ABRANGENCIAS)
    feeds = [f for f in ajustes.fontes_ativas("noticias") if f.get("abrangencia", "local") in abrangencias]
    if not feeds:
        ctx.log(f"Nenhum feed ativo nas abrangências escolhidas ({', '.join(abrangencias)}). Ative feeds na aba Fontes e critérios.")
        return
    ctx.log(f"{len(feeds)} feed(s) ativo(s) · critérios versão {criterios['versao']}{' (personalizados)' if criterios['personalizado'] else ''}")

    candidatas = []
    ctx.etapa("Leitura dos feeds RSS", len(feeds))
    for feed in feeds:
        ctx.checar()
        ctx.processando(feed["nome"])
        ctx.avancar()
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
        entradas = feedparser.parse(resposta.content).entries[: int(feed.get("max_entradas") or 30)]
        ctx.contar("entradas_rss", len(entradas))
        for entrada in entradas:
            link = entrada.get("link")
            if not link:
                continue
            resumo_feed = limpar_html(entrada.get("summary"))
            texto = f"{entrada.get('title', '')}. {resumo_feed}"
            achados = termos_encontrados(normalizar(texto), termos_en if feed.get("idioma") == "en" else termos)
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
                        "abrangencia": feed.get("abrangencia", "local"),
                        "idioma": feed.get("idioma", "pt"),
                    },
                    "sources": [{"url": link, "source_type": "rss", "accessed_at": acervo.agora()[:10]}],
                    "schema_version": "noticias@1",
                    "_texto_completo": feed.get("texto_completo", True),
                }
            )
    ctx.log(f"{len(candidatas)} notícias passaram no filtro de termos.")
    candidatas.sort(key=_pontuacao, reverse=True)

    def _ja_analisada(item: dict) -> dict | None:
        anterior = acervo.ler_item("noticias", item["item_id"])
        return anterior if anterior and anterior.get("analise") and not reanalisar else None

    planejadas = min(max_ia, sum(1 for i in candidatas if not _ja_analisada(i))) if usar_ia else 0
    ctx.etapa("Análise por IA" if planejadas else "Gravação no acervo", planejadas or len(candidatas))
    if planejadas:
        ctx.log(f"{planejadas} notícia(s) irão para a IA (as de maior pontuação no filtro).")

    usadas_ia = 0
    for item in candidatas:
        ctx.checar()
        buscar_texto = item.pop("_texto_completo")
        anterior = _ja_analisada(item)
        if anterior:
            item["analise"] = anterior["analise"]
            item["status"] = anterior.get("status", item["status"])
        elif usar_ia and usadas_ia < max_ia:
            usadas_ia += 1
            ctx.processando(item["data"]["titulo"][:140])
            ctx.log(f"IA {usadas_ia}/{planejadas} · pontuação {_pontuacao(item)} · {item['data']['titulo'][:90]}")
            _analisar(ctx, item, buscar_texto, modelo, sistema, criterios)
            ctx.avancar()
        if not planejadas:
            ctx.avancar()
        item["data"]["pontuacao_filtro"] = _pontuacao(item)
        ctx.contar(acervo.salvar_item("noticias", item))


def _analisar(ctx: Contexto, item: dict, buscar_texto: bool, modelo: str | None, sistema: str, criterios: dict) -> None:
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
                    dados["texto_completo_obtido"] = True
                    dados["imagem"] = pagina["opengraph"].get("image")
                    dados["descricao_og"] = pagina["opengraph"].get("description")
        except Exception as erro:
            ctx.log(f"  texto completo indisponível ({erro})")
    texto = texto[:6000]
    texto_norm = normalizar(texto)
    dados["caracteres_enviados_ia"] = len(texto)
    inicio = time.monotonic()
    try:
        analise = ia.gerar_json(
            "noticias.analisar",
            sistema,
            f"Veículo: {dados['veiculo']}\nData: {dados['publicado_em']}\nURL: {dados['url']}\n\nTexto:\n{texto}",
            AnaliseNoticia,
            modelo=modelo,
            referencia=item["item_id"],
            log=ctx.log,
        )
    except ia.ErroIA as erro:
        ctx.log(f"  falha na IA ({time.monotonic() - inicio:.0f}s): {erro}")
        ctx.contar("falhas_ia")
        return
    ctx.contar("analisadas_ia")
    entidades = [e.model_dump() for e in analise.entidades if contem_evidencia(texto_norm, e.evidencia)]
    descartadas = len(analise.entidades) - len(entidades)
    item["analise"] = {
        **analise.model_dump(exclude={"entidades", "proximos_passos"}),
        "entidades": entidades,
        "entidades_sem_evidencia": descartadas,
        "evidencia_tecnologia_verificada": contem_evidencia(texto_norm, analise.evidencia_tecnologia),
        "criterios_versao": criterios["versao"],
        "modelo": modelo or ia.modelo_padrao(),
        "duracao_s": round(time.monotonic() - inicio, 1),
    }
    if not analise.relevante:
        item["status"] = "irrelevante"
    elif contem_evidencia(texto_norm, analise.evidencia_tecnologia):
        item["status"] = "relevante"
        item["analise"]["evidencia_tecnologia_origem"] = "ia"
    elif frase := _frase_com_termo(texto, dados.get("termos") or []):
        # Modelos pequenos às vezes não citam o trecho: usa a frase do texto que contém o termo do filtro.
        item["status"] = "relevante"
        item["analise"]["evidencia_tecnologia"] = frase
        item["analise"]["evidencia_tecnologia_verificada"] = True
        item["analise"]["evidencia_tecnologia_origem"] = "regra (frase com termo do filtro; a IA não citou trecho)"
    else:
        # Sem trecho que comprove o assunto de tecnologia, não publica: vai para revisão.
        item["status"] = "revisar"
        item["analise"]["motivo_revisao"] = "IA marcou como relevante sem citar trecho de tecnologia encontrado no texto"
    ctx.log(f"  {item['status']} · {analise.tipo} · {time.monotonic() - inicio:.0f}s · {analise.justificativa[:160]}")
    if item["status"] != "relevante":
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
                "origem_colecao": "noticias",
                "origem_titulo": dados["titulo"],
                "origem_url": dados["url"],
            }
        )
        if novo:
            ctx.contar("novas_passadas_sugeridas")
