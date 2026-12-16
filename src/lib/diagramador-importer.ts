"use client";

import type { DiagramadorBlock, DiagramadorMetadata } from "@/types/diagramador";
import { processPdfFile } from "@/lib/pdf-processor";

export interface ImportResult {
  blocks: DiagramadorBlock[];
  metadataPatch?: Partial<DiagramadorMetadata>;
  sourceLabel: string;
  warnings: string[];
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Normaliza ligaduras comuns de PDFs gerados no InDesign/Acrobat
 */
export function cleanGazetteLigatures(text: string): string {
  return text
    .replace(/\u019f/g, "ti")
    .replace(/\u01a1/g, "ti")
    .replace(/\u0275/g, "ti")
    .replace(/\u03b8/g, "ti")
    .replace(/\ufb01/g, "fi")
    .replace(/\ufb02/g, "fl")
    .replace(/\ufb00/g, "ff")
    .replace(/\ufb03/g, "ffi")
    .replace(/\ufb04/g, "ffl")
    .replace(/\u00a0/g, " ");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const SECTION_HEADER_REGEX =
  /^(PREFEITURA MUNICIPAL|C[ÂA]MARA MUNICIPAL|SECRETARIA MUNICIPAL|PROCURADORIA|CONTROLADORIA|FUNDA[ÇC][ÃA]O|INSTITUTO|AUTARQUIA|FUNDO MUNICIPAL|ATOS DO PODER|ATOS DA SECRETARIA)/i;

const ACT_CATEGORY_REGEX =
  /^(DECRETOS?|PORTARIAS?|LEIS?(?:\s+COMPLEMENTAR(?:ES)?)?|EDITA(?:L|IS)|LICITA[ÇC][ÕO]ES?|EXTRATOS?(?:\s+DE\s+CONTRATO|S?\s+DE\s+TERMO)?|AVISOS?(?:\s+DE\s+LICITA[ÇC][ÃA]O)?|RESOLU[ÇC][ÕO]ES?|ERRATAS?|CHAMAMENTO\s+P[ÚU]BLICO|TERMO\s+DE\s+RATIFICA[ÇC][ÃA]O|HOMOLOGA[ÇC][ÃA]O|ADJUDICA[ÇC][ÃA]O)$/i;

const ACT_TITLE_LINE_REGEX =
  /^((?:DECRETO|PORTARIA|LEI(?:\s+COMPLEMENTAR)?|EDITAL|PREG[ÃA]O(?:\s+ELETR[ÔO]NICO|\s+PRESENCIAL)?|CONCORR[ÊE]NCIA|DISPENSA|INEXIGIBILIDADE|RESOLU[ÇC][ÃA]O|INSTRU[ÇC][ÃA]O\s+NORMATIVA|EXTRATO\s+DE|AVISO\s+DE|TERMO\s+DE|ERRATA|CHAMAMENTO\s+P[ÚU]BLICO)\s+(?:N[º°o\.]?\s*)?[\d\.\-\/]*.*)/i;

const SIGNATURE_START_REGEX = /^\(a\)\s*/i;
const SIGNATURE_FOLLOWUP_REGEX =
  /^(Matr[íi]cula\b|Prefeit[oa]\b|Vice-Prefeit[oa]\b|Secret[áa]ri[oa]\b|Procurador|Controlador|Diretor|Presidente\b|Coordenador|Autoridade\s+Competente|Subsecret[áa]ri[oa]\b|Ouvidor|Pregoeir[oa]\b)/i;

const BOLD_CLAUSE_REGEX =
  /^(Art\.\s*\d+[º°o]?\.?|Par[áa]grafo\s+[úu]nico\.?|§\s*\d+[º°o]?\.?|RESOLVE:|DECRETA:|CONSIDERANDO\b|DISP[ÕO]E\s+SOBRE)/i;

const EMENTA_START_REGEX =
  /^(DISP[ÕO]E\s+SOBRE|INSTITUI|ALTERA|AUTORIZA|CRIA|REVOGA|ESTABELECE|DENOMINA|CONCEDE|ABRE\s+CR[ÉE]DITO|DECLARA|REGULAMENTA|APROVA|NOMEIA|EXONERA|DESIGNA|TORNA\s+SEM\s+EFEITO)/i;

/**
 * Formata automaticamente um HTML de ato oficial (negrito em títulos, ementa/preâmbulo recuado, Art., RESOLVE:, DECRETA:)
 */
export function smartFormatActHtml(rawHtml: string): string {
  if (typeof window === "undefined") return rawHtml;
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${rawHtml}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) return rawHtml;

  const elements = Array.from(root.children);
  let previousWasActTitle = false;

  for (const el of elements) {
    const tag = el.tagName.toLowerCase();
    if (tag === "table") {
      previousWasActTitle = false;
      continue;
    }

    // Remove marcadores literais duplicados (ex.: "• texto" dentro de <li> vindo do Word)
    if (tag === "ul" || tag === "ol") {
      el.querySelectorAll("li").forEach((li) => {
        // Desembrulha <li> que só contém uma sublista (evita "• •")
        if (
          li.children.length === 1 &&
          (li.children[0].tagName === "UL" || li.children[0].tagName === "OL") &&
          !Array.from(li.childNodes).some(
            (n) => n.nodeType === Node.TEXT_NODE && (n.textContent || "").trim().length > 0
          )
        ) {
          li.style.listStyleType = "none";
        }
        const firstTextNode = li.firstChild;
        if (firstTextNode && firstTextNode.nodeType === Node.TEXT_NODE && firstTextNode.textContent) {
          firstTextNode.textContent = firstTextNode.textContent.replace(/^\s*[•·▪◦]\s+/, "");
        }
      });
      previousWasActTitle = false;
      continue;
    }

    const text = cleanGazetteLigatures((el.textContent || "").trim());
    if (!text) {
      el.remove();
      continue;
    }

    if (tag === "h1" || tag === "h2" || tag === "h3") {
      const p = doc.createElement("p");
      p.innerHTML = `<strong>${escapeHtml(text)}</strong>`;
      previousWasActTitle = ACT_TITLE_LINE_REGEX.test(text);
      el.replaceWith(p);
      continue;
    }

    if (tag === "p") {
      if (ACT_TITLE_LINE_REGEX.test(text)) {
        el.innerHTML = `<strong>${escapeHtml(text)}</strong>`;
        previousWasActTitle = true;
        continue;
      }

      if (previousWasActTitle && EMENTA_START_REGEX.test(text)) {
        el.classList.add("gazette-ementa");
        previousWasActTitle = false;
        continue;
      }

      previousWasActTitle = false;

      if (/^(RESOLVE:|DECRETA:|PROMULGA:|SANCIONA:)$/i.test(text)) {
        el.innerHTML = `<strong>${escapeHtml(text.toUpperCase())}</strong>`;
        continue;
      }

      if (/^(\(a\)|Registre-se|Publique-se|Itagua[íi],\s*\d)/i.test(text)) {
        el.setAttribute("style", "text-align:center;");
        if (/^\(a\)/i.test(text)) {
          el.innerHTML = `<strong>${escapeHtml(text)}</strong>`;
        }
        continue;
      }

      const clauseMatch = text.match(BOLD_CLAUSE_REGEX);
      if (clauseMatch && !el.querySelector("strong, b")) {
        const prefix = clauseMatch[1];
        const rest = text.slice(prefix.length);
        el.innerHTML = `<strong>${escapeHtml(prefix)}</strong>${escapeHtml(rest)}`;
      }
    }
  }

  return root.innerHTML;
}

/**
 * Converte HTML bruto (de Word ou texto) em blocos estruturados do Jornal Oficial
 * detectando automaticamente caixas de secretaria, categorias de ato e tabelas.
 */
export function splitHtmlIntoGazetteBlocks(rawHtml: string): DiagramadorBlock[] {
  if (typeof window === "undefined") {
    return [{ id: makeId("act"), type: "act-content", html: rawHtml }];
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${rawHtml}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) {
    return [{ id: makeId("act"), type: "act-content", html: rawHtml }];
  }

  const blocks: DiagramadorBlock[] = [];
  let buffer: string[] = [];

  const flushBuffer = () => {
    if (buffer.length === 0) return;
    const html = smartFormatActHtml(buffer.join("\n"));
    if (html.trim()) {
      blocks.push({
        id: makeId("act"),
        type: "act-content",
        html,
      });
    }
    buffer = [];
  };

  const children = Array.from(root.children);
  for (let i = 0; i < children.length; i++) {
    const el = children[i];
    const tag = el.tagName.toLowerCase();
    const text = cleanGazetteLigatures((el.textContent || "").trim()).replace(/\s+/g, " ");

    if (!text && tag !== "table") continue;

    if (tag === "table") {
      flushBuffer();
      blocks.push({
        id: makeId("act"),
        type: "act-content",
        html: el.outerHTML,
      });
      continue;
    }

    // Inicia novo bloco em cada título de ato oficial para permitir paginação A4 limpa
    if (ACT_TITLE_LINE_REGEX.test(text) && buffer.length > 0) {
      flushBuffer();
    }

    // Detecta cabeçalho de órgão/secretaria (curto, maiúsculo ou padrão de secretaria)
    const isShortLine = text.length <= 95;
    const isUpper = text === text.toUpperCase() && /[A-ZÀ-Ú]{4,}/.test(text);

    if (isShortLine && SECTION_HEADER_REGEX.test(text) && (isUpper || tag.startsWith("h"))) {
      flushBuffer();
      // Verifica se a próxima linha é um subtítulo tipo "ATOS DO PODER EXECUTIVO"
      let subtitle: string | undefined;
      const next = children[i + 1];
      if (next && next.tagName.toLowerCase() !== "table") {
        const nextText = cleanGazetteLigatures((next.textContent || "").trim()).replace(/\s+/g, " ");
        if (
          nextText.length <= 75 &&
          /^ATOS\s+(DO|DA|DOS|DAS)\b/i.test(nextText)
        ) {
          subtitle = nextText.toUpperCase();
          i++;
        }
      }
      blocks.push({
        id: makeId("sec"),
        type: "section-box",
        title: text.toUpperCase(),
        subtitle,
        html: "",
      });
      continue;
    }

    if (isShortLine && ACT_CATEGORY_REGEX.test(text)) {
      flushBuffer();
      blocks.push({
        id: makeId("cat"),
        type: "act-category",
        title: text.toUpperCase(),
        html: "",
      });
      continue;
    }

    // Limpa atributos inline excessivos do Word mas preserva estrutura semântica
    if (tag === "p" || tag === "h1" || tag === "h2" || tag === "h3" || tag === "ul" || tag === "ol") {
      buffer.push(el.outerHTML);
    } else {
      buffer.push(`<p>${escapeHtml(text)}</p>`);
    }
  }

  flushBuffer();

  if (blocks.length === 0) {
    blocks.push({
      id: makeId("act"),
      type: "act-content",
      html: `<p>${escapeHtml(cleanGazetteLigatures(root.textContent || ""))}</p>`,
    });
  }

  return splitLongActBlocks(blocks);
}

/**
 * Importa arquivo Word (.docx) usando mammoth direto no navegador
 */
export async function importWordFile(file: File): Promise<ImportResult> {
  const mammoth = await import("mammoth");
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml({ arrayBuffer });

  const blocks = splitHtmlIntoGazetteBlocks(result.value);
  const warnings = result.messages
    .filter((m) => m.type === "warning")
    .map((m) => m.message)
    .slice(0, 5);

  return {
    blocks,
    sourceLabel: file.name,
    warnings,
  };
}

/**
 * Remove cabeçalhos/rodapés repetidos de páginas de PDFs oficiais já diagramados
 */
function stripRepeatedRunningChrome(pageText: string): string {
  return pageText
    .replace(
      /Jornal\s+Oficial\s+de\s+Itagua[íi]\s*[-–]\s*Edi[çc][ãa]o\s+n[º°o\.]?\s*[\d\.\s]+(?:\s*[-–]\s*Extra)?\s*Ano\s+\d+\s*[-–][^\n]{0,80}/gi,
      ""
    )
    .replace(
      /Dispon[íi]vel\s+para\s+download\s+em:\s*https?:\/\/\S+\s*\d*/gi,
      ""
    )
    .trim();
}

/**
 * Importa um PDF existente (extrai capa, metadados da edição e texto das páginas internas)
 */
export async function importPdfFileForLayout(file: File): Promise<ImportResult> {
  const processed = await processPdfFile(file, {
    skipCoverRender: false,
  });

  const metadataPatch: Partial<DiagramadorMetadata> = {};
  if (processed.metadata.editionNumber) {
    metadataPatch.editionNumber = processed.metadata.editionNumber;
  }
  if (processed.metadata.title && /extra/i.test(processed.metadata.title)) {
    metadataPatch.editionType = "Extra";
  }
  if (processed.coverDataUrl) {
    metadataPatch.customCoverDataUrl = processed.coverDataUrl;
  }

  // Pula página 1 (capa) e, se houver mais de 2 páginas e a página 2 for Expediente, pula a página 2
  const contentPages = processed.pagesText.filter((p) => {
    if (p.page === 1) return false;
    if (
      p.page === 2 &&
      /EXPEDIENTE/i.test(p.text) &&
      /PODER\s+EXECUTIVO/i.test(p.text)
    ) {
      return false;
    }
    return p.text.trim().length > 20;
  });

  const combinedParagraphs: string[] = [];
  for (const page of contentPages) {
    const cleaned = cleanGazetteLigatures(stripRepeatedRunningChrome(page.text));
    if (!cleaned) continue;

    // Quebra em parágrafos inteligentes antes de títulos de atos, artigos e seções
    const chunked = cleaned
      .replace(
        /\s+(PREFEITURA MUNICIPAL|SECRETARIA MUNICIPAL|CÂMARA MUNICIPAL|ATOS DO PODER|DECRETO\s+N[º°o]|PORTARIA\s+N[º°o]|LEI\s+N[º°o]|EDITAL\s+N[º°o]|Art\.\s*\d+[º°o]|RESOLVE:|DECRETA:)/g,
        "\n$1"
      )
      .split(/\n+/)
      .map((line) => line.trim())
      .filter((line) => line.length > 1);

    for (const line of chunked) {
      combinedParagraphs.push(`<p>${escapeHtml(line)}</p>`);
    }
  }

  const blocks =
    combinedParagraphs.length > 0
      ? splitHtmlIntoGazetteBlocks(combinedParagraphs.join("\n"))
      : [
          {
            id: makeId("act"),
            type: "act-content" as const,
            html: "<p>Nenhum texto selecionável foi encontrado nas páginas internas do PDF. Você pode importar um arquivo Word (.docx) ou digitar o conteúdo diretamente aqui.</p>",
          },
        ];

  return {
    blocks,
    metadataPatch,
    sourceLabel: file.name,
    warnings:
      processed.pageCount > 60
        ? [`Foram importadas as primeiras 60 de ${processed.pageCount} páginas.`]
        : [],
  };
}

/**
 * Renderiza todas as páginas de um PDF em imagens de alta resolução para inserção visual
 * na largura da coluna, empilhadas uma abaixo da outra.
 */
export async function renderPdfPagesAsImages(
  file: File,
  scale = 2.0,
  onPageProgress?: (currentPage: number, totalPages: number) => void
): Promise<{ fileName: string; pageCount: number; pageImages: string[] }> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;

