# 10 · Roadmap

## Situação em 04/12/2026

| Entrega | Situação |
| --- | --- |
| Site Next.js na Vercel (agenda, páginas de evento, `.ics`, `/api/eventos`, transparência) | ✅ No ar, alimentado pelo agente semanal (`data/runs`) |
| Documentação da plataforma (docs 01–13) | ✅ |
| **v1 local da coleta** (notícias, eventos, licitações; IA local; execuções manuais) | ✅ Windows e Linux, instaladores que reparam, autoverificação |
| Fontes de Ponta Grossa ao mundo (29 feeds, 12 fontes de eventos com sitemaps de plataformas, 17 de licitações) | ✅ |
| Exportador da v1 para o site | ⏳ Próximo (opção B do doc 13) |
| Contribuições da comunidade (`/contribuir` + fila) | ⏳ Desenhado (doc 13) |
| Agendamento, planejador com Brave, informações públicas e CNPJ | v2 |
| Rota opcional da OpenAI (nuvem), embeddings, “Pergunte ao Radar” | Em decisão (doc 11) |

A v1 antecipou parte das fases 0–2 abaixo (cliente de IA com esquema validado, acervo em arquivos,
coleta mínima de três coleções, verificação por evidência e novas passadas por regra e por IA).

**Decisão: todas as coleções desde o início.** Para isso caber em uma pessoa e numa máquina, a
ordem é por **camada**, não por coleção: primeiro o núcleo comum, depois a coleta mínima de todas
as coleções, e só então a IA e o planejador.

```mermaid
gantt
  dateFormat  YYYY-MM-DD
  axisFormat  %d/%m
  section Núcleo
  Fase 0 · Núcleo e medições             :f0, 2026-12-07, 14d
  section Coleta
  Fase 1 · Coleta mínima das 5 coleções  :f1, after f0, 28d
  section IA
  Fase 2 · IA: extração e eventos         :f2, after f1, 28d
  section Agêntico
  Fase 3 · Planejador e revisão           :f3, after f2, 21d
  section Publicação
  Fase 4 · Novas páginas no site          :f4, after f3, 21d
```

> Datas ilustrativas, considerando uma pessoa em meio período. Ajustar após a fase 0.

## Fase 0 · Núcleo e medições (≈ 2 semanas)

**Entregas**
- Projeto Python (`radar`), com linha de comando, escrita atômica de arquivos e leitura via DuckDB.
- `config/` com `territorios.csv`, `temas.yaml`, `consultas.yaml`, `fontes.yaml`, `gatilhos.yaml` e `publicacao.yaml`.
- `LLMClient` apontando para o Ollama ou vLLM local, com saída estruturada validada por Pydantic.
- `SearchProvider` com Brave, contador de orçamento e cache.
- **Medições**: vazão do gpt-oss-20b na GPU (documentos por hora em triagem e extração),
  qualidade da extração em 50 eventos já conhecidos e custo real de 100 buscas Brave.
- **Verificações** pendentes do doc 11 (cobertura do Querido Diário, limites do PNCP, crédito Brave).

**Aceite**
- Uma página de evento vai do download ao item validado, com a linha de auditoria gravada.
- Relatório de medições define o tamanho de lote e as janelas noturnas de IA.

## Fase 1 · Coleta mínima das 5 coleções (≈ 4 semanas)

Fontes fixas, **pouca ou nenhuma IA**, tudo no acervo:

| Coleção | Entrega mínima |
| --- | --- |
| Licitações | PNCP (`proposta`, `publicacao`, `atualizacao`) para PR e municípios prioritários; classificador “é tecnologia?” por regras de `temas.yaml` |
| Empresas | Carga mensal completa do CNPJ em Parquet; visões por território e CNAE |
| Informações públicas | Querido Diário (ou crawler do diário de Ponta Grossa) com termos de `temas.yaml`; editais de fomento por RSS e crawler |
| Notícias | RSS de uma lista curada de veículos e órgãos regionais |
| Eventos | Revisita das URLs da execução atual e JSON-LD/Open Graph das páginas públicas das plataformas, em baixa frequência |

Novas passadas só **por regra** nesta fase ([doc 12](12-extracao-enriquecimento-e-novas-passadas.md)):
detalhes, anexos e atualizações de licitações de tecnologia; diferenças mensais do CNPJ; revisitas de eventos.

**Aceite**
- As cinco coleções acumulam dados no acervo diariamente (com a máquina ligada).
- Relatório semanal mostra volume por coleção, território e fonte.

## Fase 2 · IA: extração, verificação e eventos (≈ 4 semanas)

**Entregas**
- Triagem, extração, verificação por evidência literal, resolução e resumo para eventos e notícias.
- IA N1 para os casos ambíguos de licitações e informações públicas.
- Tarefa `proximos_passos` (sugestão de novas passadas por item) e gatilhos de eventos e notícias (doc 12).
- Descoberta de eventos por busca (território × tema) com o orçamento do mês.
- **Exportador no formato `data/runs`**, para que o site funcione sem mudanças.
- Rodar em **paralelo** com o agente atual por duas semanas e comparar.

**Aceite**
- Cobertura de eventos ≥ à do agente no Paraná e em Ponta Grossa, com precisão ≥ 95% nos campos essenciais.
- `first_discovered_date` e `change_status` passam a refletir o histórico real.

## Fase 3 · Planejador e revisão (≈ 3 semanas)

**Entregas**
- Planejador (doc 05) com orçamento, critérios de parada e aprovação humana para fontes novas.
- Fila de revisão via GitHub Issues privado (ou planilha) e script de importação das decisões.
- Matriz de cobertura e relatório semanal calculados (substituem o autodeclarado do agente).

**Aceite**
- Pelo menos 20% dos itens novos de eventos vêm de lacunas identificadas pelo planejador.
- Orçamento Brave nunca excedido (parada automática testada).
- Fila de revisão atendida em até 7 dias.

## Fase 4 · Novas páginas no site (≈ 3 semanas)

Com os dados acumulados, **escolher o que exibir** e criar as páginas:

- `/licitacoes`, `/empresas`, `/noticias`, `/dados-publicos`, alimentadas por `data/<colecao>/*.json`
  e expostas também em `/api/<colecao>`.
- Política de exibição revisada para cada coleção antes de publicar (doc 09).

## Depois

- Alertas (e-mail, RSS e WhatsApp), hoje fora do escopo.
- Parcerias de dados com plataformas de eventos e com a prefeitura (opcional; nada depende disso).
- Formulário para a comunidade e organizadores enviarem eventos, notícias e fontes (desenho no doc 13).
- Rota do AI Gateway ou da OpenAI para tarefas específicas, se a qualidade local não bastar (doc 13).
- Coleta 24/7 fora da máquina local (doc 08).
