"""Fontes e critérios editáveis pela página.

Os padrões vêm de arquivos versionados (exemplos/*.yaml). O que for alterado na página fica em
acervo/config/ajustes.json, fora do repositório: um `git pull` nunca conflita com ajustes locais e
"Restaurar padrão" só apaga o ajuste local.
"""

from __future__ import annotations

import hashlib
import json
import re
from typing import Any

import yaml

from . import acervo
from .config import config
from .texto import normalizar

COLECOES = ("noticias", "eventos", "licitacoes")
_ARQUIVOS_FONTES = {"noticias": ("feeds-noticias.yaml", "feeds"), "eventos": ("fontes-eventos.yaml", "fontes"), "licitacoes": ("fontes-licitacoes.yaml", "fontes")}
CAMPOS_CRITERIO = ("relevante_se", "nao_relevante_se", "termos_extras", "observacoes")


def _yaml(nome: str) -> dict:
    caminho = config().config_dir / nome
    if not caminho.exists():
        return {}
    with open(caminho, encoding="utf-8") as f:
        return yaml.safe_load(f) or {}


def _caminho_local():
    return acervo.raiz() / "config" / "ajustes.json"


def _local() -> dict:
    return acervo.ler_json(_caminho_local(), {}) or {}


def _validar_colecao(colecao: str) -> None:
    if colecao not in COLECOES:
        raise KeyError(colecao)


# ---------- Fontes ----------

def fontes(colecao: str) -> list[dict]:
    _validar_colecao(colecao)
    arquivo, chave = _ARQUIVOS_FONTES[colecao]
    local = _local()
    estados = local.get("estado_fontes", {}).get(colecao, {})
    resultado = []
    for fonte in _yaml(arquivo).get(chave) or []:
        resultado.append({**fonte, "origem": "padrao", "ativo": estados.get(fonte["id"], fonte.get("ativo", True))})
    for fonte in local.get("fontes_adicionadas", {}).get(colecao, []):
        resultado.append({**fonte, "origem": "adicionada", "ativo": estados.get(fonte["id"], fonte.get("ativo", True))})
    return resultado


def fontes_ativas(colecao: str) -> list[dict]:
    return [f for f in fontes(colecao) if f["ativo"]]


def novo_id(colecao: str, base: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", normalizar(base)).strip("-")[:40] or colecao
    return f"{slug}-{hashlib.sha1(base.encode()).hexdigest()[:6]}"


def adicionar_fonte(colecao: str, fonte: dict) -> dict:
    _validar_colecao(colecao)
    with acervo._trava:
        existentes = fontes(colecao)
        chave = fonte.get("url") or fonte.get("codigo")
        if any(f["id"] == fonte["id"] or (chave and chave in (f.get("url"), f.get("codigo"))) for f in existentes):
            raise ValueError("essa fonte já existe")
        local = _local()
        local.setdefault("fontes_adicionadas", {}).setdefault(colecao, []).append({**fonte, "adicionada_em": acervo.agora()})
        acervo.escrever_json(_caminho_local(), local)
    return fonte


def definir_ativo(colecao: str, fonte_id: str, ativo: bool) -> None:
    _validar_colecao(colecao)
    with acervo._trava:
        if not any(f["id"] == fonte_id for f in fontes(colecao)):
            raise KeyError(fonte_id)
        local = _local()
        local.setdefault("estado_fontes", {}).setdefault(colecao, {})[fonte_id] = bool(ativo)
        acervo.escrever_json(_caminho_local(), local)


def remover_fonte(colecao: str, fonte_id: str) -> None:
    """Só fontes adicionadas pela página podem ser removidas; as padrão podem ser desativadas."""
    _validar_colecao(colecao)
    with acervo._trava:
        local = _local()
        adicionadas = local.get("fontes_adicionadas", {}).get(colecao, [])
        restantes = [f for f in adicionadas if f["id"] != fonte_id]
        if len(restantes) == len(adicionadas):
            raise KeyError(fonte_id)
        local["fontes_adicionadas"][colecao] = restantes
        local.get("estado_fontes", {}).get(colecao, {}).pop(fonte_id, None)
        acervo.escrever_json(_caminho_local(), local)


# ---------- Modelo padrão ----------

def definir_modelo_padrao(tag: str) -> None:
    with acervo._trava:
        local = _local()
        local["modelo_padrao"] = tag
        acervo.escrever_json(_caminho_local(), local)


# ---------- Critérios ----------

def _limpar_criterios(dados: dict) -> dict:
    limpo: dict[str, Any] = {}
    for campo in ("relevante_se", "nao_relevante_se", "termos_extras"):
        valores = dados.get(campo) or []
        if isinstance(valores, str):
            valores = valores.splitlines()
        limpo[campo] = [str(v).strip() for v in valores if str(v).strip()][:50]
    limpo["observacoes"] = str(dados.get("observacoes") or "").strip()[:2000]
    return limpo


def criterios_padrao(colecao: str) -> dict:
    _validar_colecao(colecao)
    return _limpar_criterios(_yaml("criterios.yaml").get(colecao) or {})


def criterios(colecao: str) -> dict:
    _validar_colecao(colecao)
    local = _local().get("criterios", {}).get(colecao)
    atuais = _limpar_criterios(local) if local is not None else criterios_padrao(colecao)
    atuais["personalizado"] = local is not None
    atuais["versao"] = hashlib.sha1(json.dumps({k: atuais[k] for k in CAMPOS_CRITERIO}, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:8]
    return atuais


def salvar_criterios(colecao: str, dados: dict) -> dict:
    _validar_colecao(colecao)
    with acervo._trava:
        local = _local()
        local.setdefault("criterios", {})[colecao] = {**_limpar_criterios(dados), "alterado_em": acervo.agora()}
        acervo.escrever_json(_caminho_local(), local)
    return criterios(colecao)


def restaurar_criterios(colecao: str) -> dict:
    _validar_colecao(colecao)
    with acervo._trava:
        local = _local()
        local.get("criterios", {}).pop(colecao, None)
        acervo.escrever_json(_caminho_local(), local)
    return criterios(colecao)


def texto_criterios(c: dict) -> str:
    """Bloco de critérios inserido no prompt da IA."""
    partes = []
    if c.get("relevante_se"):
        partes.append(
            "Considere RELEVANTE se atender a PELO MENOS UM destes critérios (não precisa atender a todos):\n"
            + "\n".join(f"- {x}" for x in c["relevante_se"])
        )
    if c.get("nao_relevante_se"):
        partes.append(
            "Considere NÃO relevante se o assunto principal se encaixar em QUALQUER um destes:\n"
            + "\n".join(f"- {x}" for x in c["nao_relevante_se"])
        )
    if c.get("observacoes"):
        partes.append(f"Observações: {c['observacoes']}")
    return "\n\n".join(partes)
