"use client";

// Bills: what's owed for care (lab tests, therapy, insurance, the hospital…), each with who it's
// from, when it's due (overdue in red, soon in amber) and Pay. Pay asks once ("Pay KES 1,800?"),
// then pays from the wallet; short of money, it offers Top up. Paid ones go under Paid.
// Each has a ⋯ to download it as a PDF or share it; once paid, the toast offers the receipt.

import { useState } from "react";
import { gooeyToast } from "goey-toast";
import { FlaskConical, HeartPulse, Hospital, Pill, ShieldCheck, Stethoscope } from "lucide-react";
import { cn } from "@/lib/utils";
import { kes, payBill } from "@/lib/wallet";
import { billDoc, downloadDoc, txDoc } from "@/lib/receipt";
import { DocMenu } from "./doc-menu";

// each kind in its own soft colour, so they tell apart at a glance (transactions use these too)
export const TINT = {
  pharmacy: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
  consultation: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  lab: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
  therapy: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  insurance: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  hospital: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400",
  topup: "bg-green-500/15 text-green-600 dark:text-green-400",
  send: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  pay: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
  withdraw: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
};

const ICONS = { consultation: Stethoscope, lab: FlaskConical, pharmacy: Pill, therapy: HeartPulse, insurance: ShieldCheck, hospital: Hospital };

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
// "YYYY-MM-DD" as a local day (new Date("…") would read it as UTC)
const localDay = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
function dueIn(due) {
  const [y, m, d] = due.split("-").map(Number);
  return Math.round((new Date(y, m - 1, d) - startOfDay(new Date())) / 86400000);
}

export function Bills({ bills, b, w, lang, onTopUp }) {
  const [asking, setAsking] = useState(null); // the bill whose Pay is asking to be sure
  const open = bills.filter((x) => x.status !== "paid").sort((x, y) => x.due.localeCompare(y.due));
  const paid = bills.filter((x) => x.status === "paid").sort((x, y) => (y.paidAt ?? "").localeCompare(x.paidAt ?? ""));

  const pay = (bill) => {
    const result = payBill(bill.id, (x) => b.paidTitle.replace("{title}", x.title));
    setAsking(null);
    if (result.error === "balance") {
      gooeyToast.error(b.short, { description: b.shortBody.replace("{amount}", kes(bill.amount, lang)), action: { label: b.topUp, successLabel: b.topUp, onClick: onTopUp } });
    } else if (!result.error) {
      const receipt = { ...result.tx, category: bill.category };
      gooeyToast.success(b.paid, {
        description: `${bill.title} · ${kes(bill.amount, lang)}`,
        action: { label: w.docs.receiptAction, successLabel: w.docs.receiptAction, onClick: () => downloadDoc(txDoc(receipt, w, lang), w, lang) },
      });
    }
  };

  const when = (bill) => {
    const n = dueIn(bill.due);
    if (n < 0) return { label: b.overdue.replace("{n}", Math.abs(n)), tone: "text-red-500" };
    if (n === 0) return { label: b.dueToday, tone: "text-amber-600 dark:text-amber-400" };
    if (n <= 3) return { label: b.dueIn.replace("{n}", n), tone: "text-amber-600 dark:text-amber-400" };
    return { label: b.dueOn.replace("{date}", localDay(bill.due).toLocaleDateString(lang, { day: "numeric", month: "short" })), tone: "text-muted-foreground" };
  };

  const Row = ({ bill }) => {
    const Icon = ICONS[bill.category] ?? Hospital;
    const isPaid = bill.status === "paid";
    const due = isPaid ? null : when(bill);
    return (
      <div className="flex items-center gap-3 border-b border-border py-3 last:border-0">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", TINT[bill.category] ?? "bg-foreground/[0.08]")}>
          <Icon className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{bill.title}</span>
          <span className="truncate text-xs text-muted-foreground">
            {bill.from}
            {" · "}
            {isPaid ? (
              <span>{b.paidOn.replace("{date}", new Date(bill.paidAt).toLocaleDateString(lang, { day: "numeric", month: "short" }))}</span>
            ) : (
              <span className={due.tone}>{due.label}</span>
            )}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-3">
          <span className={cn("font-semibold tabular-nums", isPaid && "text-muted-foreground line-through decoration-muted-foreground/40")}>{kes(bill.amount, lang)}</span>
          <DocMenu doc={() => billDoc(bill, w, lang)} w={w} lang={lang} />
          {!isPaid &&
            (asking === bill.id ? (
              <span className="flex items-center gap-1">
                <button type="button" onClick={() => pay(bill)} className="h-8 cursor-pointer rounded-full bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-700">
                  {b.confirm.replace("{amount}", kes(bill.amount, lang))}
                </button>
                <button type="button" onClick={() => setAsking(null)} className="h-8 cursor-pointer rounded-full px-2 text-xs text-muted-foreground hover:text-foreground">
                  {b.cancel}
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => setAsking(bill.id)} className="h-8 cursor-pointer rounded-full bg-foreground px-4 text-xs font-semibold text-background transition-opacity hover:opacity-90">
                {b.pay}
              </button>
            ))}
        </span>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-2">
      {open.length === 0 && paid.length === 0 ? (
        <p className="rounded-sm border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">{b.empty}</p>
      ) : (
        <div className="rounded-sm border border-border px-4">
          {open.map((bill) => (
            <Row key={bill.id} bill={bill} />
          ))}
          {open.length === 0 && <p className="py-4 text-sm text-muted-foreground">{b.allPaid}</p>}
        </div>
      )}
      {paid.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer list-none py-1 text-sm text-muted-foreground transition-colors hover:text-foreground">
            {b.paidList.replace("{n}", paid.length)}
          </summary>
          <div className="rounded-sm border border-border px-4">
            {paid.map((bill) => (
              <Row key={bill.id} bill={bill} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
