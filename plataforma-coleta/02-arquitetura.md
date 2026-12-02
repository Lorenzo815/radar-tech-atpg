# 02 · Arquitetura

## Princípios

1. **Etapas pequenas, idempotentes e reexecutáveis.** Cada etapa lê arquivos, grava outros e pode
   rodar de novo sem duplicar nada (chaves por hash de conteúdo ou ID estável).
2. **Determinístico primeiro, IA depois.** Regras, metadados estruturados (JSON-LD, Open Graph,
   APIs) e filtros baratos eliminam a maior parte do ruído antes de qualquer chamada de modelo.
3. **Tudo é guardado.** O documento bruto (HTML, PDF, JSON) fica no acervo. Mudar um prompt ou
   modelo permite reprocessar sem recoletar.
4. **Contratos explícitos.** A saída de cada etapa tem um esquema versionado (Pydantic, que gera JSON Schema).
5. **Foco definido por configuração.** Temas, territórios, consultas e fontes ficam em arquivos de
   configuração (doc 04). Mudar o foco é editar um arquivo, não reescrever código ou prompts.
6. **Provedores atrás de interfaces.** Busca, crawler e LLM são *adapters*; trocar de provedor é configuração.

## Decisões atuais

| Tema | Decisão |
| --- | --- |
| Onde roda | **Tudo local**, em uma máquina com GPU de 16–24 GB |
| Linguagem | **Python** para coleta, processamento e IA; o site continua em Next.js |
| Armazenamento | **Arquivos** (JSONL, JSON, Parquet) + **DuckDB** para consultas; sem servidor de banco (doc 06) |
| IA | **gpt-oss-20b local** para todas as tarefas; gateway desligado |
| Busca na web | **Brave** apenas, com orçamento mensal (doc 04) |
| Entrega ao site | Arquivos JSON exportados para o repositório do site (eventos no formato atual) |

## Componentes

```mermaid
flowchart TB
  subgraph Configuração
    CFG[config/<br/>fontes · temas · territórios · consultas · publicação]
  end

  subgraph Controle
    ORQ[Orquestrador<br/>comando único, agendado pelo Agendador de Tarefas do Windows]
    PLN[Planejador IA<br/>lacunas → tarefas]
    BUD[Orçamento<br/>buscas Brave / mês]
  end

  subgraph Coleta
    API[Conectores de API<br/>PNCP, Compras.gov, QD, RFB]
    FEED[Leitor de feeds<br/>RSS, Atom, sitemaps]
    SRCH[Busca web<br/>Brave]
    CRW[Crawler<br/>HTTP + navegador sob demanda]
  end

  subgraph Acervo
    FS[(Arquivos locais<br/>brutos · documentos · itens · histórico)]
    DDB[[DuckDB<br/>consultas sobre os arquivos]]
  end

  subgraph Processamento
    NORM[Normalização<br/>texto, JSON-LD, Open Graph]
    TRI[Triagem]
    EXT[Extração estruturada]
    VER[Verificação]
    RES[Resolução de entidades]
    ENR[Enriquecimento]
    SUM[Resumo PT-BR]
  end

  subgraph Saída
    POL[Política de exibição]
    EXP[Exportador<br/>JSON → repositório do site]
    REV[Fila de revisão<br/>voluntários ATPG]
    EVAL[Cobertura e qualidade]
  end

  LLM[[gpt-oss-20b<br/>Ollama / vLLM na GPU local]]

  CFG --> ORQ & PLN
  PLN --> ORQ
  BUD -.limita.-> SRCH & PLN
  ORQ --> API & FEED & SRCH & CRW
  SRCH -->|URLs candidatas| CRW
  API & FEED & CRW --> FS
  FS --> NORM --> TRI --> EXT --> VER --> RES --> ENR --> SUM --> FS
  TRI & EXT & RES & SUM & PLN -.-> LLM
  FS --> DDB --> EVAL --> PLN
  VER -->|baixa confiança| REV --> FS
  FS --> POL --> EXP
```

### Controle

- **Configuração**: fonte da verdade sobre *o que* coletar e *onde* focar (veja os
  [exemplos](exemplos/)). Estado de execução (último sucesso, ETag, cursor) fica em `acervo/estado/`.
- **Orquestrador**: um comando (`radar executar --plano diario`) que percorre as fontes vencidas,
  roda as etapas pendentes e exporta. Agendado pelo **Agendador de Tarefas do Windows** (ou cron no
  WSL). Sem fila distribuída: as etapas rodam em sequência, com paralelismo assíncrono **dentro**
  de cada etapa (downloads simultâneos, lotes para o modelo).
