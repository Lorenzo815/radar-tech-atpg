#!/usr/bin/env bash
# Inicia o Ollama (se preciso) e a página local da coleta em http://127.0.0.1:8765
#   ./iniciar.sh                  # abre o navegador, se houver
#   ./iniciar.sh --sem-navegador  # servidores sem tela
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

PYTHON="${XDG_DATA_HOME:-$HOME/.local/share}/radartech/venv/bin/python"
[[ -x "$PYTHON" ]] || { echo "Rode ./instalar.sh primeiro." >&2; exit 1; }
export PYTHONDONTWRITEBYTECODE=1

OLLAMA_URL="$(grep -E '^OLLAMA_URL=' .env 2>/dev/null | cut -d= -f2- || true)"
OLLAMA_URL="${OLLAMA_URL:-http://127.0.0.1:11434}"
if ! curl -fsS --max-time 3 "$OLLAMA_URL/api/version" >/dev/null 2>&1 && command -v ollama >/dev/null; then
  if [[ "$OLLAMA_URL" == *127.0.0.1* || "$OLLAMA_URL" == *localhost* ]]; then
    nohup ollama serve >"${XDG_DATA_HOME:-$HOME/.local/share}/radartech/ollama.log" 2>&1 &
    sleep 3
  fi
fi

exec "$PYTHON" -m radar "$@"
