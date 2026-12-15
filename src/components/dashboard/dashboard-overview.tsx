"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  ShieldCheck,
  Upload,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useEditions } from "@/components/providers/editions-provider";
import {
  DEMO_RECENT_ACTIVITY,
  DEMO_TRAFFIC_SERIES,
  DEMO_TRANSPARENCY_INDICATORS,
} from "@/services/demo-data.service";
import { cn, formatDate, formatNumber } from "@/lib/utils";

export function DashboardOverview() {
  const { editions, publishedEditions, publishEdition } = useEditions();
  const [chartMetric, setChartMetric] = useState<"acessos" | "pesquisas">(
    "acessos"
  );

  const kpis = [
    {
      label: "Edições publicadas",
      value: 1478 + publishedEditions.length,
      delta: "+4,2%",
    },
    {
      label: "Documentos",
      value: 18935 + editions.length,
      delta: "+312",
    },
    {
      label: "Acessos",
      value: 94210,
      delta: "+11,8%",
    },
    {
      label: "Pesquisas",
      value: 28650,
      delta: "+8,4%",
    },
  ];

  const recentEditions = editions.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Cabeçalho direto ao ponto */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Visão Geral
          </h2>
          <p className="text-xs text-muted-foreground">
            Métricas demonstrativas · Alterações de teste são salvas localmente
          </p>
        </div>
        <Button size="sm" asChild>
          <Link href="/admin/upload">
            <Upload className="h-3.5 w-3.5" />
            Nova Edição
          </Link>
        </Button>
      </div>

      {/* Faixa limpa de 4 KPIs */}
      <div className="grid grid-cols-2 divide-y divide-border/70 rounded-xl border border-border bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="p-5">
            <p className="text-xs text-muted-foreground">{kpi.label}</p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-semibold tracking-tight text-foreground">
                {formatNumber(kpi.value)}
              </span>
              <span className="text-[11px] font-medium text-primary">
                {kpi.delta}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Gráfico único com alternância Acessos / Pesquisas */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-sm font-medium">
            {chartMetric === "acessos"
              ? "Acessos ao portal"
              : "Pesquisas realizadas"}
          </CardTitle>
          <div className="inline-flex rounded-md border border-border bg-zinc-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setChartMetric("acessos")}
              className={cn(
                "rounded px-2.5 py-1 font-medium transition-colors",
                chartMetric === "acessos"
                  ? "bg-white text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Acessos
            </button>
            <button
              type="button"
              onClick={() => setChartMetric("pesquisas")}
              className={cn(
                "rounded px-2.5 py-1 font-medium transition-colors",
                chartMetric === "pesquisas"
                  ? "bg-white text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Pesquisas
            </button>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={DEMO_TRAFFIC_SERIES}
                margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="metricFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#f4f4f5"
                />
                <XAxis
                  dataKey="period"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#71717a", fontSize: 11 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#71717a", fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#ffffff",
                    borderColor: "#e4e4e7",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey={chartMetric}
                  name={chartMetric === "acessos" ? "Acessos" : "Pesquisas"}
                  stroke="#1d4ed8"
                  strokeWidth={2}
                  fill="url(#metricFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Bloco inferior enxuto: Edições Recentes + Transparência/Atividade */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm font-medium">
              Últimas Edições
            </CardTitle>
            <Link
              href="/admin/jornais"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Ver todas
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-border/70">
              {recentEditions.map((edition) => (
                <div
                  key={edition.id}
                  className="flex items-center justify-between gap-4 px-5 py-3.5"
                >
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
                      {edition.title} · {formatDate(edition.publishedAt)}
                    </p>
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
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-sm font-medium">
                Transparência
              </CardTitle>
              <ShieldCheck className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent className="space-y-3.5">
              {DEMO_TRANSPARENCY_INDICATORS.map((item) => (
                <div key={item.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate text-muted-foreground">
                      {item.label}
                    </span>
                    <span className="font-mono font-medium text-foreground">
                      {item.value}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${item.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">
                Atividade Recente
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {DEMO_RECENT_ACTIVITY.slice(0, 3).map((item) => (
                <div key={item.id} className="flex items-start gap-2.5 text-xs">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary/80" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-foreground">
                      {item.action}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {item.timestamp}
                    </p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
