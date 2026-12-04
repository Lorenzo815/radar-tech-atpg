# 04 · Descoberta e crawling

## Quando usar busca na web e quando não usar

| Situação | Busca na web? |
| --- | --- |
| Fonte oficial com API (PNCP, Receita, Querido Diário, Compras.gov.br) | **Não** |
| Site conhecido com feed ou sitemap | **Não**: ler o feed ou sitemap diretamente |
| Site conhecido sem feed | **Não**: crawler com detecção de mudança |
| Achar eventos, comunidades ou veículos que ainda não conhecemos | **Sim** |
| Preencher uma lacuna específica (ex.: “nenhum evento de robótica no Norte”) | **Sim**, disparada pelo planejador |
| Confirmar uma informação ambígua (data divergente entre fontes) | Às vezes; preferir revisitar as fontes já conhecidas |

O objetivo de longo prazo é que **a busca na web encolha**: cada descoberta boa vira uma fonte fixa no registro.

## APIs de busca: comparativo (preços de referência, nov/2026)

| Provedor | Índice | Preço de referência | Prós | Contras |
| --- | --- | --- | --- | --- |
| **Google Custom Search JSON API** | Google (filtrado) | US$ 5 / 1.000 | Qualidade Google | **Fechada a novos clientes; encerra em 01/01/2027.** Descartada |
| **Vertex AI Search** (renomeado *Agent Search*) | **Seus dados** (sites próprios ou até ~50 domínios) | US$ 1,50 (Standard) a 4,00 (Enterprise) / 1.000 + armazenamento | Busca semântica sobre um conjunto **fixo** de sites | **Não busca a web aberta.** Útil só para indexar um corpus que já temos, o que o DuckDB sobre o acervo também faz |
| Grounding com Google Search (Gemini) | Google | ~US$ 14 / 1.000 após cota gratuita | Respostas com fontes | Devolve resposta, não lista de resultados; caro para descoberta em massa |
| **Brave Search API** | Independente | ~US$ 5 / 1.000 (há créditos gratuitos mensais) | Índice próprio, termos de uso claros, bom para pt-BR | Cobertura local menor que a do Google em sites pequenos |
| **Serper** (resultados Google via SERP) | Google | ~US$ 0,30–1,00 / 1.000 conforme plano | Muito barato, resultados “do Google” | Raspagem de SERP: zona cinzenta jurídica e de ToS |
| **Exa** | Próprio, semântico | ~US$ 4–12 / 1.000 + conteúdo | Busca por similaridade (“páginas como esta”) | Cobertura brasileira a validar |
| **Tavily** | Agregado | ~US$ 8 / 1.000 | Busca e extração na mesma chamada | Mais caro |
| **SearXNG** (auto-hospedado) | Metabusca | Infraestrutura própria | Sem custo por consulta | Depende de motores de terceiros e pode violar ToS; instável |

