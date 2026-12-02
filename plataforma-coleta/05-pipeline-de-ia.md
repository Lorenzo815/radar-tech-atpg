# 05 · Pipeline de IA

## Ideia central

Em vez de **um agente fazendo tudo em uma rodada**, temos **tarefas atômicas** pequenas, com
entrada e saída em JSON validado. Elas são orquestradas pelo pipeline e, em uma camada acima, por
um **planejador** que decide o que coletar a seguir.

```mermaid
flowchart LR
  subgraph Por documento
    T1[1 Triagem] --> T2[2 Extração] --> T3[3 Verificação] --> T4[4 Resolução] --> T5[5 Enriquecimento] --> T6[6 Resumo]
  end
  subgraph Por coleção
    G1[7 Avaliação e cobertura] --> G2[8 Planejador]
  end
  T6 --> G1
  G2 -->|novas buscas, crawls, revisitas| T1
```

## Roteamento de modelos

**Decisão atual: 100% local.** Uma interface única (`LLMClient`) compatível com a API da OpenAI
aponta para o servidor local; a rota do gateway fica implementada, mas **desligada**, e pode ser
ativada por configuração no futuro.

| Rota | Como | Situação |
| --- | --- | --- |
| **Local** | **gpt-oss-20b** (Apache 2.0; MoE com 21B parâmetros e 3,6B ativos; ~16 GB) na GPU própria (16–24 GB), via **Ollama** (nativo no Windows) ou **vLLM** (Linux/WSL2, melhor vazão em lote e saída estruturada guiada) | **Ativa**: todas as tarefas |
| Gateway | Vercel AI Gateway (sem markup sobre tokens) | **Desligada.** Reativar se a qualidade local não bastar ou se a GPU ficar indisponível |

### Níveis e escalonamento

| Nível | Executor | Exemplos |
| --- | --- | --- |
| N0 | Regras e código | Filtro de data passada, município pelo IBGE, CNAE, JSON-LD, Open Graph, regex de CNPJ e datas |
| N1 | gpt-oss-20b, `reasoning_effort=low` | Triagem, extração de páginas curtas, resumo |
| N2 | gpt-oss-20b, `reasoning_effort=medium` | Extração de páginas longas ou bagunçadas, PDFs, classificação ambígua |
| N3 | gpt-oss-20b, `reasoning_effort=high`, com mais contexto | Planejador, conflitos entre fontes, autoavaliação semanal |
| Humano | Voluntários da ATPG | O que falhou em N3 ou ficou com confiança baixa |

**Regra de escalonamento**: se a saída não valida contra o esquema, se a confiança ficar abaixo do
limiar ou se a verificação reprovar a evidência, tenta-se de novo no nível seguinte. Cada
escalonamento é registrado; se a taxa subir, é sinal para revisar o prompt.

> Sem um modelo maior para conferir o menor, a **verificação determinística** (evidência literal,
> regras de data e território) e a **amostra revisada pelos voluntários** passam a ser as principais
> medidas de qualidade.

### Saída estruturada

- Cada tarefa declara um **modelo Pydantic** que gera o JSON Schema, enviado como
  `response_format: { type: "json_schema", strict: true }` (vLLM usa decodificação guiada; o Ollama
  aceita `format` com esquema).
- Valida-se de novo no código (nunca confiar só no provedor).
- Campos sem evidência **devem** ser `null`; o esquema exige `evidence` para campos essenciais.

## Tarefas atômicas

### 1. Triagem (por URL ou documento)

- **Entrada**: título, snippet, URL, metadados (JSON-LD, Open Graph) e coleção sugerida.
- **Saída**:
  ```json
  { "collection": "eventos|noticias|licitacoes|info_publica|empresa|irrelevante",
    "is_relevant": true, "priority": "alta|media|baixa",
    "reasons": ["menciona Ponta Grossa", "data em 2027"],
    "needs_render": false, "is_listing_page": false }
  ```
- **Notas**: páginas de listagem (agenda de uma universidade, por exemplo) viram **novas URLs**
  para o crawler em vez de um item. Isso alimenta a descoberta.

### 2. Extração estruturada (por documento e coleção)

- **Entrada**: Markdown limpo (com limite de tokens; *chunking* para PDFs) + esquema da coleção +
  metadados N0 já extraídos (JSON-LD tem prioridade).
- **Saída**: os campos do item mais **evidência por campo**:
  ```json
  { "event_name": "DevOpsDays Curitiba 2027",
    "start_date": "2027-08-21",
    "evidence": { "start_date": "21 de agosto de 2027", "event_name": "DevOpsDays Curitiba 2027" },
    "confidence": 0.92, "missing": ["price_min", "venue_name"] }
  ```
- Uma página pode conter **vários itens**, como uma agenda; a saída é uma lista.

### 3. Verificação (determinística + IA leve)

1. **Regras**: datas válidas e futuras ou ativas, `end >= start`, município existe no IBGE, UF
   coerente, URL responde 200, preço ≥ 0.
2. **Evidência literal**: cada `evidence[campo]` precisa aparecer no texto do documento (com
   normalização de espaços e acentos). Se não aparecer, o campo vira `null` e o item perde confiança.
   **Esta é a principal defesa contra alucinação.**
