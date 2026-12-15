import type {
  ActivityItem,
  AdminUserItem,
  DashboardMetric,
  EditionItem,
  OrganizationSummary,
  SearchTrendItem,
  TimeSeriesPoint,
  TransparencyIndicator,
} from "@/types/domain";

/**
 * Serviço de dados demonstrativos para a Fase 1.
 * Todos os registros aqui são exclusivamente ilustrativos e serão substituídos
 * por consultas reais ao Supabase PostgreSQL na Fase 2.
 */

export const DEMO_ORGANIZATIONS: OrganizationSummary[] = [
  {
    id: "org-demo-1",
    name: "Prefeitura Municipal de Exemplo",
    slug: "prefeitura-exemplo",
    type: "prefeitura",
    city: "Belo Horizonte",
    state: "MG",
  },
  {
    id: "org-demo-2",
    name: "Câmara Municipal de Exemplo",
    slug: "camara-exemplo",
    type: "camara",
    city: "Belo Horizonte",
    state: "MG",
  },
  {
    id: "org-demo-3",
    name: "Instituto de Previdência Municipal",
    slug: "iprem-exemplo",
    type: "autarquia",
    city: "Belo Horizonte",
    state: "MG",
  },
];

export const DEMO_DASHBOARD_METRICS: DashboardMetric[] = [
  {
    label: "Edições publicadas",
    value: 1482,
    change: "+4,2% no mês",
    description: "Série histórica demonstrativa",
    isDemo: true,
  },
  {
    label: "Documentos armazenados",
    value: 18940,
    change: "+312 este mês",
    description: "Atos e cadernos oficiais",
    isDemo: true,
  },
  {
    label: "Total de acessos",
    value: 94210,
    change: "+11,8% no mês",
    description: "Consultas ao portal público",
    isDemo: true,
  },
  {
    label: "Total de pesquisas",
    value: 28650,
    change: "+8,4% no mês",
    description: "Buscas indexadas (demo)",
    isDemo: true,
  },
];

export const DEMO_TRAFFIC_SERIES: TimeSeriesPoint[] = [
  { period: "Jul", acessos: 11200, pesquisas: 3420 },
  { period: "Ago", acessos: 13450, pesquisas: 3890 },
  { period: "Set", acessos: 14100, pesquisas: 4210 },
  { period: "Out", acessos: 15800, pesquisas: 4680 },
  { period: "Nov", acessos: 18420, pesquisas: 5640 },
  { period: "Dez", acessos: 21240, pesquisas: 6810 },
];

export const DEMO_EDITIONS: EditionItem[] = [
  {
    id: "ed-2026-1482",
    organizationName: "Prefeitura Municipal de Exemplo",
    editionNumber: "1.482",
    year: 2026,
    title: "Diário Oficial Eletrônico — Edição Ordinária",
    summary:
      "Decretos executivos, extratos de contratos administrativos, portarias de pessoal e avisos de licitação.",
    status: "published",
    publishedAt: "2026-12-13T08:00:00-03:00",
    pageCount: 28,
    documentsCount: 19,
    viewsCount: 642,
    hashPreview: "a94f...c81e",
    isDemo: true,
  },
  {
    id: "ed-2026-1481",
    organizationName: "Prefeitura Municipal de Exemplo",
    editionNumber: "1.481",
    year: 2026,
    title: "Diário Oficial Eletrônico — Edição Extraordinária",
    summary:
      "Homologação de pregão eletrônico, retificação de edital e nomeações da Secretaria de Saúde.",
    status: "published",
    publishedAt: "2026-12-12T17:30:00-03:00",
    pageCount: 12,
    documentsCount: 7,
    viewsCount: 418,
    hashPreview: "7b12...04da",
    isDemo: true,
  },
  {
    id: "ed-2026-1480",
    organizationName: "Câmara Municipal de Exemplo",
    editionNumber: "1.480",
    year: 2026,
    title: "Jornal Legislativo — Atos da Mesa Diretora",
    summary:
      "Resoluções legislativas, pauta da sessão ordinária e publicação de leis sancionadas.",
    status: "published",
    publishedAt: "2026-12-11T09:15:00-03:00",
    pageCount: 16,
    documentsCount: 11,
    viewsCount: 315,
    hashPreview: "3e90...f22b",
    isDemo: true,
  },
  {
    id: "ed-2026-1483",
    organizationName: "Prefeitura Municipal de Exemplo",
    editionNumber: "1.483",
    year: 2026,
    title: "Diário Oficial Eletrônico — Prévia em Revisão",
    summary:
      "Caderno em conferência interna antes da assinatura digital e publicação pública.",
    status: "draft",
    publishedAt: "2026-12-14T08:00:00-03:00",
    pageCount: 22,
    documentsCount: 14,
    viewsCount: 0,
    hashPreview: "pendente",
    isDemo: true,
  },
  {
    id: "ed-2026-1479",
    organizationName: "Instituto de Previdência Municipal",
    editionNumber: "1.479",
    year: 2026,
    title: "Boletim Previdenciário Oficial",
    summary:
      "Portarias de aposentadoria, pensões concedidas e demonstrativo financeiro mensal.",
    status: "published",
    publishedAt: "2026-12-10T08:00:00-03:00",
    pageCount: 10,
    documentsCount: 8,
    viewsCount: 204,
    hashPreview: "5c14...9b71",
    isDemo: true,
  },
];

