export interface PdfPageText {
  page: number;
  text: string;
}

export interface FirstPageMetadata {
  editionNumber?: string;
  title?: string;
  publishedDate?: string; // YYYY-MM-DD
  organizationName?: string;
}

export interface ProcessedPdfResult {
  pageCount: number;
  coverDataUrl?: string;
  pagesText: PdfPageText[];
  metadata: FirstPageMetadata;
}

export interface TextMatch {
  page: number;
  snippet: string;
}

export function normalizeForSearch(text: string): string {
  return text
    .replace(/Ɵ/g, "ti")
    .replace(/ơ/g, "ti")
    .replace(/ﬁ/g, "fi")
    .replace(/ﬂ/g, "fl")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export const ACT_CATEGORIES = [
  "Decreto",
  "Portaria",
  "Lei",
  "Edital",
  "Licitação",
  "Contrato",
  "Extrato",
  "Aviso",
  "Resolução",
  "Errata",
] as const;

export type ActCategory = (typeof ACT_CATEGORIES)[number];

export interface ParsedSearchQuery {
  includeTerms: string[];
  excludeTerms: string[];
}

/**
 * Suporta busca avançada com "frase exata" e -palavra para exclusão.
 */
export function parseSearchQuery(rawQuery: string): ParsedSearchQuery {
  const includeTerms: string[] = [];
  const excludeTerms: string[] = [];

  const tokenRegex = /(-?"[^"]+"|\S+)/g;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(rawQuery)) !== null) {
    const token = match[1].trim();
    if (!token) continue;

    const isExcluded = token.startsWith("-") && token.length > 1;
    const cleaned = (isExcluded ? token.slice(1) : token)
      .replace(/^"|"$/g, "")
      .trim();

    const normalized = normalizeForSearch(cleaned);
    if (!normalized) continue;

    if (isExcluded) {
      excludeTerms.push(normalized);
    } else {
      includeTerms.push(normalized);
    }
  }

  return { includeTerms, excludeTerms };
}

/**
 * Detecta automaticamente quais categorias de atos existem no texto da edição.
 */
export function detectActTags(text: string): ActCategory[] {
  const normalized = normalizeForSearch(text);
  return ACT_CATEGORIES.filter((cat) =>
    normalized.includes(normalizeForSearch(cat))
  );
}

/**
 * Busca um termo dentro das páginas extraídas de um PDF (insensível a acentos e maiúsculas)
 * e retorna as páginas correspondentes com um trecho (snippet) ao redor da ocorrência.
 */
export function findPdfTextMatches(
  pagesText: PdfPageText[] | undefined,
  query: string,
  maxMatches = 8
): TextMatch[] {
  const { includeTerms, excludeTerms } = parseSearchQuery(query);
  if (includeTerms.length === 0 || !pagesText || pagesText.length === 0) {
    return [];
  }

  const matches: TextMatch[] = [];

  for (const entry of pagesText) {
    const normalizedPage = normalizeForSearch(entry.text);

    const hasExcluded = excludeTerms.some((term) =>
      normalizedPage.includes(term)
    );
    if (hasExcluded) continue;

    const firstMatchedTerm = includeTerms.find((term) =>
      normalizedPage.includes(term)
    );
    if (!firstMatchedTerm) continue;

    const allIncluded = includeTerms.every((term) =>
      normalizedPage.includes(term)
    );
    if (!allIncluded) continue;

    const idx = normalizedPage.indexOf(firstMatchedTerm);
    const start = Math.max(0, idx - 55);
    const end = Math.min(entry.text.length, idx + firstMatchedTerm.length + 85);
    const prefix = start > 0 ? "…" : "";
    const suffix = end < entry.text.length ? "…" : "";
    const snippet = `${prefix}${entry.text.slice(start, end).trim()}${suffix}`;

    matches.push({
      page: entry.page,
      snippet,
    });

    if (matches.length >= maxMatches) break;
  }

  return matches;
}

const PT_MONTHS: Record<string, string> = {
  janeiro: "01",
  fevereiro: "02",
  marco: "03",
  abril: "04",
  maio: "05",
  junho: "06",
  julho: "07",
  agosto: "08",
  setembro: "09",
  outubro: "10",
  novembro: "11",
  dezembro: "12",
};

/**
 * Extrai número da edição, título ("Edição ...") e data real a partir do texto da 1ª página.
 */
