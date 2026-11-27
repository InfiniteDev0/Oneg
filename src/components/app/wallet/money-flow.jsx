"use client";

// Moving money with the wallet, in a dialog over the wallet, in three steps (‹ Back from step 2 and
// ✕, the title, 1 ··· 2 ··· 3, then the step):
//   Top up    1 from M-Pesa (your number) or a card · 2 how much · 3 check and confirm
//   Send      1 to someone in your family (or a number) · 2 how much, and a note · 3 confirm
//   Pay       1 to one of your doctors or hospitals (or a name) · 2 how much · 3 confirm
//   Withdraw  1 to M-Pesa (your number) · 2 how much · 3 confirm
// It's the demo wallet: confirming records it here, and no real money moves. Once done, the
// receipt can be downloaded or shared.

import { useState } from "react";
import { motion } from "motion/react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { gooeyToast } from "goey-toast";
import { Check, ChevronLeft, CreditCard, Download, Hospital, Share2, Smartphone, Stethoscope, UserRound, X } from "lucide-react";
import { downloadDoc, shareDoc, txDoc } from "@/lib/receipt";
import { cn } from "@/lib/utils";
import { LIMITS, PRESETS, kes, move, mpesaNumber } from "@/lib/wallet";

const CHOICE =
  "flex w-full cursor-pointer items-center gap-3 rounded-xl border border-border px-4 py-3 text-start transition-colors hover:bg-foreground/[0.04] aria-pressed:border-foreground/40 aria-pressed:bg-foreground/[0.06]";
const FIELD = "h-11 w-full rounded-xl border border-border bg-transparent px-4 text-sm outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring";
const SOFT = "flex h-10 cursor-pointer items-center gap-2 rounded-full bg-foreground/[0.06] px-4 text-sm font-medium transition-colors hover:bg-foreground/[0.1]";
const PILL = "h-11 cursor-pointer rounded-full bg-foreground px-7 text-sm font-semibold text-background transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-30";

function Steps({ step }) {
  return (
    <div className="flex items-center gap-3" aria-hidden>
      {[1, 2, 3].map((n) => (
        <span key={n} className="flex items-center gap-3">
          {n > 1 && <span className="text-muted-foreground/50 tracking-[0.3em]">···</span>}
          <span
            className={cn(
              "grid size-10 place-items-center rounded-full border text-sm font-medium tabular-nums transition-colors",
              n === step ? "border-foreground text-foreground" : n < step ? "border-foreground/30 bg-foreground/10 text-foreground" : "border-border text-muted-foreground"
            )}
          >
            {n < step ? <Check className="size-4" /> : n}
          </span>
        </span>
      ))}
    </div>
  );
}

// how much: a slider with the amount riding above its handle, and quick picks under it
function AmountPicker({ value, onChange, max, lang, w }) {
  const pct = max > LIMITS.min ? ((value - LIMITS.min) / (max - LIMITS.min)) * 100 : 0;
  const picks = [["min", LIMITS.min], ...PRESETS.filter((p) => p < max).map((p) => [String(p), p]), ["max", max]];
  return (
    <div className="flex flex-col gap-5">
      <div className="relative pt-10">
        <span
          className="absolute top-0 -translate-x-1/2 rounded-lg border border-border bg-background px-2.5 py-1 text-sm font-semibold tabular-nums"
          style={{ insetInlineStart: `${Math.min(100, Math.max(0, pct))}%` }}
        >
          {value.toLocaleString(lang)}
        </span>
        <input
          type="range"
          min={LIMITS.min}
          max={max}
          step={50}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={w.amount}
          className="h-1 w-full cursor-pointer appearance-none rounded-full bg-foreground/15 accent-foreground [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-background [&::-moz-range-thumb]:bg-foreground [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-background [&::-webkit-slider-thumb]:bg-foreground"
        />
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {picks.map(([label, n]) => (
          <button
            key={label}
            type="button"
            onClick={() => onChange(n)}
            aria-pressed={value === n}
            className="h-9 cursor-pointer rounded-lg border border-border text-sm tabular-nums transition-colors hover:bg-foreground/[0.05] aria-pressed:border-foreground/40 aria-pressed:bg-foreground/[0.08] aria-pressed:font-semibold"
          >
            {label === "min" ? w.min : label === "max" ? w.max : n.toLocaleString(lang)}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        {w.orType}
        <input
          inputMode="numeric"
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value.replace(/\D/g, "").slice(0, 7));
            onChange(Math.min(max, n || 0));
          }}
          className="h-9 w-32 rounded-lg border border-border bg-transparent px-3 text-foreground tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        KES
      </label>
    </div>
  );
}

