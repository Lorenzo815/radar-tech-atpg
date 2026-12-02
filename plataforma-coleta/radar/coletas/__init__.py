from . import eventos, licitacoes, noticias

COLETAS = {
    "licitacoes": licitacoes.coletar,
    "noticias": noticias.coletar,
    "eventos": eventos.coletar,
}
