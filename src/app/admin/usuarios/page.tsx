import type { Metadata } from "next";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { DemoNotice } from "@/components/ui/demo-notice";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DEMO_ADMIN_USERS } from "@/services/demo-data.service";

export const metadata: Metadata = {
  title: "Usuários e Perfis",
};

const ROLE_LABELS = {
  owner: "Proprietário",
  admin: "Administrador",
  editor: "Editor",
  viewer: "Visualizador",
};

export default function AdminUsuariosPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Usuários e Permissões
          </h2>
          <p className="text-xs text-muted-foreground">
            Controle de acesso por organização (RBAC) vinculado ao Supabase Auth.
          </p>
        </div>
        <Button size="sm" disabled title="Disponível após conectar o Supabase">
          <UserPlus className="h-3.5 w-3.5" />
          Convidar Usuário
        </Button>
      </div>

      <DemoNotice />

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Usuário</TableHead>
                <TableHead>Organização</TableHead>
                <TableHead>Perfil</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Último acesso</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {DEMO_ADMIN_USERS.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <div className="font-medium text-foreground">
                      {user.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {user.email}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {user.organization}
                  </TableCell>
                  <TableCell>
                    <Badge variant="default">{ROLE_LABELS[user.role]}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        user.status === "ativo" ? "success" : "secondary"
                      }
                    >
                      {user.status === "ativo" ? "Ativo" : "Convidado"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground">
                    {user.lastAccess}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
