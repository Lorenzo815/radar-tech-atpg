"""Licitações: PNCP (contratações com propostas abertas), regras de tecnologia e IA só para o ambíguo."""

from __future__ import annotations

import re
from datetime import date, timedelta
from typing import Literal

from pydantic import BaseModel, Field

from .. import acervo, ajustes, ia
from ..config import temas
from ..execucoes import Contexto
from ..texto import contem_evidencia, normalizar, termos_encontrados

CONSULTA = "https://pncp.gov.br/api/consulta/v1/contratacoes/proposta"
DETALHE = "https://pncp.gov.br/api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{seq}/{recurso}"

TERMOS_FORTES = [
    "software", "tecnologia da informacao", "tic", "saas", "software as a service", "licenca de uso",
    "licenciamento de software", "computacao em nuvem", "nuvem", "data center", "servidores de rede", "notebooks",
    "computadores", "desktops", "microcomputadores", "rede de dados", "rede logica", "fibra optica",
    "link de internet", "link dedicado", "conectividade", "firewall", "antivirus", "certificado digital",
    "inteligencia artificial", "chatbot", "desenvolvimento de sistema", "sistema de gestao", "sistema informatizado",
    "plataforma digital", "informatica", "equipamentos de informatica", "switch", "wi-fi", "wifi",
    "banco de dados", "hospedagem de sites", "backup", "telemedicina", "prontuario eletronico",
]
TERMOS_FRACOS = [
    "sistema", "plataforma", "digital", "cameras", "cftv", "monitoramento", "telefonia", "radios", "hospedagem",
    "automacao", "sensores", "drones", "impressoras", "tablets", "licenca", "licencas", "aplicativo", "portal",
]
TEMAS_IDS = Literal["ai", "software", "data", "cloud_infra", "security", "hardware", "startups", "govtech", "academic", "community", "verticals", "careers"]


class AnaliseLicitacao(BaseModel):
    justificativa: str = Field(description="1 a 2 frases: por que é ou não tecnologia, segundo os critérios")
    e_tecnologia: bool = Field(description="true se o objeto atende aos critérios de RELEVANTE")
    tema: TEMAS_IDS | None = Field(default=None, description="tema principal, se for tecnologia")
    resumo: str = Field(default="", description="1 frase própria em linguagem simples: o que será comprado e para quê. Não copie o objeto")
    evidencia: str = Field(description="trecho curto copiado literalmente do objeto que mostra o que está sendo comprado")


SISTEMA_BASE = (
    "Você classifica licitações públicas brasileiras para o Radar Tech. Responda só com JSON no esquema pedido. "
    "Use apenas o texto fornecido; a evidência deve ser um trecho copiado literalmente do objeto. "
    "Escreva primeiro a justificativa, aplicando os critérios abaixo."
)


def _sistema(c: dict) -> str:
    return f"{SISTEMA_BASE}\n\n{ajustes.texto_criterios(c)}"


def _termos_licitacao(extras: list[str] | None = None) -> list[str]:
    termos = list(TERMOS_FORTES) + list(extras or [])
    for tema in temas().values():
        termos.extend(tema.get("termos_licitacao", []))
    return termos


def _classificar_por_regra(texto: str, extras: list[str] | None = None) -> tuple[str, list[str]]:
    # "Sistema de registro de preços" é uma forma de compra, não tecnologia.
    texto_norm = re.sub(r"sistema (de )?registro de precos?", " ", normalizar(texto))
    fortes = termos_encontrados(texto_norm, _termos_licitacao(extras))
    if fortes:
        return "tecnologia", fortes
    fracos = termos_encontrados(texto_norm, TERMOS_FRACOS)
    return ("ambigua", fracos) if fracos else ("fora", [])


