"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  Check,
  ImagePlus,
  Maximize2,
  Palette,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const COLOR_PRESETS = [
  { label: "Azul Oficial", bg: "#0B63A8", text: "#FFFFFF" },
  { label: "Azul Claro", bg: "#EFF6FF", text: "#1E3A8A" },
  { label: "Cinza Suave", bg: "#F4F4F5", text: "#18181B" },
  { label: "Grafite", bg: "#18181B", text: "#FFFFFF" },
  { label: "Branco c/ Borda", bg: "#FFFFFF", text: "#18181B" },
];

export interface CalhauInsertPayload {
  html: string;
  label: string;
  mode: "cursor" | "append";
  spanAllColumns: boolean;
}

interface CalhauBuilderModalProps {
  open: boolean;
  crestDataUrl?: string | null;
  cursorAnchorText?: string | null;
  defaultCoverColor: string;
  suggestedHeightMm?: number | null;
  onInsert: (payload: CalhauInsertPayload) => void;
  onClose: () => void;
}

export function CalhauBuilderModal({
  open,
  crestDataUrl,
  cursorAnchorText,
  defaultCoverColor,
  suggestedHeightMm,
  onInsert,
  onClose,
}: CalhauBuilderModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<"image" | "color">("image");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string>("");
  const [fitMode, setFitMode] = useState<"cover" | "contain">("cover");
  const [bgColor, setBgColor] = useState<string>(defaultCoverColor || "#0B63A8");
  const [textColor, setTextColor] = useState<string>("#FFFFFF");
  const [bannerText, setBannerText] = useState<string>(
    "PREFEITURA MUNICIPAL DE ITAGUAÍ\nJORNAL OFICIAL"
  );
  const [includeCrest, setIncludeCrest] = useState<boolean>(true);
  const [heightMm, setHeightMm] = useState<number>(45);
  const [autoFillColumn, setAutoFillColumn] = useState<boolean>(true);
  const [spanAllColumns, setSpanAllColumns] = useState<boolean>(false);

  useEffect(() => {
    if (open && suggestedHeightMm && suggestedHeightMm >= 14) {
      setHeightMm(Math.min(180, Math.max(15, suggestedHeightMm)));
    }
  }, [open, suggestedHeightMm]);

  if (!open) return null;

  const handleFileChange = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageDataUrl(reader.result);
        setImageName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const buildCalhauHtml = (): string => {
    const borderCss =
      bgColor.toUpperCase() === "#FFFFFF" ? "border:1.5px solid #18181b;" : "";
    const autoFillAttr = autoFillColumn ? ' data-calhau-autofill="true"' : "";
    if (tab === "image" && imageDataUrl) {
      const safeName = (imageName || "Imagem").replace(/"/g, "");
      return `<div class="gazette-pdf-embed gazette-calhau-box" contenteditable="false" data-pdf-name="Calhau - ${safeName}" data-calhau="true" data-calhau-fit="${fitMode}"${autoFillAttr} style="width:100%;height:${heightMm}mm;background-color:${bgColor};${borderCss}display:flex;align-items:center;justify-content:center;overflow:hidden;"><img src="${imageDataUrl}" alt="Calhau" style="width:100%;height:100%;object-fit:${fitMode};display:block;" /></div>`;
    }

    const esc = (s: string) =>
      s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br/>");
    const crestHtml =
      includeCrest && crestDataUrl
        ? `<img src="${crestDataUrl}" alt="Brasão" style="max-height:52%;max-width:55%;object-fit:contain;margin-bottom:6px;display:block;" />`
        : "";
    const textHtml = bannerText.trim()
      ? `<div style="color:${textColor};font-weight:700;font-size:9.5pt;line-height:1.25;text-align:center;padding:0 10px;text-transform:uppercase;">${esc(
          bannerText.trim()
        )}</div>`
      : "";

    return `<div class="gazette-pdf-embed gazette-calhau-box" contenteditable="false" data-pdf-name="Calhau Institucional" data-calhau="true" data-calhau-fit="contain"${autoFillAttr} style="width:100%;height:${heightMm}mm;background-color:${bgColor};${borderCss}display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px;overflow:hidden;">${crestHtml}${textHtml}</div>`;
  };

  const canInsert = tab === "color" || Boolean(imageDataUrl);

  const triggerInsert = (mode: "cursor" | "append") => {
    if (!canInsert) return;
    onInsert({
      html: buildCalhauHtml(),
      label: tab === "image" ? imageName || "Imagem" : "Institucional",
      mode,
      spanAllColumns,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs print:hidden">
      <div className="animate-scale-in w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50/90 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-zinc-900">
                Inserir Calhau Dinâmico
              </h3>
              <p className="text-[11px] text-zinc-500">
                Depois na folha você pode arrastar a borda inferior ou clicar em &ldquo;Preencher coluna&rdquo;.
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

        {/* Abas: Imagem vs Cor Institucional */}
        <div className="border-b border-zinc-100 px-5 pt-3">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-100 p-1">
            <button
              type="button"
              onClick={() => setTab("image")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                tab === "image"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              <ImagePlus className="h-3.5 w-3.5" />
              Enviar Imagem
            </button>
            <button
              type="button"
              onClick={() => setTab("color")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                tab === "color"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              Calhau de Cor
            </button>
          </div>
        </div>

        <div className="space-y-3.5 p-5">
          {tab === "image" ? (
            <div className="space-y-3">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files)}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50/70 px-4 py-5 text-center transition hover:border-blue-400 hover:bg-blue-50/40"
              >
                {imageDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imageDataUrl}
                    alt="Prévia do Calhau"
                    style={{ objectFit: fitMode, backgroundColor: bgColor }}
                    className="h-28 w-full rounded-lg border border-zinc-200"
                  />
                ) : (
                  <>
                    <ImagePlus className="h-7 w-7 text-blue-600" />
                    <span className="text-xs font-semibold text-zinc-700">
                      Clique para escolher uma imagem (.png, .jpg, .webp)
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      Imagens quadradas ou banners se adaptam automaticamente à coluna
                    </span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-zinc-600">
                  Preenchimento da imagem:
                </span>
                <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setFitMode("cover")}
                    className={`rounded-md px-2.5 py-1 transition ${
                      fitMode === "cover"
                        ? "bg-white text-blue-700 shadow-2xs"
                        : "text-zinc-500"
                    }`}
                  >
                    Preencher tudo (Cover)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFitMode("contain")}
                    className={`rounded-md px-2.5 py-1 transition ${
                      fitMode === "contain"
                        ? "bg-white text-blue-700 shadow-2xs"
                        : "text-zinc-500"
                    }`}
                  >
                    Inteira c/ fundo
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Prévia ao vivo do Calhau de Cor */}
              <div
                style={{
                  backgroundColor: bgColor,
                  border:
                    bgColor.toUpperCase() === "#FFFFFF"
                      ? "1.5px solid #18181b"
                      : "none",
                }}
                className="flex h-28 w-full flex-col items-center justify-center overflow-hidden rounded-xl p-3 shadow-inner"
              >
                {includeCrest && crestDataUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={crestDataUrl}
                    alt="Brasão"
                    className="mb-1.5 max-h-12 object-contain"
                  />
                )}
                {bannerText.trim() && (
                  <p
                    style={{ color: textColor }}
                    className="whitespace-pre-line text-center text-[11px] font-bold uppercase leading-tight"
                  >
                    {bannerText}
                  </p>
                )}
              </div>

              {/* Presets de cor + seletor livre */}
              <div className="flex flex-wrap items-center gap-1.5">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setBgColor(preset.bg);
                      setTextColor(preset.text);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                      bgColor.toLowerCase() === preset.bg.toLowerCase()
                        ? "border-blue-500 bg-blue-50 text-blue-800"
                        : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-zinc-300"
                      style={{ backgroundColor: preset.bg }}
                    />
                    {preset.label}
                  </button>
                ))}
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600">
                  Cor:
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                    className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <textarea
                  rows={2}
                  value={bannerText}
                  onChange={(e) => setBannerText(e.target.value)}
                  placeholder="Texto opcional no centro do calhau (pode deixar vazio)..."
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-2 text-xs text-zinc-800 outline-none focus:border-primary focus:bg-white"
                />
                {crestDataUrl && (
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700">
                    <input
                      type="checkbox"
                      checked={includeCrest}
                      onChange={(e) => setIncludeCrest(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-primary"
                    />
                    Incluir Brasão Oficial centralizado
                  </label>
                )}
              </div>
            </div>
          )}

          {/* Autopreenchimento até o final da coluna + Altura manual + 2 colunas */}
          <div className="space-y-2 rounded-xl border border-blue-200/80 bg-blue-50/40 px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-blue-950">
                <input
                  type="checkbox"
                  checked={autoFillColumn}
                  onChange={(e) => setAutoFillColumn(e.target.checked)}
                  className="h-4 w-4 rounded accent-primary"
                />
                Autopreenchimento até o final da coluna
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-zinc-700">
                <input
                  type="checkbox"
                  checked={spanAllColumns}
                  onChange={(e) => setSpanAllColumns(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-primary"
                />
                2 colunas
              </label>
            </div>
            {!autoFillColumn && (
              <div className="flex items-center gap-2 border-t border-blue-200/60 pt-2">
                <span className="text-[11px] font-semibold text-zinc-600">
                  Altura fixa: {heightMm} mm
                </span>
                <input
                  type="range"
                  min={15}
                  max={180}
                  step={5}
                  value={heightMm}
                  onChange={(e) => setHeightMm(Number(e.target.value))}
                  className="flex-1 accent-primary"
                />
              </div>
            )}
          </div>

          {/* Botões de destino (1 clique) */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              disabled={!canInsert}
              onClick={() => triggerInsert("cursor")}
              className="tactile-press h-10 rounded-xl text-xs"
              title={
                cursorAnchorText
                  ? `Inserir logo após: "${cursorAnchorText}"`
                  : "Inserir no ponto onde você clicou na folha"
              }
            >
              <Check className="h-3.5 w-3.5" />
              Inserir no ponto clicado
            </Button>
            <Button
              variant="outline"
              disabled={!canInsert}
              onClick={() => triggerInsert("append")}
              className="tactile-press h-10 rounded-xl text-xs"
            >
              <ArrowDown className="h-3.5 w-3.5" />
              Inserir no final da edição
            </Button>
          </div>

          {cursorAnchorText && (
            <p className="flex items-center gap-1 truncate text-[10.5px] text-zinc-500">
              <Maximize2 className="h-3 w-3 shrink-0 text-blue-600" />
              Ponto atual: &ldquo;{cursorAnchorText}&rdquo;
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
