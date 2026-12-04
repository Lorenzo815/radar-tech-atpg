from __future__ import annotations

import mimetypes
import os
import re
import shutil
import subprocess
import sys
import threading
from functools import lru_cache
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

import feedparser
import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import acervo, ajustes, busca, hardware, ia
from .coletas import COLETAS
from .config import ARQUIVO_ENV, RAIZ, config, recarregar_env
from .execucoes import Gerenciador
from .rede import AcessoBloqueado
from .texto import extrair_html

ESTATICOS = Path(__file__).parent / "static"
# Tipos fixos: o Python lê as tabelas do sistema (registro do Windows, /etc/mime.types), que podem estar erradas,
# e o navegador recusa CSS ou módulo JS com tipo errado (a página fica sem estilo e sem funcionar).
for _tipo, _extensao in [("text/css", ".css"), ("text/javascript", ".js"), ("image/png", ".png"), ("image/svg+xml", ".svg")]:
    mimetypes.add_type(_tipo, _extensao)
UFS = {"AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"}

class _Estaticos(StaticFiles):
    """Sem cache agressivo: depois de um git pull, o navegador pega o JS/CSS novos (revalida por ETag)."""

    def file_response(self, *args, **kwargs):
        resposta = super().file_response(*args, **kwargs)
        resposta.headers["Cache-Control"] = "no-cache"
        return resposta


app = FastAPI(title="Radar Tech · Coleta v1")
app.mount("/static", _Estaticos(directory=ESTATICOS), name="static")
gerenciador = Gerenciador(COLETAS)


class PedidoExecucao(BaseModel):
    coleta: str
    parametros: dict[str, Any] = {}


class NovaFonte(BaseModel):
    nome: str = ""
    url: str = ""
    tipo: str = ""
    codigo: str = ""
    filtrar_por_termos: bool = True
    abrangencia: str = "local"
    idioma: str = "pt"


class EstadoFonte(BaseModel):
    ativo: bool


class PedidoModelo(BaseModel):
    tag: str


class Criterios(BaseModel):
    relevante_se: list[str] = []
    nao_relevante_se: list[str] = []
    termos_extras: list[str] = []
    observacoes: str = ""


@app.get("/")
def pagina() -> FileResponse:
    return FileResponse(ESTATICOS / "index.html", headers={"Cache-Control": "no-cache"})


@app.get("/api/status")
def status() -> dict:
    recarregar_env()
    cfg = config()
    return {
        "ollama": ia.status_ollama(),
        "modelo_padrao": ia.modelo_padrao(),
        "brave": {"configurada": bool(cfg.brave_key), "uso_mes": busca.uso_do_mes(), "limite_mes": busca.limite_do_mes()},
        "acervo": str(cfg.acervo),
        "arquivo_env": str(ARQUIVO_ENV),
        "itens": {c: acervo.contar_itens(c) for c in COLETAS},
        "fontes_ativas": {c: len(ajustes.fontes_ativas(c)) for c in ajustes.COLECOES},
        "execucao_ativa": next((e.id for e in gerenciador.execucoes.values() if e.status == "rodando"), None),
        "tarefas_pendentes": sum(1 for t in acervo.ler_jsonl("tarefas/fila.jsonl") if t.get("status") == "pendente"),
    }


