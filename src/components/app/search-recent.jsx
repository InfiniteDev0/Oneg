"use client";

// What a provider tab (Doctors, Hospitals…) shows before there are providers on Oneg:
//   Recent searches  what you looked for on this tab, newest first, with when ("5 min ago");
//                    a click puts it back in the search box
//   (the tab's own note: "Doctors are joining Oneg", and Ask Lara)
//   Your doctors     on Doctors: the ones you keep (My doctors) as cards: their photo, what they do,
//                    where, when they're free; Book (the Planner, at their next free time) and
//                    Detail. What's typed and the filters narrow them.
//   DoctorRead       a click on a doctor reads on them in the right pane, where the map was
// (Doctors' own note, "Doctors are joining Oneg", is set aside there: see search-page.jsx.)

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { gooeyToast } from "goey-toast";
import { Bookmark, CalendarDays, ChevronRight, MessageCircle, Phone, Clock, History, MapPin, Pencil, Stethoscope, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { phoneLinks, removeDoctor, saveDoctor, useDoctors } from "@/lib/my-doctors";
import { endOf, kindOf, removeEvent, saveEvent, startOf, timeLabel, useEvents } from "@/lib/planner";
import { DoctorAvatar } from "./doctor-avatar";
import { DoctorHours } from "./doctor-hours";
import { doctorStatus, statusTone } from "./planner/planner-side";
import { DoctorDialog } from "./planner/doctor-dialog";
import { SwipeNotification, SwipeReveal } from "./notification-swipe";

const LABEL = "px-3 pt-4 pb-1.5 text-xs font-medium text-muted-foreground";

/** "just now", "5 min ago", "3 hr ago", then the day */
function ago(at, lang) {
  if (!at) return "";
  const then = new Date(at);
  const mins = Math.round((Date.now() - then) / 60000);
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto", style: "short" });
  if (mins < 1) return rtf.format(0, "minute");
  if (mins < 60) return rtf.format(-mins, "minute");
  if (mins < 24 * 60) return rtf.format(-Math.round(mins / 60), "hour");
  return then.toLocaleDateString(lang, { day: "numeric", month: "short" });
}

export function RecentSearches({ history, tab, s, lang, onPick, onForget }) {
  const mine = history.filter((h) => h.tab === tab).slice(0, 5);
  if (mine.length === 0) return null;
  return (
    <div className="flex flex-col">
      <p className={LABEL}>{s.recent.title}</p>
      {mine.map((h) => (
        <div key={`${h.text}${h.at}`} className="group flex h-10 items-center gap-3 rounded-lg px-3 transition-colors hover:bg-muted/60">
          <History className="size-4 shrink-0 text-muted-foreground" />
          <button type="button" onClick={() => onPick(h.text)} className="min-w-0 flex-1 cursor-pointer truncate text-start text-[0.9375rem]">
            {h.text}
          </button>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{ago(h.at, lang)}</span>
          <button
            type="button"
            onClick={() => onForget(h.text)}
            aria-label={s.recent.forget}
            className="grid size-6 shrink-0 cursor-pointer place-items-center rounded text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

/** does a kept doctor match what's typed and the filters picked (specialty, when) */
function matches(doc, words, filters, specialties, status) {
  const text = [doc.name, doc.specialty, doc.place].filter(Boolean).join(" ").toLowerCase();
  if (!words.every((w) => text.includes(w))) return false;
  if (filters.what && doc.specialty !== specialties[filters.what]) return false;
  const today = new Date().toDateString();
  if (filters.when === "now" && !status.free) return false;
  if (filters.when === "today" && !(status.free || status.next?.date?.toDateString?.() === today)) return false;
  if (filters.when === "weekend" && !(doc.hours?.[0]?.length || doc.hours?.[6]?.length)) return false;
  return true;
}

/**
 * Your doctors, as cards (a photo large at the start; the name, what they do, where, when they're
 * free; then Book now and Detail; a click reads on them, on the right), narrowed by what's typed and the Specialty and
 * Availability filters. Nothing matching: said so, with Ask Lara to look further.
 */
export function YourDoctors({ s, planner, lang, query, filters, selected, onAsk, onRead }) {
  const doctors = useDoctors();
  const events = useEvents();
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const narrowed = words.length > 0 || Boolean(filters.what || filters.when);
  const shown = doctors
    .map((doc) => ({ doc, status: doctorStatus(doc, events, lang, planner) }))
    .filter(({ doc, status }) => matches(doc, words, filters, s.providers.specialties, status));
  const y = s.yourDoctors;
  // your doctor open to change (photo, what they do, hours…)
  const [editing, setEditing] = useState(null);
  const drop = (id) => {
    const gone = removeDoctor(id);
    if (gone) gooeyToast(planner.doctors.removed, { description: gone.name, action: { label: planner.dialog.undo, successLabel: planner.dialog.restored, onClick: () => saveDoctor(gone) } });
  };

  return (
    <div className="flex flex-col">
      <DoctorDialog open={editing != null} initial={editing} lang={lang} t={planner} search={s} onClose={() => setEditing(null)} onSave={saveDoctor} onRemove={drop} />
      <p className={LABEL}>{narrowed ? y.matching.replace("{n}", shown.length) : y.title}</p>
      {doctors.length === 0 ? (
        <div className="mx-1 flex items-center gap-3 rounded-xl border border-dashed border-border px-4 py-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted">
            <Stethoscope className="size-4 text-emerald-500" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm">{y.empty}</span>
            <Link href={`/${lang}/app/collections`} className="text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
              {y.manage}
            </Link>
          </span>
        </div>
      ) : shown.length === 0 ? (
        <div className="mx-1 flex flex-col items-start gap-3 rounded-xl border border-dashed border-border px-4 py-4">
          <span className="text-sm text-muted-foreground">{y.none}</span>
          <LaraButton label={y.askLara} onClick={onAsk} />
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 px-1">
          {shown.map(({ doc, status }) => (
            <DoctorCard
              key={doc.id}
              doc={doc}
              status={status}
              y={y}
              planner={planner}
              editLabel={planner.doctors.edit.replace("{name}", doc.name)}
              lang={lang}
              selected={doc.id === selected}
              onRead={() => onRead(doc)}
              onEdit={() => setEditing(doc)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function LaraButton({ label, onClick }) {
  return (
    <button type="button" onClick={onClick} className="oneg-lara-pill h-9 cursor-pointer">
      <span className="flex h-full items-center gap-2 px-4 text-sm font-medium">
        {label}
        <span className="oneg-lara-face size-[1.1rem] rounded-[5px]" aria-hidden="true">
          <span className="flex gap-[2px]">
            <span className="h-[5px] w-[3px] rounded-full bg-white" />
            <span className="h-[5px] w-[3px] rounded-full bg-white" />
          </span>
        </span>
      </span>
    </button>
  );
}

/** a plan with a doctor, as a card: its kind's dot and name, the kind and place; the day and time */
function PlanCard({ ev, when, kinds, done }) {
  return (
    <div className={cn("flex cursor-grab items-center gap-3 rounded-xl bg-white px-4 py-3.5 shadow-[0_1px_2px_rgb(0_0_0/0.05)] select-none active:cursor-grabbing dark:bg-neutral-900", done && "opacity-70")}>
      <span className={cn("size-2.5 shrink-0 rounded-full", kindOf(ev.kind).dot)} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-semibold">{ev.title}</span>
        <span className="truncate text-xs text-muted-foreground">{[kinds?.[ev.kind], ev.place].filter(Boolean).join(" · ")}</span>
      </span>
      <span className="shrink-0 text-end text-xs font-medium tabular-nums">{when}</span>
    </div>
  );
}

// phones swipe; computers drag to reveal (as the notifications)
const PHONE = "(max-width: 767px)";
const onPhoneChange = (fn) => {
  const mq = window.matchMedia(PHONE);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
};

// a round icon button beside the read's main button (as Dribbble's like and save)
const ROUND =
  "grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-border text-foreground transition-colors hover:bg-foreground/[0.06]";

const LINE = "flex min-w-0 items-center gap-2 text-[13px] text-muted-foreground [&>svg]:size-3.5 [&>svg]:shrink-0";

const fmtTime = (m, lang) => new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString(lang, { hour: "numeric", minute: "2-digit" });
const ranges = (list, lang) => list.map(([a, b]) => `${fmtTime(a, lang)} – ${fmtTime(b, lang)}`).join(", ");

/** "Psychiatry • 5 years experience" */
const lineOf = (doc, y) =>
  [doc.specialty, doc.years > 0 ? (doc.years === 1 ? y.oneYear : y.years.replace("{n}", doc.years)) : null].filter(Boolean).join(" • ");

/** the consultation fee, "KES 1,500 – 3,000" (or one figure); null when none was added */
function feeOf(doc, lang) {
  const n = (x) => Number(x).toLocaleString(lang);
  const from = doc.feeFrom > 0 ? doc.feeFrom : null;
  const to = doc.feeTo > 0 ? doc.feeTo : null;
  if (from && to && to !== from) return `KES ${n(from)} – ${n(to)}`;
  if (from || to) return `KES ${n(from ?? to)}`;
  return null;
}

/** today, as chips: online (when they take online consultations) and in person at their place, with the hours */
function todayChips(doc, lang, y) {
  const today = doc.hours?.[new Date().getDay()] ?? [];
  if (!today.length) return [];
  return [doc.online ? y.online : null, `${y.inPerson.replace("{place}", doc.place || y.theirPlace)} · ${ranges(today, lang)}`].filter(Boolean);
}

// the badge's colours (as the stat cards' badges), by availability
const BADGE = {
  now: "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300",
  later: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  notToday: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
};
/** "Free now" (green), "Later today" (amber), "Not today" (red); its title says it in full */
function AvailabilityBadge({ doc, status, planner, className }) {
  const tone = statusTone(doc, status, planner);
  return (
    <span title={tone.label} className={cn("inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium", BADGE[tone.key], className)}>
      <span className={cn("size-1.5 rounded-full", tone.dot)} />
      {planner.doctors.badge[tone.key]}
    </span>
  );
}

/** "Next free: Mon 10:30" → { label: "Next free", value: "Mon 10:30" } ("Available now · until 5 PM" alike) */
function freeParts(status, y) {
  const [label, ...rest] = status.label.split(/:\s|\s·\s/);
  return rest.length ? { label, value: rest.join(" · ") } : { label: y.nextLabel, value: status.label };
}

function Chips({ list, empty }) {
  if (!list.length) return <span className="text-xs text-muted-foreground">{empty}</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {list.map((c) => (
        <span key={c} className="flex items-center gap-1.5 rounded-md bg-foreground/[0.05] px-2 py-1 text-xs">
          <span className="size-1 shrink-0 rounded-full bg-foreground" />
          {c}
        </span>
      ))}
    </span>
  );
}

/**
 * a doctor in the list: photo, name, what they do • experience, and a badge for whether they're
 * free (now, later today, not today); how they see patients today; next free and the fee (a click
 * on these reads on them); then Book now, Detail and Edit (yours to change, there and then)
 */
function DoctorCard({ doc, status, y, planner, editLabel, lang, selected, onRead, onEdit }) {
  const fee = feeOf(doc, lang);
  return (
    <div
      data-doctor-card
      className={cn(
        "flex w-full flex-col gap-3 rounded-xl bg-white p-3 shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-shadow dark:bg-neutral-900",
        selected ? "ring-2 ring-action/70" : "hover:shadow-md"
      )}
    >
    <button type="button" onClick={onRead} aria-pressed={selected} className="flex w-full cursor-pointer flex-col gap-3 text-start">
      <span className="flex min-w-0 items-start gap-3">
        <DoctorAvatar doc={doc} className="size-14 shrink-0 rounded-lg text-lg" />
        <span className="flex min-w-0 flex-1 flex-col pt-1">
          <span className="truncate font-semibold">{doc.name}</span>
          <span className="truncate text-[13px] text-muted-foreground">{lineOf(doc, y)}</span>
        </span>
        <AvailabilityBadge doc={doc} status={status} planner={planner} />
      </span>
      {todayChips(doc, lang, y).length > 0 && <Chips list={todayChips(doc, lang, y)} />}
      {/* when they're next free (a label, the time large), the fee the same way; View schedule on hover */}
      <span className="group/next flex items-end gap-6">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-xs text-muted-foreground">{freeParts(status, y).label}</span>
          <span className={cn("truncate text-[15px] font-semibold tabular-nums", status.free && "text-emerald-600 dark:text-emerald-400")}>{freeParts(status, y).value}</span>
        </span>
        {fee && (
          <span className="flex shrink-0 flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">{y.fee}</span>
            <span className="text-[15px] font-semibold tabular-nums">{fee}</span>
          </span>
        )}
        <span className="ms-auto flex h-7 shrink-0 items-center gap-1 rounded-md bg-foreground ps-2.5 pe-2 text-xs font-semibold text-background opacity-0 transition-opacity group-hover/next:opacity-100 group-focus-visible/next:opacity-100">
          {y.viewSchedule}
          <ChevronRight className="size-3.5 rtl:rotate-180" />
        </span>
      </span>
    </button>
      <div className="flex gap-2">
        <Link
          href={`/${lang}/app/planner?book=${encodeURIComponent(doc.id)}`}
          className="flex h-9 flex-1 items-center justify-center rounded-lg bg-action text-[13px] font-semibold text-white transition-colors hover:bg-action-hover"
        >
          {y.bookNow}
        </Link>
        <button type="button" onClick={onRead} className="h-9 flex-1 cursor-pointer rounded-lg bg-foreground/[0.06] text-[13px] font-semibold transition-colors hover:bg-foreground/[0.1]">
          {y.detail}
        </button>
        <button
          type="button"
          onClick={onEdit}
          aria-label={editLabel}
          title={editLabel}
          className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg bg-foreground/[0.06] text-muted-foreground transition-colors hover:bg-foreground/[0.1] hover:text-foreground"
        >
          <Pencil className="size-4" />
        </button>
      </div>
    </div>
  );
}

/**
 * A doctor's read, in the search page's right pane where the map was, the pane's whole width:
 * the photo, name, badge, what they do • experience and when they're next free, Book an
 * appointment at the far end; where and the fee; how they see patients today; their hours in the
 * Availability Scheduler (yours to change: it saves as you go); your plans with them. Beside Book,
 * round buttons: saved in your Collections, and edit.
 * Each part its own band, ruled off from the next.
 */
export function DoctorRead({ id, s, planner, lang }) {
  const doctors = useDoctors();
  const events = useEvents();
  const [editing, setEditing] = useState(false);
  const [plansTab, setPlansTab] = useState("coming");
  const [revealed, setRevealed] = useState(null); // the card slid open (computers): { id, side }
  const phone = useSyncExternalStore(onPhoneChange, () => window.matchMedia(PHONE).matches, () => false);
  const router = useRouter();
  const doc = doctors.find((d) => d.id === id);
  const y = s.yourDoctors;
  if (!doc) return null;
  const status = doctorStatus(doc, events, lang, planner);
  const fee = feeOf(doc, lang);
  const links = phoneLinks(doc.phone);
  const today = todayChips(doc, lang, y);
  const now = new Date();
  const withThem = events.filter((ev) => ev.doctorId === doc.id).sort((a, b) => startOf(a) - startOf(b));
  const coming = withThem.filter((ev) => endOf(ev) >= now);
  const gone = withThem.filter((ev) => endOf(ev) < now).reverse();
  const when = (ev) => `${startOf(ev).toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "short" })}, ${timeLabel(ev.startHour, ev.startMin, lang)}`;
  const LABEL_SM = "text-xs text-muted-foreground";
  const BAND = "flex flex-col gap-3 py-7";
  const shownPlans = plansTab === "coming" ? coming : gone;
  // view: the Planner, on that day; cancel: gone, with Undo
  const view = (ev) => router.push(`/${lang}/app/planner?date=${ev.date}&view=day`);
  const cancel = (ev) => {
    setRevealed(null);
    const gone = removeEvent(ev.id);
    if (gone) gooeyToast(y.cancelled, { description: gone.title, action: { label: planner.dialog.undo, successLabel: planner.dialog.restored, onClick: () => saveEvent(gone) } });
  };

  return (
    <div className="scrollbar-pill flex min-h-0 flex-1 flex-col overflow-y-auto duration-200 animate-in fade-in-0">
      <div className="flex w-full flex-col divide-y divide-border px-8">
        {/* who: photo, name, what they do • experience (when they're free is the schedule's, below); at the top end the badge, and under
            it saved (Collections), edit and Book an appointment */}
        <div className="flex flex-wrap items-start gap-5 py-7">
          <DoctorAvatar doc={doc} className="size-20 shrink-0 rounded-xl text-2xl" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="text-2xl font-semibold tracking-tight">{doc.name}</h2>
            {lineOf(doc, y) && <p className="text-sm text-muted-foreground">{lineOf(doc, y)}</p>}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-3">
            <AvailabilityBadge doc={doc} status={status} planner={planner} />
            <div className="flex items-center gap-2">
              {links ? (
                <>
                  <a href={links.tel} aria-label={y.call.replace("{name}", doc.name)} title={y.call.replace("{name}", doc.name)} className={ROUND}>
                    <Phone className="size-4" />
                  </a>
                  <a href={links.whatsapp} target="_blank" rel="noreferrer" aria-label={y.message.replace("{name}", doc.name)} title={y.message.replace("{name}", doc.name)} className={ROUND}>
                    <MessageCircle className="size-4" />
                  </a>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => setEditing(true)} aria-label={y.addPhone} title={y.addPhone} className={cn(ROUND, "text-muted-foreground")}>
                    <Phone className="size-4" />
                  </button>
                  <button type="button" onClick={() => setEditing(true)} aria-label={y.addPhone} title={y.addPhone} className={cn(ROUND, "text-muted-foreground")}>
                    <MessageCircle className="size-4" />
                  </button>
                </>
              )}
              <Link href={`/${lang}/app/collections`} aria-label={y.inCollections} title={y.inCollections} className={ROUND}>
                <Bookmark className="size-4 fill-current" />
              </Link>
              <button type="button" onClick={() => setEditing(true)} aria-label={planner.doctors.edit.replace("{name}", doc.name)} title={planner.doctors.edit.replace("{name}", doc.name)} className={ROUND}>
                <Pencil className="size-4" />
              </button>
              <Link
                href={`/${lang}/app/planner?book=${encodeURIComponent(doc.id)}`}
                className="flex h-10 items-center rounded-lg bg-action px-5 text-sm font-semibold text-white transition-colors hover:bg-action-hover"
              >
                {y.bookAppointment}
              </Link>
            </div>
          </div>
        </div>

        {/* where, the fee, online too */}
        {(doc.place || fee || doc.online) && (
          <div className="grid grid-cols-2 gap-x-8 gap-y-5 py-7 sm:grid-cols-3">
            {doc.place && (
              <div className="flex flex-col gap-1">
                <span className={LABEL_SM}>{y.where}</span>
                <span className="flex items-center gap-1.5 text-[15px] font-semibold">
                  <MapPin className="size-4 shrink-0 text-muted-foreground" />
                  {doc.place}
                </span>
              </div>
            )}
            {fee && (
              <div className="flex flex-col gap-1">
                <span className={LABEL_SM}>{y.fee}</span>
                <span className="text-[15px] font-semibold tabular-nums">{fee}</span>
              </div>
            )}
            {doc.online && (
              <div className="flex flex-col gap-1">
                <span className={LABEL_SM}>{y.consults}</span>
                <span className="text-[15px] font-semibold">{y.onlineToo}</span>
              </div>
            )}
          </div>
        )}

        {/* how they see patients today, when they do (the badge says whether) */}
        {today.length > 0 && (
          <div className={BAND}>
            <span className={LABEL_SM}>{y.availableToday}</span>
            <Chips list={today} />
          </div>
        )}

        {/* their hours, in the Availability Scheduler: changes save as you make them */}
        <section className={cn(BAND, "gap-4")}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[15px] font-semibold">{y.hoursTitle}</h3>
            <span className={LABEL_SM}>{y.savesAsYouGo}</span>
          </div>
          <DoctorHours hours={doc.hours} onChange={(hours) => saveDoctor({ ...doc, hours })} lang={lang} labels={planner.doctors.dialog.scheduler} />
        </section>

        {/* your plans with them: Coming up | Done, in the app's own tabs; each card swipes */}
        <section className={BAND}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" className="flex rounded-md bg-black/[0.06] p-0.5 dark:bg-white/[0.08]">
              {[
                ["coming", y.tabComing, coming.length],
                ["done", y.tabDone, gone.length],
              ].map(([value, label, n]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={plansTab === value}
                  onClick={() => setPlansTab(value)}
                  className={cn(
                    "relative flex cursor-pointer items-center gap-1.5 rounded-[5px] px-3.5 py-1.5 text-sm font-medium outline-none transition-colors",
                    plansTab === value ? "text-background" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {plansTab === value && <motion.span layoutId="doctor-plans-tab" transition={{ type: "spring", stiffness: 245, damping: 36, mass: 1.2 }} className="absolute inset-0 rounded-[5px] bg-foreground" />}
                  <span className="relative">{label}</span>
                  {n > 0 && <span className="relative text-xs tabular-nums opacity-70">{n}</span>}
                </button>
              ))}
            </div>
            {shownPlans.length > 0 && <span className={LABEL_SM}>{phone ? y.swipeHintPhone : y.swipeHint}</span>}
          </div>
          {/* the same room either way, so changing tabs doesn't make the page jump */}
          {shownPlans.length === 0 ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-2 rounded-xl bg-foreground/[0.03] px-6 text-center">
              <CalendarDays className="size-5 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">{plansTab === "coming" ? y.noPlans : y.noDone}</p>
            </div>
          ) : (
            <div className="flex min-h-56 flex-col gap-3">
              {shownPlans.map((ev) => {
                const card = <PlanCard ev={ev} when={when(ev)} kinds={planner.kinds} done={plansTab === "done"} />;
                const clearLabel = plansTab === "done" ? y.remove : y.cancel;
                // phones: swipe right to cancel, left to view; computers: drag to show Cancel or View
                return phone ? (
                  <SwipeNotification key={ev.id} pill={false} onClear={() => cancel(ev)} onOpen={() => view(ev)} clearLabel={clearLabel} openLabel={y.view}>
                    {card}
                  </SwipeNotification>
                ) : (
                  <SwipeReveal
                    key={ev.id}
                    pill={false}
                    revealed={revealed?.id === ev.id ? revealed.side : null}
                    onRevealChange={(side) => setRevealed(side ? { id: ev.id, side } : null)}
                    onClear={() => cancel(ev)}
                    onOpen={() => view(ev)}
                    clearLabel={clearLabel}
                    openLabel={y.view}
                  >
                    {card}
                  </SwipeReveal>
                );
              })}
            </div>
          )}
        </section>
      </div>
      <DoctorDialog
        open={editing}
        initial={doc}
        lang={lang}
        t={planner}
        search={s}
        onClose={() => setEditing(false)}
        onSave={saveDoctor}
        onRemove={(gone) => {
          const doctor = removeDoctor(gone);
          if (doctor) gooeyToast(planner.doctors.removed, { description: doctor.name, action: { label: planner.dialog.undo, successLabel: planner.dialog.restored, onClick: () => saveDoctor(doctor) } });
        }}
      />
    </div>
  );
}
