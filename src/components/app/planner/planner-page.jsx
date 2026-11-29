"use client";

// The Planner: appointments, check-ups, therapy, health programmes, medicines and meetings, for
// you and your family. Lenzro's calendar, laid out as Notion Calendar, in the main panel from
// edge to edge:
//   left    a small month, Meet with…, the calendars (you and your family), Export (PlannerSide)
//   middle  Week ▾ · ‹ › along the top, the month large (with "Back to today" beside it when you're
//           away from today), then the calendar (grids.jsx)
//   right   Search events, Getting started, Coming up, Lara, Shortcuts (PlannerRight)
// Both sides fold (and stay folded). The day and the view are in the address
// (?date=YYYY-MM-DD&view=week), so a refresh stays. Keys: C add, T today, ← → move, D W M views, / find.

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { gooeyToast } from "goey-toast";
import { ArrowLeft, ArrowRight, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, PanelLeft, PanelRight, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePref, useProfile } from "@/lib/account";
import { createPreference } from "@/lib/preference";
import { downloadCalendar } from "@/lib/ics";
import { holidaysFor } from "@/lib/holidays";
import { addDays, dayKey, fromDayKey, isoWeek, people as peopleOf, removeEvent, saveEvent, useEvents, useFamily, useHidden } from "@/lib/planner";
import { BLANK, EventDialog } from "./event-dialog";
import { MonthGrid, TimeGrid } from "./grids";
import { PlanStats, planCount } from "./plan-stats";
import { ICON_BUTTON, PlannerSide } from "./planner-side";
import { PlannerRight } from "./planner-right";
import { ViewMenu } from "./view-menu";
import { CalendarConnect } from "./calendar-connect";
import { DoctorDialog } from "./doctor-dialog";
import { nextFree, removeDoctor, saveDoctor, useDoctors } from "@/lib/my-doctors";

const LEFT = createPreference("oneg:planner-left", ["open", "closed"], "open");
const RIGHT = createPreference("oneg:planner-right", ["open", "closed"], "open");
const EXPORTED = createPreference("oneg:planner-exported", ["no", "yes"], "no");
const WEEKENDS = createPreference("oneg:planner-weekends", ["on", "off"], "on");
const WEEK_NUMBERS = createPreference("oneg:planner-week-numbers", ["off", "on"], "off");

// day, week, month, or a number of days (?view=days&n=4)
const VIEWS = ["day", "week", "month", "days"];
const workday = (d) => d.getDay() !== 0 && d.getDay() !== 6;

// The planner is drawn in the browser only: its plans are kept there, and "now" (the red line,
// today, the time zone) is the browser's, which the server can't know.
export function PlannerPage(props) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? <Planner {...props} /> : null;
}

