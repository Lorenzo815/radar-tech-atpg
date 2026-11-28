"use client";

import { useMemo, useState } from "react";
import { EventCard } from "./EventCard";
import { categoryLabel, formatLabel, priceLabel, REGION_ORDER, regionLabel } from "@/lib/labels";
import { formatMonth, monthKey } from "@/lib/format";
import type { EventSummary } from "@/lib/types";

interface Filters {
  query: string;
  region: string;
  state: string;
  category: string;
  type: string;
  format: string;
  price: string;
  month: string;
  camposGerais: boolean;
  parana: boolean;
  openCalls: boolean;
  live: boolean;
}

const EMPTY: Filters = {
  query: "",
  region: "",
  state: "",
  category: "",
  type: "",
  format: "",
  price: "",
  month: "",
  camposGerais: false,
  parana: false,
  openCalls: false,
  live: false,
};

const UNKNOWN_PRICE = "unknown";
const PAGE_SIZE = 36;

function normalize(text: string): string {
  return text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

export function EventExplorer({ events }: { events: EventSummary[] }) {
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const update = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setVisible(PAGE_SIZE);
    setFilters((current) => ({ ...current, [key]: value, ...(key === "region" ? { state: "" } : {}) }));
  };
  const reset = () => {
    setVisible(PAGE_SIZE);
    setFilters(EMPTY);
  };

  const options = useMemo(() => {
    const regions = REGION_ORDER.filter((region) => events.some((event) => event.region === region));
    const states = unique(
      events
        .filter((event) => !filters.region || event.region === filters.region)
        .map((event) => event.stateAbbreviation)
        .filter((state): state is string => Boolean(state)),
    ).sort();
    const categories = unique(events.flatMap((event) => event.categories)).sort((a, b) =>
      (categoryLabel(a) ?? a).localeCompare(categoryLabel(b) ?? b, "pt-BR"),
    );
    const types = unique(events.flatMap((event) => event.typeLabels)).sort((a, b) => a.localeCompare(b, "pt-BR"));
    const formats = unique(events.map((event) => event.format));
    const prices = unique(events.map((event) => event.priceStatus ?? UNKNOWN_PRICE));
    const months = unique(events.map((event) => monthKey(event.anchorDate))).sort();
    return { regions, states, categories, types, formats, prices, months };
  }, [events, filters.region]);

  const filtered = useMemo(() => {
    const terms = normalize(filters.query).split(/\s+/).filter(Boolean);
    return events.filter((event) => {
      if (terms.length && !terms.every((term) => event.searchText.includes(term))) return false;
      if (filters.region && event.region !== filters.region) return false;
      if (filters.state && event.stateAbbreviation !== filters.state) return false;
      if (filters.category && !event.categories.includes(filters.category)) return false;
      if (filters.type && !event.typeLabels.includes(filters.type)) return false;
      if (filters.format && event.format !== filters.format) return false;
      if (filters.price && (event.priceStatus ?? UNKNOWN_PRICE) !== filters.price) return false;
      if (filters.month && monthKey(event.anchorDate) !== filters.month) return false;
      if (filters.camposGerais && !event.isCamposGerais) return false;
      if (filters.parana && event.stateAbbreviation !== "PR") return false;
      if (filters.openCalls && !event.openDeadline) return false;
      if (filters.live && !event.isLive) return false;
      return true;
    });
  }, [events, filters]);

  const groups = useMemo(() => {
    const ordered = [...filtered].sort(
      (a, b) => a.anchorDate.localeCompare(b.anchorDate) || a.name.localeCompare(b.name, "pt-BR"),
    );
    const byMonth = new Map<string, EventSummary[]>();
    for (const event of ordered.slice(0, visible)) {
      const key = monthKey(event.anchorDate);
      byMonth.set(key, [...(byMonth.get(key) ?? []), event]);
    }
    return [...byMonth.entries()];
  }, [filtered, visible]);

  const monthTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const event of filtered) totals.set(monthKey(event.anchorDate), (totals.get(monthKey(event.anchorDate)) ?? 0) + 1);
    return totals;
  }, [filtered]);

  const activeCount = Object.entries(filters).filter(([, value]) => Boolean(value)).length;

  return (
    <div className="explorer">
      <form className="filters" role="search" onSubmit={(event) => event.preventDefault()}>
        <label className="filters__search">
          <span className="visually-hidden">Buscar eventos</span>
          <input
            type="search"
            placeholder="Buscar por nome, cidade, tema, organizador…"
            value={filters.query}
            onChange={(event) => update("query", event.target.value)}
          />
        </label>

        <div className="filters__quick" aria-label="Atalhos">
          <button
            type="button"
            className={`toggle${filters.camposGerais ? " is-active" : ""}`}
            aria-pressed={filters.camposGerais}
            onClick={() => update("camposGerais", !filters.camposGerais)}
          >
            Ponta Grossa e Campos Gerais
          </button>
          <button
            type="button"
            className={`toggle${filters.parana ? " is-active" : ""}`}
            aria-pressed={filters.parana}
            onClick={() => update("parana", !filters.parana)}
          >
            Paraná
          </button>
          <button
            type="button"
            className={`toggle${filters.openCalls ? " is-active" : ""}`}
            aria-pressed={filters.openCalls}
            onClick={() => update("openCalls", !filters.openCalls)}
          >
            Inscrições e chamadas com prazo
          </button>
          <button
            type="button"
            className={`toggle${filters.live ? " is-active" : ""}`}
            aria-pressed={filters.live}
            onClick={() => update("live", !filters.live)}
          >
            Acontecendo agora
          </button>
          <button
            type="button"
            className={`toggle${filters.price === "free" ? " is-active" : ""}`}
            aria-pressed={filters.price === "free"}
            onClick={() => update("price", filters.price === "free" ? "" : "free")}
          >
            Gratuitos
          </button>
        </div>

        <div className="filters__grid">
          <Select label="Região" value={filters.region} onChange={(value) => update("region", value)}>
            {options.regions.map((region) => (
              <option key={region} value={region}>
                {regionLabel(region)}
              </option>
            ))}
          </Select>
          <Select label="Estado" value={filters.state} onChange={(value) => update("state", value)}>
            {options.states.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </Select>
          <Select label="Tema" value={filters.category} onChange={(value) => update("category", value)}>
            {options.categories.map((category) => (
              <option key={category} value={category}>
                {categoryLabel(category)}
              </option>
            ))}
          </Select>
          <Select label="Tipo" value={filters.type} onChange={(value) => update("type", value)}>
            {options.types.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </Select>
          <Select label="Formato" value={filters.format} onChange={(value) => update("format", value)}>
            {options.formats.map((format) => (
              <option key={format} value={format}>
                {formatLabel(format)}
              </option>
            ))}
          </Select>
          <Select label="Ingresso" value={filters.price} onChange={(value) => update("price", value)}>
            {options.prices.map((price) => (
              <option key={price} value={price}>
                {price === UNKNOWN_PRICE ? "Não informado" : priceLabel(price)}
              </option>
            ))}
          </Select>
          <Select label="Mês" value={filters.month} onChange={(value) => update("month", value)}>
            {options.months.map((month) => (
              <option key={month} value={month}>
                {formatMonth(month)}
              </option>
            ))}
          </Select>
        </div>

        <div className="filters__status" aria-live="polite">
          <strong>{filtered.length}</strong> {filtered.length === 1 ? "evento encontrado" : "eventos encontrados"}
          {activeCount > 0 && (
            <button type="button" className="link-button" onClick={reset}>
              Limpar filtros
            </button>
          )}
        </div>
      </form>

      {groups.length === 0 ? (
        <div className="empty-state">
          <p>Nenhum evento corresponde aos filtros selecionados.</p>
          <button type="button" className="button button--ghost" onClick={reset}>
            Ver todos os eventos
          </button>
        </div>
      ) : (
        groups.map(([month, monthEvents]) => (
          <section key={month} className="month-group" aria-labelledby={`month-${month}`}>
            <h3 id={`month-${month}`} className="month-group__title">
              {formatMonth(month)}
              <span>{monthTotals.get(month) ?? monthEvents.length}</span>
            </h3>
            <div className="event-grid">
              {monthEvents.map((event) => (
                <EventCard key={event.slug} event={event} />
              ))}
            </div>
          </section>
        ))
      )}

      {filtered.length > visible && (
        <div className="load-more">
          <p>
            Mostrando {visible} de {filtered.length} eventos
          </p>
          <button type="button" className="button" onClick={() => setVisible((count) => count + PAGE_SIZE * 2)}>
            Mostrar mais eventos
          </button>
        </div>
      )}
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
