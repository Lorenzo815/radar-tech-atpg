from __future__ import annotations

import ipaddress
import socket
import threading
import time
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

import httpx

from .config import config


class AcessoBloqueado(Exception):
    pass


def _host_publico(host: str) -> bool:
    try:
        enderecos = {info[4][0] for info in socket.getaddrinfo(host, None)}
    except socket.gaierror:
        return False
    for endereco in enderecos:
        ip = ipaddress.ip_address(endereco.split("%")[0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            return False
    return True


class Navegador:
    """Cliente HTTP educado: User-Agent identificado, robots.txt, intervalo por domínio e só hosts públicos."""

    def __init__(self, intervalo_por_dominio: float = 1.5) -> None:
        self.intervalo = intervalo_por_dominio
        self._robots: dict[str, RobotFileParser | None] = {}
        self._ultimo: dict[str, float] = {}
        self._trava = threading.Lock()
        self.cliente = httpx.Client(
            timeout=httpx.Timeout(30.0, read=90.0),
            follow_redirects=True,
            headers={"User-Agent": config().user_agent, "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.5"},
            event_hooks={"request": [self._validar]},
        )

    def _validar(self, request: httpx.Request) -> None:
        if request.url.scheme not in ("http", "https"):
            raise AcessoBloqueado(f"esquema não permitido: {request.url.scheme}")
        if not _host_publico(request.url.host):
            raise AcessoBloqueado(f"host não público: {request.url.host}")

    def _esperar_vez(self, host: str) -> None:
        with self._trava:
            espera = self._ultimo.get(host, 0) + self.intervalo - time.monotonic()
            self._ultimo[host] = time.monotonic() + max(espera, 0)
        if espera > 0:
            time.sleep(espera)

    def permitido(self, url: str) -> bool:
        partes = urlsplit(url)
        base = f"{partes.scheme}://{partes.netloc}"
        if base not in self._robots:
            try:
                resposta = self.cliente.get(f"{base}/robots.txt", timeout=15)
                if resposta.status_code in (401, 403):
                    parser: RobotFileParser | None = RobotFileParser()
                    parser.disallow_all = True
                elif resposta.status_code >= 400:
                    parser = None
                else:
                    parser = RobotFileParser()
                    parser.parse(resposta.text.splitlines())
            except (httpx.HTTPError, AcessoBloqueado):
                parser = None
            self._robots[base] = parser
        parser = self._robots[base]
        return parser is None or parser.can_fetch(config().user_agent, url)

    def get(self, url: str, *, robots: bool = True, tentativas: int = 3, **kwargs) -> httpx.Response:
        if robots and not self.permitido(url):
            raise AcessoBloqueado(f"robots.txt não permite: {url}")
        host = urlsplit(url).netloc
        for tentativa in range(tentativas):
            self._esperar_vez(host)
            try:
                resposta = self.cliente.get(url, **kwargs)
            except httpx.TransportError:
                if tentativa == tentativas - 1:
                    raise
                time.sleep(2 ** (tentativa + 1))
                continue
            if resposta.status_code in (429, 502, 503, 504) and tentativa < tentativas - 1:
                time.sleep(2 ** (tentativa + 2))
                continue
            return resposta
        raise RuntimeError("inalcançável")
