"use client";

import { useMemo, useState } from "react";
import type { LocalEdition } from "@/components/providers/editions-provider";
import {
  detectActTags,
  findPdfTextMatches,
  normalizeForSearch,
  parseSearchQuery,
  type ActCategory,
  type TextMatch,
} from "@/lib/pdf-processor";

export interface SearchEditionResult {
  edition: LocalEdition;
  matches: TextMatch[];
  tags: ActCategory[];
}

function getEditionYearMonth(dateString: string): {
  year: number;
  monthIndex: number;
} {
  const isoMatch = dateString.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return {
      year: Number(isoMatch[1]),
      monthIndex: Number(isoMatch[2]) - 1,
    };
  }
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return { year: 2026, monthIndex: 11 };
  return { year: d.getFullYear(), monthIndex: d.getMonth() };
}

export function useDemoSearch(items: LocalEdition[]) {
  const [query, setQuery] = useState("");
  const [organizationFilter, setOrganizationFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState<"Todos" | ActCategory>(
    "Todos"
  );
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [monthFilter, setMonthFilter] = useState<string>("all");

  const organizations = useMemo(() => {
    const names = Array.from(new Set(items.map((item) => item.organizationName)));
    return names.sort();
  }, [items]);

  const availableYears = useMemo(() => {
    const years = Array.from(
      new Set(items.map((item) => getEditionYearMonth(item.publishedAt).year))
    );
    return years.sort((a, b) => b - a);
  }, [items]);

  const results = useMemo<SearchEditionResult[]>(() => {
    const trimmed = query.trim();
    const { includeTerms, excludeTerms } = parseSearchQuery(trimmed);

    const matched: SearchEditionResult[] = [];

    for (const item of items) {
      const matchesOrg =
        organizationFilter === "all" ||
        item.organizationName === organizationFilter;
      if (!matchesOrg) continue;

      const { year, monthIndex } = getEditionYearMonth(item.publishedAt);
      if (yearFilter !== "all" && String(year) !== yearFilter) continue;
      if (monthFilter !== "all" && String(monthIndex) !== monthFilter) continue;

      const combinedMeta = `${item.title} ${item.summary} ${item.editionNumber} ${item.organizationName}`;
      const combinedPages = item.pagesText
        ? item.pagesText.map((p) => p.text).join(" ")
        : "";
      const fullCorpus = normalizeForSearch(`${combinedMeta} ${combinedPages}`);

      const tags = detectActTags(`${combinedMeta} ${combinedPages}`);

      if (categoryFilter !== "Todos" && !tags.includes(categoryFilter)) {
        continue;
      }

      if (includeTerms.length === 0 && excludeTerms.length === 0) {
        matched.push({ edition: item, matches: [], tags });
        continue;
      }

      const hasExcluded = excludeTerms.some((term) => fullCorpus.includes(term));
      if (hasExcluded) continue;

      const allIncluded = includeTerms.every((term) =>
        fullCorpus.includes(term)
      );
      if (!allIncluded) continue;

      const textMatches = findPdfTextMatches(item.pagesText, trimmed, 3);
      matched.push({ edition: item, matches: textMatches, tags });
    }

    return matched.sort(
      (a, b) =>
        new Date(b.edition.publishedAt).getTime() -
        new Date(a.edition.publishedAt).getTime()
    );
  }, [
    items,
    organizationFilter,
    categoryFilter,
    yearFilter,
    monthFilter,
    query,
  ]);

  const filteredItems = useMemo(
    () => results.map((r) => r.edition),
    [results]
  );

  return {
    query,
    setQuery,
    organizationFilter,
    setOrganizationFilter,
    categoryFilter,
    setCategoryFilter,
    yearFilter,
    setYearFilter,
    monthFilter,
    setMonthFilter,
    availableYears,
    organizations,
    results,
    filteredItems,
  };
}
