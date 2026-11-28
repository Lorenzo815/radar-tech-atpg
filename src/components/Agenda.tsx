"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { EventCard } from "./EventCard";
import {
  activeFilterChips,
  applyFilters,
  DATE_PRESETS,
  EMPTY_FILTERS,
  parseFilters,
  priceToParam,
  serializeFilters,
  UNKNOWN_PRICE,
  type Filters,
} from "@/lib/filters";
import { formatMonth, monthKey } from "@/lib/format";
import { audienceLabel, categoryLabel, formatLabel, languageLabel, organizerTypeLabel, priceLabel, REGION_ORDER, regionLabel } from "@/lib/labels";
import type { EventSummary } from "@/lib/types";

const PAGE_SIZE = 24;

const unique = <T,>(values: T[]) => [...new Set(values)];

const QUICK: { label: string; patch: Partial<Filters>; isOn: (f: Filters) => boolean }[] = [
  { label: "Próximos 7 dias", patch: { quando: "semana" }, isOn: (f) => f.quando === "semana" },
  { label: "Fim de semana", patch: { quando: "fimdesemana" }, isOn: (f) => f.quando === "fimdesemana" },
  { label: "Campos Gerais", patch: { local: "campos-gerais" }, isOn: (f) => f.local === "campos-gerais" },
  { label: "Paraná", patch: { local: "parana" }, isOn: (f) => f.local === "parana" },
  { label: "Gratuitos", patch: { preco: "gratuito" }, isOn: (f) => f.preco === "gratuito" },
  { label: "Online", patch: { formato: "online" }, isOn: (f) => f.formato === "online" },
  { label: "Prazos abertos", patch: { prazo: true }, isOn: (f) => f.prazo },
];

