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

export async function saveDiagramadorProject(
  project: DiagramadorProject
): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put(project);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Falha ao salvar projeto."));
    };
  });
}

export async function getDiagramadorProject(
  id: string
): Promise<DiagramadorProject | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(id);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as DiagramadorProject | undefined) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error("Falha ao carregar projeto."));
    };
  });
}

export async function listDiagramadorProjects(): Promise<DiagramadorProjectSummary[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      db.close();
      const rows = (req.result as DiagramadorProject[] | undefined) ?? [];
      const summaries = rows
        .filter((p) => p.id !== DEFAULT_TEMPLATE_ID)
        .map((p) => ({
          id: p.id,
          name: p.name,
          editionNumber: p.editionNumber,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          blocksCount: p.blocksCount ?? p.doc?.blocks?.length ?? 0,
        }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      resolve(summaries);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error("Falha ao listar projetos."));
    };
  });
}

export async function deleteDiagramadorProject(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Falha ao excluir projeto."));
    };
  });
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
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put({ id: DEFAULT_TEMPLATE_ID, ...template });
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Falha ao salvar modelo padrão."));
    };
  });
}

export async function getDefaultTemplate(): Promise<DiagramadorDefaultTemplate | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(DEFAULT_TEMPLATE_ID);
    req.onsuccess = () => {
      db.close();
      const raw = req.result as (DiagramadorDefaultTemplate & { id?: string }) | undefined;
      if (!raw || !raw.metadata || !raw.settings || !raw.expediente) {
        resolve(null);
        return;
      }
      resolve({
        savedAt: raw.savedAt,
        metadata: raw.metadata,
        settings: raw.settings,
        expediente: raw.expediente,
      });
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error("Falha ao ler modelo padrão."));
    };
  });
}

export function createProjectId(): string {
  return `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
