"use client";

// A doctor in My doctors, added or changed. A new one two ways:
//   Find on Oneg  search Oneg's doctors as the search page does (name or specialty, its
//                 filters), with Lara finding one while doctors join
//   Add my own    your own physician or therapist: their name, what they do, where, and when
//                 they see patients (each weekday on or off, from a time to a time; weekdays 9 to 5
//                 to start)

import { useEffect, useState } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { gooeyToast } from "goey-toast";
import { Camera, Check, ChevronDown, Plus, Search as SearchIcon, Stethoscope, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { DEFAULT_HOURS, photoFrom } from "@/lib/my-doctors";
import { DoctorAvatar } from "@/components/app/doctor-avatar";
import { OPEN_LARA } from "@/components/lara/lara-chat";
import { areaLabel, describeFilters, emptyFilters, ProviderEmpty, ProviderFilters } from "../search-providers";
import { TimePick } from "./event-dialog";

const FIELD = "h-10 w-full rounded-lg bg-foreground/[0.05] px-3 text-sm outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring";
// Monday first, as surgeries list them
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const weekday = (d, lang) => new Date(2026, 10, 1 + d).toLocaleDateString(lang, { weekday: "long" }); // 1 Nov 2026 is a Sunday

// What they do, picked from a list: the search page's specialties, then therapists and other
// carers; a word to narrow it; "Something else…" to type one that isn't there
const THERAPISTS = ["physio", "counselling", "psychology", "nutrition", "speech", "occupational", "nursing", "pharmacist"];
function SpecialtyPick({ value, onPick, d, specialties = {} }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [typing, setTyping] = useState(false);
  const choices = [...Object.values(specialties), ...THERAPISTS.map((k) => d.roles[k])];
  const q = query.trim().toLowerCase();
  const shown = q ? choices.filter((c) => c.toLowerCase().includes(q)) : choices;
  const close = (next) => {
    setOpen(next);
    if (!next) {
      setQuery("");
      setTyping(false);
    }
  };
  const pick = (v) => {
    onPick(v);
    close(false);
  };
  return (
    <Popover open={open} onOpenChange={close}>
      <PopoverTrigger
        render={
          <button type="button" className={cn(FIELD, "flex cursor-pointer items-center gap-2 text-start")}>
            <span className={cn("min-w-0 flex-1 truncate", !value && "text-muted-foreground/60")}>{value || d.specialtyPick}</span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
          </button>
        }
      />
      <PopoverContent align="start" sideOffset={6} className="w-(--anchor-width) min-w-60 gap-1 p-1.5">
        {typing ? (
          // something not in the list, typed
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && query.trim()) {
                e.preventDefault();
                pick(query.trim().slice(0, 80));
              }
              if (e.key === "Escape") setTyping(false);
            }}
            placeholder={d.specialtyOwn}
            className="h-9 rounded-md bg-foreground/[0.05] px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        ) : (
          <>
            <label className="flex h-9 items-center gap-2 rounded-md bg-foreground/[0.05] px-2.5">
              <SearchIcon className="size-3.5 shrink-0 text-muted-foreground" />
              <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={d.specialtyFind} className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/60" />
            </label>
            <div className="scrollbar-pill flex max-h-60 flex-col gap-0.5 overflow-y-auto">
              {value && (
                <button type="button" onClick={() => pick("")} className="flex cursor-pointer items-center rounded-md px-2.5 py-1.5 text-start text-sm text-muted-foreground transition-colors hover:bg-foreground/[0.06]">
                  {d.specialtyNone}
                </button>
              )}
              {shown.map((c) => (
                <button key={c} type="button" onClick={() => pick(c)} className={cn("flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-start text-sm transition-colors hover:bg-foreground/[0.06]", c === value && "bg-foreground/[0.06] font-medium")}>
                  <span className="min-w-0 flex-1 truncate">{c}</span>
                  {c === value && <Check className="size-3.5 shrink-0" />}
                </button>
              ))}
            </div>
            <div className="h-px bg-border" />
            <button
              type="button"
              onClick={() => (q && shown.length === 0 ? pick(query.trim().slice(0, 80)) : setTyping(true))}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-start text-sm text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
            >
              <Plus className="size-3.5" />
              {q && shown.length === 0 ? d.specialtyUse.replace("{text}", query.trim()) : d.specialtyOther}
            </button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

// Find on Oneg: the search page's doctor search (name or specialty, its filters, and Lara while
// Oneg's doctors join), in the dialog
function FindDoctor({ search, query, onQuery, filters, onFilters, onAsk, d }) {
  return (
    <div className="flex flex-col gap-3">
      <label className="flex h-10 items-center gap-2 rounded-lg bg-foreground/[0.05] px-3 focus-within:ring-2 focus-within:ring-ring">
        <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
        <input
          autoFocus
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), onAsk())}
          placeholder={d.findPh}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/60"
        />
      </label>
      <div className="scrollbar-none -mx-1 flex items-center gap-1.5 overflow-x-auto px-1">
        <ProviderFilters tab="doctors" filters={filters} onChange={onFilters} s={search} />
      </div>
      <ProviderEmpty tab="doctors" icon={<Stethoscope />} s={search} onAsk={onAsk} />
    </div>
  );
}

