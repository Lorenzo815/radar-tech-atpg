"""Gera a apresentação técnica da coleta do Radar Tech.

    python apresentacao/gerar.py           # radar-coleta-v1.html (autocontida: CSS, JS e imagens embutidos)
    python apresentacao/gerar.py --pptx    # também radar-coleta-v1.pptx (cada slide renderizado + notas do apresentador)

O conteúdo fica neste arquivo (lista SLIDES); os diagramas são HTML/CSS gerados pelos ajudantes abaixo.
O PPTX usa o Playwright com o Edge ou o Chrome já instalados (pip install playwright python-pptx).
"""
from __future__ import annotations

import base64
import sys
from dataclasses import dataclass
from pathlib import Path

PASTA = Path(__file__).resolve().parent
RAIZ = PASTA.parent
SAIDA_HTML = PASTA / "radar-coleta-v1.html"
SAIDA_PPTX = PASTA / "radar-coleta-v1.pptx"
LARGURA, ALTURA = 1600, 900


def embutir(caminho: Path) -> str:
    tipo = "image/png" if caminho.suffix == ".png" else "image/jpeg"
    return f"data:{tipo};base64,{base64.b64encode(caminho.read_bytes()).decode()}"


LOGO = embutir(RAIZ / "radar" / "static" / "atpg-logo.png")
TELA_EXECUTAR = embutir(PASTA / "imagens" / "plataforma-executar.jpg")

# ---------------------------------------------------------------- ajudantes de diagrama

TIPOS = {
    "fonte": "Fonte",
    "coleta": "Coleta",
    "regra": "Regras",
    "ia": "IA local",
    "dado": "Acervo",
    "saida": "Entrega",
    "humano": "Pessoas",
}


@dataclass
class P:
    """Uma etapa de fluxo."""

    tipo: str
    titulo: str
    detalhe: str = ""
    itens: tuple[str, ...] = ()
    metrica: str = ""


def _etapa(p: P, i: int | None) -> str:
    num = f'<span class="etapa-num">{i}</span>' if i is not None else ""
    itens = "".join(f"<li>{x}</li>" for x in p.itens)
    return (
        f'<li class="etapa t-{p.tipo}" style="--i:{i or 0}"><div class="etapa-topo">{num}'
        f'<span class="etapa-tipo">{TIPOS[p.tipo]}</span></div><h4>{p.titulo}</h4>'
        + (f"<p>{p.detalhe}</p>" if p.detalhe else "")
        + (f"<ul>{itens}</ul>" if itens else "")
        + (f'<span class="etapa-metrica">{p.metrica}</span>' if p.metrica else "")
        + "</li>"
    )


def fluxo(passos: list[P], retorno: str = "", classe: str = "") -> str:
    partes = []
    for i, p in enumerate(passos, 1):
        if i > 1:
            partes.append('<li class="seta" aria-hidden="true"></li>')
        partes.append(_etapa(p, i))
    volta = f'<div class="retorno">{retorno}</div>' if retorno else ""
    return f'<div class="fluxo-caixa {classe}"><ol class="fluxo">{"".join(partes)}</ol>{volta}</div>'


def ramos(entrada: P, saidas: list[tuple[str, str, str, str]]) -> str:
    """saidas: (tipo, destaque, título, detalhe)."""
    estagio = {"hoje": "d-hoje", "próximo": "d-proximo", "depois": "d-depois"}
    lis = "".join(
        f'<li class="saida t-{t}"><strong>{f"<em class={estagio.get(d, chr(34) * 2)}>{d}</em> " if d else ""}{titulo}</strong><p>{det}</p></li>'
        for t, d, titulo, det in saidas
    )
    return (
        f'<div class="ramos"><ol class="fluxo">{_etapa(entrada, None)}</ol>'
        f'<div class="ramos-linha" aria-hidden="true"></div><ul class="ramos-saidas">{lis}</ul></div>'
    )


def raias(lista: list[tuple[str, str, str, list[tuple[str, str]]]]) -> str:
    """lista: (tipo, fase, título, [(chip, nota)])."""
    colunas = []
    for tipo, fase, titulo, chips in lista:
        c = "".join(f'<div class="chip">{t}{f"<small>{n}</small>" if n else ""}</div>' for t, n in chips)
        colunas.append(
            f'<div class="raia t-{tipo}"><div class="raia-titulo"><small>{fase}</small><strong>{titulo}</strong></div>{c}</div>'
        )
    return f'<div class="raias">{"".join(colunas)}</div>'


def funil(etapas: list[tuple[str, str]]) -> str:
    n = len(etapas)
    lis = "".join(
        f'<li style="width:{100 - i * 46 / max(n - 1, 1):.0f}%"><strong>{v}</strong><span>{r}</span></li>'
        for i, (v, r) in enumerate(etapas)
    )
    return f'<ol class="funil">{lis}</ol>'


def aneis(camadas: list[tuple[str, str]]) -> str:
    return '<div class="aneis">' + "".join(
        f'<div class="anel"><div>{r}<small>{d}</small></div></div>' for r, d in camadas
    ) + "</div>"


def kpis(itens: list[tuple[str, str]]) -> str:
    return '<div class="kpis">' + "".join(f'<div class="kpi"><strong>{v}</strong><span>{r}</span></div>' for v, r in itens) + "</div>"


def cartao(icone: str, titulo: str, corpo: str, selo: str = "") -> str:
    s = f'<span class="selo selo-{selo}">{ {"hoje": "hoje", "proximo": "próximo", "depois": "depois"}[selo] }</span>' if selo else ""
    ic = f'<span class="icone">{icone}</span>' if icone else ""
    return f'<article class="cartao">{s}{ic}<h3>{titulo}</h3>{corpo}</article>'


def faixa(titulo: str, itens: list[str]) -> str:
    return f'<div class="faixa"><strong>{titulo}</strong>' + "".join(f"<span>{x}</span>" for x in itens) + "</div>"


def tabela(cabecalho: list[str], linhas: list[list[str]], classe: str = "") -> str:
    th = "".join(f"<th>{c}</th>" for c in cabecalho)
    tr = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in linha) + "</tr>" for linha in linhas)
    return f'<table class="tabela {classe}"><thead><tr>{th}</tr></thead><tbody>{tr}</tbody></table>'


def legenda(tipos: list[str]) -> str:
    return '<div class="legenda">' + "".join(f'<span class="t-{t}"><i></i>{TIPOS[t]}</span>' for t in tipos) + "</div>"


def lista(itens: list[str]) -> str:
    return "<ul>" + "".join(f"<li>{x}</li>" for x in itens) + "</ul>"


@dataclass
class Slide:
    tema: str
    numero: str
    titulo: str
    lead: str
    corpo: str
    notas: str
    classe: str = ""


# ---------------------------------------------------------------- conteúdo

