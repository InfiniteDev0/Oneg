"use client";

/* ══ Tower ══════════════════════════════════════════════════
   A list stacked like bricks, under gravity — the Tower the user pasted (Tower.tsx + Tower.css),
   ported to JavaScript for Oneg. Check one off and it is pulled out; take one out by hand and
   the rest come down after it. Pick anything up off the floor and put it back, or throw it.

   The cards are rigid bodies (rigid.js): a card that is mostly hanging off the one under it
   TIPS about the edge and goes over onto its side. Nothing here decides that; the solver does.

   Oneg's changes: the labels and colours come in as props (`items`: [{ key, label, colour }])
   rather than a fixed todo list; the room is the nearest [data-tower-stage] around it (the
   original measured its bench's grey card) — the floor and walls are measured off that stage,
   so a card can be thrown anywhere in it; and the check's label is a prop for translation.

   The block keeps its own fixed box. Anywhere without a stage around it the world falls back
   to the box itself. */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { box, massOf, remove, step, steer, world } from "./rigid";
import "./tower.css";

/* Read once: a preference, not a live input */
const stillness = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/* ── the brick ── large enough to read as an object that can fall over */
const CW = 206;
const CH = 46;
const HW = CW / 2;
const HH = CH / 2;
const MAX = 8;

/* ── the block's own box ── the height follows the count, so a tall tower fits its own world */
const W = 300;
const BASE_H = 320;
const boxH = (n) => Math.max(BASE_H, n * CH + 40);

/* air between the stage's edge and the walls */
const INSET = 10;

/* gravity, px/s² */
const grav = (v) => 900 + (clamp(v, 0, 100) / 100) * 3300;

/* no bounce: these are blocks, and a landing is the end of the motion */
const RESTITUTION = 0;

/* Slip is friction, turned over: 0 grips, 100 skates; it also sets how crooked the tower starts */
const frictionOf = (sl) => 0.85 - sl * 0.65;

/* the fixed step: 240Hz whatever the display does, so a stack can stand still */
const DT = 1 / 240;
const MAXSTEPS = 16;

/* at rest when every card is this slow for this many steps */
const REST_V = 6;
const REST_W = 0.04;
const REST_N = 60;

const GRAB = 4;
const VMAX = 1800;

/* how hard pulling one out scrapes the ones above it */
const SCRAPE = 150;

/* written down, not rolled: every copy draws the same tower standing still */
const LEAN = [-0.42, 0.68, -0.15, 0.51, -0.86, 0.24, 0.73, -0.57];

/* wall ids sit well clear of the cards' */
const FLOOR = 100, LEFT = 101, RIGHT = 102, ROOF = 103;

const STAGE = "[data-tower-stage]";

const tower = (n, sl, fr, lift = 0) =>
  Array.from({ length: n }, (_, i) =>
    /* items[0] reads first, so it is the card on TOP */
    box(i, LEAN[i % LEAN.length] * sl * 16, HH + (n - 1 - i) * CH + lift, HW, HH, fr)
  );

