import { visualizadorJSON } from "./json.js";

// ---------- Utilidades ----------
const $ = (seletor) => document.querySelector(seletor);

function el(tag, props = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [chave, valor] of Object.entries(props)) {
    if (valor === undefined || valor === null || valor === false) continue;
    if (chave === "class") no.className = valor;
    else if (chave === "text") no.textContent = valor;
    else no.setAttribute(chave, valor === true ? "" : valor);
  }
  for (const filho of filhos.flat()) {
    if (filho === null || filho === undefined || filho === false || filho === "") continue;
    no.append(filho instanceof Node ? filho : document.createTextNode(String(filho)));
  }
  return no;
}

const ICONES = {
  executar: "M7 4.5v15l12-7.5z",
  resultados: "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01",
  fontes: "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
  modelos: "M9 9h6v6H9zM5 5h14v14H5zM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3",
  tarefas: "M6 3v12M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9a9 9 0 0 1-9 9",
  historico: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  noticias: "M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5M8 16h3",
  eventos: "M5 5h14v15H5zM5 10h14M9 3v4M15 3v4",
  licitacoes: "M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h4",
  busca: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  fechar: "M18 6 6 18M6 6l12 12",
  externo: "M14 4h6v6M10 14 20 4M20 14v6H4V4h6",
  imagem: "M4 5h16v14H4zM4 15l4-4 5 5 3-3 4 4M15 9h.01",
  sol: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
  lua: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
};

function icone(nome) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icone");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICONES[nome] ?? "");
  svg.append(path);
  return svg;
}
document.querySelectorAll("[data-icone]").forEach((n) => n.replaceChildren(icone(n.dataset.icone)));

// Tema claro por padrão; a escolha fica salva no navegador.
function mostrarBotaoTema() {
  const escuro = document.documentElement.dataset.tema === "escuro";
  $("#alternar-tema").replaceChildren(icone(escuro ? "sol" : "lua"), escuro ? "Tema claro" : "Tema escuro");
}
$("#alternar-tema").addEventListener("click", () => {
  const novo = document.documentElement.dataset.tema === "escuro" ? "claro" : "escuro";
  document.documentElement.dataset.tema = novo;
  localStorage.setItem("radar-tema", novo);
  mostrarBotaoTema();
});
mostrarBotaoTema();

function urlSegura(url) {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}
function link(url, texto) {
  const href = urlSegura(url);
  return href ? el("a", { href, target: "_blank", rel: "noopener noreferrer", text: texto ?? href }) : document.createTextNode(texto ?? String(url ?? ""));
}
function imagem(url, classe, alt = "") {
  const src = urlSegura(url);
  return src ? el("img", { src, alt, class: classe, loading: "lazy", referrerpolicy: "no-referrer" }) : null;
}

async function api(caminho, opcoes = {}) {
  const resposta = await fetch(caminho, { headers: { "Content-Type": "application/json", "X-Radar": "1" }, ...opcoes });
  if (!resposta.ok) {
    let detalhe = await resposta.text();
    try { detalhe = JSON.parse(detalhe).detail ?? detalhe; } catch { /* texto puro */ }
    throw new Error(typeof detalhe === "string" ? detalhe : JSON.stringify(detalhe));
  }
  return resposta.json();
}

async function copiar(texto, mensagem = "Copiado.") {
  try {
    await navigator.clipboard.writeText(texto);
    aviso(mensagem);
  } catch {
    // Sem permissão de área de transferência: mostra para copiar à mão.
    window.prompt("Copie com Ctrl+C:", texto);
  }
}

async function abrirEnv(caminho) {
  try {
    const r = await api("/api/abrir/env", { method: "POST" });
    aviso(`Abrindo ${r.caminho}. Cole a chave em BRAVE_API_KEY= e salve; a página detecta sozinha.`);
  } catch {
    // Sem programa para abrir (ex.: servidor sem tela): entrega o caminho para abrir à mão.
    copiar(caminho, `Não deu para abrir sozinho; caminho copiado: ${caminho}`);
  }
}

function aviso(texto, tipo = "") {
  const t = el("div", { class: `aviso-toast ${tipo}`, role: "status", text: texto });
  $("#avisos").append(t);
  setTimeout(() => t.remove(), 4200);
}

const moeda = (v) => (typeof v === "number" ? v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : null);
const dataBr = (v) => (v ? new Date(v.length === 10 ? `${v}T12:00:00` : v).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }) : null);
const dataHora = (v) => (v ? new Date(v).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");
const unicos = (lista) => [...new Set(lista ?? [])];
function duracao(segundos) {
  if (segundos === undefined || segundos === null) return "—";
  const s = Math.max(0, Math.round(segundos));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}min ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}min`;
}

const STATUS = {
  relevante: ["ok", "relevante"], irrelevante: ["neutro", "irrelevante"], revisar: ["aviso", "revisar"], candidata: ["neutro", "não analisada"],
  tecnologia: ["ok", "tecnologia"], ambigua: ["aviso", "ambígua"], fora: ["neutro", "fora do tema"], aberta: ["info", "aberta"], encerrada: ["neutro", "encerrada"],
  scheduled: ["info", "agendado"], under_review: ["aviso", "em análise"], ended: ["neutro", "encerrado"],
  concluida: ["ok", "concluída"], rodando: ["info", "rodando"], na_fila: ["aviso", "na fila"], erro: ["erro", "erro"], cancelada: ["neutro", "cancelada"], interrompida: ["aviso", "interrompida"],
  pendente: ["aviso", "pendente"], descartada: ["neutro", "removida"],
};
function selo(status, texto) {
  const [tipo, rotulo] = STATUS[status] ?? ["neutro", status ?? "?"];
  return el("span", { class: `selo ${tipo}`, text: texto ?? rotulo });
}
const ABRANGENCIA = { local: "Ponta Grossa e região", parana: "Paraná", brasil: "Brasil", online: "Online", mundo: "Mundo" };
const NOMES = { licitacoes: "Licitações", noticias: "Notícias", eventos: "Eventos", pagina: "Página web" };
const GERADORES = { regra: "Regra automática", sugestao_ia: "Sugestão da IA", planejador: "Planejador", voluntario: "Voluntário" };
const ROTULOS = {
  novo: "novos", atualizado: "atualizados", igual: "sem mudança", analisadas_ia: "analisados por IA", falhas_ia: "falhas de IA",
  classificacao_tecnologia: "tecnologia", classificacao_ambigua: "ambíguas", classificacao_fora: "fora do tema",
  passadas_detalhe: "anexos buscados", entradas_rss: "entradas RSS", feeds_com_erro: "feeds com erro", fontes_com_erro: "fontes com erro",
  novas_passadas_sugeridas: "novas passadas", novas_passadas_listagem: "links de listagens", buscas_pagas: "buscas pagas",
  buscas_cache: "buscas em cache", eventos_jsonld: "eventos via JSON-LD", eventos_estruturados: "eventos com dados estruturados",
  candidatos_sitemap: "páginas escolhidas nos sitemaps", passados_ignorados: "eventos já encerrados (ignorados)", campos_sem_evidencia: "campos sem evidência",
  passos_sem_evidencia: "passos descartados", fora_do_tema: "páginas fora do tema", paginas_com_erro: "páginas com erro",
  bloqueadas_robots: "bloqueadas por robots.txt", conferencias_confs_tech: "conferências (confs.tech)",
};

// ---------- Navegação ----------
const PAGINAS = {
  executar: ["Executar", "Dispare coletas e acompanhe ao vivo. Uma execução por vez: a IA local usa toda a CPU/GPU."],
  resultados: ["Resultados", "Tudo o que foi coletado, com justificativas e evidências. Clique num item para ver todos os detalhes."],
  fontes: ["Fontes e critérios", "Onde coletar e como decidir o que é relevante, por coleção."],
  modelos: ["Modelos", "Hardware detectado e o modelo local recomendado para ele."],
  tarefas: ["Novas passadas", "Coletas sugeridas por regras e pela IA, com o item que as originou e o motivo."],
  historico: ["Histórico", "Execuções anteriores, com parâmetros, resumo e log."],
};

function mostrarPagina(nome) {
  if (!PAGINAS[nome]) nome = "executar";
  document.querySelectorAll(".menu button").forEach((b) => { if (b.dataset.pagina === nome) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  document.querySelectorAll(".pagina").forEach((s) => { s.hidden = s.id !== `pagina-${nome}`; });
  $("#titulo-pagina").textContent = PAGINAS[nome][0];
  $("#subtitulo-pagina").textContent = PAGINAS[nome][1];
  document.title = `${PAGINAS[nome][0]} · Radar Tech`;
  history.replaceState(null, "", `#${nome}`);
  ({ resultados: carregarResultados, fontes: carregarConfiguracao, modelos: carregarModelos, tarefas: carregarTarefas, historico: carregarHistorico })[nome]?.();
}
document.querySelectorAll(".menu button").forEach((b) => b.addEventListener("click", () => mostrarPagina(b.dataset.pagina)));
window.addEventListener("hashchange", () => {
  const nome = location.hash.slice(1);
  if (PAGINAS[nome] && $(`#pagina-${nome}`).hidden) mostrarPagina(nome);
});

