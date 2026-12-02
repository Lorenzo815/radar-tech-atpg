from __future__ import annotations

import queue
import threading
import traceback
import uuid
from dataclasses import dataclass, field
from typing import Any, Callable

from . import acervo
from .rede import Navegador


class Cancelada(Exception):
    pass


@dataclass
class Execucao:
    id: str
    coleta: str
    parametros: dict
    status: str = "na_fila"
    criada_em: str = field(default_factory=acervo.agora)
    inicio: str | None = None
    fim: str | None = None
    logs: list[str] = field(default_factory=list)
    resumo: dict[str, Any] = field(default_factory=dict)
    cancelar: bool = False

    def publico(self, desde: int = 0) -> dict:
        return {
            "id": self.id,
            "coleta": self.coleta,
            "parametros": self.parametros,
            "status": self.status,
            "criada_em": self.criada_em,
            "inicio": self.inicio,
            "fim": self.fim,
            "resumo": self.resumo,
            "total_logs": len(self.logs),
            "logs": self.logs[desde:],
        }


class Contexto:
    """O que cada coleta recebe: log, contadores, verificação de cancelamento e o navegador compartilhado."""

    def __init__(self, execucao: Execucao, nav: Navegador) -> None:
        self.execucao = execucao
        self.nav = nav
        self.parametros = execucao.parametros

    def log(self, mensagem: str) -> None:
        self.execucao.logs.append(f"{acervo.agora()[11:19]}  {mensagem}")

    def contar(self, chave: str, quantidade: int = 1) -> None:
        self.execucao.resumo[chave] = self.execucao.resumo.get(chave, 0) + quantidade

    def checar(self) -> None:
        if self.execucao.cancelar:
            raise Cancelada()


class Gerenciador:
    """Uma execução por vez (a IA local usa toda a CPU/GPU); as demais esperam na fila."""

    def __init__(self, coletas: dict[str, Callable[[Contexto], None]]) -> None:
        self.coletas = coletas
        self.execucoes: dict[str, Execucao] = {}
        self.fila: queue.Queue[str] = queue.Queue()
        self.nav = Navegador()
        for anterior in acervo.ler_jsonl("execucoes/historico.jsonl")[-50:]:
            e = Execucao(**{k: v for k, v in anterior.items() if k in Execucao.__dataclass_fields__})
            self.execucoes[e.id] = e
        threading.Thread(target=self._trabalhar, daemon=True, name="radar-execucoes").start()

    def iniciar(self, coleta: str, parametros: dict) -> Execucao:
        if coleta not in self.coletas:
            raise KeyError(coleta)
        execucao = Execucao(id=uuid.uuid4().hex[:10], coleta=coleta, parametros=parametros)
        self.execucoes[execucao.id] = execucao
        self.fila.put(execucao.id)
        return execucao

    def listar(self) -> list[dict]:
        return [
            {k: v for k, v in e.publico().items() if k != "logs"}
            for e in sorted(self.execucoes.values(), key=lambda e: e.criada_em, reverse=True)
        ]

    def _trabalhar(self) -> None:
        while True:
            execucao = self.execucoes[self.fila.get()]
            if execucao.cancelar:
                execucao.status = "cancelada"
                self._finalizar(execucao)
                continue
            execucao.status = "rodando"
            execucao.inicio = acervo.agora()
            contexto = Contexto(execucao, self.nav)
            try:
                self.coletas[execucao.coleta](contexto)
                execucao.status = "concluida"
                contexto.log("Concluída.")
            except Cancelada:
                execucao.status = "cancelada"
                contexto.log("Cancelada pelo usuário.")
            except Exception as erro:
                execucao.status = "erro"
                contexto.log(f"ERRO: {erro}")
                acervo.anexar_jsonl("logs/erros.jsonl", {"em": acervo.agora(), "execucao": execucao.id, "erro": traceback.format_exc()})
            self._finalizar(execucao)

    def _finalizar(self, execucao: Execucao) -> None:
        execucao.fim = acervo.agora()
        registro = execucao.publico()
        registro.pop("total_logs")
        acervo.anexar_jsonl("execucoes/historico.jsonl", registro)
