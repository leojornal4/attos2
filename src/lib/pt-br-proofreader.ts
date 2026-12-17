import type { DiagramadorBlock, DiagramadorDocument } from "@/types/diagramador";

export type ProofreadCategory = "ortografia" | "repeticao" | "pontuacao" | "editorial";

export interface ProofreadIssue {
  id: string;
  blockId: string;
  blockIndex: number;
  category: ProofreadCategory;
  severity: "error" | "warning";
  title: string;
  message: string;
  excerpt: string;
  wrongText: string;
  suggestion?: string;
  canAutoFix: boolean;
}

/**
 * Dicionário curado de erros ortográficos e de acentuação muito frequentes
 * em atos oficiais municipais (decretos, portarias, leis, editais, extratos).
 * Todas as chaves estão em minúsculas; a capitalização original é preservada na correção.
 */
const PT_BR_COMMON_TYPOS: Record<string, string> = {
  // Erros clássicos de grafia PT-BR
  excessao: "exceção",
  excessão: "exceção",
  excecao: "exceção",
  previlegio: "privilégio",
  previlégio: "privilégio",
  privilegio: "privilégio",
  beneficiente: "beneficente",
  beneficientes: "beneficentes",
  paralizacao: "paralisação",
  paralização: "paralisação",
  paralisacao: "paralisação",
  reinvindicar: "reivindicar",
  reinvindicacao: "reivindicação",
  reinvindicação: "reivindicação",
  analizar: "analisar",
  analizou: "analisou",
  analizado: "analisado",
  pesquizar: "pesquisar",
  pesquizou: "pesquisou",
  imprescindivel: "imprescindível",
  imprecindivel: "imprescindível",
  imprecindível: "imprescindível",
  conciente: "consciente",
  conciencia: "consciência",
  conciência: "consciência",
  consciencia: "consciência",
  advinhar: "adivinhar",
  benvindo: "bem-vindo",
  compania: "companhia",
  derrepente: "de repente",
  empecilio: "empecilho",
  empecílio: "empecilho",
  enchergar: "enxergar",
  enxerga: "enxerga",
  entretando: "entretanto",
  espectativa: "expectativa",
  estender: "estender",
  extender: "estender",
  frustado: "frustrado",
  frustada: "frustrada",
  geito: "jeito",
  haveriam: "haveria",
  incomodo: "incômodo",
  indentidade: "identidade",
  indentificacao: "identificação",
  indentificação: "identificação",
  intertido: "entretido",
  mendingo: "mendigo",
  meteorologia: "meteorologia",
  metereologia: "meteorologia",
  mortandela: "mortadela",
  obsessao: "obsessão",
  obcessao: "obsessão",
  obcessão: "obsessão",
  pertubar: "perturbar",
  pertubacao: "perturbação",
  pertubação: "perturbação",
  prazeroso: "prazeroso",
  poblema: "problema",
  poblemas: "problemas",
  probrema: "problema",
  recessao: "recessão",
  recisao: "rescisão",
  recisão: "rescisão",
  rescisao: "rescisão",
  seje: "seja",
  esteje: "esteja",
  subistituir: "substituir",
  subistituicao: "substituição",
  subistituição: "substituição",
  substituicao: "substituição",
  suspenção: "suspensão",
  suspencao: "suspensão",
  suspensao: "suspensão",
  trazido: "trazido",
  trago: "trazido",
  vultuoso: "vultoso",
  vultuosa: "vultosa",

  // Vocabulário jurídico / Diário Oficial sem acento ou digitado errado
  municipio: "município",
  municipios: "municípios",
  orgao: "órgão",
  orgaos: "órgãos",
  publicacao: "publicação",
  publicacoes: "publicações",
  resolucao: "resolução",
  resolucoes: "resoluções",
  licitacao: "licitação",
  licitacoes: "licitações",
  contratacao: "contratação",
  contratacoes: "contratações",
  administracao: "administração",
  orcamento: "orçamento",
  orcamentaria: "orçamentária",
  orcamentario: "orçamentário",
  edicao: "edição",
  edicoes: "edições",
  vigencia: "vigência",
  atribuicoes: "atribuições",
  atribuicao: "atribuição",
  providencias: "providências",
  providencia: "providência",
  disposicoes: "disposições",
  disposicao: "disposição",
  contrario: "contrário",
  contraria: "contrária",
  paragrafo: "parágrafo",
  paragrafos: "parágrafos",
  numero: "número",
  numeros: "números",
  unico: "único",
  unica: "única",
  juridico: "jurídico",
  juridica: "jurídica",
  publico: "público",
  publica: "pública",
  publicos: "públicos",
  publicas: "públicas",
  legislacao: "legislação",
  exoneracao: "exoneração",
  nomeacao: "nomeação",
  gratificacao: "gratificação",
  remuneracao: "remuneração",
  indenizacao: "indenização",
  homologacao: "homologação",
  adjudicacao: "adjudicação",
  ratificacao: "ratificação",
  retificacao: "retificação",
  prorrogacao: "prorrogação",
  revogacao: "revogação",
  autorizacao: "autorização",
  fiscalizacao: "fiscalização",
  notificacao: "notificação",
  comunicacao: "comunicação",
  educacao: "educação",
  saude: "saúde",
  assistencia: "assistência",
  ciencia: "ciência",
  inovacao: "inovação",
  seguranca: "segurança",
  transito: "trânsito",
  mudancas: "mudanças",
  relacoes: "relações",
  institucionais: "institucionais",
  economico: "econômico",
  economica: "econômica",
  tecnico: "técnico",
  tecnica: "técnica",
  matricula: "matrícula",
  exercicio: "exercício",
  oficio: "ofício",
  relatorio: "relatório",
  criterio: "critério",
  criterios: "critérios",
  horario: "horário",
  diario: "diário",
  salario: "salário",
  previo: "prévio",
  previa: "prévia",
  necessario: "necessário",
  necessaria: "necessária",
  obrigatorio: "obrigatório",
  obrigatoria: "obrigatória",
  extraordinario: "extraordinário",
  extraordinaria: "extraordinária",
  tambem: "também",
  atraves: "através",
  alem: "além",
  apos: "após",
  ate: "até",
  nao: "não",
  sao: "são",
  serao: "serão",
  estao: "estão",
  entao: "então",
  porem: "porém",
  contem: "contém",
  mantem: "mantém",
  obtem: "obtém",
  sera: "será",
  estara: "estará",
  devera: "deverá",
  podera: "poderá",
  havera: "haverá",
  farase: "far-se-á",
  constituicao: "Constituição",
  organica: "orgânica",
  organico: "orgânico",
  comissao: "comissão",
  sessao: "sessão",
  decisao: "decisão",
  revisao: "revisão",
  previsao: "previsão",
  emissao: "emissão",
  permissao: "permissão",
  concessao: "concessão",
  extincao: "extinção",
  sancao: "sanção",
  funcao: "função",
  funcoes: "funções",
  secao: "seção",
  secoes: "seções",
  eleicao: "eleição",
  selecao: "seleção",
  inscricao: "inscrição",
  inscricoes: "inscrições",
  certidao: "certidão",
  certidoes: "certidões",
  cidadania: "cidadania",
  cidadao: "cidadão",
  cidadaos: "cidadãos",
  itaguai: "Itaguaí",
};

