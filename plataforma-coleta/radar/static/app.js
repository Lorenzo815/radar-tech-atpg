"use strict";

const $ = (seletor) => document.querySelector(seletor);

function el(tag, props = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [chave, valor] of Object.entries(props)) {
    if (valor === undefined || valor === null || valor === false) continue;
    if (chave === "class") no.className = valor;
    else if (chave === "text") no.textContent = valor;
    else no.setAttribute(chave, valor);
  }
  for (const filho of filhos.flat()) {
    if (filho === null || filho === undefined || filho === false || filho === "") continue;
    no.append(filho instanceof Node ? filho : document.createTextNode(String(filho)));
  }
  return no;
}

function urlSegura(url) {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

function linkSeguro(url, texto) {
  const href = urlSegura(url);
  if (href) return el("a", { href, target: "_blank", rel: "noopener noreferrer", text: texto ?? href });
  return document.createTextNode(texto ?? String(url ?? ""));
}

function imagemSegura(url, alt = "") {
  const src = urlSegura(url);
  return src ? el("img", { src, alt, class: "miniatura", loading: "lazy", referrerpolicy: "no-referrer" }) : null;
}

async function api(caminho, opcoes = {}) {
  const resposta = await fetch(caminho, { headers: { "Content-Type": "application/json" }, ...opcoes });
  if (!resposta.ok) {
    let detalhe = await resposta.text();
    try { detalhe = JSON.parse(detalhe).detail ?? detalhe; } catch { /* texto puro */ }
    throw new Error(typeof detalhe === "string" ? detalhe : JSON.stringify(detalhe));
  }
  return resposta.json();
}

const moeda = (v) => (typeof v === "number" ? v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : null);
const dataBr = (v) => (v ? new Date(v).toLocaleDateString("pt-BR") : null);
const dataHora = (v) => (v ? new Date(v).toLocaleString("pt-BR") : "—");
const unicos = (lista) => [...new Set(lista ?? [])];

function duracao(segundos) {
  if (segundos === undefined || segundos === null) return "—";
  const s = Math.max(0, Math.round(segundos));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}min ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}min`;
}

// Mostra qualquer valor (objeto, lista, texto, URL) como árvore legível: usado em "Todos os dados".
function renderValor(valor) {
  if (valor === null || valor === undefined || valor === "") return el("span", { class: "nulo", text: "—" });
  if (Array.isArray(valor)) {
    return valor.length ? el("ol", { class: "arvore" }, ...valor.map((v) => el("li", {}, renderValor(v)))) : el("span", { class: "nulo", text: "lista vazia" });
  }
  if (typeof valor === "object") {
    return el("dl", { class: "arvore" }, ...Object.entries(valor).flatMap(([k, v]) => [el("dt", { text: k }), el("dd", {}, renderValor(v))]));
  }
  if (typeof valor === "string" && urlSegura(valor)) return linkSeguro(valor);
  if (typeof valor === "boolean") return document.createTextNode(valor ? "sim" : "não");
  return document.createTextNode(String(valor));
}

const ROTULOS = {
  novo: "novos", atualizado: "atualizados", igual: "sem mudança", analisadas_ia: "analisados por IA", falhas_ia: "falhas de IA",
  classificacao_tecnologia: "tecnologia", classificacao_ambigua: "ambíguas", classificacao_fora: "fora do tema",
  passadas_detalhe: "anexos buscados", entradas_rss: "entradas RSS", feeds_com_erro: "feeds com erro", fontes_com_erro: "fontes com erro",
  novas_passadas_sugeridas: "novas passadas", novas_passadas_listagem: "links de listagens", buscas_pagas: "buscas pagas",
  buscas_cache: "buscas em cache", eventos_jsonld: "eventos via JSON-LD", campos_sem_evidencia: "campos descartados (sem evidência)",
  passos_sem_evidencia: "passos descartados", fora_do_tema: "páginas fora do tema", paginas_com_erro: "páginas com erro",
  bloqueadas_robots: "bloqueadas por robots.txt",
};
const NOMES = { licitacoes: "Licitações", noticias: "Notícias", eventos: "Eventos", pagina: "Página web" };
const GERADORES = { regra: "Regra automática", sugestao_ia: "Sugestão da IA", planejador: "Planejador", voluntario: "Voluntário" };

// ---------- Abas (a aba atual fica no endereço, então sobrevive a recarregar a página) ----------
function mostrarAba(nome) {
  document.querySelectorAll(".abas button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.aba === nome)));
  document.querySelectorAll(".aba").forEach((s) => { s.hidden = s.id !== `aba-${nome}`; });
  history.replaceState(null, "", `#${nome}`);
  if (nome === "resultados") carregarResultados();
  if (nome === "fontes") carregarConfiguracao();
  if (nome === "modelos") carregarModelos();
  if (nome === "tarefas") carregarTarefas();
  if (nome === "historico") carregarHistorico();
}
document.querySelectorAll(".abas button").forEach((b) => b.addEventListener("click", () => mostrarAba(b.dataset.aba)));

