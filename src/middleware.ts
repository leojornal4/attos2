import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|pdfjs/|pdf\\.worker\\.min\\.mjs|api/diagramador/storage|.*\\.(?:svg|png|jpg|jpeg|gif|webp|wasm|mjs|bcmap|icc|pfb)$).*)",
  ],
};
