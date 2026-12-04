from __future__ import annotations

import json
import re
import unicodedata
from typing import Any

import trafilatura
from lxml import html as lhtml


def normalizar(texto: str | None) -> str:
    if not texto:
        return ""
    texto = unicodedata.normalize("NFKD", texto)
    texto = "".join(c for c in texto if not unicodedata.combining(c))
    texto = texto.replace("\u201c", '"').replace("\u201d", '"').replace("\u2019", "'").replace("\u2013", "-")
    return re.sub(r"\s+", " ", texto).strip().lower()


def contem_evidencia(texto_normalizado: str, evidencia: str | None) -> bool:
    """A principal defesa contra alucinação: o trecho citado precisa existir no documento."""
    trecho = normalizar(evidencia).strip(" .,;:\"'")
    return len(trecho) >= 3 and trecho in texto_normalizado


def termos_encontrados(texto_normalizado: str, termos: list[str]) -> list[str]:
    achados = []
    vistos = set()
    for termo in termos:
        alvo = normalizar(termo)
        if not alvo or alvo in vistos:
            continue
        vistos.add(alvo)
        if re.search(rf"(?<![a-z0-9]){re.escape(alvo)}(?![a-z0-9])", texto_normalizado):
            achados.append(termo)
    return achados


def _itens_jsonld(valor: Any) -> list[dict]:
    if isinstance(valor, list):
        return [i for v in valor for i in _itens_jsonld(v)]
    if isinstance(valor, dict):
        if "@graph" in valor:
            return _itens_jsonld(valor["@graph"])
        return [valor]
    return []


def extrair_html(conteudo: bytes | str, url: str) -> dict:
    """N0: título, Open Graph, JSON-LD e texto principal, sem IA."""
    texto_html = conteudo.decode("utf-8", errors="replace") if isinstance(conteudo, bytes) else conteudo
    resultado: dict[str, Any] = {"titulo": None, "opengraph": {}, "jsonld": [], "texto": "", "links": []}
    try:
        doc = lhtml.fromstring(texto_html)
    except Exception:
        return resultado
    titulo = doc.findtext(".//title")
    resultado["titulo"] = titulo.strip() if titulo else None
    for meta in doc.xpath("//meta[@property or @name]"):
        chave = meta.get("property") or meta.get("name") or ""
        if chave.startswith("og:") and meta.get("content"):
            resultado["opengraph"][chave[3:]] = meta.get("content")
    for script in doc.xpath('//script[@type="application/ld+json"]'):
        try:
            resultado["jsonld"].extend(_itens_jsonld(json.loads(script.text_content(), strict=False)))
        except (json.JSONDecodeError, TypeError):
            continue
    doc.make_links_absolute(url, resolve_base_href=True)
    resultado["links"] = sorted({a.get("href") for a in doc.xpath("//a[@href]") if a.get("href", "").startswith("http")})
    texto = trafilatura.extract(texto_html, url=url, include_comments=False, include_tables=True, favor_recall=True)
    if not texto:
        texto = re.sub(r"\s+", " ", doc.text_content())
    resultado["texto"] = texto.strip()
    return resultado


def tipo_jsonld(item: dict) -> list[str]:
    tipo = item.get("@type", [])
    return [tipo] if isinstance(tipo, str) else [t for t in tipo if isinstance(t, str)]


def limpar_html(texto: str | None) -> str:
    if not texto:
        return ""
    try:
        return re.sub(r"\s+", " ", lhtml.fromstring(f"<div>{texto}</div>").text_content()).strip()
    except Exception:
        return re.sub(r"<[^>]+>", " ", texto).strip()
