# 02 · Arquitetura

## Princípios

1. **Etapas pequenas, idempotentes e reexecutáveis.** Cada etapa lê um registro, grava outro e
   pode rodar de novo sem duplicar nada (chaves por hash de conteúdo ou ID estável).
2. **Determinístico primeiro, IA depois.** Regras, metadados estruturados (JSON-LD, Open Graph,
   APIs) e filtros baratos eliminam a maior parte do ruído antes de qualquer chamada de modelo.
3. **Tudo é guardado.** O documento bruto (HTML, PDF, JSON) vai para armazenamento de objetos.
   Mudar um prompt ou modelo permite reprocessar sem recoletar.
4. **Contratos explícitos.** A saída de cada etapa tem um esquema versionado (JSON Schema
   gerado a partir de Pydantic ou Zod).
5. **Provedores atrás de interfaces.** Busca, crawler e LLM são *adapters*; trocar de provedor é configuração.

## Componentes

```mermaid
flowchart TB
  subgraph Controle
    REG[Registro de fontes<br/>YAML + tabela sources]
    SCH[Agendador<br/>cron + fila]
    PLN[Planejador IA<br/>lacunas → tarefas]
    BUD[Orçamentos<br/>busca / tokens / crawl]
  end

  subgraph Coleta
    API[Conectores de API<br/>PNCP, Compras.gov, QD, RFB]
    FEED[Leitor de feeds<br/>RSS, Atom, sitemaps]
    SRCH[Busca web<br/>adapter: Brave/Serper/Exa]
    CRW[Crawler<br/>HTTP + navegador sob demanda]
  end

  subgraph Armazenamento
    OBJ[(Objetos<br/>HTML/PDF/JSON brutos)]
    PG[(Postgres<br/>+ pgvector + FTS pt)]
  end

  subgraph Processamento
    NORM[Normalização<br/>texto, metadados, JSON-LD]
    TRI[Triagem]
    EXT[Extração estruturada]
    VER[Verificação]
    RES[Resolução de entidades]
    ENR[Enriquecimento]
    SUM[Resumo PT-BR]
  end

  subgraph Saída
    EXP[Exportador<br/>data/runs JSON]
    APIo[API de leitura]
    ALR[Alertas]
    EVAL[Avaliação e cobertura]
  end

  REG --> SCH
  PLN --> SCH
  BUD -.limita.-> SCH & PLN & TRI & EXT
  SCH --> API & FEED & SRCH & CRW
  SRCH -->|URLs candidatas| CRW
  API & FEED & CRW --> OBJ
  API & FEED & CRW --> PG
  PG --> NORM --> TRI --> EXT --> VER --> RES --> ENR --> SUM --> PG
  PG --> EXP & APIo & ALR & EVAL
  EVAL --> PLN
```

### Controle

- **Registro de fontes**: fonte da verdade sobre *o que* coletar ([exemplo](exemplos/registro-de-fontes.yaml)).
  É sincronizado no banco para guardar estado: último sucesso, ETag, cursor, erros.
- **Agendador**: dispara tarefas conforme a frequência de cada fonte e a prioridade da geografia.
  Na fase 1 basta cron mais uma fila em Postgres (`SELECT … FOR UPDATE SKIP LOCKED`). Se a
  complexidade crescer, migrar para um orquestrador como Prefect ou Temporal (doc 08).
- **Planejador**: lê a matriz de cobertura e os itens “em análise” e produz novas tarefas de
  busca ou crawl (doc 05).
- **Orçamentos**: contadores por dia e mês para buscas pagas, tokens por provedor e páginas
  por domínio. Ao atingir o limite, o agendador para de enfileirar aquele tipo de tarefa.

### Coleta

Todos os conectores produzem um **documento bruto**:

```json
{
  "document_id": "sha256 do conteúdo normalizado",
  "url": "https://…",
  "final_url": "https://… (após redirecionamentos)",
  "source_id": "pncp-contratacoes-proposta",
  "collection_hint": "licitacoes",
  "fetched_at": "2026-12-02T12:00:00-03:00",
  "http": { "status": 200, "etag": "…", "last_modified": "…", "content_type": "text/html" },
  "storage_key": "raw/2026/12/02/ab/abcd….html.gz",
  "discovered_by": { "kind": "search", "query": "hackathon ponta grossa 2027", "provider": "brave" }
}
```

### Processamento