SLIDES: list[Slide] = [
    Slide(
        "escuro capa", "", "", "",
        f"""
<div class="capa-grade">
  <div class="capa-texto">
    <span class="capa-logo"><img src="{LOGO}" alt="ATPG"></span>
    <span class="numero">Radar Tech · Apresentação técnica</span>
    <h1 class="capa-titulo">Como coletamos<span>dados de tecnologia</span></h1>
    <p class="lead">Metodologia, fluxos de dados e próximos passos da plataforma de coleta v1 — notícias, eventos e
    licitações, de Ponta Grossa ao mundo.</p>
    <div class="capa-meta">
      <span class="pilula"><i></i>Só fontes públicas</span>
      <span class="pilula"><i></i>IA local, sem custo por token</span>
      <span class="pilula"><i></i>Evidência em cada campo</span>
      <span class="pilula"><i></i>Dezembro de 2026</span>
    </div>
  </div>
  <div class="radar" aria-hidden="true">
    <span class="alvo" style="left:50%;top:44%">Ponta Grossa</span>
    <span class="alvo" style="left:70%;top:34%">Curitiba</span>
    <span class="alvo" style="left:30%;top:66%">PNCP</span>
    <span class="alvo" style="left:76%;top:70%">Even3</span>
    <span class="alvo" style="left:24%;top:24%">confs.tech</span>
    <span class="alvo" style="left:58%;top:88%">Meetup</span>
    <span class="alvo" style="left:86%;top:50%">RSS</span>
  </div>
</div>""",
        "Apresentação da metodologia de coleta do Radar Tech da ATPG. Foco em como os dados são descobertos, baixados, "
        "estruturados, entendidos pela IA local, verificados e entregues. A plataforma v1 aparece brevemente no fim.",
    ),
    Slide(
        "claro", "01 · Objetivo", "O que o Radar Tech responde",
        "Encontrar, verificar e organizar o que acontece em tecnologia — com Ponta Grossa e os Campos Gerais no centro, "
        "sem perder Paraná, Brasil e mundo.",
        '<div class="grade3">'
        + cartao("📅", "Eventos", "<p>“Quais eventos de tecnologia acontecem nos Campos Gerais nos próximos 30 dias?”</p>", "hoje")
        + cartao("📰", "Notícias", "<p>“O que saiu esta semana sobre inovação e tecnologia em Ponta Grossa e no Paraná?”</p>", "hoje")
        + cartao("📑", "Licitações", "<p>“Quais compras públicas de TI estão com propostas abertas na região?”</p>", "hoje")
        + "</div>"
        + '<div class="grade2 estreito">'
        + cartao("🏛️", "Informações públicas", "<p>Editais, leis e programas de inovação nos diários oficiais.</p>", "depois")
        + cartao("🏢", "Novas empresas (CNPJ)", "<p>Empresas de tecnologia abertas por município, todo mês.</p>", "depois")
        + "</div>"
        + kpis([("58", "fontes padrão conferidas"), ("4", "abrangências: local → mundo"), ("3", "coleções ativas na v1"),
                ("US$ 0", "de IA por token (modelo local)"), ("US$ 10", "teto mensal (busca paga)")]),
        "Três coleções já funcionam na v1: eventos, notícias e licitações. Informações públicas e empresas (CNPJ) estão "
        "desenhadas para a v2. Restrições: só fontes públicas, IA local e orçamento de US$ 10 por mês para busca.",
    ),
    Slide(
        "suave", "02 · Princípios", "Seis regras que guiam toda a coleta", "",
        '<div class="grade3">'
        + cartao("🔓", "Só o que é público", "<p>Sem login, sem APIs internas e sem depender de parceria. O <code>robots.txt</code> é respeitado e a frequência é baixa.</p>")
        + cartao("🧭", "Descobrir ≠ entender", "<p>A coleta é determinística e barata. A IA entra depois, em tarefas pequenas com saída JSON validada.</p>")
        + cartao("🔎", "Evidência literal", "<p>Cada campo só fica se o trecho que o comprova aparece na fonte. Sem trecho: campo nulo ou item “revisar”.</p>")
        + cartao("🏠", "Tudo local", "<p>IA no próprio computador (Ollama), dados em arquivos. Nenhum dado privado sai da máquina.</p>")
        + cartao("🧾", "Auditável", "<p>Original guardado por hash, versão dos critérios em cada análise, cada tentativa da IA registrada.</p>")
        + cartao("🤝", "Pessoas no circuito", "<p>Critérios editáveis pela equipe; dúvidas vão para revisão de voluntários da ATPG.</p>")
        + "</div>",
        "Estes princípios explicam as escolhas técnicas: por que usamos sitemaps em vez de APIs internas, por que a IA "
        "precisa citar trechos, e por que tudo fica em arquivos auditáveis.",
    ),
    Slide(
        "escuro", "03 · Visão geral", "O pipeline em uma imagem",
        "Seis fases, da descoberta à entrega. Cada item carrega o caminho que percorreu.",
        raias([
            ("fonte", "1 · Descobrir", "Fontes", [("29 feeds RSS", "notícias, PG → mundo"), ("Meetup e agendas", "páginas públicas"),
                                                   ("confs.tech", "JSON aberto"), ("Sitemaps", "Even3 · Eventbrite"),
                                                   ("PNCP", "API de contratações"), ("Brave", "busca opcional, paga")]),
            ("coleta", "2 · Baixar", "Coleta educada", [("Host público + robots.txt", ""), ("Intervalo por domínio", "≥ 1,5 s"),
                                                         ("User-Agent identificado", "com contato"), ("Original salvo por hash", "brutos/")]),
            ("regra", "3 · Estruturar", "Dados e regras", [("JSON-LD schema.org", "sem IA"), ("Dados embutidos", "ex.: Sympla"),
                                                            ("RSS / API → campos", ""), ("Filtro por termos", "temas.yaml")]),
            ("ia", "4 · Entender", "IA local", [("Critérios versionados", ""), ("Justificativa → decisão", ""),
                                                ("Esquema JSON validado", "Pydantic"), ("Até 3 tentativas", "")]),
            ("humano", "5 · Verificar", "Evidência e revisão", [("Trecho literal por campo", ""), ("Só eventos futuros", "data real"),
                                                                 ("Sem prova → “revisar”", ""), ("Voluntários ATPG", "")]),
            ("saida", "6 · Guardar e entregar", "Acervo e destinos", [("Item + histórico", "itens/ · historico/"),
                                                                      ("Novas passadas", "o laço"), ("Exportador", "site · API · feeds")]),
        ])
        + legenda(["fonte", "coleta", "regra", "ia", "humano", "saida"])
        + '<p class="nota">O laço: itens geram <strong>novas passadas</strong> (revisitar, buscar o site oficial, seguir links) que voltam para a fase 1.</p>',
        "Visão geral: descobrir, baixar, estruturar, entender, verificar e entregar. As duas primeiras fases não usam IA. "
        "A IA só entra quando falta estrutura ou é preciso decidir relevância, e sempre com verificação depois.",
    ),
    Slide(
        "suave", "04 · Fontes", "De Ponta Grossa ao mundo, em quatro anéis",
        "Cada fonte tem uma abrangência. Ela decide a prioridade na fila da IA e aparece em cada item.",
        '<div class="aneis-caixa">'
        + aneis([("Mundo", "8 feeds · confs.tech"), ("Brasil", "9 feeds · Even3 · Eventbrite"),
                 ("Paraná", "4 feeds · Meetup Curitiba"), ("Ponta Grossa", "8 feeds · Meetup · UEPG · PNCP")])
        + "<div>"
        + tabela(["Coleção", "Fontes padrão", "Método"], [
            ["Notícias", "<strong>29</strong> feeds", "RSS/Atom · 8 locais, 4 do Paraná, 9 do Brasil, 8 do mundo (inglês resumido em português)"],
            ["Eventos", "<strong>12</strong> fontes · 9 ligadas", "Meetup ×4 (JSON-LD), confs.tech ×2 (JSON), sitemaps ×3, agendas ×3 (IA)"],
            ["Licitações", "<strong>17</strong> fontes", "PNCP por município (Campos Gerais) e UF · Ponta Grossa ligada"],
        ])
        + '<p class="nota" style="margin-top:14px">Bônus de abrangência na pontuação das notícias: <strong>local +6 · Paraná +4 · Brasil +2 · mundo 0</strong>. '
          "Todas as fontes foram testadas: respondem e o robots.txt permite. Novas fontes são validadas antes de salvar.</p>"
        + "</div></div>",
        "As fontes são organizadas por abrangência. Isso permite priorizar o local sem ignorar o que acontece no Brasil e "
        "no mundo. Fontes podem ser adicionadas pela própria página e são validadas antes de entrar.",
    ),
    Slide(
        "claro", "05 · Coleta educada", "Como cada página é baixada",
        "Todo download passa pelo mesmo navegador da coleta — inclusive os enviados pela comunidade no futuro.",
        fluxo([
            P("fonte", "URL candidata", "De um feed, sitemap, listagem, API ou nova passada."),
            P("regra", "Host público?", "Bloqueia endereços privados e locais (proteção contra SSRF)."),
            P("regra", "robots.txt", "Lido e guardado por domínio; 401/403 bloqueia tudo daquele site."),
            P("coleta", "Intervalo por domínio", "Pelo menos 1,5 s entre pedidos ao mesmo site."),
            P("coleta", "GET identificado", "User-Agent RadarTechATPG com contato; nova tentativa em 429 e 5xx."),
            P("dado", "Original por hash", "Conteúdo guardado uma vez; registro com URL, data e quem descobriu."),
        ])
        + '<div class="grade3">'
        + cartao("⏱️", "Cache de sitemaps", "<p>Listas de eventos baixadas no máximo a cada 24 h.</p>")
        + cartao("🔁", "Revisita com calma", "<p>Páginas de plataforma só voltam depois de 14 dias.</p>")
        + cartao("🚫", "Visita definitiva", "<p>Evento encerrado, página removida (404) ou fora do tema não é visitado de novo.</p>")
        + "</div>",
        "O navegador da coleta é o mesmo para todas as coleções: verifica se o host é público, respeita robots.txt, "
        "espaça os pedidos e se identifica. O conteúdo original é guardado por hash para auditoria.",
    ),
    Slide(
        "claro", "06 · Notícias", "Fluxo de notícias",
        "Muitas notícias entram; poucas chegam à IA — as mais relevantes e mais locais primeiro.",
        legenda(["fonte", "regra", "ia", "saida"])
        + fluxo([
            P("fonte", "Feeds RSS", "Até N entradas por feed, por abrangência escolhida na execução.", metrica="29 feeds"),
            P("regra", "Deduplicar", "ID estável pela URL; já analisada fica de fora (salvo “Reanalisar”)."),
            P("regra", "Filtro por termos", "Título e resumo com termo de temas.yaml (pt/en) ou termos extras.", metrica="62 passaram · 04/12"),
            P("regra", "Pontuação", "Termos encontrados + territórios citados + bônus de abrangência."),
            P("ia", "Análise", "Justificativa, decisão, tipo, temas, territórios, trecho e próximos passos.", metrica="5 por execução"),
            P("regra", "Verificação", "O trecho de tecnologia existe no texto? Senão, a frase com o termo; senão “revisar”."),
            P("saida", "Item + passadas", "Resumo em português, status e novas passadas sugeridas."),
        ], "Feeds só de tecnologia (Tecnoblog, Olhar Digital, MIT Tech Review…) <strong>pulam o filtro de termos</strong>; os em inglês são resumidos em português."),
        "Notícias: o filtro por regras reduz o volume; a pontuação ordena; a IA analisa poucas por execução porque em CPU "
        "cada análise leva um a dois minutos. A verificação exige trecho literal de tecnologia.",
    ),
    Slide(
        "suave", "07 · Decisão", "Como uma notícia é classificada",
        "Critério editável: basta atender a <strong>um</strong> item de “relevante” e a <strong>nenhum</strong> de “não relevante”. A justificativa vem antes da decisão.",
        ramos(
            P("ia", "Análise da IA", "Lê o texto, aplica os critérios da versão atual e escreve a justificativa.",
              ("relevante_se", "nao_relevante_se", "versão do critério")),
            [
                ("regra", "✓", "relevante", "A IA decidiu relevante <em>e</em> há trecho de tecnologia que existe literalmente no texto."),
                ("humano", "?", "revisar", "A IA disse relevante, mas não há trecho comprovável. Um voluntário decide."),
                ("dado", "✗", "irrelevante", "Assunto principal fora do critério (polícia, clima, política, esportes…), com justificativa."),
                ("dado", "…", "não analisada", "Passou no filtro, mas ficou além do limite de chamadas de IA desta execução."),
            ],
        )
        + faixa("Por que assim", ["A justificativa primeiro reduz decisões impulsivas do modelo", "Notícia que só cita “redes sociais” de passagem não vira tecnologia",
                                   "Mudou o critério? “Reanalisar” aplica aos itens antigos"]),
        "Cada notícia termina em um de quatro estados. Relevante exige prova literal. Revisar existe para que a IA nunca "
        "publique sozinha algo que não consegue comprovar.",
    ),
    Slide(
        "claro", "08 · Eventos", "Eventos: quatro caminhos de descoberta",
        "Primeiro dados estruturados (sem IA); a IA só entra em páginas sem estrutura.",
        '<div class="grade4">'
        + cartao("👥", "Meetup", "<p>Busca pública por cidade na categoria Tecnologia (PG, Curitiba, São Paulo, online). JSON-LD; horário UTC convertido para Brasília.</p>", "hoje")
        + cartao("🌍", "confs.tech", "<p>Conferências do mundo em JSON aberto, por ano e por 25 temas. Uma fonte para Brasil + online e outra para o mundo.</p>", "hoje")
        + cartao("🎟️", "Plataformas", "<p>Even3 e Eventbrite pelo sitemap público. Sympla pronto, mas desligado (sitemap parado desde 15/04/2026).</p>", "hoje")
        + cartao("🏫", "Agendas", "<p>UEPG (IA extrai). Sebrae PR e Linux Foundation desligadas: sem estrutura, custam IA em CPU.</p>", "hoje")
        + "</div>"
        + fluxo([
            P("coleta", "Página do evento", "Baixada pelo navegador da coleta."),
            P("regra", "Dados estruturados?", "JSON-LD schema.org/Event ou dados embutidos (Sympla).", ("sem IA",)),
            P("ia", "Senão, IA extrai", "Campos + links de eventos em listagens (até 2 gerações).", ("com evidência",)),
            P("regra", "Normalizar", "Fuso de Brasília, formato, preço, cidade, abrangência."),
            P("dado", "ID estável", "Nome + data + cidade: a mesma fonte não duplica; fontes se somam."),
            P("saida", "Status", "agendado · em análise · encerrado · cancelado."),
        ], classe="compacto"),
        "Eventos combinam quatro caminhos. Meetup e confs.tech já vêm filtrados por tecnologia. Plataformas exigem "
        "seleção cuidadosa. Agendas institucionais precisam da IA, que é cara em CPU.",
    ),
    Slide(
        "suave", "09 · Seleção", "Sitemaps: do volume ao que interessa",
        "As plataformas montam as listagens por JavaScript, mas publicam sitemaps para buscadores. Lemos o sitemap e visitamos pouco.",
        '<div class="grade2 meio">'
        + "<div>"
        + funil([("36.933", "páginas de evento nos sitemaps (Sympla, Even3, Eventbrite)"),
                 ("945", "com termo de tecnologia no endereço, ainda não vistas"),
                 ("36", "visitadas nesta execução (metade com cidades do Paraná)"),
                 ("16", "eventos futuros salvos, sem IA")])
        + '<p class="nota centro">Execução de teste de 04/12/2026: 14 já encerrados, 4 removidos (404) e 2 fora do tema ficaram de fora.</p>'
        + "</div>"
        + '<div class="pilha">'
        + cartao("🎯", "Lista estrita de termos", "<p>IA, programação, dados, cloud, hackathon… “Simpósio”, “networking” e “inovação” sozinhos não bastam: as plataformas misturam saúde, direito e vendas.</p>")
        + cartao("📍", "Local primeiro, depois o mais novo", "<p>Metade das visitas vai para endereços com cidades do Paraná; o resto para os IDs mais recentes (o sitemap não traz a data).</p>")
        + cartao("✅", "Só entra o que é real", "<p>Evento futuro, com data real (até 2 anos) e termo de tecnologia no nome ou na descrição.</p>")
        + "</div></div>",
        "Exemplo real: de quase 37 mil URLs, menos de mil têm termo de tecnologia no endereço. Visitamos 36 e salvamos 16 "
        "eventos futuros, sem IA e sem falsos positivos de saúde ou vendas.",
    ),
    Slide(
        "claro", "10 · Licitações", "Fluxo de licitações",
        "Fonte oficial e estruturada (PNCP): regras fazem a maior parte; a IA decide só o que é ambíguo.",
        fluxo([
            P("fonte", "PNCP", "Contratações com propostas abertas, por município ou UF.", metrica="17 fontes"),
            P("regra", "Regras no objeto", "Termos fortes de TI, termos fracos (sistema, plataforma, câmeras) ou nenhum."),
            P("ia", "IA nas ambíguas", "Decide e justifica; também confirma as de tecnologia, até o limite."),
            P("regra", "Trecho literal", "Para virar tecnologia, a IA cita o objeto; senão vale a regra e vai para “revisar”."),
            P("coleta", "Anexos do edital", "Busca os arquivos do processo (opcional)."),
            P("saida", "Item", "Órgão, valor, prazos, modalidade e nº de controle PNCP."),
        ])
        + '<div class="grade3">'
        + cartao("🟢", "tecnologia", "<p>Termo forte no objeto. Ex.: “licenças de software de gestão”.</p>")
        + cartao("🟡", "ambígua", "<p>Só termos fracos. Ex.: “sistema de câmeras de monitoramento” — a IA decide.</p>")
        + cartao("⚪", "fora do tema", "<p>Nenhum termo. Ex.: “material de limpeza”. Não gasta IA.</p>")
        + "</div>"
        + '<p class="nota">Exemplos ilustrativos. “Sistema de registro de preços” é removido antes das regras (é modalidade, não tecnologia).</p>',
        "Licitações têm fonte oficial, então a maior parte é resolvida por regras sobre o objeto. A IA só olha o que é "
        "ambíguo e, de novo, precisa citar o trecho.",
    ),
    Slide(
        "escuro", "11 · IA local", "Anatomia de uma chamada de IA",
        "Tarefas pequenas, saída em JSON com esquema, e repetição automática quando o modelo erra.",
        fluxo([
            P("dado", "Entrada", "Texto da fonte (limitado) + critérios na versão atual."),
            P("ia", "Prompt da tarefa", "Uma tarefa só; esquema JSON; justificativa antes da decisão."),
            P("ia", "Ollama local", "Modelo escolhido pelo hardware; saída limitada e estruturada."),
            P("regra", "Validação", "Pydantic: tipos, listas limitadas e valores padrão tolerantes."),
            P("dado", "Registro", "Cada tentativa em execucoes-ia/: tokens, tempo e erro."),
        ], "JSON inválido, laço de repetição ou Ollama ocupado? <strong>Até 3 tentativas</strong>: temperatura 0 → 0,3 → 0,6, nova semente e um lembrete do erro.")
        + '<div class="grade2 meio">'
        + tabela(["Hardware detectado", "Modelo sugerido", "Tamanho"], [
            ["GPU de 24 GB", "qwen3.8:27b", "18 GB"], ["GPU de 16 GB", "gpt-oss:20b", "14 GB"], ["GPU de 8 GB (notebook)", "qwen3.5:9b", "6,6 GB"],
            ["Só CPU, RAM ≥ 24 GB", "gpt-oss:20b", "14 GB"], ["Só CPU, pouca RAM", "qwen3.5:4b ou 2b", "3,4 / 2,7 GB"],
        ], "clara")
        + '<div class="pilha">'
        + cartao("⏱️", "Medido em CPU (16 núcleos)", "<p>~1,5–2,5 min por notícia com gpt-oss:20b. O qwen3.5:4b levou 84–118 s: mesma velocidade, menos qualidade.</p>")
        + cartao("🖥️", "Detecção automática", "<p>NVIDIA, AMD (Linux) e RAM, no Windows e no Linux; a página mostra todos os modelos e a sugestão.</p>")
        + "</div></div>",
        "Cada chamada de IA é pequena e validada. As falhas estocásticas do modelo, como JSON quebrado ou repetição, são "
        "tratadas com até três tentativas variando temperatura e semente. O modelo é escolhido pelo hardware.",
    ),
    Slide(
        "suave", "12 · Verificação", "Evidência literal: a regra contra a invenção",
        "A IA devolve cada campo com o trecho que o comprova. Só fica o que aparece na página.",
        '<div class="evidencia">'
        '<div class="texto"><small>Trecho da página (exemplo ilustrativo)</small>'
        "<mark>Global Game Jam Ponta Grossa</mark> — venha criar um jogo em 48 horas! "
        "Começa em <mark>29 de janeiro de 2027</mark>, às 18h, no <mark>Parque Tecnológico</mark>. "
        "Inscrições gratuitas pelo site. Traga seu notebook e sua equipe.</div>"
        '<div class="ponte">→</div>'
        '<div class="campos">'
        '<div class="campo"><b>✓</b><code>event_name: Global Game Jam Ponta Grossa</code><span>trecho encontrado</span></div>'
        '<div class="campo"><b>✓</b><code>start_date: 2027-01-29</code><span>“29 de janeiro de 2027”</span></div>'
        '<div class="campo"><b>✓</b><code>venue_name: Parque Tecnológico</code><span>trecho encontrado</span></div>'
        '<div class="campo falha"><b>✗</b><code>end_time: 22:00</code><span>não está na página → campo descartado</span></div>'
        '<div class="campo falha"><b>✗</b><code>organizer_name: Sebrae</code><span>inventado pelo modelo → nulo</span></div>'
        "</div></div>"
        + faixa("Onde vale", ["Campos de eventos extraídos pela IA", "Notícia só é “relevante” com trecho de tecnologia literal",
                              "Licitação só vira tecnologia citando o objeto", "JSON-LD: a evidência é o próprio dado estruturado",
                              "Comparação sem acento e sem diferença de maiúsculas"]),
        "Esta é a principal proteção contra alucinação: o modelo pode errar, mas um campo sem trecho comprovável não é "
        "salvo. Em notícias e licitações, a falta de prova manda o item para revisão humana.",
    ),
    Slide(
        "claro", "13 · Novas passadas", "O laço que amplia a cobertura",
        "Cada item pode gerar novas coletas — por regras (gatilhos) ou por sugestão da IA, sempre com o motivo e a origem.",
        fluxo([
            P("dado", "Item salvo", "Evento, notícia ou licitação com dados e fontes."),
            P("regra", "Gatilhos", "Regras em gatilhos.yaml observam sinais do item."),
            P("ia", "Próximos passos", "A IA sugere coletas, citando o trecho que justifica."),
            P("dado", "Fila com dedupe", "tarefas/fila.jsonl: pendente ou removida; não repete."),
            P("humano", "Revisão", "Na página: ver a origem, remover ou restaurar."),
            P("coleta", "Execução (v2)", "Com orçamento e limite de gerações."),
        ], "Cada passada volta para a fase 1 como <strong>nova URL ou nova busca</strong> — e guarda o item que a originou.")
        + '<div class="grade4">'
        + cartao("", "evento-sem-data", "<p>Revisitar a página em 1, 3, 7, 14 e 30 dias.</p>")
        + cartao("", "evento-só-plataforma", "<p>Buscar o site oficial do evento.</p>")
        + cartao("", "listagem de agenda", "<p>Cada link de evento vira página a visitar (até 2 gerações).</p>")
        + cartao("", "notícia → consultar_api", "<p>Ex.: “Banco Central do Paraguai”, com o trecho da notícia que motivou.</p>")
        + "</div>",
        "As novas passadas fazem a coleta crescer a partir do que já foi encontrado. Na v1 elas ficam numa fila revisável; "
        "na v2 serão executadas automaticamente com orçamento.",
    ),
    Slide(
        "claro", "14 · Dados", "Anatomia de um item",
        "Um item é um arquivo JSON com os dados, as fontes que comprovam cada campo e a explicação da relevância.",
        '<div class="grade2 codigo-grade">'
        '<pre class="codigo">{\n'
        '  <b>"item_id"</b>: <i>"evento-c-3-global-game-jam-2-…"</i>,<mark>1</mark>\n'
        '  <b>"status"</b>: <i>"scheduled"</i>,\n'
        '  <b>"abrangencia"</b>: <i>"brasil"</i>,<mark>2</mark>\n'
        '  <b>"data"</b>: {\n'
        '    <b>"event_name"</b>: <i>"C. 3 Global Game Jam 2"</i>,\n'
        '    <b>"start_date"</b>: <i>"2027-01-29"</i>,\n'
        '    <b>"city"</b>: <i>"Recife"</i>, <b>"format"</b>: <i>"physical"</i>\n'
        "  },\n"
        '  <b>"sources"</b>: [{<mark>3</mark>\n'
        '    <b>"url"</b>: <i>"https://www.even3.com.br/c-3-global-…"</i>,\n'
        '    <b>"source_type"</b>: <i>"registration_platform"</i>,\n'
        '    <b>"metodo"</b>: <i>"json-ld"</i>,\n'
        '    <b>"facts"</b>: { <b>"start_date"</b>: <i>"json-ld"</i>, … },\n'
        '    <b>"discovered_by"</b>: <i>"sitemap: Even3"</i>\n'
        "  }],\n"
        '  <b>"relevancia"</b>: {<mark>4</mark>\n'
        '    <b>"metodo"</b>: <i>"termos (json-ld, sem IA)"</i>,\n'
        '    <b>"termos"</b>: [<i>"tecnologia"</i>, <i>"game jam"</i>],\n'
        '    <b>"criterios_versao"</b>: <i>"b295377e"</i>\n'
        "  },\n"
        '  <b>"schema_version"</b>: <i>"eventos@1"</i><mark>5</mark>\n'
        "}</pre>"
        '<div class="anotacoes">'
        '<div class="anotacao"><b>1</b><p><strong>ID estável</strong> de nome + data + cidade: o mesmo evento visto em várias fontes vira um item só, com as fontes somadas.</p></div>'
        '<div class="anotacao"><b>2</b><p><strong>Abrangência</strong> calculada pelo local do evento ou herdada da fonte.</p></div>'
        '<div class="anotacao"><b>3</b><p><strong>Cada fonte</strong> guarda o método, os campos que comprovou e quem a descobriu (sitemap, listagem, busca, comunidade).</p></div>'
        '<div class="anotacao"><b>4</b><p><strong>Relevância explicada</strong>: método, termos ou justificativa da IA, e a versão do critério usada.</p></div>'
        '<div class="anotacao"><b>5</b><p><strong>Esquema versionado</strong>; cada mudança de campo vai para <code>historico/</code> com data.</p></div>'
        "</div></div>",
        "Exemplo real coletado do Even3 no teste de 04/12. O item guarda de onde veio cada campo e por que ele é considerado "
        "relevante, o que permite auditar e explicar qualquer dado publicado.",
    ),
    Slide(
        "suave", "15 · Acervo", "O acervo: tudo em arquivos, nada escondido",
        "Sem banco de dados. Uma pasta que pode ser copiada, versionada e consultada (DuckDB no planejamento).",
        '<div class="grade2 meio">'
        '<ul class="arvore">'
        "<li><code>brutos/</code><span>Conteúdo original de cada download, por hash (HTML, JSON, XML)</span></li>"
        "<li><code>documentos/</code><span>Registro de cada download: URL, data, coleção e quem descobriu</span></li>"
        "<li><code>itens/&lt;coleção&gt;/</code><span>Estado atual de cada item (JSON)</span></li>"
        "<li><code>historico/&lt;coleção&gt;/</code><span>Cada mudança de campo, com data</span></li>"
        "<li><code>tarefas/fila.jsonl</code><span>Novas passadas: pendentes e removidas</span></li>"
        "<li><code>execucoes/</code><span>Execuções, contadores e logs ao vivo</span></li>"
        "<li><code>execucoes-ia/</code><span>Cada chamada e tentativa da IA: tokens, tempo, erro</span></li>"
        "<li><code>cache/</code><span>Sitemaps (24 h) e buscas</span></li>"
        "<li><code>estado/</code><span>Páginas de sitemap já visitadas</span></li>"
        "<li><code>config/ajustes.json</code><span>Fontes adicionadas, critérios e modelo padrão</span></li>"
        "</ul>"
        '<div class="pilha">'
        + cartao("✍️", "Escrita atômica", "<p>Arquivo temporário + troca: uma queda no meio nunca corrompe um item.</p>")
        + cartao("🧭", "Rastreabilidade ponta a ponta", "<p>Item → fonte → documento → original por hash → chamada de IA → versão do critério.</p>")
        + cartao("💾", "Onde fica", "<p>Windows: <code>%LOCALAPPDATA%\\RadarTech\\acervo</code><br>Linux: <code>~/.local/share/radartech/acervo</code><br>Fora do OneDrive; backup = copiar a pasta.</p>")
        + "</div></div>",
        "O acervo é apenas uma pasta de arquivos. Isso torna a auditoria simples: de qualquer item é possível chegar ao "
        "documento original e à chamada de IA que o analisou.",
    ),
    Slide(
        "claro", "16 · O que foi feito", "Uma semana, do site à coleta",
        "",
        '<ol class="tempo">'
        '<li class="marco"><time>28/11</time><h3>Site no ar</h3><ul><li>Next.js na Vercel, mobile primeiro</li><li>Agenda, páginas de evento, .ics e /api/eventos</li><li>Página de transparência</li><li>Dados do agente semanal</li></ul></li>'
        '<li class="marco"><time>02/12</time><h3>Desenho da plataforma</h3><ul><li>Docs 01–12: arquitetura, fontes, IA, dados, riscos</li><li>Decisões: tudo local, só público, Brave, voluntários</li><li>v1 local com execuções manuais</li></ul></li>'
        '<li class="marco"><time>04/12 · robustez</time><h3>IA robusta e configurável</h3><ul><li>Retentativas e esquemas tolerantes</li><li>Critérios editáveis com justificativa</li><li>Modelos pelo hardware</li><li>Progresso e log ao vivo</li></ul></li>'
        '<li class="marco"><time>04/12 · cobertura</time><h3>Cobertura e entrega</h3><ul><li>Fontes de PG ao mundo</li><li>Sitemaps de plataformas</li><li>Nova interface</li><li>Instaladores que reparam · doc 13</li></ul></li>'
        "</ol>"
        + kpis([("~2.600", "linhas de Python na coleta"), ("13", "documentos de desenho"), ("58", "fontes padrão testadas"),
                ("2", "sistemas: Windows e Linux"), ("0", "dependência de parceria ou API privada")]),
        "Linha do tempo do trabalho: site no ar em 28/11, desenho completo em 02/12 e, em 04/12, a v1 ganhou robustez, "
        "cobertura de Ponta Grossa ao mundo e instaladores para Windows e Linux.",
    ),
    Slide(
        "escuro", "17 · Plataforma v1", "A plataforma, em poucas palavras",
        "Uma página local para disparar coletas, acompanhar e auditar. Ela existe para servir à metodologia.",
        '<div class="grade2 tela-grade">'
        f'<div class="tela"><div class="tela-barra"><i></i><i></i><i></i>127.0.0.1:8765 · Executar</div><img src="{TELA_EXECUTAR}" alt="Tela Executar da plataforma"></div>'
        '<div class="pilha">'
        + cartao("▶️", "Execuções manuais", "<p>Por coleção, com etapa, item atual, tempo estimado e log que continuam após recarregar a página.</p>")
        + cartao("🔍", "Resultados auditáveis", "<p>Resumo · Evidências · Todos os dados · Auditoria (mudanças e chamadas de IA).</p>")
        + cartao("⚙️", "Fontes e critérios na página", "<p>Adicionar e validar fontes; editar o critério de relevância; escolher o modelo.</p>")
        + cartao("🧰", "Instala e se repara", "<p>Windows e Linux: um comando instala, atualiza e confere a instalação.</p>")
        + "</div></div>",
        "A plataforma é apenas o meio. Ela permite rodar cada coleção, ver o progresso, revisar resultados com evidências e "
        "ajustar fontes e critérios sem editar arquivos.",
    ),
    Slide(
        "claro", "18 · Entrega", "Um exportador, muitos destinos",
        "O exportador é a única peça que leva dados para fora da máquina — aplicando a política de exibição de cada destino.",
        ramos(
            P("dado", "Exportador", "Lê o acervo, publica só campos verificados e sem dados pessoais.", ("política por destino",)),
            [
                ("saida", "hoje", "Site Radar Tech (Vercel)", "JSON em data/runs → deploy; agenda, páginas, /api/eventos e .ics por evento."),
                ("saida", "próximo", "Novas coleções no site", "data/&lt;coleção&gt; + /api/&lt;coleção&gt;: notícias e licitações no mesmo formato."),
                ("saida", "próximo", "Feeds, agenda e widget", "RSS por coleção, .ics por cidade e tema, “próximos eventos” no portal ATPG."),
                ("fonte", "depois", "Publicar sem deploy", "Vercel Blob ou R2 + revalidação sob demanda, quando publicarmos mais que semanalmente."),
                ("fonte", "depois", "Resumo semanal e dados abertos", "Newsletter, cards para Instagram (next/og) e CSV/Parquet mensal."),
            ],
        ),
        "Opções de entrega: hoje o site lê JSON no repositório. O próximo passo é o exportador da v1 gerar o mesmo formato, "
        "mais feeds e agenda. Publicação sem deploy e dados abertos vêm depois. Detalhes no doc 13.",
    ),
    Slide(
        "escuro", "19 · Integrações", "OpenAI: onde pode somar (opcional)",
        "A IA local continua sendo a base. A OpenAI entra como rota opcional, desligada por padrão e com teto de gasto.",
        '<div class="grade4">'
        + cartao("☁️", "Rota de IA em nuvem", "<p>Para máquinas sem GPU e segunda opinião nos itens “revisar”. Responses API com Structured Outputs: os mesmos esquemas.</p>")
        + cartao("🧲", "Embeddings", "<p>O mesmo evento com nomes diferentes; notícias sobre o mesmo fato; busca por significado no site.</p>")
        + cartao("💬", "Pergunte ao Radar", "<p>Perguntas em linguagem natural no site, respondidas só com dados publicados e links das fontes.</p>")
        + cartao("✍️", "Divulgação", "<p>Resumo semanal, legendas e tradução PT/EN, com revisão humana antes de publicar.</p>")
        + "</div>"
        + faixa("Proteções", ["Desligado por padrão", "Teto mensal com parada automática", "Só texto público",
                              "Evidência literal continua obrigatória", "Provedor trocável (Vercel AI Gateway)", "Nunca: acervo privado ou dados pessoais"]),
        "Onde a OpenAI pode ajudar sem mudar os princípios: velocidade em máquinas sem GPU, deduplicação por significado, "
        "um assistente no site e conteúdo de divulgação. Sempre opcional e com teto de custo.",
    ),
    Slide(
        "suave", "20 · Comunidade", "Contribuições: o que a coleta não achou",
        "Eventos pequenos muitas vezes só existem num post. A comunidade envia; o mesmo pipeline verifica.",
        legenda(["humano", "regra", "dado", "coleta", "saida"])
        + fluxo([
            P("humano", "Pessoa envia", "Página /contribuir: URL + dados opcionais."),
            P("regra", "Validação no site", "URL pública, anti-robô, limite por IP, sem upload."),
            P("dado", "Fila", "GitHub Issues privado, a mesma ferramenta da revisão."),
            P("coleta", "Mesmo pipeline", "robots.txt, JSON-LD, IA só se faltar estrutura, evidência."),
            P("humano", "Revisão", "Um voluntário aprova ou recusa com o motivo."),
            P("saida", "Publicado", "Com o selo “sugerido pela comunidade”."),
        ], "Domínios que aparecem muito nas contribuições viram <strong>sugestões de fontes novas</strong>.")
        + '<div class="grade3">'
        + cartao("📨", "O que pode ser enviado", lista(["Evento, notícia, licitação ou edital", "Fonte nova: agenda ou feed", "Correção de um item publicado"]))
        + cartao("🛡️", "Proteções", lista(["Sem upload de arquivos", "E-mail opcional, com consentimento (LGPD)", "Turnstile ou Vercel BotID"]))
        + cartao("🚀", "Organizadores", lista(["Publicar schema.org/Event (JSON-LD)", "O evento entra sem IA e com qualidade máxima"]))
        + "</div>",
        "Proposta de contribuições: um formulário no site alimenta uma fila de GitHub Issues privada. A plataforma importa "
        "essas sugestões e as processa pelo mesmo pipeline, com revisão humana antes de publicar.",
    ),
    Slide(
        "claro", "21 · Próximos passos", "Roadmap e decisões",
        "",
        '<div class="grade2">'
        '<div class="pilha">'
        + cartao("✅", "v1 · feito", "<p>Três coleções, IA local, fontes de PG ao mundo, plataforma e instaladores.</p>", "hoje")
        + cartao("📦", "v1.1 · entrega", "<p>Exportador para o site, RSS e .ics, página /contribuir com fila e importação.</p>", "proximo")
        + cartao("🤖", "v2 · coleta contínua", "<p>Agendamento, planejador com Brave, novas passadas automáticas, informações públicas e CNPJ.</p>", "depois")
        + cartao("✨", "v3 · extras", "<p>Rota OpenAI opcional, Pergunte ao Radar, embeddings e alertas.</p>", "depois")
        + "</div>"
        + "<div>"
        + tabela(["Decisão", "Proposta"], [
            ["Chave da Brave", "Criar (crédito mensal ≈ 1.000 buscas) e ligar a busca de eventos"],
            ["Rota OpenAI", "Sim, desligada por padrão, teto dentro dos US$ 10"],
            ["Fila de contribuições", "GitHub Issues em repositório privado"],
            ["Bônus local nas notícias", "Exigir 2+ termos de tecnologia para o bônus"],
            ["Sympla", "Desligado até o sitemap voltar a ser atualizado"],
            ["Publicação frequente", "Vercel Blob + revalidação quando passar de 1×/semana"],
        ])
        + "</div></div>",
        "Próximos passos: entregar os dados da v1 no site e abrir contribuições. Decisões pendentes estão na tabela; "
        "todas estão registradas no doc 11.",
    ),
    Slide(
        "escuro capa", "", "", "",
        f"""
<div class="fim">
  <span class="capa-logo"><img src="{LOGO}" alt="ATPG"></span>
  <h2 class="capa-titulo">Coleta aberta,<span>verificável e local.</span></h2>
  <p class="lead">Documentação completa em <code>plataforma-coleta/</code> (docs 01–13) · código em
  github.com/Lorenzo815/radar-tech-atpg · site em radar-tech-atpg.vercel.app</p>
  <div class="capa-meta">
    <span class="pilula"><i></i>Associação de Tecnologia de Ponta Grossa</span>
    <span class="pilula"><i></i>atpg.net.br</span>
  </div>
</div>""",
        "Obrigado. Toda a documentação está na pasta plataforma-coleta do repositório, e o site está em "
        "radar-tech-atpg.vercel.app.",
    ),
]

