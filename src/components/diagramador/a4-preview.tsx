"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Combine, GripVertical, Maximize2, Minimize2, Minus, Plus, Scissors, Trash2 } from "lucide-react";
import type {
  DiagramadorBlock,
  DiagramadorDocument,
  DiagramadorMetadata,
  ExpedienteData,
} from "@/types/diagramador";

export interface BlockPageSliceInfo {
  page: number;
  text: string;
}

interface A4PreviewProps {
  doc: DiagramadorDocument;
  zoom: number;
  viewMode?: "single" | "spread";
  spellCheckEnabled?: boolean;
  highlightedBlockId?: string | null;
  selectedBlockId: string | null;
  onSelectBlock: (id: string) => void;
  onUpdateBlock: (id: string, patch: Partial<DiagramadorBlock>) => void;
  onDeleteBlock: (id: string) => void;
  onMergeBlockWithNext?: (id: string) => void;
  onOpenSuperEditor?: (id: string) => void;
  onInsertCalhauAfter?: (id: string, suggestedHeightMm?: number) => void;
  mergeableBlockIds?: Set<string>;
  onReorderBlock?: (
    sourceId: string,
    targetId: string,
    position: "before" | "after"
  ) => void;
  onUpdateMetadata: (patch: Partial<DiagramadorMetadata>) => void;
  onUpdateExpediente: (patch: Partial<ExpedienteData>) => void;
  onPageCountChange?: (totalPages: number) => void;
  onBlockPagesChange?: (map: Record<string, BlockPageSliceInfo[]>) => void;
}

function splitTableAtRowIndex(
  doc: Document,
  table: HTMLTableElement,
  splitIndex: number
): boolean {
  const allRows = Array.from(table.rows);
  if (splitIndex <= 0 || splitIndex >= allRows.length) return false;

  const bottomTable = doc.createElement("table");
  Array.from(table.attributes).forEach((attr) =>
    bottomTable.setAttribute(attr.name, attr.value)
  );
  const colgroup = table.querySelector(":scope > colgroup");
  if (colgroup) {
    bottomTable.appendChild(colgroup.cloneNode(true));
  }

  const bottomBody = doc.createElement("tbody");
  for (let i = splitIndex; i < allRows.length; i++) {
    bottomBody.appendChild(allRows[i]);
  }
  bottomTable.appendChild(bottomBody);

  const spacer = doc.createElement("p");
  spacer.innerHTML = "<br>";
  table.after(spacer, bottomTable);
  return true;
}

function isEmptyTableSpacerEl(el: Element): boolean {
  if (el.tagName === "BR") return true;
  if (el.tagName === "P" || el.tagName === "DIV") {
    if (el.querySelector("table, img")) return false;
    const txt = (el.textContent ?? "").replace(/\u00a0/g, "").trim();
    return txt.length === 0;
  }
  return false;
}

function findAdjacentMergeableTable(
  table: Element,
  direction: "next" | "prev"
): { target: HTMLTableElement; spacers: Element[] } | null {
  const spacers: Element[] = [];
  let cur: Element | null =
    direction === "next" ? table.nextElementSibling : table.previousElementSibling;
  while (cur) {
    if (cur.tagName === "TABLE") {
      if (cur.classList.contains("gazette-header-box")) return null;
      return { target: cur as HTMLTableElement, spacers };
    }
    if (isEmptyTableSpacerEl(cur)) {
      spacers.push(cur);
      cur = direction === "next" ? cur.nextElementSibling : cur.previousElementSibling;
      continue;
    }
    return null;
  }
  return null;
}

function mergeAdjacentTables(
  topTable: HTMLTableElement,
  bottomTable: HTMLTableElement,
  spacers: Element[]
) {
  const topRows = Array.from(topTable.rows);
  const bottomRows = Array.from(bottomTable.rows);
  if (bottomRows.length === 0) {
    spacers.forEach((el) => el.remove());
    bottomTable.remove();
    return;
  }

  // Detecta cabeçalho repetido na 1ª linha da tabela de baixo e descarta para não duplicar
  let startIdx = 0;
  if (topRows.length > 0 && bottomRows.length > 1) {
    const topHeaderCells = Array.from(topRows[0].cells).map((c) =>
      (c.textContent ?? "").replace(/\s+/g, " ").trim().toLowerCase()
    );
    const bottomFirstCells = Array.from(bottomRows[0].cells).map((c) =>
      (c.textContent ?? "").replace(/\s+/g, " ").trim().toLowerCase()
    );
    if (
      topHeaderCells.length > 0 &&
      topHeaderCells.length === bottomFirstCells.length &&
      topHeaderCells.some((t) => t.length > 0) &&
      topHeaderCells.every((t, i) => t === bottomFirstCells[i])
    ) {
      startIdx = 1;
    }
  }

  let targetBody = topTable.tBodies[topTable.tBodies.length - 1] ?? null;
  if (!targetBody) {
    targetBody = topTable.ownerDocument.createElement("tbody");
    topTable.appendChild(targetBody);
  }

  for (let i = startIdx; i < bottomRows.length; i++) {
    targetBody.appendChild(bottomRows[i]);
  }
  spacers.forEach((el) => el.remove());
  bottomTable.remove();
}

function blockStartsWithDataTable(html: string): boolean {
  if (typeof window === "undefined" || !html.includes("<table")) return false;
  const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = parsed.body.firstElementChild;
  if (!root) return false;
  for (const child of Array.from(root.children)) {
    if (isEmptyTableSpacerEl(child)) continue;
    return child.tagName === "TABLE" && !child.classList.contains("gazette-header-box");
  }
  return false;
}

function blockEndsWithDataTable(html: string): boolean {
  if (typeof window === "undefined" || !html.includes("<table")) return false;
  const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = parsed.body.firstElementChild;
  if (!root) return false;
  const children = Array.from(root.children);
  for (let i = children.length - 1; i >= 0; i--) {
    if (isEmptyTableSpacerEl(children[i])) continue;
    return (
      children[i].tagName === "TABLE" &&
      !children[i].classList.contains("gazette-header-box")
    );
  }
  return false;
}

function mergeTablesAcrossBlockHtmls(
  topHtml: string,
  bottomHtml: string
): { nextTopHtml: string; nextBottomHtml: string | null } | null {
  if (typeof window === "undefined") return null;
  const parser = new DOMParser();
  const topDoc = parser.parseFromString(`<div>${topHtml}</div>`, "text/html");
  const bottomDoc = parser.parseFromString(`<div>${bottomHtml}</div>`, "text/html");
  const topRoot = topDoc.body.firstElementChild;
  const bottomRoot = bottomDoc.body.firstElementChild;
  if (!topRoot || !bottomRoot) return null;

  const topChildren = Array.from(topRoot.children);
  let topTable: HTMLTableElement | null = null;
  const topTrailingSpacers: Element[] = [];
  for (let i = topChildren.length - 1; i >= 0; i--) {
    if (isEmptyTableSpacerEl(topChildren[i])) {
      topTrailingSpacers.push(topChildren[i]);
      continue;
    }
    if (
      topChildren[i].tagName === "TABLE" &&
      !topChildren[i].classList.contains("gazette-header-box")
    ) {
      topTable = topChildren[i] as HTMLTableElement;
    }
    break;
  }

  const bottomChildren = Array.from(bottomRoot.children);
  let bottomTable: HTMLTableElement | null = null;
  const bottomLeadingSpacers: Element[] = [];
  for (let i = 0; i < bottomChildren.length; i++) {
    if (isEmptyTableSpacerEl(bottomChildren[i])) {
      bottomLeadingSpacers.push(bottomChildren[i]);
      continue;
    }
    if (
      bottomChildren[i].tagName === "TABLE" &&
      !bottomChildren[i].classList.contains("gazette-header-box")
    ) {
      bottomTable = bottomChildren[i] as HTMLTableElement;
    }
    break;
  }

  if (!topTable || !bottomTable) return null;

  const importedBottom = topDoc.importNode(bottomTable, true) as HTMLTableElement;
  mergeAdjacentTables(topTable, importedBottom, topTrailingSpacers);
  bottomLeadingSpacers.forEach((el) => el.remove());
  bottomTable.remove();

  const remainingPlain = (bottomRoot.textContent ?? "").replace(/\u00a0/g, "").trim();
  const remainingHasMedia = Boolean(bottomRoot.querySelector("table, img"));
  return {
    nextTopHtml: topRoot.innerHTML,
    nextBottomHtml: remainingPlain.length > 0 || remainingHasMedia ? bottomRoot.innerHTML : null,
  };
}

