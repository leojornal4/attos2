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
