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
| 13 | [Entrega, integrações e contribuições](13-entrega-integracoes-e-contribuicoes.md) | Como os dados chegam ao site e a outros destinos, onde a OpenAI pode entrar e como a comunidade envia dados |
| — | [Apresentação técnica](apresentacao/radar-coleta-v1.html) ([.pptx](apresentacao/radar-coleta-v1.pptx)) | Metodologia de coleta e fluxos de dados em 23 slides; gerada por [apresentacao/gerar.py](apresentacao/gerar.py) |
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

Uma página web local dispara coletas manualmente, usa um **modelo local via Ollama** (escolhido pelo
hardware) e grava tudo no acervo em arquivos (doc 06). Cobre **licitações** (PNCP), **notícias** e **eventos**
de Ponta Grossa ao mundo. Informações públicas e CNPJ ficam para a v2.

| Coleção | Fontes padrão (todas conferidas: respondem e o robots.txt permite) |
| --- | --- |
| Notícias | 29 feeds em quatro abrangências: **Ponta Grossa e região** (g1 Campos Gerais, aRede, DC Mais, Diário dos Campos, Prefeitura, UEPG, ACIPG, Portal Comunitário), **Paraná** (Bem Paraná, Tribuna, Sebrae PR, PUCPR), **Brasil** (Tecnoblog, Olhar Digital, Startups.com.br, Baguete, Convergência Digital, Folha Tec, Agência FAPESP, NeoFeed, g1 Tecnologia) e **mundo** (Rest of World, TechCrunch, The Verge, Ars Technica, MIT Technology Review, Wired, BBC, Hacker News). Cada execução escolhe as abrangências; as mais locais vão primeiro para a IA e notícias em inglês são resumidas em português |
| Eventos | **Meetup** (categoria tecnologia: Ponta Grossa, Curitiba, São Paulo e online; JSON-LD, sem IA, horários convertidos para Brasília), **confs.tech** (conferências de tecnologia do mundo todo em JSON aberto; uma fonte para Brasil + online e outra para o mundo), agenda da **UEPG** (IA), plataformas de inscrição **Even3** e **Eventbrite** pelo sitemap público (só eventos futuros com termo de tecnologia; sem IA) e, desligadas por padrão, **Sympla** (sitemap desatualizado), Sebrae PR e Linux Foundation. Luma, Doity e dev.events ficaram de fora (ver doc 04) |
| Licitações | PNCP de Ponta Grossa (ativa), dos demais municípios dos Campos Gerais e do PR inteiro (desativadas) |

| | Windows | Linux |
| --- | --- | --- |
| Instalar (Python, dependências, Ollama, modelo recomendado) | `.\instalar.ps1` | `./instalar.sh` |
| Atualizar ou reparar (depois de `git pull`) | `.\instalar.ps1` de novo | `./instalar.sh` de novo |
| Recriar o ambiente Python do zero | `.\instalar.ps1 -Limpo` | `./instalar.sh --limpo` |
| Conferir a instalação | `python -m radar.verificar` | `python3 -m radar.verificar` |
| Forçar um modelo | `.\instalar.ps1 -Modelo qwen3.5:4b` | `./instalar.sh --modelo qwen3.5:4b` |
| Ver hardware e recomendação | `python -m radar.hardware` | `python3 -m radar.hardware` |
| Iniciar | `.\iniciar.ps1` | `./iniciar.sh` (`--sem-navegador` em servidores) |
| Serviço permanente | — | `./instalar.sh --servico` (systemd de usuário) |
| Acervo (dados coletados) | `%LOCALAPPDATA%\RadarTech\acervo` | `~/.local/share/radartech/acervo` |
| Ambiente Python | `%LOCALAPPDATA%\RadarTech\venv` | `~/.local/share/radartech/venv` |

Depois de iniciar, abra **http://127.0.0.1:8765**. A página só aceita conexões locais e não tem login.

**Rodar o instalador de novo atualiza e repara** (Windows e Linux): para a coleta em execução (e o
serviço systemd, que volta ao final), recria o ambiente Python se ele não rodar mais (ex.: o sistema
atualizou o Python), atualiza as dependências, apaga bytecode antigo, completa o `.env` com chaves novas
sem mexer nas existentes e roda `radar.verificar`, que sobe a aplicação em memória com um acervo
temporário e confere página, CSS/JS (tipo e cache), fontes e critérios; se falhar, recria o ambiente e
confere de novo. Se a página ainda abrir com a aparência antiga, recarregue sem cache (Ctrl+Shift+R).

### Apresentação técnica

[`apresentacao/radar-coleta-v1.html`](apresentacao/radar-coleta-v1.html) é um arquivo único (abre offline;
as fontes do Google entram se houver internet): setas ou espaço para navegar, **F** tela cheia, **L** todos os
slides em rolagem, e Ctrl+P imprime um slide por página (PDF). O mesmo conteúdo está em
[`radar-coleta-v1.pptx`](apresentacao/radar-coleta-v1.pptx), com notas do apresentador. Para editar, mude o
conteúdo em [`apresentacao/gerar.py`](apresentacao/gerar.py) e gere de novo:

