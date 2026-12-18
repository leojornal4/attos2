"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Download,
  ExternalLink,
  Globe,
  MapPin,
  Monitor,
  Printer,
  RefreshCw,
  Search,
  Smartphone,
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
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
} from "@/components/bi/brazil-interactive-map";
import type { TelemetryEventRecord } from "@/lib/telemetry";
import { formatNumber } from "@/lib/utils";

interface BiApiResponse {
  source: "supabase" | "live-local";
  realEventsCount: number;
  includesDemoBaseline: boolean;
  kpis: {
    totalEvents: number;
    totalAccesses: number;
    totalSearches: number;
    uniqueIps: number;
    uniqueCities: number;
    searchSuccessRate: number;
  };
  byRegion: { uf: string; searches: number; accesses: number; total: number }[];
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
  byDevice: { name: string; value: number }[];
  byBrowser: { name: string; value: number }[];
  recentEvents: TelemetryEventRecord[];
}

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
  const [selectedRegion, setSelectedRegion] = useState<string | null>(null);
  const [eventFilter, setEventFilter] = useState<"all" | "search" | "access">(
    "all"
  );

  const loadBi = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/analytics/bi", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as BiApiResponse;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBi();
  }, [loadBi]);

  const filteredEvents = useMemo(() => {
    if (!data) return [];
    return data.recentEvents.filter((evt) => {
      if (selectedRegion && evt.region !== selectedRegion) return false;
      if (eventFilter !== "all" && evt.kind !== eventFilter) return false;
      return true;
    });
  }, [data, selectedRegion, eventFilter]);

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
      <div className="py-16 text-center text-xs text-muted-foreground">
        Carregando inteligência de acessos e buscas…
      </div>
    );
  }

  if (!data) {
    return (
      <div className="py-16 text-center text-xs text-muted-foreground">
        Não foi possível carregar os dados de BI.
      </div>
    );
  }

  const maxEditionViews = Math.max(
    1,
    ...data.topEditions.map((e) => e.views)
  );

  return (
    <div className="space-y-6">
      {/* Cabeçalho + Ações de Relatório */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
              Business Intelligence — Acessos &amp; Pesquisas
            </h2>
            <Badge variant={data.source === "supabase" ? "success" : "default"}>
              {data.source === "supabase"
                ? `Supabase · ${data.realEventsCount} eventos reais`
                : `Tempo real local · ${data.realEventsCount} capturados`}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Geolocalização, IP, perfil tecnológico, edições mais visitadas e
            exportação de relatórios.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void loadBi()}
            disabled={loading}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Atualizar
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            Exportar CSV
          </Button>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Relatório PDF
          </Button>
        </div>
      </div>

      {/* Faixa de 5 KPIs */}
      <div className="grid grid-cols-2 divide-y divide-border/70 rounded-xl border border-border bg-white sm:grid-cols-5 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <p className="text-[11px] text-muted-foreground">Acessos</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground">
            {formatNumber(data.kpis.totalAccesses)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] text-muted-foreground">Pesquisas</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground">
            {formatNumber(data.kpis.totalSearches)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] text-muted-foreground">IPs únicos</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground">
            {formatNumber(data.kpis.uniqueIps)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] text-muted-foreground">Cidades</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground">
            {formatNumber(data.kpis.uniqueCities)}
          </p>
        </div>
        <div className="col-span-2 p-4 sm:col-span-1">
          <p className="text-[11px] text-muted-foreground">Taxa de sucesso</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-primary">
            {data.kpis.searchSuccessRate}%
          </p>
        </div>
      </div>

      {/* Mapa Interativo + Ranking por Região/Cidade */}
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle>Mapa Interativo de Origem</CardTitle>
              <CardDescription>
                Passe o mouse ou clique em um ponto/estado para filtrar o BI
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

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle>Cidades &amp; Regiões</CardTitle>
              <CardDescription>
                Origem geográfica das consultas
              </CardDescription>
            </div>
            <MapPin className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="space-y-3">
            {data.byCity.slice(0, 7).map((c) => {
              const pct = Math.max(
                8,
                Math.round((c.total / Math.max(1, data.kpis.totalEvents)) * 100)
              );
              const isSelected = selectedRegion === c.region;
              return (
                <button
                  key={`${c.city}-${c.region}`}
                  type="button"
                  onClick={() =>
                    setSelectedRegion(isSelected ? null : c.region)
                  }
                  className="block w-full space-y-1 text-left transition-opacity hover:opacity-85"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate font-medium text-foreground">
                      {c.city}{" "}
                      <span className="text-muted-foreground">({c.region})</span>
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {c.total} ({c.searches}b / {c.accesses}a)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Edições Mais Visitadas + Termos Mais Pesquisados */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Edições Mais Visitadas</CardTitle>
            <CardDescription>
              Ranking de acessos e visitantes únicos por edição oficial
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {data.topEditions.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Nenhum acesso registrado ainda.
              </p>
            ) : (
              data.topEditions.map((ed, idx) => (
                <div key={`${ed.editionId}-${idx}`} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        #{idx + 1}
                      </span>
                      <span className="truncate font-medium text-foreground">
                        {ed.editionTitle}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {ed.views}
                      </span>
                      {ed.editionId && (
                        <Link
                          href={`/edicao/${ed.editionId}`}
                          className="text-muted-foreground hover:text-primary"
                          title="Abrir edição"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{
                        width: `${Math.round((ed.views / maxEditionViews) * 100)}%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {ed.uniqueVisitors}{" "}
                    {ed.uniqueVisitors === 1 ? "IP único" : "IPs únicos"} ·
                    Último acesso {formatDateTime(ed.lastAccess)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Termos Mais Pesquisados</CardTitle>
              <CardDescription>
                Buscas frequentes e termos sem resultado no portal
              </CardDescription>
            </div>
            <Search className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Termo</TableHead>
                  <TableHead>Categoria</TableHead>
                  <TableHead className="text-right">Média res.</TableHead>
                  <TableHead className="text-right">Buscas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.topSearchTerms.map((item) => (
                  <TableRow key={item.term}>
                    <TableCell className="text-xs font-medium text-foreground">
                      {item.term}
                      {item.zeroCount > 0 && (
                        <Badge variant="warning" className="ml-2">
                          0 res.
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{item.category}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-muted-foreground">
                      {item.avgResults}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold text-foreground">
                      {item.count}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Perfil Tecnológico (Dispositivos + Navegadores) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle>Dispositivos</CardTitle>
              <CardDescription>Desktop vs Mobile vs Tablet</CardDescription>
            </div>
            <Smartphone className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.byDevice}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#f4f4f5"
                  />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#71717a", fontSize: 11 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#71717a", fontSize: 11 }}
                  />
                  <Tooltip />
                  <Bar
                    dataKey="value"
                    name="Eventos"
                    fill="#1d4ed8"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle>Navegadores</CardTitle>
              <CardDescription>Distribuição por navegador</CardDescription>
            </div>
            <Monitor className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.byBrowser}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#f4f4f5"
                  />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#71717a", fontSize: 11 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#71717a", fontSize: 11 }}
                  />
                  <Tooltip />
                  <Bar
                    dataKey="value"
                    name="Eventos"
                    fill="#3b82f6"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Auditoria Detalhada (IP, Região, Dispositivo, Navegador, SO, Resolução) */}
      <Card>
        <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <CardTitle>Registro Detalhado de Buscas e Acessos</CardTitle>
            <CardDescription>
              IP, cidade/UF, dispositivo, navegador, sistema operacional e
              resolução ({filteredEvents.length} registros)
            </CardDescription>
          </div>

          <div className="inline-flex rounded-md border border-border bg-zinc-50 p-0.5 text-xs print:hidden">
            {(["all", "search", "access"] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setEventFilter(type)}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  eventFilter === type
                    ? "bg-white text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {type === "all"
                  ? "Todos"
                  : type === "search"
                    ? "Buscas"
                    : "Acessos"}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data/Hora</TableHead>
                <TableHead>Evento</TableHead>
                <TableHead>Termo / Edição</TableHead>
                <TableHead>Região</TableHead>
                <TableHead>IP</TableHead>
                <TableHead>Dispositivo / Ambiente</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredEvents.slice(0, 25).map((evt) => (
                <TableRow key={evt.id}>
                  <TableCell className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                    {formatDateTime(evt.createdAt)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={evt.kind === "search" ? "default" : "success"}
                    >
                      {evt.kind === "search" ? "Busca" : "Acesso"}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-[220px] truncate text-xs font-medium text-foreground">
                    {evt.kind === "search"
                      ? `"${evt.query}" (${evt.resultsCount ?? 0} res.)`
                      : evt.editionTitle ?? evt.path}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {evt.city} — {evt.region}
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-[11px] text-foreground">
                    {evt.ip}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground">
                    {evt.deviceType} · {evt.browser} · {evt.os}
                    {evt.screenResolution !== "—"
                      ? ` · ${evt.screenResolution}`
                      : ""}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
