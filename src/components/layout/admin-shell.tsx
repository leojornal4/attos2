"use client";

import { useEffect, useState } from "react";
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
  PanelLeftClose,
  PanelLeftOpen,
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

const SIDEBAR_STORAGE_KEY = "attos2_sidebar_collapsed_v1";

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
  const [collapsed, setCollapsed] = useState(false);

  const currentTitle = PAGE_TITLES[pathname] ?? "Administração";
  const isWideWorkspace = pathname.startsWith("/admin/diagramador");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "1") setCollapsed(true);
    } catch {
      // ignora
    }
  }, []);

  // Atalho rápido Ctrl + \ para encolher/expandir barra lateral sem conflitar com Ctrl+B (negrito)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "\\") {
        e.preventDefault();
        toggleCollapsed();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignora
      }
      return next;
    });
  }

  async function handleSignOut() {
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    window.location.assign("/login");
  }

  const renderSidebarContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col">
      {/* Topo da Sidebar */}
      <div
        className={cn(
          "flex h-14 items-center border-b border-border/70 transition-all duration-200",
          isCompact ? "justify-center px-2" : "justify-between px-4"
        )}
      >
        <Link
          href="/admin/dashboard"
          onClick={() => setMobileOpen(false)}
          title="Attos Oficiais 2.0"
          className="flex items-center overflow-hidden"
        >
          <BrandLogo compact={isCompact} />
        </Link>

        {!isCompact && (
          <button
            type="button"
            onClick={toggleCollapsed}
            className="tactile-press hidden rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-800 lg:inline-flex"
            title="Encolher barra lateral (Ctrl + \)"
            aria-label="Encolher barra lateral"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1 text-muted-foreground hover:bg-secondary lg:hidden"
          aria-label="Fechar menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Seletor visual de organização */}
      <div className={cn("border-b border-border/60", isCompact ? "p-2.5" : "p-3")}>
        <div
          title={isCompact ? "Prefeitura Municipal de Itaguaí" : undefined}
          className={cn(
            "flex items-center rounded-xl border border-border/70 bg-zinc-50/70 transition-all",
            isCompact ? "justify-center p-2" : "gap-2.5 px-2.5 py-2"
          )}
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-white text-primary shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <Building2 className="h-3.5 w-3.5" />
          </div>
          {!isCompact && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-foreground">
                Prefeitura de Itaguaí
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                Jornal Oficial
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Navegação */}
      <nav
        className={cn(
          "flex-1 overflow-y-auto py-3.5",
          isCompact ? "space-y-3 px-2" : "space-y-5 px-3"
        )}
        aria-label="Menu administrativo"
      >
        {ADMIN_NAV_GROUPS.map((group, gIdx) => (
          <div key={group.label} className="space-y-1">
            {isCompact ? (
              gIdx > 0 && <div className="mx-auto my-2 h-px w-6 bg-zinc-200/80" />
            ) : (
              <p className="px-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                {group.label}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  title={isCompact ? item.label : undefined}
                  className={cn(
                    "tactile-press flex items-center rounded-xl text-sm font-medium transition-all duration-150",
                    isCompact
                      ? "mx-auto h-10 w-10 justify-center"
                      : "gap-2.5 px-2.5 py-2",
                    isActive
                      ? "bg-blue-50/90 text-primary shadow-[inset_0_0_0_1px_rgba(37,99,235,0.14)]"
                      : "text-zinc-600 hover:bg-zinc-100/80 hover:text-zinc-950"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isActive ? "text-primary" : "text-zinc-400"
                    )}
                  />
                  {!isCompact && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Rodapé da Sidebar */}
      <div
        className={cn(
          "space-y-1 border-t border-border/70 pb-4 pt-3",
          isCompact ? "px-2" : "px-3"
        )}
      >
        <Link
          href="/jornais"
          title={isCompact ? "Abrir Portal Público" : undefined}
          className={cn(
            "tactile-press flex items-center rounded-xl text-xs font-medium text-muted-foreground transition-colors hover:bg-zinc-100 hover:text-foreground",
            isCompact ? "mx-auto h-9 w-9 justify-center" : "justify-between px-2.5 py-2"
          )}
        >
          {!isCompact && <span>Abrir Portal Público</span>}
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
        </Link>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          title={isCompact ? "Sair do Painel" : undefined}
          className={cn(
            "tactile-press flex w-full items-center rounded-xl text-xs font-medium text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-700",
            isCompact ? "mx-auto h-9 w-9 justify-center" : "justify-between px-2.5 py-2"
          )}
        >
          {!isCompact && <span>Sair do Painel</span>}
          <LogOut className="h-3.5 w-3.5 shrink-0" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-zinc-50/40">
      {/* Sidebar Desktop colapsável com transição fluida */}
      <aside
        className={cn(
          "hidden shrink-0 border-r border-border/80 bg-white/95 backdrop-blur-sm transition-[width] duration-200 ease-out lg:block print:hidden",
          collapsed ? "w-[68px]" : "w-60"
        )}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(collapsed)}</div>
      </aside>

      {/* Drawer Mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-zinc-950/30 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white shadow-xl">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Área Principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={cn(
            "sticky top-0 z-20 flex items-center justify-between border-b border-border/80 bg-white/90 backdrop-blur-md print:hidden",
            isWideWorkspace ? "h-10 px-3 sm:px-4" : "h-14 px-4 sm:px-6"
          )}
        >
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary lg:hidden"
              aria-label="Abrir menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            {collapsed && (
              <button
                type="button"
                onClick={toggleCollapsed}
                className="tactile-press hidden rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 lg:inline-flex"
                title="Expandir barra lateral (Ctrl + \)"
                aria-label="Expandir barra lateral"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}
            <h1 className="text-sm font-semibold tracking-tight text-foreground">
              {currentTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild className="rounded-xl">
              <Link href="/admin/upload">
                <Upload className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Nova Edição</span>
              </Link>
            </Button>
          </div>
        </header>

        <main
          className={cn(
            "mx-auto w-full flex-1 print:max-w-none print:p-0",
            isWideWorkspace
              ? "max-w-[1600px] px-2 pb-16 pt-1.5 sm:px-3 lg:pb-3"
              : "max-w-6xl px-4 pb-24 pt-5 sm:px-6 lg:pb-8"
          )}
        >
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
                  "tactile-press flex min-w-[60px] flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium",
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
