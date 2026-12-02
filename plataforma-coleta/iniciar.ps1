<#
.SYNOPSIS
  Inicia o Ollama (se preciso) e a página local da coleta em http://127.0.0.1:8765
#>
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$python = "$env:LOCALAPPDATA\RadarTech\venv\Scripts\python.exe"
if (-not (Test-Path $python)) { throw "Rode .\instalar.ps1 primeiro." }
$env:PYTHONDONTWRITEBYTECODE = "1"

try { Invoke-RestMethod http://127.0.0.1:11434/api/version -TimeoutSec 3 | Out-Null }
catch {
  $ollama = "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe"
  if (-not (Test-Path $ollama)) { $ollama = (Get-Command ollama).Source }
  Start-Process $ollama -ArgumentList serve -WindowStyle Hidden
  Start-Sleep 3
}

& $python -m radar @args
