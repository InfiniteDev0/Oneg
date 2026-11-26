"use client";

// Settings, its own page (/settings) in the main panel: the sections down the left, the one
// picked on the right, kept in the address (?section=).
//   Profile        your name, phone, date of birth and country (the email is the sign-in's)
//   Notifications  mute, the count on the tab, health alerts
//   Language       Oneg's four, with their flags
//   Appearance     the Themes dialog's own body
// The profile menu opens it: you at the top → Profile, Settings → Settings.

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { gooeyToast } from "goey-toast";
import { Bell, Check, ChevronDown, Languages, Palette, UserRound } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/motion/switch";
import { Flag } from "@/components/flag";
import { useSwitchLocale } from "@/components/landing/use-switch-locale";
import { LOCALE_FLAG, localeNames, locales } from "@/i18n/config";
import { ALERTS, MUTED, TAB_COUNT, initialsOf, saveProfile, usePref, useProfile } from "@/lib/account";
import { COUNTRIES } from "@/lib/areas";
import { DEMO_ACCOUNT } from "@/lib/demo-account";
import { cn } from "@/lib/utils";
import { AvatarBadge } from "./app-icons";
import { ThemesBody } from "./themes-dialog";

const SECTIONS = [
  ["profile", UserRound],
  ["notifications", Bell],
  ["language", Languages],
  ["appearance", Palette],
];

const LABEL = "text-[13px] font-medium text-foreground/80";
const FIELD =
  "h-10 w-full rounded-lg bg-foreground/[0.05] px-3 text-sm text-foreground outline-none transition-shadow placeholder:text-foreground/35 focus-visible:ring-2 focus-visible:ring-ring";

// a switch with its name and a line under it
function SwitchRow({ title, body, checked, onChange, disabled }) {
  return (
    <div className={cn("flex items-center justify-between gap-6 py-4", disabled && "opacity-50")}>
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-0.5 text-[13px] text-muted-foreground">{body}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} ariaLabel={title} />
    </div>
  );
}

function ProfileSection({ s, lang }) {
  const saved = useProfile();
  const [draft, setDraft] = useState(saved);
  const [countryOpen, setCountryOpen] = useState(false);
  // what's saved can change elsewhere (another tab); a fresh copy when it does
  useEffect(() => setDraft(saved), [saved]);
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);
  const set = (key) => (e) => setDraft((d) => ({ ...d, [key]: e.target.value }));

  // country names in the app's language
  const regionName = useMemo(() => {
    try {
      const names = new Intl.DisplayNames([lang], { type: "region" });
      return (code) => names.of(code) ?? code;
    } catch {
      return (code) => COUNTRIES.find((c) => c.code === code)?.name ?? code;
    }
  }, [lang]);

  const save = (e) => {
    e.preventDefault();
    const next = { ...draft, name: draft.name.trim() || DEMO_ACCOUNT.name, phone: draft.phone.trim() };
    if (saveProfile(next)) gooeyToast.success(s.saved, { description: s.savedBody });
    else gooeyToast.error(s.failed, { description: s.failedBody });
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-5">
      {/* you, as the menu shows you */}
      <div className="flex items-center gap-4">
        <AvatarBadge initials={initialsOf(draft.name)} size="size-14" dot={false} className="text-lg" />
        <div className="min-w-0">
          <p className="truncate font-semibold">{draft.name.trim() || DEMO_ACCOUNT.name}</p>
          <p className="truncate text-[13px] text-muted-foreground">{DEMO_ACCOUNT.email}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <span className={LABEL}>{s.name}</span>
          <input value={draft.name} onChange={set("name")} autoComplete="name" className={FIELD} />
        </label>
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <span className={LABEL}>{s.email}</span>
          <input value={DEMO_ACCOUNT.email} readOnly aria-describedby="settings-email-note" className={cn(FIELD, "text-muted-foreground")} />
          <span id="settings-email-note" className="text-xs text-muted-foreground">
            {s.emailNote}
          </span>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>{s.phone}</span>
          <input
            type="tel"
            dir="ltr"
            value={draft.phone}
            onChange={set("phone")}
            placeholder={s.phoneHint}
            autoComplete="tel"
            className={cn(FIELD, "rtl:text-end")}
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>{s.born}</span>
          <input type="date" value={draft.born} onChange={set("born")} max={new Date().toISOString().slice(0, 10)} className={cn(FIELD, "[color-scheme:light] dark:[color-scheme:dark]")} />
        </label>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <span className={LABEL}>{s.country}</span>
          <Popover open={countryOpen} onOpenChange={setCountryOpen}>
            <PopoverTrigger
              render={
                <button type="button" className={cn(FIELD, "flex cursor-pointer items-center gap-2.5 text-start")}>
                  <Flag code={draft.country} />
                  <span className="flex-1 truncate">{regionName(draft.country)}</span>
                  <ChevronDown className="size-4 text-muted-foreground" />
                </button>
              }
            />
            <PopoverContent align="start" sideOffset={6} className="w-(--anchor-width) gap-0.5 p-1.5">
              {COUNTRIES.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => {
                    setDraft((d) => ({ ...d, country: c.code }));
                    setCountryOpen(false);
                  }}
                  className="flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-start text-sm transition-colors hover:bg-foreground/[0.05]"
                >
                  <Flag code={c.code} />
                  <span className="flex-1">{regionName(c.code)}</span>
                  {draft.country === c.code && <Check className="size-4" />}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={!changed}
          className="h-9 cursor-pointer rounded-lg bg-action px-4 text-sm font-medium text-white transition-colors hover:bg-action-hover disabled:cursor-default disabled:opacity-40"
        >
          {s.save}
        </button>
      </div>
    </form>
  );
}