export function Tower({ items, gravity = 50, slip = 45, count = 6, doneLabel = "Done: {name}" }) {
  const n = clamp(Math.round(Math.min(count, items.length)), 1, MAX);
  const sl = clamp(slip, 0, 100) / 100;
  const fr = frictionOf(sl);
  const [still] = useState(stillness);

  const W0 = useRef(world(grav(gravity), RESTITUTION));
  const [poses, setPoses] = useState([]);
  const [going, setGoing] = useState(null);
  const [hand, setHand] = useState(null);

  const wrap = useRef(null);
  const H = boxH(n);
  const room = useRef({ l: -W / 2, r: W / 2, top: H, floor: 0 });
  const raf = useRef(0);
  const running = useRef(false);
  const calm = useRef(0);
  const grip = useRef(null);

  const draw = useCallback(() => {
    setPoses(W0.current.bodies.filter((b) => b.id < FLOOR).map((b) => ({ id: b.id, x: b.x, y: b.y, a: b.a })));
  }, []);

  /* ── the room ── the stage's edges in the block's own pixels, y measured UP from the box's
     bottom; never smaller than the box itself */
  const measure = useCallback(() => {
    const el = wrap.current;
    if (!el) return;
    const me = el.getBoundingClientRect();
    const k = me.width / el.offsetWidth || 1;
    const stage = el.closest(STAGE);
    const s = stage ? stage.getBoundingClientRect() : me;
    const inset = stage ? INSET : 0;
    room.current = {
      l: Math.min(-W / 2, (s.left - me.left) / k - W / 2 + inset),
      r: Math.max(W / 2, (s.right - me.left) / k - W / 2 - inset),
      top: Math.max(H, (me.bottom - s.top) / k - inset),
      floor: Math.min(0, (me.bottom - s.bottom) / k),
    };
  }, [H]);

  /* ── the floor, the walls and the ceiling ── moved in place, never replaced: the solver's
     memory of each contact is what lets a stack stand still. Returns whether anything moved. */
  const walls = useCallback(() => {
    const { l, r, top, floor } = room.current;
    const wide = r - l + 400;
    const tall = top - floor + 400;
    const mid = (l + r) / 2;
    const T = W0.current;
    const want = [
      [FLOOR, mid, floor - 100, wide / 2, 100],
      [LEFT, l - 100, floor + tall / 2 - 200, 100, tall / 2],
      [RIGHT, r + 100, floor + tall / 2 - 200, 100, tall / 2],
      [ROOF, mid, top + 100, wide / 2, 100],
    ];
    let moved = false;
    for (const [id, x, y, hw, hh] of want) {
      const b = T.bodies.find((c) => c.id === id);
      if (!b) {
        T.bodies.push(box(id, x, y, hw, hh, fr, 0));
        moved = true;
      } else if (Math.abs(b.x - x) + Math.abs(b.y - y) + Math.abs(b.hw - hw) + Math.abs(b.hh - hh) > 0.5) {
        Object.assign(b, { x, y, hw, hh, friction: fr });
        moved = true;
      }
    }
    if (!moved) return false;
    /* a card left outside a room that just shrank is put back inside it */
    for (const b of T.bodies) {
      if (b.id >= FLOOR) continue;
      b.x = clamp(b.x, l + HW, r - HW);
      b.y = clamp(b.y, floor + HH, top - HH);
    }
    return true;
  }, [fr]);

  const run = useCallback(() => {
    if (running.current) return;
    running.current = true;
    calm.current = 0;
    let prev = 0;
    let acc = 0;

    const tick = (t) => {
      /* the LIVE world, every frame */
      const T = W0.current;
      acc += prev ? Math.min((t - prev) / 1000, MAXSTEPS * DT) : DT;
      prev = t;
      const g = grip.current;
      /* a pointer that has stopped sends no events, so its last speed decays */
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
            const px = g.tx - (c * g.lx - s * g.ly);
            const py = g.ty - (s * g.lx + c * g.ly);
            steer(T, b, px, py, DT, { tvx: g.vx, tvy: g.vy });
          }
        }
        step(T, DT);
        acc -= DT;
        steps++;
      }

      let moving = !!(g && g.live);
      for (const b of T.bodies) {
        if (b.id >= FLOOR) continue;
        /* a last net: a card that goes non-finite is put back in the room */
        if (!Number.isFinite(b.x + b.y + b.a + b.vx + b.vy + b.w)) {
          const { l, r, top } = room.current;
          Object.assign(b, { x: clamp(0, l + HW, r - HW), y: top - HH, a: 0, vx: 0, vy: 0, w: 0 });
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
      for (const b of T.bodies) {
        b.vx = 0;
        b.vy = 0;
        b.w = 0;
      }
      running.current = false;
      raf.current = 0;
    };
    raf.current = requestAnimationFrame(tick);
  }, [draw]);

  /* reduced motion: the same world, settled at once */
  const settle = useCallback(() => {
    const T = W0.current;
    for (let i = 0; i < 2400; i++) step(T, DT);
    for (const b of T.bodies) {
      b.vx = 0;
      b.vy = 0;
      b.w = 0;
    }
    draw();
  }, [draw]);

  const go = useCallback(() => (still ? settle() : run()), [still, settle, run]);

  /* ── build, and rebuild when Count or Slip change what the tower IS ── */
  useLayoutEffect(() => {
    cancelAnimationFrame(raf.current);
    running.current = false;
    measure();
    const T = world(grav(gravity), RESTITUTION);
    T.bodies = tower(n, sl, fr);
    W0.current = T;
    walls();
    grip.current = null;
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, sl]);

  useEffect(() => {
    W0.current.gravity = grav(gravity);
  }, [gravity]);

  /* the stage changes size with the window; the room follows */
  useEffect(() => {
    const el = wrap.current;
    const stage = el?.closest(STAGE);
    if (!el) return;
    const ro = new ResizeObserver(() => {
      measure();
      if (walls()) go();
    });
    ro.observe(el);
    if (stage) ro.observe(stage);
    return () => ro.disconnect();
  }, [measure, walls, go]);

  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      running.current = false;
    },
    []
  );

  /* ── the list fills itself back up ── the new tower arrives from above and lands */
  useEffect(() => {
    if (poses.length > 0 || going || hand !== null) return;
    const wait = window.setTimeout(() => {
      measure();
      const T = W0.current;
      const lift = Math.max(0, Math.min(140, room.current.top - room.current.floor - n * CH - 4));
      T.bodies = [...tower(n, sl, fr, room.current.floor + lift), ...T.bodies.filter((b) => b.id >= FLOOR)];
      T.arbiters.clear();
      draw();
      go();
    }, 700);
    return () => clearTimeout(wait);
  }, [poses, going, hand, n, sl, fr, measure, draw, go]);

  /* everything resting above the one that left gets a shove as it goes */
  const scrape = (gone) => {
    for (const c of W0.current.bodies) {
      if (c.id >= FLOOR || c.id === gone.id || c.y <= gone.y) continue;
      const far = Math.max(1, (c.y - gone.y) / CH);
      c.vx += (Math.random() * 2 - 1) * (0.3 + sl) * SCRAPE / far;
    }
  };

  const strike = (id) => {
    if (going || hand !== null) return;
    const T = W0.current;
    const b = T.bodies.find((c) => c.id === id);
    if (!b) return;
    setGoing({ id: b.id, x: b.x, y: b.y, a: b.a });
    scrape(b);
    remove(T, id);
    draw();
    go();
    window.setTimeout(() => setGoing((cur) => (cur?.id === id ? null : cur)), still ? 0 : 320);
  };

  /* ── the hand ── screen to world: the pointer's offset inside the box, divided by the drawn
     scale, y turned upright */
  const local = (x, y) => {
    const el = wrap.current;
    const r = el.getBoundingClientRect();
    const k = r.width / el.offsetWidth || 1;
    return { x: (x - r.left) / k - W / 2, y: (r.bottom - y) / k, k };
  };

  /* WHICH card a press is for is asked of the WORLD: the solver's boxes, each grown by a few
     screen pixels of reach, nearest edge wins and the one drawn on top breaks a tie */
  const REACH = 12;
  const pick = (px, py, k) => {
    let best = null;
    let near = REACH / k;
    for (const b of W0.current.bodies) {
      if (b.id >= FLOOR) continue;
      const dx = px - b.x, dy = py - b.y;
      const c = Math.cos(-b.a), s = Math.sin(-b.a);
      const ox = Math.max(0, Math.abs(c * dx - s * dy) - HW);
      const oy = Math.max(0, Math.abs(s * dx + c * dy) - HH);
      const d = Math.hypot(ox, oy);
      if (d < near || (d === near && best && b.id > best.id)) {
        near = d;
        best = b;
      }
    }
    return best;
  };

  /* the latest of everything the listeners need, so the ones attached once never read a stale render */
  const live = useRef({ going, hand });
  /* the pair actually attached, so taking them off never misses */
  const bound = useRef(null);

  const move = (e) => {
    const g = grip.current;
    if (!g) return;
    const p = local(e.clientX, e.clientY);
    const { l, r, top, floor } = room.current;
    const nx = clamp(p.x, l, r), ny = clamp(p.y, floor, top);
    const dt = Math.max(4, e.timeStamp - g.t) / 1000;
    /* smoothed, because pointer events arrive unevenly */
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
        /* in the hand it is HEAVY, not immovable: cards it meets are shoved, not launched */
        const m = massOf(HW, HH);
        b.invM = m.invM * 0.25;
        b.invI = m.invI * 0.25;
        /* it slides on walls and grips the cards stacked on it */
        W0.current.held = g.id;
        /* the SHORT way back to level: wrapped to within half a turn */
        b.a = b.a - Math.round(b.a / (2 * Math.PI)) * 2 * Math.PI;
        scrape(b);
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
      /* its weight comes back and it keeps the speed the hand gave it — a flick is a throw */
      Object.assign(b, massOf(HW, HH));
      b.vx = clamp(b.vx, -VMAX, VMAX);
      b.vy = clamp(b.vy, -VMAX, VMAX);
    }
    go();
  };

  const take = (e) => {
    if (e.button !== 0 || live.current.going || live.current.hand !== null || grip.current) return;
    /* a checkbox is a checkbox, and the stage's own buttons are not the tower's to take */
    if (e.target.closest?.("button, a, input")) return;
    if (!wrap.current) return;
    measure();
    const p = local(e.clientX, e.clientY);
    const b = pick(p.x, p.y, p.k);
    if (!b) return;
    e.preventDefault();
    const dx = p.x - b.x, dy = p.y - b.y;
    const c = Math.cos(-b.a), s = Math.sin(-b.a);
    grip.current = { id: b.id, lx: c * dx - s * dy, ly: s * dx + c * dy, ox: e.clientX, oy: e.clientY, tx: p.x, ty: p.y, vx: 0, vy: 0, t: e.timeStamp, live: false };
    /* the window hears the rest of the gesture, so it cannot be lost */
    bound.current = { move, drop };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", drop);
  };

  const hands = useRef({ take, drop });
  useLayoutEffect(() => {
    live.current = { going, hand };
    hands.current = { take, drop };
  });
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const host = el.closest(STAGE) ?? el;
    const down = (e) => hands.current.take(e);
    host.addEventListener("pointerdown", down);
    return () => {
      host.removeEventListener("pointerdown", down);
      hands.current.drop();
    };
  }, []);

  const row = (p, out) => {
    const item = items[p.id % items.length];
    return (
      <li
        key={out ? `out-${p.id}` : p.id}
        className="twr-row"
        data-out={out || undefined}
        data-hand={hand === p.id || undefined}
        style={{
          width: CW,
          height: CH,
          marginLeft: -HW,
          /* centre-based and upright: the solver's y is up and its angle counter-clockwise */
          transform: `translate(${p.x.toFixed(2)}px, ${(-(p.y - HH)).toFixed(2)}px) rotate(${(-p.a).toFixed(4)}rad)`,
        }}
      >
        <div className="twr-card" style={{ "--twr-fill": item.colour }}>
          <button type="button" className="twr-check" aria-label={doneLabel.replace("{name}", item.label)} onClick={() => strike(p.id)}>
            <Check size={14} strokeWidth={2.5} />
          </button>
          <span className="twr-text">{item.label}</span>
        </div>
      </li>
    );
  };

  return (
    <div className="twr" ref={wrap} style={{ width: W, height: H }}>
      <ul className="twr-pile">
        {/* by id, always, so React never reorders a node and a card in your hand keeps its identity */}
        {[...poses].sort((a, b) => a.id - b.id).map((p) => row(p, false))}
        {going ? row(going, true) : null}
      </ul>
    </div>
  );
}