function EditableActBlock({
  block,
  fullBlockHtml,
  sliceStart,
  sliceEnd,
  sliceKind,
  sliceParentChildIndex,
  isSelected,
  isHighlighted,
  isDragging,
  dropPosition,
  canMergeWithNext,
  adjacentNextBlockStartsWithTable,
  adjacentPrevBlockEndsWithTable,
  spellCheckEnabled,
  defaultLineHeight,
  defaultParaGapPx,
  zoom,
  onSelect,
  onChangeHtml,
  onUpdateFullBlockHtml,
  onMergeTableWithNextBlock,
  onMergeTableWithPrevBlock,
  onResizeImage,
  onStretchTextBlock,
  onToggleSpanAll,
  onDelete,
  onMergeWithNext,
  onOpenSuperEditor,
  onInsertCalhauAfter,
  onDragStartBlock,
  onDragOverBlock,
  onDropOnBlock,
  onDragEndBlock,
}: {
  block: DiagramadorBlock;
  fullBlockHtml?: string;
  sliceStart?: number;
  sliceEnd?: number;
  sliceKind?: "children" | "list" | "table" | "para-head" | "para-tail";
  sliceParentChildIndex?: number;
  isSelected: boolean;
  isHighlighted?: boolean;
  isDragging?: boolean;
  dropPosition?: "before" | "after" | null;
  canMergeWithNext?: boolean;
  adjacentNextBlockStartsWithTable?: boolean;
  adjacentPrevBlockEndsWithTable?: boolean;
  spellCheckEnabled: boolean;
  defaultLineHeight: number;
  defaultParaGapPx: number;
  zoom: number;
  onSelect: () => void;
  onChangeHtml: (nextHtml: string) => void;
  onUpdateFullBlockHtml?: (nextFullHtml: string) => void;
  onMergeTableWithNextBlock?: () => void;
  onMergeTableWithPrevBlock?: () => void;
  onResizeImage: (widthPercent: number) => void;
  onStretchTextBlock: (patch: {
    customLineHeight?: number;
    customParaGapPx?: number;
  }) => void;
  onToggleSpanAll: () => void;
  onDelete: () => void;
  onMergeWithNext?: () => void;
  onOpenSuperEditor?: () => void;
  onInsertCalhauAfter?: (suggestedHeightMm?: number) => void;
  onDragStartBlock?: (e: React.DragEvent) => void;
  onDragOverBlock?: (e: React.DragEvent) => void;
  onDropOnBlock?: (e: React.DragEvent) => void;
  onDragEndBlock?: () => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef<boolean>(false);
  const lastHtmlRef = useRef<string>(block.html);
  const isPurePdfHtml = (html: string): boolean => {
    if (!html.includes("gazette-pdf-embed")) return false;
    if (/<(table|ul|ol|h[1-6])\b/i.test(html)) return false;
    if (typeof window !== "undefined") {
      const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
      const root = parsed.body.firstElementChild;
      if (!root) return false;
      const children = Array.from(root.children);
      if (children.length === 0) return false;
      const allPureMedia = children.every((el) => {
        if (el.classList.contains("gazette-pdf-embed")) {
          // Se por acaso houver parágrafos de matéria dentro de uma div de PDF, NÃO bloqueia edição!
          if (el.querySelector("p, table, ul, ol")) return false;
          return true;
        }
        return isEmptyTableSpacerEl(el);
      });
      return allPureMedia && children.some((el) => el.classList.contains("gazette-pdf-embed"));
    }
    return false;
  };
  const isPdfBlock = isPurePdfHtml(block.html);
  const isSliceOfLargerBlock =
    sliceStart !== undefined || sliceEnd !== undefined || sliceParentChildIndex !== undefined;
  const isCalhau =
    isPdfBlock &&
    (block.html.includes('data-pdf-name="Calhau') ||
      block.html.includes("gazette-calhau-box"));
  const widthPct = block.imageWidthPercent ?? 100;
  const [draggingWidth, setDraggingWidth] = useState<number | null>(null);
  const [draggingCalhauMm, setDraggingCalhauMm] = useState<number | null>(null);

  // Autopreenchimento imediato até o final da coluna quando o Calhau é inserido com essa opção ativa
  useEffect(() => {
    if (!isCalhau || !block.html.includes('data-calhau-autofill="true"')) return;
    const timer = window.setTimeout(() => {
      const root = ref.current;
      if (!root) return;
      const calhauEl = root.querySelector(".gazette-calhau-box") as HTMLElement | null;
      const contentEl = root.closest(".gazette-content") as HTMLElement | null;
      if (!calhauEl || !contentEl) return;
      const cRect = contentEl.getBoundingClientRect();
      const bRect = calhauEl.getBoundingClientRect();
      const remainingPx = cRect.bottom - bRect.top;
      const pxPerMm = Math.max(0.25, zoom) * (96 / 25.4);
      const targetMm = Math.max(14, Math.min(255, Math.floor(remainingPx / pxPerMm - 2)));
      calhauEl.removeAttribute("data-calhau-autofill");
      calhauEl.style.width = "100%";
      calhauEl.style.height = `${targetMm}mm`;
      const updated = root.innerHTML;
      lastHtmlRef.current = updated;
      onChangeHtml(updated);
    }, 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCalhau, block.html]);
  const [stretchingText, setStretchingText] = useState<{
    mode: "pull-back" | "push-next";
    pushedCount: number;
  } | null>(null);
  const [tableBarPos, setTableBarPos] = useState<{
    top: number;
    left: number;
    canMergeDown: boolean;
    canMergeUp: boolean;
    canSplitUp: boolean;
    canSplitDown: boolean;
  } | null>(null);
  const activeTableCellRef = useRef<HTMLTableCellElement | null>(null);
  const activeInlineMediaRef = useRef<HTMLElement | null>(null);
  const [inlineMediaBarPos, setInlineMediaBarPos] = useState<{
    top: number;
    left: number;
  } | null>(null);

  const clearInlineMediaSelection = () => {
    if (activeInlineMediaRef.current) {
      activeInlineMediaRef.current.style.outline = "";
      activeInlineMediaRef.current.style.outlineOffset = "";
      activeInlineMediaRef.current = null;
    }
    setInlineMediaBarPos(null);
  };

  const removeActiveInlineMedia = () => {
    const mediaEl = activeInlineMediaRef.current;
    const container = ref.current;
    if (!mediaEl || !container || !container.contains(mediaEl)) return;
    mediaEl.remove();
    activeInlineMediaRef.current = null;
    setInlineMediaBarPos(null);
    const updated = container.innerHTML;
    lastHtmlRef.current = updated;
    onChangeHtml(updated);
  };

  // Resolve o índice real desta tabela dentro de fullBlockHtml (suporta fatias de tabela e filhos)
  const resolveTableFullChildIndex = (
    container: HTMLElement,
    table: HTMLTableElement
  ): number | null => {
    if (sliceParentChildIndex !== undefined) return sliceParentChildIndex;
    const localIdx = Array.from(container.children).indexOf(table);
    if (localIdx < 0) return null;
    if (sliceStart !== undefined && sliceKind === "children") {
      return sliceStart + localIdx;
    }
    return localIdx;
  };

  const inspectTableMergeCapability = (
    container: HTMLElement,
    table: HTMLTableElement,
    direction: "next" | "prev"
  ): "local" | "full-html" | "adjacent-block" | null => {
    if (findAdjacentMergeableTable(table, direction)) return "local";

    const fullHtml = fullBlockHtml ?? block.html;
    const fullIdx = resolveTableFullChildIndex(container, table);
    if (fullIdx !== null && fullHtml) {
      const parsed = new DOMParser().parseFromString(`<div>${fullHtml}</div>`, "text/html");
      const root = parsed.body.firstElementChild;
      const fullEl = root?.children[fullIdx] ?? null;
      if (fullEl && fullEl.tagName === "TABLE") {
        if (findAdjacentMergeableTable(fullEl, direction)) return "full-html";
        // Se for a última (ou primeira) tabela não-vazia do bloco, pode unir com o bloco vizinho
        if (direction === "next" && adjacentNextBlockStartsWithTable) {
          let cur = fullEl.nextElementSibling;
          let onlySpacersAfter = true;
          while (cur) {
            if (!isEmptyTableSpacerEl(cur)) {
              onlySpacersAfter = false;
              break;
            }
            cur = cur.nextElementSibling;
          }
          if (onlySpacersAfter) return "adjacent-block";
        }
        if (direction === "prev" && adjacentPrevBlockEndsWithTable) {
          let cur = fullEl.previousElementSibling;
          let onlySpacersBefore = true;
          while (cur) {
            if (!isEmptyTableSpacerEl(cur)) {
              onlySpacersBefore = false;
              break;
            }
            cur = cur.previousElementSibling;
          }
          if (onlySpacersBefore) return "adjacent-block";
        }
      }
    }
    return null;
  };

  const updateActiveTableCellFromSelection = () => {
    const container = ref.current;
    if (!container) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) {
      activeTableCellRef.current = null;
      setTableBarPos(null);
      return;
    }
    const anchor = sel.anchorNode;
    const el = anchor instanceof HTMLElement ? anchor : anchor?.parentElement ?? null;
    const cell = el?.closest("td, th") as HTMLTableCellElement | null;
    const table = cell?.closest("table") as HTMLTableElement | null;

    if (
      cell &&
      table &&
      container.contains(table) &&
      !table.classList.contains("gazette-header-box")
    ) {
      activeTableCellRef.current = cell;
      const boxRect = container.getBoundingClientRect();
      const cellRect = cell.getBoundingClientRect();
      const tblRect = table.getBoundingClientRect();
      const scale = Math.max(0.25, zoom);
      // Posiciona logo acima da linha clicada (visível mesmo em tabelas enormes de 100+ linhas)
      const top = Math.max(0, (cellRect.top - boxRect.top) / scale - 28);
      const left = Math.max(0, (tblRect.left - boxRect.left) / scale);
      const canMergeDown = inspectTableMergeCapability(container, table, "next") !== null;
      const canMergeUp = inspectTableMergeCapability(container, table, "prev") !== null;

      let canSplitUp = false;
      let canSplitDown = false;
      const row = cell.parentElement as HTMLTableRowElement | null;
      if (row) {
        const localRows = Array.from(table.rows);
        const localRowIdx = localRows.indexOf(row);
        if (sliceKind === "table" && (fullBlockHtml ?? block.html)) {
          const fullIdx = resolveTableFullChildIndex(container, table);
          const fullHtml = fullBlockHtml ?? block.html;
          if (fullIdx !== null && fullHtml) {
            const parsed = new DOMParser().parseFromString(`<div>${fullHtml}</div>`, "text/html");
            const fullEl = parsed.body.firstElementChild?.children[fullIdx] as HTMLTableElement | undefined;
            if (fullEl && fullEl.tagName === "TABLE") {
              const fullAllRows = Array.from(fullEl.rows);
              const hasThead = Boolean(
                table.querySelector("thead tr") || localRows[0]?.querySelector("th")
              );
              const isRepeatedThead = hasThead && localRowIdx === 0 && (sliceStart ?? 0) > 0;
              if (!isRepeatedThead && localRowIdx >= 0) {
                const bodyLocalIdx = hasThead ? localRowIdx - 1 : localRowIdx;
                const globalRowIdx =
                  hasThead && localRowIdx === 0
                    ? 0
                    : (hasThead ? 1 : 0) + (sliceStart ?? 0) + bodyLocalIdx;
                canSplitUp = globalRowIdx > 0;
                canSplitDown = globalRowIdx >= 0 && globalRowIdx < fullAllRows.length - 1;
              }
            }
          }
        } else if (localRowIdx >= 0) {
          canSplitUp = localRowIdx > 0;
          canSplitDown = localRowIdx < localRows.length - 1;
        }
      }

      setTableBarPos({ top, left, canMergeDown, canMergeUp, canSplitUp, canSplitDown });
    } else {
      activeTableCellRef.current = null;
      setTableBarPos(null);
    }
  };

  const runTableMutation = (
    action:
      | "del-row"
      | "del-col"
      | "add-row"
      | "add-col"
      | "merge-down"
      | "merge-up"
      | "split-up"
      | "split-down"
  ) => {
    const cell = activeTableCellRef.current;
    const container = ref.current;
    if (!cell || !container || !container.contains(cell)) return;
    const row = cell.parentElement as HTMLTableRowElement | null;
    const table = cell.closest("table") as HTMLTableElement | null;
    if (!row || !table) return;

    const colIdx = cell.cellIndex;

    if (action === "del-row") {
      if (table.rows.length <= 1) {
        table.remove();
      } else {
        row.remove();
      }
    } else if (action === "del-col") {
      const maxCols = Math.max(...Array.from(table.rows).map((r) => r.cells.length));
      if (maxCols <= 1) {
        table.remove();
      } else {
        Array.from(table.rows).forEach((r) => {
          if (colIdx >= 0 && colIdx < r.cells.length) {
            r.deleteCell(colIdx);
          }
        });
        const colgroup = table.querySelector(":scope > colgroup");
        if (colgroup) {
          const cols = Array.from(colgroup.querySelectorAll("col"));
          if (colIdx >= 0 && colIdx < cols.length) {
            cols[colIdx].remove();
          }
          // Re-normaliza larguras das colunas restantes para somar 100%
          const remCols = Array.from(colgroup.querySelectorAll("col"));
          if (remCols.length > 0) {
            const vals = remCols.map((c) => parseFloat(c.style.width) || 100 / remCols.length);
            const sum = vals.reduce((a, b) => a + b, 0) || 100;
            remCols.forEach((c, i) => {
              c.style.width = `${((vals[i] / sum) * 100).toFixed(2)}%`;
            });
          }
        }
      }
    } else if (action === "add-row") {
      const newRow = document.createElement("tr");
      for (let i = 0; i < row.cells.length; i++) {
        const td = document.createElement("td");
        td.innerHTML = "<p><br></p>";
        newRow.appendChild(td);
      }
      row.parentNode?.insertBefore(newRow, row.nextSibling);
    } else if (action === "add-col") {
      Array.from(table.rows).forEach((r, rIdx) => {
        const isHeader = r.parentElement?.tagName === "THEAD" || (rIdx === 0 && r.cells[0]?.tagName === "TH");
        const newCell = document.createElement(isHeader ? "th" : "td");
        newCell.innerHTML = "<p><br></p>";
        const refCell = r.cells[colIdx + 1] ?? null;
        r.insertBefore(newCell, refCell);
      });
      const colgroup = table.querySelector(":scope > colgroup");
      if (colgroup) {
        const newCol = document.createElement("col");
        newCol.style.width = "15%";
        const cols = Array.from(colgroup.querySelectorAll("col"));
        colgroup.insertBefore(newCol, cols[colIdx + 1] ?? null);
        const allCols = Array.from(colgroup.querySelectorAll("col"));
        const vals = allCols.map((c) => parseFloat(c.style.width) || 100 / allCols.length);
        const sum = vals.reduce((a, b) => a + b, 0) || 100;
        allCols.forEach((c, i) => {
          c.style.width = `${((vals[i] / sum) * 100).toFixed(2)}%`;
        });
      }
    } else if (action === "merge-down" || action === "merge-up") {
      const dir = action === "merge-down" ? "next" : "prev";
      const mode = inspectTableMergeCapability(container, table, dir);
      if (mode === "local") {
        const found = findAdjacentMergeableTable(table, dir);
        if (found) {
          if (dir === "next") {
            mergeAdjacentTables(table, found.target, found.spacers);
          } else {
            mergeAdjacentTables(found.target, table, found.spacers);
          }
        }
      } else if (mode === "full-html") {
        const fullHtml = fullBlockHtml ?? block.html;
        const fullIdx = resolveTableFullChildIndex(container, table);
        if (fullIdx !== null && fullHtml && onUpdateFullBlockHtml) {
          const parsed = new DOMParser().parseFromString(`<div>${fullHtml}</div>`, "text/html");
          const root = parsed.body.firstElementChild;
          const fullEl = root?.children[fullIdx] as HTMLTableElement | undefined;
          if (fullEl && fullEl.tagName === "TABLE") {
            const found = findAdjacentMergeableTable(fullEl, dir);
            if (found) {
              if (dir === "next") {
                mergeAdjacentTables(fullEl, found.target, found.spacers);
              } else {
                mergeAdjacentTables(found.target, fullEl, found.spacers);
              }
              activeTableCellRef.current = null;
              setTableBarPos(null);
              onUpdateFullBlockHtml(root!.innerHTML);
              return;
            }
          }
        }
      } else if (mode === "adjacent-block") {
        activeTableCellRef.current = null;
        setTableBarPos(null);
        if (dir === "next") {
          onMergeTableWithNextBlock?.();
        } else {
          onMergeTableWithPrevBlock?.();
        }
        return;
      }
    } else if (action === "split-up" || action === "split-down") {
      const localRows = Array.from(table.rows);
      const localRowIdx = localRows.indexOf(row);
      if (localRowIdx < 0) return;

      if (sliceKind === "table" && onUpdateFullBlockHtml && (fullBlockHtml ?? block.html)) {
        const fullIdx = resolveTableFullChildIndex(container, table);
        const fullHtml = fullBlockHtml ?? block.html;
        if (fullIdx !== null && fullHtml) {
          const parsed = new DOMParser().parseFromString(`<div>${fullHtml}</div>`, "text/html");
          const root = parsed.body.firstElementChild;
          const fullEl = root?.children[fullIdx] as HTMLTableElement | undefined;
          if (fullEl && fullEl.tagName === "TABLE") {
            const hasThead = Boolean(
              table.querySelector("thead tr") || localRows[0]?.querySelector("th")
            );
            const bodyLocalIdx = hasThead ? localRowIdx - 1 : localRowIdx;
            const globalRowIdx =
              hasThead && localRowIdx === 0
                ? 0
                : (hasThead ? 1 : 0) + (sliceStart ?? 0) + bodyLocalIdx;
            const splitIndex = action === "split-up" ? globalRowIdx : globalRowIdx + 1;
            if (splitTableAtRowIndex(parsed, fullEl, splitIndex)) {
              activeTableCellRef.current = null;
              setTableBarPos(null);
              onUpdateFullBlockHtml(root!.innerHTML);
              return;
            }
          }
        }
        return;
      }

      const splitIndex = action === "split-up" ? localRowIdx : localRowIdx + 1;
      if (!splitTableAtRowIndex(document, table, splitIndex)) return;
    }

    activeTableCellRef.current = null;
    setTableBarPos(null);
    const updated = container.innerHTML;
    lastHtmlRef.current = updated;
    onChangeHtml(updated);
  };

  const tableActionHandlerRef = useRef<
    (action: string, payload?: Record<string, unknown>) => void
  >(() => {});

  useEffect(() => {
    if (!isSelected) return;
    window.dispatchEvent(
      new CustomEvent("diagramador-table-state", {
        detail: tableBarPos
          ? {
              active: true,
              canMergeUp: tableBarPos.canMergeUp,
              canMergeDown: tableBarPos.canMergeDown,
              canSplitUp: tableBarPos.canSplitUp,
              canSplitDown: tableBarPos.canSplitDown,
            }
          : {
              active: false,
              canMergeUp: false,
              canMergeDown: false,
              canSplitUp: false,
              canSplitDown: false,
            },
      })
    );
  }, [isSelected, tableBarPos]);

  useEffect(() => {
    if (!isSelected) return;
    const onRibbonTableAction = (ev: Event) => {
      const detail = (ev as CustomEvent<{ action?: string; payload?: Record<string, unknown> }>)
        .detail;
      if (detail?.action) tableActionHandlerRef.current(detail.action, detail.payload);
    };
    window.addEventListener("diagramador-table-action", onRibbonTableAction);
    return () => {
      window.removeEventListener("diagramador-table-action", onRibbonTableAction);
    };
  }, [isSelected]);

  const unlockTrappedTextInDom = (container: HTMLElement) => {
    container.querySelectorAll<HTMLElement>('[contenteditable="false"]').forEach((el) => {
      if (el.querySelector("p, table, ul, ol")) {
        el.removeAttribute("contenteditable");
      }
    });
  };

  useEffect(() => {
    if (!ref.current) return;
    if (!initializedRef.current) {
      ref.current.innerHTML = block.html;
      unlockTrappedTextInDom(ref.current);
      lastHtmlRef.current = block.html;
      initializedRef.current = true;
      return;
    }
    if (block.html !== lastHtmlRef.current) {
      // Enquanto o usuário digita normalmente, evita sobrescrever o DOM por pequenas diferenças de serialização
      // (evita perder cursor). Porém, se o paginador fatiou o bloco e empurrou excesso para a página seguinte
      // (diferença relevante de tamanho), atualiza o DOM imediatamente para o texto fluir sem cortar!
      const liveLen = ref.current.innerHTML.length;
      const nextLen = block.html.length;
      const isPaginationTrim = Math.abs(liveLen - nextLen) > 40;
      if (document.activeElement === ref.current && !isPaginationTrim) {
        lastHtmlRef.current = block.html;
        return;
      }
      ref.current.innerHTML = block.html;
      unlockTrappedTextInDom(ref.current);
      lastHtmlRef.current = block.html;
    }
  }, [block.html]);

  // Aplica a largura redimensionada diretamente na imagem do Calhau/PDF
  const activeWidthPct = draggingWidth ?? widthPct;
  useEffect(() => {
    if (!isPdfBlock || !ref.current) return;
    ref.current.querySelectorAll("img").forEach((img) => {
      img.style.width = `${activeWidthPct}%`;
      img.style.marginLeft = "auto";
      img.style.marginRight = "auto";
    });
  }, [isPdfBlock, activeWidthPct, block.html]);

  function startPointerResize(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    onSelect();
    const containerEl = boxRef.current;
    if (!containerEl) return;
    const containerWidth = containerEl.getBoundingClientRect().width / Math.max(0.25, zoom);
    if (containerWidth <= 0) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const startPct = widthPct;

    let latestPct = startPct;

    const handleMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / Math.max(0.25, zoom);
      const dy = (ev.clientY - startY) / Math.max(0.25, zoom);
      // Usa o eixo com maior movimento para redimensionar de forma natural em qualquer direção
      const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
      const next = Math.max(
        15,
        Math.min(100, Math.round(startPct + (delta / containerWidth) * 100))
      );
      latestPct = next;
      setDraggingWidth(next);
    };

    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      setDraggingWidth(null);
      onResizeImage(latestPct);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  }

  if (isPdfBlock) {
    return (
      <div
        ref={boxRef}
        draggable={draggingWidth === null}
        onDragStart={(e) => {
          if (draggingWidth !== null) {
            e.preventDefault();
            return;
          }
          onDragStartBlock?.(e);
        }}
        onDragOver={onDragOverBlock}
        onDrop={onDropOnBlock}
        onDragEnd={onDragEndBlock}
        onClick={onSelect}
        style={{
          columnSpan: block.spanAllColumns ? "all" : "none",
        }}
        className={`group relative cursor-grab rounded-[2px] transition active:cursor-grabbing print:ring-0 ${
          block.spanAllColumns ? "gazette-span-all" : ""
        } ${isDragging ? "opacity-45" : ""} ${
          isSelected || draggingWidth !== null
            ? "ring-2 ring-primary/60 ring-offset-1"
            : "hover:ring-2 hover:ring-zinc-300"
        }`}
      >
        {dropPosition === "before" && (
          <div className="pointer-events-none absolute -top-1 left-0 right-0 z-30 h-[3px] rounded-full bg-blue-600 shadow-[0_0_8px_rgba(37,99,235,0.65)] print:hidden" />
        )}
        {dropPosition === "after" && (
          <div className="pointer-events-none absolute -bottom-1 left-0 right-0 z-30 h-[3px] rounded-full bg-blue-600 shadow-[0_0_8px_rgba(37,99,235,0.65)] print:hidden" />
        )}

        {/* Alça de arrastar (canto superior esquerdo) */}
        <div
          className={`absolute left-1.5 top-1.5 z-10 inline-flex cursor-grab items-center gap-0.5 rounded-lg border border-blue-200 bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 shadow-sm backdrop-blur transition active:cursor-grabbing print:hidden ${
            isSelected || draggingWidth !== null
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100"
          }`}
          title="Arraste para mudar a posição deste bloco na edição"
        >
          <GripVertical className="h-3 w-3" />
          Mover
        </div>

        {/* Barra flutuante compacta: tamanho (- / %) / + e Remover */}
        <div
          className={`absolute right-1.5 top-1.5 z-10 flex items-center gap-1 rounded-lg border border-zinc-200 bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 shadow-sm backdrop-blur transition print:hidden ${
            isSelected || draggingWidth !== null
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100"
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onResizeImage(Math.max(15, widthPct - 10));
            }}
            className="rounded p-0.5 hover:bg-zinc-100"
            title="Diminuir tamanho"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="min-w-[28px] text-center">{activeWidthPct}%</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onResizeImage(Math.min(100, widthPct + 10));
            }}
            className="rounded p-0.5 hover:bg-zinc-100"
            title="Aumentar tamanho"
          >
            <Plus className="h-3 w-3" />
          </button>
          <span className="mx-0.5 h-3 w-px bg-zinc-200" />
          {!isCalhau && onInsertCalhauAfter && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const root = ref.current;
                  let suggestedMm: number | undefined;
                  if (root) {
                    const contentEl = root.closest(".gazette-content") as HTMLElement | null;
                    if (contentEl) {
                      const remainingPx =
                        contentEl.getBoundingClientRect().bottom -
                        root.getBoundingClientRect().bottom;
                      const pxPerMm = Math.max(0.25, zoom) * (96 / 25.4);
                      const mm = Math.floor(remainingPx / pxPerMm - 3);
                      if (mm >= 14 && mm <= 240) suggestedMm = mm;
                    }
                  }
                  onSelect();
                  onInsertCalhauAfter(suggestedMm);
                }}
                className="inline-flex items-center gap-0.5 rounded bg-indigo-50 px-1.5 py-0.5 text-indigo-700 transition hover:bg-indigo-100"
                title="Inserir Calhau exatamente no espaço em branco abaixo deste PDF"
              >
                + Calhau abaixo
              </button>
              <span className="mx-0.5 h-3 w-px bg-zinc-200" />
            </>
          )}
          {isCalhau && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const root = ref.current;
                  if (!root) return;
                  const calhauEl =
                    (root.querySelector(".gazette-calhau-box") as HTMLElement | null) ??
                    (root.querySelector(".gazette-pdf-embed") as HTMLElement | null);
                  const contentEl = root.closest(".gazette-content") as HTMLElement | null;
                  if (!calhauEl || !contentEl) return;
                  const cRect = contentEl.getBoundingClientRect();
                  const bRect = calhauEl.getBoundingClientRect();
                  const remainingPx = cRect.bottom - bRect.top;
                  const pxPerMm = Math.max(0.25, zoom) * (96 / 25.4);
                  const targetMm = Math.max(
                    14,
                    Math.min(255, Math.floor(remainingPx / pxPerMm - 1.5))
                  );
                  calhauEl.classList.add("gazette-calhau-box");
                  calhauEl.style.width = "100%";
                  calhauEl.style.height = `${targetMm}mm`;
                  calhauEl.style.overflow = "hidden";
                  const img = calhauEl.querySelector("img") as HTMLImageElement | null;
                  if (img && !calhauEl.textContent?.trim()) {
                    img.style.width = "100%";
                    img.style.height = "100%";
                    if (!img.style.objectFit) img.style.objectFit = "cover";
                  }
                  const updated = root.innerHTML;
                  lastHtmlRef.current = updated;
                  onChangeHtml(updated);
                }}
                className="inline-flex items-center gap-0.5 rounded bg-blue-50 px-1.5 py-0.5 text-blue-700 transition hover:bg-blue-100"
                title="Preencher verticalmente daqui até o rodapé da coluna"
              >
                ↕ Preencher coluna
              </button>
              <span className="mx-0.5 h-3 w-px bg-zinc-200" />
            </>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSpanAll();
            }}
            className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 transition ${
              block.spanAllColumns
                ? "bg-blue-50 text-primary"
                : "text-zinc-600 hover:bg-zinc-100"
            }`}
            title={
              block.spanAllColumns
                ? "Voltar para largura da coluna"
                : "Expandir para largura total da página"
            }
          >
            {block.spanAllColumns ? (
              <Minimize2 className="h-3 w-3" />
            ) : (
              <Maximize2 className="h-3 w-3" />
            )}
            {block.spanAllColumns ? "Coluna" : "Largura total"}
          </button>
          <span className="mx-0.5 h-3 w-px bg-zinc-200" />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isSliceOfLargerBlock) {
                lastHtmlRef.current = "";
                onChangeHtml("");
              } else {
                onDelete();
              }
            }}
            className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-red-600 hover:bg-red-50"
            title={isCalhau ? "Remover calhau" : "Remover somente esta página de PDF"}
          >
            <Trash2 className="h-3 w-3" />
            Remover
          </button>
        </div>

        <div
          ref={ref}
          data-diagramador-block-id={block.id}
          className="outline-none"
        />

        {/* Alça inferior para esticar/encolher altura do Calhau ao vivo com o mouse */}
        {isCalhau && (
          <div
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onSelect();
              const root = ref.current;
              if (!root) return;
              const calhauEl =
                (root.querySelector(".gazette-calhau-box") as HTMLElement | null) ??
                (root.querySelector(".gazette-pdf-embed") as HTMLElement | null);
              if (!calhauEl) return;
              const pxPerMm = Math.max(0.25, zoom) * (96 / 25.4);
              const startY = e.clientY;
              const startHeightMm = Math.max(
                14,
                Math.round(calhauEl.getBoundingClientRect().height / pxPerMm)
              );
              const prevCursor = document.body.style.cursor;
              document.body.style.cursor = "ns-resize";

              calhauEl.classList.add("gazette-calhau-box");
              calhauEl.style.width = "100%";
              calhauEl.style.overflow = "hidden";
              const img = calhauEl.querySelector("img") as HTMLImageElement | null;
              if (img && !calhauEl.textContent?.trim()) {
                img.style.width = "100%";
                img.style.height = "100%";
                if (!img.style.objectFit) img.style.objectFit = "cover";
              }

              let latestMm = startHeightMm;
              const onMove = (ev: PointerEvent) => {
                const dyMm = (ev.clientY - startY) / pxPerMm;
                latestMm = Math.max(12, Math.min(260, Math.round(startHeightMm + dyMm)));
                calhauEl.style.height = `${latestMm}mm`;
                setDraggingCalhauMm(latestMm);
              };
              const onUp = () => {
                window.removeEventListener("pointermove", onMove);
                window.removeEventListener("pointerup", onUp);
                document.body.style.cursor = prevCursor;
                setDraggingCalhauMm(null);
                if (ref.current) {
                  const updated = ref.current.innerHTML;
                  lastHtmlRef.current = updated;
                  onChangeHtml(updated);
                }
              };
              window.addEventListener("pointermove", onMove);
              window.addEventListener("pointerup", onUp);
            }}
            title="Arraste para baixo ou para cima para preencher a altura da coluna"
            className={`absolute -bottom-2.5 left-1/2 z-20 flex -translate-x-1/2 cursor-ns-resize select-none items-center gap-1 rounded-full border border-blue-300 bg-white/95 px-2.5 py-0.5 text-[9.5px] font-semibold text-blue-700 shadow-sm backdrop-blur transition hover:bg-blue-50 print:hidden ${
              isSelected || draggingCalhauMm !== null
                ? "opacity-100"
                : "opacity-0 group-hover:opacity-100"
            }`}
          >
            {draggingCalhauMm !== null ? `Altura: ${draggingCalhauMm} mm` : "↕ Altura do Calhau"}
          </div>
        )}

        {/* Alça tátil de arrastar para redimensionar na mão (canto inferior direito) */}
        <div
          onPointerDown={startPointerResize}
          title="Clique e arraste para redimensionar"
          className={`absolute bottom-1 right-1 z-10 flex h-5 w-5 cursor-nwse-resize items-center justify-center rounded-full border-2 border-white bg-primary shadow-md transition print:hidden ${
            isSelected || draggingWidth !== null
              ? "opacity-100 scale-100"
              : "opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100"
          }`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-white" />
        </div>
      </div>
    );
  }

  const isVisuallyEmpty = (html: string): boolean => {
    if (html.includes("<img") || html.includes("<table")) return false;
    const stripped = html
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
      .trim();
    return stripped.length === 0;
  };

  const adjustTableUniformHeight = (table: HTMLTableElement, deltaPx: number) => {
    const container = ref.current;
    if (!container || !container.contains(table)) return;
    const cs = window.getComputedStyle(table);
    const currPy = parseFloat(table.style.getPropertyValue("--gazette-tbl-py")) || parseFloat(cs.getPropertyValue("--gazette-tbl-py")) || 3;
    const currRowH = parseFloat(table.style.getPropertyValue("--gazette-tbl-row-h")) || parseFloat(cs.getPropertyValue("--gazette-tbl-row-h")) || 18;
    const nextPy = Math.max(1, Math.min(24, Math.round(currPy + deltaPx * 0.5)));
    const nextRowH = Math.max(12, Math.min(80, Math.round(currRowH + deltaPx * 2)));
    table.style.setProperty("--gazette-tbl-py", `${nextPy}px`);
    table.style.setProperty("--gazette-tbl-row-h", `${nextRowH}px`);
    const updated = container.innerHTML;
    lastHtmlRef.current = updated;
    onChangeHtml(updated);
  };

  tableActionHandlerRef.current = (action: string, payload?: Record<string, unknown>) => {
    const container = ref.current;
    if (!container) return;

    // Inserir nova tabela no ponto do cursor (ou no final do bloco selecionado)
    if (action === "insert-table") {
      const rows = Math.max(1, Math.min(30, Number(payload?.rows) || 3));
      const cols = Math.max(1, Math.min(12, Number(payload?.cols) || 3));
      const headCells = Array.from({ length: cols }, (_, i) => `<th>Coluna ${i + 1}</th>`).join("");
      const bodyRows = Array.from(
        { length: Math.max(1, rows - 1) },
        () =>
          `<tr>${Array.from({ length: cols }, () => `<td>&nbsp;</td>`).join("")}</tr>`
      ).join("");
      const tableHtml = `<table><thead><tr>${headCells}</tr></thead><tbody>${bodyRows}</tbody></table><p><br></p>`;

      const sel = window.getSelection();
      let inserted = false;
      if (sel && sel.rangeCount > 0 && container.contains(sel.anchorNode)) {
        const range = sel.getRangeAt(0);
        const anchorEl =
          sel.anchorNode instanceof HTMLElement
            ? sel.anchorNode
            : sel.anchorNode?.parentElement ?? null;
        const topBlock = anchorEl?.closest("p, div, h1, h2, h3, h4, ul, ol, table");
        const temp = document.createElement("div");
        temp.innerHTML = tableHtml;
        const frag = document.createDocumentFragment();
        while (temp.firstChild) frag.appendChild(temp.firstChild);

        if (topBlock && topBlock.parentElement === container) {
          topBlock.after(frag);
          inserted = true;
        } else {
          range.collapse(false);
          range.insertNode(frag);
          inserted = true;
        }
      }
      if (!inserted) {
        container.insertAdjacentHTML("beforeend", tableHtml);
      }
      const updated = container.innerHTML;
      lastHtmlRef.current = updated;
      onChangeHtml(updated);
      return;
    }

    const cell = activeTableCellRef.current;
    if (!cell || !container.contains(cell)) return;
    const tbl = cell.closest("table") as HTMLTableElement | null;
    const row = cell.parentElement as HTMLTableRowElement | null;
    if (!tbl || !row) return;

    if (action === "height-up") {
      adjustTableUniformHeight(tbl, 2);
      return;
    }
    if (action === "height-down") {
      adjustTableUniformHeight(tbl, -2);
      return;
    }

    if (action === "merge-right") {
      const nextCell = cell.nextElementSibling as HTMLTableCellElement | null;
      if (!nextCell || (nextCell.tagName !== "TD" && nextCell.tagName !== "TH")) return;
      if ((nextCell.rowSpan || 1) !== (cell.rowSpan || 1)) return;
      const nextText = (nextCell.textContent ?? "").replace(/\u00a0/g, "").trim();
      if (nextText) {
        const curText = (cell.textContent ?? "").replace(/\u00a0/g, "").trim();
        cell.innerHTML = curText
          ? `${cell.innerHTML} ${nextCell.innerHTML}`
          : nextCell.innerHTML;
      }
      cell.colSpan = (cell.colSpan || 1) + (nextCell.colSpan || 1);
      nextCell.remove();
      const updated = container.innerHTML;
      lastHtmlRef.current = updated;
      onChangeHtml(updated);
      return;
    }

    if (action === "merge-down-cell") {
      const allRows = Array.from(tbl.rows);
      const rIdx = allRows.indexOf(row);
      const targetRowIdx = rIdx + (cell.rowSpan || 1);
      if (rIdx < 0 || targetRowIdx >= allRows.length) return;
      // Calcula coluna lógica inicial da célula atual
      let colStart = 0;
      for (const c of Array.from(row.cells)) {
        if (c === cell) break;
        colStart += c.colSpan || 1;
      }
      const nextRow = allRows[targetRowIdx];
      let curCol = 0;
      let belowCell: HTMLTableCellElement | null = null;
      for (const c of Array.from(nextRow.cells)) {
        if (curCol === colStart) {
          belowCell = c;
          break;
        }
        curCol += c.colSpan || 1;
      }
      if (!belowCell || (belowCell.colSpan || 1) !== (cell.colSpan || 1)) return;
      const belowText = (belowCell.textContent ?? "").replace(/\u00a0/g, "").trim();
      if (belowText) {
        const curText = (cell.textContent ?? "").replace(/\u00a0/g, "").trim();
        cell.innerHTML = curText
          ? `${cell.innerHTML}<br>${belowCell.innerHTML}`
          : belowCell.innerHTML;
      }
      cell.rowSpan = (cell.rowSpan || 1) + (belowCell.rowSpan || 1);
      belowCell.remove();
      const updated = container.innerHTML;
      lastHtmlRef.current = updated;
      onChangeHtml(updated);
      return;
    }

    if (action === "unmerge-cell") {
      const cSpan = cell.colSpan || 1;
      const rSpan = cell.rowSpan || 1;
      if (cSpan <= 1 && rSpan <= 1) return;
      const allRows = Array.from(tbl.rows);
      const rIdx = allRows.indexOf(row);
      let colStart = 0;
      for (const c of Array.from(row.cells)) {
        if (c === cell) break;
        colStart += c.colSpan || 1;
      }
      cell.colSpan = 1;
      cell.rowSpan = 1;
      // Preenche células extras na mesma linha
      for (let c = 1; c < cSpan; c++) {
        const td = document.createElement(cell.tagName === "TH" ? "th" : "td");
        td.innerHTML = "&nbsp;";
        cell.after(td);
      }
      // Preenche células nas linhas seguintes abrangidas pelo rowSpan
      for (let r = 1; r < rSpan; r++) {
        const targetRow = allRows[rIdx + r];
        if (!targetRow) continue;
        let curCol = 0;
        let refNode: HTMLTableCellElement | null = null;
        for (const existingCell of Array.from(targetRow.cells)) {
          if (curCol >= colStart) {
            refNode = existingCell;
            break;
          }
          curCol += existingCell.colSpan || 1;
        }
        for (let c = 0; c < cSpan; c++) {
          const td = document.createElement("td");
          td.innerHTML = "&nbsp;";
          targetRow.insertBefore(td, refNode);
        }
      }
      const updated = container.innerHTML;
      lastHtmlRef.current = updated;
      onChangeHtml(updated);
      return;
    }

    if (action === "cell-bg") {
      const bg = typeof payload?.bg === "string" ? payload.bg : "";
      const textColor = typeof payload?.textColor === "string" ? payload.textColor : "";
      const scope = payload?.scope === "row" ? "row" : "cell";
      const targets = scope === "row" ? Array.from(row.cells) : [cell];
      for (const t of targets) {
        t.style.backgroundColor = bg;
        if (textColor) {
          t.style.color = textColor;
        } else if (!bg) {
          t.style.color = "";
        }
      }
      const updated = container.innerHTML;
      lastHtmlRef.current = updated;
      onChangeHtml(updated);
      return;
    }

    if (action === "table-border") {
      const style = String(payload?.style || "solid");
      const borderVal =
        style === "none"
          ? "none"
          : style === "light"
            ? "1px solid #cbd5e1"
            : "1px solid #334155";
      tbl.style.border = borderVal;
      tbl.querySelectorAll<HTMLElement>("td, th").forEach((c) => {
        c.style.border = borderVal;
      });
      const updated = container.innerHTML;
      lastHtmlRef.current = updated;
      onChangeHtml(updated);
      return;
    }

    if (
      action === "add-row" ||
      action === "del-row" ||
      action === "add-col" ||
      action === "del-col" ||
      action === "merge-up" ||
      action === "merge-down" ||
      action === "split-up" ||
      action === "split-down"
    ) {
      runTableMutation(action);
    }
  };

  // Detecta se o ponteiro está na borda inferior da tabela (para esticar/compactar altura de todas as linhas uniformemente)
  const findResizableTableBottom = (
    target: EventTarget | null,
    clientY: number
  ): HTMLTableElement | null => {
    if (!(target instanceof HTMLElement)) return null;
    const cell = target.closest("td, th") as HTMLTableCellElement | null;
    if (!cell || !ref.current?.contains(cell)) return null;
    const table = cell.closest("table") as HTMLTableElement | null;
    if (!table || table.classList.contains("gazette-header-box")) return null;
    const row = cell.parentElement as HTMLTableRowElement | null;
    if (!row) return null;
    const lastRow = table.rows[table.rows.length - 1];
    if (row !== lastRow) return null;
    const tblRect = table.getBoundingClientRect();
    if (Math.abs(tblRect.bottom - clientY) <= 7) {
      return table;
    }
    return null;
  };

  // Detecta se o ponteiro está sobre a borda de uma coluna de tabela (para redimensionar com o mouse)
  const findResizableColumnBorder = (
    target: EventTarget | null,
    clientX: number
  ): { table: HTMLTableElement; leftColIdx: number } | null => {
    if (!(target instanceof HTMLElement)) return null;
    const cell = target.closest("td, th") as HTMLTableCellElement | null;
    if (!cell || !ref.current?.contains(cell)) return null;
    const table = cell.closest("table") as HTMLTableElement | null;
    if (!table || table.classList.contains("gazette-header-box")) return null;
    const row = cell.parentElement as HTMLTableRowElement | null;
    if (!row) return null;

    const cells = Array.from(row.cells);
    const cellIdx = cells.indexOf(cell);
    if (cellIdx === -1 || cells.length < 2) return null;

    // Calcula índice lógico da coluna considerando colSpan
    let logicalStart = 0;
    for (let i = 0; i < cellIdx; i++) {
      logicalStart += cells[i].colSpan || 1;
    }
    const logicalEnd = logicalStart + (cell.colSpan || 1) - 1;

    const rect = cell.getBoundingClientRect();
    const threshold = 7;

    // Borda direita da célula (exceto última coluna)
    if (cellIdx < cells.length - 1 && Math.abs(rect.right - clientX) <= threshold) {
      return { table, leftColIdx: logicalEnd };
    }
    // Borda esquerda da célula (exceto primeira coluna)
    if (logicalStart > 0 && Math.abs(clientX - rect.left) <= threshold) {
      return { table, leftColIdx: logicalStart - 1 };
    }
    return null;
  };

  const handleTablePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ref.current) return;
    const hitCol = findResizableColumnBorder(e.target, e.clientX);
    if (hitCol) {
      ref.current.style.cursor = "col-resize";
      return;
    }
    const hitBottom = findResizableTableBottom(e.target, e.clientY);
    ref.current.style.cursor = hitBottom ? "ns-resize" : "";
  };

  const handleTablePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !ref.current) return;

    // 1. Arrastar a borda inferior da tabela -> ajusta a altura de TODAS as linhas uniformemente
    const hitBottomTable = findResizableTableBottom(e.target, e.clientY);
    if (hitBottomTable && !findResizableColumnBorder(e.target, e.clientX)) {
      e.preventDefault();
      e.stopPropagation();
      onSelect();
      const rowCount = Math.max(1, hitBottomTable.rows.length);
      const cs = window.getComputedStyle(hitBottomTable);
      const startPy =
        parseFloat(hitBottomTable.style.getPropertyValue("--gazette-tbl-py")) ||
        parseFloat(cs.getPropertyValue("--gazette-tbl-py")) ||
        3;
      const startRowH =
        parseFloat(hitBottomTable.style.getPropertyValue("--gazette-tbl-row-h")) ||
        parseFloat(cs.getPropertyValue("--gazette-tbl-row-h")) ||
        18;
      const startY = e.clientY;
      const prevCursor = document.body.style.cursor;
      document.body.style.cursor = "ns-resize";
      hitBottomTable.classList.add("gazette-table-resizing");

      const onMove = (ev: PointerEvent) => {
        const dy = (ev.clientY - startY) / Math.max(0.25, zoom);
        const perRowDelta = dy / rowCount;
        const nextRowH = Math.max(12, Math.min(80, Math.round(startRowH + perRowDelta)));
        const nextPy = Math.max(1, Math.min(24, Math.round(startPy + perRowDelta * 0.35)));
        hitBottomTable.style.setProperty("--gazette-tbl-row-h", `${nextRowH}px`);
        hitBottomTable.style.setProperty("--gazette-tbl-py", `${nextPy}px`);
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        document.body.style.cursor = prevCursor;
        hitBottomTable.classList.remove("gazette-table-resizing");
        if (ref.current) {
          ref.current.style.cursor = "";
          const updated = ref.current.innerHTML;
          lastHtmlRef.current = updated;
          onChangeHtml(updated);
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      return;
    }

    const hit = findResizableColumnBorder(e.target, e.clientX);
    if (!hit) return;

    e.preventDefault();
    e.stopPropagation();
    onSelect();

    const { table, leftColIdx } = hit;
    const tableRect = table.getBoundingClientRect();
    if (tableRect.width <= 0) return;

    // Descobre o número MÁXIMO real de colunas lógicas da tabela (evita comer colunas quando há células mescladas/colSpan)
    const allTableRows = Array.from(table.rows);
    if (allTableRows.length === 0) return;

    let colCount = 0;
    for (const r of allTableRows) {
      let rowLogicalCols = 0;
      for (const c of Array.from(r.cells)) {
        rowLogicalCols += c.colSpan || 1;
      }
      if (rowLogicalCols > colCount) colCount = rowLogicalCols;
    }
    if (colCount < 2 || leftColIdx < 0 || leftColIdx + 1 >= colCount) return;

    // Escolhe preferencialmente uma linha sem colSpan (com exatamente colCount células) para medir larguras reais
    const fullRow = allTableRows.find((r) => r.cells.length === colCount) ?? null;

    // Garante <colgroup> com <col> em porcentagem para manter largura consistente em todas as linhas e páginas
    let colgroup = table.querySelector(":scope > colgroup");
    const existingCols = colgroup
      ? Array.from(colgroup.querySelectorAll("col"))
      : [];

    const initialPcts: number[] = [];
    if (existingCols.length === colCount) {
      for (let i = 0; i < colCount; i++) {
        const w = parseFloat(existingCols[i].style.width);
        if (Number.isFinite(w) && w >= 4) {
          initialPcts.push(w);
        } else if (fullRow) {
          const cRect = fullRow.cells[i].getBoundingClientRect();
          initialPcts.push(Math.max(5, (cRect.width / tableRect.width) * 100));
        } else {
          initialPcts.push(100 / colCount);
        }
      }
    } else {
      if (colgroup) colgroup.remove();
      colgroup = document.createElement("colgroup");
      for (let i = 0; i < colCount; i++) {
        let pct = 100 / colCount;
        if (fullRow) {
          const cRect = fullRow.cells[i].getBoundingClientRect();
          const measured = (cRect.width / tableRect.width) * 100;
          if (Number.isFinite(measured) && measured >= 4) {
            pct = measured;
          }
        }
        initialPcts.push(pct);
        const col = document.createElement("col");
        col.style.width = `${pct.toFixed(2)}%`;
        colgroup.appendChild(col);
      }
      table.insertBefore(colgroup, table.firstChild);
    }

    // Normaliza soma para 100% e trava a tabela em 100% da largura da coluna do jornal
    if (!colgroup) return;
    const sumPct = initialPcts.reduce((a, b) => a + b, 0) || 100;
    const normalized = initialPcts.map((p) => (p / sumPct) * 100);
    const cols = Array.from(colgroup.querySelectorAll("col"));
    cols.forEach((col, i) => {
      col.style.width = `${normalized[i].toFixed(2)}%`;
    });
    table.style.width = "100%";
    table.style.tableLayout = "fixed";

    // Limpa larguras fixas inline antigas nas células para o <colgroup> mandar 100%
    table.querySelectorAll("td, th").forEach((c) => {
      (c as HTMLElement).style.width = "";
    });

    const startX = e.clientX;
    const startLeft = normalized[leftColIdx];
    const startRight = normalized[leftColIdx + 1];
    const minColPct = 5;
    const prevBodyCursor = document.body.style.cursor;
    document.body.style.cursor = "col-resize";
    table.classList.add("gazette-table-resizing");

    const onMove = (ev: PointerEvent) => {
      const deltaPct = ((ev.clientX - startX) / tableRect.width) * 100;
      const clampedDelta = Math.max(
        minColPct - startLeft,
        Math.min(startRight - minColPct, deltaPct)
      );
      const nextLeft = startLeft + clampedDelta;
      const nextRight = startRight - clampedDelta;
      cols[leftColIdx].style.width = `${nextLeft.toFixed(2)}%`;
      cols[leftColIdx + 1].style.width = `${nextRight.toFixed(2)}%`;
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.style.cursor = prevBodyCursor;
      table.classList.remove("gazette-table-resizing");
      if (ref.current) {
        ref.current.style.cursor = "";
        const updated = ref.current.innerHTML;
        lastHtmlRef.current = updated;
        onChangeHtml(updated);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startTextStretchDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onSelect();
    const el = ref.current;
    if (!el) return;

    const startY = e.clientY;
    const childEls = Array.from(el.children) as HTMLElement[];

    // Snapshot das posições verticais atuais de cada parágrafo/caixa antes de arrastar
    const childBottoms = childEls.map((child) => {
      const r = child.getBoundingClientRect();
      return { el: child, midY: r.top + r.height * 0.45 };
    });

    let latestMode: "pull-back" | "push-next" = "push-next";
    let latestPushIndex = -1;

    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = "ns-resize";

    const clearPushHighlights = () => {
      childEls.forEach((c) => {
        c.style.outline = "";
        c.style.backgroundColor = "";
      });
    };

    const handleMove = (ev: PointerEvent) => {
      const rawDy = ev.clientY - startY;

      if (rawDy < -8 && childEls.length >= 2) {
        // Arrastando PARA CIMA: empurra os itens abaixo do ponteiro para a próxima coluna/página (sem alterar fonte/entrelinha!)
        latestMode = "push-next";
        let firstPushed = -1;
        for (let i = 1; i < childBottoms.length; i++) {
          if (childBottoms[i].midY > ev.clientY) {
            firstPushed = i;
            break;
          }
        }
        if (firstPushed === -1 && rawDy < -14) {
          firstPushed = childBottoms.length - 1;
        }
        latestPushIndex = firstPushed;

        childEls.forEach((c, idx) => {
          if (firstPushed !== -1 && idx >= firstPushed) {
            c.style.outline = "1.5px dashed #2563eb";
            c.style.backgroundColor = "rgba(37, 99, 235, 0.08)";
          } else {
            c.style.outline = "";
            c.style.backgroundColor = "";
          }
        });

        const pushedCount =
          firstPushed !== -1 ? childEls.length - firstPushed : 0;
        setStretchingText({
          mode: "push-next",
          pushedCount,
        });
      } else if (rawDy > 10) {
        // Arrastando PARA BAIXO: puxa de volta quebras de coluna neste bloco para preencher mais espaço
        clearPushHighlights();
        latestMode = "pull-back";
        latestPushIndex = -1;
        setStretchingText({
          mode: "pull-back",
          pushedCount: 0,
        });
      } else {
        clearPushHighlights();
        latestPushIndex = -1;
        setStretchingText(null);
      }
    };

    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      document.body.style.cursor = prevCursor;
      clearPushHighlights();
      setStretchingText(null);

      if (latestMode === "push-next" && latestPushIndex >= 1 && ref.current) {
        const liveChildren = Array.from(ref.current.children) as HTMLElement[];
        liveChildren.forEach((c, idx) => {
          if (idx === latestPushIndex) {
            c.style.breakBefore = "column";
          } else if (idx > latestPushIndex) {
            c.style.breakBefore = "";
          }
        });
        const updated = ref.current.innerHTML;
        lastHtmlRef.current = updated;
        onChangeHtml(updated);
      } else if (latestMode === "pull-back" && ref.current) {
        const liveChildren = Array.from(ref.current.children) as HTMLElement[];
        let changed = false;
        liveChildren.forEach((c) => {
          if (c.style.breakBefore) {
            c.style.breakBefore = "";
            changed = true;
          }
        });
        if (changed) {
          const updated = ref.current.innerHTML;
          lastHtmlRef.current = updated;
          onChangeHtml(updated);
        }
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  return (
    <div
      onDragOver={onDragOverBlock}
      onDrop={onDropOnBlock}
      style={{
        columnSpan: block.spanAllColumns ? "all" : "none",
      }}
      className={`group/blk relative ${
        block.spanAllColumns ? "gazette-span-all" : ""
      } ${isDragging ? "opacity-45" : ""}`}
    >
      {dropPosition === "before" && (
        <div className="pointer-events-none absolute -top-1 left-0 right-0 z-30 h-[3px] rounded-full bg-blue-600 shadow-[0_0_8px_rgba(37,99,235,0.65)] print:hidden" />
      )}
      {dropPosition === "after" && (
        <div className="pointer-events-none absolute -bottom-1 left-0 right-0 z-30 h-[3px] rounded-full bg-blue-600 shadow-[0_0_8px_rgba(37,99,235,0.65)] print:hidden" />
      )}

      {/* Alças flutuantes no topo do bloco: Mover + Abrir Editor Completo */}
      <div
        className={`absolute top-0.5 left-0.5 z-30 flex items-center gap-1 transition print:hidden ${
          isSelected
            ? "opacity-100"
            : "opacity-0 group-hover/blk:opacity-100"
        }`}
      >
        <div
          draggable
          onDragStart={(e) => {
            e.stopPropagation();
            onDragStartBlock?.(e);
          }}
          onDragEnd={onDragEndBlock}
          onMouseDown={(e) => e.stopPropagation()}
          title="Arraste para mover este bloco para outra posição"
          className="inline-flex cursor-grab select-none items-center gap-0.5 rounded-full border border-blue-200 bg-white/95 px-1.5 py-0.5 text-[9.5px] font-semibold text-blue-700 shadow-sm backdrop-blur transition active:cursor-grabbing"
        >
          <GripVertical className="h-2.5 w-2.5" />
          Mover
        </div>
        {!isPdfBlock && onOpenSuperEditor && (
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
              onOpenSuperEditor();
            }}
            title="Abrir Super Editor Completo deste bloco"
            className="inline-flex cursor-pointer select-none items-center gap-0.5 rounded-full border border-indigo-200 bg-indigo-50/95 px-2 py-0.5 text-[9.5px] font-semibold text-indigo-700 shadow-sm backdrop-blur transition hover:bg-indigo-600 hover:text-white"
          >
            <Maximize2 className="h-2.5 w-2.5" />
            Abrir Editor
          </button>
        )}
      </div>

      {/* Barra flutuante de Tabela: aparece automaticamente ao clicar em qualquer célula */}
      {tableBarPos && isSelected && (
        <div
          style={{ top: `${tableBarPos.top}px`, left: `${tableBarPos.left}px` }}
          onMouseDown={(e) => e.preventDefault()}
          className="absolute z-30 flex w-max max-w-none items-center gap-0.5 whitespace-nowrap rounded-md border border-zinc-200 bg-white/95 px-1 py-0.5 text-[8.5px] font-semibold leading-none text-zinc-700 shadow-md backdrop-blur print:hidden"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              runTableMutation("del-row");
            }}
            className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded px-1 py-0.5 text-rose-600 transition hover:bg-rose-50"
            title="Excluir a linha atual da tabela"
          >
            <Trash2 className="h-2.5 w-2.5 shrink-0" />
            Lin
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              runTableMutation("del-col");
            }}
            className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded px-1 py-0.5 text-rose-600 transition hover:bg-rose-50"
            title="Excluir a coluna atual da tabela"
          >
            <Trash2 className="h-2.5 w-2.5 shrink-0" />
            Col
          </button>
          <span className="h-2.5 w-px shrink-0 bg-zinc-200" />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              runTableMutation("add-row");
            }}
            className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded px-1 py-0.5 text-blue-700 transition hover:bg-blue-50"
            title="Inserir nova linha abaixo"
          >
            <Plus className="h-2.5 w-2.5 shrink-0" />
            Lin
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              runTableMutation("add-col");
            }}
            className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded px-1 py-0.5 text-blue-700 transition hover:bg-blue-50"
            title="Inserir nova coluna à direita"
          >
            <Plus className="h-2.5 w-2.5 shrink-0" />
            Col
          </button>
          <span className="h-2.5 w-px shrink-0 bg-zinc-200" />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const tbl = activeTableCellRef.current?.closest("table") as HTMLTableElement | null;
              if (tbl) adjustTableUniformHeight(tbl, -2);
            }}
            className="shrink-0 whitespace-nowrap rounded px-1 py-0.5 text-zinc-700 transition hover:bg-zinc-100"
            title="Diminuir altura de todas as linhas da tabela uniformemente"
          >
            ↕-
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const tbl = activeTableCellRef.current?.closest("table") as HTMLTableElement | null;
              if (tbl) adjustTableUniformHeight(tbl, 2);
            }}
            className="shrink-0 whitespace-nowrap rounded px-1 py-0.5 text-zinc-700 transition hover:bg-zinc-100"
            title="Aumentar altura de todas as linhas da tabela uniformemente"
          >
            ↕+
          </button>
          {(tableBarPos.canMergeDown || tableBarPos.canMergeUp) && (
            <>
              <span className="h-2.5 w-px shrink-0 bg-zinc-200" />
              {tableBarPos.canMergeDown && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    runTableMutation("merge-down");
                  }}
                  className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded bg-emerald-50 px-1 py-0.5 font-semibold text-emerald-700 transition hover:bg-emerald-100"
                  title="Juntar com a tabela imediatamente abaixo (remove cabeçalho duplicado automaticamente)"
                >
                  <Combine className="h-2.5 w-2.5 shrink-0" />
                  Juntar ▼
                </button>
              )}
              {tableBarPos.canMergeUp && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    runTableMutation("merge-up");
                  }}
                  className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded bg-emerald-50 px-1 py-0.5 font-semibold text-emerald-700 transition hover:bg-emerald-100"
                  title="Juntar com a tabela imediatamente acima (remove cabeçalho duplicado automaticamente)"
                >
                  <Combine className="h-2.5 w-2.5 shrink-0" />
                  Juntar ▲
                </button>
              )}
            </>
          )}
          {(tableBarPos.canSplitUp || tableBarPos.canSplitDown) && (
            <>
              <span className="h-2.5 w-px shrink-0 bg-zinc-200" />
              {tableBarPos.canSplitUp && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    runTableMutation("split-up");
                  }}
                  className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded bg-amber-50 px-1 py-0.5 font-semibold text-amber-700 transition hover:bg-amber-100"
                  title="Separar esta tabela logo acima da linha clicada (cria duas tabelas independentes)"
                >
                  <Scissors className="h-2.5 w-2.5 shrink-0" />
                  Sep. ▲
                </button>
              )}
              {tableBarPos.canSplitDown && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    runTableMutation("split-down");
                  }}
                  className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded bg-amber-50 px-1 py-0.5 font-semibold text-amber-700 transition hover:bg-amber-100"
                  title="Separar esta tabela logo abaixo da linha clicada (cria duas tabelas independentes)"
                >
                  <Scissors className="h-2.5 w-2.5 shrink-0" />
                  Sep. ▼
                </button>
              )}
            </>
          )}
        </div>
      )}

      {inlineMediaBarPos && (
        <div
          style={{ top: inlineMediaBarPos.top, left: inlineMediaBarPos.left }}
          onMouseDown={(e) => e.preventDefault()}
          className="absolute z-30 flex items-center gap-1 rounded-md border border-red-200 bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-red-700 shadow-md backdrop-blur print:hidden"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              removeActiveInlineMedia();
            }}
            className="inline-flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-white transition hover:bg-red-700"
            title="Excluir somente este PDF/imagem (mantém todo o texto ao redor)"
          >
            <Trash2 className="h-2.5 w-2.5" />
            Excluir somente PDF
          </button>
        </div>
      )}

      <div
        ref={ref}
        data-diagramador-block-id={block.id}
        data-slice-start={sliceStart !== undefined ? String(sliceStart) : undefined}
        data-slice-end={sliceEnd !== undefined ? String(sliceEnd) : undefined}
        data-slice-kind={sliceKind}
        data-slice-parent-child-index={
          sliceParentChildIndex !== undefined ? String(sliceParentChildIndex) : undefined
        }
        lang="pt-BR"
        spellCheck={spellCheckEnabled}
        contentEditable
        suppressContentEditableWarning
        onFocus={() => {
          onSelect();
          updateActiveTableCellFromSelection();
        }}
        onClick={(e) => {
          onSelect();
          const target = e.target as HTMLElement | null;
          const container = ref.current;
          const mediaEl =
            (target?.closest(".gazette-pdf-embed") as HTMLElement | null) ??
            (target?.tagName === "IMG" ? target : null);
          if (mediaEl && container && container.contains(mediaEl)) {
            e.stopPropagation();
            clearInlineMediaSelection();
            mediaEl.style.outline = "2px solid #2563eb";
            mediaEl.style.outlineOffset = "2px";
            activeInlineMediaRef.current = mediaEl;
            const boxRect = container.getBoundingClientRect();
            const mRect = mediaEl.getBoundingClientRect();
            const scale = Math.max(0.25, zoom);
            setInlineMediaBarPos({
              top: Math.max(0, (mRect.top - boxRect.top) / scale + 6),
              left: Math.max(0, (mRect.left - boxRect.left) / scale + 6),
            });
            setTableBarPos(null);
            return;
          }
          clearInlineMediaSelection();
          updateActiveTableCellFromSelection();
        }}
        onKeyUp={updateActiveTableCellFromSelection}
        onBlur={() => {
          window.setTimeout(() => {
            if (document.activeElement !== ref.current) {
              setTableBarPos(null);
              clearInlineMediaSelection();
            }
          }, 150);
        }}
        onPointerMove={handleTablePointerMove}
        onPointerDown={handleTablePointerDown}
        onKeyDown={(e) => {
          const root = ref.current;
          if (!root) return;
          if (e.key === "Backspace" || e.key === "Delete") {
            if (activeInlineMediaRef.current && root.contains(activeInlineMediaRef.current)) {
              e.preventDefault();
              removeActiveInlineMedia();
              return;
            }
            if (isVisuallyEmpty(root.innerHTML)) {
              e.preventDefault();
              onDelete();
              return;
            }
            // Corrige limitação nativa do navegador: permite apagar linha vazia (<p><br></p>)
            // acima de qualquer <table> ou caixa de secretaria com Delete ou Backspace para o quadro subir!
            const sel = window.getSelection();
            if (sel && sel.rangeCount > 0 && sel.isCollapsed) {
              let blockEl: Node | null = sel.anchorNode;
              if (blockEl === root) {
                blockEl =
                  root.childNodes[
                    Math.min(sel.anchorOffset, Math.max(0, root.childNodes.length - 1))
                  ] ?? null;
              } else {
                while (blockEl && blockEl.parentNode !== root) {
                  blockEl = blockEl.parentNode;
                }
              }
              if (
                blockEl instanceof HTMLElement &&
                (blockEl.tagName === "P" || blockEl.tagName === "DIV") &&
                !blockEl.querySelector("img, table") &&
                (blockEl.textContent ?? "").replace(/\u00a0/g, "").trim().length === 0
              ) {
                const nextEl = blockEl.nextElementSibling as HTMLElement | null;
                const prevEl = blockEl.previousElementSibling as HTMLElement | null;
                const adjacentTable =
                  (e.key === "Delete" && nextEl?.tagName === "TABLE") ||
                  (e.key === "Backspace" && (!prevEl || nextEl?.tagName === "TABLE" || prevEl?.tagName === "TABLE"));
                if (adjacentTable) {
                  e.preventDefault();
                  const focusTarget =
                    (e.key === "Delete" ? nextEl : prevEl ?? nextEl) ?? null;
                  blockEl.remove();
                  if (focusTarget) {
                    const cellOrEl =
                      focusTarget.querySelector<HTMLElement>("td, th") ?? focusTarget;
                    try {
                      const r = document.createRange();
                      r.selectNodeContents(cellOrEl);
                      r.collapse(e.key === "Delete");
                      sel.removeAllRanges();
                      sel.addRange(r);
                    } catch {
                      // fallback
                    }
                  }
                  const updated = root.innerHTML;
                  lastHtmlRef.current = updated;
                  onChangeHtml(updated);
                  return;
                }
              }
            }
          }
        }}
        onInput={(e) => {
          const updated = e.currentTarget.innerHTML;
          lastHtmlRef.current = updated;
          onChangeHtml(updated);
        }}
        onPaste={(e) => {
          const plain = e.clipboardData?.getData("text/plain") ?? "";
          if (!plain) return;
          const lines = plain
            .replace(/\r\n/g, "\n")
            .split(/\n+/)
            .map((l) => l.trim())
            .filter(Boolean);
          // Para colagens de múltiplas linhas (ex.: ato copiado do Word/bloco de notas),
          // insere parágrafos <p> limpos para que o paginador A4 empurre o restante para baixo automaticamente
          if (lines.length >= 2) {
            e.preventDefault();
            const safeHtml = lines
              .map(
                (line) =>
                  `<p>${line
                    .replace(/&/g, "&amp;")
                    .replace(/</g, "&lt;")
                    .replace(/>/g, "&gt;")}</p>`
              )
              .join("");
            document.execCommand("insertHTML", false, safeHtml);
            if (ref.current) {
              const updated = ref.current.innerHTML;
              lastHtmlRef.current = updated;
              onChangeHtml(updated);
            }
          }
        }}
        className={`cursor-text rounded-[2px] outline-none transition print:ring-0 ${
          isHighlighted
            ? "animate-block-locate bg-amber-50/60"
            : ""
        }`}
      />

      {/* Sinalizador visual de bloco que pode ser unido com o bloco seguinte (1 clique para unir, nunca sai no PDF) */}
      {canMergeWithNext && onMergeWithNext && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            onMergeWithNext();
          }}
          title="Este bloco está separado do próximo bloco de texto — clique para unir"
          className="absolute -bottom-2.5 right-1 z-20 inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50/95 px-2 py-0.5 text-[9.5px] font-bold text-amber-800 shadow-sm backdrop-blur transition hover:bg-amber-100 print:hidden"
        >
          <Combine className="h-2.5 w-2.5" />
          Pode unir
        </button>
      )}

      {/* Alça inferior (estilo InDesign): arrastar p/ cima empurra excesso para próxima coluna/página; p/ baixo puxa de volta (sem distorcer fonte!) */}
      <div
        onPointerDown={startTextStretchDrag}
        onDoubleClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (ref.current) {
            let clearedBreak = false;
            Array.from(ref.current.children).forEach((c) => {
              const childEl = c as HTMLElement;
              if (childEl.style.breakBefore) {
                childEl.style.breakBefore = "";
                clearedBreak = true;
              }
            });
            if (clearedBreak) {
              const updated = ref.current.innerHTML;
              lastHtmlRef.current = updated;
              onChangeHtml(updated);
            }
          }
          onStretchTextBlock({
            customLineHeight: undefined,
            customParaGapPx: undefined,
          });
        }}
        title="Arraste para CIMA para jogar itens para a próxima coluna/página · Para BAIXO (ou duplo clique) para puxar de volta"
        className={`absolute -bottom-2.5 left-1/2 z-20 flex -translate-x-1/2 cursor-ns-resize select-none items-center gap-1 rounded-full border border-blue-300 bg-white/95 px-2.5 py-0.5 text-[9.5px] font-semibold text-blue-700 shadow-sm backdrop-blur transition hover:bg-blue-50 print:hidden ${
          isSelected || stretchingText !== null
            ? "opacity-100"
            : "opacity-0 group-hover/blk:opacity-100"
        }`}
      >
        <span className="h-0.5 w-3 rounded-full bg-blue-500" />
        <span>
          {stretchingText?.mode === "push-next"
            ? `↑ Jogar ${stretchingText.pushedCount} ${
                stretchingText.pushedCount === 1 ? "item" : "itens"
              } p/ próxima →`
            : stretchingText?.mode === "pull-back"
            ? "↓ Puxar itens de volta"
            : "Ajustar fluxo ↕"}
        </span>
        <span className="h-0.5 w-3 rounded-full bg-blue-500" />
      </div>
    </div>
  );
}

