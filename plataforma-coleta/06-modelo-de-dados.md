# 06 · Modelo de dados

## Visão geral

```mermaid
erDiagram
  SOURCES ||--o{ FETCH_JOBS : agenda
  FETCH_JOBS ||--o{ DOCUMENTS : produz
  DOCUMENTS ||--o{ EXTRACTIONS : gera
  EXTRACTIONS }o--|| ITEMS : "resolve para"
  ITEMS ||--o{ ITEM_SOURCES : "comprovado por"
  ITEMS ||--o{ ITEM_VERSIONS : historico
  ITEMS }o--o{ ENTITIES : menciona
  ITEMS }o--|| TERRITORIES : localizado
  AI_RUNS }o--|| DOCUMENTS : processa
  SEARCH_QUERIES ||--o{ DOCUMENTS : descobre
```

## Tabelas principais (Postgres)

```sql
-- Territórios: geografia como dado, não como texto no prompt.
create table territories (
  ibge_code     text primary key,          -- ex.: '4119905' (Ponta Grossa)
  name          text not null,
  kind          text not null,             -- municipio | microrregiao | uf | regiao | pais
  parent_code   text references territories,
  priority      smallint not null default 0 -- Ponta Grossa/Campos Gerais > PR > Sul > BR
);

-- Registro de fontes (espelho do YAML, com estado de execução).
create table sources (
  source_id     text primary key,
  collection    text not null,             -- eventos | noticias | licitacoes | info_publica | empresas
  kind          text not null,             -- api | feed | site | search_template
  config        jsonb not null,            -- endpoint, filtros, frequência, limites
  enabled       boolean not null default true,
  last_success  timestamptz,
  last_error    text,
  state         jsonb not null default '{}' -- etag, cursor, última data consultada
);

-- Fila de trabalho (SKIP LOCKED).
create table fetch_jobs (
  job_id        bigserial primary key,
  source_id     text references sources,
  kind          text not null,             -- fetch | search | revisit | extract | …
  payload       jsonb not null,
  priority      smallint not null default 0,
  run_after     timestamptz not null default now(),
  attempts      smallint not null default 0,
  status        text not null default 'queued',
  locked_at     timestamptz
);

-- Documentos brutos (o conteúdo fica no armazenamento de objetos).
create table documents (
  document_id   text primary key,          -- sha256 do conteúdo normalizado
  url           text not null,
  canonical_url text,
  source_id     text references sources,
  fetched_at    timestamptz not null,
  http_status   smallint,
  content_type  text,
  storage_key   text not null,
  simhash       bigint,
  structured    jsonb,                     -- JSON-LD, Open Graph, microdata extraídos (N0)
  text_md       text,                      -- texto limpo (opcional; pode ficar só no objeto)
  discovered_by jsonb
);

-- Itens publicáveis (uma linha por evento, notícia, licitação, ato ou empresa).
create table items (
  item_id         text primary key,        -- estável: br-<coleção>-<slug>-<hash8>
  collection      text not null,
  status          text not null,           -- scheduled | ongoing | call_open | canceled | …
  publish_state   text not null,           -- published | review | rejected | archived
  title           text not null,
  data            jsonb not null,          -- campos específicos da coleção (validados por esquema)
  territory_code  text references territories,
  starts_on       date,
  ends_on         date,
  deadline_on     date,
  confidence      real,
  first_seen_at   timestamptz not null,
  last_verified_at timestamptz not null,
  embedding       vector(768),
  search_tsv      tsvector generated always as (to_tsvector('portuguese', title || ' ' || coalesce(data->>'summary', ''))) stored
);

-- Evidência por item e fonte.
create table item_sources (
  item_id       text references items,
  document_id   text references documents,
  source_type   text,                      -- official_event_site | registration_platform | pncp | …
  facts         jsonb not null,            -- { "start_date": "trecho literal", … }
  accessed_at   timestamptz not null,
  primary key (item_id, document_id)
);

-- Histórico de mudanças (data, local, status, preço…).
create table item_versions (
  item_id       text references items,
  version       int,
  changed_at    timestamptz not null,
  diff          jsonb not null,
  primary key (item_id, version)
);

-- Entidades: organizações (com CNPJ quando houver), órgãos públicos, programas.
create table entities (
  entity_id     text primary key,
  kind          text not null,             -- organizacao | orgao_publico | programa | veiculo
  name          text not null,
  cnpj          text,
  data          jsonb
);

-- Auditoria de IA.
create table ai_runs (
  run_id        bigserial primary key,
  task          text not null,             -- triagem | extracao | verificacao | …
  document_id   text,
  item_id       text,
  provider      text not null,             -- local-vllm | ai-gateway
  model         text not null,
  prompt_hash   text not null,
  schema_version text not null,
  input_tokens  int, output_tokens int,
  cost_usd      numeric(10,6),
  latency_ms    int,
  ok            boolean not null,
  error         text,
  created_at    timestamptz not null default now()
);

-- Rendimento das buscas (alimenta o planejador).
create table search_queries (
  query_id      bigserial primary key,
  provider      text not null,
  query         text not null,
  collection    text,
  territory_code text,
  theme         text,
  executed_at   timestamptz not null,
  results       int,
  new_documents int,
  publishable_items int
);
```

## Contratos por coleção (`items.data`)

Cada coleção tem um modelo Pydantic versionado (`schema_version`). Campos essenciais:

| Coleção | Campos essenciais | Campos opcionais |
| --- | --- | --- |
| Eventos | nome, datas ou prazo, formato, cidade/UF ou online, link oficial ou de inscrição | horários, local, endereço, preço, público, palestrantes, imagem |
| Notícias | título, veículo, data de publicação, URL, resumo próprio, temas | autor, entidades citadas, imagem (só miniatura e link) |
| Licitações | nº de controle PNCP, órgão (CNPJ), objeto, modalidade, datas de abertura e encerramento de propostas, situação, município | valor estimado, itens, link do edital, classificação temática |
| Informações públicas | tipo (lei, edital, consulta, ato, programa), órgão, data, título, URL oficial, resumo | prazo, valor, público-alvo |
| Empresas | CNPJ (estabelecimento), razão social (PJ), CNAE principal, município, data de início de atividade, porte | CNAEs secundárias, nome fantasia |

O contrato de **eventos** espelha o formato que o site já lê (`tech_events_brasil_*.json`), para
que o exportador gere arquivos compatíveis sem tocar no site.

## Identificadores estáveis

- Eventos: `br-<nome-normalizado>-<ano>-<cidade|online>-<uf>-<hash8>`, o mesmo padrão do agente atual
  (`event_id_scheme`). Gerado **uma vez** e mantido mesmo se a data mudar.
- Licitações: o **número de controle PNCP** é o ID natural.
- Empresas: CNPJ completo do estabelecimento.
- Notícias: hash da URL canônica.

## Exportação para o site

- **Eventos**: um job gera o arquivo de execução com o mesmo envelope atual (`run_metadata`,
  `searched_geographies`, `search_coverage`, `events`, `rejected_candidates_summary`,
  `data_quality_summary`), agora **calculado pela plataforma**.
- **Novas coleções**: endpoints `GET /api/{colecao}?filtros…` ou arquivos estáticos por coleção.
  As páginas do site entram no roadmap.
- **Imagens**: continuam servidas pela rota `/imagens/[slug]` do site.
