"use client";

// The Oneg Health Care card's face, in its tier's finish (the beui Card Folder's artwork: cropped
// contour rings from the top corner, a soft light, the chip; Oneg's word and the tier on it):
//   black (Standard), bronze, silver, gold, platinum

import { DigitSwap } from "@/components/motion/digit-swap";

const RINGS = Array.from({ length: 18 }, (_, i) => 72 + i * 24);

export const FINISH = {
  black: { bg: "linear-gradient(135deg,#383a38 0%,#202120 48%,#111211 100%)", ink: "#ffffff", ring: "#ffffff", swatch: "#1f201f" },
  bronze: { bg: "linear-gradient(135deg,#c98a55 0%,#8c5a2f 50%,#4f3018 100%)", ink: "#fff7ef", ring: "#ffe2c4", swatch: "#a86b3c" },
  silver: { bg: "linear-gradient(135deg,#eef0f2 0%,#b7bcc2 48%,#7d848b 100%)", ink: "#1c1f22", ring: "#ffffff", swatch: "#c0c5ca" },
  gold: { bg: "linear-gradient(135deg,#f6dc8a 0%,#d4ab3a 48%,#8f6b12 100%)", ink: "#2a2006", ring: "#fff6d6", swatch: "#d9b146" },
  platinum: { bg: "linear-gradient(135deg,#f4f5f6 0%,#c9d1d8 45%,#8c99a5 100%)", ink: "#15202b", ring: "#ffffff", swatch: "#cbd3da" },
};

export function CardArt({ tier, tierLabel, name, number, detailsVisible, healthLabel }) {
  const f = FINISH[tier] ?? FINISH.black;
  const groups = number.match(/.{1,4}/g) ?? [];
  const masked = `•••• •••• •••• ${number.slice(-4)}`;
  return (
    <span className="relative block h-full w-full overflow-hidden" style={{ background: f.bg, color: f.ink }}>
      <svg aria-hidden="true" viewBox="0 0 640 404" className="absolute inset-0 h-full w-full">
        {RINGS.map((r, i) => (
          <circle key={r} cx="-20" cy="-28" r={r} fill="none" stroke={f.ring} strokeOpacity={0.3 - i * 0.0085} strokeWidth="1.5" />
        ))}
      </svg>
      <span className="absolute inset-0 bg-[radial-gradient(circle_at_78%_8%,rgb(255_255_255/0.14),transparent_32%)]" />

      {/* the tier and the holder, then the number */}
      <span className="absolute top-[8%] left-[6%] flex flex-col gap-2">
        <span className="text-[11px] font-semibold tracking-[0.22em] uppercase opacity-70">{tierLabel}</span>
        <span className="text-[11px] font-medium tracking-[0.18em] uppercase opacity-55">{name}</span>
        <DigitSwap
          value={detailsVisible ? groups.join(" ") : masked}
          animationKey={detailsVisible ? "revealed" : "masked"}
          direction={detailsVisible ? "up" : "down"}
          suffixLength={4}
          glyphClassName="opacity-80"
          suffixClassName="opacity-100"
          className="font-mono text-xs tracking-[0.13em]"
        />
      </span>

      {/* the chip */}
      <span className="absolute top-[8%] right-[7%] h-[20%] w-[13%] overflow-hidden rounded-[18%] border border-black/30 bg-[linear-gradient(135deg,#f2f0ea_0%,#b9b7b1_45%,#e4e1d9_100%)]">
        <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-black/30" />
        <span className="absolute inset-x-0 top-1/3 h-px bg-black/30" />
        <span className="absolute inset-x-0 bottom-1/3 h-px bg-black/30" />
        <span className="absolute top-1/2 left-0 h-[34%] w-[28%] -translate-y-1/2 rounded-r-[35%] border border-l-0 border-black/30" />
        <span className="absolute top-1/2 right-0 h-[34%] w-[28%] -translate-y-1/2 rounded-l-[35%] border border-r-0 border-black/30" />
      </span>

      {/* Oneg, and what it's for */}
      <span className="absolute bottom-[9%] left-[6%] flex flex-col">
        <span className="text-lg font-semibold tracking-[-0.03em]">Oneg</span>
        <span className="text-[10px] font-medium tracking-[0.16em] uppercase opacity-60">{healthLabel}</span>
      </span>
    </span>
  );
}