function segmentado(alvo, opcoes, atual, aoEscolher) {
  alvo.replaceChildren(...opcoes.map(([valor, rotulo, n]) => {
    const b = el("button", { type: "button", role: "tab", "aria-selected": String(valor === atual) }, rotulo, n !== undefined ? el("span", { class: "n", text: n }) : null);
    b.addEventListener("click", () => aoEscolher(valor));
    return b;
  }));
}

// ---------- Status ----------
let ultimoStatus = null;

async function carregarStatus() {
  try {
    const s = await api("/api/status");
    ultimoStatus = s;
    const linha = (estado, texto, titulo, acao) => {
      const conteudo = [el("span", { class: `ponto ${estado}` }), el("span", { text: texto })];
      if (!acao) return el("div", { class: "status-linha", title: titulo ?? texto }, ...conteudo);
      const b = el("button", { type: "button", class: "status-linha clicavel", title: titulo ?? texto }, ...conteudo);
      b.addEventListener("click", acao);
      return b;
    };
    $("#status").replaceChildren(
      linha(s.ollama.online ? "ok" : "erro", s.ollama.online ? `Ollama ${s.ollama.versao}` : "Ollama desligado"),
      linha(s.ollama.online ? "ok" : "", `Modelo: ${s.modelo_padrao}`),
      linha(s.brave.configurada ? "ok" : "aviso", s.brave.configurada ? `Brave ${s.brave.uso_mes}/${s.brave.limite_mes} no mês` : "Brave sem chave (busca desligada)",
        `Clique para abrir ${s.arquivo_env} e colar a chave em BRAVE_API_KEY`, () => abrirEnv(s.arquivo_env)),
      linha("", s.acervo, `Acervo: ${s.acervo} · clique para copiar o caminho`, () => copiar(s.acervo, "Caminho do acervo copiado.")),
    );
    const contador = $("#contador-tarefas");
    contador.hidden = !s.tarefas_pendentes;
    contador.textContent = s.tarefas_pendentes;
    document.querySelectorAll("[data-fontes]").forEach((p) => {
      const n = s.fontes_ativas[p.dataset.fontes] ?? 0;
      const a = el("a", { href: "#fontes", text: "gerenciar" });
      a.addEventListener("click", (e) => { e.preventDefault(); colecaoConfig = p.dataset.fontes; mostrarPagina("fontes"); });
      p.replaceChildren(`${n} fonte${n === 1 ? "" : "s"} ativa${n === 1 ? "" : "s"} · `, a);
    });
    const ind = (rotulo, valor, detalhe) => el("div", { class: "indicador" }, el("span", { text: rotulo }), el("strong", { text: valor }), detalhe && el("small", { text: detalhe }));
    $("#indicadores").replaceChildren(
      ind("Notícias", s.itens.noticias.toLocaleString("pt-BR")),
      ind("Eventos", s.itens.eventos.toLocaleString("pt-BR")),
      ind("Licitações", s.itens.licitacoes.toLocaleString("pt-BR")),
      ind("Passadas pendentes", s.tarefas_pendentes.toLocaleString("pt-BR")),
      ind("Modelo local", s.modelo_padrao, s.ollama.online ? "Ollama online" : "Ollama desligado"),
    );
    const ultimaAcompanhada = acompanhando;
    if (s.execucao_ativa && s.execucao_ativa !== ultimaAcompanhada) acompanhar(s.execucao_ativa);
    const seletor = $("#modelo");
    const atual = seletor.value;
    const modelos = s.ollama.modelos.length ? s.ollama.modelos : [s.modelo_padrao];
    seletor.replaceChildren(...modelos.map((m) => el("option", { value: m, text: m === s.modelo_padrao ? `${m} (padrão)` : m })));
    seletor.value = modelos.includes(atual) ? atual : modelos.includes(s.modelo_padrao) ? s.modelo_padrao : modelos[0];
  } catch (erro) {
    $("#status").replaceChildren(el("div", { class: "status-linha" }, el("span", { class: "ponto erro" }), el("span", { text: `Servidor indisponível: ${erro.message}` })));
  }
}

// ---------- Executar ----------
let acompanhando = null;
let rodadaAcompanhamento = 0;
const CHAVE_EXECUCAO = "radar.execucao";

document.querySelectorAll("form[data-coleta]").forEach((form) => {
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const parametros = { modelo: $("#modelo").value };
    for (const campo of form.elements) {
      if (!campo.name) continue;
      if (campo.name === "abrangencias") {
        parametros.abrangencias ??= [];
        if (campo.checked) parametros.abrangencias.push(campo.value);
      } else {
        parametros[campo.name] = campo.type === "checkbox" ? campo.checked : campo.type === "number" ? Number(campo.value) : campo.value;
      }
    }
    if (parametros.abrangencias && !parametros.abrangencias.length) {
      aviso("Escolha pelo menos uma abrangência.", "erro");
      return;
    }
    const botao = form.querySelector("button[type=submit]");
    botao.disabled = true;
    try {
      const execucao = await api("/api/execucoes", { method: "POST", body: JSON.stringify({ coleta: form.dataset.coleta, parametros }) });
      aviso(`${NOMES[form.dataset.coleta]}: execução ${execucao.status === "na_fila" ? "na fila" : "iniciada"}.`);
      acompanhar(execucao.id);
      $("#execucao").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (erro) {
      aviso(`Não foi possível iniciar: ${erro.message}`, "erro");
    } finally {
      botao.disabled = false;
    }
  });
});

$("#cancelar").addEventListener("click", async () => {
  if (acompanhando) await api(`/api/execucoes/${acompanhando}/cancelar`, { method: "POST" });
});
$("#log-copiar").addEventListener("click", async () => {
  await navigator.clipboard.writeText([...document.querySelectorAll("#execucao-log li")].map((li) => li.textContent).join("\n"));
  aviso("Log copiado.");
});

function classeLog(texto) {
  if (/ERRO|falha|falhou|ignorada|bloquead/i.test(texto)) return "falha";
  if (/↻|tentativa/.test(texto)) return "retry";
  if (/✓|relevante ·|tecnologia ·|Concluída/.test(texto) && !/irrelevante/.test(texto)) return "ok";
  if (/^IA |· IA|IA \d/.test(texto)) return "ia";
  if (/encontrad|ativa|passaram|irão para a IA|conferência/.test(texto)) return "etapa";
  return "";
}

