"use client";

import { useLimits } from "@/lib/limits.query";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type LimitEntityType = "organization" | "team" | "agent" | "user" | "virtual_key";

interface LimitUsageBadgeProps {
  /** The entity type to query limits for */
  entityType: LimitEntityType;
  /** The entity ID to query limits for */
  entityId: string;
}

/** Compute total cost from model usage breakdown */
function computeTotalCost(
  modelUsage: Array<{ cost: number }> | undefined,
): number {
  if (!modelUsage?.length) return 0;
  return modelUsage.reduce((acc, m) => acc + m.cost, 0);
}

/**
 * A compact inline badge that shows the usage status for the most-constrained
 * token-cost limit on a given entity. Renders nothing if no limits exist.
 *
 * Designed to be used inside DataTable cell renderers in admin pages.
 */
export function LimitUsageBadge({ entityType, entityId }: LimitUsageBadgeProps) {
  const { data: limits } = useLimits(
    entityId ? { entityType, entityId, limitType: "token_cost" } : undefined,
  );

  // Find the token_cost limit with the highest usage percentage
  const tokenCostLimits = (limits ?? []).filter(
    (l) => l.limitType === "token_cost",
  );

  if (tokenCostLimits.length === 0) return null;

  let worstPct = 0;
  let worstUsed = 0;
  let worstLimit = 0;
  for (const l of tokenCostLimits) {
    const used = computeTotalCost(l.modelUsage);
    const pct = l.limitValue > 0 ? (used / l.limitValue) * 100 : 0;
    if (pct > worstPct) {
      worstPct = pct;
      worstUsed = used;
      worstLimit = l.limitValue;
    }
  }

  const clampedPct = Math.min(100, Math.max(0, worstPct));
  const isExceeded = clampedPct >= 100;
  const isDanger = clampedPct >= 90;
  const isWarning = clampedPct >= 75;

  const barColor = isExceeded || isDanger
    ? "bg-destructive"
    : isWarning
      ? "bg-amber-500"
      : "bg-primary";

  const labelColor = isExceeded
    ? "text-destructive"
    : isDanger
      ? "text-destructive/80"
      : isWarning
        ? "text-amber-600"
        : "text-muted-foreground";

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            className="flex items-center gap-1.5 min-w-[80px] cursor-default"
            aria-label={`Usage: ${Math.round(clampedPct)}% of token limit`}
          >
            <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden min-w-[48px]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                style={{ width: `${clampedPct}%` }}
              />
            </div>
            <span className={`text-[10px] font-medium tabular-nums ${labelColor}`}>
              {Math.round(clampedPct)}%
            </span>
          </div>
        </TooltipTrigger>
        <TooltipContent side="top" className="text-xs space-y-1 max-w-xs">
          <p className="font-semibold">Token cost limit</p>
          <p>
            Used: {worstUsed.toFixed(2)} / {worstLimit} ({clampedPct.toFixed(1)}%)
          </p>
          {tokenCostLimits.length > 1 && (
            <p className="text-muted-foreground">
              {tokenCostLimits.length} limits — showing most constrained
            </p>
          )}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
