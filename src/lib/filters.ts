// Agenda filters shared by the server (initial render) and the client (interactive agenda).
// Filters are serialized to short Portuguese query params so links can be shared.
import { formatMonth, monthKey } from "./format";
import { audienceLabel, categoryLabel, formatLabel, languageLabel, organizerTypeLabel, priceLabel, regionLabel } from "./labels";
import type { EventSummary } from "./types";

export type DatePreset = "" | "hoje" | "semana" | "fimdesemana" | "30dias" | "andamento";
export type SortOrder = "data" | "prazo";
export type ViewMode = "cards" | "lista";

export interface Filters {
  q: string;
  quando: DatePreset;
  mes: string;
  regiao: string;
  uf: string;
  tema: string;
  tipo: string;
  publico: string;
  organizador: string;
  idioma: string;
  formato: string;
  preco: string;
  local: "" | "campos-gerais" | "parana";
  prazo: boolean;
  ordem: SortOrder;
  vista: ViewMode;
}

export const EMPTY_FILTERS: Filters = {
  q: "",
  quando: "",
  mes: "",
  regiao: "",
  uf: "",
  tema: "",
  tipo: "",
  publico: "",
  organizador: "",
  idioma: "",
  formato: "",
  preco: "",
  local: "",
  prazo: false,
  ordem: "data",
  vista: "cards",
};

export const UNKNOWN_PRICE = "nao-informado";

const PRICE_PARAM: Record<string, string> = { gratuito: "free", pago: "paid", misto: "mixed" };
const PRICE_SLUG: Record<string, string> = { free: "gratuito", paid: "pago", mixed: "misto" };
export const priceToParam = (value: string | null) => (value ? (PRICE_SLUG[value] ?? value) : UNKNOWN_PRICE);

export const DATE_PRESETS: { value: Exclude<DatePreset, "">; label: string }[] = [
  { value: "hoje", label: "Hoje" },
  { value: "semana", label: "Próximos 7 dias" },
  { value: "fimdesemana", label: "Fim de semana" },
  { value: "30dias", label: "Próximos 30 dias" },
  { value: "andamento", label: "Em andamento" },
];

const PRESET_VALUES = new Set<string>(DATE_PRESETS.map((preset) => preset.value));

export function parseFilters(params: URLSearchParams): Filters {
  const quando = params.get("quando") ?? "";
  const local = params.get("local") ?? "";
  return {
    q: params.get("q") ?? "",
    quando: (PRESET_VALUES.has(quando) ? quando : "") as DatePreset,
    mes: /^\d{4}-\d{2}$/.test(params.get("mes") ?? "") ? (params.get("mes") as string) : "",
    regiao: params.get("regiao") ?? "",
    uf: (params.get("uf") ?? "").toUpperCase(),
    tema: params.get("tema") ?? "",
    tipo: params.get("tipo") ?? "",
    publico: params.get("publico") ?? "",
    organizador: params.get("organizador") ?? "",
    idioma: params.get("idioma") ?? "",
    formato: params.get("formato") ?? "",
    preco: params.get("preco") ?? "",
    local: local === "campos-gerais" || local === "parana" ? local : "",
    prazo: params.get("prazo") === "1",
    ordem: params.get("ordem") === "prazo" ? "prazo" : "data",
    vista: params.get("vista") === "lista" ? "lista" : "cards",
  };
}

export function serializeFilters(filters: Filters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters) as [keyof Filters, Filters[keyof Filters]][]) {
    if (value === EMPTY_FILTERS[key] || value === "" || value === false) continue;
    params.set(key, value === true ? "1" : String(value));
  }
  return params.toString();
}

