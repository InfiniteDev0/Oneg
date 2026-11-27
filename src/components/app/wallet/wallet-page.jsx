"use client";

// The Wallet (the sidebar's Wallet): the Oneg Health Care Wallet, laid out as the reference:
//   left   your balance, the card in its folder (beui's Card Folder: press to lift it out, the
//          eye shows the number), the five card tiers (Black is Standard), and four tiles:
//          Top up, Send to family, Pay for care, Withdraw (each a 1 · 2 · 3 flow, money-flow.jsx)
//   right  Transactions, by day
// A demo until payments are connected: it starts at KES 0, kept in this browser, and says so.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Download, FileSpreadsheet, FileText, PanelLeft, SlidersHorizontal, ArrowDownToLine, ArrowUpRight, FlaskConical, HeartPulse, Hospital, Pill, Search, Send, Share2, ShieldCheck, Stethoscope, TrendingUp, X } from "lucide-react";
import { CardFolder } from "@/components/motion/card-folder";
import { cn } from "@/lib/utils";
import { useProfile } from "@/lib/account";
import { useFamily } from "@/lib/planner";
import { useDoctors } from "@/lib/my-doctors";
import { useSaved } from "@/lib/collections";
import { SPEND_CATEGORIES, TIERS, categoryOf, clearDemo, kes, loadDemo, useWallet } from "@/lib/wallet";
import { Bills, TINT } from "./bills";
import { NO_FILTERS, TransactionFilters, countFilters, momentOf } from "./transaction-filters";
import { downloadCsv, downloadStatementPdf, printStatement, shareStatement } from "@/lib/statement";
import { gooeyToast } from "goey-toast";
import { motion, useScroll, useTransform } from "motion/react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { createPreference } from "@/lib/preference";
import { usePref } from "@/lib/account";
import { RollNumber } from "@/components/motion/roll-number";
import { CardArt, FINISH } from "./card-art";
import { MoneyFlow } from "./money-flow";
import { DocMenu } from "./doc-menu";
import { txDoc } from "@/lib/receipt";

const TILES = [
  { type: "topup", icon: TrendingUp },
  { type: "send", icon: Send },
  { type: "pay", icon: HeartPulse },
  { type: "withdraw", icon: ArrowDownToLine },
];
// the wallet's side (card, tiers, actions): open or closed, remembered
const WALLET_SIDE = createPreference("oneg:wallet-side", ["open", "closed"], "open");

const TX_ICON = { topup: TrendingUp, send: Send, pay: HeartPulse, withdraw: ArrowDownToLine };
// a payment for care shows what it was for
const CATEGORY_ICON = { consultation: Stethoscope, lab: FlaskConical, pharmacy: Pill, therapy: HeartPulse, insurance: ShieldCheck, hospital: Hospital };

export function WalletPage(props) {
  // drawn in the browser only: the demo wallet lives there
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? <Wallet {...props} /> : null;
}

