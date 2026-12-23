"use client";

import type { ReactNode } from "react";
import {
  AlertTriangle, CheckCircle2, CircleDashed, Info, Inbox, RefreshCw, XCircle,
} from "lucide-react";
import { cn } from "@/lib/ui/cn";

export type StatusTone = "confirmed" | "unverified" | "gap" | "unknown" | "info" | "neutral";

const toneStyles: Record<StatusTone, { label: string; className: string; Icon: typeof CheckCircle2 }> = {
  confirmed: {
    label: "已确认",
    className: "border-success/30 bg-success-soft text-success",
    Icon: CheckCircle2,
  },
  unverified: {
    label: "待核实",
    className: "border-warn/30 bg-warn-soft text-warn",
    Icon: AlertTriangle,
  },
  gap: {
    label: "确认缺口",
    className: "border-danger/30 bg-danger-soft text-danger",
    Icon: XCircle,
  },
  unknown: {
    label: "无证据",
    className: "border-unknown/30 bg-unknown-soft text-unknown",
    Icon: CircleDashed,
  },
  info: {
    label: "提示",
    className: "border-info/30 bg-info-soft text-info",
    Icon: Info,
  },
  neutral: {
    label: "状态",
    className: "border-line-strong bg-surface-2 text-ink-2",
    Icon: CircleDashed,
  },
};

/** Four evidence states always carry colour + icon + text together. */
export function StatusPill({ tone, label, className }: {
  tone: StatusTone; label?: string; className?: string;
}) {
  const { className: palette, Icon, label: fallback } = toneStyles[tone];
  return (
    <span className={cn(
      "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none",
      palette, className,
    )}>
      <Icon className="size-3.5" aria-hidden="true" />
      <span>{label ?? fallback}</span>
    </span>
  );
}

/** SVG score gauge. 0–100; decorative ring with a real text value. */
export function ScoreRing({ value, size = 96, label }: {
  value: number; size?: number; label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const stroke = 6;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--line-strong)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--brand)" strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)} />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <span className="font-mono text-[22px] font-semibold leading-none text-ink">{clamped}%</span>
        {label && <span className="mt-1 text-[10px] text-muted">{label}</span>}
      </div>
    </div>
  );
}

/** Editorial evidence card: paper-tag ID, serif quote, source and status. */
export function EvidenceCard({ id, quote, source, tone = "confirmed", meta, className }: {
  id: string; quote: string; source?: string; tone?: StatusTone; meta?: ReactNode; className?: string;
}) {
  return (
    <article className={cn(
      "group relative rounded-2xl border border-line bg-surface p-5 transition-colors",
      "hover:border-brand-line hover:bg-surface-2",
      className,
    )}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-md bg-tag-bg px-2 py-0.5 font-mono text-[11px] font-bold tracking-[0.04em] text-tag-ink">
          {id}
        </span>
        <StatusPill tone={tone} />
      </div>
      <blockquote className="mt-3 font-serif text-[15px] leading-relaxed text-ink-2">“{quote}”</blockquote>
      {(source || meta) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[12px] text-muted">
          {source && <span>{source}</span>}
          {meta}
        </div>
      )}
    </article>
  );
}

export function EmptyState({ title, description, action, className }: {
  title: string; description?: string; action?: ReactNode; className?: string;
}) {
  return (
    <div className={cn(
      "grid place-items-center gap-3 rounded-2xl border border-dashed border-line-strong bg-surface/60 px-6 py-10 text-center",
      className,
    )}>
      <span className="grid size-10 place-items-center rounded-xl bg-surface-2 text-faint">
        <Inbox className="size-5" aria-hidden="true" />
      </span>
      <div className="grid gap-1">
        <strong className="text-[15px] font-semibold text-ink">{title}</strong>
        {description && <p className="text-[13px] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function ErrorState({ title, description, onRetry, className }: {
  title: string; description?: string; onRetry?: () => void; className?: string;
}) {
  return (
    <div className={cn(
      "flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-danger/35 bg-danger-soft px-5 py-4",
      className,
    )} role="alert">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
        <div className="grid gap-1">
          <strong className="text-[14px] font-semibold text-ink">{title}</strong>
          {description && <p className="text-[12px] text-ink-2">{description}</p>}
        </div>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry}
          className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-danger/40 bg-surface px-3 text-[13px] font-semibold text-ink hover:border-danger/60">
          <RefreshCw className="size-3.5" aria-hidden="true" />重试
        </button>
      )}
    </div>
  );
}

export function InfoBanner({ tone = "info", children, className }: {
  tone?: "info" | "warn" | "success"; children: ReactNode; className?: string;
}) {
  const palette = tone === "warn" ? "border-warn/30 bg-warn-soft text-warn"
    : tone === "success" ? "border-success/30 bg-success-soft text-success"
      : "border-info/30 bg-info-soft text-info";
  return (
    <div className={cn("flex items-start gap-2.5 rounded-xl border px-4 py-3 text-[13px] leading-relaxed", palette, className)}>
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="text-ink-2">{children}</div>
    </div>
  );
}