// ---------- Status ----------
async function carregarStatus() {
  try {
    const s = await api("/api/status");
    $("#status").replaceChildren(
      el("span", { class: `pilula ${s.ollama.online ? "ok" : "erro"}`, text: s.ollama.online ? `Ollama ${s.ollama.versao}` : "Ollama desligado" }),
      el("span", { class: `pilula ${s.brave.configurada ? "ok" : "erro"}`, text: s.brave.configurada ? `Brave ${s.brave.uso_mes}/${s.brave.limite_mes} no mês` : "Brave sem chave" }),
      el("span", { class: "pilula", text: `${s.itens.licitacoes} licitações · ${s.itens.noticias} notícias · ${s.itens.eventos} eventos` }),
      el("span", { class: "pilula", text: `${s.tarefas_pendentes} passadas pendentes` }),
      el("span", { class: "pilula", title: "Pasta do acervo", text: s.acervo }),
    );
    document.querySelectorAll("[data-fontes]").forEach((p) => {
      const n = s.fontes_ativas[p.dataset.fontes] ?? 0;
      p.replaceChildren(`${n} fonte(s) ativa(s) · `, gerenciarFontes(p.dataset.fontes));
    });
    const seletor = $("#modelo");
    const atual = seletor.value;
    const modelos = s.ollama.modelos.length ? s.ollama.modelos : [s.modelo_padrao];
    seletor.replaceChildren(...modelos.map((m) => el("option", { value: m, text: m === s.modelo_padrao ? `${m} (padrão)` : m })));
    seletor.value = modelos.includes(atual) ? atual : modelos.includes(s.modelo_padrao) ? s.modelo_padrao : modelos[0];
  } catch (erro) {
    $("#status").textContent = `Servidor indisponível: ${erro.message}`;
  }
}

function gerenciarFontes(colecao) {
  const a = el("a", { href: "#fontes", text: "gerenciar fontes e critérios" });
  a.addEventListener("click", (e) => {
    e.preventDefault();
    $("#cfg-colecao").value = colecao;
    mostrarAba("fontes");
  });
  return a;
}

// ---------- Execução ----------
let acompanhando = null;
let rodadaAcompanhamento = 0;
const CHAVE_EXECUCAO = "radar.execucao";

document.querySelectorAll("form[data-coleta]").forEach((form) => {
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const parametros = { modelo: $("#modelo").value };
    for (const campo of form.elements) {
      if (!campo.name) continue;
      parametros[campo.name] = campo.type === "checkbox" ? campo.checked : campo.type === "number" ? Number(campo.value) : campo.value;
    }
    const botao = form.querySelector("button[type=submit]");
    botao.disabled = true;
    try {
      const execucao = await api("/api/execucoes", { method: "POST", body: JSON.stringify({ coleta: form.dataset.coleta, parametros }) });
      acompanhar(execucao.id);
    } catch (erro) {
      alert(`Não foi possível iniciar: ${erro.message}`);
    } finally {
      botao.disabled = false;
    }
  });
});

$("#cancelar").addEventListener("click", async () => {
  if (acompanhando) await api(`/api/execucoes/${acompanhando}/cancelar`, { method: "POST" });
});

function desenharProgresso(e) {
  const p = e.progresso ?? {};
  const caixa = $("#progresso");
  caixa.hidden = !p.etapa;
  if (!p.etapa) return;
  const ativa = ["rodando", "na_fila"].includes(e.status);
  $("#progresso-etapa").textContent = p.etapa;
  $("#progresso-numeros").textContent = p.total ? `${p.atual ?? 0} de ${p.total}` : "";
  $("#progresso-barra").style.width = p.total ? `${Math.min(100, (100 * (p.atual ?? 0)) / p.total)}%` : "0%";
  $("#progresso-item").replaceChildren(...(p.item && ativa ? ["Processando: ", urlSegura(p.item) ? linkSeguro(p.item) : el("strong", { text: p.item })] : []));
  const tempos = [];
  if (p.decorrido_s !== undefined) tempos.push(el("span", { text: `etapa há ${duracao(p.decorrido_s)}` }));
  if (p.media_s !== undefined) tempos.push(el("span", { text: `média ${duracao(p.media_s)} por passo` }));
  if (ativa && p.eta_s !== undefined) tempos.push(el("span", { class: "eta", text: `termina em ~${duracao(p.eta_s)}` }));
  if (ativa && p.atual === 0 && p.total) tempos.push(el("span", { text: "estimativa após o primeiro passo" }));
  if (e.inicio) tempos.push(el("span", { text: `execução iniciada ${dataHora(e.inicio)}` }));
  $("#progresso-tempos").replaceChildren(...tempos);
}