function linhaLog(linha) {
  const hora = linha.slice(0, 8);
  const texto = linha.slice(10);
  return el("li", {}, el("time", { text: hora }), el("span", { class: classeLog(texto), text: texto }));
}

function desenharProgresso(e) {
  const p = e.progresso ?? {};
  $("#progresso").hidden = !p.etapa;
  if (!p.etapa) return;
  const ativa = ["rodando", "na_fila"].includes(e.status);
  $("#progresso-etapa").textContent = p.etapa;
  $("#progresso-numeros").textContent = p.total ? `${p.atual ?? 0} de ${p.total}` : "";
  $("#progresso-barra").style.width = p.total ? `${Math.min(100, (100 * (p.atual ?? 0)) / p.total)}%` : "0%";
  $("#progresso-item").replaceChildren(...(p.item && ativa ? ["Processando ", urlSegura(p.item) ? link(p.item) : el("strong", { text: p.item })] : []));
  const tempos = [];
  if (p.decorrido_s !== undefined) tempos.push(el("span", { text: `etapa há ${duracao(p.decorrido_s)}` }));
  if (p.media_s !== undefined) tempos.push(el("span", { text: `média ${duracao(p.media_s)} por passo` }));
  if (ativa && p.eta_s !== undefined) tempos.push(el("span", { class: "eta", text: `termina em ~${duracao(p.eta_s)}` }));
  if (ativa && p.atual === 0 && p.total) tempos.push(el("span", { text: "estimativa após o primeiro passo" }));
  $("#progresso-tempos").replaceChildren(...tempos);
}