interface PaginatedItem {
  block: DiagramadorBlock;
  sliceKey: string;
  sliceHtml?: string;
  sliceStart?: number;
  sliceEnd?: number;
  sliceListTag?: "ol" | "ul";
  sliceKind?: "children" | "list" | "table" | "para-head" | "para-tail";
  sliceParentChildIndex?: number;
}

/**
 * Divide um elemento <p> em um deslocamento de caractere `charOffset` preservando
 * 100% das tags inline (<strong>, <em>, <u>, <span>) usando Range.cloneContents().
 */
function splitParagraphElementAtChar(
  pEl: Element,
  charOffset: number
): { headEl: HTMLElement; tailEl: HTMLElement } | null {
  const ownerDoc = pEl.ownerDocument;
  const walker = ownerDoc.createTreeWalker(pEl, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  let traversed = 0;
  let targetNode: Text | null = null;
  let localOffset = 0;

  while ((node = walker.nextNode())) {
    const t = node as Text;
    const len = (t.nodeValue ?? "").length;
    if (traversed + len >= charOffset) {
      targetNode = t;
      localOffset = Math.max(0, charOffset - traversed);
      break;
    }
    traversed += len;
  }

  if (!targetNode) return null;

  const headRange = ownerDoc.createRange();
  headRange.setStart(pEl, 0);
  headRange.setEnd(targetNode, localOffset);

  const tailRange = ownerDoc.createRange();
  tailRange.setStart(targetNode, localOffset);
  tailRange.setEnd(pEl, pEl.childNodes.length);

  const headEl = ownerDoc.createElement("p");
  const tailEl = ownerDoc.createElement("p");
  Array.from(pEl.attributes).forEach((attr) => {
    headEl.setAttribute(attr.name, attr.value);
    tailEl.setAttribute(attr.name, attr.value);
  });

  headEl.appendChild(headRange.cloneContents());
  tailEl.appendChild(tailRange.cloneContents());

  // Remove espaços soltos nas pontas do corte
  if (headEl.lastChild?.nodeType === Node.TEXT_NODE && headEl.lastChild.nodeValue) {
    headEl.lastChild.nodeValue = headEl.lastChild.nodeValue.replace(/\s+$/, "");
  }
  if (tailEl.firstChild?.nodeType === Node.TEXT_NODE && tailEl.firstChild.nodeValue) {
    tailEl.firstChild.nodeValue = tailEl.firstChild.nodeValue.replace(/^\s+/, "");
  }

  headEl.setAttribute("data-para-continued", "true");
  return { headEl, tailEl };
}

function spliceBlockHtmlSlice(
  fullHtml: string,
  sliceStart: number,
  sliceEnd: number,
  nextSliceHtml: string,
  sliceListTag?: "ol" | "ul",
  sliceKind?: "children" | "list" | "table" | "para-head" | "para-tail",
  sliceParentChildIndex?: number
): string {
  if (typeof window === "undefined") return fullHtml;
  const parser = new DOMParser();
  const parsed = parser.parseFromString(`<div>${fullHtml}</div>`, "text/html");
  const root = parsed.body.firstElementChild;
  if (!root) return nextSliceHtml;

  const targetIdx = sliceParentChildIndex ?? 0;

  if (
    (sliceKind === "para-head" || sliceKind === "para-tail") &&
    root.children[targetIdx] &&
    root.children[targetIdx].tagName === "P"
  ) {
    const origP = root.children[targetIdx];
    const splitAt = sliceKind === "para-head" ? sliceEnd : sliceStart;
    const parts = splitParagraphElementAtChar(origP, splitAt);
    const editedDoc = parser.parseFromString(`<div>${nextSliceHtml}</div>`, "text/html");
    const editedP = editedDoc.body.firstElementChild?.querySelector("p");
    const editedInner = editedP
      ? editedP.innerHTML.trim()
      : (editedDoc.body.firstElementChild?.innerHTML ?? "").trim();

    if (parts) {
      const mergedP = parsed.createElement("p");
      Array.from(origP.attributes).forEach((attr) => {
        if (attr.name !== "data-para-continued") {
          mergedP.setAttribute(attr.name, attr.value);
        }
      });
      if (sliceKind === "para-head") {
        const tailInner = parts.tailEl.innerHTML.trim();
        mergedP.innerHTML = [editedInner, tailInner].filter(Boolean).join(" ");
      } else {
        const headInner = parts.headEl.innerHTML.trim();
        mergedP.innerHTML = [headInner, editedInner].filter(Boolean).join(" ");
      }
      const children = Array.from(root.children);
      const before = children.slice(0, targetIdx).map((el) => el.outerHTML).join("\n");
      const after = children.slice(targetIdx + 1).map((el) => el.outerHTML).join("\n");
      return [before, mergedP.outerHTML, after].filter(Boolean).join("\n");
    }
  }

  if (
    (sliceKind === "table") &&
    root.children[targetIdx] &&
    root.children[targetIdx].tagName === "TABLE"
  ) {
    const tblEl = root.children[targetIdx];
    const allRows = Array.from(tblEl.querySelectorAll("tr"));
    const theadRow =
      tblEl.querySelector("thead tr") ??
      (allRows[0]?.querySelector("th") ? allRows[0] : null);
    const bodyRows = theadRow ? allRows.filter((r) => r !== theadRow) : allRows;

    const editedDoc = parser.parseFromString(`<div>${nextSliceHtml}</div>`, "text/html");
    const editedTbl = editedDoc.body.firstElementChild?.querySelector("table");
    if (!editedTbl) return fullHtml;

    const editedAllRows = Array.from(editedTbl.querySelectorAll("tr"));
    const editedTheadRow =
      editedTbl.querySelector("thead tr") ??
      (theadRow && editedAllRows[0]?.querySelector("th") ? editedAllRows[0] : null);
    const editedBodyRows = editedTheadRow
      ? editedAllRows.filter((r) => r !== editedTheadRow)
      : editedAllRows;

    const rebuilt = parsed.createElement("table");
    Array.from(tblEl.attributes).forEach((attr) =>
      rebuilt.setAttribute(attr.name, attr.value)
    );
    const activeColgroup =
      editedTbl.querySelector(":scope > colgroup") ??
      tblEl.querySelector(":scope > colgroup");
    if (activeColgroup) {
      rebuilt.appendChild(activeColgroup.cloneNode(true));
    }
    const finalThead = editedTheadRow ?? theadRow;
    if (finalThead) {
      const th = parsed.createElement("thead");
      th.appendChild(finalThead.cloneNode(true));
      rebuilt.appendChild(th);
    }
    const tb = parsed.createElement("tbody");
    bodyRows.slice(0, sliceStart).forEach((r) => tb.appendChild(r.cloneNode(true)));
    editedBodyRows.forEach((r) => tb.appendChild(r.cloneNode(true)));
    bodyRows.slice(sliceEnd).forEach((r) => tb.appendChild(r.cloneNode(true)));
    rebuilt.appendChild(tb);

    if (sliceParentChildIndex === undefined && root.children.length === 1) {
      return rebuilt.outerHTML;
    }
    const children = Array.from(root.children);
    const before = children.slice(0, targetIdx).map((el) => el.outerHTML).join("\n");
    const after = children.slice(targetIdx + 1).map((el) => el.outerHTML).join("\n");
    return [before, rebuilt.outerHTML, after].filter(Boolean).join("\n");
  }

  if (
    sliceListTag &&
    root.children[targetIdx] &&
    root.children[targetIdx].tagName.toLowerCase() === sliceListTag
  ) {
    const listEl = root.children[targetIdx];
    const origItems = Array.from(listEl.children);
    const editedDoc = parser.parseFromString(`<div>${nextSliceHtml}</div>`, "text/html");
    const editedList = editedDoc.body.firstElementChild?.querySelector(sliceListTag);
    const editedItems = editedList ? Array.from(editedList.children) : [];

    const rebuilt = parsed.createElement(sliceListTag);
    Array.from(listEl.attributes).forEach((attr) =>
      rebuilt.setAttribute(attr.name, attr.value)
    );
    origItems.slice(0, sliceStart).forEach((li) => rebuilt.appendChild(li.cloneNode(true)));
    editedItems.forEach((li) => rebuilt.appendChild(li.cloneNode(true)));
    origItems.slice(sliceEnd).forEach((li) => rebuilt.appendChild(li.cloneNode(true)));

    if (sliceParentChildIndex === undefined && root.children.length === 1) {
      return rebuilt.outerHTML;
    }
    const children = Array.from(root.children);
    const before = children.slice(0, targetIdx).map((el) => el.outerHTML).join("\n");
    const after = children.slice(targetIdx + 1).map((el) => el.outerHTML).join("\n");
    return [before, rebuilt.outerHTML, after].filter(Boolean).join("\n");
  }

  const children = Array.from(root.children);
  const before = children
    .slice(0, sliceStart)
    .map((el) => el.outerHTML)
    .join("\n");
  const after = children
    .slice(sliceEnd)
    .map((el) => el.outerHTML)
    .join("\n");
  return [before, nextSliceHtml, after].filter(Boolean).join("\n");
}

function createMeasurementNodeForBlock(block: DiagramadorBlock, overrideHtml?: string): HTMLElement {
  const wrapper = document.createElement("div");
  if (block.spanAllColumns) {
    wrapper.style.columnSpan = "all";
    wrapper.className = "gazette-span-all";
  }

  if (block.type === "section-box") {
    wrapper.className = `${wrapper.className} gazette-header-box mb-2.5 flex min-h-[34px] flex-col border-[1.5px] border-black px-2 py-1.5 text-center`.trim();
    wrapper.style.breakInside = "avoid";
    if (block.customFontFamily) wrapper.style.fontFamily = getFontStack(block.customFontFamily);
    if (block.customFontSizePt) wrapper.style.fontSize = `${block.customFontSizePt}pt`;
    const t = document.createElement("div");
    t.className = "text-[1.02em] font-bold uppercase leading-tight";
    t.textContent = block.title || "PREFEITURA MUNICIPAL";
    wrapper.appendChild(t);
    if (block.subtitle) {
      const s = document.createElement("div");
      s.className = "mt-0.5 text-[0.95em] font-bold uppercase leading-tight";
      s.textContent = block.subtitle;
      wrapper.appendChild(s);
    }
    return wrapper;
  }

  if (block.type === "act-category") {
    wrapper.className = `${wrapper.className} gazette-header-box mb-2 flex min-h-[28px] flex-col border border-black px-2 py-1 text-center text-[0.98em] font-bold uppercase leading-tight`.trim();
    wrapper.style.breakInside = "avoid";
    if (block.customFontFamily) wrapper.style.fontFamily = getFontStack(block.customFontFamily);
    if (block.customFontSizePt) wrapper.style.fontSize = `${block.customFontSizePt}pt`;
    wrapper.textContent = block.title || "DECRETO";
    return wrapper;
  }

  wrapper.className = wrapper.className.trim();
  if (block.customLineHeight !== undefined) {
    wrapper.style.setProperty("--gazette-line-height", String(block.customLineHeight));
    wrapper.style.lineHeight = String(block.customLineHeight);
  }
  if (block.customParaGapPx !== undefined) {
    wrapper.style.setProperty("--gazette-para-gap", `${block.customParaGapPx}px`);
  }
  wrapper.innerHTML = overrideHtml ?? block.html;
  if (block.imageWidthPercent && block.imageWidthPercent < 100) {
    wrapper.querySelectorAll("img").forEach((img) => {
      img.style.width = `${block.imageWidthPercent}%`;
      img.style.marginLeft = "auto";
      img.style.marginRight = "auto";
    });
  }
  return wrapper;
}

function getFontStack(fontFamily: DiagramadorDocument["settings"]["fontFamily"]): string {
  switch (fontFamily) {
    case "Calibri":
      return 'Calibri, "Carlito", "Segoe UI", Arial, sans-serif';
    case "Arial":
      return 'Arial, "Helvetica Neue", Helvetica, sans-serif';
    case "Times New Roman":
      return '"Times New Roman", Times, Georgia, serif';
  }
}

function DefaultCrestSvg({ size = 180, light = true }: { size?: number; light?: boolean }) {
  return (
    <svg
      width={size}
      height={size * 1.08}
      viewBox="0 0 200 216"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Brasão Oficial"
    >
      {/* Coroa mural estilizada */}
      <path
        d="M52 46H148V30H134V38H120V26H104V38H96V26H80V38H66V30H52V46Z"
        fill={light ? "#FFFFFF" : "#18181B"}
        fillOpacity={light ? "0.95" : "0.9"}
      />
      <rect
        x="48"
        y="46"
        width="104"
        height="8"
        rx="2"
        fill={light ? "#FFFFFF" : "#18181B"}
        fillOpacity={light ? "0.95" : "0.9"}
      />
      {/* Escudo */}
      <path
        d="M46 60H154V126C154 159 128 182 100 194C72 182 46 159 46 126V60Z"
        fill={light ? "rgba(255,255,255,0.14)" : "#F4F4F5"}
        stroke={light ? "#FFFFFF" : "#18181B"}
        strokeWidth="4"
      />
      {/* Faixas internas */}
      <path
        d="M48 62H152V96H48V62Z"
        fill={light ? "#D92626" : "#27272A"}
        fillOpacity={light ? "0.92" : "0.14"}
      />
      <path
        d="M48 96H152V134H48V96Z"
        fill={light ? "#0A5FA3" : "#27272A"}
        fillOpacity={light ? "0.95" : "0.08"}
      />
      <path
        d="M48 134H152V144C149 166 125 182 100 192C75 182 51 166 48 144V134Z"
        fill={light ? "#168A43" : "#27272A"}
        fillOpacity={light ? "0.92" : "0.18"}
      />
      <line x1="48" y1="96" x2="152" y2="96" stroke={light ? "#FFFFFF" : "#18181B"} strokeWidth="2.5" />
      <line x1="48" y1="134" x2="152" y2="134" stroke={light ? "#FACC15" : "#18181B"} strokeWidth="3" />
      <text
        x="100"
        y="86"
        textAnchor="middle"
        fill={light ? "#FFFFFF" : "#18181B"}
        fontSize="18"
        fontWeight="700"
        fontFamily="Georgia, serif"
      >
        IHS
      </text>
      <text
        x="100"
        y="123"
        textAnchor="middle"
        fill={light ? "#FFFFFF" : "#18181B"}
        fontSize="26"
        fontWeight="800"
        fontFamily="Georgia, serif"
      >
        P.I.
      </text>
      {/* Listel */}
      <path
        d="M34 176C58 196 142 196 166 176L160 198C136 212 64 212 40 198L34 176Z"
        fill={light ? "#FFFFFF" : "#18181B"}
      />
      <text
        x="100"
        y="198"
        textAnchor="middle"
        fill={light ? "#0B63A8" : "#FFFFFF"}
        fontSize="14"
        fontWeight="800"
        letterSpacing="1.6"
        fontFamily="Calibri, Arial, sans-serif"
      >
        ITAGUAÍ
      </text>
    </svg>
  );
}

function RunningHeader({
  doc,
  fontStack,
}: {
  doc: DiagramadorDocument;
  fontStack: string;
}) {
  const { metadata, settings } = doc;
  const editionLabel = metadata.editionType.trim()
    ? `Edição nº ${metadata.editionNumber} - ${metadata.editionType.trim()}`
    : `Edição nº ${metadata.editionNumber}`;
  const headerFontSize = settings.runningHeaderSizePt ?? 8.5;
  const headerCrestPx = settings.runningHeaderCrestPx ?? 20;
  const headerAlign = settings.runningHeaderAlign ?? "edges";

  return (
    <div style={{ fontFamily: fontStack }} className="mb-2 select-none">
      <div className="h-[2.5px] w-full bg-black" />
      <div
        style={{ fontSize: `${headerFontSize}pt` }}
        className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-1 text-black"
      >
        <span
          className={`truncate font-semibold ${
            headerAlign === "center-crest" ? "text-right" : "text-left"
          }`}
        >
          {metadata.journalShortName} - {editionLabel}
        </span>
        <div className="flex shrink-0 items-center justify-center px-1">
          {metadata.crestDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={metadata.crestDataUrl}
              alt="Brasão"
              style={{ height: `${headerCrestPx}px`, width: `${headerCrestPx}px` }}
              className="object-contain"
            />
          ) : (
            <DefaultCrestSvg size={headerCrestPx} light={false} />
          )}
        </div>
        <span
          className={`truncate font-medium ${
            headerAlign === "center-crest" ? "text-left" : "text-right"
          }`}
        >
          {metadata.yearLabel} - {metadata.dateLabel}
        </span>
      </div>
      <div className="h-[1px] w-full bg-black" />
    </div>
  );
}

