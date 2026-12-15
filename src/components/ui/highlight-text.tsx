"use client";

import { normalizeForSearch, parseSearchQuery } from "@/lib/pdf-processor";

interface HighlightTextProps {
  text: string;
  query: string;
}

/**
 * Destaca em marca-texto suave os termos buscados (insensível a acentos e maiúsculas).
 */
export function HighlightText({ text, query }: HighlightTextProps) {
  const { includeTerms } = parseSearchQuery(query);
  if (includeTerms.length === 0 || !text) {
    return <>{text}</>;
  }

  const normalizedText = normalizeForSearch(text);
  const ranges: [number, number][] = [];

  for (const term of includeTerms) {
    if (term.length < 2) continue;
    let startIdx = 0;
    while (startIdx < normalizedText.length) {
      const found = normalizedText.indexOf(term, startIdx);
      if (found === -1) break;
      ranges.push([found, found + term.length]);
      startIdx = found + term.length;
    }
  }

  if (ranges.length === 0) {
    return <>{text}</>;
  }

  // Ordenar e mesclar intervalos sobrepostos
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) {
      last[1] = Math.max(last[1], r[1]);
    } else {
      merged.push([...r]);
    }
  }

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  merged.forEach(([start, end], idx) => {
    if (start > cursor) {
      parts.push(text.slice(cursor, start));
    }
    parts.push(
      <mark
        key={`${start}-${idx}`}
        className="rounded bg-blue-100 px-0.5 font-semibold text-blue-950"
      >
        {text.slice(start, end)}
      </mark>
    );
    cursor = end;
  });

  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }

  return <>{parts}</>;
}
