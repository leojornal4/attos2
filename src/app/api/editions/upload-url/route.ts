import { NextResponse } from "next/server";
import {
  createAdminSupabaseClient,
  isAdminSupabaseConfigured,
} from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/**
 * Gera URLs assinadas do Supabase Storage para upload DIRETO do navegador.
 * Assim, PDFs de 30 MB+ não passam pela função serverless da Vercel (limite de 4,5 MB).
 */
export async function POST(request: Request) {
  if (!isAdminSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase não configurado no servidor." },
      { status: 503 }
    );
  }

  try {
    const authClient = await createServerSupabaseClient();
    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Autenticação administrativa necessária." },
        { status: 401 }
      );
    }

    const body = (await request.json()) as {
      organizationName?: string;
      year?: number;
      editionNumber?: string;
      hasPdf?: boolean;
      hasCover?: boolean;
    };

    const orgSlug =
      slugify(body.organizationName ?? "prefeitura-itaguai") ||
      "organizacao-padrao";
    const year = body.year || new Date().getFullYear();
    const timestamp = Date.now();
    const safeEdSlug = slugify(body.editionNumber ?? "") || String(timestamp);

    const supabase = createAdminSupabaseClient();

    let pdfUploadUrl: string | undefined;
    let pdfPath: string | undefined;

    if (body.hasPdf) {
      pdfPath = `${orgSlug}/${year}/edicao-${safeEdSlug}-${timestamp}.pdf`;
      const { data: pdfSigned, error: pdfErr } = await supabase.storage
        .from("official-editions")
        .createSignedUploadUrl(pdfPath, { upsert: true });

      if (pdfErr || !pdfSigned?.signedUrl) {
        return NextResponse.json(
          {
            error: `Erro ao gerar URL de upload do PDF: ${pdfErr?.message ?? "desconhecido"}`,
          },
          { status: 500 }
        );
      }
      pdfUploadUrl = pdfSigned.signedUrl;
    }

    let coverUploadUrl: string | undefined;
    let coverPath: string | undefined;
    let coverPublicUrl: string | undefined;

    if (body.hasCover) {
      coverPath = `${orgSlug}/${year}/capa-${safeEdSlug}-${timestamp}.jpg`;
      const { data: coverSigned, error: coverErr } = await supabase.storage
        .from("edition-covers")
        .createSignedUploadUrl(coverPath, { upsert: true });

      if (!coverErr && coverSigned?.signedUrl) {
        coverUploadUrl = coverSigned.signedUrl;
        const { data: pub } = supabase.storage
          .from("edition-covers")
          .getPublicUrl(coverPath);
        coverPublicUrl = pub.publicUrl;
      }
    }

    return NextResponse.json({
      pdfUploadUrl,
      pdfPath,
      coverUploadUrl,
      coverPath,
      coverPublicUrl,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao preparar upload direto.",
      },
      { status: 500 }
    );
  }
}
