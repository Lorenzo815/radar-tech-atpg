from __future__ import annotations

import csv
import os
from dataclasses import dataclass
from datetime import date
from functools import lru_cache
from pathlib import Path

import yaml

RAIZ = Path(__file__).resolve().parent.parent
ARQUIVO_ENV = RAIZ / ".env"
_do_env: set[str] = set()  # chaves que vieram do .env (variáveis do sistema têm prioridade e não são trocadas)
_env_mtime: float | None = None
# Mudar estas exige reiniciar (porta já aberta, acervo em uso).
_SO_NO_INICIO = {"RADAR_PORTA", "RADAR_ACERVO"}


def _ler_env() -> dict[str, str]:
    valores = {}
    for linha in ARQUIVO_ENV.read_text(encoding="utf-8").splitlines():
        linha = linha.strip()
        if not linha or linha.startswith("#") or "=" not in linha:
            continue
        chave, valor = linha.split("=", 1)
        valores[chave.strip()] = valor.strip().strip('"')
    return valores


def _carregar_env() -> None:
    global _env_mtime
    if not ARQUIVO_ENV.exists():
        return
    _env_mtime = ARQUIVO_ENV.stat().st_mtime
    for chave, valor in _ler_env().items():
        if chave not in os.environ:
            os.environ[chave] = valor
            _do_env.add(chave)


def recarregar_env() -> bool:
    """Relê o .env se ele mudou (ex.: chave da Brave colada com a coleta aberta). Retorna True se recarregou."""
    global _env_mtime
    try:
        mtime = ARQUIVO_ENV.stat().st_mtime
    except FileNotFoundError:
        return False
    if mtime == _env_mtime:
        return False
    _env_mtime = mtime
    valores = _ler_env()
    for chave in list(_do_env - set(valores) - _SO_NO_INICIO):
        os.environ.pop(chave, None)
        _do_env.discard(chave)
    for chave, valor in valores.items():
        if chave in _SO_NO_INICIO and chave in os.environ:
            continue
        if chave not in os.environ or chave in _do_env:
            os.environ[chave] = valor
            _do_env.add(chave)
    config.cache_clear()
    return True


_carregar_env()


@dataclass(frozen=True)
class Config:
    acervo: Path
    config_dir: Path
    ollama_url: str
    modelo: str
    brave_key: str | None
    porta: int
    user_agent: str


@lru_cache
def config() -> Config:
    if os.name == "nt":
        padrao = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "RadarTech" / "acervo"
    else:
        padrao = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share") / "radartech" / "acervo"
    return Config(
        acervo=Path(os.environ.get("RADAR_ACERVO") or padrao),
        config_dir=Path(os.environ.get("RADAR_CONFIG") or RAIZ / "exemplos"),
        ollama_url=os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/"),
        modelo=os.environ.get("RADAR_MODELO", "gpt-oss:20b"),
        brave_key=os.environ.get("BRAVE_API_KEY") or None,
        porta=int(os.environ.get("RADAR_PORTA", "8765")),
        user_agent="RadarTechATPG/0.1 (+https://atpg.net.br; coleta de eventos e dados publicos de tecnologia)",
    )


@dataclass(frozen=True)
class Territorio:
    id: str
    nome: str
    tipo: str
    pai: str
    prioridade: int
    apelidos: tuple[str, ...]


@lru_cache
def territorios() -> tuple[Territorio, ...]:
    with open(config().config_dir / "territorios.csv", encoding="utf-8") as f:
        return tuple(
            Territorio(
                id=linha["id"],
                nome=linha["nome"],
                tipo=linha["tipo"],
                pai=linha["pai"],
                prioridade=int(linha["prioridade"] or 1),
                apelidos=tuple(a for a in (linha["apelidos"] or "").split("|") if a),
            )
            for linha in csv.DictReader(f)
        )


def municipios_de(regiao_id: str) -> list[Territorio]:
    return [t for t in territorios() if t.tipo == "municipio" and t.pai == regiao_id]


def uf_de(territorio: Territorio) -> str:
    por_id = {t.id: t for t in territorios()}
    atual: Territorio | None = territorio
    while atual is not None:
        if atual.tipo == "uf":
            return atual.id
        atual = por_id.get(atual.pai)
    return ""


def _yaml(nome: str) -> dict:
    with open(config().config_dir / nome, encoding="utf-8") as f:
        return yaml.safe_load(f) or {}


@lru_cache
def temas() -> dict[str, dict]:
    return _yaml("temas.yaml")["temas"]


@lru_cache
def consultas() -> dict:
    return _yaml("consultas.yaml")


def ano_alvo(hoje: date | None = None) -> int:
    """No fim do ano, a maioria dos eventos que buscamos já é do ano seguinte."""
    hoje = hoje or date.today()
    return hoje.year + 1 if hoje.month >= 10 else hoje.year