# ---------------------------------------------------------------- estilo e navegação

CSS = r"""
:root{--tinta:#102033;--suave:#64748b;--linha:#dbe5ef;--painel:#fff;--fundo:#f4f8fb;--marca:#0047a0;--marca2:#0d72c7;
--verde:#2ea343;--amarelo:#ffc100;--marinho:#07306f;--perigo:#b91c1c;--sombra:0 1px 2px rgba(15,23,42,.05),0 10px 26px rgba(15,23,42,.07);
--c-fonte:#0d72c7;--c-coleta:#07306f;--c-regra:#2ea343;--c-ia:#c78a00;--c-dado:#475569;--c-saida:#0047a0;--c-humano:#b4387a;
--f-titulo:"Montserrat","Segoe UI",system-ui,sans-serif;--f-texto:"Open Sans","Segoe UI",system-ui,sans-serif}
*{box-sizing:border-box}html,body{margin:0;height:100%;background:#061a3a;font-family:var(--f-texto);color:var(--tinta);-webkit-font-smoothing:antialiased}
body{overflow:hidden}
h1,h2,h3,h4{font-family:var(--f-titulo);margin:0;line-height:1.15;letter-spacing:-.01em}
code{font-family:"Cascadia Code",Consolas,monospace;font-size:.86em;background:rgba(0,71,160,.07);padding:1px 6px;border-radius:5px}
.palco{position:fixed;inset:0}
.slide{position:absolute;left:50%;top:50%;width:1600px;height:900px;margin:-450px 0 0 -800px;transform:scale(var(--escala,1));
display:none;flex-direction:column;justify-content:center;gap:24px;padding:56px 80px;overflow:hidden;background:var(--painel)}
.slide.ativo{display:flex}
.slide>*{position:relative}
.claro{background:#fff}.suave{background:linear-gradient(180deg,#f4f8fb,#e8f1fb)}
.escuro{color:#fff;background:radial-gradient(1100px 480px at 85% -10%,rgba(13,114,199,.55),transparent 60%),
radial-gradient(800px 400px at -10% 110%,rgba(46,163,67,.28),transparent 60%),linear-gradient(160deg,#07306f,#0a2550 55%,#061a3a)}
.escuro::before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.045) 1px,transparent 1px),
linear-gradient(90deg,rgba(255,255,255,.045) 1px,transparent 1px);background-size:44px 44px;
-webkit-mask-image:radial-gradient(ellipse at 70% 30%,#000 20%,transparent 75%);mask-image:radial-gradient(ellipse at 70% 30%,#000 20%,transparent 75%);pointer-events:none}
.rodape{position:absolute;left:80px;right:80px;bottom:22px;display:flex;justify-content:space-between;font-size:13px;color:var(--suave);letter-spacing:.04em}
.escuro .rodape{color:rgba(255,255,255,.45)}
.cabeca{display:flex;flex-direction:column;gap:8px}
.numero{display:inline-flex;align-items:center;gap:10px;font-family:var(--f-titulo);font-size:14px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--marca2)}
.numero::before{content:"";width:30px;height:3px;border-radius:3px;background:var(--amarelo)}
.escuro .numero{color:#8cc4ff}
.titulo{font-size:44px;font-weight:900;color:var(--marinho)}
.escuro .titulo{color:#fff}
.lead{margin:0;max-width:1180px;font-size:20px;line-height:1.5;color:var(--suave)}
.escuro .lead{color:rgba(255,255,255,.8)}
.lead strong{color:var(--marca)}.escuro .lead strong{color:var(--amarelo)}
.nota{margin:0;font-size:15px;color:var(--suave)}.nota strong{color:var(--marca)}.escuro .nota{color:rgba(255,255,255,.65)}.escuro .nota strong{color:var(--amarelo)}
.centro{text-align:center}
/* capa */
.capa-grade{display:grid;grid-template-columns:1.2fr 1fr;gap:64px;align-items:center}
.capa-texto,.fim{display:flex;flex-direction:column;gap:22px}
.fim{align-items:flex-start;max-width:1100px}
.capa-logo{display:inline-flex;width:fit-content;padding:14px 20px;border-radius:16px;background:#fff;box-shadow:0 10px 30px rgba(0,0,0,.25)}
.capa-logo img{width:170px;height:auto;display:block}
.capa-titulo{font-size:76px;font-weight:900;line-height:1.02;letter-spacing:-.02em;color:#fff}
.capa-titulo span{display:block;background:linear-gradient(90deg,#ffc100,#7fd18b 60%,#8cc4ff);-webkit-background-clip:text;background-clip:text;color:transparent}
.capa-meta{display:flex;flex-wrap:wrap;gap:10px}
.pilula{display:inline-flex;align-items:center;gap:8px;padding:7px 15px;border-radius:999px;font-size:15px;font-weight:600;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);color:#fff}
.pilula i{width:8px;height:8px;border-radius:50%;background:var(--amarelo)}
.fim code{background:rgba(255,255,255,.12);color:#fff}
.radar{position:relative;aspect-ratio:1;width:480px;margin:auto;border-radius:50%;border:1px solid rgba(140,196,255,.35);
background:radial-gradient(circle,transparent 0 24%,rgba(140,196,255,.25) 24.3% 24.7%,transparent 25% 49%,rgba(140,196,255,.25) 49.3% 49.7%,transparent 50% 74%,rgba(140,196,255,.25) 74.3% 74.7%,transparent 75%),
radial-gradient(circle,rgba(13,114,199,.35),rgba(7,48,111,.2) 70%);box-shadow:0 0 80px rgba(13,114,199,.35) inset}
.radar::before{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg,rgba(255,193,0,.55),rgba(255,193,0,0) 22%,transparent);animation:varrer 5s linear infinite}
.radar::after{content:"";position:absolute;left:50%;top:50%;width:14px;height:14px;margin:-7px;border-radius:50%;background:var(--amarelo);box-shadow:0 0 18px var(--amarelo)}
.alvo{position:absolute;display:flex;align-items:center;gap:6px;transform:translate(-50%,-50%);font-size:13px;font-weight:700;color:#fff;white-space:nowrap}
.alvo::before{content:"";width:10px;height:10px;border-radius:50%;background:#7fd18b;box-shadow:0 0 0 4px rgba(127,209,139,.25);animation:piscar 2.4s ease-in-out infinite}
@keyframes varrer{to{transform:rotate(360deg)}}@keyframes piscar{50%{box-shadow:0 0 0 10px rgba(127,209,139,0)}}
/* grades e cartões */
.grade2,.grade3,.grade4{display:grid;gap:18px}.grade2{grid-template-columns:1fr 1fr}.grade3{grid-template-columns:repeat(3,1fr)}.grade4{grid-template-columns:repeat(4,1fr)}
.grade2.meio{align-items:center}.grade2.estreito{grid-template-columns:1fr 1fr}
.pilha{display:flex;flex-direction:column;gap:12px}
.cartao{position:relative;display:flex;flex-direction:column;gap:8px;padding:18px 20px;border-radius:14px;background:#fff;border:1px solid var(--linha);box-shadow:var(--sombra)}
.cartao h3{font-size:18px;color:var(--marinho);padding-right:70px}
.cartao p,.cartao ul{margin:0;font-size:15px;line-height:1.5;color:var(--suave)}.cartao ul{padding-left:18px}
.escuro .cartao{background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.14);box-shadow:none}
.escuro .cartao h3{color:#fff}.escuro .cartao p,.escuro .cartao ul{color:rgba(255,255,255,.75)}
.escuro .cartao code{background:rgba(255,255,255,.12);color:#fff}
.icone{display:grid;place-items:center;width:42px;height:42px;border-radius:12px;font-size:22px;background:linear-gradient(135deg,#e9f1fc,#dbeafe)}
.escuro .icone{background:rgba(255,193,0,.15)}
.pilha .cartao{flex-direction:row;flex-wrap:wrap;align-items:center;column-gap:14px;padding:14px 18px}
.pilha .cartao .icone{width:38px;height:38px;font-size:19px}
.pilha .cartao h3{padding-right:0;flex:1}
.pilha .cartao p{flex-basis:100%}
.selo{position:absolute;top:16px;right:16px;padding:2px 11px;border-radius:999px;font-size:12px;font-weight:800;letter-spacing:.04em;text-transform:uppercase}
.pilha .cartao .icone{order:0}.pilha .cartao h3{order:1}.pilha .selo{position:static;order:2}.pilha .cartao p{order:3}
.selo-hoje{background:#e8f6ed;color:#15803d}.selo-proximo{background:#fff4d1;color:#8a5a00}.selo-depois{background:#eef2f6;color:#475569}
/* kpis */
.kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:14px}
.kpi{display:flex;flex-direction:column;gap:2px;padding:16px 20px;border-radius:14px;background:#fff;border:1px solid var(--linha)}
.kpi strong{font-family:var(--f-titulo);font-size:38px;font-weight:900;line-height:1.1;color:var(--marca)}
.kpi span{font-size:15px;color:var(--suave)}
/* tipos */
.t-fonte{--c:var(--c-fonte)}.t-coleta{--c:var(--c-coleta)}.t-regra{--c:var(--c-regra)}.t-ia{--c:var(--c-ia)}.t-dado{--c:var(--c-dado)}.t-saida{--c:var(--c-saida)}.t-humano{--c:var(--c-humano)}
.escuro .t-coleta{--c:#5b9cf0}.escuro .t-dado{--c:#94a3b8}
.legenda{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:14px;color:var(--suave)}
.legenda span{display:inline-flex;align-items:center;gap:7px}.legenda i{width:13px;height:13px;border-radius:4px;background:var(--c)}
.escuro .legenda{color:rgba(255,255,255,.7)}
/* fluxo */
.fluxo{display:flex;align-items:stretch;margin:0;padding:0;list-style:none}
.etapa{position:relative;flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:6px;padding:14px 14px 16px;border-radius:14px;background:#fff;
border:1px solid var(--linha);border-top:5px solid var(--c);box-shadow:var(--sombra)}
.slide.ativo .etapa{animation:surgir .55s both;animation-delay:calc(var(--i) * 90ms)}
.escuro .etapa{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.15);border-top-color:var(--c);box-shadow:none}
.etapa-topo{display:flex;align-items:center;gap:8px}
.etapa-num{display:grid;place-items:center;flex:none;width:26px;height:26px;border-radius:50%;font-size:13px;font-weight:800;color:#fff;background:var(--c)}
.etapa-tipo{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--c)}
.escuro .etapa-tipo{color:color-mix(in srgb,var(--c) 45%,#fff)}
.etapa h4{font-size:19px;line-height:1.25;color:var(--marinho)}
.escuro .etapa h4{color:#fff}
.etapa p{margin:0;font-size:15px;line-height:1.45;color:var(--suave)}
.escuro .etapa p{color:rgba(255,255,255,.72)}
.etapa ul{margin:2px 0 0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:4px}
.etapa li{padding:1px 8px;border-radius:6px;font-size:13px;font-weight:600;color:var(--c);background:color-mix(in srgb,var(--c) 11%,transparent)}
.escuro .etapa li{color:#fff;background:color-mix(in srgb,var(--c) 35%,transparent)}
.etapa-metrica{margin-top:auto;padding-top:6px;font-family:var(--f-titulo);font-size:15px;font-weight:800;color:var(--c)}
.escuro .etapa-metrica{color:var(--amarelo)}
.compacto .etapa{padding:12px 12px 13px}.compacto .etapa h4{font-size:17px}.compacto .etapa p{font-size:13.5px}
.seta{position:relative;flex:0 0 30px;align-self:center;height:2px;background:linear-gradient(90deg,var(--linha),var(--marca2))}
.escuro .seta{background:linear-gradient(90deg,rgba(255,255,255,.2),#8cc4ff)}
.seta::after{content:"";position:absolute;right:-2px;top:-5px;border:6px solid transparent;border-left:8px solid var(--marca2);border-right:0}
.escuro .seta::after{border-left-color:#8cc4ff}
.seta::before{content:"";position:absolute;top:-3px;left:0;width:8px;height:8px;border-radius:50%;background:var(--amarelo);box-shadow:0 0 10px var(--amarelo);animation:pacote 1.8s linear infinite}
@keyframes pacote{from{left:0;opacity:0}20%{opacity:1}to{left:calc(100% - 8px);opacity:.2}}
@keyframes surgir{from{opacity:0;transform:translateY(12px)}}
.retorno{position:relative;margin:4px 30px 0;padding:12px 20px 10px;border:2px dashed rgba(13,114,199,.55);border-top:0;border-radius:0 0 20px 20px;font-size:15px;color:var(--suave);text-align:center}
.retorno::before{content:"↺";position:absolute;left:-13px;bottom:-6px;font-size:22px;line-height:1;color:var(--marca2)}
.retorno strong{color:var(--marca)}
.escuro .retorno{border-color:rgba(140,196,255,.5);color:rgba(255,255,255,.78)}.escuro .retorno strong{color:var(--amarelo)}.escuro .retorno::before{color:#8cc4ff}
/* raias */
.raias{display:grid;grid-template-columns:repeat(6,1fr);border-radius:18px;border:1px solid rgba(255,255,255,.15)}
.raia{position:relative;display:flex;flex-direction:column;gap:8px;padding:16px 13px 18px;border-right:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04)}
.raia:first-child{border-radius:18px 0 0 18px}.raia:last-child{border-right:0;border-radius:0 18px 18px 0}.raia:nth-child(even){background:rgba(255,255,255,.08)}
.raia:not(:last-child)::after{content:"";position:absolute;right:-10px;top:28px;z-index:2;width:20px;height:20px;background:var(--amarelo);clip-path:polygon(25% 10%,85% 50%,25% 90%)}
.raia-titulo{display:flex;flex-direction:column;gap:2px;padding-bottom:8px;border-bottom:3px solid var(--c)}
.raia-titulo small{font-size:11px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:color-mix(in srgb,var(--c) 40%,#fff)}
.raia-titulo strong{font-family:var(--f-titulo);font-size:18px;color:#fff}
.chip{padding:8px 10px;border-radius:9px;font-size:14px;line-height:1.3;color:#fff;background:color-mix(in srgb,var(--c) 30%,rgba(255,255,255,.05));border:1px solid color-mix(in srgb,var(--c) 55%,transparent)}
.chip small{display:block;margin-top:2px;font-size:12px;color:rgba(255,255,255,.65)}
/* ramos */
.ramos{display:grid;grid-template-columns:.85fr 56px 1.7fr;align-items:center}
.ramos>.fluxo .etapa{padding:18px}
.ramos-linha{position:relative;align-self:stretch}
.ramos-linha::before{content:"";position:absolute;left:50%;top:9%;bottom:9%;border-left:2px solid var(--marca2)}
.ramos-linha::after{content:"";position:absolute;left:0;right:50%;top:50%;border-top:2px solid var(--marca2)}
.ramos-saidas{display:flex;flex-direction:column;gap:10px;margin:0;padding:0;list-style:none}
.saida{position:relative;display:flex;flex-direction:column;gap:3px;padding:12px 16px;border-radius:12px;background:#fff;border:1px solid var(--linha);border-left:5px solid var(--c);box-shadow:var(--sombra)}
.saida::before{content:"";position:absolute;left:-33px;top:50%;width:28px;border-top:2px solid var(--marca2)}
.saida strong{font-family:var(--f-titulo);font-size:17px;color:var(--marinho)}
.saida strong em{font-style:normal;display:inline-block;min-width:26px;padding:0 8px;margin-right:4px;border-radius:999px;font-size:12px;line-height:22px;text-align:center;text-transform:uppercase;color:#fff;background:var(--c)}
.saida p{margin:0;font-size:14px;color:var(--suave)}
.saida em.d-hoje{background:#15803d}.saida em.d-proximo{background:#c78a00}.saida em.d-depois{background:#64748b}
.saida p em{font-style:italic}
/* funil */
.funil{display:flex;flex-direction:column;align-items:center;gap:6px;margin:0;padding:0;list-style:none}
.funil li{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 30px;color:#fff;background:linear-gradient(90deg,var(--marinho),var(--marca2));clip-path:polygon(0 0,100% 0,calc(100% - 16px) 100%,16px 100%)}
.funil li:last-child{background:linear-gradient(90deg,#1f7a31,var(--verde))}
.funil strong{font-family:var(--f-titulo);font-size:30px;font-weight:900;color:var(--amarelo)}
.funil li:last-child strong{color:#fff}
.funil span{font-size:14px;text-align:right;line-height:1.35;max-width:72%}
.funil li{min-width:470px}
/* anéis */
.aneis-caixa{display:grid;grid-template-columns:.85fr 1.15fr;gap:56px;align-items:center}
.aneis{position:relative;aspect-ratio:1;width:520px;margin:auto}
.anel{position:absolute;left:50%;top:50%;display:flex;align-items:flex-start;justify-content:center;padding-top:3.5%;border-radius:50%;transform:translate(-50%,-50%);
font-family:var(--f-titulo);font-size:16px;font-weight:800;line-height:1.25;color:#fff;text-align:center}
.anel small{display:block;font-family:var(--f-texto);font-size:12.5px;font-weight:600;opacity:.88}
.anel:nth-child(1){width:100%;height:100%;background:#0a2550}.anel:nth-child(2){width:76%;height:76%;background:#0047a0}
.anel:nth-child(3){width:52%;height:52%;background:#0d72c7}
.anel:nth-child(4){width:30%;height:30%;align-items:center;padding:0 10px;background:var(--verde);box-shadow:0 0 0 8px rgba(46,163,67,.25),0 0 40px rgba(46,163,67,.6)}
/* tabelas */
.tabela{width:100%;border-collapse:separate;border-spacing:0;overflow:hidden;border-radius:14px;border:1px solid var(--linha);background:#fff;font-size:15px;color:var(--tinta)}
.tabela th,.tabela td{padding:11px 15px;text-align:left;vertical-align:top;border-bottom:1px solid var(--linha)}
.tabela tr:last-child td{border-bottom:0}
.tabela th{background:var(--marinho);color:#fff;font-size:13px;letter-spacing:.04em}
.tabela td:first-child{font-weight:700;color:var(--marinho);white-space:nowrap}
.tabela td strong{font-family:var(--f-titulo);color:var(--marca)}
.escuro .tabela.clara th{background:#0d72c7}
/* evidência */
.evidencia{display:grid;grid-template-columns:1.05fr 56px 1fr;align-items:stretch}
.texto{align-self:center;padding:22px 26px;border-radius:14px;background:#fff;border:1px solid var(--linha);font-family:Georgia,"Times New Roman",serif;font-size:21px;line-height:1.75;color:#1f2937;box-shadow:var(--sombra)}
.texto small{display:block;margin-bottom:10px;font-family:var(--f-texto);font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--suave)}
.texto mark{padding:1px 4px;border-radius:4px;background:rgba(255,193,0,.4);color:inherit}
.ponte{display:grid;place-items:center;font-size:30px;color:var(--marca2)}
.campos{display:flex;flex-direction:column;gap:9px;justify-content:center}
.campo{display:grid;grid-template-columns:30px 1fr;gap:2px 12px;align-items:center;padding:11px 14px;border-radius:12px;background:#fff;border:1px solid var(--linha)}
.campo b{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;font-size:15px;color:#fff;background:var(--verde);grid-row:span 2}
.campo.falha{background:#fdf2f2;border-color:#f5c2c2}.campo.falha b{background:var(--perigo)}
.campo code{padding:0;font-size:14px;font-weight:700;color:var(--marinho);background:none}
.campo span{font-size:13.5px;color:var(--suave)}
/* faixa */
.faixa{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:14px 18px;border-radius:14px;background:#fff8e1;border:1px solid #ffe08a}
.faixa strong{margin-right:6px;color:#8a5a00}
.faixa span{padding:4px 12px;border-radius:999px;font-size:14px;font-weight:600;color:#6b4500;background:#fff;border:1px solid #ffe08a}
.escuro .faixa{background:rgba(255,193,0,.1);border-color:rgba(255,193,0,.35)}.escuro .faixa strong{color:var(--amarelo)}
.escuro .faixa span{color:#fff;background:rgba(255,255,255,.06);border-color:rgba(255,193,0,.3)}
/* código */
.codigo-grade{grid-template-columns:1.05fr .95fr;align-items:center}
.codigo{margin:0;padding:20px 24px;border-radius:14px;background:#0b1220;color:#c9d5e6;font-family:"Cascadia Code","JetBrains Mono",Consolas,monospace;font-size:14.5px;line-height:1.55;white-space:pre;box-shadow:0 20px 50px rgba(7,48,111,.25)}
.codigo b{font-weight:400;color:#8cc4ff}.codigo i{font-style:normal;color:#7ee2a2}
.codigo mark{display:inline-grid;place-items:center;width:20px;height:20px;margin-left:8px;border-radius:6px;font-family:var(--f-titulo);font-size:12px;font-weight:800;color:var(--marinho);background:var(--amarelo);vertical-align:1px}
.anotacoes{display:flex;flex-direction:column;gap:16px}
.anotacao{display:grid;grid-template-columns:34px 1fr;gap:12px;align-items:start}
.anotacao b{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;font-family:var(--f-titulo);font-size:15px;color:var(--marinho);background:var(--amarelo)}
.anotacao p{margin:0;font-size:16px;line-height:1.5;color:var(--suave)}.anotacao strong{color:var(--marinho)}
/* acervo */
.arvore{margin:0;padding:12px 20px;list-style:none;border-radius:14px;background:#fff;border:1px solid var(--linha);box-shadow:var(--sombra);font-size:15px}
.arvore li{display:grid;grid-template-columns:220px 1fr;gap:14px;padding:7px 0;border-bottom:1px dashed var(--linha)}
.arvore li:last-child{border-bottom:0}
.arvore code{padding:0;font-size:14px;font-weight:700;color:var(--marca);background:none}.arvore span{color:var(--suave)}
/* tela */
.tela-grade{grid-template-columns:1.35fr .9fr;align-items:center}
.tela{overflow:hidden;border-radius:14px;border:1px solid rgba(255,255,255,.2);box-shadow:0 30px 80px rgba(0,0,0,.45);background:#fff}
.tela img{display:block;width:100%;height:auto}
.tela-barra{display:flex;align-items:center;gap:6px;padding:8px 12px;background:#e2e8f0;font-size:12px;color:#475569}
.tela-barra i{width:11px;height:11px;border-radius:50%;background:#f87171}.tela-barra i:nth-child(2){background:#fbbf24}.tela-barra i:nth-child(3){margin-right:10px;background:#4ade80}
/* tempo */
.tempo{position:relative;display:grid;grid-template-columns:repeat(4,1fr);gap:22px;margin:0;padding:32px 0 0;list-style:none}
.tempo::before{content:"";position:absolute;left:0;right:0;top:10px;height:4px;border-radius:4px;background:linear-gradient(90deg,var(--verde),var(--marca2),var(--amarelo))}
.marco{position:relative;display:flex;flex-direction:column;gap:8px}
.marco::before{content:"";position:absolute;top:-31px;left:0;width:20px;height:20px;border-radius:50%;background:#fff;border:5px solid var(--marca2)}
.marco time{font-family:var(--f-titulo);font-size:15px;font-weight:800;color:var(--marca2)}
.marco h3{font-size:21px;color:var(--marinho)}
.marco ul{margin:0;padding-left:18px;font-size:15.5px;line-height:1.55;color:var(--suave)}
/* controles */
.controles{position:fixed;right:20px;bottom:20px;z-index:30;display:flex;align-items:center;gap:6px;padding:6px;border-radius:999px;background:rgba(7,48,111,.92);
box-shadow:0 12px 30px rgba(0,0,0,.35);color:#fff;font-family:var(--f-texto);opacity:.35;transition:opacity .2s}
.controles:hover,.controles:focus-within{opacity:1}
.controles button{min-width:38px;height:38px;padding:0 13px;border:0;border-radius:999px;background:rgba(255,255,255,.12);color:#fff;font:inherit;font-size:14px;font-weight:700;cursor:pointer}
.controles button:hover{background:rgba(255,255,255,.25)}
.contador{min-width:62px;text-align:center;font-size:14px;font-variant-numeric:tabular-nums}
.progresso{position:fixed;left:0;top:0;z-index:40;height:4px;background:linear-gradient(90deg,var(--verde),var(--amarelo));transition:width .3s}
/* modo lista (rolagem, impressão) */
body.lista{overflow:auto;background:#0a2550}
body.lista .palco{position:static;display:flex;flex-direction:column;align-items:center;gap:24px;padding:24px 0}
body.lista .slide{display:flex;position:relative;left:auto;top:auto;margin:0;transform:none;zoom:var(--escala-lista,1);box-shadow:0 10px 40px rgba(0,0,0,.4)}
body.captura .controles,body.captura .progresso{display:none}
body.captura *,body.captura *::before,body.captura *::after{animation:none!important;transition:none!important}
@media print{@page{size:1600px 900px;margin:0}html,body{background:#fff;overflow:visible;height:auto}.controles,.progresso{display:none}
.palco{position:static}.slide{display:flex!important;position:relative;left:auto;top:auto;margin:0;transform:none;break-after:page}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important}}
"""

