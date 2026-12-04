# 13 · Entrega dos dados, integrações e contribuições

A coleta gera um acervo rico: cada item tem dados estruturados, fontes, trechos que comprovam cada
campo, a justificativa da IA, a abrangência (Ponta Grossa → mundo) e o histórico de mudanças. Este
documento lista **como esse acervo chega às pessoas**, onde a **OpenAI** pode entrar e como a
**comunidade pode enviar dados** que a coleta não encontrou.

> Apresentação visual deste documento e da metodologia de coleta: página
> [`/apresentacao`](../src/app/apresentacao/page.tsx) do site (radar-tech-atpg.vercel.app/apresentacao).

## 1. Princípio: um exportador, muitos destinos

```mermaid
flowchart LR
  A[(Acervo local<br/>itens + fontes + evidências)] --> E[Exportador<br/>política de exibição por destino]
  E --> R[JSON no repositório<br/>data/runs · data/colecao]
  E --> O[Armazenamento de objetos<br/>Vercel Blob / R2]
  R --> S[Site Next.js na Vercel]
  O --> S
  S --> API[/api/colecao JSON aberto/]
  S --> ICS[Agenda .ics e RSS]
  S --> W[Widget para o portal ATPG]
  E --> N[Resumo semanal<br/>newsletter e Instagram]
  E --> D[Dados abertos<br/>CSV e Parquet mensais]
```

O **exportador** é a única peça que lê o acervo para fora da máquina. Ele aplica a política de
exibição de cada destino (doc 09): o site recebe só campos públicos verificados; os dados abertos
saem sem dados pessoais; nada de “revisar” ou “irrelevante” é publicado sem revisão.

## 2. Opções de entrega

| # | Destino | Como funciona | Custo | Quando |
| --- | --- | --- | --- | --- |
| A | **JSON no repositório** (hoje) | `npm run data:publish` valida o arquivo e o coloca em `data/runs`; o commit dispara o deploy na Vercel | Zero | Já em uso para eventos |
| B | **Exportador da v1 → mesmo formato** | A plataforma gera `data/runs/*.json` (eventos) e `data/<colecao>/*.json` (notícias, licitações); o site ganha `/api/<colecao>` | Zero | Próximo passo (fase 2 do roadmap) |
| C | **Armazenamento de objetos + revalidação** | O exportador envia o JSON para Vercel Blob (ou Cloudflare R2) e chama um webhook protegido do site, que revalida o cache (`revalidateTag`) sem novo deploy | Centavos/mês | Quando publicarmos mais de uma vez por semana ou o repositório crescer demais (cada execução tem ~2 MB) |
| D | **Feeds e agenda** | RSS/Atom por coleção, `.ics` da agenda completa e por cidade/tema (hoje já existe por evento), JSON Feed | Zero | Junto com B |
| E | **Widget para o portal ATPG** | Script ou iframe com “próximos eventos de tecnologia em Ponta Grossa”, lendo `/api/eventos` | Zero | Depois de B |
| F | **Resumo semanal** | Mesma exportação vira e-mail (newsletter) e cards de Instagram gerados pelo próprio site (`next/og`) | Zero a baixo | Depois de B |
| G | **Dados abertos** | Snapshot mensal em CSV e Parquet (exportado com DuckDB), com dicionário de dados | Zero | Fase 4 |

**Recomendação:** B + D agora (sem infraestrutura nova); C quando a frequência subir; E e F para
divulgação; G quando houver histórico de alguns meses.

## 3. Onde a OpenAI pode entrar (opcional)

