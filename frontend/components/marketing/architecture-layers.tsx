"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/ui/cn";

const layers = [
  {
    index: "01",
    title: "交互层",
    label: "NEXT.JS",
    detail: "导入、画像、岗位分析、报告、对话与评测工作台。",
    focus: "负责展示与交互，通过 HTTP 访问服务层，不直接连接数据库。",
    items: ["证据导入与画像工作区", "岗位匹配、排期与报告", "对话引用与评测页面"],
  },
  {
    index: "02",
    title: "服务层",
    label: "FASTAPI + MCP",
    detail: "HTTP 与 MCP 共用业务服务、校验逻辑与数据权限。",
    focus: "统一入口层：HTTP 接口与 MCP 工具复用同一套业务服务和权限校验。",
    items: ["FastAPI 路由与请求校验", "MCP 工具与令牌 Scope", "共享业务服务与审计"],
  },
  {
    index: "03",
    title: "决策层",
    label: "DOMAIN + LANGGRAPH",
    detail: "画像构建、JD 对照、版本化报告与意图分流对话。",
    focus: "把证据转成可解释的决策：画像条目、岗位对照与版本化产出。",
    items: ["画像与 Evidence 引用", "岗位要求对照与缺口", "LangGraph 有限条件路由"],
  },
  {
    index: "04",
    title: "数据层",
    label: "POSTGRESQL + QDRANT",
    detail: "PostgreSQL 是真相源；Qdrant 是可重建的用户隔离检索索引。",
    focus: "真相源与检索索引分离：索引可重建，用户数据按所有权隔离。",
    items: ["PostgreSQL 业务事实", "Qdrant 用户隔离检索", "导出、删除与审计记录"],
  },
] as const;

/** Interactive four-layer stack: click or hover a layer to inspect its focus. */
export function ArchitectureLayers() {
  const [active, setActive] = useState(0);
  const current = layers[active];

  return (
    <div className="grid grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] items-start gap-5">
      <div className="flex flex-col gap-3" role="group" aria-label="四层结构">
        {layers.map((layer, index) => {
          const selected = index === active;
          return (
            <button
              key={layer.index}
              type="button"
              aria-pressed={selected}
              onClick={() => setActive(index)}
              onMouseEnter={() => setActive(index)}
              className={cn(
                "group flex w-full items-start gap-4 rounded-[18px] border p-5 text-left transition-[border-color,background-color] duration-200 ease-[var(--ease)]",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                selected
                  ? "border-brand-line bg-surface shadow-[inset_0_1px_0_rgba(242,236,223,0.06)]"
                  : "border-line bg-surface/60 hover:border-line-strong hover:bg-surface",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 font-mono text-[11px] tracking-[0.14em]",
                  selected ? "text-brand" : "text-muted",
                )}
              >
                {layer.index}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline justify-between gap-2">
                  <strong className="font-sans text-[17px] font-semibold text-ink">{layer.title}</strong>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                    {layer.label}
                  </span>
                </span>
                <span className="mt-1.5 block text-sm leading-relaxed text-ink-2">{layer.detail}</span>
              </span>
              <ArrowUpRight
                className={cn(
                  "mt-1 size-4 shrink-0 transition-[color,transform] duration-200",
                  selected ? "text-brand" : "text-faint group-hover:text-muted",
                )}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>

      <aside
        className="sticky top-24 rounded-[20px] border border-line bg-surface p-6 shadow-[inset_0_1px_0_rgba(242,236,223,0.06)]"
        aria-label={`${current.title}职责`}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            LAYER FOCUS
          </span>
          <Badge tone="paper">{current.index} / 04</Badge>
        </div>
        <div className="mt-5 font-mono text-[56px] font-semibold leading-none tracking-[-0.04em] text-ink">
          {current.index}
        </div>
        <h3 className="m-0 mt-5 font-sans text-[20px] font-semibold text-ink">{current.title}</h3>
        <p className="m-0 mt-2 text-sm leading-relaxed text-ink-2">{current.focus}</p>
        <ul className="m-0 mt-5 grid list-none gap-2.5 border-t border-line p-0 pt-5">
          {current.items.map((item) => (
            <li key={item} className="flex items-start gap-2.5 text-sm text-ink-2">
              <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
