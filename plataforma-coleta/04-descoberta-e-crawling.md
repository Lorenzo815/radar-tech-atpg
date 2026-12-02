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
| **Vertex AI Search** (renomeado *Agent Search*) | **Seus dados** (sites próprios ou até ~50 domínios) | US$ 1,50 (Standard) a 4,00 (Enterprise) / 1.000 + armazenamento | Busca semântica sobre um conjunto **fixo** de sites | **Não busca a web aberta.** Útil só para indexar um corpus que já temos, o que Postgres FTS e pgvector também fazem |
| Grounding com Google Search (Gemini) | Google | ~US$ 14 / 1.000 após cota gratuita | Respostas com fontes | Devolve resposta, não lista de resultados; caro para descoberta em massa |
| **Brave Search API** | Independente | ~US$ 5 / 1.000 (há créditos gratuitos mensais) | Índice próprio, termos de uso claros, bom para pt-BR | Cobertura local menor que a do Google em sites pequenos |
| **Serper** (resultados Google via SERP) | Google | ~US$ 0,30–1,00 / 1.000 conforme plano | Muito barato, resultados “do Google” | Raspagem de SERP: zona cinzenta jurídica e de ToS |
| **Exa** | Próprio, semântico | ~US$ 4–12 / 1.000 + conteúdo | Busca por similaridade (“páginas como esta”) | Cobertura brasileira a validar |
| **Tavily** | Agregado | ~US$ 8 / 1.000 | Busca e extração na mesma chamada | Mais caro |
| **SearXNG** (auto-hospedado) | Metabusca | Infraestrutura própria | Sem custo por consulta | Depende de motores de terceiros e pode violar ToS; instável |

> Preços mudam com frequência; confirmar na fase 0. As fontes usadas estão nas [referências](#referências).

### Recomendação

- **Interface `SearchProvider`** com `search(query, locale, recency, site?) -> list[Result]`.
- **Primário: Brave** (independente e com termos claros). **Secundário: Serper** para
  comparação de qualidade numa amostra, decidindo depois se vale manter. **Exa** opcional para
  “encontre páginas parecidas com estas 20 fontes boas”.
- **Cache de consultas** (chave: consulta normalizada + provedor + janela de 7 dias) e
  **deduplicação de URLs** antes de qualquer download.
- Vertex (*Agent Search*) só faz sentido se quisermos busca semântica **sobre o nosso próprio
  acervo** sem manter pgvector. Hoje não recomendamos.

## Geração de consultas

As consultas são geradas a partir de **dados**, não de um prompt gigante:

```text
territórios (IBGE, prioridade)  ×  temas (taxonomia)  ×  formatos (evento, chamada, hackathon…)
×  idiomas (pt, en)  ×  janela (mês atual, próximos 3 meses, ano)
```

- Modelos de consulta por coleção, ex.: `"{formato} {tema} {cidade} {ano}"`,
  `"inscrições {formato} {tema} {estado} {mês} {ano}"`, `site:sympla.com.br {tema} {cidade}`.
- **Orçamento por célula**: Ponta Grossa e Campos Gerais recebem mais consultas que um estado
  sem histórico de eventos.
- **Aprendizado**: guardar o rendimento de cada consulta (itens publicáveis ÷ resultados). Modelos de
  baixo rendimento perdem prioridade, e o planejador propõe variações para os de alto rendimento.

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

## Referências

- Encerramento da Custom Search JSON API (fechada a novos clientes; fim em 01/01/2027): avisos
  oficiais do Programmable Search Engine, resumidos por terceiros em nov/2026.
- Preços do Vertex AI Search / Agent Search, Brave, Exa, Tavily e Serper: páginas de preços e
  comparativos públicos de 2026. **Revalidar antes de contratar.**
- Crawl4AI (Apache-2.0) e Firecrawl (AGPL-3.0): repositórios oficiais.
