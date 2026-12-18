"use client";

import { useEffect, useState } from "react";
import { Landmark } from "lucide-react";
import type { LocalEdition } from "@/components/providers/editions-provider";
import { cn, formatDate } from "@/lib/utils";

interface EditionCoverThumbProps {
  edition: LocalEdition;
  compact?: boolean;
  className?: string;
}

function getPermanentDriveThumb(pdfUrl?: string): string | undefined {
  if (!pdfUrl) return undefined;
  const match = pdfUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (!match?.[1]) return undefined;
  return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w600`;
}

export function EditionCoverThumb({
  edition,
  compact = false,
  className,
}: EditionCoverThumbProps) {
  // Se coverUrl for link temporário expirado do lh3.googleusercontent.com e existir ID do Drive, usa a URL permanente
  const permanentDriveThumb = getPermanentDriveThumb(edition.pdfUrl);
  const initialSrc =
    edition.coverUrl?.includes("lh3.googleusercontent.com") &&
    permanentDriveThumb
      ? permanentDriveThumb
      : edition.coverUrl || permanentDriveThumb;

  const [imgSrc, setImgSrc] = useState<string | undefined>(initialSrc);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgSrc(initialSrc);
    setImgFailed(false);
  }, [initialSrc]);

  function handleImgError() {
    if (permanentDriveThumb && imgSrc !== permanentDriveThumb) {
      setImgSrc(permanentDriveThumb);
      return;
    }
    setImgFailed(true);
  }

  // 1. Capa real (permanente do Google Drive, Supabase Storage ou data URL)
  if (imgSrc && !imgFailed) {
    return (
      <div
        className={cn(
          "relative overflow-hidden bg-zinc-100",
          compact
            ? "h-16 w-12 rounded border border-border/80"
            : "aspect-[3/4] w-full",
          className
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imgSrc}
          alt={`Capa da Edição nº ${edition.editionNumber}`}
          onError={handleImgError}
          loading="eager"
          decoding="async"
          className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
          referrerPolicy="no-referrer"
        />
      </div>
    );
  }

  // 2. Prévia da 1ª página de PDF local (blob:)
  if (
    edition.pdfUrl &&
    edition.pdfUrl.startsWith("blob:") &&
    !compact
  ) {
    return (
      <div
        className={cn(
          "relative aspect-[3/4] w-full overflow-hidden bg-zinc-100",
          className
        )}
      >
        <iframe
          src={`${edition.pdfUrl}#page=1&toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
          title={`Capa da Edição nº ${edition.editionNumber}`}
          className="pointer-events-none h-[135%] w-[135%] origin-top-left scale-[0.74] border-0 bg-white"
          tabIndex={-1}
        />
      </div>
    );
  }

  // 3. Capa institucional minimalista (nunca exibe ícone de imagem quebrada)
  if (compact) {
    return (
      <div
        className={cn(
          "flex h-16 w-12 shrink-0 flex-col items-center justify-between rounded border border-border bg-white p-1.5 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]",
          className
        )}
      >
        <div className="h-1 w-full rounded-full bg-primary/80" />
        <Landmark className="h-3.5 w-3.5 text-primary/70" />
        <span className="font-mono text-[8px] font-semibold text-zinc-600">
          {edition.editionNumber}
        </span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex aspect-[3/4] w-full flex-col justify-between bg-zinc-50/70 p-4",
        className
      )}
    >
      <div className="flex h-full w-full flex-col justify-between rounded-md border border-border/90 bg-white p-4 shadow-[0_2px_8px_rgba(0,0,0,0.03)] transition-transform duration-300 group-hover:-translate-y-0.5">
        <div className="space-y-2 border-b border-border/80 pb-3">
          <div className="flex items-center justify-between">
            <div className="flex h-6 w-6 items-center justify-center rounded bg-primary/10 text-primary">
              <Landmark className="h-3.5 w-3.5" />
            </div>
            <span className="font-mono text-[10px] font-semibold text-primary">
              ED. {edition.editionNumber}
            </span>
          </div>
          <p className="line-clamp-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            {edition.organizationName}
          </p>
          <p className="line-clamp-2 text-xs font-semibold leading-snug text-foreground">
            {edition.title}
          </p>
        </div>

        <div className="my-auto space-y-2 py-3">
          <div className="h-1.5 w-3/4 rounded-full bg-zinc-200/80" />
          <div className="h-1.5 w-full rounded-full bg-zinc-100" />
          <div className="h-1.5 w-5/6 rounded-full bg-zinc-100" />
          <div className="grid grid-cols-2 gap-2 pt-1.5">
            <div className="space-y-1.5">
              <div className="h-1.5 w-full rounded-full bg-zinc-100" />
              <div className="h-1.5 w-4/5 rounded-full bg-zinc-100" />
            </div>
            <div className="space-y-1.5">
              <div className="h-1.5 w-full rounded-full bg-zinc-100" />
              <div className="h-1.5 w-3/4 rounded-full bg-zinc-100" />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border/60 pt-2 text-[10px] text-muted-foreground">
          <span>{formatDate(edition.publishedAt)}</span>
          <span className="font-mono">{edition.pageCount} págs</span>
        </div>
      </div>
    </div>
  );
}
