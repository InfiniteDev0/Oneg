"use client";

// The ⋯ beside a bill or a transaction: Download PDF and Share (lib/receipt.js). Share opens the
// phone's share sheet with the PDF; with none (most desktop browsers), the details are copied.

import { useState } from "react";
import { gooeyToast } from "goey-toast";
import { Download, Loader2, MoreHorizontal, Share2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { downloadDoc, shareDoc } from "@/lib/receipt";

const ITEM =
  "flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-start text-sm transition-colors hover:bg-foreground/[0.06] disabled:cursor-default disabled:opacity-50";

/** doc: () => the document (txDoc / billDoc); w: the wallet's words */
export function DocMenu({ doc, w, lang, label }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(null);

  const run = async (what) => {
    setBusy(what);
    try {
      if (what === "download") {
        const ok = await downloadDoc(doc(), w, lang);
        if (!ok) gooeyToast.error(w.statement.blocked);
      } else {
        const result = await shareDoc(doc(), w, lang);
        if (result === "copied") gooeyToast.success(w.docs.copied);
        if (result === "failed") gooeyToast.error(w.docs.failed);
      }
    } finally {
      setBusy(null);
      setOpen(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={label ?? w.docs.actions}
            title={label ?? w.docs.actions}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground data-popup-open:bg-foreground/[0.07] data-popup-open:text-foreground"
          >
            <MoreHorizontal className="size-4" />
          </button>
        }
      />
      <PopoverContent align="end" sideOffset={4} className="w-48 gap-0.5 p-1.5">
        <button type="button" disabled={busy !== null} onClick={() => run("download")} className={ITEM}>
          {busy === "download" ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : <Download className="size-4 text-muted-foreground" />}
          {w.docs.download}
        </button>
        <button type="button" disabled={busy !== null} onClick={() => run("share")} className={ITEM}>
          {busy === "share" ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : <Share2 className="size-4 text-muted-foreground" />}
          {w.docs.share}
        </button>
      </PopoverContent>
    </Popover>
  );
}
