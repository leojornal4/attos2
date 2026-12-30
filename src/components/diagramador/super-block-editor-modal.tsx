"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Building2,
  Check,
  Columns2,
  Combine,
  Eraser,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  PenLine,
  Pilcrow,
  Plus,
  Redo2,
  Replace,
  Scissors,
  Search,
  Sparkles,
  Strikethrough,
  Table2,
  Trash2,
  Underline,
  Undo2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { replaceInHtmlTextNodes } from "@/lib/pt-br-proofreader";
import type { DiagramadorBlock, DiagramadorFontFamily } from "@/types/diagramador";

const SECRETARIA_PRESETS = [
  { title: "PREFEITURA MUNICIPAL DE ITAGUAÍ", subtitle: "ATOS DO PODER EXECUTIVO" },
  { title: "PREFEITURA MUNICIPAL DE ITAGUAÍ", subtitle: "ATOS DA SECRETARIA MUNICIPAL DE ADMINISTRAÇÃO" },
  { title: "PREFEITURA MUNICIPAL DE ITAGUAÍ", subtitle: "ATOS DA SECRETARIA MUNICIPAL DE SAÚDE" },
  { title: "PREFEITURA MUNICIPAL DE ITAGUAÍ", subtitle: "ATOS DA SECRETARIA MUNICIPAL DE EDUCAÇÃO" },
  { title: "PREFEITURA MUNICIPAL DE ITAGUAÍ", subtitle: "ATOS DA SECRETARIA MUNICIPAL DE FAZENDA" },
  { title: "PREFEITURA MUNICIPAL DE ITAGUAÍ", subtitle: "ATOS DA SECRETARIA MUNICIPAL DE LICITAÇÕES E CONTRATOS" },
  { title: "PREFEITURA MUNICIPAL DE ITAGUAÍ", subtitle: "ATOS DA SECRETARIA MUNICIPAL DE ASSISTÊNCIA SOCIAL" },
  { title: "PREFEITURA MUNICIPAL DE ITAGUAÍ", subtitle: "ATOS DA SECRETARIA MUNICIPAL DE CULTURA" },
  { title: "PREFEITURA MUNICIPAL DE ITAGUAÍ", subtitle: "ATOS DA SECRETARIA MUNICIPAL DE OBRAS E URBANISMO" },
  { title: "PREFEITURA MUNICIPAL DE ITAGUAÍ", subtitle: "ATOS DA SECRETARIA MUNICIPAL DE MEIO AMBIENTE" },
  { title: "PREFEITURA MUNICIPAL DE ITAGUAÍ", subtitle: "ATOS DA SECRETARIA MUNICIPAL DE TRANSPORTES" },
  { title: "PORTARIAS", subtitle: "" },
  { title: "DECRETOS", subtitle: "" },
  { title: "EDITAIS E AVISOS", subtitle: "" },
];

const PT_MINOR_WORDS = new Set([
  "a", "o", "as", "os", "e", "ou", "de", "do", "da", "dos", "das",
  "em", "no", "na", "nos", "nas", "por", "pelo", "pela", "pelos", "pelas",
  "para", "com", "sem", "sob", "sobre", "entre", "até", "ao", "aos", "à", "às",
]);

function transformTextCase(
  text: string,
  mode: "upper" | "lower" | "title" | "sentence"
): string {
  if (mode === "upper") return text.toLocaleUpperCase("pt-BR");
  if (mode === "lower") return text.toLocaleLowerCase("pt-BR");
  if (mode === "sentence") {
    const lower = text.toLocaleLowerCase("pt-BR");
    return lower.replace(/(^\s*|[.!?]\s+)([a-zà-öø-ÿ])/g, (_, sep, ch) => {
      return `${sep}${String(ch).toLocaleUpperCase("pt-BR")}`;
    });
  }
  const lower = text.toLocaleLowerCase("pt-BR");
  let wordIdx = 0;
  return lower.replace(/[a-zà-öø-ÿ]+/g, (word) => {
    const isFirst = wordIdx === 0;
    wordIdx++;
    if (!isFirst && PT_MINOR_WORDS.has(word)) return word;
    return word.charAt(0).toLocaleUpperCase("pt-BR") + word.slice(1);
  });
}

interface SuperBlockEditorModalProps {
  open: boolean;
  block: DiagramadorBlock | null;
  initialFocusSnippet?: string | null;
  fontFamily: DiagramadorFontFamily;
  fontSizePt: number;
  lineHeight: number;
  paragraphSpacingPx: number;
  ementaIndentPercent: number;
  onSave: (patch: Partial<DiagramadorBlock>) => void;
  onClose: () => void;
}

