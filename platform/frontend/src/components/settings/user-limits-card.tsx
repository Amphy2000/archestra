"use client";

import { useSession } from "@/lib/auth/auth.query";
import { useLimits } from "@/lib/limits.query";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import { CLEANUP_INTERVAL_LABELS } from "@/components/limit-cleanup-interval-select";

export function UserLimitsCard() {
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const { data: limits, isLoading } = useLimits(
    userId ? { entityType: "user", entityId: userId, limitType: "token_cost" } : undefined,
  );

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-6 flex items-center justify-center">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </CardContent>
      </Card>
    );
  }

  const tokenCostLimits = (limits ?? []).filter((l) => l.limitType === "token_cost");

  if (tokenCostLimits.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <div>
          <h3 className="text-sm font-semibold">Usage Limits</h3>
          <p className="text-xs text-muted-foreground">
            Current token cost budget and remaining allowances assigned to your account.
          </p>
        </div>
        <Separator />
        <div className="space-y-4">
          {tokenCostLimits.map((limit) => {
            const used = limit.modelUsage?.reduce((acc: number, m: any) => acc + m.cost, 0) ?? 0;
            const pct = limit.limitValue > 0 ? (used / limit.limitValue) * 100 : 0;
            const remaining = Math.max(0, limit.limitValue - used);
            const clampedPct = Math.min(100, Math.max(0, pct));
            const resetsIn = limit.cleanupInterval ? CLEANUP_INTERVAL_LABELS[limit.cleanupInterval as keyof typeof CLEANUP_INTERVAL_LABELS] || limit.cleanupInterval : "";

            return (
              <div key={limit.id} className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">
                    {limit.model && limit.model.length > 0 ? `Models: ${limit.model.join(", ")}` : "All Models"}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    Resets: {resetsIn}
                  </span>
                </div>
                <Progress value={clampedPct} className="h-2" />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Used: ${used.toFixed(2)} / ${limit.limitValue}</span>
                  <span>Remaining: ${remaining.toFixed(2)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
