"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDown,
  ArrowUp,
  Bold,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Columns2,
  Columns3,
  Combine,
  FileDown,
  FilePlus2,
  FileText,
  FileUp,
  FolderOpen,
  Globe,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Keyboard,
  Layers,
  List,
  ListOrdered,
  Loader2,
  Maximize2,
  Minus,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pilcrow,
  Plus,
  RectangleVertical,
  Redo2,
  RotateCcw,
  Save,
  Scissors,
  Search,
  SeparatorHorizontal,
  ShieldCheck,
  Sparkles,
  SpellCheck2,
  Table2,
  Trash2,
  Underline,
  Undo2,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  A4Preview,
  type BlockPageSliceInfo,
} from "@/components/diagramador/a4-preview";
import {
  CalhauBuilderModal,
  type CalhauInsertPayload,
} from "@/components/diagramador/calhau-builder-modal";
import {
  EditorialAssistantDrawer,
  type AssistantTab,
} from "@/components/diagramador/editorial-assistant-drawer";
import { FloatingSelectionToolbar } from "@/components/diagramador/floating-selection-toolbar";
import { PreflightChecklistModal } from "@/components/diagramador/preflight-checklist-modal";
import { SuperBlockEditorModal } from "@/components/diagramador/super-block-editor-modal";
import { useEditions } from "@/components/providers/editions-provider";
import {
  buildVectorPdfBlobFromSheets,
  exportDocumentToDocx,
  exportSheetsToIllustratorAI,
} from "@/lib/diagramador-exporters";
import {
  analyzeDocumentPTBR,
  computeDocumentStats,
  replaceInHtmlTextNodes,
  type ProofreadIssue,
} from "@/lib/pt-br-proofreader";
import {
  applySmartAutoFormat,
  compressEmbeddedPdfImagesInBlocks,
  flattenFlowableHtml,
  importPdfFileForLayout,
  importWordFile,
  renderPdfPagesAsImages,
  splitLongActBlocks,
} from "@/lib/diagramador-importer";
import {
  createProjectId,
  deleteDiagramadorProject,
  getDefaultTemplate,
  getDiagramadorProject,
  getLastActiveProjectId,
  listDiagramadorProjects,
  saveDefaultTemplate,
  saveDiagramadorProject,
  setLastActiveProjectId,
  type DiagramadorProject,
  type DiagramadorProjectSummary,
} from "@/lib/diagramador-storage";
import {
  createDefaultDocument,
  DEFAULT_EXPEDIENTE,
  formatPortugueseFullDate,
  type DiagramadorAlignment,
  type DiagramadorBlock,
  type DiagramadorDocument,
  type DiagramadorFontFamily,
  type ExpedienteData,
} from "@/types/diagramador";
import { cn } from "@/lib/utils";

const CREST_STORAGE_KEY = "attos2_diagramador_crest_v1";
const DRAFT_STORAGE_KEY = "attos2_diagramador_draft_v1";

type EditorTab = "estilo" | "blocos" | "capa";

interface ImportProgressState {
  title: string;
  detail: string;
  percent: number;
  etaLabel: string;
}

function formatEtaRemaining(elapsedMs: number, progressFraction: number): string {
  if (progressFraction <= 0.03 || elapsedMs < 250) {
    return "Calculando tempo médio...";
  }
  const totalEstimatedMs = elapsedMs / progressFraction;
  const remainingSec = Math.max(1, Math.round((totalEstimatedMs - elapsedMs) / 1000));
  if (remainingSec < 60) {
    return `~${remainingSec}s restantes`;
  }
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  return secs > 0 ? `~${mins} min ${secs}s restantes` : `~${mins} min restantes`;
}

function AccordionCard({
  title,
  summary,
  defaultOpen = false,
  children,
}: {
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 transition-colors">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
      >
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
          {title}
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {summary && !open && (
            <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 shadow-xs">
              {summary}
            </span>
          )}
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-zinc-400 transition-transform duration-200",
              open && "rotate-180 text-zinc-700"
            )}
          />
        </span>
      </button>
      {open && (
        <div className="animate-fade-in space-y-2.5 border-t border-zinc-200/70 px-3 pb-3 pt-2.5">
          {children}
        </div>
      )}
    </div>
  );
}

function RichBlockEditor({
  html,
  ementaIndentPercent,
  scrollToSnippet,
  onChange,
}: {
  html: string;
  ementaIndentPercent: number;
  scrollToSnippet?: { text: string; ts: number } | null;
  onChange: (nextHtml: string) => void;
}) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef<boolean>(false);
  const lastExternalHtml = useRef<string>(html);

  useEffect(() => {
    if (!editorRef.current) return;
    if (!initializedRef.current) {
      editorRef.current.innerHTML = html;
      lastExternalHtml.current = html;
      initializedRef.current = true;
      return;
    }
    if (html !== lastExternalHtml.current) {
      editorRef.current.innerHTML = html;
      lastExternalHtml.current = html;
    }
  }, [html]);

  // Sincroniza o scroll do editor lateral exatamente para o parágrafo clicado na folha A4!
  useEffect(() => {
    const root = editorRef.current;
    if (!root || !scrollToSnippet?.text) return;
    if (document.activeElement === root) return;
    const needle = scrollToSnippet.text.toLocaleLowerCase("pt-BR");
    const shortNeedle = needle.slice(0, 36);
    const candidates = Array.from(
      root.querySelectorAll<HTMLElement>("p, li, td, th, h1, h2, h3, blockquote")
    );
    const match =
      candidates.find((el) =>
        (el.textContent ?? "").replace(/\s+/g, " ").trim().toLocaleLowerCase("pt-BR").includes(needle)
      ) ??
      candidates.find((el) =>
        (el.textContent ?? "").replace(/\s+/g, " ").trim().toLocaleLowerCase("pt-BR").includes(shortNeedle)
      );
    if (!match) return;

    const rootRect = root.getBoundingClientRect();
    const matchRect = match.getBoundingClientRect();
    const targetScrollTop =
      root.scrollTop + (matchRect.top - rootRect.top) - Math.max(24, root.clientHeight * 0.25);
    root.scrollTo({ top: Math.max(0, targetScrollTop), behavior: "smooth" });

    const prevBg = match.style.backgroundColor;
    match.style.backgroundColor = "rgba(59, 130, 246, 0.16)";
    match.style.borderRadius = "4px";
    const t = window.setTimeout(() => {
      match.style.backgroundColor = prevBg;
    }, 1200);
    return () => window.clearTimeout(t);
  }, [scrollToSnippet]);

  function commitHtml() {
    if (!editorRef.current) return;
    const updated = editorRef.current.innerHTML;
    lastExternalHtml.current = updated;
    onChange(updated);
  }

  function exec(command: string, value?: string) {
    document.execCommand(command, false, value);
    commitHtml();
  }

  function getSelectedParagraphs(): HTMLElement[] {
    const root = editorRef.current;
    if (!root) return [];
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return [];

    const range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return [];

    const blockTags = new Set(["P", "DIV", "H1", "H2", "H3", "BLOCKQUOTE", "LI"]);
    const findBlock = (node: Node | null): HTMLElement | null => {
      let curr: Node | null = node;
      while (curr && curr !== root) {
        if (curr instanceof HTMLElement && blockTags.has(curr.tagName)) {
          return curr;
        }
        curr = curr.parentNode;
      }
      return null;
    };

    const startBlock = findBlock(range.startContainer);
    const endBlock = findBlock(range.endContainer);

    if (startBlock && endBlock && startBlock === endBlock) {
      return [startBlock];
    }

    const candidates = Array.from(root.querySelectorAll("p, div, h1, h2, h3, blockquote, li")).filter(
      (el): el is HTMLElement => el instanceof HTMLElement && range.intersectsNode(el)
    );
    if (candidates.length > 0) return candidates;
    return startBlock ? [startBlock] : [];
  }

  function togglePreamble() {
    const paragraphs = getSelectedParagraphs();
    if (paragraphs.length === 0) return;

    const alreadyPreamble = paragraphs.every((p) => p.classList.contains("gazette-ementa"));
    for (const p of paragraphs) {
      if (alreadyPreamble) {
        p.classList.remove("gazette-ementa");
        p.style.marginLeft = "";
      } else {
        p.classList.add("gazette-ementa");
        p.style.marginLeft = "";
      }
    }
    commitHtml();
  }

  function adjustParagraphIndent(deltaPercent: number) {
    const paragraphs = getSelectedParagraphs();
    if (paragraphs.length === 0) return;

    for (const p of paragraphs) {
      const currentInline = parseFloat(p.style.marginLeft);
      const base = Number.isFinite(currentInline)
        ? currentInline
        : p.classList.contains("gazette-ementa")
          ? ementaIndentPercent
          : 0;
      const next = Math.max(0, Math.min(60, Math.round((base + deltaPercent) / 5) * 5));
      if (next === 0) {
        p.classList.remove("gazette-ementa");
        p.style.marginLeft = "";
      } else {
        p.style.marginLeft = `${next}%`;
      }
    }
    commitHtml();
  }

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
      <div className="flex flex-wrap items-center gap-1 border-b border-zinc-200/80 bg-zinc-50/80 px-2 py-1.5">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec("bold")}
          className="rounded-lg p-1.5 text-zinc-700 hover:bg-white hover:shadow-sm"
          title="Negrito"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec("italic")}
          className="rounded-lg p-1.5 text-zinc-700 hover:bg-white hover:shadow-sm"
          title="Itálico"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec("underline")}
          className="rounded-lg p-1.5 text-zinc-700 hover:bg-white hover:shadow-sm"
          title="Sublinhado"
        >
          <Underline className="h-3.5 w-3.5" />
        </button>
        <span className="mx-0.5 h-4 w-px bg-zinc-200" />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec("justifyLeft")}
          className="rounded-lg p-1.5 text-zinc-700 hover:bg-white hover:shadow-sm"
          title="Alinhar à esquerda"
        >
          <AlignLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec("justifyCenter")}
          className="rounded-lg p-1.5 text-zinc-700 hover:bg-white hover:shadow-sm"
          title="Centralizar parágrafo"
        >
          <AlignCenter className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec("justifyRight")}
          className="rounded-lg p-1.5 text-zinc-700 hover:bg-white hover:shadow-sm"
          title="Alinhar à direita"
        >
          <AlignRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec("justifyFull")}
          className="rounded-lg p-1.5 text-zinc-700 hover:bg-white hover:shadow-sm"
          title="Justificar parágrafo"
        >
          <AlignJustify className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec("insertUnorderedList")}
          className="rounded-lg p-1.5 text-zinc-700 hover:bg-white hover:shadow-sm"
          title="Lista com marcadores"
        >
          <List className="h-3.5 w-3.5" />
        </button>
        <span className="mx-0.5 h-4 w-px bg-zinc-200" />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={togglePreamble}
          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/80 px-2 py-1 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100"
          title="Aplicar/remover formato de Preâmbulo (Ementa recuada)"
        >
          <Pilcrow className="h-3 w-3" />
          Preâmbulo
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => adjustParagraphIndent(-5)}
          className="rounded-lg p-1.5 text-zinc-700 hover:bg-white hover:shadow-sm"
          title="Diminuir recuo do parágrafo (-5%)"
        >
          <IndentDecrease className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => adjustParagraphIndent(5)}
          className="rounded-lg p-1.5 text-zinc-700 hover:bg-white hover:shadow-sm"
          title="Aumentar recuo do parágrafo (+5%)"
        >
          <IndentIncrease className="h-3.5 w-3.5" />
        </button>
      </div>
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        style={
          {
            "--gazette-ementa-indent": `${ementaIndentPercent}%`,
          } as React.CSSProperties
        }
        onInput={() => commitHtml()}
        className="gazette-content max-h-64 min-h-[150px] overflow-y-auto p-3 text-xs leading-relaxed text-zinc-800 outline-none focus:bg-blue-50/15"
      />
    </div>
  );
}

