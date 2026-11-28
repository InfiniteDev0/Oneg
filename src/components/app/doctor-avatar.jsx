"use client";

// A doctor's face: their photo when one was added, else their initials ("Dr" left out).
// The size and type size come from className (size-7 text-[11px] by default).

import { cn } from "@/lib/utils";

export const doctorInitials = (name = "") =>
  name
    .replace(/^(dr|dkt|dr\.)\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export function DoctorAvatar({ doc, className }) {
  const base = cn("grid size-7 shrink-0 place-items-center overflow-hidden rounded-full bg-foreground/[0.08] text-[11px] font-semibold", className);
  // eslint-disable-next-line @next/next/no-img-element -- a data: URL kept in the browser
  if (doc?.photo) return <img src={doc.photo} alt="" className={cn(base, "object-cover")} />;
  return <span className={base}>{doctorInitials(doc?.name)}</span>;
}
