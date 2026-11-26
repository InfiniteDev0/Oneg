"use client";

// "Add calendar account" (from Export to your calendar), as Notion Calendar's: Connect Google
// Calendar, iCloud Calendar or Outlook Calendar. Until Oneg has accounts (and sign-in with those
// services), each one saves your plans as a calendar file (oneg-planner.ics) and opens where that
// service takes one in, with a note on what to press there.

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { X } from "lucide-react";

// where each service imports a calendar file
const SERVICES = [
  { key: "google", url: "https://calendar.google.com/calendar/r/settings/export", Logo: GoogleLogo },
  { key: "icloud", url: "https://www.icloud.com/calendar/", Logo: AppleLogo },
  { key: "outlook", url: "https://outlook.live.com/calendar/0/addcalendar", Logo: OutlookLogo },
];

function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.57-5.17 3.57-8.81z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.88-3.02c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.11A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.29 14.28A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.28V6.61H1.28a12 12 0 0 0 0 10.78l4.01-3.11z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.94 11.94 0 0 0 12 0 12 12 0 0 0 1.28 6.61l4.01 3.11C6.23 6.88 8.88 4.77 12 4.77z" />
    </svg>
  );
}
function AppleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden="true">
      <path d="M16.37 12.73c-.02-2.3 1.88-3.4 1.96-3.46-1.07-1.56-2.73-1.78-3.32-1.8-1.41-.14-2.76.83-3.47.83-.72 0-1.82-.81-2.99-.79-1.54.02-2.96.9-3.75 2.27-1.6 2.78-.41 6.89 1.15 9.14.76 1.1 1.67 2.34 2.86 2.3 1.15-.05 1.58-.74 2.97-.74 1.38 0 1.77.74 2.98.72 1.24-.02 2.02-1.12 2.77-2.23.87-1.28 1.23-2.52 1.25-2.58-.03-.01-2.4-.92-2.43-3.66zM14.1 5.98c.63-.77 1.06-1.83.94-2.9-.91.04-2.02.61-2.67 1.37-.58.67-1.1 1.76-.96 2.8 1.02.08 2.06-.52 2.69-1.27z" />
    </svg>
  );
}
function OutlookLogo() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
      <rect x="8" y="4" width="14" height="16" rx="2" fill="#28A8EA" />
      <path d="M8 9h14v9a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V9z" fill="#0078D4" />
      <path d="M8 12l7 4 7-4" fill="none" stroke="#50D9FF" strokeWidth="1.2" />
      <rect x="2" y="6.5" width="11" height="11" rx="1.6" fill="#0F78D4" />
      <ellipse cx="7.5" cy="12" rx="2.6" ry="3.1" fill="none" stroke="#fff" strokeWidth="1.6" />
    </svg>
  );
}

export function CalendarConnect({ open, onOpenChange, t, onConnect }) {
  const c = t.connect;
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/40 duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Popup className="fixed start-1/2 top-1/2 z-50 flex w-[min(35rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-1 rounded-2xl bg-white p-7 text-foreground shadow-2xl ring-1 ring-foreground/10 outline-none duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 rtl:translate-x-1/2 dark:bg-[oklch(0.222_0.004_84.4)]">
          <DialogPrimitive.Close aria-label={c.close} className="absolute end-5 top-5 grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground">
            <X className="size-4.5" />
          </DialogPrimitive.Close>
          <DialogPrimitive.Title className="pe-8 text-xl font-semibold">{c.title}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="mb-5 text-sm text-muted-foreground">{c.body}</DialogPrimitive.Description>

          <div className="flex flex-col gap-2">
            {SERVICES.map(({ key, url, Logo }) => (
              <button
                key={key}
                type="button"
                onClick={() => onConnect(key, url)}
                className="relative flex h-11 cursor-pointer items-center justify-center rounded-lg border border-border bg-foreground/[0.04] text-sm font-semibold transition-colors hover:bg-foreground/[0.08]"
              >
                <span className="absolute start-3">
                  <Logo />
                </span>
                {c[key]}
              </button>
            ))}
          </div>

          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{c.note}</p>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
