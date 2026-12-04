"""Detecção de hardware (Windows e Linux) e catálogo de modelos locais com recomendação.

Tamanhos conferidos na biblioteca oficial do Ollama em 04/12/2026 (quantização padrão Q4_K_M).
"""

from __future__ import annotations

import ctypes
import json
import os
import platform
import re
import shutil
import subprocess
import sys
from pathlib import Path

# necessidade_gb ≈ pesos + cache de contexto (~8 mil tokens) + folga do runtime.
CATALOGO: list[dict] = [
    {"tag": "qwen3.8:27b", "nome": "Qwen3.8 27B", "parametros": "27B denso", "tamanho_gb": 18, "necessidade_gb": 21,
     "think": False, "qualidade": 5, "nota": "Melhor qualidade local; feito para GPUs de 24 GB (RTX 3090/4090)."},
    {"tag": "gpt-oss:20b", "nome": "gpt-oss 20B", "parametros": "21B MoE (3,6B ativos)", "tamanho_gb": 14, "necessidade_gb": 16,
     "think": "low", "qualidade": 4, "nota": "Bom equilíbrio; MoE roda razoavelmente em CPU com RAM sobrando (lento)."},
    {"tag": "qwen3.6:27b", "nome": "Qwen3.6 27B", "parametros": "27B denso", "tamanho_gb": 18, "necessidade_gb": 21,
     "think": False, "qualidade": 4, "nota": "Geração anterior do 27B; prefira o Qwen3.8."},
    {"tag": "qwen3.5:9b", "nome": "Qwen3.5 9B", "parametros": "9B denso", "tamanho_gb": 6.6, "necessidade_gb": 8,
     "think": False, "qualidade": 3, "nota": "Para notebooks e GPUs de 8 GB."},
    {"tag": "qwen3.5:4b", "nome": "Qwen3.5 4B", "parametros": "4B denso", "tamanho_gb": 3.4, "necessidade_gb": 5,
     "think": False, "qualidade": 2, "nota": "GPUs de 6 GB ou máquinas com pouca RAM. Em CPU não é mais rápido que o gpt-oss e às vezes omite o trecho de evidência."},
    {"tag": "qwen3.5:2b", "nome": "Qwen3.5 2B", "parametros": "2B denso", "tamanho_gb": 2.7, "necessidade_gb": 4,
     "think": False, "qualidade": 1, "nota": "Máquinas modestas; só para testes."},
]


def _executar(comando: list[str], timeout: int = 10) -> str:
    try:
        return subprocess.run(comando, capture_output=True, text=True, timeout=timeout, check=False).stdout
    except (OSError, subprocess.SubprocessError):
        return ""


def _ram_gb() -> float:
    if os.name == "nt":
        class Status(ctypes.Structure):
            _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong), ("ullTotalPhys", ctypes.c_ulonglong),
                        ("ullAvailPhys", ctypes.c_ulonglong), ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                        ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong), ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]
        status = Status()
        status.dwLength = ctypes.sizeof(Status)
        ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status))
        return status.ullTotalPhys / 1024**3
    try:
        for linha in Path("/proc/meminfo").read_text().splitlines():
            if linha.startswith("MemTotal:"):
                return int(linha.split()[1]) / 1024**2
    except OSError:
        pass
    try:
        return os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 1024**3
    except (ValueError, OSError, AttributeError):
        return 0.0


def _gpus_nvidia() -> list[dict]:
    exe = shutil.which("nvidia-smi") or (r"C:\Windows\System32\nvidia-smi.exe" if os.name == "nt" and Path(r"C:\Windows\System32\nvidia-smi.exe").exists() else None)
    if not exe:
        return []
    saida = _executar([exe, "--query-gpu=name,memory.total", "--format=csv,noheader,nounits"])
    gpus = []
    for linha in saida.strip().splitlines():
        partes = [p.strip() for p in linha.split(",")]
        if len(partes) == 2 and partes[1].replace(".", "").isdigit():
            gpus.append({"nome": partes[0], "vram_gb": round(float(partes[1]) / 1024, 1), "fabricante": "NVIDIA", "metodo": "nvidia-smi"})
    return gpus


def _gpus_windows_registro() -> list[dict]:
    """AdapterRAM do WMI trava em 4 GB; o registro do driver (qwMemorySize) traz o valor real para AMD, Intel e NVIDIA."""
    import winreg

    gpus = []
    base = r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}"
    try:
        classe = winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, base)
    except OSError:
        return []
    for i in range(64):
        try:
            sub = winreg.EnumKey(classe, i)
        except OSError:
            break
        try:
            chave = winreg.OpenKey(classe, sub)
            nome = winreg.QueryValueEx(chave, "DriverDesc")[0]
            memoria = winreg.QueryValueEx(chave, "HardwareInformation.qwMemorySize")[0]
        except OSError:
            continue
        if isinstance(memoria, bytes):
            memoria = int.from_bytes(memoria, "little")
        vram = memoria / 1024**3
        if vram >= 1:
            fabricante = "NVIDIA" if "nvidia" in nome.lower() else "AMD" if re.search(r"amd|radeon", nome, re.I) else "Intel" if "intel" in nome.lower() else "?"
            gpus.append({"nome": nome, "vram_gb": round(vram, 1), "fabricante": fabricante, "metodo": "registro do Windows"})
    return gpus