function preserveCase(original: string, replacement: string): string {
  if (original === original.toUpperCase() && original.length > 1) {
    return replacement.toUpperCase();
  }
  if (
    original[0] === original[0].toUpperCase() &&
    original.slice(1) === original.slice(1).toLowerCase()
  ) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function extractPlainTextFromHtml(html: string): string {
  if (!html) return "";
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|td|th|h[1-6]|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/\u00a0/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function buildExcerpt(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 28);
  const end = Math.min(text.length, index + length + 28);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < text.length ? "…" : "";
  return `${prefix}${text.slice(start, end).replace(/\s+/g, " ").trim()}${suffix}`;
}

function isInsideUrlOrEmail(text: string, index: number): boolean {
  const windowStart = Math.max(0, index - 35);
  const windowEnd = Math.min(text.length, index + 35);
  const slice = text.slice(windowStart, windowEnd);
  return /(https?:\/\/|www\.|@[\w.-]+\.[a-z]{2,})/i.test(slice);
}

export interface DocumentStats {
  words: number;
  characters: number;
  actsCount: number;
}

export function computeDocumentStats(blocks: DiagramadorBlock[]): DocumentStats {
  let words = 0;
  let characters = 0;
  let actsCount = 0;

  for (const block of blocks) {
    if (block.type === "act-content") {
      actsCount++;
      if (block.html.includes("gazette-pdf-embed")) continue;
      const text = extractPlainTextFromHtml(block.html).trim();
      if (text) {
        characters += text.replace(/\s+/g, " ").length;
        words += text.split(/\s+/).filter(Boolean).length;
      }
    } else {
      const text = [block.title, block.subtitle].filter(Boolean).join(" ").trim();
      if (text) {
        characters += text.length;
        words += text.split(/\s+/).filter(Boolean).length;
      }
    }
  }

  return { words, characters, actsCount };
}

export function analyzeDocumentPTBR(doc: DiagramadorDocument): ProofreadIssue[] {
  const issues: ProofreadIssue[] = [];
  const seenKeys = new Set<string>();

  const pushIssue = (issue: ProofreadIssue) => {
    if (seenKeys.has(issue.id)) return;
    seenKeys.add(issue.id);
    issues.push(issue);
  };

  doc.blocks.forEach((block, blockIndex) => {
    // Pula blocos de PDF/Calhau (são imagens)
    if (block.type === "act-content" && block.html.includes("gazette-pdf-embed")) {
      return;
    }

    const rawText =
      block.type === "act-content"
        ? extractPlainTextFromHtml(block.html)
        : [block.title, block.subtitle].filter(Boolean).join(" ");

    const trimmed = rawText.trim();

    // 1. Preflight editorial: bloco completamente vazio
    if (!trimmed && !block.html.includes("<img") && !block.html.includes("<table")) {
      pushIssue({
        id: `${block.id}-empty`,
        blockId: block.id,
        blockIndex,
        category: "editorial",
        severity: "warning",
        title: "Bloco vazio",
        message: "Este bloco não possui texto visível e pode gerar espaço extra.",
        excerpt: "(bloco sem conteúdo)",
        wrongText: "",
        canAutoFix: false,
      });
      return;
    }

    // 2. Palavras repetidas consecutivas (ex: "de de", "que que", "a a")
    const dupRegex = /\b([A-Za-zÀ-ÿ]{1,20})\s+\1\b/gi;
    let dupMatch: RegExpExecArray | null;
    while ((dupMatch = dupRegex.exec(rawText)) !== null) {
      const full = dupMatch[0];
      const word = dupMatch[1];
      // Ignora algarismos romanos ou números
      if (/^\d+$/.test(word)) continue;
      if (isInsideUrlOrEmail(rawText, dupMatch.index)) continue;
      pushIssue({
        id: `${block.id}-dup-${dupMatch.index}-${full.toLowerCase()}`,
        blockId: block.id,
        blockIndex,
        category: "repeticao",
        severity: "error",
        title: `Palavra repetida: "${full}"`,
        message: `Remova a duplicação para "${word}".`,
        excerpt: buildExcerpt(rawText, dupMatch.index, full.length),
        wrongText: full,
        suggestion: word,
        canAutoFix: true,
      });
    }

    // 3. Erros ortográficos e de acentuação PT-BR
    const wordRegex = /[A-Za-zÀ-ÿ]+/g;
    let wMatch: RegExpExecArray | null;
    while ((wMatch = wordRegex.exec(rawText)) !== null) {
      const word = wMatch[0];
      const lower = word.toLowerCase();
      const target = PT_BR_COMMON_TYPOS[lower];
      if (!target || target.toLowerCase() === lower) continue;
      if (isInsideUrlOrEmail(rawText, wMatch.index)) continue;

      const fixed = preserveCase(word, target);
      if (fixed === word) continue;

      pushIssue({
        id: `${block.id}-typo-${wMatch.index}-${lower}`,
        blockId: block.id,
        blockIndex,
        category: "ortografia",
        severity: "error",
        title: `Grafia/acento: "${word}"`,
        message: `Sugestão em PT-BR: "${fixed}".`,
        excerpt: buildExcerpt(rawText, wMatch.index, word.length),
        wrongText: word,
        suggestion: fixed,
        canAutoFix: true,
      });
    }

    // 4. Espaço indevido antes de pontuação (ex.: "Itaguaí , 15")
    const spaceBeforePunct = /([A-Za-zÀ-ÿ0-9])\s+([,;:.!?])(?=\s|$)/g;
    let spMatch: RegExpExecArray | null;
    while ((spMatch = spaceBeforePunct.exec(rawText)) !== null) {
      if (isInsideUrlOrEmail(rawText, spMatch.index)) continue;
      const full = spMatch[0];
      const fixed = `${spMatch[1]}${spMatch[2]}`;
      pushIssue({
        id: `${block.id}-spunct-${spMatch.index}`,
        blockId: block.id,
        blockIndex,
        category: "pontuacao",
        severity: "warning",
        title: "Espaço antes da pontuação",
        message: `Trocar "${full}" por "${fixed}".`,
        excerpt: buildExcerpt(rawText, spMatch.index, full.length),
        wrongText: full,
        suggestion: fixed,
        canAutoFix: true,
      });
    }

    // 5. Espaços duplos no meio do texto (ex.: "Art.  1º")
    const doubleSpace = /([^\s\n])[ ]{2,}([^\s\n])/g;
    let dsMatch: RegExpExecArray | null;
    let dsCount = 0;
    while ((dsMatch = doubleSpace.exec(rawText)) !== null && dsCount < 4) {
      dsCount++;
      const full = dsMatch[0];
      const fixed = `${dsMatch[1]} ${dsMatch[2]}`;
      pushIssue({
        id: `${block.id}-dspace-${dsMatch.index}`,
        blockId: block.id,
        blockIndex,
        category: "pontuacao",
        severity: "warning",
        title: "Espaço duplo",
        message: "Espaços extras podem abrir buracos em parágrafos justificados.",
        excerpt: buildExcerpt(rawText, dsMatch.index, full.length),
        wrongText: full,
        suggestion: fixed,
        canAutoFix: true,
      });
    }

    // 6. Palavras coladas sem espaço vindas do Word (ex.: "PadelaSecretário", "IIIPOLÍTICA")
    const camelWhitelist = new Set([
      "javascript",
      "typescript",
      "whatsapp",
      "youtube",
      "linkedin",
      "iphone",
      "esocial",
      "dataprev",
      "govbr",
      "postgresql",
      "powerpoint",
      "indesign",
    ]);
    const gluedCamel = /\b([A-ZÀ-Ý]?[a-zà-ÿ]{2,})([A-ZÀ-Ý][a-zà-ÿ]{2,})\b/g;
    let gcMatch: RegExpExecArray | null;
    while ((gcMatch = gluedCamel.exec(rawText)) !== null) {
      const full = gcMatch[0];
      if (camelWhitelist.has(full.toLowerCase())) continue;
      if (isInsideUrlOrEmail(rawText, gcMatch.index)) continue;
      const fixed = `${gcMatch[1]} ${gcMatch[2]}`;
      pushIssue({
        id: `${block.id}-glued-${gcMatch.index}-${full}`,
        blockId: block.id,
        blockIndex,
        category: "pontuacao",
        severity: "error",
        title: `Palavras coladas: "${full}"`,
        message: `Separar em "${fixed}".`,
        excerpt: buildExcerpt(rawText, gcMatch.index, full.length),
        wrongText: full,
        suggestion: fixed,
        canAutoFix: true,
      });
    }

    const gluedRoman = /\b(II|III|IV|VI|VII|VIII|IX|XI|XII)([A-ZÀ-Ý]{4,})\b/g;
    let grMatch: RegExpExecArray | null;
    while ((grMatch = gluedRoman.exec(rawText)) !== null) {
      const full = grMatch[0];
      if (isInsideUrlOrEmail(rawText, grMatch.index)) continue;
      const fixed = `${grMatch[1]} ${grMatch[2]}`;
      pushIssue({
        id: `${block.id}-gluedr-${grMatch.index}-${full}`,
        blockId: block.id,
        blockIndex,
        category: "pontuacao",
        severity: "error",
        title: `Palavra colada ao numeral: "${full}"`,
        message: `Separar em "${fixed}".`,
        excerpt: buildExcerpt(rawText, grMatch.index, full.length),
        wrongText: full,
        suggestion: fixed,
        canAutoFix: true,
      });
    }
  });

  return issues;
}

/**
 * Aplica uma substituição segura SOMENTE nos nós de texto (TextNodes) de um HTML,
 * preservando 100% das tags, negritos, itálicos, tabelas e atributos.
 * Suporta tanto espaços normais quanto &nbsp; (\u00a0) e trechos que cruzam tags inline
 * (ex.: <strong>DECRETO</strong> DECRETO).
 */
export function replaceInHtmlTextNodes(
  html: string,
  search: string,
  replacement: string,
  options?: { replaceAll?: boolean; caseSensitive?: boolean }
): { html: string; count: number } {
  if (!search || typeof window === "undefined") {
    return { html, count: 0 };
  }

  const parser = new DOMParser();
  const parsed = parser.parseFromString(`<div>${html}</div>`, "text/html");
  const root = parsed.body.firstElementChild;
  if (!root) return { html, count: 0 };

  const replaceAll = options?.replaceAll ?? false;
  const caseSensitive = options?.caseSensitive ?? true;
  // Trata espaços comuns e &nbsp; (\u00a0) de forma equivalente na busca
  const escaped = search
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/[ \u00a0]/g, "[ \\u00a0]");
  const isWordLike = /^[A-Za-zÀ-ÿ]+$/.test(search);
  const pattern = isWordLike ? `\\b${escaped}\\b` : escaped;
  const flags = `${replaceAll ? "g" : ""}${caseSensitive ? "" : "i"}`;
  const regex = new RegExp(pattern, flags);

  let count = 0;
  const collectTextNodes = (container: Node): Text[] => {
    const walker = parsed.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const list: Text[] = [];
    let n: Node | null;
    while ((n = walker.nextNode())) {
      list.push(n as Text);
    }
    return list;
  };

  // Passo 1: substituição direta dentro de cada TextNode individual (caso mais comum)
  for (const textNode of collectTextNodes(root)) {
    if (!replaceAll && count > 0) break;
    const val = textNode.nodeValue ?? "";
    if (!val) continue;
    let localMatches = 0;
    const nextVal = val.replace(regex, (matched) => {
      if (!replaceAll && count + localMatches > 0) return matched;
      localMatches++;
      return replacement;
    });
    if (localMatches > 0) {
      textNode.nodeValue = nextVal;
      count += localMatches;
    }
  }

  // Passo 2: fallback para trechos que atravessam tags inline (ex.: <strong>DECRETO</strong> DECRETO ou <em>i</em> ,)
  if (count === 0 || replaceAll) {
    const blockContainers = Array.from(
      root.querySelectorAll("p, li, td, th, h1, h2, h3, h4, h5, h6, blockquote")
    );
    const containers: Element[] =
      blockContainers.length > 0 ? blockContainers : [root];

    const singleRegex = new RegExp(pattern, caseSensitive ? "" : "i");

    for (const container of containers) {
      let guard = 0;
      while (guard < 50) {
        guard++;
        if (!replaceAll && count > 0) break;
        const nodes = collectTextNodes(container);
        if (nodes.length === 0) break;

        let combined = "";
        const spans: Array<{ node: Text; start: number; end: number }> = [];
        for (const n of nodes) {
          const val = n.nodeValue ?? "";
          const start = combined.length;
          combined += val;
          spans.push({ node: n, start, end: combined.length });
        }

        const match = singleRegex.exec(combined);
        if (!match || match.index === undefined) break;

        const matchStart = match.index;
        const matchEnd = matchStart + match[0].length;
        let replaced = false;

        for (const sp of spans) {
          if (sp.end <= matchStart || sp.start >= matchEnd) continue;
          const val = sp.node.nodeValue ?? "";
          const localStart = Math.max(0, matchStart - sp.start);
          const localEnd = Math.min(val.length, matchEnd - sp.start);
          if (!replaced) {
            sp.node.nodeValue =
              val.slice(0, localStart) + replacement + val.slice(localEnd);
            replaced = true;
          } else {
            sp.node.nodeValue = val.slice(0, localStart) + val.slice(localEnd);
          }
        }

        if (!replaced) break;
        count++;
        if (!replaceAll) break;
      }
    }
  }

  return { html: root.innerHTML, count };
}
