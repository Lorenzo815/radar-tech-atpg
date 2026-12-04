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
    if (filho === null || filho === undefined || filho === false) continue;
    no.append(filho instanceof Node ? filho : document.createTextNode(String(filho)));
  }
  return no;
}

function linkSeguro(url, texto) {
  try {
    const u = new URL(url);
    if (u.protocol === "http:" || u.protocol === "https:") return el("a", { href: u.href, target: "_blank", rel: "noopener noreferrer", text: texto ?? u.href });
  } catch { /* URL inválida: mostra como texto */ }
  return document.createTextNode(texto ?? String(url ?? ""));
}

async function api(caminho, opcoes = {}) {
  const resposta = await fetch(caminho, { headers: { "Content-Type": "application/json" }, ...opcoes });
  if (!resposta.ok) throw new Error(`${resposta.status} ${await resposta.text()}`);
  return resposta.json();
}

const ROTULOS = {
  novo: "novos", atualizado: "atualizados", igual: "sem mudança", analisadas_ia: "analisados por IA", falhas_ia: "falhas de IA",
  classificacao_tecnologia: "tecnologia", classificacao_ambigua: "ambíguas", classificacao_fora: "fora do tema",
  passadas_detalhe: "anexos buscados", entradas_rss: "entradas RSS", feeds_com_erro: "feeds com erro",
  novas_passadas_sugeridas: "novas passadas", novas_passadas_listagem: "links de listagens", buscas_pagas: "buscas pagas",
  buscas_cache: "buscas em cache", eventos_jsonld: "eventos via JSON-LD", campos_sem_evidencia: "campos descartados (sem evidência)",
  passos_sem_evidencia: "passos descartados", fora_do_tema: "páginas fora do tema", paginas_com_erro: "páginas com erro",
  bloqueadas_robots: "bloqueadas por robots.txt",
};
const NOMES = { licitacoes: "Licitações", noticias: "Notícias", eventos: "Eventos" };

// ---------- Abas ----------
document.querySelectorAll(".abas button").forEach((botao) => {
  botao.addEventListener("click", () => {
    document.querySelectorAll(".abas button").forEach((b) => b.setAttribute("aria-selected", String(b === botao)));
    document.querySelectorAll(".aba").forEach((s) => { s.hidden = s.id !== `aba-${botao.dataset.aba}`; });
    if (botao.dataset.aba === "resultados") carregarResultados();
    if (botao.dataset.aba === "tarefas") carregarTarefas();
    if (botao.dataset.aba === "historico") carregarHistorico();
  });
});

// ---------- Status ----------
async function carregarStatus() {
  try {
    const s = await api("/api/status");
    const status = $("#status");
    status.replaceChildren(
      el("span", { class: `pilula ${s.ollama.online ? "ok" : "erro"}`, text: s.ollama.online ? `Ollama ${s.ollama.versao}` : "Ollama desligado" }),
      el("span", { class: `pilula ${s.brave.configurada ? "ok" : "erro"}`, text: s.brave.configurada ? `Brave ${s.brave.uso_mes}/${s.brave.limite_mes} no mês` : "Brave sem chave" }),
      el("span", { class: "pilula", text: `${s.itens.licitacoes} licitações · ${s.itens.noticias} notícias · ${s.itens.eventos} eventos` }),
      el("span", { class: "pilula", text: `${s.tarefas_pendentes} passadas pendentes`, title: s.acervo }),
    );
    const seletor = $("#modelo");
    const atual = seletor.value;
    const modelos = s.ollama.modelos.length ? s.ollama.modelos : [s.modelo_padrao];
    seletor.replaceChildren(...modelos.map((m) => el("option", { value: m, text: m === s.modelo_padrao ? `${m} (padrão)` : m })));
    seletor.value = modelos.includes(atual) ? atual : modelos.includes(s.modelo_padrao) ? s.modelo_padrao : modelos[0];
  } catch (erro) {
    $("#status").textContent = `Servidor indisponível: ${erro.message}`;
  }
}

// ---------- Execução ----------
let acompanhando = null;
let rodadaAcompanhamento = 0;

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

