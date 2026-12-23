import * as React from "react";
import { Check, CircleDashed, Minus, X } from "lucide-react";
import type { Match } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/ui/cn";

export const matchStatusLabel: Record<Match["status"], string> = {
  strong: "证据充分",
  partial: "部分支持",
  unknown: "待核实",
  gap: "已确认缺口",
};

/** Evidence status always pairs colour with an icon and a text label. */
export function EvidenceStatusBadge({
  status,
  className,
}: {
  status: Match["status"];
  className?: string;
}) {
  const Icon =
    status === "strong" ? Check : status === "partial" ? Minus : status === "unknown" ? CircleDashed : X;
  return (
    <Badge tone={status} className={cn(className)}>
      <Icon className="size-3" aria-hidden="true" />
      {matchStatusLabel[status]}
    </Badge>
  );
}
