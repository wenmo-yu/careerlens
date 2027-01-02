"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/ui/cn";

/** 复制并给出明确结果：剪贴板 API 不可用时降级为 execCommand，仍失败才报错。 */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 非 HTTPS 或剪贴板权限被拒时的手动降级路径。
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** Terminal-style command block with a copy action and toast feedback. */
export function CopyCommand({
  command,
  meta,
  trailing,
  className,
}: {
  command: string;
  meta: string;
  trailing?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (await copyText(command)) {
      setCopied(true);
      toast.success("已复制命令");
      window.setTimeout(() => setCopied(false), 1600);
    } else {
      toast.error("复制失败，请手动选择命令");
    }
  }

  return (
    <div
      data-theme-scope="dark"
      className={cn(
        "overflow-hidden rounded-[18px] border border-line bg-[#0d0c0a] shadow-[inset_0_1px_0_var(--inset-hairline),0_16px_40px_rgba(0,0,0,0.35)]",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2" aria-hidden="true">
          <span className="size-2.5 rounded-full bg-[#ff5f57]" />
          <span className="size-2.5 rounded-full bg-[#febc2e]" />
          <span className="size-2.5 rounded-full bg-[#28c840]" />
        </div>
        <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted">{meta}</span>
        <div className="flex items-center gap-2">
          {trailing && <span className="font-mono text-xs tracking-[0.1em] text-faint">{trailing}</span>}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={handleCopy}
            aria-label="复制命令"
          >
            {copied ? <Check className="text-lime" aria-hidden="true" /> : <Copy aria-hidden="true" />}
          </Button>
        </div>
      </div>
      <pre className="m-0 overflow-x-auto px-5 py-5 font-mono text-[13px] leading-[1.9] text-ink-2">
        <code>{command}</code>
      </pre>
    </div>
  );
}
