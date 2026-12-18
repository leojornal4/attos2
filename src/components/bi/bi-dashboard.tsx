"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  BookOpen,
  Clock,
  Compass,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Laptop,
  MapPin,
  Monitor,
  Printer,
  RefreshCw,
  Search,
  Smartphone,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BrazilInteractiveMap,
  type MapCityPoint,
  type MapRegionStat,
} from "@/components/bi/brazil-interactive-map";
import type { TelemetryEventRecord } from "@/lib/telemetry";
import { formatNumber } from "@/lib/utils";

type BiPeriod = "24h" | "7d" | "30d" | "all";

interface BiApiResponse {
  source: "supabase" | "live-local";
  period?: BiPeriod;
  lastUpdatedAt?: string;
  realEventsCount: number;
  includesDemoBaseline: boolean;
  kpis: {
    totalEvents: number;
    totalAccesses: number;
    totalSearches: number;
    uniqueIps: number;
    uniqueCities: number;
    uniqueRegions?: number;
    uniqueEditionsViewed?: number;
    searchSuccessRate: number;
  };
  timeline?: {
    date: string;
    label: string;
    accesses: number;
    searches: number;
    total: number;
  }[];
  byHour?: {
    hour: string;
    accesses: number;
    searches: number;
    total: number;
  }[];
  byRegion: MapRegionStat[];
  byCity: MapCityPoint[];
  topEditions: {
    editionId: string;
    editionNumber: string;
    editionTitle: string;
    views: number;
    uniqueVisitors: number;
    lastAccess: string;
  }[];
  topSearchTerms: {
    term: string;
    category: string;
    count: number;
    avgResults: number;
    zeroCount: number;
  }[];
  zeroResultTerms?: {
    term: string;
    category: string;
    count: number;
    avgResults: number;
    zeroCount: number;
  }[];
  byDevice: { name: string; value: number }[];
  byBrowser: { name: string; value: number }[];
  byOs?: { name: string; value: number }[];
  byReferrer?: { name: string; value: number }[];
  byCategory?: { name: string; value: number }[];
  recentEvents: TelemetryEventRecord[];
}

