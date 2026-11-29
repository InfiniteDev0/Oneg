"use client";

// The planner's left side, laid out as Notion Calendar's:
//   the top        fold the side, find a plan, add a plan
//   the month      MonthPicker: the week being looked at shaded, today in red
//   Meet with…     type a name: you, your family (and your doctors, once saved) to plan with
//   the calendars  yours (Default) and each family member's, ticked to show; add someone
//   Export         your plans as a calendar file for Google, Apple or Outlook

import { useState } from "react";
import { CalendarArrowUp, PanelLeft, Pencil, PenSquare, Plus, Search, UserRound, Video, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { DoctorAvatar } from "@/components/app/doctor-avatar";
import { DEMO_ACCOUNT } from "@/lib/demo-account";
import { addDays, addMember, isEmail, removeMember, sameDay, toggleHidden } from "@/lib/planner";
import { availableNow, isFree, nextFree } from "@/lib/my-doctors";
import { MonthPicker } from "./month-picker";

export const ICON_BUTTON =
  "grid size-8 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground";
const ROW = "flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] transition-colors hover:bg-foreground/[0.04]";

// a doctor's initials, on a round chip

// "Available now · until 5:00 PM" or "Next free: Tue 9:00 AM"
export function doctorStatus(doc, events, lang, t, now = new Date()) {
  const d = t.doctors;
  const time = (m) => new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString(lang, { hour: "numeric", minute: "2-digit" });
  const live = availableNow(doc, now);
  if (live.now && isFree(doc, events, now, now.getHours() * 60 + now.getMinutes(), now.getHours() * 60 + now.getMinutes() + 15)) {
    return { free: true, label: d.nowFree.replace("{time}", time(live.until)) };
  }
  const next = nextFree(doc, events, now);
  if (!next) return { free: false, label: d.noFree };
  const day = sameDay(next.date, now) ? t.today : sameDay(next.date, addDays(now, 1)) ? t.tomorrow : next.date.toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "short" });
  return { free: false, label: d.nextFree.replace("{when}", `${day} ${time(next.start)}`), next };
}

/**
 * a doctor's dot: green, free now; amber, seeing patients later today; red, not today. With the
 * planner's words (t), also what it means, for a title.
 */
export function statusTone(doc, status, t, now = new Date()) {
  const minute = now.getHours() * 60 + now.getMinutes();
  const later = (doc.hours?.[now.getDay()] ?? []).some(([, to]) => to > minute);
  const key = status.free ? "now" : later ? "later" : "notToday";
  const dot = { now: "bg-emerald-500", later: "bg-amber-500", notToday: "bg-red-500" }[key];
  return { key, dot, label: t?.doctors?.tone?.[key] };
}

