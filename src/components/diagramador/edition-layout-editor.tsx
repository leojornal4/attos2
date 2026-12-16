"use client";

import { useEffect, useRef, useState } from "react";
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
  ChevronDown,
  Clock,
  Columns2,
  Columns3,
  Combine,
  FileDown,
  FilePlus2,
  FileText,
  FileUp,
  FolderOpen,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Keyboard,
  Layers,
  List,
  ListOrdered,
  Loader2,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Pilcrow,
  Plus,
  RectangleVertical,
  Redo2,
  RotateCcw,
  Save,
  Scissors,
  SeparatorHorizontal,
  Sparkles,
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
import { A4Preview } from "@/components/diagramador/a4-preview";
import {
  applySmartAutoFormat,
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
  onChange,
}: {
  html: string;
  ementaIndentPercent: number;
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

  const [activeTab, setActiveTab] = useState<EditorTab>("estilo");
  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(false);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>("blk-act-1");
  const [totalPagesCount, setTotalPagesCount] = useState<number>(3);
  const [zoom, setZoom] = useState<number>(0.72);
  const [pageViewMode, setPageViewMode] = useState<"single" | "spread">("single");
  const [importing, setImporting] = useState<"word" | "pdf" | "embed-pdf" | null>(null);
  const [importProgress, setImportProgress] = useState<ImportProgressState | null>(null);
  const [importMode, setImportMode] = useState<"replace" | "cursor" | "append">("replace");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showExpedienteFields, setShowExpedienteFields] = useState(false);

  const wordInputRef = useRef<HTMLInputElement | null>(null);
  const insertWordAtCursorRef = useRef<boolean>(false);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const embedPdfInputRef = useRef<HTMLInputElement | null>(null);
  const calhauInputRef = useRef<HTMLInputElement | null>(null);
  const crestInputRef = useRef<HTMLInputElement | null>(null);
  const savedA4RangeRef = useRef<Range | null>(null);
  const savedA4ContainerRef = useRef<HTMLElement | null>(null);
  const lastLiveA4RangeRef = useRef<Range | null>(null);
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
        lastLiveA4RangeRef.current = sel.getRangeAt(0).cloneRange();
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
              blocks: splitLongActBlocks(loaded.doc.blocks),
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

        if (savedCrest && !cancelled) {
          setDoc((prev) => ({
            ...prev,
            metadata: { ...prev.metadata, crestDataUrl: savedCrest },
          }));
        }
      } catch {
        // fallback silencioso
      } finally {
        if (!cancelled) setStorageReady(true);
      }
    }

    void bootstrapStorage();
    return () => {
      cancelled = true;
    };
  }, []);

  async function persistCurrentProject(silent = true) {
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
      await saveDiagramadorProject(record);
      setLastActiveProjectId(projectId);
      setLastSavedTime(formatTimeHHMM(nowIso));
      setSaveState("saved");
      await refreshProjectsList();
      if (!silent) {
        flashStatus(`Projeto "${record.name}" salvo com segurança.`);
      }
    } catch {
      setSaveState("error");
      if (!silent) {
        flashStatus("Não foi possível salvar no armazenamento local do navegador.");
      }
    }
  }

  // Auto-save contínuo em IndexedDB (suporta PDFs grandes, queda de luz e logout)
  useEffect(() => {
    if (!storageReady) return;
    const timer = window.setTimeout(() => {
      void persistCurrentProject(true);
    }, 850);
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
    await persistCurrentProject(true);
    const loaded = await getDiagramadorProject(id);
    if (!loaded) return;
    setProjectId(loaded.id);
    setProjectName(loaded.name);
    setProjectCreatedAt(loaded.createdAt);
    rawSetDoc({
      ...loaded.doc,
      blocks: splitLongActBlocks(loaded.doc.blocks),
    });
    resetHistory();
    setSelectedBlockId(loaded.doc.blocks[0]?.id ?? null);
    setLastActiveProjectId(loaded.id);
    setLastSavedTime(formatTimeHHMM(loaded.updatedAt));
    setSaveState("saved");
    setProjectModalOpen(null);
    flashStatus(`Projeto "${loaded.name}" aberto.`);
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

  function triggerInsertWordAtCursor() {
    insertWordAtCursorRef.current = true;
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
    wordInputRef.current?.click();
  }

  async function handleImportWord(files: FileList | null) {
    if (!files || files.length === 0) return;
    const fileList = Array.from(files);
    const startedAt = Date.now();
    const shouldInsertAtCursor = insertWordAtCursorRef.current || importMode === "cursor";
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
        const container = savedA4ContainerRef.current;
        const range = savedA4RangeRef.current;

        // Se clicou no meio de um bloco de texto, divide no parágrafo clicado e insere as novas matérias ali
        if (container && range && document.body.contains(container)) {
          const blockId = container.getAttribute("data-diagramador-block-id");
          if (blockId) {
            let anchorNode: Node | null = range.endContainer;
            while (anchorNode && anchorNode.parentNode !== container) {
              anchorNode = anchorNode.parentNode;
            }
            const childNodes = Array.from(container.childNodes);
            const splitIndex = anchorNode ? childNodes.indexOf(anchorNode as ChildNode) : -1;

            const serializeNodes = (nodes: ChildNode[]): string => {
              const tmp = document.createElement("div");
              nodes.forEach((n) => tmp.appendChild(n.cloneNode(true)));
              return tmp.innerHTML.trim();
            };

            const beforeHtml =
              splitIndex >= 0
                ? serializeNodes(childNodes.slice(0, splitIndex + 1))
                : container.innerHTML.trim();
            const afterHtml =
              splitIndex >= 0 ? serializeNodes(childNodes.slice(splitIndex + 1)) : "";

            setDoc((prev) => {
              const idx = prev.blocks.findIndex((b) => b.id === blockId);
              if (idx < 0) return { ...prev, blocks: [...prev.blocks, ...allBlocks] };
              const current = prev.blocks[idx];
              const replacement: DiagramadorBlock[] = [];
              if (beforeHtml) replacement.push({ ...current, html: beforeHtml });
              replacement.push(...allBlocks);
              if (afterHtml) {
                replacement.push(
                  ...splitLongActBlocks([
                    {
                      id: `blk-after-word-${Date.now()}`,
                      type: "act-content",
                      html: afterHtml,
                    },
                  ])
                );
              }
              const next = [...prev.blocks];
              next.splice(idx, 1, ...replacement);
              return { ...prev, blocks: next };
            });

            setSelectedBlockId(allBlocks[0]?.id ?? null);
            flashStatus(
              `${fileSummary} inserido no ponto clicado (${allBlocks.length} bloco(s)).`
            );
            return;
          }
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
        blocks: importMode === "append" ? [...prev.blocks, ...allBlocks] : allBlocks,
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
        `PDF "${file.name}" importado (${res.blocks.length} blocos extraídos${
          res.metadataPatch?.editionNumber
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

  async function handleEmbedPdfPages(files: FileList | null) {
    if (!files || files.length === 0) return;
    const fileList = Array.from(files);
    const startedAt = Date.now();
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
        const file = fileList[i];
        const rendered = await renderPdfPagesAsImages(file, 2.0, (currPage, docPages) => {
          const fileFraction = (i + currPage / Math.max(1, docPages)) / fileList.length;
          setImportProgress({
            title: `Renderizando arquivo ${i + 1} de ${fileList.length}`,
            detail: `${file.name} · página ${currPage} de ${docPages}`,
            percent: Math.min(98, Math.round(fileFraction * 100)),
            etaLabel: formatEtaRemaining(Date.now() - startedAt, fileFraction),
          });
        });
        if (rendered.pageImages.length > 0) {
          renderedDocs.push(rendered);
          totalPages += rendered.pageImages.length;
        }
      }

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

      // Se clicou no meio de um bloco de texto, divide o bloco exatamente onde o cursor estava e insere as páginas de PDF ali
      if (!embedAsNewBlockRef.current && container && range && document.body.contains(container)) {
        const blockId = container.getAttribute("data-diagramador-block-id");
        if (blockId) {
          let anchorNode: Node | null = range.endContainer;
          while (anchorNode && anchorNode.parentNode !== container) {
            anchorNode = anchorNode.parentNode;
          }

          const childNodes = Array.from(container.childNodes);
          const splitIndex = anchorNode ? childNodes.indexOf(anchorNode as ChildNode) : -1;

          const serializeNodes = (nodes: ChildNode[]): string => {
            const tmp = document.createElement("div");
            nodes.forEach((n) => tmp.appendChild(n.cloneNode(true)));
            return tmp.innerHTML.trim();
          };

          const beforeHtml =
            splitIndex >= 0 ? serializeNodes(childNodes.slice(0, splitIndex + 1)) : container.innerHTML.trim();
          const afterHtml =
            splitIndex >= 0 ? serializeNodes(childNodes.slice(splitIndex + 1)) : "";

          setDoc((prev) => {
            const idx = prev.blocks.findIndex((b) => b.id === blockId);
            if (idx < 0) return { ...prev, blocks: [...prev.blocks, ...pdfPageBlocks] };
            const current = prev.blocks[idx];
            const replacement: DiagramadorBlock[] = [];
            if (beforeHtml) {
              replacement.push({ ...current, html: beforeHtml });
            }
            replacement.push(...pdfPageBlocks);
            if (afterHtml) {
              replacement.push(
                ...splitLongActBlocks([
                  {
                    id: `blk-after-${Date.now()}`,
                    type: "act-content",
                    html: afterHtml,
                  },
                ])
              );
            }
            const next = [...prev.blocks];
            next.splice(idx, 1, ...replacement);
            return { ...prev, blocks: next };
          });

          setSelectedBlockId(pdfPageBlocks[0]?.id ?? null);
          flashStatus(
            `${summaryLabel} inserido(s) e paginado(s) automaticamente em A4 (2 por coluna).`
          );
          return;
        }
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

  function handleCalhauUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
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

  function handleSmartFormat() {
    setDoc((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        fontFamily: "Calibri",
        fontSizePt:
          prev.settings.columns === 3 ? 8.5 : prev.settings.columns === 1 ? 10.5 : 9.5,
        lineHeight: 1.25,
        paragraphSpacingPx: 6,
        textAlign: "justify",
      },
      blocks: applySmartAutoFormat(prev.blocks),
    }));
    flashStatus(
      "Ajuste Inteligente aplicado: Calibri, alinhamento justificado, caixas de secretaria e títulos em negrito."
    );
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
        if (foundIdx >= 0 && foundIdx < domChildren.length - 1) {
          splitAfterIndex = foundIdx;
        } else if (foundIdx === domChildren.length - 1 && foundIdx > 0) {
          splitAfterIndex = foundIdx - 1;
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
    const blockId = container.getAttribute("data-diagramador-block-id");
    if (!blockId) return;
    updateBlock(blockId, { html: container.innerHTML });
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
    }

    document.execCommand(command, false);
    syncActiveA4Container(container);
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
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();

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
  }, [doc, projectId, projectName, selectedBlockId]);

  const selectedBlock = doc.blocks.find((b) => b.id === selectedBlockId) ?? null;

  return (
    <div className="space-y-4 print:space-y-0">
      {/* Inputs ocultos de arquivo */}
      <input
        ref={wordInputRef}
        type="file"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        multiple
        className="hidden"
        onChange={(e) => void handleImportWord(e.target.files)}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => void handleImportPdf(e.target.files)}
      />
      <input
        ref={embedPdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={(e) => void handleEmbedPdfPages(e.target.files)}
      />
      <input
        ref={calhauInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => handleCalhauUpload(e.target.files)}
      />
      <input
        ref={crestInputRef}
        type="file"
        accept="image/png,image/jpeg,image/svg+xml,image/webp"
        className="hidden"
        onChange={(e) => handleCrestUpload(e.target.files)}
      />

      {/* Barra superior tátil com Gerenciador de Projetos + Auto-Save (oculta na impressão) */}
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
              variant="ghost"
              size="sm"
              onClick={() => setProjectModalOpen("shortcuts")}
              className="tactile-press h-8 rounded-xl text-xs text-zinc-600 hover:text-zinc-900"
              title="Consultar todos os atalhos de teclado"
            >
              <Keyboard className="h-3.5 w-3.5" />
              Atalhos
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
              onClick={() => wordInputRef.current?.click()}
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
              Importar PDF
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
              size="sm"
              onClick={handlePrintPdf}
              className="tactile-press rounded-xl"
            >
              <FileDown className="h-3.5 w-3.5" />
              Exportar PDF (A4)
            </Button>
          </div>
        </div>
      </Card>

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
                  ["Ctrl + J", "Justificar parágrafo"],
                  ["Ctrl + E", "Centralizar parágrafo"],
                  ["Ctrl + Shift + L / R", "Alinhar à esquerda / direita"],
                  ["Ctrl + Shift + P", "Aplicar/remover Preâmbulo (Ementa)"],
                  ["Ctrl + ]  /  Ctrl + [", "Aumentar / diminuir recuo"],
                  ["Ctrl + Shift + > / <", "Aumentar / diminuir fonte da seleção"],
                  ["Ctrl + Enter", "Quebra de página (Nova Pág.)"],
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
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Editando Bloco
                    </span>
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
                      {doc.settings.expedienteTitleSizePt ?? 34} pt
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={56}
                    step={1}
                    value={doc.settings.expedienteTitleSizePt ?? 34}
                    onChange={(e) =>
                      updateSettings({ expedienteTitleSizePt: Number(e.target.value) })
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
        <div className="relative flex min-h-[75vh] flex-col rounded-2xl border border-zinc-200/80 bg-zinc-100/80 p-4 sm:p-5 print:block print:border-0 print:bg-white print:p-0">
          {/* Barra de Ferramentas estilo Word organizada por categorias + Zoom */}
          <div className="sticky top-16 z-20 mb-4 rounded-2xl border border-zinc-200/90 bg-white/95 px-3 py-2 shadow-sm backdrop-blur-md print:hidden">
            <div className="flex flex-wrap items-stretch justify-between gap-y-2">
              <div className="flex flex-wrap items-stretch gap-y-2">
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
                  <span className="mt-1 text-center text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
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
                      className="h-7 rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 text-[11px] font-medium text-zinc-700 outline-none hover:bg-white"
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
                  </div>
                  <span className="mt-1 text-center text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                    Fonte
                  </span>
                </div>

                {/* GRUPO 3: PARÁGRAFO & ESPAÇAMENTO */}
                <div className="flex flex-col justify-between border-r border-zinc-200/80 px-2.5">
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
                      className="h-7 rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 text-[11px] font-medium text-zinc-700 outline-none hover:bg-white"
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
                      className="h-7 rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 text-[11px] font-medium text-zinc-700 outline-none hover:bg-white"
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
                  <span className="mt-1 text-center text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                    Parágrafo &amp; Espaçamento
                  </span>
                </div>

                {/* GRUPO 4: QUADROS & PÁGINA */}
                <div className="flex flex-col justify-between border-r border-zinc-200/80 px-2.5">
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
                      className="h-7 rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 text-[11px] font-medium text-zinc-700 outline-none hover:bg-white"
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
                  <span className="mt-1 text-center text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                    Quadro &amp; Página
                  </span>
                </div>

                {/* GRUPO 5: INSERIR NO PONTO CLICADO */}
                <div className="flex flex-col justify-between px-2.5">
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      disabled={importing !== null}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={triggerInsertWordAtCursor}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/90 px-2 py-1 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50"
                      title="Inserir documentos Word (.docx) no ponto clicado"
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
                      title="Inserir um ou vários PDFs no ponto clicado"
                    >
                      {importing === "embed-pdf" ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <FileUp className="h-3 w-3" />
                      )}
                      PDFs
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => calhauInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-semibold text-zinc-700 transition hover:bg-zinc-100"
                      title="Inserir imagem de Calhau"
                    >
                      <ImagePlus className="h-3 w-3 text-blue-600" />
                      Calhau
                    </button>
                  </div>
                  <span className="mt-1 text-center text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                    Inserir
                  </span>
                </div>
              </div>

              {/* GRUPO 6: PÁGINAS, 1/2 PÁGS & ZOOM (à direita) */}
              <div className="flex flex-col justify-between pl-2">
                <div className="flex items-center gap-1.5">
                  <Badge variant="secondary" className="hidden sm:inline-flex">
                    {totalPagesCount} {totalPagesCount === 1 ? "pág." : "págs."}
                  </Badge>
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
                      onClick={() => setZoom((z) => Math.min(1.1, Number((z + 0.1).toFixed(2))))}
                      className="rounded-lg p-1 text-zinc-600 hover:bg-white"
                      title="Aumentar zoom"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <span className="mt-1 text-center text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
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
                  </div>
                </div>
                <Progress value={importProgress.percent} className="mt-1.5 h-1.5" />
              </div>
            )}
          </div>

          <div className="overflow-x-auto print:overflow-visible">
            <A4Preview
              doc={doc}
              zoom={zoom}
              viewMode={pageViewMode}
              selectedBlockId={selectedBlockId}
              onSelectBlock={(id) => setSelectedBlockId(id)}
              onUpdateBlock={updateBlock}
              onDeleteBlock={(id) => {
                removeBlock(id);
                flashStatus("Página de PDF removida da edição.");
              }}
              onUpdateMetadata={updateMetadata}
              onUpdateExpediente={updateExpediente}
              onPageCountChange={setTotalPagesCount}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
