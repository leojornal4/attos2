export type DiagramadorAlignment = "justify" | "left" | "center" | "right";
export type DiagramadorFontFamily = "Calibri" | "Arial" | "Times New Roman";
export type DiagramadorColumns = 1 | 2 | 3;

export type DiagramadorBlockType = "section-box" | "act-category" | "act-content";

export interface DiagramadorBlock {
  id: string;
  type: DiagramadorBlockType;
  title?: string;
  subtitle?: string;
  html: string;
  spanAllColumns?: boolean;
  pageBreakBefore?: boolean;
  horizontalAlign?: "left" | "center" | "right";
  verticalAlign?: "top" | "middle" | "bottom";
}

export interface DiagramadorSettings {
  columns: DiagramadorColumns;
  fontFamily: DiagramadorFontFamily;
  fontSizePt: number;
  lineHeight: number;
  paragraphSpacingPx: number;
  columnGapMm: number;
  marginMm: number;
  marginHorizontalMm?: number;
  marginVerticalMm?: number;
  textAlign: DiagramadorAlignment;
  columnRule: boolean;
  ementaIndentPercent: number;
  orderedListIndentPx: number;
  unorderedListIndentPx: number;
  listItemGapPx: number;
  includeCover: boolean;
  includeExpediente: boolean;
  includeBackCover: boolean;
  coverColor: string;
  coverHeaderSizePt?: number;
  coverHeaderTrackingEm?: number;
  coverTitleSizePt?: number;
  coverTitleTrackingEm?: number;
  coverMetaSizePt?: number;
  coverLineGapPx?: number;
  coverFooterSizePt?: number;
  coverCrestSizeMm?: number;
}

export interface DiagramadorMetadata {
  stateHeader: string;
  journalTitle: string;
  journalShortName: string;
  editionNumber: string;
  editionType: string;
  yearLabel: string;
  dateLabel: string;
  distributionLabel: string;
  customCoverMetaLine?: string;
  coverFooterPrefix?: string;
  downloadUrl: string;
  crestDataUrl: string | null;
  customCoverDataUrl: string | null;
  useCustomCoverImage: boolean;
}

export interface ExpedienteData {
  executivo: string;
  legislativo: string;
  expediente: string;
  ouvidoria: string;
}

export interface DiagramadorDocument {
  metadata: DiagramadorMetadata;
  settings: DiagramadorSettings;
  expediente: ExpedienteData;
  blocks: DiagramadorBlock[];
}

export const DEFAULT_DIAGRAMADOR_SETTINGS: DiagramadorSettings = {
  columns: 2,
  fontFamily: "Calibri",
  fontSizePt: 9.5,
  lineHeight: 1.25,
  paragraphSpacingPx: 6,
  columnGapMm: 6,
  marginMm: 12,
  marginHorizontalMm: 12,
  marginVerticalMm: 12,
  textAlign: "justify",
  columnRule: false,
  ementaIndentPercent: 35,
  orderedListIndentPx: 22,
  unorderedListIndentPx: 18,
  listItemGapPx: 3,
  includeCover: true,
  includeExpediente: true,
  includeBackCover: false,
  coverColor: "#0B63A8",
  coverHeaderSizePt: 10.5,
  coverHeaderTrackingEm: 0.14,
  coverTitleSizePt: 52,
  coverTitleTrackingEm: -0.02,
  coverMetaSizePt: 9.5,
  coverLineGapPx: 8,
  coverFooterSizePt: 9.5,
  coverCrestSizeMm: 110,
};

export function formatPortugueseFullDate(date = new Date()): string {
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export const DEFAULT_EXPEDIENTE: ExpedienteData = {
  executivo:
    "Prefeito Municipal de Itaguaí\nVice-Prefeito Municipal\nSecretaria Municipal de Governo\nSecretaria Municipal de Administração\nProcuradoria-Geral do Município",
  legislativo:
    "Câmara Municipal de Itaguaí\nMesa Diretora\nPresidência do Poder Legislativo",
  expediente:
    "Jornal Oficial de Itaguaí — Órgão oficial de divulgação dos atos dos Poderes Executivo e Legislativo.\nPeriodicidade: Conforme demanda oficial.\nDistribuição Gratuita em formato digital.",
  ouvidoria:
    "Ouvidoria Geral do Município\nAtendimento ao Cidadão\nPortal da Transparência: https://novoportal.itaguai.rj.gov.br/",
};

export function createDefaultDocument(): DiagramadorDocument {
  return {
    metadata: {
      stateHeader: "ESTADO DO RIO DE JANEIRO - PREFEITURA MUNICIPAL DE ITAGUAÍ",
      journalTitle: "JORNAL OFICIAL",
      journalShortName: "Jornal Oficial de Itaguaí",
      editionNumber: "1.551",
      editionType: "",
      yearLabel: "Ano 16",
      dateLabel: formatPortugueseFullDate(),
      distributionLabel: "Distribuição Gratuita",
      downloadUrl: "https://novoportal.itaguai.rj.gov.br/",
      crestDataUrl: null,
      customCoverDataUrl: null,
      useCustomCoverImage: false,
    },
    settings: { ...DEFAULT_DIAGRAMADOR_SETTINGS },
    expediente: { ...DEFAULT_EXPEDIENTE },
    blocks: [
      {
        id: "blk-sec-1",
        type: "section-box",
        title: "PREFEITURA MUNICIPAL DE ITAGUAÍ",
        subtitle: "ATOS DO PODER EXECUTIVO",
        html: "",
      },
      {
        id: "blk-cat-1",
        type: "act-category",
        title: "DECRETO",
        html: "",
      },
      {
        id: "blk-act-1",
        type: "act-content",
        html: `<p><strong>DECRETO Nº 5.012, DE 15 DE DEZEMBRO DE 2026.</strong></p>
<p class="gazette-ementa"><em>Dispõe sobre a organização e publicação dos atos oficiais no Jornal Oficial do Município e dá outras providências.</em></p>
<p><strong>O PREFEITO MUNICIPAL DE ITAGUAÍ</strong>, no uso de suas atribuições legais conferidas pela Lei Orgânica do Município,</p>
<p><strong>DECRETA:</strong></p>
<p><strong>Art. 1º</strong> Fica instituído o fluxo digital simplificado de diagramação e publicação dos atos oficiais do Poder Executivo Municipal.</p>
<p><strong>Art. 2º</strong> Este Decreto entra em vigor na data de sua publicação, revogadas as disposições em contrário.</p>
<p style="text-align:center;">Registre-se, publique-se e cumpra-se.</p>
<p style="text-align:center;">Itaguaí, 15 de dezembro de 2026.</p>
<p style="text-align:center;"><strong>(a) Prefeito Municipal</strong></p>`,
      },
    ],
  };
}
