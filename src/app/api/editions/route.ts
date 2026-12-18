import { NextResponse } from "next/server";
import {
  createAdminSupabaseClient,
  isAdminSupabaseConfigured,
} from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { PdfPageText } from "@/lib/pdf-processor";

function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function formatBytesLabel(bytes: number | null): string | undefined {
  if (!bytes || bytes <= 0) return undefined;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function GET(request: Request) {
  if (!isAdminSupabaseConfigured()) {
    return NextResponse.json({
      source: "demo",
      tablesReady: false,
      reason: "Variáveis do Supabase não configuradas.",
      editions: [],
    });
  }

  try {
    const url = new URL(request.url);
    const isLight = url.searchParams.get("light") === "1";
    const supabase = createAdminSupabaseClient();

    const selectColumns = isLight
      ? `
        id,
        edition_number,
        year,
        title,
        summary,
        status,
        published_at,
        page_count,
        storage_path,
        cover_url,
        file_name,
        file_size_bytes,
        act_tags,
        file_hash,
        organizations ( name )
      `
      : `
        id,
        edition_number,
        year,
        title,
        summary,
        status,
        published_at,
        page_count,
        storage_path,
        cover_url,
        file_name,
        file_size_bytes,
        act_tags,
        file_hash,
        organizations ( name ),
        edition_pages ( page_number, content )
      `;

    const { data: rows, error } = await supabase
      .from("editions")
      .select(selectColumns)
      .order("published_at", { ascending: false })
      .limit(100);

    if (error) {
      return NextResponse.json({
        source: "demo",
        tablesReady: false,
        reason: error.message,
        editions: [],
      });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const editions = ((rows ?? []) as any[]).map((row) => {
      const orgRel = row.organizations as unknown as
        | { name?: string }
        | { name?: string }[]
        | null;
      const orgName = Array.isArray(orgRel)
        ? orgRel[0]?.name
        : orgRel?.name;

      const pagesRel = (row.edition_pages ?? []) as unknown as {
        page_number: number;
        content: string;
      }[];

      const pagesText: PdfPageText[] = isLight
        ? []
        : pagesRel
            .sort((a, b) => a.page_number - b.page_number)
            .map((p) => ({ page: p.page_number, text: p.content }));

      let pdfUrl: string | undefined;
      if (row.storage_path) {
        const sp = row.storage_path as string;
        if (sp.startsWith("http://") || sp.startsWith("https://")) {
          pdfUrl = sp;
        } else {
          const { data: publicUrlData } = supabase.storage
            .from("official-editions")
            .getPublicUrl(sp);
          pdfUrl = publicUrlData.publicUrl;
        }
      }

      return {
        id: row.id as string,
        organizationName: orgName ?? "Prefeitura Municipal de Itaguaí",
        editionNumber: row.edition_number as string,
        year: row.year as number,
        title: row.title as string,
        summary: (row.summary as string | null) ?? "",
        status: row.status as "draft" | "scheduled" | "published" | "archived",
        publishedAt:
          (row.published_at as string | null) ?? new Date().toISOString(),
        pageCount: (row.page_count as number | null) ?? 1,
        documentsCount: (row.page_count as number | null) ?? 1,
        viewsCount: 0,
        hashPreview: ((row.file_hash as string | null) ?? (row.id as string)).slice(0, 8),
        isDemo: true as const,
        pdfUrl,
        coverUrl: (row.cover_url as string | null) ?? undefined,
        fileName: (row.file_name as string | null) ?? undefined,
        fileSizeLabel: formatBytesLabel(row.file_size_bytes as number | null),
        pagesText,
      };
    });

    return NextResponse.json(
      {
        source: "supabase",
        tablesReady: true,
        light: isLight,
        editions,
      },
      {
        headers: isLight
          ? {
              "Cache-Control": "public, s-maxage=30, stale-while-revalidate=300",
            }
          : {
              "Cache-Control": "public, s-maxage=15, stale-while-revalidate=120",
            },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        source: "demo",
        tablesReady: false,
        reason: err instanceof Error ? err.message : "Erro ao consultar Supabase.",
        editions: [],
      },
      { status: 200 }
    );
  }
}

export async function POST(request: Request) {
  if (!isAdminSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase não configurado no servidor." },
      { status: 503 }
    );
  }

  try {
    // Exige sessão administrativa autenticada no Supabase Auth
    const authClient = await createServerSupabaseClient();
    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Autenticação administrativa necessária para publicar edições." },
        { status: 401 }
      );
    }

    const supabase = createAdminSupabaseClient();

    const body = (await request.json()) as {
      editionNumber?: string;
      organizationName?: string;
      title?: string;
      summary?: string;
      status?: string;
      publishedAt?: string;
      pageCount?: number;
      storagePath?: string | null;
      coverUrl?: string | null;
      fileName?: string | null;
      fileSizeBytes?: number | null;
      pagesText?: PdfPageText[];
      actTags?: string[];
    };

    const editionNumber = String(body.editionNumber ?? "").trim();
    const organizationName =
      String(body.organizationName ?? "").trim() ||
      "Prefeitura Municipal de Itaguaí";
    const title = String(body.title ?? "").trim();
    const summary = String(body.summary ?? "").trim();
    const status = body.status === "draft" ? "draft" : "published";
    const publishedAt = body.publishedAt || new Date().toISOString();
    const pageCount = Number(body.pageCount ?? 1) || 1;
    const storagePath = body.storagePath ?? null;
    const coverUrl = body.coverUrl ?? null;
    const fileName = body.fileName ?? null;
    const fileSizeBytes = body.fileSizeBytes ?? null;
    const pagesText = Array.isArray(body.pagesText) ? body.pagesText : [];
    const actTags = Array.isArray(body.actTags) ? body.actTags : [];

    if (!editionNumber || !title) {
      return NextResponse.json(
        { error: "Número da edição e título são obrigatórios." },
        { status: 400 }
      );
    }

    const year = new Date(publishedAt).getFullYear() || 2026;

    // 1. Localizar ou criar a organização
    const orgSlug = slugify(organizationName) || "organizacao-padrao";
    let organizationId: string | null = null;

    const { data: existingOrg } = await supabase
      .from("organizations")
      .select("id")
      .eq("slug", orgSlug)
      .maybeSingle();

    if (existingOrg?.id) {
      organizationId = existingOrg.id as string;
    } else {
      const { data: createdOrg, error: orgError } = await supabase
        .from("organizations")
        .insert({
          name: organizationName,
          slug: orgSlug,
          type: "prefeitura",
          active: true,
        })
        .select("id")
        .single();

      if (orgError || !createdOrg?.id) {
        return NextResponse.json(
          {
            error: `Erro ao preparar organização: ${orgError?.message ?? "tabela organizations ausente"}`,
          },
          { status: 500 }
        );
      }
      organizationId = createdOrg.id as string;
    }

    let pdfPublicUrl: string | undefined;
    if (storagePath) {
      if (
        storagePath.startsWith("http://") ||
        storagePath.startsWith("https://")
      ) {
        pdfPublicUrl = storagePath;
      } else {
        const { data: pubData } = supabase.storage
          .from("official-editions")
          .getPublicUrl(storagePath);
        pdfPublicUrl = pubData.publicUrl;
      }
    }

    // 2. Upsert da edição em public.editions
    const { data: savedEdition, error: editionError } = await supabase
      .from("editions")
      .upsert(
        {
          organization_id: organizationId,
          edition_number: editionNumber,
          year,
          title,
          summary: summary || "Edição oficial publicada.",
          status,
          published_at: publishedAt,
          page_count: pageCount,
          storage_path: storagePath,
          cover_url: coverUrl,
          file_name: fileName,
          file_size_bytes: fileSizeBytes,
          act_tags: actTags,
        },
        { onConflict: "organization_id,year,edition_number" }
      )
      .select("id")
      .single();

    if (editionError || !savedEdition?.id) {
      return NextResponse.json(
        {
          error: `Erro ao salvar edição no banco: ${editionError?.message ?? "desconhecido"}`,
        },
        { status: 500 }
      );
    }

    const editionId = savedEdition.id as string;

    // 5. Salvar páginas extraídas em public.edition_pages para busca Full-Text
    if (Array.isArray(pagesText) && pagesText.length > 0) {
      await supabase
        .from("edition_pages")
        .delete()
        .eq("edition_id", editionId);

      const pageRows = pagesText.map((p) => ({
        organization_id: organizationId,
        edition_id: editionId,
        page_number: p.page,
        content: p.text,
      }));

      await supabase.from("edition_pages").insert(pageRows);
    }

    return NextResponse.json({
      edition: {
        id: editionId,
        organizationName,
        editionNumber,
        year,
        title,
        summary: summary || "Edição oficial publicada.",
        status,
        publishedAt,
        pageCount,
        documentsCount: pageCount,
        viewsCount: 0,
        hashPreview: editionId.slice(0, 8),
        isDemo: true as const,
        pdfUrl: pdfPublicUrl,
        coverUrl: coverUrl ?? undefined,
        fileName: fileName ?? undefined,
        fileSizeLabel: formatBytesLabel(fileSizeBytes),
        pagesText,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro inesperado ao salvar edição.",
      },
      { status: 500 }
    );
  }
}
