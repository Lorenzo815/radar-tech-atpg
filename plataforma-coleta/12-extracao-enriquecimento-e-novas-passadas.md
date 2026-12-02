# 12 · Extração, enriquecimento e novas passadas

Como cada tipo de dado é **extraído**, como é **enriquecido** e como cada resultado pode **gerar
novas passadas** (revisitas, crawls, consultas a APIs, buscas) para completar ou ampliar a coleta.

## O ciclo comum

Todas as coleções seguem as mesmas etapas. O que muda é a fonte, quanto da extração é
determinística e quais sinais geram novas tarefas.

```mermaid
flowchart LR
  F[(Fila de tarefas)] --> C[Coleta<br/>API, feed, crawler, busca]
  C --> D[Documento bruto]
  D --> N0[N0: extração determinística<br/>JSON da API, JSON-LD, Open Graph, regex]
  N0 --> IA[IA: triagem e extração<br/>só o que faltou]
  IA --> V[Verificação<br/>regras + evidência literal]
  V --> R[Resolução e enriquecimento]
  R --> I[(Item no acervo)]
  I --> S{Sinais<br/>lacunas, menções,<br/>mudanças, prazos}
  S -->|gatilhos por regra| F
  S -->|sugestão da IA por item| F
  I --> P[Planejador<br/>cobertura × orçamento] --> F
  V -->|dúvida| H[Voluntários ATPG] --> I
```

- **Passada** é uma volta nesse ciclo. A primeira vem do registro de fontes ou do planejador; as
  seguintes nascem dos **sinais** dos itens: campos que faltam, menções a outras coisas, mudanças e prazos.
- **N0 primeiro.** A IA só recebe o documento quando a fonte não entregou os campos de forma
  estruturada, e só para os campos que faltam.

### De onde vêm as novas passadas

| Gerador | Quem decide | Custo | Quando roda | Exemplo |
| --- | --- | --- | --- | --- |
| **Gatilhos por regra** ([`gatilhos.yaml`](exemplos/gatilhos.yaml)) | Configuração, sem IA | Zero | A cada item criado ou alterado | Evento sem data → revisitar em 1, 3, 7, 14 e 30 dias |
| **Sugestão por item** (tarefa atômica `proximos_passos`, N1) | gpt-oss-20b, com o item e o documento | Baixo (GPU local) | Itens com campos faltando ou que citam outras coisas | Notícia cita “hackathon da UEPG em março” → buscar a página oficial |
| **Planejador** ([doc 05](05-pipeline-de-ia.md)) | gpt-oss-20b (N2/N3) sobre resumos | GPU local + buscas | Diário ou semanal | Campos Gerais sem eventos de agritech → 4 buscas |
| **Voluntários** | Pessoas, na revisão | Tempo | Quando revisam | “Este evento mudou de página” → revisitar a URL informada |

### Vocabulário fechado de tarefas

A IA **propõe**; quem executa é o orquestrador, e só tarefas deste vocabulário:

| Tarefa | Parâmetros | Custo | Aprovação |
| --- | --- | --- | --- |
| `revisitar` | URL, agenda (ex.: 1d, 7d) | 1 requisição | Automática |
| `crawlear` | URL, profundidade (≤ 2), padrão de links | Requisições | Automática, com limites por domínio |
| `consultar_api` | Fonte do registro e parâmetros | Requisição | Automática |
| `baixar_anexo` | URL de PDF (edital, diário) | Download | Automática, com limite de tamanho |
| `buscar` | Consulta, coleção, nº de resultados | **Orçamento Brave** | Automática dentro do orçamento |
| `consultar_cnpj` | CNPJ, ou razão social + município | Consulta local no Parquet | Automática |
| `derivar_item` | Item de origem, coleção destino | Nenhum (sem coleta) | Automática |
| `reextrair` | Documento, nova versão de prompt ou esquema | GPU local | Automática |
| `propor_fonte` | URL e tipo (RSS, agenda, sitemap) | — | **Voluntário aprova** |
| `revisar` | Item e motivo | Tempo humano | Fila de revisão |