function Planner({ t, search, lang }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const anchor = fromDayKey(params.get("date"));
  const view = VIEWS.includes(params.get("view")) ? params.get("view") : "week";
  const count = Math.min(Math.max(Number(params.get("n")) || 4, 2), 14);
  const [query, setQuery] = useState("");
  const searchRef = useRef(null);

  const left = usePref(LEFT) === "open";
  const right = usePref(RIGHT) === "open";
  const exported = usePref(EXPORTED) === "yes";
  const weekends = usePref(WEEKENDS) === "on";
  const weekNumbers = usePref(WEEK_NUMBERS) === "on";

  const events = useEvents();
  const family = useFamily();
  const hidden = useHidden();
  const profile = useProfile();
  const people = peopleOf(profile.name, family);
  const shown = events.filter((e) => !hidden.includes(e.who));

  // the dialog: null shut, else the plan it opens with
  const [editing, setEditing] = useState(null);

  // now, to the minute, for the red line
  const [nowMinutes, setNowMinutes] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());
  useEffect(() => {
    const id = setInterval(() => setNowMinutes(new Date().getHours() * 60 + new Date().getMinutes()), 30_000);
    return () => clearInterval(id);
  }, []);

  const go = (date, nextView = view, n = count) => {
    const q = new URLSearchParams();
    if (dayKey(date) !== dayKey(new Date())) q.set("date", dayKey(date));
    if (nextView !== "week") q.set("view", nextView);
    if (nextView === "days") q.set("n", String(n));
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };
  const step = view === "day" ? 1 : view === "days" ? count : 7;
  const move = (dir) => (view === "month" ? go(new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1)) : go(addDays(anchor, dir * step)));

  // the days shown as columns (Week starts on the Sunday; without weekends, Monday to Friday)
  const days =
    view === "day"
      ? [anchor]
      : view === "days"
        ? Array.from({ length: count }, (_, i) => addDays(anchor, i))
        : view === "week"
          ? Array.from({ length: 7 }, (_, i) => addDays(anchor, i - anchor.getDay())).filter((d) => weekends || workday(d))
          : [];

  // Kenya's public holidays on the days shown (the month's whole weeks in Month), unless hidden
  const holidays = new Map();
  if (!hidden.includes("holidays")) {
    const span = view === "month" ? Array.from({ length: 42 }, (_, i) => addDays(new Date(anchor.getFullYear(), anchor.getMonth(), 1), i - 7)) : days;
    for (const [date, key] of holidaysFor(span)) holidays.set(date, t.holidays[key]);
  }

  // the month (or months) shown, large
  const title =
    view === "day"
      ? anchor.toLocaleDateString(lang, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
      : view === "month" || days[0].getMonth() === days.at(-1).getMonth()
      ? (view === "month" ? anchor : days[0]).toLocaleDateString(lang, { month: "long", year: "numeric" })
      : `${days[0].toLocaleDateString(lang, { month: "short" })} – ${days.at(-1).toLocaleDateString(lang, { month: "short", year: "numeric" })}`;

  // the span shown (the month, or the days) and the one before it, for the counts above the calendar
  const spanFrom = view === "month" ? new Date(anchor.getFullYear(), anchor.getMonth(), 1) : days[0];
  const spanTo = view === "month" ? new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0) : days.at(-1);
  const spanDays = Math.round((spanTo - spanFrom) / 86400000) + 1;
  const todayKey = dayKey(new Date());
  const away = todayKey < dayKey(spanFrom) ? -1 : todayKey > dayKey(spanTo) ? 1 : 0;
  const before =
    view === "month"
      ? [new Date(anchor.getFullYear(), anchor.getMonth() - 1, 1), new Date(anchor.getFullYear(), anchor.getMonth(), 0)]
      : [addDays(spanFrom, -spanDays), addDays(spanFrom, -1)];
  const inSpan = shown.filter((ev) => ev.date >= dayKey(spanFrom) && ev.date <= dayKey(spanTo)).length;

  // a new plan: on a day at an hour, with anything else given (for whom, a meeting…)
  // (a time already gone becomes the next quarter hour from now: no plans in the past)
  const openAdd = (date = anchor, hour = 9, extra = {}) => {
    const now = new Date();
    let day = date;
    let start = hour * 60;
    const nowMin = now.getHours() * 60 + now.getMinutes();
    if (dayKey(day) < dayKey(now) || (dayKey(day) === dayKey(now) && start < nowMin)) {
      day = now;
      start = Math.ceil(nowMin / 15) * 15;
    }
    // late at night, the next free hour is tomorrow morning
    if (start + 60 > 24 * 60 - 15) {
      day = addDays(day, 1);
      start = 9 * 60;
    }
    const end = start + 60;
    setEditing({ ...BLANK, date: dayKey(day), startHour: Math.floor(start / 60), startMin: start % 60, endHour: Math.floor(end / 60), endMin: end % 60, ...extra });
  };
  const addWith = (extra) => openAdd(anchor, 9, extra);

  const save = (ev) => {
    const isNew = !ev.id;
    saveEvent(ev);
    if (isNew) gooeyToast.success(t.dialog.added, { description: ev.title });
  };
  const remove = (id) => {
    const gone = removeEvent(id);
    if (!gone) return;
    gooeyToast(t.dialog.deleted, {
      description: gone.title,
      action: { label: t.dialog.undo, successLabel: t.dialog.restored, onClick: () => saveEvent(gone) },
    });
  };
  // My doctors: book with one at their next free half hour; add, change or remove one
  const doctors = useDoctors();
  const [doctorEditing, setDoctorEditing] = useState(null);
  const bookDoctor = (doc) => {
    const slot = nextFree(doc, events, new Date(), 30);
    const at = slot ?? { date: anchor, start: 9 * 60 };
    setEditing({
      ...BLANK,
      kind: "appointment",
      doctorId: doc.id,
      title: t.doctors.withTitle.replace("{name}", doc.name),
      place: doc.place,
      date: dayKey(at.date),
      startHour: Math.floor(at.start / 60),
      startMin: at.start % 60,
      endHour: Math.floor((at.start + 30) / 60),
      endMin: (at.start + 30) % 60,
    });
  };
  // from Collections' Book (?book=doctor): open the booking once, then tidy the address
  const bookAsked = params.get("book");
  useEffect(() => {
    if (!bookAsked) return;
    const doc = doctors.find((x) => x.id === bookAsked);
    const url = new URL(window.location.href);
    url.searchParams.delete("book");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    if (doc) bookDoctor(doc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookAsked]);
  const keepDoctor = (doc) => {
    const isNew = !doc.id;
    const saved = saveDoctor(doc);
    if (saved && isNew) gooeyToast.success(t.doctors.saved, { description: saved.name });
  };
  const dropDoctor = (id) => {
    const gone = removeDoctor(id);
    if (gone) gooeyToast(t.doctors.removed, { description: gone.name, action: { label: t.dialog.undo, successLabel: t.dialog.restored, onClick: () => saveDoctor(gone) } });
  };

  // Export to your calendar: "Add calendar account" (Google, iCloud, Outlook)
  const [connectOpen, setConnectOpen] = useState(false);
  const exportAll = () => setConnectOpen(true);
  const connect = (service, url) => {
    if (events.length === 0) return gooeyToast(t.right.exportEmpty);
    downloadCalendar(events, people, t.calendarName);
    window.open(url, "_blank", "noopener,noreferrer");
    EXPORTED.set("yes");
    setConnectOpen(false);
    gooeyToast.success(t.connect.saved, { description: t.connect.how[service] });
  };
  // a plan found or picked: open it, and move the calendar to its day
  const openPlan = (ev) => {
    go(fromDayKey(ev.date));
    setEditing(ev);
  };
  const find = () => {
    if (!right) RIGHT.set("open");
    requestAnimationFrame(() => searchRef.current?.focus());
  };

  // the planner's keys, unless you're typing or a dialog is open
  useEffect(() => {
    const onKey = (e) => {
      if (e.target?.closest?.("input, textarea, [contenteditable=true], [role=dialog]")) return;
      const k = e.key.toLowerCase();
      // Ctrl Shift E: weekends; Ctrl ,: Settings
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && k === "e") {
        e.preventDefault();
        return WEEKENDS.set(weekends ? "off" : "on");
      }
      if ((e.ctrlKey || e.metaKey) && e.key === ",") {
        e.preventDefault();
        return router.push(`/${lang}/app/settings`);
      }
      if (e.ctrlKey || e.metaKey || e.altKey || editing) return;
      const rtl = document.documentElement.dir === "rtl";
      if (k === "c") openAdd();
      else if (k === "t") go(new Date());
      else if (e.key === "ArrowLeft" || (view === "month" && e.key === "ArrowUp")) move(rtl && e.key === "ArrowLeft" ? 1 : -1);
      else if (e.key === "ArrowRight" || (view === "month" && e.key === "ArrowDown")) move(rtl && e.key === "ArrowRight" ? -1 : 1);
      else if (k === "d" || k === "1") go(anchor, "day");
      else if (k === "w" || k === "0") go(anchor, "week");
      else if (k === "m") go(anchor, "month");
      else if (/^[2-9]$/.test(k)) go(anchor, "days", Number(k));
      else if (e.key === "/") find();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="absolute inset-0 flex overflow-hidden">
      {left && (
        <div className="hidden lg:flex">
          <PlannerSide
            t={t}
            lang={lang}
            anchor={anchor}
            view={view}
            events={events}
            people={people}
            doctors={doctors}
            hidden={hidden}
            // a day with plans opens on its own, with its cards; any other just moves the calendar
            onPick={(d) => go(d, shown.some((ev) => ev.date === dayKey(d)) ? "day" : view)}
            onAdd={(extra) => addWith(extra)}
            onDoctor={bookDoctor}
            onEditDoctor={setDoctorEditing}
            onAddDoctor={(prefill) => setDoctorEditing(prefill ?? {})}
            onFind={find}
            onFold={() => LEFT.set("closed")}
            onExport={exportAll}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Week ▾ · Today · ‹ › on the right; the folded sides' buttons at the ends (clear of the
            right side, which floats over the calendar below) */}
        <div className={cn("flex h-12 shrink-0 items-center justify-between gap-2 px-3", right && "xl:pe-[20.75rem]")}>
          <span>
            {!left && (
              <button type="button" onClick={() => LEFT.set("open")} aria-label={t.side.unfold} title={t.side.unfold} className={cn(ICON_BUTTON, "hidden lg:grid")}>
                <PanelLeft className="size-4.5 rtl:-scale-x-100" />
              </button>
            )}
          </span>
          <div className="flex items-center gap-2">
            <ViewMenu
              t={t}
              view={view}
              count={count}
              weekends={weekends}
              weekNumbers={weekNumbers}
              onView={(v, n) => go(anchor, v, n)}
              onWeekends={() => WEEKENDS.set(weekends ? "off" : "on")}
              onWeekNumbers={() => WEEK_NUMBERS.set(weekNumbers ? "off" : "on")}
              onSettings={() => router.push(`/${lang}/app/settings`)}
            />
            {/* ‹ › moves by the view; in Month, ˄ ˅ as the months run down */}
            <span className="flex">
              <button type="button" onClick={() => move(-1)} aria-label={t.prev} className={ICON_BUTTON}>
                {view === "month" ? <ChevronUp className="size-4.5" /> : <ChevronLeft className="size-4.5 rtl:rotate-180" />}
              </button>
              <button type="button" onClick={() => move(1)} aria-label={t.next} className={ICON_BUTTON}>
                {view === "month" ? <ChevronDown className="size-4.5" /> : <ChevronRight className="size-4.5 rtl:rotate-180" />}
              </button>
            </span>
            <button
              type="button"
              onClick={() => openAdd()}
              title={`${t.add} (C)`}
              className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-foreground px-3 text-[13px] font-semibold text-background transition-opacity hover:opacity-90"
            >
              <Plus className="size-4" />
              <span className="hidden sm:inline">{t.add}</span>
            </button>
            {!right && (
              <button type="button" onClick={() => RIGHT.set("open")} aria-label={t.right.unfold} title={t.right.unfold} className={cn(ICON_BUTTON, "hidden xl:grid")}>
                <PanelRight className="size-4.5 rtl:-scale-x-100" />
              </button>
            )}
          </div>
        </div>

        {/* the title, how many plans it holds, and the four counts */}
        <div className="flex shrink-0 flex-col gap-4 px-6 pt-1 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-[1.75rem] leading-tight font-bold tracking-tight">{title}</h2>
              {/* on today: a quiet red "Today"; away from it: a button back, its arrow pointing the way */}
              {away === 0 ? (
                <span className="flex h-7 items-center gap-1.5 rounded-full bg-red-500/10 px-2.5 text-[12px] font-semibold text-red-500 select-none">
                  <span className="size-1.5 rounded-full bg-red-500" />
                  {t.today}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => go(new Date())}
                  title={`${t.backToday} (T)`}
                  className="flex h-7 cursor-pointer items-center gap-1.5 rounded-full bg-foreground px-3 text-[12px] font-semibold text-background transition-opacity hover:opacity-90"
                >
                  {away < 0 && <ArrowLeft className="size-3.5 rtl:rotate-180" />}
                  {t.backToday}
                  {away > 0 && <ArrowRight className="size-3.5 rtl:rotate-180" />}
                </button>
              )}
            </div>
            <p className="text-sm text-muted-foreground">{planCount(inSpan, t.stats, view)}</p>
          </div>
          <PlanStats events={shown} from={spanFrom} to={spanTo} before={before} view={view} t={t.stats} />
        </div>

        <div className="flex min-h-0 flex-1 flex-col px-6 pb-6">

        {view === "month" ? (
          <MonthGrid
            anchor={anchor}
            events={shown}
            people={people}
            lang={lang}
            more={t.more}
            holidays={holidays}
            weekends={weekends}
            weekNumbers={weekNumbers}
            onDay={(d) => go(d, "day")}
            onAdd={openAdd}
            onOpen={setEditing}
          />
        ) : (
          <TimeGrid
            key={`${view}${count}`}
            days={days}
            events={shown}
            people={people}
            doctors={doctors}
            kinds={t.kinds}
            lang={lang}
            nowMinutes={nowMinutes}
            allDay={t.allDay}
            holidays={holidays}
            week={weekNumbers ? t.weekShort.replace("{n}", isoWeek(days.find((d) => d.getDay() === 1) ?? days[0])) : null}
            onAdd={openAdd}
            onOpen={setEditing}
          />
        )}
        </div>
      </div>

      {/* the right side floats over the calendar (it doesn't squeeze it), sliding in from the end */}
      {right && (
        <div className="absolute inset-y-0 end-0 z-30 hidden bg-background shadow-[-12px_0_32px_-12px_rgb(0_0_0/0.25)] duration-200 animate-in slide-in-from-right-8 fade-in-0 xl:flex rtl:slide-in-from-left-8">
          <PlannerRight
            ref={searchRef}
            t={t}
            lang={lang}
            events={events}
            people={people}
            hidden={hidden}
            family={family}
            exported={exported}
            query={query}
            onQuery={setQuery}
            onOpen={openPlan}
            onAdd={addWith}
            onExport={exportAll}
            onFold={() => RIGHT.set("closed")}
          />
        </div>
      )}

      <CalendarConnect open={connectOpen} onOpenChange={setConnectOpen} t={t} onConnect={connect} />

      <DoctorDialog
        open={doctorEditing != null}
        initial={doctorEditing}
        lang={lang}
        t={t}
        onClose={() => setDoctorEditing(null)}
        search={search}
        onSave={keepDoctor}
        onRemove={dropDoctor}
      />

      <EventDialog
        open={editing != null}
        initial={editing}
        people={people}
        doctors={doctors}
        events={events}
        lang={lang}
        t={t}
        myName={profile.name}
        onClose={() => setEditing(null)}
        onSave={save}
        onDelete={remove}
        onAddDoctor={() => setDoctorEditing({})}
      />
    </div>
  );
}
