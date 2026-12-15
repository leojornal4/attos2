import { Landmark } from "lucide-react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

export function BrandLogo({ compact = false, className }: BrandLogoProps) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <Landmark className="h-4 w-4" strokeWidth={2} />
      </div>
      {!compact && (
        <div className="flex items-baseline gap-1.5">
          <span className="text-sm font-semibold tracking-tight text-foreground">
            Attos Oficiais
          </span>
          <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-blue-700">
            2.0
          </span>
        </div>
      )}
    </div>
  );
}
