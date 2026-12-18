"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cloud,
  ExternalLink,
  FileText,
  Folder,
  FolderOpen,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DRIVE_FOLDER_MIME,
  collectPdfsInFolderRecursive,
  detectEditionNumber,
  downloadDrivePdfAsFile,
  extractDriveFolderId,
  formatDriveFileSize,
  getDriveEmbedPreviewUrl,
  getDrivePermanentThumbnailUrl,
  listDriveFolderItems,
  listMyDriveRootItems,
  listSharedWithMeItems,
  requestGoogleDriveReadOnlyToken,
  type DriveItem,
} from "@/lib/google-drive";
import { processPdfFile } from "@/lib/pdf-processor";
import {
  useEditions,
  type NewEditionInput,
} from "@/components/providers/editions-provider";
import { DEMO_ORGANIZATIONS } from "@/services/demo-data.service";
import { cn, formatDate } from "@/lib/utils";

const DEFAULT_FOLDER_URL =
  "https://drive.google.com/drive/folders/1JOykEN5OlYgbSRPqwOXyVUqeda3Bu6FG?usp=sharing";
const CLIENT_ID_STORAGE_KEY = "attos2_google_client_id";

type DriveSourceTab = "folder" | "shared" | "mydrive";

const SIMULATED_FILES: DriveItem[] = [
  {
    id: "sim-1",
    name: "DO_2026_Edicao_1550_Extra.pdf",
    mimeType: "application/pdf",
    size: "2516582",
    modifiedTime: "2026-12-10T12:00:00Z",
  },
  {
    id: "sim-2",
    name: "DO_2026_Edicao_1549.pdf",
    mimeType: "application/pdf",
    size: "1153433",
    modifiedTime: "2026-12-09T12:00:00Z",
  },
];

interface BreadcrumbEntry {
  id: string;
  name: string;
}

