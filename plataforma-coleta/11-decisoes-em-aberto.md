# 11 · Decisões

## Decisões tomadas (02/12/2026)

| # | Tema | Decisão | Consequência |
| --- | --- | --- | --- |
| 1 | Hardware de IA | **GPU própria de 16–24 GB** | gpt-oss-20b local para todas as tarefas; medir vazão na fase 0 |
| 2 | Linguagem do pipeline | **Python** | Site continua em Next.js/TypeScript; contratos em Pydantic |
| 3 | Busca na web | **Brave apenas** | Interface `SearchProvider` mantida para trocar no futuro |
| 4 | Vertex AI Search | **Não usar** | Ele busca só conteúdo indexado por nós; o foco em temas e cidades vem da configuração (doc 04) |
| 5 | Armazenamento | **Arquivos + DuckDB, sem banco** | Gatilhos para adotar SQLite ou Postgres no doc 06 |
| 6 | Hospedagem | **Tudo local** | Coleta pausa com a máquina desligada; backup diário (doc 08) |
| 7 | Entrega ao site | **JSON no repositório**: eventos em `data/runs` (formato atual); novas coleções em `data/<colecao>` com `/api/<colecao>` no site | Site sem mudanças na fase 2; páginas novas na fase 4 |
| 8 | Modelos hospedados (AI Gateway) | **Nenhum por enquanto** | Rota implementada, mas desligada; qualidade garantida por verificação e voluntários |
| 9 | Empresas e dados pessoais | **Coletar e organizar tudo; decidir depois o que exibir** em cada plataforma | Acervo privado; política de exibição por destino (docs 06 e 09) |
| 10 | Plataformas de inscrição | **Somente consulta pública**, em baixa frequência; sem contar com parceria | Gatilhos buscam a página oficial de cada evento para reduzir a dependência (docs 04 e 12) |
| 11 | Alertas | **Nenhum por enquanto** | Desenho mantido no doc 07 para o futuro |
| 12 | Revisão humana | **Voluntários da ATPG** | Fila via GitHub Issues privado (recomendado) ou planilha (doc 09) |
| 13 | Orçamento | **US$ 10/mês** | ~3.000 buscas Brave/mês; IA sem custo por token |
| 14 | Coleções iniciais | **Todas** | Roadmap por camadas: núcleo → coleta mínima das 5 → IA → planejador → páginas |
| 15 | Territórios prioritários | **Manter a lista atual** (Ponta Grossa, Campos Gerais, Paraná, Sul) | Expandir editando `territorios.csv` |

## Ainda em aberto

| # | Pergunta | Proposta | Quando |
| --- | --- | --- | --- |
| A | Ferramenta da fila de revisão | GitHub Issues em repositório privado | Fase 3 |
| B | Quais campos de empresas exibir no site | Razão social, nome fantasia, CNAE, município, data de abertura e porte; sem sócios e contatos | Fase 4 |
| C | Onde fica o acervo e o backup | Disco local fora do OneDrive + disco externo | Fase 0 |
| D | Ollama ou vLLM | Ollama para começar (Windows); vLLM no WSL2 se a vazão não bastar | Fase 0 |
| E | Quais gatilhos ligar primeiro | Os de licitações e CNPJ (só regras, sem busca paga) na fase 1; eventos e notícias na fase 2 | Fase 1 |
| F | Ligar a rota da OpenAI? | Sim, desligada por padrão, só para máquinas sem GPU e itens “revisar”, com teto mensal dentro dos US$ 10 (doc 13) | Antes do exportador |
| G | Onde fica a fila de contribuições | GitHub Issues privado, a mesma ferramenta da revisão (doc 13) | Com a página `/contribuir` |
| H | Como publicar com mais frequência | JSON no repositório agora; Vercel Blob + revalidação quando passar de uma publicação por semana (doc 13) | Fase 2 |
| I | Bônus de ranking local nas notícias | Exigir 2+ termos de tecnologia para o bônus de Ponta Grossa/Paraná, para notícia local sem tecnologia não passar à frente | Próxima rodada da v1 |
| J | Sympla | Manter desligado enquanto o sitemap estiver parado (desde 15/04/2026); reavaliar mensalmente | Mensal |

## Itens a verificar na fase 0

- Cobertura de **Ponta Grossa e dos Campos Gerais no Querido Diário**; senão, onde está o diário oficial
  de cada município e em que formato.
- Limites de taxa atuais da API do PNCP e do Portal da Transparência.
- Local atual de download dos dados abertos do CNPJ e tabela de municípios Receita ↔ IBGE.
- Preço vigente e crédito gratuito mensal da Brave Search API.
- Termos de uso de Sympla, Even3, Doity, Meetup e Luma para coleta automatizada.
