// A small 2D rigid-body solver for rectangles, after Erin Catto's Box2D-Lite: separating-axis
// collision with clipped contact points, then sequential impulses with friction and warm
// starting. It is the smallest thing that gets the one behaviour the tower needs and a column
// of numbers cannot fake — a card that is more than half off what it is standing on TURNS about
// the edge and goes over.
//
// Ported to JavaScript from the Tower component the user pasted (its lab/rigid.ts, inlined
// there); the maths is unchanged, the types are gone.
//
// Units are the component's own pixels, y UP, angles in radians counter-clockwise. A body with
// invM 0 does not answer forces: the floor and walls are that, and so is a card in your hand,
// which is moved by setting its velocity and pushes everything else out of the way.

export function box(id, x, y, hw, hh, friction, mass = 1) {
  const still = mass === 0;
  return {
    id, x, y, a: 0, vx: 0, vy: 0, w: 0, hw, hh, friction,
    invM: still ? 0 : 1 / mass,
    invI: still ? 0 : 12 / (mass * (4 * hw * hw + 4 * hh * hh)),
  };
}

/* the mass a held card had, so letting go can give it back */
export const massOf = (hw, hh) => ({ invM: 1, invI: 12 / (4 * hw * hw + 4 * hh * hh) });

/* ── collision ──────────────────────────────────────────── */

const E1 = 1, E2 = 2, E3 = 3, E4 = 4;
const keyOf = (k) => k[0] | (k[1] << 4) | (k[2] << 8) | (k[3] << 12);

function incident(hx, hy, px, py, c, s, nx0, ny0) {
  /* the normal in the incident box's own frame, reversed */
  const nx = -(c * nx0 + s * ny0);
  const ny = -(-s * nx0 + c * ny0);
  let a, b;
  if (Math.abs(nx) > Math.abs(ny)) {
    if (nx > 0) {
      a = { x: hx, y: -hy, k: [0, 0, E3, E4] };
      b = { x: hx, y: hy, k: [0, 0, E4, E1] };
    } else {
      a = { x: -hx, y: hy, k: [0, 0, E1, E2] };
      b = { x: -hx, y: -hy, k: [0, 0, E2, E3] };
    }
  } else if (ny > 0) {
    a = { x: hx, y: hy, k: [0, 0, E4, E1] };
    b = { x: -hx, y: hy, k: [0, 0, E1, E2] };
  } else {
    a = { x: -hx, y: -hy, k: [0, 0, E2, E3] };
    b = { x: hx, y: -hy, k: [0, 0, E3, E4] };
  }
  for (const v of [a, b]) {
    const x = v.x, y = v.y;
    v.x = px + c * x - s * y;
    v.y = py + s * x + c * y;
  }
  return [a, b];
}

function clip(vin, nx, ny, offset, edge) {
  const out = [];
  const d0 = nx * vin[0].x + ny * vin[0].y - offset;
  const d1 = nx * vin[1].x + ny * vin[1].y - offset;
  if (d0 <= 0) out.push(vin[0]);
  if (d1 <= 0) out.push(vin[1]);
  if (d0 * d1 < 0) {
    const t = d0 / (d0 - d1);
    const v = {
      x: vin[0].x + t * (vin[1].x - vin[0].x),
      y: vin[0].y + t * (vin[1].y - vin[0].y),
      k: d0 > 0 ? [...vin[0].k] : [...vin[1].k],
    };
    if (d0 > 0) {
      v.k[0] = edge;
      v.k[2] = 0;
    } else {
      v.k[1] = edge;
      v.k[3] = 0;
    }
    out.push(v);
  }
  return out;
}

