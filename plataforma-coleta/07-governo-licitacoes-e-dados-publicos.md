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

**Decisão: coletar e organizar tudo; escolher o que exibir depois.**

1. Baixar a carga do mês completa (job mensal; guardar o hash de cada arquivo).
2. Converter **todos** os arquivos para Parquet no acervo local (`acervo/cnpj/AAAA-MM/`, particionado
   por UF), com DuckDB direto dos CSVs (separador `;`, codificação latin-1). Isso preserva a base
   nacional inteira, inclusive `Socios`, `Simples` e as tabelas de domínio, para usos futuros, e
   ocupa poucos GB em disco.
3. Gerar **visões** a partir dessa base, todas definidas por configuração (`territorios.csv` e `temas.yaml`):
   - **novas empresas no mês** por território prioritário (data de início de atividade no mês);
   - **empresas de tecnologia** pelos CNAEs dos temas, principal ou secundário;
   - **agregados** por município, CNAE, porte, natureza jurídica e mês.
   - Atenção: a Receita usa **código próprio de município** (tabela `Municipios`), não o IBGE.
     Manter uma tabela de equivalência Receita ↔ IBGE.
4. Gravar as visões como itens da coleção `empresas` (com todos os campos da fonte) e como agregados.
5. A **exportação** para o site aplica a política de exibição (doc 06): hoje, listar todas as
   empresas das visões, incluindo empresários individuais e MEI, como você decidiu.

### Dados pessoais (LGPD)

Guardar tudo no acervo é compatível com a decisão de escolher depois o que mostrar, mas a base contém
**dados pessoais**: nome de empresários individuais e MEI na razão social, nome e parte do CPF de
sócios, telefone e e-mail. Por isso:

- o **acervo fica privado** (máquina local e backup), fora do repositório público;
- a **política de exibição** é revisada antes de cada nova plataforma ou campo publicado;
- o site mantém um **canal de correção e remoção** (e-mail da ATPG) e um processo para atendê-lo.

Detalhes no [doc 09](09-qualidade-riscos-e-conformidade.md).
### Usos no portal

- “Novas empresas de tecnologia em Ponta Grossa”: lista de PJs e gráfico mensal.
- Enriquecimento de organizadores de eventos e vencedores de licitações (CNAE, porte, município).
- Indicadores para a ATPG: crescimento do setor por município e CNAE.

## Alertas (comum às três coleções)

> **Decisão atual: sem alertas por enquanto.** O desenho abaixo fica registrado para uma fase futura.

- Assinatura = filtro salvo (coleção + território + tema + palavra-chave) + canal (e-mail, RSS, WhatsApp).
- Gatilho: item novo ou **mudança relevante** (prazo prorrogado, licitação suspensa, evento cancelado).
- Resumo diário para não inundar o usuário; envio imediato só para “proposta aberta e prazo < 72 h”.