function RunningFooter({
  doc,
  pageNumber,
  fontStack,
}: {
  doc: DiagramadorDocument;
  pageNumber: number | string;
  fontStack: string;
}) {
  return (
    <div style={{ fontFamily: fontStack }} className="mt-auto pt-2 select-none">
      <div className="h-[2px] w-full bg-black" />
      <div className="flex items-center justify-between pt-1 text-[8pt] text-black">
        <span className="w-10 font-bold">{typeof pageNumber === "number" && pageNumber % 2 === 0 ? pageNumber : ""}</span>
        <span className="text-center">
          Disponível para download em:{" "}
          <span className="font-semibold">{doc.metadata.downloadUrl}</span>
        </span>
        <span className="w-10 text-right font-bold">
          {typeof pageNumber === "string" || pageNumber % 2 !== 0 ? pageNumber : ""}
        </span>
      </div>
    </div>
  );
}

const EXEC_ROLE_LINE_REGEX =
  /^(Prefeit[oa]\b|Vice-Prefeit[oa]\b|Procurador|Controlador|Secret[áa]ri[oa]\b|Subsecret[áa]ri[oa]\b|Presidente\b|Procon\b|Diretor|Ouvidor|Chefe\b|Coordenador|Superintendente)/i;

interface ExecRoleEntry {
  roleLines: string[];
  nameLines: string[];
}

