import { NextResponse } from "next/server";
import {
  createAdminSupabaseClient,
  isAdminSupabaseConfigured,
} from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function requireAdminUser() {
  const authClient = await createServerSupabaseClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();
  return user;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isAdminSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase não configurado." }, { status: 503 });
  }

  try {
    const { id } = await context.params;
    const supabase = createAdminSupabaseClient();
    const { data: row, error } = await supabase
      .from("editions")
      .select(
        `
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
        file_hash,
        organizations ( name ),
        edition_pages ( page_number, content )
      `
      )
      .eq("id", id)
      .maybeSingle();

    if (error || !row) {
      return NextResponse.json({ error: "Edição não encontrada." }, { status: 404 });
    }

    const orgRel = row.organizations as unknown as { name?: string } | { name?: string }[] | null;
    const orgName = Array.isArray(orgRel) ? orgRel[0]?.name : orgRel?.name;
    const pagesRel = (row.edition_pages ?? []) as unknown as {
      page_number: number;
      content: string;
    }[];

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

    const bytes = row.file_size_bytes as number | null;
    const fileSizeLabel =
      bytes && bytes > 0
        ? bytes < 1024 * 1024
          ? `${Math.max(1, Math.round(bytes / 1024))} KB`
          : `${(bytes / (1024 * 1024)).toFixed(1)} MB`
        : undefined;

    return NextResponse.json({
      edition: {
        id: row.id as string,
        organizationName: orgName ?? "Prefeitura Municipal de Itaguaí",
        editionNumber: row.edition_number as string,
        year: row.year as number,
        title: row.title as string,
        summary: (row.summary as string | null) ?? "",
        status: row.status as "draft" | "scheduled" | "published" | "archived",
        publishedAt: (row.published_at as string | null) ?? new Date().toISOString(),
        pageCount: (row.page_count as number | null) ?? 1,
        documentsCount: (row.page_count as number | null) ?? 1,
        viewsCount: 0,
        hashPreview: ((row.file_hash as string | null) ?? (row.id as string)).slice(0, 8),
        isDemo: true as const,
        pdfUrl,
        coverUrl: (row.cover_url as string | null) ?? undefined,
        fileName: (row.file_name as string | null) ?? undefined,
        fileSizeLabel,
        pagesText: pagesRel
          .sort((a, b) => a.page_number - b.page_number)
          .map((p) => ({ page: p.page_number, text: p.content })),
      },
    });
  } catch {
    return NextResponse.json({ error: "Erro ao carregar edição." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isAdminSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 503 }
    );
  }

  const user = await requireAdminUser();
  if (!user) {
    return NextResponse.json(
      { error: "Autenticação administrativa necessária." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const body = (await request.json()) as {
    editionNumber?: string;
    title?: string;
    summary?: string;
    publishedAt?: string;
    status?: "draft" | "published";
    storagePath?: string;
    coverUrl?: string;
    fileName?: string;
    fileSizeBytes?: number;
    pageCount?: number;
    actTags?: string[];
    pagesText?: { page: number; text: string }[];
  };

  const updatePayload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (body.editionNumber !== undefined) {
    updatePayload.edition_number = body.editionNumber.trim();
  }
  if (body.title !== undefined) {
    updatePayload.title = body.title.trim();
  }
  if (body.summary !== undefined) {
    updatePayload.summary = body.summary.trim();
  }
  if (body.publishedAt !== undefined) {
    updatePayload.published_at = body.publishedAt;
    const yearMatch = body.publishedAt.match(/^(\d{4})/);
    if (yearMatch) {
      updatePayload.year = Number(yearMatch[1]);
    }
  }
  if (body.status === "draft" || body.status === "published") {
    updatePayload.status = body.status;
  }
  if (body.storagePath !== undefined) {
    updatePayload.storage_path = body.storagePath;
  }
  if (body.coverUrl !== undefined) {
    updatePayload.cover_url = body.coverUrl;
  }
  if (body.fileName !== undefined) {
    updatePayload.file_name = body.fileName;
  }
  if (body.fileSizeBytes !== undefined) {
    updatePayload.file_size_bytes = body.fileSizeBytes;
  }
  if (body.pageCount !== undefined) {
    updatePayload.page_count = body.pageCount;
  }
  if (Array.isArray(body.actTags)) {
    updatePayload.act_tags = body.actTags;
  }

  const supabase = createAdminSupabaseClient();
  const { data: updatedRow, error } = await supabase
    .from("editions")
    .update(updatePayload)
    .eq("id", id)
    .select("organization_id, storage_path")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Se novas páginas foram extraídas de um PDF reenviado, atualiza o índice de busca
  if (
    Array.isArray(body.pagesText) &&
    body.pagesText.length > 0 &&
    updatedRow?.organization_id
  ) {
    await supabase.from("edition_pages").delete().eq("edition_id", id);
    await supabase.from("edition_pages").insert(
      body.pagesText.map((p) => ({
        organization_id: updatedRow.organization_id,
        edition_id: id,
        page_number: p.page,
        content: p.text,
      }))
    );
  }

  let pdfUrl: string | undefined;
  if (updatedRow?.storage_path) {
    const { data: pubData } = supabase.storage
      .from("official-editions")
      .getPublicUrl(updatedRow.storage_path as string);
    pdfUrl = pubData.publicUrl;
  }

  return NextResponse.json({ ok: true, id, pdfUrl });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isAdminSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase não configurado." },
      { status: 503 }
    );
  }

  const user = await requireAdminUser();
  if (!user) {
    return NextResponse.json(
      { error: "Autenticação administrativa necessária." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const supabase = createAdminSupabaseClient();

  // Busca storage_path antes de excluir para limpar o PDF no Storage também
  const { data: existing } = await supabase
    .from("editions")
    .select("storage_path")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase.from("editions").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (existing?.storage_path) {
    await supabase.storage
      .from("official-editions")
      .remove([existing.storage_path as string]);
  }

  return NextResponse.json({ ok: true, id });
}
