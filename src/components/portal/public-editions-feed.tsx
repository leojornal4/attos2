"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bell,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileCheck2,
  FilePenLine,
  FileText,
  Gavel,
  Landmark,
  LayoutGrid,
  List,
  MessageCircle,
  ScrollText,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { HighlightText } from "@/components/ui/highlight-text";
import { useEditions } from "@/components/providers/editions-provider";
import {
  useDemoSearch,
  type SearchEditionResult,
} from "@/hooks/use-demo-search";
import { EditionCoverThumb } from "@/components/portal/edition-cover-thumb";
import { ACT_CATEGORIES, type ActCategory } from "@/lib/pdf-processor";
import { trackAnalyticsEvent } from "@/lib/track-client";
import { cn, getDirectDownloadUrl } from "@/lib/utils";

type ViewMode = "grid" | "list";
const VIEW_STORAGE_KEY = "attos2_portal_view_mode";

const CATEGORY_ICONS: Record<ActCategory, React.ComponentType<{ className?: string }>> = {
  Decreto: Landmark,
  Portaria: FileCheck2,
  Lei: ScrollText,
  Edital: FileText,
  Licitação: Gavel,
  Contrato: FilePenLine,
  Extrato: FileText,
  Aviso: Bell,
  Resolução: FileCheck2,
  Errata: Sparkles,
};

const MONTH_NAMES_PT = [
  "JANEIRO",
  "FEVEREIRO",
  "MARÇO",
  "ABRIL",
  "MAIO",
  "JUNHO",
  "JULHO",
  "AGOSTO",
  "SETEMBRO",
  "OUTUBRO",
  "NOVEMBRO",
  "DEZEMBRO",
];

function parseCalendarDate(dateString: string): {
  year: number;
  monthIndex: number;
  day: number;
} {
  const isoMatch = dateString.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return {
      year: Number(isoMatch[1]),
      monthIndex: Number(isoMatch[2]) - 1,
      day: Number(isoMatch[3]),
    };
  }
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) {
    return { year: 2026, monthIndex: 11, day: 1 };
  }
  return {
    year: date.getFullYear(),
    monthIndex: date.getMonth(),
    day: date.getDate(),
  };
}

function formatLongDate(dateString: string): string {
  const { year, monthIndex, day } = parseCalendarDate(dateString);
  const safeDate = new Date(year, monthIndex, day, 12, 0, 0);
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(safeDate);
}

function getYearAndMonth(dateString: string): {
  year: number;
  monthIndex: number;
  monthLabel: string;
} {
  const { year, monthIndex } = parseCalendarDate(dateString);
  return {
    year,
    monthIndex,
    monthLabel: MONTH_NAMES_PT[monthIndex] ?? "DEZEMBRO",
  };
}

interface PublicEditionsFeedProps {
  showOrgFilter?: boolean;
  defaultView?: ViewMode;
}

