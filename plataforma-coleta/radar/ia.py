from __future__ import annotations

import json
import re
import time
from datetime import datetime
from typing import Callable, TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from . import acervo, hardware
from .config import config

M = TypeVar("M", bound=BaseModel)


class ErroIA(Exception):
    pass


class _FalhaTentativa(Exception):
    """Falha que vale a pena repetir: saída inválida, cortada ou erro temporário do servidor."""


def modelo_padrao() -> str:
    """Modelo escolhido na aba Modelos (acervo/config/ajustes.json) ou, se não houver, RADAR_MODELO do .env."""
    ajuste = (acervo.ler_json(acervo.raiz() / "config" / "ajustes.json", {}) or {}).get("modelo_padrao")
    return ajuste or config().modelo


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


def _uma_chamada(corpo: dict, esquema: type[M], max_saida: int, registro: dict) -> M:
    inicio = time.monotonic()
    try:
        resposta = httpx.post(f"{config().ollama_url}/api/chat", json=corpo, timeout=httpx.Timeout(30, read=1800))
    except httpx.TransportError as erro:
        raise _FalhaTentativa(f"Ollama não respondeu: {erro}") from erro
    registro["latency_ms"] = int((time.monotonic() - inicio) * 1000)
    if resposta.status_code >= 500:
        raise _FalhaTentativa(f"Ollama HTTP {resposta.status_code}: {resposta.text[:200]}")
    if resposta.status_code >= 400:
        raise ErroIA(f"Ollama HTTP {resposta.status_code}: {resposta.text[:300]}")
    dados = resposta.json()
    conteudo = dados.get("message", {}).get("content", "")
    registro.update(
        input_tokens=dados.get("prompt_eval_count"),
        output_tokens=dados.get("eval_count"),
        done_reason=dados.get("done_reason"),
        output_chars=len(conteudo),
    )
    try:
        return esquema.model_validate_json(conteudo)
    except ValidationError:
        try:
            return esquema.model_validate(json.loads(_primeiro_json(re.sub(r"```(json)?", "", conteudo))))
        except (ValidationError, ValueError) as erro:
            registro["saida_inicio"] = conteudo[:300]
            registro["saida_fim"] = conteudo[-300:]
            if dados.get("done_reason") == "length":
                raise _FalhaTentativa(
                    f"resposta cortada no limite de {max_saida} tokens ({len(conteudo)} caracteres; o modelo provavelmente entrou em repetição)"
                ) from erro
            resumo = str(erro).splitlines()
            raise _FalhaTentativa(f"saída fora do esquema: {' '.join(resumo[:4])[:300]}") from erro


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
    referencia: str | None = None,
    tentativas: int = 3,
    log: Callable[[str], None] | None = None,
) -> M:
    """Chama o modelo local com saída estruturada (JSON Schema do Pydantic) e registra cada tentativa.

    Modelos locais às vezes erram de forma aleatória (campo faltando, repetição sem fim). Nesses casos a
    chamada é repetida até `tentativas` vezes, com temperatura e semente diferentes e um lembrete do erro.
    max_saida limita os tokens gerados: se o modelo entrar em repetição, a tentativa falha rápido."""
    modelo = modelo or modelo_padrao()
    mensagens = [{"role": "system", "content": sistema}, {"role": "user", "content": usuario}]
    think = hardware.think_para(modelo, raciocinio)
    ultimo_erro = ""
    for tentativa in range(1, tentativas + 1):
        corpo: dict = {
            "model": modelo,
            "messages": mensagens,
            "stream": False,
            "format": esquema.model_json_schema(),
            "options": {
                "temperature": 0 if tentativa == 1 else 0.3 * (tentativa - 1),
                "seed": 1000 + tentativa,
                "num_ctx": contexto,
                "num_predict": max_saida,
            },
        }
        if think is not None:
            corpo["think"] = think
        registro = {"task": tarefa, "ref": referencia, "model": modelo, "provider": "local-ollama",
                    "reasoning_effort": think, "tentativa": tentativa}
        try:
            resultado = _uma_chamada(corpo, esquema, max_saida, registro)
            registro["ok"] = True
            if tentativa > 1 and log:
                log(f"  ✓ deu certo na {tentativa}ª tentativa")
            return resultado
        except _FalhaTentativa as erro:
            ultimo_erro = str(erro)
            registro.update(ok=False, erro=ultimo_erro[:300])
            if tentativa < tentativas:
                if log:
                    log(f"  ↻ tentativa {tentativa} falhou ({ultimo_erro[:140]}); repetindo")
                # Lembra o modelo do que deu errado; muda temperatura e semente para sair do mesmo caminho.
                mensagens = [mensagens[0], {"role": "user", "content": (
                    f"{usuario}\n\nATENÇÃO: a resposta anterior foi inválida ({ultimo_erro[:200]}). "
                    "Responda com um único objeto JSON completo, com TODOS os campos do esquema, sem repetir itens."
                )}]
        except ErroIA as erro:
            registro.update(ok=False, erro=str(erro)[:300])
            raise
        finally:
            acervo.anexar_jsonl(f"execucoes-ia/{datetime.now():%Y-%m-%d}.jsonl", {"em": acervo.agora(), **registro})
    raise ErroIA(f"{tarefa}: falhou após {tentativas} tentativas; último erro: {ultimo_erro}")
