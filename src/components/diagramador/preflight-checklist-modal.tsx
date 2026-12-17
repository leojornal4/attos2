"use client";

import {
  AlertTriangle,
  CheckCircle2,
  FileDown,
  Globe,
  Info,
  Loader2,
  Minimize2,
  ShieldCheck,
  SpellCheck2,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DiagramadorDocument } from "@/types/diagramador";

interface PreflightChecklistModalProps {
  open: boolean;
  doc: DiagramadorDocument;
  projectName: string;
  totalPages: number;
  activeProofreadCount: number;
  emptyBlocksCount: number;
  estimatedSizeMb: number;
  embeddedPdfCount: number;
  optimizingPdfs: boolean;
  publishingPortal: boolean;
  onClose: () => void;
  onOpenRevisor: () => void;
  onCleanEmptyBlocks: () => void;
  onOptimizePdfs: () => void;
  onExportPdf: () => void;
  onPublishPortal: () => void;
}

export function PreflightChecklistModal({
  open,
  doc,
  projectName,
  totalPages,
  activeProofreadCount,
  emptyBlocksCount,
  estimatedSizeMb,
  embeddedPdfCount,
  optimizingPdfs,
  publishingPortal,
  onClose,
  onOpenRevisor,
  onCleanEmptyBlocks,
  onOptimizePdfs,
  onExportPdf,
  onPublishPortal,
}: PreflightChecklistModalProps) {
  if (!open) return null;

  const editionNum = doc.metadata.editionNumber.trim();
  const editionMatchesProject =
    editionNum.length > 0 && projectName.includes(editionNum);
  const hasDate = doc.metadata.dateLabel.trim().length >= 8;
  const isEvenPages = totalPages % 2 === 0;
  const isHeavyPayload = estimatedSizeMb >= 5 && embeddedPdfCount > 0;

  const warningsCount =
    (editionNum ? 0 : 1) +
    (hasDate ? 0 : 1) +
    (activeProofreadCount > 0 ? 1 : 0) +
    (emptyBlocksCount > 0 ? 1 : 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs print:hidden">
      <div className="animate-scale-in w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50/90 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                warningsCount === 0
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-700"
              }`}
            >
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-zinc-900">
                Conferência Final da Edição (Preflight)
              </h3>
              <p className="text-[11px] text-zinc-500">
                {warningsCount === 0
                  ? "Tudo pronto para exportar ou publicar no portal!"
                  : `${warningsCount} ponto(s) recomendado(s) para conferir antes de fechar.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Lista de checagens */}
        <div className="divide-y divide-zinc-100 px-5 py-2">
          {/* 1. Número da edição e nome do projeto */}
          <div className="flex items-center justify-between gap-3 py-3">
            <div className="flex items-start gap-2.5">
              {editionNum && editionMatchesProject ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              )}
              <div>
                <div className="text-xs font-semibold text-zinc-900">
                  Edição nº {editionNum || "não definido"} · Projeto &ldquo;{projectName}&rdquo;
                </div>
                <div className="text-[11px] text-zinc-500">
                  {editionNum && editionMatchesProject
                    ? "Número da capa/cabeçalho confere com o nome do projeto."
                    : "Verifique se o nº da edição na capa bate com o nome do projeto."}
                </div>
              </div>
            </div>
          </div>

          {/* 2. Data por extenso */}
          <div className="flex items-center justify-between gap-3 py-3">
            <div className="flex items-start gap-2.5">
              {hasDate ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              )}
              <div>
                <div className="text-xs font-semibold text-zinc-900">
                  Data oficial: {doc.metadata.dateLabel || "em branco"}
                </div>
                <div className="text-[11px] text-zinc-500">
                  Aplicada automaticamente na Capa e no cabeçalho de todas as páginas.
                </div>
              </div>
            </div>
          </div>

          {/* 3. Revisor PT-BR */}
          <div className="flex items-center justify-between gap-3 py-3">
            <div className="flex items-start gap-2.5">
              {activeProofreadCount === 0 ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              )}
              <div>
                <div className="text-xs font-semibold text-zinc-900">
                  Revisão PT-BR &amp; Palavras Coladas
                </div>
                <div className="text-[11px] text-zinc-500">
                  {activeProofreadCount === 0
                    ? "Nenhum erro ortográfico ou palavra colada pendente."
                    : `${activeProofreadCount} alerta(s) encontrado(s) pelo Revisor PT-BR.`}
                </div>
              </div>
            </div>
            {activeProofreadCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  onClose();
                  onOpenRevisor();
                }}
                className="h-7 shrink-0 rounded-lg px-2.5 text-[11px]"
              >
                <SpellCheck2 className="h-3.5 w-3.5 text-amber-600" />
                Abrir Revisor
              </Button>
            )}
          </div>

          {/* 4. Blocos vazios */}
          <div className="flex items-center justify-between gap-3 py-3">
            <div className="flex items-start gap-2.5">
              {emptyBlocksCount === 0 ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              )}
              <div>
                <div className="text-xs font-semibold text-zinc-900">
                  Blocos vazios
                </div>
                <div className="text-[11px] text-zinc-500">
                  {emptyBlocksCount === 0
                    ? "Nenhum bloco vazio sobrando no documento."
                    : `${emptyBlocksCount} bloco(s) vazio(s) detectado(s).`}
                </div>
              </div>
            </div>
            {emptyBlocksCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={onCleanEmptyBlocks}
                className="h-7 shrink-0 rounded-lg px-2.5 text-[11px] text-rose-700 hover:bg-rose-50"
              >
                <Trash2 className="h-3 w-3" />
                Limpar vazios
              </Button>
            )}
          </div>

          {/* 5. Total de páginas (Par / Ímpar) */}
          <div className="flex items-center justify-between gap-3 py-3">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <div>
                <div className="text-xs font-semibold text-zinc-900">
                  Total de páginas: {totalPages} página{totalPages === 1 ? "" : "s"} (
                  {isEvenPages ? "Número PAR — ideal para impressão" : "Número ÍMPAR"})
                </div>
                <div className="text-[11px] text-zinc-500">
                  {isEvenPages
                    ? "Fechamento perfeito para frente-e-verso e caderno."
                    : "Se for imprimir frente-e-verso, considere ativar a Contracapa Azul."}
                </div>
              </div>
            </div>
          </div>

          {/* 6. Peso da edição e otimização de PDFs */}
          <div className="flex items-center justify-between gap-3 py-3">
            <div className="flex items-start gap-2.5">
              {isHeavyPayload ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              )}
              <div>
                <div className="text-xs font-semibold text-zinc-900">
                  Peso do projeto: ~{estimatedSizeMb.toFixed(1)} MB ({embeddedPdfCount} PDF/imagem)
                </div>
                <div className="text-[11px] text-zinc-500">
                  {isHeavyPayload
                    ? "Você pode comprimir os PDFs anexados para salvar e abrir até 4× mais rápido."
                    : "Tamanho leve e otimizado para nuvem e carregamento rápido."}
                </div>
              </div>
            </div>
            {embeddedPdfCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                disabled={optimizingPdfs}
                onClick={onOptimizePdfs}
                className="h-7 shrink-0 rounded-lg px-2.5 text-[11px]"
              >
                {optimizingPdfs ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Minimize2 className="h-3 w-3 text-blue-600" />
                )}
                Otimizar PDFs
              </Button>
            )}
          </div>
        </div>

        {/* Rodapé com ações diretas */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50/90 px-5 py-3">
          <Button variant="ghost" size="sm" onClick={onClose} className="h-8 rounded-xl text-xs">
            Voltar ao editor
          </Button>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onClose();
                onExportPdf();
              }}
              className="tactile-press h-8 rounded-xl text-xs"
            >
              <FileDown className="h-3.5 w-3.5 text-blue-600" />
              Exportar PDF (A4)
            </Button>
            <Button
              size="sm"
              disabled={publishingPortal}
              onClick={onPublishPortal}
              className="tactile-press h-8 rounded-xl bg-emerald-600 text-xs text-white hover:bg-emerald-700"
            >
              {publishingPortal ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Globe className="h-3.5 w-3.5" />
              )}
              Publicar no Portal
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
