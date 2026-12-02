# 03 · Fontes por coleção

Para cada coleção, a regra é: **API ou dado oficial > feed > crawler de site conhecido > busca na web**.
A busca na web é a mais cara e menos confiável; ela serve para **descobrir fontes novas**, que então
viram entradas fixas no registro.

Legenda de método: 🟢 API/dados abertos · 🔵 feed (RSS/sitemap) · 🟠 crawler de site fixo · 🟣 busca na web

## Eventos

| Fonte | Método | Observações |
| --- | --- | --- |
| Plataformas de inscrição: Sympla, Even3, Doity, Luma, Meetup, gdg.community.dev | 🟠 + 🟣 | Juntas, foram ~90 das URLs da execução atual. Busca por `site:` e páginas de listagem por cidade ou categoria. Ler JSON-LD `schema.org/Event` quando houver. Respeitar termos de uso (doc 09) |
| Sites de comunidades e conferências recorrentes (DevOpsDays, TDC, Python Brasil, WomenHack…) | 🟠 🔵 | Vão para o registro após a primeira descoberta. Monitorar mudanças na página (doc 04) |
| Universidades e institutos (UEPG, UTFPR, IFPR, Unicesumar…), parques tecnológicos e incubadoras | 🟠 🔵 | Agendas e notícias institucionais; muitas têm RSS (WordPress) |
| Associações (ATPG, ACIPG, ACATE, Sebrae, Sistema FIEP, SBC) | 🟠 🔵 | Calendários e notícias |
| Chamadas e editais de fomento (Finep, FAPs como a Fundação Araucária, CNPq, Sebrae) | 🟠 🔵 | Mesmo pipeline de eventos, com tipo `call_*`; prazo é a data principal |
| **Execuções anteriores do agente** | 🟢 | As 473 URLs e os 128 itens “em análise” viram sementes e monitoramento |
| Descoberta aberta | 🟣 | Consultas geradas por território × tema (doc 04) e pelo planejador (doc 05) |

## Notícias

| Fonte | Método | Observações |
| --- | --- | --- |
| Veículos regionais (portais de Ponta Grossa e Campos Gerais), estaduais e nacionais de tecnologia | 🔵 | Lista curada de RSS; a maioria dos portais WordPress expõe `/feed` |
| Agência Estadual de Notícias do PR, gov.br, prefeituras, universidades | 🔵 🟠 | Fontes institucionais, alta confiança |
| GDELT (API de documentos) | 🟢 | Monitoramento amplo e gratuito de notícias por palavra-chave e país; bom para cobertura nacional (verificar limites) |
| Google News RSS de busca | 🔵 | Útil para descoberta, mas não é API oficial: usar com parcimônia e só para achar veículos que depois entram como fonte própria |
| Busca na web com filtro de recência | 🟣 | Para lacunas específicas detectadas pelo planejador |

> Notícias guardam **título, link, veículo, data, resumo próprio e entidades citadas**. O texto
> integral fica só no armazenamento bruto (uso interno), nunca republicado (doc 09).

## Licitações

Detalhado no [doc 07](07-governo-licitacoes-e-dados-publicos.md). Resumo:

| Fonte | Método | Observações |
| --- | --- | --- |
| **PNCP**, API de consulta (`pncp.gov.br/api/consulta/v1`) | 🟢 | Fonte nacional obrigatória pela Lei 14.133/2021. Filtros por município (IBGE), UF, órgão e modalidade |
| **Compras.gov.br**, API de dados abertos | 🟢 | Compras federais (SIASG/Compras.gov), contratos, fornecedores e itens |
| Portais municipais e estaduais / diários oficiais | 🟢 🟠 | Complemento para o que não chega ao PNCP ou chega com atraso |

Busca na web **não** é necessária: as fontes são fixas e oficiais.

## Informações públicas

| Fonte | Método | Observações |
| --- | --- | --- |
| **Querido Diário** (API de diários oficiais municipais) | 🟢 | Busca textual por município (IBGE) e palavras-chave. **Confirmar se Ponta Grossa e os Campos Gerais são cobertos**; senão, crawler do diário municipal |
| Diário Oficial da União e do Estado do PR | 🟢 🟠 | Busca por termos de tecnologia ou inovação e órgãos de interesse |
| Portal da Transparência (CGU), API | 🟢 | Convênios, transferências e despesas (exige chave de acesso gratuita) |
| dados.gov.br (catálogo CKAN) | 🟢 | Descoberta de conjuntos de dados novos |
| Câmara Municipal e Assembleia Legislativa | 🟠 🔵 | Projetos de lei e audiências públicas relacionados a tecnologia e inovação |
| Participa + Brasil e consultas de agências (ANPD, Anatel…) | 🟠 | Já apareceram na execução atual como “consulta pública” |

## Novas empresas (CNPJ)

| Fonte | Método | Observações |
| --- | --- | --- |
| **Dados abertos do CNPJ (Receita Federal)** | 🟢 | Arquivos mensais (~37 zips, ~7,8 GB compactados na carga de out/2026). Filtrar `Estabelecimentos` por município, CNAE e data de início de atividade |
| Consultas pontuais (BrasilAPI, Minha Receita ou equivalentes) | 🟢 | Enriquecer organizadores de eventos e fornecedores de licitações com CNAE e porte |
| Juntas comerciais e notícias | 🟠 🟣 | Opcional: contexto sobre empresas relevantes (investimentos, aberturas) |

Detalhes de processamento, CNAEs e cuidados de LGPD estão nos docs [07](07-governo-licitacoes-e-dados-publicos.md) e [09](09-qualidade-riscos-e-conformidade.md).

## Frequência inicial sugerida

| Coleção | Fontes fixas | Descoberta (busca) |
| --- | --- | --- |
| Eventos | Diária (plataformas e sites conhecidos) | Semanal por território × tema e diária para lacunas do planejador |
| Notícias | 30–60 min (RSS) | Diária, com filtro de recência |
| Licitações | 2–4×/dia (`proposta` aberta) e diária (publicações) | — |
| Informações públicas | Diária (diários oficiais) | — |
| Novas empresas | Mensal (carga da Receita) | — |
