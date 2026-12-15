import { BookOpen, Eye, FileText, Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { DashboardMetric } from "@/types/domain";
import { formatNumber } from "@/lib/utils";

const METRIC_ICONS = [BookOpen, FileText, Eye, Search];

interface KpiGridProps {
  metrics: DashboardMetric[];
}

export function KpiGrid({ metrics }: KpiGridProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {metrics.map((metric, index) => {
        const Icon = METRIC_ICONS[index % METRIC_ICONS.length];
        return (
          <Card key={metric.label}>
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  {metric.label}
                </span>
                <Icon className="h-4 w-4 text-muted-foreground/80" />
              </div>
              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-semibold tracking-tight text-foreground">
                  {formatNumber(metric.value)}
                </span>
                <span className="text-[11px] font-medium text-primary">
                  {metric.change}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {metric.description}
              </p>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
