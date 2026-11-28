"use client";

// Above the calendar: how many plans the view holds ("6 plans · this week"), then four cards in
// Manasik's dashboard style (features/dashboard/stat-card.tsx): a coloured badge with an icon at
// the top, the number large in its colour, a one-line caption under it.
//   Plans       everything in view, and the change from the period before
//   Coming up   still to come, with the next one's name
//   Completed   gone by
//   For family  for someone in the family, not you
// Every kind of plan counts (appointments, check-ups, therapy, programmes, medicine, meetings…);
// holidays don't, and neither do hidden people's plans (as on the calendar).

import { CalendarClock, CalendarDays, CircleCheck, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { dayKey, endOf, startOf } from "@/lib/planner";

// badge and number colours, light and dark (neutral keeps an outline badge)
const TONES = {
  neutral: { badge: "border border-border text-foreground", value: "text-foreground" },
  blue: { badge: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300", value: "text-blue-600 dark:text-blue-400" },
  green: { badge: "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300", value: "text-green-600 dark:text-green-400" },
  violet: { badge: "bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300", value: "text-violet-600 dark:text-violet-400" },
};

function StatCard({ badge, icon: Icon, value, caption, tone }) {
  const colours = TONES[tone];
  return (
    <div className="flex h-28 min-w-0 flex-col items-start justify-between rounded-xl bg-white p-3 shadow-[0_1px_2px_rgb(0_0_0/0.04)] dark:bg-neutral-900">
      <span className={cn("inline-flex h-7 max-w-full items-center gap-2 rounded-full px-2.5 text-[14px] font-medium", colours.badge)}>
        <Icon className="size-4 shrink-0" />
        <span className="truncate">{badge}</span>
      </span>
      <div className="min-w-0 max-w-full">
        <p className={cn("text-3xl leading-none font-semibold tabular-nums", colours.value)}>{value}</p>
        <p className="mt-1 truncate text-xs text-muted-foreground">{caption}</p>
      </div>
    </div>
  );
}

/** from and to: Dates (whole days); before: the period before, as [from, to] */
export function PlanStats({ events, from, to, before, view, t }) {
  const now = new Date();
  const within = (a, b) => events.filter((ev) => ev.date >= dayKey(a) && ev.date <= dayKey(b));
  const inView = within(from, to);
  const delta = inView.length - within(...before).length;
  const coming = inView.filter((ev) => endOf(ev) >= now).sort((a, b) => startOf(a) - startOf(b));
  const done = inView.filter((ev) => endOf(ev) < now);
  const family = inView.filter((ev) => ev.who && ev.who !== "me");
  const scope = t.scope[view];

  const cards = [
    {
      id: "total",
      badge: t.cards.total,
      icon: CalendarDays,
      value: inView.length,
      caption: `${scope.card} · ${delta === 0 ? t.same : t.change.replace("{d}", delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`)}`,
      tone: "neutral",
    },
    { id: "coming", badge: t.cards.coming, icon: CalendarClock, value: coming.length, caption: coming[0] ? t.next.replace("{title}", coming[0].title) : t.nothingLeft, tone: "blue" },
    { id: "done", badge: t.cards.done, icon: CircleCheck, value: done.length, caption: t.doneCaption.replace("{scope}", scope.line), tone: "green" },
    { id: "family", badge: t.cards.family, icon: Users, value: family.length, caption: t.familyCaption.replace("{scope}", scope.line), tone: "violet" },
  ];

  return (
    <div className="grid shrink-0 grid-cols-2 gap-3 xl:grid-cols-4">
      {cards.map((c) => (
        <StatCard key={c.id} {...c} />
      ))}
    </div>
  );
}

/** "6 plans · this week" */
export function planCount(n, t, view) {
  return `${(n === 1 ? t.one : t.many).replace("{n}", n)} · ${t.scope[view].line}`;
}