function parseExecutiveRoles(text: string): ExecRoleEntry[] {
  const rawLines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const entries: ExecRoleEntry[] = [];
  let current: ExecRoleEntry | null = null;

  for (const line of rawLines) {
    if (EXEC_ROLE_LINE_REGEX.test(line)) {
      if (current) entries.push(current);
      current = { roleLines: [line], nameLines: [] };
    } else if (!current) {
      current = { roleLines: [line], nameLines: [] };
    } else if (
      current.nameLines.length === 0 &&
      /^(Inova[çc][ãa]o|do Clima|Defesa Civil|e\s+|de\s+|da\s+|do\s+)/i.test(line)
    ) {
      // Continuação do nome de uma secretaria longa (ex.: "Inovação e Comunicação", "do Clima e Bem Estar Animal", "Defesa Civil e Trânsito")
      current.roleLines.push(line);
    } else {
      current.nameLines.push(line);
    }
  }

  if (current) entries.push(current);
  return entries;
}

function renderExecutiveEntries(
  entries: ExecRoleEntry[],
  density: 0 | 1 | 2 = 0
) {
  const entryClass =
    density === 2
      ? "mb-0.5 leading-[1.08]"
      : density === 1
      ? "mb-1 leading-[1.12]"
      : "mb-1.5 leading-[1.16]";

  return entries.map((entry, idx) => (
    <div key={idx} className={entryClass}>
      <div className="font-bold text-black">{entry.roleLines.join(" ")}</div>
      {entry.nameLines.map((nLine, nIdx) => (
        <div key={nIdx} className="font-normal text-black/90">
          {nLine}
        </div>
      ))}
    </div>
  ));
}

