"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  FileUp,
  Loader2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  useEditions,
  type LocalEdition,
} from "@/components/providers/editions-provider";
import { DEMO_ORGANIZATIONS } from "@/services/demo-data.service";
import { detectEditionNumber } from "@/lib/google-drive";
import { processPdfFile, type PdfPageText } from "@/lib/pdf-processor";
import { cn } from "@/lib/utils";

const MAX_BATCH_FILES = 10;

interface QueuedPdf {
  tempId: string;
  file: File;
  editionNumber: string;
  title: string;
  publishedDate: string;
  pageCount: number;
  coverDataUrl?: string;
  pagesText?: PdfPageText[];
  status: "processing" | "ready" | "error";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ManualUploadForm() {
  const { addEditionsBatch, dataSource, tablesReady } = useEditions();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [organizationName, setOrganizationName] = useState(
    "Prefeitura Municipal de Itaguaí"
  );
  const [defaultDate, setDefaultDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [queue, setQueue] = useState<QueuedPdf[]>([]);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [createdEditions, setCreatedEditions] = useState<LocalEdition[]>([]);
  const cancelUploadRef = useRef(false);

  function handleCancelUpload() {
    cancelUploadRef.current = true;
    setSubmitting(false);
    setQueue((prev) => prev.filter((item) => item.status !== "processing"));
    setSubmitError("Envio cancelado pelo usuário.");
  }

  async function enqueueFiles(fileList: FileList | File[]) {
    cancelUploadRef.current = false;
    setLimitNotice(null);
    const incoming = Array.from(fileList).filter(
      (f) =>
        f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
    );

    if (incoming.length === 0) return;

    const remainingSlots = MAX_BATCH_FILES - queue.length;
    if (remainingSlots <= 0) {
      setLimitNotice(`Limite de ${MAX_BATCH_FILES} edições por lote atingido.`);
      return;
    }

    const accepted = incoming.slice(0, remainingSlots);
    if (incoming.length > remainingSlots) {
      setLimitNotice(
        `Foram adicionados ${accepted.length} arquivos (limite de ${MAX_BATCH_FILES} edições por lote).`
      );
    }

    const initialItems: QueuedPdf[] = accepted.map((file, idx) => {
      const cleanName = file.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ");
      const detected = detectEditionNumber(file.name);
      const fallbackNumber =
        detected !== "S/N" ? detected : String(1484 + queue.length + idx);
      const isOnlyNumber = /^\d[\d.\s]*$/.test(cleanName.trim());
      return {
        tempId: `q-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        editionNumber: fallbackNumber,
        title: isOnlyNumber ? `Edição nº ${fallbackNumber}` : cleanName,
        publishedDate: defaultDate,
        pageCount: 1,
        status: "processing",
      };
    });

    setQueue((prev) => [...prev, ...initialItems]);

    // Processa capa, metadados da 1ª página e texto pesquisável de cada PDF
    for (const item of initialItems) {
      if (cancelUploadRef.current) break;
      try {
        const result = await processPdfFile(item.file);
        if (cancelUploadRef.current) break;
        if (result.metadata.organizationName) {
          setOrganizationName(result.metadata.organizationName);
        }
        setQueue((prev) =>
          prev.map((q) =>
            q.tempId === item.tempId
              ? {
                  ...q,
                  editionNumber:
                    result.metadata.editionNumber ?? q.editionNumber,
                  title: result.metadata.title ?? q.title,
                  publishedDate:
                    result.metadata.publishedDate ?? q.publishedDate,
                  pageCount: result.pageCount,
                  coverDataUrl: result.coverDataUrl,
                  pagesText: result.pagesText,
                  status: "ready",
                }
              : q
          )
        );
      } catch {
        setQueue((prev) =>
          prev.map((q) =>
            q.tempId === item.tempId
              ? {
                  ...q,
                  status: "error",
                }
              : q
          )
        );
      }
    }
  }

  function updateQueueItem(
    tempId: string,
    patch: Partial<Pick<QueuedPdf, "editionNumber" | "title" | "publishedDate">>
  ) {
    setQueue((prev) =>
      prev.map((item) =>
        item.tempId === tempId ? { ...item, ...patch } : item
      )
    );
  }

  function removeQueueItem(tempId: string) {
    setQueue((prev) => prev.filter((item) => item.tempId !== tempId));
  }

  async function handleSubmitBatch(status: "draft" | "published") {
    const readyItems = queue.filter((item) => item.status !== "processing");
    if (readyItems.length === 0) return;

    cancelUploadRef.current = false;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const created = await addEditionsBatch(
        readyItems.map((item) => ({
          editionNumber: item.editionNumber.trim() || "S/N",
          organizationName,
          title: item.title.trim() || item.file.name,
          summary: item.pagesText?.[0]?.text
            ? `${item.pagesText[0].text.slice(0, 140)}…`
            : "Edição oficial indexada com busca interna ativa.",
          status,
          publishedAt: `${item.publishedDate}T12:00:00-03:00`,
          pageCount: item.pageCount,
          pdfUrl: URL.createObjectURL(item.file),
          coverUrl: item.coverDataUrl,
          fileName: item.file.name,
          fileSizeLabel: formatBytes(item.file.size),
          pagesText: item.pagesText,
          file: item.file,
        }))
      );

      if (cancelUploadRef.current) return;
      setCreatedEditions(created);
      setQueue([]);
    } catch (err) {
      if (cancelUploadRef.current) return;
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar no Supabase."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (createdEditions.length > 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-white px-6 py-12 text-center">
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircle2 className="h-5 w-5" />
        </div>
        <h3 className="text-base font-semibold text-foreground">
          {createdEditions.length === 1
            ? "1 edição enviada com sucesso"
            : `${createdEditions.length} edições enviadas com sucesso`}
        </h3>
        <p className="mt-1 max-w-md text-xs text-muted-foreground">
          Capas geradas e texto interno indexado para busca imediata no portal e
          dentro de cada edição.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Button size="sm" asChild>
            <Link href="/jornais">
              Ver na Home (Capas)
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </Button>
          {createdEditions.length === 1 && (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/edicao/${createdEditions[0].id}`}>
                Abrir Edição
              </Link>
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCreatedEditions([])}
          >
            Enviar novo lote
          </Button>
        </div>
      </div>
    );
  }

  const isProcessingAny = queue.some((item) => item.status === "processing");
  const canSubmit = queue.length > 0 && !isProcessingAny && !submitting;

  return (
    <div className="space-y-5 rounded-xl border border-border bg-white p-6">
      <div className="flex items-center justify-between border-b border-border/60 pb-3">
        <span className="text-xs text-muted-foreground">
          Destino do armazenamento
        </span>
        {dataSource === "supabase" && tablesReady ? (
          <Badge variant="success">Supabase Conectado (PostgreSQL + Storage)</Badge>
        ) : (
          <Badge variant="warning">Modo Local · Execute o SQL no Supabase</Badge>
        )}
      </div>
      {/* Órgão e Data padrão do lote */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">
            Órgão das edições
          </label>
          <select
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/20"
          >
            {!DEMO_ORGANIZATIONS.some((o) => o.name === organizationName) && (
              <option value={organizationName}>{organizationName}</option>
            )}
            {DEMO_ORGANIZATIONS.map((org) => (
              <option key={org.id} value={org.name}>
                {org.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">
            Data padrão do lote
          </label>
          <Input
            type="date"
            value={defaultDate}
            onChange={(e) => setDefaultDate(e.target.value)}
          />
        </div>
      </div>

      {/* Área de arrastar e soltar até 10 PDFs */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            void enqueueFiles(e.dataTransfer.files);
          }
        }}
        onClick={() => fileInputRef.current?.click()}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-6 py-8 text-center transition-colors",
          isDragging
            ? "border-primary bg-blue-50/50"
            : "border-border bg-zinc-50/50 hover:border-primary/50 hover:bg-zinc-50"
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void enqueueFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />
        <FileUp className="mb-2 h-6 w-6 text-primary/80" />
        <p className="text-sm font-medium text-foreground">
          Arraste até {MAX_BATCH_FILES} PDFs aqui ou clique para selecionar
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Gera a capa automaticamente e indexa o texto de todas as páginas para
          busca ({queue.length}/{MAX_BATCH_FILES} selecionados)
        </p>
      </div>

      {limitNotice && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {limitNotice}
        </div>
      )}

      {submitError && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {submitError}
        </div>
      )}

      {/* Fila das edições selecionadas */}
      {queue.length > 0 && (
        <div className="divide-y divide-border/70 rounded-lg border border-border">
          {queue.map((item) => (
            <div
              key={item.tempId}
              className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center"
            >
              {/* Miniatura da capa gerada */}
              <div className="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-zinc-50">
                {item.coverDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.coverDataUrl}
                    alt={item.title}
                    className="h-full w-full object-cover object-top"
                  />
                ) : item.status === "processing" ? (
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                ) : (
                  <FileText className="h-4 w-4 text-muted-foreground" />
                )}
              </div>

              {/* Campos editáveis da edição */}
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-12">
                <div className="sm:col-span-2">
                  <Input
                    value={item.editionNumber}
                    onChange={(e) =>
                      updateQueueItem(item.tempId, {
                        editionNumber: e.target.value,
                      })
                    }
                    placeholder="Nº"
                    className="h-8 text-xs"
                    aria-label="Número da edição"
                  />
                </div>
                <div className="sm:col-span-6">
                  <Input
                    value={item.title}
                    onChange={(e) =>
                      updateQueueItem(item.tempId, { title: e.target.value })
                    }
                    placeholder="Edição nº ..."
                    className="h-8 text-xs"
                    aria-label="Título da edição"
                  />
                </div>
                <div className="sm:col-span-4">
                  <Input
                    type="date"
                    value={item.publishedDate}
                    onChange={(e) =>
                      updateQueueItem(item.tempId, {
                        publishedDate: e.target.value,
                      })
                    }
                    className="h-8 text-xs"
                    aria-label="Data da edição"
                  />
                </div>
              </div>

              {/* Status + remover */}
              <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                {item.status === "processing" ? (
                  <Badge variant="secondary">Indexando…</Badge>
                ) : item.status === "ready" ? (
                  <Badge variant="success">
                    {item.pageCount} págs ·{" "}
                    {item.pagesText?.length ? "Texto OK" : "Sem texto"}
                  </Badge>
                ) : (
                  <Badge variant="warning">PDF pronto</Badge>
                )}

                <button
                  type="button"
                  onClick={() => removeQueueItem(item.tempId)}
                  className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                  aria-label="Remover da fila"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Ações finais */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-4">
        <span className="text-xs text-muted-foreground">
          {isProcessingAny
            ? "Extraindo capas e texto dos PDFs…"
            : queue.length > 0
              ? `${queue.length} ${queue.length === 1 ? "edição pronta" : "edições prontas"} para envio`
              : "Selecione de 1 a 10 PDFs para testar"}
        </span>

        <div className="flex items-center gap-2">
          {(submitting || isProcessingAny) && (
            <Button
              type="button"
              variant="outline"
              onClick={handleCancelUpload}
              className="border-red-200 bg-red-50 text-red-700 hover:bg-red-100 hover:text-red-800"
            >
              <X className="h-3.5 w-3.5" />
              Cancelar envio
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={!canSubmit}
            onClick={() => void handleSubmitBatch("draft")}
          >
            Salvar Rascunhos
          </Button>
          <Button
            type="button"
            disabled={!canSubmit}
            onClick={() => void handleSubmitBatch("published")}
          >
            {submitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Salvando...
              </>
            ) : (
              <>
                Publicar {queue.length > 1 ? `Todas (${queue.length})` : "Agora"}
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