  const pageImages: string[] = [];
  const total = pdf.numPages;

  for (let pageNum = 1; pageNum <= total; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    pageImages.push(canvas.toDataURL("image/jpeg", 0.92));
    onPageProgress?.(pageNum, total);
  }

  return {
    fileName: file.name,
    pageCount: total,
    pageImages,
  };
}

/**
 * Desembrulha divs genéricas e listas multinível do Word (<li> com <ol>/<ul>/<table>/<p> aninhados)
 * em elementos de fluxo independentes preservando a numeração exata (start="N"), para que o
 * paginador A4 preencha 100% de cada coluna sem deixar blocos gigantes e espaços em branco.
 */
function flattenFlowElements(container: Element): Element[] {
  const doc = container.ownerDocument;
  const out: Element[] = [];

  for (const child of Array.from(container.children)) {
    const tag = child.tagName.toLowerCase();

    if (tag === "div" && !child.classList.contains("gazette-pdf-embed")) {
      if (child.children.length > 0) {
        out.push(...flattenFlowElements(child));
      } else if ((child.textContent || "").trim()) {
        const p = doc.createElement("p");
        p.innerHTML = child.innerHTML;
        out.push(p);
      }
      continue;
    }

    if (tag === "ol" || tag === "ul") {
      const listItems = Array.from(child.children).filter(
        (el) => el.tagName.toLowerCase() === "li"
      );
      const isLiComplex = (li: Element) => {
        if (li.querySelector("ol, ul, table")) return true;
        if (li.querySelectorAll("br").length >= 3) return true;
        const blockChildren = Array.from(li.children).filter((c) =>
          ["p", "div", "blockquote"].includes(c.tagName.toLowerCase())
        );
        return blockChildren.length >= 2;
      };

      const hasComplexLi = listItems.some(isLiComplex);

      if (!hasComplexLi) {
        out.push(child);
        continue;
      }

      let currentNum =
        tag === "ol"
          ? Math.max(1, parseInt(child.getAttribute("start") || "1", 10) || 1)
          : 1;

      let simpleBuffer: Element[] = [];
      let bufferStart = currentNum;

      const flushSimpleBuffer = () => {
        if (simpleBuffer.length === 0) return;
        const newList = doc.createElement(tag);
        Array.from(child.attributes).forEach((attr) =>
          newList.setAttribute(attr.name, attr.value)
        );
        if (tag === "ol") {
          if (bufferStart > 1) newList.setAttribute("start", String(bufferStart));
          else newList.removeAttribute("start");
        }
        simpleBuffer.forEach((li) => newList.appendChild(li.cloneNode(true)));
        out.push(newList);
        simpleBuffer = [];
      };

      for (const li of listItems) {
        const isComplex = isLiComplex(li);

        if (!isComplex) {
          if (simpleBuffer.length === 0) bufferStart = currentNum;
          simpleBuffer.push(li);
          currentNum++;
          continue;
        }

        flushSimpleBuffer();

        // Se o <li> é complexo apenas por ter 3+ <br> (ex.: incisos I..VI num único item), separa a 1ª linha no <li> e o restante em <p>
        if (
          !li.querySelector("ol, ul, table") &&
          li.querySelectorAll("br").length >= 3 &&
          Array.from(li.children).filter((c) =>
            ["p", "div", "blockquote"].includes(c.tagName.toLowerCase())
          ).length < 2
        ) {
          const segments = li.innerHTML
            .split(/<br\s*\/?>/i)
            .map((s) => s.trim())
            .filter(Boolean);
          if (segments.length >= 2) {
            const singleList = doc.createElement(tag);
            Array.from(child.attributes).forEach((attr) =>
              singleList.setAttribute(attr.name, attr.value)
            );
            if (tag === "ol") {
              if (currentNum > 1) singleList.setAttribute("start", String(currentNum));
              else singleList.removeAttribute("start");
            }
            const firstLi = doc.createElement("li");
            firstLi.innerHTML = segments[0];
            singleList.appendChild(firstLi);
            out.push(singleList);

            for (const seg of segments.slice(1)) {
              const p = doc.createElement("p");
              p.innerHTML = seg;
              out.push(p);
            }
            currentNum++;
            continue;
          }
        }

        // Separa o cabeçalho/primeiro bloco do <li> dos filhos aninhados (<ol>, <ul>, <table>, <p> extras)
        const leadNodes: Node[] = [];
        const trailingBlocks: Element[] = [];
        let seenFirstBlock = false;

        for (const node of Array.from(li.childNodes)) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            const el = node as Element;
            const elTag = el.tagName.toLowerCase();
            if (elTag === "ol" || elTag === "ul" || elTag === "table") {
              trailingBlocks.push(el);
              seenFirstBlock = true;
              continue;
            }
            if (elTag === "p" || elTag === "div" || elTag === "blockquote") {
              if (!seenFirstBlock && leadNodes.length === 0) {
                leadNodes.push(el);
                seenFirstBlock = true;
              } else {
                trailingBlocks.push(el);
              }
              continue;
            }
          }
          if (!seenFirstBlock) {
            leadNodes.push(node);
          } else if (
            node.nodeType === Node.TEXT_NODE &&
            (node.textContent || "").trim()
          ) {
            const p = doc.createElement("p");
            p.textContent = (node.textContent || "").trim();
            trailingBlocks.push(p);
          }
        }

        const hasLeadText = leadNodes.some((n) => (n.textContent || "").trim().length > 0);
        if (hasLeadText) {
          const singleList = doc.createElement(tag);
          Array.from(child.attributes).forEach((attr) =>
            singleList.setAttribute(attr.name, attr.value)
          );
          if (tag === "ol") {
            if (currentNum > 1) singleList.setAttribute("start", String(currentNum));
            else singleList.removeAttribute("start");
          }
          const newLi = doc.createElement("li");
          leadNodes.forEach((n) => newLi.appendChild(n.cloneNode(true)));
          singleList.appendChild(newLi);
          out.push(singleList);
        }

        // Promove cada bloco aninhado (sub-listas, tabelas, parágrafos extras) para o nível de fluxo
        if (trailingBlocks.length > 0) {
          const tempWrap = doc.createElement("div");
          trailingBlocks.forEach((el) => tempWrap.appendChild(el.cloneNode(true)));
          out.push(...flattenFlowElements(tempWrap));
        }

        currentNum++;
      }

      flushSimpleBuffer();
      continue;
    }

    // Parágrafos gigantes com 3+ quebras <br> (ex.: incisos I..VI ou linhas de formulário) -> quebra em <p> independentes
    if (tag === "p" && child.querySelectorAll("br").length >= 3) {
      const segments = child.innerHTML.split(/<br\s*\/?>/i);
      for (const seg of segments) {
        const cleanSeg = seg.trim();
        if (!cleanSeg) continue;
        const p = doc.createElement("p");
        Array.from(child.attributes).forEach((attr) =>
          p.setAttribute(attr.name, attr.value)
        );
        p.innerHTML = cleanSeg;
        out.push(p);
      }
      continue;
    }

    out.push(child);
  }
  return out;
}

