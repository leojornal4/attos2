import type { EditionStatus, MemberRole, OrganizationType } from "./database";

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  type: OrganizationType;
  city: string;
  state: string;
}

export interface EditionItem {
  id: string;
  organizationName: string;
  editionNumber: string;
  year: number;
  title: string;
  summary: string;
  status: EditionStatus;
  publishedAt: string;
  pageCount: number;
  documentsCount: number;
  viewsCount: number;
  hashPreview: string;
  isDemo: true;
}

export interface DashboardMetric {
  label: string;
  value: number;
  change: string;
  description: string;
  isDemo: true;
}

export interface TimeSeriesPoint {
  period: string;
  acessos: number;
  pesquisas: number;
}

export interface ActivityItem {
  id: string;
  action: string;
  target: string;
  actor: string;
  timestamp: string;
  type: "publish" | "upload" | "security" | "user";
}

export interface TransparencyIndicator {
  label: string;
  value: string;
  target: string;
  percentage: number;
  status: "conforme" | "atencao";
}

export interface AdminUserItem {
  id: string;
  name: string;
  email: string;
  organization: string;
  role: MemberRole;
  status: "ativo" | "convidado";
  lastAccess: string;
}

export interface SearchTrendItem {
  term: string;
  count: number;
  avgResults: number;
  category: string;
}
