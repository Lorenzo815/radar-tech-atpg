<#
.SYNOPSIS
  Instala tudo o que a v1 da coleta precisa: ambiente Python, dependências, Ollama e o modelo local.
.DESCRIPTION
  Também serve para atualizar e reparar: rode de novo depois de um git pull. Ele para a instância em
  execução, refaz o ambiente Python se estiver quebrado ou com outra versão do Python, atualiza as
  dependências, completa o .env com chaves novas e confere a instalação (python -m radar.verificar).
.EXAMPLE
  .\instalar.ps1                        # escolhe o modelo pelo hardware detectado (GPU/VRAM, RAM, núcleos)
  .\instalar.ps1 -Modelo qwen3.5:4b     # força um modelo específico
  .\instalar.ps1 -Limpo                 # apaga e recria o ambiente Python do zero (dados não são tocados)
#>
param(
  [string]$Modelo = "",
  [switch]$SemModelo,
  [switch]$Limpo
)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$env:PYTHONIOENCODING = "utf-8"

function Passo($texto) { Write-Host "`n==> $texto" -ForegroundColor Cyan }
function Falhar($texto) { Write-Host $texto -ForegroundColor Red; exit 1 }

# Fora do OneDrive, para não sincronizar milhares de arquivos.
$venv = "$env:LOCALAPPDATA\RadarTech\venv"
$venvPython = "$venv\Scripts\python.exe"

function VersaoPython([string[]]$comando) {
  # "python" pode ser o atalho da Microsoft Store (abre a loja e não roda nada); por isso testamos de verdade.
  try {
    $argumentos = @($comando | Select-Object -Skip 1) + @("-c", "import sys; print(f'{sys.version_info[0]}.{sys.version_info[1]}') if sys.version_info >= (3, 11) else None")
    $saida = & $comando[0] @argumentos 2>$null
    if ($LASTEXITCODE -eq 0 -and "$saida" -match '^\d+\.\d+$') { return "$saida".Trim() }
  } catch {}
  return $null
}

function EncontrarPython {
  foreach ($c in @(@("py", "-3"), @("python"), @("python3"))) {
    if (-not (Get-Command $c[0] -ErrorAction SilentlyContinue)) { continue }
    $versao = VersaoPython $c
    if ($versao) { return @{ Comando = $c; Versao = $versao } }
  }
  return $null
}

Passo "Python"
$base = EncontrarPython
if (-not $base) {
  winget install --id Python.Python.3.13 -e --silent --accept-source-agreements --accept-package-agreements
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "User") + ";" + [Environment]::GetEnvironmentVariable("Path", "Machine")
  $base = EncontrarPython
}
if (-not $base) { Falhar "Python 3.11+ não encontrado. Instale pelo python.org e rode de novo." }
Write-Host "Python $($base.Versao) ($($base.Comando -join ' '))"

Passo "Instância em execução"
$porta = 8765
if ((Test-Path .env) -and ((Get-Content .env -Raw) -match '(?m)^RADAR_PORTA=(\d+)')) { $porta = [int]$Matches[1] }
$escutando = @(Get-NetTCPConnection -LocalPort $porta -State Listen -ErrorAction SilentlyContinue | ForEach-Object { $_.OwningProcess })
# Só processos que rodam a coleta (python -m radar) pelo nosso venv ou na porta dela, nunca outros programas.
$emExecucao = @(Get-CimInstance Win32_Process -Filter "Name like 'python%'" | Where-Object {
  $_.CommandLine -match '-m radar(\s|"|$)' -and ($_.ExecutablePath -like "$venv*" -or $_.CommandLine -like "*$venv*" -or $escutando -contains $_.ProcessId)
})
if ($emExecucao.Count) {
  foreach ($processo in $emExecucao) {
    Write-Host "Parando a coleta em execução (PID $($processo.ProcessId))."
    Stop-Process -Id $processo.ProcessId -Force -ErrorAction SilentlyContinue
  }
  Start-Sleep 2
} else { Write-Host "Nenhuma em execução." }

