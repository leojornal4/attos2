import { CheckCircle2, Shield, Upload, UserPlus } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ActivityItem } from "@/types/domain";

const ACTIVITY_ICONS = {
  publish: CheckCircle2,
  upload: Upload,
  security: Shield,
  user: UserPlus,
};

interface RecentActivityCardProps {
  activities: ActivityItem[];
}

export function RecentActivityCard({ activities }: RecentActivityCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Atividade Recente</CardTitle>
        <CardDescription>
          Eventos operacionais registrados no painel (demo)
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {activities.map((activity) => {
          const Icon = ACTIVITY_ICONS[activity.type];
          return (
            <div
              key={activity.id}
              className="flex items-start gap-3 border-b border-border/60 pb-3 last:border-0 last:pb-0"
            >
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-zinc-50 text-muted-foreground">
                <Icon className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-xs font-medium text-foreground">
                  {activity.action}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {activity.target} · {activity.actor}
                </p>
              </div>
              <span className="shrink-0 text-[11px] text-muted-foreground">
                {activity.timestamp}
              </span>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
