# 11 · Decisões em aberto

Perguntas que mudam o desenho ou o custo. A coluna “Proposta” é a recomendação atual; ela deve ser
confirmada ou ajustada.

| # | Decisão | Opções | Proposta | Quando decidir |
| --- | --- | --- | --- | --- |
| 1 | Hardware para o modelo local | GPU própria ou da ATPG (≥ 16 GB) · GPU alugada por hora · sem GPU (tudo no gateway) | Medir na fase 0; começar no **cenário C (híbrido)** | Fase 0 |
| 2 | Linguagem do pipeline | Python · TypeScript | **Python** para coleta e IA; TypeScript no site | Fase 0 |
| 3 | Provedor de busca primário | Brave · Serper · Exa · combinação | **Brave**, com Serper em teste A/B numa amostra | Fase 0, após benchmark |
| 4 | Usar Vertex AI Search (*Agent Search*)? | Sim, para busca semântica do acervo · Não | **Não por agora**: Postgres FTS + pgvector cobrem o acervo; Vertex não busca a web aberta | Revisitar na fase 4 |
| 5 | Banco | Neon · Supabase · Postgres na VM | Gerenciado (Neon ou Supabase) para começar | Fase 0 |
| 6 | Orquestração | Cron + fila Postgres · Prefect · Temporal | **Cron + fila Postgres**; migrar se houver dor | Fase 2 |
| 7 | Como o site recebe os dados | Commit automático de JSON em `data/runs` · API lida pelo site · leitura direta do banco | **JSON no repositório** para eventos (compatível); API para as novas coleções | Fase 1 |
| 8 | Modelos no gateway | Família gpt-oss hospedada · modelos “mini” de outros provedores · modelo forte por tarefa | Mesma família do modelo local para N2, se disponível; modelo forte só em N3 | Fase 0 |
| 9 | Publicação de empresas individuais e MEI | Nominal · apenas agregados | **Apenas agregados** (LGPD) | Fase 1 |
| 10 | Crawls regulares em plataformas de inscrição | Crawl respeitando ToS · parceria/API · só busca | Ler os ToS; buscar parceria via ATPG; enquanto isso, só páginas públicas, em baixa frequência | Fase 2 |
| 11 | Canal de alertas | E-mail · RSS · WhatsApp · Telegram | E-mail e RSS na fase 1; WhatsApp na fase 4 | Fase 1 |
| 12 | Revisão humana | Quem revisa e com que frequência | Voluntários da ATPG, 30 min/dia na fila | Fase 2 |
| 13 | Orçamento mensal | Valor máximo por categoria | Definir após a fase 0 (estimativa: US$ 60–250/mês sem GPU própria) | Fase 0 |
| 14 | Território prioritário além dos Campos Gerais | Curitiba e RMC · norte do PR · outros | Manter a lista atual e expandir por demanda dos associados | Contínuo |

## Itens a verificar na fase 0

- Cobertura de **Ponta Grossa e dos Campos Gerais no Querido Diário**; senão, onde está o diário oficial
  de cada município e em que formato.
- Limites de taxa atuais da API do PNCP e do Portal da Transparência.
- Local atual de download dos dados abertos do CNPJ e tabela de municípios Receita ↔ IBGE.
- Preços vigentes das APIs de busca e disponibilidade de gpt-oss no catálogo do AI Gateway.
- Termos de uso de Sympla, Even3, Doity, Meetup e Luma para coleta automatizada.
