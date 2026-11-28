"use client";

// Home's Your Health: what's happening with you and your family, from the Planner and My doctors.
//   Today         the appointment on now (Ongoing) or next today; failing that, the next one at
//                 all; with Join call for a video call, or the way to the Planner
//   My appointments  Planned (still to come) and Completed (gone by), the doctor (or the plan's
//                 name), their specialty (or the kind), the day and time
//   My family     you and the family who share the account, each with their next plan
// Drawn in the browser only: the plans live there (and "now" is the browser's).

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CalendarPlus, ChevronRight, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { initialsOf, useProfile } from "@/lib/account";
import { useDoctors } from "@/lib/my-doctors";
import { endOf, people, startOf, timeLabel, upcoming, useEvents, useFamily } from "@/lib/planner";

const noop = () => () => {};
const CARD = "rounded-2xl border border-border p-5";

export function YourHealth({ t, kinds, lang }) {
  const ready = useSyncExternalStore(noop, () => true, () => false);
  return ready ? <Health t={t} kinds={kinds} lang={lang} /> : null;
}

function Health({ t, kinds, lang }) {
  const events = useEvents();
  const family = useFamily();
  const doctors = useDoctors();
  const profile = useProfile();
  const [tab, setTab] = useState("planned");
  const now = new Date();
  const everyone = people(profile.name, family);
  const personOf = (ev) => everyone.find((p) => p.id === ev.who) ?? everyone[0];
  const planner = `/${lang}/app/planner`;

  // who or what a plan is with: the doctor, or the plan itself
  const faceOf = (ev) => {
    const doc = ev.doctorId ? doctors.find((d) => d.id === ev.doctorId) : null;
    return {
      name: doc?.name ?? ev.title ?? kinds[ev.kind],
      photo: doc?.photo,
      sub: doc ? [doc.specialty, ev.title && ev.title !== doc.name ? ev.title : null].filter(Boolean).join(" · ") : kinds[ev.kind] ?? kinds.other,
    };
  };
  const dayOf = (ev) => startOf(ev).toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" });
  const timeOf = (ev) => timeLabel(ev.startHour, ev.startMin, lang);

  const coming = upcoming(events, now);
  const isToday = (ev) => startOf(ev).toDateString() === now.toDateString();
  const focus = coming.find(isToday) ?? coming[0] ?? null;
  const ongoing = focus && startOf(focus) <= now && endOf(focus) >= now;
  const past = events.filter((e) => endOf(e) < now).sort((a, b) => startOf(b) - startOf(a));
  const list = (tab === "planned" ? coming : past).slice(0, 6);

  const hour = now.getHours();
  const greeting = (hour < 12 ? t.greeting.morning : hour < 17 ? t.greeting.afternoon : t.greeting.evening).replace("{name}", profile.name.split(" ")[0]);

  return (
    <div className="scrollbar-pill min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 p-4 lg:p-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{greeting}</h1>
          <p className="text-sm text-muted-foreground">{now.toLocaleDateString(lang, { weekday: "long", day: "numeric", month: "long" })}</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-6">
            {/* today's appointment (or the next one) */}
            <section className={CARD}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">{focus && !isToday(focus) ? t.next : t.today}</h2>
                {ongoing && <span className="rounded-full bg-lime-400 px-3 py-1 text-xs font-semibold text-black">{t.ongoing}</span>}
              </div>
              {focus ? (
                <>
                  <Row ev={focus} face={faceOf(focus)} person={personOf(focus)} day={dayOf(focus)} time={timeOf(focus)} t={t} />
                  {focus.link ? (
                    <a href={focus.link} target="_blank" rel="noreferrer" className="mt-2 flex h-12 items-center justify-center gap-2 rounded-full border border-border text-sm font-semibold transition-colors hover:bg-foreground/[0.05]">
                      <Video className="size-4" />
                      {t.join}
                    </a>
                  ) : (
                    <Link href={planner} className="mt-2 flex h-12 items-center justify-center gap-2 rounded-full border border-border text-sm font-semibold transition-colors hover:bg-foreground/[0.05]">
                      {t.open}
                      <ChevronRight className="size-4 rtl:rotate-180" />
                    </Link>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-start gap-3 pt-3">
                  <p className="text-sm text-muted-foreground">{t.noneBody}</p>
                  <Link href={planner} className="flex h-10 items-center gap-2 rounded-full bg-foreground px-4 text-sm font-semibold text-background transition-opacity hover:opacity-90">
                    <CalendarPlus className="size-4" />
                    {t.plan}
                  </Link>
                </div>
              )}
            </section>

            {/* my appointments: planned and completed */}
            <section className={CARD}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">{t.mine}</h2>
                <Link href={planner} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                  {t.seeAll}
                </Link>
              </div>
              <div role="tablist" className="mt-4 grid grid-cols-2 rounded-full bg-foreground/[0.05] p-1">
                {["planned", "completed"].map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={tab === key}
                    onClick={() => setTab(key)}
                    className={cn(
                      "h-9 cursor-pointer rounded-full text-sm font-medium transition-colors",
                      tab === key ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {t[key]}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-col">
                {list.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">{tab === "planned" ? t.noPlanned : t.noCompleted}</p>
                ) : (
                  list.map((ev) => <Row key={ev.id} ev={ev} face={faceOf(ev)} person={personOf(ev)} day={dayOf(ev)} time={timeOf(ev)} t={t} ruled />)
                )}
              </div>
            </section>
          </div>

          {/* my family, each with their next plan */}
          <section className={cn(CARD, "h-fit")}>
            <h2 className="text-lg font-semibold">{t.family}</h2>
            <div className="mt-2 flex flex-col">
              {everyone.map((p) => {
                const next = coming.find((ev) => (ev.who ?? "me") === p.id);
                return (
                  <div key={p.id} className="flex items-center gap-3 border-b border-border py-3 last:border-0">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold text-white" style={{ background: p.colour }}>
                      {initialsOf(p.name)}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">
                        {p.name}
                        {p.id === "me" && <span className="text-muted-foreground"> · {t.you}</span>}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {next ? `${faceOf(next).name} · ${dayOf(next)}, ${timeOf(next)}` : t.nothingFor}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
            {family.length === 0 && (
              <Link href={planner} className="mt-3 inline-flex text-sm text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline">
                {t.addFamily}
              </Link>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

/** a plan: the face (initials in the person's colour), who or what, the day and time */
function Row({ ev, face, person, day, time, t, ruled }) {
  return (
    <div className={cn("flex items-center gap-3 py-3", ruled && "border-b border-border last:border-0")}>
      {face.photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- a data: URL kept in the browser
        <img src={face.photo} alt="" className="size-11 shrink-0 rounded-xl object-cover" />
      ) : (
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-foreground/[0.06] text-sm font-semibold">{initialsOf(face.name)}</span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-semibold">{face.name}</span>
        <span className="truncate text-sm text-muted-foreground">
          {face.sub}
          {ev.who && ev.who !== "me" && (
            <>
              {" · "}
              <span style={{ color: person.colour }}>{t.forWho.replace("{name}", person.name)}</span>
            </>
          )}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end">
        <span className="font-semibold tabular-nums">{day}</span>
        <span className="text-sm text-muted-foreground tabular-nums">{time}</span>
      </span>
    </div>
  );
}
