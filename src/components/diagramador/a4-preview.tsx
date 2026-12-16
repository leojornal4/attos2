"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Maximize2, Minimize2, Minus, Plus, Trash2 } from "lucide-react";
import type {
  DiagramadorBlock,
  DiagramadorDocument,
  DiagramadorMetadata,
  ExpedienteData,
} from "@/types/diagramador";

interface A4PreviewProps {
  doc: DiagramadorDocument;
  zoom: number;
  viewMode?: "single" | "spread";
  selectedBlockId: string | null;
  onSelectBlock: (id: string) => void;
  onUpdateBlock: (id: string, patch: Partial<DiagramadorBlock>) => void;
  onDeleteBlock: (id: string) => void;
  onUpdateMetadata: (patch: Partial<DiagramadorMetadata>) => void;
  onUpdateExpediente: (patch: Partial<ExpedienteData>) => void;
  onPageCountChange?: (totalPages: number) => void;
}

function EditableActBlock({
  block,
  isSelected,
  zoom,
  onSelect,
  onChangeHtml,
  onResizeImage,
  onToggleSpanAll,
  onDelete,
}: {
  block: DiagramadorBlock;
  isSelected: boolean;
  zoom: number;
  onSelect: () => void;
  onChangeHtml: (nextHtml: string) => void;
  onResizeImage: (widthPercent: number) => void;
  onToggleSpanAll: () => void;
  onDelete: () => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef<boolean>(false);
  const lastHtmlRef = useRef<string>(block.html);
  const isPdfBlock = block.html.includes("gazette-pdf-embed");
  const isCalhau = block.html.includes('data-pdf-name="Calhau');
  const widthPct = block.imageWidthPercent ?? 100;
  const [draggingWidth, setDraggingWidth] = useState<number | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    if (!initializedRef.current) {
      ref.current.innerHTML = block.html;
      lastHtmlRef.current = block.html;
      initializedRef.current = true;
      return;
    }
    if (block.html !== lastHtmlRef.current) {
      ref.current.innerHTML = block.html;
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
        onClick={onSelect}
        style={{
          columnSpan: block.spanAllColumns ? "all" : "none",
        }}
        className={`group relative cursor-pointer rounded-[2px] transition print:ring-0 ${
          block.spanAllColumns ? "gazette-span-all" : ""
        } ${
          isSelected || draggingWidth !== null
            ? "ring-2 ring-primary/60 ring-offset-1"
            : "hover:ring-2 hover:ring-zinc-300"
        }`}
      >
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
              onDelete();
            }}
            className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-red-600 hover:bg-red-50"
            title={isCalhau ? "Remover calhau" : "Remover esta página de PDF"}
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

  return (
    <div
      ref={ref}
      data-diagramador-block-id={block.id}
      contentEditable
      suppressContentEditableWarning
      onFocus={onSelect}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (
          (e.key === "Backspace" || e.key === "Delete") &&
          ref.current &&
          isVisuallyEmpty(ref.current.innerHTML)
        ) {
          e.preventDefault();
          onDelete();
        }
      }}
      onInput={(e) => {
        const updated = e.currentTarget.innerHTML;
        lastHtmlRef.current = updated;
        onChangeHtml(updated);
      }}
      style={{
        columnSpan: block.spanAllColumns ? "all" : "none",
      }}
      className={`cursor-text rounded-[2px] outline-none transition print:ring-0 ${
        block.spanAllColumns ? "gazette-span-all" : ""
      } ${
        isSelected
          ? "ring-2 ring-primary/50 ring-offset-1"
          : "hover:bg-blue-50/25 focus:ring-2 focus:ring-primary/50"
      }`}
    />
  );
}

interface PaginatedItem {
  block: DiagramadorBlock;
  sliceKey: string;
  sliceHtml?: string;
  sliceStart?: number;
  sliceEnd?: number;
  sliceListTag?: "ol" | "ul";
  sliceKind?: "children" | "list" | "table";
  sliceParentChildIndex?: number;
}