async function acompanhar(id) {
  // Cada chamada invalida a anterior; sem isso, dois laços acompanhavam a mesma execução e duplicavam o log.
  const rodada = ++rodadaAcompanhamento;
  acompanhando = id;
  localStorage.setItem(CHAVE_EXECUCAO, id);
  let desde = 0;
  $("#execucao").hidden = false;
  $("#execucao-log").textContent = "";
  while (rodada === rodadaAcompanhamento) {
    let e;
    try {
      e = await api(`/api/execucoes/${id}?desde=${desde}`);
    } catch {
      await new Promise((r) => setTimeout(r, 3000));
      continue;
    }
    if (rodada !== rodadaAcompanhamento) break;
    $("#execucao-titulo").textContent = `${NOMES[e.coleta] ?? e.coleta} · ${e.id}`;
    const selo = $("#execucao-status");
    selo.textContent = e.status.replace("_", " ");
    selo.className = `selo ${e.status}`;
    $("#cancelar").hidden = !["rodando", "na_fila"].includes(e.status);
    desenharProgresso(e);
    if (desde === 0) $("#execucao-parametros").replaceChildren(renderValor(e.parametros));
    if (e.logs.length) {
      const log = $("#execucao-log");
      const noFim = log.scrollTop + log.clientHeight >= log.scrollHeight - 30;
      log.textContent += e.logs.join("\n") + "\n";
      if (noFim) log.scrollTop = log.scrollHeight;
      desde = e.total_logs;
    }
    $("#execucao-resumo").replaceChildren(
      ...Object.entries(e.resumo).map(([k, v]) => el("div", {}, el("dt", { text: ROTULOS[k] ?? k }), el("dd", { text: v }))),
    );
    if (!["rodando", "na_fila"].includes(e.status)) {
      carregarStatus();
      break;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
}

// Ao abrir ou recarregar a página: retoma a execução em andamento ou a última acompanhada.
async function retomarExecucao() {
  try {
    const execucoes = await api("/api/execucoes");
    const ativa = execucoes.find((e) => ["rodando", "na_fila"].includes(e.status));
    const guardada = localStorage.getItem(CHAVE_EXECUCAO);
    const alvo = ativa ?? execucoes.find((e) => e.id === guardada);
    if (alvo) acompanhar(alvo.id);
  } catch { /* servidor ainda subindo */ }
}

// ---------- Resultados ----------
const FILTROS = {
  licitacoes: [["tecnologia", "Tecnologia"], ["ambigua", "Ambíguas"], ["revisar", "Para revisar"], ["fora", "Fora do tema"], ["ia", "Analisadas pela IA"], ["", "Todas"]],
  noticias: [["relevante", "Relevantes"], ["revisar", "Para revisar"], ["candidata", "Não analisadas"], ["irrelevante", "Irrelevantes"], ["", "Todas"]],
  eventos: [["", "Todos"], ["scheduled", "Agendados"], ["under_review", "Em análise"], ["ended", "Encerrados"], ["fora_tema", "Sem sinal de tecnologia"]],
};
let itensCarregados = [];

$("#colecao").addEventListener("change", () => { prepararFiltro(); carregarResultados(); });
$("#filtro").addEventListener("change", desenharResultados);
$("#busca-texto").addEventListener("input", desenharResultados);

function prepararFiltro() {
  const opcoes = FILTROS[$("#colecao").value];
  $("#filtro").replaceChildren(...opcoes.map(([v, t]) => el("option", { value: v, text: t })));
}

async function carregarResultados() {
  itensCarregados = await api(`/api/itens/${$("#colecao").value}`);
  desenharResultados();
}

function chavesFiltro(colecao, item) {
  if (colecao === "licitacoes") {
    const c = item.classificacao ?? {};
    return [c.resultado, c.revisar ? "revisar" : null, c.metodo === "ia" ? "ia" : null];
  }
  if (colecao === "eventos") return [item.status, item.relevancia?.e_tecnologia === false ? "fora_tema" : null];
  return [item.status];
}

function desenharResultados() {
  const colecao = $("#colecao").value;
  const filtro = $("#filtro").value;
  const texto = $("#busca-texto").value.trim().toLowerCase();
  const visiveis = itensCarregados.filter((i) => (!filtro || chavesFiltro(colecao, i).includes(filtro)) && (!texto || JSON.stringify(i).toLowerCase().includes(texto)));
  $("#contagem").textContent = `${visiveis.length} de ${itensCarregados.length}`;
  const desenhar = { licitacoes: cartaoLicitacao, noticias: cartaoNoticia, eventos: cartaoEvento }[colecao];
  $("#lista").replaceChildren(...(visiveis.length ? visiveis.slice(0, 200).map(desenhar) : [el("p", { class: "vazio", text: "Nada por aqui ainda. Rode uma execução na aba Executar." })]));
}

function mostrarItem(colecao, itemId) {
  $("#colecao").value = colecao;
  prepararFiltro();
  $("#filtro").value = "";
  $("#busca-texto").value = itemId;
  mostrarAba("resultados");
}

function linhaPorque(rotulo, texto) {
  return texto ? el("p", { class: "porque" }, el("strong", { text: `${rotulo}: ` }), texto) : null;
}

function evidencia(rotulo, trecho, verificada) {
  if (!trecho) return null;
  const marca = verificada === undefined ? "" : verificada ? " ✓ encontrada no texto" : " ✗ não encontrada no texto";
  return el("p", { class: "evid" }, `${rotulo}${marca}: `, el("q", { text: trecho }));
}

// Detalhes comuns a todos os cartões: o item inteiro e o que está fora dele (mudanças, IA, passadas).
function blocoDetalhes(colecao, item) {
  const auditoria = el("details", { class: "auditoria" }, el("summary", { text: "Histórico de mudanças, chamadas de IA e passadas geradas" }));
  let carregado = false;
  auditoria.addEventListener("toggle", async () => {
    if (!auditoria.open || carregado) return;
    carregado = true;
    const corpo = el("div", { class: "carregando", text: "Carregando…" });
    auditoria.append(corpo);
    try {
      const d = await api(`/api/itens/${colecao}/detalhes?item_id=${encodeURIComponent(item.item_id)}`);
      corpo.replaceChildren(
        el("h4", { text: `Mudanças entre execuções (${d.historico.length})` }),
        d.historico.length
          ? el("ul", {}, ...d.historico.map((h) => el("li", {}, `${dataHora(h.em)}: `, ...Object.entries(h.mudancas).map(([campo, m]) =>
            el("div", { class: "mudanca" }, el("code", { text: campo }), " ", el("span", { class: "antes", text: JSON.stringify(m.antes) }), " → ", el("span", { class: "depois", text: JSON.stringify(m.depois) }))))))
          : el("p", { class: "nulo", text: "Nenhuma mudança registrada desde a primeira coleta." }),
        el("h4", { text: `Chamadas de IA (${d.chamadas_ia.length})` }),
        d.chamadas_ia.length
          ? el("table", { class: "tabela" },
            el("thead", {}, el("tr", {}, ...["quando", "tarefa", "modelo", "raciocínio", "tokens entrada/saída", "tempo", "fim", "resultado"].map((t) => el("th", { text: t })))),
            el("tbody", {}, ...d.chamadas_ia.map((c) => el("tr", {},
              el("td", { text: dataHora(c.em) }), el("td", { text: c.task }), el("td", { text: c.model }), el("td", { text: c.reasoning_effort }),
              el("td", { text: `${c.input_tokens ?? "?"} / ${c.output_tokens ?? "?"}` }), el("td", { text: duracao((c.latency_ms ?? 0) / 1000) }),
              el("td", { text: c.done_reason ?? "" }), el("td", { class: c.ok ? "ok" : "falha", text: c.ok ? "ok" : `falhou: ${c.erro ?? ""}` })))))
          : el("p", { class: "nulo", text: "Nenhuma chamada de IA registrada para este item." }),
        el("h4", { text: `Passadas geradas a partir deste item (${d.tarefas_geradas.length})` }),
        d.tarefas_geradas.length
          ? el("ul", {}, ...d.tarefas_geradas.map((t) => el("li", {}, el("strong", { text: `${t.tipo} · ${t.alvo}` }), ` — ${t.motivo ?? ""} (${t.status})`)))
          : el("p", { class: "nulo", text: "Nenhuma." }),
      );
    } catch (erro) {
      corpo.textContent = `Erro: ${erro.message}`;
    }
  });
  return [
    auditoria,
    el("details", { class: "auditoria" }, el("summary", { text: "Todos os dados do item" }), renderValor(item)),
  ];
}

function cabecalho(titulo, url, ...selos) {
  return el("div", { class: "item-topo" }, el("h3", {}, linkSeguro(url, titulo)), el("div", { class: "selos" }, ...selos));
}

function cartaoLicitacao(i) {
  const d = i.data, c = i.classificacao ?? {};
  return el("article", { class: "item" },
    cabecalho(d.objeto?.slice(0, 240) ?? i.title, i.sources?.[0]?.url,
      el("span", { class: `selo ${c.resultado}`, text: `${c.resultado ?? "?"} · ${c.metodo === "ia" ? "IA" : "regra"}` }),
      el("span", { class: `selo ${i.status}`, text: i.status })),
    el("div", { class: "meta" },
      el("span", { text: d.orgao }), el("span", { text: `${d.municipio ?? ""}/${d.uf ?? ""}` }), el("span", { text: d.modalidade }),
      moeda(d.valor_estimado) && el("span", { text: `Estimado ${moeda(d.valor_estimado)}` }),
      d.encerramento_propostas && el("span", { text: `Propostas até ${dataHora(d.encerramento_propostas)}` }),
      i.fonte && el("span", { text: `fonte: ${i.fonte}` })),
    c.resumo && el("p", { class: "texto", text: c.resumo }),
    linhaPorque(c.metodo === "ia" ? "Por que (IA)" : "Por que (regra)", c.justificativa ?? (c.termos?.length ? `termos encontrados: ${c.termos.join(", ")}` : "nenhum termo de tecnologia no objeto")),
    c.metodo === "ia" && c.resultado_regra && el("p", { class: "evid", text: `Regras haviam classificado como: ${c.resultado_regra} (${(c.termos ?? []).join(", ") || "sem termos"})` }),
    evidencia("Evidência", c.evidencia, c.evidencia_verificada),
    c.revisar && el("p", { class: "aviso", text: `Revisar: ${c.revisar}` }),
    i.anexos?.length ? el("details", {}, el("summary", { text: `${i.anexos.length} anexo(s) do edital` }),
      el("ul", {}, ...i.anexos.map((a) => el("li", {}, linkSeguro(a.url, `${a.tipo ?? ""} · ${a.titulo ?? "arquivo"}`), a.publicado_em ? ` (${dataBr(a.publicado_em)})` : "")))) : null,
    ...blocoDetalhes("licitacoes", i));
}

function cartaoNoticia(i) {
  const d = i.data, a = i.analise;
  const imagem = imagemSegura(d.imagem, d.titulo);
  return el("article", { class: imagem ? "item com-imagem" : "item" },
    imagem,
    el("div", { class: "item-corpo" },
      cabecalho(d.titulo, d.url, el("span", { class: `selo ${i.status}`, text: i.status })),
      el("div", { class: "meta" }, el("span", { text: d.veiculo }), d.publicado_em && el("span", { text: dataHora(d.publicado_em) }),
        a && el("span", { text: `tipo: ${a.tipo}` }), unicos(a?.temas).length ? el("span", { text: `temas: ${unicos(a.temas).join(", ")}` }) : null,
        unicos(a?.territorios).length ? el("span", { text: `locais: ${unicos(a.territorios).join(", ")}` }) : null,
        d.pontuacao_filtro !== undefined && el("span", { text: `pontuação no filtro: ${d.pontuacao_filtro}` })),
      el("p", { class: "texto", text: a?.resumo ?? d.resumo_feed }),
      linhaPorque("Por que (IA)", a?.justificativa),
      evidencia("Trecho de tecnologia", a?.evidencia_tecnologia, a?.evidencia_tecnologia_verificada),
      a?.motivo_revisao && el("p", { class: "aviso", text: `Revisar: ${a.motivo_revisao}` }),
      d.termos?.length ? el("p", { class: "evid", text: `Passou no filtro por: ${unicos(d.termos).join(", ")}` }) : null,
      !a && el("p", { class: "evid", text: "Ainda não analisada pela IA (limite da execução ou IA desligada)." }),
      a?.entidades?.length ? el("details", {}, el("summary", { text: `${a.entidades.length} entidade(s) com evidência${a.entidades_sem_evidencia ? ` · ${a.entidades_sem_evidencia} descartada(s)` : ""}` }),
        el("ul", {}, ...a.entidades.map((e) => el("li", {}, `${e.nome} (${e.tipo}): `, el("q", { text: e.evidencia }))))) : null,
      ...blocoDetalhes("noticias", i)));
}

function cartaoEvento(i) {
  const d = i.data, r = i.relevancia ?? {};
  const quando = [d.start_date, d.end_date && d.end_date !== d.start_date ? d.end_date : null].filter(Boolean).join(" a ");
  const imagem = imagemSegura(d.image, d.event_name);
  return el("article", { class: imagem ? "item com-imagem" : "item" },
    imagem,
    el("div", { class: "item-corpo" },
      cabecalho(d.event_name, d.registration_url ?? i.sources?.at(-1)?.url,
        el("span", { class: `selo ${i.status}`, text: i.status }),
        r.e_tecnologia !== undefined && el("span", { class: `selo ${r.e_tecnologia ? "relevante" : "fora"}`, text: r.e_tecnologia ? "tecnologia" : "sem sinal de tecnologia" })),
      el("div", { class: "meta" },
        quando && el("span", { text: quando }), d.start_time && el("span", { text: `${d.start_time}${d.end_time ? `–${d.end_time}` : ""}` }),
        (d.city || d.state_abbreviation) && el("span", { text: [d.city, d.state_abbreviation].filter(Boolean).join("/") }),
        d.venue_name && el("span", { text: d.venue_name }), d.format && el("span", { text: d.format }),
        d.pricing_status && el("span", { text: `${d.pricing_status}${d.price_min ? ` a partir de ${moeda(d.price_min)}` : ""}` }),
        d.organizer_name && el("span", { text: `organização: ${d.organizer_name}` }),
        d.submission_deadline && el("span", { text: `prazo de submissão ${d.submission_deadline}` })),
      d.short_description_pt && el("p", { class: "texto", text: d.short_description_pt }),
      linhaPorque(`Por que (${r.metodo ?? "não avaliado"})`, r.justificativa),
      el("details", {}, el("summary", { text: `${i.sources.length} fonte(s) e evidências por campo` }),
        el("ul", {}, ...i.sources.map((f) => el("li", {}, linkSeguro(f.url, f.pagina_titulo || f.url), ` · ${f.metodo} · ${f.source_type} · ${f.discovered_by ?? ""}`,
          el("ul", {}, ...Object.entries(f.facts ?? {}).map(([campo, trecho]) => el("li", {}, `${campo}: `, el("q", { text: trecho })))))))),
      ...blocoDetalhes("eventos", i)));
}

// ---------- Fontes e critérios ----------
const EXPLICACAO = {
  noticias: [
    "1. Filtro por regras: título e resumo do RSS precisam conter um termo de temas.yaml ou dos termos extras abaixo (feeds com o filtro desligado passam tudo).",
    "2. As notícias com mais termos distintos e menção a territórios prioritários vão primeiro para a IA, até o limite da execução.",
    "3. A IA lê o texto, escreve a justificativa aplicando os critérios abaixo e decide relevante ou irrelevante.",
    "4. Só vira “relevante” se a IA citar um trecho de tecnologia que exista literalmente no texto; senão vai para “revisar”. Sem IA, a notícia fica “candidata”.",
  ],
  licitacoes: [
    "1. Regras sobre o objeto: termos fortes de TI (lista interna + termos_licitacao de temas.yaml + termos extras) → tecnologia; termos fracos (sistema, plataforma, câmeras…) → ambígua; nenhum → fora.",
    "2. A IA analisa primeiro as ambíguas e depois confirma as de tecnologia (até o limite), aplicando os critérios abaixo e escrevendo a justificativa.",
    "3. Para marcar como tecnologia a IA precisa citar um trecho literal do objeto; se não citar, fica com a classificação das regras e vai para “revisar”.",
  ],
  eventos: [
    "1. Páginas com JSON-LD de evento: os campos vêm direto da página, sem IA; a relevância é indicada pelos termos de tecnologia no nome e na descrição (temas.yaml + termos extras).",
    "2. Sem JSON-LD, a IA decide se a página é de eventos de tecnologia aplicando os critérios abaixo e justifica; páginas fora do tema não geram itens.",
    "3. Cada campo extraído pela IA só é mantido se houver um trecho literal da página que o comprove.",
  ],
};
const AJUDA_FONTES = {
  noticias: "Feeds RSS/Atom. Ao adicionar, o feed é baixado e validado (robots.txt respeitado).",
  eventos: "Páginas visitadas em toda execução: agendas de universidades, comunidades e associações, ou páginas de eventos a acompanhar.",
  licitacoes: "Municípios (código IBGE de 7 dígitos, conferido no IBGE) ou UFs inteiras consultadas no PNCP. Ative só o necessário: cada fonte custa páginas de consulta.",
};

$("#cfg-colecao").addEventListener("change", carregarConfiguracao);

function formularioFonte(colecao) {
  const form = $("#fonte-form");
  const campos = colecao === "licitacoes"
    ? [el("label", {}, "Tipo", el("select", { name: "tipo" }, el("option", { value: "municipio", text: "Município (código IBGE)" }), el("option", { value: "uf", text: "UF inteira" }))),
      el("label", {}, "Código IBGE ou sigla da UF", el("input", { name: "codigo", required: "", placeholder: "ex.: 4109401 ou SC" }))]
    : [el("label", {}, colecao === "noticias" ? "URL do feed RSS/Atom" : "URL da página", el("input", { name: "url", type: "url", required: "", placeholder: "https://…" }))];
  form.replaceChildren(
    ...campos,
    el("label", {}, "Nome (opcional)", el("input", { name: "nome", placeholder: "detectado automaticamente" })),
    colecao === "noticias" ? el("label", { class: "linha" }, el("input", { type: "checkbox", name: "filtrar_por_termos", checked: "" }), "Aplicar filtro por termos (desligue para feeds só de tecnologia)") : null,
    el("button", { type: "submit", text: "Validar e adicionar" }),
  );
}

$("#fonte-form").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const colecao = $("#cfg-colecao").value;
  const form = evento.target;
  const corpo = {};
  for (const campo of form.elements) if (campo.name) corpo[campo.name] = campo.type === "checkbox" ? campo.checked : campo.value;
  const botao = form.querySelector("button");
  botao.disabled = true;
  $("#fonte-mensagem").className = "mensagem";
  $("#fonte-mensagem").textContent = "Validando…";
  try {
    const fonte = await api(`/api/fontes/${colecao}`, { method: "POST", body: JSON.stringify(corpo) });
    $("#fonte-mensagem").className = "mensagem ok";
    $("#fonte-mensagem").textContent = `Adicionada: ${fonte.nome} (${fonte.validacao ?? "ok"})`;
    form.reset();
    carregarFontes();
    carregarStatus();
  } catch (erro) {
    $("#fonte-mensagem").className = "mensagem erro";
    $("#fonte-mensagem").textContent = erro.message;
  } finally {
    botao.disabled = false;
  }
});

