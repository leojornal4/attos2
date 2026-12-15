export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  thumbnailLink?: string;
}

export const DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder";
export const DRIVE_PDF_MIME = "application/pdf";

/**
 * Extrai o ID de uma pasta a partir de uma URL do Google Drive ou retorna o próprio ID.
 */
export function extractDriveFolderId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";

  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch?.[1]) return folderMatch[1];

  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch?.[1]) return idParamMatch[1];

  return trimmed;
}

export function formatDriveFileSize(sizeBytes?: string): string {
  if (!sizeBytes) return "—";
  const bytes = Number(sizeBytes);
  if (Number.isNaN(bytes) || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function detectEditionNumber(fileName: string): string {
  const match = fileName.match(/(?:ed(?:icao|ição)?|n[º°]?|do)[\s._-]*(\d{1,5})/i);
  if (match?.[1]) return match[1];
  const fallback = fileName.match(/(\d{2,5})/);
  return fallback?.[1] ?? "S/N";
}

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (options?: { prompt?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GoogleTokenResponse) => void;
  }) => GoogleTokenClient;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

let gsiLoadPromise: Promise<void> | null = null;

export function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Disponível apenas no navegador."));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoadPromise = null;
      reject(new Error("Não foi possível carregar o script de login do Google."));
    };
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

/**
 * Solicita token OAuth 2.0 com escopo ESTRITAMENTE SOMENTE LEITURA (drive.readonly).
 * Abre o seletor de conta do Google no navegador atual (prompt: "select_account").
 */
export async function requestGoogleDriveReadOnlyToken(
  clientId: string
): Promise<string> {
  await loadGoogleIdentityScript();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error("Google Identity Services indisponível neste navegador.");
  }

  return new Promise<string>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/drive.readonly",
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(
            new Error(
              response.error_description ||
              response.error ||
              "Autenticação cancelada."
            )
          );
          return;
        }
        resolve(response.access_token);
      },
    });

    tokenClient.requestAccessToken({ prompt: "select_account" });
  });
}

/**
 * Lista pastas e arquivos PDF dentro de uma pasta do Google Drive (somente leitura).
 */
export async function listDriveFolderItems(
  accessToken: string,
  folderId: string
): Promise<DriveItem[]> {
  const query = `'${folderId}' in parents and trashed = false and (mimeType = '${DRIVE_FOLDER_MIME}' or mimeType = '${DRIVE_PDF_MIME}')`;
  return runDriveListQuery(accessToken, query);
}

/**
 * Lista pastas e PDFs em "Compartilhados comigo" (somente leitura).
 */
export async function listSharedWithMeItems(
  accessToken: string
): Promise<DriveItem[]> {
  const query = `sharedWithMe = true and trashed = false and (mimeType = '${DRIVE_FOLDER_MIME}' or mimeType = '${DRIVE_PDF_MIME}')`;
  return runDriveListQuery(accessToken, query);
}

/**
 * Lista pastas e PDFs na raiz de "Meu Drive" (somente leitura).
 */
export async function listMyDriveRootItems(
  accessToken: string
): Promise<DriveItem[]> {
  const query = `'root' in parents and trashed = false and (mimeType = '${DRIVE_FOLDER_MIME}' or mimeType = '${DRIVE_PDF_MIME}')`;
  return runDriveListQuery(accessToken, query);
}

async function runDriveListQuery(
  accessToken: string,
  query: string
): Promise<DriveItem[]> {
  const params = new URLSearchParams({
    q: query,
    fields: "files(id,name,mimeType,size,modifiedTime,webViewLink,thumbnailLink)",
    orderBy: "folder,modifiedTime desc",
    pageSize: "100",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });

  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(
      response.status === 401
        ? "Sessão do Google expirada. Faça login novamente."
        : `Erro ao listar Drive (${response.status}): ${errText.slice(0, 140)}`
    );
  }

  const data = (await response.json()) as { files?: DriveItem[] };
  return data.files ?? [];
}

/**
 * Percorre uma pasta (e suas subpastas) em modo somente leitura e retorna todos os PDFs encontrados.
 */
export async function collectPdfsInFolderRecursive(
  accessToken: string,
  folderId: string,
  maxDepth = 4
): Promise<DriveItem[]> {
  const pdfs: DriveItem[] = [];
  const visited = new Set<string>();

  async function walk(currentFolderId: string, depth: number) {
    if (depth > maxDepth || visited.has(currentFolderId)) return;
    visited.add(currentFolderId);

    const children = await listDriveFolderItems(accessToken, currentFolderId);
    const subfolders: DriveItem[] = [];

    for (const child of children) {
      if (child.mimeType === DRIVE_FOLDER_MIME) {
        subfolders.push(child);
      } else if (child.mimeType === DRIVE_PDF_MIME) {
        pdfs.push(child);
      }
    }

    for (const sub of subfolders) {
      await walk(sub.id, depth + 1);
    }
  }

  await walk(folderId, 0);
  return pdfs;
}

/**
 * Baixa um PDF do Google Drive como objeto File (somente leitura) para indexar texto/capa.
 */
export async function downloadDrivePdfAsFile(
  accessToken: string,
  fileId: string,
  fileName: string
): Promise<File> {
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!response.ok) {
    throw new Error(`Falha ao ler PDF do Drive (${response.status}).`);
  }

  const blob = await response.blob();
  return new File([blob], fileName, { type: "application/pdf" });
}

export function getDriveEmbedPreviewUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
}

export function getDrivePermanentThumbnailUrl(fileId: string): string {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w600`;
}