/**
 * Converte HTML com divs/listas multinível aninhadas em HTML plano e continuamente paginável.
 */
export function flattenFlowableHtml(html: string): string {
  if (typeof window === "undefined" || !html.trim()) return html;
  if (html.includes("gazette-pdf-embed")) return html;
  const parser = new DOMParser();
  const parsed = parser.parseFromString(`<div>${html}</div>`, "text/html");
  const root = parsed.body.firstElementChild;
  if (!root) return html;
  const flat = flattenFlowElements(root);
  if (flat.length === 0) return html;
  return flat.map((el) => el.outerHTML).join("\n");
}

/**
 * Agrupa parágrafos consecutivos de um mesmo ato em UM único bloco editável (evitando vários "bloquinhos"
 * de 1 linha), mas ainda divide atos gigantes (> 8 parágrafos ou > 1300 caracteres), tabelas grandes
 * e listas longas para fluírem perfeitamente entre colunas e páginas A4 sem cortar texto.
 */
export function splitLongActBlocks(blocks: DiagramadorBlock[]): DiagramadorBlock[] {
  if (typeof window === "undefined") return blocks;
  const parser = new DOMParser();

  // Primeiro: une blocos consecutivos de texto simples (sem tabela/PDF/quebra manual/largura total)
  // para reagrupar atos que estavam fragmentados em bloquinhos de 1 linha.
  const mergedInput: DiagramadorBlock[] = [];
  for (const block of blocks) {
    const isPlainTextBlock =
      block.type === "act-content" &&
      !block.spanAllColumns &&
      !block.pageBreakBefore &&
      !block.html.includes("gazette-pdf-embed") &&
      !block.html.includes("<img") &&
      !block.html.includes("<table");

    const prev = mergedInput[mergedInput.length - 1];
    const prevIsPlainText =
      prev &&
      prev.type === "act-content" &&
      !prev.spanAllColumns &&
      !prev.pageBreakBefore &&
      !prev.html.includes("gazette-pdf-embed") &&
      !prev.html.includes("<img") &&
      !prev.html.includes("<table");

    if (isPlainTextBlock && prevIsPlainText) {
      prev.html = `${prev.html}\n${block.html}`;
    } else {
      mergedInput.push({ ...block });
    }
  }

  const result: DiagramadorBlock[] = [];
  const MAX_PARAS_PER_BLOCK = 14;
  const MAX_CHARS_PER_BLOCK = 2000;

  for (const block of mergedInput) {
    if (block.type !== "act-content" || !block.html.trim()) {
      result.push(block);
      continue;
    }

    if (block.html.includes("gazette-pdf-embed")) {
      result.push(block);
      continue;
    }

    const doc = parser.parseFromString(`<div>${block.html}</div>`, "text/html");
    const root = doc.body.firstElementChild;
    if (!root) {
      result.push(block);
      continue;
    }

    const elements = flattenFlowElements(root);
    if (elements.length === 0) {
      result.push(block);
      continue;
    }

    let partIndex = 0;
    let chunkHtml: string[] = [];
    let chunkChars = 0;

    const pushRawBlock = (html: string) => {
      const hasMedia = html.includes("<img") || html.includes("<table");
      const plainText = html
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/gi, " ")
        .trim();
      if (!hasMedia && plainText.length === 0) return;
      result.push({
        ...block,
        id: partIndex === 0 ? block.id : `${block.id}-p${partIndex}`,
        html,
      });
      partIndex++;
    };

    const flushChunk = () => {
      if (chunkHtml.length === 0) return;
      pushRawBlock(chunkHtml.join("\n"));
      chunkHtml = [];
      chunkChars = 0;
    };

    for (let elIdx = 0; elIdx < elements.length; elIdx++) {
      const el = elements[elIdx];
      const tag = el.tagName.toLowerCase();
      const plainText = (el.textContent || "").replace(/\s+/g, " ").trim();
      const hasMedia = el.outerHTML.includes("<img") || tag === "table";

      if (!hasMedia && plainText.length === 0) {
        continue;
      }

      // Tabelas: mantém isoladas e divide tabelas grandes (> 6 linhas) preservando o cabeçalho
      if (tag === "table") {
        flushChunk();
        const allRows = Array.from(el.querySelectorAll("tr"));
        if (allRows.length > 6) {
          const thead = el.querySelector("thead");
          const headerRow =
            thead?.querySelector("tr") ??
            (allRows[0]?.querySelector("th") ? allRows[0] : null);
          const bodyRows = headerRow
            ? allRows.filter((r) => r !== headerRow)
            : allRows;

          for (let i = 0; i < bodyRows.length; i += 6) {
            const slice = bodyRows.slice(i, i + 6);
            const tbl = doc.createElement("table");
            if (headerRow) {
              const newThead = doc.createElement("thead");
              newThead.appendChild(headerRow.cloneNode(true));
              tbl.appendChild(newThead);
            }
            const newTbody = doc.createElement("tbody");
            slice.forEach((row) => newTbody.appendChild(row.cloneNode(true)));
            tbl.appendChild(newTbody);
            pushRawBlock(tbl.outerHTML);
          }
        } else {
          pushRawBlock(el.outerHTML);
        }
        continue;
      }

      // Listas muito longas (> 6 itens): divide preservando numeração (<ol start="...">)
      if ((tag === "ol" || tag === "ul") && el.children.length > 6) {
        flushChunk();
        const items = Array.from(el.children);
        const initialStart =
          tag === "ol" ? Math.max(1, parseInt(el.getAttribute("start") || "1", 10) || 1) : 1;
        const inlineStyle = el.getAttribute("style");

        for (let i = 0; i < items.length; i += 6) {
          const slice = items.slice(i, i + 6);
          const listEl = doc.createElement(tag);
          if (tag === "ol" && initialStart + i > 1) {
            listEl.setAttribute("start", String(initialStart + i));
          }
          if (inlineStyle) {
            listEl.setAttribute("style", inlineStyle);
          }
          slice.forEach((li) => listEl.appendChild(li.cloneNode(true)));
          pushRawBlock(listEl.outerHTML);
        }
        continue;
      }

      // Novo ato oficial (PORTARIA Nº..., DECRETO Nº..., PREGÃO ELETRÔNICO...) começa um novo bloco unificado
      if (chunkHtml.length > 0 && ACT_TITLE_LINE_REGEX.test(plainText)) {
        flushChunk();
      }

      // Se encontrou a assinatura "(a) ...", inclui a assinatura + cargo/matrícula seguintes e FECHA o bloco do ato!
      if (SIGNATURE_START_REGEX.test(plainText)) {
        chunkHtml.push(el.outerHTML);
        chunkChars += plainText.length;

        // Anexa até 2 linhas curtas imediatamente após a assinatura (Cargo e Matrícula)
        let consumed = 0;
        while (consumed < 2 && elIdx + 1 < elements.length) {
          const nextEl = elements[elIdx + 1];
          const nextTag = nextEl.tagName.toLowerCase();
          if (nextTag === "table" || nextTag === "ul" || nextTag === "ol") break;
          const nextText = (nextEl.textContent || "").replace(/\s+/g, " ").trim();
          if (
            nextText.length > 0 &&
            nextText.length <= 95 &&
            SIGNATURE_FOLLOWUP_REGEX.test(nextText)
          ) {
            chunkHtml.push(nextEl.outerHTML);
            chunkChars += nextText.length;
            elIdx++;
            consumed++;
          } else {
            break;
          }
        }

        flushChunk();
        continue;
      }

      // Só quebra no meio se o bloco já estiver muito grande para arriscar estourar 1 coluna
      if (
        chunkHtml.length >= MAX_PARAS_PER_BLOCK ||
        (chunkHtml.length > 0 && chunkChars + plainText.length > MAX_CHARS_PER_BLOCK)
      ) {
        flushChunk();
      }

      chunkHtml.push(el.outerHTML);
      chunkChars += plainText.length;
    }

    flushChunk();
  }

  return result;
}

/**
 * Aplica "Ajuste Inteligente" em todos os blocos existentes do documento
 */
export function applySmartAutoFormat(blocks: DiagramadorBlock[]): DiagramadorBlock[] {
  const result: DiagramadorBlock[] = [];
  for (const block of blocks) {
    if (block.type === "act-content") {
      const split = splitHtmlIntoGazetteBlocks(block.html);
      result.push(...split);
    } else {
      result.push({
        ...block,
        title: block.title?.trim().toUpperCase(),
        subtitle: block.subtitle?.trim().toUpperCase(),
      });
    }
  }
  return splitLongActBlocks(result);
}
