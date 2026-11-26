"use client";

// Collections (More → Collections): everything you keep, in one place.
//   Doctors       My doctors: your own physicians and therapists, found on Oneg or added by hand,
//                 with when they're free; Book opens the Planner at their next free time
//   Hospitals     kept from search (or added by hand)
//   Universities  kept from Study health's lists (or added by hand)
//   Books, Courses  kept from the library as it comes (or added by hand)
//   Topics        Educational categories you keep
// Tabs along the top (All first), kept in the address (?tab=). Add puts in a doctor or anything
// else of your own. Kept on this device until accounts are on Supabase.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { gooeyToast } from "goey-toast";
import { BookOpen, Bookmark, Building2, CalendarPlus, ChevronRight, ExternalLink, GraduationCap, Hospital, Pencil, Plus, Shapes, Stethoscope } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { OPEN_LARA } from "@/components/lara/lara-chat";
import { cn } from "@/lib/utils";
import { addCat, readSaved, removeCat, restore, restoreCat, unsave, useCats, useSaved } from "@/lib/collections";
import { hoursSummary, removeDoctor, saveDoctor, useDoctors } from "@/lib/my-doctors";
import { useEvents } from "@/lib/planner";
import { CollectionsGlyph } from "./more-apps";
import { TopicCard } from "./edu-browse";
import { TOPICS } from "./learn-data";
import { DoctorDialog } from "./planner/doctor-dialog";
import { doctorStatus } from "./planner/planner-side";
import { OPEN_SEARCH } from "./search-page";
import { ItemDialog } from "./collection-item-dialog";

const TABS = ["all", "doctor", "hospital", "university", "book", "course", "topic"];
const ICONS = { doctor: Stethoscope, hospital: Hospital, university: GraduationCap, book: BookOpen, course: Shapes, topic: Building2 };
const ask = (text) => window.dispatchEvent(new CustomEvent(OPEN_LARA, { detail: { ask: text } }));
const find = (tab) => window.dispatchEvent(new CustomEvent(OPEN_SEARCH, { detail: { tab } }));

