"use client";

// A number that rolls when it changes, with the Time scrubber's digits (bencho.dev, MIT): each
// digit a strip of 0–9 sliding through a window that fades at its top and bottom, smearing a
// little as it goes (globals.css, "Time scrubber"). Anything that isn't a digit ("KES", the
// thousands comma, a sign) just sits in line.
//
// Digits are keyed from the right, so the ones column stays the ones column when a number gains
// a digit (4,350 → 12,350): only what changed rolls.

import { Digit } from "./time-scrubber";

export function RollNumber({ value, className }) {
  const text = String(value);
  return (
    <span className={className} aria-label={text}>
      <span aria-hidden="true" className="inline-flex items-baseline whitespace-pre tabular-nums">
        {Array.from(text).map((c, i) => {
          const key = text.length - i;
          return /\d/.test(c) ? <Digit key={`d${key}`} d={c} /> : <span key={`c${key}${c}`}>{c}</span>;
        })}
      </span>
    </span>
  );
}
