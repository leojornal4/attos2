"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  Columns2,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Upload,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "./brand-logo";
import { Button } from "@/components/ui/button";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const ADMIN_NAV_GROUPS = [
  {
    label: "Visão Geral",
    items: [
      { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/admin/pesquisas", label: "Pesquisas & BI", icon: Search },
    ],
  },
  {
    label: "Publicação",
    items: [
      { href: "/admin/jornais", label: "Jornais Oficiais", icon: FileText },
      { href: "/admin/diagramador", label: "Diagramador de Edição", icon: Columns2 },
      { href: "/admin/upload", label: "Enviar / Importar", icon: Upload },
    ],
  },
  {
    label: "Organização",
    items: [
      { href: "/admin/usuarios", label: "Usuários e Perfis", icon: Users },
      { href: "/admin/configuracoes", label: "Configurações", icon: Settings },
    ],
  },
];

const PAGE_TITLES: Record<string, string> = {
  "/admin/dashboard": "Dashboard",
  "/admin/jornais": "Jornais Oficiais",
  "/admin/diagramador": "Diagramador de Edição",
  "/admin/upload": "Enviar e Importar",
  "/admin/pesquisas": "Inteligência de Pesquisas",
  "/admin/usuarios": "Usuários e Permissões",
  "/admin/configuracoes": "Configurações",
};

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentTitle = PAGE_TITLES[pathname] ?? "Administração";

  async function handleSignOut() {
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    window.location.assign("/login");
  }

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between border-b border-border/80 px-4">
        <Link href="/admin/dashboard" onClick={() => setMobileOpen(false)}>
          <BrandLogo />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1 text-muted-foreground hover:bg-secondary lg:hidden"
          aria-label="Fechar menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Seletor visual de organização (multi-tenant) */}
      <div className="border-b border-border/60 p-3">
        <div className="flex items-center gap-2.5 rounded-md border border-border/80 bg-zinc-50/70 px-2.5 py-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-white border border-border text-muted-foreground">
            <Building2 className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-foreground">
              Prefeitura de Exemplo
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              Ambiente Multi-Tenant
            </p>
          </div>
        </div>
      </div>

      {/* Navegação */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Menu administrativo">
        {ADMIN_NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-2.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {group.label}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : "text-zinc-600 hover:bg-secondary hover:text-foreground"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4",
                      isActive ? "text-primary" : "text-zinc-400"
                    )}
                  />
                  {item.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Rodapé da Sidebar */}
      <div className="space-y-1 border-t border-border/80 p-3">
        <Link
          href="/jornais"
          className="flex items-center justify-between rounded-md px-2.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <span>Abrir Portal Público</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-700"
        >
          <span>Sair do Painel</span>
          <LogOut className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-zinc-50/40">
      {/* Sidebar Desktop */}
      <aside className="hidden w-60 shrink-0 border-r border-border/80 bg-white lg:block print:hidden">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Drawer Mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-zinc-950/30 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Área Principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border/80 bg-white/90 px-4 backdrop-blur-md sm:px-6 print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary lg:hidden"
              aria-label="Abrir menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-sm font-semibold tracking-tight text-foreground">
              {currentTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/admin/upload">
                <Upload className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Nova Edição</span>
              </Link>
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 sm:px-6 lg:pb-8 print:max-w-none print:p-0">
          <div className="animate-page-enter print:animate-none">{children}</div>
        </main>

        {/* Barra inferior estilo app de celular (touch-friendly em mobile/tablet) */}
        <nav
          className="fixed inset-x-3 bottom-3 z-30 flex items-center justify-around rounded-2xl border border-zinc-200/90 bg-white/90 px-2 py-1.5 shadow-[0_8px_30px_rgba(15,23,42,0.12)] backdrop-blur-xl lg:hidden print:hidden"
          aria-label="Navegação rápida mobile"
        >
          {[
            { href: "/admin/dashboard", label: "Início", icon: LayoutDashboard },
            { href: "/admin/jornais", label: "Jornais", icon: FileText },
            { href: "/admin/diagramador", label: "Diagramar", icon: Columns2 },
            { href: "/admin/upload", label: "Enviar", icon: Upload },
            { href: "/admin/pesquisas", label: "BI", icon: Search },
          ].map((tab) => {
            const Icon = tab.icon;
            const active =
              pathname === tab.href || pathname.startsWith(`${tab.href}/`);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={cn(
                  "tactile-press flex min-w-[64px] flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[11px] font-medium",
                  active
                    ? "bg-blue-50 text-primary"
                    : "text-zinc-500 hover:text-zinc-900"
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