Exemplo de saída da sugestão por item (validada por esquema Pydantic):

```json
{ "item_id": "noticia-2026-12-02-uepg-hackathon-agro",
  "tarefas": [
    { "tipo": "buscar", "consulta": "Hackathon Agro UEPG 2027 inscrições", "colecao": "eventos",
      "motivo": "a notícia cita um hackathon sem link",
      "evidencia": "a UEPG realiza em março o Hackathon Agro" },
    { "tipo": "consultar_cnpj", "razao_social": "AgroData Tecnologia", "municipio": "4119905",
      "motivo": "empresa citada como patrocinadora", "evidencia": "com patrocínio da AgroData Tecnologia" } ] }
```

Toda sugestão precisa de **evidência literal** no documento, como na extração; sem ela, é descartada.

### Proteções contra laço infinito e desperdício

- **Profundidade**: cada tarefa carrega a geração (origem → 1 → 2 → 3). Acima de 3, só o planejador
  ou um voluntário reabre.
- **Deduplicação**: hash de (tipo, alvo normalizado); a mesma tarefa não volta antes de 7 dias.
- **Cotas por tipo e por dia** em `gatilhos.yaml`; buscas sempre debitam do orçamento mensal (doc 08).
- **Politeness**: os limites por domínio do [doc 04](04-descoberta-e-crawling.md) valem também para tarefas geradas.
- **Rendimento**: cada gatilho mede itens novos e campos preenchidos (`acervo/tarefas/`). Gatilho
  sem resultado por 4 semanas é desligado ou reescrito.
- **Injeção de instruções**: o texto das páginas é dado, nunca comando. A IA só escolhe tarefas do
  vocabulário, e o orquestrador valida os alvos (domínios bloqueados, tamanho, esquema de URL).

## Eventos

