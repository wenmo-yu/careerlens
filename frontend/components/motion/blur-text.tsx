"use client";

import * as React from "react";
import { createElement } from "react";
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
          key={`${token}-${index}`}
          className="inline-block"
          initial={reduced ? false : { opacity: 0, y: 12, filter: "blur(8px)" }}
          whileInView={reduced ? undefined : { opacity: 1, y: 0, filter: "blur(0px)" }}
          animate={reduced ? { opacity: 1, y: 0, filter: "blur(0px)" } : undefined}
          viewport={{ once: true, margin: "-60px" }}
          transition={{
            duration: reduced ? 0 : DURATION.reveal,
            ease: EASE_SIGNAL,
            delay: reduced ? 0 : delay + index * stagger,
          }}
        >
          {token}
        </motion.span>
      );
    }),
  );
}
