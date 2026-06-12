"use client";

import { useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  LimitCleanupIntervalSelect,
  type LimitCleanupInterval,
} from "@/components/limit-cleanup-interval-select";
import {
  useCreateLimit,
  useDeleteLimit,
  useLimits,
  useUpdateLimit,
} from "@/lib/limits.query";

type LimitEntityType = "organization" | "team" | "agent" | "user" | "virtual_key";

export function useEntityLimitState(entityType: LimitEntityType, entityId?: string) {
  const [limitValue, setLimitValue] = useState("");
  const [cleanupInterval, setCleanupInterval] = useState<LimitCleanupInterval>("calendar_month");
  const [existingLimitId, setExistingLimitId] = useState<string | null>(null);

  const { data: limits } = useLimits(
    entityId ? { entityType, entityId, limitType: "token_cost" } : undefined,
  );

  useEffect(() => {
    if (limits && limits.length > 0) {
      const tokenCostLimit = limits.find((l) => l.limitType === "token_cost");
      if (tokenCostLimit) {
        setLimitValue(tokenCostLimit.limitValue.toString());
        setCleanupInterval(tokenCostLimit.cleanupInterval as LimitCleanupInterval);
        setExistingLimitId(tokenCostLimit.id);
      } else {
        setLimitValue("");
        setCleanupInterval("calendar_month");
        setExistingLimitId(null);
      }
    } else {
      setLimitValue("");
      setCleanupInterval("calendar_month");
      setExistingLimitId(null);
    }
  }, [limits]);

  const createMutation = useCreateLimit();
  const updateMutation = useUpdateLimit();
  const deleteMutation = useDeleteLimit();

  const saveLimit = async (targetEntityId?: string) => {
    const activeEntityId = targetEntityId || entityId;
    if (!activeEntityId) return;

    const parsedValue = parseFloat(limitValue);

    if (isNaN(parsedValue) || parsedValue <= 0) {
      if (existingLimitId) {
        await deleteMutation.mutateAsync({ id: existingLimitId });
      }
    } else {
      if (existingLimitId) {
        await updateMutation.mutateAsync({
          id: existingLimitId,
          limitValue: parsedValue,
          cleanupInterval,
        });
      } else {
        await createMutation.mutateAsync({
          entityType,
          entityId: activeEntityId,
          limitType: "token_cost",
          limitValue: parsedValue,
          cleanupInterval,
          model: null,
        });
      }
    }
  };

  return {
    limitValue,
    setLimitValue,
    cleanupInterval,
    setCleanupInterval,
    saveLimit,
    isPending:
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending,
  };
}

interface EntityLimitsSectionProps {
  limitValue: string;
  onLimitValueChange: (value: string) => void;
  cleanupInterval: LimitCleanupInterval;
  onCleanupIntervalChange: (value: LimitCleanupInterval) => void;
  disabled?: boolean;
}

export function EntityLimitsSection({
  limitValue,
  onLimitValueChange,
  cleanupInterval,
  onCleanupIntervalChange,
  disabled,
}: EntityLimitsSectionProps) {
  return (
    <div className="space-y-4 rounded-lg border p-4">
      <h4 className="text-sm font-semibold">Usage Limits</h4>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="limit-value">Limit value ($)</Label>
          <Input
            id="limit-value"
            value={limitValue}
            onChange={(e) => onLimitValueChange(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="Unlimited (empty)"
            disabled={disabled}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="cleanup-interval">Reset Interval</Label>
          <LimitCleanupIntervalSelect
            value={cleanupInterval}
            onValueChange={onCleanupIntervalChange}
            disabled={disabled || !limitValue}
          />
        </div>
      </div>
    </div>
  );
}