Passo "Ambiente virtual e dependências ($venv)"
function CriarVenv {
  if (Test-Path $venv) {
    try { Remove-Item -Recurse -Force $venv } catch { Falhar "Não consegui apagar $venv (arquivo em uso?). Feche a coleta e rode de novo." }
  }
  $argumentos = @($base.Comando | Select-Object -Skip 1) + @("-m", "venv", $venv)
  & $base.Comando[0] @argumentos
  if ($LASTEXITCODE -ne 0) { Falhar "Falha ao criar o ambiente Python em $venv." }
}
function InstalarDependencias {
  & $venvPython -m pip install --upgrade pip --quiet | Out-Host
  if ($LASTEXITCODE -ne 0) { return $false }
  & $venvPython -m pip install --upgrade -r requirements.txt --quiet | Out-Host
  if ($LASTEXITCODE -ne 0) { return $false }
  & $venvPython -m pip check | Out-Host
  return $LASTEXITCODE -eq 0
}
# Quebra comum: o Python foi atualizado/removido e o venv aponta para um interpretador que não existe mais.
$venvOk = (Test-Path $venvPython) -and (VersaoPython @($venvPython)) -and $(& $venvPython -c "import pip" 2>$null; $LASTEXITCODE -eq 0)
if ($Limpo) { Write-Host "Recriando o ambiente do zero (-Limpo)."; CriarVenv }
elseif (-not (Test-Path $venv)) { CriarVenv }
elseif (-not $venvOk) { Write-Host "Ambiente existente quebrado (o Python dele não roda); recriando."; CriarVenv }
# Bytecode antigo de versões anteriores do código.
Get-ChildItem radar -Recurse -Directory -Filter __pycache__ | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
if (-not (InstalarDependencias)) {
  Write-Host "Dependências inconsistentes; recriando o ambiente."
  CriarVenv
  if (-not (InstalarDependencias)) { Falhar "Falha ao instalar as dependências." }
}
Write-Host "Dependências instaladas e atualizadas."

Passo "Hardware e modelo"
$recomendado = (& $venvPython -m radar.hardware --recomendar).Trim()
& $venvPython -m radar.hardware --resumo
if (-not $Modelo) { $Modelo = $recomendado; Write-Host "Modelo recomendado para esta máquina: $Modelo (troque depois na aba Modelos)" }
else { Write-Host "Modelo escolhido: $Modelo (recomendado seria $recomendado)" }

Passo "Ollama"
$ollama = "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe"
if (-not (Test-Path $ollama)) {
  $noPath = Get-Command ollama -ErrorAction SilentlyContinue
  if ($noPath) { $ollama = $noPath.Source }
  else { winget install --id Ollama.Ollama -e --silent --accept-source-agreements --accept-package-agreements }
}
try { Invoke-RestMethod http://127.0.0.1:11434/api/version -TimeoutSec 3 | Out-Null }
catch {
  Start-Process $ollama -ArgumentList serve -WindowStyle Hidden
  foreach ($i in 1..20) { Start-Sleep 1; try { Invoke-RestMethod http://127.0.0.1:11434/api/version -TimeoutSec 2 | Out-Null; break } catch {} }
}
Write-Host ("Ollama " + (Invoke-RestMethod http://127.0.0.1:11434/api/version).version)

if (-not $SemModelo) {
  Passo "Modelo $Modelo"
  & $ollama pull $Modelo
}

Passo "Configuração"
if (-not (Test-Path .env)) {
  Copy-Item exemplo.env .env
  (Get-Content .env) -replace "^RADAR_MODELO=.*", "RADAR_MODELO=$Modelo" | Set-Content .env -Encoding utf8
  Write-Host "Criado .env (preencha BRAVE_API_KEY para ligar a busca)."
} else {
  # .env de instalação anterior: mantém os valores e só acrescenta chaves novas do exemplo.
  $atual = Get-Content .env -Raw
  foreach ($linha in Get-Content exemplo.env) {
    if ($linha -match '^([A-Z_]+)=' -and $atual -notmatch "(?m)^#? *$($Matches[1])=") {
      Add-Content .env $linha -Encoding utf8
      Write-Host "  .env: acrescentado $($Matches[1])"
    }
  }
  Write-Host ".env mantido."
}

Passo "Conferindo a instalação"
& $venvPython -m radar.verificar
if ($LASTEXITCODE -ne 0) {
  Write-Host "A conferência falhou; recriando o ambiente Python e conferindo de novo."
  CriarVenv
  if (-not (InstalarDependencias)) { Falhar "Falha ao instalar as dependências." }
  & $venvPython -m radar.verificar
  if ($LASTEXITCODE -ne 0) { Falhar "Ainda falhou. Veja os erros acima." }
}
Write-Host "`nPronto. Inicie com .\iniciar.ps1" -ForegroundColor Green
Write-Host "Se a página abrir com a aparência antiga, recarregue sem cache: Ctrl+Shift+R."
