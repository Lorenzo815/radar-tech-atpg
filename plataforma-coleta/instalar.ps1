<#
.SYNOPSIS
  Instala tudo o que a v1 da coleta precisa: ambiente Python, dependências, Ollama e o modelo local.
.EXAMPLE
  .\instalar.ps1                        # escolhe o modelo pelo hardware detectado (GPU/VRAM, RAM, núcleos)
  .\instalar.ps1 -Modelo qwen3.5:4b     # força um modelo específico
#>
param(
  [string]$Modelo = "",
  [switch]$SemModelo
)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$env:PYTHONIOENCODING = "utf-8"

function Passo($texto) { Write-Host "`n==> $texto" -ForegroundColor Cyan }

Passo "Python"
$python = Get-Command python -ErrorAction SilentlyContinue
if (-not $python) {
  winget install --id Python.Python.3.13 -e --silent --accept-source-agreements --accept-package-agreements
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "User") + ";" + [Environment]::GetEnvironmentVariable("Path", "Machine")
}
python -c "import sys; assert sys.version_info >= (3, 11), sys.version; print(sys.version)"

Passo "Ambiente virtual e dependências"
# Fora do OneDrive, para não sincronizar milhares de arquivos.
$venv = "$env:LOCALAPPDATA\RadarTech\venv"
if (-not (Test-Path "$venv\Scripts\python.exe")) { python -m venv $venv }
& "$venv\Scripts\python.exe" -m pip install --upgrade pip --quiet
& "$venv\Scripts\python.exe" -m pip install -r requirements.txt --quiet
Write-Host "Dependências instaladas."

Passo "Hardware e modelo"
$recomendado = (& "$venv\Scripts\python.exe" -m radar.hardware --recomendar).Trim()
& "$venv\Scripts\python.exe" -m radar.hardware --resumo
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
}
Write-Host "`nPronto. Inicie com .\iniciar.ps1" -ForegroundColor Green
