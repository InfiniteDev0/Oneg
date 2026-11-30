"use client";

// Home's frame: along the top, the view you're on — For You, Following or
// Education — a click opening the menu to switch, then a line across the whole
// panel, and under it the two panes with VS Code's drag line (SplitPane).
//   For You     the health news feed (Twitter's timeline) on the left, and
//               Twitter's side column on the right: who to follow, trending
//   Following   the same, with only the sources you follow — before you follow
//               anyone, the whole list of who to follow in their place
//   Educational The Oneg Library (edu-welcome.jsx): a welcome until you choose topics, then
//               the browse of just your topics; one page, no drag line. The browse of every
//               topic (edu-browse.jsx on its own) is set aside, commented out below
// Your Health (today's appointment, my appointments, my family: your-health.jsx) is set aside
// for now, commented out below, not deleted.
// Each pane scrolls on its own; Home fills the main panel exactly. A pick in the
// side column (a source, a topic) narrows the feed until it's cleared. The view
// you chose is kept in a cookie (oneg-home-view), which the page reads on the server and
// passes in as initialView, so a refresh draws it straight away; it used to be only in
// localStorage, read after the first paint, and a refresh flashed For You first.

import { useEffect, useState } from "react";
import { Check, ChevronDown, GraduationCap, Sparkles, Users } from "lucide-react";
import { MorphPopover, MorphPopoverContent, MorphPopoverTrigger } from "@/components/motion/popover-morph";
import { cn } from "@/lib/utils";
// import { EduBrowse } from "./edu-browse";
import { EduLibrary } from "./edu-welcome";
import { FeedSidebar, FollowSuggestions, useFollows } from "./feed-sidebar";
import { HealthFeed, useHealthFeed } from "./health-feed";
import { SplitPane } from "./split-pane";
// Your Health, set aside:
// import { HeartPulse } from "lucide-react";
// import { YourHealth } from "./your-health";

const VIEW_KEY = "oneg.app.home-view";
const VIEWS = ["forYou", "following", "education"]; // with Your Health: ["health", "forYou", "following", "education"]
// the menu's small rows: rounded, no lines, a little space between them
const VIEW_ROW =
  "flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-start text-sm outline-none transition-colors hover:bg-muted focus-visible:bg-muted [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground";

// the view, remembered: the cookie the server reads, and localStorage as before
function remember(key) {
  document.cookie = `oneg-home-view=${key}; path=/; max-age=31536000; samesite=lax`;
  try {
    localStorage.setItem(VIEW_KEY, key);
  } catch {
    // not remembered here; the cookie still is
  }
}

export function HomeView({ t, lang, initialView }) {
  const views = [
    // { key: "health", icon: HeartPulse, label: t.views.health },
    { key: "forYou", icon: Sparkles, label: t.views.forYou },
    { key: "following", icon: Users, label: t.views.following },
    { key: "education", icon: GraduationCap, label: t.views.education },
  ];
  const [view, setView] = useState(VIEWS.includes(initialView) ? initialView : "forYou");
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState(null);
  const { follows, toggle } = useFollows();
  const isFeed = view !== "education";
  const feed = useHealthFeed(lang, isFeed);

  useEffect(() => {
    // a link can ask for a view (?view=education, from Collections); it's remembered like a pick
    const url = new URL(window.location.href);
    const asked = url.searchParams.get("view");
    if (VIEWS.includes(asked)) {
      setView(asked);
      url.searchParams.delete("view");
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
      remember(asked);
      return;
    }
    // chosen before the cookie existed: still only in localStorage, so it is used once and
    // written to the cookie, and every refresh after this one is right from the start
    if (VIEWS.includes(initialView)) return;
    try {
      const saved = localStorage.getItem(VIEW_KEY);
      if (VIEWS.includes(saved)) {
        setView(saved);
        remember(saved);
      }
    } catch {
      // storage blocked: For You
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choose = (key) => {
    setView(key);
    setFilter(null);
    setOpen(false);
    remember(key);
  };

  const current = views.find((v) => v.key === view) ?? views[0];

  return (
    <div className="absolute inset-0 flex flex-col overflow-y-auto lg:overflow-hidden">
      {/* The view's name with its menu; the line under it runs the panel's whole width */}
      <div className="flex h-12 shrink-0 items-center border-b border-border px-3 lg:px-5">
        <MorphPopover open={open} onOpenChange={setOpen}>
          <MorphPopoverTrigger>
            <button
              type="button"
              aria-label={t.views.choose}
              className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[0.9375rem] font-semibold outline-none transition-colors hover:bg-muted aria-expanded:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              {current.label}
              <ChevronDown className="size-4 text-muted-foreground" />
            </button>
          </MorphPopoverTrigger>
          <MorphPopoverContent side="bottom" align="start" sideOffset={6} radius={12} className="flex w-44 flex-col gap-1 border-0 p-1">
            {views.map(({ key, icon: Icon, label }) => (
              <button key={key} type="button" onClick={() => choose(key)} className={cn(VIEW_ROW, key === view && "bg-muted")}>
                <Icon />
                <span className="flex-1">{label}</span>
                {key === view && <Check className="size-3.5 text-foreground!" />}
              </button>
            ))}
          </MorphPopoverContent>
        </MorphPopover>
      </div>

      {/* Your Health, set aside (pass kinds to HomeView again with it):
      {view === "health" && <YourHealth t={t.health} kinds={kinds} lang={lang} />} */}
      {!isFeed ? (
        // Educational: one page, no drag line (the browse of every topic, set aside:
        // <EduBrowse t={t.edu} lang={lang} />)
        <EduLibrary t={t.edu} lang={lang} />
      ) : (
      <SplitPane
        storageKey="oneg.app.home-split"
        initial={65}
        label={t.resize}
        startClassName="scrollbar-pill lg:overflow-y-auto"
        endClassName="scrollbar-pill px-4 py-5 lg:overflow-y-auto lg:pt-5 lg:ps-8 lg:pe-5"
        start={
          view === "following" && follows.size === 0 ? (
            <FollowSuggestions feed={feed} t={t.side} intro={t.feed.followingEmpty} follows={follows} onToggleFollow={toggle} />
          ) : (
            <HealthFeed
              feed={feed}
              t={t.feed}
              lang={lang}
              filter={filter}
              onClearFilter={() => setFilter(null)}
              scope={view === "following" ? (p) => follows.has(p.source.handle) : null}
              empty={view === "following" ? t.feed.followingEmpty : undefined}
            />
          )
        }
        end={
          <FeedSidebar
            feed={feed}
            t={t.side}
            filter={filter}
            onFilter={setFilter}
            follows={follows}
            onToggleFollow={toggle}
            hideFollow={view === "following" && follows.size === 0}
          />
        }
      />
      )}
    </div>
  );
}