function collide(A, B) {
  const cA = Math.cos(A.a), sA = Math.sin(A.a);
  const cB = Math.cos(B.a), sB = Math.sin(B.a);
  const dpx = B.x - A.x, dpy = B.y - A.y;
  const dAx = cA * dpx + sA * dpy, dAy = -sA * dpx + cA * dpy;
  const dBx = cB * dpx + sB * dpy, dBy = -sB * dpx + cB * dpy;
  const a11 = Math.abs(cA * cB + sA * sB), a12 = Math.abs(-cA * sB + sA * cB);
  const a21 = Math.abs(-sA * cB + cA * sB), a22 = Math.abs(sA * sB + cA * cB);

  const fAx = Math.abs(dAx) - A.hw - (a11 * B.hw + a12 * B.hh);
  const fAy = Math.abs(dAy) - A.hh - (a21 * B.hw + a22 * B.hh);
  if (fAx > 0 || fAy > 0) return [];
  const fBx = Math.abs(dBx) - (a11 * A.hw + a21 * A.hh) - B.hw;
  const fBy = Math.abs(dBy) - (a12 * A.hw + a22 * A.hh) - B.hh;
  if (fBx > 0 || fBy > 0) return [];

  const REL = 0.95, ABS = 0.01;
  let axis = 0;
  let sep = fAx;
  let nx = dAx > 0 ? cA : -cA, ny = dAx > 0 ? sA : -sA;
  if (fAy > REL * sep + ABS * A.hh) {
    axis = 1; sep = fAy;
    nx = dAy > 0 ? -sA : sA; ny = dAy > 0 ? cA : -cA;
  }
  if (fBx > REL * sep + ABS * B.hw) {
    axis = 2; sep = fBx;
    nx = dBx > 0 ? cB : -cB; ny = dBx > 0 ? sB : -sB;
  }
  if (fBy > REL * sep + ABS * B.hh) {
    axis = 3; sep = fBy;
    nx = dBy > 0 ? -sB : sB; ny = dBy > 0 ? cB : -cB;
  }

  let fnx, fny, front, snx, sny, neg, pos, negE, posE, inc;
  if (axis === 0 || axis === 1) {
    fnx = nx; fny = ny;
    const hmain = axis === 0 ? A.hw : A.hh;
    const hside = axis === 0 ? A.hh : A.hw;
    front = A.x * fnx + A.y * fny + hmain;
    if (axis === 0) { snx = -sA; sny = cA; negE = E3; posE = E1; } else { snx = cA; sny = sA; negE = E2; posE = E4; }
    const side = A.x * snx + A.y * sny;
    neg = -side + hside;
    pos = side + hside;
    inc = incident(B.hw, B.hh, B.x, B.y, cB, sB, fnx, fny);
  } else {
    fnx = -nx; fny = -ny;
    const hmain = axis === 2 ? B.hw : B.hh;
    const hside = axis === 2 ? B.hh : B.hw;
    front = B.x * fnx + B.y * fny + hmain;
    if (axis === 2) { snx = -sB; sny = cB; negE = E3; posE = E1; } else { snx = cB; sny = sB; negE = E2; posE = E4; }
    const side = B.x * snx + B.y * sny;
    neg = -side + hside;
    pos = side + hside;
    inc = incident(A.hw, A.hh, A.x, A.y, cA, sA, fnx, fny);
  }

  const c1 = clip(inc, -snx, -sny, neg, negE);
  if (c1.length < 2) return [];
  const c2 = clip(c1, snx, sny, pos, posE);
  if (c2.length < 2) return [];

  const out = [];
  for (const v of c2) {
    const s = fnx * v.x + fny * v.y - front;
    if (s > 0) continue;
    const k = v.k;
    const key = axis >= 2 ? keyOf([k[2], k[3], k[0], k[1]]) : keyOf(k);
    out.push({ x: v.x - s * fnx, y: v.y - s * fny, nx, ny, sep: s, key, pn: 0, pt: 0, mn: 0, mt: 0, bias: 0, fresh: true });
  }
  return out;
}

/* ── the world ──────────────────────────────────────────── */

export const world = (gravity, restitution) => ({ bodies: [], gravity, restitution, arbiters: new Map(), held: null });

/* ── how well a carried stack holds on ──────────────────────
   Both are multiples of the cards' own friction, so Slip still means what it says with a card
   in the hand. GRIP is how much of the hand's sideways acceleration reaches a rider directly,
   as μ·g. CARRY is the friction of the real contacts inside the stack. */
const GRIP = 8;
const CARRY = 1.6;
const isStatic = (b) => b.invM === 0 && b.invI === 0;

/* a body leaving takes its contacts with it, or whatever was resting on it keeps being held up
   by an impulse from nothing */
export function remove(W, id) {
  W.bodies = W.bodies.filter((b) => b.id !== id);
  for (const [k, arb] of W.arbiters) if (arb.a.id === id || arb.b.id === id) W.arbiters.delete(k);
}

const SLOP = 0.5;
const BIAS = 0.2;
/* the most a contact may push two bodies apart, px/s: a card set down INTO the tower is eased
   out in a few frames instead of launched */
const PUSH = 90;
/* below this closing speed a contact is resting, not a hit */
const RVEL = 90;
const ITER = 12;

