import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("pt-BR").format(value);
}

export function formatDate(dateString: string): string {
  const isoMatch = dateString.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

/**
 * Converte URLs de preview embutido do Google Drive (/preview) em link de abertura limpa em nova aba (/view).
 */
export function getNewTabPdfUrl(pdfUrl?: string): string | undefined {
  if (!pdfUrl) return undefined;
  const driveMatch = pdfUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveMatch?.[1]) {
    return `https://drive.google.com/file/d/${driveMatch[1]}/view`;
  }
  return pdfUrl;
}

/**
 * Converte URLs do Google Drive (/preview) ou Supabase Storage em link de download direto.
 */
export function getDirectDownloadUrl(
  pdfUrl?: string,
  fileName?: string
): string | undefined {
  if (!pdfUrl) return undefined;

  const driveMatch = pdfUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveMatch?.[1]) {
    return `https://drive.google.com/uc?export=download&id=${driveMatch[1]}`;
  }

  if (pdfUrl.includes("/storage/v1/object/public/")) {
    const sep = pdfUrl.includes("?") ? "&" : "?";
    const safeName = fileName ? encodeURIComponent(fileName) : "";
    return `${pdfUrl}${sep}download=${safeName}`;
  }

  return pdfUrl;
}