export function DoctorDialog({ open, initial, lang, t, search, onClose, onSave, onRemove }) {
  const d = t.doctors.dialog;
  const [form, setForm] = useState({ name: "", specialty: "", place: "", hours: DEFAULT_HOURS });
  // a new doctor: found on Oneg, or one of your own; a saved one opens on their details
  const [way, setWay] = useState("find");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(emptyFilters);
  useEffect(() => {
    if (!open) return;
    setForm({ name: "", specialty: "", place: "", hours: DEFAULT_HOURS, ...initial });
    setWay(initial?.id || initial?.name || !search ? "own" : "find");
    setQuery("");
    setFilters(emptyFilters());
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // as the search page asks: "Find me a doctor near {place}{needs}"
  const askLara = () => {
    const p = search.providers;
    const needs = [describeFilters("doctors", filters, search), query.trim()].filter(Boolean).join(", ");
    const ask = p.ask.doctors
      .replace("{place}", areaLabel(filters.area, p))
      .replace("{needs}", needs ? p.needs.replace("{list}", needs) : "")
      .trim();
    onClose();
    window.dispatchEvent(new CustomEvent(OPEN_LARA, { detail: { ask } }));
  };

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

              {/* Find on Oneg | Add my own */}
              {!initial?.id && search && (
                <div role="tablist" className="flex rounded-md bg-foreground/[0.06] p-0.5">
                  {[
                    ["find", d.find],
                    ["own", d.own],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={way === key}
                      onClick={() => setWay(key)}
                      className={cn(
                        "flex-1 cursor-pointer rounded-[5px] py-1.5 text-[13px] font-medium transition-colors",
                        way === key ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {way === "find" ? (
                <FindDoctor search={search} query={query} onQuery={setQuery} filters={filters} onFilters={setFilters} onAsk={askLara} d={d} />
              ) : (
              <>
              {/* their photo: picked (made small to keep in the browser), changed or taken away */}
              <div className="flex items-center gap-4">
                <DoctorAvatar doc={{ name: form.name, photo: form.photo }} className="size-16 text-lg" />
                <div className="flex flex-col items-start gap-1.5">
                  <span className="text-[13px] font-medium text-foreground/80">{d.photo}</span>
                  <div className="flex items-center gap-1">
                    <label className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-foreground/[0.06] px-3 text-[13px] font-medium transition-colors hover:bg-foreground/[0.1] focus-within:ring-2 focus-within:ring-ring">
                      <Camera className="size-3.5 text-muted-foreground" />
                      {form.photo ? d.changePhoto : d.addPhoto}
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          const photo = await photoFrom(file);
                          if (photo) set({ photo });
                          else gooeyToast.error(d.photoFailed);
                        }}
                      />
                    </label>
                    {form.photo && (
                      <button type="button" onClick={() => set({ photo: undefined })} className="h-8 cursor-pointer rounded-md px-2.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground">
                        {d.removePhoto}
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-foreground/80">{d.name}</span>
                <input autoFocus value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder={d.namePh} className={FIELD} />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-foreground/80">{d.specialty}</span>
                  <SpecialtyPick value={form.specialty} onPick={(specialty) => set({ specialty })} d={d} specialties={search?.providers?.specialties} />
                </div>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-foreground/80">{d.place}</span>
                  <input value={form.place} onChange={(e) => set({ place: e.target.value })} placeholder={d.placePh} className={FIELD} />
                </label>
              </div>

              {/* optional: years of experience, the consultation fee (KES, from – to), online too */}
              <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-foreground/80">{d.years}</span>
                  <input type="number" inputMode="numeric" min={0} max={70} value={form.years ?? ""} onChange={(e) => set({ years: e.target.value })} placeholder="0" className={FIELD} />
                </label>
                <div className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-foreground/80">{d.fee}</span>
                  <span className="flex items-center gap-2">
                    <input type="number" inputMode="numeric" min={0} value={form.feeFrom ?? ""} onChange={(e) => set({ feeFrom: e.target.value })} placeholder={d.feeFrom} aria-label={d.feeFrom} className={FIELD} />
                    <span className="text-muted-foreground">–</span>
                    <input type="number" inputMode="numeric" min={0} value={form.feeTo ?? ""} onChange={(e) => set({ feeTo: e.target.value })} placeholder={d.feeTo} aria-label={d.feeTo} className={FIELD} />
                  </span>
                </div>
              </div>
              <button type="button" role="switch" aria-checked={!!form.online} onClick={() => set({ online: !form.online })} className="flex w-fit cursor-pointer items-center gap-2.5 text-start text-sm">
                <span className={cn("flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors", form.online ? "justify-end bg-foreground" : "justify-start bg-foreground/20")}>
                  <span className="size-4 rounded-full bg-background shadow" />
                </span>
                {d.online}
              </button>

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
              </>
              )}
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
              {way === "own" && (
                <button type="submit" disabled={!form.name.trim()} className="h-8 cursor-pointer rounded-lg bg-foreground px-4 text-[13px] font-semibold text-background transition-opacity disabled:cursor-default disabled:opacity-30">
                  {d.save}
                </button>
              )}
            </div>
          </form>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