async function carregarFontes() {
  const colecao = $("#cfg-colecao").value;
  const fontes = await api(`/api/fontes/${colecao}`);
  $("#fontes-lista").replaceChildren(...(fontes.length ? fontes.map((f) => {
    const ativo = el("input", { type: "checkbox", checked: f.ativo ? "" : null });
    ativo.addEventListener("change", async () => {
      try {
        await api(`/api/fontes/${colecao}/${encodeURIComponent(f.id)}`, { method: "PATCH", body: JSON.stringify({ ativo: ativo.checked }) });
        carregarStatus();
      } catch (erro) {
        alert(erro.message);
        ativo.checked = !ativo.checked;
      }
    });
    const remover = f.origem === "adicionada" ? el("button", { type: "button", class: "secundario pequeno", text: "Remover" }) : null;
    remover?.addEventListener("click", async () => {
      if (!confirm(`Remover a fonte "${f.nome}"?`)) return;
      await api(`/api/fontes/${colecao}/${encodeURIComponent(f.id)}`, { method: "DELETE" });
      carregarFontes();
      carregarStatus();
    });
    return el("div", { class: `fonte-item${f.ativo ? "" : " inativa"}` },
      el("label", { class: "linha" }, ativo, el("strong", { text: f.nome })),
      el("span", { class: "fonte", text: f.origem === "padrao" ? "padrão" : "adicionada" }),
      el("div", { class: "meta" },
        f.url ? linkSeguro(f.url) : el("span", { text: `${f.tipo === "uf" ? "UF" : "IBGE"} ${f.codigo}` }),
        f.filtrar_por_termos === false && el("span", { text: "sem filtro por termos" }),
        f.descricao && el("span", { text: f.descricao }), f.validacao && el("span", { text: f.validacao }),
        f.adicionada_em && el("span", { text: `adicionada ${dataHora(f.adicionada_em)}` })),
      remover);
  }) : [el("p", { class: "vazio", text: "Nenhuma fonte. Adicione acima." })]));
}