export function GDriveImportPreview() {
  const { editions, addEditionsBatch } = useEditions();

  const envClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
  const [clientId, setClientId] = useState(envClientId);

  const [folderInput, setFolderInput] = useState(DEFAULT_FOLDER_URL);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [activeTab, setActiveTab] = useState<DriveSourceTab>("folder");

  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbEntry[]>([]);
  const [items, setItems] = useState<DriveItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const cancelSyncRef = useRef<boolean>(false);
  const [importProgressState, setImportProgressState] = useState<{
    title: string;
    detail: string;
    percent: number;
    etaLabel: string;
  } | null>(null);
  const [importedIds, setImportedIds] = useState<string[]>([]);
  const [pendingConflictFiles, setPendingConflictFiles] = useState<{
    all: DriveItem[];
    alreadySynced: DriveItem[];
    onlyNew: DriveItem[];
  } | null>(null);
  const [organizationName, setOrganizationName] = useState(
    "Prefeitura Municipal de Itaguaí"
  );
  const [savePdfInSupabase, setSavePdfInSupabase] = useState(false);
  const [fastMode, setFastMode] = useState(false);

  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Detecta automaticamente quais arquivos do Drive já estão sincronizados no portal/banco
  const syncedFileIdSet = useMemo(() => {
    const existingNames = new Set(
      editions
        .map((e) => e.fileName?.trim().toLowerCase())
        .filter((n): n is string => Boolean(n))
    );
    const existingNumbers = new Set(
      editions
        .map((e) => e.editionNumber.replace(/\D/g, ""))
        .filter((n) => n.length >= 3)
    );
    const existingDriveUrls = editions
      .map((e) => e.pdfUrl ?? "")
      .filter((u) => u.includes("drive.google.com"));

    const synced = new Set<string>(importedIds);
    for (const item of items) {
      if (item.mimeType === DRIVE_FOLDER_MIME) continue;
      if (existingNames.has(item.name.trim().toLowerCase())) {
        synced.add(item.id);
        continue;
      }
      if (existingDriveUrls.some((u) => u.includes(item.id))) {
        synced.add(item.id);
        continue;
      }
      const detectedNum = detectEditionNumber(item.name).replace(/\D/g, "");
      if (detectedNum.length >= 3 && existingNumbers.has(detectedNum)) {
        synced.add(item.id);
      }
    }
    return synced;
  }, [editions, items, importedIds]);

  useEffect(() => {
    if (!envClientId) {
      const saved = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY);
      if (saved) setClientId(saved);
    }
  }, [envClientId]);

  async function loadFolder(
    token: string,
    folderId: string,
    trail?: BreadcrumbEntry[]
  ) {
    setLoading(true);
    setError(null);
    try {
      const list = await listDriveFolderItems(token, folderId);
      setItems(list);
      setSelectedIds([]);
      if (trail) setBreadcrumbs(trail);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível ler a pasta do Google Drive."
      );
    } finally {
      setLoading(false);
    }
  }

  async function switchDriveSource(tab: DriveSourceTab, tokenOverride?: string) {
    const token = tokenOverride ?? accessToken;
    if (!token) return;

    setActiveTab(tab);
    setLoading(true);
    setError(null);
    setSelectedIds([]);

    try {
      if (tab === "shared") {
        const list = await listSharedWithMeItems(token);
        setItems(list);
        setBreadcrumbs([{ id: "shared", name: "Compartilhados comigo" }]);
      } else if (tab === "mydrive") {
        const list = await listMyDriveRootItems(token);
        setItems(list);
        setBreadcrumbs([{ id: "root", name: "Meu Drive" }]);
      } else {
        const folderId = extractDriveFolderId(folderInput);
        if (!folderId) {
          setItems([]);
          setBreadcrumbs([]);
          setError("Informe o link ou ID da pasta do Google Drive.");
          return;
        }
        const list = await listDriveFolderItems(token, folderId);
        setItems(list);
        setBreadcrumbs([{ id: folderId, name: "Pasta dos Jornais" }]);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao listar Google Drive."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError(null);
    const activeClientId = clientId.trim();

    if (!activeClientId) {
      setError("Client ID do Google OAuth não configurado.");
      return;
    }

    if (!envClientId) {
      window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, activeClientId);
    }

    setLoading(true);
    try {
      const token = await requestGoogleDriveReadOnlyToken(activeClientId);
      setAccessToken(token);
      setIsDemoMode(false);
      await switchDriveSource("folder", token);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível autenticar no Google Drive."
      );
      setLoading(false);
    }
  }

  function handleOpenDemo() {
    setError(null);
    setAccessToken(null);
    setIsDemoMode(true);
    setBreadcrumbs([{ id: "demo-root", name: "Jornais Oficiais (Simulação)" }]);
    setItems(SIMULATED_FILES);
    setSelectedIds(["sim-1"]);
  }

  function handleDisconnect() {
    setAccessToken(null);
    setIsDemoMode(false);
    setItems([]);
    setBreadcrumbs([]);
    setSelectedIds([]);
    setError(null);
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function isDriveFileSynced(file: DriveItem): boolean {
    if (importedIds.includes(file.id)) return true;
    const lowerName = file.name.trim().toLowerCase();
    const detectedNum = detectEditionNumber(file.name).replace(/\D/g, "");

    return editions.some((e) => {
      if (e.fileName?.trim().toLowerCase() === lowerName) return true;
      if (e.pdfUrl?.includes("drive.google.com") && e.pdfUrl.includes(file.id)) {
        return true;
      }
      if (
        detectedNum.length >= 3 &&
        e.editionNumber.replace(/\D/g, "") === detectedNum
      ) {
        return true;
      }
      return false;
    });
  }

  async function handleRequestImport() {
    if (selectedIds.length === 0) return;

    const selectedItems = items.filter((item) => selectedIds.includes(item.id));
    const directPdfs = selectedItems.filter(
      (item) => item.mimeType !== DRIVE_FOLDER_MIME
    );
    const selectedFolders = selectedItems.filter(
      (item) => item.mimeType === DRIVE_FOLDER_MIME
    );

    let filesToImport: DriveItem[] = [...directPdfs];

    // Se houver pastas selecionadas, coleta todos os PDFs dentro delas (recursivo, somente leitura)
    if (selectedFolders.length > 0) {
      if (!accessToken || isDemoMode) {
        setError("Conecte sua conta do Google Drive para sincronizar pastas.");
        return;
      }

      setImporting(true);
      setError(null);
      try {
        for (let i = 0; i < selectedFolders.length; i++) {
          const folder = selectedFolders[i];
          const pct = Math.max(8, Math.round(((i + 0.5) / selectedFolders.length) * 100));
          setImportProgress(
            `Lendo pasta ${i + 1} de ${selectedFolders.length}: ${folder.name}...`
          );
          setImportProgressState({
            title: `Lendo pastas do Google Drive (${i + 1} de ${selectedFolders.length})`,
            detail: folder.name,
            percent: pct,
            etaLabel: "Mapeando PDFs...",
          });
          const nestedPdfs = await collectPdfsInFolderRecursive(
            accessToken,
            folder.id
          );
          filesToImport.push(...nestedPdfs);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Erro ao ler PDFs das pastas selecionadas."
        );
        setImporting(false);
        setImportProgress(null);
        setImportProgressState(null);
        return;
      } finally {
        setImporting(false);
        setImportProgress(null);
        setImportProgressState(null);
      }
    }

    // Remove eventuais duplicatas por file.id
    const uniqueMap = new Map<string, DriveItem>();
    for (const f of filesToImport) {
      uniqueMap.set(f.id, f);
    }
    filesToImport = Array.from(uniqueMap.values());

    if (filesToImport.length === 0) {
      setError("Nenhum arquivo PDF encontrado nas pastas selecionadas.");
      return;
    }

    const alreadySynced = filesToImport.filter((f) => isDriveFileSynced(f));
    const onlyNew = filesToImport.filter((f) => !isDriveFileSynced(f));

    if (alreadySynced.length > 0) {
      setPendingConflictFiles({
        all: filesToImport,
        alreadySynced,
        onlyNew,
      });
      return;
    }

    void runImportBatch(filesToImport);
  }

  async function runImportBatch(filesToImport: DriveItem[]) {
    if (filesToImport.length === 0) {
      setSelectedIds([]);
      return;
    }
    setImporting(true);
    setError(null);

    try {
      cancelSyncRef.current = false;
      let completed = 0;
      let failedCount = 0;
      const total = filesToImport.length;
      const startedAt = Date.now();
      const CONCURRENCY = fastMode ? 6 : 2;

      const formatEta = (done: number, all: number) => {
        if (done <= 0 || done >= all) return done >= all ? "Concluído!" : "Calculando tempo...";
        const elapsedMs = Date.now() - startedAt;
        const remainingSec = Math.max(1, Math.round(((elapsedMs / done) * (all - done)) / 1000));
        if (remainingSec < 60) return `~${remainingSec}s restantes`;
        const m = Math.floor(remainingSec / 60);
        const s = remainingSec % 60;
        return `~${m}m ${s}s restantes`;
      };

      const updateStepDetail = (detail: string) => {
        setImportProgressState((prev) =>
          prev ? { ...prev, detail } : prev
        );
      };

      setImportProgress(`Iniciando sincronização de ${total} arquivo(s)...`);
      setImportProgressState({
        title: `Sincronizando 0 de ${total} edição(ões)`,
        detail: `Baixando ${filesToImport[0]?.name ?? "arquivos"} do Google Drive...`,
        percent: 4,
        etaLabel: "Calculando tempo...",
      });

      async function processSingleFile(file: DriveItem) {
        if (cancelSyncRef.current) return;
        // URL permanente de miniatura do Drive (não expira como o thumbnailLink temporário)
        const permanentDriveCover = !isDemoMode
          ? getDrivePermanentThumbnailUrl(file.id)
          : undefined;

        const cleanTitle = file.name
          .replace(/\.pdf$/i, "")
          .replace(/[_-]+/g, " ");

        let entry: NewEditionInput;

        if (accessToken && !isDemoMode && !fastMode) {
          updateStepDetail(`Baixando ${file.name} do Google Drive...`);
          const pdfFile = await downloadDrivePdfAsFile(
            accessToken,
            file.id,
            file.name
          );
          if (cancelSyncRef.current) return;
          updateStepDetail(`Extraindo texto das páginas de ${file.name}...`);
          const processed = await processPdfFile(pdfFile, {
            skipCoverRender: Boolean(permanentDriveCover),
          });
          if (cancelSyncRef.current) return;

          const detectedOrg =
            processed.metadata.organizationName ?? organizationName;
          const detectedNumber =
            processed.metadata.editionNumber ?? detectEditionNumber(file.name);
          const detectedTitle =
            processed.metadata.title ??
            (detectedNumber !== "S/N"
              ? `Edição nº ${detectedNumber}`
              : cleanTitle);
          const detectedDate = processed.metadata.publishedDate
            ? `${processed.metadata.publishedDate}T12:00:00-03:00`
            : file.modifiedTime ?? new Date().toISOString();

          entry = {
            editionNumber: detectedNumber,
            organizationName: detectedOrg,
            title: detectedTitle,
            summary: processed.pagesText[0]?.text
              ? `${processed.pagesText[0].text.slice(0, 140)}…`
              : "Importado do Google Drive (somente leitura).",
            status: "published",
            publishedAt: detectedDate,
            pageCount: processed.pageCount,
            pdfUrl: savePdfInSupabase
              ? URL.createObjectURL(pdfFile)
              : getDriveEmbedPreviewUrl(file.id),
            coverUrl: permanentDriveCover ?? processed.coverDataUrl,
            fileName: file.name,
            fileSizeLabel: formatDriveFileSize(file.size),
            pagesText: processed.pagesText,
            file: savePdfInSupabase ? pdfFile : undefined,
          };
        } else {
          // Modo Rápido (instantâneo: usa capa permanente + link direto do Drive)
          const detectedNumber = detectEditionNumber(file.name);
          entry = {
            editionNumber: detectedNumber,
            organizationName,
            title:
              detectedNumber !== "S/N"
                ? `Edição nº ${detectedNumber}`
                : cleanTitle,
            summary: "Importado em modo rápido direto do Google Drive.",
            status: "published",
            publishedAt: file.modifiedTime ?? new Date().toISOString(),
            pdfUrl: !isDemoMode ? getDriveEmbedPreviewUrl(file.id) : undefined,
            coverUrl: permanentDriveCover,
            fileName: file.name,
            fileSizeLabel: formatDriveFileSize(file.size),
          };
        }

        // Salva imediatamente cada edição concluída para atualizar o status em tempo real
        updateStepDetail(`Salvando ${file.name} no portal...`);
        await addEditionsBatch([entry]);
        completed += 1;
        setImportedIds((prev) =>
          prev.includes(file.id) ? prev : [...prev, file.id]
        );
        setSelectedIds((prev) => prev.filter((id) => id !== file.id));
        setImportProgress(
          `Concluído ${completed} de ${total}: ${file.name}`
        );
        setImportProgressState({
          title: `Sincronizando ${completed} de ${total} edição(ões)${
            failedCount > 0 ? ` (${failedCount} erro(s))` : ""
          }`,
          detail: `Concluído: ${file.name}`,
          percent: Math.round(((completed + failedCount) / total) * 100),
          etaLabel: formatEta(completed + failedCount, total),
        });
      }

      // Pool paralelo (2 simultâneos no modo completo para não travar o navegador, 6 no modo rápido)
      const queue = [...filesToImport];
      let lastFileError: string | null = null;
      const workers = Array.from(
        { length: Math.min(CONCURRENCY, queue.length) },
        async () => {
          while (queue.length > 0 && !cancelSyncRef.current) {
            const next = queue.shift();
            if (next) {
              try {
                await processSingleFile(next);
              } catch (fileErr) {
                failedCount += 1;
                lastFileError =
                  fileErr instanceof Error
                    ? `${next.name}: ${fileErr.message}`
                    : `Falha ao processar ${next.name}`;
                setImportProgressState({
                  title: `Sincronizando ${completed} de ${total} edição(ões) (${failedCount} erro(s))`,
                  detail: lastFileError,
                  percent: Math.round(((completed + failedCount) / total) * 100),
                  etaLabel: formatEta(completed + failedCount, total),
                });
              }
            }
          }
        }
      );

      await Promise.all(workers);
      if (lastFileError && failedCount > 0) {
        setError(
          `${completed} sincronizada(s), ${failedCount} falhou(aram). Último erro: ${lastFileError}`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao importar arquivos selecionados."
      );
    } finally {
      setImporting(false);
      setImportProgress(null);
      setImportProgressState(null);
    }
  }

  const isConnected = Boolean(accessToken) || isDemoMode;

  if (!isConnected) {
    return (
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-border/70 pb-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-foreground">
              Conectar Google Drive neste navegador
            </h3>
            <p className="text-xs text-muted-foreground">
              Escolha a conta Google no login abaixo. O acesso usa escopo{" "}
              <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[11px]">
                drive.readonly
              </code>{" "}
              — nenhum arquivo pode ser alterado ou apagado.
            </p>
          </div>
          <Badge variant="success" className="shrink-0">
            <ShieldCheck className="h-3 w-3" />
            Somente leitura
          </Badge>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">
            Link ou ID da pasta dos jornais
          </label>
          <Input
            value={folderInput}
            onChange={(e) => setFolderInput(e.target.value)}
            placeholder="https://drive.google.com/drive/folders/..."
          />
        </div>

        {!envClientId && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Google OAuth Client ID (Web)
            </label>
            <Input
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="xxxxxxxxxxxx.apps.googleusercontent.com"
            />
          </div>
        )}

        {error && (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <Button onClick={() => void handleGoogleLogin()} disabled={loading}>
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            Entrar com Google Drive
          </Button>
          <Button variant="outline" onClick={handleOpenDemo} disabled={loading}>
            <Cloud className="h-4 w-4" />
            Testar em modo simulado
          </Button>
        </div>
      </div>
    );
  }

  const currentFolder = breadcrumbs[breadcrumbs.length - 1];

  return (
    <div className="space-y-4">
      {/* Abas de navegação do Google Drive */}
      {!isDemoMode && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-border bg-zinc-50 p-0.5 text-xs">
            {(
              [
                { id: "folder", label: "Pasta dos Jornais" },
                { id: "shared", label: "Compartilhados comigo" },
                { id: "mydrive", label: "Meu Drive" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => void switchDriveSource(tab.id)}
                className={cn(
                  "rounded-md px-3 py-1.5 font-medium transition-colors",
                  activeTab === tab.id
                    ? "bg-white text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <Button variant="ghost" size="sm" onClick={handleDisconnect}>
            <LogOut className="h-3.5 w-3.5" />
            Trocar conta
          </Button>
        </div>
      )}

      {/* Barra de caminho (breadcrumbs) */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-border/80 bg-zinc-50/70 px-4 py-2.5 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <FolderOpen className="mr-1 h-4 w-4 text-primary" />
          {breadcrumbs.map((crumb, index) => (
            <span key={crumb.id} className="inline-flex items-center gap-1">
              {index > 0 && (
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
              )}
              <button
                type="button"
                disabled={isDemoMode || index === breadcrumbs.length - 1}
                onClick={() => {
                  if (!accessToken) return;
                  if (crumb.id === "shared") {
                    void switchDriveSource("shared");
                    return;
                  }
                  if (crumb.id === "root") {
                    void switchDriveSource("mydrive");
                    return;
                  }
                  const nextTrail = breadcrumbs.slice(0, index + 1);
                  void loadFolder(accessToken, crumb.id, nextTrail);
                }}
                className="font-medium text-foreground hover:text-primary disabled:pointer-events-none"
              >
                {crumb.name}
              </button>
            </span>
          ))}
          <Badge variant={isDemoMode ? "secondary" : "success"} className="ml-2">
            {isDemoMode ? "Simulado" : "Somente leitura"}
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          {!isDemoMode && accessToken && currentFolder && (
            <Button
              variant="ghost"
              size="sm"
              disabled={loading}
              onClick={() => {
                if (currentFolder.id === "shared") {
                  void switchDriveSource("shared");
                } else if (currentFolder.id === "root") {
                  void switchDriveSource("mydrive");
                } else {
                  void loadFolder(accessToken, currentFolder.id);
                }
              }}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Atualizar
            </Button>
          )}
          {isDemoMode && (
            <Button variant="ghost" size="sm" onClick={handleDisconnect}>
              Sair da simulação
            </Button>
          )}
        </div>
      </div>

      {/* Opções de importação + botão importar */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            {!DEMO_ORGANIZATIONS.some((o) => o.name === organizationName) && (
              <option value={organizationName}>{organizationName}</option>
            )}
            {DEMO_ORGANIZATIONS.map((org) => (
              <option key={org.id} value={org.name}>
                {org.name}
              </option>
            ))}
          </select>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={fastMode}
              onChange={(e) => {
                setFastMode(e.target.checked);
                if (e.target.checked) setSavePdfInSupabase(false);
              }}
              className="h-3.5 w-3.5 rounded border-border accent-primary"
            />
            <span>Modo rápido (instantâneo, sem indexar texto)</span>
          </label>

          {!fastMode && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={savePdfInSupabase}
                onChange={(e) => setSavePdfInSupabase(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-border accent-primary"
              />
              <span>Copiar PDF para Supabase Storage</span>
            </label>
          )}
        </div>

        <div className="flex items-center gap-2">
          {importedIds.length > 0 && (
            <Button variant="outline" size="sm" asChild>
              <Link href="/jornais">
                Ver na Home
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </Button>
          )}
          <Button
            size="sm"
            disabled={selectedIds.length === 0 || importing}
            onClick={() => void handleRequestImport()}
          >
            {importing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : null}
            Sincronizar selecionados ({selectedIds.length})
          </Button>
        </div>
      </div>

      {(importProgressState || importProgress) && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex min-w-0 items-center gap-2 font-semibold text-blue-950">
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-600" />
              <span className="truncate">
                {importProgressState?.title ?? importProgress}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {importProgressState?.etaLabel && (
                <Badge variant="default" className="gap-1 py-0 text-[10.5px]">
                  <Clock className="h-2.5 w-2.5" />
                  {importProgressState.etaLabel}
                </Badge>
              )}
              <Badge variant="secondary" className="py-0 text-[10.5px] font-bold">
                {importProgressState?.percent ?? 10}%
              </Badge>
              {importing && (
                <button
                  type="button"
                  onClick={() => {
                    cancelSyncRef.current = true;
                  }}
                  className="rounded-md border border-blue-200 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-blue-800 hover:bg-blue-100"
                >
                  Cancelar
                </button>
              )}
            </div>
          </div>
          {importProgressState?.detail && (
            <p className="mt-1 truncate text-[11px] text-blue-800/80">
              {importProgressState.detail}
            </p>
          )}
          <Progress
            value={importProgressState?.percent ?? 15}
            className="mt-2 h-2"
          />
        </div>
      )}

      {error && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {error}
        </div>
      )}

      {/* Tabela de pastas e PDFs */}
      <div className="rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <input
                  type="checkbox"
                  checked={
                    items.length > 0 &&
                    items.every((i) => selectedIds.includes(i.id))
                  }
                  onChange={(e) => {
                    setSelectedIds(
                      e.target.checked ? items.map((i) => i.id) : []
                    );
                  }}
                  className="h-3.5 w-3.5 rounded border-border accent-primary"
                  aria-label="Selecionar todas as pastas e PDFs"
                />
              </TableHead>
              <TableHead>Nome</TableHead>
              <TableHead>Edição</TableHead>
              <TableHead>Tamanho</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  <Loader2 className="mx-auto mb-2 h-4 w-4 animate-spin text-primary" />
                  Lendo arquivos do Google Drive...
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Nenhum PDF ou subpasta encontrado aqui.
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => {
                const isFolder = item.mimeType === DRIVE_FOLDER_MIME;
                const isSynced = syncedFileIdSet.has(item.id);
                const isSelected = selectedIds.includes(item.id);

                return (
                  <TableRow key={item.id}>
                    <TableCell>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(item.id)}
                        className="h-3.5 w-3.5 rounded border-border accent-primary"
                        aria-label={`Selecionar ${item.name}`}
                      />
                    </TableCell>
                    <TableCell>
                      {isFolder ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (!accessToken) return;
                            void loadFolder(accessToken, item.id, [
                              ...breadcrumbs,
                              { id: item.id, name: item.name },
                            ]);
                          }}
                          className="flex items-center gap-2 text-left text-xs font-medium text-foreground hover:text-primary"
                        >
                          <Folder className="h-4 w-4 shrink-0 text-primary" />
                          <span>{item.name}</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <div>
                            <p className="text-xs font-medium text-foreground">
                              {item.name}
                            </p>
                            {item.modifiedTime && (
                              <p className="text-[11px] text-muted-foreground">
                                {formatDate(item.modifiedTime)}
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {isFolder ? "Pasta" : `Nº ${detectEditionNumber(item.name)}`}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {isFolder ? "—" : formatDriveFileSize(item.size)}
                    </TableCell>
                    <TableCell>
                      {isFolder ? (
                        <Badge variant="outline">Abrir</Badge>
                      ) : isSynced ? (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" />
                          Sincronizado
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Disponível</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Modal de confirmação quando já existem edições sincronizadas */}
      {pendingConflictFiles && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/35 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-foreground">
                  Edições já sincronizadas detectadas
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {pendingConflictFiles.alreadySynced.length}{" "}
                  {pendingConflictFiles.alreadySynced.length === 1
                    ? "arquivo selecionado já está sincronizado"
                    : "arquivos selecionados já estão sincronizados"}{" "}
                  no portal. Deseja substituir ou manter os atuais?
                </p>
              </div>
            </div>

            <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-border/80 bg-zinc-50/70 p-2.5 text-xs">
              {pendingConflictFiles.alreadySynced.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 text-foreground"
                >
                  <span className="truncate font-medium">{f.name}</span>
                  <Badge variant="success">Sincronizado</Badge>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/70 pt-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPendingConflictFiles(null)}
              >
                Cancelar
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const onlyNew = pendingConflictFiles.onlyNew;
                  setPendingConflictFiles(null);
                  void runImportBatch(onlyNew);
                }}
              >
                Manter existentes
                {pendingConflictFiles.onlyNew.length > 0
                  ? ` (importar ${pendingConflictFiles.onlyNew.length} novos)`
                  : ""}
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  const all = pendingConflictFiles.all;
                  setPendingConflictFiles(null);
                  void runImportBatch(all);
                }}
              >
                Substituir ({pendingConflictFiles.all.length})
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
