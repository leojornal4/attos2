import { NextResponse } from "next/server";
import {
  createAdminSupabaseClient,
  isAdminSupabaseConfigured,
} from "@/lib/supabase/admin";
import {
  getInMemoryTelemetry,
  type TelemetryEventRecord,
} from "@/lib/telemetry";
import { readPersistedAnalyticsEvents } from "@/lib/analytics-store";

// Dados demonstrativos de base para enriquecer o mapa e gráficos enquanto o volume real cresce
const DEMO_BI_EVENTS: TelemetryEventRecord[] = [
  {
    id: "demo-bi-1",
    kind: "search",
    query: "Pregão Eletrônico",
    category: "Licitação",
    resultsCount: 14,
    path: "/jornais",
    ip: "187.45.120.14",
    country: "BR",
    region: "RJ",
    city: "Itaguaí",
    latitude: -22.8522,
    longitude: -43.7753,
    deviceType: "Desktop",
    browser: "Chrome",
    os: "Windows",
    language: "pt-BR",
    screenResolution: "1920x1080",
    timezone: "America/Sao_Paulo",
    referrer: "Google",
    userAgent: "Chrome/131 Windows",
    createdAt: "2026-12-14T11:10:00-03:00",
  },
  {
    id: "demo-bi-2",
    kind: "search",
    query: "Nomeação Saúde",
    category: "Portaria",
    resultsCount: 8,
    path: "/jornais",
    ip: "177.82.41.90",
    country: "BR",
    region: "RJ",
    city: "Rio de Janeiro",
    latitude: -22.9068,
    longitude: -43.1729,
    deviceType: "Mobile",
    browser: "Safari",
    os: "iOS",
    language: "pt-BR",
    screenResolution: "390x844",
    timezone: "America/Sao_Paulo",
    referrer: "Acesso direto",
    userAgent: "Safari iOS",
    createdAt: "2026-12-14T10:42:00-03:00",
  },
  {
    id: "demo-bi-3",
    kind: "access",
    editionId: "ed-2026-1482",
    editionNumber: "1.550",
    editionTitle: "Edição nº 1.550 - Extra",
    path: "/edicao/ed-2026-1482",
    ip: "187.45.120.88",
    country: "BR",
    region: "RJ",
    city: "Itaguaí",
    latitude: -22.8522,
    longitude: -43.7753,
    deviceType: "Desktop",
    browser: "Edge",
    os: "Windows",
    language: "pt-BR",
    screenResolution: "1366x768",
    timezone: "America/Sao_Paulo",
    referrer: "Portal Prefeitura",
    userAgent: "Edge Windows",
    createdAt: "2026-12-14T10:15:00-03:00",
  },
  {
    id: "demo-bi-4",
    kind: "search",
    query: "Decreto IPTU 2026",
    category: "Decreto",
    resultsCount: 5,
    path: "/pesquisar",
    ip: "201.17.94.22",
    country: "BR",
    region: "SP",
    city: "São Paulo",
    latitude: -23.5505,
    longitude: -46.6333,
    deviceType: "Desktop",
    browser: "Chrome",
    os: "macOS",
    language: "pt-BR",
    screenResolution: "1440x900",
    timezone: "America/Sao_Paulo",
    referrer: "Google",
    userAgent: "Chrome macOS",
    createdAt: "2026-12-13T17:20:00-03:00",
  },
  {
    id: "demo-bi-5",
    kind: "access",
    editionId: "ed-2026-1481",
    editionNumber: "1.549",
    editionTitle: "Edição nº 1.549",
    path: "/edicao/ed-2026-1481",
    ip: "189.6.202.15",
    country: "BR",
    region: "DF",
    city: "Brasília",
    latitude: -15.7975,
    longitude: -47.8919,
    deviceType: "Desktop",
    browser: "Chrome",
    os: "Windows",
    language: "pt-BR",
    screenResolution: "1920x1080",
    timezone: "America/Sao_Paulo",
    referrer: "TCE / Controle",
    userAgent: "Chrome Windows",
    createdAt: "2026-12-13T15:05:00-03:00",
  },
  {
    id: "demo-bi-6",
    kind: "search",
    query: "Concurso Guarda Municipal",
    category: "Edital",
    resultsCount: 0,
    path: "/jornais",
    ip: "179.110.55.31",
    country: "BR",
    region: "MG",
    city: "Belo Horizonte",
    latitude: -19.9167,
    longitude: -43.9345,
    deviceType: "Mobile",
    browser: "Chrome",
    os: "Android",
    language: "pt-BR",
    screenResolution: "412x915",
    timezone: "America/Sao_Paulo",
    referrer: "WhatsApp",
    userAgent: "Chrome Android",
    createdAt: "2026-12-13T12:30:00-03:00",
  },
  {
    id: "demo-bi-7",
    kind: "search",
    query: "Extrato de Contrato",
    category: "Contrato",
    resultsCount: 19,
    path: "/jornais",
    ip: "177.22.14.77",
    country: "BR",
    region: "PR",
    city: "Curitiba",
    latitude: -25.4284,
    longitude: -49.2733,
    deviceType: "Desktop",
    browser: "Firefox",
    os: "Linux",
    language: "pt-BR",
    screenResolution: "1920x1080",
    timezone: "America/Sao_Paulo",
    referrer: "Acesso direto",
    userAgent: "Firefox Linux",
    createdAt: "2026-12-12T16:40:00-03:00",
  },
  {
    id: "demo-bi-8",
    kind: "access",
    editionId: "ed-2026-1482",
    editionNumber: "1.550",
    editionTitle: "Edição nº 1.550 - Extra",
    path: "/edicao/ed-2026-1482",
    ip: "187.45.120.41",
    country: "BR",
    region: "RJ",
    city: "Seropédica",
    latitude: -22.7439,
    longitude: -43.7075,
    deviceType: "Mobile",
    browser: "Chrome",
    os: "Android",
    language: "pt-BR",
    screenResolution: "360x800",
    timezone: "America/Sao_Paulo",
    referrer: "Instagram",
    userAgent: "Chrome Android",
    createdAt: "2026-12-12T09:10:00-03:00",
  },
  {
    id: "demo-bi-9",
    kind: "search",
    query: "Licitação Merenda Escolar",
    category: "Licitação",
    resultsCount: 6,
    path: "/jornais",
    ip: "191.32.78.101",
    country: "BR",
    region: "BA",
    city: "Salvador",
    latitude: -12.9714,
    longitude: -38.5014,
    deviceType: "Tablet",
    browser: "Safari",
    os: "iOS",
    language: "pt-BR",
    screenResolution: "768x1024",
    timezone: "America/Bahia",
    referrer: "Google",
    userAgent: "Safari iPad",
    createdAt: "2026-12-11T14:50:00-03:00",
  },
];

