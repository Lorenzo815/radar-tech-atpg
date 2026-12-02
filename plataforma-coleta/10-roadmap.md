# 10 · Roadmap

A ordem prioriza **valor alto com risco baixo**: primeiro as coleções governamentais (fontes fixas,
pouca IA), depois a substituição do agente de eventos e por fim a descoberta agêntica.

```mermaid
gantt
  dateFormat  YYYY-MM-DD
  axisFormat  %d/%m
  section Fundação
  Fase 0 · Fundação e medições        :f0, 2026-12-07, 14d
  section Governo
  Fase 1 · Licitações + CNPJ          :f1, after f0, 21d
  section Eventos
  Fase 2 · Pipeline de eventos        :f2, after f1, 28d
  section Notícias e atos
  Fase 3 · Notícias + info pública    :f3, after f2, 21d
  section Agêntico
  Fase 4 · Planejador, alertas, painel :f4, after f3, 28d
```

> Datas ilustrativas, considerando uma pessoa em meio período. Ajustar após a fase 0.

## Fase 0 · Fundação e medições (≈ 2 semanas)

**Entregas**
- Estrutura do projeto (`plataforma-coleta/` com `config/`, `coleta/`, `ia/`, `dados/`, `avaliacao/`).
- Postgres com as tabelas do doc 06, mais armazenamento de objetos.
- Registro de fontes (YAML → tabela) e `territories` carregada do IBGE.
- `LLMClient` com as rotas local (vLLM ou Ollama) e AI Gateway; `SearchProvider` com Brave.
- **Benchmarks**: vazão do gpt-oss-20b no hardware disponível (tokens/s, documentos/hora),
  qualidade da extração em 50 eventos do conjunto ouro (local × gateway) e custo real de 1.000
  buscas em Brave e Serper.

**Aceite**
- Uma página de evento sai do download até o item validado, com `ai_runs` registrado.
- Relatório de benchmark que permita escolher entre os cenários A, B e C (doc 08).

## Fase 1 · Licitações + Novas empresas (≈ 3 semanas)

**Entregas**
- Conectores PNCP (`proposta`, `publicacao`, `atualizacao`) para PR e municípios prioritários.
- Classificador “é tecnologia?” (regras + N1) com 200 licitações rotuladas manualmente.
- Job mensal da Receita (DuckDB/Polars), equivalência de municípios Receita ↔ IBGE, filtro de CNAE e agregados.
- Exportação JSON e páginas no site: `/licitacoes` e `/empresas`.
- Alertas por e-mail ou RSS: “licitação de TI aberta no PR”.

**Aceite**
- Licitações de TI com proposta aberta no PR aparecem em até 12 h após a publicação no PNCP.
- Precisão do classificador ≥ 90% na amostra rotulada.
- Nenhum dado pessoal publicado (checklist LGPD do doc 09).

## Fase 2 · Pipeline de eventos (substitui o agente) (≈ 4 semanas)

**Entregas**
- Sementes: URLs e domínios das execuções atuais e das plataformas de inscrição.
- Crawler com JSON-LD e Open Graph, triagem, extração, verificação e resolução.
- Geração de consultas por território × tema com orçamento e cache.
- Monitoramento dos itens “em análise” e de eventos futuros (revisitas).
- **Exportador no formato `data/runs`**, para que o site funcione sem mudanças.
- Rodar em **paralelo** com o agente por duas semanas e comparar cobertura e precisão.

**Aceite**
- Cobertura ≥ à do agente no Paraná e em Ponta Grossa, com precisão ≥ 95% nos campos essenciais.
- Custo semanal menor que o da rodada do agente.
- `first_discovered_date` e as mudanças (`change_status`) passam a refletir o histórico real.

## Fase 3 · Notícias + Informações públicas (≈ 3 semanas)

**Entregas**
- Leitor de RSS com a lista curada de veículos e órgãos, mais GDELT para cobertura nacional.
- Querido Diário e/ou crawler do diário oficial de Ponta Grossa e dos Campos Gerais; editais de fomento.
- Resumos próprios, entidades citadas e ligação com eventos e licitações (“notícia sobre o evento X”).
- Páginas `/noticias` e `/dados-publicos`.

**Aceite**
- Notícias regionais publicadas em até 6 h; zero texto integral republicado.
- Atos e editais de tecnologia dos municípios prioritários capturados com evidência.

## Fase 4 · Planejador, alertas e painel (≈ 4 semanas)

**Entregas**
- Planejador (doc 05) com orçamento, critérios de parada e aprovação humana para fontes novas.
- Matriz de cobertura e relatório semanal calculados (substituem o autodeclarado do agente).
- Tela de revisão humana e painel de operação (fontes, custo, frescor).
- Alertas por WhatsApp (avaliar API oficial) e newsletter semanal gerada a partir dos itens verificados.
- Consultas de alto nível (RAG sobre os itens) para newsletter e “o que mudou esta semana”.

**Aceite**
- Pelo menos 20% dos itens novos de eventos vêm de lacunas identificadas pelo planejador.
- Orçamento mensal nunca excedido (parada automática testada).

## Depois

- Parcerias de dados com plataformas de eventos e com a prefeitura (APIs ou feeds oficiais).
- Formulário para organizadores cadastrarem eventos (verificação leve + revisão).
- API pública de dados abertos com documentação.
- Expandir territórios prioritários conforme o interesse dos associados da ATPG.
