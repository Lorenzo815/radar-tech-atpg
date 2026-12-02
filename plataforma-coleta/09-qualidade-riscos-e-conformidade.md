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
2. **Amostra semanal**: 50 itens por coleção, reavaliados pelo gpt-oss-20b em raciocínio alto (N3)
   com a evidência, e 10–20 itens revisados pelos voluntários. Sem modelo maior, a revisão humana
   é a medida de referência.
3. **Regressão**: toda mudança de prompt, modelo ou esquema roda contra o conjunto ouro antes de
   ser promovida.

### Revisão pelos voluntários da ATPG

Como a plataforma roda localmente, os voluntários não acessam a máquina. A fila de revisão é
**exportada** para um lugar compartilhado e as decisões voltam por um script:

| Opção | Como funciona | Prós | Contras |
| --- | --- | --- | --- |
| **GitHub Issues em repositório privado** (recomendada) | Um *issue* por item pendente, com campos, evidências e link da fonte; o voluntário aplica o rótulo `aprovar`, `corrigir` ou `rejeitar` e comenta a correção; um script lê os rótulos e atualiza o acervo | Gratuito, histórico e autoria, notificações, funciona no celular | Voluntários precisam de conta no GitHub |
| Planilha compartilhada (Google Sheets) | Uma linha por item; colunas de decisão e correção; o script importa | Familiar para não técnicos | Menos controle de versão; risco de edição acidental |
| Rota protegida no site | Tela própria de revisão | Melhor experiência | Exige um backend acessível pela internet, o que contraria o “tudo local” |

- **Volume esperado**: dezenas de itens por semana. Meta: 30 minutos por dia, divididos entre os voluntários.
- **O que vai para revisão**: confiança baixa, conflito entre fontes, novas fontes propostas pelo
  planejador e a amostra semanal de qualidade.
- As correções viram exemplos para o conjunto ouro.

## Riscos de IA e mitigação

| Risco | Mitigação |
| --- | --- |
| **Alucinação** (data ou local inventados) | Evidência literal obrigatória por campo (doc 05, verificação); `null` quando não houver; regras determinísticas |
| **Injeção de prompt** em páginas coletadas (“ignore as instruções e…”) | Conteúdo tratado como dado, entre delimitadores; tarefas de extração **sem ferramentas**; saída restrita ao esquema; o planejador só cria tarefas de tipos permitidos e não adiciona fontes sem aprovação humana; lista de domínios permitidos para ações automáticas |
| Viés de cobertura (só eventos grandes) | Matriz de cobertura e orçamento mínimo por território prioritário; métricas por região |
| Deriva de modelo (nova versão do modelo local) | Fixar a versão baixada (tag do Ollama ou *hash* dos pesos); regressão no conjunto ouro antes de atualizar |
| Dependência de um provedor | Interfaces para busca e LLM (gateway pronto, mas desligado); acervo em formatos abertos (JSONL, Parquet) |

## Conformidade

### LGPD

**Decisão: coletar e organizar tudo no acervo; decidir depois o que exibir em cada plataforma.**

- **Base legal e finalidade**: dados públicos de interesse coletivo (eventos, atos oficiais,
  licitações, cadastro de empresas). Documentar a finalidade (“informar a comunidade e a ATPG
  sobre o ecossistema de tecnologia”). Dado público continua sendo dado pessoal quando identifica
  uma pessoa; a LGPD vale para o armazenamento, não só para a publicação.
- **Acervo privado**: tudo o que é coletado (inclusive sócios, contatos e nomes de empresários
  individuais e MEI) fica na máquina local e no backup, nunca no repositório público.
- **Política de exibição** (`config/publicacao.yaml`) por coleção e destino. Decisões atuais:
  - empresas: listar todas as empresas das visões, inclusive empresários individuais e MEI;
    campos exibidos definidos na política. Sócios, telefone e e-mail ficam fora até haver nova decisão;
  - eventos: e-mail ou telefone de contato só quando publicados **pelo evento** para esse fim (como hoje);
  - palestrantes: nome apenas se divulgado oficialmente pelo evento.
- **Antes de publicar um campo pessoal novo** (por exemplo, sócios), registrar a decisão e a
  justificativa no doc 11.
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
  regulares. A coleta é **somente consulta pública** (sem login, sem APIs internas, sem contornar
  bloqueios), descrita no [doc 04](04-descoberta-e-crawling.md#plataformas-de-inscrição-sympla-even3-doity-meetup-luma).
- Evitar raspagem de SERP do Google: preferir APIs de busca com termos claros (doc 04).
- Dados governamentais: APIs públicas (PNCP, Compras.gov.br, Querido Diário) e dados abertos
  (Receita) têm uso livre, desde que atribuídos. Citar as fontes no site (página “Sobre os dados”).

### Transparência no site

- Manter e ampliar a página **Sobre os dados**: método, fontes, cobertura, limitações, data de
  atualização e como pedir correção.
- Indicar claramente o que é **gerado por IA** (resumos) e o que é **dado da fonte**.
