# 06 · Modelo de dados (arquivos primeiro, sem banco)

## Decisão: começar sem banco de dados

Para uma única máquina local, com um operador e coleta em lotes, **arquivos bastam**. Um banco
(SQLite ou Postgres) resolve problemas que ainda não temos:

| Problema que um banco resolve | Precisamos agora? | Como resolvemos com arquivos |
| --- | --- | --- |
| Vários processos escrevendo ao mesmo tempo | Não: um orquestrador roda as etapas em sequência | Cada etapa grava seus próprios arquivos; escrita atômica (grava `*.tmp` e renomeia) |
| Fila de trabalho compartilhada entre máquinas | Não: tudo roda em uma máquina | O “pendente” é calculado: documentos sem extração na versão atual do prompt |
| Consultas analíticas (cobertura, deduplicação, CNPJ) | Sim | **DuckDB** lê JSONL e Parquet direto dos arquivos, sem servidor e sem instalação além de uma biblioteca |
| Busca por similaridade (deduplicação) | Pouco | Similaridade de texto (`rapidfuzz`) dentro de blocos pequenos; embeddings opcionais em `.npy` |
| Servir uma API com muitos acessos | Não: o site lê JSON exportado | Exportação estática para o repositório do site |
| Revisão por vários voluntários ao mesmo tempo | Sim, mas leve | Fila de revisão como *issues* do GitHub ou planilha compartilhada (doc 09) |

**Quando adotar um banco** (gatilhos objetivos):

- mais de uma máquina ou processo de coleta rodando em paralelo → **SQLite** (um arquivo, ainda sem servidor);
- revisão com edição simultânea frequente, ou API servida pela própria plataforma → **Postgres**;
- mais de ~1 milhão de itens com consultas interativas → **Postgres** ou DuckDB persistente.

O formato dos registros (abaixo) é o mesmo em arquivos ou tabelas, então a migração é mecânica.

## Estrutura de pastas

```text
acervo/                               # fora do repositório público (dados privados e brutos)
  brutos/AAAA/MM/DD/<sha256>.<ext>.gz # HTML, PDF, JSON exatamente como baixados
  documentos/AAAA-MM.jsonl            # 1 linha por documento: URL, fonte, data, hash, metadados N0
  extracoes/<colecao>/AAAA-MM.jsonl   # saída da IA por documento (com versão de prompt/modelo)
  itens/<colecao>/<item_id>.json      # estado atual de cada item (1 arquivo por item)
  historico/<colecao>/AAAA-MM.jsonl   # mudanças por item (data, local, status, preço…)
  execucoes-ia/AAAA-MM-DD.jsonl       # auditoria de cada chamada de modelo
  buscas/AAAA-MM.jsonl                # consultas feitas, resultados e rendimento (cache e planejador)
  revisao/pendentes.jsonl             # itens aguardando voluntários
  tarefas/fila.jsonl                  # novas passadas pendentes (doc 12)
  tarefas/AAAA-MM.jsonl               # tarefas executadas: gerador, geração, custo, resultado
  estado/fontes.json                  # por fonte: último sucesso, ETag, cursor, erros
  cnpj/AAAA-MM/                       # carga mensal da Receita convertida para Parquet (por UF)
  orcamento/AAAA-MM.json              # gasto acumulado de buscas no mês
config/                               # versionado no repositório
  fontes.yaml  temas.yaml  territorios.csv  consultas.yaml  gatilhos.yaml  publicacao.yaml
exportacoes/ → repositório do site     # só o que for publicado (ver abaixo)
```

- **Escrita atômica**: grava em `arquivo.tmp` e renomeia, para que uma queda nunca deixe JSON corrompido.
- **Idempotência**: o nome do arquivo bruto é o hash do conteúdo; o item usa `item_id` estável.
  Rodar uma etapa duas vezes não duplica nada.
- **Backup**: a pasta `acervo/` é copiada diariamente para um disco externo ou armazenamento
  na nuvem (opcional e barato), já que tudo é local.

## Registros

### Documento (`documentos/*.jsonl`)

```json
{ "document_id": "sha256…", "url": "https://…", "canonical_url": "https://…",
  "source_id": "pncp-proposta-pr", "collection_hint": "licitacoes",
  "fetched_at": "2026-12-02T12:00:00-03:00", "http_status": 200, "content_type": "text/html",
  "raw_path": "brutos/2026/12/02/ab/abcd….html.gz", "simhash": "…",
  "structured": { "jsonld": [ … ], "opengraph": { … } },
  "discovered_by": { "kind": "search", "provider": "brave", "query": "hackathon ponta grossa 2027" } }
```

