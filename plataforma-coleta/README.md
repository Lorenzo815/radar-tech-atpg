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

> O site não depende deste diretório. Além da documentação, ele contém a **v1 local** da coleta (abaixo).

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
   em 2026) indexa **o seu próprio conteúdo**, não a web inteira. A descoberta usa a **Brave Search
   API** (~3.000 consultas/mês dentro do orçamento de **US$ 10/mês**), atrás de uma interface própria.
   O foco em cidades e temas vem de arquivos de configuração expansíveis (doc 04).
4. **Tudo local, sem banco.** Toda a IA roda no **gpt-oss-20b** (Apache 2.0, ~16 GB) numa GPU própria
   de 16–24 GB, com Ollama ou vLLM, em níveis de raciocínio baixo, médio e alto. O acervo é um
   conjunto de **arquivos (JSONL e Parquet) consultados com DuckDB**. A rota do Vercel AI Gateway
   existe, mas fica desligada. Casos que o modelo não resolve vão para **voluntários da ATPG**.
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
| 05 | [Pipeline de IA](05-pipeline-de-ia.md) | Tarefas atômicas, níveis de raciocínio do modelo local, laço planejador, avaliação |
| 06 | [Modelo de dados](06-modelo-de-dados.md) | Acervo em arquivos + DuckDB, contratos JSON, política de exibição, saída para o site |
| 07 | [Governo: licitações e dados públicos](07-governo-licitacoes-e-dados-publicos.md) | PNCP, Compras.gov.br, diários oficiais, Receita Federal (CNPJ completo) |
| 08 | [Infraestrutura, custos e operação](08-infraestrutura-custos-e-operacao.md) | Máquina local, orçamento de US$ 10/mês, agendamento, backup, observabilidade |
| 09 | [Qualidade, riscos e conformidade](09-qualidade-riscos-e-conformidade.md) | Revisão por voluntários, LGPD, direitos autorais, robots/ToS, alucinação |
| 10 | [Roadmap](10-roadmap.md) | Fases, entregas e critérios de aceite |
| 11 | [Decisões](11-decisoes-em-aberto.md) | Decisões tomadas e perguntas que ainda estão em aberto |
| 12 | [Extração, enriquecimento e novas passadas](12-extracao-enriquecimento-e-novas-passadas.md) | Como cada coleção é extraída e enriquecida, e como os resultados geram novas coletas |
| — | [exemplos/registro-de-fontes.yaml](exemplos/registro-de-fontes.yaml) | Exemplo do registro declarativo de fontes |
| — | [exemplos/territorios.csv](exemplos/territorios.csv) · [temas.yaml](exemplos/temas.yaml) · [consultas.yaml](exemplos/consultas.yaml) | Configuração do foco: onde, sobre o quê e como buscar |
| — | [exemplos/gatilhos.yaml](exemplos/gatilhos.yaml) | Regras que transformam sinais dos itens em novas passadas |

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
  N --> DB[(Acervo: arquivos + DuckDB)]
  DB --> Q[Avaliação e cobertura]
  Q --> P
  DB --> J[Exportação JSON e API]
  J --> Site[Site Radar Tech]
  V -->|dúvida| H[Voluntários ATPG]
  H --> E
```

## Relação com o site atual

O site continua consumindo arquivos de execução em `data/runs/` no formato já suportado
(`src/lib/normalize.ts`). Na primeira fase, a plataforma **gera exatamente esse formato** para a
coleção de eventos. Assim, a troca do agente atual pela nova coleta não exige mudanças no site. As
novas coleções ganham páginas próprias depois (veja o [roadmap](10-roadmap.md)).

## v1 local: execuções manuais com IA local

Uma página web local dispara coletas manualmente, usa o **gpt-oss-20b via Ollama** e grava tudo no
acervo em arquivos (doc 06). Cobre **licitações** (PNCP), **notícias** (RSS) e **eventos** (URLs
informadas e descoberta opcional pela Brave). Informações públicas e CNPJ ficam para a v2.

| | Windows | Linux |
| --- | --- | --- |
| Instalar (Python, dependências, Ollama, modelo) | `.\instalar.ps1` | `./instalar.sh` |
| Modelo menor (máquina sem GPU) | `.\instalar.ps1 -Modelo qwen3:4b` | `./instalar.sh --modelo qwen3:4b` |
| Iniciar | `.\iniciar.ps1` | `./iniciar.sh` (`--sem-navegador` em servidores) |
| Serviço permanente | — | `./instalar.sh --servico` (systemd de usuário) |
| Acervo (dados coletados) | `%LOCALAPPDATA%\RadarTech\acervo` | `~/.local/share/radartech/acervo` |
| Ambiente Python | `%LOCALAPPDATA%\RadarTech\venv` | `~/.local/share/radartech/venv` |

Depois de iniciar, abra **http://127.0.0.1:8765**. A página só aceita conexões locais e não tem login.

- **Configuração**: `.env` (criado a partir de `exemplo.env`): `BRAVE_API_KEY`, `RADAR_MODELO`,
  `OLLAMA_URL`, `RADAR_ACERVO`. O `.env` e o acervo nunca vão para o repositório.
- **Foco**: `exemplos/territorios.csv`, `temas.yaml`, `consultas.yaml` e `feeds-noticias.yaml`.
- **Desempenho**: sem GPU, o gpt-oss-20b leva ~2–3 min por notícia (CPU de 8 núcleos). Use poucas
  chamadas de IA por execução ou um modelo menor.
- **Novas passadas**: as tarefas sugeridas por regras e pela IA (doc 12) ficam na aba “Novas
  passadas”, onde podem ser removidas ou restauradas. Na v1 elas não são executadas automaticamente.