export function PublicEditionsFeed({
  showOrgFilter = false,
  defaultView = "grid",
}: PublicEditionsFeedProps) {
  const { publishedEditions, loading } = useEditions();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(defaultView);
  const [showFiltersPanel, setShowFiltersPanel] = useState(showOrgFilter);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [yearToggleState, setYearToggleState] = useState<
    Record<number, boolean>
  >({});
  const [collapsedMonths, setCollapsedMonths] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
    if (saved === "grid" || saved === "list") {
      setViewMode(saved);
    }
  }, []);

  // Atalho de teclado "/" para focar a barra de busca
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function getAbsoluteEditionUrl(id: string) {
    if (typeof window === "undefined") return `/edicao/${id}`;
    return `${window.location.origin}/edicao/${id}`;
  }

  function handleCopyLink(id: string) {
    const url = getAbsoluteEditionUrl(id);
    void navigator.clipboard?.writeText(url);
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 2000);
  }

  function buildWhatsAppUrl(editionTitle: string, dateStr: string, id: string) {
    const url = getAbsoluteEditionUrl(id);
    const text = `Confira ${editionTitle} (${formatLongDate(dateStr)}) no Jornal Oficial: ${url}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  function changeViewMode(mode: ViewMode) {
    setViewMode(mode);
    window.localStorage.setItem(VIEW_STORAGE_KEY, mode);
  }

  function isYearExpanded(year: number, yearIdx: number, hasActiveFilter: boolean) {
    if (hasActiveFilter) return true;
    if (year in yearToggleState) return yearToggleState[year];
    // Apenas o ano mais recente começa aberto; anos anteriores ficam recolhidos em acordeão limpo
    return yearIdx === 0;
  }

  function toggleYear(year: number, currentExpanded: boolean) {
    setYearToggleState((prev) => ({ ...prev, [year]: !currentExpanded }));
  }

  function toggleMonth(monthKey: string) {
    setCollapsedMonths((prev) => ({ ...prev, [monthKey]: !prev[monthKey] }));
  }

  const {
    query,
    setQuery,
    organizationFilter,
    setOrganizationFilter,
    categoryFilter,
    setCategoryFilter,
    yearFilter,
    setYearFilter,
    monthFilter,
    setMonthFilter,
    availableYears,
    organizations,
    results,
  } = useDemoSearch(publishedEditions);

  // Registra buscas reais com debounce (1.1s) para alimentar o BI
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3) return;
    const timer = window.setTimeout(() => {
      trackAnalyticsEvent({
        kind: "search",
        query: trimmed,
        category: categoryFilter,
        resultsCount: results.length,
      });
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [query, categoryFilter, results.length]);

  // Agrupar resultados por Ano → Mês
  const groupedByYear = useMemo(() => {
    const yearMap = new Map<
      number,
      Map<string, { monthIndex: number; items: SearchEditionResult[] }>
    >();

    for (const res of results) {
      const { year, monthIndex, monthLabel } = getYearAndMonth(
        res.edition.publishedAt
      );
      if (!yearMap.has(year)) {
        yearMap.set(year, new Map());
      }
      const monthMap = yearMap.get(year)!;
      if (!monthMap.has(monthLabel)) {
        monthMap.set(monthLabel, { monthIndex, items: [] });
      }
      monthMap.get(monthLabel)!.items.push(res);
    }

    return Array.from(yearMap.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([year, monthMap]) => {
        const months = Array.from(monthMap.entries())
          .sort((a, b) => b[1].monthIndex - a[1].monthIndex)
          .map(([monthLabel, data]) => ({
            monthLabel,
            items: data.items,
          }));
        const total = months.reduce((acc, m) => acc + m.items.length, 0);
        return { year, total, months };
      });
  }, [results]);

  function buildEditionHref(id: string, firstMatchPage?: number) {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (firstMatchPage) params.set("page", String(firstMatchPage));
    const qs = params.toString();
    return qs ? `/edicao/${id}?${qs}` : `/edicao/${id}`;
  }

  return (
    <div className="space-y-8">
      {/* Hero editorial centralizado + barra de busca elevada */}
      <section className="mx-auto max-w-4xl space-y-5 pt-2 text-center">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-950 sm:text-4xl">
            Jornal Oficial
          </h1>
          <p className="text-sm text-zinc-500">
            Decretos, portarias, leis e editais. Acesso público, transparente e
            gratuito.
          </p>
        </div>

        {/* Barra de busca estilo command bar */}
        <div className="space-y-2.5">
          <div className="group relative flex items-center rounded-2xl border border-zinc-200/90 bg-white px-4 shadow-[0_6px_24px_-8px_rgba(15,23,42,0.08)] transition-all focus-within:border-primary/50 focus-within:ring-4 focus-within:ring-primary/10">
            <Search className="h-5 w-5 shrink-0 text-primary" />
            <input
              ref={searchInputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por palavra-chave, nº da edição ou documento... (pressione /)"
              className="h-14 w-full bg-transparent px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:text-[15px]"
              aria-label="Pesquisar jornais oficiais"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="mr-1 rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                aria-label="Limpar busca"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowFiltersPanel((prev) => !prev)}
              className={cn(
                "rounded-xl p-2 transition-colors",
                showFiltersPanel
                  ? "bg-blue-50 text-primary"
                  : "text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              )}
              title="Filtros avançados"
              aria-label="Alternar filtros avançados"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>

          {/* Filtros rápidos de Ano e Mês + dicas + contador */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-zinc-500">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                aria-label="Filtrar por ano"
                className="h-8 rounded-full border border-zinc-200/90 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 focus:border-primary focus:outline-none"
              >
                <option value="all">Todos os anos</option>
                {availableYears.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>

              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                aria-label="Filtrar por mês"
                className="h-8 rounded-full border border-zinc-200/90 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 focus:border-primary focus:outline-none"
              >
                <option value="all">Todos os meses</option>
                {MONTH_NAMES_PT.map((label, idx) => (
                  <option key={label} value={String(idx)}>
                    {label.charAt(0) + label.slice(1).toLowerCase()}
                  </option>
                ))}
              </select>

              {(yearFilter !== "all" ||
                monthFilter !== "all" ||
                categoryFilter !== "Todos" ||
                organizationFilter !== "all" ||
                query) && (
                <button
                  type="button"
                  onClick={() => {
                    setYearFilter("all");
                    setMonthFilter("all");
                    setCategoryFilter("Todos");
                    setOrganizationFilter("all");
                    setQuery("");
                  }}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Limpar
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-1.5 sm:flex">
                <span>Use</span>
                <code className="rounded-md bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-primary">
                  &quot;frase exata&quot;
                </code>
                <span>ou</span>
                <code className="rounded-md bg-rose-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-rose-600">
                  -palavra
                </code>
              </div>
              <span className="font-medium text-zinc-500">
                {results.length}{" "}
                {results.length === 1
                  ? "edição disponível"
                  : "edições disponíveis"}
              </span>
            </div>
          </div>

          {/* Filtro por órgão (expansível) */}
          {showFiltersPanel && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-4 py-3 text-left">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-medium text-zinc-600">Órgão:</span>
                <select
                  value={organizationFilter}
                  onChange={(e) => setOrganizationFilter(e.target.value)}
                  className="h-8 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-800 focus:border-primary focus:outline-none"
                >
                  <option value="all">Todos os órgãos</option>
                  {organizations.map((org) => (
                    <option key={org} value={org}>
                      {org}
                    </option>
                  ))}
                </select>
              </div>
              {(organizationFilter !== "all" ||
                categoryFilter !== "Todos" ||
                query) && (
                <button
                  type="button"
                  onClick={() => {
                    setOrganizationFilter("all");
                    setCategoryFilter("Todos");
                    setQuery("");
                  }}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          )}
        </div>

        {/* Pills de categorias de atos */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1 sm:flex-wrap sm:justify-center">
          <button
            type="button"
            onClick={() => setCategoryFilter("Todos")}
            className={cn(
              "tactile-press inline-flex shrink-0 items-center rounded-full px-3.5 py-1.5 text-xs font-medium",
              categoryFilter === "Todos"
                ? "bg-primary text-white shadow-[0_2px_10px_-2px_rgba(29,78,216,0.45)]"
                : "border border-zinc-200/90 bg-white text-zinc-600 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-zinc-300 hover:text-zinc-950"
            )}
          >
            Todos
          </button>

          {ACT_CATEGORIES.map((category) => {
            const Icon = CATEGORY_ICONS[category];
            const active = categoryFilter === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() =>
                  setCategoryFilter(active ? "Todos" : category)
                }
                className={cn(
                  "tactile-press inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium",
                  active
                    ? "bg-primary text-white shadow-[0_2px_10px_-2px_rgba(29,78,216,0.45)]"
                    : "border border-zinc-200/90 bg-white text-zinc-600 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-zinc-300 hover:text-zinc-950"
                )}
              >
                <Icon
                  className={cn(
                    "h-3.5 w-3.5",
                    active ? "text-white" : "text-zinc-400"
                  )}
                />
                {category}
              </button>
            );
          })}
        </div>
      </section>

      {/* Lista / Grade agrupada por Ano e Mês */}
      {loading ? (
        <div className="grid gap-5 rounded-2xl border border-zinc-200/80 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="overflow-hidden rounded-2xl border border-zinc-100 bg-zinc-50/60"
            >
              <div className="aspect-[3/4] w-full animate-pulse bg-zinc-100" />
              <div className="space-y-2 p-4">
                <div className="h-3.5 w-3/4 animate-pulse rounded bg-zinc-200/80" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-100" />
              </div>
            </div>
          ))}
        </div>
      ) : groupedByYear.length === 0 ? (
        <div className="mx-auto max-w-2xl rounded-2xl border border-dashed border-zinc-200 bg-white py-16 text-center">
          <p className="text-sm font-medium text-zinc-900">
            Nenhuma edição encontrada
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Ajuste os termos de busca ou selecione outra categoria.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {groupedByYear.map((yearGroup, yearIdx) => {
            const hasActiveFilter = Boolean(
              query.trim() ||
                yearFilter !== "all" ||
                monthFilter !== "all" ||
                categoryFilter !== "Todos"
            );
            const expanded = isYearExpanded(
              yearGroup.year,
              yearIdx,
              hasActiveFilter
            );

            return (
              <section
                key={yearGroup.year}
                className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.03)] transition-colors hover:border-zinc-300/80"
              >
                {/* Cabeçalho do Ano (barra recolhível limpa) + Alternador Capas / Lista */}
                <div
                  className={cn(
                    "flex items-center justify-between px-5 py-3.5",
                    expanded && "border-b border-zinc-100"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggleYear(yearGroup.year, expanded)}
                    className="flex flex-1 items-baseline gap-2.5 text-left focus:outline-none"
                  >
                    <span className="text-lg font-semibold tracking-tight text-zinc-950">
                      {yearGroup.year}
                    </span>
                    <span className="text-xs text-zinc-400">
                      {yearGroup.total}{" "}
                      {yearGroup.total === 1 ? "edição" : "edições"}
                    </span>
                  </button>

                  <div className="flex items-center gap-2">
                    {yearIdx === 0 && (
                      <div
                        className="inline-flex items-center rounded-lg border border-zinc-200/80 bg-zinc-50 p-0.5"
                        role="group"
                        aria-label="Modo de visualização"
                      >
                        <button
                          type="button"
                          onClick={() => changeViewMode("grid")}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-all",
                            viewMode === "grid"
                              ? "bg-white text-zinc-950 shadow-xs"
                              : "text-zinc-500 hover:text-zinc-900"
                          )}
                          title="Visualizar por capas"
                        >
                          <LayoutGrid className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Capas</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => changeViewMode("list")}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-all",
                            viewMode === "list"
                              ? "bg-white text-zinc-950 shadow-xs"
                              : "text-zinc-500 hover:text-zinc-900"
                          )}
                          title="Visualizar em lista"
                        >
                          <List className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Lista</span>
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleYear(yearGroup.year, expanded)}
                      className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                      aria-label={
                        expanded ? "Recolher ano" : "Expandir ano"
                      }
                    >
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 transition-transform duration-200",
                          !expanded && "-rotate-90"
                        )}
                      />
                    </button>
                  </div>
                </div>

                {/* Meses dentro do ano com fade-in suave */}
                {expanded && (
                  <div className="animate-fade-in space-y-6 p-5">
                    {yearGroup.months.map((monthGroup) => {
                      const monthKey = `${yearGroup.year}-${monthGroup.monthLabel}`;
                      const isMonthCollapsed =
                        !hasActiveFilter && Boolean(collapsedMonths[monthKey]);

                      return (
                      <div key={monthGroup.monthLabel} className="space-y-4">
                        <button
                          type="button"
                          onClick={() => toggleMonth(monthKey)}
                          className="flex w-full items-center gap-3 text-left focus:outline-none"
                        >
                          <span className="text-[11px] font-semibold tracking-widest text-primary">
                            {monthGroup.monthLabel}
                          </span>
                          <div className="h-px flex-1 bg-zinc-100" />
                          <span className="font-mono text-[11px] text-zinc-400">
                            {monthGroup.items.length}
                          </span>
                          <ChevronDown
                            className={cn(
                              "h-3.5 w-3.5 text-zinc-400 transition-transform",
                              isMonthCollapsed && "-rotate-90"
                            )}
                          />
                        </button>

                        {!isMonthCollapsed && (viewMode === "grid" ? (
                          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                            {monthGroup.items.map(
                              ({ edition, matches, tags }) => {
                                const firstMatch = matches[0];
                                const displayTags =
                                  tags.length > 0
                                    ? tags.slice(0, 3)
                                    : ["Decreto", "Portaria", "Lei"];
                                const downloadUrl = getDirectDownloadUrl(
                                  edition.pdfUrl
                                );

                                return (
                                  <div
                                    key={edition.id}
                                    className="tactile-card group flex flex-col overflow-hidden"
                                  >
                                    <Link
                                      href={buildEditionHref(
                                        edition.id,
                                        firstMatch?.page
                                      )}
                                      className="flex flex-1 flex-col"
                                    >
                                      {/* Capa limpa e intacta (sem selo cobrindo o cabeçalho) */}
                                      <div className="relative overflow-hidden border-b border-zinc-100 bg-zinc-50">
                                        <EditionCoverThumb edition={edition} />
                                      </div>

                                      {/* Corpo limpo do card */}
                                      <div className="flex flex-1 flex-col justify-between gap-2 p-4 pb-3">
                                        <div className="space-y-1.5">
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="font-mono text-[11px] font-semibold text-primary">
                                              Nº {edition.editionNumber}
                                            </span>
                                            <span className="text-[11px] text-zinc-400">
                                              {edition.pageCount} págs
                                            </span>
                                          </div>
                                          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-zinc-900 group-hover:text-primary">
                                            {edition.title}
                                          </h3>
                                          <p className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
                                            <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                                            {formatLongDate(
                                              edition.publishedAt
                                            )}
                                          </p>

                                          {firstMatch && (
                                            <div className="mt-2 rounded-lg border border-blue-200/70 bg-blue-50/50 px-2.5 py-1.5 text-[11px] leading-snug text-zinc-700">
                                              <span className="font-semibold text-primary">
                                                Pág. {firstMatch.page}:
                                              </span>{" "}
                                              <HighlightText
                                                text={firstMatch.snippet}
                                                query={query}
                                              />
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    </Link>

                                    {/* Rodapé do card: tags + ações rápidas (Copiar, WhatsApp, Baixar) */}
                                    <div className="flex items-center justify-between gap-2 px-4 pb-3.5 pt-1">
                                      <div className="flex flex-wrap items-center gap-1">
                                        {displayTags.slice(0, 2).map((tag) => (
                                          <span
                                            key={tag}
                                            className="rounded-md bg-blue-50/80 px-2 py-0.5 text-[10px] font-medium text-blue-700"
                                          >
                                            {tag}
                                          </span>
                                        ))}
                                      </div>

                                      <div className="flex shrink-0 items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleCopyLink(edition.id)
                                          }
                                          title={
                                            copiedId === edition.id
                                              ? "Link copiado!"
                                              : "Copiar link da edição"
                                          }
                                          aria-label="Copiar link da edição"
                                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-500 transition-colors hover:border-primary/40 hover:bg-blue-50 hover:text-primary"
                                        >
                                          {copiedId === edition.id ? (
                                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                                          ) : (
                                            <Copy className="h-3.5 w-3.5" />
                                          )}
                                        </button>

                                        <a
                                          href={buildWhatsAppUrl(
                                            edition.title,
                                            edition.publishedAt,
                                            edition.id
                                          )}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          title="Compartilhar no WhatsApp"
                                          aria-label="Compartilhar no WhatsApp"
                                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-500 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-600"
                                        >
                                          <MessageCircle className="h-3.5 w-3.5" />
                                        </a>

                                        {downloadUrl && (
                                          <a
                                            href={downloadUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            download={
                                              edition.fileName ??
                                              `edicao-${edition.editionNumber}.pdf`
                                            }
                                            onClick={() =>
                                              trackAnalyticsEvent({
                                                kind: "access",
                                                editionId: edition.id,
                                                editionNumber:
                                                  edition.editionNumber,
                                                editionTitle: edition.title,
                                                path: `/edicao/${edition.id}?download=1`,
                                              })
                                            }
                                            title="Baixar PDF diretamente"
                                            aria-label={`Baixar Edição nº ${edition.editionNumber}`}
                                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-500 transition-colors hover:border-primary/40 hover:bg-blue-50 hover:text-primary"
                                          >
                                            <Download className="h-3.5 w-3.5" />
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                );
                              }
                            )}
                          </div>
                        ) : (
                          <div className="divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200/80 bg-white">
                            {monthGroup.items.map(
                              ({ edition, matches, tags }) => {
                                const firstMatch = matches[0];
                                const downloadUrl = getDirectDownloadUrl(
                                  edition.pdfUrl
                                );
                                return (
                                  <div
                                    key={edition.id}
                                    className="group flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-zinc-50/80"
                                  >
                                    <Link
                                      href={buildEditionHref(
                                        edition.id,
                                        firstMatch?.page
                                      )}
                                      className="flex min-w-0 flex-1 items-center gap-3.5"
                                    >
                                      <EditionCoverThumb
                                        edition={edition}
                                        compact
                                      />
                                      <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <Badge variant="default">
                                            Nº {edition.editionNumber}
                                          </Badge>
                                          <span className="truncate text-xs text-zinc-500">
                                            {edition.organizationName}
                                          </span>
                                          <span className="text-[11px] text-zinc-400">
                                            · {edition.pageCount} págs
                                          </span>
                                        </div>
                                        <h3 className="truncate text-sm font-medium text-zinc-900 group-hover:text-primary">
                                          {edition.title}
                                        </h3>
                                        {firstMatch ? (
                                          <p className="line-clamp-1 text-xs text-zinc-700">
                                            <span className="font-semibold text-primary">
                                              Pág. {firstMatch.page}:
                                            </span>{" "}
                                            <HighlightText
                                              text={firstMatch.snippet}
                                              query={query}
                                            />
                                          </p>
                                        ) : (
                                          <div className="flex flex-wrap items-center gap-1">
                                            {(tags.length > 0
                                              ? tags.slice(0, 4)
                                              : ["Decreto", "Portaria"]
                                            ).map((tag) => (
                                              <span
                                                key={tag}
                                                className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600"
                                              >
                                                {tag}
                                              </span>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    </Link>

                                    <div className="flex shrink-0 items-center gap-1.5 text-xs text-zinc-500">
                                      <span className="mr-1.5 hidden sm:inline">
                                        {formatLongDate(edition.publishedAt)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCopyLink(edition.id)
                                        }
                                        title={
                                          copiedId === edition.id
                                            ? "Link copiado!"
                                            : "Copiar link"
                                        }
                                        aria-label="Copiar link"
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-500 transition-colors hover:border-primary/40 hover:bg-blue-50 hover:text-primary"
                                      >
                                        {copiedId === edition.id ? (
                                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                                        ) : (
                                          <Copy className="h-3.5 w-3.5" />
                                        )}
                                      </button>
                                      <a
                                        href={buildWhatsAppUrl(
                                          edition.title,
                                          edition.publishedAt,
                                          edition.id
                                        )}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title="Compartilhar no WhatsApp"
                                        aria-label="Compartilhar no WhatsApp"
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-500 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-600"
                                      >
                                        <MessageCircle className="h-3.5 w-3.5" />
                                      </a>
                                      {downloadUrl && (
                                        <a
                                          href={downloadUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          download={
                                            edition.fileName ??
                                            `edicao-${edition.editionNumber}.pdf`
                                          }
                                          onClick={() =>
                                            trackAnalyticsEvent({
                                              kind: "access",
                                              editionId: edition.id,
                                              editionNumber:
                                                edition.editionNumber,
                                              editionTitle: edition.title,
                                              path: `/edicao/${edition.id}?download=1`,
                                            })
                                          }
                                          title="Baixar PDF"
                                          aria-label={`Baixar Edição nº ${edition.editionNumber}`}
                                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-500 transition-colors hover:border-primary/40 hover:bg-blue-50 hover:text-primary"
                                        >
                                          <Download className="h-3.5 w-3.5" />
                                        </a>
                                      )}
                                      <Link
                                        href={buildEditionHref(
                                          edition.id,
                                          firstMatch?.page
                                        )}
                                        aria-label="Abrir edição"
                                        className="p-1 text-zinc-400 hover:text-primary"
                                      >
                                        <ArrowUpRight className="h-4 w-4" />
                                      </Link>
                                    </div>
                                  </div>
                                );
                              }
                            )}
                          </div>
                        ))}
                      </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