const PIE_COLORS = ["#2563eb", "#10b981", "#f59e0b", "#6366f1", "#ec4899"];

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function BiDashboard() {
  const [data, setData] = useState<BiApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<BiPeriod>("30d");
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [selectedRegion, setSelectedRegion] = useState<string | null>(null);
  const [eventFilter, setEventFilter] = useState<"all" | "search" | "access">(
    "all"
  );
  const [auditSearch, setAuditSearch] = useState("");

  const loadBi = useCallback(async (targetPeriod: BiPeriod = period) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/analytics/bi?period=${targetPeriod}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as BiApiResponse;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    void loadBi(period);
  }, [period, loadBi]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      void loadBi(period);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [autoRefresh, period, loadBi]);

  const filteredEvents = useMemo(() => {
    if (!data) return [];
    const q = auditSearch.trim().toLowerCase();
    return data.recentEvents.filter((e) => {
      if (selectedRegion && e.region.toUpperCase() !== selectedRegion) {
        return false;
      }
      if (eventFilter !== "all" && e.kind !== eventFilter) {
        return false;
      }
      if (q) {
        const hay = [
          e.query,
          e.editionTitle,
          e.editionNumber,
          e.city,
          e.region,
          e.ip,
          e.browser,
          e.os,
          e.referrer,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, selectedRegion, eventFilter, auditSearch]);

  const filteredCities = useMemo(() => {
    if (!data) return [];
    if (!selectedRegion) return data.byCity;
    return data.byCity.filter((c) => c.region.toUpperCase() === selectedRegion);
  }, [data, selectedRegion]);

  function handleExportCsv() {
    if (!data) return;
    const headers = [
      "Data/Hora",
      "Tipo",
      "Termo/Edição",
      "Categoria",
      "Resultados",
      "Cidade",
      "UF",
      "País",
      "IP",
      "Dispositivo",
      "Navegador",
      "SO",
      "Resolução",
      "Fuso",
      "Origem",
    ];

    const rows = filteredEvents.map((e) => [
      e.createdAt,
      e.kind === "search" ? "Busca" : "Acesso",
      e.kind === "search"
        ? e.query ?? ""
        : e.editionTitle ?? e.editionNumber ?? e.path,
      e.category ?? "",
      e.kind === "search" ? String(e.resultsCount ?? 0) : "1",
      e.city,
      e.region,
      e.country,
      e.ip,
      e.deviceType,
      e.browser,
      e.os,
      e.screenResolution,
      e.timezone,
      e.referrer,
    ]);

    const csvLines = [
      headers.join(";"),
      ...rows.map((r) =>
        r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")
      ),
    ];

    const blob = new Blob(["\uFEFF" + csvLines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `relatorio-bi-attos-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (loading && !data) {
    return (
      <div className="space-y-4 py-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-border bg-zinc-100/80"
            />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-72 animate-pulse rounded-2xl border border-border bg-zinc-100/80" />
          <div className="h-72 animate-pulse rounded-2xl border border-border bg-zinc-100/80" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <Card className="p-10 text-center">
        <p className="text-sm font-medium text-muted-foreground">
          Não foi possível carregar os dados de BI.
        </p>
        <Button size="sm" className="mt-3" onClick={() => void loadBi(period)}>
          Tentar novamente
        </Button>
      </Card>
    );
  }

  const totalEvents = Math.max(1, data.kpis.totalEvents);
  const maxEditionViews = Math.max(1, ...data.topEditions.map((e) => e.views));
  const maxCityTotal = Math.max(1, ...filteredCities.map((c) => c.total));
  const maxTermCount = Math.max(1, ...data.topSearchTerms.map((t) => t.count));
  const maxReferrer = Math.max(
    1,
    ...(data.byReferrer ?? []).map((r) => r.value)
  );
  const avgEventsPerVisitor =
    data.kpis.uniqueIps > 0
      ? (data.kpis.totalEvents / data.kpis.uniqueIps).toFixed(1)
      : "0.0";

  return (
    <div className="space-y-6">
      {/* CABEÇALHO EXECUTIVO + FILTROS DE PERÍODO + AÇÕES */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border/80 bg-white p-4 shadow-2xs sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
              Business Intelligence — Jornal Oficial
            </h2>
            <Badge
              variant={data.source === "supabase" ? "success" : "default"}
              className="gap-1.5"
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              {data.source === "supabase"
                ? `Supabase · ${formatNumber(data.realEventsCount)} eventos reais`
                : `Ao vivo · ${formatNumber(data.realEventsCount)} eventos reais`}
            </Badge>
            {selectedRegion && (
              <button
                type="button"
                onClick={() => setSelectedRegion(null)}
                className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
              >
                UF: {selectedRegion}
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Telemetria 100% real: mapa oficial IBGE (27 UFs), tendências temporais, buscas dos cidadãos, perfil tecnológico e auditoria.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {/* Seletor de Período */}
          <div className="inline-flex items-center rounded-xl border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-semibold">
            {(
              [
                { id: "24h", label: "24h" },
                { id: "7d", label: "7 dias" },
                { id: "30d", label: "30 dias" },
                { id: "all", label: "Tudo" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`rounded-lg px-2.5 py-1 transition ${
                  period === opt.id
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-500 hover:text-zinc-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button
            variant={autoRefresh ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setAutoRefresh((v) => !v)}
            className="h-8 rounded-xl text-xs"
            title="Atualizar automaticamente a cada 30 segundos"
          >
            <Activity
              className={`h-3.5 w-3.5 ${autoRefresh ? "text-emerald-600" : ""}`}
            />
            {autoRefresh ? "Auto 30s ON" : "Auto"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadBi(period)}
            disabled={loading}
            className="h-8 rounded-xl text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            className="h-8 rounded-xl text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </Button>
          <Button
            size="sm"
            onClick={() => window.print()}
            className="h-8 rounded-xl text-xs"
          >
            <Printer className="h-3.5 w-3.5" />
            PDF
          </Button>
        </div>
      </div>

      {/* AVISO AMIGÁVEL QUANDO AINDA NÃO HÁ EVENTOS NO PERÍODO */}
      {data.kpis.totalEvents === 0 && (
        <Card className="border-dashed border-blue-200 bg-blue-50/40">
          <CardContent className="flex flex-col items-center justify-between gap-3 py-5 sm:flex-row">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-blue-950">
                  BI operando em modo 100% real (sem dados simulados)
                </p>
                <p className="text-xs text-blue-800/80">
                  Abra o portal público em <code className="font-mono">/jornais</code>, faça uma busca ou abra uma edição e clique em <strong>Atualizar</strong> para ver os números reais aparecerem instantaneamente!
                </p>
              </div>
            </div>
            <Button size="sm" asChild className="shrink-0 rounded-xl">
              <Link href="/jornais" target="_blank">
                Abrir Portal Público
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* GRADE DE 6 KPIs EXECUTIVOS (SHADCN CARDS) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card className="tactile-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium">Total de Eventos</span>
              <Activity className="h-3.5 w-3.5 text-blue-600" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
              {formatNumber(data.kpis.totalEvents)}
            </p>
            <p className="mt-1 text-[10.5px] text-muted-foreground">
              {avgEventsPerVisitor} eventos / IP
            </p>
          </CardContent>
        </Card>

        <Card className="tactile-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium">Acessos</span>
              <Eye className="h-3.5 w-3.5 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
              {formatNumber(data.kpis.totalAccesses)}
            </p>
            <p className="mt-1 text-[10.5px] text-muted-foreground">
              {Math.round((data.kpis.totalAccesses / totalEvents) * 100)}% do tráfego
            </p>
          </CardContent>
        </Card>

        <Card className="tactile-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium">Pesquisas</span>
              <Search className="h-3.5 w-3.5 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
              {formatNumber(data.kpis.totalSearches)}
            </p>
            <p className="mt-1 text-[10.5px] text-emerald-700">
              {data.kpis.searchSuccessRate}% com resultados
            </p>
          </CardContent>
        </Card>

        <Card className="tactile-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium">IPs Únicos</span>
              <Users className="h-3.5 w-3.5 text-violet-600" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
              {formatNumber(data.kpis.uniqueIps)}
            </p>
            <p className="mt-1 text-[10.5px] text-muted-foreground">
              Visitantes distintos
            </p>
          </CardContent>
        </Card>

        <Card className="tactile-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium">Alcance IBGE</span>
              <MapPin className="h-3.5 w-3.5 text-rose-600" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
              {formatNumber(data.kpis.uniqueCities)}
            </p>
            <p className="mt-1 text-[10.5px] text-muted-foreground">
              cidades · {data.kpis.uniqueRegions ?? data.byRegion.length} UF(s)
            </p>
          </CardContent>
        </Card>

        <Card className="tactile-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium">Edições Lidas</span>
              <BookOpen className="h-3.5 w-3.5 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
              {formatNumber(
                data.kpis.uniqueEditionsViewed ?? data.topEditions.length
              )}
            </p>
            <p className="mt-1 text-[10.5px] text-muted-foreground">
              edições distintas
            </p>
          </CardContent>
        </Card>
      </div>

      {/* ABAS SHADCN UI PARA ORGANIZAÇÃO EXECUTIVA */}
      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="grid w-full max-w-xl grid-cols-4">
          <TabsTrigger value="overview">Visão Geral</TabsTrigger>
          <TabsTrigger value="content">Conteúdo &amp; Buscas</TabsTrigger>
          <TabsTrigger value="tech">Tecnologia</TabsTrigger>
          <TabsTrigger value="audit">
            Auditoria ({filteredEvents.length})
          </TabsTrigger>
        </TabsList>

        {/* ABA 1: VISÃO GERAL (MAPA IBGE + CIDADES + TENDÊNCIA + PICO HORÁRIO) */}
        <TabsContent value="overview" className="space-y-5">
          {/* Mapa Oficial IBGE + Ranking de Cidades */}
          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="text-sm font-bold">
                    Mapa Interativo Oficial (IBGE)
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Clique em qualquer um dos 27 estados para filtrar o painel inteiro
                  </CardDescription>
                </div>
                <Globe className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <BrazilInteractiveMap
                  cities={data.byCity}
                  regions={data.byRegion}
                  selectedRegion={selectedRegion}
                  onSelectRegion={setSelectedRegion}
                />
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="text-sm font-bold">
                    Cidades &amp; Estados (UF)
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {selectedRegion
                      ? `Filtrado por ${selectedRegion}`
                      : "Origem geográfica real das consultas"}
                  </CardDescription>
                </div>
                <MapPin className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent className="space-y-3">
                {filteredCities.length === 0 ? (
                  <p className="py-10 text-center text-xs text-muted-foreground">
                    Nenhuma cidade registrada neste filtro ainda.
                  </p>
                ) : (
                  filteredCities.slice(0, 10).map((city) => {
                    const pct = Math.round((city.total / maxCityTotal) * 100);
                    return (
                      <button
                        key={`${city.city}-${city.region}`}
                        type="button"
                        onClick={() =>
                          setSelectedRegion(
                            selectedRegion === city.region ? null : city.region
                          )
                        }
                        className="group block w-full space-y-1.5 rounded-lg p-1.5 text-left transition hover:bg-zinc-50"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-foreground group-hover:text-primary">
                            {city.city}{" "}
                            <span className="font-normal text-muted-foreground">
                              ({city.region})
                            </span>
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            <strong className="text-foreground">{city.total}</strong>{" "}
                            ({city.searches}b / {city.accesses}a)
                          </span>
                        </div>
                        <Progress value={pct} className="h-1.5" />
                      </button>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>

          {/* Tendência Temporal + Horários de Pico */}
          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="text-sm font-bold">
                    Evolução de Acessos &amp; Pesquisas
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Volume diário real no período selecionado
                  </CardDescription>
                </div>
                <TrendingUp className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                {(data.timeline ?? []).length === 0 ? (
                  <p className="py-14 text-center text-xs text-muted-foreground">
                    Aguardando primeiros eventos reais para desenhar a linha do tempo.
                  </p>
                ) : (
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={data.timeline}
                        margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="biAccessGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2563eb" stopOpacity={0.32} />
                            <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="biSearchGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.32} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#71717a" }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#71717a" }} />
                        <Tooltip
                          contentStyle={{
                            borderRadius: "12px",
                            border: "1px solid #e4e4e7",
                            fontSize: "12px",
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="accesses"
                          name="Acessos"
                          stroke="#2563eb"
                          strokeWidth={2}
                          fill="url(#biAccessGrad)"
                        />
                        <Area
                          type="monotone"
                          dataKey="searches"
                          name="Pesquisas"
                          stroke="#10b981"
                          strokeWidth={2}
                          fill="url(#biSearchGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="text-sm font-bold">
                    Horários de Pico (Brasília)
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Distribuição dos acessos por hora do dia (00h–23h)
                  </CardDescription>
                </div>
                <Clock className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.byHour ?? []}
                      margin={{ top: 8, right: 8, left: -22, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                      <XAxis
                        dataKey="hour"
                        interval={3}
                        tick={{ fontSize: 10, fill: "#71717a" }}
                      />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#71717a" }} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: "12px",
                          border: "1px solid #e4e4e7",
                          fontSize: "12px",
                        }}
                      />
                      <Bar
                        dataKey="total"
                        name="Eventos"
                        fill="#2563eb"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ABA 2: CONTEÚDO & BUSCAS */}
        <TabsContent value="content" className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold">
                  Edições Mais Visitadas
                </CardTitle>
                <CardDescription className="text-xs">
                  Ranking real das edições abertas no portal público
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.topEditions.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    Nenhuma edição aberta neste período.
                  </p>
                ) : (
                  data.topEditions.map((ed, idx) => (
                    <div
                      key={`${ed.editionId}-${ed.editionNumber}`}
                      className="space-y-1.5 rounded-xl border border-border/60 p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            #{idx + 1}
                          </Badge>
                          {ed.editionId ? (
                            <Link
                              href={`/edicao/${ed.editionId}`}
                              className="truncate font-semibold text-foreground hover:text-primary hover:underline"
                            >
                              {ed.editionTitle}
                            </Link>
                          ) : (
                            <span className="truncate font-semibold text-foreground">
                              {ed.editionTitle}
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-[11px] font-bold text-primary">
                          {ed.views}x · {ed.uniqueVisitors} IP(s)
                        </span>
                      </div>
                      <Progress
                        value={Math.round((ed.views / maxEditionViews) * 100)}
                        className="h-1.5"
                      />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <div className="space-y-5">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-bold">
                    Termos Mais Pesquisados
                  </CardTitle>
                  <CardDescription className="text-xs">
                    O que os cidadãos mais procuram no Jornal Oficial
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {data.topSearchTerms.length === 0 ? (
                    <p className="py-8 text-center text-xs text-muted-foreground">
                      Nenhuma pesquisa registrada neste período.
                    </p>
                  ) : (
                    data.topSearchTerms.slice(0, 8).map((item) => (
                      <div key={item.term} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="truncate font-semibold text-foreground">
                              {item.term}
                            </span>
                            <Badge variant="secondary" className="text-[10px]">
                              {item.category}
                            </Badge>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                            <strong className="text-foreground">{item.count}x</strong> · média{" "}
                            {item.avgResults} res.
                          </span>
                        </div>
                        <Progress
                          value={Math.round((item.count / maxTermCount) * 100)}
                          className="h-1.5"
                        />
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              {/* Lacunas de busca (0 resultados) */}
              {(data.zeroResultTerms ?? []).length > 0 && (
                <Card className="border-amber-200/80 bg-amber-50/30">
                  <CardHeader className="pb-2">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 text-amber-600" />
                      <CardTitle className="text-sm font-bold text-amber-950">
                        Buscas sem Resultado (Lacunas)
                      </CardTitle>
                    </div>
                    <CardDescription className="text-xs text-amber-800/80">
                      Termos procurados que retornaram 0 resultados — ótimo para melhorar indexação
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-1.5">
                    {(data.zeroResultTerms ?? []).map((t) => (
                      <Badge
                        key={t.term}
                        variant="secondary"
                        className="border border-amber-200 bg-white text-amber-900"
                      >
                        {t.term} ({t.zeroCount}x)
                      </Badge>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </TabsContent>

        {/* ABA 3: PERFIL TECNOLÓGICO & ORIGEM */}
        <TabsContent value="tech" className="space-y-5">
          <div className="grid gap-5 md:grid-cols-3">
            {/* Dispositivos (Donut Chart) */}
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-bold">Dispositivos</CardTitle>
                  <Smartphone className="h-4 w-4 text-muted-foreground" />
                </div>
                <CardDescription className="text-xs">
                  Desktop vs Mobile vs Tablet
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.byDevice.length === 0 ? (
                  <p className="py-10 text-center text-xs text-muted-foreground">
                    Sem dados ainda.
                  </p>
                ) : (
                  <>
                    <div className="h-44 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={data.byDevice}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={44}
                            outerRadius={68}
                            paddingAngle={3}
                          >
                            {data.byDevice.map((_, idx) => (
                              <Cell
                                key={idx}
                                fill={PIE_COLORS[idx % PIE_COLORS.length]}
                              />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-2 space-y-1.5">
                      {data.byDevice.map((d, idx) => (
                        <div
                          key={d.name}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="flex items-center gap-2 font-medium">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{
                                backgroundColor: PIE_COLORS[idx % PIE_COLORS.length],
                              }}
                            />
                            {d.name}
                          </span>
                          <span className="font-mono text-muted-foreground">
                            {d.value} ({Math.round((d.value / totalEvents) * 100)}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* Navegadores & Sistemas Operacionais */}
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-bold">
                    Navegadores &amp; SO
                  </CardTitle>
                  <Laptop className="h-4 w-4 text-muted-foreground" />
                </div>
                <CardDescription className="text-xs">
                  Perfil técnico dos visitantes
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Navegadores
                  </p>
                  {data.byBrowser.length === 0 ? (
                    <p className="text-xs text-muted-foreground">—</p>
                  ) : (
                    data.byBrowser.slice(0, 5).map((b) => (
                      <div key={b.name} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium">{b.name}</span>
                          <span className="font-mono text-muted-foreground">
                            {b.value}
                          </span>
                        </div>
                        <Progress
                          value={Math.round((b.value / totalEvents) * 100)}
                          className="h-1.5"
                        />
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2 border-t border-border/70 pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Sistemas Operacionais
                  </p>
                  {(data.byOs ?? []).length === 0 ? (
                    <p className="text-xs text-muted-foreground">—</p>
                  ) : (
                    (data.byOs ?? []).slice(0, 5).map((o) => (
                      <div key={o.name} className="flex justify-between text-xs">
                        <span className="font-medium">{o.name}</span>
                        <Badge variant="secondary" className="font-mono text-[10px]">
                          {o.value}
                        </Badge>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Origem do Tráfego (Referrers) */}
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-bold">
                    Origem do Tráfego
                  </CardTitle>
                  <Compass className="h-4 w-4 text-muted-foreground" />
                </div>
                <CardDescription className="text-xs">
                  De onde os cidadãos chegam ao portal
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {(data.byReferrer ?? []).length === 0 ? (
                  <p className="py-10 text-center text-xs text-muted-foreground">
                    Sem dados de origem ainda.
                  </p>
                ) : (
                  (data.byReferrer ?? []).map((r) => (
                    <div key={r.name} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="truncate font-medium">{r.name}</span>
                        <span className="font-mono text-muted-foreground">
                          {r.value}
                        </span>
                      </div>
                      <Progress
                        value={Math.round((r.value / maxReferrer) * 100)}
                        className="h-1.5"
                      />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ABA 4: AUDITORIA EM TEMPO REAL */}
        <TabsContent value="audit">
          <Card>
            <CardHeader className="flex flex-col justify-between gap-3 pb-3 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="text-sm font-bold">
                  Log de Auditoria em Tempo Real
                </CardTitle>
                <CardDescription className="text-xs">
                  Registro completo de cada acesso e pesquisa com IP, cidade, dispositivo e origem
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filtrar por IP, cidade, termo..."
                  className="h-8 w-52 text-xs"
                />
                <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-semibold">
                  {(
                    [
                      { id: "all", label: "Todos" },
                      { id: "search", label: "Buscas" },
                      { id: "access", label: "Acessos" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setEventFilter(f.id)}
                      className={`rounded-md px-2.5 py-1 transition ${
                        eventFilter === f.id
                          ? "bg-white text-zinc-900 shadow-2xs"
                          : "text-zinc-500"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data/Hora</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Termo / Edição</TableHead>
                      <TableHead>Localização</TableHead>
                      <TableHead>IP</TableHead>
                      <TableHead>Dispositivo</TableHead>
                      <TableHead>Origem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredEvents.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={7}
                          className="py-10 text-center text-xs text-muted-foreground"
                        >
                          Nenhum evento real encontrado com os filtros atuais.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredEvents.slice(0, 50).map((ev) => (
                        <TableRow key={ev.id}>
                          <TableCell className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                            {formatDateTime(ev.createdAt)}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={ev.kind === "search" ? "default" : "secondary"}
                              className="text-[10px]"
                            >
                              {ev.kind === "search" ? "Busca" : "Acesso"}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-[240px] truncate text-xs font-medium">
                            {ev.kind === "search"
                              ? `"${ev.query}" (${ev.resultsCount ?? 0} res.)`
                              : ev.editionTitle ?? ev.editionNumber ?? ev.path}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs">
                            {ev.city} —{" "}
                            <span className="font-semibold">{ev.region}</span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                            {ev.ip}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              {ev.deviceType === "Mobile" ? (
                                <Smartphone className="h-3 w-3" />
                              ) : (
                                <Monitor className="h-3 w-3" />
                              )}
                              {ev.browser} · {ev.os}
                            </span>
                          </TableCell>
                          <TableCell className="max-w-[140px] truncate text-[11px] text-muted-foreground">
                            {ev.referrer}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