### Item (`itens/<colecao>/<item_id>.json`)

```json
{ "item_id": "br-devopsdays-curitiba-2027-curitiba-pr-1a2b3c4d",
  "collection": "eventos", "status": "scheduled", "publish_state": "published",
  "title": "DevOpsDays Curitiba 2027",
  "data": { "start_date": "2027-08-21", "city": "Curitiba", "state_abbreviation": "PR", "…": "…" },
  "territory_code": "4106902",
  "sources": [ { "document_id": "sha256…", "url": "https://…", "source_type": "official_event_site",
                 "accessed_at": "2026-12-02", "facts": { "start_date": "21 de agosto de 2027" } } ],
  "confidence": 0.92, "first_seen_at": "2026-11-28", "last_verified_at": "2026-12-02",
  "schema_version": "eventos@1" }
```

### Execução de IA (`execucoes-ia/*.jsonl`)

```json
{ "task": "extracao", "document_id": "sha256…", "model": "gpt-oss-20b", "provider": "local-ollama",
  "reasoning_effort": "low", "prompt_hash": "…", "schema_version": "eventos@1",
  "input_tokens": 3120, "output_tokens": 410, "latency_ms": 2800, "ok": true }
```

## Contratos por coleção (`item.data`)

Cada coleção tem um modelo Pydantic versionado (`schema_version`). Princípio: **guardar tudo o que
a fonte oferece**; o que aparece no site é decidido depois, na exportação (veja abaixo).

| Coleção | Campos essenciais | Demais campos guardados |
| --- | --- | --- |
| Eventos | nome, datas ou prazo, formato, cidade/UF ou online, link oficial ou de inscrição | horários, local, endereço, preço, público, palestrantes, patrocinadores, imagem, contatos publicados |
| Notícias | título, veículo, data, URL, resumo próprio, temas | autor, entidades citadas, imagem, texto integral (só no acervo, nunca exportado) |
| Licitações | nº de controle PNCP, órgão (CNPJ), objeto, modalidade, datas de propostas, situação, município | valor estimado, itens, arquivos do edital, resultado e vencedor |
| Informações públicas | tipo, órgão, data, título, URL oficial, resumo | trecho do diário, prazo, valor, público-alvo |
| Empresas | CNPJ, razão social, CNAE principal, município, início de atividade, natureza jurídica, porte | todos os campos dos arquivos da Receita: CNAEs secundárias, nome fantasia, endereço, contatos, Simples/MEI, sócios |

## Separação entre acervo e publicação

```mermaid
flowchart LR
  A[(acervo/<br/>tudo o que foi coletado)] --> P{Política de exibição<br/>config/publicacao.yaml}
  P -->|campos permitidos| E[exportacoes/ → site]
  P -->|bloqueado| X[fica só no acervo]
```

- O **acervo** guarda tudo, como você pediu: decidimos depois o que mostrar em cada plataforma.
- Uma **política de exibição** por coleção e por destino (site, API pública, newsletter) define
  quais campos e quais registros saem. Exemplo: “empresas → site: todos os registros, sem
  telefone, e-mail e sócios”. Mudar a política não exige recoletar nada.
- O acervo **não** vai para o repositório público do site. Ele contém textos integrais, dados
  pessoais (sócios, contatos) e volume grande (CNPJ). Veja o doc 09.

## Identificadores estáveis

- Eventos: `br-<nome-normalizado>-<ano>-<cidade|online>-<uf>-<hash8>`, o mesmo padrão do agente
  atual. Gerado **uma vez** e mantido mesmo que a data mude.
- Licitações: **número de controle PNCP**.
- Empresas: CNPJ completo do estabelecimento.
- Notícias: hash da URL canônica.

## Exportação para o site

- **Eventos**: arquivo `data/runs/tech_events_brasil_AAAA-MM-DD.json` no envelope atual, compatível
  com o site sem mudanças, mais `data/enrichment/images.json`.
- **Novas coleções**: `data/<colecao>/AAAA-MM-DD.json` no repositório do site. O site expõe
  `GET /api/<colecao>` lendo esses arquivos (a plataforma é local e não serve API diretamente).
- **Tamanho**: o GitHub recusa arquivos acima de 100 MB. Exporta-se só o recorte publicado (por
  exemplo, empresas de tecnologia nos territórios prioritários), nunca a base inteira do CNPJ.