export function PlannerSide({ t, lang, anchor, view, events, people, doctors, hidden, onPick, onAdd, onDoctor, onEditDoctor, onAddDoctor, onFind, onFold, onExport }) {
  const s = t.side;
  const [naming, setNaming] = useState(null);
  const [meet, setMeet] = useState("");
  const busy = new Set(events.filter((e) => !hidden.includes(e.who)).map((e) => e.date));
  const q = meet.trim().toLowerCase();
  const matches = q ? people.filter((p) => p.name.toLowerCase().includes(q)) : [];
  const doctorMatches = q ? doctors.filter((d) => [d.name, d.specialty, d.place].some((x) => x?.toLowerCase().includes(q))) : [];

  const add = () => {
    if (naming?.trim()) addMember(naming);
    setNaming(null);
  };

  return (
    <aside className="flex w-72 shrink-0 flex-col border-e border-border bg-foreground/[0.015]">
      <div className="flex h-12 shrink-0 items-center justify-between px-2">
        <button type="button" onClick={onFold} aria-label={s.fold} title={s.fold} className={ICON_BUTTON}>
          <PanelLeft className="size-4.5 rtl:-scale-x-100" />
        </button>
        <span className="flex">
          <button type="button" onClick={onFind} aria-label={t.right.search} title={t.right.search} className={ICON_BUTTON}>
            <Search className="size-4.5" />
          </button>
          <button type="button" onClick={onAdd} aria-label={t.add} title={`${t.add} (C)`} className={ICON_BUTTON}>
            <PenSquare className="size-4.5" />
          </button>
        </span>
      </div>

      <div className="scrollbar-pill flex min-h-0 flex-1 flex-col overflow-y-auto pb-4">
        <MonthPicker value={anchor} view={view} lang={lang} busy={busy} labels={s} onPick={onPick} />

        {/* Meet with…: someone to plan something with */}
        <div className="mt-5 flex flex-col gap-1.5 border-t border-border px-2 pt-4">
          <span className="px-2 text-[13px] font-semibold">{s.meetTitle}</span>
          <label className="flex h-9 items-center gap-2 rounded-lg bg-foreground/[0.05] px-2.5">
            <UserRound className="size-4 shrink-0 text-muted-foreground" />
            <input
              value={meet}
              onChange={(e) => setMeet(e.target.value)}
              placeholder={s.meet}
              aria-label={s.meet}
              className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground"
            />
          </label>
          {meet.trim() && (
            <div className="flex flex-col">
              {matches.length === 0 && doctorMatches.length === 0 ? (
                // no one by that name: add them, as family or as a doctor (or invite an email)
                <>
                  <p className="px-2 py-1.5 text-xs text-muted-foreground">{s.meetNone}</p>
                  {isEmail(meet.trim()) ? (
                    <button
                      type="button"
                      onClick={() => {
                        onAdd({ kind: "meeting", guests: [meet.trim()] });
                        setMeet("");
                      }}
                      className={cn(ROW, "cursor-pointer text-start")}
                    >
                      <Video className="size-4 text-muted-foreground" />
                      <span className="truncate">{s.inviteEmail.replace("{email}", meet.trim())}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const member = addMember(meet);
                          setMeet("");
                          if (member) onAdd({ who: member.id });
                        }}
                        className={cn(ROW, "cursor-pointer text-start")}
                      >
                        <Plus className="size-4 text-muted-foreground" />
                        <span className="truncate">{s.addAsFamily.replace("{name}", meet.trim())}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onAddDoctor({ name: meet.trim() });
                          setMeet("");
                        }}
                        className={cn(ROW, "cursor-pointer text-start")}
                      >
                        <Plus className="size-4 text-muted-foreground" />
                        <span className="truncate">{s.addAsDoctor.replace("{name}", meet.trim())}</span>
                      </button>
                    </>
                  )}
                </>
              ) : (
                [
                  ...doctorMatches.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => {
                        onDoctor(doc);
                        setMeet("");
                      }}
                      className={cn(ROW, "cursor-pointer text-start")}
                    >
                      <DoctorAvatar doc={doc} />
                      <span className="flex-1 truncate">{doc.name}</span>
                      <span className="text-[11px] text-muted-foreground">{t.doctors.book}</span>
                    </button>
                  )),
                  ...matches.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onAdd({ who: p.id });
                      setMeet("");
                    }}
                    className={cn(ROW, "cursor-pointer text-start")}
                  >
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.colour }} />
                    <span className="flex-1 truncate">{p.name}</span>
                    <span className="text-[11px] text-muted-foreground">{s.planWith}</span>
                  </button>
                  )),
                ]
              )}
            </div>
          )}
        </div>

        {/* My doctors: who's free now, or when they're next free; click to book with them */}
        <div className="mt-5 flex flex-col gap-0.5 border-t border-border px-2 pt-4">
          <span className="px-2 pb-1 text-[13px] font-semibold">{t.doctors.title}</span>
          {doctors.length === 0 && <p className="px-2 pb-1 text-xs leading-relaxed text-muted-foreground">{t.doctors.empty}</p>}
          {doctors.map((doc) => {
            const status = doctorStatus(doc, events, lang, t);
            return (
              <div key={doc.id} className="group flex items-center gap-1 rounded-md transition-colors hover:bg-foreground/[0.04]">
                <button type="button" onClick={() => onDoctor(doc)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-2 py-1.5 text-start">
                  <span className="relative">
                    <DoctorAvatar doc={doc} />
                    <span className={cn("absolute -end-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-background", statusTone(doc, status).dot)} title={statusTone(doc, status, t).label} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[13px] font-medium">{doc.name}</span>
                    <span className={cn("truncate text-[11px]", status.free ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
                      {doc.specialty ? `${doc.specialty} · ` : ""}
                      {status.label}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onEditDoctor(doc)}
                  aria-label={t.doctors.edit.replace("{name}", doc.name)}
                  className="me-1 grid size-6 shrink-0 cursor-pointer place-items-center rounded text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100"
                >
                  <Pencil className="size-3.5" />
                </button>
              </div>
            );
          })}
          <button type="button" onClick={() => onAddDoctor()} className={cn(ROW, "cursor-pointer text-muted-foreground hover:text-foreground")}>
            <Plus className="size-4" />
            {t.doctors.add}
          </button>
        </div>

        {/* the calendars: yours and your family's */}
        <div className="mt-5 flex flex-col gap-0.5 border-t border-border px-2 pt-4">
          <span className="truncate px-2 pb-1 text-xs font-medium text-muted-foreground">{DEMO_ACCOUNT.email}</span>
          {people.map((p) => {
            const shown = !hidden.includes(p.id);
            return (
              <div key={p.id} className={cn(ROW, "group")}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={shown}
                  onClick={() => toggleHidden(p.id)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-start"
                >
                  <span
                    className="grid size-4 shrink-0 place-items-center rounded-[5px] border-2 transition-colors"
                    style={{ borderColor: p.colour, backgroundColor: shown ? p.colour : "transparent" }}
                  />
                  <span className="truncate font-medium">{p.name}</span>
                  {p.id === "me" && <span className="shrink-0 text-xs text-muted-foreground">{s.default}</span>}
                </button>
                {p.id !== "me" && (
                  <button
                    type="button"
                    onClick={() => removeMember(p.id)}
                    aria-label={s.removeMember.replace("{name}", p.name)}
                    className="grid size-6 cursor-pointer place-items-center rounded text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            );
          })}
          {/* Kenya's public holidays, as a calendar of their own */}
          <button
            type="button"
            role="checkbox"
            aria-checked={!hidden.includes("holidays")}
            onClick={() => toggleHidden("holidays")}
            className={cn(ROW, "cursor-pointer text-start")}
          >
            <span
              className="grid size-4 shrink-0 place-items-center rounded-[5px] border-2 border-emerald-500 transition-colors"
              style={{ backgroundColor: hidden.includes("holidays") ? "transparent" : "#10b981" }}
            />
            <span className="truncate font-medium">{s.holidays}</span>
          </button>
          {naming == null ? (
            <button type="button" data-add-member onClick={() => setNaming("")} className={cn(ROW, "cursor-pointer text-muted-foreground hover:text-foreground")}>
              <Plus className="size-4" />
              {s.addMember}
            </button>
          ) : (
            <input
              autoFocus
              value={naming}
              onChange={(e) => setNaming(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") add();
                if (e.key === "Escape") setNaming(null);
              }}
              onBlur={add}
              placeholder={s.memberName}
              aria-label={s.addMember}
              className="mx-1 h-8 rounded-md bg-foreground/[0.05] px-2.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          )}
        </div>

        {/* your plans, for another calendar app */}
        <div className="mt-5 border-t border-border px-2 pt-4">
          <button
            type="button"
            onClick={onExport}
            className={cn(ROW, "w-full cursor-pointer text-muted-foreground hover:text-foreground")}
          >
            <CalendarArrowUp className="size-4" />
            {s.export}
          </button>
          <p className="px-2 pt-1 text-[11px] leading-relaxed text-muted-foreground">{s.exportBody}</p>
        </div>
      </div>
    </aside>
  );
}