Cada etapa é uma **tarefa atômica** (doc 05) com:

- entrada: `document_id` e/ou `item_id`;
- saída: registro validado por esquema mais métricas (latência, tokens, modelo, versão do prompt);
- política de falha: novas tentativas com *backoff*; depois de N falhas, escala para um modelo
  superior ou para a revisão humana.

### Saída

- **Exportador**: gera os arquivos que o site já consome. Para eventos, o formato
  `data/runs/tech_events_brasil_AAAA-MM-DD.json`; os arquivos podem ser publicados por um commit
  automático ou servidos pela API.
- **API de leitura**: endpoints por coleção para o site e para terceiros (dados abertos).
- **Alertas**: assinaturas com filtro salvo, enviadas por e-mail, RSS ou WhatsApp.
- **Avaliação**: métricas de cobertura, precisão por amostra e frescor, que alimentam o planejador e um painel.

## Fluxo de um item (exemplo: evento)

```mermaid
sequenceDiagram
  participant P as Planejador
  participant S as Busca (Brave)
  participant C as Crawler
  participant T as Triagem (gpt-oss-20b)
  participant X as Extração (gpt-oss-20b)
  participant V as Verificação
  participant R as Resolução
  participant DB as Postgres
  P->>S: "hackathon Ponta Grossa 2027"
  S-->>C: 10 URLs
  C->>C: baixa HTML, lê JSON-LD/Open Graph
  C->>DB: documento bruto + metadados
  DB->>T: título, snippet e metadados
  T-->>DB: relevante=evento, prioridade alta
  DB->>X: texto limpo + esquema Evento
  X-->>DB: campos + trechos de evidência + confiança
  DB->>V: regras (data futura, município IBGE, URL ok) + evidência literal
  V-->>DB: aprovado / revisar
  DB->>R: chave de bloqueio (nome, ano, cidade) + embeddings
  R-->>DB: novo item ou fusão com item existente
```

## Linguagens e bibliotecas (recomendação)

| Camada | Recomendação | Por quê |
| --- | --- | --- |
| Coleta e processamento | **Python 3.12+** (`httpx`, `selectolax`/`trafilatura`, `extruct`, Crawl4AI/Playwright, Pydantic) | Ecossistema de crawling e extração mais maduro; Pydantic gera o JSON Schema para saída estruturada |
| Cliente de LLM | SDK compatível com OpenAI apontando para **AI Gateway** ou **vLLM/Ollama local** | Uma interface para as duas rotas; troca por `base_url` |
| Banco | **Postgres 16+** com `pgvector` e busca textual em português | Fila, estado, itens, vetores e FTS em um só lugar |
| Armazenamento bruto | S3 compatível (Cloudflare R2, MinIO local) | Barato; reprocessamento sem recoleta |
| Site | **Next.js** (este repositório), lendo exportações ou a API | Mantém o que já funciona |
| Contratos | JSON Schema gerado do Pydantic e convertido em tipos TS para o site | Uma fonte de verdade para os dois lados |

> Alternativa: tudo em TypeScript (AI SDK, Crawlee, Zod). É viável, mas o ecossistema de extração
> de PDFs, diários oficiais e dados tabulares é mais forte em Python. Veja as [decisões em aberto](11-decisoes-em-aberto.md).

## Organização sugerida do código (futuro)

```text
plataforma-coleta/
  docs/ (este conteúdo pode migrar para cá)
  config/
    fontes.yaml           # registro de fontes
    territorios.csv       # IBGE, hierarquia, prioridade
    temas.yaml            # taxonomia de temas e palavras-chave
  coleta/
    conectores/           # pncp.py, compras_gov.py, querido_diario.py, rfb_cnpj.py, rss.py
    busca/                # interface + brave.py, serper.py, exa.py
    crawler/              # fetch http, render navegador, robots, limites por domínio
  ia/
    tarefas/              # triagem.py, extracao.py, verificacao.py, resolucao.py, resumo.py, planejador.py
    esquemas/             # modelos Pydantic por coleção (geram JSON Schema)
    prompts/              # prompts versionados (arquivo + hash)
    roteador.py           # local × gateway, escalonamento, orçamentos
  dados/
    migracoes/            # SQL
    exportadores/         # runs JSON para o site, API, alertas
  avaliacao/
    conjunto-ouro/        # itens rotulados para medir precisão
    relatorios/
```
