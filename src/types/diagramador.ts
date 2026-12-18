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
  imageWidthPercent?: number;
  customFontFamily?: DiagramadorFontFamily;
  customFontSizePt?: number;
  customLineHeight?: number;
  customParaGapPx?: number;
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
  tableFontSizePt?: number;
  tableCellPaddingY?: number;
  tableCellPaddingX?: number;
  tableRowMinHeightPx?: number;
  tableLineHeight?: number;
  tableTextAlign?: "left" | "center" | "right";
  boxFontFamily?: DiagramadorFontFamily | "inherit";
  boxFontSizePt?: number;
  boxTextAlign?: "left" | "center" | "right";
  boxBorderPx?: number;
  boxBgColor?: string;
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
  runningHeaderSizePt?: number;
  runningHeaderCrestPx?: number;
  runningHeaderAlign?: "edges" | "center-crest";
  expedienteHeaderSizePt?: number;
  expedienteTitleSizePt?: number;
  expedienteTitleGapPx?: number;
  expedienteTitleTrackingEm?: number;
  expedienteCrestPx?: number;
  expedienteBodySizePt?: number;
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
  fontSizePt: 9,
  lineHeight: 1.05,
  paragraphSpacingPx: 2,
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
  tableFontSizePt: 6.5,
  tableCellPaddingY: 2,
  tableCellPaddingX: 3,
  tableRowMinHeightPx: 10,
  tableLineHeight: 1,
  tableTextAlign: "center",
  boxFontFamily: "Calibri",
  boxFontSizePt: 10,
  boxTextAlign: "center",
  boxBorderPx: 1.5,
  boxBgColor: "#ffffff",
  includeCover: true,
  includeExpediente: true,
  includeBackCover: true,
  coverColor: "#0B63A8",
  coverHeaderSizePt: 14,
  coverHeaderTrackingEm: 0.14,
  coverTitleSizePt: 76,
  coverTitleTrackingEm: -0.01,
  coverMetaSizePt: 14.5,
  coverLineGapPx: 7,
  coverFooterSizePt: 10,
  coverCrestSizeMm: 110,
  runningHeaderSizePt: 8,
  runningHeaderCrestPx: 18,
  expedienteHeaderSizePt: 10.5,
  expedienteTitleSizePt: 56,
  expedienteCrestPx: 54,
  expedienteBodySizePt: 9,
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
  executivo: `Prefeito
Haroldo Rodrigues Jesus Neto

Vice-Prefeito
(Vago)

Procurador-Geral do Município
Estevão Silva Jardim Botas

Controladora Geral do Município
Flavia Cristina de Oliveira Coelho Borges

Secretário Municipal de Governo
Milton Valviesse Gama

Secretária Municipal de Fazenda
Emmanuelle Vieira

Secretário Municipal de Ciência, Tecnologia, Inovação e Comunicação
Rafael de Farias Rocha

Secretário Municipal de Administração
Luiz Joed Cabral Coelho

Secretário Municipal de Licitações e Contratos
Bruno Barbosa de Souza (Interino)

Secretário Municipal de Educação
Milton Valviesse Gama (Interino)

Secretário Municipal de Cultura
Willian Cezar de Castro Padela

Secretária Municipal de Gabinete
Luciana da Silva Miranda Pereira Câmara

Secretária Municipal da Mulher
Juliana Rodrigues Silva

Secretário Municipal de Saúde
André Luiz Arêde da Silva

Secretário Municipal de Eventos
Fabio Luis da Silva Rocha

Secretário Municipal de Desenvolvimento Econômico
Andre Luis Reis de Amorim

Secretário Municipal de Planejamento
Jocimar Pereira do Nascimento

Secretário Municipal de Turismo
Fernando Stein Kuchenbecker Junior

Secretário Municipal de Esporte
Marcello Barreto de Santana

Secretário Municipal de Relações Institucionais
Robens Fonseca Pedrosa Junior

Secretário Municipal de Agricultura e Pesca
Carlos Eduardo Kifer Moreira Ribeiro

Secretário Municipal de Transportes e Mobilidade Urbana
Oineguelando Rodrigues Eugenio da Silva

Secretária Municipal de Assistência Social
Sammyta Zillmann Rocha Costa

Secretário Municipal de Obras e Urbanismo
Agenor de Oliveira Teixeira

Secretária Municipal de Ambiente, Mudanças do Clima e Bem Estar Animal
João Carlos Gomes Monteiro (Interino)

Secretário Municipal de Ordem Pública e Limpeza Urbana
Adilson Pereira Campos Junior

Secretário Municipal de Segurança Pública, Defesa Civil e Trânsito
Roberto Lucio Espolador Guimaraes

Secretário Municipal dos Portos
Ronaldo Fucci

Secretário Municipal de Trabalho e Renda
Olindino Cerqueira de Sousa

Presidente ITAPREVI
Carlos Eduardo Cruz Ferreira Gonçalves

Procon Itaguaí
Robens Fonseca Pedrosa Junior (Interino)`,
  legislativo: `MESA DIRETORA
Presidente:
Vice-Presidente: Fabiano José Nunes
2º Vice-Presidente: Guilherme Severino C. de Farias Kifer Ribeiro
3º Vice-Presidente: Patrícia Fernanda Kuchenbecker
1º Secretário: Rachel Secundo da Silva
2º Secretário: Alexandro Valença de Paula

PLENÁRIO
Vereador: Alecsandro Alves de Azevedo
Vereador: Vinicius Alves de Moura Brito
Vereador: José Domingos do Rozário
Vereador: Julio Cezar José de Andrade Filho
Vereador: Karine Brandão Barbosa de Lima
Vereador: Noel Pedrosa de Melo`,
  ouvidoria: `https://falabr.cgu.gov.br/v2/manifestacoes/registrar

Ouvidor Geral
Valdeir da Silva Monteiro`,
  expediente: `Jornal Oficial de Itaguaí
Lei nº 2.641, de 18 de dezembro de 2007
Alteração na Lei nº 3.232, 20 de maio de 2014

Disponível para download em:
https://novoportal.itaguai.rj.gov.br/

Secretaria Municipal de Governo
Email: publicacao@itaguai.rj.gov.br
Rua: General Bocaiúva, 636, Centro, Itaguaí.
Tel: 3782-9000 | www.itaguai.rj.gov.br`,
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