async function acompanhar(id) {
  // Cada chamada invalida a anterior; sem isso, dois laços acompanhavam a mesma execução e duplicavam o log.
  const rodada = ++rodadaAcompanhamento;
  acompanhando = id;
  let desde = 0;
  $("#execucao").hidden = false;
  $("#execucao-log").textContent = "";
  $("#execucao").scrollIntoView({ behavior: "smooth", block: "start" });
  while (rodada === rodadaAcompanhamento) {
    const e = await api(`/api/execucoes/${id}?desde=${desde}`);
    if (rodada !== rodadaAcompanhamento) break;
    $("#execucao-titulo").textContent = `${NOMES[e.coleta] ?? e.coleta} · ${e.id}`;
    const selo = $("#execucao-status");
    selo.textContent = e.status.replace("_", " ");
    selo.className = `selo ${e.status}`;
    $("#cancelar").hidden = !["rodando", "na_fila"].includes(e.status);
    if (e.logs.length) {
      const log = $("#execucao-log");
      log.textContent += e.logs.join("\n") + "\n";
      log.scrollTop = log.scrollHeight;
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

// ---------- Resultados ----------
const FILTROS = {
  licitacoes: [["tecnologia", "Tecnologia"], ["ambigua", "Ambíguas"], ["fora", "Fora do tema"], ["", "Todas"]],
  noticias: [["relevante", "Relevantes"], ["revisar", "Para revisar"], ["candidata", "Não analisadas"], ["irrelevante", "Irrelevantes"], ["", "Todas"]],
  eventos: [["", "Todos"], ["scheduled", "Agendados"], ["under_review", "Em análise"], ["ended", "Encerrados"]],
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

function chaveFiltro(colecao, item) {
  if (colecao === "licitacoes") return item.classificacao?.resultado;
  return item.status;
}

function desenharResultados() {
  const colecao = $("#colecao").value;
  const filtro = $("#filtro").value;
  const texto = $("#busca-texto").value.trim().toLowerCase();
  const visiveis = itensCarregados.filter((i) => (!filtro || chaveFiltro(colecao, i) === filtro) && (!texto || JSON.stringify(i).toLowerCase().includes(texto)));
  $("#contagem").textContent = `${visiveis.length} de ${itensCarregados.length}`;
  const desenhar = { licitacoes: cartaoLicitacao, noticias: cartaoNoticia, eventos: cartaoEvento }[colecao];
  $("#lista").replaceChildren(...(visiveis.length ? visiveis.slice(0, 200).map(desenhar) : [el("p", { class: "vazio", text: "Nada por aqui ainda. Rode uma execução na aba Executar." })]));
}

const moeda = (v) => (typeof v === "number" ? v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : null);
const dataBr = (v) => (v ? new Date(v).toLocaleDateString("pt-BR") : null);

function cartaoLicitacao(i) {
  const d = i.data, c = i.classificacao ?? {};
  return el("article", { class: "item" },
    el("div", { class: "item-topo" },
      el("h3", {}, linkSeguro(i.sources?.[0]?.url, d.objeto?.slice(0, 220) ?? i.title)),
      el("span", { class: `selo ${c.resultado}`, text: `${c.resultado ?? "?"} · ${c.metodo ?? ""}` })),
    el("div", { class: "meta" },
      el("span", { text: d.orgao }), el("span", { text: `${d.municipio ?? ""}/${d.uf ?? ""}` }), el("span", { text: d.modalidade }),
      moeda(d.valor_estimado) && el("span", { text: `Estimado ${moeda(d.valor_estimado)}` }),
      d.encerramento_propostas && el("span", { text: `Propostas até ${dataBr(d.encerramento_propostas)}` }),
      el("span", { class: `selo ${i.status}`, text: i.status })),
    c.resumo && el("p", { class: "texto", text: c.resumo }),
    c.evidencia && el("p", { class: "evid" }, `Evidência ${c.evidencia_verificada ? "✓" : "✗"}: `, el("q", { text: c.evidencia })),
    c.termos?.length ? el("p", { class: "evid", text: `Termos: ${c.termos.join(", ")}` }) : null,
    i.anexos?.length ? el("details", {}, el("summary", { text: `${i.anexos.length} anexo(s)` }),
      el("ul", {}, ...i.anexos.map((a) => el("li", {}, linkSeguro(a.url, `${a.tipo ?? ""} · ${a.titulo ?? "arquivo"}`))))) : null);
}

function cartaoNoticia(i) {
  const d = i.data, a = i.analise;
  const unicos = (lista) => [...new Set(lista ?? [])];
  const temas = unicos(a?.temas), territorios = unicos(a?.territorios);
  return el("article", { class: "item" },
    el("div", { class: "item-topo" }, el("h3", {}, linkSeguro(d.url, d.titulo)), el("span", { class: `selo ${i.status}`, text: i.status })),
    el("div", { class: "meta" }, el("span", { text: d.veiculo }), d.publicado_em && el("span", { text: dataBr(d.publicado_em) }),
      a && el("span", { text: a.tipo }), temas.length ? el("span", { text: temas.join(", ") }) : null,
      territorios.length ? el("span", { text: territorios.join(", ") }) : null),
    el("p", { class: "texto", text: a?.resumo ?? d.resumo_feed }),
    a?.evidencia_tecnologia && el("p", { class: "evid" }, "Por que é tecnologia: ", el("q", { text: a.evidencia_tecnologia })),
    a?.motivo_revisao && el("p", { class: "evid", text: `Revisão: ${a.motivo_revisao}` }),
    d.termos?.length ? el("p", { class: "evid", text: `Passou no filtro por: ${unicos(d.termos).join(", ")}` }) : null,
    a?.entidades?.length ? el("details", {}, el("summary", { text: `${a.entidades.length} entidade(s) com evidência` }),
      el("ul", {}, ...a.entidades.map((e) => el("li", {}, `${e.nome} (${e.tipo}): `, el("q", { text: e.evidencia }))))) : null);
}

function cartaoEvento(i) {
  const d = i.data;
  const quando = [d.start_date, d.end_date && d.end_date !== d.start_date ? d.end_date : null].filter(Boolean).join(" a ");
  return el("article", { class: "item" },
    el("div", { class: "item-topo" }, el("h3", {}, linkSeguro(d.registration_url ?? i.sources?.at(-1)?.url, d.event_name)),
      el("span", { class: `selo ${i.status}`, text: i.status })),
    el("div", { class: "meta" },
      quando && el("span", { text: quando }), d.start_time && el("span", { text: d.start_time }),
      (d.city || d.state_abbreviation) && el("span", { text: [d.city, d.state_abbreviation].filter(Boolean).join("/") }),
      d.format && el("span", { text: d.format }), d.pricing_status && el("span", { text: d.pricing_status }),
      d.organizer_name && el("span", { text: d.organizer_name })),
    d.short_description_pt && el("p", { class: "texto", text: d.short_description_pt }),
    el("details", {}, el("summary", { text: `${i.sources.length} fonte(s) e evidências` }),
      el("ul", {}, ...i.sources.map((f) => el("li", {}, linkSeguro(f.url), ` · ${f.metodo} · ${f.source_type}`,
        el("ul", {}, ...Object.entries(f.facts ?? {}).map(([campo, trecho]) => el("li", {}, `${campo}: `, el("q", { text: trecho })))))))));
}

// ---------- Tarefas e histórico ----------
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

async function carregarTarefas() {
  const todas = await api("/api/tarefas");
  const filtro = $("#filtro-tarefas").value;
  const tarefas = todas.filter((t) => !filtro || t.status === filtro);
  $("#contagem-tarefas").textContent = `${tarefas.length} de ${todas.length}`;
  $("#tarefas").replaceChildren(...(tarefas.length ? tarefas.map((t) => {
    const acao = t.status === "pendente" ? ["descartar", "Remover da fila"] : t.status === "descartada" ? ["restaurar", "Restaurar"] : null;
    const botao = acao && el("button", { type: "button", class: "secundario", text: acao[1] });
    botao?.addEventListener("click", () => alterarTarefa(t.chave, acao[0], botao));
    return el("article", { class: "item" },
      el("div", { class: "item-topo" }, el("h3", { text: `${t.tipo} · ${t.alvo}` }), el("span", { class: `selo ${t.status}`, text: t.status })),
      el("div", { class: "meta" }, el("span", { text: `coleção: ${t.colecao ?? "?"}` }), el("span", { text: `gerador: ${t.gerador}` }),
        el("span", { text: `geração ${t.geracao}` }), el("span", { text: dataBr(t.criada_em) })),
      el("p", { class: "texto", text: t.motivo }),
      t.evidencia && el("p", { class: "evid" }, "Evidência: ", el("q", { text: t.evidencia })),
      t.origem_titulo && el("p", { class: "evid", text: `Origem: ${t.origem_titulo}` }),
      botao && el("div", {}, botao));
  }) : [el("p", { class: "vazio", text: filtro === "pendente" ? "Nenhuma passada na fila." : "Nada por aqui." })]));
}

async function carregarHistorico() {
  const execucoes = await api("/api/execucoes");
  $("#historico").replaceChildren(...(execucoes.length ? execucoes.map((e) => {
    const verLog = el("button", { type: "button", class: "secundario", text: "Ver log" });
    verLog.addEventListener("click", () => {
      document.querySelector('.abas button[data-aba="executar"]').click();
      acompanhar(e.id);
    });
    const ativa = ["rodando", "na_fila"].includes(e.status);
    const cancelar = ativa && el("button", { type: "button", class: "secundario", text: e.status === "na_fila" ? "Remover da fila" : "Cancelar" });
    cancelar?.addEventListener("click", async () => {
      cancelar.disabled = true;
      await api(`/api/execucoes/${e.id}/cancelar`, { method: "POST" });
      setTimeout(carregarHistorico, 800);
    });
    return el("article", { class: "item" },
      el("div", { class: "item-topo" }, el("h3", { text: `${NOMES[e.coleta] ?? e.coleta} · ${e.id}` }), el("span", { class: `selo ${e.status}`, text: e.status.replace("_", " ") })),
      el("div", { class: "meta" }, el("span", { text: `criada ${new Date(e.criada_em).toLocaleString("pt-BR")}` }),
        el("span", { text: `início ${e.inicio ? new Date(e.inicio).toLocaleString("pt-BR") : "—"}` }),
        el("span", { text: `fim ${e.fim ? new Date(e.fim).toLocaleString("pt-BR") : "—"}` })),
      el("p", { class: "evid", text: Object.entries(e.resumo).map(([k, v]) => `${ROTULOS[k] ?? k}: ${v}`).join(" · ") || "sem resumo" }),
      el("div", { class: "acoes" }, verLog, cancelar));
  }) : [el("p", { class: "vazio", text: "Nenhuma execução ainda." })]));
}

prepararFiltro();
carregarStatus();
setInterval(carregarStatus, 15000);
