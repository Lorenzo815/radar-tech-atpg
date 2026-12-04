#!/usr/bin/env bash
# Instala a v1 da coleta no Linux: ambiente Python, dependências, Ollama e o modelo local.
# Também serve para atualizar e reparar: rode de novo depois de um git pull. Ele para a instância em
# execução, refaz o ambiente Python se estiver quebrado ou com outra versão do Python, atualiza as
# dependências, completa o .env com chaves novas e confere a instalação (python -m radar.verificar).
#
#   ./instalar.sh                        # escolhe o modelo pelo hardware detectado (GPU/VRAM, RAM, núcleos)
#   ./instalar.sh --limpo                # apaga e recria o ambiente Python do zero (dados não são tocados)
#   ./instalar.sh --modelo qwen3.5:4b    # força um modelo específico
#   ./instalar.sh --sem-modelo           # não baixa modelo
#   ./instalar.sh --sem-ollama           # Ollama roda em outra máquina (ajuste OLLAMA_URL no .env)
#   ./instalar.sh --servico              # também cria um serviço systemd de usuário (radartech)
set -euo pipefail

MODELO=""
SEM_MODELO=0
SEM_OLLAMA=0
SERVICO=0
LIMPO=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --modelo) MODELO="$2"; shift 2 ;;
    --sem-modelo) SEM_MODELO=1; shift ;;
    --sem-ollama) SEM_OLLAMA=1; SEM_MODELO=1; shift ;;
    --servico) SERVICO=1; shift ;;
    --limpo) LIMPO=1; shift ;;
    -h|--help) sed -n '2,14p' "$0"; exit 0 ;;
    *) echo "Opção desconhecida: $1" >&2; exit 1 ;;
  esac
done

cd "$(dirname "$(readlink -f "$0")")"
DADOS="${XDG_DATA_HOME:-$HOME/.local/share}/radartech"
VENV="$DADOS/venv"
OLLAMA_URL="${OLLAMA_URL:-http://127.0.0.1:11434}"
SERVICO_ARQUIVO="$HOME/.config/systemd/user/radartech.service"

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

passo "Instância em execução"
SERVICO_ATIVO=0
if [[ -f "$SERVICO_ARQUIVO" ]] && systemctl --user is-active --quiet radartech 2>/dev/null; then
  SERVICO_ATIVO=1
  systemctl --user stop radartech
  echo "Serviço radartech parado (volta ao final)."
fi
# Só processos deste usuário rodando a coleta pelo venv (python -m radar), nunca outros programas.
PIDS="$(pgrep -u "$(id -u)" -f "$VENV/bin/python[0-9.]* -m radar( |$)" || true)"
if [[ -n "$PIDS" ]]; then
  echo "Parando a coleta em execução (PID $(echo $PIDS))."
  kill $PIDS 2>/dev/null || true
  for _ in $(seq 1 10); do pgrep -u "$(id -u)" -f "$VENV/bin/python[0-9.]* -m radar( |$)" >/dev/null || break; sleep 1; done
  pkill -9 -u "$(id -u)" -f "$VENV/bin/python[0-9.]* -m radar( |$)" 2>/dev/null || true
else
  echo "Nenhuma em execução."
fi

passo "Ambiente virtual e dependências ($VENV)"
mkdir -p "$DADOS"
versao_python() { "$1" -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")' 2>/dev/null; }
# Quebra comum: o sistema atualizou o Python e o venv aponta para um interpretador que não existe mais.
venv_ok() {
  [[ -x "$VENV/bin/python" ]] && "$VENV/bin/python" -c 'import sys, pip; sys.exit(0 if sys.version_info >= (3, 11) else 1)' >/dev/null 2>&1
}
criar_venv() {
  rm -rf "$VENV"
  if ! python3 -m venv "$VENV" 2>/dev/null; then
    # Debian/Ubuntu/Mint separam o venv em outro pacote (ex.: python3.12-venv).
    rm -rf "$VENV"
    instalar_pacotes "python$(versao_python python3)-venv" || instalar_pacotes python3-venv
    python3 -m venv "$VENV"
  fi
}
instalar_dependencias() {
  "$VENV/bin/python" -m pip install --upgrade pip --quiet
  "$VENV/bin/python" -m pip install --upgrade -r requirements.txt --quiet
  "$VENV/bin/python" -m pip check
}
if [[ $LIMPO -eq 1 ]]; then
  echo "Recriando o ambiente do zero (--limpo)."
  criar_venv
elif [[ -d "$VENV" ]] && ! venv_ok; then
  echo "Ambiente existente quebrado (o Python dele não roda); recriando."
  criar_venv
elif [[ ! -d "$VENV" ]]; then
  criar_venv
fi
# Bytecode antigo de versões anteriores do código.
find radar -name __pycache__ -type d -prune -exec rm -rf {} + 2>/dev/null || true
if ! instalar_dependencias; then
  echo "Dependências inconsistentes; recriando o ambiente."
  criar_venv
  instalar_dependencias
fi
echo "Dependências instaladas e atualizadas."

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
else
  # .env de instalação anterior: mantém os valores e só acrescenta chaves novas do exemplo.
  sed -i 's/\r$//' .env
  while IFS= read -r linha || [[ -n "$linha" ]]; do
    linha="${linha%$'\r'}"
    [[ "$linha" =~ ^([A-Z_]+)= ]] || continue
    if ! grep -qE "^#? *${BASH_REMATCH[1]}=" .env; then
      echo "$linha" >>.env
      echo "  .env: acrescentado ${BASH_REMATCH[1]}"
    fi
  done <exemplo.env
  echo ".env mantido."
fi
chmod +x iniciar.sh instalar.sh

passo "Conferindo a instalação"
if ! "$VENV/bin/python" -m radar.verificar; then
  echo "A conferência falhou; recriando o ambiente Python e conferindo de novo."
  criar_venv
  instalar_dependencias
  "$VENV/bin/python" -m radar.verificar || { echo "Ainda falhou. Veja os erros acima." >&2; exit 1; }
fi

if [[ $SERVICO -eq 1 || $SERVICO_ATIVO -eq 1 ]]; then
  # Reescreve o serviço (corrige o caminho se a pasta do projeto mudou) e o reinicia com o código novo.
  passo "Serviço systemd de usuário"
  mkdir -p "$HOME/.config/systemd/user"
  cat >"$SERVICO_ARQUIVO" <<EOF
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
  systemctl --user enable radartech
  systemctl --user restart radartech
  echo "Serviço ativo. Logs: journalctl --user -u radartech -f"
  echo "Para manter rodando sem sessão aberta: sudo loginctl enable-linger $USER"
fi

printf '\n\033[32mPronto. Inicie com ./iniciar.sh e abra http://127.0.0.1:8765\033[0m\n'
echo "Se a página abrir com a aparência antiga, recarregue sem cache: Ctrl+Shift+R."
