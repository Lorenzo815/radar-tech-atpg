# Plataforma de Coleta do Radar Tech

Proposta de arquitetura e plano de implementação para evoluir o Radar Tech de **uma rodada semanal
de um agente de IA** para uma **plataforma de coleta contínua, escalável e auditável**, cobrindo:

| Coleção | Exemplo de pergunta que o portal responde |
| --- | --- |
| **Eventos** | “Quais eventos de tecnologia acontecem nos Campos Gerais nos próximos 30 dias?” |
| **Notícias** | “O que saiu esta semana sobre inovação e tecnologia em Ponta Grossa e no Paraná?” |
| **Licitações** | “Quais compras públicas de TI estão com propostas abertas na região?” |
| **Informações públicas** | “Que editais, leis, consultas e programas públicos de tecnologia foram publicados?” |
| **Novas empresas (CNPJ)** | “Quantas empresas de tecnologia abriram em Ponta Grossa este mês?” |

> Este diretório contém apenas documentação. Nenhum código do site depende dele.

## Resumo executivo

1. **Separar “descobrir” de “entender”.** A coleta (APIs, feeds, crawler, busca) é determinística,
   barata e repetível. A IA entra depois, em **tarefas atômicas** com entrada e saída em JSON
   validado: triagem, extração, verificação, deduplicação, enriquecimento e resumo.
2. **Cada coleção tem uma estratégia própria.** Licitações, dados públicos e CNPJ vêm de **fontes
   oficiais fixas e APIs** (PNCP, Compras.gov.br, Receita Federal, diários oficiais). Não precisam de
   busca na web nem de Vertex. Eventos e notícias têm cauda longa e precisam de **descoberta**
   (busca + crawler + feeds).
3. **Google Vertex não é a peça certa para descobrir a web.** A *Custom Search JSON API* está fechada
   para novos clientes e será encerrada em 1º/01/2027. O Vertex AI Search (renomeado *Agent Search*
   em 2026) indexa **o seu próprio conteúdo**, não a web inteira. Para descoberta, a recomendação é
   uma API de busca independente (Brave, Serper ou Exa) **atrás de uma interface própria**, para que
   o provedor possa ser trocado.
4. **IA híbrida com roteamento por custo.** A maior parte do volume (triagem, extração, resumo) roda
   em um modelo aberto local, o **gpt-oss-20b** (Apache 2.0, ~16 GB), servido com vLLM ou Ollama.
   Casos difíceis, o planejador e as avaliações sobem para modelos maiores via **Vercel AI Gateway**,
   que não cobra markup sobre tokens. As duas rotas usam a mesma interface compatível com OpenAI.
5. **Laço agêntico com orçamento.** Um *planejador* lê a matriz de cobertura (geografia × tema ×
   coleção), identifica lacunas e gera novas buscas e crawls, com limite de custo e critérios de
   parada. Ele substitui a rodada única do agente atual.
6. **Proveniência em tudo.** Cada campo publicado aponta para a fonte e o trecho que o comprova.
   Sem evidência, o campo fica nulo, como já acontece hoje.

## Documentos

| # | Documento | Conteúdo |
| --- | --- | --- |
| 01 | [Visão, escopo e requisitos](01-visao-e-escopo.md) | Objetivos, lições do agente atual e requisitos funcionais e não funcionais |
| 02 | [Arquitetura](02-arquitetura.md) | Componentes, fluxo de dados, filas, contratos entre etapas |
| 03 | [Fontes por coleção](03-fontes-por-colecao.md) | Onde e como coletar cada coleção, frequência e método |
| 04 | [Descoberta e crawling](04-descoberta-e-crawling.md) | APIs de busca (comparativo), crawler, politeness, deduplicação, detecção de mudanças |
| 05 | [Pipeline de IA](05-pipeline-de-ia.md) | Tarefas atômicas, roteamento local × gateway, laço planejador, avaliação |
| 06 | [Modelo de dados](06-modelo-de-dados.md) | Esquema Postgres, contratos JSON, proveniência, saída para o site |
| 07 | [Governo: licitações e dados públicos](07-governo-licitacoes-e-dados-publicos.md) | PNCP, Compras.gov.br, diários oficiais, Receita Federal, alertas |
| 08 | [Infraestrutura, custos e operação](08-infraestrutura-custos-e-operacao.md) | Onde roda cada peça, estimativas de custo, observabilidade |
| 09 | [Qualidade, riscos e conformidade](09-qualidade-riscos-e-conformidade.md) | LGPD, direitos autorais, robots/ToS, alucinação, métricas de qualidade |
| 10 | [Roadmap](10-roadmap.md) | Fases, entregas e critérios de aceite |
| 11 | [Decisões em aberto](11-decisoes-em-aberto.md) | Perguntas que precisam de resposta antes ou durante a implementação |
| — | [exemplos/registro-de-fontes.yaml](exemplos/registro-de-fontes.yaml) | Exemplo do registro declarativo de fontes |

## Visão geral em uma imagem

```mermaid
flowchart LR
  subgraph Descoberta
    R[Registro de fontes] --> S[Agendador]
    P[Planejador IA] -->|novas buscas e URLs| S
    S --> A[Conectores de API]
    S --> F[Feeds RSS/sitemaps]
    S --> B[Busca na web]
    S --> C[Crawler]
  end
  A & F & B & C --> D[(Documentos brutos)]
  D --> T[Triagem IA]
  T --> X[Extração estruturada IA]
  X --> V[Verificação: regras e evidência]
  V --> E[Deduplicação e entidades]
  E --> N[Enriquecimento]
  N --> DB[(Banco: itens publicáveis)]
  DB --> Q[Avaliação e cobertura]
  Q --> P
  DB --> J[Exportação JSON e API]
  J --> Site[Site Radar Tech]
  DB --> Al[Alertas]
```

## Relação com o site atual

O site continua consumindo arquivos de execução em `data/runs/` no formato já suportado
(`src/lib/normalize.ts`). Na primeira fase, a plataforma **gera exatamente esse formato** para a
coleção de eventos. Assim, a troca do agente atual pela nova coleta não exige mudanças no site. As
novas coleções ganham páginas próprias depois (veja o [roadmap](10-roadmap.md)).
