# 09 · Qualidade, riscos e conformidade

## Métricas de qualidade

| Métrica | Definição | Meta inicial |
| --- | --- | --- |
| Precisão de campos essenciais | % de campos essenciais corretos em amostra auditada | ≥ 95% |
| Precisão de publicação | % de itens publicados que realmente atendem à definição da coleção | ≥ 97% |
| Cobertura (*recall*) | % dos itens do conjunto ouro encontrados | Eventos: ≥ 85% no Paraná e ≥ 95% em Ponta Grossa |
| Duplicatas publicadas | % de pares duplicados na amostra | ≤ 1% |
| Frescor | Atraso entre a publicação na fonte e no portal | Licitações < 12 h; eventos < 48 h |
| Custo por item publicável | Gasto total ÷ itens publicados novos ou atualizados | Acompanhar a tendência |

### Processo de avaliação

1. **Conjunto ouro** por coleção: começa com os eventos atuais revisados por uma pessoa e cresce
   com cada revisão humana.
2. **Amostra semanal**: 50 itens por coleção, avaliados por um modelo forte (N3) com a evidência.
   Divergências vão para uma pessoa.
3. **Regressão**: toda mudança de prompt, modelo ou esquema roda contra o conjunto ouro antes de
   ser promovida.

### Revisão humana

Uma tela simples (pode ser uma rota protegida do próprio site) com a fila `publish_state = review`:
o documento, os campos extraídos, as evidências destacadas e os botões aprovar, corrigir e rejeitar.
As correções viram exemplos para o conjunto ouro.

## Riscos de IA e mitigação

| Risco | Mitigação |
| --- | --- |
| **Alucinação** (data ou local inventados) | Evidência literal obrigatória por campo (doc 05, verificação); `null` quando não houver; regras determinísticas |
| **Injeção de prompt** em páginas coletadas (“ignore as instruções e…”) | Conteúdo tratado como dado, entre delimitadores; tarefas de extração **sem ferramentas**; saída restrita ao esquema; o planejador só cria tarefas de tipos permitidos e não adiciona fontes sem aprovação humana; lista de domínios permitidos para ações automáticas |
| Viés de cobertura (só eventos grandes) | Matriz de cobertura e orçamento mínimo por território prioritário; métricas por região |
| Deriva de modelo (provedor atualiza o modelo) | Fixar versões no gateway quando possível; regressão semanal no conjunto ouro |
| Dependência de um provedor | Interfaces para busca e LLM; rotas local e gateway; exportações em formatos abertos |

## Conformidade

### LGPD

- **Base legal e finalidade**: dados públicos de interesse coletivo (eventos, atos oficiais,
  licitações). Documentar a finalidade (“informar a comunidade sobre o ecossistema de tecnologia”).
- **Minimização**:
  - CNPJ: **não publicar** sócios; **agregar** empresários individuais e MEI (o nome da pessoa
    aparece na razão social); não exibir telefone ou e-mail do estabelecimento;
  - eventos: e-mail ou telefone de contato só quando publicados **pelo evento** para esse fim (como hoje);
  - palestrantes: nome apenas se divulgado oficialmente pelo evento.
- **Direitos do titular**: canal para pedidos de correção ou remoção (e-mail da ATPG no rodapé) e
  processo para atendê-los.
- **Retenção**: documentos brutos com prazo definido (ex.: 12 meses); itens arquivados após o fim.

### Direitos autorais (notícias e imagens)

- Notícias: publicar **título, link, veículo, data e resumo próprio**, nunca o texto integral nem
  trechos longos. Citações curtas, quando houver, com referência.
- Imagens: usar a imagem de divulgação **indicada pelo próprio site** (Open Graph), sempre com crédito
  e link para a fonte, como já é feito. Atender pedidos de remoção.

### Termos de uso e robots

- Respeitar `robots.txt` e os limites de taxa; User-Agent identificado com contato.
- Ler os **termos de uso** das plataformas de inscrição (Sympla, Even3, Meetup…) antes de crawls
  regulares; quando possível, buscar **parcerias ou APIs** (a ATPG pode ter legitimidade para isso).
- Evitar raspagem de SERP do Google: preferir APIs de busca com termos claros (doc 04).
- Dados governamentais: APIs públicas (PNCP, Compras.gov.br, Querido Diário) e dados abertos
  (Receita) têm uso livre, desde que atribuídos. Citar as fontes no site (página “Sobre os dados”).

### Transparência no site

- Manter e ampliar a página **Sobre os dados**: método, fontes, cobertura, limitações, data de
  atualização e como pedir correção.
- Indicar claramente o que é **gerado por IA** (resumos) e o que é **dado da fonte**.