export function agendaHref(partial: Partial<Filters>): string {
  const query = serializeFilters({ ...EMPTY_FILTERS, ...partial });
  return query ? `/eventos?${query}` : "/eventos";
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function weekendRange(today: string): [string, string] {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  if (weekday === 0) return [today, today];
  const saturday = addDays(today, 6 - weekday);
  return [saturday < today ? today : saturday, addDays(saturday, 1)];
}

function overlaps(event: EventSummary, from: string, to: string): boolean {
  const start = event.startDate ?? event.anchorDate;
  return start <= to && event.lastDate >= from;
}

function matchesDate(event: EventSummary, preset: DatePreset, today: string): boolean {
  if (preset === "andamento") return event.isLive;
  // Long exhibitions, courses and programs only count when they begin inside the window.
  const longCheck = (from: string, to: string) =>
    event.isLongRunning ? Boolean(event.startDate && event.startDate >= from && event.startDate <= to) : overlaps(event, from, to);
  switch (preset) {
    case "hoje":
      return longCheck(today, today);
    case "semana":
      return longCheck(today, addDays(today, 6));
    case "fimdesemana": {
      const [from, to] = weekendRange(today);
      return longCheck(from, to);
    }
    case "30dias":
      return longCheck(today, addDays(today, 30));
    default:
      return true;
  }
}

export function normalizeQuery(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

export function applyFilters(events: EventSummary[], filters: Filters, today: string): EventSummary[] {
  const terms = normalizeQuery(filters.q);
  const priceValue = PRICE_PARAM[filters.preco] ?? filters.preco;
  const result = events.filter((event) => {
    if (terms.length && !terms.every((term) => event.searchText.includes(term))) return false;
    if (filters.quando && !matchesDate(event, filters.quando, today)) return false;
    if (filters.mes && monthKey(event.anchorDate) !== filters.mes) return false;
    if (filters.regiao && event.region !== filters.regiao) return false;
    if (filters.uf && event.stateAbbreviation !== filters.uf) return false;
    if (filters.tema && !event.categories.includes(filters.tema)) return false;
    if (filters.tipo && !event.typeLabels.includes(filters.tipo)) return false;
    if (filters.publico && !event.audiences.includes(filters.publico)) return false;
    if (filters.organizador && event.organizerType !== filters.organizador) return false;
    if (filters.idioma && !event.languages.includes(filters.idioma)) return false;
    if (filters.formato && event.format !== filters.formato) return false;
    if (filters.preco === UNKNOWN_PRICE ? event.priceStatus : filters.preco && event.priceStatus !== priceValue) return false;
    if (filters.local === "campos-gerais" && !event.isCamposGerais) return false;
    if (filters.local === "parana" && event.stateAbbreviation !== "PR") return false;
    if (filters.prazo && !event.openDeadline) return false;
    return true;
  });
  if (filters.ordem === "prazo") {
    return result.sort(
      (a, b) =>
        (a.openDeadline?.date ?? "9999").localeCompare(b.openDeadline?.date ?? "9999") ||
        a.anchorDate.localeCompare(b.anchorDate),
    );
  }
  return result.sort((a, b) => a.anchorDate.localeCompare(b.anchorDate) || a.name.localeCompare(b.name, "pt-BR"));
}

/** Human-readable chips for active filters, each with the patch that removes it. */
export function activeFilterChips(filters: Filters): { key: keyof Filters; label: string }[] {
  const chips: { key: keyof Filters; label: string }[] = [];
  if (filters.q) chips.push({ key: "q", label: `“${filters.q}”` });
  if (filters.quando) chips.push({ key: "quando", label: DATE_PRESETS.find((p) => p.value === filters.quando)?.label ?? filters.quando });
  if (filters.mes) chips.push({ key: "mes", label: formatMonth(filters.mes) });
  if (filters.local) chips.push({ key: "local", label: filters.local === "parana" ? "Paraná" : "Ponta Grossa e Campos Gerais" });
  if (filters.regiao) chips.push({ key: "regiao", label: regionLabel(filters.regiao) ?? filters.regiao });
  if (filters.uf) chips.push({ key: "uf", label: filters.uf });
  if (filters.tema) chips.push({ key: "tema", label: categoryLabel(filters.tema) ?? filters.tema });
  if (filters.tipo) chips.push({ key: "tipo", label: filters.tipo });
  if (filters.publico) chips.push({ key: "publico", label: audienceLabel(filters.publico) });
  if (filters.organizador) chips.push({ key: "organizador", label: organizerTypeLabel(filters.organizador) ?? filters.organizador });
  if (filters.idioma) chips.push({ key: "idioma", label: languageLabel(filters.idioma) });
  if (filters.formato) chips.push({ key: "formato", label: formatLabel(filters.formato) ?? filters.formato });
  if (filters.preco) {
    chips.push({
      key: "preco",
      label: filters.preco === UNKNOWN_PRICE ? "Preço não informado" : (priceLabel(PRICE_PARAM[filters.preco] ?? filters.preco) ?? filters.preco),
    });
  }
  if (filters.prazo) chips.push({ key: "prazo", label: "Com prazo aberto" });
  return chips;
}

export function countActive(filters: Filters): number {
  return activeFilterChips(filters).length;
}
