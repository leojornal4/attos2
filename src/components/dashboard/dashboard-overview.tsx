"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Calendar,
  ChevronDown,
  FileText,
  Upload,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  useEditions,
  type LocalEdition,
} from "@/components/providers/editions-provider";
import { cn, formatDate, formatNumber } from "@/lib/utils";

const MONTHS_SHORT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

const MONTHS_FULL = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function getYearMonth(dateString: string): { year: number; month: number } {
  const match = dateString.match(/^(\d{4})-(\d{2})/);
  if (match) {
    return { year: Number(match[1]), month: Number(match[2]) - 1 };
  }
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return { year: 2026, month: 11 };
  return { year: d.getFullYear(), month: d.getMonth() };
}

export function DashboardOverview() {
  const { editions, publishEdition, dataSource, tablesReady } = useEditions();

  const availableYears = useMemo(() => {
    const set = new Set(editions.map((e) => getYearMonth(e.publishedAt).year));
    return Array.from(set).sort((a, b) => b - a);
  }, [editions]);

  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [selectedMonth, setSelectedMonth] = useState<string>("all");
  const [collapsedMonths, setCollapsedMonths] = useState<
    Record<string, boolean>
  >({});
  const [biTotals, setBiTotals] = useState<{
    accesses: number;
    searches: number;
  }>({ accesses: 0, searches: 0 });

  useEffect(() => {
    void fetch("/api/analytics/bi", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          json: {
            kpis?: { totalAccesses?: number; totalSearches?: number };
          } | null
        ) => {
          if (json?.kpis) {
            setBiTotals({
              accesses: json.kpis.totalAccesses ?? 0,
              searches: json.kpis.totalSearches ?? 0,
            });
          }
        }
      )
      .catch(() => {});
  }, []);

  // Filtragem limpa por Ano e Mês
  const filteredEditions = useMemo(() => {
    return editions
      .filter((ed) => {
        const { year, month } = getYearMonth(ed.publishedAt);
        if (selectedYear !== "all" && String(year) !== selectedYear) {
          return false;
        }
        if (selectedMonth !== "all" && String(month) !== selectedMonth) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
      );
  }, [editions, selectedYear, selectedMonth]);

  // Gráfico mensal (Jan–Dez) do ano escolhido (ou do ano mais recente)
  const chartYear =
    selectedYear !== "all"
      ? Number(selectedYear)
      : availableYears[0] ?? new Date().getFullYear();

  const monthlyChartData = useMemo(() => {
    const counts = Array(12).fill(0) as number[];
    for (const ed of editions) {
      const { year, month } = getYearMonth(ed.publishedAt);
      if (year === chartYear && month >= 0 && month < 12) {
        counts[month] += 1;
      }
    }
    return MONTHS_SHORT.map((label, idx) => ({
      monthIndex: idx,
      month: label,
      edicoes: counts[idx],
    }));
  }, [editions, chartYear]);

  // Agrupamento Ano → Mês para visualização organizada
  const groupedByMonth = useMemo(() => {
    const map = new Map<
      string,
      { year: number; month: number; label: string; items: LocalEdition[] }
    >();

    for (const ed of filteredEditions) {
      const { year, month } = getYearMonth(ed.publishedAt);
      const key = `${year}-${String(month).padStart(2, "0")}`;
      if (!map.has(key)) {
        map.set(key, {
          year,
          month,
          label: `${MONTHS_FULL[month] ?? "Mês"} ${year}`,
          items: [],
        });
      }
      map.get(key)!.items.push(ed);
    }

    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([key, value]) => ({ key, ...value }));
  }, [filteredEditions]);

  const publishedCount = filteredEditions.filter(
    (e) => e.status === "published"
  ).length;
  const draftCount = filteredEditions.length - publishedCount;
  const totalPages = filteredEditions.reduce(
    (acc, e) => acc + (e.pageCount || 1),
    0
  );

  function toggleMonth(key: string) {
    setCollapsedMonths((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho direto + filtros de Ano e Mês */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
              Visão Geral
            </h2>
            <Badge
              variant={
                dataSource === "supabase" && tablesReady ? "success" : "outline"
              }
            >
              {dataSource === "supabase" && tablesReady
                ? "Supabase"
                : "Modo Local"}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Filtre por ano e mês para acompanhar suas edições rapidamente.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            aria-label="Filtrar dashboard por ano"
            className="h-9 rounded-lg border border-input bg-white px-3 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">Todos os anos</option>
            {availableYears.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Filtrar dashboard por mês"
            className="h-9 rounded-lg border border-input bg-white px-3 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">Todos os meses</option>
            {MONTHS_FULL.map((m, idx) => (
              <option key={m} value={String(idx)}>
                {m}
              </option>
            ))}
          </select>

          {(selectedYear !== "all" || selectedMonth !== "all") && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSelectedYear("all");
                setSelectedMonth("all");
              }}
            >
              Limpar
            </Button>
          )}

          <Button size="sm" asChild>
            <Link href="/admin/upload">
              <Upload className="h-3.5 w-3.5" />
              Nova Edição
            </Link>
          </Button>
        </div>
      </div>

      {/* 4 KPIs reais e limpos */}
      <div className="grid grid-cols-2 divide-y divide-border/70 rounded-xl border border-border bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs text-muted-foreground">Edições no período</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-foreground">
              {formatNumber(publishedCount)}
            </span>
            {draftCount > 0 && (
              <span className="text-[11px] text-muted-foreground">
                +{draftCount} rasc.
              </span>
            )}
          </div>
        </div>

        <div className="p-5">
          <p className="text-xs text-muted-foreground">Páginas publicadas</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
            {formatNumber(totalPages)}
          </p>
        </div>

        <Link
          href="/admin/pesquisas"
          className="block p-5 transition-colors hover:bg-zinc-50/70"
        >
          <p className="text-xs text-muted-foreground">Acessos (BI)</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
            {formatNumber(biTotals.accesses)}
          </p>
        </Link>

        <Link
          href="/admin/pesquisas"
          className="block p-5 transition-colors hover:bg-zinc-50/70"
        >
          <p className="text-xs text-muted-foreground">Pesquisas (BI)</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-primary">
            {formatNumber(biTotals.searches)}
          </p>
        </Link>
      </div>

      {/* Gráfico de publicações por mês */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <div>
            <CardTitle className="text-sm font-medium">
              Publicações por mês — {chartYear}
            </CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Clique em um mês no filtro acima para detalhar
            </p>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/admin/pesquisas">
              Abrir BI completo
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="pt-2">
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyChartData}
                margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#f4f4f5"
                />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#71717a", fontSize: 11 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#71717a", fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: "#f4f4f5" }}
                  contentStyle={{
                    backgroundColor: "#ffffff",
                    borderColor: "#e4e4e7",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="edicoes"
                  name="Edições"
                  fill="#1d4ed8"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Edições organizadas por Mês e Ano (acordeão limpo) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">
            Edições por Mês
          </h3>
          <Link
            href="/admin/jornais"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            Gerenciar / Editar todas
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {groupedByMonth.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-xs text-muted-foreground">
              Nenhuma edição encontrada para o período selecionado.
            </CardContent>
          </Card>
        ) : (
          groupedByMonth.map((group, idx) => {
            const isCollapsed =
              group.key in collapsedMonths
                ? collapsedMonths[group.key]
                : idx > 0; // Apenas o mês mais recente começa aberto

            return (
              <Card key={group.key} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleMonth(group.key)}
                  className={cn(
                    "flex w-full items-center justify-between px-5 py-3.5 text-left transition-colors hover:bg-zinc-50/70",
                    !isCollapsed && "border-b border-border/70"
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <Calendar className="h-4 w-4 text-primary" />
                    <span className="text-sm font-semibold text-foreground">
                      {group.label}
                    </span>
                    <Badge variant="secondary">
                      {group.items.length}{" "}
                      {group.items.length === 1 ? "edição" : "edições"}
                    </Badge>
                  </div>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 text-muted-foreground transition-transform",
                      isCollapsed && "-rotate-90"
                    )}
                  />
                </button>

                {!isCollapsed && (
                  <div className="animate-fade-in divide-y divide-border/60">
                    {group.items.map((edition) => (
                      <div
                        key={edition.id}
                        className="flex items-center justify-between gap-4 px-5 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-foreground">
                                Nº {edition.editionNumber}
                              </span>
                              <Badge
                                variant={
                                  edition.status === "published"
                                    ? "success"
                                    : "secondary"
                                }
                              >
                                {edition.status === "published"
                                  ? "Publicada"
                                  : "Rascunho"}
                              </Badge>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {edition.title} · {formatDate(edition.publishedAt)}{" "}
                              · {edition.pageCount} págs
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {edition.status === "published" ? (
                            <Button variant="ghost" size="sm" asChild>
                              <Link href={`/edicao/${edition.id}`}>Abrir</Link>
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => publishEdition(edition.id)}
                            >
                              Publicar
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