JS = r"""
(() => {
  const slides = [...document.querySelectorAll('.slide')];
  const params = new URLSearchParams(location.search);
  if (params.has('captura')) document.body.classList.add('captura');
  if (params.has('lista')) document.body.classList.add('lista');
  let atual = 0;
  const contador = document.querySelector('.contador');
  const progresso = document.querySelector('.progresso');
  function escalar() {
    const e = Math.min(innerWidth / 1600, innerHeight / 900);
    document.documentElement.style.setProperty('--escala', e);
    document.documentElement.style.setProperty('--escala-lista', Math.min(1, (innerWidth - 48) / 1600));
  }
  function mostrar(i, atualizarHash = true) {
    atual = Math.max(0, Math.min(i, slides.length - 1));
    slides.forEach((s, j) => s.classList.toggle('ativo', j === atual));
    contador.textContent = `${atual + 1} / ${slides.length}`;
    progresso.style.width = `${((atual + 1) / slides.length) * 100}%`;
    if (atualizarHash) history.replaceState(null, '', `${location.search}#${atual + 1}`);
  }
  const lerHash = () => mostrar((parseInt(location.hash.slice(1), 10) || 1) - 1, false);
  addEventListener('resize', escalar);
  addEventListener('hashchange', lerHash);
  addEventListener('keydown', (e) => {
    if (document.body.classList.contains('lista') && e.key !== 'l' && e.key !== 'L') return;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); mostrar(atual + 1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); mostrar(atual - 1); }
    else if (e.key === 'Home') mostrar(0);
    else if (e.key === 'End') mostrar(slides.length - 1);
    else if (e.key === 'f' || e.key === 'F') telaCheia();
    else if (e.key === 'l' || e.key === 'L') document.body.classList.toggle('lista');
  });
  let toqueX = null;
  addEventListener('touchstart', (e) => { toqueX = e.touches[0].clientX; }, { passive: true });
  addEventListener('touchend', (e) => {
    if (toqueX === null || document.body.classList.contains('lista')) return;
    const dx = e.changedTouches[0].clientX - toqueX;
    if (Math.abs(dx) > 50) mostrar(atual + (dx < 0 ? 1 : -1));
    toqueX = null;
  });
  function telaCheia() {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.();
  }
  document.querySelector('[data-acao=anterior]').onclick = () => mostrar(atual - 1);
  document.querySelector('[data-acao=proximo]').onclick = () => mostrar(atual + 1);
  document.querySelector('[data-acao=tela]').onclick = telaCheia;
  document.querySelector('[data-acao=lista]').onclick = () => document.body.classList.toggle('lista');
  window.irPara = (i) => mostrar(i, false);
  escalar();
  lerHash();
})();
"""