export const DEMO_RECENT_ACTIVITY: ActivityItem[] = [
  {
    id: "act-1",
    action: "Publicou a Edição nº 1.482",
    target: "Prefeitura Municipal de Exemplo",
    actor: "Mariana Silva (Demo)",
    timestamp: "Hoje, 08:02",
    type: "publish",
  },
  {
    id: "act-2",
    action: "Enviou rascunho da Edição nº 1.483",
    target: "Aguardando revisão",
    actor: "Carlos Eduardo (Demo)",
    timestamp: "Ontem, 18:40",
    type: "upload",
  },
  {
    id: "act-3",
    action: "Atualizou permissões de perfil Editor",
    target: "Controle de acesso multi-tenant",
    actor: "Administrador (Demo)",
    timestamp: "11/12, 14:15",
    type: "security",
  },
  {
    id: "act-4",
    action: "Convidou novo usuário para Câmara Municipal",
    target: "Perfil Visualizador",
    actor: "Administrador (Demo)",
    timestamp: "10/12, 11:05",
    type: "user",
  },
];

export const DEMO_TRANSPARENCY_INDICATORS: TransparencyIndicator[] = [
  {
    label: "Regularidade de publicação diária",
    value: "99,4%",
    target: "Meta: ≥ 98%",
    percentage: 99,
    status: "conforme",
  },
  {
    label: "Disponibilidade do portal público",
    value: "99,9%",
    target: "SLA institucional",
    percentage: 100,
    status: "conforme",
  },
  {
    label: "Edições com metadados completos",
    value: "94,0%",
    target: "Meta: 100%",
    percentage: 94,
    status: "atencao",
  },
];

export const DEMO_ADMIN_USERS: AdminUserItem[] = [
  {
    id: "usr-1",
    name: "Mariana Silva (Demo)",
    email: "mariana.silva@exemplo.gov.br",
    organization: "Prefeitura Municipal de Exemplo",
    role: "admin",
    status: "ativo",
    lastAccess: "Hoje, 08:15",
  },
  {
    id: "usr-2",
    name: "Carlos Eduardo (Demo)",
    email: "carlos.eduardo@exemplo.gov.br",
    organization: "Prefeitura Municipal de Exemplo",
    role: "editor",
    status: "ativo",
    lastAccess: "Ontem, 18:42",
  },
  {
    id: "usr-3",
    name: "Ana Paula Costa (Demo)",
    email: "ana.costa@camara.exemplo.gov.br",
    organization: "Câmara Municipal de Exemplo",
    role: "owner",
    status: "ativo",
    lastAccess: "11/12, 16:20",
  },
  {
    id: "usr-4",
    name: "Rafael Mendes (Demo)",
    email: "rafael.mendes@iprem.exemplo.gov.br",
    organization: "Instituto de Previdência Municipal",
    role: "viewer",
    status: "convidado",
    lastAccess: "Convite pendente",
  },
];

export const DEMO_SEARCH_TRENDS: SearchTrendItem[] = [
  { term: "Pregão Eletrônico", count: 1840, avgResults: 42, category: "Licitações" },
  { term: "Nomeação Saúde", count: 1420, avgResults: 18, category: "Pessoal" },
  { term: "Decreto IPTU 2026", count: 1190, avgResults: 6, category: "Tributário" },
  { term: "Extrato de Contrato", count: 980, avgResults: 65, category: "Contratos" },
  { term: "Concurso Público", count: 875, avgResults: 12, category: "Editais" },
];

export function getDemoEditionById(id: string): EditionItem | undefined {
  return DEMO_EDITIONS.find((edition) => edition.id === id);
}

export function getPublishedDemoEditions(): EditionItem[] {
  return DEMO_EDITIONS.filter((edition) => edition.status === "published");
}
