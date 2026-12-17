"use client";

import JSZip from "jszip";
import type { DiagramadorDocument } from "@/types/diagramador";

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function sanitizeFileSlug(raw: string): string {
  return (raw || "edicao")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function dataUrlToBytes(dataUrl: string): { bytes: Uint8Array; ext: "jpg" | "png"; mime: string } | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const ext: "jpg" | "png" = mime.includes("png") ? "png" : "jpg";
  const bin = atob(match[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return { bytes, ext, mime };
}

async function imageElementToJpegBytes(
  img: HTMLImageElement
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  try {
    const w = img.naturalWidth || img.width || 400;
    const h = img.naturalHeight || img.height || 400;
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
    const parsed = dataUrlToBytes(dataUrl);
    if (!parsed) return null;
    return { bytes: parsed.bytes, width: cw, height: ch };
  } catch {
    return null;
  }
}

/* ============================================================================
 * 1. EXPORTAÇÃO NATIVA PARA MICROSOFT WORD (.docx)
 * ============================================================================ */

interface DocxImageAsset {
  rId: string;
  fileName: string;
  bytes: Uint8Array;
  ext: "jpg" | "png";
}

function buildDocxParagraphXml(
  runsXml: string,
  opts?: {
    align?: "left" | "center" | "right" | "both";
    spaceAfterTwips?: number;
    spaceBeforeTwips?: number;
    indentLeftTwips?: number;
    borderBox?: boolean;
    shadingFill?: string;
    pageBreakBefore?: boolean;
  }
): string {
  const jc = opts?.align ? `<w:jc w:val="${opts.align}"/>` : "";
  const spacing = `<w:spacing w:before="${opts?.spaceBeforeTwips ?? 0}" w:after="${
    opts?.spaceAfterTwips ?? 80
  }" w:line="260" w:lineRule="auto"/>`;
  const ind = opts?.indentLeftTwips
    ? `<w:ind w:left="${opts.indentLeftTwips}"/>`
    : "";
  const pBdr = opts?.borderBox
    ? `<w:pBdr><w:top w:val="single" w:sz="8" w:space="4" w:color="18181B"/><w:left w:val="single" w:sz="8" w:space="6" w:color="18181B"/><w:bottom w:val="single" w:sz="8" w:space="4" w:color="18181B"/><w:right w:val="single" w:sz="8" w:space="6" w:color="18181B"/></w:pBdr>`
    : "";
  const shd = opts?.shadingFill
    ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.shadingFill}"/>`
    : "";
  const pbb = opts?.pageBreakBefore ? `<w:pageBreakBefore/>` : "";
  return `<w:p><w:pPr>${pbb}${pBdr}${shd}${spacing}${ind}${jc}</w:pPr>${runsXml}</w:p>`;
}

function buildDocxRunXml(
  text: string,
  opts?: {
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    sizeHalfPt?: number;
    colorHex?: string;
    fontName?: string;
  }
): string {
  if (!text) return "";
  const rPrParts: string[] = [];
  if (opts?.fontName) {
    const f = escapeXml(opts.fontName);
    rPrParts.push(`<w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}"/>`);
  }
  if (opts?.bold) rPrParts.push(`<w:b/>`);
  if (opts?.italic) rPrParts.push(`<w:i/>`);
  if (opts?.underline) rPrParts.push(`<w:u w:val="single"/>`);
  if (opts?.sizeHalfPt) {
    rPrParts.push(`<w:sz w:val="${opts.sizeHalfPt}"/><w:szCs w:val="${opts.sizeHalfPt}"/>`);
  }
  if (opts?.colorHex) {
    rPrParts.push(`<w:color w:val="${opts.colorHex}"/>`);
  }
  const rPr = rPrParts.length > 0 ? `<w:rPr>${rPrParts.join("")}</w:rPr>` : "";
  return `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
}

function buildDocxDrawingXml(rId: string, widthEmu: number, heightEmu: number, idNum: number): string {
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${widthEmu}" cy="${heightEmu}"/><wp:docPr id="${idNum}" name="Imagem ${idNum}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${idNum}" name="Imagem ${idNum}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${widthEmu}" cy="${heightEmu}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

function htmlNodeToDocxRuns(
  node: Node,
  inherited: { bold?: boolean; italic?: boolean; underline?: boolean },
  fontName: string,
  sizeHalfPt: number
): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.nodeValue ?? "").replace(/\u00a0/g, " ");
    return buildDocxRunXml(text, { ...inherited, fontName, sizeHalfPt });
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === "br") return `<w:r><w:br/></w:r>`;

  const next = {
    bold: inherited.bold || tag === "strong" || tag === "b" || tag === "th",
    italic: inherited.italic || tag === "em" || tag === "i",
    underline: inherited.underline || tag === "u",
  };
  return Array.from(el.childNodes)
    .map((child) => htmlNodeToDocxRuns(child, next, fontName, sizeHalfPt))
    .join("");
}

function mapCssAlignToDocx(
  cssAlign: string | undefined,
  fallback: "left" | "center" | "right" | "both"
): "left" | "center" | "right" | "both" {
  switch ((cssAlign || "").toLowerCase()) {
    case "center":
      return "center";
    case "right":
      return "right";
    case "left":
      return "left";
    case "justify":
      return "both";
    default:
      return fallback;
  }
}

export async function exportDocumentToDocx(doc: DiagramadorDocument): Promise<void> {
  const { metadata, settings, expediente, blocks } = doc;
  const fontName = settings.fontFamily;
  const bodySizeHalfPt = Math.round(settings.fontSizePt * 2);
  const defaultAlign: "left" | "center" | "right" | "both" =
    settings.textAlign === "justify" ? "both" : settings.textAlign;
  const paraAfterTwips = Math.round(settings.paragraphSpacingPx * 15);
  const marginVT = Math.round((settings.marginVerticalMm ?? settings.marginMm) * 56.7);
  const marginHT = Math.round((settings.marginHorizontalMm ?? settings.marginMm) * 56.7);
  const colGapTwips = Math.round(settings.columnGapMm * 56.7);

  const bodyParts: string[] = [];
  const imageAssets: DocxImageAsset[] = [];
  let imgCounter = 0;

  const registerImageFromDataUrl = (dataUrl: string): DocxImageAsset | null => {
    const parsed = dataUrlToBytes(dataUrl);
    if (!parsed) return null;
    imgCounter++;
    const asset: DocxImageAsset = {
      rId: `rIdImg${imgCounter}`,
      fileName: `image${imgCounter}.${parsed.ext}`,
      bytes: parsed.bytes,
      ext: parsed.ext,
    };
    imageAssets.push(asset);
    return asset;
  };

  // Capa (Página 1)
  if (settings.includeCover) {
    const editionLine = metadata.editionType.trim()
      ? `Edição nº ${metadata.editionNumber} - ${metadata.editionType.trim()}`
      : `Edição nº ${metadata.editionNumber}`;
    bodyParts.push(
      buildDocxParagraphXml(
        buildDocxRunXml(metadata.stateHeader, {
          bold: true,
          sizeHalfPt: 22,
          fontName,
        }),
        { align: "center", spaceBeforeTwips: 240, spaceAfterTwips: 140 }
      )
    );
    bodyParts.push(
      buildDocxParagraphXml(
        buildDocxRunXml(metadata.journalTitle, {
          bold: true,
          sizeHalfPt: 72,
          fontName,
          colorHex: settings.coverColor.replace("#", "").toUpperCase() || "0B63A8",
        }),
        { align: "center", spaceAfterTwips: 160 }
      )
    );
    bodyParts.push(
      buildDocxParagraphXml(
        buildDocxRunXml(
          metadata.customCoverMetaLine?.trim() ||
            `${editionLine} | ${metadata.yearLabel} | ${metadata.dateLabel} | ${metadata.distributionLabel}`,
          { sizeHalfPt: 20, fontName }
        ),
        { align: "center", spaceAfterTwips: 360 }
      )
    );
    if (metadata.crestDataUrl) {
      const crest = registerImageFromDataUrl(metadata.crestDataUrl);
      if (crest) {
        const sizeEmu = 2400000;
        bodyParts.push(
          buildDocxParagraphXml(
            buildDocxDrawingXml(crest.rId, sizeEmu, sizeEmu, imgCounter),
            { align: "center", spaceAfterTwips: 360 }
          )
        );
      }
    }
    bodyParts.push(
      buildDocxParagraphXml(
        buildDocxRunXml(
          `${metadata.coverFooterPrefix ?? "Disponível para download em:"} ${metadata.downloadUrl}`,
          { sizeHalfPt: 18, fontName }
        ),
        { align: "center", spaceBeforeTwips: 400, spaceAfterTwips: 0 }
      )
    );
    // Quebra de seção após a capa (capa em 1 coluna)
    bodyParts.push(
      `<w:p><w:pPr><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${marginVT}" w:right="${marginHT}" w:bottom="${marginVT}" w:left="${marginHT}" w:header="450" w:footer="450" w:gutter="0"/><w:cols w:num="1"/></w:sectPr></w:pPr></w:p>`
    );
  }

  // Expediente (Página 2)
  if (settings.includeExpediente) {
    bodyParts.push(
      buildDocxParagraphXml(
        buildDocxRunXml("PODER EXECUTIVO MUNICIPAL", {
          bold: true,
          sizeHalfPt: 18,
          fontName,
        }),
        { align: "center", spaceAfterTwips: 100 }
      )
    );
    for (const line of expediente.executivo.split("\n")) {
      const t = line.trim();
      if (!t) continue;
      const isRole = /^(Prefeit|Vice-Prefeit|Procurador|Controlador|Secret[áa]ri|Subsecret|Presidente|Procon|Diretor|Ouvidor|Chefe|Coordenador)/i.test(t);
      bodyParts.push(
        buildDocxParagraphXml(
          buildDocxRunXml(t, { bold: isRole, sizeHalfPt: 16, fontName }),
          { align: "center", spaceAfterTwips: isRole ? 20 : 80 }
        )
      );
    }
    const extraSections: Array<[string, string]> = [
      ["PODER LEGISLATIVO MUNICIPAL", expediente.legislativo],
      ["EXPEDIENTE", expediente.expediente],
      ["OUVIDORIA", expediente.ouvidoria],
    ];
    for (const [heading, text] of extraSections) {
      bodyParts.push(
        buildDocxParagraphXml(
          buildDocxRunXml(heading, { bold: true, sizeHalfPt: 18, fontName }),
          { align: "center", spaceBeforeTwips: 140, spaceAfterTwips: 60 }
        )
      );
      for (const line of text.split("\n")) {
        const t = line.trim();
        if (!t) continue;
        bodyParts.push(
          buildDocxParagraphXml(
            buildDocxRunXml(t, { sizeHalfPt: 16, fontName }),
            {
              align: "center",
              spaceAfterTwips: 40,
              shadingFill: heading === "EXPEDIENTE" ? "F4F4F5" : undefined,
            }
          )
        );
      }
    }
    // Quebra de página antes do conteúdo
    bodyParts.push(
      `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`
    );
  }

  // Blocos de conteúdo
  const parser = new DOMParser();

  for (const block of blocks) {
    if (block.type === "section-box" || block.type === "act-category") {
      const runs = [
        buildDocxRunXml((block.title || "").toUpperCase(), {
          bold: true,
          sizeHalfPt: bodySizeHalfPt,
          fontName,
        }),
      ];
      if (block.subtitle) {
        runs.push(`<w:r><w:br/></w:r>`);
        runs.push(
          buildDocxRunXml(block.subtitle.toUpperCase(), {
            bold: true,
            sizeHalfPt: bodySizeHalfPt,
            fontName,
          })
        );
      }
      bodyParts.push(
        buildDocxParagraphXml(runs.join(""), {
          align: "center",
          spaceBeforeTwips: 140,
          spaceAfterTwips: 160,
          borderBox: true,
          pageBreakBefore: block.pageBreakBefore,
        })
      );
      continue;
    }

    const parsed = parser.parseFromString(`<div>${block.html}</div>`, "text/html");
    const root = parsed.body.firstElementChild;
    if (!root) continue;

    let firstChild = true;
    for (const el of Array.from(root.children)) {
      const tag = el.tagName.toLowerCase();
      const applyBreak = firstChild && Boolean(block.pageBreakBefore);
      firstChild = false;

      // Imagens (PDF / Calhau)
      if (el.classList.contains("gazette-pdf-embed") || el.querySelector("img")) {
        const imgs = Array.from(el.querySelectorAll("img"));
        for (const img of imgs) {
          const src = img.getAttribute("src") || "";
          const asset = registerImageFromDataUrl(src);
          if (asset) {
            const colWidthMm =
              settings.columns === 1
                ? 210 - (settings.marginHorizontalMm ?? settings.marginMm) * 2
                : (210 -
                    (settings.marginHorizontalMm ?? settings.marginMm) * 2 -
                    settings.columnGapMm * (settings.columns - 1)) /
                  settings.columns;
            const widthEmu = Math.round(colWidthMm * 36000 * ((block.imageWidthPercent ?? 100) / 100));
            const heightEmu = Math.round(widthEmu * 1.35);
            bodyParts.push(
              buildDocxParagraphXml(
                buildDocxDrawingXml(asset.rId, widthEmu, heightEmu, imgCounter),
                { align: "center", spaceAfterTwips: 120, pageBreakBefore: applyBreak }
              )
            );
          }
        }
        continue;
      }

      // Tabelas (com bordas e larguras de coluna!)
      if (tag === "table") {
        const rows = Array.from(el.querySelectorAll("tr"));
        if (rows.length === 0) continue;
        const tblSizeHalfPt = Math.round((settings.tableFontSizePt ?? 8) * 2);
        const rowsXml = rows
          .map((tr) => {
            const cells = Array.from(tr.querySelectorAll("th, td"));
            const cellsXml = cells
              .map((cell) => {
                const isTh = cell.tagName.toLowerCase() === "th";
                const cellRuns = htmlNodeToDocxRuns(
                  cell,
                  { bold: isTh || el.classList.contains("gazette-header-box") },
                  fontName,
                  tblSizeHalfPt
                );
                const shd = isTh ? `<w:shd w:val="clear" w:color="auto" w:fill="E4E4E7"/>` : "";
                const align = el.classList.contains("gazette-header-box")
                  ? "center"
                  : mapCssAlignToDocx((cell as HTMLElement).style?.textAlign, "left");
                return `<w:tc><w:tcPr>${shd}<w:vAlign w:val="center"/></w:tcPr>${buildDocxParagraphXml(
                  cellRuns,
                  { align, spaceAfterTwips: 20 }
                )}</w:tc>`;
              })
              .join("");
            return `<w:tr>${cellsXml}</w:tr>`;
          })
          .join("");
        const tblXml = `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="single" w:sz="6" w:space="0" w:color="18181B"/><w:left w:val="single" w:sz="6" w:space="0" w:color="18181B"/><w:bottom w:val="single" w:sz="6" w:space="0" w:color="18181B"/><w:right w:val="single" w:sz="6" w:space="0" w:color="18181B"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="18181B"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="18181B"/></w:tblBorders></w:tblPr>${rowsXml}</w:tbl>`;
        bodyParts.push(tblXml);
        bodyParts.push(buildDocxParagraphXml("", { spaceAfterTwips: 80 }));
        continue;
      }

      // Listas
      if (tag === "ol" || tag === "ul") {
        const items = Array.from(el.children).filter((c) => c.tagName.toLowerCase() === "li");
        const startNum =
          tag === "ol" ? Math.max(1, parseInt(el.getAttribute("start") || "1", 10) || 1) : 1;
        items.forEach((li, idx) => {
          const prefix = tag === "ol" ? `${startNum + idx}. ` : "• ";
          const runs =
            buildDocxRunXml(prefix, { bold: tag === "ol", fontName, sizeHalfPt: bodySizeHalfPt }) +
            htmlNodeToDocxRuns(li, {}, fontName, bodySizeHalfPt);
          bodyParts.push(
            buildDocxParagraphXml(runs, {
              align: defaultAlign,
              spaceAfterTwips: Math.round((settings.listItemGapPx ?? 3) * 15),
              indentLeftTwips: 240,
            })
          );
        });
        continue;
      }

      // Parágrafos normais
      const htmlEl = el as HTMLElement;
      const runs = htmlNodeToDocxRuns(el, {}, fontName, bodySizeHalfPt);
      const isEmenta = el.classList.contains("gazette-ementa");
      const align = mapCssAlignToDocx(htmlEl.style?.textAlign, defaultAlign);
      bodyParts.push(
        buildDocxParagraphXml(runs, {
          align,
          spaceAfterTwips: paraAfterTwips,
          indentLeftTwips: isEmenta ? 1600 : 0,
          pageBreakBefore: applyBreak,
        })
      );
    }
  }

  // Seção final com colunas A4 configuradas no Diagramador
  const finalSectPr = `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${marginVT}" w:right="${marginHT}" w:bottom="${marginVT}" w:left="${marginHT}" w:header="450" w:footer="450" w:gutter="0"/><w:cols w:num="${settings.columns}" w:space="${colGapTwips}"${
    settings.columnRule ? ' w:sep="1"' : ""
  }/></w:sectPr>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyParts.join("\n")}
    ${finalSectPr}
  </w:body>
</w:document>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${imageAssets
    .map(
      (a) =>
        `<Relationship Id="${a.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${a.fileName}"/>`
    )
    .join("\n  ")}
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const zip = new JSZip();
  zip.file("[Content_Types].xml", contentTypesXml);
  zip.file("_rels/.rels", rootRelsXml);
  zip.file("word/document.xml", documentXml);
  zip.file("word/_rels/document.xml.rels", relsXml);
  for (const asset of imageAssets) {
    zip.file(`word/media/${asset.fileName}`, asset.bytes);
  }

  const blob = await zip.generateAsync({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  const slug = sanitizeFileSlug(`Jornal-Oficial-Edicao-${metadata.editionNumber}`);
  triggerDownload(blob, `${slug}.docx`);
}

/* ============================================================================
 * 2. EXPORTAÇÃO VETORIAL PARA ADOBE ILLUSTRATOR (.ai compatível com PDF 1.4)
 *    Gera pranchetas A4 reais (595.28 × 841.89 pt) com textos editáveis,
 *    linhas/caixas vetoriais e imagens embutidas a partir da geometria ao vivo!
 * ============================================================================ */

function parseCssColorToRgb01(colorStr: string): [number, number, number] | null {
  const m = colorStr.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!m) return null;
  const alpha = m[4] !== undefined ? parseFloat(m[4]) : 1;
  if (alpha <= 0.01) return null;
  return [
    Math.min(1, Math.max(0, parseFloat(m[1]) / 255)),
    Math.min(1, Math.max(0, parseFloat(m[2]) / 255)),
    Math.min(1, Math.max(0, parseFloat(m[3]) / 255)),
  ];
}

// Codifica texto PT-BR em WinAnsiEncoding para PDF/Illustrator (suporta acentos, ç, º, ª, –, —)
function encodePdfWinAnsiHex(str: string): string {
  const winAnsiSpecial: Record<number, number> = {
    0x2013: 0x96, // en-dash –
    0x2014: 0x97, // em-dash —
    0x2018: 0x91, // ‘
    0x2019: 0x92, // ’
    0x201c: 0x93, // “
    0x201d: 0x94, // ”
    0x2022: 0x95, // •
    0x2026: 0x85, // …
    0x20ac: 0x80, // €
  };
  let hex = "<";
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    let byte = 0x20;
    if (code >= 0x20 && code <= 0xff) {
      byte = code;
    } else if (winAnsiSpecial[code] !== undefined) {
      byte = winAnsiSpecial[code];
    }
    hex += byte.toString(16).padStart(2, "0");
  }
  hex += ">";
  return hex;
}

export async function buildVectorPdfBlobFromSheets(
  doc: DiagramadorDocument
): Promise<{ blob: Blob; fileName: string; pageCount: number; pagesText: Array<{ page: number; text: string }> }> {
  const sheets = Array.from(document.querySelectorAll<HTMLElement>(".gazette-sheet"));
  if (sheets.length === 0) {
    throw new Error("Nenhuma página A4 visível para exportar.");
  }

  const PAGE_W = 595.28; // A4 width in pt (210mm)
  const PAGE_H = 841.89; // A4 height in pt (297mm)

  // Objetos PDF (indexados a partir de 1)
  const objects: Array<Uint8Array | string> = [];
  const addObj = (content: Uint8Array | string): number => {
    objects.push(content);
    return objects.length;
  };

  // Fontes padrão vetoriais (editáveis no Illustrator!)
  const fRegularId = addObj(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
  );
  const fBoldId = addObj(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"
  );
  const fItalicId = addObj(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>"
  );
  const fBoldItalicId = addObj(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-BoldOblique /Encoding /WinAnsiEncoding >>"
  );

  const pageIds: number[] = [];

  const measureCanvas = document.createElement("canvas");
  const measureCtx = measureCanvas.getContext("2d");

  const measureHelveticaWidthPt = (
    text: string,
    fontSizePt: number,
    isBold: boolean,
    isItalic: boolean
  ): number => {
    if (!measureCtx || !text) return text.length * fontSizePt * 0.5;
    measureCtx.font = `${isItalic ? "italic " : ""}${isBold ? "bold " : ""}${fontSizePt}px Helvetica, Arial, sans-serif`;
    // px in canvas at 1:1 = pt when we pass fontSizePt as px!
    return measureCtx.measureText(text).width;
  };

  for (const sheet of sheets) {
    const sheetRect = sheet.getBoundingClientRect();
    if (sheetRect.width <= 0 || sheetRect.height <= 0) continue;

    const sx = PAGE_W / sheetRect.width;
    const sy = PAGE_H / sheetRect.height;

    const ops: string[] = [];
    const xObjectRefs: string[] = [];
    let pageImgCounter = 0;

    // 1. Fundo da página (SOMENTE se não for branco, ex.: capa/contracapa azul —
    //    evita retângulo branco gigante travando cliques no Illustrator!)
    const sheetBg = parseCssColorToRgb01(window.getComputedStyle(sheet).backgroundColor);
    if (sheetBg && !(sheetBg[0] > 0.98 && sheetBg[1] > 0.98 && sheetBg[2] > 0.98)) {
      ops.push(
        `${sheetBg[0].toFixed(3)} ${sheetBg[1].toFixed(3)} ${sheetBg[2].toFixed(3)} rg 0 0 ${PAGE_W.toFixed(
          2
        )} ${PAGE_H.toFixed(2)} re f`
      );
    }

    // 2. Fundos e bordas vetoriais (caixas, células de tabela, barras do cabeçalho/rodapé)
    const allEls = Array.from(sheet.querySelectorAll<HTMLElement>("*"));
    for (const el of allEls) {
      const cls = typeof el.className === "string" ? el.className : "";
      if (cls.includes("print:hidden")) continue;
      if (el.closest(".print\\:hidden")) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0.5 || rect.height <= 0.5) continue;

      const cs = window.getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none") continue;

      const x = (rect.left - sheetRect.left) * sx;
      const w = rect.width * sx;
      const h = rect.height * sy;
      const y = PAGE_H - (rect.bottom - sheetRect.top) * sy;

      // Retângulos com cor de fundo (ignora caixas brancas grandes para não atrapalhar seleção no Illustrator)
      const bg = parseCssColorToRgb01(cs.backgroundColor);
      if (bg && !(bg[0] > 0.98 && bg[1] > 0.98 && bg[2] > 0.98 && h > 12 && w > 40)) {
        ops.push(
          `${bg[0].toFixed(3)} ${bg[1].toFixed(3)} ${bg[2].toFixed(3)} rg ${x.toFixed(2)} ${y.toFixed(
            2
          )} ${w.toFixed(2)} ${h.toFixed(2)} re f`
        );
      }

      // Bordas vetoriais (4 lados ou lados individuais — tabelas, caixas de secretaria, filetes)
      const bwTop = parseFloat(cs.borderTopWidth) || 0;
      const bwRight = parseFloat(cs.borderRightWidth) || 0;
      const bwBottom = parseFloat(cs.borderBottomWidth) || 0;
      const bwLeft = parseFloat(cs.borderLeftWidth) || 0;
      if (bwTop > 0 || bwRight > 0 || bwBottom > 0 || bwLeft > 0) {
        const bc = parseCssColorToRgb01(
          bwTop > 0
            ? cs.borderTopColor
            : bwBottom > 0
            ? cs.borderBottomColor
            : bwLeft > 0
            ? cs.borderLeftColor
            : cs.borderRightColor
        ) ?? [0, 0, 0];
        if (bwTop > 0 && bwRight > 0 && bwBottom > 0 && bwLeft > 0) {
          const lw = Math.max(0.4, Math.max(bwTop, bwBottom, bwLeft, bwRight) * sx);
          ops.push(
            `${bc[0].toFixed(3)} ${bc[1].toFixed(3)} ${bc[2].toFixed(3)} RG ${lw.toFixed(
              2
            )} w ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`
          );
        } else {
          const strokeRgb = `${bc[0].toFixed(3)} ${bc[1].toFixed(3)} ${bc[2].toFixed(3)} RG`;
          if (bwTop > 0) {
            const lw = Math.max(0.4, bwTop * sy);
            ops.push(
              `${strokeRgb} ${lw.toFixed(2)} w ${x.toFixed(2)} ${(y + h).toFixed(2)} m ${(x + w).toFixed(
                2
              )} ${(y + h).toFixed(2)} l S`
            );
          }
          if (bwBottom > 0) {
            const lw = Math.max(0.4, bwBottom * sy);
            ops.push(
              `${strokeRgb} ${lw.toFixed(2)} w ${x.toFixed(2)} ${y.toFixed(2)} m ${(x + w).toFixed(
                2
              )} ${y.toFixed(2)} l S`
            );
          }
          if (bwLeft > 0) {
            const lw = Math.max(0.4, bwLeft * sx);
            ops.push(
              `${strokeRgb} ${lw.toFixed(2)} w ${x.toFixed(2)} ${y.toFixed(2)} m ${x.toFixed(2)} ${(
                y + h
              ).toFixed(2)} l S`
            );
          }
          if (bwRight > 0) {
            const lw = Math.max(0.4, bwRight * sx);
            ops.push(
              `${strokeRgb} ${lw.toFixed(2)} w ${(x + w).toFixed(2)} ${y.toFixed(2)} m ${(
                x + w
              ).toFixed(2)} ${(y + h).toFixed(2)} l S`
            );
          }
        }
      }
    }

    // 3. Imagens (Brasão, páginas de PDF, Calhau) embutidas como XObject JPEG
    const imgs = Array.from(sheet.querySelectorAll<HTMLImageElement>("img"));
    for (const img of imgs) {
      if (img.closest(".print\\:hidden")) continue;
      const rect = img.getBoundingClientRect();
      if (rect.width <= 1 || rect.height <= 1) continue;
      const jpeg = await imageElementToJpegBytes(img);
      if (!jpeg) continue;

      pageImgCounter++;
      const imgName = `Im${pageImgCounter}`;
      const headerStr = `<< /Type /XObject /Subtype /Image /Width ${jpeg.width} /Height ${jpeg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.bytes.length} >>\nstream\n`;
      const footerStr = `\nendstream`;
      const enc = new TextEncoder();
      const hBytes = enc.encode(headerStr);
      const fBytes = enc.encode(footerStr);
      const combined = new Uint8Array(hBytes.length + jpeg.bytes.length + fBytes.length);
      combined.set(hBytes, 0);
      combined.set(jpeg.bytes, hBytes.length);
      combined.set(fBytes, hBytes.length + jpeg.bytes.length);

      const imgObjId = addObj(combined);
      xObjectRefs.push(`/${imgName} ${imgObjId} 0 R`);

      const x = (rect.left - sheetRect.left) * sx;
      const w = rect.width * sx;
      const h = rect.height * sy;
      const y = PAGE_H - (rect.bottom - sheetRect.top) * sy;
      ops.push(
        `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /${imgName} Do Q`
      );
    }

    // 4. Textos vetoriais 100% editáveis:
    //    Agrupa runs da mesma linha visual (ex.: <strong>EXONERAR</strong> + texto normal)
    //    em UM ÚNICO objeto BT...ET com escala horizontal Tz calibrada para zero sobreposição!
    interface PdfTextRun {
      text: string;
      leftPt: number;
      rightPt: number;
      topPt: number;
      baselineY: number;
      fontKey: string;
      fontSizePt: number;
      isBold: boolean;
      isItalic: boolean;
      color: [number, number, number];
    }

    const pageRuns: PdfTextRun[] = [];
    const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
    let textNode: Node | null;
    while ((textNode = walker.nextNode())) {
      const t = textNode as Text;
      const raw = t.nodeValue ?? "";
      if (!raw.trim()) continue;
      const parentEl = t.parentElement;
      if (!parentEl || parentEl.closest(".print\\:hidden")) continue;

      const cs = window.getComputedStyle(parentEl);
      if (cs.visibility === "hidden" || cs.display === "none") continue;

      const fontSizePx = parseFloat(cs.fontSize) || 12;
      const fontSizePt = Math.max(5, fontSizePx * 0.75);
      const isBold =
        parseInt(cs.fontWeight, 10) >= 600 ||
        cs.fontWeight === "bold" ||
        cs.fontWeight === "bolder";
      const isItalic = cs.fontStyle === "italic" || cs.fontStyle === "oblique";
      const fontKey =
        isBold && isItalic
          ? "/F4"
          : isBold
          ? "/F2"
          : isItalic
          ? "/F3"
          : "/F1";
      const color = parseCssColorToRgb01(cs.color) ?? [0, 0, 0];

      // Quebra o TextNode nas linhas visuais reais preservando espaços finais/iniciais
      const tokens = raw.match(/\s*\S+\s*/g);
      if (!tokens) continue;

      let offset = 0;
      let currentLineText = "";
      let firstRect: DOMRect | null = null;
      let lastRect: DOMRect | null = null;

      const flushRun = () => {
        if (!currentLineText.trim() || !firstRect || !lastRect) return;
        const leftPt = (firstRect.left - sheetRect.left) * sx;
        const rightPt = (lastRect.right - sheetRect.left) * sx;
        const topPt = (firstRect.top - sheetRect.top) * sy;
        const baselineY =
          PAGE_H - (firstRect.top - sheetRect.top + firstRect.height * 0.8) * sy;
        pageRuns.push({
          text: currentLineText.replace(/\u00a0/g, " "),
          leftPt,
          rightPt: Math.max(leftPt + 1, rightPt),
          topPt,
          baselineY,
          fontKey,
          fontSizePt,
          isBold,
          isItalic,
          color,
        });
      };

      for (const tok of tokens) {
        const start = offset;
        const end = offset + tok.length;
        offset = end;

        const r = document.createRange();
        r.setStart(t, start);
        r.setEnd(t, Math.min(raw.length, end));
        const rect = r.getBoundingClientRect();
        if (rect.width <= 0 && rect.height <= 0) continue;

        if (
          firstRect &&
          Math.abs(rect.top - firstRect.top) > Math.max(3, rect.height * 0.45)
        ) {
          flushRun();
          currentLineText = tok;
          firstRect = rect;
          lastRect = rect;
        } else {
          if (!firstRect) firstRect = rect;
          lastRect = rect;
          currentLineText += tok;
        }
      }
      flushRun();
    }

    // Ordena por linha (Y de cima para baixo) e depois da esquerda para a direita
    pageRuns.sort((a, b) => {
      if (Math.abs(a.topPt - b.topPt) > 2.5) return a.topPt - b.topPt;
      return a.leftPt - b.leftPt;
    });

    // Agrupa runs contíguos na mesma linha visual (mesma coluna) em UM objeto de texto editável
    interface PdfMergedLine {
      runs: PdfTextRun[];
      leftPt: number;
      rightPt: number;
      baselineY: number;
      maxFontSizePt: number;
    }

    const mergedLines: PdfMergedLine[] = [];
    for (const run of pageRuns) {
      let target: PdfMergedLine | null = null;
      for (let i = mergedLines.length - 1; i >= 0; i--) {
        const candidate = mergedLines[i];
        if (Math.abs(candidate.baselineY - run.baselineY) > Math.max(2.6, run.fontSizePt * 0.42)) {
          continue;
        }
        const gapPt = run.leftPt - candidate.rightPt;
        // Se for continuação na mesma linha/coluna (não pulou para a coluna da direita)
        if (gapPt >= -4 && gapPt <= Math.max(10, run.fontSizePt * 1.5)) {
          target = candidate;
          break;
        }
      }

      if (target) {
        const prev = target.runs[target.runs.length - 1];
        const gapPt = run.leftPt - target.rightPt;
        if (
          gapPt > 1.2 &&
          !/\s$/.test(prev.text) &&
          !/^\s/.test(run.text)
        ) {
          prev.text += " ";
        }
        target.runs.push(run);
        target.rightPt = Math.max(target.rightPt, run.rightPt);
        target.maxFontSizePt = Math.max(target.maxFontSizePt, run.fontSizePt);
      } else {
        mergedLines.push({
          runs: [run],
          leftPt: run.leftPt,
          rightPt: run.rightPt,
          baselineY: run.baselineY,
          maxFontSizePt: run.fontSizePt,
        });
      }
    }

    for (const line of mergedLines) {
      // Remove espaços sobrando nas pontas da linha inteira
      if (line.runs.length > 0) {
        line.runs[0].text = line.runs[0].text.replace(/^\s+/, "");
        const last = line.runs[line.runs.length - 1];
        last.text = last.text.replace(/\s+$/, "");
      }
      const validRuns = line.runs.filter((r) => r.text.length > 0);
      if (validRuns.length === 0) continue;

      const targetWidthPt = Math.max(1, line.rightPt - line.leftPt);
      const measuredWidthPt = validRuns.reduce(
        (sum, r) => sum + measureHelveticaWidthPt(r.text, r.fontSizePt, r.isBold, r.isItalic),
        0
      );

      // Calibra escala horizontal (Tz) para Helvetica caber com exatidão na largura de Calibri
      let tz = 92;
      if (measuredWidthPt > 12 && targetWidthPt > 12) {
        tz = Math.round(Math.min(100, Math.max(76, (targetWidthPt / measuredWidthPt) * 100)));
      }

      const parts: string[] = [
        `BT ${tz} Tz 1 0 0 1 ${line.leftPt.toFixed(2)} ${line.baselineY.toFixed(2)} Tm`,
      ];
      let lastFont = "";
      let lastColor = "";
      for (const r of validRuns) {
        const colorKey = `${r.color[0].toFixed(3)} ${r.color[1].toFixed(3)} ${r.color[2].toFixed(3)} rg`;
        if (colorKey !== lastColor) {
          parts.push(colorKey);
          lastColor = colorKey;
        }
        const fontSpec = `${r.fontKey} ${r.fontSizePt.toFixed(2)} Tf`;
        if (fontSpec !== lastFont) {
          parts.push(fontSpec);
          lastFont = fontSpec;
        }
        parts.push(`${encodePdfWinAnsiHex(r.text)} Tj`);
      }
      parts.push("ET");
      ops.push(parts.join(" "));
    }

    const streamStr = ops.join("\n");
    const streamBytes = new TextEncoder().encode(streamStr);
    const contentId = addObj(
      `<< /Length ${streamBytes.length} >>\nstream\n${streamStr}\nendstream`
    );

    const xObjDict =
      xObjectRefs.length > 0 ? `/XObject << ${xObjectRefs.join(" ")} >>` : "";
    const pageId = addObj(
      `<< /Type /Page /Parent __PAGES_ID__ 0 R /MediaBox [0 0 ${PAGE_W.toFixed(
        2
      )} ${PAGE_H.toFixed(
        2
      )}] /Resources << /Font << /F1 ${fRegularId} 0 R /F2 ${fBoldId} 0 R /F3 ${fItalicId} 0 R /F4 ${fBoldItalicId} 0 R >> ${xObjDict} >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  const pagesId = addObj(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${
      pageIds.length
    } >>`
  );

  // Substitui __PAGES_ID__ nas páginas
  for (const pid of pageIds) {
    const obj = objects[pid - 1];
    if (typeof obj === "string") {
      objects[pid - 1] = obj.replace("__PAGES_ID__", String(pagesId));
    }
  }

  const infoId = addObj(
    `<< /Title ${encodePdfWinAnsiHex(
      `${doc.metadata.journalShortName} - Edição ${doc.metadata.editionNumber}`
    )} /Creator (Attos Oficiais 2.0 - Adobe Illustrator Compatible) >>`
  );
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  // Monta o arquivo binário PDF 1.4 / .ai com tabela xref exata
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let byteOffset = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    byteOffset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteOffset += b.length;
  };

  pushStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(byteOffset);
    pushStr(`${i + 1} 0 obj\n`);
    const obj = objects[i];
    if (typeof obj === "string") {
      pushStr(obj);
    } else {
      pushBytes(obj);
    }
    pushStr("\nendobj\n");
  }

  const xrefOffset = byteOffset;
  pushStr(`xref\n0 ${objects.length + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let i = 1; i <= objects.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const finalBytes = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    finalBytes.set(c, pos);
    pos += c.length;
  }

  // Extrai texto pesquisável de cada página A4 para indexação imediata no Portal Público
  const pagesText = sheets.map((sheet, idx) => ({
    page: idx + 1,
    text: (sheet.innerText || sheet.textContent || "").replace(/\s+/g, " ").trim(),
  }));

  const blob = new Blob([finalBytes], { type: "application/pdf" });
  const slug = sanitizeFileSlug(`Jornal-Oficial-Edicao-${doc.metadata.editionNumber}`);
  return {
    blob,
    fileName: `${slug}.pdf`,
    pageCount: sheets.length,
    pagesText,
  };
}

export async function exportSheetsToIllustratorAI(doc: DiagramadorDocument): Promise<void> {
  const { blob } = await buildVectorPdfBlobFromSheets(doc);
  const slug = sanitizeFileSlug(`Jornal-Oficial-Edicao-${doc.metadata.editionNumber}`);
  triggerDownload(blob, `${slug}-Illustrator-Editavel.pdf`);
}
