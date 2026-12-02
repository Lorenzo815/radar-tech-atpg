# 07 · Governo: licitações, informações públicas e novas empresas

> **Resposta curta à pergunta “precisamos de Vertex para isso?”: não.** As três coleções
> governamentais vêm de **APIs e arquivos oficiais com endereço fixo**. O trabalho aqui é de
> integração, normalização e classificação, não de descoberta na web.

## Licitações

### Fonte principal: PNCP

Desde a Lei 14.133/2021, órgãos federais, estaduais e municipais publicam suas contratações no
**Portal Nacional de Contratações Públicas (PNCP)**. A API de consulta é pública e sem chave
(base `https://pncp.gov.br/api/consulta`; especificação OpenAPI em `/pncp-consulta/v3/api-docs`).

Endpoints relevantes (conferidos na especificação em 02/12/2026; `*` = obrigatório):

| Endpoint | Para quê | Parâmetros |
| --- | --- | --- |
| `GET /v1/contratacoes/proposta` | **Contratações com recebimento de propostas aberto**: o principal para alertas | `dataFinal*`, `pagina*`, `codigoModalidadeContratacao`, `uf`, `codigoMunicipioIbge`, `cnpj`, `codigoUnidadeAdministrativa`, `idUsuario`, `tamanhoPagina` |
| `GET /v1/contratacoes/publicacao` | Contratações publicadas em um período | `dataInicial*`, `dataFinal*`, `codigoModalidadeContratacao*`, `pagina*`, `codigoModoDisputa`, `uf`, `codigoMunicipioIbge`, `cnpj`, … |
| `GET /v1/contratacoes/atualizacao` | Contratações **alteradas** no período (retificações, cancelamentos) | Mesmos de `publicacao` |
| `GET /v1/contratos` · `/v1/contratos/atualizacao` | Contratos e empenhos firmados (quem venceu) | `dataInicial*`, `dataFinal*`, `pagina*`, `cnpjOrgao`, … |
| `GET /v1/atas` · `/v1/atas/atualizacao` | Atas de registro de preço vigentes | `dataInicial*`, `dataFinal*`, `pagina*`, … |

Detalhes de cada contratação (itens, arquivos do edital) estão nos endpoints por órgão, ano e
sequencial, a partir do `numeroControlePNCP` retornado.

### Estratégia de coleta

```mermaid
flowchart LR
  A[proposta aberta<br/>2-4x/dia por UF=PR<br/>+ municípios prioritários] --> N[Normalizar]
  B[publicacao<br/>diário, por modalidade] --> N
  C[atualizacao<br/>diário] --> N
  N --> K{Classificar<br/>tecnologia?}
  K -->|regras: palavras-chave, CATMAT/CATSER| S[Score]
  K -->|ambíguo| L[IA N1: classificar objeto]
  S & L --> I[(items: licitacoes)]
  I --> AL[Alertas]
  D[contratos/atas] --> V[Vencedores → entidades CNPJ]
```

1. **Janela móvel**: consultar `proposta` com `dataFinal` = hoje + 60 dias, filtrando por
   `uf=PR` e pelos municípios prioritários (Ponta Grossa = IBGE `4119905` e os demais dos Campos
   Gerais). Depois, uma varredura nacional mais lenta só para objetos de tecnologia.
2. **`publicacao`** exige `codigoModalidadeContratacao`: iterar pelas modalidades da tabela de
   domínio do manual (pregão eletrônico, dispensa, concorrência etc.).
3. **`atualizacao`** diário para capturar retificações, suspensões e cancelamentos.
4. **Paginação e limites**: respeitar `tamanhoPagina`, *backoff* em 429/5xx e janelas de data
   curtas (1 dia) em consultas nacionais.

### Classificação “é tecnologia?”

- **N0 (regras)**: palavras-chave no `objetoCompra` (software, licença, nuvem, *data center*,
  servidores, rede, cibersegurança, sistema de gestão, desenvolvimento, conectividade, notebook,
  robótica…), códigos de catálogo dos itens (CATMAT/CATSER de TI) e órgãos de tecnologia.
- **N1 (gpt-oss-20b)**: só para os casos ambíguos. Saída:
  `{ is_tech, subcategoria, publico_alvo: ["startups","fornecedores locais",…], resumo }`.
- **Relevância local**: município do órgão e região de entrega; “licitação aberta em Ponta Grossa”
  e “licitação nacional de TI aberta a fornecedores do PR” são filtros diferentes.

### Complementos

