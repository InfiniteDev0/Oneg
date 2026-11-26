"use client";

// A plan, added or opened: Lenzro's EventDialog (a document: the title large, a note, then a
// table of details, Delete on the left and Cancel / Save on the right), with Oneg's details:
//   Type      appointment, check-up, therapy, health programme, medicine, meeting, other
//   For       you, or someone in your family
//   Date      a small month to pick from
//   Time      from and to, picked from a list of quarter hours (no <select>)
//   Where     the hospital, clinic or address
//   Link      a meeting's Zoom or Google Meet link (or start a new one)
//   Guests    a meeting's guests, by email, and an invite to send them
//   Reminder  none, at the time, 10 minutes, an hour or a day before

import { useEffect, useRef, useState } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { Bell, CalendarDays, Check, CircleAlert, CircleCheck, Clock, ExternalLink, Link2, MapPin, Plus, Send, Stethoscope, Tag, UserRound, Users, Video, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MiniCalendar } from "@/components/app/notes/mini-calendar";
import { cn } from "@/lib/utils";
import { KINDS, REMINDERS, dayKey, fromDayKey, inviteMail, isEmail, isLink, kindOf, meetingService, timeLabel } from "@/lib/planner";
import { hoursOn, hoursSummary, isFree, nextFree } from "@/lib/my-doctors";

export const BLANK = {
  id: null,
  title: "",
  note: "",
  kind: "appointment",
  who: "me",
  date: dayKey(new Date()),
  startHour: 9,
  startMin: 0,
  endHour: 10,
  endMin: 0,
  place: "",
  link: "",
  guests: [],
  doctorId: null,
  remind: 60,
};

// every quarter hour of the day
const SLOTS = Array.from({ length: 96 }, (_, i) => [Math.floor(i / 4), (i % 4) * 15]);
const VALUE = "flex h-8 min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] font-medium transition-colors hover:bg-foreground/[0.06]";
const CHOICE = "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-start text-[13px] transition-colors hover:bg-foreground/[0.06]";
const INPUT = "h-8 w-full min-w-0 rounded-md bg-transparent px-2 text-[13px] outline-none transition-colors placeholder:text-muted-foreground/60 hover:bg-foreground/[0.04] focus:bg-foreground/[0.05]";

// one row of details: its icon and name on the left, the value on the right
function Row({ icon: Icon, label, children }) {
  return (
    <div className="-mx-2 flex min-h-9 items-center rounded-md px-2 transition-colors hover:bg-foreground/[0.02]">
      <span className="flex w-28 shrink-0 items-center gap-2.5 text-[13px] text-muted-foreground select-none">
        <Icon className="size-3.5" />
        {label}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

// a list of choices in a popover
function Pick({ value, children, items, onPick, width = "w-52" }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<button type="button" className={VALUE}>{value}</button>} />
      <PopoverContent align="start" sideOffset={4} className={cn(width, "gap-0.5 p-1.5")}>
        {items.map(({ key, label, lead, on }) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              onPick(key);
              setOpen(false);
            }}
            className={cn(CHOICE, on && "bg-foreground/[0.06] font-medium")}
          >
            {lead}
            <span className="min-w-0 flex-1 truncate">{label}</span>
            {on && <Check className="size-3.5 shrink-0" />}
          </button>
        ))}
        {/* more at the foot; given as (close) => …, it can shut the list */}
        {typeof children === "function" ? children(() => setOpen(false)) : children}
      </PopoverContent>
    </Popover>
  );
}

