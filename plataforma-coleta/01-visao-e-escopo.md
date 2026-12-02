# 01 · Visão, escopo e requisitos

## Objetivo

Construir uma plataforma que **descubra, extraia, verifique e publique** informações de tecnologia e
inovação relevantes para Ponta Grossa, Campos Gerais, Paraná e Brasil, de forma:

- **contínua**: cada fonte tem sua própria frequência, de minutos a meses, em vez de uma rodada semanal única;
- **escalável**: adicionar uma coleção, fonte, cidade ou tema é configuração, não reescrita;
- **auditável**: todo dado publicado tem fonte, data de acesso e trecho de evidência;
- **econômica**: o volume roda em infraestrutura própria e modelos abertos, e só o que exige
  qualidade maior usa modelos pagos.

## O que aprendemos com o agente atual (execução de 28/11/2026)

| Observação | Evidência | Implicação para o novo sistema |
| --- | --- | --- |
| Cobertura boa, mas cara e opaca | ~738 buscas em uma única rodada, 473 eventos publicados | Separar descoberta e extração para reaproveitar o que já foi coletado entre rodadas |
| Muito descarte | 362 candidatos rejeitados, dos quais 259 já tinham terminado | Filtrar por data **antes** da extração com IA, usando regras baratas |
| Muitos candidatos para revisão | 128 itens “em análise” sem data ou fonte oficial | Revisitar esses itens automaticamente: monitorar a página até a data sair |
| Campos vazios | 0 imagens, 1 coordenada, 71 preços em 473 eventos | Extração determinística de metadados (Open Graph, JSON-LD `schema.org/Event`) antes da IA |
| Enriquecimento sem IA funciona | Script de Open Graph achou imagem para 196 de 383 eventos | Priorizar extração estruturada da página; IA só para o que sobra |
| Formatos instáveis | O esquema mudou entre rodadas; `discovery_theme` veio como lista | Contratos JSON versionados e validados na saída de cada etapa |
| Sem memória entre rodadas | `first_discovered_date` igual para todos; nada de “atualizado” | Banco persistente com identidade estável e histórico de mudanças |

## Escopo

### Coleções e definição de “item publicável”

| Coleção | Item | Publicável quando |
| --- | --- | --- |
| Eventos | Evento ou edição (inclui chamadas e editais com prazo) | Nome, data ou prazo, local ou formato online e ao menos uma fonte confiável |
| Notícias | Notícia ou artigo | Título, data de publicação, veículo, link e relevância temática e geográfica |
| Licitações | Contratação pública (edital, dispensa, ata) | Identificador oficial (PNCP), órgão, objeto, datas e classificação como tecnologia |
| Informações públicas | Ato oficial, edital de fomento, consulta pública, programa, lei | Fonte oficial, data, órgão e relação com tecnologia ou inovação |
| Novas empresas | Estabelecimento com CNPJ aberto no período | CNAE de tecnologia, município-alvo e situação ativa (sem dados pessoais; veja o doc 09) |

### Geografia

As prioridades atuais continuam: **Ponta Grossa → Campos Gerais → Paraná → Sul → Brasil**. A
geografia vira dado: uma tabela de territórios com código IBGE, hierarquia e peso de prioridade,
e não texto no prompt.

### Fora do escopo (por enquanto)

- Indexar a web brasileira inteira; o foco é a cauda longa **relevante**, não volume.
- Republicar texto integral de notícias: só título, link, metadados e resumo próprio (doc 09).
- Dados pessoais de sócios ou empresários individuais.

## Requisitos funcionais

1. **Registro de fontes declarativo** (YAML ou tabela): tipo, URL ou endpoint, coleção,
   frequência, método, limites, credenciais e geografia (veja o [exemplo](exemplos/registro-de-fontes.yaml)).
2. **Conectores** para APIs oficiais, feeds (RSS/Atom/sitemaps), crawler de sites e busca na web,
   todos com a mesma saída: um *documento bruto* com metadados.
3. **Pipeline de IA em etapas atômicas**, reexecutáveis por documento e versionadas (prompt, modelo, esquema).
4. **Identidade estável** dos itens entre execuções, com histórico de mudanças (data, local, status, preço).
5. **Planejador** que gera novas buscas e crawls para lacunas de cobertura, com orçamento.
6. **Fila de revisão pelos voluntários da ATPG** para baixa confiança e conflitos entre fontes.
7. **Exportação** no formato do site (`data/runs/*.json`) e uma API de leitura para as novas coleções.
8. **Alertas** por coleção e filtro (ex.: “licitação de TI aberta em Ponta Grossa”), por e-mail,
   RSS ou WhatsApp. **Fora do escopo inicial** (decisão 11 do doc 11).

## Requisitos não funcionais

| Requisito | Meta inicial |
| --- | --- |
| Frescor | Licitações: diário. Eventos: diário para fontes conhecidas e semanal para descoberta. Notícias: de hora em hora. CNPJ: mensal |
| Precisão | ≥ 95% dos campos essenciais corretos em amostra auditada (doc 09) |
| Custo | **US$ 10/mês** (busca Brave); IA local sem custo por token; parada automática ao atingir o limite |
| Reprodutibilidade | Qualquer item publicado pode ser reconstruído a partir dos documentos brutos guardados |
| Portabilidade | Provedores de busca e de modelo intercambiáveis por configuração |
| Conformidade | Respeito a robots.txt e limites das fontes, LGPD e direitos autorais (doc 09) |
| Operação | Um mantenedor consegue operar; falhas de uma fonte não derrubam as demais |
