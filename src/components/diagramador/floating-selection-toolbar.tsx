"use client";

import { useEffect, useState } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  Bold,
  Italic,
  Pilcrow,
  Underline,
} from "lucide-react";

interface FloatingSelectionToolbarProps {
  disabled?: boolean;
  onExec: (cmd: string) => void;
  onAdjustFontSize: (deltaPt: number) => void;
  onApplyCase: (mode: "upper" | "lower" | "title" | "sentence") => void;
  onTogglePreamble: () => void;
}

export function FloatingSelectionToolbar({
  disabled,
  onExec,
  onAdjustFontSize,
  onApplyCase,
  onTogglePreamble,
}: FloatingSelectionToolbarProps) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [caseOpen, setCaseOpen] = useState(false);

  useEffect(() => {
    if (disabled) {
      setPos(null);
      return;
    }

    const updatePosition = () => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
        setPos(null);
        setCaseOpen(false);
        return;
      }

      const text = sel.toString().trim();
      if (!text) {
        setPos(null);
        return;
      }

      const range = sel.getRangeAt(0);
      const anchor = range.commonAncestorContainer;
      const el = anchor instanceof HTMLElement ? anchor : anchor.parentElement;
      // Só aparece quando a seleção está dentro de um bloco editável da folha A4
      if (!el?.closest("[data-diagramador-block-id]")) {
        setPos(null);
        return;
      }

      const rect = range.getBoundingClientRect();
      if (rect.width <= 0 && rect.height <= 0) {
        setPos(null);
        return;
      }

      const toolbarW = 360;
      const rawLeft = rect.left + rect.width / 2 - toolbarW / 2;
      const clampedLeft = Math.max(12, Math.min(window.innerWidth - toolbarW - 12, rawLeft));
      const rawTop = rect.top - 44;
      const clampedTop = rawTop < 12 ? rect.bottom + 8 : rawTop;

      setPos({ top: clampedTop, left: clampedLeft });
    };

    const onMouseUp = () => window.setTimeout(updatePosition, 10);
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.shiftKey || e.key === "Escape") {
        if (e.key === "Escape") {
          setPos(null);
          setCaseOpen(false);
        } else {
          updatePosition();
        }
      }
    };
    const onScroll = () => setPos(null);

    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mouseup", onMouseUp);
      document.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [disabled]);

  if (!pos) return null;

  return (
    <div
      style={{ top: `${pos.top}px`, left: `${pos.left}px` }}
      onMouseDown={(e) => e.preventDefault()}
      className="animate-scale-in fixed z-40 flex items-center gap-0.5 rounded-xl border border-zinc-800/15 bg-zinc-900/95 px-1.5 py-1 text-white shadow-xl backdrop-blur-md print:hidden"
    >
      <button
        type="button"
        onClick={() => onExec("bold")}
        className="rounded-lg p-1.5 text-zinc-100 transition hover:bg-white/15"
        title="Negrito (Ctrl+B)"
      >
        <Bold className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onExec("italic")}
        className="rounded-lg p-1.5 text-zinc-100 transition hover:bg-white/15"
        title="Itálico (Ctrl+I)"
      >
        <Italic className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onExec("underline")}
        className="rounded-lg p-1.5 text-zinc-100 transition hover:bg-white/15"
        title="Sublinhado (Ctrl+U)"
      >
        <Underline className="h-3.5 w-3.5" />
      </button>

      <span className="mx-0.5 h-4 w-px bg-white/15" />

      <button
        type="button"
        onClick={() => onAdjustFontSize(-0.5)}
        className="rounded-lg px-1.5 py-1 text-[11px] font-bold text-zinc-100 transition hover:bg-white/15"
        title="Diminuir fonte (-0.5pt)"
      >
        A-
      </button>
      <button
        type="button"
        onClick={() => onAdjustFontSize(0.5)}
        className="rounded-lg px-1.5 py-1 text-[11px] font-bold text-zinc-100 transition hover:bg-white/15"
        title="Aumentar fonte (+0.5pt)"
      >
        A+
      </button>

      <div className="relative">
        <button
          type="button"
          onClick={() => setCaseOpen((v) => !v)}
          className="rounded-lg px-1.5 py-1 text-[11px] font-bold text-zinc-100 transition hover:bg-white/15"
          title="Maiúsculas e minúsculas"
        >
          Aa
        </button>
        {caseOpen && (
          <div className="absolute left-0 top-full mt-1.5 w-40 rounded-xl border border-zinc-200 bg-white p-1 text-zinc-800 shadow-xl">
            {(
              [
                { mode: "upper", label: "MAIÚSCULAS" },
                { mode: "lower", label: "minúsculas" },
                { mode: "title", label: "Iniciais Maiúsculas" },
                { mode: "sentence", label: "Primeira da frase" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.mode}
                type="button"
                onClick={() => {
                  onApplyCase(opt.mode);
                  setCaseOpen(false);
                }}
                className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium hover:bg-blue-50 hover:text-blue-700"
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <span className="mx-0.5 h-4 w-px bg-white/15" />

      <button
        type="button"
        onClick={() => onExec("justifyLeft")}
        className="rounded-lg p-1.5 text-zinc-100 transition hover:bg-white/15"
        title="Alinhar à esquerda"
      >
        <AlignLeft className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onExec("justifyCenter")}
        className="rounded-lg p-1.5 text-zinc-100 transition hover:bg-white/15"
        title="Centralizar"
      >
        <AlignCenter className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onExec("justifyFull")}
        className="rounded-lg p-1.5 text-zinc-100 transition hover:bg-white/15"
        title="Justificar"
      >
        <AlignJustify className="h-3.5 w-3.5" />
      </button>

      <span className="mx-0.5 h-4 w-px bg-white/15" />

      <button
        type="button"
        onClick={onTogglePreamble}
        className="inline-flex items-center gap-1 rounded-lg bg-blue-500/25 px-2 py-1 text-[10.5px] font-semibold text-blue-200 transition hover:bg-blue-500/40"
        title="Alternar recuo de Preâmbulo / Ementa"
      >
        <Pilcrow className="h-3 w-3" />
        Ementa
      </button>
    </div>
  );
}
