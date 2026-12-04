from __future__ import annotations

import json
import re
import time
from datetime import datetime
from typing import TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from . import acervo
from .config import config

M = TypeVar("M", bound=BaseModel)


class ErroIA(Exception):
    pass


def status_ollama() -> dict:
    url = config().ollama_url
    try:
        versao = httpx.get(f"{url}/api/version", timeout=3).json().get("version")
        modelos = [m["name"] for m in httpx.get(f"{url}/api/tags", timeout=5).json().get("models", [])]
    except (httpx.HTTPError, ValueError):
        return {"online": False, "versao": None, "modelos": []}
    return {"online": True, "versao": versao, "modelos": modelos}


def _primeiro_json(texto: str) -> str:
    inicio = texto.find("{")
    fim = texto.rfind("}")
    return texto[inicio : fim + 1] if inicio >= 0 and fim > inicio else texto


def gerar_json(
    tarefa: str,
    sistema: str,
    usuario: str,
    esquema: type[M],
    *,
    modelo: str | None = None,
    raciocinio: str = "low",
    contexto: int = 8192,
    max_saida: int = 2048,
) -> M:
    """Chama o modelo local com saída estruturada (JSON Schema do Pydantic) e registra a execução.

    max_saida limita os tokens gerados (raciocínio + resposta): se o modelo entrar em repetição,
    a chamada falha em segundos/minutos em vez de gerar dezenas de milhares de caracteres."""
    modelo = modelo or config().modelo
    corpo: dict = {
        "model": modelo,
        "messages": [{"role": "system", "content": sistema}, {"role": "user", "content": usuario}],
        "stream": False,
        "format": esquema.model_json_schema(),
        "options": {"temperature": 0, "num_ctx": contexto, "num_predict": max_saida},
    }
    if modelo.startswith("gpt-oss"):
        corpo["think"] = raciocinio
    inicio = time.monotonic()
    registro = {"task": tarefa, "model": modelo, "provider": "local-ollama", "reasoning_effort": raciocinio}
    try:
        resposta = httpx.post(f"{config().ollama_url}/api/chat", json=corpo, timeout=httpx.Timeout(30, read=1800))
        resposta.raise_for_status()
        dados = resposta.json()
        conteudo = dados.get("message", {}).get("content", "")
        registro.update(
            input_tokens=dados.get("prompt_eval_count"),
            output_tokens=dados.get("eval_count"),
            latency_ms=int((time.monotonic() - inicio) * 1000),
            done_reason=dados.get("done_reason"),
            output_chars=len(conteudo),
        )
        try:
            resultado = esquema.model_validate_json(conteudo)
        except ValidationError:
            try:
                resultado = esquema.model_validate(json.loads(_primeiro_json(re.sub(r"```(json)?", "", conteudo))))
            except (ValidationError, ValueError) as erro:
                registro["saida_inicio"] = conteudo[:300]
                registro["saida_fim"] = conteudo[-300:]
                if dados.get("done_reason") == "length":
                    raise ValueError(
                        f"resposta cortada no limite de {max_saida} tokens ({len(conteudo)} caracteres; o modelo provavelmente entrou em repetição)"
                    ) from erro
                raise
        registro["ok"] = True
        return resultado
    except (httpx.HTTPError, ValidationError, ValueError) as erro:
        registro.update(ok=False, erro=str(erro)[:300], latency_ms=int((time.monotonic() - inicio) * 1000))
        raise ErroIA(f"{tarefa}: {erro}") from erro
    finally:
        acervo.anexar_jsonl(f"execucoes-ia/{datetime.now():%Y-%m-%d}.jsonl", {"em": acervo.agora(), **registro})