**Entradas**: páginas de evento em plataformas (consulta pública, [doc 04](04-descoberta-e-crawling.md#plataformas-de-inscrição-sympla-even3-doity-meetup-luma))
e sites oficiais; agendas de universidades, associações e comunidades; resultados de busca;
notícias que citam eventos; consultas públicas e audiências vindas de informações públicas.

### Extração

| Etapa | Como | IA |
| --- | --- | --- |
| Triagem | Domínio conhecido + JSON-LD `Event` → evento direto. Sem isso, a IA decide: evento, listagem, notícia ou irrelevante | N1 só sem sinal estruturado |
| Listagem | Página com vários eventos (agenda): extrai o link de cada um → `crawlear` | N0 (padrões de link) ou N1 |
| Campos estruturados | JSON-LD (`name`, `startDate`, `endDate`, `location`, `offers`, `organizer`, `eventAttendanceMode`, `image`), Open Graph, `<time datetime>` | N0 |
| Campos de texto | Datas em português (“21 a 23 de agosto”), horários, preço, público, formato, palestrantes, prazos de submissão | N1; N2 se houver conflito |
| Normalização | Datas ISO e fuso; município → IBGE; preço → `pricing_status` + mínimo e máximo; formato presencial, online ou híbrido | N0 |
| Verificação | Evidência literal; datas coerentes; cidade existe; link responde | N0 |
| Resolução | Mesmo evento em fontes diferentes: nome normalizado + ano + cidade, depois `rapidfuzz`, depois IA nos pares ambíguos | N0 → N1 |

A saída tem os mesmos campos do arquivo atual de `data/runs` (nome, edição, datas, horários,
inscrições, local, endereço, organizador, preço, público, idiomas, palestrantes, patrocinadores,
imagem e fontes), então o site continua igual.

### Enriquecimento

- Território (IBGE → Campos Gerais → UF → região); tema por `temas.yaml` (regras e, se preciso, N1);
  imagem por Open Graph, como em `scripts/enrich-images.mjs`.
- Organizador → `consultar_cnpj` quando a página mostra o CNPJ ou a razão social é inequívoca.
- **Série**: liga edições do mesmo evento (DevOpsDays Curitiba 2026 → 2027) para prever a próxima.

### Gatilhos de novas passadas

| Sinal | Tarefa gerada | Limite |
| --- | --- | --- |
| Sem data ou local (“em análise”) | `revisitar` a página oficial em 1, 3, 7, 14 e 30 dias | Depois disso, 1 `buscar` "{nome} {ano} data" |
| Só tem página de plataforma | `buscar` o site oficial: "{nome} {organizador}" | 1 busca por evento |
| Página oficial cita outra (inscrição, programação) | `crawlear` profundidade 1 no mesmo domínio | 5 páginas |
| Faltam preço, local ou horário | `revisitar` a página de inscrição | 1 vez |
| Evento futuro | `revisitar` em D-30, D-7 e D-1 (cancelamento, mudança de local, esgotado) | — |
| Evento recorrente terminou | 30 dias depois, `buscar` "{nome} {ano+1}"; repetir a cada 60 dias | 3 buscas por série |
| Domínio rendeu ≥ 3 eventos publicáveis | `propor_fonte` (agenda, RSS ou sitemap do domínio) | Voluntário aprova |
| Célula território × tema vazia | Planejador: `buscar` com os modelos de `consultas.yaml` | Orçamento do mês |

## Notícias

**Entradas**: RSS curados, GDELT e busca com filtro de recência (só para lacunas).

### Extração

| Etapa | Como | IA |
| --- | --- | --- |
| Coleta | RSS: título, link, data, autor, resumo do feed | N0 |
| Texto | Página → `trafilatura` (texto principal) + JSON-LD `NewsArticle` + Open Graph | N0 |
| Relevância | Termos de `temas.yaml` + território no texto → pontuação; casos limítrofes vão para a IA | N0 → N1 |
| Classificação | Tipo (investimento, lançamento, evento, edital ou programa, política pública, pesquisa, prêmio), temas, território | N1 |
| Entidades | Organizações, empresas, cidades, programas, eventos e valores citados, **com o trecho** | N1 |
| Resumo | 2–3 frases próprias e factuais | N1 |
| Agrupamento | A mesma história em vários veículos (URL canônica, SimHash, entidades + data) vira um “assunto” com várias fontes | N0 (+ N1 na dúvida) |

O texto integral fica só no acervo; o site mostra título, veículo, data, resumo próprio e link (doc 09).

### Gatilhos de novas passadas

| Sinal | Tarefa | Coleção destino |
| --- | --- | --- |
| Cita um evento (nome, data ou “inscrições abertas”) | `crawlear` o link citado ou `buscar` a página oficial | Eventos |
| Cita edital, programa, consulta pública ou lei | `consultar_api` (Querido Diário, DOU) ou `buscar` no site do órgão | Informações públicas |
| Cita licitação ou contratação | `consultar_api` no PNCP por órgão e objeto | Licitações |
| Cita empresa (abertura, investimento, aquisição) | `consultar_cnpj` por nome + município | Empresas |
| Veículo achado por busca rende ≥ 3 notícias relevantes | `propor_fonte` com o RSS do veículo | Notícias |
| Assunto com ≥ 3 veículos em 48 h | Marcar como destaque; `revisitar` em 7 dias para desdobramentos | Notícias |

## Licitações

**Entradas**: API do PNCP (JSON estruturado), Compras.gov.br e avisos em diários oficiais. Em
02/12/2026 havia **54 contratações com propostas abertas** em Ponta Grossa (`codigoMunicipioIbge=4119905`),
e os endpoints de detalhe `/api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{sequencial}/itens` e
`…/arquivos` responderam normalmente.

### Extração

| Etapa | Como | IA |
| --- | --- | --- |
| Campos | Direto do JSON: nº de controle, órgão, unidade, município, modalidade, objeto, valor estimado, datas de abertura e encerramento, situação | N0 |
| “É tecnologia?” | `termos_licitacao` dos temas + descrição e códigos CATMAT/CATSER dos itens + órgão de TI | N0 |
| Casos ambíguos | “Sistema de gestão” pode ou não ser software; “câmeras” pode ser vigilância ou TI | N1 |
| Resumo em linguagem simples | Objeto reescrito para leigos e fornecedores locais | N1, só para itens de tecnologia |
| Edital (PDF) | Só itens de tecnologia: exclusividade ME/EPP, local de execução, prazos de impugnação e esclarecimento, habilitação, lotes | N1 com evidência por campo |

### Gatilhos de novas passadas

| Sinal | Tarefa | Limite |
| --- | --- | --- |
| Classificada como tecnologia | `consultar_api` em `/itens` e `/arquivos`; `baixar_anexo` do edital | PDFs até 30 MB |
| Mudança vista em `atualizacao` | `consultar_api` do detalhe; registrar no histórico (retificação, suspensão, revogação) | Diário |
| Encerramento das propostas passou | `consultar_api` de resultado, contrato ou ata em 15, 30 e 60 dias | Endpoint de resultados a confirmar na fase 0 |
| Vencedor conhecido | `consultar_cnpj` do fornecedor; empresa local vencedora vira destaque | — |
| Órgão com ≥ 3 compras de TI no trimestre | Aumentar a frequência para esse órgão (`consultar_api` com o CNPJ dele) | — |
| Aviso no diário sem par no PNCP após 5 dias | `revisar` (atraso ou ente que não publica no PNCP) | — |

## Informações públicas

**Entradas**: diários oficiais (Querido Diário ou crawler), DOU e DOE-PR, Portal da Transparência,
dados.gov.br, Câmara Municipal e ALEP, consultas públicas (Participa + Brasil, agências) e páginas
de editais de fomento.

### Extração

| Etapa | Como | IA |
| --- | --- | --- |
| Localizar | Busca textual com os termos de `temas.yaml` dentro do diário (API ou texto do PDF) → **trechos** | N0 |
| Recortar o ato | Expandir o trecho até os limites do ato (“DECRETO Nº”, “EDITAL”, “PORTARIA”…) | N0 (regex) |
| Identificadores | Tipo e número do ato, datas, valores em R$, prazos, CNPJs citados | N0 (regex) |
| Classificar | Lei, decreto, edital de fomento, chamamento, consulta pública, audiência, convênio, nomeação (descartar)… e relevância temática | N1 |
| Extrair | Órgão, objeto, público-alvo, prazo, valor, como participar, com evidência | N1 |
| Resumo | 1–2 frases em linguagem simples | N1 |

Os PDFs inteiros nunca vão para o modelo, só os atos recortados.

### Gatilhos de novas passadas

| Sinal | Tarefa | Coleção destino |
| --- | --- | --- |
| Trecho cortado no meio do ato | `baixar_anexo` do diário e recortar de novo | Informações públicas |
| Consulta pública, audiência ou chamamento com data | `derivar_item` em eventos (tipo `call_*`, prazo como data principal) | Eventos |
| Edital de fomento citado sem link | `crawlear` a página de editais do órgão ou `buscar` "{órgão} edital {título} {ano}" | Informações públicas |
| Aviso de licitação | `consultar_api` no PNCP pelo órgão e objeto | Licitações |
| Lei ou programa municipal de inovação | `buscar` notícias relacionadas (filtro de recência) | Notícias |
| Termo novo frequente em atos relevantes (ex.: “Parque Tecnológico”) | Sugerir o termo para `temas.yaml` | Configuração (voluntário aprova) |

## Empresas (CNPJ)

**Entrada**: carga mensal completa da Receita, em Parquet no acervo. **Sem IA no volume**: são
dezenas de milhões de linhas.

### Extração e diferenças do mês

| Etapa | Como | IA |
| --- | --- | --- |
| Junção | Estabelecimentos + Empresas + Simples/MEI + tabelas de CNAE, natureza e município (Receita ↔ IBGE) | N0 (DuckDB) |
| Visões | Território × CNAEs dos temas, principal ou secundário | N0 |
| Diferença com o mês anterior | **Novas**, **baixadas ou inaptas**, **mudaram de CNAE** (passaram a ser de tecnologia), **mudaram de município** (chegaram à região) | N0 |
| Casos de fronteira | CNAE genérico (consultoria, comércio) com nome fantasia que sugere tecnologia | N1, só para as novas dos territórios prioritários (dezenas por mês) |

### Gatilhos de novas passadas

| Sinal | Tarefa | Limite |
| --- | --- | --- |
| Nova empresa de tecnologia em território de prioridade 3 | `buscar` "{nome fantasia} {cidade}" para achar o site | 1 busca por empresa; teto mensal em `gatilhos.yaml` |
| Site da empresa encontrado | `crawlear` profundidade 1 (sobre, notícias, eventos) → resumo de atividades | 5 páginas |
| Site tem agenda ou blog | `propor_fonte` | Voluntário aprova |
| Empresa é organizadora de evento, vencedora de licitação ou citada em notícia | Ligar os itens, sem coleta nova | — |
| Baixa de empresa ligada a eventos ou licitações | Marcar nos itens relacionados | — |

## Conexões entre coleções

```mermaid
flowchart LR
  N[Notícias] -->|cita evento| E[Eventos]
  N -->|cita edital ou lei| P[Informações públicas]
  N -->|cita empresa| C[Empresas]
  N -->|cita licitação| L[Licitações]
  P -->|consulta pública ou chamamento| E
  P -->|aviso de licitação| L
  L -->|vencedor| C
  E -->|organizador| C
  C -->|site com agenda| E
  C -->|site com blog| N
```

As ligações ficam no item (`relacionados: [{ item_id, tipo, evidencia }]`) e permitem páginas como
“tudo sobre Ponta Grossa esta semana” sem nova coleta.

## Exemplo ponta a ponta

1. O RSS de um portal de Ponta Grossa traz: “UEPG abre inscrições para o Hackathon Agro em março”.
2. **N0**: notícia, data e veículo. **N1**: relevante (agritech, Ponta Grossa); entidades: UEPG,
   “Hackathon Agro”, março de 2027; não há link para o evento.
3. **Sugestão por item**: `buscar` "Hackathon Agro UEPG 2027 inscrições", com o título como evidência.
4. A busca acha a página no site da UEPG e outra numa plataforma de inscrição. **N0**: o JSON-LD da
   plataforma dá datas e local; **N1** extrai prazos e público da página oficial.
5. **Resolução**: as duas páginas viram um único evento com duas fontes; a notícia fica ligada a ele.
6. **Gatilhos**: organizador UEPG → `consultar_cnpj` (já conhecido); evento futuro → revisitas em
   D-30, D-7 e D-1; a agenda da UEPG já rendeu 3 eventos → `propor_fonte`.
7. Um voluntário aprova a fonte; a partir daí, a agenda da UEPG é lida toda semana **sem busca paga**.

Custo total: 1 busca Brave e alguns minutos de GPU local.

## Como saber se as passadas valem a pena

`acervo/tarefas/` registra cada tarefa com gerador, geração, custo e resultado. O relatório semanal
mostra, por gatilho:

- tarefas executadas, itens novos, campos preenchidos e mudanças detectadas;
- custo (buscas e minutos de GPU) por item novo;
- gatilhos sem resultado em 4 semanas, candidatos a desligar.
