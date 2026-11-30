"use client";

/* ══ Topic canvas ════════════════════════════════════════════
   The Oneg Library's welcome page as a canvas: every topic is a brick (the pasted Tower's
   bricks and physics, rigid.js + tower.css), and they start STACKED in piles on both sides
   of the page, until you break them apart — pick one up, pull one from the bottom, throw it.
   The whole page is the room: its edges are the walls, its bottom the floor, its top the
   ceiling, and every card is in one world, so a card thrown across lands on the other pile.

   A card's tick is the topic being picked (the same picks as the Choose your topics sheet):
   ticking it here picks it there, and picking it there ticks it here. Cards never leave.

   Piles: beside the welcome in the middle (the [data-tower-clear] next to it, with some air),
   two or three columns a side (all the topics on a big screen, every other one below WIDE); the bricks are as wide as the room there allows (196px down
   to 120px) and as tall as the piles allow under the ceiling, so the canvas shows on a laptop
   as well as a wide screen. Only where even small bricks can't fit does it stay empty rather
   than pile cards over the welcome. */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { box, keepInside, massOf, step, steer, stopAll, world } from "./rigid";
import "./tower.css";

const stillness = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/* the brick, at most a little smaller than the Tower's, at least small enough for a laptop */
const CW_MAX = 196;
const CW_MIN = 120;
const CH_MAX = 40;
const CH_MIN = 28;
const GAP = 8;
const EDGE = 12;
/* air between the welcome and the nearest pile */
const AIR = 40;
/* below this width (a laptop) half the topics are piled — every other one, so each section
   still shows — because 46 bricks fill a laptop screen; a big screen gets them all */
const WIDE = 1600;

const GRAVITY = 900 + 0.5 * 3300;
const FRICTION = 0.85 - 0.45 * 0.65;
const DT = 1 / 240;
const MAXSTEPS = 16;
const REST_V = 6;
const REST_W = 0.04;
const REST_N = 60;
const GRAB = 4;
const VMAX = 1800;
const REACH = 12;
const LEAN = [-0.42, 0.68, -0.15, 0.51, -0.86, 0.24, 0.73, -0.57];

const FLOOR = 1000, LEFT = 1001, RIGHT = 1002, ROOF = 1003;

/* the piles' shape for a room w×h with `clear` px kept free in the middle: the most columns a
   side (3, else 2) whose bricks are still at least CW_MIN wide, the bricks as wide as that
   leaves (up to CW_MAX), and as tall as fits the rows under the ceiling. null: nothing fits. */
function layoutFor(n, w, h, clear) {
  const side = (w - clear) / 2 - EDGE;
  /* few bricks: two columns a side, so the piles stand up as towers rather than lie low */
  for (const cols of n <= 24 ? [2, 3] : [3, 2]) {
    const cw = Math.min(CW_MAX, Math.floor((side - (cols - 1) * GAP) / cols));
    if (cw < CW_MIN) continue;
    /* three columns only when they don't make the bricks much smaller than two would */
    if (cols === 3 && cw < 170) continue;
    const rows = Math.ceil(n / (cols * 2));
    const ch = Math.min(CH_MAX, Math.floor((h - 24) / rows));
    if (ch < CH_MIN) continue;
    return { cols, cw, ch };
  }
  return null;
}

/* ── the deal ─────────────────────────────────────────────
   Which brick goes where. In the topics' own order the colours run in a cycle, and dealt round
   the columns each pile got the same two colours turn about. So the topics are shuffled — by a
   fixed seed, so it is the same piles every visit — and then laid so that no brick is the
   colour of the one under it or the one beside it, wherever another can take its place. */
