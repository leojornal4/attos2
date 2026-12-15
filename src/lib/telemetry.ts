export interface ClientDeviceInfo {
  deviceType: "Desktop" | "Mobile" | "Tablet";
  browser: string;
  os: string;
}

export interface GeoInfo {
  ip: string;
  country: string;
  region: string; // UF (ex.: RJ, SP, MG)
  city: string;
  latitude: number;
  longitude: number;
}

export interface TelemetryEventRecord {
  id: string;
  kind: "search" | "access";
  query?: string;
  category?: string;
  resultsCount?: number;
  editionId?: string;
  editionNumber?: string;
  editionTitle?: string;
  path: string;
  ip: string;
  country: string;
  region: string;
  city: string;
  latitude: number;
  longitude: number;
  deviceType: string;
  browser: string;
  os: string;
  language: string;
  screenResolution: string;
  timezone: string;
  referrer: string;
  userAgent: string;
  createdAt: string;
}

export function parseUserAgent(ua: string): ClientDeviceInfo {
  const lower = ua.toLowerCase();

  let deviceType: "Desktop" | "Mobile" | "Tablet" = "Desktop";
  if (/ipad|tablet|playbook|silk/i.test(lower)) {
    deviceType = "Tablet";
  } else if (
    /mobile|iphone|ipod|android.*mobile|windows phone|blackberry/i.test(lower)
  ) {
    deviceType = "Mobile";
  }

  let browser = "Outro";
  if (lower.includes("edg/")) browser = "Edge";
  else if (lower.includes("opr/") || lower.includes("opera")) browser = "Opera";
  else if (lower.includes("chrome") && !lower.includes("edg/"))
    browser = "Chrome";
  else if (lower.includes("safari") && !lower.includes("chrome"))
    browser = "Safari";
  else if (lower.includes("firefox")) browser = "Firefox";

  let os = "Outro";
  if (lower.includes("windows")) os = "Windows";
  else if (lower.includes("android")) os = "Android";
  else if (lower.includes("iphone") || lower.includes("ipad")) os = "iOS";
  else if (lower.includes("mac os") || lower.includes("macintosh"))
    os = "macOS";
  else if (lower.includes("linux")) os = "Linux";

  return { deviceType, browser, os };
}

/**
 * Extrai IP e geolocalização a partir dos cabeçalhos HTTP (Vercel / Proxy / Cloudflare).
 * Em ambiente local (127.0.0.1 / ::1), usa Itaguaí - RJ como referência local identificável.
 */
export function extractGeoFromHeaders(headers: Headers): GeoInfo {
  const forwarded = headers.get("x-forwarded-for");
  const realIp = headers.get("x-real-ip");
  const rawIp = forwarded?.split(",")[0]?.trim() || realIp || "127.0.0.1";

  const isLocal =
    rawIp === "127.0.0.1" ||
    rawIp === "::1" ||
    rawIp.startsWith("::ffff:127.") ||
    rawIp.startsWith("192.168.") ||
    rawIp.startsWith("10.");

  const country = headers.get("x-vercel-ip-country") || "BR";
  const region =
    headers.get("x-vercel-ip-country-region") || (isLocal ? "RJ" : "RJ");
  const rawCity = headers.get("x-vercel-ip-city");
  const city = rawCity
    ? decodeURIComponent(rawCity)
    : isLocal
      ? "Itaguaí (Local)"
      : "Rio de Janeiro";

  const latHeader = Number(headers.get("x-vercel-ip-latitude"));
  const lngHeader = Number(headers.get("x-vercel-ip-longitude"));

  return {
    ip: rawIp,
    country,
    region: region.toUpperCase().slice(0, 2),
    city,
    latitude: Number.isFinite(latHeader) && latHeader !== 0 ? latHeader : -22.8522,
    longitude: Number.isFinite(lngHeader) && lngHeader !== 0 ? lngHeader : -43.7753,
  };
}

// Armazenamento em memória para telemetria em tempo real quando as tabelas ainda não existem no Supabase
const globalForTelemetry = globalThis as unknown as {
  __attosTelemetryBuffer?: TelemetryEventRecord[];
};

export function getInMemoryTelemetry(): TelemetryEventRecord[] {
  if (!globalForTelemetry.__attosTelemetryBuffer) {
    globalForTelemetry.__attosTelemetryBuffer = [];
  }
  return globalForTelemetry.__attosTelemetryBuffer;
}

export function pushInMemoryTelemetry(event: TelemetryEventRecord) {
  const buf = getInMemoryTelemetry();
  buf.unshift(event);
  if (buf.length > 500) buf.length = 500;
}
