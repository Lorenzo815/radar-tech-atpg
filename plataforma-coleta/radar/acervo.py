from __future__ import annotations

import gzip
import hashlib
import json
import os
import threading
from datetime import datetime
from pathlib import Path
from typing import Any

from .config import config

_trava = threading.RLock()


def agora() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def raiz() -> Path:
    caminho = config().acervo
    caminho.mkdir(parents=True, exist_ok=True)
    return caminho


def escrever_json(caminho: Path, dados: Any) -> None:
    caminho.parent.mkdir(parents=True, exist_ok=True)
    temporario = caminho.with_suffix(caminho.suffix + ".tmp")
    temporario.write_text(json.dumps(dados, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(temporario, caminho)


def ler_json(caminho: Path, padrao: Any = None) -> Any:
    try:
        return json.loads(caminho.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return padrao


def anexar_jsonl(relativo: str, registro: dict) -> None:
    caminho = raiz() / relativo
    caminho.parent.mkdir(parents=True, exist_ok=True)
    with _trava, open(caminho, "a", encoding="utf-8") as f:
        f.write(json.dumps(registro, ensure_ascii=False) + "\n")


def ler_jsonl(relativo: str) -> list[dict]:
    caminho = raiz() / relativo
    if not caminho.exists():
        return []
    registros = []
    for linha in caminho.read_text(encoding="utf-8").splitlines():
        try:
            registros.append(json.loads(linha))
        except json.JSONDecodeError:
            continue
    return registros


def salvar_bruto(conteudo: bytes, extensao: str) -> str:
    """Guarda o conteúdo exatamente como baixado; o nome é o hash, então repetir não duplica."""
    digest = hashlib.sha256(conteudo).hexdigest()
    relativo = f"brutos/{datetime.now():%Y/%m/%d}/{digest}.{extensao}.gz"
    caminho = raiz() / relativo
    if not caminho.exists():
        caminho.parent.mkdir(parents=True, exist_ok=True)
        with gzip.open(caminho, "wb") as f:
            f.write(conteudo)
    return relativo


def registrar_documento(url: str, fonte: str, colecao: str, bruto: str, **extra: Any) -> None:
    anexar_jsonl(
        f"documentos/{datetime.now():%Y-%m}.jsonl",
        {"url": url, "source_id": fonte, "collection_hint": colecao, "raw_path": bruto, "fetched_at": agora(), **extra},
    )


def _caminho_item(colecao: str, item_id: str) -> Path:
    seguro = "".join(c if c.isalnum() or c in "-_." else "_" for c in item_id)
    return raiz() / "itens" / colecao / f"{seguro}.json"


def ler_item(colecao: str, item_id: str) -> dict | None:
    return ler_json(_caminho_item(colecao, item_id))


def salvar_item(colecao: str, item: dict) -> str:
    """Grava o estado atual do item e registra mudanças no histórico. Retorna novo, atualizado ou igual."""
    caminho = _caminho_item(colecao, item["item_id"])
    with _trava:
        anterior = ler_json(caminho)
        momento = agora()
        item = {**item, "collection": colecao, "last_verified_at": momento}
        if anterior is None:
            item["first_seen_at"] = momento
            resultado = "novo"
        else:
            item["first_seen_at"] = anterior.get("first_seen_at", momento)
            dados_anteriores = anterior.get("data", {})
            mudancas = {
                campo: {"antes": dados_anteriores.get(campo), "depois": valor}
                for campo, valor in item.get("data", {}).items()
                if dados_anteriores.get(campo) != valor
            }
            resultado = "atualizado" if mudancas else "igual"
            if mudancas:
                anexar_jsonl(
                    f"historico/{colecao}/{datetime.now():%Y-%m}.jsonl",
                    {"item_id": item["item_id"], "em": momento, "mudancas": mudancas},
                )
        escrever_json(caminho, item)
    return resultado


def listar_itens(colecao: str) -> list[dict]:
    pasta = raiz() / "itens" / colecao
    if not pasta.exists():
        return []
    itens = [ler_json(p) for p in pasta.glob("*.json")]
    return sorted((i for i in itens if i), key=lambda i: i.get("last_verified_at", ""), reverse=True)


def contar_itens(colecao: str) -> int:
    pasta = raiz() / "itens" / colecao
    return sum(1 for _ in pasta.glob("*.json")) if pasta.exists() else 0


def enfileirar_tarefa(tarefa: dict) -> bool:
    """Registra uma nova passada sugerida. Ignora repetição do mesmo (tipo, alvo) pendente ou descartado."""
    chave = hashlib.sha1(f"{tarefa['tipo']}|{str(tarefa.get('alvo', '')).strip().lower()}".encode()).hexdigest()[:16]
    with _trava:
        existentes = {t.get("chave") for t in ler_jsonl("tarefas/fila.jsonl") if t.get("status") in ("pendente", "descartada")}
        if chave in existentes:
            return False
        anexar_jsonl("tarefas/fila.jsonl", {"chave": chave, "status": "pendente", "criada_em": agora(), **tarefa})
    return True


def mudar_status_tarefa(chave: str, status: str) -> bool:
    """Reescreve a fila atomicamente mudando o status de uma tarefa (ex.: pendente → descartada)."""
    with _trava:
        tarefas = ler_jsonl("tarefas/fila.jsonl")
        alvo = next((t for t in tarefas if t.get("chave") == chave), None)
        if alvo is None:
            return False
        alvo["status"] = status
        alvo["status_alterado_em"] = agora()
        caminho = raiz() / "tarefas" / "fila.jsonl"
        temporario = caminho.with_suffix(".jsonl.tmp")
        temporario.write_text("".join(json.dumps(t, ensure_ascii=False) + "\n" for t in tarefas), encoding="utf-8")
        os.replace(temporario, caminho)
    return True
