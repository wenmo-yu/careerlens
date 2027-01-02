"use client";

import * as React from "react";
import { createElement, useSyncExternalStore } from "react";
import { motion } from "motion/react";
import { useMotionReduced } from "@/lib/hooks/use-reduced-motion";
import { DURATION, EASE_SIGNAL } from "@/lib/motion/presets";
import { cn } from "@/lib/ui/cn";

/**
 * Deterministic mixed CJK/Latin tokenizer: CJK grouped in 1–2 character
 * chunks, Latin/digits as words, whitespace and punctuation preserved.
 * Deterministic output keeps SSR and client hydration identical.
 */
const TOKEN_RE = /[\u4e00-\u9fff]{1,2}|[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*|\s+|[^\s\u4e00-\u9fffA-Za-z0-9]+/g;

/** 水合后为 true：SSR 水合完成的可靠信号，不经过 effect/setState。 */
const noopSubscribe = () => () => {};
function useMounted() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

type BlurTextProps = {
  text: string;
  className?: string;
  /** Seconds before the first chunk starts. */
  delay?: number;
  /** Seconds between chunks (default 0.035). */
  stagger?: number;
  as?: "h1" | "h2" | "h3" | "p" | "span" | "div";
};

/** Word-level blur/rise headline reveal (opacity + 8px rise + blur 8→0). */
export function BlurText({ text, className, delay = 0, stagger = 0.035, as = "span" }: BlurTextProps) {
  const reduced = useMotionReduced();
  // SSR 与无 JS 时标题默认可见（opacity:1）；水合后再重挂载一次，
  // 让入场动画只在 JS 可用时应用，避免静态导出后标题一直 opacity:0。
  const mounted = useMounted();
  const entrance = mounted && !reduced;
  const tokens = text.match(TOKEN_RE) ?? [text];

  return createElement(
    as,
    { className: cn("inline", className) },
    tokens.map((token, index) => {
      if (/^\s+$/.test(token)) {
        return (
          <span key={`space-${index}`} className="whitespace-pre">
            {token}
          </span>
        );
      }
      return (
        <motion.span
          key={`${entrance ? "in" : "ssr"}-${token}-${index}`}
          className="inline-block"
          initial={entrance ? { opacity: 0, y: 12, filter: "blur(8px)" } : false}
          whileInView={entrance ? { opacity: 1, y: 0, filter: "blur(0px)" } : undefined}
          viewport={{ once: true, margin: "-60px" }}
          transition={{
            duration: entrance ? DURATION.reveal : 0,
            ease: EASE_SIGNAL,
            delay: entrance ? delay + index * stagger : 0,
          }}
        >
          {token}
        </motion.span>
      );
    }),
  );
}
