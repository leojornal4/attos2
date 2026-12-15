"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  ExternalLink,
  FileUp,
  Loader2,
  Lock,
  Pencil,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useEditions,
  type LocalEdition,
} from "@/components/providers/editions-provider";
import { processPdfFile, type PdfPageText } from "@/lib/pdf-processor";
import { formatDate } from "@/lib/utils";

function toDateInputValue(dateString: string): string {
  const match = dateString.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

export function AdminEditionsTable() {
  const { editions, publishEdition, updateEdition, deleteEdition } =
    useEditions();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [editing, setEditing] = useState<LocalEdition | null>(null);
  const [editNumber, setEditNumber] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editSummary, setEditSummary] = useState("");
  const [editStatus, setEditStatus] = useState<"draft" | "published">(
    "published"
  );
  const [newPdfFile, setNewPdfFile] = useState<File | null>(null);
  const [newCoverUrl, setNewCoverUrl] = useState<string | undefined>(undefined);
  const [newPageCount, setNewPageCount] = useState<number | undefined>(
    undefined
  );
  const [newPagesText, setNewPagesText] = useState<PdfPageText[] | undefined>(
    undefined
  );
  const [processingPdf, setProcessingPdf] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  function openEditModal(edition: LocalEdition) {
    setActionError(null);
    setEditing(edition);
    setEditNumber(edition.editionNumber);
    setEditTitle(edition.title);
    setEditDate(toDateInputValue(edition.publishedAt));
    setEditSummary(edition.summary);
    setEditStatus(edition.status === "draft" ? "draft" : "published");
    setNewPdfFile(null);
    setNewCoverUrl(undefined);
    setNewPageCount(undefined);
    setNewPagesText(undefined);
    setProcessingPdf(false);
  }

  async function handleSelectNewPdf(file: File | null) {
    if (!file) return;
    setNewPdfFile(file);
    setProcessingPdf(true);
    try {
      const result = await processPdfFile(file);
      setNewCoverUrl(result.coverDataUrl);
      setNewPageCount(result.pageCount);
      setNewPagesText(result.pagesText);
      if (result.metadata.editionNumber) {
        setEditNumber(result.metadata.editionNumber);
      }
      if (result.metadata.title) {
        setEditTitle(result.metadata.title);
      }
      if (result.metadata.publishedDate) {
        setEditDate(result.metadata.publishedDate);
      }
    } catch {
      // Mantém o PDF mesmo se a extração falhar
    } finally {
      setProcessingPdf(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || processingPdf) return;
    setSavingEdit(true);
    setActionError(null);
    try {
      await updateEdition(editing.id, {
        editionNumber: editNumber.trim() || editing.editionNumber,
        title: editTitle.trim() || editing.title,
        summary: editSummary.trim(),
        publishedAt: `${editDate}T12:00:00-03:00`,
        status: editStatus,
        file: newPdfFile ?? undefined,
        coverUrl: newCoverUrl,
        pageCount: newPageCount,
        pagesText: newPagesText,
      });
      setEditing(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Erro ao salvar alterações."
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete(id: string) {
    setDeletingId(id);
    setActionError(null);
    try {
      await deleteEdition(id);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Erro ao excluir edição."
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Jornais Oficiais
          </h2>
          <p className="text-xs text-muted-foreground">
            {editions.length}{" "}
            {editions.length === 1
              ? "edição registrada"
              : "edições registradas"}
          </p>
        </div>
        <Button size="sm" asChild>
          <Link href="/admin/upload">
            <Upload className="h-3.5 w-3.5" />
            Nova Edição
          </Link>
        </Button>
      </div>

      {actionError && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {actionError}
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Edição</TableHead>
                <TableHead>Órgão</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Data</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {editions.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    Nenhuma edição cadastrada ainda.
                  </TableCell>
                </TableRow>
              ) : (
                editions.map((edition) => {
                  const isConfirming = confirmDeleteId === edition.id;
                  const isDeleting = deletingId === edition.id;

                  return (
                    <TableRow key={edition.id}>
                      <TableCell>
                        <div className="font-medium text-foreground">
                          Nº {edition.editionNumber}
                        </div>
                        <div className="max-w-xs truncate text-xs text-muted-foreground">
                          {edition.title}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {edition.organizationName}
                      </TableCell>
                      <TableCell>
                        {edition.status === "published" ? (
                          <Badge variant="success">Publicada</Badge>
                        ) : (
                          <Badge variant="secondary">
                            <Lock className="h-3 w-3" />
                            Rascunho
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDate(edition.publishedAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        {isConfirming ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              variant="destructive"
                              size="sm"
                              disabled={isDeleting}
                              onClick={() => void handleConfirmDelete(edition.id)}
                            >
                              {isDeleting ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                "Confirmar"
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancelar
                            </Button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1">
                            {edition.status === "published" ? (
                              <Button variant="ghost" size="sm" asChild>
                                <Link href={`/edicao/${edition.id}`}>
                                  Abrir
                                  <ExternalLink className="h-3 w-3" />
                                </Link>
                              </Button>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => publishEdition(edition.id)}
                              >
                                Publicar
                              </Button>
                            )}

                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-foreground"
                              title="Editar edição"
                              aria-label={`Editar edição ${edition.editionNumber}`}
                              onClick={() => openEditModal(edition)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>

                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:bg-red-50 hover:text-red-600"
                              title="Excluir edição"
                              aria-label={`Excluir edição ${edition.editionNumber}`}
                              onClick={() => setConfirmDeleteId(edition.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Modal minimalista de edição */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/35 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl border border-border bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">
                Editar Edição
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    Número
                  </label>
                  <Input
                    value={editNumber}
                    onChange={(e) => setEditNumber(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    Data da capa
                  </label>
                  <Input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  Título
                </label>
                <Input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  Resumo
                </label>
                <Input
                  value={editSummary}
                  onChange={(e) => setEditSummary(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  Status
                </label>
                <select
                  value={editStatus}
                  onChange={(e) =>
                    setEditStatus(
                      e.target.value === "draft" ? "draft" : "published"
                    )
                  }
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="published">Publicada (visível no portal)</option>
                  <option value="draft">Rascunho (oculta do público)</option>
                </select>
              </div>

              {/* Reenviar / substituir PDF */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  Substituir PDF (opcional)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    void handleSelectNewPdf(e.target.files?.[0] ?? null);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-dashed border-border bg-zinc-50/70 px-3.5 py-2.5 text-left transition-colors hover:border-primary/50 hover:bg-zinc-50"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {newCoverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={newCoverUrl}
                        alt="Nova capa"
                        className="h-10 w-8 shrink-0 rounded border border-border object-cover object-top"
                      />
                    ) : processingPdf ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                    ) : (
                      <FileUp className="h-4 w-4 shrink-0 text-primary" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-foreground">
                        {newPdfFile
                          ? newPdfFile.name
                          : "Clique para selecionar um novo PDF"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {processingPdf
                          ? "Lendo capa e indexando páginas…"
                          : newPdfFile
                            ? `${newPageCount ?? 1} págs · capa e busca atualizadas`
                            : editing.fileName
                              ? `Atual: ${editing.fileName}`
                              : "Atualiza PDF, capa e busca interna"}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-primary">
                    Escolher
                  </span>
                </button>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-border/70 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditing(null)}
                  disabled={savingEdit}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={savingEdit || processingPdf}
                >
                  {savingEdit ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    "Salvar alterações"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
