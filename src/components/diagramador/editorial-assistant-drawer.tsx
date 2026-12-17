"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  LocateFixed,
  Replace,
  Search,
  Sparkles,
  SpellCheck2,
  Wand2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ProofreadCategory, ProofreadIssue } from "@/lib/pt-br-proofreader";

export type AssistantTab = "revisor" | "buscar";

interface EditorialAssistantDrawerProps {
  open: boolean;
  activeTab: AssistantTab;
  onChangeTab: (tab: AssistantTab) => void;
  onClose: () => void;
  issues: ProofreadIssue[];
  ignoredIssueIds: Set<string>;
  spellCheckEnabled: boolean;
  onToggleSpellCheck: () => void;
  resolvePageNumber?: (blockId: string, textHint?: string) => number | null;
  onLocateBlock: (blockId: string, textHint?: string) => void;
  onFixIssue: (issue: ProofreadIssue) => void;
  onFixAllIssues: (fixable: ProofreadIssue[]) => void;
  onIgnoreIssue: (issueId: string) => void;
  onDeleteEmptyBlock: (blockId: string) => void;
  // Find & Replace
  findQuery: string;
  replaceValue: string;
  matchCase: boolean;
  onChangeFindQuery: (v: string) => void;
  onChangeReplaceValue: (v: string) => void;
  onToggleMatchCase: () => void;
  searchMatches: Array<{ blockId: string; blockIndex: number; count: number; snippet: string }>;
  onReplaceInBlock: (blockId: string) => void;
  onReplaceAll: () => void;
}

const CATEGORY_META: Record<
  ProofreadCategory,
  { label: string; pill: string; dot: string }
> = {
  ortografia: {
    label: "Ortografia",
    pill: "bg-rose-50 text-rose-700 border-rose-200",
    dot: "bg-rose-500",
  },
  repeticao: {
    label: "Repetição",
    pill: "bg-amber-50 text-amber-800 border-amber-200",
    dot: "bg-amber-500",
  },
  pontuacao: {
    label: "Pontuação",
    pill: "bg-blue-50 text-blue-700 border-blue-200",
    dot: "bg-blue-500",
  },
  editorial: {
    label: "Editorial",
    pill: "bg-zinc-100 text-zinc-700 border-zinc-200",
    dot: "bg-zinc-500",
  },
};

