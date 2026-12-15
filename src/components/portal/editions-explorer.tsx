"use client";

import Link from "next/link";
import { ArrowRight, Calendar, FileText, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useDemoSearch } from "@/hooks/use-demo-search";
import type { EditionItem } from "@/types/domain";
import { formatDate } from "@/lib/utils";

interface EditionsExplorerProps {
  editions: EditionItem[];
}

export function EditionsExplorer({ editions }: EditionsExplorerProps) {
  const {
    query,
    setQuery,
    organizationFilter,
    setOrganizationFilter,
    organizations,
    filteredItems,
  } = useDemoSearch(editions);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por número da edição, órgão, decreto, licitação..."
            className="pl-9"
            aria-label="Pesquisar jornais oficiais"
          />
        </div>

        <select
          value={organizationFilter}
          onChange={(e) => setOrganizationFilter(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/30 sm:w-64"
          aria-label="Filtrar por órgão"
        >
          <option value="all">Todos os órgãos</option>
          {organizations.map((org) => (
            <option key={org} value={org}>
              {org}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {filteredItems.length}{" "}
          {filteredItems.length === 1
            ? "edição encontrada"
            : "edições encontradas"}
        </span>
        <span>Indexação de conteúdo completo (PDF/OCR) prevista na Fase 2</span>
      </div>

      {filteredItems.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <FileText className="mb-2 h-6 w-6 text-muted-foreground/60" />
            <p className="text-sm font-medium text-foreground">
              Nenhuma edição encontrada
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Tente ajustar os termos de pesquisa ou selecionar outro órgão.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {filteredItems.map((edition) => (
            <Link
              key={edition.id}
              href={`/edicao/${edition.id}`}
              className="group block"
            >
              <Card className="transition-colors group-hover:border-primary/40">
                <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="default">
                        Edição nº {edition.editionNumber}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {edition.organizationName}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-foreground group-hover:text-primary">
                      {edition.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {edition.summary}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-4 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatDate(edition.publishedAt)}
                    </span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