async function carregarCriterios() {
  const colecao = $("#cfg-colecao").value;
  const { atuais } = await api(`/api/criterios/${colecao}`);
  const form = $("#criterio-form");
  for (const campo of ["relevante_se", "nao_relevante_se", "termos_extras"]) form.elements[campo].value = (atuais[campo] ?? []).join("\n");
  form.elements.observacoes.value = atuais.observacoes ?? "";
  $("#criterio-versao").textContent = `versão ${atuais.versao}${atuais.personalizado ? " · personalizado" : " · padrão"}`;
  $("#criterio-explicacao").replaceChildren(
    el("p", { class: "ajuda", text: "Como o status é decidido:" }),
    el("ul", {}, ...EXPLICACAO[colecao].map((t) => el("li", { text: t }))),
    el("p", { class: "ajuda", text: "Os critérios abaixo entram no prompt da IA. Cada análise guarda a versão dos critérios usada; para aplicar novos critérios a itens antigos, execute com “Reanalisar”." }),
  );
}

$("#criterio-form").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const colecao = $("#cfg-colecao").value;
  const form = evento.target;
  const linhas = (nome) => form.elements[nome].value.split("\n").map((l) => l.trim()).filter(Boolean);
  try {
    const salvo = await api(`/api/criterios/${colecao}`, { method: "PUT", body: JSON.stringify({
      relevante_se: linhas("relevante_se"), nao_relevante_se: linhas("nao_relevante_se"),
      termos_extras: linhas("termos_extras"), observacoes: form.elements.observacoes.value,
    }) });
    $("#criterio-mensagem").className = "mensagem ok";
    $("#criterio-mensagem").textContent = `Salvo (versão ${salvo.versao}). Vale para as próximas execuções.`;
    carregarCriterios();
  } catch (erro) {
    $("#criterio-mensagem").className = "mensagem erro";
    $("#criterio-mensagem").textContent = erro.message;
  }
});