export async function GET(request: Request) {
  const url = new URL(request.url);
  const period = url.searchParams.get("period") || "all";
  let dbEvents: TelemetryEventRecord[] = [];
  let source: "supabase" | "live-local" = "live-local";

  if (isAdminSupabaseConfigured()) {
    try {
      const supabase = createAdminSupabaseClient();
      const [searchRes, accessRes] = await Promise.all([
        supabase
          .from("search_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(250),
        supabase
          .from("access_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(250),
      ]);

      if (!searchRes.error && !accessRes.error) {
        source = "supabase";
        const sEvents: TelemetryEventRecord[] = (searchRes.data ?? []).map(
          (row) => ({
            id: row.id as string,
            kind: "search",
            query: (row.query as string) ?? "",
            category: (row.category as string) ?? "Todos",
            resultsCount: (row.results_count as number) ?? 0,
            editionId: (row.edition_id as string | null) ?? undefined,
            path: "/jornais",
            ip: (row.ip_address as string) ?? "—",
            country: (row.country as string) ?? "BR",
            region: (row.region as string) ?? "RJ",
            city: (row.city as string) ?? "Itaguaí",
            latitude: (row.latitude as number) ?? -22.8522,
            longitude: (row.longitude as number) ?? -43.7753,
            deviceType: (row.device_type as string) ?? "Desktop",
            browser: (row.browser as string) ?? "Chrome",
            os: (row.os as string) ?? "Windows",
            language: (row.language as string) ?? "pt-BR",
            screenResolution: (row.screen_resolution as string) ?? "—",
            timezone: (row.timezone as string) ?? "America/Sao_Paulo",
            referrer: (row.referrer as string) ?? "Direto",
            userAgent: (row.user_agent as string) ?? "",
            createdAt: row.created_at as string,
          })
        );

        const aEvents: TelemetryEventRecord[] = (accessRes.data ?? []).map(
          (row) => ({
            id: row.id as string,
            kind: "access",
            editionId: (row.edition_id as string | null) ?? undefined,
            editionNumber: (row.edition_number as string | null) ?? undefined,
            editionTitle: (row.edition_title as string | null) ?? undefined,
            path: (row.path as string) ?? "/jornais",
            ip: (row.ip_address as string) ?? "—",
            country: (row.country as string) ?? "BR",
            region: (row.region as string) ?? "RJ",
            city: (row.city as string) ?? "Itaguaí",
            latitude: (row.latitude as number) ?? -22.8522,
            longitude: (row.longitude as number) ?? -43.7753,
            deviceType: (row.device_type as string) ?? "Desktop",
            browser: (row.browser as string) ?? "Chrome",
            os: (row.os as string) ?? "Windows",
            language: (row.language as string) ?? "pt-BR",
            screenResolution: (row.screen_resolution as string) ?? "—",
            timezone: (row.timezone as string) ?? "America/Sao_Paulo",
            referrer: (row.referrer as string) ?? "Direto",
            userAgent: (row.user_agent as string) ?? "",
            createdAt: row.created_at as string,
          })
        );

        dbEvents = [...sEvents, ...aEvents];
      }
    } catch {
      // Fallback para buffer em memória
    }
  }

  const persistedEvents = await readPersistedAnalyticsEvents();
  const memoryEvents = getInMemoryTelemetry();

  // Mescla eventos reais de todas as fontes (SQL + Supabase Storage + memória), sem dados fictícios!
  const dedupMap = new Map<string, TelemetryEventRecord>();
  for (const ev of [...dbEvents, ...persistedEvents, ...memoryEvents]) {
    if (!dedupMap.has(ev.id)) {
      dedupMap.set(ev.id, ev);
    }
  }
  const realEvents = Array.from(dedupMap.values());
  if (persistedEvents.length > 0 && isAdminSupabaseConfigured()) {
    source = "supabase";
  }

  const includesDemoBaseline = false;
  const nowMs = Date.now();
  const cutoffMs =
    period === "24h"
      ? nowMs - 24 * 60 * 60 * 1000
      : period === "7d"
      ? nowMs - 7 * 24 * 60 * 60 * 1000
      : period === "30d"
      ? nowMs - 30 * 24 * 60 * 60 * 1000
      : 0;

  const allEvents = realEvents
    .filter((e) => {
      if (cutoffMs === 0) return true;
      const t = new Date(e.createdAt).getTime();
      return Number.isFinite(t) && t >= cutoffMs;
    })
    .sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

  const searchEvents = allEvents.filter((e) => e.kind === "search");
  const accessEvents = allEvents.filter((e) => e.kind === "access");

  const uniqueIps = new Set(allEvents.map((e) => e.ip)).size;
  const uniqueCities = new Set(allEvents.map((e) => `${e.city}-${e.region}`))
    .size;
  const successfulSearches = searchEvents.filter(
    (e) => (e.resultsCount ?? 0) > 0
  ).length;
  const searchSuccessRate =
    searchEvents.length > 0
      ? Math.round((successfulSearches / searchEvents.length) * 100)
      : 100;

  // Agregação por Estado (UF) para o mapa
  const regionMap = new Map<
    string,
    { uf: string; searches: number; accesses: number; total: number }
  >();
  for (const e of allEvents) {
    const uf = (e.region || "RJ").toUpperCase();
    const cur = regionMap.get(uf) ?? { uf, searches: 0, accesses: 0, total: 0 };
    if (e.kind === "search") cur.searches += 1;
    else cur.accesses += 1;
    cur.total += 1;
    regionMap.set(uf, cur);
  }

  // Agregação por Cidade (pins no mapa)
  const cityMap = new Map<
    string,
    {
      city: string;
      region: string;
      latitude: number;
      longitude: number;
      searches: number;
      accesses: number;
      total: number;
      lastIp: string;
      topTerm: string;
    }
  >();
  for (const e of allEvents) {
    const key = `${e.city}|${e.region}`;
    const cur = cityMap.get(key) ?? {
      city: e.city,
      region: e.region,
      latitude: e.latitude,
      longitude: e.longitude,
      searches: 0,
      accesses: 0,
      total: 0,
      lastIp: e.ip,
      topTerm: e.query || e.editionTitle || "Consulta ao portal",
    };
    if (e.kind === "search") cur.searches += 1;
    else cur.accesses += 1;
    cur.total += 1;
    cityMap.set(key, cur);
  }

  // Edições mais visitadas
  const editionMap = new Map<
    string,
    {
      editionId: string;
      editionNumber: string;
      editionTitle: string;
      views: number;
      uniqueIps: Set<string>;
      lastAccess: string;
    }
  >();
  for (const e of accessEvents) {
    if (!e.editionId && !e.editionNumber) continue;
    const key = e.editionId || e.editionNumber || e.path;
    const cur = editionMap.get(key) ?? {
      editionId: e.editionId || "",
      editionNumber: e.editionNumber || "S/N",
      editionTitle: e.editionTitle || `Edição nº ${e.editionNumber ?? "—"}`,
      views: 0,
      uniqueIps: new Set<string>(),
      lastAccess: e.createdAt,
    };
    cur.views += 1;
    cur.uniqueIps.add(e.ip);
    editionMap.set(key, cur);
  }

  // Termos mais pesquisados
  const termMap = new Map<
    string,
    {
      term: string;
      category: string;
      count: number;
      totalResults: number;
      zeroCount: number;
    }
  >();
  for (const e of searchEvents) {
    if (!e.query) continue;
    const key = e.query.toLowerCase();
    const cur = termMap.get(key) ?? {
      term: e.query,
      category: e.category || "Todos",
      count: 0,
      totalResults: 0,
      zeroCount: 0,
    };
    cur.count += 1;
    cur.totalResults += e.resultsCount ?? 0;
    if ((e.resultsCount ?? 0) === 0) cur.zeroCount += 1;
    termMap.set(key, cur);
  }

  // Dispositivos, Navegadores, SO, Origens, Categorias, Timeline e Horários de Pico
  const deviceCount = new Map<string, number>();
  const browserCount = new Map<string, number>();
  const osCount = new Map<string, number>();
  const referrerCount = new Map<string, number>();
  const categoryCount = new Map<string, number>();
  const hourBuckets = Array.from({ length: 24 }, (_, hour) => ({
    hour: `${String(hour).padStart(2, "0")}h`,
    accesses: 0,
    searches: 0,
    total: 0,
  }));
  const dayMap = new Map<
    string,
    { date: string; label: string; accesses: number; searches: number; total: number }
  >();

  const normalizeReferrer = (raw?: string): string => {
    const val = (raw || "").trim();
    if (!val || /^acesso direto$|^direto$/i.test(val)) return "Acesso direto";
    if (/google\./i.test(val)) return "Google";
    if (/whatsapp|wa\.me/i.test(val)) return "WhatsApp";
    if (/instagram|facebook|fb\./i.test(val)) return "Redes Sociais";
    if (/itaguai\.rj\.gov\.br/i.test(val)) return "Portal Prefeitura";
    if (/attos2\.vercel\.app|localhost/i.test(val)) return "Navegação interna";
    try {
      return new URL(val).hostname.replace(/^www\./, "");
    } catch {
      return val.slice(0, 32);
    }
  };

  for (const e of allEvents) {
    deviceCount.set(e.deviceType || "Desktop", (deviceCount.get(e.deviceType || "Desktop") ?? 0) + 1);
    browserCount.set(e.browser || "Outro", (browserCount.get(e.browser || "Outro") ?? 0) + 1);
    osCount.set(e.os || "Outro", (osCount.get(e.os || "Outro") ?? 0) + 1);
    const refLabel = normalizeReferrer(e.referrer);
    referrerCount.set(refLabel, (referrerCount.get(refLabel) ?? 0) + 1);
    if (e.kind === "search" && e.category && e.category !== "Todos") {
      categoryCount.set(e.category, (categoryCount.get(e.category) ?? 0) + 1);
    }

    const dt = new Date(e.createdAt);
    if (!Number.isNaN(dt.getTime())) {
      const brDate = new Date(dt.getTime() - 3 * 60 * 60 * 1000);
      const h = brDate.getUTCHours();
      if (hourBuckets[h]) {
        if (e.kind === "search") hourBuckets[h].searches += 1;
        else hourBuckets[h].accesses += 1;
        hourBuckets[h].total += 1;
      }
      const key = brDate.toISOString().slice(0, 10);
      const label = `${key.slice(8, 10)}/${key.slice(5, 7)}`;
      const curDay = dayMap.get(key) ?? {
        date: key,
        label,
        accesses: 0,
        searches: 0,
        total: 0,
      };
      if (e.kind === "search") curDay.searches += 1;
      else curDay.accesses += 1;
      curDay.total += 1;
      dayMap.set(key, curDay);
    }
  }

  const timeline = Array.from(dayMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-30);

  const sortedTerms = Array.from(termMap.values())
    .map((item) => ({
      term: item.term,
      category: item.category,
      count: item.count,
      avgResults: Math.round(item.totalResults / item.count),
      zeroCount: item.zeroCount,
    }))
    .sort((a, b) => b.count - a.count);

  return NextResponse.json({
    source,
    period,
    lastUpdatedAt: new Date().toISOString(),
    realEventsCount: realEvents.length,
    includesDemoBaseline,
    kpis: {
      totalEvents: allEvents.length,
      totalAccesses: accessEvents.length,
      totalSearches: searchEvents.length,
      uniqueIps,
      uniqueCities,
      uniqueRegions: regionMap.size,
      uniqueEditionsViewed: editionMap.size,
      searchSuccessRate,
    },
    timeline,
    byHour: hourBuckets,
    byRegion: Array.from(regionMap.values()).sort((a, b) => b.total - a.total),
    byCity: Array.from(cityMap.values()).sort((a, b) => b.total - a.total),
    topEditions: Array.from(editionMap.values())
      .map((item) => ({
        editionId: item.editionId,
        editionNumber: item.editionNumber,
        editionTitle: item.editionTitle,
        views: item.views,
        uniqueVisitors: item.uniqueIps.size,
        lastAccess: item.lastAccess,
      }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 10),
    topSearchTerms: sortedTerms.slice(0, 15),
    zeroResultTerms: sortedTerms.filter((t) => t.zeroCount > 0).slice(0, 8),
    byDevice: Array.from(deviceCount.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value),
    byBrowser: Array.from(browserCount.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value),
    byOs: Array.from(osCount.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value),
    byReferrer: Array.from(referrerCount.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8),
    byCategory: Array.from(categoryCount.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value),
    recentEvents: allEvents.slice(0, 100),
  });
}
