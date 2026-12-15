import { ShieldCheck } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { TransparencyIndicator } from "@/types/domain";

interface TransparencyCardProps {
  indicators: TransparencyIndicator[];
}

export function TransparencyCard({ indicators }: TransparencyCardProps) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between space-y-0">
        <div className="space-y-1">
          <CardTitle>Indicadores de Transparência</CardTitle>
          <CardDescription>
            Monitoramento institucional de publicidade (demo)
          </CardDescription>
        </div>
        <ShieldCheck className="h-4 w-4 text-primary" />
      </CardHeader>
      <CardContent className="space-y-4">
        {indicators.map((item) => (
          <div key={item.label} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-foreground">{item.label}</span>
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold text-foreground">
                  {item.value}
                </span>
                <Badge
                  variant={item.status === "conforme" ? "success" : "warning"}
                >
                  {item.status === "conforme" ? "Conforme" : "Atenção"}
                </Badge>
              </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${item.percentage}%` }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">{item.target}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
