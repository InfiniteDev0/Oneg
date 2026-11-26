"use client";

// Settings, in the middle of the screen as the Themes dialog (same panel grey, no edge, the
// shadow lifts it), but wider: the sections down the left, the one picked on the right.
//   Profile        your name, phone, date of birth and country (the email is the sign-in's)
//   Notifications  mute, the count on the tab, health alerts
//   Language       Oneg's four, with their flags
//   Appearance     the Themes dialog's own body
// It opens from the profile menu (you at the top → Profile, Settings → where you left it) and
// from anywhere with openSettings(section).

import { useEffect, useMemo, useState } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { gooeyToast } from "goey-toast";
import { Bell, Check, ChevronDown, Languages, Palette, UserRound, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/motion/switch";
import { Flag } from "@/components/flag";
import { useSwitchLocale } from "@/components/landing/use-switch-locale";
import { LOCALE_FLAG, localeNames, locales } from "@/i18n/config";
import { ALERTS, MUTED, OPEN_SETTINGS, TAB_COUNT, initialsOf, saveProfile, usePref, useProfile } from "@/lib/account";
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

function LanguageSection({ lang, onPicked }) {
  const switchLocale = useSwitchLocale();
  return (
    <div className="flex flex-col gap-1">
      {locales.map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => {
            if (code === lang) return;
            onPicked();
            switchLocale(code);
          }}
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

export function SettingsDialog({ t, lang }) {
  const s = t.settings;
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState("profile");

  useEffect(() => {
    const onOpen = (e) => {
      if (e.detail?.section) setSection(e.detail.section);
      setOpen(true);
    };
    window.addEventListener(OPEN_SETTINGS, onOpen);
    return () => window.removeEventListener(OPEN_SETTINGS, onOpen);
  }, []);

  const words = s[section];

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/40 duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Popup className="fixed start-1/2 top-1/2 z-50 flex h-[min(38rem,calc(100dvh-2rem))] w-[min(52rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl bg-white text-foreground shadow-2xl outline-none duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 md:flex-row rtl:translate-x-1/2 dark:bg-[oklch(0.222_0.004_84.4)]">
          {/* the sections: down the left on a computer, across the top on a phone */}
          <nav className="flex shrink-0 flex-col gap-1 border-b border-border p-3 md:w-56 md:border-e md:border-b-0">
            <DialogPrimitive.Title className="px-2.5 pt-1 pb-2 text-lg font-semibold">{s.title}</DialogPrimitive.Title>
            <div className="scrollbar-none flex gap-1 overflow-x-auto md:flex-col">
              {SECTIONS.map(([key, Icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSection(key)}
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

          <div className="relative flex min-h-0 flex-1 flex-col">
            <DialogPrimitive.Close
              aria-label={s.close}
              className="absolute end-3 top-3 grid size-8 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground"
            >
              <X className="size-4.5" />
            </DialogPrimitive.Close>
            <div className="scrollbar-pill min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-6">
              <h2 className="pe-10 text-base font-semibold">{words.heading}</h2>
              <DialogPrimitive.Description className="mt-1 mb-5 text-[13px] text-muted-foreground">{words.body}</DialogPrimitive.Description>
              {section === "profile" && <ProfileSection s={words} lang={lang} />}
              {section === "notifications" && <NotificationsSection s={words} />}
              {section === "language" && <LanguageSection lang={lang} onPicked={() => setOpen(false)} />}
              {section === "appearance" && (
                <div className="flex flex-col gap-5">
                  <ThemesBody t={t.themes} />
                </div>
              )}
            </div>
          </div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