- **Compras.gov.br (dados abertos)**: compras federais, contratos, itens e cadastro de fornecedores
  (útil para enriquecer CNPJs que vencem licitações).
- **Diário oficial municipal**: avisos de licitação que ainda não chegaram ao PNCP, ou de entes
  com atraso; monitorar via Querido Diário ou crawler.

## Informações públicas

| Tipo | Fonte | Coleta |
| --- | --- | --- |
| Atos, leis, editais e consultas municipais | Diário Oficial de Ponta Grossa e dos municípios dos Campos Gerais | **Querido Diário** (`GET /gazettes?territory_ids=<IBGE>&querystring=…`), se o município estiver coberto; senão, crawler do site do diário (PDF) |
| Atos federais e estaduais | DOU e Diário Oficial do PR | Busca por termos e órgãos de interesse (MCTI, Finep, SEI-PR, Fundação Araucária) |
| Editais de fomento | Finep, CNPq, FAPs, Sebrae, BNDES | Crawler das páginas de editais e RSS. Mesmo esquema de “chamadas” dos eventos |
| Transferências, convênios e despesas | Portal da Transparência (API com chave gratuita) | Consultas por município e programa |
| Novos conjuntos de dados | dados.gov.br (CKAN) | API de pacotes, filtrando por organização e tema |
| Legislativo | Câmara Municipal, ALEP | Crawler e RSS de projetos e audiências |

**Pipeline**: busca textual (palavras-chave de tecnologia e inovação) → trechos → IA N1 para
classificar e extrair (tipo de ato, órgão, prazo, valor, público) → verificação literal do trecho
→ item. Para PDFs longos, só os trechos encontrados vão ao modelo, nunca o diário inteiro.

## Novas empresas (CNPJ)

### Fonte e volume

- **Dados abertos do CNPJ (Receita Federal)**: carga **mensal** em arquivos zip (`Empresas`,
  `Estabelecimentos`, `Socios`, `Simples`, mais tabelas de domínio como `Cnaes`, `Municipios`,
  `Naturezas`). A carga de out/2026 tinha 37 zips (~7,8 GB compactados), e `Estabelecimentos` passa
  de 70 milhões de linhas. O local de download já mudou antes: partir sempre do repositório
  oficial `gov.br/receitafederal/dados` e do dicionário de campos (“Novo layout dos dados abertos do CNPJ”).

### Processamento (sem IA)

1. Baixar a carga do mês (job mensal; guardar o hash de cada arquivo).
2. Ler `Estabelecimentos` em *streaming* (DuckDB ou Polars direto dos CSVs, que usam `;` e
   codificação latin-1) e filtrar:
   - **município**: atenção, a Receita usa **código próprio de município** (tabela `Municipios`),
     não o IBGE. Manter uma tabela de equivalência Receita ↔ IBGE;
   - **CNAE principal ou secundário** na lista de tecnologia (configurável, ex.: divisão 62
     “atividades dos serviços de TI”, 63 “serviços de informação”, partes de 26, 61 e 72);
   - **data de início de atividade** no mês de referência;
   - **situação cadastral** ativa.
3. Juntar com `Empresas` (razão social, natureza jurídica, porte) e `Simples` (opção pelo Simples/MEI).
4. Gravar como itens `empresas` e **agregados** (por município, CNAE e mês).

### Cuidado com dados pessoais (LGPD)

- **Empresário individual e MEI** costumam ter o **nome da pessoa** (e às vezes parte do CPF) na
  razão social. Recomendação: **publicar apenas agregados** para naturezas jurídicas de pessoa
  física (empresário individual, MEI) e listar nominalmente apenas pessoas jurídicas (Ltda., S.A.,
  SLU etc.).
- **Não publicar** a tabela de sócios. Ela pode ser usada internamente só para contagens.
- Telefone e e-mail do estabelecimento **não** são exibidos.
- Detalhes no [doc 09](09-qualidade-riscos-e-conformidade.md).

### Usos no portal

- “Novas empresas de tecnologia em Ponta Grossa”: lista de PJs e gráfico mensal.
- Enriquecimento de organizadores de eventos e vencedores de licitações (CNAE, porte, município).
- Indicadores para a ATPG: crescimento do setor por município e CNAE.

## Alertas (comum às três coleções)

- Assinatura = filtro salvo (coleção + território + tema + palavra-chave) + canal (e-mail, RSS, WhatsApp).
- Gatilho: item novo ou **mudança relevante** (prazo prorrogado, licitação suspensa, evento cancelado).
- Resumo diário para não inundar o usuário; envio imediato só para “proposta aberta e prazo < 72 h”.