export function EditionLayoutEditor() {
  const [doc, rawSetDoc] = useState<DiagramadorDocument>(() => createDefaultDocument());
  const undoStackRef = useRef<DiagramadorDocument[]>([]);
  const redoStackRef = useRef<DiagramadorDocument[]>([]);
  const lastHistoryPushAtRef = useRef<number>(0);
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 });
  const { addEditionsBatch } = useEditions();
  const [topBarCollapsed, setTopBarCollapsed] = useState(false);
  const [superEditorOpen, setSuperEditorOpen] = useState(false);
  const [preflightOpen, setPreflightOpen] = useState(false);
  const [calhauModalOpen, setCalhauModalOpen] = useState(false);
  const [calhauTargetAfterBlockId, setCalhauTargetAfterBlockId] = useState<string | null>(null);
  const [calhauSuggestedHeightMm, setCalhauSuggestedHeightMm] = useState<number | null>(null);
  const [optimizingPdfs, setOptimizingPdfs] = useState(false);
  const [publishingPortal, setPublishingPortal] = useState(false);
  const [isDraggingExternalFile, setIsDraggingExternalFile] = useState(false);
  const [pendingInsertDialog, setPendingInsertDialog] = useState<{
    kind: "word" | "pdf" | "calhau";
    files: File[];
  } | null>(null);
  const externalDragDepthRef = useRef(0);
  const busyOpLockRef = useRef<boolean>(false);
  const operationCancelRef = useRef<{
    cancelled: boolean;
    controller: AbortController | null;
  }>({ cancelled: false, controller: null });

  function cancelCurrentOperation() {
    operationCancelRef.current.cancelled = true;
    try {
      operationCancelRef.current.controller?.abort();
    } catch {
      // ignora
    }
    operationCancelRef.current.controller = null;
    busyOpLockRef.current = false;
    setImportProgress(null);
    setImporting(null);
    setPublishingPortal(false);
    setExportingFormat(null);
    flashStatus("Envio / operação cancelada.");
  }

  async function runWithProgress<T>(
    title: string,
    detail: string,
    work: () => Promise<T>
  ): Promise<T | undefined> {
    if (busyOpLockRef.current) {
      flashStatus("Aguarde a operação atual terminar antes de clicar novamente.");
      return undefined;
    }
    busyOpLockRef.current = true;
    operationCancelRef.current = {
      cancelled: false,
      controller: new AbortController(),
    };
    let pct = 15;
    setImportProgress({
      title,
      detail,
      percent: pct,
      etaLabel: "Processando...",
    });
    const tick = window.setInterval(() => {
      if (operationCancelRef.current.cancelled) return;
      pct = pct < 70 ? pct + 9 : pct < 92 ? pct + 3 : 92;
      setImportProgress((prev) =>
        prev
          ? {
            ...prev,
            percent: pct,
            etaLabel: pct >= 85 ? "Quase lá..." : "Processando...",
          }
          : prev
      );
    }, 650);
    try {
      const result = await work();
      if (operationCancelRef.current.cancelled) {
        return undefined;
      }
      setImportProgress({
        title,
        detail: "Concluído!",
        percent: 100,
        etaLabel: "Pronto",
      });
      await new Promise((r) => window.setTimeout(r, 260));
      return result;
    } finally {
      window.clearInterval(tick);
      busyOpLockRef.current = false;
      operationCancelRef.current.controller = null;
      setImportProgress(null);
    }
  }
  const [activeClickedSnippet, setActiveClickedSnippet] = useState<{
    blockId: string;
    text: string;
    ts: number;
  } | null>(null);
  const lastClickedSnippetKeyRef = useRef<string>("");

  function syncHistoryCounts() {
    setHistoryCounts({
      undo: undoStackRef.current.length,
      redo: redoStackRef.current.length,
    });
  }

  function resetHistory() {
    undoStackRef.current = [];
    redoStackRef.current = [];
    lastHistoryPushAtRef.current = 0;
    syncHistoryCounts();
  }

  // Wrapper de setDoc que registra automaticamente snapshots para Ctrl+Z / Ctrl+Y em qualquer alteração
  function setDoc(
    updater:
      | DiagramadorDocument
      | ((prev: DiagramadorDocument) => DiagramadorDocument)
  ) {
    rawSetDoc((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      if (next === prev) return prev;
      hasUserEditedRef.current = true;

      const now = Date.now();
      // Agrupa digitações contínuas em até 650ms num único passo de Desfazer
      if (
        undoStackRef.current.length === 0 ||
        now - lastHistoryPushAtRef.current > 650
      ) {
        undoStackRef.current.push(prev);
        if (undoStackRef.current.length > 40) {
          undoStackRef.current.shift();
        }
        lastHistoryPushAtRef.current = now;
      }
      redoStackRef.current = [];
      syncHistoryCounts();
      return next;
    });
  }

  function handleUndo() {
    if (undoStackRef.current.length === 0) return;
    const previous = undoStackRef.current.pop();
    if (!previous) return;
    rawSetDoc((current) => {
      redoStackRef.current.push(current);
      if (redoStackRef.current.length > 40) {
        redoStackRef.current.shift();
      }
      return previous;
    });
    lastHistoryPushAtRef.current = 0;
    syncHistoryCounts();
    flashStatus("Alteração desfeita (Ctrl+Z).");
  }

  function handleRedo() {
    if (redoStackRef.current.length === 0) return;
    const nextDoc = redoStackRef.current.pop();
    if (!nextDoc) return;
    rawSetDoc((current) => {
      undoStackRef.current.push(current);
      if (undoStackRef.current.length > 40) {
        undoStackRef.current.shift();
      }
      return nextDoc;
    });
    lastHistoryPushAtRef.current = 0;
    syncHistoryCounts();
    flashStatus("Alteração refeita (Ctrl+Y).");
  }
  const [projectId, setProjectId] = useState<string>(() => createProjectId());
  const [projectName, setProjectName] = useState<string>("Edição nº 1.551");
  const [projectCreatedAt, setProjectCreatedAt] = useState<string>(() =>
    new Date().toISOString()
  );
  const [projectsList, setProjectsList] = useState<DiagramadorProjectSummary[]>([]);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [projectModalOpen, setProjectModalOpen] = useState<"list" | "new" | "shortcuts" | null>(
    null
  );
  const [newProjectNameInput, setNewProjectNameInput] = useState("");
  const [newProjectEditionInput, setNewProjectEditionInput] = useState("");
  const [hasSavedTemplate, setHasSavedTemplate] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const hasUserEditedRef = useRef<boolean>(false);

  const [activeTab, setActiveTab] = useState<EditorTab>("estilo");
  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(false);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>("blk-act-1");
  const [totalPagesCount, setTotalPagesCount] = useState<number>(3);
  const [activePageJump, setActivePageJump] = useState<number>(1);
  const [activeTableState, setActiveTableState] = useState<{
    active: boolean;
    canMergeUp: boolean;
    canMergeDown: boolean;
    canSplitUp: boolean;
    canSplitDown: boolean;
  }>({
    active: false,
    canMergeUp: false,
    canMergeDown: false,
    canSplitUp: false,
    canSplitDown: false,
  });
  const [tableInsertMenuOpen, setTableInsertMenuOpen] = useState(false);
  const [tableColorMenuOpen, setTableColorMenuOpen] = useState(false);
  const [tableGridHover, setTableGridHover] = useState<{ r: number; c: number }>({ r: 3, c: 3 });
  const [tableColorScope, setTableColorScope] = useState<"cell" | "row">("cell");

  useEffect(() => {
    const onTableState = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          active: boolean;
          canMergeUp: boolean;
          canMergeDown: boolean;
          canSplitUp: boolean;
          canSplitDown: boolean;
        }>
      ).detail;
      if (detail) setActiveTableState(detail);
    };
    window.addEventListener("diagramador-table-state", onTableState);
    return () => window.removeEventListener("diagramador-table-state", onTableState);
  }, []);

  const dispatchRibbonTableAction = (action: string, payload?: Record<string, unknown>) => {
    if (action === "insert-table") {
      if (!selectedBlock || selectedBlock.type !== "act-content") {
        flashStatus("Clique em um bloco de texto na página onde deseja inserir a tabela.");
        return;
      }
      window.dispatchEvent(
        new CustomEvent("diagramador-table-action", { detail: { action, payload } })
      );
      setTableInsertMenuOpen(false);
      flashStatus(`Tabela ${payload?.rows ?? 3}×${payload?.cols ?? 3} inserida!`);
      return;
    }
    if (!activeTableState.active) {
      flashStatus("Clique dentro de uma célula de tabela primeiro para usar os controles de Tabela.");
      return;
    }
    window.dispatchEvent(
      new CustomEvent("diagramador-table-action", { detail: { action, payload } })
    );
  };
  const [blockPagesMap, setBlockPagesMap] = useState<Record<string, BlockPageSliceInfo[]>>({});
  const [zoom, setZoom] = useState<number>(0.72);
  const [pageViewMode, setPageViewMode] = useState<"single" | "spread">("single");
  const [importing, setImporting] = useState<"word" | "pdf" | "embed-pdf" | null>(null);
  const [exportingFormat, setExportingFormat] = useState<"ai" | "docx" | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);
  const [importProgress, setImportProgress] = useState<ImportProgressState | null>(null);
  const [importMode, setImportMode] = useState<"replace" | "cursor" | "append">("replace");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showExpedienteFields, setShowExpedienteFields] = useState(false);

  // Revisor Ortográfico PT-BR, Preflight & Localizar/Substituir
  const [spellCheckEnabled, setSpellCheckEnabled] = useState<boolean>(true);
  const [assistantOpen, setAssistantOpen] = useState<boolean>(false);
  const [assistantTab, setAssistantTab] = useState<AssistantTab>("revisor");
  const [ignoredIssueIds, setIgnoredIssueIds] = useState<Set<string>>(() => new Set());
  const [highlightedBlockId, setHighlightedBlockId] = useState<string | null>(null);
  const [findQuery, setFindQuery] = useState<string>("");
  const [replaceValue, setReplaceValue] = useState<string>("");
  const [matchCase, setMatchCase] = useState<boolean>(false);
  const highlightTimerRef = useRef<number | null>(null);

  const wordInputRef = useRef<HTMLInputElement | null>(null);
  const insertWordAtCursorRef = useRef<boolean>(false);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const embedPdfInputRef = useRef<HTMLInputElement | null>(null);
  const calhauInputRef = useRef<HTMLInputElement | null>(null);
  const crestInputRef = useRef<HTMLInputElement | null>(null);
  const projectBackupInputRef = useRef<HTMLInputElement | null>(null);
  const savedA4RangeRef = useRef<Range | null>(null);
  const savedA4ContainerRef = useRef<HTMLElement | null>(null);
  const lastLiveA4RangeRef = useRef<Range | null>(null);
  const lastLiveA4CursorSnapRef = useRef<{
    blockId: string;
    absoluteChildIndex: number;
    anchorText: string;
  } | null>(null);
  const lastLiveA4ContainerRef = useRef<HTMLElement | null>(null);
  const embedAsNewBlockRef = useRef<boolean>(false);
  const [selectionMetrics, setSelectionMetrics] = useState<{
    fontPt: number;
    leadingPt: number;
    paraGapPx: number;
  }>({
    fontPt: 9.5,
    leadingPt: 11.9,
    paraGapPx: 6,
  });

  function readElementMetrics(el: HTMLElement | null) {
    if (!el) return;
    const cs = window.getComputedStyle(el);
    const fontPx = parseFloat(cs.fontSize);
    const lhPx = parseFloat(cs.lineHeight);
    const mbPx = parseFloat(cs.marginBottom);
    const fontPt = Number.isFinite(fontPx)
      ? Math.round(fontPx * 0.75 * 10) / 10
      : doc.settings.fontSizePt;
    const leadingPt = Number.isFinite(lhPx)
      ? Math.round(lhPx * 0.75 * 10) / 10
      : Math.round(fontPt * doc.settings.lineHeight * 10) / 10;
    const paraGapPx = Number.isFinite(mbPx)
      ? Math.round(mbPx)
      : doc.settings.paragraphSpacingPx;
    setSelectionMetrics({ fontPt, leadingPt, paraGapPx });
  }

  // Mantém os indicadores sincronizados quando os sliders globais mudam
  useEffect(() => {
    setSelectionMetrics({
      fontPt: Number(doc.settings.fontSizePt.toFixed(1)),
      leadingPt: Math.round(doc.settings.fontSizePt * doc.settings.lineHeight * 10) / 10,
      paraGapPx: doc.settings.paragraphSpacingPx,
    });
  }, [doc.settings.fontSizePt, doc.settings.lineHeight, doc.settings.paragraphSpacingPx]);

  // Memoriza a última seleção ativa dentro da folha A4 e lê o tamanho exato em pt (como no InDesign!)
  useEffect(() => {
    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const anchor = sel.anchorNode;
      let node: Node | null = anchor;
      let blockContainer: HTMLElement | null = null;
      let targetEl: HTMLElement | null =
        anchor instanceof HTMLElement ? anchor : anchor?.parentElement ?? null;

      while (node) {
        if (
          node instanceof HTMLElement &&
          node.hasAttribute("data-diagramador-block-id")
        ) {
          blockContainer = node;
          break;
        }
        node = node.parentNode;
      }

      if (blockContainer) {
        lastLiveA4ContainerRef.current = blockContainer;
        const liveRange = sel.getRangeAt(0).cloneRange();
        lastLiveA4RangeRef.current = liveRange;

        // Salva snapshot numérico imune a re-render/detach do DOM enquanto a janela de arquivo do Windows estiver aberta!
        const snapBlockId = blockContainer.getAttribute("data-diagramador-block-id") || "";
        if (snapBlockId) {
          let anchorEl: Node | null = liveRange.endContainer;
          if (anchorEl === blockContainer) {
            anchorEl =
              blockContainer.childNodes[
              Math.min(liveRange.endOffset, Math.max(0, blockContainer.childNodes.length - 1))
              ] ?? null;
          } else {
            while (anchorEl && anchorEl.parentNode !== blockContainer) {
              anchorEl = anchorEl.parentNode;
            }
          }
          const directEls = Array.from(blockContainer.children);
          const idxInSlice = anchorEl
            ? directEls.indexOf(anchorEl as Element)
            : -1;
          const sliceStartRaw = blockContainer.getAttribute("data-slice-start");
          const sliceKindAttr = blockContainer.getAttribute("data-slice-kind");
          const parentChildIdxRaw = blockContainer.getAttribute("data-slice-parent-child-index");
          const sliceStart = sliceStartRaw !== null ? parseInt(sliceStartRaw, 10) : NaN;
          const parentChildIdx = parentChildIdxRaw !== null ? parseInt(parentChildIdxRaw, 10) : NaN;
          if (idxInSlice >= 0) {
            let absIdx: number;
            if (
              sliceKindAttr &&
              sliceKindAttr !== "children" &&
              Number.isFinite(parentChildIdx)
            ) {
              // Para fatias de tabela, lista ou parágrafo, sliceStart é índice de linha/item/palavra — não de filho!
              absIdx = parentChildIdx;
            } else if (!sliceKindAttr || sliceKindAttr === "children") {
              absIdx = Number.isFinite(sliceStart) ? sliceStart + idxInSlice : idxInSlice;
            } else {
              absIdx = -1;
            }
            if (absIdx >= 0) {
              const anchorText = (anchorEl?.textContent ?? "")
                .replace(/\s+/g, " ")
                .trim()
                .slice(0, 80);
              lastLiveA4CursorSnapRef.current = {
                blockId: snapBlockId,
                absoluteChildIndex: absIdx,
                anchorText,
              };
            }
          }
        }
        // Procura o parágrafo ou célula mais próximo para leitura precisa de pt / entrelinha / margem
        let probe: HTMLElement | null = targetEl;
        while (probe && probe !== blockContainer) {
          const tag = probe.tagName;
          if (tag === "P" || tag === "LI" || tag === "TD" || tag === "TH") {
            targetEl = probe;
            break;
          }
          probe = probe.parentElement;
        }
        readElementMetrics(targetEl ?? blockContainer);

        const clickedBlockId = blockContainer.getAttribute("data-diagramador-block-id") || "";
        const clickedText = (targetEl?.textContent ?? "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 80);
        if (clickedBlockId && clickedText.length >= 4) {
          const key = `${clickedBlockId}::${clickedText}`;
          if (key !== lastClickedSnippetKeyRef.current) {
            lastClickedSnippetKeyRef.current = key;
            setActiveClickedSnippet({
              blockId: clickedBlockId,
              text: clickedText,
              ts: Date.now(),
            });
          }
        }
      }
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () => document.removeEventListener("selectionchange", onSelectionChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.settings.fontSizePt, doc.settings.lineHeight, doc.settings.paragraphSpacingPx]);

  function formatTimeHHMM(iso = new Date().toISOString()): string {
    return new Intl.DateTimeFormat("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  }

  function formatDateTimeShort(iso: string): string {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  }

  async function refreshProjectsList() {
    try {
      const list = await listDiagramadorProjects();
      setProjectsList(list);
    } catch {
      // ignora
    }
  }

  // Carrega último projeto salvo do IndexedDB (ou migra rascunho anterior do localStorage)
  useEffect(() => {
    let cancelled = false;

    async function bootstrapStorage() {
      const savedCrest = (() => {
        try {
          return localStorage.getItem(CREST_STORAGE_KEY);
        } catch {
          return null;
        }
      })();

      try {
        const [list, savedTpl] = await Promise.all([
          listDiagramadorProjects(),
          getDefaultTemplate(),
        ]);
        if (!cancelled) {
          setProjectsList(list);
          setHasSavedTemplate(Boolean(savedTpl));
        }

        const lastId = getLastActiveProjectId();
        const targetId =
          (lastId && list.some((p) => p.id === lastId) ? lastId : list[0]?.id) ?? null;

        if (targetId) {
          const loaded = await getDiagramadorProject(targetId);
          if (loaded && !cancelled) {
            const normalizedDoc: DiagramadorDocument = {
              ...loaded.doc,
              metadata: {
                ...loaded.doc.metadata,
                crestDataUrl: loaded.doc.metadata.crestDataUrl || savedCrest || null,
              },
              blocks: Array.isArray(loaded.doc.blocks) ? loaded.doc.blocks : [],
            };
            setProjectId(loaded.id);
            setProjectName(loaded.name);
            setProjectCreatedAt(loaded.createdAt);
            rawSetDoc(normalizedDoc);
            resetHistory();
            setSelectedBlockId(normalizedDoc.blocks[0]?.id ?? null);
            setLastSavedTime(formatTimeHHMM(loaded.updatedAt));
            setSaveState("saved");
            setLastActiveProjectId(loaded.id);
            hasUserEditedRef.current = false;
            setStorageReady(true);
            return;
          }
        }

        // Migração automática do rascunho legado do localStorage para o primeiro projeto no IndexedDB
        const legacyDraft = localStorage.getItem(DRAFT_STORAGE_KEY);
        if (legacyDraft && !cancelled) {
          const parsed = JSON.parse(legacyDraft) as DiagramadorDocument;
          if (parsed?.metadata && parsed?.settings && Array.isArray(parsed?.blocks)) {
            if (savedCrest && !parsed.metadata.crestDataUrl) {
              parsed.metadata.crestDataUrl = savedCrest;
            }
            parsed.blocks = splitLongActBlocks(parsed.blocks);
            const newId = createProjectId();
            const nowIso = new Date().toISOString();
            const initialName = `Edição nº ${parsed.metadata.editionNumber || "1.551"}`;
            const migrated: DiagramadorProject = {
              id: newId,
              name: initialName,
              editionNumber: parsed.metadata.editionNumber || "1.551",
              createdAt: nowIso,
              updatedAt: nowIso,
              blocksCount: parsed.blocks.length,
              doc: parsed,
            };
            await saveDiagramadorProject(migrated);
            setLastActiveProjectId(newId);
            setProjectId(newId);
            setProjectName(initialName);
            setProjectCreatedAt(nowIso);
            rawSetDoc(parsed);
            resetHistory();
            setSelectedBlockId(parsed.blocks[0]?.id ?? null);
            setLastSavedTime(formatTimeHHMM(nowIso));
            setSaveState("saved");
            await refreshProjectsList();
            setStorageReady(true);
            return;
          }
        }

        if (savedTpl && !cancelled) {
          rawSetDoc((prev) => ({
            ...prev,
            metadata: {
              ...savedTpl.metadata,
              dateLabel: formatPortugueseFullDate(),
              crestDataUrl: savedTpl.metadata.crestDataUrl || savedCrest || null,
            },
            settings: { ...savedTpl.settings },
            expediente: { ...savedTpl.expediente },
          }));
        } else if (savedCrest && !cancelled) {
          rawSetDoc((prev) => ({
            ...prev,
            metadata: { ...prev.metadata, crestDataUrl: savedCrest },
          }));
        }
        if (!cancelled) setStorageReady(true);
      } catch {
        // Não marca storageReady em caso de falha de leitura para NUNCA sobrescrever projeto salvo com o rascunho padrão de 3 páginas
      }
    }

    void bootstrapStorage();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleExportAttosBackup() {
    await persistCurrentProject(true);
    const payload = {
      format: "attos2-project",
      version: 1,
      exportedAt: new Date().toISOString(),
      projectName,
      doc,
    };
    const json = JSON.stringify(payload);
    const blob = new Blob([json], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const safeName = (projectName || `Edicao_${doc.metadata.editionNumber || "sem_numero"}`)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeName || "edicao"}.attos`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    flashStatus(`Arquivo de segurança "${safeName || "edicao"}.attos" baixado no computador!`);
  }

  async function handleImportAttosBackup(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        format?: string;
        projectName?: string;
        doc?: DiagramadorDocument;
      };
      const importedDoc =
        parsed?.doc && Array.isArray(parsed.doc.blocks)
          ? parsed.doc
          : Array.isArray((parsed as unknown as DiagramadorDocument)?.blocks)
            ? (parsed as unknown as DiagramadorDocument)
            : null;
      if (!importedDoc) {
        flashStatus("Arquivo inválido: selecione um arquivo .attos salvo pelo Diagramador.");
        return;
      }
      setDoc(importedDoc);
      if (parsed.projectName && typeof parsed.projectName === "string") {
        setProjectName(parsed.projectName);
      } else {
        setProjectName(file.name.replace(/\.(attos|json)$/i, ""));
      }
      setSelectedBlockId(importedDoc.blocks[0]?.id ?? null);
      flashStatus(
        `Modelo "${file.name}" restaurado com sucesso (${importedDoc.blocks.length} blocos)!`
      );
    } catch {
      flashStatus("Não foi possível ler o arquivo .attos. Verifique se o arquivo não está corrompido.");
    }
  }

  async function persistCurrentProject(silent = true) {
    if (!silent && busyOpLockRef.current) {
      flashStatus("Aguarde o salvamento atual terminar.");
      return;
    }
    const doSave = async () => {
      setSaveState("saving");
      const nowIso = new Date().toISOString();
      const record: DiagramadorProject = {
        id: projectId,
        name: projectName.trim() || `Edição nº ${doc.metadata.editionNumber || "Nova"}`,
        editionNumber: doc.metadata.editionNumber || "",
        createdAt: projectCreatedAt,
        updatedAt: nowIso,
        blocksCount: doc.blocks.length,
        doc,
      };
      try {
        await saveDiagramadorProject(record, { immediateCloud: !silent });
        setLastActiveProjectId(projectId);
        setLastSavedTime(formatTimeHHMM(nowIso));
        setSaveState("saved");
        if (!silent) {
          await refreshProjectsList();
          flashStatus(`Projeto "${record.name}" salvo localmente e sincronizado na nuvem.`);
        }
      } catch {
        setSaveState("error");
        if (!silent) {
          flashStatus("Não foi possível salvar no armazenamento local do navegador.");
        }
      }
    };

    if (silent) {
      await doSave();
    } else {
      await runWithProgress(
        "Salvando projeto na nuvem",
        projectName.trim() || "Sincronizando edição...",
        doSave
      );
    }
  }

  // Auto-save contínuo em IndexedDB (suporta PDFs grandes, queda de luz e logout)
  // Debounce de 2.5s após pausa na digitação para evitar travadinhas ao serializar edições pesadas (10MB+)
  useEffect(() => {
    if (!storageReady || !hasUserEditedRef.current) return;
    const timer = window.setTimeout(() => {
      void persistCurrentProject(true);
    }, 2500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, projectId, projectName, storageReady]);

  async function handleSaveAsDefaultTemplate() {
    try {
      await saveDefaultTemplate({
        savedAt: new Date().toISOString(),
        metadata: {
          ...doc.metadata,
          customCoverMetaLine: "",
        },
        settings: { ...doc.settings },
        expediente: { ...doc.expediente },
      });
      setHasSavedTemplate(true);
      flashStatus(
        "Capa Padrão, Página 2 (Expediente) e estilos salvos! Todos os novos projetos vão iniciar exatamente assim."
      );
    } catch {
      flashStatus("Não foi possível salvar o modelo padrão.");
    }
  }

  async function handleStartNewProject() {
    // Salva o projeto atual antes de iniciar um novo
    await persistCurrentProject(true);
    const fresh = createDefaultDocument();
    const savedTpl = await getDefaultTemplate();

    // Usa o Modelo Padrão salvo (ou herda a Capa + Pág. 2 + Estilo do projeto atual para nunca perder seu layout!)
    const sourceMeta = savedTpl?.metadata ?? doc.metadata;
    const sourceSettings = savedTpl?.settings ?? doc.settings;
    const sourceExpediente = savedTpl?.expediente ?? doc.expediente;

    const edNum = newProjectEditionInput.trim() || fresh.metadata.editionNumber;
    const finalName = newProjectNameInput.trim() || `Edição nº ${edNum}`;

    const nextDoc: DiagramadorDocument = {
      metadata: {
        ...sourceMeta,
        editionNumber: edNum,
        editionType: "",
        dateLabel: formatPortugueseFullDate(),
        customCoverMetaLine: "",
      },
      settings: { ...sourceSettings },
      expediente: { ...sourceExpediente },
      blocks: fresh.blocks,
    };

    const newId = createProjectId();
    const nowIso = new Date().toISOString();
    const newRecord: DiagramadorProject = {
      id: newId,
      name: finalName,
      editionNumber: edNum,
      createdAt: nowIso,
      updatedAt: nowIso,
      blocksCount: nextDoc.blocks.length,
      doc: nextDoc,
    };

    await saveDiagramadorProject(newRecord);
    setLastActiveProjectId(newId);
    setProjectId(newId);
    setProjectName(finalName);
    setProjectCreatedAt(nowIso);
    rawSetDoc(nextDoc);
    resetHistory();
    setSelectedBlockId(nextDoc.blocks[0]?.id ?? null);
    setLastSavedTime(formatTimeHHMM(nowIso));
    setSaveState("saved");
    setProjectModalOpen(null);
    setNewProjectNameInput("");
    setNewProjectEditionInput("");
    await refreshProjectsList();
    flashStatus(
      `Novo projeto "${finalName}" iniciado com sua Capa Padrão e Página 2!`
    );
  }

  async function handleOpenProject(id: string) {
    if (id === projectId) {
      setProjectModalOpen(null);
      return;
    }
    if (busyOpLockRef.current) return;
    const summary = projectsList.find((p) => p.id === id);
    // Fecha o modal imediatamente e mostra barra de progresso para evitar cliques duplicados!
    setProjectModalOpen(null);
    await runWithProgress(
      "Abrindo projeto salvo",
      summary ? `${summary.name} (${summary.blocksCount} blocos)...` : "Carregando edição...",
      async () => {
        await persistCurrentProject(true);
        const loaded = await getDiagramadorProject(id);
        if (!loaded) {
          flashStatus("Não foi possível abrir o projeto selecionado.");
          return;
        }
        setProjectId(loaded.id);
        setProjectName(loaded.name);
        setProjectCreatedAt(loaded.createdAt);
        rawSetDoc(loaded.doc);
        resetHistory();
        setSelectedBlockId(loaded.doc.blocks[0]?.id ?? null);
        setLastActiveProjectId(loaded.id);
        setLastSavedTime(formatTimeHHMM(loaded.updatedAt));
        setSaveState("saved");
        flashStatus(`Projeto "${loaded.name}" aberto.`);
      }
    );
  }

  async function handleDeleteProject(id: string) {
    await deleteDiagramadorProject(id);
    const remaining = await listDiagramadorProjects();
    setProjectsList(remaining);

    if (id === projectId) {
      if (remaining.length > 0) {
        const next = await getDiagramadorProject(remaining[0].id);
        if (next) {
          setProjectId(next.id);
          setProjectName(next.name);
          setProjectCreatedAt(next.createdAt);
          setDoc(next.doc);
          setLastActiveProjectId(next.id);
          setLastSavedTime(formatTimeHHMM(next.updatedAt));
          flashStatus(`Projeto excluído. Retomando "${next.name}".`);
          return;
        }
      }
      const fresh = createDefaultDocument();
      const newId = createProjectId();
      const nowIso = new Date().toISOString();
      setProjectId(newId);
      setProjectName(`Edição nº ${fresh.metadata.editionNumber}`);
      setProjectCreatedAt(nowIso);
      setDoc(fresh);
      setLastActiveProjectId(newId);
      flashStatus("Projeto excluído.");
    } else {
      flashStatus("Projeto excluído.");
    }
  }

  function flashStatus(msg: string) {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((curr) => (curr === msg ? null : curr));
    }, 4500);
  }

  function updateSettings(patch: Partial<DiagramadorDocument["settings"]>) {
    setDoc((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }

  function updateMetadata(patch: Partial<DiagramadorDocument["metadata"]>) {
    setDoc((prev) => ({
      ...prev,
      metadata: { ...prev.metadata, ...patch },
    }));
  }

  function updateExpediente(patch: Partial<ExpedienteData>) {
    setDoc((prev) => ({
      ...prev,
      expediente: { ...prev.expediente, ...patch },
    }));
  }

  /**
   * Divide o HTML COMPLETO de um bloco exatamente no ponto do cursor clicado,
   * respeitando fatias de paginação (data-slice-start / data-slice-end) para
   * NUNCA apagar páginas anteriores ou posteriores quando o bloco está unido!
   */
  function splitFullBlockHtmlAtCursor(
    fullBlockHtml: string,
    container: HTMLElement | null,
    range: Range | null,
    cursorSnap?: { blockId: string; absoluteChildIndex: number; anchorText: string } | null
  ): { beforeHtml: string; afterHtml: string } {
    // Caminho 1 (imune a re-render): usa o índice absoluto capturado no clique diretamente no HTML completo
    if (cursorSnap && cursorSnap.absoluteChildIndex >= 0) {
      const parser = new DOMParser();
      const parsed = parser.parseFromString(`<div>${fullBlockHtml}</div>`, "text/html");
      const root = parsed.body.firstElementChild;
      if (root && root.children.length > 0) {
        const fullChildren = Array.from(root.children);
        const clampedIdx = Math.min(cursorSnap.absoluteChildIndex, fullChildren.length - 1);
        const beforeHtml = fullChildren
          .slice(0, clampedIdx + 1)
          .map((el) => el.outerHTML)
          .join("\n")
          .trim();
        const afterHtml = fullChildren
          .slice(clampedIdx + 1)
          .map((el) => el.outerHTML)
          .join("\n")
          .trim();
        return { beforeHtml, afterHtml };
      }
    }

    if (!container || !range) {
      return { beforeHtml: fullBlockHtml.trim(), afterHtml: "" };
    }

    let anchorNode: Node | null = range.endContainer;
    if (anchorNode === container) {
      anchorNode =
        container.childNodes[
        Math.min(range.endOffset, Math.max(0, container.childNodes.length - 1))
        ] ?? null;
    } else {
      while (anchorNode && anchorNode.parentNode !== container) {
        anchorNode = anchorNode.parentNode;
      }
    }

    const childNodes = Array.from(container.childNodes);
    const splitIndex = anchorNode ? childNodes.indexOf(anchorNode as ChildNode) : -1;

    const serializeNodes = (nodes: ChildNode[]): string => {
      const tmp = document.createElement("div");
      nodes.forEach((n) => tmp.appendChild(n.cloneNode(true)));
      return tmp.innerHTML.trim();
    };

    const sliceBeforeHtml =
      splitIndex >= 0
        ? serializeNodes(childNodes.slice(0, splitIndex + 1))
        : container.innerHTML.trim();
    const sliceAfterHtml =
      splitIndex >= 0 ? serializeNodes(childNodes.slice(splitIndex + 1)) : "";

    const sliceStartRaw = container.getAttribute("data-slice-start");
    const sliceEndRaw = container.getAttribute("data-slice-end");
    const sliceKind = container.getAttribute("data-slice-kind");
    const parentChildIdxRaw = container.getAttribute("data-slice-parent-child-index");
    const sliceStart = sliceStartRaw !== null ? parseInt(sliceStartRaw, 10) : NaN;
    const sliceEnd = sliceEndRaw !== null ? parseInt(sliceEndRaw, 10) : NaN;
    const parentChildIdx = parentChildIdxRaw !== null ? parseInt(parentChildIdxRaw, 10) : NaN;
    const isSlicedContainer =
      Number.isFinite(sliceStart) ||
      Number.isFinite(sliceEnd) ||
      Boolean(sliceKind) ||
      Number.isFinite(parentChildIdx);

    if (
      Number.isFinite(sliceStart) &&
      Number.isFinite(sliceEnd) &&
      (!sliceKind || sliceKind === "children")
    ) {
      const parser = new DOMParser();
      const parsed = parser.parseFromString(`<div>${fullBlockHtml}</div>`, "text/html");
      const root = parsed.body.firstElementChild;
      if (root) {
        const fullChildren = Array.from(root.children);
        const prefixBeforeSlice = fullChildren
          .slice(0, sliceStart)
          .map((el) => el.outerHTML)
          .join("\n");
        const suffixAfterSlice = fullChildren
          .slice(sliceEnd)
          .map((el) => el.outerHTML)
          .join("\n");
        return {
          beforeHtml: [prefixBeforeSlice, sliceBeforeHtml].filter(Boolean).join("\n"),
          afterHtml: [sliceAfterHtml, suffixAfterSlice].filter(Boolean).join("\n"),
        };
      }
    }

    // Se for fatia de tabela, lista ou parágrafo (para-head/para-tail), divide no elemento pai dentro do HTML completo
    // — NUNCA descarta o restante do bloco!
    if (isSlicedContainer) {
      const parser = new DOMParser();
      const parsed = parser.parseFromString(`<div>${fullBlockHtml}</div>`, "text/html");
      const root = parsed.body.firstElementChild;
      if (root && root.children.length > 0 && Number.isFinite(parentChildIdx)) {
        const fullChildren = Array.from(root.children);
        const clampedIdx = Math.max(0, Math.min(parentChildIdx, fullChildren.length - 1));
        return {
          beforeHtml: fullChildren
            .slice(0, clampedIdx + 1)
            .map((el) => el.outerHTML)
            .join("\n")
            .trim(),
          afterHtml: fullChildren
            .slice(clampedIdx + 1)
            .map((el) => el.outerHTML)
            .join("\n")
            .trim(),
        };
      }
      // Fallback 100% seguro: nunca trunca o bloco inteiro para apenas uma fatia
      return { beforeHtml: fullBlockHtml.trim(), afterHtml: "" };
    }

    // Trava extra de integridade: se por qualquer motivo a divisão perder conteúdo relevante do bloco original,
    // preserva o bloco completo intacto e insere o novo conteúdo logo após ele.
    const combinedLen = sliceBeforeHtml.length + sliceAfterHtml.length;
    if (fullBlockHtml.trim().length > 200 && combinedLen < fullBlockHtml.trim().length * 0.75) {
      return { beforeHtml: fullBlockHtml.trim(), afterHtml: "" };
    }

    return { beforeHtml: sliceBeforeHtml, afterHtml: sliceAfterHtml };
  }

  function triggerInsertWordAtCursor() {
    insertWordAtCursorRef.current = importMode === "cursor";
    if (importMode === "cursor") {
      const container = getActiveA4EditableContainer();
      const sel = window.getSelection();
      if (container && sel && sel.rangeCount > 0) {
        savedA4ContainerRef.current = container;
        savedA4RangeRef.current = sel.getRangeAt(0).cloneRange();
      } else if (lastLiveA4ContainerRef.current && lastLiveA4RangeRef.current) {
        savedA4ContainerRef.current = lastLiveA4ContainerRef.current;
        savedA4RangeRef.current = lastLiveA4RangeRef.current.cloneRange();
      } else {
        savedA4ContainerRef.current = null;
        savedA4RangeRef.current = null;
      }
    } else {
      savedA4ContainerRef.current = null;
      savedA4RangeRef.current = null;
    }
    wordInputRef.current?.click();
  }

  async function handleImportWord(
    files: FileList | null,
    modeOverride?: "cursor" | "append" | "replace"
  ) {
    if (!files || files.length === 0) return;
    const fileList = Array.from(files);
    const startedAt = Date.now();
    const effectiveMode = modeOverride ?? importMode;
    const shouldInsertAtCursor =
      modeOverride !== undefined
        ? modeOverride === "cursor"
        : insertWordAtCursorRef.current || importMode === "cursor";
    insertWordAtCursorRef.current = false;

    setImporting("word");
    setImportProgress({
      title: `Importando ${fileList.length === 1 ? "documento Word" : `${fileList.length} documentos Word`}`,
      detail: `Lendo ${fileList[0].name}...`,
      percent: 8,
      etaLabel: "Calculando tempo médio...",
    });
    try {
      const allBlocks: DiagramadorBlock[] = [];
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        const res = await importWordFile(file);
        allBlocks.push(...res.blocks);
        const fraction = (i + 1) / fileList.length;
        setImportProgress({
          title: `Importando Word (${i + 1} de ${fileList.length})`,
          detail: file.name,
          percent: Math.round(fraction * 100),
          etaLabel:
            i + 1 === fileList.length
              ? "Concluindo..."
              : formatEtaRemaining(Date.now() - startedAt, fraction),
        });
      }

      const fileSummary =
        fileList.length === 1 ? fileList[0].name : `${fileList.length} arquivos Word`;

      if (shouldInsertAtCursor) {
        const container = savedA4ContainerRef.current ?? lastLiveA4ContainerRef.current;
        const range = savedA4RangeRef.current ?? lastLiveA4RangeRef.current;
        const cursorSnap = lastLiveA4CursorSnapRef.current;
        const targetBlockId =
          cursorSnap?.blockId ||
          (container && document.body.contains(container)
            ? container.getAttribute("data-diagramador-block-id")
            : null);

        // Divide o bloco COMPLETO exatamente no ponto clicado (imune a re-render enquanto a janela de arquivo estava aberta!)
        if (targetBlockId) {
          setDoc((prev) => {
            const idx = prev.blocks.findIndex((b) => b.id === targetBlockId);
            if (idx < 0) return { ...prev, blocks: [...prev.blocks, ...allBlocks] };
            const current = prev.blocks[idx];
            if (current.type !== "act-content") {
              const next = [...prev.blocks];
              next.splice(idx + 1, 0, ...allBlocks);
              return { ...prev, blocks: next };
            }
            const { beforeHtml, afterHtml } = splitFullBlockHtmlAtCursor(
              current.html,
              container && document.body.contains(container) ? container : null,
              range,
              cursorSnap?.blockId === targetBlockId ? cursorSnap : null
            );
            const replacement: DiagramadorBlock[] = [];
            if (beforeHtml) replacement.push({ ...current, html: beforeHtml });
            replacement.push(...allBlocks);
            if (afterHtml) {
              replacement.push({
                id: `blk-after-word-${Date.now()}`,
                type: "act-content",
                html: afterHtml,
              });
            }
            const next = [...prev.blocks];
            next.splice(idx, 1, ...replacement);
            return { ...prev, blocks: next };
          });

          setSelectedBlockId(allBlocks[0]?.id ?? null);
          flashStatus(
            `${fileSummary} inserido exatamente no ponto clicado (${allBlocks.length} bloco(s)).`
          );
          return;
        }

        // Caso tenha selecionado uma caixa (Secretaria / Decreto) ou outro bloco, insere logo abaixo dele
        setDoc((prev) => {
          const idx = selectedBlockId
            ? prev.blocks.findIndex((b) => b.id === selectedBlockId)
            : -1;
          if (idx >= 0) {
            const next = [...prev.blocks];
            next.splice(idx + 1, 0, ...allBlocks);
            return { ...prev, blocks: next };
          }
          return { ...prev, blocks: [...prev.blocks, ...allBlocks] };
        });
        setSelectedBlockId(allBlocks[0]?.id ?? null);
        flashStatus(
          `${fileSummary} inserido logo abaixo do bloco selecionado (${allBlocks.length} bloco(s)).`
        );
        return;
      }

      setDoc((prev) => ({
        ...prev,
        blocks: effectiveMode === "append" ? [...prev.blocks, ...allBlocks] : allBlocks,
      }));
      setSelectedBlockId(allBlocks[0]?.id ?? null);
      setActiveTab("estilo");
      flashStatus(
        `${fileSummary} importado(s) com ${allBlocks.length} bloco(s) formatados.`
      );
    } catch (err) {
      flashStatus(
        err instanceof Error
          ? `Erro ao importar Word: ${err.message}`
          : "Não foi possível ler o arquivo .docx."
      );
    } finally {
      setImporting(null);
      setImportProgress(null);
      savedA4RangeRef.current = null;
      savedA4ContainerRef.current = null;
      if (wordInputRef.current) wordInputRef.current.value = "";
    }
  }

  async function handleImportPdf(files: FileList | null) {
    if (!files || files.length === 0) return;
    const file = files[0];
    setImporting("pdf");
    setImportProgress({
      title: "Importando PDF da edição",
      detail: `Extraindo capa e texto de ${file.name}...`,
      percent: 30,
      etaLabel: "Tempo médio: ~3s a 8s",
    });
    try {
      const res = await importPdfFileForLayout(file);
      setImportProgress({
        title: "Importando PDF da edição",
        detail: `Organizando ${res.blocks.length} blocos...`,
        percent: 95,
        etaLabel: "Concluindo...",
      });
      setDoc((prev) => ({
        ...prev,
        metadata: {
          ...prev.metadata,
          ...res.metadataPatch,
        },
        blocks: importMode === "append" ? [...prev.blocks, ...res.blocks] : res.blocks,
      }));
      setSelectedBlockId(res.blocks[0]?.id ?? null);
      flashStatus(
        `PDF "${file.name}" importado (${res.blocks.length} blocos extraídos${res.metadataPatch?.editionNumber
          ? ` · Edição ${res.metadataPatch.editionNumber}`
          : ""
        }).`
      );
    } catch (err) {
      flashStatus(
        err instanceof Error
          ? `Erro ao importar PDF: ${err.message}`
          : "Não foi possível importar o PDF."
      );
    } finally {
      setImporting(null);
      setImportProgress(null);
      if (pdfInputRef.current) pdfInputRef.current.value = "";
    }
  }

  function triggerEmbedPdf(asNewBlock = false) {
    embedAsNewBlockRef.current = asNewBlock;
    if (!asNewBlock) {
      const container = getActiveA4EditableContainer();
      const sel = window.getSelection();
      if (container && sel && sel.rangeCount > 0) {
        savedA4ContainerRef.current = container;
        savedA4RangeRef.current = sel.getRangeAt(0).cloneRange();
      } else {
        savedA4ContainerRef.current = null;
        savedA4RangeRef.current = null;
      }
    }
    embedPdfInputRef.current?.click();
  }

  async function handleEmbedPdfPages(
    files: FileList | null,
    modeOverride?: "cursor" | "append" | "replace"
  ) {
    if (!files || files.length === 0) return;
    const effectiveMode = modeOverride ?? importMode;
    const fileList = Array.from(files);
    const startedAt = Date.now();
    operationCancelRef.current = {
      cancelled: false,
      controller: new AbortController(),
    };
    setImporting("embed-pdf");
    setImportProgress({
      title: `Inserindo ${fileList.length === 1 ? "PDF" : `${fileList.length} PDFs`} na coluna`,
      detail: `Preparando ${fileList[0].name}...`,
      percent: 5,
      etaLabel:
        fileList.length > 1
          ? `Tempo médio: ~${Math.max(2, fileList.length * 2)}s`
          : "Calculando tempo médio...",
    });
    try {
      const renderedDocs: { fileName: string; pageCount: number; pageImages: string[] }[] = [];
      let totalPages = 0;

      for (let i = 0; i < fileList.length; i++) {
        if (operationCancelRef.current.cancelled) return;
        const file = fileList[i];
        const rendered = await renderPdfPagesAsImages(file, 2.0, (currPage, docPages) => {
          if (operationCancelRef.current.cancelled) return;
          const fileFraction = (i + currPage / Math.max(1, docPages)) / fileList.length;
          setImportProgress({
            title: `Renderizando arquivo ${i + 1} de ${fileList.length}`,
            detail: `${file.name} · página ${currPage} de ${docPages}`,
            percent: Math.min(98, Math.round(fileFraction * 100)),
            etaLabel: formatEtaRemaining(Date.now() - startedAt, fileFraction),
          });
        });
        if (operationCancelRef.current.cancelled) return;
        if (rendered.pageImages.length > 0) {
          renderedDocs.push(rendered);
          totalPages += rendered.pageImages.length;
        }
      }
      if (operationCancelRef.current.cancelled) return;

      if (renderedDocs.length === 0) {
        flashStatus("Nenhuma página pôde ser renderizada dos PDFs selecionados.");
        return;
      }

      // Cria 1 bloco por página de PDF para permitir fluxo fluido entre Coluna 1 -> Coluna 2 -> Próxima Página A4
      const pdfPageBlocks: DiagramadorBlock[] = [];
      let pageCounter = 0;
      for (const rendered of renderedDocs) {
        rendered.pageImages.forEach((src, pIdx) => {
          pageCounter++;
          pdfPageBlocks.push({
            id: `blk-pdf-${Date.now()}-${pageCounter}-${Math.random().toString(36).slice(2, 5)}`,
            type: "act-content",
            html: `<div class="gazette-pdf-embed" contenteditable="false" data-pdf-name="${rendered.fileName.replace(/"/g, "")}"><img src="${src}" alt="${rendered.fileName} - Página ${pIdx + 1}" /></div>`,
          });
        });
      }

      const container = savedA4ContainerRef.current;
      const range = savedA4RangeRef.current;

      const summaryLabel =
        renderedDocs.length === 1
          ? `PDF "${renderedDocs[0].fileName}" (${totalPages} pág.)`
          : `${renderedDocs.length} PDFs (${totalPages} pág. no total)`;

      // Respeita explicitamente o modo de inserção escolhido (Substituir / No final / No ponto clicado)
      if (!embedAsNewBlockRef.current && effectiveMode === "replace") {
        setDoc((prev) => ({ ...prev, blocks: pdfPageBlocks }));
        setSelectedBlockId(pdfPageBlocks[0]?.id ?? null);
        flashStatus(`${summaryLabel} carregado(s) substituindo a edição.`);
        return;
      }

      if (!embedAsNewBlockRef.current && effectiveMode === "append") {
        setDoc((prev) => ({ ...prev, blocks: [...prev.blocks, ...pdfPageBlocks] }));
        setSelectedBlockId(pdfPageBlocks[0]?.id ?? null);
        flashStatus(`${summaryLabel} inserido(s) no final da edição.`);
        return;
      }

      // Se clicou no meio de um bloco de texto, divide o bloco COMPLETO exatamente onde o cursor estava
      // (imune a re-render enquanto a janela de arquivo estava aberta!)
      const pdfCursorSnap = lastLiveA4CursorSnapRef.current;
      const pdfTargetBlockId =
        pdfCursorSnap?.blockId ||
        (container && document.body.contains(container)
          ? container.getAttribute("data-diagramador-block-id")
          : null);
      if (!embedAsNewBlockRef.current && pdfTargetBlockId) {
        setDoc((prev) => {
          const idx = prev.blocks.findIndex((b) => b.id === pdfTargetBlockId);
          if (idx < 0) return { ...prev, blocks: [...prev.blocks, ...pdfPageBlocks] };
          const current = prev.blocks[idx];
          if (current.type !== "act-content") {
            const next = [...prev.blocks];
            next.splice(idx + 1, 0, ...pdfPageBlocks);
            return { ...prev, blocks: next };
          }
          const { beforeHtml, afterHtml } = splitFullBlockHtmlAtCursor(
            current.html,
            container && document.body.contains(container) ? container : null,
            range,
            pdfCursorSnap?.blockId === pdfTargetBlockId ? pdfCursorSnap : null
          );
          const replacement: DiagramadorBlock[] = [];
          if (beforeHtml) {
            replacement.push({ ...current, html: beforeHtml });
          }
          replacement.push(...pdfPageBlocks);
          if (afterHtml) {
            replacement.push({
              id: `blk-after-${Date.now()}`,
              type: "act-content",
              html: afterHtml,
            });
          }
          const next = [...prev.blocks];
          next.splice(idx, 1, ...replacement);
          return { ...prev, blocks: next };
        });

        setSelectedBlockId(pdfPageBlocks[0]?.id ?? null);
        flashStatus(
          `${summaryLabel} inserido(s) exatamente no ponto clicado e paginado(s) em A4.`
        );
        return;
      }

      // Quando clicado em "+ Anexar PDFs" ou sem cursor ativo: insere após o bloco selecionado
      setDoc((prev) => {
        const idx = selectedBlockId
          ? prev.blocks.findIndex((b) => b.id === selectedBlockId)
          : -1;
        if (idx >= 0) {
          const next = [...prev.blocks];
          next.splice(idx + 1, 0, ...pdfPageBlocks);
          return { ...prev, blocks: next };
        }
        return { ...prev, blocks: [...prev.blocks, ...pdfPageBlocks] };
      });
      setSelectedBlockId(pdfPageBlocks[0]?.id ?? null);
      flashStatus(
        `${summaryLabel} inserido(s) e paginado(s) automaticamente em A4 (2 por coluna).`
      );
    } catch (err) {
      flashStatus(
        err instanceof Error
          ? `Erro ao inserir PDF: ${err.message}`
          : "Não foi possível renderizar os PDFs."
      );
    } finally {
      setImporting(null);
      setImportProgress(null);
      savedA4RangeRef.current = null;
      savedA4ContainerRef.current = null;
      if (embedPdfInputRef.current) embedPdfInputRef.current.value = "";
    }
  }

  async function handleExportIllustratorAI() {
    setExportMenuOpen(false);
    setExportingFormat("ai");
    try {
      await runWithProgress(
        "Exportando para Adobe Illustrator",
        "Gerando pranchetas A4 vetoriais com textos editáveis...",
        async () => {
          await exportSheetsToIllustratorAI(doc);
        }
      );
      flashStatus(
        "Arquivo vetorial editável para Illustrator (.pdf) exportado com pranchetas A4!"
      );
    } catch (err) {
      flashStatus(
        err instanceof Error
          ? `Erro ao exportar para Illustrator: ${err.message}`
          : "Não foi possível exportar para Adobe Illustrator."
      );
    } finally {
      setExportingFormat(null);
    }
  }

  async function handleExportDocx() {
    setExportMenuOpen(false);
    setExportingFormat("docx");
    try {
      await runWithProgress(
        "Exportando Microsoft Word (.docx)",
        "Montando colunas A4, tabelas e imagens embutidas...",
        async () => {
          await exportDocumentToDocx(doc);
        }
      );
      flashStatus("Arquivo Word (.docx) exportado com sucesso.");
    } catch (err) {
      flashStatus(
        err instanceof Error
          ? `Erro ao exportar .docx: ${err.message}`
          : "Não foi possível exportar para Word (.docx)."
      );
    } finally {
      setExportingFormat(null);
    }
  }

  function handleCalhauUpload(
    files: FileList | null,
    modeOverride?: "cursor" | "append" | "replace"
  ) {
    if (!files || files.length === 0) return;
    const effectiveMode = modeOverride ?? importMode;
    const file = files[0];
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : null;
      if (!dataUrl) return;
      const newId = `blk-calhau-${Date.now()}`;
      const calhauBlock: DiagramadorBlock = {
        id: newId,
        type: "act-content",
        html: `<div class="gazette-pdf-embed" contenteditable="false" data-pdf-name="Calhau - ${file.name.replace(/"/g, "")}"><img src="${dataUrl}" alt="Calhau institucional" /></div>`,
      };
      setDoc((prev) => {
        if (effectiveMode === "replace") {
          return { ...prev, blocks: [calhauBlock] };
        }
        if (effectiveMode === "append") {
          return { ...prev, blocks: [...prev.blocks, calhauBlock] };
        }
        const cursorSnap = lastLiveA4CursorSnapRef.current;
        if (cursorSnap?.blockId) {
          const idx = prev.blocks.findIndex((b) => b.id === cursorSnap.blockId);
          if (idx >= 0 && prev.blocks[idx].type === "act-content") {
            const current = prev.blocks[idx];
            const { beforeHtml, afterHtml } = splitFullBlockHtmlAtCursor(
              current.html,
              null,
              null,
              cursorSnap
            );
            const replacement: DiagramadorBlock[] = [];
            if (beforeHtml) replacement.push({ ...current, html: beforeHtml });
            replacement.push(calhauBlock);
            if (afterHtml) {
              replacement.push({
                id: `blk-after-calhau-${Date.now()}`,
                type: "act-content",
                html: afterHtml,
              });
            }
            const next = [...prev.blocks];
            next.splice(idx, 1, ...replacement);
            return { ...prev, blocks: next };
          }
        }
        const idx = selectedBlockId
          ? prev.blocks.findIndex((b) => b.id === selectedBlockId)
          : -1;
        if (idx >= 0) {
          const next = [...prev.blocks];
          next.splice(idx + 1, 0, calhauBlock);
          return { ...prev, blocks: next };
        }
        return { ...prev, blocks: [...prev.blocks, calhauBlock] };
      });
      setSelectedBlockId(newId);
      flashStatus(`Calhau "${file.name}" inserido na coluna.`);
    };
    reader.readAsDataURL(file);
    if (calhauInputRef.current) calhauInputRef.current.value = "";
  }

  function handleInsertBuiltCalhau(payload: CalhauInsertPayload) {
    const newId = `blk-calhau-${Date.now()}`;
    const calhauBlock: DiagramadorBlock = {
      id: newId,
      type: "act-content",
      spanAllColumns: payload.spanAllColumns,
      html: payload.html,
    };

    setDoc((prev) => {
      if (payload.mode === "append") {
        return { ...prev, blocks: [...prev.blocks, calhauBlock] };
      }

      // 1. Se foi aberto pelo botão "+ Calhau abaixo" de um PDF (ou se o bloco selecionado é um PDF/Caixa),
      //    insere exatamente logo após esse bloco!
      const explicitAfterId =
        calhauTargetAfterBlockId ??
        (selectedBlockId &&
          prev.blocks.some(
            (b) =>
              b.id === selectedBlockId &&
              (b.type !== "act-content" ||
                b.html.includes("gazette-pdf-embed") ||
                b.html.includes("<img"))
          )
          ? selectedBlockId
          : null);
      if (explicitAfterId) {
        const idx = prev.blocks.findIndex((b) => b.id === explicitAfterId);
        if (idx >= 0) {
          const next = [...prev.blocks];
          next.splice(idx + 1, 0, calhauBlock);
          return { ...prev, blocks: next };
        }
      }

      // 2. Caso contrário, insere exatamente no parágrafo clicado dentro de um bloco de texto
      const cursorSnap = lastLiveA4CursorSnapRef.current;
      if (cursorSnap?.blockId) {
        const idx = prev.blocks.findIndex((b) => b.id === cursorSnap.blockId);
        if (idx >= 0 && prev.blocks[idx].type === "act-content") {
          const current = prev.blocks[idx];
          const { beforeHtml, afterHtml } = splitFullBlockHtmlAtCursor(
            current.html,
            null,
            null,
            cursorSnap
          );
          const replacement: DiagramadorBlock[] = [];
          if (beforeHtml) replacement.push({ ...current, html: beforeHtml });
          replacement.push(calhauBlock);
          if (afterHtml) {
            replacement.push({
              id: `blk-after-calhau-${Date.now()}`,
              type: "act-content",
              html: afterHtml,
            });
          }
          const next = [...prev.blocks];
          next.splice(idx, 1, ...replacement);
          return { ...prev, blocks: next };
        }
      }
      const idx = selectedBlockId
        ? prev.blocks.findIndex((b) => b.id === selectedBlockId)
        : -1;
      if (idx >= 0) {
        const next = [...prev.blocks];
        next.splice(idx + 1, 0, calhauBlock);
        return { ...prev, blocks: next };
      }
      return { ...prev, blocks: [...prev.blocks, calhauBlock] };
    });
    setSelectedBlockId(newId);
    setCalhauTargetAfterBlockId(null);
    setCalhauSuggestedHeightMm(null);
    flashStatus(
      `Calhau "${payload.label}" inserido! Clique em "↕ Preencher coluna" ou arraste a borda inferior para ajustar.`
    );
  }

  function queueFileInsertConfirmation(kind: "word" | "pdf" | "calhau", files: FileList | File[] | null) {
    if (!files) return;
    const arr = Array.from(files);
    if (arr.length === 0) return;
    setPendingInsertDialog({ kind, files: arr });
  }

  async function confirmPendingInsert(chosenMode: "cursor" | "append" | "replace") {
    const pending = pendingInsertDialog;
    if (!pending) return;
    setPendingInsertDialog(null);
    setImportMode(chosenMode);

    const dt = new DataTransfer();
    pending.files.forEach((f) => dt.items.add(f));
    const fileList = dt.files;

    if (pending.kind === "word") {
      await handleImportWord(fileList, chosenMode);
    } else if (pending.kind === "pdf") {
      embedAsNewBlockRef.current = false;
      await handleEmbedPdfPages(fileList, chosenMode);
    } else {
      handleCalhauUpload(fileList, chosenMode);
    }
  }

  function handleCrestUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    const file = files[0];
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : null;
      if (!dataUrl) return;
      try {
        localStorage.setItem(CREST_STORAGE_KEY, dataUrl);
      } catch {
        // ignora se muito grande
      }
      updateMetadata({ crestDataUrl: dataUrl, useCustomCoverImage: false });
      flashStatus("Brasão oficial atualizado e salvo para próximas edições.");
    };
    reader.readAsDataURL(file);
  }

  async function handleSmartFormat() {
    await runWithProgress(
      "Aplicando Ajuste Inteligente",
      "Padronizando caixas, datas, assinaturas, portarias, atas e unindo blocos...",
      async () => {
        // Permite o navegador pintar a barra de progresso antes do processamento síncrono do DOM
        await new Promise<void>((resolve) => {
          window.requestAnimationFrame(() => window.setTimeout(resolve, 40));
        });
        setDoc((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            fontFamily: "Calibri",
            fontSizePt: 9,
            lineHeight: 1.05,
            paragraphSpacingPx: 2,
            textAlign: "justify",
            tableFontSizePt: 6.5,
            tableLineHeight: 1,
            tableTextAlign: "center",
            boxFontFamily: "Calibri",
            boxFontSizePt: 10,
            boxTextAlign: "center",
            boxBgColor: "#ffffff",
            boxBorderPx: 1.5,
          },
          blocks: applySmartAutoFormat(prev.blocks),
        }));
      }
    );
    flashStatus(
      "Ajuste Inteligente aplicado: texto, tabelas, caixas padronizadas (Calibri 10pt · Centro · Branco), assinaturas e blocos unidos!"
    );
  }

  const preflightStats = useMemo(() => {
    let emptyBlocksCount = 0;
    let embeddedPdfCount = 0;
    let totalChars = 0;
    for (const b of doc.blocks) {
      totalChars += (b.html?.length ?? 0) + (b.title?.length ?? 0) + (b.subtitle?.length ?? 0);
      if (b.type === "act-content") {
        const hasMedia = b.html.includes("gazette-pdf-embed") || b.html.includes("<img");
        if (hasMedia) embeddedPdfCount++;
        const hasTable = b.html.includes("<table");
        const plain = b.html
          .replace(/<[^>]+>/g, "")
          .replace(/&nbsp;/gi, " ")
          .trim();
        if (!hasMedia && !hasTable && plain.length === 0) {
          emptyBlocksCount++;
        }
      }
    }
    const estimatedSizeMb = Math.max(0.1, totalChars / (1024 * 1024));
    return { emptyBlocksCount, embeddedPdfCount, estimatedSizeMb };
  }, [doc.blocks]);

  function handleCleanEmptyBlocks() {
    let removed = 0;
    setDoc((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((b) => {
        if (b.type !== "act-content") return true;
        const hasMedia = b.html.includes("gazette-pdf-embed") || b.html.includes("<img");
        const hasTable = b.html.includes("<table");
        const plain = b.html
          .replace(/<[^>]+>/g, "")
          .replace(/&nbsp;/gi, " ")
          .trim();
        if (!hasMedia && !hasTable && plain.length === 0) {
          removed++;
          return false;
        }
        return true;
      }),
    }));
    flashStatus(
      removed > 0 ? `${removed} bloco(s) vazio(s) removido(s).` : "Nenhum bloco vazio encontrado."
    );
  }

  async function handleOptimizeEmbeddedPdfs() {
    setOptimizingPdfs(true);
    try {
      await runWithProgress(
        "Otimizando PDFs embutidos",
        "Comprimindo imagens para carregamento até 4× mais rápido...",
        async () => {
          const res = await compressEmbeddedPdfImagesInBlocks(doc.blocks);
          if (res.optimizedCount > 0) {
            setDoc((prev) => ({ ...prev, blocks: res.blocks }));
            const savedMb = (res.savedBytes / (1024 * 1024)).toFixed(1);
            flashStatus(
              `${res.optimizedCount} imagem(ns) otimizada(s) — economia de ~${savedMb} MB mantendo nitidez A4!`
            );
          } else {
            flashStatus("Os PDFs desta edição já estão leves e otimizados.");
          }
        }
      );
    } finally {
      setOptimizingPdfs(false);
    }
  }

  async function handlePublishToPortal() {
    setPublishingPortal(true);
    setPreflightOpen(false);
    try {
      await runWithProgress(
        "Publicando edição no Portal (/jornais)",
        "Etapa 1/2: Gerando PDF vetorial e extraindo texto das páginas...",
        async () => {
          const { blob, fileName, pageCount, pagesText } = await buildVectorPdfBlobFromSheets(doc);
          if (operationCancelRef.current.cancelled) return;

          const pdfFile = new File([blob], fileName, { type: "application/pdf" });
          const editionNum = doc.metadata.editionNumber.trim() || "S/N";
          const editionTypeSuffix = doc.metadata.editionType.trim()
            ? ` - ${doc.metadata.editionType.trim()}`
            : "";
          const title = `${doc.metadata.journalShortName} — Edição nº ${editionNum}${editionTypeSuffix}`;
          const summaryText =
            pagesText.find((p) => p.page >= 3 && p.text.length > 40)?.text ??
            pagesText[0]?.text ??
            "Edição oficial publicada diretamente pelo Diagramador Attos 2.";

          const formatBytesLabel = (bytes: number) =>
            bytes < 1024 * 1024
              ? `${Math.max(1, Math.round(bytes / 1024))} KB`
              : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

          setImportProgress((prev) =>
            prev
              ? {
                  ...prev,
                  detail: `Etapa 2/2: Enviando PDF (${formatBytesLabel(pdfFile.size)} · ${pageCount} págs.) para o Portal...`,
                  percent: Math.max(prev.percent, 72),
                }
              : prev
          );

          await addEditionsBatch([
            {
              editionNumber: editionNum,
              organizationName: "Prefeitura Municipal de Itaguaí",
              title,
              summary: `${summaryText.slice(0, 160)}…`,
              status: "published",
              publishedAt: new Date().toISOString(),
              pageCount,
              pdfUrl: URL.createObjectURL(pdfFile),
              coverUrl: (doc.metadata.customCoverDataUrl ?? doc.metadata.crestDataUrl) || undefined,
              fileName,
              fileSizeLabel: formatBytesLabel(pdfFile.size),
              pagesText,
              file: pdfFile,
            },
          ]);

          if (operationCancelRef.current.cancelled) return;
          flashStatus(
            `Edição nº ${editionNum} publicada no Portal (/jornais) com ${pageCount} págs. indexadas para busca!`
          );
        }
      );
    } catch (err) {
      flashStatus(
        err instanceof Error
          ? `Não foi possível publicar no Portal: ${err.message}`
          : "Não foi possível publicar no Portal."
      );
    } finally {
      setPublishingPortal(false);
    }
  }

  function hasExternalFiles(e: React.DragEvent): boolean {
    return Array.from(e.dataTransfer?.types ?? []).includes("Files");
  }

  function handleExternalDragEnter(e: React.DragEvent) {
    if (!hasExternalFiles(e)) return;
    e.preventDefault();
    externalDragDepthRef.current++;
    setIsDraggingExternalFile(true);
  }

  function handleExternalDragOver(e: React.DragEvent) {
    if (!hasExternalFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  }

  function handleExternalDragLeave(e: React.DragEvent) {
    if (!hasExternalFiles(e)) return;
    e.preventDefault();
    externalDragDepthRef.current = Math.max(0, externalDragDepthRef.current - 1);
    if (externalDragDepthRef.current === 0) {
      setIsDraggingExternalFile(false);
    }
  }

  async function handleExternalFileDrop(e: React.DragEvent) {
    if (!hasExternalFiles(e)) return;
    e.preventDefault();
    externalDragDepthRef.current = 0;
    setIsDraggingExternalFile(false);

    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length === 0) return;

    const docxFiles = files.filter((f) => /\.docx$/i.test(f.name));
    const pdfFiles = files.filter((f) => /\.(pdf|ai)$/i.test(f.name));
    const imgFiles = files.filter((f) => /\.(png|jpe?g|webp)$/i.test(f.name));

    if (docxFiles.length > 0) {
      queueFileInsertConfirmation("word", docxFiles);
    } else if (pdfFiles.length > 0) {
      queueFileInsertConfirmation("pdf", pdfFiles);
    } else if (imgFiles.length > 0) {
      queueFileInsertConfirmation("calhau", [imgFiles[0]]);
    }
  }

  function handleAddBlock(type: DiagramadorBlock["type"] | "table") {
    const id = `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let newBlock: DiagramadorBlock;

    if (type === "section-box") {
      newBlock = {
        id,
        type: "section-box",
        title: "PREFEITURA MUNICIPAL DE ITAGUAÍ",
        subtitle: "SECRETARIA MUNICIPAL DE ADMINISTRAÇÃO",
        html: "",
      };
    } else if (type === "act-category") {
      newBlock = {
        id,
        type: "act-category",
        title: "PORTARIAS",
        html: "",
      };
    } else if (type === "table") {
      newBlock = {
        id,
        type: "act-content",
        html: `<p><strong>ANEXO I — QUADRO DEMONSTRATIVO</strong></p>
<table>
  <thead>
    <tr><th>Item</th><th>Descrição</th><th>Valor / Quant.</th></tr>
  </thead>
  <tbody>
    <tr><td>01</td><td>Descrição do item oficial</td><td>R$ 0,00</td></tr>
    <tr><td>02</td><td>Descrição complementar</td><td>R$ 0,00</td></tr>
  </tbody>
</table>`,
      };
    } else {
      newBlock = {
        id,
        type: "act-content",
        html: `<p><strong>PORTARIA Nº 001/2026</strong></p>
<p><strong>O SECRETÁRIO MUNICIPAL</strong>, no uso de suas atribuições legais,</p>
<p><strong>RESOLVE:</strong></p>
<p><strong>Art. 1º</strong> Publicar o presente ato oficial para os devidos fins.</p>`,
      };
    }

    setDoc((prev) => ({ ...prev, blocks: [...prev.blocks, newBlock] }));
    setSelectedBlockId(id);
    setActiveTab("blocos");
  }

  function updateBlock(id: string, patch: Partial<DiagramadorBlock>) {
    setDoc((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  }

  function moveBlock(id: string, direction: -1 | 1) {
    setDoc((prev) => {
      const idx = prev.blocks.findIndex((b) => b.id === id);
      if (idx < 0) return prev;
      const target = idx + direction;
      if (target < 0 || target >= prev.blocks.length) return prev;
      const next = [...prev.blocks];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, blocks: next };
    });
  }

  function mergeBlockWithNext(id: string) {
    setDoc((prev) => {
      const idx = prev.blocks.findIndex((b) => b.id === id);
      if (idx < 0 || idx >= prev.blocks.length - 1) return prev;
      const curr = prev.blocks[idx];
      const next = prev.blocks[idx + 1];
      if (curr.type !== "act-content" || next.type !== "act-content") {
        flashStatus("Só é possível unir blocos de texto consecutivos.");
        return prev;
      }
      const merged: DiagramadorBlock = {
        ...curr,
        html: `${curr.html}\n${next.html}`,
      };
      const updated = [...prev.blocks];
      updated.splice(idx, 2, merged);
      return { ...prev, blocks: updated };
    });
    flashStatus("Bloco unido com o parágrafo abaixo.");
  }

  function splitBlockAtCursor(id: string) {
    const container = getActiveA4EditableContainer();
    const sel = window.getSelection();
    const range =
      container &&
        sel &&
        sel.rangeCount > 0 &&
        container.contains(sel.getRangeAt(0).commonAncestorContainer)
        ? sel.getRangeAt(0)
        : container &&
          lastLiveA4RangeRef.current &&
          container.contains(lastLiveA4RangeRef.current.commonAncestorContainer)
          ? lastLiveA4RangeRef.current
          : null;

    setDoc((prev) => {
      const idx = prev.blocks.findIndex((b) => b.id === id);
      if (idx < 0) return prev;
      const curr = prev.blocks[idx];
      if (curr.type !== "act-content") return prev;

      const parser = new DOMParser();
      const parsed = parser.parseFromString(`<div>${curr.html}</div>`, "text/html");
      const root = parsed.body.firstElementChild;
      if (!root || root.children.length < 2) {
        flashStatus("Este bloco já possui apenas 1 parágrafo.");
        return prev;
      }

      // Determina em qual filho dividir (pelo cursor se disponível, ou no meio do bloco)
      let splitAfterIndex = Math.floor(root.children.length / 2) - 1;
      if (container && range && container.getAttribute("data-diagramador-block-id") === id) {
        let anchor: Node | null = range.endContainer;
        while (anchor && anchor.parentNode !== container) {
          anchor = anchor.parentNode;
        }
        const domChildren = Array.from(container.children);
        const foundIdx = anchor instanceof Element ? domChildren.indexOf(anchor) : -1;
        const sliceStartRaw = container.getAttribute("data-slice-start");
        const sliceStartOffset =
          sliceStartRaw !== null && Number.isFinite(parseInt(sliceStartRaw, 10))
            ? parseInt(sliceStartRaw, 10)
            : 0;
        if (foundIdx >= 0) {
          const globalIdx = sliceStartOffset + foundIdx;
          if (globalIdx < root.children.length - 1) {
            splitAfterIndex = globalIdx;
          } else if (globalIdx === root.children.length - 1 && globalIdx > 0) {
            splitAfterIndex = globalIdx - 1;
          }
        }
      }

      const els = Array.from(root.children);
      const firstHtml = els
        .slice(0, splitAfterIndex + 1)
        .map((e) => e.outerHTML)
        .join("\n");
      const secondHtml = els
        .slice(splitAfterIndex + 1)
        .map((e) => e.outerHTML)
        .join("\n");

      if (!firstHtml || !secondHtml) return prev;

      const updated = [...prev.blocks];
      updated.splice(
        idx,
        1,
        { ...curr, html: firstHtml },
        {
          id: `blk-split-${Date.now()}`,
          type: "act-content",
          html: secondHtml,
        }
      );
      return { ...prev, blocks: updated };
    });
    flashStatus("Bloco separado no ponto selecionado.");
  }

  function mergeAllTextBlocks() {
    setDoc((prev) => {
      const merged: DiagramadorBlock[] = [];
      for (const rawBlock of prev.blocks) {
        // Remove quebras manuais antigas para que tudo flua continuamente sem espaços em branco
        const block: DiagramadorBlock = rawBlock.pageBreakBefore
          ? { ...rawBlock, pageBreakBefore: false }
          : { ...rawBlock };

        // Descarta blocos completamente vazios durante a união
        if (block.type === "act-content") {
          const hasMedia = block.html.includes("<img") || block.html.includes("<table");
          const plain = block.html
            .replace(/<[^>]+>/g, "")
            .replace(/&nbsp;/gi, " ")
            .trim();
          if (!hasMedia && plain.length === 0) continue;
        }

        // Pode unir textos, listas e tabelas comuns em fluxo contínuo (o paginador A4 fatia automaticamente!)
        const isFlowableContent =
          block.type === "act-content" &&
          !block.spanAllColumns &&
          !block.html.includes("gazette-pdf-embed") &&
          !block.html.includes("<img");

        const flatHtml = isFlowableContent ? flattenFlowableHtml(block.html) : block.html;

        const last = merged[merged.length - 1];
        const lastIsFlowable =
          last &&
          last.type === "act-content" &&
          !last.spanAllColumns &&
          !last.html.includes("gazette-pdf-embed") &&
          !last.html.includes("<img");

        if (isFlowableContent && lastIsFlowable) {
          last.html = `${last.html}\n${flatHtml}`;
        } else {
          merged.push(isFlowableContent ? { ...block, html: flatHtml } : block);
        }
      }
      return { ...prev, blocks: merged };
    });
    flashStatus(
      "Todos os quadros unidos em fluxo contínuo automático (textos, listas e tabelas preenchidos sem espaços vazios)."
    );
  }

  function splitAllTextBlocks() {
    if (typeof window === "undefined") return;
    const parser = new DOMParser();
    setDoc((prev) => {
      const expanded: DiagramadorBlock[] = [];
      for (const block of prev.blocks) {
        if (
          block.type !== "act-content" ||
          block.html.includes("gazette-pdf-embed") ||
          block.html.includes("<table")
        ) {
          expanded.push(block);
          continue;
        }
        const parsed = parser.parseFromString(`<div>${block.html}</div>`, "text/html");
        const root = parsed.body.firstElementChild;
        if (!root || root.children.length <= 1) {
          expanded.push(block);
          continue;
        }
        Array.from(root.children).forEach((child, idx) => {
          const text = (child.textContent || "").trim();
          const hasImg = child.outerHTML.includes("<img");
          if (!text && !hasImg) return;
          expanded.push({
            ...block,
            id: idx === 0 ? block.id : `${block.id}-sp${idx}`,
            pageBreakBefore: idx === 0 ? block.pageBreakBefore : undefined,
            html: child.outerHTML,
          });
        });
      }
      return { ...prev, blocks: expanded };
    });
    flashStatus("Todos os blocos de texto foram separados por parágrafo.");
  }

  function removeBlock(id: string) {
    setDoc((prev) => {
      const next = prev.blocks.filter((b) => b.id !== id);
      if (selectedBlockId === id) {
        setSelectedBlockId(next[0]?.id ?? null);
      }
      return { ...prev, blocks: next };
    });
  }

  function handleResetTemplate() {
    const fresh = createDefaultDocument();
    if (doc.metadata.crestDataUrl) {
      fresh.metadata.crestDataUrl = doc.metadata.crestDataUrl;
    }
    setDoc(fresh);
    setSelectedBlockId(fresh.blocks[0]?.id ?? null);
    flashStatus("Modelo padrão restaurado.");
  }

  function handlePrintPdf() {
    const previousTitle = document.title;
    const cleanNum = doc.metadata.editionNumber.replace(/[^\d]/g, "") || "edicao";
    document.title = `Jornal_Oficial_${cleanNum}`;
    window.print();
    window.setTimeout(() => {
      document.title = previousTitle;
    }, 500);
  }

  // Comandos da barra direta sobre a folha A4 (funciona exatamente onde o cursor está!)
  function getActiveA4EditableContainer(): HTMLElement | null {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      let node: Node | null = sel.anchorNode;
      while (node) {
        if (
          node instanceof HTMLElement &&
          node.hasAttribute("data-diagramador-block-id")
        ) {
          return node;
        }
        node = node.parentNode;
      }
    }
    if (
      lastLiveA4ContainerRef.current &&
      document.body.contains(lastLiveA4ContainerRef.current)
    ) {
      return lastLiveA4ContainerRef.current;
    }
    return null;
  }

  function syncActiveA4Container(container: HTMLElement | null) {
    if (!container) return;
    // Dispara o evento nativo "input" no container editável para que o EditableActBlock
    // faça o splice seguro apenas da fatia atual (sliceStart..sliceEnd) dentro do bloco completo,
    // preservando 100% das demais páginas quando o bloco está unido/fatiado!
    container.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function getA4SelectedTableCells(container: HTMLElement): HTMLTableCellElement[] {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return [];
    const range = sel.getRangeAt(0);
    if (!container.contains(range.commonAncestorContainer)) return [];

    const findCell = (node: Node | null): HTMLTableCellElement | null => {
      let curr: Node | null = node;
      while (curr && curr !== container) {
        if (curr instanceof HTMLTableCellElement) return curr;
        curr = curr.parentNode;
      }
      return null;
    };

    const startCell = findCell(range.startContainer);
    const endCell = findCell(range.endContainer);
    if (startCell && endCell && startCell === endCell) {
      return [startCell];
    }

    const hits = Array.from(container.querySelectorAll("td, th")).filter(
      (el): el is HTMLTableCellElement =>
        el instanceof HTMLTableCellElement && range.intersectsNode(el)
    );
    if (hits.length > 0) return hits;
    return startCell ? [startCell] : [];
  }

  function execOnA4(command: string) {
    const container = getActiveA4EditableContainer();

    // Alinhamento horizontal também funciona para quadros (section-box / act-category) e células de tabela (td/th)
    const alignMap: Record<string, "left" | "center" | "right" | "justify"> = {
      justifyLeft: "left",
      justifyCenter: "center",
      justifyRight: "right",
      justifyFull: "justify",
    };

    const targetAlign = alignMap[command];
    if (targetAlign && !container && selectedBlock && selectedBlock.type !== "act-content") {
      updateBlock(selectedBlock.id, {
        horizontalAlign: targetAlign === "justify" ? "center" : targetAlign,
      });
      return;
    }

    if (targetAlign && container) {
      const cells = getA4SelectedTableCells(container);
      if (cells.length > 0) {
        for (const cell of cells) {
          cell.style.textAlign = targetAlign;
          cell.querySelectorAll("p").forEach((p) => {
            p.style.textAlign = targetAlign;
          });
        }
        syncActiveA4Container(container);
        return;
      }

      // Alinha os parágrafos selecionados diretamente via style.textAlign sem usar execCommand
      // (execCommand("justifyCenter") no Chrome quebra tags <p> em <div> e corrompe fatias de blocos!)
      const paragraphs = getA4SelectedParagraphs(container);
      if (paragraphs.length > 0) {
        for (const p of paragraphs) {
          p.style.textAlign = targetAlign;
        }
        syncActiveA4Container(container);
        return;
      }
    }

    document.execCommand(command, false);
    syncActiveA4Container(container);
  }

  function transformPortugueseCase(
    text: string,
    mode: "upper" | "lower" | "title" | "sentence"
  ): string {
    if (mode === "upper") return text.toLocaleUpperCase("pt-BR");
    if (mode === "lower") return text.toLocaleLowerCase("pt-BR");
    if (mode === "sentence") {
      const lower = text.toLocaleLowerCase("pt-BR");
      return lower.replace(
        /(^|[.!?]\s+|\n\s*)([a-zà-ÿ])/g,
        (_, prefix: string, ch: string) => `${prefix}${ch.toLocaleUpperCase("pt-BR")}`
      );
    }

    // "title": Iniciais Maiúsculas em PT-BR (mantém preposições/artigos em minúsculo, exceto na 1ª palavra)
    const lowerWords = new Set([
      "de",
      "da",
      "do",
      "das",
      "dos",
      "e",
      "em",
      "na",
      "no",
      "nas",
      "nos",
      "a",
      "o",
      "as",
      "os",
      "ao",
      "aos",
      "à",
      "às",
      "por",
      "para",
      "com",
      "sem",
      "sob",
    ]);
    let wordIndex = 0;
    return text
      .toLocaleLowerCase("pt-BR")
      .replace(/[a-zà-ÿ]+/g, (word) => {
        const isFirst = wordIndex === 0;
        wordIndex++;
        if (!isFirst && lowerWords.has(word)) {
          return word;
        }
        return word.charAt(0).toLocaleUpperCase("pt-BR") + word.slice(1);
      });
  }

  function applyTextCaseToSelection(
    mode: "upper" | "lower" | "title" | "sentence" | "cycle"
  ) {
    const container = getActiveA4EditableContainer();
    if (!container) {
      if (selectedBlock && selectedBlock.type !== "act-content") {
        const currentTitle = selectedBlock.title ?? "";
        const resolvedMode =
          mode === "cycle"
            ? currentTitle === currentTitle.toLocaleUpperCase("pt-BR")
              ? "lower"
              : currentTitle === currentTitle.toLocaleLowerCase("pt-BR")
                ? "title"
                : "upper"
            : mode;
        updateBlock(selectedBlock.id, {
          title: transformPortugueseCase(currentTitle, resolvedMode),
          ...(selectedBlock.subtitle
            ? { subtitle: transformPortugueseCase(selectedBlock.subtitle, resolvedMode) }
            : {}),
        });
        flashStatus("Caixa do texto atualizada.");
      }
      return;
    }

    const sel = window.getSelection();
    let range: Range | null = null;
    if (sel && sel.rangeCount > 0 && container.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      range = sel.getRangeAt(0);
    } else if (
      savedA4RangeRef.current &&
      container.contains(savedA4RangeRef.current.commonAncestorContainer)
    ) {
      range = savedA4RangeRef.current;
    } else if (
      lastLiveA4RangeRef.current &&
      container.contains(lastLiveA4RangeRef.current.commonAncestorContainer)
    ) {
      range = lastLiveA4RangeRef.current;
    }

    const collectTextNodes = (rootEl: Node): Text[] => {
      const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
      const out: Text[] = [];
      let n: Node | null;
      while ((n = walker.nextNode())) {
        out.push(n as Text);
      }
      return out;
    };

    const resolveEffectiveMode = (sample: string): "upper" | "lower" | "title" | "sentence" => {
      if (mode !== "cycle") return mode;
      const letters = sample.replace(/[^A-Za-zÀ-ÿ]/g, "");
      if (!letters) return "upper";
      if (letters === letters.toLocaleUpperCase("pt-BR")) return "lower";
      if (letters === letters.toLocaleLowerCase("pt-BR")) return "title";
      return "upper";
    };

    if (range && !range.collapsed) {
      const allNodes = collectTextNodes(container);
      const selectedSegments: Array<{ node: Text; start: number; end: number }> = [];

      for (const node of allNodes) {
        if (!range.intersectsNode(node)) continue;
        const val = node.nodeValue ?? "";
        if (!val) continue;
        const start = node === range.startContainer ? range.startOffset : 0;
        const end = node === range.endContainer ? range.endOffset : val.length;
        if (end > start) {
          selectedSegments.push({ node, start, end });
        }
      }

      if (selectedSegments.length > 0) {
        const combined = selectedSegments
          .map((s) => (s.node.nodeValue ?? "").slice(s.start, s.end))
          .join("");
        const effectiveMode = resolveEffectiveMode(combined);
        const transformed = transformPortugueseCase(combined, effectiveMode);

        let cursor = 0;
        for (const seg of selectedSegments) {
          const val = seg.node.nodeValue ?? "";
          const len = seg.end - seg.start;
          const piece = transformed.slice(cursor, cursor + len);
          cursor += len;
          seg.node.nodeValue = val.slice(0, seg.start) + piece + val.slice(seg.end);
        }

        // Restaura a seleção exata no texto transformado
        if (sel) {
          const restored = document.createRange();
          const first = selectedSegments[0];
          const last = selectedSegments[selectedSegments.length - 1];
          restored.setStart(first.node, first.start);
          restored.setEnd(last.node, last.end);
          sel.removeAllRanges();
          sel.addRange(restored);
          savedA4RangeRef.current = restored.cloneRange();
          lastLiveA4RangeRef.current = restored.cloneRange();
        }

        syncActiveA4Container(container);
        flashStatus(
          effectiveMode === "upper"
            ? "Texto convertido para MAIÚSCULAS."
            : effectiveMode === "lower"
              ? "Texto convertido para minúsculas."
              : effectiveMode === "title"
                ? "Texto convertido para Iniciais Maiúsculas."
                : "Texto convertido para formato de frase."
        );
        return;
      }
    }

    // Sem trecho selecionado: aplica nos parágrafos onde está o cursor
    const paragraphs = getA4SelectedParagraphs(container);
    if (paragraphs.length > 0) {
      const sample = paragraphs.map((p) => p.textContent ?? "").join(" ");
      const effectiveMode = resolveEffectiveMode(sample);
      for (const p of paragraphs) {
        const nodes = collectTextNodes(p);
        const combined = nodes.map((n) => n.nodeValue ?? "").join("");
        const transformed = transformPortugueseCase(combined, effectiveMode);
        let cursor = 0;
        for (const n of nodes) {
          const len = (n.nodeValue ?? "").length;
          n.nodeValue = transformed.slice(cursor, cursor + len);
          cursor += len;
        }
      }
      syncActiveA4Container(container);
      flashStatus(
        effectiveMode === "upper"
          ? "Parágrafo convertido para MAIÚSCULAS."
          : effectiveMode === "lower"
            ? "Parágrafo convertido para minúsculas."
            : effectiveMode === "title"
              ? "Parágrafo convertido para Iniciais Maiúsculas."
              : "Parágrafo convertido para formato de frase."
      );
    }
  }

  function applyFontToSelection(font: DiagramadorFontFamily) {
    const container = getActiveA4EditableContainer();
    const fontStack =
      font === "Calibri"
        ? 'Calibri, "Carlito", "Segoe UI", Arial, sans-serif'
        : font === "Arial"
          ? 'Arial, "Helvetica Neue", Helvetica, sans-serif'
          : '"Times New Roman", Times, Georgia, serif';

    if (!container && selectedBlock && selectedBlock.type !== "act-content") {
      updateBlock(selectedBlock.id, { customFontFamily: font });
      return;
    }

    if (container) {
      const cells = getA4SelectedTableCells(container);
      if (cells.length > 0) {
        for (const cell of cells) {
          cell.style.setProperty("font-family", fontStack, "important");
          cell.querySelectorAll<HTMLElement>("p, span, strong, b").forEach((el) => {
            el.style.setProperty("font-family", fontStack, "important");
          });
        }
        syncActiveA4Container(container);
        return;
      }

      const paragraphs = getA4SelectedParagraphs(container);
      if (paragraphs.length > 0) {
        for (const p of paragraphs) {
          p.style.setProperty("font-family", fontStack, "important");
        }
        syncActiveA4Container(container);
        return;
      }
    }
  }

  function adjustSelectionFontSize(deltaPt: number) {
    const container = getActiveA4EditableContainer();

    if (!container && selectedBlock && selectedBlock.type !== "act-content") {
      const base = selectedBlock.customFontSizePt ?? doc.settings.boxFontSizePt ?? 9.5;
      const next = Math.max(6, Math.min(20, Number((base + deltaPt).toFixed(1))));
      updateBlock(selectedBlock.id, { customFontSizePt: next });
      return;
    }

    if (container) {
      const cells = getA4SelectedTableCells(container);
      if (cells.length > 0) {
        let lastNext = selectionMetrics.fontPt;
        for (const cell of cells) {
          const computedPt = Math.round(parseFloat(window.getComputedStyle(cell).fontSize) * 0.75 * 10) / 10;
          const base = Number.isFinite(computedPt)
            ? computedPt
            : doc.settings.boxFontSizePt ?? doc.settings.tableFontSizePt ?? 9;
          const next = Math.max(5.5, Math.min(20, Number((base + deltaPt).toFixed(1))));
          lastNext = next;
          cell.style.setProperty("font-size", `${next}pt`, "important");
          cell.querySelectorAll<HTMLElement>("p, span, strong, b").forEach((el) => {
            el.style.setProperty("font-size", `${next}pt`, "important");
          });
        }
        setSelectionMetrics((m) => ({ ...m, fontPt: lastNext }));
        syncActiveA4Container(container);
        return;
      }

      const paragraphs = getA4SelectedParagraphs(container);
      if (paragraphs.length > 0) {
        let lastNext = selectionMetrics.fontPt;
        for (const p of paragraphs) {
          const computedPt = Math.round(parseFloat(window.getComputedStyle(p).fontSize) * 0.75 * 10) / 10;
          const base = Number.isFinite(computedPt) ? computedPt : doc.settings.fontSizePt;
          const next = Math.max(6, Math.min(22, Number((base + deltaPt).toFixed(1))));
          lastNext = next;
          p.style.setProperty("font-size", `${next}pt`, "important");
        }
        setSelectionMetrics((m) => ({ ...m, fontPt: lastNext }));
        syncActiveA4Container(container);
      }
    }
  }

  function adjustSelectionLeadingPt(deltaPt: number) {
    const container = getActiveA4EditableContainer();
    if (!container) return;

    const cells = getA4SelectedTableCells(container);
    if (cells.length > 0) {
      let lastNext = selectionMetrics.leadingPt;
      for (const cell of cells) {
        const computedLhPt =
          Math.round(parseFloat(window.getComputedStyle(cell).lineHeight) * 0.75 * 10) / 10;
        const base = Number.isFinite(computedLhPt) ? computedLhPt : selectionMetrics.leadingPt;
        const next = Math.max(6, Math.min(28, Number((base + deltaPt).toFixed(1))));
        lastNext = next;
        cell.style.setProperty("--gazette-tbl-lh", `${next}pt`);
        cell.style.setProperty("line-height", `${next}pt`, "important");
      }
      setSelectionMetrics((m) => ({ ...m, leadingPt: lastNext }));
      syncActiveA4Container(container);
      return;
    }

    const paragraphs = getA4SelectedParagraphs(container);
    if (paragraphs.length > 0) {
      let lastNext = selectionMetrics.leadingPt;
      for (const p of paragraphs) {
        const computedLhPt =
          Math.round(parseFloat(window.getComputedStyle(p).lineHeight) * 0.75 * 10) / 10;
        const base = Number.isFinite(computedLhPt) ? computedLhPt : selectionMetrics.leadingPt;
        const next = Math.max(6, Math.min(28, Number((base + deltaPt).toFixed(1))));
        lastNext = next;
        p.style.setProperty("--gazette-line-height", `${next}pt`);
        p.style.setProperty("line-height", `${next}pt`, "important");
      }
      setSelectionMetrics((m) => ({ ...m, leadingPt: lastNext }));
      syncActiveA4Container(container);
    }
  }

  function adjustSelectionParaGap(deltaPx: number) {
    const container = getActiveA4EditableContainer();
    if (!container) return;
    const paragraphs = getA4SelectedParagraphs(container);
    if (paragraphs.length === 0) return;

    let lastNext = selectionMetrics.paraGapPx;
    for (const p of paragraphs) {
      const current = parseFloat(window.getComputedStyle(p).marginBottom);
      const base = Number.isFinite(current) ? current : doc.settings.paragraphSpacingPx;
      const next = Math.max(0, Math.min(24, Math.round(base + deltaPx)));
      lastNext = next;
      p.style.setProperty("--gazette-para-gap", `${next}px`);
      p.style.setProperty("margin-bottom", `${next}px`, "important");
    }
    setSelectionMetrics((m) => ({ ...m, paraGapPx: lastNext }));
    syncActiveA4Container(container);
  }

  function applyLineHeightToSelection(val: string) {
    const container = getActiveA4EditableContainer();
    if (!container) return;

    const cells = getA4SelectedTableCells(container);
    if (cells.length > 0) {
      for (const cell of cells) {
        if (val === "default") {
          cell.style.removeProperty("--gazette-tbl-lh");
          cell.style.removeProperty("line-height");
        } else {
          cell.style.setProperty("--gazette-tbl-lh", val);
          cell.style.setProperty("line-height", val, "important");
        }
      }
      syncActiveA4Container(container);
      return;
    }

    const paragraphs = getA4SelectedParagraphs(container);
    if (paragraphs.length > 0) {
      for (const p of paragraphs) {
        if (val === "default") {
          p.style.removeProperty("--gazette-line-height");
          p.style.removeProperty("line-height");
        } else {
          p.style.setProperty("--gazette-line-height", val);
          p.style.setProperty("line-height", val, "important");
        }
      }
      syncActiveA4Container(container);
    }
  }

  function standardizeAllHeaderBoxes() {
    if (typeof window === "undefined") return;
    const parser = new DOMParser();
    let count = 0;

    setDoc((prev) => ({
      ...prev,
      blocks: prev.blocks.map((block) => {
        if (block.type === "section-box" || block.type === "act-category") {
          count++;
          return {
            ...block,
            horizontalAlign: prev.settings.boxTextAlign ?? "center",
            customFontFamily: undefined,
            customFontSizePt: undefined,
          };
        }
        if (block.type === "act-content" && block.html.includes("<table")) {
          const parsed = parser.parseFromString(`<div>${block.html}</div>`, "text/html");
          const root = parsed.body.firstElementChild;
          if (!root) return block;
          let changed = false;
          root.querySelectorAll("table").forEach((tbl) => {
            const cells = tbl.querySelectorAll("td, th");
            const plain = (tbl.textContent || "").trim();
            // Caixas de título / secretaria vindas do Word (1 célula ou 1 linha curta)
            if (cells.length <= 2 && plain.length > 0 && plain.length <= 160) {
              tbl.classList.add("gazette-header-box");
              cells.forEach((cell) => {
                (cell as HTMLElement).style.removeProperty("text-align");
                (cell as HTMLElement).style.removeProperty("font-size");
                (cell as HTMLElement).style.removeProperty("font-family");
                cell.querySelectorAll<HTMLElement>("p, span").forEach((el) => {
                  el.style.removeProperty("text-align");
                  el.style.removeProperty("font-size");
                  el.style.removeProperty("font-family");
                });
              });
              changed = true;
              count++;
            }
          });
          if (changed) {
            return { ...block, html: root.innerHTML };
          }
        }
        return block;
      }),
    }));

    flashStatus(
      count > 0
        ? `${count} caixa(s) de título padronizada(s) em todo o documento.`
        : "Nenhuma caixa de título encontrada para padronizar."
    );
  }

  function alignVerticalOnA4(align: "top" | "middle" | "bottom") {
    const container = getActiveA4EditableContainer();
    if (container) {
      const cells = getA4SelectedTableCells(container);
      if (cells.length > 0) {
        for (const cell of cells) {
          cell.style.verticalAlign = align;
        }
        syncActiveA4Container(container);
        return;
      }
    }

    if (selectedBlock && selectedBlock.type !== "act-content") {
      updateBlock(selectedBlock.id, { verticalAlign: align });
    }
  }

  function getA4SelectedParagraphs(container: HTMLElement): HTMLElement[] {
    const sel = window.getSelection();
    let range: Range | null =
      sel && sel.rangeCount > 0 && container.contains(sel.getRangeAt(0).commonAncestorContainer)
        ? sel.getRangeAt(0)
        : null;

    if (
      !range &&
      lastLiveA4RangeRef.current &&
      container.contains(lastLiveA4RangeRef.current.commonAncestorContainer)
    ) {
      range = lastLiveA4RangeRef.current;
    }
    if (!range) return [];

    const blockTags = new Set(["P", "DIV", "H1", "H2", "H3", "BLOCKQUOTE", "LI"]);
    const findBlock = (node: Node | null): HTMLElement | null => {
      let curr: Node | null = node;
      while (curr && curr !== container) {
        if (curr instanceof HTMLElement && blockTags.has(curr.tagName)) {
          return curr;
        }
        curr = curr.parentNode;
      }
      return null;
    };

    const startBlock = findBlock(range.startContainer);
    const endBlock = findBlock(range.endContainer);
    if (startBlock && endBlock && startBlock === endBlock) {
      return [startBlock];
    }

    const hits = Array.from(
      container.querySelectorAll("p, div, h1, h2, h3, blockquote, li")
    ).filter(
      (el): el is HTMLElement => el instanceof HTMLElement && range.intersectsNode(el)
    );
    if (hits.length > 0) return hits;
    return startBlock ? [startBlock] : [];
  }

  function toggleA4Preamble() {
    const container = getActiveA4EditableContainer();
    if (!container) return;
    const paragraphs = getA4SelectedParagraphs(container);
    if (paragraphs.length === 0) return;

    const already = paragraphs.every((p) => p.classList.contains("gazette-ementa"));
    for (const p of paragraphs) {
      if (already) {
        p.classList.remove("gazette-ementa");
        p.style.marginLeft = "";
      } else {
        p.classList.add("gazette-ementa");
        p.style.marginLeft = "";
      }
    }
    syncActiveA4Container(container);
  }

  function findA4SelectedLists(container: HTMLElement): (HTMLUListElement | HTMLOListElement)[] {
    const sel = window.getSelection();
    let range: Range | null =
      sel && sel.rangeCount > 0 && container.contains(sel.getRangeAt(0).commonAncestorContainer)
        ? sel.getRangeAt(0)
        : null;
    if (
      !range &&
      lastLiveA4RangeRef.current &&
      container.contains(lastLiveA4RangeRef.current.commonAncestorContainer)
    ) {
      range = lastLiveA4RangeRef.current;
    }
    if (!range) return [];

    const found = new Set<HTMLUListElement | HTMLOListElement>();
    const climb = (node: Node | null) => {
      let curr: Node | null = node;
      while (curr && curr !== container) {
        if (curr instanceof HTMLUListElement || curr instanceof HTMLOListElement) {
          found.add(curr);
        }
        curr = curr.parentNode;
      }
    };
    climb(range.startContainer);
    climb(range.endContainer);

    container.querySelectorAll("ul, ol").forEach((el) => {
      if (
        (el instanceof HTMLUListElement || el instanceof HTMLOListElement) &&
        range &&
        range.intersectsNode(el)
      ) {
        found.add(el);
      }
    });

    return Array.from(found);
  }

  function applyExactIndentToSelection(value: string) {
    const container = getActiveA4EditableContainer();
    if (!container) return;

    const lists = findA4SelectedLists(container);
    const isZeroJustify = value === "0-justify";

    if (lists.length > 0) {
      for (const list of lists) {
        const allTargets = [list, ...Array.from(list.querySelectorAll<HTMLElement>("ul, ol"))];
        for (const target of allTargets) {
          if (isZeroJustify || value === "0px" || value === "0%") {
            target.style.paddingLeft = "0px";
            target.style.listStylePosition = "inside";
            if (isZeroJustify) {
              target.style.textAlign = "justify";
              target.querySelectorAll<HTMLElement>("li").forEach((li) => {
                li.style.textAlign = "justify";
              });
            }
          } else {
            target.style.paddingLeft = value;
            target.style.listStylePosition = "outside";
          }
        }
      }
      syncActiveA4Container(container);
      return;
    }

    const paragraphs = getA4SelectedParagraphs(container);
    if (paragraphs.length === 0) return;

    for (const p of paragraphs) {
      if (isZeroJustify || value === "0px" || value === "0%") {
        p.classList.remove("gazette-ementa");
        p.style.marginLeft = "0px";
        if (isZeroJustify) {
          p.style.textAlign = "justify";
        }
      } else {
        p.classList.remove("gazette-ementa");
        p.style.marginLeft = value;
      }
    }
    syncActiveA4Container(container);
  }

  function adjustA4Indent(deltaPercent: number) {
    const container = getActiveA4EditableContainer();
    if (!container) return;

    // Se o cursor estiver dentro de uma lista (<ul> ou <ol>), ajusta a margem (padding-left) dessa lista (permite até 0px!)
    const lists = findA4SelectedLists(container);
    if (lists.length > 0) {
      for (const list of lists) {
        const defaultPx =
          list.tagName === "OL"
            ? doc.settings.orderedListIndentPx ?? 22
            : doc.settings.unorderedListIndentPx ?? 18;
        const currentInline = parseFloat(list.style.paddingLeft);
        const base = Number.isFinite(currentInline) ? currentInline : defaultPx;
        const stepPx = deltaPercent > 0 ? 4 : -4;
        const nextPx = Math.max(0, Math.min(64, Math.round(base + stepPx)));
        list.style.paddingLeft = `${nextPx}px`;
        list.style.listStylePosition = nextPx === 0 ? "inside" : "outside";
      }
      syncActiveA4Container(container);
      return;
    }

    const paragraphs = getA4SelectedParagraphs(container);
    if (paragraphs.length === 0) return;

    const defaultIndent = doc.settings.ementaIndentPercent ?? 35;
    for (const p of paragraphs) {
      const currentInline = parseFloat(p.style.marginLeft);
      const base = Number.isFinite(currentInline)
        ? currentInline
        : p.classList.contains("gazette-ementa")
          ? defaultIndent
          : 0;
      const next = Math.max(0, Math.min(60, Math.round((base + deltaPercent) / 5) * 5));
      if (next === 0) {
        p.classList.remove("gazette-ementa");
        p.style.marginLeft = "";
      } else {
        p.style.marginLeft = `${next}%`;
      }
    }
    syncActiveA4Container(container);
  }

  // Atalhos de teclado estilo Word / InDesign (Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+S, Ctrl+Enter, etc.)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && assistantOpen) {
        setAssistantOpen(false);
        return;
      }

      // Shift + F3 -> Alterna MAIÚSCULAS / minúsculas / Iniciais Maiúsculas (igual ao Word)
      if (e.shiftKey && !e.ctrlKey && !e.metaKey && e.key === "F3") {
        e.preventDefault();
        applyTextCaseToSelection("cycle");
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();

      // Ctrl + F / Ctrl + H -> Localizar e Substituir no jornal
      if (key === "f" || key === "h") {
        e.preventDefault();
        setAssistantTab("buscar");
        setAssistantOpen(true);
        return;
      }

      // Ctrl + S -> Salvar projeto agora (funciona em qualquer lugar do Diagramador)
      if (key === "s") {
        e.preventDefault();
        void persistCurrentProject(false);
        return;
      }

      // Ctrl + Z / Ctrl + Y / Ctrl + Shift + Z -> Desfazer e Refazer global do documento
      const activeTag = (document.activeElement?.tagName || "").toLowerCase();
      const isPlainFormInput = activeTag === "input" || activeTag === "textarea";
      if (!isPlainFormInput && key === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (!isPlainFormInput && (key === "y" || (key === "z" && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Os atalhos abaixo só atuam quando o cursor está dentro da folha A4 editável
      const container = getActiveA4EditableContainer();
      if (!container) return;

      if (key === "b" && !e.shiftKey) {
        e.preventDefault();
        execOnA4("bold");
        return;
      }
      if (key === "i" && !e.shiftKey) {
        e.preventDefault();
        execOnA4("italic");
        return;
      }
      if (key === "u" && !e.shiftKey) {
        e.preventDefault();
        execOnA4("underline");
        return;
      }
      if (key === "j") {
        e.preventDefault();
        execOnA4("justifyFull");
        return;
      }
      if (key === "e") {
        e.preventDefault();
        execOnA4("justifyCenter");
        return;
      }
      if (e.shiftKey && key === "l") {
        e.preventDefault();
        execOnA4("justifyLeft");
        return;
      }
      if (e.shiftKey && key === "r") {
        e.preventDefault();
        execOnA4("justifyRight");
        return;
      }
      if (e.shiftKey && key === "p") {
        e.preventDefault();
        toggleA4Preamble();
        return;
      }
      if (e.key === "]") {
        e.preventDefault();
        adjustA4Indent(5);
        return;
      }
      if (e.key === "[") {
        e.preventDefault();
        adjustA4Indent(-5);
        return;
      }
      if (e.shiftKey && (e.key === ">" || e.key === ".")) {
        e.preventDefault();
        adjustSelectionFontSize(0.5);
        return;
      }
      if (e.shiftKey && (e.key === "<" || e.key === ",")) {
        e.preventDefault();
        adjustSelectionFontSize(-0.5);
        return;
      }
      if (e.key === "Enter" && selectedBlockId) {
        e.preventDefault();
        const curr = doc.blocks.find((b) => b.id === selectedBlockId);
        if (curr) {
          const nextVal = !curr.pageBreakBefore;
          updateBlock(curr.id, { pageBreakBefore: nextVal });
          flashStatus(
            nextVal
              ? "Bloco movido para o topo da próxima página A4 (Ctrl+Enter)."
              : "Quebra de página removida deste bloco."
          );
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, projectId, projectName, selectedBlockId, assistantOpen]);

  const selectedBlock = doc.blocks.find((b) => b.id === selectedBlockId) ?? null;

  // Identifica todos os blocos de texto que têm outro bloco de texto logo abaixo e podem ser unidos
  const mergeableBlockIds = useMemo(() => {
    const ids = new Set<string>();
    const isFlowable = (b: DiagramadorBlock | undefined) =>
      Boolean(
        b &&
        b.type === "act-content" &&
        !b.spanAllColumns &&
        !b.html.includes("gazette-pdf-embed") &&
        !b.html.includes("<img")
      );
    for (let i = 0; i < doc.blocks.length - 1; i++) {
      if (isFlowable(doc.blocks[i]) && isFlowable(doc.blocks[i + 1])) {
        ids.add(doc.blocks[i].id);
      }
    }
    return ids;
  }, [doc.blocks]);

  // Debounce de 2.2s na análise PT-BR e estatísticas para não rodar regex em 150k+ chars a cada tecla digitada!
  const [deferredAnalysisDoc, setDeferredAnalysisDoc] = useState<DiagramadorDocument>(doc);
  useEffect(() => {
    const delay = assistantOpen || preflightOpen ? 350 : 2200;
    const t = window.setTimeout(() => {
      setDeferredAnalysisDoc(doc);
    }, delay);
    return () => window.clearTimeout(t);
  }, [doc, assistantOpen, preflightOpen]);

  const proofreadIssues = useMemo(
    () => analyzeDocumentPTBR(deferredAnalysisDoc),
    [deferredAnalysisDoc]
  );
  const activeProofreadCount = useMemo(
    () => proofreadIssues.filter((i) => !ignoredIssueIds.has(i.id)).length,
    [proofreadIssues, ignoredIssueIds]
  );
  const docStats = useMemo(
    () => computeDocumentStats(deferredAnalysisDoc.blocks),
    [deferredAnalysisDoc.blocks]
  );

  const searchMatches = useMemo(() => {
    const q = findQuery.trim();
    if (!q) return [];
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, matchCase ? "g" : "gi");
    const results: Array<{
      blockId: string;
      blockIndex: number;
      count: number;
      snippet: string;
    }> = [];

    doc.blocks.forEach((b, idx) => {
      if (b.type === "act-content" && b.html.includes("gazette-pdf-embed")) return;
      const plain =
        b.type === "act-content"
          ? b.html
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/gi, " ")
            .replace(/\s+/g, " ")
            .trim()
          : [b.title, b.subtitle].filter(Boolean).join(" ").trim();
      if (!plain) return;

      const matches = plain.match(regex);
      if (matches && matches.length > 0) {
        const firstIdx = matchCase
          ? plain.indexOf(q)
          : plain.toLowerCase().indexOf(q.toLowerCase());
        const start = Math.max(0, firstIdx - 28);
        const end = Math.min(plain.length, firstIdx + q.length + 40);
        const snippet = `${start > 0 ? "…" : ""}${plain.slice(start, end)}${end < plain.length ? "…" : ""}`;
        results.push({
          blockId: b.id,
          blockIndex: idx,
          count: matches.length,
          snippet,
        });
      }
    });
    return results;
  }, [doc.blocks, findQuery, matchCase]);

  function reorderBlock(
    sourceId: string,
    targetId: string,
    position: "before" | "after"
  ) {
    if (sourceId === targetId) return;
    setDoc((prev) => {
      const fromIdx = prev.blocks.findIndex((b) => b.id === sourceId);
      const toIdx = prev.blocks.findIndex((b) => b.id === targetId);
      if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return prev;

      const next = [...prev.blocks];
      const [moved] = next.splice(fromIdx, 1);
      const adjustedTargetIdx = next.findIndex((b) => b.id === targetId);
      if (adjustedTargetIdx === -1) return prev;
      const insertAt =
        position === "before" ? adjustedTargetIdx : adjustedTargetIdx + 1;
      next.splice(insertAt, 0, moved);
      return { ...prev, blocks: next };
    });
    setSelectedBlockId(sourceId);
    flashStatus("Bloco reposicionado com sucesso (Ctrl + Z para desfazer).");
  }

  function jumpToPage(pageNum: number) {
    const clamped = Math.max(1, Math.min(totalPagesCount, pageNum));
    setActivePageJump(clamped);
    const viewport = document.querySelector<HTMLElement>(".diagramador-canvas-viewport");
    const targetSheet =
      document.querySelector<HTMLElement>(`.gazette-sheet[data-page-number="${clamped}"]`) ??
      document.querySelectorAll<HTMLElement>(".gazette-sheet")[clamped - 1];
    if (!targetSheet) return;

    if (viewport) {
      const vpRect = viewport.getBoundingClientRect();
      const sRect = targetSheet.getBoundingClientRect();
      const targetTop = viewport.scrollTop + (sRect.top - vpRect.top) - 14;
      const targetLeft =
        viewport.scrollLeft + (sRect.left - vpRect.left) - vpRect.width / 2 + sRect.width / 2;
      viewport.scrollTo({
        top: Math.max(0, targetTop),
        left: Math.max(0, targetLeft),
        behavior: "smooth",
      });
    } else {
      targetSheet.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function resolvePageNumber(blockId: string, textHint?: string): number | null {
    const slices = blockPagesMap[blockId];
    if (!slices || slices.length === 0) return null;
    if (textHint && textHint.trim().length > 0) {
      const needle = textHint.trim().toLowerCase();
      const matched = slices.find((s) => s.text.toLowerCase().includes(needle));
      if (matched) return matched.page;
    }
    return slices[0].page;
  }

  function locateBlockOnA4(blockId: string, textHint?: string) {
    setSelectedBlockId(blockId);
    setHighlightedBlockId(blockId);
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedBlockId((prev) => (prev === blockId ? null : prev));
    }, 1600);

    const candidates = Array.from(
      document.querySelectorAll<HTMLElement>(
        `[data-diagramador-block-id="${blockId}"]`
      )
    );
    if (candidates.length === 0) return;

    const viewport = document.querySelector<HTMLElement>(".diagramador-canvas-viewport");
    const scrollRectIntoViewportCenter = (rect: DOMRect) => {
      if (!viewport) return;
      const vpRect = viewport.getBoundingClientRect();
      const targetTop =
        viewport.scrollTop + (rect.top - vpRect.top) - vpRect.height / 2 + rect.height / 2;
      const targetLeft =
        viewport.scrollLeft + (rect.left - vpRect.left) - vpRect.width / 2 + rect.width / 2;
      viewport.scrollTo({
        top: Math.max(0, targetTop),
        left: Math.max(0, targetLeft),
        behavior: "smooth",
      });
    };

    const needle = textHint?.trim();
    if (needle) {
      const needleLower = needle.toLowerCase();
      for (const el of candidates) {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
          const val = node.nodeValue ?? "";
          const idx = val.toLowerCase().indexOf(needleLower);
          if (idx !== -1) {
            const range = document.createRange();
            range.setStart(node, idx);
            range.setEnd(node, Math.min(val.length, idx + needle.length));

            const sel = window.getSelection();
            if (sel) {
              sel.removeAllRanges();
              sel.addRange(range);
            }

            const rangeRect = range.getBoundingClientRect();
            if (rangeRect.width > 0 || rangeRect.height > 0) {
              scrollRectIntoViewportCenter(rangeRect);
            } else {
              el.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
            }
            return;
          }
        }
      }
    }

    // Fallback: rola até o primeiro slice do bloco
    const firstEl = candidates[0];
    if (viewport) {
      scrollRectIntoViewportCenter(firstEl.getBoundingClientRect());
    } else {
      firstEl.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
    }
  }

  function handleFixProofreadIssue(issue: ProofreadIssue) {
    if (!issue.canAutoFix || issue.suggestion === undefined) return;
    const targetBlock = doc.blocks.find((b) => b.id === issue.blockId);
    if (!targetBlock) return;

    if (targetBlock.type === "act-content") {
      const { html, count } = replaceInHtmlTextNodes(
        targetBlock.html,
        issue.wrongText,
        issue.suggestion,
        { replaceAll: false, caseSensitive: true }
      );
      if (count > 0) {
        updateBlock(targetBlock.id, { html });
        flashStatus(`Corrigido "${issue.wrongText}" → "${issue.suggestion}".`);
      }
    } else {
      const nextTitle = (targetBlock.title ?? "").replace(
        issue.wrongText,
        issue.suggestion
      );
      const nextSub = (targetBlock.subtitle ?? "").replace(
        issue.wrongText,
        issue.suggestion
      );
      updateBlock(targetBlock.id, {
        title: nextTitle,
        ...(targetBlock.subtitle !== undefined ? { subtitle: nextSub } : {}),
      });
      flashStatus(`Corrigido "${issue.wrongText}" → "${issue.suggestion}".`);
    }
  }

  function handleFixAllProofreadIssues(fixable: ProofreadIssue[]) {
    if (fixable.length === 0) return;
    let totalFixed = 0;

    setDoc((prev) => {
      const nextBlocks = prev.blocks.map((block) => {
        const blockIssues = fixable.filter((i) => i.blockId === block.id);
        if (blockIssues.length === 0) return block;

        if (block.type === "act-content") {
          let html = block.html;
          for (const issue of blockIssues) {
            if (issue.suggestion === undefined) continue;
            const res = replaceInHtmlTextNodes(html, issue.wrongText, issue.suggestion, {
              replaceAll: false,
              caseSensitive: true,
            });
            html = res.html;
            totalFixed += res.count;
          }
          return { ...block, html };
        }

        let title = block.title ?? "";
        let subtitle = block.subtitle;
        for (const issue of blockIssues) {
          if (issue.suggestion === undefined) continue;
          if (title.includes(issue.wrongText)) {
            title = title.replace(issue.wrongText, issue.suggestion);
            totalFixed++;
          } else if (subtitle && subtitle.includes(issue.wrongText)) {
            subtitle = subtitle.replace(issue.wrongText, issue.suggestion);
            totalFixed++;
          }
        }
        return { ...block, title, ...(subtitle !== undefined ? { subtitle } : {}) };
      });
      return { ...prev, blocks: nextBlocks };
    });

    flashStatus(
      totalFixed > 0
        ? `${totalFixed} ${totalFixed === 1 ? "correção aplicada" : "correções aplicadas"} automaticamente em PT-BR.`
        : "Nenhuma correção pendente."
    );
  }

  function handleReplaceInBlock(blockId: string) {
    const q = findQuery.trim();
    if (!q) return;
    const targetBlock = doc.blocks.find((b) => b.id === blockId);
    if (!targetBlock) return;

    if (targetBlock.type === "act-content") {
      const { html, count } = replaceInHtmlTextNodes(
        targetBlock.html,
        q,
        replaceValue,
        { replaceAll: true, caseSensitive: matchCase }
      );
      if (count > 0) {
        updateBlock(blockId, { html });
        flashStatus(`${count}× substituído neste bloco.`);
      }
    } else {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, matchCase ? "g" : "gi");
      updateBlock(blockId, {
        title: (targetBlock.title ?? "").replace(regex, replaceValue),
        ...(targetBlock.subtitle !== undefined
          ? { subtitle: targetBlock.subtitle.replace(regex, replaceValue) }
          : {}),
      });
      flashStatus("Texto substituído no quadro.");
    }
  }

  function handleReplaceAll() {
    const q = findQuery.trim();
    if (!q) return;
    let total = 0;

    setDoc((prev) => {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, matchCase ? "g" : "gi");

      const nextBlocks = prev.blocks.map((b) => {
        if (b.type === "act-content") {
          if (b.html.includes("gazette-pdf-embed")) return b;
          const res = replaceInHtmlTextNodes(b.html, q, replaceValue, {
            replaceAll: true,
            caseSensitive: matchCase,
          });
          total += res.count;
          return res.count > 0 ? { ...b, html: res.html } : b;
        }
        const tCount = (b.title ?? "").match(regex)?.length ?? 0;
        const sCount = (b.subtitle ?? "").match(regex)?.length ?? 0;
        if (tCount + sCount === 0) return b;
        total += tCount + sCount;
        return {
          ...b,
          title: (b.title ?? "").replace(regex, replaceValue),
          ...(b.subtitle !== undefined
            ? { subtitle: b.subtitle.replace(regex, replaceValue) }
            : {}),
        };
      });
      return { ...prev, blocks: nextBlocks };
    });

    flashStatus(
      total > 0
        ? `${total} ${total === 1 ? "ocorrência substituída" : "ocorrências substituídas"} em todo o jornal.`
        : "Nenhuma ocorrência encontrada."
    );
  }

  return (
    <div className="space-y-1.5 print:space-y-0">
      {/* Inputs ocultos de arquivo (com atributo hidden para não gerar margem em space-y) */}
      <input
        ref={wordInputRef}
        type="file"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        multiple
        hidden
        className="hidden"
        onChange={(e) => {
          queueFileInsertConfirmation("word", e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf,.ai,application/postscript"
        hidden
        className="hidden"
        onChange={(e) => void handleImportPdf(e.target.files)}
      />
      <input
        ref={embedPdfInputRef}
        type="file"
        accept="application/pdf,.pdf,.ai,application/postscript"
        multiple
        hidden
        className="hidden"
        onChange={(e) => {
          queueFileInsertConfirmation("pdf", e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={calhauInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        className="hidden"
        onChange={(e) => {
          queueFileInsertConfirmation("calhau", e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={crestInputRef}
        type="file"
        accept="image/png,image/jpeg,image/svg+xml,image/webp"
        hidden
        className="hidden"
        onChange={(e) => handleCrestUpload(e.target.files)}
      />
      <input
        ref={projectBackupInputRef}
        type="file"
        accept=".attos,.json,application/json"
        hidden
        className="hidden"
        onChange={(e) => {
          void handleImportAttosBackup(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Barra superior tátil com Gerenciador de Projetos + Auto-Save (recolhível e oculta na impressão) */}
      {topBarCollapsed ? (
        <Card className="flex flex-wrap items-center justify-between gap-2 px-3 py-1 print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-zinc-800">{projectName}</span>
            {saveState === "saving" && (
              <Badge variant="secondary" className="gap-1 py-0 text-[10.5px]">
                <Loader2 className="h-3 w-3 animate-spin" />
                Salvando...
              </Badge>
            )}
            {saveState === "saved" && lastSavedTime && (
              <Badge variant="success" className="gap-1 py-0 text-[10.5px]">
                <Check className="h-3 w-3" />
                Salvo às {lastSavedTime}
              </Badge>
            )}
            {saveState === "error" && (
              <Badge variant="destructive" className="py-0 text-[10.5px]">
                Erro ao salvar
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void persistCurrentProject(false)}
              className="tactile-press h-7 rounded-lg px-2.5 text-[11px]"
            >
              <Save className="h-3 w-3" />
              Salvar
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleExportAttosBackup()}
              className="tactile-press h-7 rounded-lg border-emerald-200 bg-emerald-50/70 px-2.5 text-[11px] text-emerald-700 hover:bg-emerald-100"
              title="Baixar arquivo de segurança .attos no computador (para restaurar se acontecer algo no navegador)"
            >
              <FileDown className="h-3 w-3" />
              Baixar .attos
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => projectBackupInputRef.current?.click()}
              className="tactile-press h-7 rounded-lg px-2.5 text-[11px] text-zinc-700"
              title="Enviar e restaurar um arquivo de modelo .attos salvo no computador"
            >
              <FileUp className="h-3 w-3" />
              Abrir .attos
            </Button>
            <Button
              size="sm"
              onClick={handlePrintPdf}
              disabled={exportingFormat !== null}
              className="tactile-press h-7 rounded-lg px-2.5 text-[11px]"
            >
              <FileDown className="h-3 w-3" />
              Exportar PDF
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setTopBarCollapsed(false)}
              className="tactile-press h-7 rounded-lg px-2.5 text-[11px] text-zinc-700"
              title="Expandir barra superior de Projetos, Importação e Exportação"
            >
              <ChevronDown className="h-3.5 w-3.5" />
              Expandir
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="space-y-3 p-4 print:hidden">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                aria-label="Nome do projeto"
                className="h-8 w-52 text-xs font-semibold"
                placeholder="Nome do projeto..."
              />
              {saveState === "saving" && (
                <Badge variant="secondary" className="gap-1">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Salvando...
                </Badge>
              )}
              {saveState === "saved" && lastSavedTime && (
                <Badge variant="success" className="gap-1">
                  <Check className="h-3 w-3" />
                  Salvo às {lastSavedTime}
                </Badge>
              )}
              {saveState === "error" && (
                <Badge variant="destructive">Erro ao salvar</Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setNewProjectEditionInput(doc.metadata.editionNumber);
                  setNewProjectNameInput("");
                  setProjectModalOpen("new");
                }}
                className="tactile-press h-8 rounded-xl text-xs"
              >
                <FilePlus2 className="h-3.5 w-3.5 text-primary" />
                Iniciar Projeto
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void refreshProjectsList();
                  setProjectModalOpen("list");
                }}
                className="tactile-press h-8 rounded-xl text-xs"
              >
                <FolderOpen className="h-3.5 w-3.5 text-zinc-600" />
                Meus Projetos ({projectsList.length})
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void persistCurrentProject(false)}
                className="tactile-press h-8 rounded-xl text-xs"
              >
                <Save className="h-3.5 w-3.5" />
                Salvar
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleExportAttosBackup()}
                className="tactile-press h-8 rounded-xl border-emerald-200 bg-emerald-50/70 text-xs text-emerald-700 hover:bg-emerald-100"
                title="Baixar arquivo de segurança .attos no computador (para restaurar se acontecer algo no navegador)"
              >
                <FileDown className="h-3.5 w-3.5" />
                Baixar .attos
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => projectBackupInputRef.current?.click()}
                className="tactile-press h-8 rounded-xl text-xs text-zinc-700"
                title="Enviar e restaurar um arquivo de modelo .attos salvo no computador"
              >
                <FileUp className="h-3.5 w-3.5" />
                Abrir .attos
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setProjectModalOpen("shortcuts")}
                className="tactile-press h-8 rounded-xl text-xs text-zinc-600 hover:text-zinc-900"
                title="Consultar todos os atalhos de teclado"
              >
                <Keyboard className="h-3.5 w-3.5" />
                Atalhos
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setTopBarCollapsed(true)}
                className="tactile-press h-8 rounded-xl px-2 text-xs text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                title="Recolher barra superior para ganhar mais espaço na folha A4"
              >
                <ChevronUp className="h-3.5 w-3.5" />
                Recolher
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
            <div className="flex items-center rounded-xl border border-zinc-200 bg-zinc-50 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setImportMode("replace")}
                className={cn(
                  "rounded-lg px-2.5 py-1 font-medium transition",
                  importMode === "replace"
                    ? "bg-white text-zinc-900 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-800"
                )}
              >
                Substituir
              </button>
              <button
                type="button"
                onClick={() => setImportMode("cursor")}
                className={cn(
                  "rounded-lg px-2.5 py-1 font-medium transition",
                  importMode === "cursor"
                    ? "bg-white text-zinc-900 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-800"
                )}
              >
                No ponto clicado
              </button>
              <button
                type="button"
                onClick={() => setImportMode("append")}
                className={cn(
                  "rounded-lg px-2.5 py-1 font-medium transition",
                  importMode === "append"
                    ? "bg-white text-zinc-900 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-800"
                )}
              >
                No final
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={importing !== null}
                onMouseDown={(e) => e.preventDefault()}
                onClick={triggerInsertWordAtCursor}
                className="tactile-press rounded-xl"
              >
                {importing === "word" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileText className="h-3.5 w-3.5 text-blue-600" />
                )}
                Importar Word (.docx)
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={importing !== null}
                onClick={() => pdfInputRef.current?.click()}
                className="tactile-press rounded-xl"
              >
                {importing === "pdf" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileUp className="h-3.5 w-3.5 text-rose-600" />
                )}
                Importar PDF / AI
              </Button>

              <Button
                variant="secondary"
                size="sm"
                onClick={handleSmartFormat}
                className="tactile-press rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Ajuste Inteligente
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setPreflightOpen(true)}
                className="tactile-press rounded-xl border-emerald-200 bg-emerald-50/60 text-emerald-800 hover:bg-emerald-100"
                title="Checklist final de fechamento, otimização de PDFs e publicação no Portal"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Conferir &amp; Publicar
              </Button>

              {/* Menu de Exportação: PDF (A4), Illustrator (.ai) e Word (.docx) */}
              <div className="relative">
                <div className="inline-flex overflow-hidden rounded-xl shadow-xs">
                  <Button
                    size="sm"
                    onClick={handlePrintPdf}
                    disabled={exportingFormat !== null}
                    className="tactile-press rounded-none rounded-l-xl pr-2.5"
                  >
                    {exportingFormat ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileDown className="h-3.5 w-3.5" />
                    )}
                    Exportar PDF (A4)
                  </Button>
                  <button
                    type="button"
                    disabled={exportingFormat !== null}
                    onClick={() => setExportMenuOpen((v) => !v)}
                    className="inline-flex items-center justify-center border-l border-white/25 bg-primary px-2 text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
                    title="Mais formatos de exportação (.ai Illustrator e .docx Word)"
                    aria-label="Mais formatos de exportação"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                </div>

                {exportMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setExportMenuOpen(false)}
                    />
                    <div className="animate-scale-in absolute right-0 top-full z-40 mt-1.5 w-64 rounded-2xl border border-zinc-200/90 bg-white p-1.5 shadow-xl">
                      <button
                        type="button"
                        onClick={() => {
                          setExportMenuOpen(false);
                          handlePrintPdf();
                        }}
                        className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-zinc-50"
                      >
                        <FileDown className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                        <div>
                          <div className="text-xs font-semibold text-zinc-900">
                            PDF Vetorial (A4)
                          </div>
                          <div className="text-[10.5px] text-zinc-500">
                            Impressão fiel · também abre editável no Illustrator
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleExportIllustratorAI()}
                        className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-amber-50/70"
                      >
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <div>
                          <div className="text-xs font-semibold text-zinc-900">
                            Adobe Illustrator (Editável .pdf)
                          </div>
                          <div className="text-[10.5px] text-zinc-500">
                            Pranchetas A4 nativas, textos e vetores 100% editáveis
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleExportDocx()}
                        className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-blue-50/70"
                      >
                        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                        <div>
                          <div className="text-xs font-semibold text-zinc-900">
                            Microsoft Word (.docx)
                          </div>
                          <div className="text-[10.5px] text-zinc-500">
                            Colunas A4, tabelas, formatação e imagens embutidas
                          </div>
                        </div>
                      </button>
                      <div className="my-1 border-t border-zinc-100" />
                      <button
                        type="button"
                        disabled={publishingPortal}
                        onClick={() => {
                          setExportMenuOpen(false);
                          void handlePublishToPortal();
                        }}
                        className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-emerald-50/80 disabled:opacity-50"
                      >
                        <Globe className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <div>
                          <div className="text-xs font-semibold text-emerald-900">
                            Publicar no Portal (/jornais)
                          </div>
                          <div className="text-[10.5px] text-emerald-700/80">
                            1 clique · gera PDF e indexa texto na busca pública
                          </div>
                        </div>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Modal Iniciar Novo Projeto / Meus Projetos Salvos */}
      {projectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/35 p-4 backdrop-blur-[2px] print:hidden">
          <Card className="animate-scale-in w-full max-w-md space-y-4 p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900">
                {projectModalOpen === "new"
                  ? "Iniciar Novo Projeto"
                  : projectModalOpen === "shortcuts"
                    ? "Atalhos de Teclado"
                    : "Projetos Salvos (Retomar Trabalho)"}
              </h3>
              <button
                type="button"
                onClick={() => setProjectModalOpen(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {projectModalOpen === "shortcuts" ? (
              <div className="space-y-1.5 text-xs">
                {[
                  ["Ctrl + Z", "Desfazer última alteração"],
                  ["Ctrl + Y", "Refazer alteração desfeita"],
                  ["Ctrl + B", "Negrito"],
                  ["Ctrl + I", "Itálico"],
                  ["Ctrl + U", "Sublinhado"],
                  ["Shift + F3", "Alternar MAIÚSCULAS / minúsculas / Iniciais"],
                  ["Ctrl + J", "Justificar parágrafo"],
                  ["Ctrl + E", "Centralizar parágrafo"],
                  ["Ctrl + Shift + L / R", "Alinhar à esquerda / direita"],
                  ["Ctrl + Shift + P", "Aplicar/remover Preâmbulo (Ementa)"],
                  ["Ctrl + ]  /  Ctrl + [", "Aumentar / diminuir recuo"],
                  ["Ctrl + Shift + > / <", "Aumentar / diminuir fonte da seleção"],
                  ["Ctrl + Enter", "Quebra de página (Nova Pág.)"],
                  ["Ctrl + F / Ctrl + H", "Localizar e substituir em todo o jornal"],
                  ["Ctrl + S", "Salvar projeto agora"],
                  ["Ctrl + \\", "Recolher / expandir barra lateral"],
                ].map(([keys, desc]) => (
                  <div
                    key={keys}
                    className="flex items-center justify-between rounded-lg border border-zinc-100 bg-zinc-50/70 px-2.5 py-1.5"
                  >
                    <span className="text-zinc-700">{desc}</span>
                    <kbd className="rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-zinc-800 shadow-xs">
                      {keys}
                    </kbd>
                  </div>
                ))}
              </div>
            ) : projectModalOpen === "new" ? (
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Seu projeto atual será salvo automaticamente antes de iniciar o novo.
                </p>
                <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800">
                  <Check className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {hasSavedTemplate
                      ? "Iniciará com sua Capa Padrão, Página 2 e estilos salvos."
                      : "Iniciará herdando a Capa, Página 2 e estilos atuais."}
                  </span>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Nome do Projeto
                  </label>
                  <Input
                    value={newProjectNameInput}
                    onChange={(e) => setNewProjectNameInput(e.target.value)}
                    placeholder="Ex.: Edição 1.552 - 16/12/2026"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Número da Edição
                  </label>
                  <Input
                    value={newProjectEditionInput}
                    onChange={(e) => setNewProjectEditionInput(e.target.value)}
                    placeholder="Ex.: 1.552"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setProjectModalOpen(null)}
                  >
                    Cancelar
                  </Button>
                  <Button size="sm" onClick={() => void handleStartNewProject()}>
                    <FilePlus2 className="h-3.5 w-3.5" />
                    Criar e Abrir
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  Todos os projetos ficam salvos com segurança no disco do navegador (incluindo PDFs inseridos), mesmo se a luz cair ou você sair da conta.
                </p>
                {projectsList.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-xs text-muted-foreground">
                    Nenhum projeto salvo ainda.
                  </p>
                ) : (
                  <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                    {projectsList.map((proj) => {
                      const isCurrent = proj.id === projectId;
                      return (
                        <div
                          key={proj.id}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs transition",
                            isCurrent
                              ? "border-primary bg-blue-50/60"
                              : "border-zinc-200 bg-white hover:bg-zinc-50"
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => void handleOpenProject(proj.id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-semibold text-zinc-900">
                                {proj.name}
                              </span>
                              {isCurrent && (
                                <Badge variant="default" className="py-0 text-[10px]">
                                  Aberto
                                </Badge>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              Salvo em {formatDateTimeShort(proj.updatedAt)} ·{" "}
                              {proj.blocksCount} blocos
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteProject(proj.id)}
                            className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                            title="Excluir projeto"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Barra de Progresso shadcn/ui com Tempo Médio Estimado */}
      {importProgress && (
        <Card className="animate-fade-in border-blue-200/90 bg-white p-3.5 shadow-sm print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              <span>{importProgress.title}</span>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="default" className="gap-1">
                <Clock className="h-3 w-3" />
                {importProgress.etaLabel}
              </Badge>
              <Badge variant="secondary">{importProgress.percent}%</Badge>
              <button
                type="button"
                onClick={cancelCurrentOperation}
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 transition hover:bg-red-100"
                title="Cancelar envio / operação em andamento"
              >
                <X className="h-3 w-3" />
                Cancelar
              </button>
            </div>
          </div>
          <Progress value={importProgress.percent} className="mt-2.5 h-2" />
          <p className="mt-1.5 truncate text-[11px] text-muted-foreground">
            {importProgress.detail}
          </p>
        </Card>
      )}

      {/* Feedback rápido */}
      {statusMessage && (
        <div className="animate-fade-in flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3.5 py-2 text-xs font-medium text-blue-800 print:hidden">
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Workspace principal: Controles à esquerda (recolhível) + Prévia A4 à direita */}
      <div
        className={cn(
          "grid grid-cols-1 gap-4 print:block",
          !controlsCollapsed && "xl:grid-cols-[360px_minmax(0,1fr)]"
        )}
      >
        {/* Painel de Controles (oculto na impressão ou quando recolhido) */}
        {!controlsCollapsed && (
          <aside className="animate-fade-in flex flex-col gap-3 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-sm print:hidden xl:sticky xl:top-20 xl:max-h-[calc(100vh-6.5rem)] xl:overflow-y-auto">
            {/* Abas segmentadas estilo app + botão recolher */}
            <div className="flex items-center gap-1.5">
              <div className="grid flex-1 grid-cols-3 rounded-xl bg-zinc-100/90 p-1 text-xs font-medium">
                {(
                  [
                    { id: "estilo", label: "Estilo" },
                    { id: "blocos", label: `Blocos (${doc.blocks.length})` },
                    { id: "capa", label: "Capa" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      "tactile-press rounded-lg py-1.5 transition-all",
                      activeTab === tab.id
                        ? "bg-white text-zinc-900 shadow-sm"
                        : "text-zinc-500 hover:text-zinc-800"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setControlsCollapsed(true)}
                className="tactile-press flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-500 transition hover:bg-white hover:text-zinc-900"
                title="Recolher painel de Estilo/Blocos/Capa"
                aria-label="Recolher painel de controles"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>

            {/* ABA 1: ESTILO & COLUNAS */}
            {activeTab === "estilo" && (
              <div className="animate-fade-in space-y-4 pt-1">
                {/* Colunas: 1 (Página Única), 2 ou 3 */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Colunas da Página
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateSettings({ columns: 1 })}
                      className={cn(
                        "tactile-press flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-[11px] font-semibold transition",
                        doc.settings.columns === 1
                          ? "border-primary bg-blue-50/70 text-primary shadow-sm"
                          : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                      )}
                      title="Página única (largura total)"
                    >
                      <RectangleVertical className="h-4 w-4" />
                      <span>1 Coluna</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSettings({ columns: 2 })}
                      className={cn(
                        "tactile-press flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-[11px] font-semibold transition",
                        doc.settings.columns === 2
                          ? "border-primary bg-blue-50/70 text-primary shadow-sm"
                          : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                      )}
                    >
                      <Columns2 className="h-4 w-4" />
                      <span>2 Colunas</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSettings({ columns: 3 })}
                      className={cn(
                        "tactile-press flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-[11px] font-semibold transition",
                        doc.settings.columns === 3
                          ? "border-primary bg-blue-50/70 text-primary shadow-sm"
                          : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                      )}
                    >
                      <Columns3 className="h-4 w-4" />
                      <span>3 Colunas</span>
                    </button>
                  </div>
                </div>

                {/* Fonte */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Fonte Tipográfica
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["Calibri", "Arial", "Times New Roman"] as DiagramadorFontFamily[]).map(
                      (font) => (
                        <button
                          key={font}
                          type="button"
                          onClick={() => updateSettings({ fontFamily: font })}
                          className={cn(
                            "tactile-press truncate rounded-xl border px-2 py-2 text-xs font-medium transition",
                            doc.settings.fontFamily === font
                              ? "border-primary bg-blue-50/70 text-primary"
                              : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                          )}
                        >
                          {font === "Times New Roman" ? "Times" : font}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Tamanho da fonte */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Tamanho da Fonte
                    </label>
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-800">
                      {doc.settings.fontSizePt.toFixed(1)} pt
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({
                          fontSizePt: Math.max(7.5, Number((doc.settings.fontSizePt - 0.5).toFixed(1))),
                        })
                      }
                      className="tactile-press flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50"
                      aria-label="Diminuir fonte"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="range"
                      min={7.5}
                      max={12}
                      step={0.5}
                      value={doc.settings.fontSizePt}
                      onChange={(e) => updateSettings({ fontSizePt: Number(e.target.value) })}
                      className="w-full accent-primary"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({
                          fontSizePt: Math.min(12, Number((doc.settings.fontSizePt + 0.5).toFixed(1))),
                        })
                      }
                      className="tactile-press flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50"
                      aria-label="Aumentar fonte"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Espaçamento entre linhas */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Espaçamento entre Linhas
                    </label>
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-800">
                      {doc.settings.lineHeight.toFixed(2)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.05}
                    max={1.65}
                    step={0.05}
                    value={doc.settings.lineHeight}
                    onChange={(e) => updateSettings({ lineHeight: Number(e.target.value) })}
                    className="w-full accent-primary"
                  />
                </div>

                {/* Espaço entre parágrafos */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Espaço entre Parágrafos
                    </label>
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-800">
                      {doc.settings.paragraphSpacingPx} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={16}
                    step={1}
                    value={doc.settings.paragraphSpacingPx}
                    onChange={(e) =>
                      updateSettings({ paragraphSpacingPx: Number(e.target.value) })
                    }
                    className="w-full accent-primary"
                  />
                </div>

                {/* Recuo do Preâmbulo / Ementa */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Recuo do Preâmbulo (Ementa)
                    </label>
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-800">
                      {doc.settings.ementaIndentPercent ?? 35}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={55}
                    step={5}
                    value={doc.settings.ementaIndentPercent ?? 35}
                    onChange={(e) =>
                      updateSettings({ ementaIndentPercent: Number(e.target.value) })
                    }
                    className="w-full accent-primary"
                  />
                </div>

                {/* Margem das Marcações (Numeral e Pontos) — Acordeon */}
                <AccordionCard
                  title="Margem das Marcações"
                  summary={`${doc.settings.orderedListIndentPx ?? 22}px · ${doc.settings.unorderedListIndentPx ?? 18}px`}
                >
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({
                          orderedListIndentPx: 0,
                          unorderedListIndentPx: 0,
                          textAlign: "justify",
                        })
                      }
                      className="rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-zinc-700 hover:border-primary hover:text-primary"
                      title="Zerar recuo de todas as listas numeradas e com pontos (justificadas)"
                    >
                      Zerar todas (0 px · Justif.)
                    </button>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-zinc-600">
                      <span>Numeral (1. 2. 10.)</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.orderedListIndentPx ?? 22} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={48}
                      step={2}
                      value={doc.settings.orderedListIndentPx ?? 22}
                      onChange={(e) =>
                        updateSettings({ orderedListIndentPx: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-zinc-600">
                      <span>Pontos / Dots (•)</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.unorderedListIndentPx ?? 18} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={48}
                      step={2}
                      value={doc.settings.unorderedListIndentPx ?? 18}
                      onChange={(e) =>
                        updateSettings({ unorderedListIndentPx: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-zinc-600">
                      <span>Espaço entre itens</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.listItemGapPx ?? 3} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={12}
                      step={1}
                      value={doc.settings.listItemGapPx ?? 3}
                      onChange={(e) =>
                        updateSettings({ listItemGapPx: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>
                </AccordionCard>

                {/* Estilo das Tabelas — Acordeon */}
                <AccordionCard
                  title="Tabelas (Texto & Espaçamento)"
                  summary={`${(doc.settings.tableFontSizePt ?? 8).toFixed(1)} pt`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-zinc-600">
                      <span>Tamanho da fonte</span>
                      <span className="font-semibold text-zinc-800">
                        {(doc.settings.tableFontSizePt ?? 8).toFixed(1)} pt
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5.5}
                      max={11}
                      step={0.5}
                      value={doc.settings.tableFontSizePt ?? 8}
                      onChange={(e) =>
                        updateSettings({ tableFontSizePt: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { value: "left", label: "Esquerda", icon: AlignLeft },
                        { value: "center", label: "Centro", icon: AlignCenter },
                        { value: "right", label: "Direita", icon: AlignRight },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = (doc.settings.tableTextAlign ?? "left") === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateSettings({ tableTextAlign: opt.value })}
                          className={cn(
                            "tactile-press flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[10.5px] font-medium transition",
                            active
                              ? "border-primary bg-blue-50/80 text-primary"
                              : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                          )}
                        >
                          <Icon className="h-3 w-3" />
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-zinc-600">
                      <span>Espaço vertical da célula</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.tableCellPaddingY ?? 3} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      step={0.5}
                      value={doc.settings.tableCellPaddingY ?? 3}
                      onChange={(e) =>
                        updateSettings({ tableCellPaddingY: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-zinc-600">
                      <span>Espaço lateral da célula</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.tableCellPaddingX ?? 5} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={12}
                      step={1}
                      value={doc.settings.tableCellPaddingX ?? 5}
                      onChange={(e) =>
                        updateSettings({ tableCellPaddingX: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-zinc-600">
                      <span>Altura mínima da linha</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.tableRowMinHeightPx ?? 18} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={48}
                      step={2}
                      value={doc.settings.tableRowMinHeightPx ?? 18}
                      onChange={(e) =>
                        updateSettings({ tableRowMinHeightPx: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-zinc-600">
                      <span>Entrelinha nas tabelas</span>
                      <span className="font-semibold text-zinc-800">
                        {(doc.settings.tableLineHeight ?? 1.15).toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1.0}
                      max={1.5}
                      step={0.05}
                      value={doc.settings.tableLineHeight ?? 1.15}
                      onChange={(e) =>
                        updateSettings({ tableLineHeight: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>
                </AccordionCard>

                {/* Padrão das Caixas de Título / Secretaria — Acordeon */}
                <AccordionCard
                  title="Padrão das Caixas (Secretaria / Ato)"
                  summary={`${(doc.settings.boxFontSizePt ?? 9.5).toFixed(1)} pt`}
                >
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { value: "inherit", label: "Padrão" },
                        { value: "Calibri", label: "Calibri" },
                        { value: "Arial", label: "Arial" },
                        { value: "Times New Roman", label: "Times" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateSettings({ boxFontFamily: opt.value })}
                        className={cn(
                          "tactile-press rounded-lg border py-1 text-[10px] font-medium transition",
                          (doc.settings.boxFontFamily ?? "inherit") === opt.value
                            ? "border-primary bg-blue-50/80 text-primary"
                            : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-zinc-600">
                      <span>Tamanho da fonte nas caixas</span>
                      <span className="font-semibold text-zinc-800">
                        {(doc.settings.boxFontSizePt ?? 9.5).toFixed(1)} pt
                      </span>
                    </div>
                    <input
                      type="range"
                      min={7}
                      max={14}
                      step={0.5}
                      value={doc.settings.boxFontSizePt ?? 9.5}
                      onChange={(e) =>
                        updateSettings({ boxFontSizePt: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { value: "left", label: "Esquerda" },
                        { value: "center", label: "Centro" },
                        { value: "right", label: "Direita" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateSettings({ boxTextAlign: opt.value })}
                        className={cn(
                          "tactile-press rounded-lg border py-1 text-[10.5px] font-medium transition",
                          (doc.settings.boxTextAlign ?? "center") === opt.value
                            ? "border-primary bg-blue-50/80 text-primary"
                            : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { value: "#ffffff", label: "Branco" },
                        { value: "#f4f4f5", label: "Cinza" },
                        { value: "#eff6ff", label: "Azul claro" },
                      ] as const
                    ).map((bg) => (
                      <button
                        key={bg.value}
                        type="button"
                        onClick={() => updateSettings({ boxBgColor: bg.value })}
                        className={cn(
                          "tactile-press rounded-lg border py-1 text-[10px] font-medium transition",
                          (doc.settings.boxBgColor ?? "#ffffff") === bg.value
                            ? "border-primary bg-blue-50/80 text-primary"
                            : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                        )}
                      >
                        {bg.label}
                      </button>
                    ))}
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={standardizeAllHeaderBoxes}
                    className="tactile-press h-8 w-full rounded-lg text-[11px]"
                  >
                    <Wand2 className="h-3.5 w-3.5 text-primary" />
                    Padronizar todas as caixas
                  </Button>
                </AccordionCard>

                {/* Alinhamento */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Alinhamento do Texto
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { value: "justify", label: "Justificado", icon: AlignJustify },
                        { value: "left", label: "Esquerda", icon: AlignLeft },
                        { value: "center", label: "Centro", icon: AlignCenter },
                        { value: "right", label: "Direita", icon: AlignRight },
                      ] as {
                        value: DiagramadorAlignment;
                        label: string;
                        icon: typeof AlignJustify;
                      }[]
                    ).map((opt) => {
                      const Icon = opt.icon;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateSettings({ textAlign: opt.value })}
                          title={opt.label}
                          className={cn(
                            "tactile-press flex flex-col items-center gap-1 rounded-xl border py-2 text-[10px] font-medium transition",
                            doc.settings.textAlign === opt.value
                              ? "border-primary bg-blue-50/70 text-primary"
                              : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Margens da Página — Acordeon */}
                <AccordionCard
                  title="Margens da Página"
                  summary={`${doc.settings.marginHorizontalMm ?? doc.settings.marginMm}×${doc.settings.marginVerticalMm ?? doc.settings.marginMm} mm`}
                >
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Laterais (Esq. / Dir.)</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.marginHorizontalMm ?? doc.settings.marginMm} mm
                      </span>
                    </div>
                    <input
                      type="range"
                      min={6}
                      max={25}
                      step={1}
                      value={doc.settings.marginHorizontalMm ?? doc.settings.marginMm}
                      onChange={(e) =>
                        updateSettings({ marginHorizontalMm: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Superior / Inferior</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.marginVerticalMm ?? doc.settings.marginMm} mm
                      </span>
                    </div>
                    <input
                      type="range"
                      min={6}
                      max={25}
                      step={1}
                      value={doc.settings.marginVerticalMm ?? doc.settings.marginMm}
                      onChange={(e) =>
                        updateSettings({ marginVerticalMm: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Espaço entre colunas</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.columnGapMm} mm
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={12}
                      step={0.5}
                      value={doc.settings.columnGapMm}
                      onChange={(e) =>
                        updateSettings({ columnGapMm: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <label className="flex cursor-pointer items-center justify-between pt-1 text-xs text-zinc-700">
                    <span>Linha divisória entre colunas</span>
                    <input
                      type="checkbox"
                      checked={doc.settings.columnRule}
                      onChange={(e) => updateSettings({ columnRule: e.target.checked })}
                      className="h-4 w-4 rounded accent-primary"
                    />
                  </label>
                </AccordionCard>
              </div>
            )}

            {/* ABA 2: BLOCOS & TEXTO */}
            {activeTab === "blocos" && (
              <div className="animate-fade-in space-y-3 pt-1">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAddBlock("section-box")}
                    className="tactile-press flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-2 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Secretaria
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddBlock("act-category")}
                    className="tactile-press flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-2 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tipo de Ato
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddBlock("act-content")}
                    className="tactile-press flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-2 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Novo Texto
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddBlock("table")}
                    className="tactile-press flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-2 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
                  >
                    <Table2 className="h-3.5 w-3.5" />
                    Tabela
                  </button>
                  <button
                    type="button"
                    disabled={importing !== null}
                    onClick={() => triggerEmbedPdf(true)}
                    className="tactile-press flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 px-2.5 py-2 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    {importing === "embed-pdf" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileUp className="h-3.5 w-3.5" />
                    )}
                    Anexar PDFs
                  </button>
                  <button
                    type="button"
                    onClick={() => calhauInputRef.current?.click()}
                    className="tactile-press flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-2.5 py-2 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    Inserir Calhau
                  </button>
                  <button
                    type="button"
                    onClick={mergeAllTextBlocks}
                    className="tactile-press flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
                    title="Unir todos os blocos de texto consecutivos do documento"
                  >
                    <Combine className="h-3.5 w-3.5 text-primary" />
                    Unir todos
                  </button>
                  <button
                    type="button"
                    onClick={splitAllTextBlocks}
                    className="tactile-press flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
                    title="Separar todos os blocos de texto em parágrafos individuais"
                  >
                    <Scissors className="h-3.5 w-3.5 text-zinc-600" />
                    Separar todos
                  </button>
                </div>

                {/* Lista de blocos */}
                <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
                  {doc.blocks.map((block, index) => {
                    const isSelected = block.id === selectedBlockId;
                    const label =
                      block.type === "section-box"
                        ? block.title || "Caixa de Secretaria"
                        : block.type === "act-category"
                          ? block.title || "Categoria"
                          : block.html.replace(/<[^>]+>/g, " ").trim().slice(0, 48) || "Ato sem texto";

                    return (
                      <div
                        key={block.id}
                        onClick={() => setSelectedBlockId(block.id)}
                        className={cn(
                          "flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs transition",
                          isSelected
                            ? "border-primary bg-blue-50/70 text-primary"
                            : "border-zinc-200/80 bg-white text-zinc-700 hover:bg-zinc-50"
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <span className="mr-1.5 text-[10px] font-bold uppercase text-zinc-400">
                            {index + 1}.
                          </span>
                          <span className="truncate font-medium">{label}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              moveBlock(block.id, -1);
                            }}
                            className="rounded p-1 text-zinc-400 hover:bg-white hover:text-zinc-800"
                            title="Mover para cima"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              moveBlock(block.id, 1);
                            }}
                            className="rounded p-1 text-zinc-400 hover:bg-white hover:text-zinc-800"
                            title="Mover para baixo"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeBlock(block.id);
                            }}
                            className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                            title="Remover bloco"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Editor do bloco selecionado */}
                {selectedBlock && (
                  <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        Editando Bloco
                      </span>
                      <div className="flex items-center gap-2">
                        {selectedBlock.type === "act-content" && (
                          <button
                            type="button"
                            onClick={() => setSuperEditorOpen(true)}
                            className="tactile-press inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10.5px] font-semibold text-blue-700 transition hover:bg-blue-100"
                            title="Abrir Super Editor Completo em tela ampla"
                          >
                            <Maximize2 className="h-3 w-3" />
                            Expandir Editor
                          </button>
                        )}
                        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-zinc-600">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedBlock.spanAllColumns)}
                            onChange={(e) =>
                              updateBlock(selectedBlock.id, {
                                spanAllColumns: e.target.checked,
                              })
                            }
                            className="h-3.5 w-3.5 rounded accent-primary"
                          />
                          Largura total
                        </label>
                      </div>
                    </div>

                    {selectedBlock.type === "section-box" && (
                      <div className="space-y-2">
                        <Input
                          value={selectedBlock.title || ""}
                          onChange={(e) =>
                            updateBlock(selectedBlock.id, { title: e.target.value })
                          }
                          placeholder="Ex.: PREFEITURA MUNICIPAL DE ITAGUAÍ"
                          className="h-8 bg-white text-xs"
                        />
                        <Input
                          value={selectedBlock.subtitle || ""}
                          onChange={(e) =>
                            updateBlock(selectedBlock.id, { subtitle: e.target.value })
                          }
                          placeholder="Subtítulo (opcional): ATOS DO PODER EXECUTIVO"
                          className="h-8 bg-white text-xs"
                        />
                      </div>
                    )}

                    {selectedBlock.type === "act-category" && (
                      <Input
                        value={selectedBlock.title || ""}
                        onChange={(e) =>
                          updateBlock(selectedBlock.id, { title: e.target.value })
                        }
                        placeholder="Ex.: DECRETO, PORTARIAS, EDITAL"
                        className="h-8 bg-white text-xs"
                      />
                    )}

                    {selectedBlock.type === "act-content" && (
                      <RichBlockEditor
                        key={selectedBlock.id}
                        html={selectedBlock.html}
                        ementaIndentPercent={doc.settings.ementaIndentPercent ?? 35}
                        scrollToSnippet={
                          activeClickedSnippet?.blockId === selectedBlock.id
                            ? { text: activeClickedSnippet.text, ts: activeClickedSnippet.ts }
                            : null
                        }
                        onChange={(nextHtml) =>
                          updateBlock(selectedBlock.id, { html: nextHtml })
                        }
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ABA 3: CAPA & EDIÇÃO */}
            {activeTab === "capa" && (
              <div className="animate-fade-in space-y-3 pt-1">
                {/* Salvar Capa + Pág. 2 + Estilo como Modelo Padrão */}
                <div className="space-y-2 rounded-xl border border-blue-200/80 bg-blue-50/50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-blue-950">
                      Modelo Padrão (Capa + Pág. 2)
                    </span>
                    {hasSavedTemplate && (
                      <Badge variant="success" className="py-0 text-[10px]">
                        <Check className="h-2.5 w-2.5" />
                        Salvo
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] leading-snug text-blue-900/75">
                    Salve a capa, o brasão, os tamanhos e o Expediente (Pág. 2) exatamente como estão para todos os próximos projetos.
                  </p>
                  <Button
                    size="sm"
                    onClick={() => void handleSaveAsDefaultTemplate()}
                    className="tactile-press h-8 w-full rounded-lg text-xs"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Salvar Capa e Pág. 2 como Padrão
                  </Button>
                </div>
                <div className="space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-3">
                  <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-zinc-800">
                    <span>Incluir Capa Padrão (Pág. 1)</span>
                    <input
                      type="checkbox"
                      checked={doc.settings.includeCover}
                      onChange={(e) => updateSettings({ includeCover: e.target.checked })}
                      className="h-4 w-4 rounded accent-primary"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-zinc-800">
                    <span>Incluir Expediente (Pág. 2)</span>
                    <input
                      type="checkbox"
                      checked={doc.settings.includeExpediente}
                      onChange={(e) =>
                        updateSettings({ includeExpediente: e.target.checked })
                      }
                      className="h-4 w-4 rounded accent-primary"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-zinc-800">
                    <span>Incluir Contracapa Azul</span>
                    <input
                      type="checkbox"
                      checked={doc.settings.includeBackCover}
                      onChange={(e) =>
                        updateSettings({ includeBackCover: e.target.checked })
                      }
                      className="h-4 w-4 rounded accent-primary"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-zinc-500">
                      Nº da Edição
                    </label>
                    <Input
                      value={doc.metadata.editionNumber}
                      onChange={(e) => updateMetadata({ editionNumber: e.target.value })}
                      placeholder="1.551"
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-zinc-500">
                      Tipo (opcional)
                    </label>
                    <Input
                      value={doc.metadata.editionType}
                      onChange={(e) => updateMetadata({ editionType: e.target.value })}
                      placeholder="Extra"
                      className="h-8 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-zinc-500">Ano</label>
                    <Input
                      value={doc.metadata.yearLabel}
                      onChange={(e) => updateMetadata({ yearLabel: e.target.value })}
                      placeholder="Ano 16"
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-zinc-500">
                      Cor da Capa
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={doc.settings.coverColor}
                        onChange={(e) => updateSettings({ coverColor: e.target.value })}
                        className="h-8 w-10 cursor-pointer rounded-lg border border-zinc-200 bg-white p-0.5"
                      />
                      <span className="font-mono text-[11px] text-zinc-500">
                        {doc.settings.coverColor}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-medium text-zinc-500">
                      Data por Extenso
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateMetadata({ dateLabel: formatPortugueseFullDate() })
                      }
                      className="text-[11px] font-medium text-primary hover:underline"
                    >
                      Usar hoje
                    </button>
                  </div>
                  <Input
                    value={doc.metadata.dateLabel}
                    onChange={(e) => updateMetadata({ dateLabel: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-zinc-500">
                    Cabeçalho da Capa
                  </label>
                  <Input
                    value={doc.metadata.stateHeader}
                    onChange={(e) => updateMetadata({ stateHeader: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-zinc-500">
                      Título Principal
                    </label>
                    <Input
                      value={doc.metadata.journalTitle}
                      onChange={(e) => updateMetadata({ journalTitle: e.target.value })}
                      placeholder="JORNAL OFICIAL"
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-zinc-500">
                      Distribuição
                    </label>
                    <Input
                      value={doc.metadata.distributionLabel}
                      onChange={(e) =>
                        updateMetadata({
                          distributionLabel: e.target.value,
                          customCoverMetaLine: "",
                        })
                      }
                      placeholder="Distribuição Gratuita"
                      className="h-8 text-xs"
                    />
                  </div>
                </div>

                {doc.metadata.customCoverMetaLine && (
                  <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-[11px] text-blue-800">
                    <span>Linha da capa editada manualmente</span>
                    <button
                      type="button"
                      onClick={() => updateMetadata({ customCoverMetaLine: "" })}
                      className="font-semibold underline"
                    >
                      Sincronizar
                    </button>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-zinc-500">
                    Site / Rodapé de Download
                  </label>
                  <Input
                    value={doc.metadata.downloadUrl}
                    onChange={(e) => updateMetadata({ downloadUrl: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>

                {/* Tipografia, Tamanhos e Espaçamento da Capa — Acordeon */}
                <AccordionCard
                  title="Tamanhos & Espaçamento da Capa"
                  summary={`${doc.settings.coverTitleSizePt ?? 52} pt`}
                >
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Cabeçalho (Estado/Prefeitura)</span>
                      <span className="font-semibold text-zinc-800">
                        {(doc.settings.coverHeaderSizePt ?? 10.5).toFixed(1)} pt
                      </span>
                    </div>
                    <input
                      type="range"
                      min={7}
                      max={16}
                      step={0.5}
                      value={doc.settings.coverHeaderSizePt ?? 10.5}
                      onChange={(e) =>
                        updateSettings({ coverHeaderSizePt: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Espaço entre letras (Cabeçalho)</span>
                      <span className="font-semibold text-zinc-800">
                        {(doc.settings.coverHeaderTrackingEm ?? 0.14).toFixed(2)} em
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.35}
                      step={0.01}
                      value={doc.settings.coverHeaderTrackingEm ?? 0.14}
                      onChange={(e) =>
                        updateSettings({ coverHeaderTrackingEm: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Título (JORNAL OFICIAL)</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.coverTitleSizePt ?? 52} pt
                      </span>
                    </div>
                    <input
                      type="range"
                      min={32}
                      max={76}
                      step={1}
                      value={doc.settings.coverTitleSizePt ?? 52}
                      onChange={(e) =>
                        updateSettings({ coverTitleSizePt: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Espaço entre letras (Título)</span>
                      <span className="font-semibold text-zinc-800">
                        {(doc.settings.coverTitleTrackingEm ?? -0.02).toFixed(2)} em
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-0.06}
                      max={0.15}
                      step={0.01}
                      value={doc.settings.coverTitleTrackingEm ?? -0.02}
                      onChange={(e) =>
                        updateSettings({ coverTitleTrackingEm: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Linha Edição / Ano / Data</span>
                      <span className="font-semibold text-zinc-800">
                        {(doc.settings.coverMetaSizePt ?? 9.5).toFixed(1)} pt
                      </span>
                    </div>
                    <input
                      type="range"
                      min={7}
                      max={15}
                      step={0.5}
                      value={doc.settings.coverMetaSizePt ?? 9.5}
                      onChange={(e) =>
                        updateSettings({ coverMetaSizePt: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Espaço vertical entre linhas</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.coverLineGapPx ?? 8} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={28}
                      step={1}
                      value={doc.settings.coverLineGapPx ?? 8}
                      onChange={(e) =>
                        updateSettings({ coverLineGapPx: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Tamanho do Brasão</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.coverCrestSizeMm ?? 110} mm
                      </span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={160}
                      step={5}
                      value={doc.settings.coverCrestSizeMm ?? 110}
                      onChange={(e) =>
                        updateSettings({ coverCrestSizeMm: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Rodapé da Capa</span>
                      <span className="font-semibold text-zinc-800">
                        {(doc.settings.coverFooterSizePt ?? 9.5).toFixed(1)} pt
                      </span>
                    </div>
                    <input
                      type="range"
                      min={7}
                      max={14}
                      step={0.5}
                      value={doc.settings.coverFooterSizePt ?? 9.5}
                      onChange={(e) =>
                        updateSettings({ coverFooterSizePt: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>
                </AccordionCard>

                {/* Tamanhos do Cabeçalho das Páginas & Expediente (Pág. 2) — Acordeon */}
                <AccordionCard
                  title="Cabeçalho & Expediente (Pág. 2)"
                  summary={`${(doc.settings.expedienteBodySizePt ?? 7.6).toFixed(1)} pt`}
                >
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Texto do cabeçalho superior</span>
                      <span className="font-semibold text-zinc-800">
                        {(doc.settings.runningHeaderSizePt ?? 8.5).toFixed(1)} pt
                      </span>
                    </div>
                    <input
                      type="range"
                      min={6.5}
                      max={12}
                      step={0.5}
                      value={doc.settings.runningHeaderSizePt ?? 8.5}
                      onChange={(e) =>
                        updateSettings({ runningHeaderSizePt: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Brasão do cabeçalho superior</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.runningHeaderCrestPx ?? 20} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={14}
                      max={36}
                      step={2}
                      value={doc.settings.runningHeaderCrestPx ?? 20}
                      onChange={(e) =>
                        updateSettings({ runningHeaderCrestPx: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] text-zinc-600">
                      Posição do texto no cabeçalho superior
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { value: "edges", label: "Nos cantos" },
                          { value: "center-crest", label: "Próximo ao brasão" },
                        ] as const
                      ).map((opt) => {
                        const active =
                          (doc.settings.runningHeaderAlign ?? "edges") === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              updateSettings({ runningHeaderAlign: opt.value })
                            }
                            className={cn(
                              "tactile-press rounded-lg border py-1 text-[10.5px] font-semibold transition",
                              active
                                ? "border-primary bg-blue-50/80 text-primary"
                                : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                            )}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Subtítulo Estado/Prefeitura (Pág. 2)</span>
                      <span className="font-semibold text-zinc-800">
                        {(doc.settings.expedienteHeaderSizePt ?? 9.5).toFixed(1)} pt
                      </span>
                    </div>
                    <input
                      type="range"
                      min={7}
                      max={15}
                      step={0.5}
                      value={doc.settings.expedienteHeaderSizePt ?? 9.5}
                      onChange={(e) =>
                        updateSettings({ expedienteHeaderSizePt: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Título JORNAL OFICIAL (Pág. 2)</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.expedienteTitleSizePt ?? 56} pt
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={76}
                      step={1}
                      value={doc.settings.expedienteTitleSizePt ?? 56}
                      onChange={(e) =>
                        updateSettings({ expedienteTitleSizePt: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Espaço JORNAL [Brasão] OFICIAL</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.expedienteTitleGapPx ?? 16} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={44}
                      step={2}
                      value={doc.settings.expedienteTitleGapPx ?? 16}
                      onChange={(e) =>
                        updateSettings({ expedienteTitleGapPx: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Espaço entre letras (JORNAL OFICIAL)</span>
                      <span className="font-semibold text-zinc-800">
                        {(doc.settings.expedienteTitleTrackingEm ?? -0.02).toFixed(2)} em
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-0.06}
                      max={0.18}
                      step={0.01}
                      value={doc.settings.expedienteTitleTrackingEm ?? -0.02}
                      onChange={(e) =>
                        updateSettings({
                          expedienteTitleTrackingEm: Number(e.target.value),
                        })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Brasão JORNAL OFICIAL (Pág. 2)</span>
                      <span className="font-semibold text-zinc-800">
                        {doc.settings.expedienteCrestPx ?? 56} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={32}
                      max={96}
                      step={2}
                      value={doc.settings.expedienteCrestPx ?? 56}
                      onChange={(e) =>
                        updateSettings({ expedienteCrestPx: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-600">
                      <span>Fonte dos cargos (Pág. 2)</span>
                      <span className="font-semibold text-zinc-800">
                        {(doc.settings.expedienteBodySizePt ?? 7.6).toFixed(1)} pt
                      </span>
                    </div>
                    <input
                      type="range"
                      min={6}
                      max={10.5}
                      step={0.2}
                      value={doc.settings.expedienteBodySizePt ?? 7.6}
                      onChange={(e) =>
                        updateSettings({ expedienteBodySizePt: Number(e.target.value) })
                      }
                      className="w-full accent-primary"
                    />
                  </div>
                </AccordionCard>

                {/* Brasão Oficial */}
                <div className="space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-800">
                      Brasão Oficial
                    </span>
                    {doc.metadata.crestDataUrl && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                        <Check className="h-3 w-3" /> Salvo
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => crestInputRef.current?.click()}
                      className="h-8 flex-1 rounded-lg text-xs"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      {doc.metadata.crestDataUrl ? "Trocar Brasão" : "Enviar Brasão (PNG)"}
                    </Button>
                    {doc.metadata.crestDataUrl && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          localStorage.removeItem(CREST_STORAGE_KEY);
                          updateMetadata({ crestDataUrl: null });
                        }}
                        className="h-8 rounded-lg px-2 text-xs text-zinc-500 hover:text-red-600"
                      >
                        Remover
                      </Button>
                    )}
                  </div>

                  {doc.metadata.customCoverDataUrl && (
                    <label className="flex cursor-pointer items-center justify-between border-t border-zinc-200 pt-2 text-[11px] font-medium text-zinc-700">
                      <span>Usar imagem da capa do PDF importado</span>
                      <input
                        type="checkbox"
                        checked={doc.metadata.useCustomCoverImage}
                        onChange={(e) =>
                          updateMetadata({ useCustomCoverImage: e.target.checked })
                        }
                        className="h-3.5 w-3.5 rounded accent-primary"
                      />
                    </label>
                  )}
                </div>

                {/* Expediente editável */}
                <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-3">
                  <button
                    type="button"
                    onClick={() => setShowExpedienteFields((v) => !v)}
                    className="flex w-full items-center justify-between text-xs font-semibold text-zinc-700"
                  >
                    <span className="flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-zinc-500" />
                      Editar Expediente (Pág. 2)
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      {showExpedienteFields ? "Ocultar" : "Abrir"}
                    </span>
                  </button>
                  {showExpedienteFields && (
                    <div className="mt-3 space-y-2.5 border-t border-zinc-200 pt-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setDoc((prev) => ({
                            ...prev,
                            expediente: { ...DEFAULT_EXPEDIENTE },
                          }));
                          flashStatus("Expediente completo oficial de Itaguaí carregado.");
                        }}
                        className="h-7 w-full rounded-lg text-[11px]"
                      >
                        Carregar Expediente Completo de Itaguaí
                      </Button>
                      {(
                        [
                          { key: "executivo", label: "Poder Executivo Municipal", rows: 8 },
                          { key: "legislativo", label: "Poder Legislativo Municipal", rows: 6 },
                          { key: "ouvidoria", label: "Ouvidoria", rows: 3 },
                          { key: "expediente", label: "Expediente", rows: 5 },
                        ] as const
                      ).map((field) => (
                        <div key={field.key} className="space-y-1">
                          <label className="text-[11px] font-medium text-zinc-500">
                            {field.label}
                          </label>
                          <textarea
                            rows={field.rows}
                            value={doc.expediente[field.key]}
                            onChange={(e) =>
                              updateExpediente({ [field.key]: e.target.value })
                            }
                            className="w-full rounded-lg border border-zinc-200 bg-white p-2 text-xs text-zinc-800 outline-none focus:border-primary"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Rodapé do painel */}
            <div className="mt-auto border-t border-zinc-100 pt-3">
              <button
                type="button"
                onClick={handleResetTemplate}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-[11px] font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800"
              >
                <RotateCcw className="h-3 w-3" />
                Restaurar modelo padrão
              </button>
            </div>
          </aside>
        )}

        {/* Área da Prévia A4 ao vivo (Edição direta no clique!) */}
        <div className="relative flex min-h-[82vh] min-w-0 flex-col rounded-2xl border border-zinc-200/80 bg-zinc-100/80 p-2 print:block print:border-0 print:bg-white print:p-0">
          {/* Barra de Ferramentas estilo Word organizada em 2 linhas compactas (sem sobras em branco) */}
          <div className="mb-1.5 rounded-xl border border-zinc-200/90 bg-white/95 px-2.5 py-1 shadow-sm backdrop-blur-md print:hidden">
            {/* LINHA 1: Ações, Fonte e Parágrafo & Espaçamento */}
            <div className="flex flex-wrap items-stretch gap-y-1.5">
              {/* GRUPO 1: HISTÓRICO / PAINEL */}
              <div className="flex flex-col justify-between border-r border-zinc-200/80 pr-2.5">
                <div className="flex items-center gap-0.5">
                  {controlsCollapsed && (
                    <button
                      type="button"
                      onClick={() => setControlsCollapsed(false)}
                      className="tactile-press mr-1 inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/90 px-2 py-1 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100"
                      title="Expandir painel de Estilo, Blocos e Capa"
                    >
                      <PanelLeftOpen className="h-3.5 w-3.5" />
                      Painel
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={historyCounts.undo === 0}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleUndo}
                    className="rounded-lg p-1.5 text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-35"
                    title="Desfazer (Ctrl + Z)"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={historyCounts.redo === 0}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleRedo}
                    className="rounded-lg p-1.5 text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-35"
                    title="Refazer (Ctrl + Y)"
                  >
                    <Redo2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <span className="mt-0.5 text-center text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                  Ações
                </span>
              </div>

              {/* GRUPO 2: FONTE */}
              <div className="flex flex-col justify-between border-r border-zinc-200/80 px-2.5">
                <div className="flex flex-wrap items-center gap-1">
                  <select
                    aria-label="Fonte da seleção"
                    defaultValue=""
                    onChange={(e) => {
                      const val = e.target.value as DiagramadorFontFamily | "";
                      if (val) applyFontToSelection(val);
                      e.target.value = "";
                    }}
                    className="h-7 w-[66px] rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 text-[11px] font-medium text-zinc-700 outline-none hover:bg-white"
                    title="Mudar fonte somente do bloco/caixa selecionado"
                  >
                    <option value="" disabled>
                      Fonte
                    </option>
                    <option value="Calibri">Calibri</option>
                    <option value="Arial">Arial</option>
                    <option value="Times New Roman">Times</option>
                  </select>
                  <div
                    className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[10.5px] font-bold text-zinc-700"
                    title="Tamanho da fonte da seleção em pontos (como no InDesign)"
                  >
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => adjustSelectionFontSize(-0.5)}
                      className="rounded px-1.5 py-0.5 hover:bg-white"
                      title="Diminuir fonte (-0.5pt · Ctrl+Shift+<)"
                    >
                      A-
                    </button>
                    <span className="min-w-[38px] text-center font-mono text-[10.5px] font-semibold text-zinc-800">
                      {selectionMetrics.fontPt.toFixed(1)} pt
                    </span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => adjustSelectionFontSize(0.5)}
                      className="rounded px-1.5 py-0.5 hover:bg-white"
                      title="Aumentar fonte (+0.5pt · Ctrl+Shift+>)"
                    >
                      A+
                    </button>
                  </div>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execOnA4("bold")}
                    className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
                    title="Negrito (Ctrl + B)"
                  >
                    <Bold className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execOnA4("italic")}
                    className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
                    title="Itálico (Ctrl + I)"
                  >
                    <Italic className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execOnA4("underline")}
                    className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
                    title="Sublinhado (Ctrl + U)"
                  >
                    <Underline className="h-3.5 w-3.5" />
                  </button>
                  <select
                    aria-label="Maiúsculas e minúsculas"
                    defaultValue=""
                    onChange={(e) => {
                      const val = e.target.value as
                        | "upper"
                        | "lower"
                        | "title"
                        | "sentence"
                        | "";
                      if (val) applyTextCaseToSelection(val);
                      e.target.value = "";
                    }}
                    className="h-7 w-[50px] rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 text-[11px] font-semibold text-zinc-700 outline-none hover:bg-white"
                    title="Maiúsculas e minúsculas (Shift + F3)"
                  >
                    <option value="" disabled>
                      Aa
                    </option>
                    <option value="upper">MAIÚSCULAS</option>
                    <option value="lower">minúsculas</option>
                    <option value="title">Iniciais Maiúsculas</option>
                    <option value="sentence">Primeira da frase</option>
                  </select>
                </div>
                <span className="mt-0.5 text-center text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                  Fonte
                </span>
              </div>

              {/* GRUPO 3: PARÁGRAFO & ESPAÇAMENTO */}
              <div className="flex flex-col justify-between pl-2.5">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execOnA4("justifyLeft")}
                    className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
                    title="Alinhar à esquerda (Ctrl + Shift + L)"
                  >
                    <AlignLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execOnA4("justifyCenter")}
                    className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
                    title="Centralizar (Ctrl + E)"
                  >
                    <AlignCenter className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execOnA4("justifyRight")}
                    className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
                    title="Alinhar à direita (Ctrl + Shift + R)"
                  >
                    <AlignRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execOnA4("justifyFull")}
                    className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
                    title="Justificar (Ctrl + J)"
                  >
                    <AlignJustify className="h-3.5 w-3.5" />
                  </button>
                  <span className="mx-0.5 h-4 w-px bg-zinc-200" />
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execOnA4("insertUnorderedList")}
                    className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
                    title="Lista com pontos (•)"
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execOnA4("insertOrderedList")}
                    className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
                    title="Lista numerada (1. 2. 3.)"
                  >
                    <ListOrdered className="h-3.5 w-3.5" />
                  </button>
                  <span className="mx-0.5 h-4 w-px bg-zinc-200" />
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={toggleA4Preamble}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/90 px-2 py-1 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100"
                    title="Aplicar/remover Preâmbulo (Ctrl + Shift + P)"
                  >
                    <Pilcrow className="h-3 w-3" />
                    Preâmbulo
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => adjustA4Indent(-5)}
                    className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
                    title="Diminuir recuo (Ctrl + [)"
                  >
                    <IndentDecrease className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => adjustA4Indent(5)}
                    className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
                    title="Aumentar recuo (Ctrl + ])"
                  >
                    <IndentIncrease className="h-3.5 w-3.5" />
                  </button>
                  <select
                    aria-label="Recuo exato da seleção"
                    defaultValue=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val) applyExactIndentToSelection(val);
                      e.target.value = "";
                    }}
                    className="h-7 w-[68px] rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 text-[11px] font-medium text-zinc-700 outline-none hover:bg-white"
                    title="Escolher recuo exato (0 justificado, px ou %)"
                  >
                    <option value="" disabled>
                      Recuo
                    </option>
                    <option value="0-justify">0 (Justificado)</option>
                    <option value="0px">0 px</option>
                    <option value="8px">8 px</option>
                    <option value="14px">14 px</option>
                    <option value="18px">18 px</option>
                    <option value="22px">22 px</option>
                    <option value="28px">28 px</option>
                    <option value="36px">36 px</option>
                    <option value="10%">10%</option>
                    <option value="20%">20%</option>
                    <option value="30%">30%</option>
                    <option value="35%">35%</option>
                    <option value="40%">40%</option>
                    <option value="50%">50%</option>
                  </select>
                  <div
                    className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[10.5px] font-semibold text-zinc-700"
                    title="Entrelinha (Leading) da seleção em pontos (como no InDesign)"
                  >
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => adjustSelectionLeadingPt(-0.5)}
                      className="rounded px-1 py-0.5 hover:bg-white"
                      title="Diminuir entrelinha (-0.5 pt)"
                    >
                      ↕-
                    </button>
                    <span className="min-w-[40px] text-center font-mono text-[10.5px] font-semibold text-zinc-800">
                      {selectionMetrics.leadingPt.toFixed(1)} pt
                    </span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => adjustSelectionLeadingPt(0.5)}
                      className="rounded px-1 py-0.5 hover:bg-white"
                      title="Aumentar entrelinha (+0.5 pt)"
                    >
                      ↕+
                    </button>
                  </div>
                  <div
                    className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[10.5px] font-semibold text-zinc-700"
                    title="Espaço após parágrafo da seleção em px"
                  >
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => adjustSelectionParaGap(-1)}
                      className="rounded px-1 py-0.5 hover:bg-white"
                      title="Diminuir espaço entre parágrafos (-1px)"
                    >
                      ¶-
                    </button>
                    <span className="min-w-[28px] text-center font-mono text-[10.5px] font-semibold text-zinc-800">
                      {selectionMetrics.paraGapPx}px
                    </span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => adjustSelectionParaGap(1)}
                      className="rounded px-1 py-0.5 hover:bg-white"
                      title="Aumentar espaço entre parágrafos (+1px)"
                    >
                      ¶+
                    </button>
                  </div>
                  <select
                    aria-label="Entrelinha exata da seleção"
                    defaultValue=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val) applyLineHeightToSelection(val);
                      e.target.value = "";
                    }}
                    className="h-7 w-[64px] rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 text-[11px] font-medium text-zinc-700 outline-none hover:bg-white"
                    title="Valor exato de entrelinha"
                  >
                    <option value="" disabled>
                      Linha
                    </option>
                    <option value="default">Padrão</option>
                    <option value="1.0">1.00×</option>
                    <option value="1.05">1.05×</option>
                    <option value="1.1">1.10×</option>
                    <option value="1.15">1.15×</option>
                    <option value="1.2">1.20×</option>
                    <option value="1.25">1.25×</option>
                    <option value="1.3">1.30×</option>
                    <option value="1.4">1.40×</option>
                    <option value="1.5">1.50×</option>
                    <option value="1.6">1.60×</option>
                  </select>
                </div>
                <span className="mt-0.5 text-center text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                  Parágrafo &amp; Espaçamento
                </span>
              </div>

              {/* GRUPO 3.5: REVISÃO PT-BR & BUSCA (alinhado à direita na Linha 1) */}
              <div className="ml-auto flex flex-col justify-between border-l border-zinc-200/80 pl-2.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setAssistantTab("revisor");
                      setAssistantOpen((v) => (assistantTab === "revisor" ? !v : true));
                    }}
                    className={cn(
                      "tactile-press inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition",
                      assistantOpen && assistantTab === "revisor"
                        ? "border-blue-600 bg-blue-600 text-white"
                        : activeProofreadCount > 0
                          ? "border-amber-200 bg-amber-50/90 text-amber-800 hover:bg-amber-100"
                          : "border-emerald-200 bg-emerald-50/90 text-emerald-700 hover:bg-emerald-100"
                    )}
                    title="Abrir Revisor Ortográfico PT-BR e Preflight da edição"
                  >
                    <SpellCheck2 className="h-3.5 w-3.5" />
                    Revisar
                    <span
                      className={cn(
                        "rounded-full px-1.5 text-[9.5px] font-bold",
                        assistantOpen && assistantTab === "revisor"
                          ? "bg-white/20 text-white"
                          : activeProofreadCount > 0
                            ? "bg-amber-200/80 text-amber-900"
                            : "bg-emerald-200/70 text-emerald-800"
                      )}
                    >
                      {activeProofreadCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setAssistantTab("buscar");
                      setAssistantOpen((v) => (assistantTab === "buscar" ? !v : true));
                    }}
                    className={cn(
                      "tactile-press inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition",
                      assistantOpen && assistantTab === "buscar"
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                    )}
                    title="Localizar e substituir texto (Ctrl + F)"
                  >
                    <Search className="h-3 w-3" />
                    Buscar
                  </button>
                </div>
                <span className="mt-0.5 text-center text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                  Revisão PT-BR
                </span>
              </div>
            </div>

            {/* LINHA 2: Quadro & Página, Inserir, Revisão e Visualização (fluxo único sem linha órfã) */}
            <div className="mt-1.5 flex flex-wrap items-stretch gap-y-1.5 border-t border-zinc-100 pt-1.5">
              {/* GRUPO 4: QUADROS & PÁGINA */}
              <div className="flex flex-col justify-between border-r border-zinc-200/80 pr-2.5">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => alignVerticalOnA4("top")}
                    className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
                    title="Alinhar quadro no topo"
                  >
                    <AlignVerticalJustifyStart className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => alignVerticalOnA4("middle")}
                    className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
                    title="Centralizar quadro na vertical"
                  >
                    <AlignVerticalJustifyCenter className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => alignVerticalOnA4("bottom")}
                    className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
                    title="Alinhar quadro na base"
                  >
                    <AlignVerticalJustifyEnd className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!selectedBlock}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      if (!selectedBlock) return;
                      const nextVal = !selectedBlock.pageBreakBefore;
                      updateBlock(selectedBlock.id, { pageBreakBefore: nextVal });
                      flashStatus(
                        nextVal
                          ? "Bloco movido para o topo da próxima página A4."
                          : "Quebra de página removida deste bloco."
                      );
                    }}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition disabled:opacity-40",
                      selectedBlock?.pageBreakBefore
                        ? "border-primary bg-primary text-white"
                        : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                    )}
                    title="Quebra de página (Ctrl + Enter)"
                  >
                    <SeparatorHorizontal className="h-3 w-3" />
                    Nova Pág.
                  </button>
                  {selectedBlock?.type === "act-content" && (
                    <>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setSuperEditorOpen(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/90 px-2 py-1 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100"
                        title="Abrir Super Editor Completo deste bloco em modal amplo"
                      >
                        <Maximize2 className="h-3 w-3" />
                        Editor
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => mergeBlockWithNext(selectedBlock.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-semibold text-zinc-700 transition hover:bg-zinc-100"
                        title="Unir este bloco com o bloco abaixo"
                      >
                        <Combine className="h-3 w-3" />
                        Unir
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => splitBlockAtCursor(selectedBlock.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-semibold text-zinc-700 transition hover:bg-zinc-100"
                        title="Separar este bloco no parágrafo clicado"
                      >
                        <Scissors className="h-3 w-3" />
                        Separar
                      </button>
                    </>
                  )}
                  <select
                    aria-label="Ações em massa nos quadros"
                    defaultValue=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "merge-all") mergeAllTextBlocks();
                      if (val === "split-all") splitAllTextBlocks();
                      e.target.value = "";
                    }}
                    className="h-7 w-[68px] rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 text-[11px] font-medium text-zinc-700 outline-none hover:bg-white"
                    title="Unir todos ou separar todos os quadros de texto do documento"
                  >
                    <option value="" disabled>
                      Todos
                    </option>
                    <option value="merge-all">Unir todos</option>
                    <option value="split-all">Separar todos</option>
                  </select>
                  {selectedBlock && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        removeBlock(selectedBlock.id);
                        flashStatus("Bloco/PDF removido da edição.");
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50/80 px-2 py-1 text-[11px] font-semibold text-red-600 transition hover:bg-red-100"
                      title="Remover bloco ou PDF selecionado"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <span className="mt-0.5 text-center text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                  Quadro &amp; Página
                </span>
              </div>

              {/* GRUPO 5: INSERIR (com seletor de destino: No ponto / No final / Substituir) */}
              <div className="flex flex-col justify-between pl-2.5">
                <div className="flex flex-wrap items-center gap-1">
                  <select
                    aria-label="Onde inserir Word, PDF ou Calhau"
                    value={importMode}
                    onChange={(e) =>
                      setImportMode(e.target.value as "replace" | "cursor" | "append")
                    }
                    className="h-7 rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 text-[10.5px] font-semibold text-zinc-700 outline-none hover:bg-white"
                    title="Onde inserir: No ponto clicado, No final ou Substituir"
                  >
                    <option value="cursor">No ponto</option>
                    <option value="append">No final</option>
                    <option value="replace">Substituir</option>
                  </select>
                  <button
                    type="button"
                    disabled={importing !== null}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={triggerInsertWordAtCursor}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/90 px-2 py-1 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50"
                    title="Inserir documentos Word (.docx)"
                  >
                    {importing === "word" ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <FileText className="h-3 w-3" />
                    )}
                    Word
                  </button>
                  <button
                    type="button"
                    disabled={importing !== null}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => triggerEmbedPdf(false)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/90 px-2 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                    title="Inserir um ou vários PDFs ou arquivos Adobe Illustrator (.ai)"
                  >
                    {importing === "embed-pdf" ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <FileUp className="h-3 w-3" />
                    )}
                    PDF / AI
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setCalhauModalOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-semibold text-zinc-700 transition hover:bg-zinc-100"
                    title="Inserir Calhau dinâmico (imagem ou cor institucional que preenche até o fim da coluna)"
                  >
                    <ImagePlus className="h-3 w-3 text-blue-600" />
                    Calhau
                  </button>
                </div>
                <span className="mt-0.5 text-center text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                  Inserir
                </span>
              </div>

              {/* GRUPO 5.5: TABELA (inserir, linhas, colunas, mesclar, cor/borda, altura, juntar e separar) */}
              <div className="flex flex-col justify-between border-l border-zinc-200/80 pl-2.5 pr-2.5">
                <div className="flex flex-wrap items-center gap-1">
                  {/* Inserir Tabela (seletor visual estilo Word) */}
                  <div className="relative">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setTableColorMenuOpen(false);
                        setTableInsertMenuOpen((v) => !v);
                      }}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition",
                        tableInsertMenuOpen
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-blue-200 bg-blue-50/90 text-blue-700 hover:bg-blue-100"
                      )}
                      title="Inserir nova tabela no ponto clicado"
                    >
                      <Table2 className="h-3 w-3" />
                      + Tabela
                    </button>

                    {tableInsertMenuOpen && (
                      <div
                        onMouseDown={(e) => e.preventDefault()}
                        className="absolute left-0 top-full z-40 mt-1.5 w-52 rounded-xl border border-zinc-200 bg-white p-2.5 shadow-xl"
                      >
                        <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-bold text-zinc-700">
                          <span>Inserir Tabela</span>
                          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-blue-700 tabular-nums">
                            {tableGridHover.r} × {tableGridHover.c}
                          </span>
                        </div>
                        <div
                          className="grid grid-cols-6 gap-1"
                          onMouseLeave={() => setTableGridHover({ r: 3, c: 3 })}
                        >
                          {Array.from({ length: 6 }, (_, ri) =>
                            Array.from({ length: 6 }, (_, ci) => {
                              const r = ri + 1;
                              const c = ci + 1;
                              const lit = r <= tableGridHover.r && c <= tableGridHover.c;
                              return (
                                <button
                                  key={`${r}-${c}`}
                                  type="button"
                                  onMouseEnter={() => setTableGridHover({ r, c })}
                                  onClick={() =>
                                    dispatchRibbonTableAction("insert-table", { rows: r, cols: c })
                                  }
                                  className={cn(
                                    "h-5 w-full rounded border transition-colors",
                                    lit
                                      ? "border-blue-500 bg-blue-100"
                                      : "border-zinc-200 bg-zinc-50 hover:border-blue-300"
                                  )}
                                  title={`Inserir tabela ${r} linhas × ${c} colunas`}
                                />
                              );
                            })
                          )}
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-1 border-t border-zinc-100 pt-2">
                          {[
                            { label: "3×3", rows: 3, cols: 3 },
                            { label: "4×5", rows: 5, cols: 4 },
                            { label: "6×4", rows: 6, cols: 4 },
                          ].map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() =>
                                dispatchRibbonTableAction("insert-table", {
                                  rows: preset.rows,
                                  cols: preset.cols,
                                })
                              }
                              className="flex-1 rounded-md border border-zinc-200 bg-zinc-50 py-1 text-[10px] font-semibold text-zinc-700 hover:bg-blue-50 hover:text-blue-700"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Controles contextuais da tabela selecionada */}
                  <div
                    className={cn(
                      "flex flex-wrap items-center gap-1 transition-opacity",
                      activeTableState.active ? "opacity-100" : "opacity-55"
                    )}
                  >
                    {/* Linhas */}
                    <div
                      className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[10.5px] font-semibold"
                      title="Adicionar ou remover linha da tabela"
                    >
                      <button
                        type="button"
                        disabled={!activeTableState.active}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => dispatchRibbonTableAction("add-row")}
                        className="rounded px-1.5 py-0.5 text-zinc-700 transition hover:bg-white disabled:cursor-not-allowed"
                        title="Inserir nova linha abaixo"
                      >
                        +Lin
                      </button>
                      <button
                        type="button"
                        disabled={!activeTableState.active}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => dispatchRibbonTableAction("del-row")}
                        className="rounded px-1.5 py-0.5 text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed"
                        title="Excluir linha clicada"
                      >
                        −Lin
                      </button>
                    </div>

                    {/* Colunas */}
                    <div
                      className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[10.5px] font-semibold"
                      title="Adicionar ou remover coluna da tabela"
                    >
                      <button
                        type="button"
                        disabled={!activeTableState.active}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => dispatchRibbonTableAction("add-col")}
                        className="rounded px-1.5 py-0.5 text-zinc-700 transition hover:bg-white disabled:cursor-not-allowed"
                        title="Inserir nova coluna à direita"
                      >
                        +Col
                      </button>
                      <button
                        type="button"
                        disabled={!activeTableState.active}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => dispatchRibbonTableAction("del-col")}
                        className="rounded px-1.5 py-0.5 text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed"
                        title="Excluir coluna clicada"
                      >
                        −Col
                      </button>
                    </div>

                    {/* Mesclar / Dividir células */}
                    <div
                      className="inline-flex items-center rounded-lg border border-indigo-200 bg-indigo-50/70 p-0.5 text-[10.5px] font-semibold text-indigo-700"
                      title="Mesclar célula com a da direita/abaixo ou dividir célula mesclada"
                    >
                      <button
                        type="button"
                        disabled={!activeTableState.active}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => dispatchRibbonTableAction("merge-right")}
                        className="rounded px-1.5 py-0.5 transition hover:bg-indigo-100 disabled:cursor-not-allowed"
                        title="Mesclar com a célula à direita (colSpan)"
                      >
                        Mesclar→
                      </button>
                      <button
                        type="button"
                        disabled={!activeTableState.active}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => dispatchRibbonTableAction("merge-down-cell")}
                        className="rounded px-1.5 py-0.5 transition hover:bg-indigo-100 disabled:cursor-not-allowed"
                        title="Mesclar com a célula abaixo (rowSpan)"
                      >
                        Mesclar↓
                      </button>
                      <button
                        type="button"
                        disabled={!activeTableState.active}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => dispatchRibbonTableAction("unmerge-cell")}
                        className="rounded px-1.5 py-0.5 text-zinc-700 transition hover:bg-white disabled:cursor-not-allowed"
                        title="Dividir célula mesclada de volta em células individuais"
                      >
                        Dividir
                      </button>
                    </div>

                    {/* Cor de fundo & Borda */}
                    <div className="relative">
                      <button
                        type="button"
                        disabled={!activeTableState.active}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setTableInsertMenuOpen(false);
                          setTableColorMenuOpen((v) => !v);
                        }}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition disabled:cursor-not-allowed",
                          tableColorMenuOpen
                            ? "border-violet-600 bg-violet-600 text-white"
                            : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                        )}
                        title="Cor de fundo da célula/linha e estilo de borda da tabela"
                      >
                        <Palette className="h-3 w-3" />
                        Cor
                      </button>

                      {tableColorMenuOpen && (
                        <div
                          onMouseDown={(e) => e.preventDefault()}
                          className="absolute right-0 top-full z-40 mt-1.5 w-60 rounded-xl border border-zinc-200 bg-white p-3 shadow-xl space-y-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10.5px] font-bold text-zinc-700">
                              Aplicar cor em:
                            </span>
                            <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 text-[10px] font-semibold">
                              <button
                                type="button"
                                onClick={() => setTableColorScope("cell")}
                                className={cn(
                                  "rounded-md px-2 py-0.5 transition",
                                  tableColorScope === "cell"
                                    ? "bg-white text-zinc-900 shadow-xs"
                                    : "text-zinc-500"
                                )}
                              >
                                Célula
                              </button>
                              <button
                                type="button"
                                onClick={() => setTableColorScope("row")}
                                className={cn(
                                  "rounded-md px-2 py-0.5 transition",
                                  tableColorScope === "row"
                                    ? "bg-white text-zinc-900 shadow-xs"
                                    : "text-zinc-500"
                                )}
                              >
                                Linha
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-4 gap-1.5">
                            {[
                              { label: "Sem cor", bg: "", text: "" },
                              { label: "Cinza claro", bg: "#f1f5f9", text: "#0f172a" },
                              { label: "Cinza médio", bg: "#e2e8f0", text: "#0f172a" },
                              { label: "Azul claro", bg: "#dbeafe", text: "#1e3a8a" },
                              { label: "Azul oficial", bg: "#1e3a8a", text: "#ffffff" },
                              { label: "Verde suave", bg: "#dcfce7", text: "#14532d" },
                              { label: "Amarelo", bg: "#fef9c3", text: "#713f12" },
                              { label: "Rosa suave", bg: "#fee2e2", text: "#7f1d1d" },
                            ].map((swatch) => (
                              <button
                                key={swatch.label}
                                type="button"
                                onClick={() => {
                                  dispatchRibbonTableAction("cell-bg", {
                                    bg: swatch.bg,
                                    textColor: swatch.text,
                                    scope: tableColorScope,
                                  });
                                  setTableColorMenuOpen(false);
                                }}
                                className="flex flex-col items-center gap-0.5 rounded-lg border border-zinc-200 p-1 hover:border-blue-400"
                                title={swatch.label}
                              >
                                <span
                                  className="h-4 w-full rounded border border-zinc-300/70"
                                  style={{ backgroundColor: swatch.bg || "#ffffff" }}
                                />
                                <span className="text-[9px] font-medium text-zinc-600 truncate w-full text-center">
                                  {swatch.label}
                                </span>
                              </button>
                            ))}
                          </div>

                          <div className="border-t border-zinc-100 pt-2">
                            <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                              Borda da Tabela
                            </span>
                            <div className="grid grid-cols-3 gap-1">
                              {[
                                { label: "Padrão", style: "solid" },
                                { label: "Suave", style: "light" },
                                { label: "Sem borda", style: "none" },
                              ].map((b) => (
                                <button
                                  key={b.style}
                                  type="button"
                                  onClick={() => {
                                    dispatchRibbonTableAction("table-border", { style: b.style });
                                    setTableColorMenuOpen(false);
                                  }}
                                  className="rounded-md border border-zinc-200 bg-zinc-50 py-1 text-[10px] font-semibold text-zinc-700 hover:bg-blue-50 hover:text-blue-700"
                                >
                                  {b.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Altura uniforme */}
                    <div
                      className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[10.5px] font-semibold"
                      title="Ajustar altura de todas as linhas da tabela uniformemente"
                    >
                      <button
                        type="button"
                        disabled={!activeTableState.active}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => dispatchRibbonTableAction("height-down")}
                        className="rounded px-1.5 py-0.5 text-zinc-700 transition hover:bg-white disabled:cursor-not-allowed"
                        title="Diminuir altura das linhas"
                      >
                        ↕−
                      </button>
                      <button
                        type="button"
                        disabled={!activeTableState.active}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => dispatchRibbonTableAction("height-up")}
                        className="rounded px-1.5 py-0.5 text-zinc-700 transition hover:bg-white disabled:cursor-not-allowed"
                        title="Aumentar altura das linhas"
                      >
                        ↕+
                      </button>
                    </div>

                    {/* Juntar tabela acima / abaixo */}
                    <div
                      className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50/70 p-0.5 text-[10.5px] font-semibold text-emerald-700"
                      title="Juntar com a tabela imediatamente acima ou abaixo"
                    >
                      <button
                        type="button"
                        disabled={!activeTableState.active || !activeTableState.canMergeUp}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => dispatchRibbonTableAction("merge-up")}
                        className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-35"
                        title="Juntar com a tabela imediatamente acima"
                      >
                        <Combine className="h-3 w-3" />
                        ▲
                      </button>
                      <button
                        type="button"
                        disabled={!activeTableState.active || !activeTableState.canMergeDown}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => dispatchRibbonTableAction("merge-down")}
                        className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-35"
                        title="Juntar com a tabela imediatamente abaixo"
                      >
                        <Combine className="h-3 w-3" />
                        ▼
                      </button>
                    </div>

                    {/* Separar tabela acima / abaixo */}
                    <div
                      className="inline-flex items-center rounded-lg border border-amber-200 bg-amber-50/70 p-0.5 text-[10.5px] font-semibold text-amber-700"
                      title="Separar a tabela logo acima ou logo abaixo da linha clicada"
                    >
                      <button
                        type="button"
                        disabled={!activeTableState.active || !activeTableState.canSplitUp}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => dispatchRibbonTableAction("split-up")}
                        className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-35"
                        title="Separar tabela acima da linha clicada"
                      >
                        <Scissors className="h-3 w-3" />
                        ▲
                      </button>
                      <button
                        type="button"
                        disabled={!activeTableState.active || !activeTableState.canSplitDown}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => dispatchRibbonTableAction("split-down")}
                        className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-35"
                        title="Separar tabela abaixo da linha clicada"
                      >
                        <Scissors className="h-3 w-3" />
                        ▼
                      </button>
                    </div>
                  </div>
                </div>
                <span className="mt-0.5 text-center text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                  Tabela
                </span>
              </div>

              {/* GRUPO 6: PÁGINAS (ir direto), 1/2 PÁGS & ZOOM (à direita na Linha 2) */}
              <div className="ml-auto flex flex-col justify-between border-l border-zinc-200/80 pl-2.5">
                <div className="flex items-center gap-1.5">
                  <div
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-700"
                    title="Escolher uma página para ir direto"
                  >
                    <select
                      aria-label="Ir para página"
                      value={Math.min(activePageJump, totalPagesCount)}
                      onChange={(e) => jumpToPage(Number(e.target.value))}
                      className="cursor-pointer bg-transparent pr-0.5 text-[11px] font-bold text-zinc-800 outline-none"
                    >
                      {Array.from({ length: Math.max(1, totalPagesCount) }, (_, idx) => {
                        const pg = idx + 1;
                        const label =
                          pg === 1 && doc.settings.includeCover
                            ? "Pág. 1 (Capa)"
                            : pg === (doc.settings.includeCover ? 2 : 1) &&
                              doc.settings.includeExpediente
                              ? `Pág. ${pg} (Exp.)`
                              : `Pág. ${pg}`;
                        return (
                          <option key={pg} value={pg}>
                            {label}
                          </option>
                        );
                      })}
                    </select>
                    <span className="text-[10.5px] font-medium text-zinc-400">
                      / {totalPagesCount}
                    </span>
                  </div>
                  <div
                    className="flex items-center rounded-xl border border-zinc-200 bg-zinc-50 p-0.5 text-[10.5px] font-semibold"
                    title="Alternar entre 1 página ou 2 páginas lado a lado (como no InDesign)"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPageViewMode("single");
                        if (zoom < 0.65) setZoom(0.72);
                      }}
                      className={cn(
                        "rounded-lg px-2 py-0.5 transition",
                        pageViewMode === "single"
                          ? "bg-white text-zinc-900 shadow-xs"
                          : "text-zinc-500 hover:text-zinc-800"
                      )}
                    >
                      1 Pág.
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPageViewMode("spread");
                        if (zoom > 0.6) setZoom(0.55);
                      }}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-lg px-2 py-0.5 transition",
                        pageViewMode === "spread"
                          ? "bg-white text-primary shadow-xs"
                          : "text-zinc-500 hover:text-zinc-800"
                      )}
                    >
                      <BookOpen className="h-3 w-3" />
                      2 Págs.
                    </button>
                  </div>
                  <div className="flex items-center gap-0.5 rounded-xl border border-zinc-200 bg-zinc-50 px-1 py-0.5">
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))}
                      className="rounded-lg p-1 text-zinc-600 hover:bg-white"
                      title="Diminuir zoom"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[38px] text-center text-[11px] font-semibold text-zinc-700">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.1).toFixed(2))))}
                      className="rounded-lg p-1 text-zinc-600 hover:bg-white"
                      title="Aumentar zoom"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const viewport = document.querySelector(
                          ".diagramador-canvas-viewport"
                        ) as HTMLElement | null;
                        if (!viewport) return;
                        const availableWidthPx = Math.max(320, viewport.clientWidth - 40);
                        const stageWidthPx =
                          (pageViewMode === "spread" ? 426 : 210) * (96 / 25.4);
                        const idealZoom = Number(
                          Math.min(2.2, Math.max(0.45, availableWidthPx / stageWidthPx)).toFixed(2)
                        );
                        setZoom(idealZoom);
                        flashStatus(
                          `Zoom ajustado para preencher a tela (${Math.round(idealZoom * 100)}%).`
                        );
                      }}
                      className="ml-0.5 inline-flex items-center gap-1 rounded-lg border border-zinc-200/80 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-zinc-700 shadow-2xs transition hover:border-primary/40 hover:bg-blue-50/70 hover:text-primary"
                      title="Preencher a largura da tela (zoom cheio)"
                    >
                      <Maximize2 className="h-3 w-3" />
                      Preencher
                    </button>
                  </div>
                </div>
                <span className="mt-0.5 text-center text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                  Visualização
                </span>
              </div>
            </div>

            {importProgress && (
              <div className="mt-2 w-full border-t border-zinc-100 pt-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate font-medium text-zinc-700">
                    {importProgress.title} — {importProgress.detail}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge variant="default" className="gap-1 py-0 text-[10px]">
                      <Clock className="h-2.5 w-2.5" />
                      {importProgress.etaLabel}
                    </Badge>
                    <Badge variant="secondary" className="py-0 text-[10px]">
                      {importProgress.percent}%
                    </Badge>
                    <button
                      type="button"
                      onClick={cancelCurrentOperation}
                      className="inline-flex items-center gap-0.5 rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700 transition hover:bg-red-100"
                      title="Cancelar envio / operação em andamento"
                    >
                      <X className="h-2.5 w-2.5" />
                      Cancelar
                    </button>
                  </div>
                </div>
                <Progress value={importProgress.percent} className="mt-1.5 h-1.5" />
              </div>
            )}
          </div>

          <div
            onDragEnter={handleExternalDragEnter}
            onDragOver={handleExternalDragOver}
            onDragLeave={handleExternalDragLeave}
            onDrop={(e) => void handleExternalFileDrop(e)}
            className={cn(
              "diagramador-canvas-viewport relative min-h-[520px] w-full overflow-auto rounded-xl border border-zinc-200/70 bg-zinc-200/40 px-4 py-5 print:h-auto print:min-h-0 print:overflow-visible print:border-0 print:bg-white print:p-0",
              topBarCollapsed ? "h-[calc(100vh-145px)]" : "h-[calc(100vh-230px)]"
            )}
          >
            {isDraggingExternalFile && (
              <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-blue-600/15 backdrop-blur-[2px] print:hidden">
                <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-blue-500 bg-white/95 px-8 py-6 text-center shadow-2xl">
                  <FileUp className="h-9 w-9 text-blue-600" />
                  <p className="text-sm font-bold text-zinc-900">
                    Solte aqui para inserir na edição
                  </p>
                  <p className="text-xs text-zinc-500">
                    Aceita Word (.docx), PDF / Illustrator (.ai) e imagens de Calhau (.png, .jpg)
                  </p>
                </div>
              </div>
            )}
            <A4Preview
              doc={doc}
              zoom={zoom}
              viewMode={pageViewMode}
              spellCheckEnabled={spellCheckEnabled}
              highlightedBlockId={highlightedBlockId}
              selectedBlockId={selectedBlockId}
              onSelectBlock={(id) => setSelectedBlockId(id)}
              onUpdateBlock={updateBlock}
              onDeleteBlock={(id) => {
                removeBlock(id);
                flashStatus("Página de PDF removida da edição.");
              }}
              onMergeBlockWithNext={mergeBlockWithNext}
              onOpenSuperEditor={(id) => {
                setSelectedBlockId(id);
                setSuperEditorOpen(true);
              }}
              onInsertCalhauAfter={(id, suggestedMm) => {
                setSelectedBlockId(id);
                setCalhauTargetAfterBlockId(id);
                setCalhauSuggestedHeightMm(suggestedMm ?? null);
                setCalhauModalOpen(true);
              }}
              mergeableBlockIds={mergeableBlockIds}
              onReorderBlock={reorderBlock}
              onUpdateMetadata={updateMetadata}
              onUpdateExpediente={updateExpediente}
              onPageCountChange={setTotalPagesCount}
              onBlockPagesChange={setBlockPagesMap}
            />
          </div>

          {/* Barra de Status Editorial flutuante (estilo InDesign / Apple) */}
          <div className="mx-auto mt-2.5 flex w-fit max-w-full flex-wrap items-center justify-center gap-2 rounded-full border border-zinc-200/90 bg-white/95 px-3.5 py-1.5 text-[11px] text-zinc-600 shadow-sm print:hidden">
            <span className="font-semibold text-zinc-800">
              {totalPagesCount} {totalPagesCount === 1 ? "página" : "páginas"}
            </span>
            <span className="h-3 w-px bg-zinc-200" />
            <span>
              {docStats.words.toLocaleString("pt-BR")} palavras ·{" "}
              {docStats.actsCount} {docStats.actsCount === 1 ? "ato" : "atos"}
            </span>
            <span className="h-3 w-px bg-zinc-200" />
            <button
              type="button"
              onClick={() => {
                setAssistantTab("revisor");
                setAssistantOpen(true);
              }}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold transition",
                activeProofreadCount === 0
                  ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  : "bg-amber-50 text-amber-800 hover:bg-amber-100"
              )}
              title="Abrir Revisor PT-BR"
            >
              {activeProofreadCount === 0 ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  PT-BR revisado
                </>
              ) : (
                <>
                  <SpellCheck2 className="h-3.5 w-3.5" />
                  {activeProofreadCount}{" "}
                  {activeProofreadCount === 1 ? "ajuste PT-BR" : "ajustes PT-BR"}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSpellCheckEnabled((v) => !v)}
              className={cn(
                "rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition",
                spellCheckEnabled
                  ? "border-blue-200 bg-blue-50/70 text-blue-700 hover:bg-blue-100"
                  : "border-zinc-200 bg-zinc-50 text-zinc-500 hover:bg-zinc-100"
              )}
              title="Ligar ou desligar o sublinhado vermelho de ortografia na folha"
            >
              Grifar erros: {spellCheckEnabled ? "ON" : "OFF"}
            </button>
          </div>
        </div>
      </div>

      {/* Painel lateral flutuante: Revisor Ortográfico PT-BR & Localizar/Substituir */}
      <EditorialAssistantDrawer
        open={assistantOpen}
        activeTab={assistantTab}
        onChangeTab={setAssistantTab}
        onClose={() => setAssistantOpen(false)}
        issues={proofreadIssues}
        ignoredIssueIds={ignoredIssueIds}
        spellCheckEnabled={spellCheckEnabled}
        onToggleSpellCheck={() => setSpellCheckEnabled((v) => !v)}
        resolvePageNumber={resolvePageNumber}
        onLocateBlock={locateBlockOnA4}
        onFixIssue={handleFixProofreadIssue}
        onFixAllIssues={handleFixAllProofreadIssues}
        onIgnoreIssue={(id) =>
          setIgnoredIssueIds((prev) => {
            const next = new Set(prev);
            next.add(id);
            return next;
          })
        }
        onDeleteEmptyBlock={(blockId) => {
          removeBlock(blockId);
          flashStatus("Bloco vazio removido.");
        }}
        findQuery={findQuery}
        replaceValue={replaceValue}
        matchCase={matchCase}
        onChangeFindQuery={setFindQuery}
        onChangeReplaceValue={setReplaceValue}
        onToggleMatchCase={() => setMatchCase((v) => !v)}
        searchMatches={searchMatches}
        onReplaceInBlock={handleReplaceInBlock}
        onReplaceAll={handleReplaceAll}
      />

      {/* Modal de Calhau Dinâmico (Imagem ou Cor Institucional) */}
      <CalhauBuilderModal
        open={calhauModalOpen}
        crestDataUrl={doc.metadata.crestDataUrl}
        cursorAnchorText={
          calhauTargetAfterBlockId
            ? "Abaixo do PDF/bloco selecionado"
            : lastLiveA4CursorSnapRef.current?.anchorText ?? null
        }
        defaultCoverColor={doc.settings.coverColor}
        suggestedHeightMm={calhauSuggestedHeightMm}
        onInsert={handleInsertBuiltCalhau}
        onClose={() => {
          setCalhauModalOpen(false);
          setCalhauTargetAfterBlockId(null);
          setCalhauSuggestedHeightMm(null);
        }}
      />

      {/* Modal de Confirmação: Onde deseja inserir Word, PDF / AI ou Calhau? */}
      {pendingInsertDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs print:hidden">
          <div className="animate-scale-in w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/90 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-zinc-900">
                  Onde deseja inserir{" "}
                  {pendingInsertDialog.kind === "word"
                    ? "o Word (.docx)"
                    : pendingInsertDialog.kind === "pdf"
                      ? "o PDF / AI"
                      : "o Calhau"}
                  ?
                </h3>
                <p className="mt-0.5 max-w-[340px] truncate text-[11px] text-zinc-500">
                  {pendingInsertDialog.files.length === 1
                    ? pendingInsertDialog.files[0].name
                    : `${pendingInsertDialog.files.length} arquivos selecionados`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingInsertDialog(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 p-4">
              <button
                type="button"
                onClick={() => void confirmPendingInsert("cursor")}
                className="tactile-press flex w-full items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-3 text-left transition hover:border-blue-400 hover:bg-blue-50"
              >
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <Check className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-blue-950">
                    No ponto onde cliquei
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-blue-800/80">
                    {lastLiveA4CursorSnapRef.current?.anchorText
                      ? `Logo após: "${lastLiveA4CursorSnapRef.current.anchorText}"`
                      : "Insere exatamente onde o cursor está posicionado na folha"}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => void confirmPendingInsert("append")}
                className="tactile-press flex w-full items-start gap-3 rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-left transition hover:border-zinc-300 hover:bg-zinc-50"
              >
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-700">
                  <ArrowDown className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-zinc-900">
                    No final da edição
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-500">
                    Adiciona após o último conteúdo sem mexer no restante
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => void confirmPendingInsert("replace")}
                className="tactile-press flex w-full items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/50 px-3.5 py-3 text-left transition hover:border-rose-300 hover:bg-rose-50"
              >
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-700">
                  <RotateCcw className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-rose-900">
                    Substituir toda a edição
                  </div>
                  <div className="mt-0.5 text-[11px] text-rose-700/80">
                    Remove os blocos atuais e carrega somente este arquivo
                  </div>
                </div>
              </button>
            </div>

            <div className="flex justify-end border-t border-zinc-100 bg-zinc-50/60 px-4 py-2.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPendingInsertDialog(null)}
                className="h-8 rounded-lg text-xs text-zinc-600"
              >
                Cancelar
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Mini-barra flutuante ao selecionar texto direto na folha A4 */}
      <FloatingSelectionToolbar
        disabled={superEditorOpen || preflightOpen}
        onExec={execOnA4}
        onAdjustFontSize={adjustSelectionFontSize}
        onApplyCase={applyTextCaseToSelection}
        onTogglePreamble={toggleA4Preamble}
      />

      {/* Checklist de Conferência Final (Preflight) + Publicar no Portal em 1 clique */}
      <PreflightChecklistModal
        open={preflightOpen}
        doc={doc}
        projectName={projectName}
        totalPages={totalPagesCount}
        activeProofreadCount={activeProofreadCount}
        emptyBlocksCount={preflightStats.emptyBlocksCount}
        estimatedSizeMb={preflightStats.estimatedSizeMb}
        embeddedPdfCount={preflightStats.embeddedPdfCount}
        optimizingPdfs={optimizingPdfs}
        publishingPortal={publishingPortal}
        onClose={() => setPreflightOpen(false)}
        onOpenRevisor={() => {
          setAssistantTab("revisor");
          setAssistantOpen(true);
        }}
        onCleanEmptyBlocks={handleCleanEmptyBlocks}
        onOptimizePdfs={() => void handleOptimizeEmbeddedPdfs()}
        onExportPdf={handlePrintPdf}
        onPublishPortal={() => void handlePublishToPortal()}
      />

      {/* Modal Super Editor Completo de Bloco */}
      <SuperBlockEditorModal
        open={superEditorOpen && selectedBlock?.type === "act-content"}
        block={selectedBlock?.type === "act-content" ? selectedBlock : null}
        initialFocusSnippet={
          selectedBlock && activeClickedSnippet?.blockId === selectedBlock.id
            ? activeClickedSnippet.text
            : null
        }
        fontFamily={doc.settings.fontFamily}
        fontSizePt={doc.settings.fontSizePt}
        lineHeight={doc.settings.lineHeight}
        paragraphSpacingPx={doc.settings.paragraphSpacingPx}
        ementaIndentPercent={doc.settings.ementaIndentPercent ?? 35}
        onSave={(patch) => {
          if (!selectedBlock) return;
          updateBlock(selectedBlock.id, patch);
          flashStatus("Alterações do Super Editor aplicadas ao bloco!");
        }}
        onClose={() => setSuperEditorOpen(false)}
      />
    </div>
  );
}
