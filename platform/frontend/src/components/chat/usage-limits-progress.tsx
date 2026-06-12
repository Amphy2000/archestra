"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useLimits } from "@/lib/limits.query";

/**
 * Intervals with a human-readable description for display purposes.
 */
const INTERVAL_LABELS: Record<string, string> = {
  "1h": "1 hour",
  "12h": "12 hours",
  "24h": "24 hours",
  "1w": "1 week",
  "1m": "1 month",
  calendar_day: "daily",
  calendar_week_sunday: "weekly (Sun)",
  calendar_week_monday: "weekly (Mon)",
  calendar_month: "monthly",
};

/**
 * Compute the next reset date given the last cleanup date and cleanup interval.
 * Mirrors the backend helper so the display stays in sync.
 */
function getNextResetDate(
  lastCleanup: Date | string | null | undefined,
  cleanupInterval: string | null | undefined,
): Date | null {
  if (!cleanupInterval) return null;
  const base = lastCleanup ? new Date(lastCleanup) : new Date();

  switch (cleanupInterval) {
    case "1h":
      return new Date(base.getTime() + 60 * 60 * 1000);
    case "12h":
      return new Date(base.getTime() + 12 * 60 * 60 * 1000);
    case "24h":
      return new Date(base.getTime() + 24 * 60 * 60 * 1000);
    case "1w":
    case "1m":
      return new Date(base.getTime() + 30 * 24 * 60 * 60 * 1000);
    case "calendar_day": {
      const d = new Date(base);
      d.setDate(d.getDate() + 1);
      d.setHours(0, 0, 0, 0);
      return d;
    }
    case "calendar_week_sunday": {
      const d = new Date(base);
      d.setDate(d.getDate() + (7 - d.getDay()));
      d.setHours(0, 0, 0, 0);
      return d;
    }
    case "calendar_week_monday": {
      const d = new Date(base);
      const day = d.getDay();
      const diff = day === 0 ? 1 : 8 - day;
      d.setDate(d.getDate() + diff);
      d.setHours(0, 0, 0, 0);
      return d;
    }
    case "calendar_month": {
      const d = new Date(base);
      d.setMonth(d.getMonth() + 1, 1);
      d.setHours(0, 0, 0, 0);
      return d;
    }
    default:
      return null;
  }
}

/**
 * Format a future Date as a human-readable "resets in X" string.
 */
function formatResetsIn(nextReset: Date | null): string {
  if (!nextReset) return "unknown";
  const ms = nextReset.getTime() - Date.now();
  if (ms <= 0) return "soon";
  const minutes = Math.floor(ms / 60_000);
  const hours = Math.floor(ms / 3_600_000);
  const days = Math.floor(ms / 86_400_000);
  if (days >= 1) return `${days} day${days !== 1 ? "s" : ""}`;
  if (hours >= 1) return `${hours} hour${hours !== 1 ? "s" : ""}`;
  return `${minutes} minute${minutes !== 1 ? "s" : ""}`;
}

/** Compute total cost (in token-cost units) for a limit's modelUsage */
function computeTotalCost(
  modelUsage: Array<{ cost: number }> | undefined,
): number {
  if (!modelUsage?.length) return 0;
  return modelUsage.reduce((acc, m) => acc + m.cost, 0);
}

interface UsageLimitsProgressBarProps {
  /** The current user's ID, used to filter limits to those assigned to the user */
  userId: string | undefined;
}

/**
 * Displays a slim progress bar representing the most-constrained usage limit
 * applicable to the current user. Fires warning toasts at 75%, danger toasts at
 * 90%, and an exceeded toast at 100% (once per threshold crossing).
 */