$("#criterio-restaurar").addEventListener("click", async () => {
  const colecao = $("#cfg-colecao").value;
  if (!confirm("Descartar os critérios personalizados e voltar ao padrão (exemplos/criterios.yaml)?")) return;
  await api(`/api/criterios/${colecao}`, { method: "DELETE" });
  $("#criterio-mensagem").className = "mensagem ok";
  $("#criterio-mensagem").textContent = "Critérios padrão restaurados.";
  carregarCriterios();
});

function carregarConfiguracao() {
  const colecao = $("#cfg-colecao").value;
  $("#fontes-ajuda").textContent = AJUDA_FONTES[colecao];
  $("#fonte-mensagem").textContent = "";
  $("#criterio-mensagem").textContent = "";
  formularioFonte(colecao);
  carregarFontes();
  carregarCriterios();
}

// ---------- Modelos e hardware ----------
let modelosTimer = null;

$("#redetectar").addEventListener("click", () => carregarModelos(true));

function barraDownload(d) {
  if (!d) return null;
  const pct = d.total ? Math.round((100 * d.completo) / d.total) : 0;
  return el("div", { class: "download" },
    el("div", { class: "barra" }, el("div", { style: `width:${d.status === "concluído" ? 100 : pct}%` })),
    el("span", { class: d.status === "erro" ? "mensagem erro" : "meta", text: d.status === "erro" ? `Erro: ${d.erro}` : `${d.status}${d.total ? ` · ${pct}% de ${(d.total / 1024 ** 3).toFixed(1)} GB` : ""}` }));
}

async function definirPadrao(tag, botao) {
  botao.disabled = true;
  try {
    await api("/api/modelos/padrao", { method: "PUT", body: JSON.stringify({ tag }) });
    carregarModelos();
    carregarStatus();
  } catch (erro) {
    alert(erro.message);
    botao.disabled = false;
  }
}

