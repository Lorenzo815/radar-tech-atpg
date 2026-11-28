# Radar Tech ATPG

Agenda verificada de eventos de tecnologia no Brasil, publicada pela
[Associação de Tecnologia de Ponta Grossa (ATPG)](https://atpg.net.br), com atenção especial a
Ponta Grossa, Campos Gerais e Paraná.

O site é construído com Next.js 16 (App Router, Cache Components) e exibe o resultado do agente
semanal de descoberta e verificação de eventos.

## Páginas

| Rota | Conteúdo |
| --- | --- |
| `/` | Resumo da execução, destaques dos Campos Gerais, prazos abertos e agenda com busca e filtros |
| `/eventos/[slug]` | Detalhes do evento: datas, local, ingressos, público, organização, fontes, verificação e dados estruturados (schema.org) |
| `/cobertura` | Recortes geográficos e temas pesquisados em cada execução |
| `/qualidade` | Verificações de qualidade, campos pendentes, eventos em análise e rejeitados |
| `/api/eventos` | Dados abertos (JSON) com o conjunto atualmente publicado |

## Dados

Cada execução semanal do agente gera um arquivo JSON salvo em `data/runs/`. O site sempre exibe a
execução com o `run_metadata.execution_date` (e `execution_datetime`) mais recente,
**independentemente do nome do arquivo**.

O formato esperado é o esquema plano do agente: `run_metadata`, `searched_geographies`,
`search_coverage` (lista de recortes com `level`), `events` (campos como `event_id`, `start_date`,
`city`, `sources`), `rejected_candidates_summary` (`by_reason`, `manual_review`, `rejected_items`) e
`data_quality_summary`. A conversão para o modelo usado pelas páginas fica em `src/lib/normalize.ts`.

Ao carregar os dados, o site:

- remove marcadores internos da ferramenta de pesquisa (como `<cite>…</cite>`);
- oculta eventos com confiança baixa e eventos já encerrados (a página de detalhe continua acessível);
- trata chamadas e programas sem data de início pelo prazo de inscrição ou submissão;
- usa coordenadas apenas quando `coordinates_verified` é verdadeiro;
- gera URLs amigáveis a partir do `event_id`.

### Publicar uma nova execução

```bash
npm run data:publish -- caminho/para/tech_events_brasil_AAAA-MM-DD.json
```

O script valida a estrutura do arquivo, copia-o para `data/runs/` e avisa sobre problemas
(eventos encerrados, confiança baixa, marcadores `<cite>` ou uma execução mais recente já existente).
Depois, faça commit e push: a Vercel publica a nova versão automaticamente.

## Desenvolvimento

```bash
npm install
npm run dev        # http://localhost:3000
npm run lint
npm run typecheck
npm run build
```

## Deploy na Vercel

1. Importe o repositório em [vercel.com/new](https://vercel.com/new) (framework detectado: Next.js).
2. Opcional: defina `NEXT_PUBLIC_SITE_URL` com o domínio final (ex.: `https://radar.atpg.net.br`).
   Sem ela, o domínio de produção da Vercel é usado nos links canônicos e no sitemap.
3. Cada push na branch principal gera um novo deploy. As páginas são estáticas e revalidadas a cada
   hora, para que eventos encerrados saiam da agenda sem precisar de novo deploy.
