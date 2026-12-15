import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

interface DemoNoticeProps {
  message?: string;
  className?: string;
}

export function DemoNotice({
  message = "Dados demonstrativos exibidos para visualização da Fase 1. Conecte o Supabase para operar com dados reais.",
  className,
}: DemoNoticeProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-md border border-blue-200/80 bg-blue-50/50 px-3 py-2 text-xs text-blue-800",
        className
      )}
    >
      <Info className="h-3.5 w-3.5 shrink-0 text-blue-600" />
      <span>{message}</span>
    </div>
  );
}
