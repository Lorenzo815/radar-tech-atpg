from __future__ import annotations

import queue
import threading
import time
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
    progresso: dict[str, Any] = field(default_factory=dict)
    cancelar: bool = False

    def publico(self, desde: int = 0) -> dict:
        progresso = dict(self.progresso)
        if progresso.get("inicio_ts") and self.status == "rodando":
            decorrido = time.time() - progresso["inicio_ts"]
            feitos, total = progresso.get("atual", 0), progresso.get("total", 0)
            progresso["decorrido_s"] = int(decorrido)
            if feitos:
                media = decorrido / feitos
                progresso["media_s"] = round(media, 1)
                progresso["eta_s"] = int(media * max(total - feitos, 0))
        progresso.pop("inicio_ts", None)
        return {
            "id": self.id,
            "coleta": self.coleta,
            "parametros": self.parametros,
            "status": self.status,
            "criada_em": self.criada_em,
            "inicio": self.inicio,
            "fim": self.fim,
            "resumo": self.resumo,
            "progresso": progresso,
            "total_logs": len(self.logs),
            "logs": self.logs[desde:],
        }


class Contexto:
    """O que cada coleta recebe: log, contadores, progresso, cancelamento e o navegador compartilhado."""

    def __init__(self, execucao: Execucao, nav: Navegador) -> None:
        self.execucao = execucao
        self.nav = nav
        self.parametros = execucao.parametros

    def log(self, mensagem: str) -> None:
        linha = f"{acervo.agora()[11:19]}  {mensagem}"
        self.execucao.logs.append(linha)
        # Também em arquivo: o log sobrevive a um fechamento inesperado do servidor.
        caminho = acervo.raiz() / "execucoes" / "logs" / f"{self.execucao.id}.log"
        caminho.parent.mkdir(parents=True, exist_ok=True)
        with open(caminho, "a", encoding="utf-8") as f:
            f.write(linha + "\n")

    def contar(self, chave: str, quantidade: int = 1) -> None:
        self.execucao.resumo[chave] = self.execucao.resumo.get(chave, 0) + quantidade

    def etapa(self, nome: str, total: int) -> None:
        """Começa uma etapa com N passos; o ETA usa a média dos passos concluídos nesta etapa."""
        self.execucao.progresso = {"etapa": nome, "atual": 0, "total": total, "item": None, "inicio_ts": time.time()}

    def processando(self, item: str) -> None:
        self.execucao.progresso["item"] = item

    def avancar(self, total: int | None = None) -> None:
        self.execucao.progresso["atual"] = self.execucao.progresso.get("atual", 0) + 1
        if total is not None:
            self.execucao.progresso["total"] = total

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
        ultimos: dict[str, dict] = {}
        for registro in acervo.ler_jsonl("execucoes/historico.jsonl"):
            ultimos[registro.get("id")] = registro
        for anterior in list(ultimos.values())[-50:]:
            e = Execucao(**{k: v for k, v in anterior.items() if k in Execucao.__dataclass_fields__})
            if e.status in ("rodando", "na_fila"):
                e.status = "interrompida"
                arquivo = acervo.raiz() / "execucoes" / "logs" / f"{e.id}.log"
                if arquivo.exists():
                    e.logs = arquivo.read_text(encoding="utf-8").splitlines()
                e.logs.append("Interrompida: o servidor foi encerrado durante a execução.")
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
            # Registro de início: se o servidor cair, a execução reaparece como "interrompida".
            inicio = execucao.publico()
            inicio.pop("total_logs")
            acervo.anexar_jsonl("execucoes/historico.jsonl", inicio)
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