function shuffled(list, seed = 7) {
  const out = [...list];
  let t = seed;
  const rand = () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
function deal(shown, colourOf, total) {
  const pool = shuffled(shown);
  const out = [];
  for (let i = 0; pool.length; i++) {
    const below = i >= total ? colourOf(out[i - total]) : null;
    const beside = i % total !== 0 ? colourOf(out[i - 1]) : null;
    let k = pool.findIndex((x) => colourOf(x) !== below && colourOf(x) !== beside);
    if (k < 0) k = pool.findIndex((x) => colourOf(x) !== below);
    if (k < 0) k = 0;
    out.push(pool.splice(k, 1)[0]);
  }
  return out;
}

/* the piles: column c of 2·cols (the left side's from the edge in, then the right side's),
   card i in column i % (2·cols), stacked up from the floor */
function piles(n, w, { cols, cw, ch }) {
  const hw = cw / 2, hh = ch / 2;
  const total = cols * 2;
  const xs = [];
  for (let c = 0; c < cols; c++) xs.push(EDGE + hw + c * (cw + GAP));
  for (let c = 0; c < cols; c++) xs.push(w - EDGE - hw - c * (cw + GAP));
  return Array.from({ length: n }, (_, i) => {
    const col = i % total;
    const row = Math.floor(i / total);
    return box(i, xs[col] + LEAN[(i + col) % LEAN.length] * 4, hh + row * ch, hw, hh, FRICTION);
  });
}

export function TopicCanvas({ items, picked, onToggle, label = "{name}" }) {
  const [still] = useState(stillness);
  const W0 = useRef(world(GRAVITY, 0));
  const [poses, setPoses] = useState([]);
  const [hand, setHand] = useState(null);
  const wrap = useRef(null);
  const size = useRef({ w: 0, h: 0 });
  /* which item each brick is (brick id → index in items) */
  const order = useRef([]);
  /* the bricks' size now (it follows the room) */
  const dims = useRef({ cw: CW_MAX, ch: CH_MAX });
  const raf = useRef(0);
  const running = useRef(false);
  const calm = useRef(0);
  const grip = useRef(null);
  const bound = useRef(null);

  const draw = useCallback(() => {
    setPoses(W0.current.bodies.filter((b) => b.id < FLOOR).map((b) => ({ id: b.id, item: order.current[b.id], x: b.x, y: b.y, a: b.a, hw: b.hw, hh: b.hh })));
  }, []);

  /* the floor, walls and ceiling, moved in place (the contacts' memory is what holds a stack up) */
  const walls = useCallback(() => {
    const { w, h } = size.current;
    const T = W0.current;
    const want = [
      [FLOOR, w / 2, -100, w / 2 + 200, 100],
      [LEFT, -100, h / 2, 100, h / 2 + 200],
      [RIGHT, w + 100, h / 2, 100, h / 2 + 200],
      [ROOF, w / 2, h + 100, w / 2 + 200, 100],
    ];
    let moved = false;
    for (const [id, x, y, hw, hh] of want) {
      const b = T.bodies.find((c) => c.id === id);
      if (!b) {
        T.bodies.push(box(id, x, y, hw, hh, FRICTION, 0));
        moved = true;
      } else if (Math.abs(b.x - x) + Math.abs(b.y - y) + Math.abs(b.hw - hw) + Math.abs(b.hh - hh) > 0.5) {
        Object.assign(b, { x, y, hw, hh });
        moved = true;
      }
    }
    const hw = dims.current.cw / 2, hh = dims.current.ch / 2;
    if (moved) keepInside(T, FLOOR, hw, Math.max(hw, w - hw), hh, Math.max(hh, h - hh));
    return moved;
  }, []);

  const run = useCallback(() => {
    if (running.current) return;
    running.current = true;
    calm.current = 0;
    let prev = 0;
    let acc = 0;
    const tick = (t) => {
      const T = W0.current;
      acc += prev ? Math.min((t - prev) / 1000, MAXSTEPS * DT) : DT;
      prev = t;
      const g = grip.current;
      if (g && t - g.t > 34) {
        g.vx *= 0.4;
        g.vy *= 0.4;
      }
      let steps = 0;
      while (acc >= DT && steps < MAXSTEPS) {
        if (g && g.live) {
          const b = T.bodies.find((c) => c.id === g.id);
          if (b) {
            const c = Math.cos(b.a), s = Math.sin(b.a);
            steer(T, b, g.tx - (c * g.lx - s * g.ly), g.ty - (s * g.lx + c * g.ly), DT, { tvx: g.vx, tvy: g.vy });
          }
        }
        step(T, DT);
        acc -= DT;
        steps++;
      }
      let moving = !!(g && g.live);
      for (const b of T.bodies) {
        if (b.id >= FLOOR) continue;
        if (!Number.isFinite(b.x + b.y + b.a + b.vx + b.vy + b.w)) {
          const { w, h } = size.current;
          Object.assign(b, { x: w / 2, y: h - b.hh, a: 0, vx: 0, vy: 0, w: 0 });
          for (const [k, arb] of T.arbiters) if (arb.a === b || arb.b === b) T.arbiters.delete(k);
        }
        if (Math.hypot(b.vx, b.vy) > REST_V || Math.abs(b.w) > REST_W) moving = true;
      }
      calm.current = moving ? 0 : calm.current + steps;
      draw();
      if (calm.current < REST_N) {
        raf.current = requestAnimationFrame(tick);
        return;
      }
      stopAll(T);
      running.current = false;
      raf.current = 0;
    };
    raf.current = requestAnimationFrame(tick);
  }, [draw]);

  const settle = useCallback(() => {
    const T = W0.current;
    for (let i = 0; i < 2400; i++) step(T, DT);
    stopAll(T);
    draw();
  }, [draw]);
  const go = useCallback(() => (still ? settle() : run()), [still, settle, run]);

  /* stand the piles up for the page's size; again only when their shape has to change (a
     window resized a little just moves the walls and keeps the cards where you threw them) */
  const count = items.length;
  /* a brick's colour, by its index in items (read by the deal) */
  const colours = items.map((x) => x.colour).join(" ");
  const colourOf = useCallback((i) => colours.split(" ")[i], [colours]);
  const shape = useRef("");
  const build = useCallback(() => {
    const el = wrap.current;
    if (!el) return;
    const w = el.clientWidth, h = el.clientHeight;
    size.current = { w, h };
    const clear = (el.parentElement?.querySelector("[data-tower-clear]")?.offsetWidth ?? 420) + AIR * 2;
    const shown = Array.from({ length: count }, (_, i) => i).filter((i) => w >= WIDE || i % 2 === 0);
    const fit = layoutFor(shown.length, w, h, clear);
    if (!fit) {
      if (shape.current !== "none") {
        cancelAnimationFrame(raf.current);
        running.current = false;
        W0.current = world(GRAVITY, 0);
        shape.current = "none";
        draw();
      }
      return;
    }
    const key = `${shown.length}:${fit.cols}:${fit.cw}:${fit.ch}`;
    if (key !== shape.current) {
      cancelAnimationFrame(raf.current);
      running.current = false;
      dims.current = { cw: fit.cw, ch: fit.ch };
      const T = world(GRAVITY, 0);
      order.current = deal(shown, colourOf, fit.cols * 2);
      T.bodies = piles(shown.length, w, fit);
      W0.current = T;
      shape.current = key;
      walls();
      draw();
      go();
      return;
    }
    if (walls()) go();
  }, [count, colourOf, walls, draw, go]);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    build();
    const ro = new ResizeObserver(() => build());
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf.current);
      running.current = false;
    };
  }, [build]);

  /* ── the hand ── page pixels to the world's (y up from the floor) */
  const local = (x, y) => {
    const r = wrap.current.getBoundingClientRect();
    return { x: x - r.left, y: r.bottom - y };
  };
  const pick = (px, py) => {
    let best = null;
    let near = REACH;
    for (const b of W0.current.bodies) {
      if (b.id >= FLOOR) continue;
      const dx = px - b.x, dy = py - b.y;
      const c = Math.cos(-b.a), s = Math.sin(-b.a);
      const d = Math.hypot(Math.max(0, Math.abs(c * dx - s * dy) - b.hw), Math.max(0, Math.abs(s * dx + c * dy) - b.hh));
      if (d < near || (d === near && best && b.id > best.id)) {
        near = d;
        best = b;
      }
    }
    return best;
  };

  const move = (e) => {
    const g = grip.current;
    if (!g) return;
    const p = local(e.clientX, e.clientY);
    const { w, h } = size.current;
    const nx = clamp(p.x, 0, w), ny = clamp(p.y, 0, h);
    const dt = Math.max(4, e.timeStamp - g.t) / 1000;
    g.vx = g.vx * 0.5 + ((nx - g.tx) / dt) * 0.5;
    g.vy = g.vy * 0.5 + ((ny - g.ty) / dt) * 0.5;
    g.t = e.timeStamp;
    g.tx = nx;
    g.ty = ny;
    if (!g.live) {
      if (Math.hypot(e.clientX - g.ox, e.clientY - g.oy) < GRAB) return;
      g.live = true;
      setHand(g.id);
      const b = W0.current.bodies.find((c) => c.id === g.id);
      if (b) {
        /* heavy in the hand, not immovable; it slides on walls and grips what rides on it */
        const m = massOf(b.hw, b.hh);
        b.invM = m.invM * 0.25;
        b.invI = m.invI * 0.25;
        W0.current.held = g.id;
        b.a = b.a - Math.round(b.a / (2 * Math.PI)) * 2 * Math.PI;
      }
      run();
    }
  };

  const drop = () => {
    const on = bound.current;
    bound.current = null;
    if (on) {
      window.removeEventListener("pointermove", on.move);
      window.removeEventListener("pointerup", on.drop);
      window.removeEventListener("pointercancel", on.drop);
    }
    const g = grip.current;
    grip.current = null;
    if (!g || !g.live) return;
    setHand(null);
    W0.current.held = null;
    const b = W0.current.bodies.find((c) => c.id === g.id);
    if (b) {
      /* its weight comes back and it keeps the hand's speed — a flick is a throw */
      Object.assign(b, massOf(b.hw, b.hh));
      b.vx = clamp(b.vx, -VMAX, VMAX);
      b.vy = clamp(b.vy, -VMAX, VMAX);
    }
    go();
  };

  const take = (e) => {
    if (e.button !== 0 || grip.current) return;
    if (e.target.closest?.("button")) return;
    if (!wrap.current) return;
    const p = local(e.clientX, e.clientY);
    const b = pick(p.x, p.y);
    if (!b) return;
    e.preventDefault();
    const dx = p.x - b.x, dy = p.y - b.y;
    const c = Math.cos(-b.a), s = Math.sin(-b.a);
    grip.current = { id: b.id, lx: c * dx - s * dy, ly: s * dx + c * dy, ox: e.clientX, oy: e.clientY, tx: p.x, ty: p.y, vx: 0, vy: 0, t: e.timeStamp, live: false };
    bound.current = { move, drop };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", drop);
  };

  const hands = useRef({ take, drop });
  useLayoutEffect(() => {
    hands.current = { take, drop };
  });
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const down = (e) => hands.current.take(e);
    el.addEventListener("pointerdown", down);
    return () => {
      el.removeEventListener("pointerdown", down);
      hands.current.drop();
    };
  }, []);

  return (
    // the canvas covers the page and lets clicks through; only the bricks are solid
    <div ref={wrap} aria-hidden={poses.length === 0 || undefined} className="pointer-events-none absolute inset-0 overflow-hidden select-none">
      <ul className="twr-pile">
        {[...poses]
          .sort((a, b) => a.id - b.id)
          .map((p) => {
            const item = items[p.item];
            if (!item) return null;
            const on = picked.has(item.key);
            const small = p.hw * 2 < 170;
            return (
              <li
                key={p.id}
                className="twr-row"
                data-on={on || undefined}
                data-hand={hand === p.id || undefined}
                style={{
                  width: p.hw * 2,
                  height: p.hh * 2,
                  left: 0,
                  marginLeft: 0,
                  transform: `translate(${(p.x - p.hw).toFixed(2)}px, ${(-(p.y - p.hh)).toFixed(2)}px) rotate(${(-p.a).toFixed(4)}rad)`,
                }}
              >
                <div className={cn("twr-card", small ? "gap-2! rounded-lg! px-2.5!" : "gap-2.5! px-3!")} style={{ "--twr-fill": item.colour }}>
                  <button type="button" role="checkbox" aria-checked={on} className="twr-check" aria-label={label.replace("{name}", item.label)} onClick={() => onToggle(item.key)}>
                    <Check size={13} strokeWidth={3} />
                  </button>
                  <span className={cn("twr-text", small ? "text-[12.5px]!" : "text-[14px]!")}>{item.label}</span>
                </div>
              </li>
            );
          })}
      </ul>
    </div>
  );
}