3. **Consistência entre fontes**: se duas fontes divergem (como no caso da data de 6–8 × 5–7 de
   outubro na execução atual), vale a de maior autoridade, registrando o conflito em `verification_notes`.
4. Confiança baixa ou conflito sem solução vai para a **fila de revisão dos voluntários da ATPG** (doc 09).

### 4. Resolução de entidades e deduplicação

- **Bloqueio** por chave barata: nome normalizado + ano + município (eventos); número PNCP
  (licitações); CNPJ (empresas); URL canônica (notícias).
- **Similaridade**: `rapidfuzz` sobre nome + descrição dentro do bloco (blocos são pequenos); embeddings locais opcionais se a precisão não bastar.
- **Adjudicação por IA** (N1→N3) apenas para pares ambíguos: “é a mesma edição?”. A saída é
  `same | different | unsure`, com motivo.
- **Identidade estável**: `item_id` gerado uma vez e mantido; novas fontes viram *source records*
  do mesmo item, o que corrige o `first_discovered_date` sempre igual de hoje.

### 5. Enriquecimento

Na maioria sem IA (N0):

- Território: município → código IBGE → microrregião (Campos Gerais) → UF → região.
- Imagem: Open Graph e JSON-LD (já implementado em `scripts/enrich-images.mjs`).
- Organizador e fornecedor: CNPJ → CNAE, porte e município (dados abertos).
- Geocodificação apenas quando o endereço for completo (e marcada como inferida).
- Classificação temática (taxonomia de 12 temas) por IA N1 quando não houver regra clara.

### 6. Resumo

- Descrição curta e detalhada em pt-BR, factual e sem promessas, gerada **a partir dos campos
  verificados** e do texto, nunca de conhecimento do modelo.
- Para notícias: resumo próprio de 2–3 frases mais entidades citadas (organizações, cidades, programas).

### 7. Avaliação e cobertura (por coleção)

- **Matriz de cobertura**: território × tema × coleção, com itens ativos, consultas feitas,
  rendimento e data da última coleta.
- **Precisão por amostragem**: N itens por semana são reavaliados pelo próprio gpt-oss-20b em
  raciocínio alto (N3), só com o documento e a evidência, e uma amostra menor é revisada pelos
  voluntários (doc 09). A revisão humana é a referência de qualidade, já que não há modelo maior para conferir.
- **Relatório semanal**: o equivalente ao `data_quality_summary` atual, agora calculado e não
  autodeclarado pelo agente.

### 8. Planejador (laço agêntico com orçamento)

> O planejador é um dos geradores de novas passadas. Os outros são os gatilhos por regra e a
> sugestão por item (`proximos_passos`); os três estão detalhados por coleção no
> [doc 12](12-extracao-enriquecimento-e-novas-passadas.md).

O planejador é a “IA de alto nível” que você descreveu: ela lê **resumos**, não páginas.

- **Entrada**: matriz de cobertura, rendimento das consultas, itens em análise, eventos que acabaram
  de terminar (para buscar a próxima edição), orçamento restante e mudanças recentes.
- **Saída** (lista priorizada e validada):
  ```json
  [ { "action": "search", "query": "hackathon agro Castro PR 2027", "collection": "eventos",
      "reason": "Campos Gerais sem eventos de agritech em 2027", "max_results": 10 },
    { "action": "revisit", "url": "https://…/inova-amazonia-2027", "reason": "aguardando data oficial" },
    { "action": "add_source", "url": "https://…/agenda/feed", "kind": "rss",
      "reason": "3 eventos publicáveis vieram deste domínio" } ]
  ```
- **Limites**: no máximo X ações por ciclo, orçamento de buscas Brave do mês, e proibição de
  domínios bloqueados. `add_source` exige **aprovação humana** antes de entrar no registro.
- **Parada**: ganho marginal baixo (por exemplo, menos de 2% de itens novos nas últimas K ações)
  ou orçamento esgotado.

### 9. Consultas de alto nível (“query eval”)

Perguntas como “o que mudou esta semana em tecnologia nos Campos Gerais?” são respondidas sobre os
**itens já verificados** (consultas DuckDB sobre o acervo + o modelo local), com citações para os itens e as fontes.
Isso serve para newsletters, painéis e respostas no site, sem gastar busca na web.

## Prompts, versões e reprocessamento

- Prompts em arquivos versionados; cada execução grava `task`, `prompt_hash`, `model`,
  `provider`, `schema_version`, tokens e latência (arquivo `acervo/execucoes-ia/`, doc 06).
- Mudou prompt ou modelo? Basta reprocessar a partir dos documentos brutos, por coleção ou amostra,
  e comparar métricas antes de promover.
- **Conjunto ouro**: os 473 eventos atuais, revisados por amostragem, viram a base de avaliação de
  triagem e extração, junto com rótulos manuais de licitações e notícias.

## Por que não deixar um único agente fazer tudo?

| Agente único (hoje) | Tarefas atômicas + planejador |
| --- | --- |
| Custo e tempo imprevisíveis | Orçamento por etapa e por ciclo |
| Difícil saber por que um campo saiu errado | Cada campo tem evidência, modelo e versão |
| Repete trabalho a cada rodada | Reaproveita documentos e itens; só processa o que mudou |
| Um modelo caro para tudo | Todo o volume em modelo local, sem custo por token |
| Saída muda de formato | Esquemas validados e versionados |