```bash
pip install playwright python-pptx    # só para gerar o PPTX (usa o Edge ou o Chrome instalados)
python apresentacao/gerar.py --pptx
```

### Interface

Navegação lateral, lista compacta e painel de detalhes (padrão Linear), escala de cinzas semântica e bordas
desenhadas uma vez (Vercel Geist), cores e logo da ATPG, tema claro por padrão (escuro no botão da barra lateral, salvo no navegador) e layout responsivo.
**Todos os dados** de qualquer item abrem num visualizador de JSON próprio: árvore com renderização sob
demanda (escala para objetos grandes), linhas de aninhamento, cores por tipo, datas legíveis, links seguros,
busca que abre os ramos com resultados, listas de objetos como tabela, JSON bruto colorido, copiar e
navegação por teclado (padrão TreeView do GitHub Primer).

### Seções

| Aba | O que faz |
| --- | --- |
| Executar | Indicadores, um cartão por coleção (abrangências, IA, limites) e o painel da execução: etapa, item em processamento, “X de N”, média por passo, **tempo estimado** e log colorido. O log fica no servidor e em `execucoes/logs/<id>.log`; recarregar a página (ou iniciar em outra aba) retoma o acompanhamento |
| Resultados | Lista por coleção com filtros de status, abrangência e busca. Clicar num item abre o painel com as abas **Resumo** (justificativa, campos), **Evidências** (trechos literais), **Todos os dados** (visualizador de JSON) e **Auditoria** (mudanças, chamadas de IA com tokens, tempo e tentativas, passadas geradas) |
| Fontes e critérios | Por coleção: **adicionar fontes** (feeds RSS, páginas de eventos, municípios/UFs do PNCP; tudo é validado antes de salvar), ativar/desativar e remover; editar os **critérios de relevância** que vão no prompt da IA e os termos extras do filtro |
| Modelos | **Hardware detectado** (GPU/VRAM, RAM, núcleos; Windows e Linux), modelo recomendado, catálogo com encaixe e velocidade esperada, download com progresso e escolha do modelo padrão |
| Novas passadas | Tarefas sugeridas por regras e pela IA, com **o item que as gerou** (clique no título para abrir o item), o motivo e o trecho que justifica; podem ser removidas ou restauradas. Na v1 elas não são executadas automaticamente |
| Histórico | Execuções anteriores (inclusive “interrompida”, se o servidor caiu), parâmetros, resumo e log |

### Modelos por hardware (tamanhos da biblioteca do Ollama, Q4_K_M)

| Hardware | Recomendado | Tamanho |
| --- | --- | --- |
| GPU de 24 GB (RTX 3090/4090) | `qwen3.8:27b` (27B denso) | 18 GB |
| GPU de 16 GB | `gpt-oss:20b` (MoE, 3,6B ativos) | 14 GB |
| GPU de 8 GB (notebooks) | `qwen3.5:9b` | 6,6 GB |
| GPU de 6 GB | `qwen3.5:4b` | 3,4 GB |
| Só CPU com ≥ 24 GB de RAM | `gpt-oss:20b` (em CPU, mesma velocidade medida do `qwen3.5:4b`, ~1,5–2,5 min por notícia, e mais qualidade) | 14 GB |
| Só CPU com pouca RAM | `qwen3.5:4b` ou `qwen3.5:2b` | 3,4 / 2,7 GB |

### Relevância e robustez da IA

- **Critério de relevância**: editável na aba Fontes e critérios (padrão em `exemplos/criterios.yaml`;
  ajustes locais em `acervo/config/ajustes.json`). Basta atender a um critério de “relevante” e a
  nenhum de “não relevante”. A IA escreve uma **justificativa** antes de decidir, e cada análise guarda a
  versão dos critérios usada. Notícias só ficam “relevante” se a IA citar um trecho de tecnologia que
  exista no texto; senão vão para “revisar”.
- **Retentativas**: saída fora do esquema, cortada por repetição ou erro temporário do Ollama são
  repetidos até 3 vezes (temperatura e semente diferentes e um lembrete do erro); cada tentativa fica em
  `acervo/execucoes-ia/`.
- **Desempenho**: sem GPU, o gpt-oss-20b leva ~2–3 min por notícia (CPU de 8 núcleos); com GPU, segundos.
- **Configuração**: `.env` (criado a partir de `exemplo.env`): `BRAVE_API_KEY`, `RADAR_MODELO`,
  `OLLAMA_URL`, `RADAR_ACERVO`. O `.env` e o acervo nunca vão para o repositório. Na barra lateral,
  clicar em **“Brave sem chave”** abre o `.env` no editor do sistema (Bloco de Notas no Windows,
  `xdg-open` no Linux; sem editor, o caminho é copiado); ao salvar, a página detecta a chave sem
  reiniciar (porta e acervo exigem reiniciar). Clicar no caminho do acervo copia o caminho.
- **Foco e fontes padrão**: `exemplos/territorios.csv`, `temas.yaml`, `consultas.yaml`, `criterios.yaml`,
  `feeds-noticias.yaml`, `fontes-eventos.yaml` e `fontes-licitacoes.yaml`.