export function extractMetadataFromFirstPage(
  firstPageText: string | undefined
): FirstPageMetadata {
  if (!firstPageText) return {};

  const metadata: FirstPageMetadata = {};
  const cleanText = firstPageText.replace(/\s+/g, " ").trim();

  // 1. Número da edição e eventual sufixo (tolerando espaços inseridos pelo PDF ao redor do ponto, ex.: "1 . 550")
  const editionMatch = cleanText.match(
    /edi[cç][aã]o\s*(?:n[º°o\.]*\s*)?(\d{1,2}\s*\.\s*\d{3}|\d{1,5})(?:\s*[-–—|]?\s*(extraordin[aá]ria|extra|especial|suplementar|ordin[aá]ria))?/i
  );

  if (editionMatch?.[1]) {
    const rawNumber = editionMatch[1].replace(/\s+/g, "");
    const kind = editionMatch[2]?.trim();
    metadata.editionNumber = rawNumber;
    metadata.title = kind
      ? `Edição nº ${rawNumber} - ${kind.charAt(0).toUpperCase()}${kind.slice(1).toLowerCase()}`
      : `Edição nº ${rawNumber}`;
  }

  // 2. Data por extenso em português (ex.: "19 de dezembro de 2025" ou "1º de março de 2026")
  const normalized = normalizeForSearch(cleanText);
  const longDateMatch = normalized.match(
    /\b(\d{1,2})[º°o]?\s+de\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s+de\s+(20\d{2})\b/
  );

  if (longDateMatch) {
    const day = longDateMatch[1].padStart(2, "0");
    const month = PT_MONTHS[longDateMatch[2]];
    const year = longDateMatch[3];
    if (month) {
      metadata.publishedDate = `${year}-${month}-${day}`;
    }
  } else {
    // Fallback: data numérica DD/MM/AAAA ou DD.MM.AAAA
    const numericDateMatch = cleanText.match(
      /\b(0?[1-9]|[12]\d|3[01])[/.](0?[1-9]|1[0-2])[/.](20\d{2})\b/
    );
    if (numericDateMatch) {
      const day = numericDateMatch[1].padStart(2, "0");
      const month = numericDateMatch[2].padStart(2, "0");
      const year = numericDateMatch[3];
      metadata.publishedDate = `${year}-${month}-${day}`;
    }
  }

  // 3. Órgão no cabeçalho (ex.: "PREFEITURA MUNICIPAL DE ITAGUAÍ")
  const orgMatch = cleanText.match(
    /(prefeitura\s+municipal\s+de\s+[a-zà-ÿ\s]{2,40}|c[aâ]mara\s+municipal\s+de\s+[a-zà-ÿ\s]{2,40})/i
  );
  if (orgMatch?.[1]) {
    const rawOrg = orgMatch[1]
      .replace(/\b(jornal|di[aá]rio|oficial|edi[cç][aã]o|estado).*$/i, "")
      .trim();
    if (rawOrg.length >= 10) {
      metadata.organizationName = rawOrg
        .toLowerCase()
        .replace(/(^|\s)\S/g, (c) => c.toUpperCase())
        .replace(/\bDe\b/g, "de")
        .replace(/\bDa\b/g, "da")
        .replace(/\bDo\b/g, "do");
    }
  }

  return metadata;
}

/**
 * Processa um arquivo PDF no navegador:
 * - Extrai o texto de todas as páginas para busca interna.
 * - Renderiza a capa (página 1) como imagem JPEG nítida para a grade de thumbs.
 */
export async function processPdfFile(
  file: File,
  options?: { skipCoverRender?: boolean }
): Promise<ProcessedPdfResult> {
  const arrayBuffer = await file.arrayBuffer();
  const pdfjsLib = await import("pdfjs-dist");

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  pdfjsLib.GlobalWorkerOptions.workerSrc = `${origin}/pdf.worker.min.mjs`;

  const loadingTask = pdfjsLib.getDocument({
    data: arrayBuffer,
    wasmUrl: `${origin}/pdfjs/wasm/`,
    cMapUrl: `${origin}/pdfjs/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${origin}/pdfjs/standard_fonts/`,
    iccUrl: `${origin}/pdfjs/iccs/`,
    useSystemFonts: true,
  });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;

  let coverDataUrl: string | undefined;

  // 1. Renderizar página 1 como capa JPEG (pula se o Google Drive já forneceu thumbnailLink)
  if (!options?.skipCoverRender) {
    try {
      const firstPage = await pdf.getPage(1);
      const baseViewport = firstPage.getViewport({ scale: 1 });
      const targetWidth = 420;
      const scale = targetWidth / baseViewport.width;
      const viewport = firstPage.getViewport({ scale });

      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);

      const context = canvas.getContext("2d");
      if (context) {
        await firstPage.render({
          canvasContext: context,
          viewport,
          canvas,
          annotationMode: pdfjsLib.AnnotationMode.ENABLE_FORMS,
        }).promise;
        coverDataUrl = canvas.toDataURL("image/jpeg", 0.78);
      }
    } catch {
      // Se falhar a renderização da capa, o componente usa o fallback visual
    }
  }

  // 2. Extrair texto das páginas em lotes paralelos (8 por vez) para muito mais velocidade
  const pagesText: PdfPageText[] = [];
  const CHUNK_SIZE = 8;
  for (let start = 1; start <= pageCount; start += CHUNK_SIZE) {
    const end = Math.min(pageCount, start + CHUNK_SIZE - 1);
    const chunkPromises: Promise<PdfPageText | null>[] = [];

    for (let pageNumber = start; pageNumber <= end; pageNumber++) {
      chunkPromises.push(
        pdf
          .getPage(pageNumber)
          .then((page) => page.getTextContent())
          .then((textContent) => {
            const pageString = textContent.items
              .map((item) => ("str" in item ? item.str : ""))
              .join(" ")
              .replace(/\s+/g, " ")
              .trim();
            return pageString ? { page: pageNumber, text: pageString } : null;
          })
          .catch(() => null)
      );
    }

    const chunkResults = await Promise.all(chunkPromises);
    for (const res of chunkResults) {
      if (res) pagesText.push(res);
    }
  }

  await loadingTask.destroy();

  const page1Meta = extractMetadataFromFirstPage(pagesText[0]?.text);
  const page2Meta =
    !page1Meta.editionNumber || !page1Meta.publishedDate
      ? extractMetadataFromFirstPage(pagesText[1]?.text)
      : {};

  const metadata: FirstPageMetadata = {
    editionNumber: page1Meta.editionNumber ?? page2Meta.editionNumber,
    title: page1Meta.title ?? page2Meta.title,
    publishedDate: page1Meta.publishedDate ?? page2Meta.publishedDate,
    organizationName: page1Meta.organizationName ?? page2Meta.organizationName,
  };

  return {
    pageCount,
    coverDataUrl,
    pagesText,
    metadata,
  };
}
