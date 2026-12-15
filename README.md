# Attos Oficiais 2.0 — Fase 1

Plataforma SaaS multi-tenant de gestão, publicação, pesquisa e inteligência de jornais oficiais da Administração Pública (prefeituras, câmaras municipais, autarquias e conselhos profissionais).

## Stack Tecnológica

- **Framework:** Next.js 15 (App Router) + React 19
- **Linguagem:** TypeScript (strict)
- **Estilização:** Tailwind CSS + shadcn/ui (Radix UI)
- **Ícones:** Lucide React
- **Gráficos:** Recharts
- **Backend / Auth / Storage:** Supabase (`@supabase/supabase-js` + `@supabase/ssr`)

## Estrutura de Rotas

### Portal Público
- `/jornais` — Listagem de jornais oficiais publicados
- `/pesquisar` — Pesquisa e filtragem de edições por órgão ou termo
- `/edicao/[id]` — Visualização detalhada de uma edição publicada

### Painel Administrativo
- `/admin/dashboard` — KPIs, gráficos de acessos/pesquisas, últimas publicações, atividade recente e indicadores de transparência
- `/admin/jornais` — Gestão de edições publicadas e rascunhos
- `/admin/upload` — Estrutura de envio manual de PDF e espaço reservado para importação do Google Drive (Fase 2)
- `/admin/pesquisas` — Inteligência de pesquisas (BI)
- `/admin/usuarios` — Gestão de usuários e perfis multi-tenant (`owner`, `admin`, `editor`, `viewer`)
- `/admin/configuracoes` — Status do Supabase e diretrizes de segurança/RLS

### Autenticação
- `/login` — Autenticação institucional preparada para Supabase Auth

## Instalação e Execução Local

```bash
# 1. Instalar dependências
npm install

# 2. Copiar variáveis de ambiente (opcional na Fase 1 para modo demonstrativo)
cp .env.example .env.local

# 3. Executar em modo de desenvolvimento
npm run dev
```

Acesse `http://localhost:3000`.

### Scripts Disponíveis

- `npm run dev` — Inicia o servidor de desenvolvimento
- `npm run build` — Compila a aplicação para produção
- `npm run start` — Inicia o servidor de produção
- `npm run typecheck` — Verifica tipos TypeScript
- `npm run lint` — Executa ESLint

## Configuração do Supabase

1. Crie um projeto no [Supabase](https://supabase.com).
2. Preencha `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` no arquivo `.env.local`.
3. Aplique a migration inicial localizada em `supabase/migrations/20261213000001_initial_multitenant_schema.sql`.
4. **Segurança:** nunca exponha `SUPABASE_SERVICE_ROLE_KEY` no frontend ou em variáveis `NEXT_PUBLIC_*`.

## Escopo da Fase 1 e Próximas Etapas

- **Concluído na Fase 1:** Arquitetura base, identidade visual minimalista, rotas públicas e administrativas, dashboard demonstrativo, clientes Supabase SSR, middleware de proteção e migration multi-tenant com RLS.
- **Planejado para a Fase 2:** Conexão real com Supabase PostgreSQL/Storage, upload e processamento de PDFs, OCR/indexação de busca, BI real e **importação em lote dos jornais existentes no Google Drive**.