function initials(name) {
  return name
    .replace(/^(dr|dkt)\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

// a doctor: who, what, where, when they're free; Book and Edit
function DoctorCard({ doc, events, planner, lang, t, onBook, onEdit }) {
  const status = doctorStatus(doc, events, lang, planner);
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <span className="relative">
          <span className="grid size-11 place-items-center rounded-full bg-foreground/[0.08] text-sm font-semibold">{initials(doc.name)}</span>
          <span className={cn("absolute end-0 bottom-0 size-3 rounded-full ring-2 ring-card", status.free ? "bg-emerald-500" : "bg-foreground/25")} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{doc.name}</p>
          <p className="truncate text-sm text-muted-foreground">{[doc.specialty, doc.place].filter(Boolean).join(" · ")}</p>
        </div>
        <button type="button" onClick={() => onEdit(doc)} aria-label={planner.doctors.edit.replace("{name}", doc.name)} className="grid size-8 cursor-pointer place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground">
          <Pencil className="size-4" />
        </button>
      </div>
      <div className="flex flex-col gap-0.5 text-xs">
        <span className={cn("font-medium", status.free ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>{status.label}</span>
        <span className="text-muted-foreground">{hoursSummary(doc, lang, planner.doctors.dialog.closed)}</span>
      </div>
      <button type="button" onClick={() => onBook(doc)} className="flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg bg-foreground text-sm font-semibold text-background transition-opacity hover:opacity-90">
        <CalendarPlus className="size-4" />
        {t.book}
      </button>
    </div>
  );
}

// anything else kept: its icon, name and line, open it, and the bookmark to let it go
function ItemCard({ item, t, onUnsave, onEdit }) {
  const Icon = ICONS[item.type] ?? Bookmark;
  const external = /^https?:\/\//.test(item.href ?? "");
  const body = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-foreground/[0.06] text-muted-foreground">
        <Icon className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{item.name}</span>
        {item.sub && <span className="truncate text-sm text-muted-foreground">{item.sub}</span>}
      </span>
      {item.href && (external ? <ExternalLink className="size-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />)}
    </>
  );
  const ROW = "flex min-w-0 flex-1 items-center gap-3 p-3 text-start";
  return (
    <div className="group flex items-center rounded-xl border border-border bg-card transition-colors hover:bg-foreground/[0.02]">
      {item.href ? (
        external ? (
          <a href={item.href} target="_blank" rel="noopener noreferrer" className={ROW}>
            {body}
          </a>
        ) : (
          <Link href={item.href} className={ROW}>
            {body}
          </Link>
        )
      ) : (
        <button type="button" onClick={() => onEdit(item)} className={cn(ROW, "cursor-pointer")}>
          {body}
        </button>
      )}
      <button
        type="button"
        onClick={() => onUnsave(item)}
        aria-label={t.unsave}
        title={t.unsave}
        className="me-2 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-rose-500 transition-colors hover:bg-foreground/[0.06]"
      >
        <Bookmark className="size-4.5" fill="currentColor" />
      </button>
    </div>
  );
}

// a tab with nothing kept yet: what goes here, and where to find some
function Empty({ type, t, lang, onAdd }) {
  const e = t.empty[type];
  const Icon = ICONS[type] ?? Bookmark;
  const action =
    type === "doctor"
      ? () => onAdd("doctor")
      : type === "hospital"
        ? () => find("hospitals")
        : type === "university" || type === "topic"
          ? null
          : () => ask(e.ask);
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-muted">
        <Icon className="size-5 text-muted-foreground" />
      </span>
      <p className="font-semibold">{e.title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{e.body}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {action && (
          <button type="button" onClick={action} className="h-9 cursor-pointer rounded-full bg-foreground px-4 text-sm font-semibold text-background transition-opacity hover:opacity-90">
            {e.find}
          </button>
        )}
        {(type === "university" || type === "topic") && (
          <Link href={type === "university" ? `/${lang}/app/learn/medicalSchools?tab=universities` : `/${lang}/app?view=education`} className="inline-flex h-9 items-center rounded-full bg-foreground px-4 text-sm font-semibold text-background transition-opacity hover:opacity-90">
            {e.find}
          </Link>
        )}
        {type !== "topic" && type !== "doctor" && (
          <button type="button" onClick={() => onAdd(type)} className="h-9 cursor-pointer rounded-full border border-border px-4 text-sm font-medium transition-colors hover:bg-foreground/[0.05]">
            {t.addOwn}
          </button>
        )}
      </div>
    </div>
  );
}

// one of your own categories, empty: add to it, or delete it
function EmptyCat({ name, t, onAdd, onDelete }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-muted">
        <Bookmark className="size-5 text-muted-foreground" />
      </span>
      <p className="font-semibold">{t.emptyCat.title.replace("{name}", name)}</p>
      <p className="max-w-md text-sm text-muted-foreground">{t.emptyCat.body}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={onAdd} className="h-9 cursor-pointer rounded-full bg-foreground px-4 text-sm font-semibold text-background transition-opacity hover:opacity-90">
          {t.addTo.replace("{name}", name)}
        </button>
        <button type="button" onClick={onDelete} className="h-9 cursor-pointer rounded-full px-4 text-sm font-medium text-red-500/80 transition-colors hover:bg-red-500/10 hover:text-red-500">
          {t.deleteCat}
        </button>
      </div>
    </div>
  );
}

export function CollectionsPage(props) {
  // drawn in the browser only: what's kept lives there
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? <Collections {...props} /> : null;
}

function Collections({ t, planner, search, edu, lang }) {
  const router = useRouter();
  const saved = useSaved();
  const doctors = useDoctors();
  const events = useEvents();
  const [doctorEditing, setDoctorEditing] = useState(null);
  const [itemEditing, setItemEditing] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  // your own categories, as tabs after Topics; naming a new one, after +
  const cats = useCats();
  const catTabs = cats.map((c) => `cat:${c.id}`);
  const allTabs = [...TABS, ...catTabs];
  const catOf = (type) => cats.find((c) => `cat:${c.id}` === type);
  const label = (type) => catOf(type)?.name ?? t.tabs[type];
  const [naming, setNaming] = useState(null);

  // the tab: from the address after a refresh, All to start
  const [tab, setTab] = useState(() => {
    const asked = new URLSearchParams(window.location.search).get("tab") ?? "";
    return TABS.includes(asked) || asked.startsWith("cat:") ? asked : "all";
  });
  // a category of your own that's gone: back to All
  const shownTab = allTabs.includes(tab) ? tab : "all";
  const choose = (next) => {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === "all") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };

  const of = (type) => (type === "doctor" ? doctors : saved.filter((x) => x.type === type));
  const count = (type) => (type === "all" ? doctors.length + saved.length : of(type).length);

  const book = (doc) => router.push(`/${lang}/app/planner?book=${encodeURIComponent(doc.id)}`);
  const add = (type) => {
    setAddOpen(false);
    if (type === "doctor") setDoctorEditing({});
    else setItemEditing({ type, catName: catOf(type)?.name });
  };
  const newCat = () => {
    const cat = naming?.trim() ? addCat(naming) : null;
    setNaming(null);
    if (cat) choose(`cat:${cat.id}`);
  };
  const deleteCat = (type) => {
    const gone = removeCat(type.slice(4));
    choose("all");
    if (gone) gooeyToast(t.catDeleted, { description: gone.cat.name, action: { label: t.undo, successLabel: t.restored, onClick: () => restoreCat(gone) } });
  };
  const letGo = (item) => {
    const gone = unsave(item.id);
    if (gone) gooeyToast(t.removed, { description: gone.name, action: { label: t.undo, successLabel: t.restored, onClick: () => restore(gone) } });
  };
  const keepDoctor = (doc) => {
    const isNew = !doc.id;
    const kept = saveDoctor(doc);
    if (kept && isNew) gooeyToast.success(planner.doctors.saved, { description: kept.name });
  };
  const dropDoctor = (id) => {
    const gone = removeDoctor(id);
    if (gone) gooeyToast(planner.doctors.removed, { description: gone.name, action: { label: t.undo, successLabel: t.restored, onClick: () => saveDoctor(gone) } });
  };

  // one type's things, as cards
  const list = (type, limit) => {
    const things = of(type).slice(0, limit ?? Infinity);
    if (type === "doctor")
      return (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-3">
          {things.map((doc) => (
            <DoctorCard key={doc.id} doc={doc} events={events} planner={planner} lang={lang} t={t} onBook={book} onEdit={setDoctorEditing} />
          ))}
        </div>
      );
    if (type === "topic")
      return (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-4">
          {things
            .filter((x) => TOPICS[x.key])
            .map((x) => (
              <div key={x.id} className="relative">
                <TopicCard href={`/${lang}/app/learn/${x.key}`} name={edu.topics[x.key] ?? x.name} icon={TOPICS[x.key].icon} colour={TOPICS[x.key].colour} />
                <button
                  type="button"
                  onClick={() => letGo(x)}
                  aria-label={t.unsave}
                  title={t.unsave}
                  className="absolute end-2 top-2 grid size-8 cursor-pointer place-items-center rounded-full bg-black/30 text-white transition-colors hover:bg-black/50"
                >
                  <Bookmark className="size-4" fill="currentColor" />
                </button>
              </div>
            ))}
        </div>
      );
    return (
      <div className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-3">
        {things.map((x) => (
          <ItemCard key={x.id} item={x} t={t} onUnsave={letGo} onEdit={setItemEditing} />
        ))}
      </div>
    );
  };

  const types = [...TABS.slice(1), ...catTabs];
  const nothing = count("all") === 0;

  return (
    // the panel, edge to edge (the main panel keeps a narrower column)
    <div className="scrollbar-pill absolute inset-0 flex flex-col gap-6 overflow-y-auto px-6 pt-6 pb-12">
      {/* the title, and Add (a doctor, or anything of your own) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl border border-border bg-card">
            <CollectionsGlyph className="size-7" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t.title}</h1>
            <p className="text-sm text-muted-foreground">{t.body}</p>
          </div>
        </div>
        <Popover open={addOpen} onOpenChange={setAddOpen}>
          <PopoverTrigger
            render={
              <button type="button" className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-foreground px-3.5 text-sm font-semibold text-background transition-opacity hover:opacity-90">
                <Plus className="size-4" />
                {t.add}
              </button>
            }
          />
          <PopoverContent align="end" sideOffset={6} className="w-56 gap-0.5 p-1.5">
            {["doctor", "hospital", "university", "book", "course"].map((type) => {
              const Icon = ICONS[type];
              return (
                <button key={type} type="button" onClick={() => add(type)} className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-start text-sm transition-colors hover:bg-foreground/[0.06]">
                  <Icon className="size-4 text-muted-foreground" />
                  {t.addWhat[type]}
                </button>
              );
            })}
            {cats.length > 0 && <div className="my-1 h-px bg-border" />}
            {cats.map((c) => (
              <button key={c.id} type="button" onClick={() => add(`cat:${c.id}`)} className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-start text-sm transition-colors hover:bg-foreground/[0.06]">
                <Bookmark className="size-4 text-muted-foreground" />
                <span className="truncate">{t.addTo.replace("{name}", c.name)}</span>
              </button>
            ))}
          </PopoverContent>
        </Popover>
      </div>

      {/* the tabs, as the topic pages' (the pill slides to the one picked), each with its count */}
      <div className="scrollbar-none -mx-1 flex items-center gap-2 overflow-x-auto px-1">
        <div role="tablist" className="flex w-max shrink-0 rounded-md bg-black/[0.06] p-0.5 dark:bg-white/[0.08]">
          {allTabs.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={shownTab === value}
              onClick={() => choose(value)}
              className={cn(
                "relative flex cursor-pointer items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[13px] font-medium outline-none transition-colors",
                shownTab === value ? "text-background" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {shownTab === value && <motion.span layoutId="collections-tab" transition={{ type: "spring", stiffness: 245, damping: 36, mass: 1.2 }} className="absolute inset-0 rounded-[5px] bg-foreground" />}
              <span className="relative max-w-40 truncate">{label(value)}</span>
              {count(value) > 0 && <span className="relative text-[11px] tabular-nums opacity-70">{count(value)}</span>}
            </button>
          ))}
        </div>
        {naming == null ? (
          <button
            type="button"
            onClick={() => setNaming("")}
            aria-label={t.newCat}
            title={t.newCat}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <Plus className="size-4" />
          </button>
        ) : (
          <input
            autoFocus
            value={naming}
            onChange={(e) => setNaming(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") newCat();
              if (e.key === "Escape") setNaming(null);
            }}
            onBlur={newCat}
            placeholder={t.newCatPh}
            aria-label={t.newCat}
            className="h-8 w-52 shrink-0 rounded-md bg-foreground/[0.06] px-2.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        )}
      </div>

      {shownTab === "all" ? (
        nothing ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-16 text-center">
            <CollectionsGlyph className="size-12" />
            <p className="text-lg font-semibold">{t.empty.all.title}</p>
            <p className="max-w-md text-sm text-muted-foreground">{t.empty.all.body}</p>
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => add("doctor")} className="h-9 cursor-pointer rounded-full bg-foreground px-4 text-sm font-semibold text-background transition-opacity hover:opacity-90">
                {t.addWhat.doctor}
              </button>
              <Link href={`/${lang}/app?view=education`} className="inline-flex h-9 items-center rounded-full border border-border px-4 text-sm font-medium transition-colors hover:bg-foreground/[0.05]">
                {t.empty.topic.find}
              </Link>
            </div>
          </div>
        ) : (
          types
            .filter((type) => count(type) > 0)
            .map((type) => (
              <section key={type} className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold">{label(type)}</h2>
                  {count(type) > 4 && (
                    <button type="button" onClick={() => choose(type)} className="cursor-pointer text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground">
                      {t.seeAll}
                    </button>
                  )}
                </div>
                {list(type, 4)}
              </section>
            ))
        )
      ) : count(shownTab) === 0 ? (
        catOf(shownTab) ? (
          <EmptyCat name={catOf(shownTab).name} t={t} onAdd={() => add(shownTab)} onDelete={() => deleteCat(shownTab)} />
        ) : (
          <Empty type={shownTab} t={t} lang={lang} onAdd={add} />
        )
      ) : (
        <div className="flex flex-col gap-4">
          {list(shownTab)}
          {shownTab !== "topic" && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => add(shownTab)} className="flex h-10 w-fit cursor-pointer items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground">
                <Plus className="size-4" />
                {catOf(shownTab) ? t.addTo.replace("{name}", catOf(shownTab).name) : t.addWhat[shownTab]}
              </button>
              {catOf(shownTab) && (
                <button type="button" onClick={() => deleteCat(shownTab)} className="h-10 cursor-pointer rounded-lg px-3 text-sm text-red-500/80 transition-colors hover:bg-red-500/10 hover:text-red-500">
                  {t.deleteCat}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <DoctorDialog
        open={doctorEditing != null}
        initial={doctorEditing}
        lang={lang}
        t={planner}
        search={search}
        onClose={() => setDoctorEditing(null)}
        onSave={keepDoctor}
        onRemove={dropDoctor}
      />
      <ItemDialog
        open={itemEditing != null}
        initial={itemEditing}
        t={t}
        onClose={() => setItemEditing(null)}
        onRemove={(id) => {
          const gone = readSaved().find((x) => x.id === id);
          if (gone) letGo(gone);
        }}
      />
    </div>
  );
}
