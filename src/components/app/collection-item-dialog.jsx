"use client";

// One of your own in Collections (a hospital, a university, a book, a course), added or changed:
// its name, a line about it (where, the programme, the author, who runs it), and a link if it
// has one. Things saved from Oneg's own pages come with all this already.

import { useEffect, useState } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { gooeyToast } from "goey-toast";
import { upsertSaved } from "@/lib/collections";

const FIELD = "h-10 w-full rounded-lg bg-foreground/[0.05] px-3 text-sm outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring";
const isLink = (s) => !s || /^https:\/\/\S+$/i.test(s.trim());

export function ItemDialog({ open, initial, t, onClose, onRemove }) {
  const d = t.item;
  const [form, setForm] = useState({ name: "", sub: "", href: "" });
  useEffect(() => {
    if (open) setForm({ name: initial?.name ?? "", sub: initial?.sub ?? "", href: initial?.href ?? "" });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const type = initial?.type ?? "hospital";
  // a category of your own takes plain words: a name, a note, a link
  const kind = type.startsWith("cat:") ? "custom" : type;
  const title = initial?.id ? d.editTitle : kind === "custom" ? t.addTo.replace("{name}", initial?.catName ?? "") : t.addWhat[type];
  const linkOk = isLink(form.href);
  const canSave = form.name.trim() && linkOk;
  const save = (e) => {
    e.preventDefault();
    if (!canSave) return;
    upsertSaved({ id: initial?.id, type, ...form });
    if (!initial?.id) gooeyToast.success(t.saved, { description: form.name.trim() });
    onClose();
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/40 duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Popup className="fixed start-1/2 top-1/2 z-50 w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl bg-white text-foreground shadow-2xl outline-none duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 rtl:translate-x-1/2 dark:bg-[oklch(0.222_0.004_84.4)]">
          <form onSubmit={save}>
            <div className="flex flex-col gap-4 p-6">
              <div className="flex items-start justify-between gap-4">
                <DialogPrimitive.Title className="text-lg font-semibold">{title}</DialogPrimitive.Title>
                <DialogPrimitive.Close aria-label={d.cancel} className="grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground">
                  <X className="size-4" />
                </DialogPrimitive.Close>
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-foreground/80">{d.name}</span>
                <input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={d.namePh[kind]} className={FIELD} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-foreground/80">{d.sub[kind]}</span>
                <input value={form.sub} onChange={(e) => setForm({ ...form, sub: e.target.value })} placeholder={d.subPh[kind]} className={FIELD} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-foreground/80">{d.link}</span>
                <input
                  value={form.href}
                  onChange={(e) => setForm({ ...form, href: e.target.value })}
                  placeholder="https://…"
                  dir="ltr"
                  inputMode="url"
                  aria-invalid={!linkOk || undefined}
                  className={`${FIELD} ${linkOk ? "" : "text-red-500"}`}
                />
                {!linkOk && <span className="text-xs text-red-500">{d.linkBad}</span>}
              </label>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-border px-6 py-3.5">
              {initial?.id && (
                <button
                  type="button"
                  onClick={() => {
                    onRemove(initial.id);
                    onClose();
                  }}
                  className="me-auto cursor-pointer text-[13px] font-medium text-red-500/80 transition-colors hover:text-red-500"
                >
                  {d.remove}
                </button>
              )}
              <button type="button" onClick={onClose} className="h-8 cursor-pointer rounded-lg px-3 text-[13px] text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground">
                {d.cancel}
              </button>
              <button type="submit" disabled={!canSave} className="h-8 cursor-pointer rounded-lg bg-foreground px-4 text-[13px] font-semibold text-background transition-opacity disabled:cursor-default disabled:opacity-30">
                {d.save}
              </button>
            </div>
          </form>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
