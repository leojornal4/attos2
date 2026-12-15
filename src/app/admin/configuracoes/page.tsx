import type { Metadata } from "next";
import { Database, ShieldCheck } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { isServerSupabaseConfigured } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Configurações",
};

export default function AdminConfiguracoesPage() {
  const supabaseReady = isServerSupabaseConfigured();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-foreground">
          Configurações
        </h2>
        <p className="text-xs text-muted-foreground">
          Status de integração, arquitetura multi-tenant e parâmetros de
          segurança.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-start justify-between space-y-0">
            <div className="space-y-1">
              <CardTitle>Integração Supabase</CardTitle>
              <CardDescription>
                PostgreSQL, Auth SSR e Storage preparados para conexão
              </CardDescription>
            </div>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <span className="text-muted-foreground">Variáveis de ambiente</span>
              <Badge variant={supabaseReady ? "success" : "warning"}>
                {supabaseReady ? "Configuradas" : "Pendente (.env.local)"}
              </Badge>
            </div>
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <span className="text-muted-foreground">Middleware SSR</span>
              <Badge variant="success">Preparado</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Migration inicial</span>
              <span className="font-mono text-[11px] text-foreground">
                supabase/migrations/
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between space-y-0">
            <div className="space-y-1">
              <CardTitle>Segurança e Multi-Tenancy</CardTitle>
              <CardDescription>
                Isolamento de dados e proteção de documentos não publicados
              </CardDescription>
            </div>
            <ShieldCheck className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <span className="text-muted-foreground">
                Isolamento por organização
              </span>
              <Badge variant="success">RLS ativo na migration</Badge>
            </div>
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <span className="text-muted-foreground">
                Documentos não publicados
              </span>
              <Badge variant="success">Acesso restrito a membros</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">
                Service Role Key no frontend
              </span>
              <Badge variant="success">Bloqueado por arquitetura</Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