function NotificationsSection({ s }) {
  const muted = usePref(MUTED) === "muted";
  const tab = usePref(TAB_COUNT) === "on";
  const alerts = usePref(ALERTS) === "on";
  return (
    <div className="flex flex-col divide-y divide-border">
      <SwitchRow title={s.mute} body={s.muteBody} checked={muted} onChange={(v) => MUTED.set(v ? "muted" : "on")} />
      <SwitchRow title={s.tab} body={s.tabBody} checked={tab && !muted} disabled={muted} onChange={(v) => TAB_COUNT.set(v ? "on" : "off")} />
      <SwitchRow title={s.alerts} body={s.alertsBody} checked={alerts} onChange={(v) => ALERTS.set(v ? "on" : "off")} />
    </div>
  );
}

function LanguageSection({ lang }) {
  const switchLocale = useSwitchLocale();
  return (
    <div className="flex flex-col gap-1">
      {locales.map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => code !== lang && switchLocale(code)}
          aria-pressed={code === lang}
          className={cn(
            "flex h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-start text-sm transition-colors hover:bg-foreground/[0.05]",
            code === lang && "bg-foreground/[0.05] font-medium"
          )}
        >
          <Flag code={LOCALE_FLAG[code]} />
          <span className="flex-1">{localeNames[code]}</span>
          {code === lang && <Check className="size-4" />}
        </button>
      ))}
    </div>
  );
}

export function SettingsPage({ t, lang }) {
  const s = t.settings;
  const router = useRouter();
  const pathname = usePathname();
  // the section is in the address (?section=), so the profile menu can open one and a refresh stays
  const asked = useSearchParams().get("section");
  const section = SECTIONS.some(([key]) => key === asked) ? asked : "profile";
  const choose = (key) => router.replace(key === "profile" ? pathname : `${pathname}?section=${key}`, { scroll: false });
  const words = s[section];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-12">
      <h1 className="text-2xl font-bold tracking-tight">{s.title}</h1>

      <div className="flex flex-col gap-6 md:flex-row md:gap-10">
        {/* the sections: down the left on a computer, across the top on a phone */}
        <nav aria-label={s.title} className="shrink-0 md:w-52">
          <div className="scrollbar-none flex gap-1 overflow-x-auto md:sticky md:top-0 md:flex-col">
            {SECTIONS.map(([key, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => choose(key)}
                aria-current={section === key ? "page" : undefined}
                className={cn(
                  "flex h-9 shrink-0 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors",
                  section === key ? "bg-foreground/[0.07] font-medium text-foreground" : "text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground"
                )}
              >
                <Icon className="size-4" />
                {s.nav[key]}
              </button>
            ))}
          </div>
        </nav>

        <section className="min-w-0 max-w-2xl flex-1">
          <h2 className="text-lg font-semibold">{words.heading}</h2>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">{words.body}</p>
          {section === "profile" && <ProfileSection s={words} lang={lang} />}
          {section === "notifications" && <NotificationsSection s={words} />}
          {section === "language" && <LanguageSection lang={lang} />}
          {section === "appearance" && (
            <div className="flex flex-col gap-6">
              <ThemesBody t={t.themes} />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