/* `hit` hears the hardest fresh impact of the step, px/s */
export function step(W, dt, hit) {
  const inv = 1 / dt;
  const B = W.bodies;
  let hardest = 0;

  for (let i = 0; i < B.length; i++) {
    for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j];
      const key = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
      /* two bodies that cannot move have no contact, and must not KEEP one (1/0 → NaN) */
      if (a.invM === 0 && b.invM === 0 && a.invI === 0 && b.invI === 0) {
        W.arbiters.delete(key);
        continue;
      }
      const r = Math.hypot(a.hw, a.hh) + Math.hypot(b.hw, b.hh);
      const cs = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 > r * r ? [] : collide(a, b);
      if (!cs.length) {
        W.arbiters.delete(key);
        continue;
      }
      const old = W.arbiters.get(key);
      if (old && old.a === a) {
        for (const c of cs) {
          const o = old.cs.find((p) => p.key === c.key);
          if (o) {
            c.pn = o.pn;
            c.pt = o.pt;
            c.fresh = false;
          }
        }
      }
      W.arbiters.set(key, { a, b, cs, friction: Math.sqrt(a.friction * b.friction) });
    }
  }

  /* friction while something is carried: grip only WITHIN the carried stack; the held card
     slides freely over everything else */
  const held = W.held === null ? null : B.find((x) => x.id === W.held) ?? null;
  if (held) {
    const carried = new Set([held, ...riders(W, held)]);
    for (const arb of W.arbiters.values()) {
      if (carried.has(arb.a) && carried.has(arb.b)) arb.friction = CARRY * Math.sqrt(arb.a.friction * arb.b.friction);
      else if (arb.a === held || arb.b === held) arb.friction = 0;
    }
  }

  for (const b of B) {
    if (b.invM === 0) continue;
    b.vy -= W.gravity * dt;
    /* a whisper of air, so a card spinning on one corner comes to a stop */
    b.w *= 0.995;
  }

  for (const { a, b, cs } of W.arbiters.values()) {
    for (const c of cs) {
      const r1x = c.x - a.x, r1y = c.y - a.y;
      const r2x = c.x - b.x, r2y = c.y - b.y;
      const rn1 = r1x * c.nx + r1y * c.ny;
      const rn2 = r2x * c.nx + r2y * c.ny;
      const kn = a.invM + b.invM + a.invI * (r1x * r1x + r1y * r1y - rn1 * rn1) + b.invI * (r2x * r2x + r2y * r2y - rn2 * rn2);
      c.mn = kn > 1e-12 ? 1 / kn : 0;
      const tx = c.ny, ty = -c.nx;
      const rt1 = r1x * tx + r1y * ty;
      const rt2 = r2x * tx + r2y * ty;
      const kt = a.invM + b.invM + a.invI * (r1x * r1x + r1y * r1y - rt1 * rt1) + b.invI * (r2x * r2x + r2y * r2y - rt2 * rt2);
      c.mt = kt > 1e-12 ? 1 / kt : 0;
      c.bias = Math.min(PUSH, -BIAS * inv * Math.min(0, c.sep + SLOP));

      const dvx = b.vx - b.w * r2y - a.vx + a.w * r1y;
      const dvy = b.vy + b.w * r2x - a.vy - a.w * r1x;
      const vn = dvx * c.nx + dvy * c.ny;
      if (c.fresh && vn < -RVEL) {
        c.bias = Math.max(c.bias, -W.restitution * vn);
        hardest = Math.max(hardest, -vn);
      }

      const px = c.pn * c.nx + c.pt * tx;
      const py = c.pn * c.ny + c.pt * ty;
      a.vx -= a.invM * px; a.vy -= a.invM * py; a.w -= a.invI * (r1x * py - r1y * px);
      b.vx += b.invM * px; b.vy += b.invM * py; b.w += b.invI * (r2x * py - r2y * px);
    }
  }

  for (let it = 0; it < ITER; it++) {
    for (const { a, b, cs, friction } of W.arbiters.values()) {
      for (const c of cs) {
        const r1x = c.x - a.x, r1y = c.y - a.y;
        const r2x = c.x - b.x, r2y = c.y - b.y;

        let dvx = b.vx - b.w * r2y - a.vx + a.w * r1y;
        let dvy = b.vy + b.w * r2x - a.vy - a.w * r1x;
        const vn = dvx * c.nx + dvy * c.ny;
        let dpn = c.mn * (-vn + c.bias);
        const pn0 = c.pn;
        c.pn = Math.max(pn0 + dpn, 0);
        dpn = c.pn - pn0;
        let px = dpn * c.nx, py = dpn * c.ny;
        a.vx -= a.invM * px; a.vy -= a.invM * py; a.w -= a.invI * (r1x * py - r1y * px);
        b.vx += b.invM * px; b.vy += b.invM * py; b.w += b.invI * (r2x * py - r2y * px);

        dvx = b.vx - b.w * r2y - a.vx + a.w * r1y;
        dvy = b.vy + b.w * r2x - a.vy - a.w * r1x;
        const tx = c.ny, ty = -c.nx;
        const vt = dvx * tx + dvy * ty;
        let dpt = c.mt * -vt;
        const max = friction * c.pn;
        const pt0 = c.pt;
        c.pt = Math.min(max, Math.max(-max, pt0 + dpt));
        dpt = c.pt - pt0;
        px = dpt * tx; py = dpt * ty;
        a.vx -= a.invM * px; a.vy -= a.invM * py; a.w -= a.invI * (r1x * py - r1y * px);
        b.vx += b.invM * px; b.vy += b.invM * py; b.w += b.invI * (r2x * py - r2y * px);
      }
    }
  }

  for (const b of B) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.a += b.w * dt;
  }

  if (hit && hardest > 0) hit(hardest);
}