def _gpus_linux_amd() -> list[dict]:
    gpus = []
    for arquivo in Path("/sys/class/drm").glob("card*/device/mem_info_vram_total"):
        try:
            vram = int(arquivo.read_text().strip()) / 1024**3
        except (OSError, ValueError):
            continue
        if vram >= 1:
            nome = _executar(["cat", str(arquivo.parent / "product_name")]).strip() or "GPU AMD"
            gpus.append({"nome": nome, "vram_gb": round(vram, 1), "fabricante": "AMD", "metodo": "sysfs (amdgpu)"})
    return gpus


def detectar() -> dict:
    gpus = _gpus_nvidia()
    if not gpus:
        if os.name == "nt":
            gpus = _gpus_windows_registro()
        elif sys.platform.startswith("linux"):
            gpus = _gpus_linux_amd()
    # Ollama acelera NVIDIA (CUDA) e AMD (ROCm/Vulkan); GPUs integradas Intel compartilham a RAM e não contam.
    utilizaveis = [g for g in gpus if g["fabricante"] in ("NVIDIA", "AMD")]
    apple = sys.platform == "darwin" and platform.machine() == "arm64"
    ram = round(_ram_gb(), 1)
    return {
        "sistema": f"{platform.system()} {platform.release()}",
        "cpu": platform.processor() or platform.machine(),
        "nucleos": os.cpu_count() or 1,
        "ram_gb": ram,
        "gpus": gpus,
        "vram_gb": round(ram * 0.65, 1) if apple else max((g["vram_gb"] for g in utilizaveis), default=0.0),
        "memoria_unificada": apple,
    }


def avaliar(modelo: dict, hw: dict) -> dict:
    vram, ram = hw["vram_gb"], hw["ram_gb"]
    if vram >= modelo["necessidade_gb"]:
        return {"encaixe": "gpu", "rotulo": "Cabe inteiro na GPU", "velocidade": "rápido (segundos por item)"}
    if vram >= 4 and vram + ram * 0.5 >= modelo["necessidade_gb"]:
        return {"encaixe": "parcial", "rotulo": "GPU + CPU (parte na RAM)", "velocidade": "médio"}
    if ram * 0.7 >= modelo["necessidade_gb"]:
        if "MoE" in modelo["parametros"]:
            velocidade = "lento (≈1–3 min por item; medido com gpt-oss em CPU de 8 núcleos)"
        elif modelo["tamanho_gb"] < 5:
            velocidade = "lento (≈1,5–2 min por item; medido com qwen3.5:4b em CPU de 8 núcleos)"
        else:
            velocidade = "muito lento (vários min por item)"
        return {"encaixe": "cpu", "rotulo": "Só CPU", "velocidade": velocidade}
    return {"encaixe": "nao", "rotulo": "Não cabe nesta máquina", "velocidade": "—"}


def recomendar(hw: dict) -> str:
    """Maior qualidade que cabe inteira na GPU. Sem GPU, o gpt-oss (MoE, 3,6B ativos) teve a mesma velocidade
    que o qwen3.5:4b em CPU (medido: ~1,5–2,5 min por notícia em 8 núcleos) com mais qualidade; precisa de RAM."""
    na_gpu = [m for m in CATALOGO if avaliar(m, hw)["encaixe"] == "gpu"]
    if na_gpu:
        return max(na_gpu, key=lambda m: (m["qualidade"], m["tamanho_gb"]))["tag"]
    if hw["ram_gb"] >= 24:
        return "gpt-oss:20b"
    return "qwen3.5:4b" if hw["ram_gb"] >= 8 else "qwen3.5:2b"


def info_modelo(tag: str) -> dict | None:
    return next((m for m in CATALOGO if m["tag"] == tag), None)


def think_para(tag: str, raciocinio: str = "low"):
    """gpt-oss aceita níveis (low/medium/high); para os demais, desligar o 'thinking' deixa a saída JSON mais estável e rápida."""
    modelo = info_modelo(tag)
    if tag.startswith("gpt-oss"):
        return raciocinio
    if modelo is not None or tag.startswith("qwen"):
        return False
    return None


if __name__ == "__main__":
    hw = detectar()
    if "--recomendar" in sys.argv:
        print(recomendar(hw))
    elif "--resumo" in sys.argv:
        gpus = "; ".join(f"{g['nome']} {g['vram_gb']} GB" for g in hw["gpus"]) or "nenhuma dedicada"
        print(f"{hw['sistema']} · {hw['nucleos']} núcleos · {hw['ram_gb']} GB RAM · GPU: {gpus}")
    else:
        print(json.dumps({"hardware": hw, "recomendado": recomendar(hw),
                          "modelos": [{**m, **avaliar(m, hw)} for m in CATALOGO]}, ensure_ascii=False, indent=2))