def gerar_html() -> str:
    partes = []
    total = len(SLIDES)
    for i, sl in enumerate(SLIDES, 1):
        cabeca = ""
        if sl.numero or sl.titulo:
            cabeca = (
                '<header class="cabeca">'
                + (f'<span class="numero">{sl.numero}</span>' if sl.numero else "")
                + (f'<h2 class="titulo">{sl.titulo}</h2>' if sl.titulo else "")
                + (f'<p class="lead">{sl.lead}</p>' if sl.lead else "")
                + "</header>"
            )
        rodape = (f'<footer class="rodape"><span>Radar Tech · ATPG · Metodologia de coleta v1</span><span>{i} / {total}</span></footer>'
                  if 1 < i < total else "")
        partes.append(
            f'<section class="slide {sl.tema} {sl.classe}" aria-label="Slide {i}">{cabeca}{sl.corpo}{rodape}'
            f'<aside class="notas" hidden>{sl.notas}</aside></section>'
        )
    return f"""<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Radar Tech · Metodologia de coleta v1</title>
<link rel="icon" href="{LOGO}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@700;800;900&family=Open+Sans:wght@400;600;700&display=swap">
<style>{CSS}</style>
</head>
<body>
<div class="progresso" aria-hidden="true"></div>
<main class="palco">
{"".join(partes)}
</main>
<nav class="controles" aria-label="Navegação">
  <button type="button" data-acao="anterior" aria-label="Slide anterior">←</button>
  <span class="contador" aria-live="polite"></span>
  <button type="button" data-acao="proximo" aria-label="Próximo slide">→</button>
  <button type="button" data-acao="lista" title="Ver todos os slides (L)">☰</button>
  <button type="button" data-acao="tela" title="Tela cheia (F)">⛶</button>
</nav>
<script>{JS}</script>
</body>
</html>
"""


