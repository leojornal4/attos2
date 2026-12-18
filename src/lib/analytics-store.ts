import fs from "fs/promises";
import path from "path";
import {
  createAdminSupabaseClient,
  isAdminSupabaseConfigured,
} from "@/lib/supabase/admin";
import type { TelemetryEventRecord } from "@/lib/telemetry";

const BUCKET = "official-editions";
const STORAGE_PATH = "analytics-store/events.json";
const LOCAL_FILE = path.join(
  process.cwd(),
  ".attos-data",
  "analytics",
  "events.json"
);
const MAX_STORED_EVENTS = 2000;

export async function readPersistedAnalyticsEvents(): Promise<TelemetryEventRecord[]> {
  // 1. Supabase Storage (funciona 100% na Vercel e em qualquer máquina)
  if (isAdminSupabaseConfigured()) {
    try {
      const supabase = createAdminSupabaseClient();
      const { data, error } = await supabase.storage
        .from(BUCKET)
        .download(STORAGE_PATH);
      if (!error && data) {
        const text = await data.text();
        const parsed = JSON.parse(text) as unknown;
        if (Array.isArray(parsed)) {
          return parsed as TelemetryEventRecord[];
        }
      }
    } catch {
      // fallback local
    }
  }

  // 2. Fallback local em disco (desenvolvimento)
  try {
    const raw = await fs.readFile(LOCAL_FILE, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed as TelemetryEventRecord[];
    }
  } catch {
    // ainda não existe
  }

  return [];
}

export async function appendPersistedAnalyticsEvent(
  event: TelemetryEventRecord
): Promise<boolean> {
  const existing = await readPersistedAnalyticsEvents();
  const next = [event, ...existing.filter((e) => e.id !== event.id)].slice(
    0,
    MAX_STORED_EVENTS
  );
  const payload = JSON.stringify(next);

  let savedCloud = false;
  if (isAdminSupabaseConfigured()) {
    try {
      const supabase = createAdminSupabaseClient();
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(STORAGE_PATH, Buffer.from(payload, "utf8"), {
          contentType: "application/json",
          upsert: true,
        });
      if (!error) savedCloud = true;
    } catch {
      // ignora
    }
  }

  // Espelho local (ignora em ambientes read-only como Vercel)
  try {
    await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
    await fs.writeFile(LOCAL_FILE, payload, "utf8");
  } catch {
    // ignora na Vercel
  }

  return savedCloud;
}
