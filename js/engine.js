// Trust Issues - simulation. No drawing, no DOM, so it also runs in Node (tools/solve.js).
// All run-time state lives in plain data on S, which makes a room cheap to clone and replay.
(function (root) {
  const DT = 1 / 120, W = 640, H = 360;
  const PW = 12, PH = 18;
  const RUN = 150, ACC = 1700, ICE = 190, GRAV = 1050, JUMP = 340, MAXFALL = 540;
  const COYOTE = 0.08, BUFFER = 0.1;

  const EASE = {
    lin: u => u,
    in: u => u * u,
    out: u => 1 - (1 - u) * (1 - u),
    io: u => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u)),
  };

  // def: { room, spawn, ents, trig, env }
  function create(def) {
    if (!def.idx) {
      def.idx = {};
      def.ents.forEach((e, i) => { if (e.id) def.idx[e.id] = i; });
      def.tidx = {};
      def.trig.forEach((t, i) => { if (t.c.name) def.tidx[t.c.name] = i; });
    }
    return Object.assign({
      def, t: 0, x: def.spawn[0], y: def.spawn[1] - PH, vx: 0, vy: 0, face: 1,
      gnd: false, on: -1, coy: 0, buf: 0, held: false, rising: false, jumped: false,
      g: 1, inv: 1, run: 0, rdir: 0, hop: 0, ice: 0, jflip: 0, jinv: 0,
      dead: 0, won: 0, why: '',
      ents: def.ents.map(e => Object.assign({ on: 1 }, e)),
      trg: def.trig.map(() => -1), q: [], tw: [], ev: [],
    }, def.env || {});
  }

  function clone(S) {
    return Object.assign({}, S, {
      ents: S.ents.map(e => Object.assign({}, e)),
      trg: S.trg.slice(), q: S.q.slice(), tw: S.tw.slice(), ev: [],
    });
  }

  // Floor or ceiling as [start, end] runs with every pit cut out.
  function runs(S, side) {
    let segs = [[-900, 1540]];
    for (const p of S.ents) {
      if (p.t !== 'pit' || !p.on || p.w < 0.5 || (p.side || 'f') !== side) continue;
      const next = [];
      for (const [a, b] of segs) {
        if (p.x >= b || p.x + p.w <= a) { next.push([a, b]); continue; }
        if (p.x > a) next.push([a, p.x]);
        if (p.x + p.w < b) next.push([p.x + p.w, b]);
      }
      segs = next;
    }
    return segs;
  }

  function solids(S) {
    const R = S.def.room, out = [];
    const add = (x, y, w, h, i) => out.push({ x, y, w, h, i });
    add(-900, -900, R.x + 900, 2700, -1);
    add(R.x + R.w, -900, 1500, 2700, -1);
    for (const [a, b] of runs(S, 'f')) add(a, R.y + R.h, b - a, 900, -1);
    for (const [a, b] of runs(S, 'c')) add(a, -900, b - a, R.y + 900, -1);
    S.ents.forEach((e, i) => { if (e.t === 'block' && e.on) add(e.x, e.y, e.w, e.h, i); });
    return out;
  }

  const hits = (S, s, pad) =>
    S.x + PW > s.x + pad && S.x < s.x + s.w - pad && S.y + PH > s.y + pad && S.y < s.y + s.h - pad;

  // Both moves only collide with solids the player was outside of before moving,
  // so a wall that nudges into the player never teleports them to its far side.
  function moveX(S, sol, dx) {
    const x0 = S.x; S.x += dx;
    for (const s of sol) {
      if (S.y + PH <= s.y + 0.01 || S.y >= s.y + s.h - 0.01) continue;
      if (dx > 0 && x0 + PW <= s.x + 0.01 && S.x + PW > s.x) { S.x = s.x - PW; S.vx = 0; }
      if (dx < 0 && x0 >= s.x + s.w - 0.01 && S.x < s.x + s.w) { S.x = s.x + s.w; S.vx = 0; }
    }
  }

  function moveY(S, sol, dy) {
    const y0 = S.y; S.y += dy;
    let hit = null;
    for (const s of sol) {
      if (S.x + PW <= s.x + 0.01 || S.x >= s.x + s.w - 0.01) continue;
      if (dy > 0 && y0 + PH <= s.y + 0.01 && S.y + PH > s.y) { S.y = s.y - PH; hit = s; }
      if (dy < 0 && y0 >= s.y + s.h - 0.01 && S.y < s.y + s.h) { S.y = s.y + s.h; hit = s; }
    }
    return hit;
  }

  function die(S, why) { if (!S.dead) { S.dead = S.t; S.why = why; S.ev.push('die'); } }

  function condition(S, c, i) {
    if (S.trg[i] >= 0 && !(c.rep && S.t - S.trg[i] >= c.rep)) return false;
    const cx = S.x + PW / 2, feet = S.g > 0 ? S.y + PH : S.y;
    if (c.x && (cx < c.x[0] || cx > c.x[1])) return false;
    if (c.y && (feet < c.y[0] || feet > c.y[1])) return false;
    if (c.at && S.t < c.at) return false;
    if (c.jump && !S.jumped) return false;
    if (c.gnd && !S.gnd) return false;
    if (c.g && S.g !== c.g) return false;
    if (c.on && S.on !== S.def.idx[c.on]) return false;
    if (c.need && S.trg[S.def.tidx[c.need]] < 0) return false;
    return true;
  }

  function act(S, a) {
    if (a.sfx) S.ev.push(a.sfx);
    if (a.env) {
      for (const k in a.env) S[k] = a.env[k] === 'flip' ? -S[k] : a.env[k];
      if (a.env.g) { S.gnd = false; S.on = -1; S.ev.push('flip'); }
    }
    if (!a.id) return;
    const i = S.def.idx[a.id], e = S.ents[i];
    if (a.set) Object.assign(e, a.set);
    if (!a.to) return;
    const keys = Object.keys(a.to);
    S.tw = S.tw.filter(w => !(w.i === i && keys.includes(w.k)));
    for (const k of keys) {
      S.tw.push({ i, k, a: e[k], b: a.to[k], t0: S.t, d: a.d || 0.001, e: a.ease || 'lin', m: a.mode || '' });
    }
  }

  function animate(S) {
    if (S.q.length) {
      const due = S.q.filter(q => q.at <= S.t);
      if (due.length) { S.q = S.q.filter(q => q.at > S.t); due.forEach(q => act(S, q.a)); }
    }
    let done = false;
    for (const w of S.tw) {
      let u = (S.t - w.t0) / w.d;
      if (w.m === 'loop') u %= 1;
      else if (w.m === 'yoyo') { u %= 2; if (u > 1) u = 2 - u; }
      else if (u >= 1) { u = 1; done = true; }
      S.ents[w.i][w.k] = w.a + (w.b - w.a) * EASE[w.e](u);
    }
    if (done) S.tw = S.tw.filter(w => w.m || S.t - w.t0 < w.d);
    for (const e of S.ents) {
      if (e.or) { e.ph += e.os * DT; e.x = e.ox + Math.cos(e.ph) * e.or; e.y = e.oy + Math.sin(e.ph) * e.or; }
      if (e.chase) {
        const d = S.x + PW / 2 - (e.x + e.w / 2), m = e.chase * DT;
        e.x += Math.abs(d) < m ? d : Math.sign(d) * m;
        if (e.lo != null) e.x = Math.max(e.lo, Math.min(e.hi, e.x));
      }
    }
  }

  function step(S, inp) {
    S.t += DT; S.ev.length = 0;
    if (S.dead || S.won) { animate(S); return; }

    S.def.trig.forEach((tr, i) => {
      if (!condition(S, tr.c, i)) return;
      S.trg[i] = S.t;
      for (const a of tr.a) S.q.push({ at: S.t + (a.at || 0), a });
    });
    S.jumped = false;

    // The room moves first. Whatever you stand on carries you.
    const ride = S.on >= 0 ? S.ents[S.on] : null;
    const rx = ride ? ride.x : 0, ry = ride ? ride.y : 0;
    animate(S);
    const sol = solids(S);
    if (ride && ride.on && S.on >= 0) {
      if (ride.x !== rx) { const v = S.vx; moveX(S, sol, ride.x - rx); S.vx = v; }
      S.y += ride.y - ry;
    }
    for (const s of sol) {
      if (!hits(S, s, 0.01)) continue;
      const l = S.x + PW - s.x, r = s.x + s.w - S.x, u = S.y + PH - s.y, d = s.y + s.h - S.y;
      const m = Math.min(l, r, u, d);
      if (m === u) S.y -= u; else if (m === d) S.y += d; else if (m === l) S.x -= l; else S.x += r;
    }
    for (const s of sol) if (hits(S, s, 2)) { die(S, 'crush'); return; }

    // Input.
    let dir = ((inp.r ? 1 : 0) - (inp.l ? 1 : 0)) * S.inv;
    if (S.run) { if (dir) S.rdir = dir; dir = S.rdir; }
    if (dir) S.face = dir;
    const acc = (S.ice ? ICE : ACC) * DT;
    S.vx += Math.max(-acc, Math.min(acc, dir * RUN - S.vx));

    if (inp.j && !S.held) S.buf = BUFFER; else S.buf -= DT;
    S.held = !!inp.j;
    S.coy = S.gnd ? COYOTE : S.coy - DT;
    if (S.hop && S.gnd) S.buf = BUFFER;
    if (S.buf > 0 && S.coy > 0) {
      S.buf = S.coy = 0; S.gnd = false; S.on = -1; S.jumped = true;
      if (S.jflip) { S.g = -S.g; S.vy = 60 * S.g; S.ev.push('flip'); }
      else { S.vy = -JUMP * S.g; S.rising = !S.hop; S.ev.push('jump'); }
      if (S.jinv) S.inv = -S.inv;
    }
    if (S.rising && !inp.j && S.vy * S.g < 0) { S.vy *= 0.45; S.rising = false; }
    if (S.vy * S.g >= 0) S.rising = false;

    S.vy += GRAV * S.g * DT;
    if (S.vy * S.g > MAXFALL) S.vy = MAXFALL * S.g;

    moveX(S, sol, S.vx * DT);
    const was = S.gnd, vy = S.vy, hit = moveY(S, sol, S.vy * DT);
    S.gnd = false; S.on = -1;
    if (hit) {
      if (vy * S.g > 0) { S.gnd = true; S.on = hit.i; if (!was && Math.abs(vy) > 120) S.ev.push('land'); }
      S.vy = 0;
    }

    // What you are touching. The player's own box is a little forgiving.
    const px = S.x + 1.5, py = S.y + 1.5, pw = PW - 3, ph = PH - 3;
    const over = (x, y, w, h) => px + pw > x && px < x + w && py + ph > y && py < y + h;
    for (const e of S.ents) {
      if (!e.on) continue;
      if (e.t === 'spike') {
        const v = e.dir === 'u' || e.dir === 'd';
        const x = e.x + (v ? 3 : e.dir === 'l' ? 4 : 0), y = e.y + (v ? (e.dir === 'u' ? 4 : 0) : 3);
        if (over(x, y, e.w - (v ? 6 : 4), e.h - (v ? 4 : 6))) return die(S, 'spike');
      } else if (e.t === 'saw') {
        const nx = Math.max(px, Math.min(e.x, px + pw)), ny = Math.max(py, Math.min(e.y, py + ph));
        if (Math.hypot(nx - e.x, ny - e.y) < e.r - 2) return die(S, 'saw');
      } else if (e.t === 'spring') {
        if (S.vy * S.g >= 0 && S.x + PW > e.x + 2 && S.x < e.x + e.w - 2 && S.y + PH > e.y + 0.5 && S.y < e.y + e.h) {
          S.vy = -e.pow * S.g; S.gnd = false; S.on = -1; S.coy = 0; S.rising = false; e.hit = S.t; S.ev.push('spring');
        }
      } else if (e.t === 'beam') {
        const inside = over(e.x, e.y, e.w, e.h) ? 1 : 0;
        if (inside && !e.in) { S.g = -S.g; S.gnd = false; S.on = -1; S.coy = 0; S.ev.push('flip'); }
        e.in = inside;
      } else if (e.t === 'door' && !e.fake) {
        if (Math.abs(S.x + PW / 2 - e.x - e.w / 2) < 8 && S.y + PH > e.y + 6 && S.y < e.y + e.h - 6) {
          S.won = S.t; S.ev.push('win'); return;
        }
      }
    }
    if (S.y > H + 60 || S.y < -60 - PH) die(S, 'fall');
  }

  root.Engine = { DT, W, H, PW, PH, create, clone, step, runs };
})(typeof window !== 'undefined' ? window : globalThis);