/* ── a hand that cannot crush ───────────────────────────────
   Steers a body toward a point, the way a held card follows the pointer: it ACCELERATES the
   body (capped), follows the pointer's own velocity without swinging, never drives further into
   anything it is pressed against, and pulls the cards riding on it along by grip. */
export function steer(W, b, tx, ty, dt, { speed = 2400, accel = 40000, turn = 14, tvx = 0, tvy = 0 } = {}) {
  const ex = tx - b.x, ey = ty - b.y;
  const dist = Math.hypot(ex, ey);
  const close = dist > 0 ? Math.min(speed, dist / (dt * 8), Math.sqrt(1.2 * accel * dist)) / dist : 0;
  let wantX = tvx + ex * close;
  let wantY = tvy + ey * close;
  const len = Math.hypot(wantX, wantY);
  if (len > speed) {
    wantX *= speed / len;
    wantY *= speed / len;
  }
  const dv = accel * dt;
  let vx = b.vx + Math.max(-dv, Math.min(dv, wantX - b.vx));
  /* gravity is added by the step, so the hand holds it up here */
  let vy = b.vy + Math.max(-dv, Math.min(dv, wantY - b.vy)) + W.gravity * dt;

  const carried = riders(W, b);
  const aboard = new Set(carried);
  for (const arb of W.arbiters.values()) {
    if (arb.a !== b && arb.b !== b) continue;
    /* never "into" what it is carrying */
    if (aboard.has(arb.a === b ? arb.b : arb.a)) continue;
    /* against a floor or wall, stop at the surface; against a card, only once it is really
       being crushed */
    const depth = isStatic(arb.a === b ? arb.b : arb.a) ? -1 : -2.5;
    for (const c of arb.cs) {
      if (c.sep > depth) continue;
      const nx = arb.a === b ? c.nx : -c.nx;
      const ny = arb.a === b ? c.ny : -c.ny;
      const into = vx * nx + vy * ny;
      if (into > 0) {
        vx -= into * nx;
        vy -= into * ny;
      }
    }
  }
  /* riders are pulled toward the hand's speed, by grip: sideways is friction (μ·g·GRIP), up is
     the card below pushing, down is nothing but gravity — so a flick can throw them */
  for (const r of carried) {
    const side = r.friction * GRIP * W.gravity * dt;
    r.vx += Math.max(-side, Math.min(side, vx - r.vx));
    r.vy += Math.max(0, vy - r.vy);
  }
  b.vx = vx;
  b.vy = vy;
  b.w = Math.max(-turn, Math.min(turn, -b.a * turn));
}

/* everything resting on `base`, directly or through other cards: a contact counts when its
   normal points UP from the lower body */
export function riders(W, base) {
  const out = [];
  const seen = new Set([base]);
  const queue = [base];
  while (queue.length) {
    const low = queue.shift();
    for (const arb of W.arbiters.values()) {
      if (arb.a !== low && arb.b !== low) continue;
      const other = arb.a === low ? arb.b : arb.a;
      if (seen.has(other) || isStatic(other) || !arb.cs.length) continue;
      const up = arb.a === low ? arb.cs[0].ny : -arb.cs[0].ny;
      if (up < 0.5) continue;
      seen.add(other);
      out.push(other);
      queue.push(other);
    }
  }
  return out;
}

/* every moving body brought to a stop (a tower at rest, or settled at once) */
export function stopAll(W) {
  for (const b of W.bodies) {
    b.vx = 0;
    b.vy = 0;
    b.w = 0;
  }
}

/* every body below `below` (the cards, not the walls) put back inside x0..x1, y0..y1 */
export function keepInside(W, below, x0, x1, y0, y1) {
  for (const b of W.bodies) {
    if (b.id >= below) continue;
    b.x = Math.min(x1, Math.max(x0, b.x));
    b.y = Math.min(y1, Math.max(y0, b.y));
  }
}
