"use client";

import { useState } from "react";
import Link from "next/link";
import { Lock, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const configured = isSupabaseConfigured();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!configured) {
      setError(
        "Supabase Auth ainda não configurado em .env.local. Você pode explorar o painel demonstrativo pelo link abaixo."
      );
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) {
        setError(
          authError.message === "Invalid login credentials"
            ? "E-mail ou senha incorretos."
            : authError.message
        );
        setLoading(false);
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const redirectTo = params.get("redirectTo");
      const destination =
        redirectTo && redirectTo.startsWith("/admin")
          ? redirectTo
          : "/admin/dashboard";

      // Navegação completa para garantir envio imediato dos cookies SSR ao middleware
      window.location.assign(destination);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível concluir a autenticação."
      );
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label
          htmlFor="email"
          className="text-xs font-medium text-foreground"
        >
          E-mail institucional
        </label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nome@orgao.gov.br"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="password"
          className="text-xs font-medium text-foreground"
        >
          Senha
        </label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
        />
      </div>

      {error && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {error}
        </div>
      )}

      <Button type="submit" className="w-full" disabled={loading}>
        <Lock className="h-3.5 w-3.5" />
        {loading ? "Entrando..." : "Entrar no Painel"}
      </Button>

      {!configured && (
        <div className="border-t border-border/80 pt-3 text-center">
          <Link
            href="/admin/dashboard"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            Acessar painel demonstrativo (Fase 1)
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      )}
    </form>
  );
}