async function carregarModelos(redetectar = false) {
  const m = await api(`/api/modelos${redetectar ? "?redetectar=true" : ""}`);
  const hw = m.hardware;
  $("#hardware").replaceChildren(el("dl", { class: "arvore" },
    el("dt", { text: "Sistema" }), el("dd", { text: hw.sistema }),
    el("dt", { text: "CPU" }), el("dd", { text: `${hw.cpu} · ${hw.nucleos} núcleos lógicos` }),
    el("dt", { text: "RAM" }), el("dd", { text: `${hw.ram_gb} GB` }),
    el("dt", { text: "GPUs" }), el("dd", {}, hw.gpus.length
      ? el("ul", {}, ...hw.gpus.map((g) => el("li", { text: `${g.nome} · ${g.vram_gb} GB · ${g.fabricante} (${g.metodo})` })))
      : "nenhuma GPU dedicada detectada"),
    el("dt", { text: "VRAM utilizável" }), el("dd", { text: hw.memoria_unificada ? `${hw.vram_gb} GB (memória unificada)` : hw.vram_gb ? `${hw.vram_gb} GB` : "0 (IA roda na CPU)" })));

  const rec = m.catalogo.find((c) => c.recomendado);
  const motivo = hw.vram_gb
    ? `É o de melhor qualidade que cabe inteiro na GPU de ${hw.vram_gb} GB.`
    : hw.ram_gb >= 24
      ? "Sem GPU dedicada: em CPU o gpt-oss (MoE, 3,6B ativos) mediu a mesma velocidade do qwen3.5:4b (~1,5–2,5 min por notícia) com mais qualidade, desde que haja RAM. Para acelerar de verdade, só uma GPU."
      : "Sem GPU dedicada e com pouca RAM: um modelo pequeno é o que cabe.";
  $("#recomendacao").replaceChildren(
    rec ? el("p", {}, el("strong", { text: rec.nome }), ` (${rec.tag})`) : el("p", { text: m.recomendado }),
    el("p", { class: "ajuda", text: motivo }),
    el("p", { class: "porque" }, el("strong", { text: "Padrão atual: " }), m.padrao, m.padrao === m.recomendado ? " ✓" : ""),
    el("p", { class: "ajuda", text: "Faixas: 24 GB de VRAM → Qwen3.8 27B · 16 GB → gpt-oss 20B · 8 GB (notebooks) → Qwen3.5 9B · 6 GB → Qwen3.5 4B · só CPU com ≥ 24 GB de RAM → gpt-oss 20B · pouca RAM → Qwen3.5 4B/2B." }));

  $("#catalogo").replaceChildren(...m.catalogo.map((c) => {
    const d = m.downloads[c.tag];
    const baixando = d && !d.fim;
    const baixar = !c.instalado && !baixando ? el("button", { type: "button", class: "secundario", text: `Baixar (${c.tamanho_gb} GB)` }) : null;
    baixar?.addEventListener("click", async () => {
      if (c.encaixe === "nao" && !confirm(`${c.tag} provavelmente não cabe nesta máquina. Baixar mesmo assim?`)) return;
      await api("/api/modelos/baixar", { method: "POST", body: JSON.stringify({ tag: c.tag }) });
      carregarModelos();
    });
    const padrao = c.instalado && c.tag !== m.padrao ? el("button", { type: "button", class: "secundario", text: "Usar como padrão" }) : null;
    padrao?.addEventListener("click", () => definirPadrao(c.tag, padrao));
    return el("article", { class: `item modelo-${c.encaixe}` },
      el("div", { class: "item-topo" }, el("h3", {}, `${c.nome} `, el("code", { text: c.tag })),
        el("div", { class: "selos" },
          c.recomendado && el("span", { class: "selo relevante", text: "recomendado" }),
          c.tag === m.padrao && el("span", { class: "selo concluida", text: "padrão" }),
          el("span", { class: `selo ${c.instalado ? "aberta" : "candidata"}`, text: c.instalado ? "instalado" : "não instalado" }))),
      el("div", { class: "meta" }, el("span", { text: c.parametros }), el("span", { text: `${c.tamanho_gb} GB em disco` }),
        el("span", { text: `precisa de ~${c.necessidade_gb} GB de VRAM/RAM` }), c.quantizacao && el("span", { text: c.quantizacao })),
      el("p", { class: "porque" }, el("strong", { text: `${c.rotulo}: ` }), c.velocidade),
      el("p", { class: "ajuda", text: c.nota }),
      barraDownload(d),
      el("div", { class: "acoes" }, baixar, padrao));
  }));

  $("#outros-modelos").replaceChildren(...(m.outros_instalados.length ? m.outros_instalados.map((o) => {
    const padrao = o.tag !== m.padrao ? el("button", { type: "button", class: "secundario pequeno", text: "Usar como padrão" }) : null;
    padrao?.addEventListener("click", () => definirPadrao(o.tag, padrao));
    return el("div", { class: "fonte-item" }, el("strong", { text: o.tag }),
      o.tag === m.padrao ? el("span", { class: "selo concluida", text: "padrão" }) : el("span"),
      el("div", { class: "meta" }, el("span", { text: `${o.tamanho_gb} GB` }), o.parametros && el("span", { text: o.parametros }), o.quantizacao && el("span", { text: o.quantizacao })),
      padrao);
  }) : [el("p", { class: "nulo", text: "Nenhum fora do catálogo." })]));

  clearTimeout(modelosTimer);
  if (Object.values(m.downloads).some((d) => !d.fim) && !$("#aba-modelos").hidden) modelosTimer = setTimeout(carregarModelos, 2000);
}

// ---------- Novas passadas ----------
$("#filtro-tarefas").addEventListener("change", carregarTarefas);