def capturar(destino: Path) -> list[Path]:
    from playwright.sync_api import sync_playwright

    imagens = []
    with sync_playwright() as p:
        navegador = None
        for canal in ("msedge", "chrome", None):
            try:
                navegador = p.chromium.launch(channel=canal) if canal else p.chromium.launch()
                break
            except Exception:
                continue
        if navegador is None:
            raise SystemExit("Nenhum navegador encontrado: instale o Edge ou o Chrome, ou rode 'python -m playwright install chromium'.")
        pagina = navegador.new_page(viewport={"width": LARGURA, "height": ALTURA}, device_scale_factor=1.5)
        pagina.goto(SAIDA_HTML.as_uri() + "?captura#1")
        pagina.evaluate("document.fonts.ready")
        pagina.wait_for_timeout(800)
        apertados = pagina.evaluate(
            """[...document.querySelectorAll('.slide')].map((s, i) => {
                 window.irPara(i);
                 const r = s.getBoundingClientRect(); let topo = 1e9, base = -1e9;
                 s.querySelectorAll(':scope > :not(aside):not(footer)').forEach((c) => {
                   const b = c.getBoundingClientRect(); topo = Math.min(topo, b.top); base = Math.max(base, b.bottom); });
                 return [i + 1, Math.round(topo - r.top), Math.round(r.bottom - base)];
               }).filter(([, t, b]) => t < 36 || b < 48)"""
        )
        if apertados:
            print(f"  aviso: slides sem folga (slide, topo, base): {apertados}")
        for i in range(1, len(SLIDES) + 1):
            pagina.evaluate(f"window.irPara({i - 1})")
            pagina.wait_for_timeout(150)
            arquivo = destino / f"slide-{i:02d}.jpg"
            pagina.screenshot(path=str(arquivo), type="jpeg", quality=88)
            imagens.append(arquivo)
        navegador.close()
    return imagens