function spliceBlockHtmlSlice(
  fullHtml: string,
  sliceStart: number,
  sliceEnd: number,
  nextSliceHtml: string,
  sliceListTag?: "ol" | "ul",
  sliceKind?: "children" | "list" | "table",
  sliceParentChildIndex?: number
): string {
  if (typeof window === "undefined") return fullHtml;
  const parser = new DOMParser();
  const parsed = parser.parseFromString(`<div>${fullHtml}</div>`, "text/html");
  const root = parsed.body.firstElementChild;
  if (!root) return nextSliceHtml;

  const targetIdx = sliceParentChildIndex ?? 0;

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
    wrapper.className = `${wrapper.className} mb-2.5 flex min-h-[34px] flex-col border-[1.5px] border-black px-2 py-1.5 text-center`.trim();
    wrapper.style.breakInside = "avoid";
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
    wrapper.className = `${wrapper.className} mb-2 flex min-h-[28px] flex-col border border-black px-2 py-1 text-center text-[0.98em] font-bold uppercase leading-tight`.trim();
    wrapper.style.breakInside = "avoid";
    wrapper.textContent = block.title || "DECRETO";
    return wrapper;
  }

  wrapper.className = wrapper.className.trim();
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

  return (
    <div style={{ fontFamily: fontStack }} className="mb-3 select-none">
      <div className="h-[2.5px] w-full bg-black" />
      <div
        style={{ fontSize: `${headerFontSize}pt` }}
        className="flex items-center justify-between gap-2 py-1 text-black"
      >
        <span className="truncate font-semibold">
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
        <span className="truncate text-right font-medium">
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
    <div style={{ fontFamily: fontStack }} className="mt-auto pt-3 select-none">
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

function renderExecutiveEntries(entries: ExecRoleEntry[]) {
  return entries.map((entry, idx) => (
    <div key={idx} className="mb-1.5 leading-[1.16]">
      <div className="font-bold text-black">{entry.roleLines.join(" ")}</div>
      {entry.nameLines.map((nLine, nIdx) => (
        <div key={nIdx} className="font-normal text-black/90">
          {nLine}
        </div>
      ))}
    </div>
  ));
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
  selectedBlockId,
  onSelectBlock,
  onUpdateBlock,
  onDeleteBlock,
  onUpdateMetadata,
  onUpdateExpediente,
  onPageCountChange,
}: A4PreviewProps) {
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
  // Altura útil exata da folha A4 descontando margens + cabeçalho + rodapé
  const usableHeightMm = Math.max(175, 297 - marginV * 2 - 26);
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
          // Em multi-coluna, um estouro real cria uma coluna inteira extra (~35%+ da largura de 1 coluna).
          // Usar limiar de coluna evita falsos positivos quando uma tabela ou URL ultrapassa poucos pixels na Coluna 1.
          const colThreshold = Math.max(
            40,
            Math.floor((measurer.clientWidth / settings.columns) * 0.35)
          );
          return measurer.scrollWidth > measurer.clientWidth + colThreshold;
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
        const MAX_STEPS = 4000;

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

            // Tenta fatiar blocos de texto, listas ou tabelas grandes para preencher toda a coluna sem deixar buracos
            const canSliceAct =
              block.type === "act-content" &&
              !block.spanAllColumns &&
              !itemHtml.includes("gazette-pdf-embed") &&
              !itemHtml.includes("<img");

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

                  if (fitRows >= 1 && fitRows < bodyRows.length) {
                    const buildTableSlice = (from: number, to: number): string => {
                      const t = document.createElement("table");
                      Array.from(tblEl.attributes).forEach((attr) =>
                        t.setAttribute(attr.name, attr.value)
                      );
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

              // Caso B: bloco com múltiplos elementos (<p>, <ul>, <ol>, etc.) -> flui continuamente entre quantas páginas forem necessárias!
              if (childEls.length >= 2) {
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

                if (isOverflowSliceable) {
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

        measurer.textContent = "";

        if (!cancelled) {
          const nonEmptyPages = pages.filter((pg) => pg.some(itemHasVisibleContent));
          const finalPages =
            nonEmptyPages.length > 0
              ? nonEmptyPages
              : [blocks.map((block) => ({ block, sliceKey: block.id }))];
          setPaginatedPages(finalPages);
          const total =
            (settings.includeCover ? 1 : 0) +
            (settings.includeExpediente ? 1 : 0) +
            finalPages.length +
            (settings.includeBackCover ? 1 : 0);
          onPageCountChange?.(total);
        }
      })();
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [blocks, settings, onPageCountChange]);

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
          className="gazette-sheet relative flex h-[297mm] w-[210mm] shrink-0 flex-col bg-white text-black shadow-[0_12px_40px_rgba(15,23,42,0.16)] print:shadow-none"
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
          <div className="my-2 flex items-center justify-center gap-4 pb-1">
            <span
              style={{ fontSize: `${settings.expedienteTitleSizePt ?? 34}pt` }}
              className="font-black leading-none tracking-tight text-black"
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
                className="object-contain"
              />
            ) : (
              <DefaultCrestSvg size={settings.expedienteCrestPx ?? 56} light={false} />
            )}
            <span
              style={{ fontSize: `${settings.expedienteTitleSizePt ?? 34}pt` }}
              className="font-black leading-none tracking-tight text-black"
            >
              OFICIAL
            </span>
          </div>

          {/* Grade fixa em 2 colunas (idêntica ao 1550.pdf — nunca deixa coluna vazia nem corta Expediente/Ouvidoria) */}
          {(() => {
            const execEntries = parseExecutiveRoles(expediente.executivo);
            // Coluna esquerda comporta ~23 cargos (Prefeito até Assistência Social); o restante vai para o topo da direita
            const splitAt = execEntries.length > 23 ? 23 : execEntries.length;
            const leftExec = execEntries.slice(0, splitAt);
            const rightExec = execEntries.slice(splitAt);

            return (
              <div
                className="grid flex-1 grid-cols-2 gap-x-8 overflow-hidden text-center leading-[1.16]"
                style={{ fontSize: `${settings.expedienteBodySizePt ?? 7.6}pt` }}
              >
                {/* Coluna Esquerda: Poder Executivo Municipal */}
                <div className="flex flex-col">
                  <h2 className="mb-2 text-[8.5pt] font-extrabold uppercase tracking-wide text-black">
                    PODER EXECUTIVO MUNICIPAL
                  </h2>
                  <div>{renderExecutiveEntries(leftExec)}</div>
                </div>

                {/* Coluna Direita: Continuação do Executivo + Legislativo + Expediente (cinza) + Ouvidoria */}
                <div className="flex flex-col justify-between">
                  <div>
                    {rightExec.length > 0 && (
                      <div className="mb-2.5">{renderExecutiveEntries(rightExec)}</div>
                    )}

                    {/* Poder Legislativo Municipal */}
                    <div className="mb-2.5">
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
                      className="mb-2.5 bg-zinc-100 px-3 py-2"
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
          })()}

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
          className="gazette-sheet relative flex h-[297mm] w-[210mm] shrink-0 flex-col overflow-hidden bg-white text-black shadow-[0_12px_40px_rgba(15,23,42,0.16)] print:shadow-none"
          style={{
            padding: `${marginV}mm ${marginH}mm`,
            fontFamily: fontStack,
          }}
        >
          <RunningHeader doc={doc} fontStack={fontStack} />

          <div className="gazette-content overflow-hidden" style={contentBoxStyle}>
            {pageItems.map((item) => {
              const { block } = item;
              const isSelected = selectedBlockId === block.id;
              const selectionRing = isSelected
                ? "ring-2 ring-primary/60 ring-offset-2 rounded-[2px] print:ring-0"
                : "hover:bg-blue-50/30 rounded-[2px] print:hover:bg-transparent";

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
                    onClick={() => onSelectBlock(block.id)}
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
                    className={`gazette-header-box mb-2.5 flex min-h-[34px] flex-col px-2 py-1.5 transition ${justifyClass} ${textAlignClass} ${selectionRing}`}
                  >
                    <div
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
                    className={`gazette-header-box mb-2 flex min-h-[28px] cursor-text flex-col px-2 py-1 font-bold uppercase leading-tight outline-none transition ${justifyClass} ${textAlignClass} ${selectionRing}`}
                  >
                    {block.title || "DECRETO"}
                  </div>
                );
              }

              const effectiveBlock =
                item.sliceHtml !== undefined
                  ? { ...block, html: item.sliceHtml }
                  : block;

              return (
                <EditableActBlock
                  key={item.sliceKey}
                  block={effectiveBlock}
                  isSelected={isSelected}
                  zoom={zoom}
                  onSelect={() => onSelectBlock(block.id)}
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
                  onToggleSpanAll={() =>
                    onUpdateBlock(block.id, {
                      spanAllColumns: !block.spanAllColumns,
                    })
                  }
                  onDelete={() => onDeleteBlock(block.id)}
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