export function SuperBlockEditorModal({
  open,
  block,
  initialFocusSnippet,
  fontFamily,
  fontSizePt,
  lineHeight,
  paragraphSpacingPx,
  ementaIndentPercent,
  onSave,
  onClose,
}: SuperBlockEditorModalProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const paperRef = useRef<HTMLDivElement | null>(null);
  const selectedMediaRef = useRef<HTMLElement | null>(null);
  const [selectedMediaBar, setSelectedMediaBar] = useState<{
    top: number;
    left: number;
    label: string;
  } | null>(null);
  const [draftHtml, setDraftHtml] = useState("");
  const [spanAllColumns, setSpanAllColumns] = useState(false);
  const [pageBreakBefore, setPageBreakBefore] = useState(false);
  const [editorZoom, setEditorZoom] = useState<number>(1.15);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showFindBar, setShowFindBar] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replaceQuery, setReplaceQuery] = useState("");
  const [showSecretariaMenu, setShowSecretariaMenu] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  };

  useEffect(() => {
    if (!open || !block) return;
    setDraftHtml(block.html || "<p></p>");
    setSpanAllColumns(Boolean(block.spanAllColumns));
    setPageBreakBefore(Boolean(block.pageBreakBefore));
    setShowFindBar(false);
    setShowSecretariaMenu(false);
    selectedMediaRef.current = null;
    setSelectedMediaBar(null);
    const timer = window.setTimeout(() => {
      const root = editorRef.current;
      if (!root) return;
      root.innerHTML = block.html || "<p></p>";
      root.focus();

      // Se o usuário clicou em uma região específica da folha A4, rola e posiciona o cursor direto lá!
      if (initialFocusSnippet && initialFocusSnippet.trim().length >= 4) {
        const needle = initialFocusSnippet.trim().toLocaleLowerCase("pt-BR");
        const shortNeedle = needle.slice(0, 36);
        const candidates = Array.from(
          root.querySelectorAll<HTMLElement>("p, li, td, th, h1, h2, h3, blockquote")
        );
        const match =
          candidates.find((el) =>
            (el.textContent ?? "")
              .replace(/\s+/g, " ")
              .trim()
              .toLocaleLowerCase("pt-BR")
              .includes(needle)
          ) ??
          candidates.find((el) =>
            (el.textContent ?? "")
              .replace(/\s+/g, " ")
              .trim()
              .toLocaleLowerCase("pt-BR")
              .includes(shortNeedle)
          );
        if (match) {
          match.scrollIntoView({ block: "center", behavior: "smooth" });
          try {
            const range = document.createRange();
            range.selectNodeContents(match);
            range.collapse(true);
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(range);
          } catch {
            // fallback
          }
          const prevBg = match.style.backgroundColor;
          match.style.backgroundColor = "rgba(59, 130, 246, 0.16)";
          match.style.borderRadius = "4px";
          window.setTimeout(() => {
            match.style.backgroundColor = prevBg;
          }, 1400);
        }
      }
    }, 35);
    return () => window.clearTimeout(timer);
  }, [open, block, initialFocusSnippet]);

  // Atalhos internos: Esc fecha, Ctrl+F abre busca, Ctrl+Enter salva e fecha
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "Escape") {
        e.preventDefault();
        if (selectedMediaRef.current) {
          selectedMediaRef.current.style.outline = "";
          selectedMediaRef.current.style.outlineOffset = "";
          selectedMediaRef.current = null;
          setSelectedMediaBar(null);
        } else if (showFindBar) {
          setShowFindBar(false);
        } else {
          onClose();
        }
      } else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedMediaRef.current &&
        editorRef.current?.contains(selectedMediaRef.current)
      ) {
        e.preventDefault();
        selectedMediaRef.current.remove();
        selectedMediaRef.current = null;
        setSelectedMediaBar(null);
        syncDraft();
        showToast("PDF / imagem excluído com sucesso.");
      } else if (mod && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setShowFindBar(true);
      } else if (mod && e.key === "Enter") {
        e.preventDefault();
        handleSaveAndClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, showFindBar, draftHtml, spanAllColumns, pageBreakBefore]);

  const stats = useMemo(() => {
    const plain = draftHtml
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    const words = plain ? plain.split(/\s+/).length : 0;
    const paras = (draftHtml.match(/<(p|li|tr)\b/gi) ?? []).length;
    return { words, chars: plain.length, paras };
  }, [draftHtml]);

  const findMatchCount = useMemo(() => {
    const q = findQuery.trim();
    if (!q) return 0;
    const plain = draftHtml
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ");
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return (plain.match(new RegExp(escaped, "gi")) ?? []).length;
  }, [draftHtml, findQuery]);

  const mediaCount = useMemo(() => {
    const pdfMatches = draftHtml.match(/gazette-pdf-embed/g)?.length ?? 0;
    const imgMatches = draftHtml.match(/<img\b/gi)?.length ?? 0;
    return Math.max(pdfMatches, imgMatches);
  }, [draftHtml]);

  if (!open || !block) return null;

  const syncDraft = () => {
    if (!editorRef.current) return;
    setDraftHtml(editorRef.current.innerHTML);
  };

  const clearSelectedMedia = () => {
    if (selectedMediaRef.current) {
      selectedMediaRef.current.style.outline = "";
      selectedMediaRef.current.style.outlineOffset = "";
      selectedMediaRef.current = null;
    }
    setSelectedMediaBar(null);
  };

  const selectMediaElement = (mediaEl: HTMLElement) => {
    clearSelectedMedia();
    const paper = paperRef.current;
    if (!paper) return;
    mediaEl.style.outline = "2px solid #2563eb";
    mediaEl.style.outlineOffset = "2px";
    selectedMediaRef.current = mediaEl;
    const pRect = paper.getBoundingClientRect();
    const mRect = mediaEl.getBoundingClientRect();
    const label =
      mediaEl.getAttribute("data-pdf-name") ||
      mediaEl.querySelector("img")?.getAttribute("alt") ||
      "PDF / Imagem";
    setSelectedMediaBar({
      top: Math.max(8, mRect.top - pRect.top + 8),
      left: Math.max(8, mRect.right - pRect.left - 175),
      label,
    });
  };

  const handleRemoveSelectedOrSingleMedia = () => {
    const root = editorRef.current;
    if (!root) return;
    if (selectedMediaRef.current && root.contains(selectedMediaRef.current)) {
      selectedMediaRef.current.remove();
      selectedMediaRef.current = null;
      setSelectedMediaBar(null);
      syncDraft();
      showToast("PDF / imagem excluído com sucesso.");
      return;
    }
    const mediaNodes = Array.from(
      root.querySelectorAll<HTMLElement>(".gazette-pdf-embed, img")
    ).filter((el) => !(el.tagName === "IMG" && el.closest(".gazette-pdf-embed")));
    if (mediaNodes.length === 0) {
      showToast("Nenhum PDF ou imagem encontrado neste bloco.");
      return;
    }
    if (mediaNodes.length === 1) {
      mediaNodes[0].remove();
      syncDraft();
      showToast("PDF / imagem excluído com sucesso.");
      return;
    }
    selectMediaElement(mediaNodes[0]);
    mediaNodes[0].scrollIntoView({ block: "center", behavior: "smooth" });
    showToast("PDF selecionado! Clique em 'Excluir PDF selecionado' ou aperte Delete.");
  };

  const handleSaveAndClose = () => {
    clearSelectedMedia();
    const finalHtml = editorRef.current ? editorRef.current.innerHTML : draftHtml;
    onSave({
      html: finalHtml,
      spanAllColumns,
      pageBreakBefore,
    });
    onClose();
  };

  const getSelectedParagraphs = (): HTMLElement[] => {
    const root = editorRef.current;
    if (!root) return [];
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return [];
    const range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return [];

    const findBlock = (node: Node | null): HTMLElement | null => {
      let curr: Node | null = node;
      while (curr && curr !== root) {
        if (
          curr instanceof HTMLElement &&
          /^(P|DIV|H1|H2|H3|BLOCKQUOTE|LI|TD|TH)$/.test(curr.tagName)
        ) {
          return curr;
        }
        curr = curr.parentNode;
      }
      return null;
    };

    const startBlock = findBlock(range.startContainer);
    const endBlock = findBlock(range.endContainer);
    if (startBlock && endBlock && startBlock === endBlock) return [startBlock];

    const hits = Array.from(
      root.querySelectorAll("p, div, h1, h2, h3, blockquote, li, td, th")
    ).filter((el): el is HTMLElement => el instanceof HTMLElement && range.intersectsNode(el));
    if (hits.length > 0) return hits;
    return startBlock ? [startBlock] : [];
  };

  const getActiveTableCell = (): HTMLTableCellElement | null => {
    const root = editorRef.current;
    if (!root) return null;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const node = sel.anchorNode;
    const el = node instanceof HTMLElement ? node : node?.parentElement ?? null;
    const cell = el?.closest("td, th") as HTMLTableCellElement | null;
    return cell && root.contains(cell) ? cell : null;
  };

  const exec = (cmd: string, value?: string) => {
    const root = editorRef.current;
    if (!root) return;
    root.focus();

    // Alinhamento direto no estilo do parágrafo para nunca corromper HTML
    if (
      cmd === "justifyLeft" ||
      cmd === "justifyCenter" ||
      cmd === "justifyRight" ||
      cmd === "justifyFull"
    ) {
      const alignMap: Record<string, string> = {
        justifyLeft: "left",
        justifyCenter: "center",
        justifyRight: "right",
        justifyFull: "justify",
      };
      const paras = getSelectedParagraphs();
      if (paras.length > 0) {
        for (const p of paras) {
          p.style.textAlign = alignMap[cmd];
        }
        syncDraft();
        return;
      }
    }

    document.execCommand(cmd, false, value);
    syncDraft();
  };

  const applyFontFamily = (family: DiagramadorFontFamily) => {
    const paras = getSelectedParagraphs();
    const stack =
      family === "Calibri"
        ? 'Calibri, "Segoe UI", Arial, sans-serif'
        : family === "Arial"
        ? "Arial, Helvetica, sans-serif"
        : '"Times New Roman", Georgia, serif';
    if (paras.length > 0) {
      for (const p of paras) {
        p.style.fontFamily = stack;
      }
      syncDraft();
      showToast(`Fonte alterada para ${family}.`);
    }
  };

  const adjustFontSize = (deltaPt: number) => {
    const paras = getSelectedParagraphs();
    if (paras.length === 0) {
      showToast("Clique em um parágrafo para ajustar o tamanho da fonte.");
      return;
    }
    let lastPt = fontSizePt;
    for (const p of paras) {
      const currentPx = parseFloat(window.getComputedStyle(p).fontSize) || fontSizePt * 1.333;
      const currentPt = Math.round((currentPx * 0.75) * 2) / 2;
      const nextPt = Math.max(6, Math.min(24, Number((currentPt + deltaPt).toFixed(1))));
      lastPt = nextPt;
      p.style.fontSize = `${nextPt}pt`;
    }
    syncDraft();
    showToast(`Tamanho da fonte: ${lastPt.toFixed(1)} pt`);
  };

  const applyCase = (mode: "upper" | "lower" | "title" | "sentence") => {
    const root = editorRef.current;
    if (!root) return;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed && root.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      const walker = document.createTreeWalker(
        range.commonAncestorContainer.nodeType === Node.TEXT_NODE
          ? range.commonAncestorContainer.parentNode || root
          : range.commonAncestorContainer,
        NodeFilter.SHOW_TEXT
      );
      const textNodes: Text[] = [];
      let n: Node | null;
      while ((n = walker.nextNode())) {
        if (range.intersectsNode(n)) textNodes.push(n as Text);
      }
      for (const tn of textNodes) {
        const val = tn.nodeValue ?? "";
        const start = tn === range.startContainer ? range.startOffset : 0;
        const end = tn === range.endContainer ? range.endOffset : val.length;
        if (end <= start) continue;
        tn.nodeValue =
          val.slice(0, start) + transformTextCase(val.slice(start, end), mode) + val.slice(end);
      }
      syncDraft();
      return;
    }

    const paras = getSelectedParagraphs();
    for (const p of paras) {
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      let n: Node | null;
      while ((n = walker.nextNode())) {
        const tn = n as Text;
        if (tn.nodeValue) tn.nodeValue = transformTextCase(tn.nodeValue, mode);
      }
    }
    syncDraft();
  };

  const togglePreamble = () => {
    const paras = getSelectedParagraphs();
    if (paras.length === 0) return;
    const allHave = paras.every((p) => p.classList.contains("gazette-ementa"));
    for (const p of paras) {
      if (allHave) {
        p.classList.remove("gazette-ementa");
        p.style.marginLeft = "";
      } else {
        p.classList.add("gazette-ementa");
        p.style.marginLeft = "";
      }
    }
    syncDraft();
  };

  const adjustIndent = (deltaPercent: number) => {
    const paras = getSelectedParagraphs();
    for (const p of paras) {
      const curr = parseFloat(p.style.marginLeft);
      const base = Number.isFinite(curr)
        ? curr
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
    syncDraft();
  };

  const adjustParaGap = (deltaPx: number) => {
    const paras = getSelectedParagraphs();
    if (paras.length === 0) return;
    let lastPx = paragraphSpacingPx;
    for (const p of paras) {
      const curr = parseFloat(p.style.marginBottom);
      const base = Number.isFinite(curr) ? curr : paragraphSpacingPx;
      const next = Math.max(0, Math.min(28, Math.round(base + deltaPx)));
      lastPx = next;
      p.style.setProperty("margin-bottom", `${next}px`, "important");
    }
    syncDraft();
    showToast(`Espaço abaixo do parágrafo: ${lastPx}px`);
  };

  const applyLineHeight = (val: string) => {
    const paras = getSelectedParagraphs();
    for (const p of paras) {
      if (val === "default") {
        p.style.removeProperty("line-height");
      } else {
        p.style.setProperty("line-height", val, "important");
      }
    }
    syncDraft();
  };

  const cleanFormatting = () => {
    const paras = getSelectedParagraphs();
    if (paras.length === 0) {
      showToast("Selecione ou clique em um parágrafo para limpar formatação.");
      return;
    }
    for (const p of paras) {
      p.removeAttribute("style");
      p.classList.remove("gazette-ementa");
      p.querySelectorAll<HTMLElement>("span, font").forEach((sp) => {
        sp.removeAttribute("style");
        sp.removeAttribute("face");
        sp.removeAttribute("color");
        sp.removeAttribute("size");
      });
    }
    syncDraft();
    showToast("Formatação limpa — voltou ao padrão do Jornal Oficial.");
  };

  const insertHtmlAtCursor = (snippetHtml: string, label: string) => {
    const root = editorRef.current;
    if (!root) return;
    root.focus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && root.contains(sel.anchorNode)) {
      document.execCommand("insertHTML", false, snippetHtml);
    } else {
      root.insertAdjacentHTML("beforeend", snippetHtml);
    }
    syncDraft();
    showToast(label);
  };

  const insertSecretariaBox = (title: string, subtitle: string) => {
    const inner = subtitle
      ? `<strong>${title}</strong><br/><strong>${subtitle}</strong>`
      : `<strong>${title}</strong>`;
    const html = `<table class="gazette-header-box"><tbody><tr><td>${inner}</td></tr></tbody></table><p><br/></p>`;
    insertHtmlAtCursor(html, `Caixa "${subtitle || title}" inserida.`);
    setShowSecretariaMenu(false);
  };

  const insertTable = (rows: number, cols: number) => {
    const headCells = Array.from({ length: cols }, (_, i) => `<th>Coluna ${i + 1}</th>`).join("");
    const bodyRows = Array.from({ length: rows - 1 }, () => {
      const tds = Array.from({ length: cols }, () => `<td>&nbsp;</td>`).join("");
      return `<tr>${tds}</tr>`;
    }).join("");
    const html = `<table><tbody><tr>${headCells}</tr>${bodyRows}</tbody></table><p><br/></p>`;
    insertHtmlAtCursor(html, `Tabela ${rows}×${cols} inserida.`);
  };

  const insertSignature = () => {
    const html = `<p style="text-align:left"><strong>(a) Nome Completo</strong></p><p style="text-align:left">Secretário Municipal de ...</p><p style="text-align:left">Matrícula: 00.000</p><p><br/></p>`;
    insertHtmlAtCursor(html, "Bloco de assinatura inserido (alinhado à esquerda).");
  };

  const handleTableAction = (
    action: "add-row" | "del-row" | "add-col" | "del-col" | "merge-table" | "split-up" | "split-down"
  ) => {
    const cell = getActiveTableCell();
    if (!cell) {
      showToast("Clique dentro de uma célula de tabela primeiro.");
      return;
    }
    const tr = cell.closest("tr");
    const table = cell.closest("table");
    if (!tr || !table) return;
    const cellIdx = Array.from(tr.children).indexOf(cell);

    if (action === "merge-table") {
      const isEmptySpacer = (el: Element): boolean => {
        if (el.tagName === "BR") return true;
        if (el.tagName === "P" || el.tagName === "DIV") {
          if (el.querySelector("table, img")) return false;
          return (el.textContent ?? "").replace(/\u00a0/g, "").trim().length === 0;
        }
        return false;
      };
      const findAdj = (dir: "next" | "prev") => {
        const spacers: Element[] = [];
        let cur: Element | null =
          dir === "next" ? table.nextElementSibling : table.previousElementSibling;
        while (cur) {
          if (cur.tagName === "TABLE") {
            if (cur.classList.contains("gazette-header-box")) return null;
            return { target: cur as HTMLTableElement, spacers };
          }
          if (isEmptySpacer(cur)) {
            spacers.push(cur);
            cur = dir === "next" ? cur.nextElementSibling : cur.previousElementSibling;
            continue;
          }
          return null;
        }
        return null;
      };

      const nextFound = findAdj("next");
      const prevFound = nextFound ? null : findAdj("prev");
      const pair = nextFound
        ? { top: table, bottom: nextFound.target, spacers: nextFound.spacers }
        : prevFound
          ? { top: prevFound.target, bottom: table, spacers: prevFound.spacers }
          : null;

      if (!pair) {
        showToast("Nenhuma tabela imediatamente abaixo ou acima para juntar.");
        return;
      }

      const topRows = Array.from(pair.top.rows);
      const bottomRows = Array.from(pair.bottom.rows);
      let startIdx = 0;
      if (topRows.length > 0 && bottomRows.length > 1) {
        const topHeader = Array.from(topRows[0].cells).map((c) =>
          (c.textContent ?? "").replace(/\s+/g, " ").trim().toLowerCase()
        );
        const bottomFirst = Array.from(bottomRows[0].cells).map((c) =>
          (c.textContent ?? "").replace(/\s+/g, " ").trim().toLowerCase()
        );
        if (
          topHeader.length > 0 &&
          topHeader.length === bottomFirst.length &&
          topHeader.some((t) => t.length > 0) &&
          topHeader.every((t, i) => t === bottomFirst[i])
        ) {
          startIdx = 1;
        }
      }
      let targetBody = pair.top.tBodies[pair.top.tBodies.length - 1] ?? null;
      if (!targetBody) {
        targetBody = document.createElement("tbody");
        pair.top.appendChild(targetBody);
      }
      for (let i = startIdx; i < bottomRows.length; i++) {
        targetBody.appendChild(bottomRows[i]);
      }
      pair.spacers.forEach((s) => s.remove());
      pair.bottom.remove();
      syncDraft();
      showToast("Tabelas unidas em uma única tabela contínua!");
      return;
    }

    if (action === "split-up" || action === "split-down") {
      const allRows = Array.from(table.rows);
      const rowIdx = allRows.indexOf(tr);
      const splitIndex = action === "split-up" ? rowIdx : rowIdx + 1;
      if (splitIndex <= 0 || splitIndex >= allRows.length) {
        showToast(
          action === "split-up"
            ? "Não há linhas acima desta para separar a tabela."
            : "Não há linhas abaixo desta para separar a tabela."
        );
        return;
      }

      const bottomTable = document.createElement("table");
      Array.from(table.attributes).forEach((attr) =>
        bottomTable.setAttribute(attr.name, attr.value)
      );
      const colgroup = table.querySelector(":scope > colgroup");
      if (colgroup) {
        bottomTable.appendChild(colgroup.cloneNode(true));
      }
      const bottomBody = document.createElement("tbody");
      for (let i = splitIndex; i < allRows.length; i++) {
        bottomBody.appendChild(allRows[i]);
      }
      bottomTable.appendChild(bottomBody);

      const spacer = document.createElement("p");
      spacer.innerHTML = "<br>";
      table.after(spacer, bottomTable);
      syncDraft();
      showToast(
        action === "split-up"
          ? "Tabela separada acima da linha selecionada!"
          : "Tabela separada abaixo da linha selecionada!"
      );
      return;
    }

    if (action === "add-row") {
      const newTr = document.createElement("tr");
      const count = tr.children.length || 2;
      for (let i = 0; i < count; i++) {
        const td = document.createElement("td");
        td.innerHTML = "&nbsp;";
        newTr.appendChild(td);
      }
      tr.parentElement?.insertBefore(newTr, tr.nextSibling);
    } else if (action === "del-row") {
      const rows = table.querySelectorAll("tr");
      if (rows.length <= 1) table.remove();
      else tr.remove();
    } else if (action === "add-col") {
      table.querySelectorAll("tr").forEach((row, idx) => {
        const el = document.createElement(idx === 0 && row.querySelector("th") ? "th" : "td");
        el.innerHTML = "&nbsp;";
        const ref = row.children[cellIdx + 1] ?? null;
        row.insertBefore(el, ref);
      });
    } else if (action === "del-col") {
      let empty = false;
      table.querySelectorAll("tr").forEach((row) => {
        if (row.children.length <= 1) empty = true;
        else if (row.children[cellIdx]) row.children[cellIdx].remove();
      });
      if (empty) table.remove();
    }
    syncDraft();
  };

  const handleSmartNormalizeBlock = () => {
    const root = editorRef.current;
    if (!root) return;
    let fixedSpaces = 0;
    let centeredTitles = 0;

    // 1. Limpa espaços duplos e corrige palavras coladas (ex.: PadelaSecretário)
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n: Node | null;
    while ((n = walker.nextNode())) {
      const tn = n as Text;
      const before = tn.nodeValue ?? "";
      let after = before.replace(/[ \t]{2,}/g, " ");
      after = after.replace(
        /([a-zà-öø-ÿ]{3,})([A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ]{3,})/g,
        (full, left: string, right: string) => {
          if (/^(Mc|Mac|Di|De|La|Le|Van|Von|eSocial|iPhone|iPad|YouTube|LinkedIn|JavaScript|TypeScript)$/i.test(full)) {
            return full;
          }
          return `${left} ${right}`;
        }
      );
      if (after !== before) {
        tn.nodeValue = after;
        fixedSpaces++;
      }
    }

    // 2. Centraliza títulos oficiais, padroniza datas (esquerda, sem negrito) e assinaturas ((a) Nome negrito à esquerda)
    const centeredTitleRe =
      /^(ERRATA\b|EXTRATO\b|AVISO\b|EDITAL\b|CHAMAMENTO\s+P[ÚU]BLICO\b|RESULTADO\b|HOMOLOGA[ÇC][ÃA]O\b|ADJUDICA[ÇC][ÃA]O\b|TERMO\s+DE\b|PRORROGA[ÇC][ÃA]O\b|RECURSO\b|ANEXO\b|CONVOCA[ÇC][ÃA]O\b|RETIFICA[ÇC][ÃA]O\b|PORTARIA\s+CONJUNTA\b|PROCESSO\s+ADMINISTRATIVO\b)/i;
    const dateLineRe =
      /^(?:Itagua[íi](?:\s*[-–/]\s*RJ)?|[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ]+(?:\s+[A-Za-zÀ-ÖØ-öø-ÿ]+){0,2}(?:\s*[-–/]\s*[A-Z]{2})?),\s*\d{1,2}\s+de\s+[a-zç]+\s+de\s+\d{4}\.?$/i;
    const ataHeadingRe =
      /^ATA(?:\s*$|\s+(?:N[º°o]|DA\b|DE\b|DO\b|DOS\b|DAS\b|SESS[ÃA]O\b|COMPLEMENTAR\b|CIRCUNSTANCIADA\b|DE\s+REGISTRO\b))/i;
    const portariaHeadingRe = /^PORTARIA\b/i;
    const signatureStartRe = /^\(a\)\s+/i;
    const pluralSignatureRe = /^\(aa\)\s+/i;
    const signatureFollowupRe =
      /^(Secret[áa]ri|Subsecret|Prefeit|Vice-Prefeit|Procurador|Controlador|Presidente|Diretor|Ouvidor|Coordenador|Chefe|Gestor|Ordenador|Matr[íi]cula|Portaria|Decreto|CPF|OAB|CREA|CRM|CRC|CAU|CRN|COREN)/i;
    const inlineRoleSplitRe =
      /^(\(a\)\s+.+?)\s+((?:Secret[áa]ri[oa]|Subsecret[áa]ri[oa]|Prefeit[oa]|Vice-Prefeit[oa]|Procurador(?:a)?|Controlador(?:a)?|Presidente|Diretor(?:a)?|Ouvidor(?:a)?|Coordenador(?:a)?|Chefe|Gestor(?:a)?|Ordenador(?:a)?)\b.*)$/i;
    const escHtml = (s: string) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const isEmptySpacerP = (el: Element | null): boolean =>
      el !== null &&
      el.tagName === "P" &&
      (el.textContent ?? "").replace(/\u00a0/g, "").trim().length === 0 &&
      !el.querySelector("img, table");

    const allParas = Array.from(root.querySelectorAll<HTMLElement>("p"));
    allParas.forEach((p, idx) => {
      if (p.closest("table")) return;
      const text = (p.textContent ?? "").replace(/\s+/g, " ").trim();
      if (!text) return;

      if (text.length <= 140 && (ataHeadingRe.test(text) || portariaHeadingRe.test(text))) {
        const prevEl = p.previousElementSibling;
        const prevIsHeaderBox =
          prevEl !== null && prevEl.classList.contains("gazette-header-box");
        if (prevEl && !isEmptySpacerP(prevEl) && !prevIsHeaderBox && p.parentElement) {
          const spacer = p.ownerDocument.createElement("p");
          spacer.innerHTML = "<br>";
          p.parentElement.insertBefore(spacer, p);
        }
        if (ataHeadingRe.test(text)) return;
      }

      if (pluralSignatureRe.test(text)) {
        p.style.textAlign = "left";
        const afterSig = p.nextElementSibling;
        if (!isEmptySpacerP(afterSig) && p.parentElement) {
          const spacer = p.ownerDocument.createElement("p");
          spacer.innerHTML = "<br>";
          p.parentElement.insertBefore(spacer, p.nextSibling);
        }
        return;
      }

      if (text.length <= 70 && dateLineRe.test(text)) {
        p.style.textAlign = "left";
        p.style.removeProperty("font-weight");
        p.innerHTML = escHtml(text);
        return;
      }

      if (text.length <= 140 && centeredTitleRe.test(text)) {
        p.style.textAlign = "center";
        centeredTitles++;
        return;
      }

      if (signatureStartRe.test(text)) {
        p.style.textAlign = "left";
        p.style.removeProperty("font-weight");
        let lastSigEl: HTMLElement = p;
        const hasBr = /<br\s*\/?>/i.test(p.innerHTML);
        if (!hasBr) {
          const splitRole = text.match(inlineRoleSplitRe);
          if (splitRole) {
            p.innerHTML = `<strong>${escHtml(splitRole[1].trim())}</strong>`;
            if (p.parentElement) {
              const roleP = p.ownerDocument.createElement("p");
              roleP.style.textAlign = "left";
              roleP.innerHTML = escHtml(splitRole[2].trim());
              p.parentElement.insertBefore(roleP, p.nextSibling);
              lastSigEl = roleP;
            }
          } else {
            p.innerHTML = `<strong>${escHtml(text)}</strong>`;
          }
        } else {
          const parts = p.innerHTML.split(/(<br\s*\/?>)/i);
          if (parts.length > 0) {
            const firstLinePlain = parts[0].replace(/<[^>]+>/g, "").trim();
            if (firstLinePlain) parts[0] = `<strong>${escHtml(firstLinePlain)}</strong>`;
            for (let k = 2; k < parts.length; k += 2) {
              const plainPart = parts[k].replace(/<[^>]+>/g, "").trim();
              if (plainPart) parts[k] = escHtml(plainPart);
            }
            p.innerHTML = parts.join("");
          }
        }
        for (let j = 1; j <= 2 && idx + j < allParas.length; j++) {
          const nextP = allParas[idx + j];
          if (nextP.closest("table")) break;
          const nextText = (nextP.textContent ?? "").replace(/\s+/g, " ").trim();
          if (nextText.length > 0 && nextText.length <= 95 && signatureFollowupRe.test(nextText)) {
            nextP.style.textAlign = "left";
            nextP.style.removeProperty("font-weight");
            nextP.innerHTML = escHtml(nextText);
            lastSigEl = nextP;
          } else {
            break;
          }
        }
        const afterSig = lastSigEl.nextElementSibling as HTMLElement | null;
        const alreadyHasBlankLine =
          afterSig !== null &&
          afterSig.tagName === "P" &&
          (afterSig.textContent ?? "").replace(/\u00a0/g, "").trim().length === 0 &&
          !afterSig.querySelector("img, table");
        if (!alreadyHasBlankLine && lastSigEl.parentElement) {
          const spacer = lastSigEl.ownerDocument.createElement("p");
          spacer.innerHTML = "<br>";
          lastSigEl.parentElement.insertBefore(spacer, lastSigEl.nextSibling);
        }
      }
    });

    syncDraft();
    showToast(
      `Padronizado: ${centeredTitles} título(s) centralizado(s) e ${fixedSpaces} ajuste(s) de texto.`
    );
  };

  const handleReplaceAll = () => {
    const q = findQuery.trim();
    if (!q || !editorRef.current) return;
    const result = replaceInHtmlTextNodes(editorRef.current.innerHTML, q, replaceQuery, {
      replaceAll: true,
    });
    if (result.count > 0) {
      editorRef.current.innerHTML = result.html;
      syncDraft();
      showToast(`${result.count} ocorrência(s) substituída(s).`);
    } else {
      showToast("Nenhuma ocorrência encontrada.");
    }
  };

  const fontStack =
    fontFamily === "Calibri"
      ? 'Calibri, "Segoe UI", Arial, sans-serif'
      : fontFamily === "Arial"
      ? "Arial, Helvetica, sans-serif"
      : '"Times New Roman", Georgia, serif';

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 backdrop-blur-xs print:hidden ${
        isFullscreen ? "p-0" : "p-3 sm:p-5"
      }`}
    >
      <div
        className={`animate-scale-in flex flex-col overflow-hidden bg-white shadow-2xl transition-all duration-150 ${
          isFullscreen
            ? "h-screen w-screen max-w-none rounded-none border-0"
            : "h-[90vh] w-full max-w-5xl rounded-2xl border border-zinc-200"
        }`}
      >
        {/* CABEÇALHO DO MODAL */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50/90 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white shadow-xs">
              <PenLine className="h-3.5 w-3.5" />
              Super Editor de Bloco
            </span>
            <span className="text-[11px] font-medium text-zinc-500">
              {stats.words} palavras · {stats.paras} parágrafos · {stats.chars} caracteres
            </span>
            {toast && (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                {toast}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700">
              <input
                type="checkbox"
                checked={spanAllColumns}
                onChange={(e) => setSpanAllColumns(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-primary"
              />
              Largura total
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700">
              <input
                type="checkbox"
                checked={pageBreakBefore}
                onChange={(e) => setPageBreakBefore(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-primary"
              />
              Nova página
            </label>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsFullscreen((v) => !v)}
              className="tactile-press h-8 rounded-lg px-2.5 text-xs text-zinc-700"
              title={isFullscreen ? "Sair da tela cheia" : "Expandir editor para tela cheia"}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" />
                  Restaurar
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" />
                  Tela Cheia
                </>
              )}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="h-8 rounded-lg text-xs text-zinc-600"
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              onClick={handleSaveAndClose}
              className="tactile-press h-8 rounded-lg text-xs"
              title="Salvar alterações no bloco e fechar (Ctrl + Enter)"
            >
              <Check className="h-3.5 w-3.5" />
              Aplicar &amp; Fechar
            </Button>
          </div>
        </div>

        {/* RIBBON SUPER COMPLETA (2 LINHAS) */}
        <div className="space-y-1.5 border-b border-zinc-200 bg-white px-3.5 py-2">
          {/* LINHA 1: Histórico, Fonte, Formatação, Alinhamento, Listas e Espaçamento */}
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("undo")}
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
              title="Desfazer (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("redo")}
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
              title="Refazer (Ctrl+Y)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <div className="mx-1 h-4 w-px bg-zinc-200" />

            <select
              aria-label="Fonte"
              defaultValue=""
              onChange={(e) => {
                const v = e.target.value as DiagramadorFontFamily | "";
                if (v) applyFontFamily(v);
                e.target.value = "";
              }}
              className="h-7 w-[72px] rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 text-[11px] font-medium text-zinc-700 outline-none hover:bg-white"
            >
              <option value="" disabled>
                Fonte
              </option>
              <option value="Calibri">Calibri</option>
              <option value="Arial">Arial</option>
              <option value="Times New Roman">Times</option>
            </select>

            <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[10.5px] font-bold text-zinc-700">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => adjustFontSize(-0.5)}
                className="rounded px-1.5 py-0.5 hover:bg-white"
                title="Diminuir fonte (-0.5pt)"
              >
                A-
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => adjustFontSize(0.5)}
                className="rounded px-1.5 py-0.5 hover:bg-white"
                title="Aumentar fonte (+0.5pt)"
              >
                A+
              </button>
            </div>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("bold")}
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
              title="Negrito (Ctrl+B)"
            >
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("italic")}
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
              title="Itálico (Ctrl+I)"
            >
              <Italic className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("underline")}
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
              title="Sublinhado (Ctrl+U)"
            >
              <Underline className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("strikeThrough")}
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
              title="Tachado"
            >
              <Strikethrough className="h-3.5 w-3.5" />
            </button>

            <select
              aria-label="Maiúsculas e minúsculas"
              defaultValue=""
              onChange={(e) => {
                const v = e.target.value as "upper" | "lower" | "title" | "sentence" | "";
                if (v) applyCase(v);
                e.target.value = "";
              }}
              className="h-7 w-[50px] rounded-lg border border-zinc-200 bg-zinc-50 px-1 text-[11px] font-semibold text-zinc-700 outline-none hover:bg-white"
              title="Maiúsculas e minúsculas"
            >
              <option value="" disabled>
                Aa
              </option>
              <option value="upper">MAIÚSCULAS</option>
              <option value="lower">minúsculas</option>
              <option value="title">Iniciais Maiúsculas</option>
              <option value="sentence">Primeira da frase</option>
            </select>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={cleanFormatting}
              className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
              title="Limpar formatação do parágrafo selecionado"
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>

            <div className="mx-1 h-4 w-px bg-zinc-200" />

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("justifyLeft")}
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
              title="Alinhar à esquerda"
            >
              <AlignLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("justifyCenter")}
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
              title="Centralizar"
            >
              <AlignCenter className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("justifyRight")}
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
              title="Alinhar à direita"
            >
              <AlignRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("justifyFull")}
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
              title="Justificar"
            >
              <AlignJustify className="h-3.5 w-3.5" />
            </button>

            <div className="mx-1 h-4 w-px bg-zinc-200" />

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("insertUnorderedList")}
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
              title="Lista com marcadores"
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => exec("insertOrderedList")}
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
              title="Lista numerada"
            >
              <ListOrdered className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={togglePreamble}
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/90 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
              title="Preâmbulo / Ementa (recuo à direita)"
            >
              <Pilcrow className="h-3 w-3" />
              Preâmbulo
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => adjustIndent(-5)}
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
              title="Diminuir recuo (-5%)"
            >
              <IndentDecrease className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => adjustIndent(5)}
              className="rounded-lg p-1.5 text-zinc-700 hover:bg-zinc-100"
              title="Aumentar recuo (+5%)"
            >
              <IndentIncrease className="h-3.5 w-3.5" />
            </button>

            <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[10.5px] font-semibold text-zinc-700">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => adjustParaGap(-2)}
                className="rounded px-1.5 py-0.5 hover:bg-white"
                title="Diminuir espaço abaixo do parágrafo"
              >
                ¶-
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => adjustParaGap(2)}
                className="rounded px-1.5 py-0.5 hover:bg-white"
                title="Aumentar espaço abaixo do parágrafo"
              >
                ¶+
              </button>
            </div>

            <select
              aria-label="Entrelinha"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) applyLineHeight(e.target.value);
                e.target.value = "";
              }}
              className="h-7 w-[64px] rounded-lg border border-zinc-200 bg-zinc-50 px-1.5 text-[11px] font-medium text-zinc-700 outline-none hover:bg-white"
              title="Entrelinha do parágrafo"
            >
              <option value="" disabled>
                Linha
              </option>
              <option value="default">Padrão</option>
              <option value="1.0">1.00×</option>
              <option value="1.05">1.05×</option>
              <option value="1.15">1.15×</option>
              <option value="1.25">1.25×</option>
              <option value="1.4">1.40×</option>
              <option value="1.6">1.60×</option>
            </select>
          </div>

          {/* LINHA 2: Inserções Oficiais, Ferramentas de Tabela, Padronização, Busca e Zoom de Leitura */}
          <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-100 pt-1.5">
            {/* Inserir Caixa de Secretaria (1 clique) */}
            <div className="relative">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setShowSecretariaMenu((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold text-zinc-800 hover:bg-zinc-100"
              >
                <Building2 className="h-3.5 w-3.5 text-blue-600" />
                + Caixa Secretaria
              </button>
              {showSecretariaMenu && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setShowSecretariaMenu(false)}
                  />
                  <div className="absolute left-0 top-full z-20 mt-1 max-h-64 w-80 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl">
                    {SECRETARIA_PRESETS.map((preset) => (
                      <button
                        key={`${preset.title}-${preset.subtitle}`}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => insertSecretariaBox(preset.title, preset.subtitle)}
                        className="flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left transition hover:bg-blue-50"
                      >
                        <span className="text-[11px] font-bold text-zinc-900">
                          {preset.subtitle || preset.title}
                        </span>
                        {preset.subtitle && (
                          <span className="text-[10px] text-zinc-400">{preset.title}</span>
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={insertSignature}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
              title="Inserir bloco de assinatura centralizado"
            >
              <PenLine className="h-3 w-3 text-indigo-600" />
              + Assinatura
            </button>

            <div className="mx-0.5 h-4 w-px bg-zinc-200" />

            {/* Ferramentas de Tabela */}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertTable(3, 2)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
              title="Inserir nova tabela 3×2"
            >
              <Table2 className="h-3 w-3 text-emerald-600" />
              + Tabela
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleTableAction("add-row")}
              className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white px-1.5 py-1 text-[10.5px] font-medium text-zinc-700 hover:bg-zinc-50"
              title="Inserir linha abaixo na tabela"
            >
              <Plus className="h-3 w-3" />
              Linha
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleTableAction("del-row")}
              className="inline-flex items-center gap-0.5 rounded-lg border border-red-200 bg-red-50/70 px-1.5 py-1 text-[10.5px] font-medium text-red-700 hover:bg-red-100"
              title="Excluir linha da tabela"
            >
              <Trash2 className="h-3 w-3" />
              Linha
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleTableAction("add-col")}
              className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white px-1.5 py-1 text-[10.5px] font-medium text-zinc-700 hover:bg-zinc-50"
              title="Inserir coluna à direita na tabela"
            >
              <Columns2 className="h-3 w-3" />
              + Col
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleTableAction("del-col")}
              className="inline-flex items-center gap-0.5 rounded-lg border border-red-200 bg-red-50/70 px-1.5 py-1 text-[10.5px] font-medium text-red-700 hover:bg-red-100"
              title="Excluir coluna da tabela"
            >
              <Trash2 className="h-3 w-3" />
              Col
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleTableAction("merge-table")}
              className="inline-flex items-center gap-0.5 rounded-lg border border-emerald-200 bg-emerald-50/80 px-2 py-1 text-[10.5px] font-semibold text-emerald-700 hover:bg-emerald-100"
              title="Juntar esta tabela com a tabela imediatamente abaixo ou acima (remove cabeçalho repetido automaticamente)"
            >
              <Combine className="h-3 w-3" />
              Juntar tabela
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleTableAction("split-up")}
              className="inline-flex items-center gap-0.5 rounded-lg border border-amber-200 bg-amber-50/80 px-2 py-1 text-[10.5px] font-semibold text-amber-700 hover:bg-amber-100"
              title="Separar esta tabela logo acima da linha clicada"
            >
              <Scissors className="h-3 w-3" />
              Separar acima
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleTableAction("split-down")}
              className="inline-flex items-center gap-0.5 rounded-lg border border-amber-200 bg-amber-50/80 px-2 py-1 text-[10.5px] font-semibold text-amber-700 hover:bg-amber-100"
              title="Separar esta tabela logo abaixo da linha clicada"
            >
              <Scissors className="h-3 w-3" />
              Separar abaixo
            </button>
            {mediaCount > 0 && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleRemoveSelectedOrSingleMedia}
                className="inline-flex items-center gap-0.5 rounded-lg border border-red-300 bg-red-50 px-2 py-1 text-[10.5px] font-semibold text-red-700 hover:bg-red-100"
                title="Excluir PDF ou imagem embutido neste bloco (clique no PDF e aperte Delete ou use este botão)"
              >
                <Trash2 className="h-3 w-3" />
                {selectedMediaBar
                  ? "Excluir PDF selecionado"
                  : `Excluir PDF${mediaCount > 1 ? ` (${mediaCount})` : ""}`}
              </button>
            )}

            <div className="mx-0.5 h-4 w-px bg-zinc-200" />

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleSmartNormalizeBlock}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50/90 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
              title="Centraliza títulos oficiais (Errata, Extrato, Aviso, Edital), remove espaços duplos e corrige palavras coladas"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Padronizar Bloco
            </button>

            <button
              type="button"
              onClick={() => setShowFindBar((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                showFindBar
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
              }`}
              title="Localizar e substituir neste bloco (Ctrl+F)"
            >
              <Search className="h-3 w-3" />
              Localizar &amp; Trocar
            </button>

            {/* Zoom de leitura confortável dentro do modal */}
            <div className="ml-auto inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[10.5px] font-semibold">
              {[1, 1.15, 1.35].map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setEditorZoom(z)}
                  className={`rounded-md px-1.5 py-0.5 transition ${
                    editorZoom === z
                      ? "bg-white text-primary shadow-2xs"
                      : "text-zinc-500 hover:text-zinc-800"
                  }`}
                >
                  {Math.round(z * 100)}%
                </button>
              ))}
            </div>
          </div>

          {/* BARRA INLINE DE LOCALIZAR & SUBSTITUIR */}
          {showFindBar && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/60 px-3 py-2">
              <div className="flex items-center gap-1.5">
                <Search className="h-3.5 w-3.5 text-blue-600" />
                <input
                  value={findQuery}
                  onChange={(e) => setFindQuery(e.target.value)}
                  placeholder="Localizar texto..."
                  autoFocus
                  className="h-7 w-48 rounded-lg border border-zinc-200 bg-white px-2 text-xs text-zinc-800 outline-none focus:border-primary"
                />
                {findQuery.trim() && (
                  <span className="text-[11px] font-semibold text-blue-700">
                    {findMatchCount}x
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <Replace className="h-3.5 w-3.5 text-blue-600" />
                <input
                  value={replaceQuery}
                  onChange={(e) => setReplaceQuery(e.target.value)}
                  placeholder="Substituir por..."
                  className="h-7 w-48 rounded-lg border border-zinc-200 bg-white px-2 text-xs text-zinc-800 outline-none focus:border-primary"
                />
              </div>
              <Button
                size="sm"
                onClick={handleReplaceAll}
                disabled={!findQuery.trim() || findMatchCount === 0}
                className="h-7 rounded-lg px-2.5 text-[11px]"
              >
                Substituir todos ({findMatchCount})
              </Button>
              <button
                type="button"
                onClick={() => setShowFindBar(false)}
                className="ml-auto rounded-md p-1 text-zinc-500 hover:bg-white hover:text-zinc-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* FOLHA DE EDIÇÃO AMPLA E CONFORTÁVEL */}
        <div className="flex-1 overflow-y-auto bg-zinc-100/80 p-4 sm:p-6">
          <div
            ref={paperRef}
            className={`relative mx-auto min-h-full rounded-xl border border-zinc-200/90 bg-white px-8 py-7 shadow-sm transition-all duration-150 ${
              isFullscreen ? "max-w-[1160px]" : "max-w-[780px]"
            }`}
            style={{
              fontFamily: fontStack,
              fontSize: `${(fontSizePt * editorZoom).toFixed(1)}pt`,
              lineHeight,
            }}
          >
            {selectedMediaBar && (
              <div
                style={{ top: selectedMediaBar.top, left: selectedMediaBar.left }}
                className="absolute z-30 flex items-center gap-1.5 rounded-lg border border-red-200 bg-white/95 px-2 py-1 text-[11px] font-semibold text-red-700 shadow-md backdrop-blur"
              >
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleRemoveSelectedOrSingleMedia}
                  className="inline-flex items-center gap-1 rounded bg-red-600 px-2 py-0.5 text-white transition hover:bg-red-700"
                  title={`Excluir ${selectedMediaBar.label}`}
                >
                  <Trash2 className="h-3 w-3" />
                  Excluir PDF / Imagem
                </button>
              </div>
            )}
            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              lang="pt-BR"
              spellCheck
              onClick={(e) => {
                const target = e.target as HTMLElement | null;
                const mediaEl =
                  (target?.closest(".gazette-pdf-embed") as HTMLElement | null) ??
                  (target?.tagName === "IMG" ? target : null);
                if (mediaEl && editorRef.current?.contains(mediaEl)) {
                  e.preventDefault();
                  selectMediaElement(mediaEl);
                } else {
                  clearSelectedMedia();
                }
              }}
              onKeyDown={(e) => {
                const root = editorRef.current;
                if (!root || (e.key !== "Backspace" && e.key !== "Delete")) return;
                if (selectedMediaRef.current && root.contains(selectedMediaRef.current)) {
                  e.preventDefault();
                  selectedMediaRef.current.remove();
                  selectedMediaRef.current = null;
                  setSelectedMediaBar(null);
                  syncDraft();
                  showToast("PDF / imagem excluído com sucesso.");
                  return;
                }
                const sel = window.getSelection();
                if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return;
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
                // Permite excluir PDF/imagem adjacente ao cursor com Backspace ou Delete
                if (blockEl instanceof HTMLElement) {
                  const nextEl = blockEl.nextElementSibling as HTMLElement | null;
                  const prevEl = blockEl.previousElementSibling as HTMLElement | null;
                  const isMediaEl = (el: HTMLElement | null) =>
                    Boolean(el && (el.classList.contains("gazette-pdf-embed") || el.tagName === "IMG"));
                  const isAtStart = sel.anchorOffset === 0;
                  if (e.key === "Backspace" && isAtStart && isMediaEl(prevEl)) {
                    e.preventDefault();
                    prevEl!.remove();
                    syncDraft();
                    showToast("PDF / imagem excluído.");
                    return;
                  }
                  if (
                    e.key === "Delete" &&
                    isMediaEl(nextEl) &&
                    (blockEl.textContent ?? "").replace(/\u00a0/g, "").trim().length === 0
                  ) {
                    e.preventDefault();
                    nextEl!.remove();
                    syncDraft();
                    showToast("PDF / imagem excluído.");
                    return;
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
                    const focusTarget = (e.key === "Delete" ? nextEl : prevEl ?? nextEl) ?? null;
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
                    syncDraft();
                  }
                }
              }}
              onInput={syncDraft}
              onPaste={(e) => {
                const html = e.clipboardData?.getData("text/html") ?? "";
                const plain = e.clipboardData?.getData("text/plain") ?? "";
                if (!html && plain.includes("\n")) {
                  e.preventDefault();
                  const lines = plain
                    .replace(/\r\n/g, "\n")
                    .split("\n")
                    .map((l) => l.trim())
                    .filter(Boolean);
                  const esc = (s: string) =>
                    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
                  document.execCommand(
                    "insertHTML",
                    false,
                    lines.map((l) => `<p>${esc(l)}</p>`).join("")
                  );
                  syncDraft();
                }
              }}
              style={
                {
                  "--gazette-ementa-indent": `${ementaIndentPercent}%`,
                  "--gazette-para-gap": `${paragraphSpacingPx}px`,
                } as React.CSSProperties
              }
              className="gazette-content min-h-[60vh] text-zinc-900 outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
