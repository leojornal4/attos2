import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import {
  createAdminSupabaseClient,
  isAdminSupabaseConfigured,
} from "@/lib/supabase/admin";

export const runtime = "nodejs";

const BUCKET = "official-editions";
const PREFIX = "diagramador-store";
const LOCAL_ROOT = path.join(process.cwd(), ".attos-data", "diagramador");

interface ProjectSummary {
  id: string;
  name: string;
  editionNumber: string;
  createdAt: string;
  updatedAt: string;
  blocksCount: number;
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
}

async function readJson(relPath: string): Promise<unknown | null> {
  // 1. Tenta Supabase Storage (funciona na Vercel e entre todos os navegadores/PCs)
  if (isAdminSupabaseConfigured()) {
    try {
      const supabase = createAdminSupabaseClient();
      const { data, error } = await supabase.storage
        .from(BUCKET)
        .download(`${PREFIX}/${relPath}`);
      if (!error && data) {
        const text = await data.text();
        return JSON.parse(text);
      }
    } catch {
      // cai para fallback local
    }
  }

  // 2. Fallback local em disco (.attos-data/diagramador/) para desenvolvimento offline
  try {
    const fullPath = path.join(LOCAL_ROOT, relPath);
    const raw = await fs.readFile(fullPath, "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function writeJson(relPath: string, payload: unknown): Promise<"cloud" | "local"> {
  const serialized = JSON.stringify(payload);
  let savedCloud = false;

  // 1. Grava no Supabase Storage (nuvem compartilhada)
  if (isAdminSupabaseConfigured()) {
    try {
      const supabase = createAdminSupabaseClient();
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(`${PREFIX}/${relPath}`, Buffer.from(serialized, "utf8"), {
          contentType: "application/json; charset=utf-8",
          upsert: true,
        });
      if (!error) {
        savedCloud = true;
      }
    } catch {
      // segue para fallback local
    }
  }

  // 2. Também grava espelho local em dev (se o sistema de arquivos permitir escrita)
  try {
    const fullPath = path.join(LOCAL_ROOT, relPath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, serialized, "utf8");
  } catch {
    // Em produção (Vercel) o disco é somente leitura — ok se salvou no Supabase
  }

  return savedCloud ? "cloud" : "local";
}

async function removeJson(relPath: string): Promise<void> {
  if (isAdminSupabaseConfigured()) {
    try {
      const supabase = createAdminSupabaseClient();
      await supabase.storage.from(BUCKET).remove([`${PREFIX}/${relPath}`]);
    } catch {
      // ignora
    }
  }

  try {
    await fs.unlink(path.join(LOCAL_ROOT, relPath));
  } catch {
    // ignora
  }
}

async function readProjectsIndex(): Promise<ProjectSummary[]> {
  const data = await readJson("projects-index.json");
  return Array.isArray(data) ? (data as ProjectSummary[]) : [];
}

async function writeProjectsIndex(list: ProjectSummary[]): Promise<void> {
  const sorted = [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  await writeJson("projects-index.json", sorted);
}

/**
 * GET /api/diagramador/storage?kind=template
 * GET /api/diagramador/storage?kind=projects
 * GET /api/diagramador/storage?kind=project&id=<id>
 */
export async function GET(req: NextRequest) {
  const kind = req.nextUrl.searchParams.get("kind");

  if (kind === "template") {
    const template = await readJson("default-template.json");
    return NextResponse.json({ template });
  }

  if (kind === "projects") {
    const projects = await readProjectsIndex();
    return NextResponse.json({ projects });
  }

  if (kind === "project") {
    const id = sanitizeId(req.nextUrl.searchParams.get("id") || "");
    if (!id) {
      return NextResponse.json({ error: "ID inválido." }, { status: 400 });
    }
    const project = await readJson(`projects/${id}.json`);
    return NextResponse.json({ project });
  }

  return NextResponse.json({ error: "Parâmetro kind inválido." }, { status: 400 });
}

/**
 * POST /api/diagramador/storage
 * body: { kind: "template", template } | { kind: "project", project }
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      kind?: string;
      template?: unknown;
      project?: {
        id: string;
        name: string;
        editionNumber: string;
        createdAt: string;
        updatedAt: string;
        blocksCount?: number;
        doc?: { blocks?: unknown[] };
      };
    };

    if (body.kind === "template" && body.template) {
      const target = await writeJson("default-template.json", body.template);
      return NextResponse.json({ ok: true, target });
    }

    if (body.kind === "project" && body.project?.id) {
      const safeId = sanitizeId(body.project.id);
      if (!safeId) {
        return NextResponse.json({ error: "ID inválido." }, { status: 400 });
      }
      const target = await writeJson(`projects/${safeId}.json`, body.project);

      const index = await readProjectsIndex();
      const summary: ProjectSummary = {
        id: safeId,
        name: body.project.name || "Edição sem nome",
        editionNumber: body.project.editionNumber || "",
        createdAt: body.project.createdAt || new Date().toISOString(),
        updatedAt: body.project.updatedAt || new Date().toISOString(),
        blocksCount:
          body.project.blocksCount ?? body.project.doc?.blocks?.length ?? 0,
      };
      const filtered = index.filter((p) => p.id !== safeId);
      filtered.unshift(summary);
      await writeProjectsIndex(filtered);

      return NextResponse.json({ ok: true, target });
    }

    return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao salvar.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * DELETE /api/diagramador/storage?kind=project&id=<id>
 */
export async function DELETE(req: NextRequest) {
  const kind = req.nextUrl.searchParams.get("kind");
  const id = sanitizeId(req.nextUrl.searchParams.get("id") || "");

  if (kind === "project" && id) {
    await removeJson(`projects/${id}.json`);
    const index = await readProjectsIndex();
    await writeProjectsIndex(index.filter((p) => p.id !== id));
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
}
