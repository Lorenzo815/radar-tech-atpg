"""Radar Tech · plataforma de coleta (v1 local)."""

import warnings

# urllib3 (via trafilatura) avisa sobre SOCKS ao ser importado; não usamos proxy SOCKS.
warnings.filterwarnings("ignore", message="SOCKS support in urllib3")
