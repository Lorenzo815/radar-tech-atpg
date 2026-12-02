# 08 · Infraestrutura, custos e operação

## Decisão: tudo local

| Peça | Onde roda |
| --- | --- |
| Coleta, processamento, orquestrador | Máquina local (Windows; Python nativo ou WSL2) |
| Modelo gpt-oss-20b | **GPU local de 16–24 GB**, via **Ollama** (mais simples no Windows) ou **vLLM** no WSL2 (melhor vazão em lote) |
| Acervo | Pasta local (`acervo/`), em disco **fora do OneDrive** para não sincronizar GBs de arquivos brutos |
| Consultas | DuckDB (biblioteca, sem servidor) |
| Agendamento | Agendador de Tarefas do Windows (ou cron no WSL2) |
| Site | **Vercel** (como hoje), recebendo JSON por commit no repositório |
| Backup | Cópia diária do acervo para disco externo; opcional: armazenamento na nuvem barato |

### Requisitos da máquina (estimativa)

| Recurso | Mínimo | Confortável |
| --- | --- | --- |
| GPU | 16 GB (contexto até ~32 mil tokens) | 24 GB (contexto maior, lotes maiores) |
| RAM | 32 GB | 64 GB (DuckDB sobre a base completa do CNPJ) |
| Disco | 100 GB livres (CNPJ em Parquet + brutos de alguns meses) | 500 GB SSD |
| Rede | Banda comum; downloads mensais de ~8 GB do CNPJ | — |

> Vazão real do gpt-oss-20b (documentos por hora) e consumo de memória com o contexto usado
> serão medidos na fase 0.

### Limitações de “tudo local” e mitigação

| Limitação | Mitigação |
| --- | --- |
| Máquina desligada = sem coleta | Tarefas tolerantes a atraso: ao ligar, o orquestrador roda o que venceu. Licitações usam janelas de data, então nada se perde, só atrasa |
| Disco quebrado | Backup diário; o acervo bruto pode ser recoletado na maior parte |
| GPU ocupada com outros usos | Etapas de IA em janelas noturnas; fila de documentos pendentes persiste em arquivos |
| Voluntários não acessam a máquina | Revisão via GitHub Issues ou planilha (doc 09) |

## Orçamento: US$ 10/mês

| Item | Custo | Como cabe no orçamento |
| --- | --- | --- |
| **Busca Brave** | ~US$ 5 / 1.000 consultas | US$ 10 ≈ 2.000 consultas pagas + crédito gratuito mensal (~1.000; confirmar) ≈ **3.000 consultas/mês** |
| IA | US$ 0 por token (local); custo de energia | — |
| APIs governamentais (PNCP, Querido Diário, Receita, Compras.gov.br) | Gratuitas | — |
| Hospedagem do site | Vercel (plano atual) | — |
| Banco de dados | Nenhum (arquivos) | — |

### Como distribuir as ~3.000 consultas por mês

| Uso | Consultas/mês | Observação |
| --- | --- | --- |
| Descoberta de eventos (território × tema) | ~1.800 | Ordenadas por prioridade × peso × rendimento |
| Lacunas do planejador | ~600 | Itens em análise, próximas edições de eventos, temas sem cobertura |
| Notícias (complemento ao RSS) | ~300 | Só para lacunas; o grosso vem de RSS |
| Reserva | ~300 | Para campanhas e testes de novas consultas |

- O orquestrador **para de buscar** ao atingir o limite do mês; fontes fixas continuam funcionando.
- Cache de 7 dias evita pagar duas vezes pela mesma consulta.
- Se o rendimento justificar, o orçamento pode subir. O relatório semanal mostra o **custo por item publicado**.

## Operação e observabilidade

| Sinal | Como medir | Alerta quando |
| --- | --- | --- |
| Saúde das fontes | `acervo/estado/fontes.json`: último sucesso e erros | Fonte sem sucesso há mais de 2× a sua frequência |
| Produção | Itens novos, atualizados e cancelados por dia e coleção | Queda > 50% semana a semana |
| Qualidade | Taxa de reprovação na verificação e de escalonamento | Alta repentina (mudança de layout ou de prompt) |
| Orçamento | Consultas Brave usadas no mês | 80% do limite |
| Frescor | Idade do último item por coleção | Licitações > 24 h; notícias > 6 h (com a máquina ligada) |
| Revisão | Itens pendentes com os voluntários | Mais de 7 dias sem decisão |

- Logs estruturados (JSON) por execução, em `acervo/logs/`.
- **Relatório semanal** gerado como Markdown ou HTML local (DuckDB → tabelas e gráficos simples) e,
  se desejado, publicado como parte da página “Sobre os dados”.
- *Runbook* por tipo de falha: fonte mudou o layout, API fora do ar, GPU indisponível (etapas de IA
  esperam; coleta continua), orçamento esgotado.

## Segurança e segredos

- Chaves (Brave, Portal da Transparência, token do GitHub para exportar e para a revisão) num
  arquivo `.env` local **fora do repositório** ou no Gerenciador de Credenciais do Windows.
- Exportação para o site por um token com permissão mínima (só o repositório do site).
- Conteúdo baixado é **dado não confiável**: nunca é executado nem interpretado como instrução (doc 09).

## Quando sair do “tudo local”

| Sinal | Próximo passo |
| --- | --- |
| Precisa de coleta 24/7 com a máquina desligada | Mover coleta sem IA (PNCP, RSS) para GitHub Actions ou uma VM barata; IA continua local |
| Qualidade do modelo local insuficiente em alguma tarefa | Ligar a rota do AI Gateway só para essa tarefa, com orçamento próprio |
| Vários colaboradores rodando a plataforma | Adotar SQLite ou Postgres (gatilhos no doc 06) |
