"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  MessageCircle,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { HighlightText } from "@/components/ui/highlight-text";
import {
  useEditions,
  type LocalEdition,
} from "@/components/providers/editions-provider";
import { findPdfTextMatches } from "@/lib/pdf-processor";
import { trackAnalyticsEvent } from "@/lib/track-client";
import {
  cn,
  formatDate,
  getDirectDownloadUrl,
  getNewTabPdfUrl,
} from "@/lib/utils";

export function EditionDetailView({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const { publishedEditions, getEditionById, loading: providerLoading } = useEditions();
  const contextEdition = getEditionById(id);
  const [directEdition, setDirectEdition] = useState<LocalEdition | null>(null);
  const [fetchingDirect, setFetchingDirect] = useState(false);

  // Se o link compartilhado (/edicao/[id]) foi aberto em nova aba ou fora das 100 mais recentes, busca direto na API!
  useEffect(() => {
    if (contextEdition) {
      setDirectEdition(null);
      return;
    }
    let active = true;
    setFetchingDirect(true);
    fetch(`/api/editions/${encodeURIComponent(id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { edition?: LocalEdition } | null) => {
        if (active && json?.edition) {
          setDirectEdition(json.edition);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setFetchingDirect(false);
      });
    return () => {
      active = false;
    };
  }, [id, contextEdition]);

  const edition = contextEdition ?? directEdition;

  const initialQuery = searchParams.get("q") ?? "";
  const initialPage = Number(searchParams.get("page")) || 1;

  const [inEditionQuery, setInEditionQuery] = useState(initialQuery);
  const [activePage, setActivePage] = useState(initialPage);
  const [copiedLink, setCopiedLink] = useState(false);
  const trackedAccessRef = useRef<string | null>(null);

  const matches = useMemo(
    () => findPdfTextMatches(edition?.pagesText, inEditionQuery, 30),
    [edition?.pagesText, inEditionQuery]
  );

  // Edição anterior e próxima para navegação rápida
  const { prevEdition, nextEdition } = useMemo(() => {
    const sorted = [...publishedEditions].sort(
      (a, b) =>
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );
    const idx = sorted.findIndex((e) => e.id === id);
    if (idx === -1) return { prevEdition: null, nextEdition: null };
    return {
      nextEdition: idx > 0 ? sorted[idx - 1] : null,
      prevEdition: idx < sorted.length - 1 ? sorted[idx + 1] : null,
    };
  }, [publishedEditions, id]);

  // Registra acesso real à edição no BI
  useEffect(() => {
    if (!edition || trackedAccessRef.current === edition.id) return;
    trackedAccessRef.current = edition.id;
    trackAnalyticsEvent({
      kind: "access",
      editionId: edition.id,
      editionNumber: edition.editionNumber,
      editionTitle: edition.title,
    });
  }, [edition]);

  // Registra busca realizada dentro da edição no BI
  useEffect(() => {
    if (!edition) return;
    const trimmed = inEditionQuery.trim();
    if (trimmed.length < 3) return;
    const timer = window.setTimeout(() => {
      trackAnalyticsEvent({
        kind: "search",
        query: trimmed,
        category: "Dentro da edição",
        resultsCount: matches.length,
        editionId: edition.id,
        editionNumber: edition.editionNumber,
        editionTitle: edition.title,
      });
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [edition, inEditionQuery, matches.length]);

  if (!edition && (providerLoading || fetchingDirect)) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 py-10">
        <div className="h-8 w-40 animate-pulse rounded-lg bg-zinc-200/70" />
        <div className="h-12 w-72 animate-pulse rounded-lg bg-zinc-200/70" />
        <div className="h-[65vh] w-full animate-pulse rounded-xl bg-zinc-100" />
      </div>
    );
  }

  if (!edition) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 py-16 text-center">
        <p className="text-base font-medium text-foreground">
          Edição não encontrada
        </p>
        <Button variant="outline" size="sm" asChild>
          <Link href="/jornais">Voltar para Jornais</Link>
        </Button>
      </div>
    );
  }

  const hasIndexedText = Boolean(
    edition.pagesText && edition.pagesText.length > 0
  );

  const pdfSrc = edition.pdfUrl
    ? edition.pdfUrl.includes("drive.google.com")
      ? edition.pdfUrl
      : `${edition.pdfUrl}#page=${activePage}`
    : undefined;

  function buildShareUrl() {
    if (typeof window === "undefined") return `/edicao/${edition!.id}`;
    const url = new URL(`/edicao/${edition!.id}`, window.location.origin);
    if (activePage > 1) url.searchParams.set("page", String(activePage));
    if (inEditionQuery.trim()) url.searchParams.set("q", inEditionQuery.trim());
    return url.toString();
  }

  async function handleCopyShareLink() {
    const url = buildShareUrl();
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
      } else {
        const ta = document.createElement("textarea");
        ta.value = url;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      window.prompt("Copie o link oficial desta edição:", url);
    }
  }

  const shareUrl = buildShareUrl();
  const whatsappHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(
    `Confira ${edition.title}${
      activePage > 1 ? ` (Página ${activePage})` : ""
    } — ${formatDate(edition.publishedAt)} no Jornal Oficial: ${shareUrl}`
  )}`;
  const newTabPdfUrl = getNewTabPdfUrl(edition.pdfUrl);
  const directDownloadUrl = getDirectDownloadUrl(
    edition.pdfUrl,
    edition.fileName ?? `edicao-${edition.editionNumber}.pdf`
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Barra superior de navegação */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" asChild className="-ml-2">
          <Link href="/jornais">
            <ArrowLeft className="h-4 w-4" />
            Voltar aos jornais
          </Link>
        </Button>

        <div className="flex items-center gap-1.5">
          {prevEdition && (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/edicao/${prevEdition.id}`}>
                <ChevronLeft className="h-3.5 w-3.5" />
                Nº {prevEdition.editionNumber}
              </Link>
            </Button>
          )}
          {nextEdition && (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/edicao/${nextEdition.id}`}>
                Nº {nextEdition.editionNumber}
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Cabeçalho da edição + ações de compartilhamento e download */}
      <div className="flex flex-col justify-between gap-4 border-b border-border/80 pb-6 lg:flex-row lg:items-end">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">Edição nº {edition.editionNumber}</Badge>
            <Badge
              variant={edition.status === "published" ? "success" : "secondary"}
            >
              <ShieldCheck className="h-3 w-3" />
              {edition.status === "published" ? "Publicada" : "Rascunho"}
            </Badge>
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" />
              {formatDate(edition.publishedAt)} · {edition.pageCount} págs
            </span>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {edition.title}
          </h1>
          <p className="text-sm text-muted-foreground">
            {edition.organizationName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleCopyShareLink}>
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copiado!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copiar link
                {activePage > 1 ? ` (pág. ${activePage})` : ""}
              </>
            )}
          </Button>

          <Button
            variant="outline"
            size="sm"
            asChild
            className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
          >
            <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </a>
          </Button>

          {newTabPdfUrl && (
            <>
              <Button variant="outline" size="sm" asChild>
                <a
                  href={newTabPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Abrir PDF em nova aba"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Nova aba
                </a>
              </Button>

              <Button size="sm" asChild>
                <a
                  href={directDownloadUrl ?? newTabPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Baixar arquivo PDF oficial"
                >
                  <Download className="h-3.5 w-3.5" />
                  Baixar PDF
                </a>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Busca ativa dentro da edição */}
      <div className="space-y-3 rounded-xl border border-border bg-white p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={inEditionQuery}
            onChange={(e) => setInEditionQuery(e.target.value)}
            placeholder={
              hasIndexedText
                ? "Buscar palavra, nome, decreto ou portaria dentro desta edição..."
                : "Texto interno não indexado nesta edição."
            }
            disabled={!hasIndexedText}
            className="pl-9 pr-9"
            aria-label="Buscar dentro da edição"
          />
          {inEditionQuery && (
            <button
              type="button"
              onClick={() => setInEditionQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              aria-label="Limpar busca"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {inEditionQuery.trim() && hasIndexedText && (
          <div className="space-y-2 border-t border-border/60 pt-3">
            <p className="text-xs text-muted-foreground">
              {matches.length === 0
                ? `Nenhuma ocorrência encontrada para "${inEditionQuery}".`
                : `${matches.length} ${matches.length === 1 ? "página encontrada" : "páginas encontradas"} — clique para ir direto à página:`}
            </p>
            {matches.length > 0 && (
              <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                {matches.map((m) => (
                  <button
                    key={m.page}
                    type="button"
                    onClick={() => setActivePage(m.page)}
                    className={cn(
                      "flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                      activePage === m.page
                        ? "border-primary/50 bg-blue-50/60 text-foreground"
                        : "border-border/80 bg-zinc-50/50 text-muted-foreground hover:border-primary/30 hover:text-foreground"
                    )}
                  >
                    <Badge variant="default" className="shrink-0">
                      Pág. {m.page}
                    </Badge>
                    <span className="line-clamp-2 leading-relaxed">
                      <HighlightText text={m.snippet} query={inEditionQuery} />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Visualizador do PDF Original */}
      {pdfSrc ? (
        <div className="overflow-hidden rounded-xl border border-border bg-white">
          <iframe
            key={pdfSrc}
            src={pdfSrc}
            title={edition.title}
            className="h-[780px] w-full"
          />
        </div>
      ) : (
        <div className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-zinc-50/50 p-8 text-center">
          <FileText className="mb-3 h-8 w-8 text-muted-foreground/60" />
          <p className="text-sm font-medium text-foreground">
            {edition.fileName ?? "Documento demonstrativo"}
          </p>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">
            Envie PDFs em{" "}
            <Link
              href="/admin/upload"
              className="font-medium text-primary hover:underline"
            >
              Nova Edição
            </Link>{" "}
            para visualizar o jornal oficial aqui.
          </p>
        </div>
      )}
    </div>
  );
}