async function acompanhar(id) {
  // Cada chamada invalida a anterior: um único laço por execução (sem log duplicado).
  const rodada = ++rodadaAcompanhamento;
  acompanhando = id;
  localStorage.setItem(CHAVE_EXECUCAO, id);
  let desde = 0;
  $("#execucao").hidden = false;
  $("#execucao-log").replaceChildren();
  while (rodada === rodadaAcompanhamento) {
    let e;
    try {
      e = await api(`/api/execucoes/${id}?desde=${desde}`);
    } catch {
      await new Promise((r) => setTimeout(r, 3000));
      continue;
    }
    if (rodada !== rodadaAcompanhamento) break;
    $("#execucao-titulo").textContent = `${NOMES[e.coleta] ?? e.coleta}`;
    $("#execucao-sub").textContent = `Execução ${e.id} · criada ${dataHora(e.criada_em)}${e.fim ? ` · terminou ${dataHora(e.fim)}` : ""}`;
    $("#execucao-status").replaceWith(Object.assign(selo(e.status), { id: "execucao-status" }));
    $("#cancelar").hidden = !["rodando", "na_fila"].includes(e.status);
    desenharProgresso(e);
    if (desde === 0) $("#execucao-parametros").replaceChildren(visualizadorJSON(e.parametros, { nome: "parâmetros", abrirNivel: 2 }));
    if (e.logs.length) {
      const log = $("#execucao-log");
      log.append(...e.logs.map(linhaLog));
      if ($("#log-seguir").checked) log.scrollTop = log.scrollHeight;
      desde = e.total_logs;
    }
    $("#execucao-resumo").replaceChildren(...Object.entries(e.resumo).map(([k, v]) => el("span", { class: "estatistica" }, el("strong", { text: v }), ROTULOS[k] ?? k)));
    if (!["rodando", "na_fila"].includes(e.status)) {
      carregarStatus();
      break;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
}

async function retomarExecucao() {
  try {
    const execucoes = await api("/api/execucoes");
    const ativa = execucoes.find((e) => ["rodando", "na_fila"].includes(e.status));
    const alvo = ativa ?? execucoes.find((e) => e.id === localStorage.getItem(CHAVE_EXECUCAO));
    if (alvo) acompanhar(alvo.id);
  } catch { /* servidor ainda subindo */ }
}

// ---------- Resultados ----------
const FILTROS = {
  noticias: [["relevante", "Relevantes"], ["revisar", "Para revisar"], ["candidata", "Não analisadas"], ["irrelevante", "Irrelevantes"], ["", "Todas"]],
  eventos: [["", "Todos"], ["scheduled", "Agendados"], ["under_review", "Em análise"], ["ended", "Encerrados"], ["fora_tema", "Sem sinal de tecnologia"]],
  licitacoes: [["tecnologia", "Tecnologia"], ["ambigua", "Ambíguas"], ["revisar", "Para revisar"], ["ia", "Analisadas pela IA"], ["fora", "Fora do tema"], ["", "Todas"]],
};
let colecaoAtual = "noticias";
let filtroAtual = "relevante";
let itensCarregados = [];

$("#busca-texto").addEventListener("input", desenharResultados);
$("#filtro-abrangencia").addEventListener("change", desenharResultados);

function abrangenciaItem(colecao, item) {
  if (colecao === "noticias") return item.data?.abrangencia;
  if (colecao === "eventos") return item.abrangencia;
  return null;
}

function chavesFiltro(colecao, item) {
  if (colecao === "licitacoes") {
    const c = item.classificacao ?? {};
    return [c.resultado, c.revisar ? "revisar" : null, c.metodo === "ia" ? "ia" : null];
  }
  if (colecao === "eventos") return [item.status, item.relevancia?.e_tecnologia === false ? "fora_tema" : null];
  return [item.status];
}

async function carregarResultados() {
  const itens = ultimoStatus?.itens ?? {};
  segmentado($("#colecoes"), [["noticias", "Notícias", itens.noticias], ["eventos", "Eventos", itens.eventos], ["licitacoes", "Licitações", itens.licitacoes]], colecaoAtual, (c) => {
    colecaoAtual = c;
    filtroAtual = FILTROS[c][0][0];
    carregarResultados();
  });
  $("#filtro-abrangencia").hidden = colecaoAtual === "licitacoes";
  $("#lista").replaceChildren(el("div", { class: "vazio", text: "Carregando…" }));
  itensCarregados = await api(`/api/itens/${colecaoAtual}?limite=5000`);
  // Filtro padrão vazio (ex.: nada analisado ainda) → mostra todos, em vez de uma lista vazia.
  if (filtroAtual && !itensCarregados.some((i) => chavesFiltro(colecaoAtual, i).includes(filtroAtual))) filtroAtual = "";
  desenharResultados();
}

function desenharResultados() {
  const contagens = {};
  itensCarregados.forEach((i) => chavesFiltro(colecaoAtual, i).forEach((k) => { if (k) contagens[k] = (contagens[k] ?? 0) + 1; }));
  $("#filtros-status").replaceChildren(...FILTROS[colecaoAtual].map(([valor, rotulo]) => {
    const b = el("button", { type: "button", "aria-pressed": String(valor === filtroAtual) }, `${rotulo} `, el("span", { class: "n", text: valor ? contagens[valor] ?? 0 : itensCarregados.length }));
    b.addEventListener("click", () => { filtroAtual = valor; desenharResultados(); });
    return b;
  }));
  const texto = $("#busca-texto").value.trim().toLowerCase();
  const abrangencia = $("#filtro-abrangencia").value;
  const visiveis = itensCarregados.filter((i) =>
    (!filtroAtual || chavesFiltro(colecaoAtual, i).includes(filtroAtual))
    && (!abrangencia || abrangenciaItem(colecaoAtual, i) === abrangencia)
    && (!texto || JSON.stringify(i).toLowerCase().includes(texto)));
  $("#contagem").textContent = `${visiveis.length.toLocaleString("pt-BR")} de ${itensCarregados.length.toLocaleString("pt-BR")} itens${visiveis.length > 300 ? " · mostrando os 300 mais recentes" : ""}`;
  $("#lista").replaceChildren(...(visiveis.length
    ? visiveis.slice(0, 300).map((i) => linhaItem(colecaoAtual, i))
    : [el("div", { class: "vazio" }, el("strong", { text: "Nada por aqui" }), "Mude os filtros ou rode uma execução na página Executar.")]));
}

function resumoLinha(colecao, i) {
  const d = i.data ?? {};
  if (colecao === "noticias") {
    const a = i.analise;
    return {
      titulo: d.titulo, imagem: d.imagem,
      meta: [d.veiculo, dataBr(d.publicado_em), ABRANGENCIA[d.abrangencia], a && unicos(a.temas).join(", ")],
      porque: a?.justificativa ?? d.resumo_feed,
      selos: [selo(i.status)],
    };
  }
  if (colecao === "eventos") {
    const r = i.relevancia ?? {};
    const quando = [dataBr(d.start_date), d.start_time].filter(Boolean).join(" · ");
    return {
      titulo: d.event_name, imagem: d.image,
      meta: [quando, [d.city, d.state_abbreviation ?? d.country].filter(Boolean).join(", "), ABRANGENCIA[i.abrangencia], d.organizer_name],
      porque: d.short_description_pt ?? r.justificativa,
      selos: [selo(i.status), r.e_tecnologia === false ? selo("fora", "sem sinal de tech") : null],
    };
  }
  const c = i.classificacao ?? {};
  return {
    titulo: d.objeto ?? i.title, imagem: null,
    meta: [d.orgao, `${d.municipio ?? ""}/${d.uf ?? ""}`, moeda(d.valor_estimado), d.encerramento_propostas && `até ${dataBr(d.encerramento_propostas)}`],
    porque: c.resumo || c.justificativa || (c.termos?.length ? `Termos: ${c.termos.join(", ")}` : null),
    selos: [selo(c.resultado), selo(i.status)],
  };
}

function linhaItem(colecao, i) {
  const r = resumoLinha(colecao, i);
  const img = imagem(r.imagem, "miniatura");
  const botao = el("button", { type: "button", class: "linha-item" },
    img ?? el("span", { class: "sem-imagem" }, icone(colecao)),
    el("div", {},
      el("div", { class: "linha-titulo", text: r.titulo ?? "(sem título)" }),
      el("div", { class: "linha-meta" }, ...r.meta.filter(Boolean).map((m) => el("span", { text: m }))),
      r.porque && el("div", { class: "linha-porque", text: r.porque })),
    el("div", { class: "linha-selos" }, ...r.selos));
  botao.addEventListener("click", () => abrirPainel(colecao, i));
  return botao;
}

// ---------- Painel de detalhes ----------
let painelItem = null;

function fecharPainel() {
  $("#painel").hidden = true;
  $("#painel-fundo").hidden = true;
  painelItem = null;
}
$("#painel-fechar").addEventListener("click", fecharPainel);
$("#painel-fundo").addEventListener("click", fecharPainel);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#painel").hidden) fecharPainel(); });

function campos(pares) {
  const validos = pares.filter(([, v]) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length));
  return validos.length ? el("dl", { class: "campos" }, ...validos.map(([k, v]) => el("div", {}, el("dt", { text: k }), el("dd", {}, v instanceof Node ? v : String(v))))) : null;
}
const bloco = (titulo, ...filhos) => (filhos.flat().some(Boolean) ? el("section", { class: "bloco" }, el("h3", { text: titulo }), ...filhos) : null);
const citacao = (texto, nota) => (texto ? el("blockquote", { class: "citacao" }, `“${texto}”`, nota && el("small", { text: nota })) : null);

function urlPrincipal(colecao, i) {
  if (colecao === "noticias") return i.data?.url;
  if (colecao === "eventos") return i.data?.registration_url ?? i.sources?.at(-1)?.url;
  return i.sources?.[0]?.url;
}

function abrirPainel(colecao, item) {
  painelItem = { colecao, item };
  const r = resumoLinha(colecao, item);
  $("#painel-colecao").textContent = NOMES[colecao];
  $("#painel-titulo").textContent = r.titulo ?? "(sem título)";
  const url = urlSegura(urlPrincipal(colecao, item));
  $("#painel-link").hidden = !url;
  if (url) $("#painel-link").href = url;
  const abas = [["resumo", "Resumo"], ["evidencias", "Evidências"], ["dados", "Todos os dados"], ["auditoria", "Auditoria"]];
  const escolher = (aba) => {
    segmentadoAbas(abas, aba, escolher);
    const corpo = $("#painel-corpo");
    corpo.scrollTop = 0;
    if (aba === "resumo") corpo.replaceChildren(...painelResumo(colecao, item).filter(Boolean));
    if (aba === "evidencias") corpo.replaceChildren(...painelEvidencias(colecao, item).filter(Boolean));
    if (aba === "dados") corpo.replaceChildren(visualizadorJSON(item, { nome: r.titulo ?? "item", abrirNivel: 1 }));
    if (aba === "auditoria") painelAuditoria(colecao, item, corpo);
  };
  escolher("resumo");
  $("#painel").hidden = false;
  $("#painel-fundo").hidden = false;
  $("#painel-fechar").focus();
}

function segmentadoAbas(abas, atual, escolher) {
  $("#painel-abas").replaceChildren(...abas.map(([valor, rotulo]) => {
    const b = el("button", { type: "button", role: "tab", "aria-selected": String(valor === atual), text: rotulo });
    b.addEventListener("click", () => escolher(valor));
    return b;
  }));
}

function painelResumo(colecao, i) {
  const d = i.data ?? {};
  if (colecao === "noticias") {
    const a = i.analise;
    return [
      imagem(d.imagem, "capa"),
      el("div", { class: "acoes" }, selo(i.status), d.abrangencia && el("span", { class: "selo contorno", text: ABRANGENCIA[d.abrangencia] }), d.idioma === "en" && el("span", { class: "selo contorno", text: "em inglês" })),
      a?.justificativa && el("p", { class: "chamada" }, el("strong", { text: "Por que (IA): " }), a.justificativa),
      a?.motivo_revisao && el("p", { class: "chamada aviso", text: `Revisar: ${a.motivo_revisao}` }),
      bloco("Resumo", el("p", { text: a?.resumo || d.resumo_feed })),
      campos([["Veículo", d.veiculo], ["Publicado", dataHora(d.publicado_em)], ["Tipo", a?.tipo], ["Temas", unicos(a?.temas).join(", ")], ["Locais citados", unicos(a?.territorios).join(", ")],
        ["Abrangência", ABRANGENCIA[d.abrangencia]], ["Pontuação no filtro", d.pontuacao_filtro], ["Termos do filtro", unicos(d.termos).join(", ")], ["Modelo", a?.modelo],
        ["Duração da análise", a?.duracao_s && duracao(a.duracao_s)], ["Primeira coleta", dataHora(i.first_seen_at)], ["Última verificação", dataHora(i.last_verified_at)]]),
      !a && el("p", { class: "chamada aviso", text: "Ainda não analisada pela IA (limite da execução ou IA desligada)." }),
    ];
  }
  if (colecao === "eventos") {
    const r = i.relevancia ?? {};
    return [
      imagem(d.image, "capa"),
      el("div", { class: "acoes" }, selo(i.status), i.abrangencia && el("span", { class: "selo contorno", text: ABRANGENCIA[i.abrangencia] }), r.e_tecnologia === false && selo("fora", "sem sinal de tecnologia")),
      r.justificativa && el("p", { class: "chamada" }, el("strong", { text: `Por que (${r.metodo ?? "?"}): ` }), r.justificativa),
      d.short_description_pt && bloco("Descrição", el("p", { text: d.short_description_pt })),
      campos([["Início", [dataBr(d.start_date), d.start_time].filter(Boolean).join(" · ")], ["Fim", [dataBr(d.end_date), d.end_time].filter(Boolean).join(" · ")],
        ["Local", [d.venue_name, d.city, d.state_abbreviation, d.country].filter(Boolean).join(", ")], ["Formato", d.format], ["Preço", d.pricing_status && `${d.pricing_status}${d.price_min ? ` · a partir de ${moeda(d.price_min)}` : ""}`],
        ["Organização", d.organizer_name], ["Prazo de submissão", dataBr(d.submission_deadline)], ["Chamada de trabalhos", d.cfp_url && link(d.cfp_url, "abrir")], ["Idiomas", d.idiomas],
        ["Inscrição", d.registration_url && link(d.registration_url, "abrir")], ["Primeira coleta", dataHora(i.first_seen_at)], ["Última verificação", dataHora(i.last_verified_at)]]),
    ];
  }
  const c = i.classificacao ?? {};
  return [
    el("div", { class: "acoes" }, selo(c.resultado), selo(i.status), c.metodo && el("span", { class: "selo contorno", text: c.metodo === "ia" ? "decidido pela IA" : "decidido por regras" })),
    (c.justificativa || c.termos?.length) && el("p", { class: "chamada" }, el("strong", { text: c.metodo === "ia" ? "Por que (IA): " : "Por que (regras): " }), c.justificativa ?? `termos encontrados: ${c.termos.join(", ")}`),
    c.revisar && el("p", { class: "chamada aviso", text: `Revisar: ${c.revisar}` }),
    c.resumo && bloco("Em linguagem simples", el("p", { text: c.resumo })),
    bloco("Objeto", el("p", { text: d.objeto })),
    campos([["Órgão", d.orgao], ["CNPJ do órgão", d.orgao_cnpj], ["Unidade", d.unidade], ["Município", `${d.municipio ?? ""}/${d.uf ?? ""}`], ["Modalidade", d.modalidade], ["Modo de disputa", d.modo_disputa],
      ["Valor estimado", moeda(d.valor_estimado)], ["Abertura das propostas", dataHora(d.abertura_propostas)], ["Encerramento", dataHora(d.encerramento_propostas)], ["Situação", d.situacao],
      ["Processo", d.processo], ["Registro de preços", d.srp === undefined ? null : d.srp ? "sim" : "não"], ["Nº de controle PNCP", d.numero_controle_pncp], ["Fonte", i.fonte], ["Tema", c.tema]]),
    i.anexos?.length && bloco(`Anexos do edital (${i.anexos.length})`, el("ul", {}, ...i.anexos.map((a) => el("li", {}, link(a.url, `${a.tipo ?? "arquivo"} · ${a.titulo ?? ""}`), a.publicado_em ? ` · ${dataBr(a.publicado_em)}` : "")))),
  ];
}

function painelEvidencias(colecao, i) {
  if (colecao === "noticias") {
    const a = i.analise ?? {};
    return [
      bloco("Trecho que comprova o assunto de tecnologia", citacao(a.evidencia_tecnologia, a.evidencia_tecnologia_origem ? `origem: ${a.evidencia_tecnologia_origem}` : a.evidencia_tecnologia_verificada ? "encontrado literalmente no texto" : null)),
      bloco(`Entidades citadas (${a.entidades?.length ?? 0})`, ...(a.entidades ?? []).map((e) => citacao(e.evidencia, `${e.nome} · ${e.tipo}`)), a.entidades_sem_evidencia ? el("p", { class: "ajuda", text: `${a.entidades_sem_evidencia} entidade(s) descartada(s) por não terem trecho literal no texto.` }) : null),
      bloco("Passou no filtro por", el("div", { class: "entidades" }, ...unicos(i.data?.termos).map((t) => el("span", { class: "selo contorno", text: t })))),
      !a.evidencia_tecnologia && !a.entidades?.length && el("div", { class: "vazio", text: "Sem evidências registradas." }),
    ];
  }
  if (colecao === "eventos") {
    return (i.sources ?? []).map((f) => bloco(`Fonte · ${f.metodo ?? ""}`,
      el("p", {}, link(f.url, f.pagina_titulo || f.url)),
      el("p", { class: "ajuda", text: `${f.source_type} · acessada em ${dataBr(f.accessed_at)} · ${f.discovered_by ?? ""}` }),
      Object.keys(f.facts ?? {}).length ? el("div", { class: "rolagem-x" }, el("table", { class: "tabela" },
        el("thead", {}, el("tr", {}, el("th", { text: "Campo" }), el("th", { text: "Evidência" }))),
        el("tbody", {}, ...Object.entries(f.facts).map(([campo, trecho]) => el("tr", {}, el("td", {}, el("code", { text: campo })), el("td", { text: trecho })))))) : null));
  }
  const c = i.classificacao ?? {};
  return [
    bloco("Trecho do objeto citado pela IA", citacao(c.evidencia, c.evidencia_verificada === undefined ? null : c.evidencia_verificada ? "encontrado literalmente no objeto" : "NÃO encontrado no objeto")),
    bloco("Termos encontrados pelas regras", el("div", { class: "entidades" }, ...(c.termos ?? []).map((t) => el("span", { class: "selo contorno", text: t })))),
    c.resultado_regra && el("p", { class: "ajuda", text: `As regras haviam classificado como “${c.resultado_regra}”.` }),
  ];
}

async function painelAuditoria(colecao, item, corpo) {
  corpo.replaceChildren(el("div", { class: "vazio", text: "Carregando…" }));
  try {
    const d = await api(`/api/itens/${colecao}/detalhes?item_id=${encodeURIComponent(item.item_id)}`);
    if (painelItem?.item !== item) return;
    corpo.replaceChildren(
      bloco(`Mudanças entre execuções (${d.historico.length})`, d.historico.length
        ? d.historico.map((h) => el("div", {}, el("p", { class: "ajuda", text: dataHora(h.em) }), ...Object.entries(h.mudancas).map(([campo, m]) =>
          el("div", { class: "mudanca" }, el("code", { text: campo }), el("div", {}, el("span", { class: "antes", text: JSON.stringify(m.antes) }), " → ", el("span", { class: "depois", text: JSON.stringify(m.depois) }))))))
        : el("p", { class: "ajuda", text: "Nenhuma mudança desde a primeira coleta." })),
      bloco(`Chamadas de IA (${d.chamadas_ia.length})`, d.chamadas_ia.length
        ? el("div", { class: "rolagem-x" }, el("table", { class: "tabela" },
          el("thead", {}, el("tr", {}, ...["Quando", "Tarefa", "Modelo", "Tentativa", "Tokens (entrada/saída)", "Tempo", "Resultado"].map((t) => el("th", { text: t })))),
          el("tbody", {}, ...d.chamadas_ia.map((c) => el("tr", {}, el("td", { text: dataHora(c.em) }), el("td", { text: c.task }), el("td", { text: c.model }), el("td", { text: c.tentativa ?? 1 }),
            el("td", { text: `${c.input_tokens ?? "?"} / ${c.output_tokens ?? "?"}` }), el("td", { text: duracao((c.latency_ms ?? 0) / 1000) }),
            el("td", {}, c.ok ? selo("concluida", "ok") : el("span", { class: "selo erro", title: c.erro ?? "", text: "falhou" })))))))
        : el("p", { class: "ajuda", text: "Nenhuma chamada de IA para este item." })),
      bloco(`Passadas geradas (${d.tarefas_geradas.length})`, d.tarefas_geradas.length
        ? el("ul", {}, ...d.tarefas_geradas.map((t) => el("li", {}, el("strong", { text: `${t.tipo} · ${t.alvo}` }), ` — ${t.motivo ?? ""} `, selo(t.status))))
        : el("p", { class: "ajuda", text: "Nenhuma." })),
    );
  } catch (erro) {
    corpo.replaceChildren(el("p", { class: "mensagem erro", text: erro.message }));
  }
}

async function abrirItemPorId(colecao, itemId) {
  try {
    const item = await api(`/api/itens/${colecao}/item?item_id=${encodeURIComponent(itemId)}`);
    abrirPainel(colecao, item);
  } catch (erro) {
    aviso(`Item não encontrado: ${erro.message}`, "erro");
  }
}

// ---------- Fontes e critérios ----------
let colecaoConfig = "noticias";
const EXPLICACAO = {
  noticias: [
    "Filtro por regras: título e resumo do RSS precisam conter um termo de temas.yaml ou dos termos extras (veículos só de tecnologia passam tudo).",
    "As notícias com mais termos, menção a territórios prioritários e abrangência mais local vão primeiro para a IA, até o limite da execução.",
    "A IA lê o texto, escreve a justificativa aplicando os critérios abaixo e decide relevante ou irrelevante (resumo sempre em português).",
    "Só vira “relevante” com um trecho de tecnologia literal no texto (citado pela IA ou, se ela não citar, a frase com o termo do filtro); senão vai para “revisar”.",
  ],
  licitacoes: [
    "Regras sobre o objeto: termos fortes de TI → tecnologia; termos fracos (sistema, plataforma, câmeras…) → ambígua; nenhum → fora.",
    "A IA analisa primeiro as ambíguas e depois confirma as de tecnologia (até o limite), aplicando os critérios e justificando.",
    "Para marcar como tecnologia a IA precisa citar um trecho literal do objeto; senão fica com a classificação das regras e vai para “revisar”.",
  ],
  eventos: [
    "Fontes já filtradas por tecnologia (Meetup, confs.tech) entram como tecnologia; nas demais, o JSON-LD é usado sem IA e a relevância vem dos termos.",
    "Plataformas de inscrição (Even3, Eventbrite, Sympla) via sitemap: só entram eventos futuros, com data real e um termo de tecnologia no nome ou na descrição.",
    "Sem JSON-LD, a IA decide se a página é de eventos de tecnologia pelos critérios abaixo e justifica; páginas fora do tema não geram itens.",
    "Cada campo extraído pela IA só é mantido com um trecho literal da página que o comprove.",
  ],
};
const AJUDA_FONTES = {
  noticias: "Feeds RSS/Atom. Ao adicionar, o feed é baixado e validado (o robots.txt é respeitado).",
  eventos: "Páginas visitadas em toda execução (Meetup, agendas de universidades e associações), conjuntos de dados abertos (confs.tech) e sitemaps de plataformas de inscrição (Even3, Eventbrite, Sympla).",
  licitacoes: "Municípios (código IBGE, conferido no IBGE) ou UFs inteiras consultadas no PNCP. Cada fonte ativa custa páginas de consulta.",
};
const ORDEM_ABRANGENCIA = ["local", "parana", "brasil", "online", "mundo"];

function carregarConfiguracao() {
  segmentado($("#cfg-colecoes"), [["noticias", "Notícias"], ["eventos", "Eventos"], ["licitacoes", "Licitações"]], colecaoConfig, (c) => { colecaoConfig = c; carregarConfiguracao(); });
  $("#fontes-ajuda").textContent = AJUDA_FONTES[colecaoConfig];
  $("#fonte-mensagem").textContent = "";
  $("#criterio-mensagem").textContent = "";
  formularioFonte(colecaoConfig);
  carregarFontes();
  carregarCriterios();
}

function seletorAbrangencia() {
  return el("label", { class: "campo" }, "Abrangência", el("select", { name: "abrangencia" }, ...ORDEM_ABRANGENCIA.map((a) => el("option", { value: a, text: ABRANGENCIA[a] }))));
}

function formularioFonte(colecao) {
  const campos = colecao === "licitacoes"
    ? [el("label", { class: "campo" }, "Tipo", el("select", { name: "tipo" }, el("option", { value: "municipio", text: "Município (código IBGE)" }), el("option", { value: "uf", text: "UF inteira" }))),
      el("label", { class: "campo" }, "Código IBGE ou sigla da UF", el("input", { name: "codigo", required: true, placeholder: "ex.: 4109401 ou SC" }))]
    : [el("label", { class: "campo" }, colecao === "noticias" ? "URL do feed RSS/Atom" : "URL da página", el("input", { name: "url", type: "url", required: true, placeholder: "https://…" })), seletorAbrangencia()];
  $("#fonte-form").replaceChildren(
    ...campos,
    el("label", { class: "campo" }, "Nome (opcional)", el("input", { name: "nome", placeholder: "detectado automaticamente" })),
    colecao === "noticias" ? el("label", { class: "campo" }, "Idioma", el("select", { name: "idioma" }, el("option", { value: "pt", text: "Português" }), el("option", { value: "en", text: "Inglês" }))) : null,
    colecao === "noticias" ? el("label", { class: "interruptor" }, el("input", { type: "checkbox", name: "filtrar_por_termos", checked: true }), el("span"), "Filtrar por termos (desligue para veículos só de tecnologia)") : null,
    el("div", { class: "acoes" }, el("button", { type: "submit", class: "botao primario", text: "Validar e adicionar" })),
  );
}

$("#fonte-form").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const form = evento.target;
  const corpo = {};
  for (const campo of form.elements) if (campo.name) corpo[campo.name] = campo.type === "checkbox" ? campo.checked : campo.value;
  const botao = form.querySelector("button[type=submit]");
  botao.disabled = true;
  $("#fonte-mensagem").className = "mensagem";
  $("#fonte-mensagem").textContent = "Validando…";
  try {
    const fonte = await api(`/api/fontes/${colecaoConfig}`, { method: "POST", body: JSON.stringify(corpo) });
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

function itemFonte(f) {
  const interruptor = el("input", { type: "checkbox", checked: f.ativo, "aria-label": `Ativar ${f.nome}` });
  interruptor.addEventListener("change", async () => {
    try {
      await api(`/api/fontes/${colecaoConfig}/${encodeURIComponent(f.id)}`, { method: "PATCH", body: JSON.stringify({ ativo: interruptor.checked }) });
      carregarFontes();
      carregarStatus();
    } catch (erro) {
      aviso(erro.message, "erro");
      interruptor.checked = !interruptor.checked;
    }
  });
  const remover = f.origem === "adicionada" ? el("button", { type: "button", class: "botao perigo pequeno", text: "Remover" }) : null;
  remover?.addEventListener("click", async () => {
    if (!confirm(`Remover a fonte "${f.nome}"?`)) return;
    await api(`/api/fontes/${colecaoConfig}/${encodeURIComponent(f.id)}`, { method: "DELETE" });
    carregarFontes();
    carregarStatus();
  });
  return el("div", { class: `fonte-item${f.ativo ? "" : " inativa"}` },
    el("label", { class: "interruptor" }, interruptor, el("span")),
    el("div", { class: "fonte-nome", text: f.nome }),
    el("div", { class: "acoes" }, el("span", { class: "selo contorno", text: f.origem === "padrao" ? "padrão" : "adicionada" }), remover),
    el("div", { class: "metas" },
      f.url ? link(f.url, new URL(f.url).hostname.replace(/^www\./, "")) : el("span", { text: `${f.tipo === "uf" ? "UF" : "IBGE"} ${f.codigo}` }),
      f.tipo === "confs-tech" && el("span", { text: `dados abertos · ${f.temas?.length ?? 0} temas${f.paises?.length ? ` · ${f.paises.join(", ")}${f.incluir_online ? " + online" : ""}` : " · todos os países"}` }),
      f.tipo === "sitemap" && el("span", { text: `sitemap · até ${f.max_por_execucao ?? 20} páginas por execução · revisita em ${f.revisitar_dias ?? 14} dias` }),
      f.tema_garantido && el("span", { text: "já filtrada por tecnologia" }),
      f.idioma === "en" && el("span", { text: "em inglês" }),
      f.filtrar_por_termos === false && el("span", { text: "sem filtro por termos" }),
      f.descricao && el("span", { text: f.descricao }), f.validacao && el("span", { text: f.validacao })));
}

async function carregarFontes() {
  const fontes = await api(`/api/fontes/${colecaoConfig}`);
  $("#fontes-contagem").textContent = `${fontes.filter((f) => f.ativo).length} de ${fontes.length} ativas`;
  if (colecaoConfig === "licitacoes") {
    $("#fontes-lista").replaceChildren(...fontes.map(itemFonte));
    return;
  }
  const grupos = ORDEM_ABRANGENCIA.map((a) => [a, fontes.filter((f) => (f.abrangencia ?? "local") === a)]).filter(([, l]) => l.length);
  $("#fontes-lista").replaceChildren(...grupos.map(([a, lista]) => el("div", { class: "grupo-fontes" }, el("h3", { text: `${ABRANGENCIA[a]} · ${lista.length}` }), el("div", { class: "fontes" }, ...lista.map(itemFonte)))));
}

async function carregarCriterios() {
  const { atuais } = await api(`/api/criterios/${colecaoConfig}`);
  const form = $("#criterio-form");
  for (const campo of ["relevante_se", "nao_relevante_se", "termos_extras"]) form.elements[campo].value = (atuais[campo] ?? []).join("\n");
  form.elements.observacoes.value = atuais.observacoes ?? "";
  $("#criterio-versao").textContent = `versão ${atuais.versao} · ${atuais.personalizado ? "personalizado" : "padrão"}`;
  $("#criterio-explicacao").replaceChildren(
    el("p", { class: "ajuda", text: "Como o status é decidido:" }),
    el("ol", {}, ...EXPLICACAO[colecaoConfig].map((t) => el("li", { text: t }))),
    el("p", { class: "ajuda", text: "Cada análise guarda a versão dos critérios usada; para aplicar novos critérios a itens antigos, execute com “Reanalisar”." }),
  );
}

$("#criterio-form").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const form = evento.target;
  const linhas = (nome) => form.elements[nome].value.split("\n").map((l) => l.trim()).filter(Boolean);
  try {
    const salvo = await api(`/api/criterios/${colecaoConfig}`, { method: "PUT", body: JSON.stringify({
      relevante_se: linhas("relevante_se"), nao_relevante_se: linhas("nao_relevante_se"), termos_extras: linhas("termos_extras"), observacoes: form.elements.observacoes.value,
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
  if (!confirm("Descartar os critérios personalizados e voltar ao padrão (exemplos/criterios.yaml)?")) return;
  await api(`/api/criterios/${colecaoConfig}`, { method: "DELETE" });
  $("#criterio-mensagem").className = "mensagem ok";
  $("#criterio-mensagem").textContent = "Critérios padrão restaurados.";
  carregarCriterios();
});

// ---------- Modelos ----------
let modelosTimer = null;
$("#redetectar").addEventListener("click", () => carregarModelos(true));

async function definirPadrao(tag, botao) {
  botao.disabled = true;
  try {
    await api("/api/modelos/padrao", { method: "PUT", body: JSON.stringify({ tag }) });
    aviso(`Modelo padrão: ${tag}`);
    carregarModelos();
    carregarStatus();
  } catch (erro) {
    aviso(erro.message, "erro");
    botao.disabled = false;
  }
}

function medidor(c, hw) {
  const memoria = hw.vram_gb || hw.ram_gb * 0.7;
  const pct = Math.min(100, (100 * c.necessidade_gb) / Math.max(memoria, 1));
  const classe = c.encaixe === "gpu" ? "" : c.encaixe === "nao" ? " nao" : " parcial";
  return el("div", { class: `medidor${classe}` },
    el("div", { class: "barra" }, el("div", { style: `width:${pct}%` })),
    el("span", { text: `precisa de ~${c.necessidade_gb} GB · ${hw.vram_gb ? `${hw.vram_gb} GB de VRAM` : `${hw.ram_gb} GB de RAM (sem GPU)`}` }));
}

async function carregarModelos(redetectar = false) {
  const m = await api(`/api/modelos${redetectar ? "?redetectar=true" : ""}`);
  const hw = m.hardware;
  const caixa = (rotulo, valor) => el("div", {}, el("span", { text: rotulo }), el("strong", { text: valor }));
  $("#hardware").replaceChildren(el("div", { class: "hardware" },
    caixa("Sistema", hw.sistema), caixa("Núcleos", hw.nucleos), caixa("RAM", `${hw.ram_gb} GB`),
    caixa("GPU", hw.gpus.length ? hw.gpus.map((g) => `${g.nome} (${g.vram_gb} GB)`).join(" · ") : "nenhuma dedicada"),
    caixa("VRAM utilizável", hw.memoria_unificada ? `${hw.vram_gb} GB (unificada)` : hw.vram_gb ? `${hw.vram_gb} GB` : "0 · IA na CPU")),
    el("p", { class: "ajuda", text: `CPU: ${hw.cpu}. Detecção: ${hw.gpus.map((g) => g.metodo).join(", ") || "nvidia-smi, registro do Windows e sysfs (Linux)"}.` }));
  const rec = m.catalogo.find((c) => c.recomendado);
  const motivo = hw.vram_gb
    ? `É o de melhor qualidade que cabe inteiro na GPU de ${hw.vram_gb} GB.`
    : hw.ram_gb >= 24
      ? "Sem GPU: em CPU o gpt-oss (MoE, 3,6B ativos) mediu a mesma velocidade do qwen3.5:4b (~1,5–2,5 min por notícia) com mais qualidade. Para acelerar de verdade, só uma GPU."
      : "Sem GPU dedicada e com pouca RAM: um modelo pequeno é o que cabe.";
  $("#recomendacao").replaceChildren(
    el("p", { class: "recomendado-nome" }, rec?.nome ?? m.recomendado, " ", el("code", { text: m.recomendado })),
    el("p", { class: "ajuda", text: motivo }),
    el("p", {}, "Padrão atual: ", el("strong", { text: m.padrao }), m.padrao === m.recomendado ? " ✓" : ""),
    el("p", { class: "ajuda", text: "24 GB de VRAM → Qwen3.8 27B · 16 GB → gpt-oss 20B · 8 GB → Qwen3.5 9B · 6 GB → Qwen3.5 4B · só CPU com ≥ 24 GB de RAM → gpt-oss 20B." }));

  $("#catalogo").replaceChildren(...m.catalogo.map((c) => {
    const d = m.downloads[c.tag];
    const baixando = d && !d.fim;
    const baixar = !c.instalado && !baixando ? el("button", { type: "button", class: "botao secundario pequeno", text: `Baixar · ${c.tamanho_gb} GB` }) : null;
    baixar?.addEventListener("click", async () => {
      if (c.encaixe === "nao" && !confirm(`${c.tag} provavelmente não cabe nesta máquina. Baixar mesmo assim?`)) return;
      await api("/api/modelos/baixar", { method: "POST", body: JSON.stringify({ tag: c.tag }) });
      carregarModelos();
    });
    const padrao = c.instalado && c.tag !== m.padrao ? el("button", { type: "button", class: "botao primario pequeno", text: "Usar como padrão" }) : null;
    padrao?.addEventListener("click", () => definirPadrao(c.tag, padrao));
    const pct = d?.total ? Math.round((100 * d.completo) / d.total) : 0;
    return el("article", { class: `cartao modelo${c.encaixe === "nao" ? " nao-cabe" : ""}` },
      el("div", { class: "cartao-topo" }, el("div", {}, el("h3", { text: c.nome }), el("code", { text: c.tag })),
        el("div", { class: "acoes" }, c.recomendado && selo("concluida", "recomendado"), c.tag === m.padrao && selo("aberta", "padrão"), c.instalado ? selo("relevante", "instalado") : selo("candidata", "não instalado"))),
      el("div", { class: "metas" }, el("span", { text: c.parametros }), el("span", { text: `${c.tamanho_gb} GB em disco` }), c.quantizacao && el("span", { text: c.quantizacao })),
      medidor(c, hw),
      el("p", { class: "ajuda" }, el("strong", { text: `${c.rotulo}: ` }), c.velocidade),
      el("p", { class: "ajuda", text: c.nota }),
      d && el("div", { class: "medidor" }, el("div", { class: "barra" }, el("div", { style: `width:${d.status === "concluído" ? 100 : pct}%` })),
        el("span", { class: d.status === "erro" ? "mensagem erro" : "", text: d.status === "erro" ? `Erro: ${d.erro}` : `${d.status}${d.total ? ` · ${pct}%` : ""}` })),
      el("div", { class: "acoes" }, baixar, padrao));
  }));
  $("#outros-modelos").replaceChildren(...(m.outros_instalados.length ? m.outros_instalados.map((o) => {
    const padrao = o.tag !== m.padrao ? el("button", { type: "button", class: "botao secundario pequeno", text: "Usar como padrão" }) : null;
    padrao?.addEventListener("click", () => definirPadrao(o.tag, padrao));
    return el("div", { class: "fonte-item" }, el("span"), el("div", { class: "fonte-nome", text: o.tag }), el("div", { class: "acoes" }, o.tag === m.padrao && selo("aberta", "padrão"), padrao),
      el("div", { class: "metas" }, el("span", { text: `${o.tamanho_gb} GB` }), o.parametros && el("span", { text: o.parametros }), o.quantizacao && el("span", { text: o.quantizacao })));
  }) : [el("p", { class: "ajuda", text: "Nenhum fora do catálogo." })]));
  clearTimeout(modelosTimer);
  if (Object.values(m.downloads).some((x) => !x.fim) && !$("#pagina-modelos").hidden) modelosTimer = setTimeout(carregarModelos, 2000);
}

// ---------- Novas passadas ----------
let filtroTarefas = "pendente";

async function alterarTarefa(chave, acao, botao) {
  botao.disabled = true;
  try {
    await api(`/api/tarefas/${encodeURIComponent(chave)}/${acao}`, { method: "POST" });
    aviso(acao === "descartar" ? "Removida da fila." : "Restaurada.");
    await carregarTarefas();
    carregarStatus();
  } catch (erro) {
    aviso(erro.message, "erro");
    botao.disabled = false;
  }
}

async function carregarTarefas() {
  const todas = await api("/api/tarefas");
  const n = (s) => todas.filter((t) => t.status === s).length;
  segmentado($("#filtro-tarefas"), [["pendente", "Na fila", n("pendente")], ["descartada", "Removidas", n("descartada")], ["", "Todas", todas.length]], filtroTarefas, (v) => { filtroTarefas = v; carregarTarefas(); });
  const tarefas = todas.filter((t) => !filtroTarefas || t.status === filtroTarefas);
  $("#contagem-tarefas").textContent = `${tarefas.length} tarefa(s)`;
  $("#tarefas").replaceChildren(...(tarefas.length ? tarefas.map((t) => {
    const acao = t.status === "pendente" ? ["descartar", "Remover da fila"] : t.status === "descartada" ? ["restaurar", "Restaurar"] : null;
    const botao = acao ? el("button", { type: "button", class: "botao secundario pequeno", text: acao[1] }) : null;
    botao?.addEventListener("click", () => alterarTarefa(t.chave, acao[0], botao));
    const item = t.origem_item;
    const ver = item ? el("button", { type: "button", class: "botao fantasma pequeno", text: "Ver item de origem" }) : null;
    ver?.addEventListener("click", () => abrirItemPorId(item.colecao, item.item_id));
    const titulo = item?.titulo ?? t.origem_titulo ?? t.origem;
    const url = item?.url ?? t.origem_url ?? (urlSegura(t.origem) ? t.origem : null);
    let origem;
    if (item) {
      origem = el("button", { type: "button", class: "link-item", title: "Abrir o item que gerou esta passada", text: titulo });
      origem.addEventListener("click", () => abrirItemPorId(item.colecao, item.item_id));
    } else {
      origem = url ? link(url, titulo) : titulo;
    }
    const externo = item && url ? el("a", { href: urlSegura(url), target: "_blank", rel: "noopener noreferrer", title: "Abrir a página original", class: "botao fantasma pequeno" }, icone("externo")) : null;
    return el("div", { class: "linha-item", style: "cursor:default" },
      el("span", { class: "sem-imagem" }, icone("tarefas")),
      el("div", {},
        el("div", { class: "linha-titulo" }, el("code", { text: t.tipo }), " ", t.alvo),
        el("div", { class: "linha-porque" }, el("strong", { text: "Por quê: " }), t.motivo ?? "—"),
        t.evidencia && el("blockquote", { class: "citacao", style: "margin-top:.35rem" }, `“${t.evidencia}”`),
        el("div", { class: "linha-meta" },
          el("span", {}, "Origem: ", el("span", { class: "selo contorno", text: NOMES[item?.colecao ?? t.origem_colecao] ?? t.origem_colecao ?? "página" }), " ", origem, externo),
          el("span", { text: GERADORES[t.gerador] ?? t.gerador }), el("span", { text: `destino: ${NOMES[t.colecao] ?? t.colecao ?? "?"}` }),
          el("span", { text: `geração ${t.geracao}` }), el("span", { text: dataHora(t.criada_em) }), t.agenda && el("span", { text: `agenda ${t.agenda.join(", ")}` }))),
      el("div", { class: "linha-selos" }, selo(t.status), ver, botao));
  }) : [el("div", { class: "vazio" }, el("strong", { text: "Nenhuma tarefa aqui" }), "As passadas aparecem quando regras ou a IA sugerem novas coletas.")]));
}

// ---------- Histórico ----------
async function carregarHistorico() {
  const execucoes = await api("/api/execucoes");
  $("#historico").replaceChildren(...(execucoes.length ? execucoes.map((e) => {
    const ativa = ["rodando", "na_fila"].includes(e.status);
    const ver = el("button", { type: "button", class: "botao secundario pequeno", text: ativa ? "Acompanhar" : "Ver log" });
    ver.addEventListener("click", () => { mostrarPagina("executar"); acompanhar(e.id); setTimeout(() => $("#execucao").scrollIntoView({ behavior: "smooth" }), 50); });
    const cancelar = ativa ? el("button", { type: "button", class: "botao perigo pequeno", text: e.status === "na_fila" ? "Remover da fila" : "Cancelar" }) : null;
    cancelar?.addEventListener("click", async () => { cancelar.disabled = true; await api(`/api/execucoes/${e.id}/cancelar`, { method: "POST" }); setTimeout(carregarHistorico, 800); });
    const tempo = e.inicio && e.fim ? duracao((new Date(e.fim) - new Date(e.inicio)) / 1000) : null;
    const p = e.progresso ?? {};
    return el("div", { class: "historico-linha" },
      el("div", { class: "quando" }, dataHora(e.criada_em), tempo && el("div", { text: `duração ${tempo}` })),
      el("div", {},
        el("div", {}, el("strong", { text: NOMES[e.coleta] ?? e.coleta }), " ", selo(e.status), " ", el("code", { class: "mono", text: e.id })),
        el("div", { class: "metas" }, ...Object.entries(e.resumo).map(([k, v]) => el("span", { text: `${v} ${ROTULOS[k] ?? k}` })),
          ativa && p.etapa && el("span", { class: "eta", text: `${p.etapa} ${p.atual ?? 0}/${p.total ?? "?"}${p.eta_s !== undefined ? ` · ~${duracao(p.eta_s)}` : ""}` }))),
      el("div", { class: "acoes" }, ver, cancelar));
  }) : [el("div", { class: "vazio" }, el("strong", { text: "Nenhuma execução ainda" }), "Comece pela página Executar.")]));
}

// ---------- Início ----------
await carregarStatus();
setInterval(carregarStatus, 15000);
mostrarPagina(location.hash.slice(1));
retomarExecucao();