function ExpedienteColumns({
  expediente,
  bodySizePt,
  fontStack,
  layoutDepsKey,
  onUpdateExpediente,
}: {
  expediente: ExpedienteData;
  bodySizePt: number;
  fontStack: string;
  layoutDepsKey: string;
  onUpdateExpediente: (patch: Partial<ExpedienteData>) => void;
}) {
  const gridRef = useRef<HTMLDivElement | null>(null);
  const leftColRef = useRef<HTMLDivElement | null>(null);
  const rightStaticRef = useRef<HTMLDivElement | null>(null);

  const execEntries = useMemo(
    () => parseExecutiveRoles(expediente.executivo),
    [expediente.executivo]
  );

  const [layout, setLayout] = useState<{ splitAt: number; density: 0 | 1 | 2 }>(() => ({
    splitAt: Math.min(20, execEntries.length),
    density: 0,
  }));

  useLayoutEffect(() => {
    const gridEl = gridRef.current;
    const leftColEl = leftColRef.current;
    const rightStaticEl = rightStaticRef.current;
    if (!gridEl || !leftColEl || !rightStaticEl) return;

    const recalculate = () => {
      const availableHeight = gridEl.clientHeight;
      const colWidth = leftColEl.clientWidth;
      if (availableHeight <= 0 || colWidth <= 0) return;

      const safeHeight = Math.max(100, availableHeight - 8);
      const total = execEntries.length;

      const probe = document.createElement("div");
      probe.style.position = "absolute";
      probe.style.top = "0";
      probe.style.left = "0";
      probe.style.visibility = "hidden";
      probe.style.pointerEvents = "none";
      probe.style.width = `${colWidth}px`;
      probe.style.fontFamily = fontStack;
      probe.style.fontSize = `${bodySizePt}pt`;
      probe.style.textAlign = "center";
      gridEl.appendChild(probe);

      const measureOuterHeight = (el: HTMLElement): number => {
        const style = window.getComputedStyle(el);
        const mt = parseFloat(style.marginTop) || 0;
        const mb = parseFloat(style.marginBottom) || 0;
        return el.offsetHeight + mt + mb;
      };

      const baseRightStaticH = rightStaticEl.offsetHeight;
      let chosen: { splitAt: number; density: 0 | 1 | 2 } | null = null;
      let fallbackSplitAt = Math.min(total, 1);

      for (const density of [0, 1, 2] as const) {
        probe.textContent = "";

        const headingMbClass =
          density === 2 ? "mb-1" : density === 1 ? "mb-1.5" : "mb-2";
        const entryClass =
          density === 2
            ? "mb-0.5 leading-[1.08]"
            : density === 1
            ? "mb-1 leading-[1.12]"
            : "mb-1.5 leading-[1.16]";
        const rightExecGapPx = density === 2 ? 6 : density === 1 ? 8 : 10;

        const headingEl = document.createElement("h2");
        headingEl.className = `${headingMbClass} text-[8.5pt] font-extrabold uppercase tracking-wide text-black`;
        headingEl.textContent = "PODER EXECUTIVO MUNICIPAL";
        probe.appendChild(headingEl);
        const headingH = measureOuterHeight(headingEl);

        const entryHeights: number[] = [];
        for (const entry of execEntries) {
          const itemEl = document.createElement("div");
          itemEl.className = entryClass;
          const roleEl = document.createElement("div");
          roleEl.className = "font-bold text-black";
          roleEl.textContent = entry.roleLines.join(" ");
          itemEl.appendChild(roleEl);
          for (const nLine of entry.nameLines) {
            const nameEl = document.createElement("div");
            nameEl.className = "font-normal text-black/90";
            nameEl.textContent = nLine;
            itemEl.appendChild(nameEl);
          }
          probe.appendChild(itemEl);
          entryHeights.push(measureOuterHeight(itemEl));
        }

        const prefix: number[] = [0];
        for (let i = 0; i < total; i++) {
          prefix.push(prefix[i] + entryHeights[i]);
        }
        const totalExecH = prefix[total];

        const estimatedRightStaticH = Math.max(60, baseRightStaticH - density * 4);

        let maxLeft = 0;
        for (let k = 0; k <= total; k++) {
          if (headingH + prefix[k] <= safeHeight) {
            maxLeft = k;
          } else {
            break;
          }
        }
        if (density === 2) {
          fallbackSplitAt = Math.max(1, maxLeft);
        }

        // Escolhe o melhor ponto de divisão onde AMBAS as colunas cabem sem corte e ficam visualmente equilibradas
        let bestK = -1;
        let bestScore = Infinity;

        for (let k = 0; k <= maxLeft; k++) {
          const leftH = headingH + prefix[k];
          const rightExecH = totalExecH - prefix[k];
          const rightH =
            rightExecH + (k < total ? rightExecGapPx : 0) + estimatedRightStaticH;

          if (rightH <= safeHeight) {
            // Prefere coluna esquerda igual ou levemente mais cheia que a direita (padrão editorial)
            const diff = Math.abs(leftH - rightH);
            const penalty = leftH < rightH ? 18 : 0;
            const score = diff + penalty;
            if (score < bestScore) {
              bestScore = score;
              bestK = k;
            }
          }
        }

        if (bestK !== -1) {
          chosen = { splitAt: bestK, density };
          break;
        }
      }

      if (probe.parentNode === gridEl) {
        gridEl.removeChild(probe);
      }

      const next = chosen ?? { splitAt: fallbackSplitAt, density: 2 as const };
      setLayout((prev) =>
        prev.splitAt === next.splitAt && prev.density === next.density ? prev : next
      );
    };

    recalculate();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => recalculate());
      observer.observe(gridEl);
    }

    return () => {
      observer?.disconnect();
    };
  }, [
    execEntries,
    expediente.legislativo,
    expediente.expediente,
    expediente.ouvidoria,
    bodySizePt,
    fontStack,
    layoutDepsKey,
  ]);

  const splitAt = Math.min(layout.splitAt, execEntries.length);
  const leftExec = execEntries.slice(0, splitAt);
  const rightExec = execEntries.slice(splitAt);

  const leadingClass =
    layout.density === 2
      ? "leading-[1.08]"
      : layout.density === 1
      ? "leading-[1.12]"
      : "leading-[1.16]";
  const headingMbClass =
    layout.density === 2 ? "mb-1" : layout.density === 1 ? "mb-1.5" : "mb-2";
  const sectionMbClass =
    layout.density === 2 ? "mb-1.5" : layout.density === 1 ? "mb-2" : "mb-2.5";

  return (
    <div
      ref={gridRef}
      className={`relative grid min-h-0 flex-1 grid-cols-2 gap-x-8 overflow-hidden text-center ${leadingClass}`}
      style={{ fontSize: `${bodySizePt}pt` }}
    >
      {/* Coluna Esquerda: Poder Executivo Municipal */}
      <div ref={leftColRef} className="flex min-h-0 flex-col">
        <h2
          className={`${headingMbClass} text-[8.5pt] font-extrabold uppercase tracking-wide text-black`}
        >
          PODER EXECUTIVO MUNICIPAL
        </h2>
        <div>{renderExecutiveEntries(leftExec, layout.density)}</div>
      </div>

      {/* Coluna Direita: Continuação do Executivo + Legislativo + Expediente (cinza) + Ouvidoria */}
      <div className="flex min-h-0 flex-col">
        {rightExec.length > 0 && (
          <div className={sectionMbClass}>
            {renderExecutiveEntries(rightExec, layout.density)}
          </div>
        )}

        <div ref={rightStaticRef}>
          {/* Poder Legislativo Municipal */}
          <div className={sectionMbClass}>
            <h2 className="mb-1 text-[8.5pt] font-extrabold uppercase tracking-wide text-black">
              PODER LEGISLATIVO MUNICIPAL
            </h2>
            <div
              key={`exp-leg-${expediente.legislativo.length}`}
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) =>
                onUpdateExpediente({
                  legislativo: e.currentTarget.innerText.trim(),
                })
              }
              className="cursor-text rounded p-0.5 text-black/95 outline-none transition hover:bg-blue-50/40 focus:bg-blue-50/50 focus:ring-1 focus:ring-primary/50 print:hover:bg-transparent"
              title="Clique para editar o Poder Legislativo diretamente"
            >
              {renderFormattedExpedienteLines(expediente.legislativo, "colon")}
            </div>
          </div>

          {/* Caixa cinza clara do Expediente (fiel ao 1550.pdf) */}
          <div
            className={`${sectionMbClass} bg-zinc-100 px-3 py-2`}
            style={{
              WebkitPrintColorAdjust: "exact",
              printColorAdjust: "exact",
            }}
          >
            <h2 className="mb-1 text-[8.5pt] font-extrabold uppercase tracking-wide text-black">
              EXPEDIENTE
            </h2>
            <div
              key={`exp-main-${expediente.expediente.length}`}
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) =>
                onUpdateExpediente({
                  expediente: e.currentTarget.innerText.trim(),
                })
              }
              className="cursor-text rounded p-0.5 text-black/95 outline-none transition hover:bg-white/60 focus:bg-white/80 focus:ring-1 focus:ring-primary/50 print:hover:bg-transparent"
              title="Clique para editar o Expediente diretamente"
            >
              {renderFormattedExpedienteLines(expediente.expediente, "expediente")}
            </div>
          </div>

          {/* Ouvidoria */}
          <div>
            <h2 className="mb-1 text-[8.5pt] font-extrabold uppercase tracking-wide text-black">
              OUVIDORIA
            </h2>
            <div
              key={`exp-ouv-${expediente.ouvidoria.length}`}
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) =>
                onUpdateExpediente({
                  ouvidoria: e.currentTarget.innerText.trim(),
                })
              }
              className="cursor-text rounded p-0.5 text-black/95 outline-none transition hover:bg-blue-50/40 focus:bg-blue-50/50 focus:ring-1 focus:ring-primary/50 print:hover:bg-transparent"
              title="Clique para editar a Ouvidoria diretamente"
            >
              {renderFormattedExpedienteLines(expediente.ouvidoria, "ouvidoria")}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function renderFormattedExpedienteLines(
  text: string,
  mode: "colon" | "expediente" | "ouvidoria"
) {
  const blocks = text.split(/\n{2,}/);
  return blocks.map((block, bIdx) => {
    const lines = block.split("\n").filter((l) => l.trim().length > 0);
    if (lines.length === 0) return null;

    if (mode === "colon") {
      return (
        <div key={bIdx} className="mb-1.5">
          {lines.map((line, lIdx) => {
            const trimmed = line.trim();
            if (/^(MESA DIRETORA|PLEN[ÁA]RIO)$/i.test(trimmed)) {
              return (
                <div key={lIdx} className="mt-1 mb-0.5 font-bold uppercase text-black">
                  {trimmed}
                </div>
              );
            }
            const colonIdx = line.indexOf(":");
            if (colonIdx > 0 && colonIdx < 28) {
              const label = line.slice(0, colonIdx + 1);
              const rest = line.slice(colonIdx + 1);
              return (
                <div key={lIdx}>
                  <strong className="font-bold text-black">{label}</strong>
                  <span>{rest}</span>
                </div>
              );
            }
            return <div key={lIdx}>{line}</div>;
          })}
        </div>
      );
    }

    if (mode === "ouvidoria") {
      return (
        <div key={bIdx} className="mb-1">
          {lines.map((line, lIdx) => {
            const isBold = /^Ouvidor/i.test(line.trim());
            return (
              <div key={lIdx} className={isBold ? "font-bold text-black" : ""}>
                {line}
              </div>
            );
          })}
        </div>
      );
    }

    // expediente
    return (
      <div key={bIdx} className="mb-1.5">
        {lines.map((line, lIdx) => {
          const isBold =
            /^(Jornal Oficial|Dispon[íi]vel para download|Secretaria Municipal)/i.test(
              line.trim()
            );
          return (
            <div key={lIdx} className={isBold ? "font-bold text-black" : ""}>
              {line}
            </div>
          );
        })}
      </div>
    );
  });
}