/** w: the flow's words; words: all the wallet's (for the receipt) */
export function MoneyFlow({ type, w, words, lang, balance, family, doctors, hospitals, onDone, onBack }) {
  const [step, setStep] = useState(1);
  const [method, setMethod] = useState(type === "topup" || type === "withdraw" ? "mpesa" : null);
  const [phone, setPhone] = useState("");
  const [to, setTo] = useState(null); // { id, name, kind }
  const [typedName, setTypedName] = useState("");
  const [amount, setAmount] = useState(type === "topup" ? 1000 : Math.min(1000, Math.max(LIMITS.min, balance)));
  const [note, setNote] = useState("");
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);

  const out = type !== "topup";
  const max = out ? Math.min(balance, LIMITS.max) : LIMITS.max;
  const number = mpesaNumber(phone);
  const recipient = to ?? (typedName.trim() ? { id: "typed", name: typedName.trim(), kind: type === "send" ? "phone" : "other" } : null);

  // step 1 is done when there's somewhere to move it
  const firstOk =
    type === "topup" ? method === "card" || (method === "mpesa" && number) : type === "withdraw" ? !!number : type === "send" ? !!to || !!number : !!recipient;
  const amountOk = amount >= LIMITS.min && amount <= max;

  const counterpart =
    type === "topup"
      ? method === "card"
        ? w.methods.card
        : `M-Pesa · +${number}`
      : type === "withdraw"
        ? `M-Pesa · +${number}`
        : type === "send"
          ? to?.name ?? `+${number}`
          : recipient?.name;

  const confirm = () => {
    const title = w.titles[type].replace("{name}", counterpart ?? "");
    const result = move({ type, amount, title, sub: note.trim() || w.demoNote, method: method ?? to?.kind ?? "" });
    if (result.error) return setError(result.error === "balance" ? w.errors.balance : w.errors.amount);
    setDone(result.tx);
  };

  if (out && balance < LIMITS.min)
    return (
      <FlowFrame w={w} type={type} onClose={onDone}>
        <p className="text-sm text-muted-foreground">{w.errors.empty.replace("{min}", kes(LIMITS.min, lang))}</p>
        <button type="button" onClick={onBack} className={cn(PILL, "w-fit")}>
          {w.backToWallet}
        </button>
      </FlowFrame>
    );

  if (done)
    return (
      <FlowFrame w={w} type={type} onClose={onDone} hideTitle>
        <div className="flex flex-col items-start gap-4">
          <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="grid size-14 place-items-center rounded-full bg-emerald-500 text-white">
            <Check className="size-7" strokeWidth={3} />
          </motion.span>
          <h2 className="text-3xl font-bold tracking-tight">{w.done[type]}</h2>
          <p className="text-muted-foreground">
            {kes(Math.abs(done.amount), lang)} · {counterpart}
          </p>
          <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">{w.demoDone}</p>
          {/* the receipt: download or share */}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => downloadDoc(txDoc(done, words, lang), words, lang).then((ok) => ok || gooeyToast.error(words.statement.blocked))} className={SOFT}>
              <Download className="size-4" />
              {words.docs.downloadReceipt}
            </button>
            <button
              type="button"
              onClick={async () => {
                const result = await shareDoc(txDoc(done, words, lang), words, lang);
                if (result === "copied") gooeyToast.success(words.docs.copied);
                if (result === "failed") gooeyToast.error(words.docs.failed);
              }}
              className={SOFT}
            >
              <Share2 className="size-4" />
              {words.docs.share}
            </button>
          </div>
          <button type="button" onClick={onDone} className={PILL}>
            {w.backToWallet}
          </button>
        </div>
      </FlowFrame>
    );

  return (
    <FlowFrame w={w} type={type} onBack={step > 1 ? () => setStep(step - 1) : null} onClose={onBack} step={step}>
      {step === 1 && (
        <div className="flex flex-col gap-3">
          <p className="font-medium">{w.step1[type]}</p>
          {(type === "topup" || type === "withdraw") && (
            <>
              <button type="button" aria-pressed={method === "mpesa"} onClick={() => setMethod("mpesa")} className={CHOICE}>
                <span className="grid size-10 place-items-center rounded-lg bg-emerald-600 text-xs font-bold text-white">M</span>
                <span className="flex flex-col">
                  <span className="font-medium">M-Pesa</span>
                  <span className="text-xs text-muted-foreground">{w.methods.mpesaBody}</span>
                </span>
              </button>
              {method === "mpesa" && (
                <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" dir="ltr" placeholder="07XX XXX XXX" aria-label={w.phone} className={FIELD} />
              )}
              {phone && !number && <span className="text-xs text-red-500">{w.errors.phone}</span>}
              {type === "topup" && (
                <button type="button" aria-pressed={method === "card"} onClick={() => setMethod("card")} className={CHOICE}>
                  <span className="grid size-10 place-items-center rounded-lg bg-foreground/[0.08]">
                    <CreditCard className="size-5" />
                  </span>
                  <span className="flex flex-col">
                    <span className="font-medium">{w.methods.card}</span>
                    <span className="text-xs text-muted-foreground">{w.methods.cardBody}</span>
                  </span>
                </button>
              )}
            </>
          )}
          {type === "send" && (
            <>
              {family.map((m) => (
                <button key={m.id} type="button" aria-pressed={to?.id === m.id} onClick={() => setTo({ id: m.id, name: m.name, kind: "family" })} className={CHOICE}>
                  <span className="grid size-10 place-items-center rounded-full text-sm font-semibold text-white" style={{ backgroundColor: m.colour }}>
                    {m.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="font-medium">{m.name}</span>
                </button>
              ))}
              {family.length === 0 && <p className="text-sm text-muted-foreground">{w.noFamily}</p>}
              <span className="pt-2 text-sm text-muted-foreground">{w.orNumber}</span>
              <input
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setTo(null);
                }}
                inputMode="tel"
                dir="ltr"
                placeholder="07XX XXX XXX"
                aria-label={w.phone}
                className={FIELD}
              />
              {phone && !number && <span className="text-xs text-red-500">{w.errors.phone}</span>}
            </>
          )}
          {type === "pay" && (
            <>
              {[...doctors.map((d) => ({ id: d.id, name: d.name, sub: d.specialty, kind: "doctor" })), ...hospitals.map((h) => ({ id: h.id, name: h.name, sub: h.sub, kind: "hospital" }))].map((x) => (
                <button key={x.id} type="button" aria-pressed={to?.id === x.id} onClick={() => setTo(x)} className={CHOICE}>
                  <span className="grid size-10 place-items-center rounded-lg bg-foreground/[0.08]">{x.kind === "doctor" ? <Stethoscope className="size-5" /> : <Hospital className="size-5" />}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">{x.name}</span>
                    {x.sub && <span className="truncate text-xs text-muted-foreground">{x.sub}</span>}
                  </span>
                </button>
              ))}
              {doctors.length + hospitals.length === 0 && <p className="text-sm text-muted-foreground">{w.noPayees}</p>}
              <span className="pt-2 text-sm text-muted-foreground">{w.orName}</span>
              <label className="relative">
                <UserRound className="absolute start-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={typedName}
                  onChange={(e) => {
                    setTypedName(e.target.value);
                    setTo(null);
                  }}
                  placeholder={w.payeePh}
                  className={cn(FIELD, "ps-10")}
                />
              </label>
            </>
          )}
          <button type="button" disabled={!firstOk} onClick={() => setStep(2)} className={cn(PILL, "mt-3 w-fit")}>
            {w.continue}
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-6">
          {/* where it's going, as a card */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border px-4 py-3">
            <span className="flex min-w-0 items-center gap-3">
              <span className="grid size-9 place-items-center rounded-full bg-foreground/[0.08]">
                {method === "card" ? <CreditCard className="size-4" /> : type === "pay" ? <Stethoscope className="size-4" /> : <Smartphone className="size-4" />}
              </span>
              <span className="truncate font-medium">{counterpart}</span>
            </span>
            {out && (
              <span className="text-end text-xs text-muted-foreground">
                {w.available}
                <span className="block text-sm font-semibold text-foreground tabular-nums">{kes(balance, lang)}</span>
              </span>
            )}
          </div>
          <p className="font-medium">{w.step2[type]}</p>
          <AmountPicker value={amount} onChange={setAmount} max={max} lang={lang} w={w} />
          {(type === "send" || type === "pay") && (
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={w.notePh} maxLength={120} className={FIELD} />
          )}
          <div className="flex items-start justify-between text-sm">
            <span>
              {w.fee}
              <span className="block text-xs text-muted-foreground">{w.feeBody}</span>
            </span>
            <span className="font-medium">{w.noFee}</span>
          </div>
          <button type="button" disabled={!amountOk} onClick={() => setStep(3)} className={cn(PILL, "w-fit")}>
            {w.continue}
          </button>
        </div>
      )}

      {step === 3 && (
        <div className="flex flex-col gap-5">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 rounded-xl border border-border p-4 text-sm">
            <dt className="text-muted-foreground">{type === "topup" ? w.from : w.to}</dt>
            <dd className="text-end font-medium">{counterpart}</dd>
            <dt className="text-muted-foreground">{w.amount}</dt>
            <dd className="text-end font-semibold tabular-nums">{kes(amount, lang)}</dd>
            <dt className="text-muted-foreground">{w.fee}</dt>
            <dd className="text-end">{w.noFee}</dd>
            {note.trim() && (
              <>
                <dt className="text-muted-foreground">{w.note}</dt>
                <dd className="text-end">{note.trim()}</dd>
              </>
            )}
            <dt className="text-muted-foreground">{w.after}</dt>
            <dd className="text-end tabular-nums">{kes(balance + (out ? -amount : amount), lang)}</dd>
          </dl>
          <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">{w.demoConfirm}</p>
          {error && <p className="text-sm text-red-500">{error}</p>}
          <button type="button" onClick={confirm} className={cn(PILL, "w-fit")}>
            {w.confirm[type]}
          </button>
        </div>
      )}
    </FlowFrame>
  );
}

function FlowFrame({ w, type, onBack, onClose, step, hideTitle, children }) {
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/40 duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Popup className="fixed start-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl bg-white text-foreground shadow-2xl outline-none duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 rtl:translate-x-1/2 dark:bg-[oklch(0.222_0.004_84.4)]">
          {/* ‹ Back (from step 2) and ✕ */}
          <div className="flex h-12 shrink-0 items-center justify-between px-4">
            {onBack ? (
              <button type="button" onClick={onBack} className="flex cursor-pointer items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
                <span className="grid size-5 place-items-center rounded-full bg-foreground/10">
                  <ChevronLeft className="size-3.5 rtl:rotate-180" />
                </span>
                {w.back}
              </button>
            ) : (
              <span />
            )}
            <DialogPrimitive.Close aria-label={w.close} className="grid size-8 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground">
              <X className="size-4" />
            </DialogPrimitive.Close>
          </div>
          <div className="scrollbar-pill flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 pb-6">
            <DialogPrimitive.Title className={hideTitle ? "sr-only" : "text-2xl font-bold tracking-tight"}>{w.flowTitle[type]}</DialogPrimitive.Title>
            {step && <Steps step={step} />}
            {children}
          </div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
