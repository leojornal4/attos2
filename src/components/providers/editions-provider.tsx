"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { EditionItem } from "@/types/domain";
import { detectActTags, type PdfPageText } from "@/lib/pdf-processor";
import { DEMO_EDITIONS } from "@/services/demo-data.service";

export interface LocalEdition extends EditionItem {
  pdfUrl?: string;
  coverUrl?: string;
  fileName?: string;
  fileSizeLabel?: string;
  pagesText?: PdfPageText[];
}

export interface NewEditionInput {
  editionNumber: string;
  organizationName: string;
  title: string;
  summary: string;
  status: "draft" | "published";
  publishedAt: string;
  pageCount?: number;
  pdfUrl?: string;
  coverUrl?: string;
  fileName?: string;
  fileSizeLabel?: string;
  pagesText?: PdfPageText[];
  file?: File;
}

export interface UpdateEditionInput {
  editionNumber?: string;
  title?: string;
  summary?: string;
  publishedAt?: string;
  status?: "draft" | "published";
  file?: File;
  coverUrl?: string;
  pageCount?: number;
  pagesText?: PdfPageText[];
}

interface EditionsContextValue {
  editions: LocalEdition[];
  publishedEditions: LocalEdition[];
  dataSource: "supabase" | "demo";
  tablesReady: boolean;
  dbNotice: string | null;
  loading: boolean;
  addEdition: (input: NewEditionInput) => LocalEdition;
  addEditionsBatch: (inputs: NewEditionInput[]) => Promise<LocalEdition[]>;
  updateEdition: (id: string, patch: UpdateEditionInput) => Promise<void>;
  deleteEdition: (id: string) => Promise<void>;
  publishEdition: (id: string) => void;
  getEditionById: (id: string) => LocalEdition | undefined;
  refreshEditions: () => Promise<void>;
}

const STORAGE_KEY = "attos2_editions_v2";

const EditionsContext = createContext<EditionsContextValue | null>(null);

function buildLocalEdition(input: NewEditionInput, index = 0): LocalEdition {
  const id = `ed-${Date.now()}-${index}`;
  const year = new Date(input.publishedAt).getFullYear() || 2026;
  return {
    id,
    organizationName: input.organizationName,
    editionNumber: input.editionNumber,
    year,
    title: input.title,
    summary:
      input.summary.trim() ||
      "Edição oficial indexada para consulta e busca interna.",
    status: input.status,
    publishedAt: input.publishedAt,
    pageCount: input.pageCount ?? 1,
    documentsCount: input.pageCount ?? 1,
    viewsCount: 0,
    hashPreview: id.slice(-8),
    isDemo: true,
    pdfUrl: input.pdfUrl,
    coverUrl: input.coverUrl,
    fileName: input.fileName,
    fileSizeLabel: input.fileSizeLabel,
    pagesText: input.pagesText,
  };
}

const DEMO_IDS = new Set(DEMO_EDITIONS.map((d) => d.id));

function stripDemoIfRealExists(list: LocalEdition[]): LocalEdition[] {
  const realOnes = list.filter((item) => !DEMO_IDS.has(item.id));
  return realOnes.length > 0 ? realOnes : list;
}

