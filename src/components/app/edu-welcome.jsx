"use client";

// Home's Educational view: The Oneg Library.
//   Before you've chosen anything: the welcome in the middle of the panel — "Hello <first name>",
//   "Welcome to The Oneg Library 👋", the landing page's spinning-border pill (as "Try personal
//   care") that asks Lara to teach you something, the reading illustration, and Start learning —
//   over a canvas: all the topics as bricks, stacked in piles on both sides until you knock them
//   about (motion/tower/topic-canvas.jsx). A brick's tick is the topic being picked.
//   Start learning opens a sheet to choose topics (every topic in its section, with a search; as
//   many as you like) — the same picks as the bricks' ticks. Its Start learning keeps them, and
//   the page becomes the browse of just your topics, in their sections (edu-browse.jsx), with
//   Edit topics to change them.
// Your topics are kept in this browser (until accounts are on Supabase).

import { useMemo, useState, useSyncExternalStore } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import {
  Check,
  ChevronRight,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { HeartPulseGradientIcon } from "@/components/icons/heart-pulse-gradient";
import { OPEN_LARA } from "@/components/lara/lara-chat";
import { TopicCanvas } from "@/components/motion/tower/topic-canvas";
import { useProfile } from "@/lib/account";
import { cn } from "@/lib/utils";
import { Sheet } from "@/components/ui/sheet";
import { EduBrowse } from "./edu-browse";
import { SECTIONS, TOPICS } from "./learn-data";

// ── Your topics, in this browser ─────────────────────────────
const KEY = "oneg:learn-topics.v1";
const CHANGED = "oneg:learn-topics-changed";
let cache = { raw: undefined, list: [] };
function readTopics() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // storage blocked: nothing chosen
  }
  if (raw !== cache.raw) {
    let list = [];
    try {
      list = (JSON.parse(raw) ?? []).filter((k) => TOPICS[k]);
    } catch {
      list = [];
    }
    cache = { raw, list };
  }
  return cache.list;
}
function subscribe(cb) {
  window.addEventListener(CHANGED, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CHANGED, cb);
    window.removeEventListener("storage", cb);
  };
}
export function useLearnTopics() {
  // null on the server: the page doesn't know yet, so it shows neither the welcome nor the browse
  return useSyncExternalStore(subscribe, readTopics, () => null);
}
export function saveLearnTopics(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.filter((k) => TOPICS[k])));
  } catch {
    // not kept
  }
  window.dispatchEvent(new Event(CHANGED));
}

// every topic, in the sections' order: the canvas's bricks and the order picks are kept in
const ALL = SECTIONS.flatMap((s) => s.topics.map(([key]) => key));