- **Planejador**: lê a cobertura (DuckDB sobre os arquivos) e os itens em análise e propõe novas
  buscas e revisitas (doc 05).
- **Orçamento**: contador mensal de buscas Brave em `acervo/orcamento/`. Ao atingir o limite, o
  orquestrador deixa de agendar buscas pagas até o mês seguinte.

### Coleta

Todos os conectores produzem um **documento**, gravado como bruto + linha de metadados
(formato no [doc 06](06-modelo-de-dados.md)).

### Processamento

Cada etapa é uma **tarefa atômica** (doc 05) com:

- entrada: `document_id` e/ou `item_id`;
- saída: registro validado por esquema, mais uma linha em `execucoes-ia/` (modelo, versão do prompt, tokens, latência);
- política de falha: novas tentativas; depois, mais raciocínio (N2, N3); por fim, a revisão pelos voluntários.

### Saída

- **Política de exibição**: decide quais campos e registros saem do acervo para cada destino (doc 06).
- **Exportador**: grava os JSON no repositório do site e faz o commit e push (o deploy na Vercel é automático).
- **Fila de revisão**: itens com confiança baixa ou conflito vão para os voluntários (doc 09).
- **Cobertura e qualidade**: matriz território × tema × coleção, rendimento das buscas e taxa de
  reprovação. Alimenta o planejador e o relatório semanal.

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
  participant A as Acervo (arquivos)
  P->>S: "hackathon Ponta Grossa 2027"
  S-->>C: 10 URLs
  C->>C: baixa HTML, lê JSON-LD/Open Graph
  C->>A: bruto + linha em documentos/
  A->>T: título, snippet e metadados
  T-->>A: relevante=evento, prioridade alta
  A->>X: texto limpo + esquema Evento
  X-->>A: campos + trechos de evidência + confiança
  A->>V: regras (data futura, município IBGE, URL ok) + evidência literal
  V-->>A: aprovado / revisar
  A->>R: chave de bloqueio (nome, ano, cidade) + similaridade
  R-->>A: novo item ou fusão com item existente
```

## Bibliotecas (recomendação)

| Camada | Recomendação |
| --- | --- |
| HTTP e crawling | `httpx` (HTTP/2), `selectolax`, `extruct` (JSON-LD/Open Graph), `trafilatura` (texto), Crawl4AI ou Playwright (páginas em JavaScript) |
| PDFs | `pymupdf` / `pdfplumber`; Tesseract só para escaneados |
| Dados tabulares e consultas | **DuckDB** e Polars (CNPJ, cobertura, deduplicação) |
| Contratos | Pydantic v2 (gera JSON Schema para a saída estruturada do modelo) |
| Cliente de LLM | SDK `openai` apontando para o servidor local (`base_url` do Ollama ou vLLM) |
| Similaridade | `rapidfuzz`; embeddings locais opcionais (modelo multilíngue pequeno na mesma GPU) |
| Linha de comando | `typer` (comandos `coletar`, `processar`, `exportar`, `executar`) |

## Organização do código (futuro)

```text
plataforma-coleta/
  config/
    fontes.yaml           # registro de fontes
    temas.yaml            # taxonomia: palavras-chave pt/en, CNAEs, termos de licitação
    territorios.csv       # IBGE, hierarquia, prioridade, apelidos
    consultas.yaml        # modelos de consulta e orçamento por célula
    gatilhos.yaml         # regras que geram novas passadas (doc 12)
    publicacao.yaml       # política de exibição por coleção e destino
  radar/
    conectores/           # pncp.py, compras_gov.py, querido_diario.py, rfb_cnpj.py, rss.py
    busca/                # interface + brave.py
    crawler/              # fetch http, render navegador, robots, limites por domínio
    ia/
      tarefas/            # triagem, extracao, verificacao, resolucao, resumo, proximos_passos, planejador
      esquemas/           # modelos Pydantic por coleção
      prompts/            # prompts versionados (arquivo + hash)
      cliente.py          # LLMClient (local; gateway desligado)
    passadas/             # gatilhos, fila de tarefas, deduplicação, cotas e profundidade
    acervo/               # leitura e escrita atômica de arquivos, consultas DuckDB
    exportar/             # site (data/runs e data/<colecao>), revisão
    cli.py
  avaliacao/
    conjunto-ouro/        # itens rotulados para medir precisão
```
