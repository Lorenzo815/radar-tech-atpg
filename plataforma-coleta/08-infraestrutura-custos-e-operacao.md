# 08 · Infraestrutura, custos e operação

## Onde roda cada peça

| Peça | Opção recomendada para começar | Escala depois |
| --- | --- | --- |
| Site | **Vercel** (como hoje) | — |
| Banco | Postgres gerenciado com `pgvector` (Neon ou Supabase) ou Postgres na mesma VM dos workers | Réplica de leitura para a API |
| Armazenamento bruto | Cloudflare R2 ou S3 (ou MinIO na VM) | Políticas de ciclo de vida: HTML após 180 dias para armazenamento frio |
| Workers de coleta e processamento | **1 VM Linux** (4–8 vCPU, 16 GB RAM) com contêineres | Mais réplicas consumindo a mesma fila |
| Modelo local (gpt-oss-20b) | **GPU com ≥ 16 GB** (24 GB é confortável): máquina própria ou da ATPG, ou GPU na nuvem por hora em janelas de lote | vLLM com *batching*; gpt-oss-120b exige ~80 GB |
| Jobs leves (PNCP, RSS) na fase 1 | **GitHub Actions agendado** (o repositório é público; confirmar cotas) | Migrar para a VM quando houver fila |
| Gateway de IA | **Vercel AI Gateway** (sem markup em tokens; BYOK opcional) | Limites por equipe e orçamento no painel |
| Orquestração | Cron + fila em Postgres | Prefect ou Temporal, se houver muitas dependências entre jobs |

### Três cenários de implantação

| Cenário | Descrição | Prós | Contras |
| --- | --- | --- | --- |
| **A. Tudo local** | Uma máquina com GPU (ex.: 24 GB) roda Postgres, workers e vLLM | Custo recorrente mínimo; dados sob controle | Disponibilidade depende da máquina e da energia; manutenção física |
| **B. Nuvem leve + IA hospedada** | VM barata para os workers; modelos (inclusive gpt-oss) via AI Gateway | Simples de operar; sem GPU | Custo por token cresce com o volume |
| **C. Híbrido (recomendado)** | VM na nuvem para coleta e banco; GPU local ou alugada por hora para lotes de IA; gateway para N3 e *fallback* | Melhor custo por item; tolera a GPU desligada (cai para o gateway) | Duas rotas para monitorar |

## Estimativa de custo mensal (ordem de grandeza)

> Premissas da fase 2 (eventos + notícias + governo), **a validar na fase 0**:
> ~15 mil buscas/mês, ~60 mil páginas baixadas/mês, ~30 mil triagens, ~8 mil extrações,
> ~2 mil adjudicações e avaliações com modelo forte.

| Item | Cálculo | Faixa |
| --- | --- | --- |
| Busca web (Brave) | 15 mil × ~US$ 5/mil | ~US$ 75 |
| Busca web (alternativa Serper) | 15 mil × ~US$ 0,3–1/mil | ~US$ 5–15 |
| IA local (N1/N2) | Energia e amortização da GPU; tokens sem custo marginal | Depende do hardware |
| IA hospedada (*fallback* N2, ~10% do volume) | ~5–10 M tokens × preço de modelo barato | ~US$ 2–20 |
| IA forte (N3: planejador, conflitos, avaliação) | ~2–4 M tokens × preço de modelo forte | ~US$ 10–60 |
| VM de workers | 4–8 vCPU / 16 GB | ~US$ 20–60 |
| Postgres gerenciado | Plano pequeno | US$ 0–30 |
| Armazenamento de objetos | Dezenas de GB | < US$ 5 |
| **Total** | | **~US$ 60–250/mês**, sem contar a GPU própria |

Comparação: a rodada atual do agente fez ~738 buscas **mais** o raciocínio de um modelo forte sobre
todo o conteúdo, a cada semana. O novo desenho reaproveita o que já foi coletado e só paga modelo
forte onde ele agrega.

### Controles de custo

- Orçamento mensal por categoria (busca, tokens hospedados, tokens fortes) com **parada automática**.
- Cache de buscas (7 dias) e de downloads (ETag, `Last-Modified`).
- Filtros N0 antes de qualquer chamada de modelo (data passada, domínio bloqueado, duplicado).
- Relatório semanal de **custo por item publicável**, por coleção e por fonte.

## Operação e observabilidade

| Sinal | Como medir | Alerta quando |
| --- | --- | --- |
| Saúde das fontes | `sources.last_success`, taxa de erro por fonte | Fonte sem sucesso há mais de 2× a sua frequência |
| Produção | Itens novos, atualizados e cancelados por dia e coleção | Queda > 50% semana a semana |
| Qualidade | Taxa de reprovação na verificação; taxa de escalonamento de modelo | Alta repentina (mudança de layout ou de prompt) |
| Custo | Soma de `ai_runs.cost_usd` e buscas por dia | 80% do orçamento mensal |
| Frescor | Idade do último item por coleção | Licitações > 24 h, notícias > 6 h |
| Fila | Jobs em espera e idade do mais antigo | Acúmulo > 1 h |

- Logs estruturados (JSON) com `job_id`, `source_id`, `document_id` e `item_id`.
- Painel simples: uma página interna no próprio site ou um Metabase/Grafana lendo o Postgres.
- *Runbook* por tipo de falha: fonte mudou o layout, API fora do ar, GPU indisponível (o roteador
  cai automaticamente para o gateway, dentro do orçamento).

## Segurança e segredos

- Chaves (busca, gateway, Portal da Transparência, banco) em variáveis de ambiente ou num cofre,
  nunca no repositório.
- O usuário de banco do site é **somente leitura**.
- O crawler roda isolado (contêiner sem credenciais do banco de produção além da fila).
- Conteúdo baixado é **dado não confiável**: nunca é executado nem interpretado como instrução (doc 09).