A decisão atual é **IA local, sem custo por token** (doc 11, #8). A OpenAI entra como **rota
opcional**, desligada por padrão, com teto de gasto mensal e somente com **texto público**. A
interface de IA da plataforma (`radar/ia.py`, saída em JSON validada por Pydantic) já permite trocar
o provedor sem mudar as coletas.

| Uso | O que resolve | Como | Cuidados |
| --- | --- | --- | --- |
| **Rota de IA em nuvem** | Máquinas sem GPU (hoje ~1,5–2,5 min por notícia em CPU); segunda opinião nos itens “revisar” | Responses API com *Structured Outputs* (esquema JSON estrito, os mesmos modelos Pydantic); ou via Vercel AI Gateway, para não prender a um fornecedor | Teto mensal com parada automática (como o contador da Brave); a verificação por evidência literal continua obrigatória |
| **Embeddings** | Mesmo evento com nomes diferentes em várias fontes; agrupar notícias sobre o mesmo fato; busca por significado no site | Vetores dos títulos e descrições, comparados por similaridade | Só para itens públicos; vetores ficam no acervo |
| **“Pergunte ao Radar”** | Perguntas em linguagem natural no site (“o que tem de IA em Curitiba em janeiro?”) | Busca nos dados publicados (*file search* / RAG) e resposta sempre com links das fontes | Responde só com o que foi publicado; sem dados privados |
| **Conteúdo de divulgação** | Resumo semanal, legendas, tradução PT/EN | Geração a partir do JSON exportado | Revisão humana antes de publicar |

Custos: modelos pequenos custam centavos de dólar por centena de itens (conferir o preço vigente
antes de ligar). O orçamento de US$ 10/mês continua valendo para Brave + nuvem somados.

**Nunca vai para a nuvem:** o acervo privado (empresas com sócios e contatos, dados pessoais),
documentos brutos completos e qualquer item antes da política de exibição.

## 4. Contribuições da comunidade

A coleta nunca vai achar tudo: eventos pequenos, de comunidades e de empresas locais muitas vezes
só existem num post ou num formulário. Por isso o site deve ter um caminho para **enviar dados**,
que passam pelo **mesmo pipeline** da coleta antes de aparecer.

```mermaid
flowchart LR
  U[Pessoa no site<br/>/contribuir] --> F[Formulário<br/>URL + dados opcionais]
  F --> V[Rota do site<br/>valida URL pública, limite por IP, anti-robô]
  V --> Q[Fila de contribuições<br/>GitHub Issues privado]
  Q --> I[Plataforma local<br/>importa como tarefa 'comunidade']
  I --> P[Mesmo pipeline<br/>robots · JSON-LD · IA · evidência]
  P --> H[Revisão de voluntário]
  H -->|aprovado| S[Publicado com selo<br/>'sugerido pela comunidade']
  H -->|recusado| X[Issue fechada com o motivo]
  P --> N[Sinal de fonte nova<br/>domínio recorrente vira sugestão de fonte]
```

**O que pode ser enviado**

| Tipo | Campos | Destino |
| --- | --- | --- |
| Evento | URL (obrigatória); nome, data, cidade, organizador (opcionais) | Coleção eventos |
| Notícia | URL | Coleção notícias |
| Licitação ou edital | URL ou número do PNCP | Licitações / informações públicas |
| Fonte nova | URL de agenda, feed RSS ou página de eventos de uma organização | Sugestão em Fontes e critérios |
| Correção | Botão “reportar erro” na página do item + descrição | Revisão do item |

**Proteções:** só URLs `http(s)` públicas (mesma regra do navegador da coleta); sem upload de
arquivos; campo-armadilha e verificação anti-robô (Cloudflare Turnstile ou Vercel BotID); limite de
envios por IP; e-mail opcional, com consentimento (LGPD) e nunca publicado.

**Onde fica a fila**

| Opção | Prós | Contras |
| --- | --- | --- |
| **GitHub Issues em repositório privado** (recomendada) | Mesma ferramenta da revisão por voluntários (doc 11, #12); histórico, rótulos e comentários de graça; o token fica só no servidor | Exige conta GitHub para quem revisa |
| Vercel Blob / Upstash Redis | Tudo dentro da Vercel | Precisa de uma tela de revisão própria |
| Google Forms + Planilha | Zero código | Sem validação automática; importação manual |

**Na plataforma local:** um passo “Importar contribuições” lê as issues abertas e as coloca na fila
de tarefas com `gerador: comunidade`. Elas são processadas como qualquer página (robots.txt, JSON-LD
ou dados da página, IA só quando faltar estrutura, evidência literal por campo). O item guarda
`discovered_by: comunidade` e o número da issue, que é fechada com o resultado.

**Organizadores:** incentivar que publiquem os dados do evento em `schema.org/Event` (JSON-LD). Com
isso a coleta lê tudo sem IA, e o evento entra com qualidade máxima.

## 5. Próximos passos

1. Exportador da v1 para `data/runs` (eventos) e `data/noticias`, `data/licitacoes` (opção B).
2. `.ics` da agenda completa e RSS por coleção (opção D).
3. Página `/contribuir` + fila em GitHub Issues + importação na plataforma.
4. Decidir sobre a rota da OpenAI (sim/não, teto mensal) — doc 11.