async function alterarTarefa(chave, acao, botao) {
  botao.disabled = true;
  try {
    await api(`/api/tarefas/${encodeURIComponent(chave)}/${acao}`, { method: "POST" });
    await carregarTarefas();
    carregarStatus();
  } catch (erro) {
    alert(`Não foi possível alterar a tarefa: ${erro.message}`);
    botao.disabled = false;
  }
}

function origemTarefa(t) {
  const item = t.origem_item;
  const colecao = NOMES[t.origem_colecao] ?? t.origem_colecao ?? "origem";
  const titulo = item?.titulo ?? t.origem_titulo ?? t.origem;
  const url = item?.url ?? t.origem_url ?? (urlSegura(t.origem) ? t.origem : null);
  const ver = item ? el("button", { type: "button", class: "secundario pequeno", text: "Ver item de origem" }) : null;
  ver?.addEventListener("click", () => mostrarItem(item.colecao, item.item_id));
  return el("div", { class: "origem" },
    el("span", { class: "fonte", text: colecao }), " ",
    url ? linkSeguro(url, titulo) : el("span", { text: titulo }),
    item?.status && el("span", { class: `selo ${item.status}`, text: item.status }),
    ver);
}

async function carregarTarefas() {
  const todas = await api("/api/tarefas");
  const filtro = $("#filtro-tarefas").value;
  const tarefas = todas.filter((t) => !filtro || t.status === filtro);
  $("#contagem-tarefas").textContent = `${tarefas.length} de ${todas.length}`;
  $("#tarefas").replaceChildren(...(tarefas.length ? tarefas.map((t) => {
    const acao = t.status === "pendente" ? ["descartar", "Remover da fila"] : t.status === "descartada" ? ["restaurar", "Restaurar"] : null;
    const botao = acao ? el("button", { type: "button", class: "secundario", text: acao[1] }) : null;
    botao?.addEventListener("click", () => alterarTarefa(t.chave, acao[0], botao));
    return el("article", { class: "item" },
      el("div", { class: "item-topo" }, el("h3", { text: `${t.tipo} · ${t.alvo}` }), el("span", { class: `selo ${t.status}`, text: t.status })),
      el("p", { class: "porque" }, el("strong", { text: "Gerada a partir de: " }), origemTarefa(t)),
      linhaPorque("Por quê", t.motivo),
      evidencia("Trecho que justifica", t.evidencia),
      el("div", { class: "meta" },
        el("span", { text: GERADORES[t.gerador] ?? t.gerador }), el("span", { text: `coleção destino: ${NOMES[t.colecao] ?? t.colecao ?? "?"}` }),
        el("span", { text: `geração ${t.geracao}` }), el("span", { text: `criada ${dataHora(t.criada_em)}` }),
        t.agenda && el("span", { text: `agenda: ${t.agenda.join(", ")}` }),
        t.status_alterado_em && el("span", { text: `status alterado ${dataHora(t.status_alterado_em)}` })),
      el("details", { class: "auditoria" }, el("summary", { text: "Todos os dados da tarefa" }), renderValor(t)),
      botao && el("div", { class: "acoes" }, botao));
  }) : [el("p", { class: "vazio", text: filtro === "pendente" ? "Nenhuma passada na fila." : "Nada por aqui." })]));
}

// ---------- Histórico ----------
async function carregarHistorico() {
  const execucoes = await api("/api/execucoes");
  $("#historico").replaceChildren(...(execucoes.length ? execucoes.map((e) => {
    const verLog = el("button", { type: "button", class: "secundario", text: ["rodando", "na_fila"].includes(e.status) ? "Acompanhar ao vivo" : "Ver log" });
    verLog.addEventListener("click", () => {
      mostrarAba("executar");
      acompanhar(e.id);
      $("#execucao").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    const ativa = ["rodando", "na_fila"].includes(e.status);
    const cancelar = ativa ? el("button", { type: "button", class: "secundario", text: e.status === "na_fila" ? "Remover da fila" : "Cancelar" }) : null;
    cancelar?.addEventListener("click", async () => {
      cancelar.disabled = true;
      await api(`/api/execucoes/${e.id}/cancelar`, { method: "POST" });
      setTimeout(carregarHistorico, 800);
    });
    const p = e.progresso ?? {};
    const tempoTotal = e.inicio && e.fim ? (new Date(e.fim) - new Date(e.inicio)) / 1000 : null;
    return el("article", { class: "item" },
      el("div", { class: "item-topo" }, el("h3", { text: `${NOMES[e.coleta] ?? e.coleta} · ${e.id}` }), el("span", { class: `selo ${e.status}`, text: e.status.replace("_", " ") })),
      el("div", { class: "meta" }, el("span", { text: `criada ${dataHora(e.criada_em)}` }),
        el("span", { text: `início ${dataHora(e.inicio)}` }), el("span", { text: `fim ${dataHora(e.fim)}` }),
        tempoTotal !== null && el("span", { text: `duração ${duracao(tempoTotal)}` }),
        p.etapa && el("span", { text: `${ativa ? "etapa atual" : "última etapa"}: ${p.etapa} ${p.atual ?? 0}/${p.total ?? "?"}` }),
        ativa && p.eta_s !== undefined && el("span", { class: "eta", text: `termina em ~${duracao(p.eta_s)}` })),
      el("p", { class: "evid", text: Object.entries(e.resumo).map(([k, v]) => `${ROTULOS[k] ?? k}: ${v}`).join(" · ") || "sem resumo" }),
      el("details", { class: "auditoria" }, el("summary", { text: "Parâmetros" }), renderValor(e.parametros)),
      el("div", { class: "acoes" }, verLog, cancelar));
  }) : [el("p", { class: "vazio", text: "Nenhuma execução ainda." })]));
}

// ---------- Início ----------
prepararFiltro();
carregarStatus();
setInterval(carregarStatus, 15000);
const abaInicial = location.hash.slice(1);
mostrarAba(document.querySelector(`.abas button[data-aba="${abaInicial}"]`) ? abaInicial : "executar");
retomarExecucao();
