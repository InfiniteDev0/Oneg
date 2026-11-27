"use client";

// Barista's PickSelect (components/admin/PickSelect.tsx), ported to JS for Oneg: a form's dropdown,
// as Manasik's — a filled field that opens a list of our own, not the browser's, with a search at
// the top once there are more than a handful, the list scrolling under it, a tick on the one
// picked. An option: { value, label, detail?, swatch?, icon?, separatorAfter? }. Oneg: an icon
// (a tinted chip) before an option, and the words from the dictionary (`labels`: search, none).

import { Fragment, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export function PickSelect({ id, value, onChange, options, placeholder = "Pick one", invalid, className, labels = {} }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const chosen = options.find((option) => option.value === value);
  const searchable = options.length > 6;
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = options.filter((option) => words.every((word) => `${option.label} ${option.detail ?? ""}`.toLowerCase().includes(word)));

  const pick = (next) => {
    onChange(next);
    setOpen(false);
    setQuery("");
  };
  const lead = (option) =>
    option?.icon ? (
      <span className={cn("grid size-6 shrink-0 place-items-center rounded-full", option.tint)}>
        <option.icon className="size-3.5" />
      </span>
    ) : option?.swatch ? (
      <span aria-hidden="true" className="size-3 shrink-0 rounded-[4px]" style={{ backgroundColor: option.swatch }} />
    ) : null;

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <Popover.Trigger
        render={
          <button
            id={id}
            type="button"
            aria-invalid={invalid || undefined}
            className={cn(
              "flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl bg-muted px-3.5 text-start text-[0.9375rem] text-foreground outline-none transition-colors hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/30",
              invalid && "ring-2 ring-red-500/50",
              className
            )}
          />
        }
      >
        {lead(chosen)}
        <span className={cn("min-w-0 flex-1 truncate", !chosen && "text-muted-foreground")}>{chosen ? chosen.label : placeholder}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-[150]">
          <Popover.Popup
            // Escape closes the list only, not what it's in.
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.nativeEvent.stopImmediatePropagation();
                setOpen(false);
              }
            }}
            className="w-(--anchor-width) min-w-60 rounded-lg bg-popover p-1.5 text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none dark:bg-black dark:shadow-none"
          >
            {searchable && (
              <div className="relative mb-1">
                <Search className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  autoFocus
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter") return;
                    event.preventDefault();
                    if (shown[0]) pick(shown[0].value);
                  }}
                  placeholder={labels.search ?? "Search"}
                  aria-label={labels.search ?? "Search"}
                  className="h-9 w-full rounded-md bg-muted ps-8 pe-3 text-sm outline-none placeholder:text-muted-foreground"
                />
              </div>
            )}
            <div className="scrollbar-pill max-h-64 overflow-y-auto">
              {shown.map((option) => (
                <Fragment key={option.value}>
                  <button type="button" onClick={() => pick(option.value)} className="relative flex w-full cursor-pointer items-center gap-2.5 rounded-md py-2 ps-2.5 pe-8 text-start hover:bg-muted">
                    {lead(option)}
                    <span className="min-w-0">
                      <span className="block truncate text-sm">{option.label}</span>
                      {option.detail && <span className="block truncate text-xs text-muted-foreground">{option.detail}</span>}
                    </span>
                    {option.value === value ? <Check className="absolute end-2 top-1/2 size-4 -translate-y-1/2" /> : null}
                  </button>
                  {option.separatorAfter && <div role="separator" className="mx-1 my-1 h-px bg-border" />}
                </Fragment>
              ))}
              {!shown.length && <p className="px-2.5 py-3 text-sm text-muted-foreground">{labels.none ?? "Nothing matches"}</p>}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
