# Radar Tech ATPG

Site: [https://radar-tech-atpg.vercel.app](https://radar-tech-atpg.vercel.app)

Agenda verificada de eventos de tecnologia no Brasil, publicada pela
[Associação de Tecnologia de Ponta Grossa (ATPG)](https://atpg.net.br), com atenção especial a
Ponta Grossa, Campos Gerais e Paraná.

O site é construído com Next.js 16 (App Router, Cache Components) e exibe o resultado do agente
semanal de descoberta e verificação de eventos.

## Páginas

| Rota | Conteúdo |
| --- | --- |
| `/` | Busca rápida, atalhos, próximos 7 dias, Ponta Grossa e Campos Gerais, prazos e temas |
| `/eventos` | Agenda completa com busca e filtros salvos na URL (ex.: `/eventos?local=campos-gerais&preco=gratuito`) |
| `/eventos/[slug]` | Detalhes do evento, imagem de divulgação, fontes, verificação, compartilhamento e dados estruturados (schema.org) |
| `/eventos/[slug]/agenda.ics` | Arquivo de calendário do evento (Apple, Outlook, Google) |
| `/sobre` | Cobertura da busca, qualidade dos dados, eventos em análise e rejeitados (`/cobertura` e `/qualidade` redirecionam para cá) |
| `/imagens/[slug]` | Imagem de divulgação do evento servida pelo próprio site (otimizada pelo `next/image`) |
| `/api/eventos` | Dados abertos (JSON) com o conjunto atualmente publicado |

### Parâmetros da agenda

`q` (busca), `quando` (`hoje`, `semana`, `fimdesemana`, `30dias`, `andamento`), `mes` (`AAAA-MM`),
`regiao`, `uf`, `tema`, `tipo`, `publico`, `organizador`, `idioma`, `formato`, `preco`
(`gratuito`, `pago`, `misto`, `nao-informado`), `local` (`campos-gerais`, `parana`), `prazo=1`,
`ordem` (`data`, `prazo`) e `vista` (`cards`, `lista`).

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

### Imagens de divulgação

O agente não registra imagens. Para preenchê-las sem uma nova rodada de IA:

```bash
npm run data:images
```

O script lê a página oficial (ou de inscrição) que o agente já verificou para cada evento, extrai a
imagem de compartilhamento (Open Graph/Twitter card) e descarta ícones, imagens pequenas ou com
proporção estranha e imagens repetidas em vários eventos (banners genéricos do site). O resultado
fica em `data/enrichment/images.json`, separado do arquivo da execução, que não é alterado.
Imagens informadas pelo próprio agente têm prioridade. No site, cada imagem é servida por
`/imagens/[slug]` e otimizada pelo `next/image`; se a origem falhar, a capa gerada é exibida.

## Próxima geração da coleta

A proposta de arquitetura para uma plataforma de coleta contínua e escalável (eventos, notícias,
licitações, informações públicas e novas empresas), com crawler, APIs oficiais e IA local + AI Gateway,
está em [plataforma-coleta/](plataforma-coleta/README.md).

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
