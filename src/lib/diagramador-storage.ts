"use client";

import type {
  DiagramadorDocument,
  DiagramadorMetadata,
  DiagramadorSettings,
  ExpedienteData,
} from "@/types/diagramador";

const DB_NAME = "attos2_diagramador_db";
const DB_VERSION = 1;
const STORE_NAME = "projects";
const LAST_PROJECT_KEY = "attos2_diagramador_last_project_id";
const DEFAULT_TEMPLATE_ID = "__attos2_default_template__";
const API_URL = "/api/diagramador/storage";

export interface DiagramadorDefaultTemplate {
  savedAt: string;
  metadata: DiagramadorMetadata;
  settings: DiagramadorSettings;
  expediente: ExpedienteData;
}

export interface DiagramadorProject {
  id: string;
  name: string;
  editionNumber: string;
  createdAt: string;
  updatedAt: string;
  blocksCount: number;
  doc: DiagramadorDocument;
}

export interface DiagramadorProjectSummary {
  id: string;
  name: string;
  editionNumber: string;
  createdAt: string;
  updatedAt: string;
  blocksCount: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB não disponível neste navegador."));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Falha ao abrir banco local de projetos."));
  });
}

async function idbPut(record: unknown): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error("Falha ao gravar no IndexedDB."));
      };
    });
  } catch {
    // ignora falha de cache local se o navegador bloquear IndexedDB
  }
}

async function idbGet<T>(id: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as T | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error("Falha ao ler IndexedDB."));
      };
    });
  } catch {
    return null;
  }
}

async function idbGetAll(): Promise<DiagramadorProject[]> {
  try {
    const db = await openDb();
    return await new Promise<DiagramadorProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        db.close();
        const rows = (req.result as DiagramadorProject[] | undefined) ?? [];
        resolve(rows.filter((p) => p.id !== DEFAULT_TEMPLATE_ID));
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error("Falha ao listar IndexedDB."));
      };
    });
  } catch {
    return [];
  }
}

async function idbDelete(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error("Falha ao remover do IndexedDB."));
      };
    });
  } catch {
    // ignora
  }
}

async function pushProjectToServer(project: DiagramadorProject): Promise<void> {
  try {
    await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "project", project }),
    });
  } catch {
    // offline: mantém salvo no IndexedDB local
  }
}

async function pushTemplateToServer(
  template: DiagramadorDefaultTemplate
): Promise<void> {
  try {
    await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "template", template }),
    });
  } catch {
    // offline: mantém salvo no IndexedDB local
  }
}

let cloudSyncTimer: number | null = null;
let cloudSyncInFlight = false;
let pendingCloudProject: DiagramadorProject | null = null;

async function flushCloudProjectSync(): Promise<void> {
  if (cloudSyncInFlight || !pendingCloudProject) return;
  cloudSyncInFlight = true;
  const target = pendingCloudProject;
  pendingCloudProject = null;
  try {
    await pushProjectToServer(target);
  } finally {
    cloudSyncInFlight = false;
    if (pendingCloudProject) {
      void flushCloudProjectSync();
    }
  }
}

export async function saveDiagramadorProject(
  project: DiagramadorProject,
  options?: { immediateCloud?: boolean }
): Promise<void> {
  // 1. Grava instantaneamente no IndexedDB local (~20ms, zero travamento)
  await idbPut(project);

  // 2. Nuvem: imediato quando o usuário clica "Salvar" (Ctrl+S), ou agrupado a cada 15s no auto-save
  //    com trava single-flight para edições pesadas (30+ PDFs) nunca empilharem uploads!
  if (options?.immediateCloud) {
    if (cloudSyncTimer !== null && typeof window !== "undefined") {
      window.clearTimeout(cloudSyncTimer);
      cloudSyncTimer = null;
    }
    pendingCloudProject = project;
    await flushCloudProjectSync();
    return;
  }

  pendingCloudProject = project;
  if (typeof window !== "undefined") {
    if (cloudSyncTimer !== null) {
      window.clearTimeout(cloudSyncTimer);
    }
    cloudSyncTimer = window.setTimeout(() => {
      cloudSyncTimer = null;
      void flushCloudProjectSync();
    }, 15000);
  }
}