def _item(registro: dict) -> dict:
    orgao = registro.get("orgaoEntidade") or {}
    unidade = registro.get("unidadeOrgao") or {}
    encerramento = registro.get("dataEncerramentoProposta")
    aberta = bool(encerramento) and encerramento[:10] >= date.today().isoformat()
    cnpj, ano, seq = orgao.get("cnpj"), registro.get("anoCompra"), registro.get("sequencialCompra")
    return {
        "item_id": f"pncp-{registro['numeroControlePNCP']}",
        "status": "aberta" if aberta else "encerrada",
        "title": (registro.get("objetoCompra") or "").strip()[:200],
        "territory_code": unidade.get("codigoIbge"),
        "data": {
            "numero_controle_pncp": registro.get("numeroControlePNCP"),
            "orgao": orgao.get("razaoSocial"),
            "orgao_cnpj": cnpj,
            "esfera": orgao.get("esferaId"),
            "unidade": unidade.get("nomeUnidade"),
            "municipio": unidade.get("municipioNome"),
            "uf": unidade.get("ufSigla"),
            "modalidade": registro.get("modalidadeNome"),
            "modo_disputa": registro.get("modoDisputaNome"),
            "objeto": (registro.get("objetoCompra") or "").strip(),
            "informacao_complementar": registro.get("informacaoComplementar"),
            "valor_estimado": registro.get("valorTotalEstimado"),
            "abertura_propostas": registro.get("dataAberturaProposta"),
            "encerramento_propostas": encerramento,
            "situacao": registro.get("situacaoCompraNome"),
            "processo": registro.get("processo"),
            "srp": registro.get("srp"),
            "link_sistema_origem": registro.get("linkSistemaOrigem"),
        },
        "sources": [
            {
                "url": f"https://pncp.gov.br/app/editais/{cnpj}/{ano}/{seq}",
                "source_type": "pncp",
                "accessed_at": acervo.agora()[:10],
            }
        ],
        "schema_version": "licitacoes@1",
    }


