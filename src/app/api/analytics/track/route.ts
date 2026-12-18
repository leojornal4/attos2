import { NextResponse } from "next/server";
import {
  createAdminSupabaseClient,
  isAdminSupabaseConfigured,
} from "@/lib/supabase/admin";
import {
  extractGeoFromHeaders,
  parseUserAgent,
  pushInMemoryTelemetry,
  type TelemetryEventRecord,
} from "@/lib/telemetry";
import { appendPersistedAnalyticsEvent } from "@/lib/analytics-store";

function isUuid(value?: string): boolean {
  if (!value) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

/**
 * Registra eventos reais de busca e visualização de edições com IP, geolocalização,
 * dispositivo, navegador, sistema operacional, resolução e origem.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      kind?: "search" | "access";
      query?: string;
      category?: string;
      resultsCount?: number;
      editionId?: string;
      editionNumber?: string;
      editionTitle?: string;
      path?: string;
      language?: string;
      screenResolution?: string;
      timezone?: string;
      referrer?: string;
    };

    const kind = body.kind === "search" ? "search" : "access";
    const headers = request.headers;
    const ua = headers.get("user-agent") || "Desconhecido";
    const geo = extractGeoFromHeaders(headers);
    const device = parseUserAgent(ua);

    const record: TelemetryEventRecord = {
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      kind,
      query: body.query?.trim().slice(0, 200),
      category: body.category || "Todos",
      resultsCount:
        typeof body.resultsCount === "number" ? body.resultsCount : 0,
      editionId: body.editionId,
      editionNumber: body.editionNumber,
      editionTitle: body.editionTitle,
      path: body.path || "/jornais",
      ip: geo.ip,
      country: geo.country,
      region: geo.region,
      city: geo.city,
      latitude: geo.latitude,
      longitude: geo.longitude,
      deviceType: device.deviceType,
      browser: device.browser,
      os: device.os,
      language: body.language || headers.get("accept-language")?.split(",")[0] || "pt-BR",
      screenResolution: body.screenResolution || "—",
      timezone: body.timezone || "America/Sao_Paulo",
      referrer: body.referrer || headers.get("referer") || "Acesso direto",
      userAgent: ua,
      createdAt: new Date().toISOString(),
    };

    // Mantém buffer em tempo real + persiste no Supabase Storage (100% confiável na Vercel!)
    pushInMemoryTelemetry(record);
    await appendPersistedAnalyticsEvent(record);

    // Persiste no Supabase se configurado e tabelas disponíveis
    if (isAdminSupabaseConfigured()) {
      try {
        const supabase = createAdminSupabaseClient();
        const { data: org } = await supabase
          .from("organizations")
          .select("id")
          .eq("active", true)
          .limit(1)
          .maybeSingle();

        if (org?.id) {
          const validEditionUuid = isUuid(record.editionId)
            ? record.editionId
            : null;

          if (kind === "search" && record.query) {
            await supabase.from("search_logs").insert({
              organization_id: org.id,
              edition_id: validEditionUuid,
              query: record.query,
              category: record.category,
              results_count: record.resultsCount ?? 0,
              ip_address: record.ip,
              country: record.country,
              region: record.region,
              city: record.city,
              latitude: record.latitude,
              longitude: record.longitude,
              user_agent: record.userAgent,
              device_type: record.deviceType,
              browser: record.browser,
              os: record.os,
              language: record.language,
              screen_resolution: record.screenResolution,
              timezone: record.timezone,
              referrer: record.referrer,
            });
          } else if (kind === "access") {
            await supabase.from("access_logs").insert({
              organization_id: org.id,
              edition_id: validEditionUuid,
              edition_title: record.editionTitle,
              edition_number: record.editionNumber,
              path: record.path,
              ip_address: record.ip,
              country: record.country,
              region: record.region,
              city: record.city,
              latitude: record.latitude,
              longitude: record.longitude,
              user_agent: record.userAgent,
              device_type: record.deviceType,
              browser: record.browser,
              os: record.os,
              language: record.language,
              screen_resolution: record.screenResolution,
              timezone: record.timezone,
              referrer: record.referrer,
            });
          }
        }
      } catch {
        // Silencioso se o SQL ainda não foi aplicado no Supabase
      }
    }

    return NextResponse.json({ ok: true, id: record.id });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