export function EduLibrary({ t, lang }) {
  const w = t.welcome;
  const topics = useLearnTopics();
  const [choosing, setChoosing] = useState(false);
  // what's ticked: the bricks and the sheet share it; Start learning in the sheet keeps it
  const [picked, setPicked] = useState(() => new Set());
  const toggle = (key) =>
    setPicked((was) => {
      const next = new Set(was);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  // from the browse (Edit topics) the sheet opens on what you have
  const choose = () => {
    if (topics?.length) setPicked(new Set(topics));
    setChoosing(true);
  };
  if (topics === null) return <div className="flex-1" />;

  return (
    <>
      {topics.length === 0 ? (
        <Welcome t={t} picked={picked} onToggle={toggle} onStart={choose} />
      ) : (
        <EduBrowse
          t={t}
          lang={lang}
          only={topics}
          top={
            <div className="mb-6 flex items-center justify-between gap-3">
              <h2 className="text-2xl font-bold tracking-tight">{w.yours}</h2>
              <button
                type="button"
                onClick={choose}
                className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 text-[13px] font-semibold transition-colors hover:bg-foreground/[0.05]"
              >
                <SlidersHorizontal className="size-3.5" />
                {w.edit}
              </button>
            </div>
          }
        />
      )}
      <TopicSheet
        open={choosing}
        onOpenChange={setChoosing}
        t={t}
        saved={topics}
        picked={picked}
        setPicked={setPicked}
      />
    </>
  );
}

function Welcome({ t, picked, onToggle, onStart }) {
  const w = t.welcome;
  const profile = useProfile();
  const first = (profile.name ?? "").trim().split(/\s+/)[0];
  const bricks = ALL.map((key) => ({
    key,
    label: t.topics[key],
    colour: TOPICS[key].colour,
  }));

  return (
    <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden px-4 py-10 text-center">
      {/* the welcome sits over the bricks, so a fallen one slides behind it and never covers a
          button; only the buttons take clicks, so a brick behind the words can still be picked up */}
      <div data-tower-clear className="pointer-events-none relative z-10 flex flex-col items-center">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {first ? w.hello.replace("{name}", first) : w.helloAlone}
        </h1>
        <p className="mt-2 text-lg text-muted-foreground sm:text-xl">
          {w.title} <span aria-hidden>👋</span>
        </p>
        {/* the hero's pill (.oneg-gradient-pill): Lara teaches you something */}
        <button
          type="button"
          onClick={() =>
            window.dispatchEvent(
              new CustomEvent(OPEN_LARA, { detail: { ask: w.laraAsk } }),
            )
          }
          className="oneg-gradient-pill group pointer-events-auto mt-5 cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 py-1.5 ps-4 pe-2.5 text-[0.95rem] font-semibold text-foreground">
            {w.lara}
            <HeartPulseGradientIcon className="size-4" />
            <ChevronRight className="size-4 text-foreground/60 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
          </span>
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element -- a small local SVG */}
        <img
          src="/illustrations/reading-a-book.svg"
          alt=""
          width={240}
          height={240}
          className="my-6 size-52 sm:size-60"
        />
        <button
          type="button"
          onClick={onStart}
          className="pointer-events-auto h-11 cursor-pointer rounded-lg bg-foreground px-6 text-[0.9375rem] font-semibold text-background transition-opacity hover:opacity-90"
        >
          {picked.size ? w.startCount.replace("{n}", picked.size) : w.start}
        </button>
      </div>
      {/* every topic as a brick, piled on both sides; ticking one picks it */}
      <TopicCanvas
        items={bricks}
        picked={picked}
        onToggle={onToggle}
        label={w.brick}
      />
    </div>
  );
}

// Choose topics: every topic in its section, as many as you like, then Start learning keeps them
function TopicSheet({ open, onOpenChange, t, saved, picked, setPicked }) {
  const w = t.welcome;
  const [query, setQuery] = useState("");
  // each time it opens, the search starts empty
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setQuery("");
  }

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SECTIONS.map((s) => ({
      key: s.key,
      topics: s.topics
        .map(([key]) => key)
        .filter(
          (key) =>
            !q ||
            t.topics[key].toLowerCase().includes(q) ||
            t.sections[s.key].toLowerCase().includes(q),
        ),
    })).filter((s) => s.topics.length > 0);
  }, [query, t]);

  const toggle = (key) =>
    setPicked((was) => {
      const next = new Set(was);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  // a whole section at once
  const toggleSection = (keys) =>
    setPicked((was) => {
      const next = new Set(was);
      const all = keys.every((k) => next.has(k));
      for (const k of keys) {
        if (all) next.delete(k);
        else next.add(k);
      }
      return next;
    });

  const start = () => {
    // kept in the order of the sections
    saveLearnTopics(ALL.filter((k) => picked.has(k)));
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div>
          <DialogPrimitive.Title className="text-lg font-bold">
            {w.choose}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="mt-0.5 text-[13px] text-muted-foreground">
            {w.chooseSub}
          </DialogPrimitive.Description>
        </div>
        <DialogPrimitive.Close
          aria-label={w.close}
          className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
        >
          <X className="size-4" />
        </DialogPrimitive.Close>
      </div>

      <label className="mx-5 mt-4 flex h-9 items-center gap-2 rounded-lg bg-foreground/[0.05] px-3 focus-within:ring-2 focus-within:ring-ring">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={w.search}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </label>

      <div className="scrollbar-pill mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {sections.length === 0 && (
          <p className="px-2 py-8 text-center text-sm text-muted-foreground">
            {w.none}
          </p>
        )}
        {sections.map((s) => {
          const all = s.topics.every((k) => picked.has(k));
          return (
            <section key={s.key} className="mb-3">
              <div className="flex items-center justify-between px-2 pt-2 pb-1.5">
                <h3 className="text-[12px] font-semibold text-muted-foreground">
                  {t.sections[s.key]}
                </h3>
                <button
                  type="button"
                  onClick={() => toggleSection(s.topics)}
                  className="cursor-pointer text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  {all ? w.clearAll : w.pickAll}
                </button>
              </div>
              {s.topics.map((key) => {
                const { icon: Icon, colour } = TOPICS[key];
                const on = picked.has(key);
                return (
                  <button
                    key={key}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => toggle(key)}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-start transition-colors",
                      on
                        ? "bg-foreground/[0.08]"
                        : "hover:bg-foreground/[0.04]",
                    )}
                  >
                    <span
                      className="grid size-8 shrink-0 place-items-center rounded-md text-white"
                      style={{ backgroundColor: colour }}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {t.topics[key]}
                    </span>
                    <span
                      className={cn(
                        "grid size-5 shrink-0 place-items-center rounded-md border",
                        on
                          ? "border-foreground bg-foreground text-background"
                          : "border-border",
                      )}
                    >
                      {on && <Check className="size-3" strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </section>
          );
        })}
      </div>

      <div className="border-t border-border p-4">
        <button
          type="button"
          onClick={start}
          // with none picked it can still be saved when you had some: back to the welcome
          disabled={picked.size === 0 && !saved?.length}
          className="h-10 w-full cursor-pointer rounded-lg bg-foreground text-sm font-semibold text-background transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-30"
        >
          {picked.size === 0
            ? w.start
            : w.startCount.replace("{n}", picked.size)}
        </button>
      </div>
    </Sheet>
  );
}
