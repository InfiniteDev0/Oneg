"use client";

// A doctor in My doctors, added or changed: their name, what they do, where, and when they see
// patients (each weekday on or off, from a time to a time). Saved doctors from search come with
// all of this; a doctor added by hand starts on weekdays, 9 to 5.

import { useEffect, useState } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { DEFAULT_HOURS } from "@/lib/my-doctors";
import { TimePick } from "./event-dialog";

const FIELD = "h-10 w-full rounded-lg bg-foreground/[0.05] px-3 text-sm outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring";
// Monday first, as surgeries list them
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const weekday = (d, lang) => new Date(2026, 10, 1 + d).toLocaleDateString(lang, { weekday: "long" }); // 1 Nov 2026 is a Sunday

export function DoctorDialog({ open, initial, lang, t, onClose, onSave, onRemove }) {
  const d = t.doctors.dialog;
  const [form, setForm] = useState({ name: "", specialty: "", place: "", hours: DEFAULT_HOURS });
  useEffect(() => {
    if (open) setForm({ name: "", specialty: "", place: "", hours: DEFAULT_HOURS, ...initial });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setDay = (day, range) => {
    const hours = { ...form.hours };
    if (range) hours[day] = [range];
    else delete hours[day];
    set({ hours });
  };
  const save = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    onSave(form);
    onClose();
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/40 duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Popup className="fixed start-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl bg-white text-foreground shadow-2xl outline-none duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 rtl:translate-x-1/2 dark:bg-[oklch(0.222_0.004_84.4)]">
          <form onSubmit={save} className="flex min-h-0 flex-col">
            <div className="scrollbar-pill flex min-h-0 flex-col gap-4 overflow-y-auto p-6">
              <div className="flex items-start justify-between gap-4">
                <DialogPrimitive.Title className="text-lg font-semibold">{initial?.id ? d.editTitle : d.newTitle}</DialogPrimitive.Title>
                <DialogPrimitive.Close aria-label={d.cancel} className="grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground">
                  <X className="size-4" />
                </DialogPrimitive.Close>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-foreground/80">{d.name}</span>
                <input autoFocus value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder={d.namePh} className={FIELD} />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-foreground/80">{d.specialty}</span>
                  <input value={form.specialty} onChange={(e) => set({ specialty: e.target.value })} placeholder={d.specialtyPh} className={FIELD} />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-foreground/80">{d.place}</span>
                  <input value={form.place} onChange={(e) => set({ place: e.target.value })} placeholder={d.placePh} className={FIELD} />
                </label>
              </div>

              {/* when they see patients: each day on or off, from – to */}
              <div className="flex flex-col gap-1">
                <span className="text-[13px] font-medium text-foreground/80">{d.hours}</span>
                {ORDER.map((day) => {
                  const range = form.hours[day]?.[0];
                  return (
                    <div key={day} className="flex h-10 items-center gap-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={!!range}
                        onClick={() => setDay(day, range ? null : [540, 1020])}
                        className="flex w-36 shrink-0 cursor-pointer items-center gap-2.5 text-start text-sm"
                      >
                        <span className={cn("flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors", range ? "justify-end bg-foreground" : "justify-start bg-foreground/20")}>
                          <span className="size-4 rounded-full bg-background shadow" />
                        </span>
                        {weekday(day, lang)}
                      </button>
                      {range ? (
                        <span className="flex items-center gap-1">
                          <TimePick h={Math.floor(range[0] / 60)} m={range[0] % 60} lang={lang} onPick={(h, m) => setDay(day, [h * 60 + m, Math.max(range[1], h * 60 + m + 15)])} />
                          <span className="text-muted-foreground">–</span>
                          <TimePick h={Math.floor(range[1] / 60)} m={range[1] % 60} lang={lang} after={range[0]} onPick={(h, m) => setDay(day, [range[0], h * 60 + m])} />
                        </span>
                      ) : (
                        <span className="text-sm text-muted-foreground">{d.closed}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-6 py-3.5">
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
              <button type="submit" disabled={!form.name.trim()} className="h-8 cursor-pointer rounded-lg bg-foreground px-4 text-[13px] font-semibold text-background transition-opacity disabled:cursor-default disabled:opacity-30">
                {d.save}
              </button>
            </div>
          </form>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
