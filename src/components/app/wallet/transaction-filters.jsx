"use client";

// The Transactions filter column, as Barista's activity log's (components/admin/ActivitySheet.tsx):
// Filter slides it open beside the list. A search, then folding sections — Activity, Category,
// Paid with, Amount, Date & time (from a day and a time to a day and a time, with quick picks),
// Order — each showing what's picked while it's shut. Results (n) closes it; Clear empties it.

import { useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDownToLine, ChevronDown, CircleDollarSign, FlaskConical, HeartPulse, Hospital, Pill, Search, Send, ShieldCheck, Stethoscope, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { EASE_OUT } from "@/lib/ease";
import { SPEND_CATEGORIES } from "@/lib/wallet";
import { DateField, toIso } from "../fields/date-field";
import { ClockField } from "../fields/clock-field";
import { PickSelect } from "../fields/pick-select";
import { TINT } from "./bills";

export const NO_FILTERS = { query: "", kind: "all", cat: "any", method: "any", min: "", max: "", fromDate: "", fromTime: "", toDate: "", toTime: "", order: "new" };

/** A day and an optional time as a moment (ms); the time defaults to the day's start or end. */
export function momentOf(date, time, end) {
  if (!date) return null;
  return new Date(`${date}T${time || (end ? "23:59" : "00:00")}${end ? ":59.999" : ":00"}`).getTime();
}

/** How many filters are on (the search and the kind chips are counted where they're seen). */
export const countFilters = (f) =>
  (f.cat !== "any") + (f.method !== "any") + (f.min !== "" || f.max !== "") + Boolean(f.fromDate || f.toDate) + (f.order !== "new");

const CAT_ICON = { consultation: Stethoscope, lab: FlaskConical, pharmacy: Pill, therapy: HeartPulse, insurance: ShieldCheck, hospital: Hospital, family: Send, withdraw: ArrowDownToLine, other: CircleDollarSign };
const CAT_TINT = { family: TINT.send, withdraw: TINT.withdraw, other: "bg-foreground/[0.08] text-muted-foreground" };
const FIELD = "h-11 rounded-xl bg-muted px-3.5 text-[0.9375rem] text-foreground outline-none transition-colors hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/30 placeholder:text-muted-foreground";
const SEPARATOR = "border-b border-black/[0.07] dark:border-white/[0.08]";

/** One fold: its name (and what's picked, while shut) on a row that opens and shuts it. */
function FilterSection({ title, summary, open, onToggle, last = false, children }) {
  const id = useId();
  return (
    <div className={cn(!last && SEPARATOR)}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className="flex w-full cursor-pointer items-center gap-3 rounded-lg py-3.5 text-start outline-none focus-visible:ring-3 focus-visible:ring-ring/30">
        <span className="text-sm font-semibold text-foreground">{title}</span>
        {summary && !open ? <span className="min-w-0 flex-1 truncate text-end text-sm text-muted-foreground">{summary}</span> : <span className="flex-1" />}
        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-300", open && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            id={id}
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            <div className="pb-4">{children}</div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export function TransactionFilters({ open, filters, setFilter, setFilters, results, onClose, w, lang }) {
  const f = filters;
  const t = w.filterColumn;
  const [sections, setSections] = useState(() => new Set(["category", "date"]));
  const toggle = (s) =>
    setSections((cur) => {
      const next = new Set(cur);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  const kinds = ["all", "topup", "pay", "send", "withdraw"].map((k) => ({ value: k, label: w.kinds[k] }));
  const cats = [
    { value: "any", label: t.anyCategory, separatorAfter: true },
    ...SPEND_CATEGORIES.map((c) => ({ value: c, label: w.categories[c], icon: CAT_ICON[c], tint: TINT[c] ?? CAT_TINT[c] })),
  ];
  const methods = [
    { value: "any", label: w.filters.any },
    { value: "mpesa", label: "M-Pesa" },
    { value: "card", label: w.filters.card },
    { value: "wallet", label: w.filters.wallet },
  ];
  const orders = [
    { value: "new", label: w.filters.newest },
    { value: "old", label: w.filters.oldest },
    { value: "big", label: t.biggest },
  ];
  const fieldLabels = t.fields;

  // quick picks for Date & time
  const now = new Date();
  const days = (n) => toIso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
  const quick = [
    ["today", days(0), days(0)],
    ["d7", days(6), days(0)],
    ["d30", days(29), days(0)],
    ["month", toIso(new Date(now.getFullYear(), now.getMonth(), 1)), days(0)],
  ];
  const range = (from, to) => setFilters((x) => ({ ...x, fromDate: from, fromTime: "", toDate: to, toTime: "" }));
  const dateSummary =
    f.fromDate || f.toDate
      ? [f.fromDate && new Date(`${f.fromDate}T00:00`).toLocaleDateString(lang, { day: "numeric", month: "short" }), f.toDate && new Date(`${f.toDate}T00:00`).toLocaleDateString(lang, { day: "numeric", month: "short" })]
          .map((x) => x || "…")
          .join(" – ")
      : undefined;
  const any = Object.keys(NO_FILTERS).some((k) => f[k] !== NO_FILTERS[k]);

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.aside
          key="filters"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: "22rem", opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={{ duration: 0.32, ease: EASE_OUT }}
          className="fixed inset-0 z-40 shrink-0 overflow-hidden bg-canvas max-lg:!w-full lg:static lg:z-auto lg:border-e lg:border-border lg:bg-transparent"
          aria-label={t.title}
        >
          <div className="flex h-full w-full flex-col lg:w-[22rem]">
            <div className={cn("flex h-[4.25rem] shrink-0 items-center justify-between px-5 pt-2", SEPARATOR)}>
              <h3 className="text-lg font-medium tracking-tight">{t.title}</h3>
              <button type="button" onClick={onClose} aria-label={t.close} className="grid size-8 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground">
                <X className="size-4" />
              </button>
            </div>

            <div className="scrollbar-none min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <label className="flex flex-col gap-2">
                <span className="text-sm font-semibold text-foreground">{t.search}</span>
                <span className={cn(FIELD, "flex items-center gap-2.5 focus-within:ring-3 focus-within:ring-ring/30")}>
                  <Search className="size-4 shrink-0 text-muted-foreground" />
                  <input type="search" value={f.query} onChange={(e) => setFilter("query", e.target.value)} placeholder={t.searchPh} className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground" />
                </span>
              </label>

              <div className="mt-3">
                <FilterSection title={t.activity} summary={f.kind === "all" ? undefined : w.kinds[f.kind]} open={sections.has("activity")} onToggle={() => toggle("activity")}>
                  <PickSelect value={f.kind} onChange={(v) => setFilter("kind", v)} options={kinds} labels={fieldLabels} />
                </FilterSection>

                <FilterSection title={w.filters.category} summary={f.cat === "any" ? undefined : w.categories[f.cat]} open={sections.has("category")} onToggle={() => toggle("category")}>
                  <PickSelect value={f.cat} onChange={(v) => setFilter("cat", v)} options={cats} labels={fieldLabels} />
                </FilterSection>

                <FilterSection title={w.filters.method} summary={f.method === "any" ? undefined : methods.find((m) => m.value === f.method)?.label} open={sections.has("method")} onToggle={() => toggle("method")}>
                  <PickSelect value={f.method} onChange={(v) => setFilter("method", v)} options={methods} labels={fieldLabels} />
                </FilterSection>

                <FilterSection
                  title={t.amount}
                  summary={f.min !== "" || f.max !== "" ? `${f.min !== "" ? `KES ${Number(f.min).toLocaleString(lang)}` : t.any} – ${f.max !== "" ? `KES ${Number(f.max).toLocaleString(lang)}` : t.any}` : undefined}
                  open={sections.has("amount")}
                  onToggle={() => toggle("amount")}
                >
                  <div className="flex items-center gap-2">
                    <input type="number" inputMode="numeric" min={0} aria-label={t.min} placeholder={t.min} value={f.min} onChange={(e) => setFilter("min", e.target.value)} className={cn(FIELD, "min-w-0 flex-1")} />
                    <span className="text-muted-foreground">–</span>
                    <input type="number" inputMode="numeric" min={0} aria-label={t.max} placeholder={t.max} value={f.max} onChange={(e) => setFilter("max", e.target.value)} className={cn(FIELD, "min-w-0 flex-1")} />
                  </div>
                </FilterSection>

                <FilterSection title={t.date} summary={dateSummary} open={sections.has("date")} onToggle={() => toggle("date")}>
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap gap-1.5">
                      {quick.map(([key, from, to]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => range(from, to)}
                          aria-pressed={f.fromDate === from && f.toDate === to && !f.fromTime && !f.toTime}
                          className="h-7 cursor-pointer rounded-full bg-muted px-2.5 text-xs transition-colors hover:bg-muted/70 aria-pressed:bg-foreground aria-pressed:font-medium aria-pressed:text-background"
                        >
                          {t.quick[key]}
                        </button>
                      ))}
                    </div>
                    {[
                      ["from", t.from, "fromDate", "fromTime", { max: f.toDate || undefined }],
                      ["to", t.to, "toDate", "toTime", { min: f.fromDate || undefined }],
                    ].map(([key, label, dateKey, timeKey, bounds]) => (
                      <div key={key} className="flex flex-col gap-1.5">
                        <span className="text-xs font-medium text-muted-foreground">{label}</span>
                        <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] gap-2">
                          <DateField value={f[dateKey]} onChange={(v) => setFilter(dateKey, v)} {...bounds} placeholder={t.anyDay} clearable lang={lang} labels={fieldLabels} />
                          <ClockField aria-label={`${label} ${t.time}`} value={f[timeKey]} disabled={!f[dateKey]} onChange={(v) => setFilter(timeKey, v)} placeholder={t.anyTime} labels={fieldLabels} />
                        </div>
                      </div>
                    ))}
                  </div>
                </FilterSection>

                <FilterSection title={w.filters.order} summary={f.order === "new" ? undefined : orders.find((o) => o.value === f.order)?.label} open={sections.has("order")} onToggle={() => toggle("order")} last>
                  <PickSelect value={f.order} onChange={(v) => setFilter("order", v)} options={orders} labels={fieldLabels} />
                </FilterSection>
              </div>
            </div>

            {/* Results shows the list; Clear empties every filter */}
            <div className="flex shrink-0 gap-2 border-t border-black/[0.07] p-4 dark:border-white/[0.08]">
              <button type="button" onClick={onClose} className="h-11 flex-1 cursor-pointer rounded-xl bg-foreground text-[0.9375rem] font-semibold text-background outline-none transition-opacity hover:opacity-90 focus-visible:ring-3 focus-visible:ring-ring/30">
                {t.results.replace("{n}", results)}
              </button>
              <button
                type="button"
                onClick={() => setFilters(NO_FILTERS)}
                disabled={!any}
                className="h-11 cursor-pointer rounded-xl bg-black/5 px-5 text-[0.9375rem] font-semibold text-foreground outline-none transition-colors hover:bg-black/10 focus-visible:ring-3 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-40 dark:bg-white/10 dark:hover:bg-white/15"
              >
                {t.clear}
              </button>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