def coletar(ctx: Contexto) -> None:
    usar_ia = bool(ctx.parametros.get("usar_ia", True))
    max_ia = int(ctx.parametros.get("max_ia", 10))
    max_paginas = int(ctx.parametros.get("max_paginas", 5))
    detalhar = bool(ctx.parametros.get("detalhar", True))
    modelo = ctx.parametros.get("modelo") or None
    reanalisar = bool(ctx.parametros.get("reanalisar", False))
    data_final = (date.today() + timedelta(days=60)).strftime("%Y%m%d")
    criterios = ajustes.criterios("licitacoes")
    extras = criterios["termos_extras"]
    sistema = _sistema(criterios)
    fontes = ajustes.fontes_ativas("licitacoes")
    if not fontes:
        ctx.log("Nenhuma fonte ativa. Ative municípios ou UFs na aba Fontes e critérios.")
        return
    ctx.log(f"{len(fontes)} fonte(s) ativa(s) · critérios versão {criterios['versao']}{' (personalizados)' if criterios['personalizado'] else ''}")

    registros: list[dict] = []
    vistos: set[str] = set()
    ctx.etapa("Consulta ao PNCP (fontes)", len(fontes))
    for fonte in fontes:
        ctx.processando(fonte["nome"])
        filtro = {"codigoMunicipioIbge": fonte["codigo"]} if fonte.get("tipo") == "municipio" else {"uf": fonte["codigo"]}
        for pagina in range(1, max_paginas + 1):
            ctx.checar()
            ctx.log(f"PNCP · {fonte['nome']} · página {pagina}")
            try:
                resposta = ctx.nav.get(
                    CONSULTA,
                    robots=False,
                    params={"dataFinal": data_final, **filtro, "pagina": pagina, "tamanhoPagina": 50},
                )
                if resposta.status_code == 204:
                    break
                resposta.raise_for_status()
            except Exception as erro:
                ctx.log(f"  falhou: {erro}")
                ctx.contar("fontes_com_erro")
                break
            dados = resposta.json()
            bruto = acervo.salvar_bruto(resposta.content, "json")
            acervo.registrar_documento(str(resposta.url), fonte["id"], "licitacoes", bruto, http_status=resposta.status_code)
            for registro in dados.get("data", []):
                if registro.get("numeroControlePNCP") not in vistos:
                    vistos.add(registro.get("numeroControlePNCP"))
                    registro["_fonte"] = fonte["id"]
                    registros.append(registro)
            if pagina >= int(dados.get("totalPaginas") or 1):
                break
        ctx.avancar()
    ctx.log(f"{len(registros)} contratações com propostas abertas encontradas.")
    # A IA vai primeiro para o que as regras não decidem (ambíguas), depois resume as de tecnologia.
    ordem = {"ambigua": 0, "tecnologia": 1, "fora": 2}
    registros.sort(key=lambda r: ordem[_classificar_por_regra(f"{r.get('objetoCompra') or ''} {r.get('informacaoComplementar') or ''}", extras)[0]])

    def _precisa_ia(registro: dict) -> bool:
        regra = _classificar_por_regra(f"{registro.get('objetoCompra') or ''} {registro.get('informacaoComplementar') or ''}", extras)[0]
        anterior = acervo.ler_item("licitacoes", f"pncp-{registro['numeroControlePNCP']}") or {}
        return regra != "fora" and (reanalisar or anterior.get("classificacao", {}).get("metodo") != "ia")

    planejadas = min(max_ia, sum(1 for r in registros if _precisa_ia(r))) if usar_ia else 0
    if planejadas:
        ctx.etapa("Análise por IA", planejadas)
        ctx.log(f"{planejadas} contratação(ões) irão para a IA.")
    else:
        ctx.etapa("Classificação por regras", len(registros))

    usadas_ia = 0
    for registro in registros:
        ctx.checar()
        item = _item(registro)
        texto = f"{item['data']['objeto']} {item['data'].get('informacao_complementar') or ''}"
        resultado, termos = _classificar_por_regra(texto, extras)
        classificacao = {"resultado": resultado, "metodo": "regra", "termos": termos}

        anterior = acervo.ler_item("licitacoes", item["item_id"])
        ja_analisada = anterior and anterior.get("classificacao", {}).get("metodo") == "ia"
        if ja_analisada and not reanalisar:
            classificacao = anterior["classificacao"]
        elif usar_ia and resultado in ("tecnologia", "ambigua") and usadas_ia < max_ia:
            usadas_ia += 1
            ctx.processando(item["title"][:140])
            ctx.log(f"IA {usadas_ia}/{planejadas} · {item['title'][:80]}…")
            try:
                analise = ia.gerar_json(
                    "licitacoes.classificar",
                    sistema,
                    f"Objeto da licitação:\n{texto.strip()}\n\nÓrgão: {item['data']['orgao']}\nModalidade: {item['data']['modalidade']}",
                    AnaliseLicitacao,
                    modelo=modelo,
                    referencia=item["item_id"],
                    log=ctx.log,
                )
                verificada = contem_evidencia(normalizar(texto), analise.evidencia)
                classificacao = {
                    "resultado": "tecnologia" if analise.e_tecnologia else "fora",
                    "metodo": "ia",
                    "resultado_regra": resultado,
                    "termos": termos,
                    "justificativa": analise.justificativa,
                    "tema": analise.tema if analise.e_tecnologia else None,
                    "resumo": analise.resumo,
                    "evidencia": analise.evidencia,
                    "evidencia_verificada": verificada,
                    "criterios_versao": criterios["versao"],
                    "modelo": modelo or ia.modelo_padrao(),
                }
                # Para marcar como tecnologia, a IA precisa citar o trecho; descartar não exige evidência.
                if analise.e_tecnologia and not verificada:
                    classificacao["resultado"] = resultado
                    classificacao["revisar"] = "evidência da IA não encontrada no objeto"
                ctx.log(f"  {classificacao['resultado']} · {analise.justificativa[:140]}")
                ctx.contar("analisadas_ia")
            except ia.ErroIA as erro:
                ctx.log(f"  falha na IA: {erro}")
                ctx.contar("falhas_ia")
            ctx.avancar()
        elif not planejadas:
            ctx.avancar()
        item["classificacao"] = classificacao
        item["fonte"] = registro.get("_fonte")

        if detalhar and classificacao["resultado"] == "tecnologia":
            item["anexos"] = anterior.get("anexos") if anterior and anterior.get("anexos") else _detalhar(ctx, registro)

        estado = acervo.salvar_item("licitacoes", item)
        ctx.contar(estado)
        ctx.contar(f"classificacao_{classificacao['resultado']}")
    ctx.log(
        "Tecnologia: {t} · ambíguas: {a} · fora: {f}".format(
            t=ctx.execucao.resumo.get("classificacao_tecnologia", 0),
            a=ctx.execucao.resumo.get("classificacao_ambigua", 0),
            f=ctx.execucao.resumo.get("classificacao_fora", 0),
        )
    )


def _detalhar(ctx: Contexto, registro: dict) -> list[dict]:
    """Gatilho licitacao-tecnologia-detalhar (doc 12): busca a lista de arquivos do edital no PNCP."""
    cnpj = (registro.get("orgaoEntidade") or {}).get("cnpj")
    url = DETALHE.format(cnpj=cnpj, ano=registro.get("anoCompra"), seq=registro.get("sequencialCompra"), recurso="arquivos")
    try:
        resposta = ctx.nav.get(url, robots=False)
        resposta.raise_for_status()
        ctx.contar("passadas_detalhe")
        return [
            {"titulo": a.get("titulo"), "tipo": a.get("tipoDocumentoNome"), "url": a.get("url"), "publicado_em": a.get("dataPublicacaoPncp")}
            for a in resposta.json()
        ]
    except Exception as erro:
        ctx.log(f"  sem anexos ({erro})")
        return []
