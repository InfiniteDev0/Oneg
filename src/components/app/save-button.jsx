"use client";

// Save to Collections, wherever something can be kept (a topic, a university, a hospital…): a
// bookmark that fills once it's kept. Saving says so with a way to Collections; unsaving can be
// undone. `item`: { type, key, name, sub, href }. Looks: "icon" (just the bookmark) or "pill".

import { useRouter } from "next/navigation";
import { gooeyToast } from "goey-toast";
import { Bookmark } from "lucide-react";
import { cn } from "@/lib/utils";
import { readSaved, restore, savedId, toggleSaved, useSaved } from "@/lib/collections";

export function SaveButton({ item, t, lang, look = "icon", className }) {
  const router = useRouter();
  const saved = useSaved().some((x) => x.id === savedId(item.type, item.key));

  const toggle = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const before = readSaved().find((x) => x.id === savedId(item.type, item.key));
    const now = toggleSaved(item);
    if (now) {
      gooeyToast.success(t.saved, {
        description: item.name,
        action: { label: t.open, successLabel: t.open, onClick: () => router.push(`/${lang}/app/collections`) },
      });
    } else {
      gooeyToast(t.removed, { description: item.name, action: { label: t.undo, successLabel: t.restored, onClick: () => restore(before) } });
    }
  };

  const label = saved ? t.unsave : t.save;
  if (look === "pill")
    return (
      <button
        type="button"
        onClick={toggle}
        aria-pressed={saved}
        className={cn(
          "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors",
          saved ? "bg-rose-500 text-white hover:bg-rose-600" : "bg-black/25 text-white hover:bg-black/40",
          className
        )}
      >
        <Bookmark className="size-4" fill={saved ? "currentColor" : "none"} />
        {saved ? t.savedShort : t.save}
      </button>
    );
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={saved}
      aria-label={label}
      title={label}
      className={cn(
        "grid size-8 shrink-0 cursor-pointer place-items-center rounded-full transition-colors hover:bg-foreground/[0.06]",
        saved ? "text-rose-500" : "text-muted-foreground hover:text-foreground",
        className
      )}
    >
      <Bookmark className="size-4.5" fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