@app.post("/api/abrir/{alvo}")
def abrir(alvo: str, request: Request) -> dict:
    """Abre o .env (para colar a chave da Brave) ou a pasta do acervo no programa padrão do sistema."""
    # Cabeçalho próprio: outro site aberto no navegador não consegue enviar (o navegador exige CORS).
    if request.headers.get("x-radar") != "1":
        raise HTTPException(403)
    if alvo == "env":
        caminho = ARQUIVO_ENV
        if not caminho.exists():
            shutil.copyfile(RAIZ / "exemplo.env", caminho)
    elif alvo == "acervo":
        caminho = config().acervo
        caminho.mkdir(parents=True, exist_ok=True)
    else:
        raise HTTPException(404)
    try:
        if os.name == "nt":
            if alvo == "env":
                subprocess.Popen(["notepad.exe", str(caminho)])
            else:
                os.startfile(caminho)
        elif sys.platform == "darwin":
            subprocess.Popen(["open", "-t", str(caminho)] if alvo == "env" else ["open", str(caminho)])
        else:
            subprocess.Popen(["xdg-open", str(caminho)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except OSError as erro:
        raise HTTPException(501, f"não consegui abrir {caminho}: {erro}")
    return {"caminho": str(caminho)}


# ---------- Execuções ----------

@app.post("/api/execucoes")
def iniciar(pedido: PedidoExecucao) -> dict:
    try:
        return gerenciador.iniciar(pedido.coleta, pedido.parametros).publico()
    except KeyError:
        raise HTTPException(404, f"coleta desconhecida: {pedido.coleta}")


@app.get("/api/execucoes")
def listar() -> list[dict]:
    return gerenciador.listar()


@app.get("/api/execucoes/{execucao_id}")
def detalhe(execucao_id: str, desde: int = 0) -> dict:
    execucao = gerenciador.execucoes.get(execucao_id)
    if not execucao:
        raise HTTPException(404)
    return execucao.publico(desde)


@app.post("/api/execucoes/{execucao_id}/cancelar")
def cancelar(execucao_id: str) -> dict:
    execucao = gerenciador.execucoes.get(execucao_id)
    if not execucao:
        raise HTTPException(404)
    execucao.cancelar = True
    return {"ok": True}


# ---------- Itens ----------

def _validar_colecao(colecao: str) -> None:
    if colecao not in COLETAS:
        raise HTTPException(404, f"coleção desconhecida: {colecao}")


@app.get("/api/itens/{colecao}")
def itens(colecao: str, limite: int = 300) -> list[dict]:
    _validar_colecao(colecao)
    return acervo.listar_itens(colecao)[:limite]


@app.get("/api/itens/{colecao}/item")
def item_unico(colecao: str, item_id: str) -> dict:
    _validar_colecao(colecao)
    item = acervo.ler_item(colecao, item_id)
    if not item:
        raise HTTPException(404, "item não encontrado")
    return item


@app.get("/api/itens/{colecao}/detalhes")
def detalhes_item(colecao: str, item_id: str) -> dict:
    # item_id vai na query: IDs do PNCP contêm "/" (ex.: …-000404/2026).
    """Tudo o que existe sobre o item além do próprio arquivo: mudanças, chamadas de IA e passadas geradas."""
    _validar_colecao(colecao)
    item = acervo.ler_item(colecao, item_id)
    if not item:
        raise HTTPException(404)
    raiz = acervo.raiz()
    referencias = {item_id} | {f.get("url") for f in item.get("sources", []) if f.get("url")}

    historico = []
    pasta = raiz / "historico" / colecao
    for arquivo in sorted(pasta.glob("*.jsonl")) if pasta.exists() else []:
        historico += [h for h in acervo.ler_jsonl(f"historico/{colecao}/{arquivo.name}") if h.get("item_id") == item_id]

    chamadas = []
    pasta = raiz / "execucoes-ia"
    for arquivo in sorted(pasta.glob("*.jsonl"))[-90:] if pasta.exists() else []:
        chamadas += [c for c in acervo.ler_jsonl(f"execucoes-ia/{arquivo.name}") if c.get("ref") in referencias]

    tarefas = [t for t in acervo.ler_jsonl("tarefas/fila.jsonl") if t.get("origem") in referencias]
    return {"historico": historico, "chamadas_ia": chamadas, "tarefas_geradas": tarefas}


# ---------- Novas passadas ----------

@app.get("/api/tarefas")
def tarefas() -> list[dict]:
    lista = list(reversed(acervo.ler_jsonl("tarefas/fila.jsonl")))[:500]
    cache: dict[tuple[str, str], dict | None] = {}
    for tarefa in lista:
        colecao, origem = tarefa.get("origem_colecao"), tarefa.get("origem")
        # Tarefas antigas não guardavam a coleção de origem; procura o item em todas.
        candidatas = [colecao] if colecao in COLETAS else list(COLETAS) if not colecao else []
        if candidatas and origem and "://" not in origem:
            chave = (colecao, origem)
            if chave not in cache:
                item, colecao = next(((i, c) for c in candidatas if (i := acervo.ler_item(c, origem))), (None, colecao))
                cache[chave] = item and {
                    "item_id": item["item_id"],
                    "colecao": colecao,
                    "titulo": item.get("title"),
                    "status": item.get("status"),
                    "url": (item.get("data") or {}).get("url") or next((f.get("url") for f in item.get("sources", [])), None),
                }
            tarefa["origem_item"] = cache[chave]
    return lista


@app.post("/api/tarefas/{chave}/{acao}")
def alterar_tarefa(chave: str, acao: str) -> dict:
    novo_status = {"descartar": "descartada", "restaurar": "pendente"}.get(acao)
    if not novo_status:
        raise HTTPException(400, "ação deve ser descartar ou restaurar")
    if not acervo.mudar_status_tarefa(chave, novo_status):
        raise HTTPException(404)
    return {"ok": True, "status": novo_status}


# ---------- Fontes ----------

def _colecao_config(colecao: str) -> None:
    if colecao not in ajustes.COLECOES:
        raise HTTPException(404, f"coleção sem fontes configuráveis: {colecao}")


@app.get("/api/fontes/{colecao}")
def listar_fontes(colecao: str) -> list[dict]:
    _colecao_config(colecao)
    return ajustes.fontes(colecao)


def _abrangencia(valor: str) -> str:
    return valor if valor in ("local", "parana", "brasil", "online", "mundo") else "local"


def _url_publica(url: str) -> str:
    url = url.strip()
    if urlsplit(url).scheme not in ("http", "https") or not urlsplit(url).netloc:
        raise HTTPException(400, "informe uma URL começando com http:// ou https://")
    return url


@app.post("/api/fontes/{colecao}")
def adicionar_fonte(colecao: str, pedido: NovaFonte) -> dict:
    """Valida a fonte de verdade (baixa o feed, a página ou consulta o IBGE) antes de salvar."""
    _colecao_config(colecao)
    nav = gerenciador.nav
    try:
        if colecao == "noticias":
            url = _url_publica(pedido.url)
            resposta = nav.get(url)
            resposta.raise_for_status()
            feed = feedparser.parse(resposta.content)
            if not feed.entries:
                raise HTTPException(400, "o endereço respondeu, mas não parece um feed RSS/Atom com notícias")
            nome = pedido.nome.strip() or feed.feed.get("title") or urlsplit(url).netloc
            fonte = {"id": ajustes.novo_id(colecao, url), "nome": nome, "url": url, "abrangencia": _abrangencia(pedido.abrangencia),
                     "idioma": "en" if pedido.idioma == "en" else "pt",
                     "filtrar_por_termos": pedido.filtrar_por_termos, "texto_completo": True,
                     "validacao": f"{len(feed.entries)} entradas no feed"}
        elif colecao == "eventos":
            url = _url_publica(pedido.url)
            resposta = nav.get(url)
            if resposta.status_code >= 400 or "html" not in resposta.headers.get("content-type", ""):
                raise HTTPException(400, f"a página não respondeu com HTML (HTTP {resposta.status_code})")
            pagina = extrair_html(resposta.content, str(resposta.url))
            nome = pedido.nome.strip() or pagina["titulo"] or urlsplit(url).netloc
            eventos_jsonld = sum(1 for i in pagina["jsonld"] if "Event" in str(i.get("@type", "")))
            fonte = {"id": ajustes.novo_id(colecao, url), "nome": nome[:120], "url": url, "abrangencia": _abrangencia(pedido.abrangencia),
                     "validacao": f"página acessível; {eventos_jsonld} evento(s) em JSON-LD"}
        else:
            codigo = pedido.codigo.strip().upper()
            if pedido.tipo == "uf":
                if codigo not in UFS:
                    raise HTTPException(400, "UF inválida (use a sigla, ex.: PR)")
                nome = pedido.nome.strip() or f"{codigo} (todo o estado)"
            else:
                if not re.fullmatch(r"\d{7}", codigo):
                    raise HTTPException(400, "código IBGE do município deve ter 7 dígitos")
                resposta = nav.get(f"https://servicodados.ibge.gov.br/api/v1/localidades/municipios/{codigo}", robots=False)
                dados = resposta.json() if resposta.status_code == 200 and resposta.content.strip() else None
                if not dados or not isinstance(dados, dict) or not dados.get("nome"):
                    raise HTTPException(400, "código IBGE não encontrado")
                uf = (((dados.get("microrregiao") or {}).get("mesorregiao") or {}).get("UF") or {}).get("sigla", "")
                nome = pedido.nome.strip() or f"{dados['nome']}{f' ({uf})' if uf else ''}"
            fonte = {"id": f"pncp-{codigo.lower()}", "nome": nome, "tipo": "uf" if pedido.tipo == "uf" else "municipio",
                     "codigo": codigo, "validacao": "conferido no IBGE" if pedido.tipo != "uf" else "sigla válida"}
    except AcessoBloqueado as erro:
        raise HTTPException(400, f"acesso não permitido: {erro}")
    except HTTPException:
        raise
    except Exception as erro:
        raise HTTPException(400, f"não foi possível validar a fonte: {erro}")
    try:
        return ajustes.adicionar_fonte(colecao, fonte)
    except ValueError as erro:
        raise HTTPException(409, str(erro))


@app.patch("/api/fontes/{colecao}/{fonte_id}")
def alterar_fonte(colecao: str, fonte_id: str, pedido: EstadoFonte) -> dict:
    _colecao_config(colecao)
    try:
        ajustes.definir_ativo(colecao, fonte_id, pedido.ativo)
    except KeyError:
        raise HTTPException(404)
    return {"ok": True}


@app.delete("/api/fontes/{colecao}/{fonte_id}")
def remover_fonte(colecao: str, fonte_id: str) -> dict:
    _colecao_config(colecao)
    try:
        ajustes.remover_fonte(colecao, fonte_id)
    except KeyError:
        raise HTTPException(400, "só fontes adicionadas pela página podem ser removidas; as padrão podem ser desativadas")
    return {"ok": True}


# ---------- Critérios ----------

@app.get("/api/criterios/{colecao}")
def ler_criterios(colecao: str) -> dict:
    _colecao_config(colecao)
    return {"atuais": ajustes.criterios(colecao), "padrao": ajustes.criterios_padrao(colecao)}


@app.put("/api/criterios/{colecao}")
def salvar_criterios(colecao: str, pedido: Criterios) -> dict:
    _colecao_config(colecao)
    return ajustes.salvar_criterios(colecao, pedido.model_dump())


@app.delete("/api/criterios/{colecao}")
def restaurar_criterios(colecao: str) -> dict:
    _colecao_config(colecao)
    return ajustes.restaurar_criterios(colecao)


# ---------- Modelos e hardware ----------

_downloads: dict[str, dict] = {}


@lru_cache
def _hardware() -> dict:
    return hardware.detectar()


def _instalados() -> dict[str, dict]:
    try:
        resposta = httpx.get(f"{config().ollama_url}/api/tags", timeout=5)
        return {m["name"]: m for m in resposta.json().get("models", [])}
    except (httpx.HTTPError, ValueError):
        return {}


@app.get("/api/modelos")
def modelos(redetectar: bool = False) -> dict:
    if redetectar:
        _hardware.cache_clear()
    hw = _hardware()
    instalados = _instalados()
    recomendado = hardware.recomendar(hw)
    catalogo = [
        {**m, **hardware.avaliar(m, hw), "instalado": m["tag"] in instalados, "recomendado": m["tag"] == recomendado}
        for m in hardware.CATALOGO
    ]
    fora = [
        {"tag": nome, "tamanho_gb": round(m.get("size", 0) / 1024**3, 1), "parametros": (m.get("details") or {}).get("parameter_size"),
         "quantizacao": (m.get("details") or {}).get("quantization_level")}
        for nome, m in instalados.items() if not hardware.info_modelo(nome)
    ]
    for item in catalogo:
        detalhes = (instalados.get(item["tag"]) or {}).get("details") or {}
        item["quantizacao"] = detalhes.get("quantization_level")
    return {"hardware": hw, "recomendado": recomendado, "padrao": ia.modelo_padrao(), "catalogo": catalogo,
            "outros_instalados": fora, "downloads": _downloads}


def _baixar(tag: str) -> None:
    estado = _downloads[tag]
    try:
        with httpx.stream("POST", f"{config().ollama_url}/api/pull", json={"model": tag, "stream": True},
                          timeout=httpx.Timeout(30, read=None)) as resposta:
            for linha in resposta.iter_lines():
                if not linha.strip():
                    continue
                dados = __import__("json").loads(linha)
                if dados.get("error"):
                    raise RuntimeError(dados["error"])
                estado["status"] = dados.get("status", estado["status"])
                if dados.get("total"):
                    estado["total"] = dados["total"]
                    estado["completo"] = dados.get("completed", 0)
        estado["status"] = "concluído"
    except Exception as erro:
        estado["status"] = "erro"
        estado["erro"] = str(erro)[:300]
    finally:
        estado["fim"] = acervo.agora()


@app.post("/api/modelos/baixar")
def baixar_modelo(pedido: PedidoModelo) -> dict:
    tag = pedido.tag.strip()
    if not re.fullmatch(r"[a-z0-9][a-z0-9._/-]*(:[a-z0-9._-]+)?", tag):
        raise HTTPException(400, "nome de modelo inválido")
    atual = _downloads.get(tag)
    if atual and not atual.get("fim"):
        return atual
    _downloads[tag] = {"tag": tag, "status": "iniciando", "total": 0, "completo": 0, "inicio": acervo.agora(), "fim": None}
    threading.Thread(target=_baixar, args=(tag,), daemon=True, name=f"pull-{tag}").start()
    return _downloads[tag]


@app.put("/api/modelos/padrao")
def definir_padrao(pedido: PedidoModelo) -> dict:
    if pedido.tag not in _instalados():
        raise HTTPException(400, "baixe o modelo antes de defini-lo como padrão")
    ajustes.definir_modelo_padrao(pedido.tag)
    return {"padrao": pedido.tag}
