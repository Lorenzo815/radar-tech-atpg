from __future__ import annotations

import sys
import threading
import webbrowser

import uvicorn

from .config import config


def main() -> None:
    porta = config().porta
    endereco = f"http://127.0.0.1:{porta}"
    if "--sem-navegador" not in sys.argv:
        threading.Timer(1.5, lambda: webbrowser.open(endereco)).start()
    print(f"Radar Tech · coleta v1 em {endereco}  (acervo: {config().acervo})")
    uvicorn.run("radar.web:app", host="127.0.0.1", port=porta, log_level="warning")


if __name__ == "__main__":
    main()
