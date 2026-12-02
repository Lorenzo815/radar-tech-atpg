from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import acervo, busca, ia
from .coletas import COLETAS
from .config import config
from .execucoes import Gerenciador

ESTATICOS = Path(__file__).parent / "static"

app = FastAPI(title="Radar Tech · Coleta v1")
app.mount("/static", StaticFiles(directory=ESTATICOS), name="static")
gerenciador = Gerenciador(COLETAS)


class PedidoExecucao(BaseModel):
    coleta: str
    parametros: dict[str, Any] = {}


@app.get("/")
def pagina() -> FileResponse:
    return FileResponse(ESTATICOS / "index.html")


@app.get("/api/status")
def status() -> dict:
    cfg = config()
    return {
        "ollama": ia.status_ollama(),
        "modelo_padrao": cfg.modelo,
        "brave": {"configurada": bool(cfg.brave_key), "uso_mes": busca.uso_do_mes(), "limite_mes": busca.limite_do_mes()},
        "acervo": str(cfg.acervo),
        "itens": {c: acervo.contar_itens(c) for c in COLETAS},
        "tarefas_pendentes": sum(1 for t in acervo.ler_jsonl("tarefas/fila.jsonl") if t.get("status") == "pendente"),
    }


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


@app.get("/api/itens/{colecao}")
def itens(colecao: str, limite: int = 300) -> list[dict]:
    if colecao not in COLETAS:
        raise HTTPException(404)
    return acervo.listar_itens(colecao)[:limite]


@app.get("/api/tarefas")
def tarefas() -> list[dict]:
    return list(reversed(acervo.ler_jsonl("tarefas/fila.jsonl")))[:500]


@app.post("/api/tarefas/{chave}/{acao}")
def alterar_tarefa(chave: str, acao: str) -> dict:
    novo_status = {"descartar": "descartada", "restaurar": "pendente"}.get(acao)
    if not novo_status:
        raise HTTPException(400, "ação deve ser descartar ou restaurar")
    if not acervo.mudar_status_tarefa(chave, novo_status):
        raise HTTPException(404)
    return {"ok": True, "status": novo_status}