export function A4Preview({
  doc,
  zoom,
  viewMode = "single",
  spellCheckEnabled = true,
  highlightedBlockId = null,
  selectedBlockId,
  onSelectBlock,
  onUpdateBlock,
  onDeleteBlock,
  onMergeBlockWithNext,
  onOpenSuperEditor,
  onInsertCalhauAfter,
  mergeableBlockIds,
  onReorderBlock,
  onUpdateMetadata,
  onUpdateExpediente,
  onPageCountChange,
  onBlockPagesChange,
}: A4PreviewProps) {
  const [draggingBlockId, setDraggingBlockId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    blockId: string;
    position: "before" | "after";
  } | null>(null);

  const handleDragStartForBlock = (blockId: string, e: React.DragEvent) => {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", blockId);
    setDraggingBlockId(blockId);
  };

  const handleDragOverForBlock = (blockId: string, e: React.DragEvent) => {
    if (!draggingBlockId || draggingBlockId === blockId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const pos: "before" | "after" =
      e.clientY < rect.top + rect.height / 2 ? "before" : "after";
    setDropTarget((prev) =>
      prev && prev.blockId === blockId && prev.position === pos
        ? prev
        : { blockId, position: pos }
    );
  };

  const handleDropForBlock = (blockId: string, e: React.DragEvent) => {
    e.preventDefault();
    const sourceId = draggingBlockId || e.dataTransfer.getData("text/plain");
    if (sourceId && sourceId !== blockId && onReorderBlock) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const pos: "before" | "after" =
        dropTarget && dropTarget.blockId === blockId
          ? dropTarget.position
          : e.clientY < rect.top + rect.height / 2
          ? "before"
          : "after";
      onReorderBlock(sourceId, blockId, pos);
    }
    setDraggingBlockId(null);
    setDropTarget(null);
  };

  const handleDragEndForBlock = () => {
    setDraggingBlockId(null);
    setDropTarget(null);
  };
  const { metadata, settings, expediente, blocks } = doc;
  const fontStack = getFontStack(settings.fontFamily);
  const editionLine = metadata.editionType.trim()
    ? `Edição nº ${metadata.editionNumber} - ${metadata.editionType.trim()}`
    : `Edição nº ${metadata.editionNumber}`;

  const contentStartPage =
    1 + (settings.includeCover ? 1 : 0) + (settings.includeExpediente ? 1 : 0);

  const marginV = settings.marginVerticalMm ?? settings.marginMm;
  const marginH = settings.marginHorizontalMm ?? settings.marginMm;
  const innerWidthMm = Math.max(120, 210 - marginH * 2);
  // Altura útil exata da folha A4 descontando margens + cabeçalho real + rodapé real (com folga segura para nunca cortar a última linha)
  const headerCrestMm = Math.max(5, Math.ceil((settings.runningHeaderCrestPx ?? 20) * 0.265));
  const headerFooterReserveMm = Math.round(headerCrestMm + 16);
  const usableHeightMm = Math.max(175, 297 - marginV * 2 - headerFooterReserveMm);
  // Em 2 ou 3 colunas, limita cada imagem de PDF com folga para caber sempre 2 por coluna (= 4 por página em 2 colunas)
  const pdfMaxHeightMm =
    settings.columns === 1
      ? Math.max(160, usableHeightMm - 6)
      : Math.max(80, Math.floor((usableHeightMm - 16) / 2));

  const measurerRef = useRef<HTMLDivElement | null>(null);
  const [paginatedPages, setPaginatedPages] = useState<PaginatedItem[][]>(() => [
    blocks.map((block) => ({ block, sliceKey: block.id })),
  ]);

  // Paginador real por altura A4: enche Coluna 1 -> pula para Coluna 2 (e 3) -> flui parágrafos entre páginas sem deixar buracos
  useEffect(() => {
    let cancelled = false;
    // Se o usuário está digitando texto dentro da folha A4, espera 1.5s de pausa antes de repaginar
    // (clicar em botões de redimensionar PDF/Calhau repagina imediatamente em 220ms)
    const activeEl = typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
    const isTypingInA4 = Boolean(
      activeEl &&
        activeEl.isContentEditable &&
        activeEl.closest(".gazette-content")
    );
    const delayMs = isTypingInA4 ? 1500 : 220;

    const timer = window.setTimeout(() => {
      void (async () => {
        const measurer = measurerRef.current;
        if (!measurer || blocks.length === 0) {
          if (!cancelled) {
            setPaginatedPages([blocks.map((block) => ({ block, sliceKey: block.id }))]);
          }
          return;
        }

        // Pré-decodifica todas as imagens (PDFs inseridos) para medição 100% precisa
        const allNodes = blocks.map((b) => createMeasurementNodeForBlock(b));
        const decodePromises: Promise<void>[] = [];
        for (const node of allNodes) {
          node.querySelectorAll("img").forEach((img) => {
            if (typeof img.decode === "function") {
              decodePromises.push(img.decode().catch(() => {}));
            }
          });
        }
        if (decodePromises.length > 0) {
          await Promise.all(decodePromises);
        }
        if (cancelled || !measurerRef.current) return;

        const pages: PaginatedItem[][] = [];
        let currentPage: PaginatedItem[] = [];
        measurer.textContent = "";

        const hasOverflow = () => {
          if (settings.columns === 1) {
            return measurer.scrollHeight > measurer.clientHeight + 3;
          }
          // Em multi-coluna, qualquer conteúdo que vaze para uma coluna extra ultrapassa clientWidth + gap (~18px+).
          // Limiar baixo (16px) garante que mesmo uma linha curta na Coluna 3 seja detectada e nunca engolida pelo overflow-hidden.
          if (measurer.scrollWidth > measurer.clientWidth + 16) {
            return true;
          }
          // Blocos em largura total (column-span: all, ex.: PDFs/tabelas largas) empilham verticalmente
          // e estouram scrollHeight / bottom em vez de criar uma 3ª coluna horizontal.
          if (measurer.querySelector(".gazette-span-all")) {
            if (measurer.scrollHeight > measurer.clientHeight + 3) {
              return true;
            }
            const lastChild = measurer.lastElementChild as HTMLElement | null;
            if (lastChild) {
              const mRect = measurer.getBoundingClientRect();
              const cRect = lastChild.getBoundingClientRect();
              if (cRect.bottom > mRect.bottom + 3) {
                return true;
              }
            }
          }
          return false;
        };

        const isShortHeadingBlock = (b: DiagramadorBlock): boolean => {
          if (b.type === "section-box" || b.type === "act-category") return true;
          if (
            b.type === "act-content" &&
            !b.html.includes("<img") &&
            !b.html.includes("<ul") &&
            !b.html.includes("<ol")
          ) {
            const plain = b.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
            if (b.html.includes("<table")) {
              const tdCount = (b.html.match(/<t[dh]\b/gi) || []).length;
              return tdCount <= 2 && plain.length > 0 && plain.length <= 150;
            }
            const isUpperHeading =
              plain.length > 0 &&
              plain.length <= 90 &&
              plain === plain.toUpperCase() &&
              /[A-ZÀ-Ú]{4,}/.test(plain);
            const isActHeading =
              plain.length <= 100 &&
              /^(NOTIFICA[ÇC][ÃA]O|PORTARIA|DECRETO|LEI|RESOLU[ÇC][ÃA]O|EDITAL|ANEXO|EXTRATO|AVISO)\b/i.test(
                plain
              );
            return isUpperHeading || isActHeading;
          }
          return false;
        };

        const itemHasVisibleContent = (item: PaginatedItem): boolean => {
          const b = item.block;
          if (b.type === "section-box" || b.type === "act-category") {
            return Boolean((b.title || "").trim() || (b.subtitle || "").trim());
          }
          const html = item.sliceHtml ?? b.html;
          if (html.includes("<img") || html.includes("<table")) return true;
          const plain = html
            .replace(/<[^>]+>/g, "")
            .replace(/&nbsp;/gi, " ")
            .trim();
          return plain.length > 0;
        };

        const htmlParser = new DOMParser();
        const queue: PaginatedItem[] = blocks
          .map((block) => ({
            block,
            sliceKey: block.id,
          }))
          .filter(itemHasVisibleContent);

        let safetySteps = 0;
        const MAX_STEPS = 20000;

        while (queue.length > 0 && safetySteps < MAX_STEPS) {
          safetySteps++;
          const item = queue.shift()!;
          const { block } = item;
          const itemHtml = item.sliceHtml ?? block.html;
          const node = createMeasurementNodeForBlock(block, itemHtml);

          // Quebra manual de página solicitada pelo usuário antes deste bloco (apenas na primeira fatia)
          if (block.pageBreakBefore && !item.sliceHtml && currentPage.length > 0) {
            pages.push(currentPage);
            currentPage = [];
            measurer.textContent = "";
          }

          measurer.appendChild(node);

          if (hasOverflow()) {
            if (node.parentNode === measurer) {
              measurer.removeChild(node);
            }

            // Tenta fatiar blocos de texto, listas ou tabelas grandes (inclusive se houver imagem/PDF junto com outros parágrafos)
            const canSliceAct = block.type === "act-content" && !block.spanAllColumns;

            if (canSliceAct) {
              const parsed = htmlParser.parseFromString(`<div>${itemHtml}</div>`, "text/html");
              const root = parsed.body.firstElementChild;
              const childEls = root ? Array.from(root.children) : [];
              const baseOffset = item.sliceStart ?? 0;

              // Caso 0: bloco é uma tabela multi-linhas -> flui linha por linha (<tr>) entre páginas!
              if (
                childEls.length === 1 &&
                childEls[0].tagName === "TABLE" &&
                !childEls[0].classList.contains("gazette-header-box")
              ) {
                const tblEl = childEls[0];
                const allRows = Array.from(tblEl.querySelectorAll("tr"));
                const theadRow =
                  tblEl.querySelector("thead tr") ??
                  (allRows[0]?.querySelector("th") ? allRows[0] : null);
                const bodyRows = theadRow
                  ? allRows.filter((r) => r !== theadRow)
                  : allRows;

                if (bodyRows.length >= 2) {
                  const probeTbl = document.createElement("table");
                  Array.from(tblEl.attributes).forEach((attr) =>
                    probeTbl.setAttribute(attr.name, attr.value)
                  );
                  const origColgroup = tblEl.querySelector(":scope > colgroup");
                  if (origColgroup) {
                    probeTbl.appendChild(origColgroup.cloneNode(true));
                  }
                  if (theadRow) {
                    const th = document.createElement("thead");
                    th.appendChild(theadRow.cloneNode(true));
                    probeTbl.appendChild(th);
                  }
                  const probeBody = document.createElement("tbody");
                  probeTbl.appendChild(probeBody);
                  measurer.appendChild(probeTbl);

                  let fitRows = 0;
                  for (let r = 0; r < bodyRows.length; r++) {
                    const cloneRow = bodyRows[r].cloneNode(true) as HTMLElement;
                    probeBody.appendChild(cloneRow);
                    if (hasOverflow()) {
                      if (cloneRow.parentNode === probeBody) {
                        probeBody.removeChild(cloneRow);
                      }
                      break;
                    }
                    fitRows++;
                  }

                  if (probeTbl.parentNode === measurer) {
                    measurer.removeChild(probeTbl);
                  }

                  if (fitRows === 0 && currentPage.length === 0) {
                    fitRows = 1;
                  }

                  // Evita deixar apenas 1 linha órfã (ex.: linha "TOTAIS") sozinha no topo da página seguinte
                  if (bodyRows.length >= 3 && fitRows === bodyRows.length - 1) {
                    fitRows = bodyRows.length - 2;
                  }

                  if (fitRows >= 1 && fitRows < bodyRows.length) {
                    const buildTableSlice = (from: number, to: number): string => {
                      const t = document.createElement("table");
                      Array.from(tblEl.attributes).forEach((attr) =>
                        t.setAttribute(attr.name, attr.value)
                      );
                      if (origColgroup) {
                        t.appendChild(origColgroup.cloneNode(true));
                      }
                      if (theadRow) {
                        const th = document.createElement("thead");
                        th.appendChild(theadRow.cloneNode(true));
                        t.appendChild(th);
                      }
                      const tb = document.createElement("tbody");
                      bodyRows
                        .slice(from, to)
                        .forEach((row) => tb.appendChild(row.cloneNode(true)));
                      t.appendChild(tb);
                      return t.outerHTML;
                    };

                    const part1Html = buildTableSlice(0, fitRows);
                    const part2Html = buildTableSlice(fitRows, bodyRows.length);
                    const parentPrefix =
                      item.sliceParentChildIndex !== undefined
                        ? `c${item.sliceParentChildIndex}-`
                        : "";

                    currentPage.push({
                      block,
                      sliceKey: `${block.id}-${parentPrefix}t${baseOffset}-${baseOffset + fitRows}`,
                      sliceHtml: part1Html,
                      sliceKind: "table",
                      sliceStart: baseOffset,
                      sliceEnd: baseOffset + fitRows,
                      sliceParentChildIndex: item.sliceParentChildIndex,
                    });
                    pages.push(currentPage);
                    currentPage = [];
                    measurer.textContent = "";

                    queue.unshift({
                      block,
                      sliceKey: `${block.id}-${parentPrefix}t${baseOffset + fitRows}-${baseOffset + bodyRows.length}`,
                      sliceHtml: part2Html,
                      sliceKind: "table",
                      sliceStart: baseOffset + fitRows,
                      sliceEnd: baseOffset + bodyRows.length,
                      sliceParentChildIndex: item.sliceParentChildIndex,
                    });
                    continue;
                  }
                }
              }

              // Caso A: bloco é uma lista longa (<ol> ou <ul>) -> flui item por item (<li>) mantendo numeração
              if (
                childEls.length === 1 &&
                (childEls[0].tagName === "OL" || childEls[0].tagName === "UL")
              ) {
                const listEl = childEls[0];
                const listTag = listEl.tagName.toLowerCase() as "ol" | "ul";
                const listItems = Array.from(listEl.children);
                const initialStart =
                  listTag === "ol"
                    ? Math.max(1, parseInt(listEl.getAttribute("start") || "1", 10) || 1)
                    : 1;

                if (listItems.length >= 2) {
                  const probeList = document.createElement(listTag);
                  Array.from(listEl.attributes).forEach((attr) =>
                    probeList.setAttribute(attr.name, attr.value)
                  );
                  measurer.appendChild(probeList);

                  let fitCount = 0;
                  for (let c = 0; c < listItems.length; c++) {
                    const clone = listItems[c].cloneNode(true) as HTMLElement;
                    probeList.appendChild(clone);
                    if (hasOverflow()) {
                      if (clone.parentNode === probeList) {
                        probeList.removeChild(clone);
                      }
                      break;
                    }
                    fitCount++;
                  }

                  if (probeList.parentNode === measurer) {
                    measurer.removeChild(probeList);
                  }

                  // Se a página está vazia e nem o 1º item coube, força ao menos 1 item para evitar loop infinito
                  if (fitCount === 0 && currentPage.length === 0) {
                    fitCount = 1;
                  }

                  if (fitCount >= 1 && fitCount < listItems.length) {
                    const buildListSlice = (from: number, to: number): string => {
                      const l = document.createElement(listTag);
                      Array.from(listEl.attributes).forEach((attr) =>
                        l.setAttribute(attr.name, attr.value)
                      );
                      if (listTag === "ol" && initialStart + from > 1) {
                        l.setAttribute("start", String(initialStart + from));
                      }
                      listItems
                        .slice(from, to)
                        .forEach((li) => l.appendChild(li.cloneNode(true)));
                      return l.outerHTML;
                    };

                    const part1Html = buildListSlice(0, fitCount);
                    const part2Html = buildListSlice(fitCount, listItems.length);
                    const parentPrefix =
                      item.sliceParentChildIndex !== undefined
                        ? `c${item.sliceParentChildIndex}-`
                        : "";

                    currentPage.push({
                      block,
                      sliceKey: `${block.id}-${parentPrefix}l${baseOffset}-${baseOffset + fitCount}`,
                      sliceHtml: part1Html,
                      sliceKind: "list",
                      sliceStart: baseOffset,
                      sliceEnd: baseOffset + fitCount,
                      sliceListTag: listTag,
                      sliceParentChildIndex: item.sliceParentChildIndex,
                    });
                    pages.push(currentPage);
                    currentPage = [];
                    measurer.textContent = "";

                    queue.unshift({
                      block,
                      sliceKey: `${block.id}-${parentPrefix}l${baseOffset + fitCount}-${baseOffset + listItems.length}`,
                      sliceHtml: part2Html,
                      sliceKind: "list",
                      sliceStart: baseOffset + fitCount,
                      sliceEnd: baseOffset + listItems.length,
                      sliceListTag: listTag,
                      sliceParentChildIndex: item.sliceParentChildIndex,
                    });
                    continue;
                  }
                }
              }

              // Caso B: bloco com 1 ou mais elementos (<p>, <ul>, <ol>, etc.) -> flui linha a linha até o final exato da coluna!
              if (childEls.length >= 1) {
                const probeWrapper = document.createElement("div");
                measurer.appendChild(probeWrapper);

                let fitCount = 0;
                for (let c = 0; c < childEls.length; c++) {
                  const clone = childEls[c].cloneNode(true) as HTMLElement;
                  probeWrapper.appendChild(clone);
                  if (hasOverflow()) {
                    if (clone.parentNode === probeWrapper) {
                      probeWrapper.removeChild(clone);
                    }
                    break;
                  }
                  fitCount++;
                }

                if (probeWrapper.parentNode === measurer) {
                  measurer.removeChild(probeWrapper);
                }

                // Se o elemento que causou overflow é uma tabela ou lista, NÃO fecha a página deixando branco!
                // Mantém o que já coube na página atual e desenrola essa tabela/lista para fatiar linha a linha / item a item.
                const overflowEl = childEls[fitCount];
                const isOverflowSliceable =
                  overflowEl &&
                  ((overflowEl.tagName === "TABLE" &&
                    !overflowEl.classList.contains("gazette-header-box")) ||
                    overflowEl.tagName === "OL" ||
                    overflowEl.tagName === "UL");

                if (childEls.length >= 2 && isOverflowSliceable) {
                  if (fitCount > 0) {
                    const part1Html = childEls
                      .slice(0, fitCount)
                      .map((el) => el.outerHTML)
                      .join("\n");
                    currentPage.push({
                      block,
                      sliceKey: `${block.id}-s${baseOffset}-${baseOffset + fitCount}`,
                      sliceHtml: part1Html,
                      sliceKind: "children",
                      sliceStart: baseOffset,
                      sliceEnd: baseOffset + fitCount,
                    });
                    measurer.appendChild(createMeasurementNodeForBlock(block, part1Html));
                  }

                  const toUnshift: PaginatedItem[] = [
                    {
                      block,
                      sliceKey: `${block.id}-u${baseOffset + fitCount}`,
                      sliceHtml: overflowEl.outerHTML,
                      sliceKind: "children",
                      sliceStart: 0,
                      sliceParentChildIndex: baseOffset + fitCount,
                    },
                  ];

                  if (fitCount + 1 < childEls.length) {
                    const restHtml = childEls
                      .slice(fitCount + 1)
                      .map((el) => el.outerHTML)
                      .join("\n");
                    toUnshift.push({
                      block,
                      sliceKey: `${block.id}-s${baseOffset + fitCount + 1}-${baseOffset + childEls.length}`,
                      sliceHtml: restHtml,
                      sliceKind: "children",
                      sliceStart: baseOffset + fitCount + 1,
                      sliceEnd: baseOffset + childEls.length,
                    });
                  }

                  queue.unshift(...toUnshift);
                  continue;
                }

                // Caso B2: o elemento que causou overflow é um parágrafo longo (<p>) e ainda há espaço útil no fim da página ->
                // divide o parágrafo por palavras entre esta página e a próxima (igual ao Word / InDesign, sem deixar buraco!)
                if (
                  overflowEl &&
                  overflowEl.tagName === "P" &&
                  !overflowEl.querySelector("img, table") &&
                  !(overflowEl as HTMLElement).style?.breakBefore
                ) {
                  const fullParaText = overflowEl.textContent ?? "";
                  // Fatia parágrafos a partir de ~70 caracteres (2+ linhas) para fechar as duas colunas rentes ao rodapé!
                  if (fullParaText.trim().length >= 70) {
                    const spaceOffsets: number[] = [];
                    const spRe = /\s+/g;
                    let m: RegExpExecArray | null;
                    while ((m = spRe.exec(fullParaText)) !== null) {
                      if (m.index > 18 && m.index < fullParaText.length - 18) {
                        spaceOffsets.push(m.index);
                      }
                    }

                    if (spaceOffsets.length >= 2) {
                      const testWrapper = document.createElement("div");
                      if (fitCount > 0) {
                        for (let k = 0; k < fitCount; k++) {
                          testWrapper.appendChild(childEls[k].cloneNode(true));
                        }
                      }
                      measurer.appendChild(testWrapper);

                      // Busca binária pelo maior prefixo de palavras que cabe sem estourar a página
                      let lo = 0;
                      let hi = spaceOffsets.length - 1;
                      let bestIdx = -1;

                      while (lo <= hi) {
                        const mid = (lo + hi) >> 1;
                        const splitPos = spaceOffsets[mid];
                        const parts = splitParagraphElementAtChar(overflowEl, splitPos);
                        if (!parts) break;
                        const probeP = parts.headEl.cloneNode(true) as HTMLElement;
                        testWrapper.appendChild(probeP);
                        const over = hasOverflow();
                        testWrapper.removeChild(probeP);

                        if (!over) {
                          bestIdx = mid;
                          lo = mid + 1;
                        } else {
                          hi = mid - 1;
                        }
                      }

                      if (testWrapper.parentNode === measurer) {
                        measurer.removeChild(testWrapper);
                      }

                      // Garante ao menos ~22 chars antes e ~22 chars depois (fecha linha a linha até o fim da coluna!)
                      if (bestIdx >= 0) {
                        const chosenOffset = spaceOffsets[bestIdx];
                        if (
                          chosenOffset >= 22 &&
                          fullParaText.length - chosenOffset >= 22
                        ) {
                          const finalParts = splitParagraphElementAtChar(
                            overflowEl,
                            chosenOffset
                          );
                          if (finalParts) {
                            if (fitCount > 0) {
                              const part1Html = childEls
                                .slice(0, fitCount)
                                .map((el) => el.outerHTML)
                                .join("\n");
                              currentPage.push({
                                block,
                                sliceKey: `${block.id}-s${baseOffset}-${baseOffset + fitCount}`,
                                sliceHtml: part1Html,
                                sliceKind: "children",
                                sliceStart: baseOffset,
                                sliceEnd: baseOffset + fitCount,
                              });
                            }

                            const paraChildIdx = baseOffset + fitCount;
                            currentPage.push({
                              block,
                              sliceKey: `${block.id}-ph${paraChildIdx}-${chosenOffset}`,
                              sliceHtml: finalParts.headEl.outerHTML,
                              sliceKind: "para-head",
                              sliceStart: 0,
                              sliceEnd: chosenOffset,
                              sliceParentChildIndex: paraChildIdx,
                            });

                            pages.push(currentPage);
                            currentPage = [];
                            measurer.textContent = "";

                            const nextItems: PaginatedItem[] = [
                              {
                                block,
                                sliceKey: `${block.id}-pt${paraChildIdx}-${chosenOffset}`,
                                sliceHtml: finalParts.tailEl.outerHTML,
                                sliceKind: "para-tail",
                                sliceStart: chosenOffset,
                                sliceEnd: fullParaText.length,
                                sliceParentChildIndex: paraChildIdx,
                              },
                            ];

                            if (fitCount + 1 < childEls.length) {
                              const restHtml = childEls
                                .slice(fitCount + 1)
                                .map((el) => el.outerHTML)
                                .join("\n");
                              nextItems.push({
                                block,
                                sliceKey: `${block.id}-s${baseOffset + fitCount + 1}-${baseOffset + childEls.length}`,
                                sliceHtml: restHtml,
                                sliceKind: "children",
                                sliceStart: baseOffset + fitCount + 1,
                                sliceEnd: baseOffset + childEls.length,
                              });
                            }

                            queue.unshift(...nextItems);
                            continue;
                          }
                        }
                      }
                    }
                  }
                }

                // Se coube ao menos 1 elemento, preenche esta página e continua o restante na próxima
                if (fitCount === 0 && currentPage.length === 0) {
                  fitCount = 1;
                }

                if (fitCount >= 1 && fitCount < childEls.length) {
                  const part1Html = childEls
                    .slice(0, fitCount)
                    .map((el) => el.outerHTML)
                    .join("\n");
                  const part2Html = childEls
                    .slice(fitCount)
                    .map((el) => el.outerHTML)
                    .join("\n");

                  currentPage.push({
                    block,
                    sliceKey: `${block.id}-s${baseOffset}-${baseOffset + fitCount}`,
                    sliceHtml: part1Html,
                    sliceKind: "children",
                    sliceStart: baseOffset,
                    sliceEnd: baseOffset + fitCount,
                  });
                  pages.push(currentPage);
                  currentPage = [];
                  measurer.textContent = "";

                  queue.unshift({
                    block,
                    sliceKey: `${block.id}-s${baseOffset + fitCount}-${baseOffset + childEls.length}`,
                    sliceHtml: part2Html,
                    sliceKind: "children",
                    sliceStart: baseOffset + fitCount,
                    sliceEnd: baseOffset + childEls.length,
                  });
                  continue;
                }
              }
            }

            // Se não deu para fatiar e a página atual já tinha itens, fecha a página atual e tenta este item na próxima
            if (currentPage.length > 0) {
              const carried: PaginatedItem[] = [];
              while (
                currentPage.length > 1 &&
                carried.length < 3 &&
                !currentPage[currentPage.length - 1].sliceHtml &&
                isShortHeadingBlock(currentPage[currentPage.length - 1].block)
              ) {
                const popped = currentPage.pop();
                if (popped) carried.unshift(popped);
              }

              pages.push(currentPage);
              currentPage = [];
              measurer.textContent = "";

              // Recoloca os cabeçalhos carregados + este item na frente da fila para a nova página
              queue.unshift(...carried, item);
              continue;
            }

            // Página vazia e item indivisível maior que 1 página: coloca mesmo assim para não perder nada
            currentPage.push(item);
            measurer.appendChild(node);
          } else {
            currentPage.push(item);
          }
        }

        if (currentPage.length > 0) {
          pages.push(currentPage);
        }
        // Segurança absoluta: se algum documento gigantesco atingir MAX_STEPS, nunca descarta itens restantes da fila
        if (queue.length > 0) {
          pages.push(...queue.map((remainingItem) => [remainingItem]));
        }

        measurer.textContent = "";

        if (!cancelled) {
          const nonEmptyPages = pages.filter((pg) => pg.some(itemHasVisibleContent));
          const finalPages: PaginatedItem[][] =
            nonEmptyPages.length > 0
              ? nonEmptyPages
              : [blocks.map((block) => ({ block, sliceKey: block.id }))];
          const vp = document.querySelector<HTMLElement>(".diagramador-canvas-viewport");
          const prevScrollTop = vp?.scrollTop ?? 0;
          const prevScrollLeft = vp?.scrollLeft ?? 0;

          setPaginatedPages(finalPages);

          if (vp) {
            window.requestAnimationFrame(() => {
              vp.scrollTop = prevScrollTop;
              vp.scrollLeft = prevScrollLeft;
            });
          }
          const total =
            (settings.includeCover ? 1 : 0) +
            (settings.includeExpediente ? 1 : 0) +
            finalPages.length +
            (settings.includeBackCover ? 1 : 0);
          onPageCountChange?.(total);

          if (onBlockPagesChange) {
            const startPg =
              1 + (settings.includeCover ? 1 : 0) + (settings.includeExpediente ? 1 : 0);
            const sliceMap: Record<string, BlockPageSliceInfo[]> = {};
            finalPages.forEach((pgItems, pgIdx) => {
              const pageNum = startPg + pgIdx;
              for (const it of pgItems) {
                const rawHtml =
                  it.block.type === "act-content"
                    ? it.sliceHtml ?? it.block.html
                    : [it.block.title, it.block.subtitle].filter(Boolean).join(" ");
                const plain = rawHtml
                  .replace(/<[^>]+>/g, " ")
                  .replace(/&nbsp;/gi, " ")
                  .replace(/\s+/g, " ")
                  .trim();
                if (!sliceMap[it.block.id]) {
                  sliceMap[it.block.id] = [];
                }
                sliceMap[it.block.id].push({ page: pageNum, text: plain });
              }
            });
            onBlockPagesChange(sliceMap);
          }
        }
      })();
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [blocks, settings, onPageCountChange, onBlockPagesChange]);

  const boxFontStack =
    settings.boxFontFamily && settings.boxFontFamily !== "inherit"
      ? getFontStack(settings.boxFontFamily)
      : fontStack;

  const contentBoxStyle: CSSProperties = {
    height: `${usableHeightMm}mm`,
    columnCount: settings.columns,
    columnGap: `${settings.columnGapMm}mm`,
    columnFill: "auto",
    columnRule: settings.columnRule ? "0.75px solid #d4d4d8" : "none",
    fontSize: `${settings.fontSizePt}pt`,
    lineHeight: settings.lineHeight,
    textAlign: settings.textAlign,
    "--gazette-line-height": `${settings.lineHeight}`,
    "--gazette-para-gap": `${settings.paragraphSpacingPx}px`,
    "--gazette-ementa-indent": `${settings.ementaIndentPercent ?? 35}%`,
    "--gazette-ol-indent": `${settings.orderedListIndentPx ?? 22}px`,
    "--gazette-ul-indent": `${settings.unorderedListIndentPx ?? 18}px`,
    "--gazette-ol-pos": (settings.orderedListIndentPx ?? 22) === 0 ? "inside" : "outside",
    "--gazette-ul-pos": (settings.unorderedListIndentPx ?? 18) === 0 ? "inside" : "outside",
    "--gazette-nested-indent": `${Math.min(10, Math.round((settings.orderedListIndentPx ?? 22) * 0.45))}px`,
    "--gazette-nested-pos": (settings.orderedListIndentPx ?? 22) === 0 ? "inside" : "outside",
    "--gazette-li-gap": `${settings.listItemGapPx ?? 3}px`,
    "--gazette-tbl-font": `${settings.tableFontSizePt ?? 8}pt`,
    "--gazette-tbl-py": `${settings.tableCellPaddingY ?? 3}px`,
    "--gazette-tbl-px": `${settings.tableCellPaddingX ?? 5}px`,
    "--gazette-tbl-row-h": `${settings.tableRowMinHeightPx ?? 18}px`,
    "--gazette-tbl-lh": `${settings.tableLineHeight ?? 1.15}`,
    "--gazette-tbl-align": settings.tableTextAlign ?? "left",
    "--gazette-box-font": boxFontStack,
    "--gazette-box-size": `${settings.boxFontSizePt ?? 9.5}pt`,
    "--gazette-box-align": settings.boxTextAlign ?? "center",
    "--gazette-box-border": `${settings.boxBorderPx ?? 1.5}px`,
    "--gazette-box-bg": settings.boxBgColor ?? "#ffffff",
    "--gazette-usable-h": `${usableHeightMm}mm`,
    "--gazette-pdf-max-h": `${pdfMaxHeightMm}mm`,
  } as CSSProperties;

  const stageUnscaledWidthMm = viewMode === "spread" ? 426 : 210;
  const scaleStyle: CSSProperties =
    zoom === 1
      ? {}
      : {
          transform: `scale(${zoom})`,
          transformOrigin: "top left",
        };

  return (
    <>
      {/* Medidor A4 oculto (mesma geometria exata da página A4 para quebra automática) */}
      <div
        ref={measurerRef}
        aria-hidden="true"
        className="gazette-content pointer-events-none fixed -left-[99999px] top-0 overflow-hidden bg-white text-black print:hidden"
        style={{
          ...contentBoxStyle,
          width: `${innerWidthMm}mm`,
          fontFamily: fontStack,
          visibility: "hidden",
        }}
      />

      <div
        className="mx-auto print:!w-auto"
        style={{ width: `calc(${stageUnscaledWidthMm}mm * ${zoom})` }}
      >
        <div
          className={`gazette-print-stage pb-12 print:block print:!w-auto print:gap-0 print:pb-0 ${
            viewMode === "spread"
              ? "grid w-[426mm] grid-cols-2 gap-[6mm]"
              : "flex w-[210mm] flex-col items-center gap-6"
          }`}
          style={scaleStyle}
        >
      {/* PÁGINA 1: CAPA PADRÃO (fiel ao 1550.pdf) */}
      {settings.includeCover && (
        <section
          data-page-number={1}
          className="gazette-sheet relative flex h-[297mm] w-[210mm] shrink-0 flex-col overflow-hidden rounded-sm shadow-[0_12px_40px_rgba(15,23,42,0.16)] print:shadow-none"
          style={{
            backgroundColor: settings.coverColor,
            fontFamily: fontStack,
            WebkitPrintColorAdjust: "exact",
            printColorAdjust: "exact",
          }}
        >
          {metadata.useCustomCoverImage && metadata.customCoverDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={metadata.customCoverDataUrl}
              alt="Capa importada do PDF"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full flex-col justify-between px-[12mm] py-[11mm] text-white">
              {/* Topo oficial da capa (editável diretamente no clique!) */}
              <div
                className="flex flex-col items-center text-center"
                style={{ gap: `${settings.coverLineGapPx ?? 8}px` }}
              >
                <div className="mb-1 h-[4mm] w-full bg-white" />
                <p
                  contentEditable
                  suppressContentEditableWarning
                  onBlur={(e) =>
                    onUpdateMetadata({
                      stateHeader: e.currentTarget.textContent?.trim() || "",
                    })
                  }
                  style={{
                    fontSize: `${settings.coverHeaderSizePt ?? 10.5}pt`,
                    letterSpacing: `${settings.coverHeaderTrackingEm ?? 0.14}em`,
                  }}
                  className="w-full cursor-text rounded px-1 font-semibold uppercase text-white/95 outline-none transition hover:bg-white/10 focus:bg-white/15 focus:ring-1 focus:ring-white/70 print:hover:bg-transparent"
                  title="Clique para editar o cabeçalho da capa"
                >
                  {metadata.stateHeader}
                </p>
                <h1
                  contentEditable
                  suppressContentEditableWarning
                  onBlur={(e) =>
                    onUpdateMetadata({
                      journalTitle: e.currentTarget.textContent?.trim() || "",
                    })
                  }
                  style={{
                    fontSize: `${settings.coverTitleSizePt ?? 52}pt`,
                    letterSpacing: `${settings.coverTitleTrackingEm ?? -0.02}em`,
                  }}
                  className="w-full cursor-text rounded px-1 font-black leading-[0.98] text-white outline-none transition hover:bg-white/10 focus:bg-white/15 focus:ring-1 focus:ring-white/70 print:hover:bg-transparent"
                  title="Clique para editar o título principal da capa"
                >
                  {metadata.journalTitle}
                </h1>
                <p
                  contentEditable
                  suppressContentEditableWarning
                  onBlur={(e) =>
                    onUpdateMetadata({
                      customCoverMetaLine: e.currentTarget.textContent?.trim() || "",
                    })
                  }
                  style={{
                    fontSize: `${settings.coverMetaSizePt ?? 9.5}pt`,
                  }}
                  className="w-full cursor-text rounded px-1 font-medium text-white/95 outline-none transition hover:bg-white/10 focus:bg-white/15 focus:ring-1 focus:ring-white/70 print:hover:bg-transparent"
                  title="Clique para editar a linha de edição, ano e data"
                >
                  {metadata.customCoverMetaLine && metadata.customCoverMetaLine.trim().length > 0
                    ? metadata.customCoverMetaLine
                    : `${editionLine} | ${metadata.yearLabel} | ${metadata.dateLabel} | ${metadata.distributionLabel}`}
                </p>
                <div className="mt-1 h-[1.5px] w-full bg-white/90" />
              </div>

              {/* Brasão central */}
              <div className="flex flex-1 flex-col items-center justify-center py-6">
                {metadata.crestDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={metadata.crestDataUrl}
                    alt="Brasão Oficial"
                    style={{
                      maxHeight: `${settings.coverCrestSizeMm ?? 110}mm`,
                      maxWidth: `${settings.coverCrestSizeMm ?? 110}mm`,
                    }}
                    className="object-contain drop-shadow-sm"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-3">
                    <DefaultCrestSvg
                      size={Math.round((settings.coverCrestSizeMm ?? 110) * 2)}
                      light
                    />
                    <span className="rounded-full bg-white/15 px-3 py-1 text-[8.5pt] text-white/80 print:hidden">
                      Você pode enviar o PNG oficial do Brasão na aba &ldquo;Capa&rdquo;
                    </span>
                  </div>
                )}
              </div>

              {/* Rodapé da capa (editável diretamente no clique!) */}
              <div
                style={{ fontSize: `${settings.coverFooterSizePt ?? 9.5}pt` }}
                className="text-center text-white/95"
              >
                <span
                  contentEditable
                  suppressContentEditableWarning
                  onBlur={(e) =>
                    onUpdateMetadata({
                      coverFooterPrefix: e.currentTarget.textContent?.trim() || "",
                    })
                  }
                  className="cursor-text rounded px-1 outline-none hover:bg-white/10 focus:bg-white/15"
                >
                  {metadata.coverFooterPrefix ?? "Disponível para download em:"}
                </span>{" "}
                <span
                  contentEditable
                  suppressContentEditableWarning
                  onBlur={(e) =>
                    onUpdateMetadata({
                      downloadUrl: e.currentTarget.textContent?.trim() || "",
                    })
                  }
                  className="cursor-text rounded px-1 font-semibold outline-none hover:bg-white/10 focus:bg-white/15"
                >
                  {metadata.downloadUrl}
                </span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* PÁGINA 2: EXPEDIENTE (opcional, fiel ao 1550.pdf) */}
      {settings.includeExpediente && (
        <section
          data-page-number={settings.includeCover ? 2 : 1}
          className="gazette-sheet relative flex h-[297mm] w-[210mm] shrink-0 flex-col overflow-hidden bg-white text-black shadow-[0_12px_40px_rgba(15,23,42,0.16)] print:shadow-none"
          style={{
            padding: `${settings.marginVerticalMm ?? settings.marginMm}mm ${settings.marginHorizontalMm ?? settings.marginMm}mm`,
            fontFamily: fontStack,
          }}
        >
          <RunningHeader doc={doc} fontStack={fontStack} />

          {/* Subtítulo + Cabeçalho JORNAL [BRASÃO] OFICIAL (fiel ao 1550.pdf) */}
          <p
            style={{ fontSize: `${settings.expedienteHeaderSizePt ?? 9.5}pt` }}
            className="mt-1 text-center font-semibold uppercase tracking-[0.16em] text-black"
          >
            {metadata.stateHeader}
          </p>
          <div
            style={{ gap: `${settings.expedienteTitleGapPx ?? 16}px` }}
            className="my-2 flex items-center justify-center pb-1"
          >
            <span
              style={{
                fontSize: `${settings.expedienteTitleSizePt ?? 56}pt`,
                letterSpacing: `${settings.expedienteTitleTrackingEm ?? -0.02}em`,
              }}
              className="font-black leading-none text-black"
            >
              JORNAL
            </span>
            {metadata.crestDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={metadata.crestDataUrl}
                alt="Brasão"
                style={{
                  height: `${settings.expedienteCrestPx ?? 56}px`,
                  width: `${settings.expedienteCrestPx ?? 56}px`,
                }}
                className="shrink-0 object-contain"
              />
            ) : (
              <DefaultCrestSvg size={settings.expedienteCrestPx ?? 56} light={false} />
            )}
            <span
              style={{
                fontSize: `${settings.expedienteTitleSizePt ?? 56}pt`,
                letterSpacing: `${settings.expedienteTitleTrackingEm ?? -0.02}em`,
              }}
              className="font-black leading-none text-black"
            >
              OFICIAL
            </span>
          </div>

          {/* Grade dinâmica em 2 colunas: mede altura real e equilibra Executivo/Legislativo/Expediente/Ouvidoria sem cortar nada */}
          <ExpedienteColumns
            expediente={expediente}
            bodySizePt={settings.expedienteBodySizePt ?? 7.6}
            fontStack={fontStack}
            layoutDepsKey={`${marginV}-${marginH}-${settings.expedienteHeaderSizePt ?? 9.5}-${settings.expedienteTitleSizePt ?? 34}-${settings.expedienteCrestPx ?? 56}-${settings.runningHeaderSizePt ?? 8.5}-${settings.runningHeaderCrestPx ?? 20}`}
            onUpdateExpediente={onUpdateExpediente}
          />

          <RunningFooter
            doc={doc}
            pageNumber={settings.includeCover ? 2 : 1}
            fontStack={fontStack}
          />
        </section>
      )}

      {/* PÁGINAS DE CONTEÚDO A4 (quebra automática por altura A4: Coluna 1 -> Coluna 2 -> Nova Página) */}
      {paginatedPages.map((pageItems, pageIdx) => (
        <section
          key={`content-page-${pageIdx}`}
          data-page-number={contentStartPage + pageIdx}
          className="gazette-sheet relative flex h-[297mm] w-[210mm] shrink-0 flex-col overflow-hidden bg-white text-black shadow-[0_12px_40px_rgba(15,23,42,0.16)] print:shadow-none"
          style={{
            padding: `${marginV}mm ${marginH}mm`,
            fontFamily: fontStack,
          }}
        >
          <RunningHeader doc={doc} fontStack={fontStack} />

          <div className="gazette-content shrink-0 overflow-hidden" style={contentBoxStyle}>
            {pageItems.map((item) => {
              const { block } = item;
              const isSelected = selectedBlockId === block.id;
              const isHighlighted = highlightedBlockId === block.id;
              const selectionRing = isHighlighted
                ? "animate-block-locate bg-amber-50/60 rounded-[2px] print:ring-0"
                : "rounded-[2px]";

              if (block.type === "section-box") {
                const hAlign = block.horizontalAlign ?? settings.boxTextAlign ?? "center";
                const vAlign = block.verticalAlign ?? "middle";
                const justifyClass =
                  vAlign === "top"
                    ? "justify-start"
                    : vAlign === "bottom"
                    ? "justify-end"
                    : "justify-center";
                const textAlignClass =
                  hAlign === "left"
                    ? "text-left"
                    : hAlign === "right"
                    ? "text-right"
                    : "text-center";

                return (
                  <div
                    key={item.sliceKey}
                    data-diagramador-block-id={block.id}
                    onClick={() => onSelectBlock(block.id)}
                    onDragOver={(e) => handleDragOverForBlock(block.id, e)}
                    onDrop={(e) => handleDropForBlock(block.id, e)}
                    style={{
                      columnSpan: block.spanAllColumns ? "all" : "none",
                      breakInside: "avoid",
                      breakAfter: "avoid",
                      fontFamily: block.customFontFamily
                        ? getFontStack(block.customFontFamily)
                        : undefined,
                      fontSize: block.customFontSizePt
                        ? `${block.customFontSizePt}pt`
                        : undefined,
                    }}
                    className={`group/blk gazette-header-box relative mb-2.5 flex min-h-[34px] flex-col px-2 py-1.5 transition ${justifyClass} ${textAlignClass} ${selectionRing} ${
                      draggingBlockId === block.id ? "opacity-45" : ""
                    }`}
                  >
                    {dropTarget?.blockId === block.id &&
                      dropTarget.position === "before" && (
                        <div className="pointer-events-none absolute -top-1 left-0 right-0 z-30 h-[3px] rounded-full bg-blue-600 print:hidden" />
                      )}
                    {dropTarget?.blockId === block.id &&
                      dropTarget.position === "after" && (
                        <div className="pointer-events-none absolute -bottom-1 left-0 right-0 z-30 h-[3px] rounded-full bg-blue-600 print:hidden" />
                      )}
                    <div
                      draggable
                      onDragStart={(e) => {
                        e.stopPropagation();
                        handleDragStartForBlock(block.id, e);
                      }}
                      onDragEnd={handleDragEndForBlock}
                      title="Arraste para mover esta caixa"
                      className={`absolute -top-2.5 left-1 z-20 inline-flex cursor-grab select-none items-center gap-0.5 rounded-full border border-blue-200 bg-white/95 px-1.5 py-0.5 text-[9.5px] font-semibold normal-case text-blue-700 shadow-sm transition active:cursor-grabbing print:hidden ${
                        isSelected ? "opacity-100" : "opacity-0 group-hover/blk:opacity-100"
                      }`}
                    >
                      <GripVertical className="h-2.5 w-2.5" />
                      Mover
                    </div>
                    <div
                      lang="pt-BR"
                      spellCheck={spellCheckEnabled}
                      contentEditable
                      suppressContentEditableWarning
                      onFocus={() => onSelectBlock(block.id)}
                      onBlur={(e) =>
                        onUpdateBlock(block.id, {
                          title: e.currentTarget.textContent?.trim() || "",
                        })
                      }
                      className="cursor-text text-[1.02em] font-bold uppercase leading-tight outline-none"
                    >
                      {block.title || "PREFEITURA MUNICIPAL"}
                    </div>
                    {block.subtitle !== undefined && block.subtitle !== "" && (
                      <div
                        lang="pt-BR"
                        spellCheck={spellCheckEnabled}
                        contentEditable
                        suppressContentEditableWarning
                        onFocus={() => onSelectBlock(block.id)}
                        onBlur={(e) =>
                          onUpdateBlock(block.id, {
                            subtitle: e.currentTarget.textContent?.trim() || "",
                          })
                        }
                        className="mt-0.5 cursor-text text-[0.95em] font-bold uppercase leading-tight outline-none"
                      >
                        {block.subtitle}
                      </div>
                    )}
                  </div>
                );
              }

              if (block.type === "act-category") {
                const hAlign = block.horizontalAlign ?? settings.boxTextAlign ?? "center";
                const vAlign = block.verticalAlign ?? "middle";
                const justifyClass =
                  vAlign === "top"
                    ? "justify-start"
                    : vAlign === "bottom"
                    ? "justify-end"
                    : "justify-center";
                const textAlignClass =
                  hAlign === "left"
                    ? "text-left"
                    : hAlign === "right"
                    ? "text-right"
                    : "text-center";

                return (
                  <div
                    key={item.sliceKey}
                    onDragOver={(e) => handleDragOverForBlock(block.id, e)}
                    onDrop={(e) => handleDropForBlock(block.id, e)}
                    style={{
                      columnSpan: block.spanAllColumns ? "all" : "none",
                      breakInside: "avoid",
                      breakAfter: "avoid",
                    }}
                    className={`group/blk relative ${
                      draggingBlockId === block.id ? "opacity-45" : ""
                    }`}
                  >
                    {dropTarget?.blockId === block.id &&
                      dropTarget.position === "before" && (
                        <div className="pointer-events-none absolute -top-1 left-0 right-0 z-30 h-[3px] rounded-full bg-blue-600 print:hidden" />
                      )}
                    {dropTarget?.blockId === block.id &&
                      dropTarget.position === "after" && (
                        <div className="pointer-events-none absolute -bottom-1 left-0 right-0 z-30 h-[3px] rounded-full bg-blue-600 print:hidden" />
                      )}
                    <div
                      draggable
                      onDragStart={(e) => {
                        e.stopPropagation();
                        handleDragStartForBlock(block.id, e);
                      }}
                      onDragEnd={handleDragEndForBlock}
                      title="Arraste para mover esta categoria"
                      className={`absolute -top-2.5 left-1 z-20 inline-flex cursor-grab select-none items-center gap-0.5 rounded-full border border-blue-200 bg-white/95 px-1.5 py-0.5 text-[9.5px] font-semibold normal-case text-blue-700 shadow-sm transition active:cursor-grabbing print:hidden ${
                        isSelected ? "opacity-100" : "opacity-0 group-hover/blk:opacity-100"
                      }`}
                    >
                      <GripVertical className="h-2.5 w-2.5" />
                      Mover
                    </div>
                    <div
                      data-diagramador-block-id={block.id}
                      lang="pt-BR"
                      spellCheck={spellCheckEnabled}
                      contentEditable
                      suppressContentEditableWarning
                      onFocus={() => onSelectBlock(block.id)}
                      onClick={() => onSelectBlock(block.id)}
                      onBlur={(e) =>
                        onUpdateBlock(block.id, {
                          title: e.currentTarget.textContent?.trim() || "",
                        })
                      }
                      style={{
                        fontFamily: block.customFontFamily
                          ? getFontStack(block.customFontFamily)
                          : undefined,
                        fontSize: block.customFontSizePt
                          ? `${block.customFontSizePt}pt`
                          : undefined,
                      }}
                      className={`gazette-header-box mb-2 flex min-h-[28px] cursor-text flex-col px-2 py-1 font-bold uppercase leading-tight outline-none transition ${justifyClass} ${textAlignClass} ${selectionRing}`}
                    >
                      {block.title || "DECRETO"}
                    </div>
                  </div>
                );
              }

              const effectiveBlock =
                item.sliceHtml !== undefined
                  ? { ...block, html: item.sliceHtml }
                  : block;

              const blockIdxInDoc = blocks.findIndex((b) => b.id === block.id);
              const prevBlockInDoc =
                blockIdxInDoc > 0 ? blocks[blockIdxInDoc - 1] : null;
              const nextBlockInDoc =
                blockIdxInDoc >= 0 && blockIdxInDoc < blocks.length - 1
                  ? blocks[blockIdxInDoc + 1]
                  : null;
              const adjacentNextBlockStartsWithTable =
                nextBlockInDoc?.type === "act-content" &&
                blockStartsWithDataTable(nextBlockInDoc.html);
              const adjacentPrevBlockEndsWithTable =
                prevBlockInDoc?.type === "act-content" &&
                blockEndsWithDataTable(prevBlockInDoc.html);

              return (
                <EditableActBlock
                  key={item.sliceKey}
                  block={effectiveBlock}
                  fullBlockHtml={block.html}
                  sliceStart={item.sliceStart}
                  sliceEnd={item.sliceEnd}
                  sliceKind={item.sliceKind}
                  sliceParentChildIndex={item.sliceParentChildIndex}
                  isSelected={isSelected}
                  isHighlighted={isHighlighted}
                  isDragging={draggingBlockId === block.id}
                  dropPosition={
                    dropTarget?.blockId === block.id ? dropTarget.position : null
                  }
                  canMergeWithNext={Boolean(mergeableBlockIds?.has(block.id))}
                  adjacentNextBlockStartsWithTable={adjacentNextBlockStartsWithTable}
                  adjacentPrevBlockEndsWithTable={adjacentPrevBlockEndsWithTable}
                  spellCheckEnabled={spellCheckEnabled}
                  defaultLineHeight={settings.lineHeight}
                  defaultParaGapPx={settings.paragraphSpacingPx}
                  zoom={zoom}
                  onSelect={() => onSelectBlock(block.id)}
                  onDragStartBlock={(e) => handleDragStartForBlock(block.id, e)}
                  onDragOverBlock={(e) => handleDragOverForBlock(block.id, e)}
                  onDropOnBlock={(e) => handleDropForBlock(block.id, e)}
                  onDragEndBlock={handleDragEndForBlock}
                  onUpdateFullBlockHtml={(nextFullHtml) =>
                    onUpdateBlock(block.id, { html: nextFullHtml })
                  }
                  onMergeTableWithNextBlock={
                    nextBlockInDoc && adjacentNextBlockStartsWithTable
                      ? () => {
                          const res = mergeTablesAcrossBlockHtmls(
                            block.html,
                            nextBlockInDoc.html
                          );
                          if (!res) return;
                          onUpdateBlock(block.id, { html: res.nextTopHtml });
                          if (res.nextBottomHtml !== null) {
                            onUpdateBlock(nextBlockInDoc.id, {
                              html: res.nextBottomHtml,
                            });
                          } else {
                            onDeleteBlock(nextBlockInDoc.id);
                          }
                        }
                      : undefined
                  }
                  onMergeTableWithPrevBlock={
                    prevBlockInDoc && adjacentPrevBlockEndsWithTable
                      ? () => {
                          const res = mergeTablesAcrossBlockHtmls(
                            prevBlockInDoc.html,
                            block.html
                          );
                          if (!res) return;
                          onUpdateBlock(prevBlockInDoc.id, {
                            html: res.nextTopHtml,
                          });
                          if (res.nextBottomHtml !== null) {
                            onUpdateBlock(block.id, { html: res.nextBottomHtml });
                          } else {
                            onDeleteBlock(block.id);
                          }
                        }
                      : undefined
                  }
                  onChangeHtml={(nextHtml) => {
                    if (
                      item.sliceStart !== undefined &&
                      item.sliceEnd !== undefined
                    ) {
                      const mergedHtml = spliceBlockHtmlSlice(
                        block.html,
                        item.sliceStart,
                        item.sliceEnd,
                        nextHtml,
                        item.sliceListTag,
                        item.sliceKind,
                        item.sliceParentChildIndex
                      );
                      onUpdateBlock(block.id, { html: mergedHtml });
                    } else if (item.sliceParentChildIndex !== undefined) {
                      const mergedHtml = spliceBlockHtmlSlice(
                        block.html,
                        item.sliceParentChildIndex,
                        item.sliceParentChildIndex + 1,
                        nextHtml,
                        undefined,
                        "children"
                      );
                      onUpdateBlock(block.id, { html: mergedHtml });
                    } else {
                      onUpdateBlock(block.id, { html: nextHtml });
                    }
                  }}
                  onResizeImage={(widthPercent) =>
                    onUpdateBlock(block.id, { imageWidthPercent: widthPercent })
                  }
                  onStretchTextBlock={(patch) =>
                    onUpdateBlock(block.id, patch)
                  }
                  onToggleSpanAll={() =>
                    onUpdateBlock(block.id, {
                      spanAllColumns: !block.spanAllColumns,
                    })
                  }
                  onDelete={() => onDeleteBlock(block.id)}
                  onMergeWithNext={
                    onMergeBlockWithNext
                      ? () => onMergeBlockWithNext(block.id)
                      : undefined
                  }
                  onOpenSuperEditor={
                    onOpenSuperEditor
                      ? () => onOpenSuperEditor(block.id)
                      : undefined
                  }
                  onInsertCalhauAfter={
                    onInsertCalhauAfter
                      ? (suggestedMm) => onInsertCalhauAfter(block.id, suggestedMm)
                      : undefined
                  }
                />
              );
            })}
          </div>

          <RunningFooter
            doc={doc}
            pageNumber={contentStartPage + pageIdx}
            fontStack={fontStack}
          />
        </section>
      ))}

      {/* CONTRACAPA AZUL (opcional) */}
      {settings.includeBackCover && (
        <section
          data-page-number={contentStartPage + paginatedPages.length}
          className="gazette-sheet relative flex h-[297mm] w-[210mm] shrink-0 flex-col items-center justify-end pb-[14mm] text-white shadow-[0_12px_40px_rgba(15,23,42,0.16)] print:shadow-none"
          style={{
            backgroundColor: settings.coverColor,
            fontFamily: fontStack,
            WebkitPrintColorAdjust: "exact",
            printColorAdjust: "exact",
          }}
        >
          <p className="text-[9.5pt] font-medium text-white/90">
            {metadata.journalShortName} — {metadata.downloadUrl}
          </p>
        </section>
      )}
        </div>
      </div>
    </>
  );
}