export async function getDiagramadorProject(
  id: string
): Promise<DiagramadorProject | null> {
  const [localProject, remoteProject] = await Promise.all([
    idbGet<DiagramadorProject>(id),
    (async (): Promise<DiagramadorProject | null> => {
      try {
        const res = await fetch(
          `${API_URL}?kind=project&id=${encodeURIComponent(id)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return null;
        const json = (await res.json()) as { project?: DiagramadorProject | null };
        return json.project ?? null;
      } catch {
        return null;
      }
    })(),
  ]);

  if (remoteProject && localProject) {
    // Mantém sempre a versão mais recente e sincroniza os dois lados
    if (remoteProject.updatedAt >= localProject.updatedAt) {
      void idbPut(remoteProject);
      return remoteProject;
    }
    void pushProjectToServer(localProject);
    return localProject;
  }

  if (remoteProject) {
    void idbPut(remoteProject);
    return remoteProject;
  }

  if (localProject) {
    void pushProjectToServer(localProject);
    return localProject;
  }

  return null;
}

export async function listDiagramadorProjects(): Promise<DiagramadorProjectSummary[]> {
  const [localRows, remoteSummaries] = await Promise.all([
    idbGetAll(),
    (async (): Promise<DiagramadorProjectSummary[]> => {
      try {
        const res = await fetch(`${API_URL}?kind=projects`, { cache: "no-store" });
        if (!res.ok) return [];
        const json = (await res.json()) as { projects?: DiagramadorProjectSummary[] };
        return Array.isArray(json.projects) ? json.projects : [];
      } catch {
        return [];
      }
    })(),
  ]);

  const byId = new Map<string, DiagramadorProjectSummary>();
  for (const r of remoteSummaries) {
    byId.set(r.id, r);
  }

  // Migração automática: qualquer projeto existente apenas no navegador local (ex.: Edge)
  // sobe automaticamente para o servidor/nuvem para ficar acessível no Chrome e em qualquer PC!
  for (const local of localRows) {
    const existing = byId.get(local.id);
    const localSummary: DiagramadorProjectSummary = {
      id: local.id,
      name: local.name,
      editionNumber: local.editionNumber,
      createdAt: local.createdAt,
      updatedAt: local.updatedAt,
      blocksCount: local.blocksCount ?? local.doc?.blocks?.length ?? 0,
    };
    if (!existing || local.updatedAt > existing.updatedAt) {
      byId.set(local.id, localSummary);
      void pushProjectToServer(local);
    }
  }

  return Array.from(byId.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
}

export async function deleteDiagramadorProject(id: string): Promise<void> {
  await Promise.all([
    idbDelete(id),
    fetch(`${API_URL}?kind=project&id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    }).catch(() => {}),
  ]);
}

export function getLastActiveProjectId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LAST_PROJECT_KEY);
  } catch {
    return null;
  }
}

export function setLastActiveProjectId(id: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LAST_PROJECT_KEY, id);
  } catch {
    // ignora
  }
}

export async function saveDefaultTemplate(
  template: DiagramadorDefaultTemplate
): Promise<void> {
  await Promise.all([
    idbPut({ id: DEFAULT_TEMPLATE_ID, ...template }),
    pushTemplateToServer(template),
  ]);
}

export async function getDefaultTemplate(): Promise<DiagramadorDefaultTemplate | null> {
  const [localRaw, remoteTpl] = await Promise.all([
    idbGet<DiagramadorDefaultTemplate & { id?: string }>(DEFAULT_TEMPLATE_ID),
    (async (): Promise<DiagramadorDefaultTemplate | null> => {
      try {
        const res = await fetch(`${API_URL}?kind=template`, { cache: "no-store" });
        if (!res.ok) return null;
        const json = (await res.json()) as {
          template?: DiagramadorDefaultTemplate | null;
        };
        const tpl = json.template;
        if (!tpl || !tpl.metadata || !tpl.settings || !tpl.expediente) return null;
        return tpl;
      } catch {
        return null;
      }
    })(),
  ]);

  const localTpl: DiagramadorDefaultTemplate | null =
    localRaw && localRaw.metadata && localRaw.settings && localRaw.expediente
      ? {
          savedAt: localRaw.savedAt,
          metadata: localRaw.metadata,
          settings: localRaw.settings,
          expediente: localRaw.expediente,
        }
      : null;

  if (remoteTpl && localTpl) {
    if ((remoteTpl.savedAt || "") >= (localTpl.savedAt || "")) {
      void idbPut({ id: DEFAULT_TEMPLATE_ID, ...remoteTpl });
      return remoteTpl;
    }
    void pushTemplateToServer(localTpl);
    return localTpl;
  }

  if (remoteTpl) {
    void idbPut({ id: DEFAULT_TEMPLATE_ID, ...remoteTpl });
    return remoteTpl;
  }

  if (localTpl) {
    // Sobe automaticamente o modelo padrão salvo no Edge para a nuvem!
    void pushTemplateToServer(localTpl);
    return localTpl;
  }

  return null;
}

export function createProjectId(): string {
  return `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
