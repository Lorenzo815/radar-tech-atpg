#!/usr/bin/env bash
# Instala a v1 da coleta no Linux: ambiente Python, dependências, Ollama e o modelo local.
#
#   ./instalar.sh                        # escolhe o modelo pelo hardware detectado (GPU/VRAM, RAM, núcleos)
#   ./instalar.sh --modelo qwen3.5:4b    # força um modelo específico
#   ./instalar.sh --sem-modelo           # não baixa modelo
#   ./instalar.sh --sem-ollama           # Ollama roda em outra máquina (ajuste OLLAMA_URL no .env)
#   ./instalar.sh --servico              # também cria um serviço systemd de usuário (radartech)
set -euo pipefail

MODELO=""
SEM_MODELO=0
SEM_OLLAMA=0
SERVICO=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --modelo) MODELO="$2"; shift 2 ;;
    --sem-modelo) SEM_MODELO=1; shift ;;
    --sem-ollama) SEM_OLLAMA=1; SEM_MODELO=1; shift ;;
    --servico) SERVICO=1; shift ;;
    -h|--help) sed -n '2,9p' "$0"; exit 0 ;;
    *) echo "Opção desconhecida: $1" >&2; exit 1 ;;
  esac
done

cd "$(dirname "$(readlink -f "$0")")"
DADOS="${XDG_DATA_HOME:-$HOME/.local/share}/radartech"
VENV="$DADOS/venv"
OLLAMA_URL="${OLLAMA_URL:-http://127.0.0.1:11434}"

passo() { printf '\n\033[36m==> %s\033[0m\n' "$1"; }

sudo_se_preciso() {
  if [[ $EUID -eq 0 ]]; then "$@"; elif command -v sudo >/dev/null; then sudo "$@"; else
    echo "Precisa de root para: $*" >&2; exit 1
  fi
}

instalar_pacotes() {
  if command -v apt-get >/dev/null; then
    sudo_se_preciso apt-get update -qq
    sudo_se_preciso env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "$@"
  elif command -v dnf >/dev/null; then
    sudo_se_preciso dnf install -y -q "$@"
  elif command -v pacman >/dev/null; then
    sudo_se_preciso pacman -S --noconfirm --needed "$@"
  else
    echo "Instale manualmente: $*" >&2; exit 1
  fi
}

python_ok() { command -v python3 >/dev/null && python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)'; }

passo "Python"
if ! python_ok; then
  if command -v pacman >/dev/null; then instalar_pacotes python; else instalar_pacotes python3 python3-pip; fi
fi
python_ok || { echo "Python 3.11+ é necessário (encontrado: $(python3 --version 2>&1))." >&2; exit 1; }
for ferramenta in curl; do command -v "$ferramenta" >/dev/null || instalar_pacotes "$ferramenta"; done
python3 --version

passo "Ambiente virtual e dependências ($VENV)"
mkdir -p "$DADOS"
if [[ ! -x "$VENV/bin/python" ]]; then
  if ! python3 -m venv "$VENV" 2>/dev/null; then
    # Debian/Ubuntu separam o venv em outro pacote (ex.: python3.12-venv).
    rm -rf "$VENV"
    versao="$(python3 -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')"
    instalar_pacotes "python${versao}-venv" || instalar_pacotes python3-venv
    python3 -m venv "$VENV"
  fi
fi
"$VENV/bin/python" -m pip install --upgrade pip --quiet
"$VENV/bin/python" -m pip install -r requirements.txt --quiet
echo "Dependências instaladas."

passo "Hardware e modelo"
"$VENV/bin/python" -m radar.hardware --resumo
RECOMENDADO="$("$VENV/bin/python" -m radar.hardware --recomendar)"
if [[ -z "$MODELO" ]]; then
  MODELO="$RECOMENDADO"
  echo "Modelo recomendado para esta máquina: $MODELO (troque depois na aba Modelos)"
else
  echo "Modelo escolhido: $MODELO (recomendado seria $RECOMENDADO)"
fi

ollama_online() { curl -fsS --max-time 3 "$OLLAMA_URL/api/version" >/dev/null 2>&1; }

if [[ $SEM_OLLAMA -eq 0 ]]; then
  passo "Ollama"
  if ! command -v ollama >/dev/null; then
    command -v zstd >/dev/null || instalar_pacotes zstd
    curl -fsSL https://ollama.com/install.sh | sh
  fi
  if ! ollama_online; then
    if command -v systemctl >/dev/null && systemctl list-unit-files ollama.service >/dev/null 2>&1; then
      sudo_se_preciso systemctl enable --now ollama || true
    fi
    if ! ollama_online; then
      nohup ollama serve >"$DADOS/ollama.log" 2>&1 &
    fi
    for _ in $(seq 1 30); do ollama_online && break; sleep 1; done
  fi
  ollama_online || { echo "Ollama não respondeu em $OLLAMA_URL (veja $DADOS/ollama.log)." >&2; exit 1; }
  echo "Ollama $(curl -fsS "$OLLAMA_URL/api/version")"
else
  passo "Ollama (pulado)"
  echo "Usando Ollama externo em $OLLAMA_URL; ajuste OLLAMA_URL no .env se preciso."
fi

if [[ $SEM_MODELO -eq 0 ]]; then
  passo "Modelo $MODELO"
  ollama pull "$MODELO"
fi

passo "Configuração"
if [[ ! -f .env ]]; then
  cp exemplo.env .env
  sed -i "s|^RADAR_MODELO=.*|RADAR_MODELO=$MODELO|" .env
  if [[ "$OLLAMA_URL" != "http://127.0.0.1:11434" ]]; then sed -i "s|^OLLAMA_URL=.*|OLLAMA_URL=$OLLAMA_URL|" .env; fi
  echo "Criado .env (preencha BRAVE_API_KEY para ligar a busca)."
fi
chmod +x iniciar.sh

if [[ $SERVICO -eq 1 ]]; then
  passo "Serviço systemd de usuário"
  mkdir -p "$HOME/.config/systemd/user"
  cat >"$HOME/.config/systemd/user/radartech.service" <<EOF
[Unit]
Description=Radar Tech · coleta v1
After=network-online.target

[Service]
WorkingDirectory=$PWD
ExecStart=$PWD/iniciar.sh --sem-navegador
Restart=on-failure

[Install]
WantedBy=default.target
EOF
  systemctl --user daemon-reload
  systemctl --user enable --now radartech
  echo "Serviço ativo. Logs: journalctl --user -u radartech -f"
  echo "Para manter rodando sem sessão aberta: sudo loginctl enable-linger $USER"
fi

printf '\n\033[32mPronto. Inicie com ./iniciar.sh e abra http://127.0.0.1:8765\033[0m\n'
