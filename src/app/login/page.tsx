import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Entrar",
};

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50/50 px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <BrandLogo />
          <p className="text-xs text-muted-foreground">
            Acesso restrito a servidores e gestores autorizados
          </p>
        </div>

        <Card>
          <CardHeader className="space-y-1">
            <CardTitle className="text-base">Autenticação</CardTitle>
            <CardDescription>
              Entre com sua conta institucional vinculada ao Supabase Auth.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm />
          </CardContent>
        </Card>

        <div className="text-center">
          <Link
            href="/jornais"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar ao Portal Público
          </Link>
        </div>
      </div>
    </div>
  );
}