export function UsageLimitsProgressBar({ userId }: UsageLimitsProgressBarProps) {
  const { data: limits } = useLimits(
    userId ? { entityType: "user", entityId: userId } : undefined,
  );

  // Track which thresholds we've already toasted so we don't repeat every render
  const toastedAt = useRef<Set<string>>(new Set());

  // Find the token_cost limit with the least remaining percentage
  const tokenCostLimits = (limits ?? []).filter(
    (l) => l.limitType === "token_cost",
  );

  interface WorstLimit {
    id: string;
    entityType: string;
    limitValue: number;
    cleanupInterval: string | null | undefined;
    lastCleanup: Date | string | null;
    model: string[] | null | undefined;
    modelUsage: Array<{ cost: number }> | undefined;
    usagePct: number;
  }

  let worstLimit: WorstLimit | null = null;
  for (const l of tokenCostLimits) {
    const used = computeTotalCost(l.modelUsage);
    const pct = l.limitValue > 0 ? (used / l.limitValue) * 100 : 0;
    if (!worstLimit || pct > worstLimit.usagePct) {
      worstLimit = {
        id: l.id,
        entityType: l.entityType,
        limitValue: l.limitValue,
        cleanupInterval: l.cleanupInterval,
        lastCleanup: l.lastCleanup,
        model: l.model,
        modelUsage: l.modelUsage,
        usagePct: pct,
      };
    }
  }


  // Fire toasts when crossing thresholds
  useEffect(() => {
    if (!worstLimit) return;
    const pct = worstLimit.usagePct;
    const id = worstLimit.id;

    const thresholds = [
      { key: `${id}-100`, pct: 100, type: "error" as const, msg: "Usage limit reached — new requests may be blocked." },
      { key: `${id}-90`, pct: 90, type: "warning" as const, msg: "90% of usage limit consumed." },
      { key: `${id}-75`, pct: 75, type: "info" as const, msg: "75% of usage limit consumed." },
    ];

    for (const threshold of thresholds) {
      if (pct >= threshold.pct && !toastedAt.current.has(threshold.key)) {
        toastedAt.current.add(threshold.key);
        if (threshold.type === "error") {
          toast.error(threshold.msg, { duration: 8000 });
        } else if (threshold.type === "warning") {
          toast.warning(threshold.msg, { duration: 5000 });
        } else {
          toast.info(threshold.msg, { duration: 4000 });
        }
        break; // Show only the highest-priority threshold toast
      }
    }
  }, [worstLimit]);

  if (!worstLimit) return null;

  const usedDisplay = worstLimit.usagePct.toFixed(1);
  const used = computeTotalCost(worstLimit.modelUsage);
  const resetDate = getNextResetDate(
    worstLimit.lastCleanup,
    worstLimit.cleanupInterval,
  );
  const resetsIn = formatResetsIn(resetDate);
  const intervalLabel =
    INTERVAL_LABELS[worstLimit.cleanupInterval ?? ""] ?? worstLimit.cleanupInterval ?? "unknown";
  const scopeLabel = worstLimit.entityType.replace(/_/g, " ");

  const clampedPct = Math.min(100, Math.max(0, worstLimit.usagePct));
  const isWarning = clampedPct >= 75 && clampedPct < 90;
  const isDanger = clampedPct >= 90;

  const barColor = isDanger
    ? "bg-destructive"
    : isWarning
      ? "bg-amber-500"
      : "bg-primary";

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            className="w-full flex items-center gap-2 cursor-default select-none"
            aria-label={`Usage: ${usedDisplay}% of limit`}
          >
            {/* Label */}
            <span className="text-[10px] text-muted-foreground whitespace-nowrap">
              {Math.round(clampedPct)}%
            </span>

            {/* Bar track */}
            <div className="flex-1 h-1 rounded-full bg-muted overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                style={{ width: `${clampedPct}%` }}
              />
            </div>

            {/* Optional label for danger state */}
            {isDanger && (
              <span className="text-[10px] text-destructive whitespace-nowrap font-medium">
                Limit reached
              </span>
            )}
          </div>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs space-y-1 text-xs">
          <p className="font-semibold">Token cost limit</p>
          <p>
            Used: {used.toFixed(2)} / {worstLimit.limitValue} ({usedDisplay}%)
          </p>
          <p>
            Scope: <span className="capitalize">{scopeLabel}</span>
          </p>
          <p>
            Resets: {intervalLabel} — in {resetsIn}
          </p>
          {worstLimit.model && worstLimit.model.length > 0 && (
            <p>Models: {worstLimit.model.join(", ")}</p>
          )}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