export function EditorialAssistantDrawer({
  open,
  activeTab,
  onChangeTab,
  onClose,
  issues,
  ignoredIssueIds,
  spellCheckEnabled,
  onToggleSpellCheck,
  resolvePageNumber,
  onLocateBlock,
  onFixIssue,
  onFixAllIssues,
  onIgnoreIssue,
  onDeleteEmptyBlock,
  findQuery,
  replaceValue,
  matchCase,
  onChangeFindQuery,
  onChangeReplaceValue,
  onToggleMatchCase,
  searchMatches,
  onReplaceInBlock,
  onReplaceAll,
}: EditorialAssistantDrawerProps) {
  const [categoryFilter, setCategoryFilter] = useState<ProofreadCategory | "all">("all");

  const activeIssues = useMemo(
    () => issues.filter((i) => !ignoredIssueIds.has(i.id)),
    [issues, ignoredIssueIds]
  );

  const filteredIssues = useMemo(
    () =>
      categoryFilter === "all"
        ? activeIssues
        : activeIssues.filter((i) => i.category === categoryFilter),
    [activeIssues, categoryFilter]
  );

  const fixableIssues = useMemo(
    () => filteredIssues.filter((i) => i.canAutoFix && i.suggestion !== undefined),
    [filteredIssues]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<ProofreadCategory, number> = {
      ortografia: 0,
      repeticao: 0,
      pontuacao: 0,
      editorial: 0,
    };
    for (const issue of activeIssues) {
      counts[issue.category]++;
    }
    return counts;
  }, [activeIssues]);

  const totalSearchHits = useMemo(
    () => searchMatches.reduce((acc, m) => acc + m.count, 0),
    [searchMatches]
  );

  if (!open) return null;

  return (
    <aside
      aria-label="Assistente Editorial PT-BR"
      className="animate-scale-in fixed bottom-5 right-5 top-20 z-40 flex w-[360px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-zinc-200/90 bg-white/95 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.22)] backdrop-blur-xl print:hidden"
    >
      {/* Cabeçalho com Abas Revisor PT-BR / Localizar */}
      <div className="border-b border-zinc-100 bg-gradient-to-b from-zinc-50/90 to-white px-4 pb-3 pt-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              {activeTab === "revisor" ? (
                <SpellCheck2 className="h-4 w-4" />
              ) : (
                <Search className="h-4 w-4" />
              )}
            </div>
            <div>
              <h3 className="text-xs font-bold tracking-tight text-zinc-900">
                Assistente Editorial
              </h3>
              <p className="text-[10px] text-zinc-500">
                100% local e privado · Padrão PT-BR
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
            title="Fechar painel (Esc)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segment control */}
        <div className="mt-3 grid grid-cols-2 rounded-xl bg-zinc-100/90 p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => onChangeTab("revisor")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition",
              activeTab === "revisor"
                ? "bg-white text-zinc-900 shadow-xs"
                : "text-zinc-500 hover:text-zinc-800"
            )}
          >
            <SpellCheck2 className="h-3.5 w-3.5 text-blue-600" />
            Revisor PT-BR
            <span
              className={cn(
                "rounded-full px-1.5 py-0.2 text-[10px] font-bold",
                activeIssues.length === 0
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-rose-100 text-rose-700"
              )}
            >
              {activeIssues.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTab("buscar")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition",
              activeTab === "buscar"
                ? "bg-white text-zinc-900 shadow-xs"
                : "text-zinc-500 hover:text-zinc-800"
            )}
          >
            <Replace className="h-3.5 w-3.5 text-blue-600" />
            Localizar &amp; Trocar
          </button>
        </div>
      </div>

      {activeTab === "revisor" ? (
        <>
          {/* Toggle do sublinhado vermelho nativo PT-BR + Corrigir tudo */}
          <div className="space-y-2.5 border-b border-zinc-100 bg-zinc-50/60 px-4 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-zinc-800">
                  Grifar erros na folha (PT-BR)
                </div>
                <div className="text-[10px] text-zinc-500">
                  Sublinhado vermelho nativo · Botão direito corrige
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleSpellCheck}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition",
                  spellCheckEnabled
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100"
                )}
              >
                {spellCheckEnabled ? (
                  <>
                    <Eye className="h-3 w-3" />
                    Ativo
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3 w-3" />
                    Oculto
                  </>
                )}
              </button>
            </div>

            {/* Filtros por categoria */}
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10px] font-semibold transition",
                  categoryFilter === "all"
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100"
                )}
              >
                Todos ({activeIssues.length})
              </button>
              {(["ortografia", "repeticao", "pontuacao", "editorial"] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition",
                      categoryFilter === cat
                        ? CATEGORY_META[cat].pill
                        : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100"
                    )}
                  >
                    <span className={cn("h-1.5 w-1.5 rounded-full", CATEGORY_META[cat].dot)} />
                    {CATEGORY_META[cat].label} ({categoryCounts[cat]})
                  </button>
                )
              )}
            </div>

            {fixableIssues.length > 0 && (
              <button
                type="button"
                onClick={() => onFixAllIssues(fixableIssues)}
                className="tactile-press flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white shadow-xs transition hover:bg-blue-700"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Corrigir {fixableIssues.length}{" "}
                {fixableIssues.length === 1 ? "item automaticamente" : "itens automaticamente"}
              </button>
            )}
          </div>

          {/* Lista de ocorrências */}
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {filteredIssues.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 py-10 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <p className="text-xs font-bold text-zinc-900">
                  Edição limpinha!
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
                  Nenhum erro automático encontrado nesta categoria. O corretor nativo PT-BR continua sublinhando qualquer palavra desconhecida diretamente na folha.
                </p>
              </div>
            ) : (
              filteredIssues.map((issue) => {
                const meta = CATEGORY_META[issue.category];
                const pageNum = resolvePageNumber?.(issue.blockId, issue.wrongText) ?? null;
                return (
                  <div
                    key={issue.id}
                    className="group rounded-xl border border-zinc-200/80 bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition hover:border-blue-300/80 hover:shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide",
                          meta.pill
                        )}
                      >
                        <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
                        {meta.label}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {pageNum !== null && (
                          <button
                            type="button"
                            onClick={() => onLocateBlock(issue.blockId, issue.wrongText)}
                            className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 transition hover:bg-blue-100"
                            title={`Ir para a Página ${pageNum}`}
                          >
                            Pág. {pageNum}
                          </button>
                        )}
                        <span className="text-[10px] font-medium text-zinc-400">
                          Bloco #{issue.blockIndex + 1}
                        </span>
                      </div>
                    </div>

                    <div className="mt-1.5 text-[11.5px] font-semibold text-zinc-900">
                      {issue.title}
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-zinc-500">
                      {issue.message}
                    </p>

                    <button
                      type="button"
                      onClick={() => onLocateBlock(issue.blockId, issue.wrongText)}
                      className="mt-1.5 block w-full cursor-pointer rounded-lg bg-zinc-50 px-2 py-1 text-left font-mono text-[10px] text-zinc-600 transition hover:bg-blue-50/70 hover:text-blue-900"
                      title="Clique para ir direto e selecionar este trecho na folha"
                    >
                      {issue.excerpt}
                    </button>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {issue.canAutoFix && issue.suggestion !== undefined && (
                        <button
                          type="button"
                          onClick={() => onFixIssue(issue)}
                          className="tactile-press inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2 py-1 text-[10.5px] font-semibold text-white transition hover:bg-blue-700"
                        >
                          <Check className="h-3 w-3" />
                          Trocar por &ldquo;{issue.suggestion}&rdquo;
                        </button>
                      )}
                      {issue.category === "editorial" && issue.title === "Bloco vazio" && (
                        <button
                          type="button"
                          onClick={() => onDeleteEmptyBlock(issue.blockId)}
                          className="tactile-press inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2 py-1 text-[10.5px] font-semibold text-white transition hover:bg-rose-700"
                        >
                          Remover bloco
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onLocateBlock(issue.blockId, issue.wrongText)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[10.5px] font-medium text-zinc-700 transition hover:bg-zinc-50"
                      >
                        <LocateFixed className="h-3 w-3 text-blue-600" />
                        Ir ao texto
                      </button>
                      <button
                        type="button"
                        onClick={() => onIgnoreIssue(issue.id)}
                        className="ml-auto rounded-lg px-1.5 py-1 text-[10px] font-medium text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
                      >
                        Ignorar
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : (
        /* ABA: LOCALIZAR & SUBSTITUIR */
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="space-y-2.5 border-b border-zinc-100 bg-zinc-50/60 p-3.5">
            <div className="space-y-1">
              <label className="text-[10.5px] font-semibold text-zinc-600">
                Localizar no jornal
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
                <input
                  type="text"
                  value={findQuery}
                  onChange={(e) => onChangeFindQuery(e.target.value)}
                  placeholder="Ex.: Decreto, 2026, nome, matrícula..."
                  autoFocus
                  className="w-full rounded-xl border border-zinc-200 bg-white py-1.5 pl-8 pr-3 text-xs text-zinc-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10.5px] font-semibold text-zinc-600">
                Substituir por
              </label>
              <input
                type="text"
                value={replaceValue}
                onChange={(e) => onChangeReplaceValue(e.target.value)}
                placeholder="Novo texto..."
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-600">
                <input
                  type="checkbox"
                  checked={matchCase}
                  onChange={onToggleMatchCase}
                  className="h-3.5 w-3.5 rounded border-zinc-300 text-blue-600"
                />
                Diferenciar maiúsculas
              </label>
              <span className="text-[10.5px] font-semibold text-zinc-500">
                {findQuery.trim()
                  ? `${totalSearchHits} ${totalSearchHits === 1 ? "ocorrência" : "ocorrências"}`
                  : "Digite para buscar"}
              </span>
            </div>

            <button
              type="button"
              disabled={!findQuery.trim() || totalSearchHits === 0}
              onClick={onReplaceAll}
              className="tactile-press flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Substituir tudo ({totalSearchHits})
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {!findQuery.trim() ? (
              <div className="flex h-full flex-col items-center justify-center px-4 py-10 text-center text-[11px] text-zinc-400">
                <Search className="mb-2 h-6 w-6 text-zinc-300" />
                Busque termos, nomes, datas ou números de processos em todos os blocos da edição.
              </div>
            ) : searchMatches.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 py-10 text-center text-[11px] text-zinc-500">
                <AlertTriangle className="mb-2 h-6 w-6 text-amber-400" />
                Nenhuma ocorrência encontrada para &ldquo;{findQuery}&rdquo;.
              </div>
            ) : (
              searchMatches.map((m) => {
                const pageNum = resolvePageNumber?.(m.blockId, findQuery.trim()) ?? null;
                return (
                <div
                  key={m.blockId}
                  className="rounded-xl border border-zinc-200/80 bg-white p-2.5 transition hover:border-blue-300/80"
                >
                  <div className="flex items-center justify-between text-[10.5px]">
                    <div className="flex items-center gap-1.5">
                      {pageNum !== null && (
                        <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                          Pág. {pageNum}
                        </span>
                      )}
                      <span className="font-semibold text-zinc-800">
                        Bloco #{m.blockIndex + 1}
                      </span>
                    </div>
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                      {m.count}×
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onLocateBlock(m.blockId, findQuery.trim())}
                    className="mt-1 line-clamp-2 block w-full cursor-pointer rounded-lg bg-zinc-50 px-2 py-1 text-left font-mono text-[10px] text-zinc-600 transition hover:bg-blue-50/70 hover:text-blue-900"
                    title="Clique para ir direto e selecionar o texto"
                  >
                    {m.snippet}
                  </button>
                  <div className="mt-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onLocateBlock(m.blockId, findQuery.trim())}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[10.5px] font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      <LocateFixed className="h-3 w-3 text-blue-600" />
                      Ir ao texto
                    </button>
                    <button
                      type="button"
                      onClick={() => onReplaceInBlock(m.blockId)}
                      className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2 py-1 text-[10.5px] font-semibold text-white hover:bg-zinc-800"
                    >
                      Substituir neste bloco
                    </button>
                  </div>
                </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
