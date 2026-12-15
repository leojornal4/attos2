import Link from "next/link";
import { Lock } from "lucide-react";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-blue-50/35 via-white to-white">
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6">
        {children}
      </main>
      <footer className="border-t border-border/60 bg-white/80">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-[11px] text-muted-foreground sm:flex-row sm:px-6">
          <p>Attos Oficiais 2.0 · Acesso público e gratuito</p>
          <Link
            href="/admin/dashboard"
            className="inline-flex items-center gap-1 text-[11px] text-zinc-400 transition-colors hover:text-zinc-700"
          >
            <Lock className="h-3 w-3" />
            Acesso administrativo
          </Link>
        </div>
      </footer>
    </div>
  );
}
