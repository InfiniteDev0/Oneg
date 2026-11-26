"use client";

// beui's DigitSwap (MIT, beui.dev/components/motion/digit-swap), ported to JS: fixed-slot digits
// and mask glyphs that roll when their value changes.
//
// Each slot holds an invisible in-flow copy of its character, so the slot has a real text baseline
// (it lines up with neighbouring text) and punctuation keeps its natural width. Digits use a fixed
// 1ch slot so rolls never jitter. Slots clip with clip-path, which, unlike overflow: hidden, leaves
// the baseline alone.

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { EASE_OUT } from "@/lib/ease";
import { cn } from "@/lib/utils";

const GLYPH_VARIANTS = {
  enter: ({ direction, reduceMotion }) => ({
    opacity: 0,
    transform: reduceMotion ? "none" : `translateY(${direction === "up" ? "45%" : "-45%"})`,
  }),
  visible: { opacity: 1, transform: "translateY(0%)" },
  exit: ({ direction, reduceMotion }) => ({
    opacity: 0,
    transform: reduceMotion ? "none" : `translateY(${direction === "up" ? "-45%" : "45%"})`,
  }),
};

/**
 * value: the digits or mask; animationKey replays every glyph even when characters don't change;
 * direction: "up" | "down"; suffixLength: how many final characters take suffixClassName.
 */
export function DigitSwap({ value, animationKey, direction = "up", duration = 0.18, stagger = 0.006, suffixLength = 0, className, glyphClassName, suffixClassName }) {
  const reduceMotion = useReducedMotion() ?? false;
  const text = String(value);
  const suffixStart = Math.max(0, text.length - Math.max(0, suffixLength));
  const motionContext = { direction, reduceMotion };
  const glyphs = Array.from(text, (character, position) => ({ character, id: `glyph-${position}`, position }));

  return (
    <span data-slot="digit-swap" data-direction={direction} className={cn("inline-flex items-baseline whitespace-nowrap", className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="inline-flex items-baseline">
        {glyphs.map(({ character, id, position }) => {
          if (character === " ") return <span key={id} className="inline-block w-[0.7ch]" />;
          const glyphKey = animationKey === undefined ? `${id}-${character}` : `${id}-${character}-${animationKey}`;
          return (
            <span
              key={id}
              data-slot="digit-swap-glyph"
              className={cn("relative inline-block h-[1.1em] shrink-0 leading-[1.1em] [clip-path:inset(0)]", /\d/.test(character) && "w-[1ch] text-center")}
            >
              <span className="invisible">{character}</span>
              <AnimatePresence initial={false} custom={motionContext}>
                <motion.span
                  key={glyphKey}
                  custom={motionContext}
                  variants={GLYPH_VARIANTS}
                  initial="enter"
                  animate="visible"
                  exit="exit"
                  transition={{ duration: reduceMotion ? Math.min(duration, 0.12) : duration, delay: reduceMotion ? 0 : position * stagger, ease: EASE_OUT }}
                  className={cn("absolute inset-0 flex items-center justify-center leading-none", glyphClassName, position >= suffixStart ? suffixClassName : undefined)}
                >
                  {character}
                </motion.span>
              </AnimatePresence>
            </span>
          );
        })}
      </span>
    </span>
  );
}
