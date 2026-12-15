"use client";

interface TrackPayload {
  kind: "search" | "access";
  query?: string;
  category?: string;
  resultsCount?: number;
  editionId?: string;
  editionNumber?: string;
  editionTitle?: string;
  path?: string;
}

/**
 * Envia telemetria leve (sem travar a UI) com resolução de tela, idioma, fuso e referrer.
 * IP, região, cidade, navegador e SO são enriquecidos automaticamente no servidor.
 */
export function trackAnalyticsEvent(payload: TrackPayload) {
  if (typeof window === "undefined") return;

  const body = {
    ...payload,
    path: payload.path ?? window.location.pathname,
    language: navigator.language || "pt-BR",
    screenResolution: `${window.screen.width}x${window.screen.height}`,
    timezone:
      Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo",
    referrer: document.referrer || "Acesso direto",
  };

  void fetch("/api/analytics/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {
    // Nunca interrompe a navegação do cidadão
  });
}