def gerar_pptx() -> None:
    import tempfile

    from pptx import Presentation
    from pptx.util import Emu

    with tempfile.TemporaryDirectory() as temporario:
        imagens = capturar(Path(temporario))
        prs = Presentation()
        prs.slide_width, prs.slide_height = Emu(12192000), Emu(6858000)  # 16:9
        branco = prs.slide_layouts[6]
        for imagem, sl in zip(imagens, SLIDES):
            s = prs.slides.add_slide(branco)
            s.shapes.add_picture(str(imagem), 0, 0, width=prs.slide_width, height=prs.slide_height)
            titulo = sl.titulo or "Radar Tech · Metodologia de coleta"
            s.notes_slide.notes_text_frame.text = f"{titulo}\n\n{sl.notas}"
        prs.core_properties.title = "Radar Tech · Metodologia de coleta v1"
        prs.core_properties.author = "Radar Tech · ATPG"
        prs.save(SAIDA_PPTX)
    print(f"PPTX: {SAIDA_PPTX} ({SAIDA_PPTX.stat().st_size // 1024} KB, {len(SLIDES)} slides)")


def main() -> None:
    SAIDA_HTML.write_text(gerar_html(), encoding="utf-8")
    print(f"HTML: {SAIDA_HTML} ({SAIDA_HTML.stat().st_size // 1024} KB, {len(SLIDES)} slides)")
    if "--pptx" in sys.argv:
        gerar_pptx()
    if "--previa" in sys.argv:
        destino = Path(sys.argv[sys.argv.index("--previa") + 1])
        destino.mkdir(parents=True, exist_ok=True)
        print(f"Prévias: {len(capturar(destino))} imagens em {destino}")


if __name__ == "__main__":
    main()
