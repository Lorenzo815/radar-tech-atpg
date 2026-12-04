// Visualizador de JSON: árvore com renderização preguiçosa (só monta o que está aberto), linhas de
// aninhamento, cores por tipo, busca que abre os ramos com resultados, listas de objetos como tabela,
// visão de JSON bruto e navegação por teclado (padrão TreeView do GitHub Primer).
// Todo conteúdo entra como texto (textContent), nunca como HTML.

const LIMITE_FILHOS = 100;
const LIMITE_TEXTO = 220;
const DATA_ISO = /^\d{4}-\d{2}-\d{2}([T ][\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/;

function tipo(valor) {
  if (valor === null || valor === undefined) return "nulo";
  if (Array.isArray(valor)) return "lista";
  return typeof valor === "object" ? "objeto" : typeof valor;
}

const expansivel = (valor) => ["lista", "objeto"].includes(tipo(valor)) && Object.keys(valor).length > 0;

function criar(tag, classe, texto) {
  const no = document.createElement(tag);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
}

function normalizar(texto) {
  return String(texto).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Texto com o termo da busca destacado em <mark>, montado com nós de texto (seguro).
function destacar(texto, termo) {
  const frag = document.createDocumentFragment();
  if (!termo) {
    frag.append(texto);
    return frag;
  }
  const base = normalizar(texto);
  let pos = 0;
  for (let i = base.indexOf(termo); i !== -1; i = base.indexOf(termo, pos)) {
    frag.append(texto.slice(pos, i));
    frag.append(criar("mark", "", texto.slice(i, i + termo.length)));
    pos = i + termo.length;
  }
  frag.append(texto.slice(pos));
  return frag;
}

function urlSegura(texto) {
  try {
    const u = new URL(texto);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

function resumo(valor) {
  if (Array.isArray(valor)) {
    if (!valor.length) return "[ ]";
    const tipos = [...new Set(valor.map(tipo))];
    return `[ ${valor.length} ${valor.length === 1 ? "item" : "itens"}${tipos.length === 1 ? ` · ${tipos[0]}` : ""} ]`;
  }
  const chaves = Object.keys(valor);
  if (!chaves.length) return "{ }";
  const amostra = chaves.slice(0, 4).join(", ");
  return `{ ${amostra}${chaves.length > 4 ? `, … +${chaves.length - 4}` : ""} }`;
}

// Lista de objetos parecidos → tabela (colunas = chaves mais frequentes, só valores simples).
function colunasTabela(lista) {
  if (!Array.isArray(lista) || lista.length < 2 || !lista.every((v) => tipo(v) === "objeto")) return null;
  const freq = new Map();
  lista.forEach((obj) => Object.keys(obj).forEach((k) => freq.set(k, (freq.get(k) ?? 0) + 1)));
  const colunas = [...freq.entries()].filter(([, n]) => n >= lista.length / 2).map(([k]) => k);
  return colunas.length >= 2 && colunas.length <= 10 ? colunas : null;
}

function textoCurto(valor) {
  if (valor === null || valor === undefined) return "—";
  if (typeof valor === "object") return Array.isArray(valor) ? `[${valor.length}]` : "{…}";
  return String(valor);
}

export function visualizadorJSON(dados, { nome = "item", abrirNivel = 1 } = {}) {
  const abertos = new Set();
  const tabelas = new Set();
  const limites = new Map();
  let termo = "";
  let modo = "arvore";

  (function abrir(valor, caminho, nivel) {
    if (nivel >= abrirNivel || !expansivel(valor)) return;
    abertos.add(caminho);
    Object.entries(valor).forEach(([k, v]) => abrir(v, `${caminho}/${k}`, nivel + 1));
  })(dados, "$", 0);

  const raiz = criar("div", "jv");
  const barra = criar("div", "jv-barra");
  const busca = criar("input");
  busca.type = "search";
  busca.placeholder = "Buscar chave ou valor…";
  busca.setAttribute("aria-label", "Buscar nos dados");
  const contagem = criar("span", "jv-contagem");
  const botao = (texto, acao) => {
    const b = criar("button", "botao fantasma pequeno", texto);
    b.type = "button";
    b.addEventListener("click", acao);
    return b;
  };
  const alternarModo = botao("JSON bruto", () => {
    modo = modo === "arvore" ? "bruto" : "arvore";
    alternarModo.textContent = modo === "arvore" ? "JSON bruto" : "Árvore";
    desenhar();
  });
  const copiar = botao("Copiar", async () => {
    await navigator.clipboard.writeText(JSON.stringify(dados, null, 2));
    copiar.textContent = "Copiado ✓";
    setTimeout(() => { copiar.textContent = "Copiar"; }, 1500);
  });
  barra.append(
    busca, contagem,
    botao("Expandir tudo", () => { percorrer(dados, "$", (v, c) => expansivel(v) && abertos.add(c)); desenhar(); }),
    botao("Recolher", () => { abertos.clear(); abertos.add("$"); desenhar(); }),
    alternarModo, copiar,
  );
  const corpo = criar("div", "jv-corpo");
  raiz.append(barra, corpo);

  function percorrer(valor, caminho, visitar, limite = { n: 0 }) {
    if (limite.n++ > 20000) return;
    visitar(valor, caminho);
    if (expansivel(valor)) Object.entries(valor).forEach(([k, v]) => percorrer(v, `${caminho}/${k}`, visitar, limite));
  }

  busca.addEventListener("input", () => {
    termo = normalizar(busca.value.trim());
    if (!termo) {
      contagem.textContent = "";
      desenhar();
      return;
    }
    let achados = 0;
    percorrer(dados, "$", (valor, caminho) => {
      const chave = caminho.slice(caminho.lastIndexOf("/") + 1);
      const casa = normalizar(chave).includes(termo) || (!expansivel(valor) && normalizar(textoCurto(valor)).includes(termo));
      if (!casa) return;
      achados += 1;
      const partes = caminho.split("/");
      for (let i = 1; i < partes.length; i += 1) abertos.add(partes.slice(0, i).join("/"));
    });
    contagem.textContent = achados ? `${achados} resultado(s)` : "nada encontrado";
    desenhar();
  });

  function valorFolha(valor) {
    const t = tipo(valor);
    if (t === "nulo") return criar("span", "jv-nulo", "null");
    if (t === "boolean") return criar("span", "jv-booleano", valor ? "true" : "false");
    if (t === "number") return criar("span", "jv-numero", valor.toLocaleString("pt-BR"));
    const texto = String(valor);
    const href = urlSegura(texto);
    if (href) {
      const a = criar("a", "jv-valor");
      a.href = href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.append(destacar(texto, termo));
      return a;
    }
    const span = criar("span", "jv-valor jv-string");
    const curto = texto.length > LIMITE_TEXTO && !termo;
    span.append(destacar(curto ? `"${texto.slice(0, LIMITE_TEXTO)}…"` : `"${texto}"`, termo));
    if (curto) {
      const mais = criar("button", "jv-mais", `mais ${texto.length - LIMITE_TEXTO} caracteres`);
      mais.type = "button";
      mais.addEventListener("click", () => { span.replaceChildren(`"${texto}"`); });
      span.append(" ", mais);
    }
    if (DATA_ISO.test(texto)) {
      const data = new Date(texto.length === 10 ? `${texto}T12:00:00` : texto);
      if (!Number.isNaN(data.getTime())) span.append(criar("span", "jv-data", data.toLocaleString("pt-BR", texto.length === 10 ? { dateStyle: "medium" } : { dateStyle: "medium", timeStyle: "short" })));
    }
    return span;
  }

  function tabela(lista, colunas) {
    const caixa = criar("div", "jv-tabela");
    const t = criar("table");
    const cab = criar("tr");
    cab.append(criar("th", "", "#"), ...colunas.map((c) => criar("th", "", c)));
    t.append(criar("thead"));
    t.tHead.append(cab);
    const corpoT = criar("tbody");
    lista.slice(0, 500).forEach((obj, i) => {
      const tr = criar("tr");
      tr.append(criar("td", "jv-indice", String(i)));
      colunas.forEach((c) => {
        const td = criar("td");
        const texto = textoCurto(obj[c]);
        td.title = texto;
        const href = typeof obj[c] === "string" ? urlSegura(obj[c]) : null;
        if (href) {
          const a = criar("a", "", texto);
          a.href = href;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          td.append(a);
        } else {
          td.append(destacar(texto, termo));
        }
        tr.append(td);
      });
      corpoT.append(tr);
    });
    t.append(corpoT);
    caixa.append(t);
    return caixa;
  }

  function no(chave, valor, caminho, nivel, ehIndice) {
    const li = criar("li");
    li.setAttribute("role", "treeitem");
    const linha = criar("div", "jv-linha");
    linha.tabIndex = -1;
    linha.dataset.caminho = caminho;
    const pode = expansivel(valor);
    const aberto = pode && abertos.has(caminho);
    const seta = criar("button", `jv-seta${pode ? "" : " vazia"}`, "›");
    seta.type = "button";
    seta.tabIndex = -1;
    if (pode) {
      seta.setAttribute("aria-expanded", String(aberto));
      seta.setAttribute("aria-label", aberto ? "Recolher" : "Expandir");
      li.setAttribute("aria-expanded", String(aberto));
    }
    linha.append(seta);
    if (chave !== null) {
      const rotulo = criar("span", ehIndice ? "jv-indice" : "jv-chave");
      rotulo.append(destacar(String(chave), termo));
      linha.append(rotulo, criar("span", "jv-indice", ":"));
    }
    if (pode) {
      linha.append(criar("span", "jv-resumo", resumo(valor)));
      const colunas = colunasTabela(valor);
      if (colunas && aberto) {
        const comoTabela = tabelas.has(caminho);
        const alterna = criar("button", "jv-mais", comoTabela ? "ver como árvore" : "ver como tabela");
        alterna.type = "button";
        alterna.addEventListener("click", (e) => {
          e.stopPropagation();
          if (comoTabela) tabelas.delete(caminho); else tabelas.add(caminho);
          li.replaceWith(no(chave, valor, caminho, nivel, ehIndice));
        });
        linha.append(alterna);
      }
    } else {
      linha.append(valorFolha(valor));
    }
    const alternar = () => {
      if (!pode) return;
      if (abertos.has(caminho)) abertos.delete(caminho); else abertos.add(caminho);
      const novo = no(chave, valor, caminho, nivel, ehIndice);
      li.replaceWith(novo);
      novo.querySelector(".jv-linha").focus();
    };
    seta.addEventListener("click", alternar);
    linha.addEventListener("click", (e) => { if (e.target === linha || e.target.classList.contains("jv-resumo") || e.target.classList.contains("jv-chave")) alternar(); });
    linha.addEventListener("keydown", (e) => {
      const visiveis = [...raiz.querySelectorAll(".jv-linha")];
      const i = visiveis.indexOf(linha);
      if (e.key === "ArrowDown") { e.preventDefault(); visiveis[i + 1]?.focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); visiveis[i - 1]?.focus(); }
      else if (e.key === "ArrowRight" && pode && !aberto) { e.preventDefault(); alternar(); }
      else if (e.key === "ArrowLeft" && pode && aberto) { e.preventDefault(); alternar(); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); alternar(); }
    });
    li.append(linha);

    if (aberto) {
      const colunas = colunasTabela(valor);
      if (colunas && tabelas.has(caminho)) {
        li.append(tabela(valor, colunas));
      } else {
        const ul = criar("ul");
        ul.setAttribute("role", "group");
        const entradas = Object.entries(valor);
        const limite = limites.get(caminho) ?? LIMITE_FILHOS;
        entradas.slice(0, limite).forEach(([k, v]) => ul.append(no(k, v, `${caminho}/${k}`, nivel + 1, Array.isArray(valor))));
        if (entradas.length > limite) {
          const li2 = criar("li");
          const mais = criar("button", "jv-mais", `mostrar mais ${Math.min(LIMITE_FILHOS, entradas.length - limite)} de ${entradas.length - limite} restantes`);
          mais.type = "button";
          mais.addEventListener("click", () => {
            limites.set(caminho, limite + LIMITE_FILHOS);
            li.replaceWith(no(chave, valor, caminho, nivel, ehIndice));
          });
          li2.append(mais);
          ul.append(li2);
        }
        li.append(ul);
      }
    }
    return li;
  }

  function bruto() {
    const pre = criar("pre", "jv-bruto");
    const texto = JSON.stringify(dados, null, 2) ?? "null";
    const padrao = /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;
    let pos = 0;
    for (const m of texto.matchAll(padrao)) {
      pre.append(texto.slice(pos, m.index));
      const token = m[0];
      const classe = /^"/.test(token) ? (/:$/.test(token) ? "k" : "jv-string") : /true|false/.test(token) ? "jv-booleano" : token === "null" ? "jv-nulo" : "jv-numero";
      pre.append(criar("span", classe, token));
      pos = m.index + token.length;
    }
    pre.append(texto.slice(pos));
    return pre;
  }

  function desenhar() {
    if (modo === "bruto") {
      corpo.replaceChildren(bruto());
      return;
    }
    const ul = criar("ul");
    ul.setAttribute("role", "tree");
    ul.setAttribute("aria-label", `Dados de ${nome}`);
    ul.append(no(null, dados, "$", 0, false));
    corpo.replaceChildren(ul);
    const primeira = corpo.querySelector(".jv-linha");
    if (primeira) primeira.tabIndex = 0;
  }

  desenhar();
  return raiz;
}