> Preços mudam com frequência; confirmar na fase 0. As fontes usadas estão nas [referências](#referências).

### Decisão

- **Provedor único: Brave**, atrás de uma interface `SearchProvider`
  (`search(query, locale, recency, site?) -> list[Result]`), para que outro provedor possa ser
  adicionado no futuro sem mexer no restante.
- **Orçamento: US$ 10/mês.** Com ~US$ 5 por 1.000 consultas mais o crédito gratuito mensal
  (equivalente a ~1.000 consultas; confirmar na fase 0), são **~3.000 consultas/mês, ~100/dia**.
  Isso obriga a priorizar: fontes fixas primeiro, busca só para descoberta e lacunas.
- **Cache de consultas** (consulta normalizada, válida por 7 dias) e **deduplicação de URLs** antes de qualquer download.
- **Vertex não entra.** Veja a explicação abaixo.

### Por que o Vertex não ajuda a “focar” a busca

O Vertex AI Search (*Agent Search*) é um **mecanismo de busca sobre conteúdo que você mesmo
indexa** (seus documentos ou até ~50 sites escolhidos). Ele **não** descobre páginas novas na web e
**não** decide sobre quais cidades ou temas buscar. O que você quer (adicionar um tema ou uma cidade
e o sistema passar a buscar mais sobre isso) é responsabilidade da **nossa configuração**, explicada a seguir.

## Foco expansível: temas, territórios e consultas como configuração

Toda a estratégia de busca nasce de três arquivos (veja os [exemplos](exemplos/)):

| Arquivo | O que define | Exemplo de mudança | Efeito automático |
| --- | --- | --- | --- |
| [`territorios.csv`](exemplos/territorios.csv) | Cidades e regiões, código IBGE, hierarquia, **prioridade**, apelidos | Adicionar Guarapuava com prioridade 2 | Novas consultas de busca para eventos e notícias; filtros de licitações (PNCP por município) e de CNPJ; busca no diário oficial; nova linha na matriz de cobertura |
| [`temas.yaml`](exemplos/temas.yaml) | Temas com palavras-chave pt/en, sinônimos, **CNAEs**, termos de licitação e **peso** | Adicionar o tema “energia solar” ou aumentar o peso de “agritech” | Novas consultas; classificador de licitações e notícias passa a reconhecer o tema; empresas desses CNAEs entram no filtro |
| [`consultas.yaml`](exemplos/consultas.yaml) | Modelos de consulta por coleção, formatos de evento, **orçamento por célula** | Adicionar o modelo `"{tema} {cidade} meetup"` | Passa a ser usado na próxima rodada, com rendimento medido |

A combinação gera as consultas:

```text
territórios (prioridade)  ×  temas (peso)  ×  formatos  ×  modelos de consulta  ×  janela de datas
→ lista de consultas ordenada por (prioridade × peso × rendimento histórico)
→ cortada pelo orçamento do mês
```

- **Prioridade e peso definem o foco.** Ponta Grossa (prioridade 3) × agritech (peso 2) recebe
  muito mais consultas que um estado distante × um tema de peso 1. Para “focar” em algo novo, basta
  aumentar a prioridade ou o peso.
- **Aprendizado**: o rendimento de cada consulta (itens publicáveis ÷ resultados) fica em
  `acervo/buscas/`. Modelos de baixo rendimento perdem espaço no orçamento; o planejador propõe
  variações dos que rendem bem.
- **Foco temporário**: `consultas.yaml` aceita campanhas com data de validade, por exemplo
  “dezembro: reforçar editais de fomento no PR”.
- **Os mesmos arquivos valem para todas as coleções**, inclusive as que não usam busca: os
  territórios filtram o PNCP, o CNPJ e os diários oficiais; os temas alimentam os classificadores.

## Crawler

### Estratégia em camadas

1. **HTTP simples** (`httpx`, HTTP/2, compressão) para a maioria dos sites.
2. **Navegador sob demanda** (Playwright ou Crawl4AI) só quando o HTML não traz conteúdo,
   como em sites renderizados em JavaScript ou com dados carregados depois.
3. **Extração estruturada antes do texto**: `extruct` para JSON-LD (`schema.org/Event`,
   `NewsArticle`, `Organization`), Open Graph, microdata e `<time datetime>`. Muitos eventos já
   trazem data, local e imagem em JSON-LD, sem precisar de IA.
4. **Texto limpo** com `trafilatura`/`readability`, gerando Markdown para os modelos.
5. **PDFs** (editais, diários): `pdfplumber`/`pymupdf`; OCR com Tesseract só para PDFs escaneados.

### Crawl4AI × Firecrawl × Scrapy

| Ferramenta | Licença | Uso sugerido |
| --- | --- | --- |
| **Crawl4AI** | Apache-2.0 | Renderização e Markdown “pronto para LLM”, auto-hospedado. Boa escolha padrão |
| Firecrawl | AGPL-3.0 (auto-hospedado) ou SaaS | Bom SaaS, mas a AGPL pede atenção se o código for modificado e exposto como serviço |
| Scrapy (+ scrapy-playwright) | BSD | Crawls grandes e regulares em sites fixos (diários, portais) |

### Politeness e robustez

- Respeitar `robots.txt`; User-Agent identificado com contato (`RadarTechATPG/1.0 (+https://…)`).
- Limite de concorrência e intervalo mínimo **por domínio**, com *backoff* em 429 e 503.
- Pedidos condicionais (`If-None-Match`/`If-Modified-Since`) para não baixar o que não mudou.
- Ler `sitemap.xml` e `lastmod` quando existirem.
- Lista de domínios bloqueados (redes sociais que exigem login, agregadores de baixa qualidade).

### Canonicalização e deduplicação

- **URL**: remover `utm_*`, `fbclid`, fragmentos e barras finais; seguir `rel=canonical`.
- **Conteúdo**: hash do texto normalizado (exato) e SimHash/MinHash (quase duplicado). Por exemplo,
  a mesma página de evento no Sympla e no site oficial.
- **Entidade**: a deduplicação de itens (o mesmo evento vindo de fontes diferentes) acontece
  depois da extração (doc 05, resolução de entidades).

### Detecção de mudanças (monitoramento)

Itens **em análise** (sem data ou local) e eventos futuros são **revisitados** com frequência
decrescente: diária na primeira semana, depois semanal. Mudanças relevantes (data, local, status
“cancelado”, abertura de inscrições) geram nova extração e entram no histórico do item.

## Plataformas de inscrição (Sympla, Even3, Doity, Meetup, Luma)

Na execução atual, ~90 eventos vieram dessas plataformas. **Decisão: somente consulta pública.**
Não contamos com parceria, API privada ou autorização especial: o plano precisa funcionar só com o
que qualquer visitante vê sem login.

**Como descobrimos os eventos**

| Caminho | Como | Custo |
| --- | --- | --- |
| Busca com `site:` | Modelos de `consultas.yaml` (ex.: `site:sympla.com.br {tema} {cidade}`) | Orçamento Brave |
| Listagens públicas por cidade ou categoria | Só se o `robots.txt` permitir; leitura semanal | Requisições |
| Links vindos de outras fontes | Agendas de universidades e comunidades, notícias, diários oficiais apontam para a página de inscrição | Zero (já coletado) |
| Revisita de eventos conhecidos | As URLs das execuções anteriores e os itens em análise | Requisições |
| Sitemap público da plataforma (v1) | O sitemap que a plataforma publica para buscadores (indicado no `robots.txt`); escolhemos pelo endereço da página | Requisições (sitemap em cache por 24 h) |

**Sitemaps na v1 (conferidos em 04/12/2026)**

As listagens dessas plataformas são montadas por JavaScript (não há eventos no HTML), mas a página
de cada evento traz os dados no próprio HTML. Por isso a v1 usa o sitemap (fonte `tipo: sitemap`):

1. Baixa o sitemap (ou os sitemaps filhos de um índice) e guarda a lista por 24 h.
2. Escolhe páginas cujo **endereço** tem um termo de tecnologia de uma lista estrita (IA,
   programação, dados, cloud, hackathon…); palavras genéricas de evento (simpósio, congresso,
   networking, inovação) não bastam, porque as plataformas misturam saúde, direito, vendas etc.
3. Visita poucas por execução (10–20): metade para endereços com cidades do Paraná, o resto para
   os IDs mais novos (o sitemap não traz a data do evento).
4. Lê JSON-LD (Even3, Eventbrite) ou os dados embutidos na página (Sympla), sem IA. Só salva
   evento **futuro**, com data real (até 2 anos à frente) e termo de tecnologia no nome ou na descrição.
5. Páginas de eventos encerrados, removidas (404) ou fora do tema não são visitadas de novo; as
   demais só depois de 14 dias.

| Plataforma | Situação |
| --- | --- |
| Even3 | Ligada. Índice com sitemaps `eventoindividual-futuros` (~5 mil eventos futuros); JSON-LD `Event` |
| Eventbrite Brasil | Ligada. `event_pages` (gzip, poucas dezenas de eventos); JSON-LD `Event` |
| Sympla | Conector pronto, **desligado**: o sitemap não é atualizado desde 15/04/2026 (quase tudo já passou) e o `robots.txt` responde 503 |
| Luma | Fora: o sitemap só tem códigos aleatórios, sem o nome do evento no endereço |
| Doity | Fora: o sitemap só lista páginas de categoria montadas por JavaScript |
| Meetup | Páginas públicas de busca por cidade na categoria tecnologia (JSON-LD), não via sitemap |

**Como coletamos cada página**

- Só páginas públicas de evento e listagens públicas; nada atrás de login, nada de APIs internas
  do site (chamadas que o navegador faz por baixo), nada de contornar bloqueios ou CAPTCHA.
- Respeito a `robots.txt`; no máximo uma visita por página por dia (eventos futuros) e semanal
  para listagens; poucas requisições simultâneas por domínio; User-Agent identificado com contato da ATPG.
- Prioridade para os dados estruturados que a própria página publica (JSON-LD `schema.org/Event`,
  Open Graph), que existem justamente para serem lidos por buscadores.
- Guardamos fatos (nome, datas, local, preço, link) e geramos **descrição própria**; não
  republicamos textos e imagens além do necessário para identificar o evento (doc 09).
- Se uma plataforma bloquear ou pedir para parar, paramos (lista de bloqueio no `fontes.yaml`).

**Se uma plataforma ficar indisponível para nós**

O mesmo evento quase sempre existe fora dela: site do organizador, agenda da universidade ou da
comunidade, notícia ou post público. Por isso a resolução de entidades (doc 05) junta várias fontes
num item, e os gatilhos do [doc 12](12-extracao-enriquecimento-e-novas-passadas.md) procuram a
**página oficial** de todo evento que só tem página de plataforma. A dependência de cada plataforma
é medida no relatório semanal (percentual de eventos com fonte única nela).

> **Parceria (fora do plano atual).** Uma conversa formal da ATPG com as plataformas pedindo
> autorização ou um feed de eventos continua possível no futuro, mas não é premissa de nada aqui.
## Referências

- Encerramento da Custom Search JSON API (fechada a novos clientes; fim em 01/01/2027): avisos
  oficiais do Programmable Search Engine, resumidos por terceiros em nov/2026.
- Preços do Vertex AI Search / Agent Search, Brave, Exa, Tavily e Serper: páginas de preços e
  comparativos públicos de 2026. **Revalidar antes de contratar.**
- Crawl4AI (Apache-2.0) e Firecrawl (AGPL-3.0): repositórios oficiais.
