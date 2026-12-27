// Trust Issues - drawing. Walls, floor and moving blocks share one flat colour on purpose:
// you should never be able to see which piece of the room is about to move.
(function () {
  const { W, H, PW, PH, runs } = window.Engine;
  const FONT = '"Jersey 10", "Courier New", monospace';

  // Maps the 640x360 frame onto the window. The wall colour fills whatever is left over.
  function fit(vw, vh, padBottom) {
    const s = Math.min(vw / W, (vh - padBottom) / H);
    return { s, ox: (vw - W * s) / 2, oy: Math.max(0, (vh - padBottom - H * s) / 2), vw, vh };
  }

  function label(c, s, x, y, size, color, align = 'center') {
    c.font = `${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(s, x, y);
  }

  function spikes(c, e) {
    const v = e.dir === 'u' || e.dir === 'd', len = v ? e.w : e.h, n = Math.max(1, Math.round(len / 11)), k = len / n;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const a = i * k, m = a + k / 2, b = a + k;
      if (e.dir === 'u') { c.moveTo(e.x + a, e.y + e.h); c.lineTo(e.x + m, e.y); c.lineTo(e.x + b, e.y + e.h); }
      else if (e.dir === 'd') { c.moveTo(e.x + a, e.y); c.lineTo(e.x + m, e.y + e.h); c.lineTo(e.x + b, e.y); }
      else { c.moveTo(e.x + e.w, e.y + a); c.lineTo(e.x, e.y + m); c.lineTo(e.x + e.w, e.y + b); }
    }
    c.fill();
  }

  function blade(c, e, t, pal) {
    const n = Math.max(8, Math.round(e.r / 2.2)), dir = e.os < 0 ? -1 : 1;
    c.save(); c.translate(e.x, e.y); c.rotate(t * 9 * dir * (20 / (e.r + 8)));
    c.fillStyle = pal.ink; c.beginPath();
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, b = (i + 0.75) / n * Math.PI * 2;
      c.lineTo(Math.cos(a) * e.r * 0.78, Math.sin(a) * e.r * 0.78); c.lineTo(Math.cos(b) * e.r, Math.sin(b) * e.r);
    }
    c.closePath(); c.fill();
    c.fillStyle = pal.air; c.beginPath(); c.arc(0, 0, e.r * 0.26, 0, 7); c.fill();
    c.restore();
  }

  // open: 0 shut, 1 wide open. A door you can use stands open.
  function doorway(c, e, pal, open = 1) {
    c.save(); c.translate(e.x + e.w / 2, e.flip ? e.y : e.y + e.h); if (e.flip) c.scale(1, -1);
    c.fillStyle = pal.ink; c.fillRect(-e.w / 2 - 3, -e.h - 3, e.w + 6, e.h + 3);
    c.fillStyle = pal.lite; c.fillRect(-e.w / 2, -e.h, e.w, e.h);
    if (open < 1) {
      const w = e.w * (1 - open);
      c.fillStyle = pal.wall; c.fillRect(-e.w / 2, -e.h, w, e.h);
      if (w > 8) { c.fillStyle = pal.lite; c.fillRect(-e.w / 2 + w - 6, -e.h / 2, 3, 3); }
    }
    c.restore();
  }

  function person(c, S, pal, look) {
    const air = !S.gnd, sp = Math.min(1, Math.abs(S.vy) / 420) * (air ? 1 : 0), sq = look.squash;
    const sx = (1 - sp * 0.16) * (1 + sq * 0.3), sy = (1 + sp * 0.16) * (1 - sq * 0.28);
    c.save(); c.translate(S.x + PW / 2, S.g > 0 ? S.y + PH : S.y); c.scale(sx, sy * S.g);
    const run = !air && Math.abs(S.vx) > 20, f = Math.sin(S.x * 0.32), lift = run ? 1 : 0;
    c.fillStyle = pal.ink;
    c.fillRect(-6, -18 - (run ? Math.abs(f) : 0), 12, 14);
    c.fillRect(-5 + f * 2 * lift, -5, 4, 5 - Math.max(0, f) * 3 * lift);
    c.fillRect(1 - f * 2 * lift, -5, 4, 5 - Math.max(0, -f) * 3 * lift);
    const ex = S.face * 2, eh = look.blink ? 0.8 : air && S.vy * S.g > 180 ? 5 : 3.6, ey = -13 + (air ? Math.sign(S.vy * S.g) : 0) - (run ? Math.abs(f) : 0);
    c.fillStyle = pal.lite;
    c.fillRect(ex - 3.2, ey - eh / 2, 2.4, eh); c.fillRect(ex + 0.8, ey - eh / 2, 2.4, eh);
    c.restore();
  }

  function scene(c, view, S, pal, fx) {
    const { s, ox, oy, vw, vh } = view, R = S.def.room;
    const L = -ox / s - 2, Tp = -oy / s - 2, Rt = (vw - ox) / s + 2, B = (vh - oy) / s + 2;
    // Solid shapes land on whole device pixels, so a trap flush with the floor leaves no seam to spot.
    const k = s * fx.dpr, tx = Math.round((ox + fx.shx) * fx.dpr), ty = Math.round((oy + fx.shy) * fx.dpr);
    const snap = (x, y, w, h) => {
      const x0 = Math.round(x * k), y0 = Math.round(y * k);
      c.setTransform(1, 0, 0, 1, tx, ty); c.fillRect(x0, y0, Math.round((x + w) * k) - x0, Math.round((y + h) * k) - y0); c.setTransform(k, 0, 0, k, tx, ty);
    };
    c.setTransform(fx.dpr, 0, 0, fx.dpr, 0, 0);
    c.fillStyle = pal.wall; c.fillRect(0, 0, vw, vh);
    c.setTransform(k, 0, 0, k, tx, ty);

    c.fillStyle = pal.air; snap(R.x, R.y, R.w, R.h);
    for (const e of S.ents) {
      if (e.t !== 'pit' || e.w < 0.5) continue;
      if (e.side === 'c') snap(e.x, Tp, e.w, R.y - Tp + 1); else snap(e.x, R.y + R.h - 1, e.w, B - R.y - R.h + 1);
    }

    for (const m of fx.marks) {                              // where you died before
      c.save(); c.translate(m.x, m.y); c.rotate(Math.PI / 4); c.globalAlpha = 0.2; c.fillStyle = pal.ink;
      c.fillRect(-4, -1, 8, 2); c.fillRect(-1, -4, 2, 8); c.restore();
    }

    if (fx.hub) fx.hub(c, pal, doorway, label);
    for (const e of S.ents) {
      if (!e.on || e.y >= 455 || e.y === e.rest || (e.t === 'spring' && e.y >= R.y + R.h)) continue;
      if (e.t === 'door') doorway(c, e, pal, S.won && !e.fake ? Math.max(0, 1 - (S.t - S.won) / 0.16) : 1);
      else if (e.t === 'beam') {
        c.globalAlpha = 0.35; c.fillStyle = pal.lite; c.fillRect(e.x, e.y, e.w, e.h); c.globalAlpha = 1;
        const off = (S.t * 40 * -S.g) % 14;
        c.save(); c.beginPath(); c.rect(e.x, e.y, e.w, e.h); c.clip();
        for (let y = e.y - 14 + off; y < e.y + e.h + 14; y += 14) {
          c.beginPath(); c.moveTo(e.x + 1, y + (S.g > 0 ? 5 : 0)); c.lineTo(e.x + e.w / 2, y + (S.g > 0 ? 0 : 5)); c.lineTo(e.x + e.w - 1, y + (S.g > 0 ? 5 : 0)); c.fill();
        }
        c.restore();
      } else if (e.t === 'spike') { c.fillStyle = pal.ink; spikes(c, e); }
      else if (e.t === 'saw') blade(c, e, S.t, pal);
      else if (e.t === 'spring') {
        const k = e.hit ? Math.max(0, 1 - (S.t - e.hit) / 0.25) : 0, lift = k * 9;
        c.fillStyle = pal.ink; c.fillRect(e.x + 3, e.y + 3 - lift, 3, 5 + lift); c.fillRect(e.x + e.w - 6, e.y + 3 - lift, 3, 5 + lift);
        c.fillStyle = pal.lite; c.fillRect(e.x, e.y - lift, e.w, 4);
      }
    }

    c.fillStyle = pal.wall;
    snap(L, Tp, R.x - L, B - Tp); snap(R.x + R.w, Tp, Rt - R.x - R.w, B - Tp);
    for (const [a, b] of runs(S, 'f')) { const x = Math.max(a, L); snap(x, R.y + R.h, Math.min(b, Rt) - x, B - R.y - R.h); }
    for (const [a, b] of runs(S, 'c')) { const x = Math.max(a, L); snap(x, Tp, Math.min(b, Rt) - x, R.y - Tp); }
    for (const e of S.ents) if (e.t === 'block' && e.on && e.y < 455) snap(e.x, e.y, e.w, e.h);
    for (const e of S.ents) if (e.t === 'text') label(c, fx.touch && e.touch ? e.touch : e.s, e.x, e.y, 20, pal.lite);
    if (fx.hubText) fx.hubText(c, pal, label);

    if (!S.dead && !(S.won && S.t - S.won > 0.05)) person(c, S, pal, fx);
    for (const p of fx.bits) { c.globalAlpha = Math.min(1, p.life * 4); c.fillStyle = p.lite ? pal.lite : pal.ink; c.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r); }
    c.globalAlpha = 1;

    if (fx.iris < 1) {                                       // the wall closes in around you between rooms
      const far = Math.hypot(Rt - L, B - Tp), r = Math.max(0, fx.iris * fx.iris * far);
      c.fillStyle = fx.irisColor || pal.wall; c.beginPath(); c.rect(L - 20, Tp - 20, Rt - L + 40, B - Tp + 40); c.arc(fx.ix, fx.iy, r, 0, Math.PI * 2, true); c.fill();
    }
  }

  window.Render = { fit, scene };
})();