// a time, picked from the quarter hours (the list opens at the one picked)
// allow(minutes) (optional): which times are on offer (not past ones; a doctor's free ones)
export function TimePick({ h, m, lang, onPick, after, allow }) {
  const [open, setOpen] = useState(false);
  const listRef = useRef(null);
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => listRef.current?.querySelector("[data-on]")?.scrollIntoView({ block: "center" }));
    return () => cancelAnimationFrame(id);
  }, [open]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<button type="button" className={cn(VALUE, "tabular-nums")}>{timeLabel(h, m, lang)}</button>} />
      <PopoverContent align="start" sideOffset={4} className="w-36 p-1.5">
        <div ref={listRef} className="scrollbar-pill flex max-h-60 flex-col gap-0.5 overflow-y-auto">
          {SLOTS.filter(([sh, sm]) => (!after || sh * 60 + sm > after) && (!allow || allow(sh * 60 + sm))).map(([sh, sm]) => {
            const on = sh === h && sm === m;
            return (
              <button
                key={`${sh}:${sm}`}
                type="button"
                data-on={on ? "" : undefined}
                onClick={() => {
                  onPick(sh, sm);
                  setOpen(false);
                }}
                className={cn(CHOICE, "tabular-nums", on && "bg-foreground/[0.08] font-medium")}
              >
                {timeLabel(sh, sm, lang)}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function EventDialog({ open, initial, people, doctors = [], events = [], lang, t, myName, onClose, onSave, onDelete, onAddDoctor }) {
  const d = t.dialog;
  const [form, setForm] = useState(BLANK);
  const [dateOpen, setDateOpen] = useState(false);
  const [guest, setGuest] = useState("");

  // a fresh copy each time it opens
  useEffect(() => {
    if (!open) return;
    setForm({ ...BLANK, ...initial });
    setGuest("");
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const meeting = form.kind === "meeting";

  // + Add a doctor from the Doctor list: once they're saved, they're this plan's doctor
  const [waitingDoctor, setWaitingDoctor] = useState(false);
  const knownDoctors = useRef(new Set());
  useEffect(() => {
    if (!waitingDoctor) return;
    const added = doctors.find((x) => !knownDoctors.current.has(x.id));
    if (!added) return;
    setWaitingDoctor(false);
    setForm((f) => ({
      ...f,
      doctorId: added.id,
      place: f.place || added.place,
      title: f.title.trim() ? f.title : t.doctors.withTitle.replace("{name}", added.name),
    }));
  }, [doctors, waitingDoctor, t]);
  const start = form.startHour * 60 + form.startMin;
  const end = form.endHour * 60 + form.endMin;
  const length = Math.max(end - start, 15);
  const linkBad = form.link && !isLink(form.link);

  // now: a new plan can't be in the past
  const isNew = !form.id;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const todayKey = dayKey(now);
  const past = isNew && (form.date < todayKey || (form.date === todayKey && start < nowMin));

  // the doctor, and whether they're free at the time picked
  const withDoctor = !["programme", "medicine"].includes(form.kind);
  const doctor = withDoctor ? doctors.find((x) => x.id === form.doctorId) : null;
  const day = fromDayKey(form.date);
  const freeThen = doctor ? isFree(doctor, events, day, start, end, form.id) : true;

  // what's on offer: no past days or times; with a doctor, only their days and their free times
  const dayDisabled = (d) => (isNew && dayKey(d) < todayKey) || (!!doctor && hoursOn(doctor, d).length === 0);
  const startAllowed = (m) => !(isNew && form.date === todayKey && m < nowMin) && (!doctor || isFree(doctor, events, day, m, m + length, form.id));
  const endAllowed = (m) => !doctor || isFree(doctor, events, day, start, m, form.id);
  const at = (s, len) => ({ startHour: Math.floor(s / 60), startMin: s % 60, endHour: Math.floor((s + len) / 60), endMin: (s + len) % 60 });
  // the doctor's first free start on a day, that long (not in the past), or null
  const firstFree = (doc, d, len) => {
    for (const [a, b] of hoursOn(doc, d))
      for (let s = a; s + len <= b; s += 15) {
        if (isNew && dayKey(d) === todayKey && s < nowMin) continue;
        if (isFree(doc, events, d, s, s + len, form.id)) return s;
      }
    return null;
  };
  // a new day keeps the time if it still works; else the doctor's first free time that day,
  // or (today) the next quarter hour
  const pickDate = (d) => {
    const patch = { date: dayKey(d) };
    if (doctor && !isFree(doctor, events, d, start, start + length, form.id)) {
      const s = firstFree(doctor, d, length);
      if (s != null) Object.assign(patch, at(s, length));
    } else if (isNew && dayKey(d) === todayKey && start < nowMin) {
      const s = Math.ceil(nowMin / 15) * 15;
      if (s + length < 24 * 60) Object.assign(patch, at(s, length));
    }
    set(patch);
  };
  const canSave = form.title.trim() && end > start && !linkBad && !past;

  // a new start keeps the length; an end before the start moves to an hour after it
  const pickStart = (h, m) => {
    const next = Math.min(h * 60 + m + length, 23 * 60 + 45);
    set({ startHour: h, startMin: m, endHour: Math.floor(next / 60), endMin: next % 60 });
  };
  const addGuest = () => {
    const email = guest.trim().replace(/,$/, "");
    if (!isEmail(email) || form.guests.includes(email)) return;
    set({ guests: [...form.guests, email] });
    setGuest("");
  };
  const save = () => {
    if (!canSave) return;
    // a meeting keeps its link and guests; other plans don't carry them
    onSave({
      ...form,
      title: form.title.trim(),
      link: meeting ? form.link.trim() : "",
      guests: meeting ? form.guests : [],
      doctorId: withDoctor ? form.doctorId ?? null : null,
    });
    onClose();
  };

  const kind = kindOf(form.kind);
  const person = people.find((p) => p.id === form.who) ?? people[0];

  const remindKey = REMINDERS.find(([, mins]) => mins === form.remind)?.[0] ?? "none";
  const service = meetingService(form.link);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/40 duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Popup className="fixed start-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl bg-white text-foreground shadow-2xl outline-none duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 rtl:translate-x-1/2 dark:bg-[oklch(0.222_0.004_84.4)]">
          <div className="scrollbar-pill min-h-0 overflow-y-auto">
            {/* the title, large, and a note */}
            <div className="relative px-7 pt-7 pb-4">
              <DialogPrimitive.Close aria-label={d.cancel} className="absolute end-4 top-4 grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground">
                <X className="size-4" />
              </DialogPrimitive.Close>
              <DialogPrimitive.Title className="sr-only">{form.id ? d.editTitle : d.newTitle}</DialogPrimitive.Title>
              <textarea
                value={form.title}
                onChange={(e) => {
                  set({ title: e.target.value });
                  e.target.style.height = "auto";
                  e.target.style.height = `${e.target.scrollHeight}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.currentTarget.nextElementSibling?.focus();
                  }
                }}
                placeholder={d.untitled}
                rows={1}
                autoFocus
                className="w-full resize-none overflow-hidden bg-transparent pe-8 text-2xl leading-tight font-bold outline-none placeholder:text-muted-foreground/40"
              />
              <textarea
                value={form.note}
                onChange={(e) => set({ note: e.target.value })}
                placeholder={d.note}
                rows={2}
                className="mt-2 w-full resize-none bg-transparent text-sm leading-relaxed text-muted-foreground outline-none placeholder:text-muted-foreground/50"
              />
            </div>

            {/* the details */}
            <div className="border-t border-border px-7 pt-3 pb-4">
              <p className="mb-1 text-[11px] font-semibold tracking-wider text-muted-foreground/70 uppercase">{d.properties}</p>

              <Row icon={Tag} label={d.kind}>
                <Pick
                  value={
                    <>
                      <span className={cn("size-2.5 rounded-full", kind.dot)} />
                      {t.kinds[form.kind]}
                    </>
                  }
                  items={KINDS.map((k) => ({ key: k.key, label: t.kinds[k.key], lead: <span className={cn("size-2.5 shrink-0 rounded-full", k.dot)} />, on: k.key === form.kind }))}
                  onPick={(key) => set({ kind: key })}
                />
              </Row>

              <Row icon={UserRound} label={d.who}>
                <Pick
                  value={
                    <>
                      <span className="size-2.5 rounded-full" style={{ backgroundColor: person.colour }} />
                      <span className="truncate">{person.id === "me" ? `${person.name} (${t.side.you})` : person.name}</span>
                    </>
                  }
                  items={people.map((p) => ({
                    key: p.id,
                    label: p.id === "me" ? `${p.name} (${t.side.you})` : p.name,
                    lead: <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.colour }} />,
                    on: p.id === form.who,
                  }))}
                  onPick={(key) => set({ who: key })}
                />
              </Row>

              {/* a doctor from My doctors: their place comes with them, and their hours are checked */}
              {withDoctor && (
                <>
                  <Row icon={Stethoscope} label={t.doctors.field}>
                    <Pick
                      width="w-64"
                      value={doctor ? <span className="truncate">{doctor.name}</span> : <span className="text-muted-foreground">{t.doctors.none}</span>}
                      items={[
                        { key: "", label: t.doctors.none, on: !doctor },
                        ...doctors.map((doc) => ({ key: doc.id, label: doc.specialty ? `${doc.name} · ${doc.specialty}` : doc.name, on: doc.id === form.doctorId })),
                      ]}
                      onPick={(key) => {
                        const doc = doctors.find((x) => x.id === key);
                        // a doctor who isn't free then: the plan moves to their next free time
                        let when = {};
                        if (doc && !isFree(doc, events, day, start, start + length, form.id)) {
                          const slot = nextFree(doc, events, day > now ? day : now, length, form.id);
                          if (slot) when = { date: dayKey(slot.date), ...at(slot.start, length) };
                        }
                        set({
                          doctorId: doc ? doc.id : null,
                          place: doc && !form.place ? doc.place : form.place,
                          title: doc && !form.title.trim() ? t.doctors.withTitle.replace("{name}", doc.name) : form.title,
                          ...when,
                        });
                      }}
                    >
                      {(close) => (
                        <>
                          {doctors.length === 0 && <p className="px-2.5 py-1.5 text-xs text-muted-foreground">{t.doctors.empty}</p>}
                          {onAddDoctor && (
                            <>
                              <div className="my-1 h-px bg-border" />
                              <button
                                type="button"
                                onClick={() => {
                                  close();
                                  knownDoctors.current = new Set(doctors.map((x) => x.id));
                                  setWaitingDoctor(true);
                                  onAddDoctor();
                                }}
                                className={cn(CHOICE, "text-muted-foreground hover:text-foreground")}
                              >
                                <Plus className="size-3.5 shrink-0" />
                                {t.doctors.add}
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </Pick>
                  </Row>
                  {doctor && (
                    <div className="mb-1 ms-28 flex flex-col gap-1 rounded-lg bg-foreground/[0.04] px-3 py-2 text-xs">
                      {freeThen ? (
                        <span className="flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                          <CircleCheck className="size-3.5" />
                          {t.doctors.freeThen.replace("{name}", doctor.name)}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
                          <CircleAlert className="size-3.5" />
                          {t.doctors.busyThen.replace("{name}", doctor.name)}
                        </span>
                      )}
                      <span className="text-muted-foreground">{hoursSummary(doctor, lang, t.doctors.dialog.closed)}</span>
                    </div>
                  )}
                </>
              )}

              <Row icon={CalendarDays} label={d.date}>
                <Popover open={dateOpen} onOpenChange={setDateOpen}>
                  <PopoverTrigger
                    render={
                      <button type="button" className={VALUE}>
                        {fromDayKey(form.date).toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "long", year: "numeric" })}
                      </button>
                    }
                  />
                  <PopoverContent align="start" sideOffset={4} className="w-auto p-3">
                    <MiniCalendar
                      value={fromDayKey(form.date)}
                      isDisabled={dayDisabled}
                      onPick={(d) => {
                        pickDate(d);
                        setDateOpen(false);
                      }}
                    />
                  </PopoverContent>
                </Popover>
              </Row>

              <Row icon={Clock} label={d.time}>
                <div className="flex items-center gap-1">
                  <TimePick h={form.startHour} m={form.startMin} lang={lang} allow={startAllowed} onPick={pickStart} />
                  <span className="text-muted-foreground">–</span>
                  <TimePick h={form.endHour} m={form.endMin} lang={lang} after={start} allow={endAllowed} onPick={(h, m) => set({ endHour: h, endMin: m })} />
                </div>
              </Row>
              {past && <p className="ps-28 pb-1 text-xs text-red-500">{d.past}</p>}

              {meeting ? (
                <>
                  {/* the call: a link pasted in, or a new one started */}
                  <Row icon={Video} label={d.link}>
                    <input
                      value={form.link}
                      onChange={(e) => set({ link: e.target.value })}
                      placeholder={d.linkHint}
                      dir="ltr"
                      inputMode="url"
                      aria-invalid={linkBad || undefined}
                      className={cn(INPUT, linkBad && "text-red-500")}
                    />
                  </Row>
                  <div className="flex flex-wrap items-center gap-1.5 ps-28 pb-1">
                    {form.link && !linkBad ? (
                      <a href={form.link} target="_blank" rel="noopener noreferrer" className="inline-flex h-7 items-center gap-1.5 rounded-md bg-foreground/[0.06] px-2.5 text-xs font-medium transition-colors hover:bg-foreground/[0.1]">
                        <ExternalLink className="size-3.5" />
                        {d.join.replace("{service}", t.services[service] ?? t.services.link)}
                      </a>
                    ) : (
                      <>
                        <a href="https://meet.google.com/new" target="_blank" rel="noopener noreferrer" className="inline-flex h-7 items-center gap-1.5 rounded-md bg-foreground/[0.06] px-2.5 text-xs font-medium transition-colors hover:bg-foreground/[0.1]">
                          <Video className="size-3.5" />
                          {d.newMeet}
                        </a>
                        <a href="https://zoom.us/meeting/schedule" target="_blank" rel="noopener noreferrer" className="inline-flex h-7 items-center gap-1.5 rounded-md bg-foreground/[0.06] px-2.5 text-xs font-medium transition-colors hover:bg-foreground/[0.1]">
                          <Link2 className="size-3.5" />
                          {d.newZoom}
                        </a>
                      </>
                    )}
                  </div>
                  {!form.link && <p className="ps-28 pb-1 text-[11px] text-muted-foreground">{d.linkHow}</p>}

                  {/* the guests: an email, then Enter */}
                  <Row icon={Users} label={d.guests}>
                    <input
                      value={guest}
                      onChange={(e) => setGuest(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === ",") {
                          e.preventDefault();
                          addGuest();
                        }
                      }}
                      onBlur={addGuest}
                      type="email"
                      dir="ltr"
                      placeholder={d.guestHint}
                      className={INPUT}
                    />
                  </Row>
                  {form.guests.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 ps-28 pb-1">
                      {form.guests.map((g) => (
                        <span key={g} dir="ltr" className="inline-flex h-7 items-center gap-1 rounded-full bg-foreground/[0.06] ps-2.5 pe-1 text-xs">
                          {g}
                          <button
                            type="button"
                            aria-label={d.removeGuest.replace("{email}", g)}
                            onClick={() => set({ guests: form.guests.filter((x) => x !== g) })}
                            className="grid size-5 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                          >
                            <X className="size-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <Row icon={MapPin} label={d.place}>
                  <input value={form.place} onChange={(e) => set({ place: e.target.value })} placeholder={d.placeHint} className={INPUT} />
                </Row>
              )}

              <Row icon={Bell} label={d.remind}>
                <Pick
                  value={t.remind[remindKey]}
                  items={REMINDERS.map(([key, mins]) => ({ key, label: t.remind[key], on: mins === form.remind }))}
                  onPick={(key) => set({ remind: REMINDERS.find(([k]) => k === key)[1] })}
                />
              </Row>
            </div>
          </div>

          {/* Delete on the left; Cancel and Save on the right (and, for a meeting with guests, the invite) */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-7 py-3.5">
            {form.id ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(form.id);
                  onClose();
                }}
                className="cursor-pointer text-[13px] font-medium text-red-500/80 transition-colors hover:text-red-500"
              >
                {d.delete}
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              {meeting && form.guests.length > 0 && form.title.trim() && (
                <a
                  href={inviteMail(form, lang, myName)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                >
                  <Send className="size-3.5" />
                  {d.invite}
                </a>
              )}
              <button type="button" onClick={onClose} className="h-8 cursor-pointer rounded-lg px-3 text-[13px] text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground">
                {d.cancel}
              </button>
              <button
                type="button"
                onClick={save}
                disabled={!canSave}
                className="h-8 cursor-pointer rounded-lg bg-foreground px-4 text-[13px] font-semibold text-background transition-opacity disabled:cursor-default disabled:opacity-30"
              >
                {form.id ? d.save : d.create}
              </button>
            </div>
          </div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