function Wallet({ w, lang }) {
  const wallet = useWallet();
  const profile = useProfile();
  const family = useFamily();
  const doctors = useDoctors();
  const hospitals = useSaved().filter((x) => x.type === "hospital");
  const [details, setDetails] = useState(false);
  const sideOpen = usePref(WALLET_SIDE) === "open";
  // the right side's tab: Bills or Transactions (remembered)
  const [side, setSide] = useState(() => {
    try {
      return window.localStorage.getItem("oneg:wallet-tab") === "transactions" ? "transactions" : "bills";
    } catch {
      return "bills";
    }
  });
  const chooseSide = (value) => {
    setSide(value);
    try {
      window.localStorage.setItem("oneg:wallet-tab", value);
    } catch {
      // not remembered
    }
  };
  // Transactions: what's searched for, and which kind
  const [filters, setFilters] = useState(NO_FILTERS);
  const setFilter = (key, value) => setFilters((f) => ({ ...f, [key]: value }));
  const { query, kind, cat, method, order } = filters;
  const setQuery = (v) => setFilter("query", v);
  const setKind = (v) => setFilter("kind", v);
  // the filter column, open or not
  const [filtering, setFiltering] = useState(false);
  // the right side's scroll, for the tab row going under the toolbar: over the first 64px it
  // fades out, blurs a little and drifts down (slower than the list, so it sinks rather than slides)
  const rightRef = useRef(null);
  const { scrollY } = useScroll({ container: rightRef });
  const tabFade = useTransform(scrollY, [0, 64], [1, 0]);
  const tabDrift = useTransform(scrollY, [0, 64], [0, 20]);
  const tabBlur = useTransform(scrollY, [0, 64], ["blur(0px)", "blur(4px)"]);
  const filterCount = countFilters(filters);
  const dueBills = (wallet.bills ?? []).filter((x) => x.status !== "paid");
  const owed = dueBills.reduce((sum, x) => sum + x.amount, 0);
  // the first time the wallet opens empty, it fills with demo health spending and bills
  useEffect(() => {
    if (!wallet.demoSeen && wallet.transactions.length === 0 && !(wallet.bills ?? []).length) loadDemo(w.sample);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // the flow open (?flow=topup|send|pay|withdraw), so a refresh stays in it
  const [flow, setFlow] = useState(() => {
    const asked = new URLSearchParams(window.location.search).get("flow");
    return TILES.some((x) => x.type === asked) ? asked : null;
  });
  const openFlow = (type) => {
    setFlow(type);
    const url = new URL(window.location.href);
    if (type) url.searchParams.set("flow", type);
    else url.searchParams.delete("flow");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };

  // transactions under Today, Yesterday, or their date
  const dayOf = (iso) => new Date(iso).toDateString();
  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - 86400000).toDateString();
  const groups = [];
  const q = query.trim().toLowerCase();
  const digitsOnly = q.replace(/[^\d]/g, "");
  const from = momentOf(filters.fromDate, filters.fromTime, false);
  const to = momentOf(filters.toDate, filters.toTime, true);
  const minAmount = filters.min === "" ? null : Number(filters.min);
  const maxAmount = filters.max === "" ? null : Number(filters.max);
  const periodTx = wallet.transactions.filter(
    (tx) =>
      (kind === "all" || tx.type === kind) &&
      (from === null || Date.parse(tx.at) >= from) &&
      (to === null || Date.parse(tx.at) <= to) &&
      (minAmount === null || Math.abs(tx.amount) >= minAmount) &&
      (maxAmount === null || Math.abs(tx.amount) <= maxAmount) &&
      (method === "any" || (method === "wallet" ? tx.method !== "mpesa" && tx.method !== "card" : tx.method === method)) &&
      (!q || [tx.title, tx.sub].some((x) => x?.toLowerCase().includes(q)) || (digitsOnly && String(Math.abs(tx.amount)).includes(digitsOnly)))
  );
  const shownTx = periodTx.filter((tx) => cat === "any" || categoryOf(tx) === cat);
  if (order === "old") shownTx.reverse();
  if (order === "big") shownTx.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  // what's shown, in money: out and in
  const outTotal = shownTx.filter((tx) => tx.amount < 0).reduce((sum, tx) => sum - tx.amount, 0);
  const inTotal = shownTx.filter((tx) => tx.amount > 0).reduce((sum, tx) => sum + tx.amount, 0);
  // the dates the list covers, for the totals and the statement
  const dayLabel = (d) => (d ? new Date(`${d}T00:00`).toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" }) : "…");
  const period = filters.fromDate || filters.toDate ? `${dayLabel(filters.fromDate)} – ${dayLabel(filters.toDate)}` : w.filters.anyTime;
  const downloadPdf = async () => {
    if (lang === "ar") {
      // the PDF's fonts can't draw Arabic: the print page, saved as PDF from the print dialog
      const ok = printStatement(shownTx, w.statement, w.categories, lang, { name: profile.name, period, dir: document.documentElement.dir || "ltr" });
      if (!ok) gooeyToast.error(w.statement.blocked);
      return;
    }
    await downloadStatementPdf(shownTx, w.statement, w.categories, lang, statementOpts);
  };
  const statementOpts = {
    name: profile.name,
    period,
    scope: [cat !== "any" && w.categories[cat], kind !== "all" && w.kinds[kind]].filter(Boolean).join(", "),
    methods: { mpesa: "M-Pesa", card: w.filters.card, wallet: w.filters.wallet },
  };
  const shareIt = async () => {
    const result = await shareStatement(shownTx, w.statement, w.categories, lang, statementOpts);
    if (result === "copied") gooeyToast.success(w.docs.copied);
    if (result === "failed") gooeyToast.error(w.docs.failed);
  };
  for (const tx of shownTx) {
    const key = dayOf(tx.at);
    const group = groups.find((g) => g.key === key);
    if (group) group.items.push(tx);
    else groups.push({ key, at: tx.at, items: [tx] });
  }
  const groupLabel = (g) =>
    g.key === today
      ? `${w.today}, ${new Date(g.at).toLocaleDateString(lang, { day: "numeric", month: "long" })}`
      : g.key === yesterday
        ? `${w.yesterday}, ${new Date(g.at).toLocaleDateString(lang, { day: "numeric", month: "long" })}`
        : new Date(g.at).toLocaleDateString(lang, { weekday: "long", day: "numeric", month: "long" });

  const tierLabel = w.tiers[wallet.tier];

  // the two sides (the right alone, with the left closed)
  // left: balance, card, tiers, tiles, as three groups spread down the side (the balance, the card,
  // then the tiers and the actions)
  const left = (
          <section className="flex flex-col gap-8 lg:min-h-full lg:justify-between lg:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">{w.title}</h1>
                <p className="mt-1 text-sm text-muted-foreground">{w.balance}</p>
                <p className="text-4xl font-bold tracking-tight">
                  {/* rolls when it changes, as the Time scrubber's digits */}
                  <RollNumber value={kes(wallet.balance, lang)} />
                </p>
              </div>
              <span className="mt-1 flex flex-col items-end gap-2">
                <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300" title={w.demoBody}>
                  {w.demo}
                </span>
                {/* sample spending and bills, to try the wallet with; cleared without touching yours */}
                <button
                  type="button"
                  onClick={() => (wallet.demoLoaded ? clearDemo() : loadDemo(w.sample))}
                  className="cursor-pointer text-xs font-medium text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
                >
                  {wallet.demoLoaded ? w.clearSample : w.loadSample}
                </button>
              </span>
            </div>
  
            <div className="flex justify-center">
              <CardFolder
                title={tierLabel}
                cardNumber={wallet.card.number}
                expiry={wallet.card.expiry}
                cvv={wallet.card.cvv}
                detailsVisible={details}
                onDetailsVisibleChange={setDetails}
                labels={w.card}
                className="w-full max-w-[22rem]"
                card={<CardArt tier={wallet.tier} tierLabel={tierLabel} name={profile.name} number={wallet.card.number} detailsVisible={details} healthLabel={w.cardHealth} />}
              />
            </div>
  
            <div className="flex flex-col gap-5">
            {/* the tiers: Black is Standard; the others come with Oneg's plans */}
            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium">{w.tiersTitle}</p>
              <div className="grid grid-cols-5 gap-2">
                {TIERS.map((tier) => {
                  const mine = tier === wallet.tier;
                  const body = (
                    <>
                      <span className="h-7 w-full rounded-md border border-foreground/10" style={{ background: FINISH[tier].bg }} />
                      <span className="truncate text-[11px] font-medium">{w.tiers[tier]}</span>
                    </>
                  );
                  return mine ? (
                    <span key={tier} className="flex flex-col items-center gap-1 rounded-lg p-1.5 ring-2 ring-foreground" title={w.yourTier}>
                      {body}
                    </span>
                  ) : (
                    <Link key={tier} href={`/${lang}/app/upgrade`} title={w.upgradeTo.replace("{tier}", w.tiers[tier])} className="flex flex-col items-center gap-1 rounded-lg p-1.5 opacity-70 transition-opacity hover:opacity-100">
                      {body}
                    </Link>
                  );
                })}
              </div>
            </div>
  
            <div className="grid grid-cols-2 gap-2">
              {TILES.map(({ type, icon: Icon }) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => openFlow(type)}
                  className="flex h-11 cursor-pointer items-center gap-2.5 rounded-xl bg-foreground/[0.04] px-3 text-start transition-colors hover:bg-foreground/[0.08]"
                >
                  <span className="grid size-7 place-items-center rounded-full bg-foreground/[0.08] text-muted-foreground">
                    <Icon className="size-3.5" />
                  </span>
                  <span className="truncate text-[13px] font-semibold">{w.tiles[type]}</span>
                </button>
              ))}
            </div>
            </div>
          </section>
  );
  // right: bills to pay, then transactions, by day
  const right = (
    <div className="flex min-h-0 min-w-0 flex-1">
      {/* Transactions' filter column, sliding open beside the list (as Barista's activity log) */}
      <TransactionFilters
        open={filtering && side === "transactions"}
        filters={filters}
        setFilter={setFilter}
        setFilters={setFilters}
        results={shownTx.length}
        onClose={() => setFiltering(false)}
        w={w}
        lang={lang}
      />
          {/* one scroll for the whole side: the tab row goes up and away, and (on Transactions) the row of
              chips, search and Filter sticks to the top */}
          <section ref={rightRef} className="scrollbar-pill flex min-w-0 flex-1 flex-col lg:min-h-0 lg:overflow-y-auto">
            {/* as the list scrolls, the tab row fades, blurs and drifts as it goes under the toolbar */}
            <motion.div
              style={{ opacity: tabFade, y: tabDrift, filter: tabBlur }}
              className={cn("flex flex-wrap items-center justify-between gap-3 pb-3 lg:px-7 lg:pt-7", side === "bills" && "border-b border-border")}
            >
              <div className="flex items-center gap-2">
              {/* close the wallet's side (or open it again); the drag line closes it at the edge too */}
              <button
                type="button"
                onClick={() => WALLET_SIDE.set(sideOpen ? "closed" : "open")}
                aria-label={sideOpen ? w.hideSide : w.showSide}
                title={sideOpen ? w.hideSide : w.showSide}
                aria-pressed={!sideOpen}
                className="hidden size-8 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground lg:grid"
              >
                <PanelLeft className="size-4.5 rtl:-scale-x-100" />
              </button>
              <div role="tablist" className="flex rounded-md bg-black/[0.06] p-0.5 dark:bg-white/[0.08]">
                {[
                  ["bills", w.bills.title, dueBills.length],
                  ["transactions", w.transactions, 0],
                ].map(([value, label, n]) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={side === value}
                    onClick={() => chooseSide(value)}
                    className={cn(
                      "relative flex cursor-pointer items-center gap-1.5 rounded-[5px] px-3.5 py-1.5 text-sm font-medium outline-none transition-colors",
                      side === value ? "text-background" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {side === value && <motion.span layoutId="wallet-tab" transition={{ type: "spring", stiffness: 245, damping: 36, mass: 1.2 }} className="absolute inset-0 rounded-[5px] bg-foreground" />}
                    <span className="relative">{label}</span>
                    {n > 0 && <span className="relative text-xs tabular-nums opacity-70">{n}</span>}
                  </button>
                ))}
              </div>
              </div>
              {side === "bills" && owed > 0 && (
                <span className="text-sm text-muted-foreground">
                  {w.bills.owed.split("{amount}").map((part, i) => (i === 0 ? <span key={i}>{part}</span> : <span key={i}><RollNumber value={kes(owed, lang)} className="font-medium text-foreground" />{part}</span>))}
                </span>
              )}
            </motion.div>

            {side === "transactions" && (
              <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-border bg-canvas py-3 lg:px-7">
                <div className="scrollbar-none flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
                  {["all", "topup", "pay", "send", "withdraw"].map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setKind(k)}
                      aria-pressed={kind === k}
                      className="h-8 shrink-0 cursor-pointer rounded-full px-3 text-[13px] text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-foreground aria-pressed:font-medium aria-pressed:text-background"
                    >
                      {w.kinds[k]}
                    </button>
                  ))}
                </div>
                {/* with the filter column open, its own search and ✕ take over: these two step aside */}
                {!filtering && (
                <>
                <label className="flex h-9 w-full items-center gap-2 rounded-lg bg-foreground/[0.05] px-3 focus-within:ring-2 focus-within:ring-ring sm:w-56">
                  <Search className="size-4 shrink-0 text-muted-foreground" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Escape" && setQuery("")}
                    placeholder={w.search}
                    aria-label={w.search}
                    className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                  />
                  {query && (
                    <button type="button" onClick={() => setQuery("")} aria-label={w.clearSearch} className="grid size-5 cursor-pointer place-items-center rounded text-muted-foreground hover:text-foreground">
                      <X className="size-3.5" />
                    </button>
                  )}
                </label>
                <button
                  type="button"
                  onClick={() => setFiltering((v) => !v)}
                  aria-pressed={filtering}
                  className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-foreground/[0.05] px-3 text-sm font-medium transition-colors hover:bg-foreground/[0.09] aria-pressed:bg-foreground aria-pressed:text-background"
                >
                  <SlidersHorizontal className="size-4" />
                  {w.filter}
                  {filterCount > 0 && <span className="grid size-5 place-items-center rounded-full bg-background/20 text-[11px] font-semibold tabular-nums">{filterCount}</span>}
                </button>
                </>
                )}
                {/* the statement for what's shown: a CSV for Excel, or a page to save as PDF */}
                <Popover>
                  <PopoverTrigger
                    render={
                      <button type="button" className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-foreground/[0.05] px-3 text-sm font-medium transition-colors hover:bg-foreground/[0.09] data-popup-open:bg-foreground/[0.09]">
                        <Download className="size-4 text-muted-foreground" />
                        {w.statement.button}
                      </button>
                    }
                  />
                  <PopoverContent align="end" sideOffset={6} className="w-64 gap-0.5 p-1.5">
                    <p className="px-2.5 pt-1 pb-1.5 text-xs text-muted-foreground">{w.statement.covers.replace("{n}", shownTx.length)}</p>
                    <button type="button" onClick={() => downloadCsv(shownTx, w.statement, w.categories, lang)} className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-start text-sm transition-colors hover:bg-foreground/[0.06]">
                      <FileSpreadsheet className="size-4 text-emerald-600 dark:text-emerald-400" />
                      {w.statement.csv}
                    </button>
                    <button
                      type="button"
                      onClick={downloadPdf}
                      className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-start text-sm transition-colors hover:bg-foreground/[0.06]"
                    >
                      <FileText className="size-4 text-rose-600 dark:text-rose-400" />
                      {w.statement.pdf}
                    </button>
                    <button type="button" onClick={shareIt} className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-start text-sm transition-colors hover:bg-foreground/[0.06]">
                      <Share2 className="size-4 text-sky-600 dark:text-sky-400" />
                      {w.docs.shareStatement}
                    </button>
                  </PopoverContent>
                </Popover>
              </div>
            )}

            <div className="flex flex-col gap-3 pt-4 lg:px-7 lg:pb-7">
            {side === "bills" ? (
              <Bills bills={wallet.bills ?? []} b={w.bills} w={w} lang={lang} onTopUp={() => openFlow("topup")} />
            ) : (
              <>
              {/* the totals of what's listed, always in sight at the top: spent (or the category's
                  name, with one picked) and money in, rolling as the filters change */}
              {wallet.transactions.length > 0 && (
                <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2 border-b border-border pb-4">
                  <div className="flex flex-wrap gap-x-10 gap-y-3">
                    {kind !== "topup" && (
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs font-medium text-muted-foreground">{cat !== "any" ? w.categories[cat] : w.spent}</span>
                        <span className="text-3xl font-bold tracking-tight">
                          <RollNumber value={`−${kes(outTotal, lang)}`} />
                        </span>
                      </div>
                    )}
                    {(inTotal > 0 || kind === "topup") && (
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs font-medium text-muted-foreground">{w.moneyIn}</span>
                        <span className="text-3xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
                          <RollNumber value={`+${kes(inTotal, lang)}`} />
                        </span>
                      </div>
                    )}
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {w.totals.replace("{n}", shownTx.length)} · {period}
                  </span>
                </div>
              )}
              {groups.length === 0 && wallet.transactions.length > 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
                <p className="font-semibold">{w.noMatch}</p>
                <button
                  type="button"
                  onClick={() => {
                    setFilters(NO_FILTERS);
                  }}
                  className="cursor-pointer text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                >
                  {w.showAll}
                </button>
              </div>
            ) : groups.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border px-6 py-16 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-muted">
                  <ArrowUpRight className="size-5 text-muted-foreground" />
                </span>
                <p className="font-semibold">{w.empty}</p>
                <p className="max-w-sm text-sm text-muted-foreground">{w.emptyBody}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={() => openFlow("topup")} className="h-9 cursor-pointer rounded-full bg-foreground px-4 text-sm font-semibold text-background transition-opacity hover:opacity-90">
                    {w.tiles.topup}
                  </button>
                  <button type="button" onClick={() => loadDemo(w.sample)} className="h-9 cursor-pointer rounded-full border border-border px-4 text-sm font-medium transition-colors hover:bg-foreground/[0.05]">
                    {w.loadSample}
                  </button>
                </div>
              </div>
            ) : (
              groups.map((g) => (
                <div key={g.key} className="flex flex-col">
                  <p className="py-2 text-xs text-muted-foreground">{groupLabel(g)}</p>
                  {g.items.map((tx) => {
                    const Icon = CATEGORY_ICON[tx.category] ?? TX_ICON[tx.type] ?? ArrowUpRight;
                    return (
                      <div key={tx.id} className="flex items-center gap-3 border-b border-border py-3 last:border-0">
                        <span className="w-[4.75rem] shrink-0 whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                          {new Date(tx.at).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", TINT[tx.category] ?? TINT[tx.type] ?? "bg-foreground/[0.08]")}>
                          <Icon className="size-4" />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate font-medium">{tx.title}</span>
                          <span className="truncate text-xs text-muted-foreground">{tx.sub}</span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end">
                          <span className={cn("font-semibold tabular-nums", tx.amount > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-foreground")}>
                            {tx.amount > 0 ? "+" : "−"}
                            {kes(tx.amount, lang)}
                          </span>
                          {tx.demo && <span className="text-[10px] text-muted-foreground uppercase">{w.demo}</span>}
                        </span>
                        {/* its receipt: download or share */}
                        <DocMenu doc={() => txDoc(tx, w, lang)} w={w} lang={lang} label={w.docs.receiptMenu} />
                      </div>
                    );
                  })}
                </div>
              ))
            )}
            </>
            )}
            </div>
          </section>
    </div>
  );

  return (
    <div className="scrollbar-pill absolute inset-0 flex flex-col overflow-y-auto lg:overflow-hidden">
      {/* the wallet's side, a fixed column, and the right beside it (or the right alone, when closed) */}
      <div className={cn("flex min-h-0 flex-1 flex-col gap-8 p-6 lg:grid lg:gap-0 lg:p-0", sideOpen ? "lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]" : "lg:grid-cols-1")}>
        {sideOpen && <div className="scrollbar-pill lg:min-h-0 lg:overflow-y-auto lg:border-e lg:border-border">{left}</div>}
        <div className="flex min-h-0 min-w-0 flex-col lg:overflow-hidden">{right}</div>
      </div>

      {flow && (
        <MoneyFlow
          key={flow}
          type={flow}
          w={w.flow}
          words={w}
          lang={lang}
          balance={wallet.balance}
          family={family}
          doctors={doctors}
          hospitals={hospitals}
          onDone={() => openFlow(null)}
          onBack={() => openFlow(null)}
        />
      )}
    </div>
  );
}