export function EditionsProvider({ children }: { children: React.ReactNode }) {
  const [editions, setEditions] = useState<LocalEdition[]>(DEMO_EDITIONS);
  const [dataSource, setDataSource] = useState<"supabase" | "demo">("demo");
  const [tablesReady, setTablesReady] = useState(false);
  const [dbNotice, setDbNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshEditions = useCallback(async () => {
    // 1. Hidratação instantânea do cache da sessão (0ms de skeleton ao navegar/voltar!)
    let hadCachedLight = false;
    try {
      const cachedRaw = sessionStorage.getItem("attos2_editions_light_cache_v1");
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as { ts: number; editions: LocalEdition[] };
        if (
          Array.isArray(cached.editions) &&
          cached.editions.length > 0 &&
          Date.now() - cached.ts < 300_000
        ) {
          setDataSource("supabase");
          setTablesReady(true);
          setEditions(cached.editions);
          setLoading(false);
          hadCachedLight = true;
        }
      }
    } catch {
      // ignora
    }

    if (!hadCachedLight) {
      setLoading(true);
    }

    try {
      // 2. Fase rápida (light=1): busca apenas metadados e capas (~10KB, sem o texto gigante de todas as páginas)
      const lightRes = await fetch("/api/editions?light=1");
      if (lightRes.ok) {
        const lightData = (await lightRes.json()) as {
          source: "supabase" | "demo";
          tablesReady: boolean;
          reason?: string;
          editions: LocalEdition[];
        };

        if (lightData.source === "supabase" && lightData.tablesReady) {
          setDataSource("supabase");
          setTablesReady(true);
          setDbNotice(null);
          setEditions((prev) => {
            const textMap = new Map(
              prev
                .filter((e) => e.pagesText && e.pagesText.length > 0)
                .map((e) => [e.id, e.pagesText])
            );
            return lightData.editions.map((ed) => ({
              ...ed,
              pagesText:
                ed.pagesText && ed.pagesText.length > 0
                  ? ed.pagesText
                  : textMap.get(ed.id) ?? [],
            }));
          });
          setLoading(false);
          try {
            sessionStorage.setItem(
              "attos2_editions_light_cache_v1",
              JSON.stringify({ ts: Date.now(), editions: lightData.editions })
            );
          } catch {
            // ignora se cota excedida
          }

          // 3. Fase silenciosa em segundo plano: baixa o texto completo das páginas para a busca interna sem travar a tela!
          void fetch("/api/editions")
            .then((r) => (r.ok ? r.json() : null))
            .then(
              (
                fullData: {
                  source: "supabase" | "demo";
                  tablesReady: boolean;
                  editions: LocalEdition[];
                } | null
              ) => {
                if (fullData?.source === "supabase" && fullData.tablesReady) {
                  setEditions(fullData.editions);
                }
              }
            )
            .catch(() => {});
          return;
        }

        setDataSource("demo");
        setTablesReady(false);
        setDbNotice(lightData.reason ?? null);
      }
    } catch {
      setDataSource("demo");
      setTablesReady(false);
    } finally {
      setLoading(false);
    }

    // Fallback para localStorage se o Supabase ainda estiver sem tabelas
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as LocalEdition[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setEditions(stripDemoIfRealExists(parsed));
        }
      }
    } catch {
      // mantém DEMO_EDITIONS
    }
  }, []);

  useEffect(() => {
    void refreshEditions();
  }, [refreshEditions]);

  useEffect(() => {
    if (dataSource === "supabase" || loading) return;
    try {
      const serializable = editions.map(({ pdfUrl, ...rest }) =>
        pdfUrl?.startsWith("blob:") ? rest : { ...rest, pdfUrl }
      );
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      try {
        const compact = editions.map((item) => {
          const { pdfUrl, pagesText: _ignoredText, ...rest } = item;
          void _ignoredText;
          return pdfUrl?.startsWith("blob:") ? rest : { ...rest, pdfUrl };
        });
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
      } catch {
        // mantém em memória
      }
    }
  }, [editions, dataSource, loading]);

  const addEdition = useCallback((input: NewEditionInput): LocalEdition => {
    const newEdition = buildLocalEdition(input, 0);
    setEditions((prev) => stripDemoIfRealExists([newEdition, ...prev]));
    return newEdition;
  }, []);

  const addEditionsBatch = useCallback(
    async (inputs: NewEditionInput[]): Promise<LocalEdition[]> => {
      if (dataSource === "supabase" && tablesReady) {
        const savedList: LocalEdition[] = [];

        for (const input of inputs) {
          const year = new Date(input.publishedAt).getFullYear() || 2026;
          const hasPdf = Boolean(input.file && input.file.size > 0);
          const hasCoverDataUrl = Boolean(
            input.coverUrl?.startsWith("data:image/")
          );

          let storagePath: string | null =
            !hasPdf && input.pdfUrl?.startsWith("http") ? input.pdfUrl : null;
          let finalCoverUrl: string | null =
            input.coverUrl?.startsWith("http") ? input.coverUrl : null;

          // 1. Solicitar URLs assinadas (payload minúsculo — não bate no limite de 4,5 MB da Vercel)
          if (hasPdf || hasCoverDataUrl) {
            const signRes = await fetch("/api/editions/upload-url", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                organizationName: input.organizationName,
                year,
                editionNumber: input.editionNumber,
                hasPdf,
                hasCover: hasCoverDataUrl,
              }),
            });

            const signData = (await signRes.json()) as {
              pdfUploadUrl?: string;
              pdfPath?: string;
              coverUploadUrl?: string;
              coverPublicUrl?: string;
              error?: string;
            };

            if (!signRes.ok) {
              throw new Error(
                signData.error ?? "Erro ao preparar upload direto no Storage."
              );
            }

            // 2. Upload DIRETO do PDF (30 MB+) para o Supabase Storage
            if (hasPdf && input.file && signData.pdfUploadUrl && signData.pdfPath) {
              const pdfPut = await fetch(signData.pdfUploadUrl, {
                method: "PUT",
                headers: { "Content-Type": "application/pdf" },
                body: input.file,
              });
              if (!pdfPut.ok) {
                throw new Error(
                  `Falha ao enviar PDF para o Storage (${pdfPut.status}).`
                );
              }
              storagePath = signData.pdfPath;
            }

            // 3. Upload DIRETO da capa JPEG para o Supabase Storage
            if (
              hasCoverDataUrl &&
              input.coverUrl &&
              signData.coverUploadUrl &&
              signData.coverPublicUrl
            ) {
              const coverBlob = await (await fetch(input.coverUrl)).blob();
              const coverPut = await fetch(signData.coverUploadUrl, {
                method: "PUT",
                headers: { "Content-Type": "image/jpeg" },
                body: coverBlob,
              });
              if (coverPut.ok) {
                finalCoverUrl = signData.coverPublicUrl;
              }
            }
          }

          // 4. Salvar metadados e texto indexado via JSON leve no PostgreSQL
          const fullText = [
            input.title,
            input.summary,
            ...(input.pagesText?.map((p) => p.text) ?? []),
          ].join(" ");

          const res = await fetch("/api/editions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              editionNumber: input.editionNumber,
              organizationName: input.organizationName,
              title: input.title,
              summary: input.summary,
              status: input.status,
              publishedAt: input.publishedAt,
              pageCount: input.pageCount ?? 1,
              storagePath,
              coverUrl: finalCoverUrl,
              fileName: input.file?.name ?? input.fileName ?? null,
              fileSizeBytes: input.file?.size ?? null,
              pagesText: input.pagesText ?? [],
              actTags: detectActTags(fullText),
            }),
          });

          const payload = (await res.json()) as {
            edition?: LocalEdition;
            error?: string;
          };

          if (!res.ok || !payload.edition) {
            throw new Error(
              payload.error ?? "Erro ao salvar edição no Supabase."
            );
          }

          savedList.push(payload.edition);
        }

        setEditions((prev) => {
          const savedIds = new Set(savedList.map((e) => e.id));
          return [...savedList, ...prev.filter((e) => !savedIds.has(e.id))];
        });

        return savedList;
      }

      const created = inputs.map((input, idx) => buildLocalEdition(input, idx));
      setEditions((prev) => {
        const normalizeEdNum = (n: string) => n.replace(/\D/g, "");
        const incomingKeys = new Set(
          created.map(
            (e) =>
              `${normalizeEdNum(e.editionNumber)}|${e.year}|${(e.fileName ?? "").toLowerCase()}`
          )
        );
        const incomingFileNames = new Set(
          created
            .map((e) => e.fileName?.toLowerCase())
            .filter((n): n is string => Boolean(n))
        );

        const remaining = prev.filter((existing) => {
          const key = `${normalizeEdNum(existing.editionNumber)}|${existing.year}|${(existing.fileName ?? "").toLowerCase()}`;
          if (incomingKeys.has(key)) return false;
          if (
            existing.fileName &&
            incomingFileNames.has(existing.fileName.toLowerCase())
          ) {
            return false;
          }
          return true;
        });

        return stripDemoIfRealExists([...created, ...remaining]);
      });
      return created;
    },
    [dataSource, tablesReady]
  );

  const updateEdition = useCallback(
    async (id: string, patch: UpdateEditionInput) => {
      const current = editions.find((item) => item.id === id);
      let finalPdfUrl = patch.file ? URL.createObjectURL(patch.file) : undefined;
      let finalCoverUrl = patch.coverUrl;
      let storagePath: string | undefined;

      if (dataSource === "supabase" && tablesReady) {
        const hasNewPdf = Boolean(patch.file && patch.file.size > 0);
        const hasNewCover = Boolean(patch.coverUrl?.startsWith("data:image/"));

        if (hasNewPdf || hasNewCover) {
          const nextDate =
            patch.publishedAt ?? current?.publishedAt ?? new Date().toISOString();
          const year = Number(nextDate.slice(0, 4)) || 2026;

          const signRes = await fetch("/api/editions/upload-url", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              organizationName:
                current?.organizationName ?? "Prefeitura Municipal de Itaguaí",
              year,
              editionNumber:
                patch.editionNumber ?? current?.editionNumber ?? "ed",
              hasPdf: hasNewPdf,
              hasCover: hasNewCover,
            }),
          });

          const signData = (await signRes.json()) as {
            pdfUploadUrl?: string;
            pdfPath?: string;
            coverUploadUrl?: string;
            coverPublicUrl?: string;
            error?: string;
          };

          if (!signRes.ok) {
            throw new Error(
              signData.error ?? "Erro ao gerar URL de reenvio do PDF."
            );
          }

          if (hasNewPdf && patch.file && signData.pdfUploadUrl && signData.pdfPath) {
            const pdfPut = await fetch(signData.pdfUploadUrl, {
              method: "PUT",
              headers: { "Content-Type": "application/pdf" },
              body: patch.file,
            });
            if (!pdfPut.ok) {
              throw new Error(
                `Falha ao reenviar PDF para o Storage (${pdfPut.status}).`
              );
            }
            storagePath = signData.pdfPath;
          }

          if (
            hasNewCover &&
            patch.coverUrl &&
            signData.coverUploadUrl &&
            signData.coverPublicUrl
          ) {
            const coverBlob = await (await fetch(patch.coverUrl)).blob();
            const coverPut = await fetch(signData.coverUploadUrl, {
              method: "PUT",
              headers: { "Content-Type": "image/jpeg" },
              body: coverBlob,
            });
            if (coverPut.ok) {
              finalCoverUrl = signData.coverPublicUrl;
            }
          }
        }

        const fullText = [
          patch.title ?? current?.title ?? "",
          patch.summary ?? current?.summary ?? "",
          ...(patch.pagesText?.map((p) => p.text) ?? []),
        ].join(" ");

        const res = await fetch(`/api/editions/${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            editionNumber: patch.editionNumber,
            title: patch.title,
            summary: patch.summary,
            publishedAt: patch.publishedAt,
            status: patch.status,
            storagePath,
            coverUrl: finalCoverUrl,
            fileName: patch.file?.name,
            fileSizeBytes: patch.file?.size,
            pageCount: patch.pageCount,
            pagesText: patch.pagesText,
            actTags: patch.pagesText ? detectActTags(fullText) : undefined,
          }),
        });

        const payload = (await res.json()) as {
          error?: string;
          pdfUrl?: string;
        };
        if (!res.ok) {
          throw new Error(payload.error ?? "Erro ao atualizar edição.");
        }
        if (payload.pdfUrl) {
          finalPdfUrl = payload.pdfUrl;
        }
      }

      setEditions((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const nextPublishedAt = patch.publishedAt ?? item.publishedAt;
          const yearMatch = nextPublishedAt.match(/^(\d{4})/);
          return {
            ...item,
            editionNumber: patch.editionNumber ?? item.editionNumber,
            title: patch.title ?? item.title,
            summary: patch.summary ?? item.summary,
            publishedAt: nextPublishedAt,
            year: yearMatch ? Number(yearMatch[1]) : item.year,
            status: patch.status ?? item.status,
            pdfUrl: finalPdfUrl ?? item.pdfUrl,
            coverUrl: finalCoverUrl ?? item.coverUrl,
            fileName: patch.file?.name ?? item.fileName,
            pageCount: patch.pageCount ?? item.pageCount,
            pagesText: patch.pagesText ?? item.pagesText,
          };
        })
      );
    },
    [dataSource, tablesReady, editions]
  );

  const deleteEdition = useCallback(
    async (id: string) => {
      if (dataSource === "supabase" && tablesReady) {
        const res = await fetch(`/api/editions/${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        if (!res.ok) {
          const payload = (await res.json()) as { error?: string };
          throw new Error(payload.error ?? "Erro ao excluir edição.");
        }
      }

      setEditions((prev) => prev.filter((item) => item.id !== id));
    },
    [dataSource, tablesReady]
  );

  const publishEdition = useCallback(
    (id: string) => {
      setEditions((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status: "published",
              }
            : item
        )
      );

      if (dataSource === "supabase" && tablesReady) {
        void fetch(`/api/editions/${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "published" }),
        });
      }
    },
    [dataSource, tablesReady]
  );

  const getEditionById = useCallback(
    (id: string) => editions.find((item) => item.id === id),
    [editions]
  );

  const publishedEditions = useMemo(
    () => editions.filter((item) => item.status === "published"),
    [editions]
  );

  const value = useMemo(
    () => ({
      editions,
      publishedEditions,
      dataSource,
      tablesReady,
      dbNotice,
      loading,
      addEdition,
      addEditionsBatch,
      updateEdition,
      deleteEdition,
      publishEdition,
      getEditionById,
      refreshEditions,
    }),
    [
      editions,
      publishedEditions,
      dataSource,
      tablesReady,
      dbNotice,
      loading,
      addEdition,
      addEditionsBatch,
      updateEdition,
      deleteEdition,
      publishEdition,
      getEditionById,
      refreshEditions,
    ]
  );

  return (
    <EditionsContext.Provider value={value}>
      {children}
    </EditionsContext.Provider>
  );
}

export function useEditions() {
  const ctx = useContext(EditionsContext);
  if (!ctx) {
    throw new Error("useEditions deve ser usado dentro de EditionsProvider.");
  }
  return ctx;
}