export function Agenda({ events, today }: { events: EventSummary[]; today: string }) {
  const searchParams = useSearchParams();
  const filters = useMemo(() => parseFilters(new URLSearchParams(searchParams.toString())), [searchParams]);
  const [query, setQuery] = useState(filters.q);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [page, setPage] = useState({ key: "", count: PAGE_SIZE });
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commit = (next: Filters) => {
    const search = serializeFilters(next);
    window.history.replaceState(null, "", search ? `?${search}` : window.location.pathname);
  };
  const update = (patch: Partial<Filters>) => {
    const next = { ...filters, ...patch };
    if ("regiao" in patch && patch.regiao !== filters.regiao) next.uf = "";
    commit(next);
  };
  const toggle = (patch: Partial<Filters>, isOn: boolean) =>
    update(isOn ? Object.fromEntries(Object.keys(patch).map((key) => [key, EMPTY_FILTERS[key as keyof Filters]])) : patch);
  const clearAll = () => {
    setQuery("");
    commit({ ...EMPTY_FILTERS, ordem: filters.ordem, vista: filters.vista });
  };
  const onQuery = (value: string) => {
    setQuery(value);
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => update({ q: value.trim() }), 250);
  };

  useEffect(() => {
    if (!sheetOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setSheetOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [sheetOpen]);

  const options = useMemo(() => {
    const regions = REGION_ORDER.filter((region) => events.some((event) => event.region === region));
    const states = unique(
      events
        .filter((event) => !filters.regiao || event.region === filters.regiao)
        .map((event) => event.stateAbbreviation)
        .filter((state): state is string => Boolean(state)),
    ).sort();
    const themes = unique(events.flatMap((event) => event.categories)).sort((a, b) =>
      (categoryLabel(a) ?? a).localeCompare(categoryLabel(b) ?? b, "pt-BR"),
    );
    const types = unique(events.flatMap((event) => event.typeLabels)).sort((a, b) => a.localeCompare(b, "pt-BR"));
    const byLabel = (label: (value: string) => string | null) => (a: string, b: string) =>
      (label(a) ?? a).localeCompare(label(b) ?? b, "pt-BR");
    const audiences = unique(events.flatMap((event) => event.audiences)).sort(byLabel(audienceLabel));
    const organizers = unique(events.map((event) => event.organizerType).filter((type): type is string => Boolean(type))).sort(byLabel(organizerTypeLabel));
    const languages = unique(events.flatMap((event) => event.languages)).sort(byLabel(languageLabel));
    const formats = unique(events.map((event) => event.format));
    const prices = unique(events.map((event) => priceToParam(event.priceStatus)));
    const months = unique(events.map((event) => monthKey(event.anchorDate))).sort();
    return { regions, states, themes, types, audiences, organizers, languages, formats, prices, months };
  }, [events, filters.regiao]);

  const results = useMemo(() => applyFilters(events, filters, today), [events, filters, today]);
  const chips = activeFilterChips(filters);
  const filterKey = serializeFilters({ ...filters, vista: "cards" });
  const visibleCount = page.key === filterKey ? page.count : PAGE_SIZE;
  const visible = results.slice(0, visibleCount);

  const groups = useMemo(() => {
    if (filters.ordem !== "data") return [["", visible] as [string, EventSummary[]]];
    const byMonth = new Map<string, EventSummary[]>();
    for (const event of visible) {
      const key = monthKey(event.anchorDate);
      byMonth.set(key, [...(byMonth.get(key) ?? []), event]);
    }
    return [...byMonth.entries()];
  }, [visible, filters.ordem]);

  const monthTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const event of results) totals.set(monthKey(event.anchorDate), (totals.get(monthKey(event.anchorDate)) ?? 0) + 1);
    return totals;
  }, [results]);

  const panelFilterCount = chips.filter((chip) => chip.key !== "q").length;

  return (
    <div className="agenda">
      <div className="agenda-bar">
        <form className="agenda-bar__search" role="search" onSubmit={(event) => event.preventDefault()}>
          <label className="visually-hidden" htmlFor="agenda-q">
            Buscar eventos
          </label>
          <input
            id="agenda-q"
            type="search"
            inputMode="search"
            enterKeyHint="search"
            placeholder="Buscar evento, cidade, tema…"
            value={query}
            onChange={(event) => onQuery(event.target.value)}
          />
        </form>
        <button
          type="button"
          className="agenda-bar__filters"
          aria-expanded={sheetOpen}
          aria-controls="agenda-filters"
          onClick={() => setSheetOpen(true)}
        >
          Filtros
          {panelFilterCount > 0 && <span className="badge">{panelFilterCount}</span>}
        </button>
      </div>

      <div className="quick-row" role="group" aria-label="Atalhos">
        {QUICK.map((item) => {
          const on = item.isOn(filters);
          return (
            <button
              key={item.label}
              type="button"
              className={`toggle${on ? " is-active" : ""}`}
              aria-pressed={on}
              onClick={() => toggle(item.patch, on)}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="agenda-layout">
        {sheetOpen && <div className="sheet-backdrop" onClick={() => setSheetOpen(false)} aria-hidden="true" />}
        <aside
          id="agenda-filters"
          className={`filter-panel${sheetOpen ? " is-open" : ""}`}
          aria-label="Filtros"
          role={sheetOpen ? "dialog" : undefined}
          aria-modal={sheetOpen || undefined}
        >
          <div className="filter-panel__head">
            <h2>Filtros</h2>
            <button type="button" className="icon-button" onClick={() => setSheetOpen(false)} aria-label="Fechar filtros">
              ✕
            </button>
          </div>
          <div className="filter-panel__body">
            <Select label="Quando" value={filters.quando} onChange={(value) => update({ quando: value as Filters["quando"] })}>
              {DATE_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </Select>
            <Select label="Mês" value={filters.mes} onChange={(value) => update({ mes: value })}>
              {options.months.map((month) => (
                <option key={month} value={month}>
                  {formatMonth(month)}
                </option>
              ))}
            </Select>
            <Select label="Região" value={filters.regiao} onChange={(value) => update({ regiao: value })}>
              {options.regions.map((region) => (
                <option key={region} value={region}>
                  {regionLabel(region)}
                </option>
              ))}
            </Select>
            <Select label="Estado" value={filters.uf} onChange={(value) => update({ uf: value })}>
              {options.states.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </Select>
            <Select label="Tema" value={filters.tema} onChange={(value) => update({ tema: value })}>
              {options.themes.map((theme) => (
                <option key={theme} value={theme}>
                  {categoryLabel(theme)}
                </option>
              ))}
            </Select>
            <Select label="Tipo de evento" value={filters.tipo} onChange={(value) => update({ tipo: value })}>
              {options.types.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </Select>
            <Select label="Para quem" value={filters.publico} onChange={(value) => update({ publico: value })}>
              {options.audiences.map((audience) => (
                <option key={audience} value={audience}>
                  {audienceLabel(audience)}
                </option>
              ))}
            </Select>
            <Select label="Organizador" value={filters.organizador} onChange={(value) => update({ organizador: value })}>
              {options.organizers.map((organizer) => (
                <option key={organizer} value={organizer}>
                  {organizerTypeLabel(organizer)}
                </option>
              ))}
            </Select>
            <Select label="Idioma" value={filters.idioma} onChange={(value) => update({ idioma: value })}>
              {options.languages.map((language) => (
                <option key={language} value={language}>
                  {languageLabel(language)}
                </option>
              ))}
            </Select>
            <Select label="Formato" value={filters.formato} onChange={(value) => update({ formato: value })}>
              {options.formats.map((format) => (
                <option key={format} value={format}>
                  {formatLabel(format)}
                </option>
              ))}
            </Select>
            <Select label="Ingresso" value={filters.preco} onChange={(value) => update({ preco: value })}>
              {options.prices.map((price) => (
                <option key={price} value={price}>
                  {price === UNKNOWN_PRICE
                    ? "Não informado"
                    : priceLabel({ gratuito: "free", pago: "paid", misto: "mixed" }[price] ?? price)}
                </option>
              ))}
            </Select>
            <label className="check">
              <input type="checkbox" checked={filters.prazo} onChange={(event) => update({ prazo: event.target.checked })} />
              Só com inscrição ou submissão aberta
            </label>
          </div>
          <div className="filter-panel__foot">
            <button type="button" className="button button--ghost" onClick={clearAll} disabled={chips.length === 0}>
              Limpar
            </button>
            <button type="button" className="button" onClick={() => setSheetOpen(false)}>
              Ver {results.length} {results.length === 1 ? "evento" : "eventos"}
            </button>
          </div>
        </aside>

        <div className="agenda-results">
          <div className="results-toolbar">
            <p className="results-toolbar__count" aria-live="polite">
              <strong>{results.length}</strong> {results.length === 1 ? "evento" : "eventos"}
            </p>
            <div className="results-toolbar__controls">
              <label className="inline-select">
                <span className="visually-hidden">Ordenar por</span>
                <select value={filters.ordem} onChange={(event) => update({ ordem: event.target.value as Filters["ordem"] })}>
                  <option value="data">Por data</option>
                  <option value="prazo">Por prazo de inscrição</option>
                </select>
              </label>
              <div className="view-toggle" role="group" aria-label="Visualização">
                <button
                  type="button"
                  aria-pressed={filters.vista === "cards"}
                  className={filters.vista === "cards" ? "is-active" : ""}
                  onClick={() => update({ vista: "cards" })}
                >
                  Cartões
                </button>
                <button
                  type="button"
                  aria-pressed={filters.vista === "lista"}
                  className={filters.vista === "lista" ? "is-active" : ""}
                  onClick={() => update({ vista: "lista" })}
                >
                  Lista
                </button>
              </div>
            </div>
          </div>

          {chips.length > 0 && (
            <div className="active-chips" aria-label="Filtros ativos">
              {chips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  className="active-chip"
                  onClick={() => {
                    if (chip.key === "q") setQuery("");
                    update({ [chip.key]: EMPTY_FILTERS[chip.key] } as Partial<Filters>);
                  }}
                  aria-label={`Remover filtro ${chip.label}`}
                >
                  {chip.label} <span aria-hidden="true">✕</span>
                </button>
              ))}
              <button type="button" className="link-button" onClick={clearAll}>
                Limpar tudo
              </button>
            </div>
          )}

          {results.length === 0 ? (
            <div className="empty-state">
              <p>Nenhum evento corresponde aos filtros selecionados.</p>
              <button type="button" className="button button--ghost" onClick={clearAll}>
                Limpar filtros
              </button>
            </div>
          ) : (
            groups.map(([month, monthEvents]) => (
              <section key={month || "all"} className="month-group" aria-label={month ? formatMonth(month) : "Resultados"}>
                {month && (
                  <h2 className="month-group__title">
                    {formatMonth(month)}
                    <span>{monthTotals.get(month) ?? monthEvents.length}</span>
                  </h2>
                )}
                <div className={`event-grid${filters.vista === "lista" ? " event-grid--list" : ""}`}>
                  {monthEvents.map((event) => (
                    <EventCard key={event.slug} event={event} />
                  ))}
                </div>
              </section>
            ))
          )}

          {results.length > visibleCount && (
            <div className="load-more">
              <p>
                Mostrando {visibleCount} de {results.length}
              </p>
              <button
                type="button"
                className="button"
                onClick={() => setPage({ key: filterKey, count: visibleCount + PAGE_SIZE * 2 })}
              >
                Mostrar mais eventos
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="select">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Todos</option>
        {children}
      </select>
    </label>
  );
}

/** Server-rendered first page shown before the interactive agenda hydrates. */
export function AgendaFallback({ events, total }: { events: EventSummary[]; total: number }) {
  return (
    <div className="agenda">
      <div className="agenda-bar">
        <div className="agenda-bar__search">
          <input type="search" placeholder="Buscar evento, cidade, tema…" disabled aria-label="Buscar eventos" />
        </div>
        <span className="agenda-bar__filters" aria-hidden="true">
          Filtros
        </span>
      </div>
      <div className="agenda-layout">
        <div className="agenda-results">
          <div className="results-toolbar">
            <p className="results-toolbar__count">
              <strong>{total}</strong> eventos
            </p>
          </div>
          <div className="event-grid">
            {events.map((event) => (
              <EventCard key={event.slug} event={event} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
