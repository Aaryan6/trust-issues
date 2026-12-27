// Trust Issues - the shell around the simulation: input, hub, saving, transitions, menus.
(function () {
  const { DT, create, step } = window.Engine, { WORLDS, ROOM, F } = window.Levels, { fit, scene } = window.Render;
  const $ = id => document.getElementById(id), cv = $('game'), ctx = cv.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const KEY = 'trust-issues-v1';

  // --- saved progress: done[w] is how many rooms of world w have been finished
  const fresh = () => ({ done: WORLDS.map(() => 0), deaths: 0, time: 0, mute: false, open: false });
  let save = fresh();
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.done)) save = Object.assign(save, s); } catch (e) { /* private mode */ }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* private mode */ } };
  const unlocked = w => save.open || w === 0 || save.done[w - 1] >= WORLDS[w - 1].levels.length;

  // --- hub
  const HUB = { room: ROOM, spawn: [50, F], ents: [], trig: [] };
  const hubDoor = w => ({ x: 74 + w * 67, y: F - 32, w: 22, h: 32 });
  const nearDoor = () => WORLDS.findIndex((_, w) => Math.abs(S.x + 6 - hubDoor(w).x - 11) < 17);

  let mode = 'hub', world = 0, level = 0, S = create(HUB), pal = WORLDS[0], view, paused = false, acc = 0, last = 0, blinkAt = 2, clock = 0;
  let wipe = null, touch = matchMedia('(pointer: coarse)').matches, locked = { w: -1, t: 0 };
  const fx = { dpr: 1, shx: 0, shy: 0, bits: [], marks: [], squash: 0, blink: false, iris: 1, ix: 0, iy: 0, touch };
  let shake = 0;

  function paint() {
    const r = document.documentElement.style;
    r.setProperty('--wall', pal.wall); r.setProperty('--air', pal.air); r.setProperty('--ink', pal.ink); r.setProperty('--lite', pal.lite);
    const hub = mode === 'hub';
    $('where').textContent = hub ? '' : `${world + 1}-${level + 1}`;
    $('title').textContent = hub ? '' : WORLDS[world].levels[level].title;
    $('deaths').textContent = save.deaths;
    $('deaths-word').textContent = save.deaths === 1 ? 'death' : 'deaths';
    $('home').hidden = hub;
  }

  function enter(def, x) {
    S = create(def); if (x != null) S.x = x;
    fx.bits = []; fx.marks = []; fx.squash = 0; fx.ix = S.x + 6; fx.iy = S.y + 9;
    fx.hub = mode === 'hub' ? drawHub : null; fx.hubText = mode === 'hub' ? hubText : null;
    paint();
  }
  function toHub() {
    const from = world, was = mode;
    mode = 'hub'; pal = WORLDS[0];
    // Come out of the door you went into, or stand by the one that just opened.
    const next = was === 'play' && save.done[from] >= WORLDS[from].levels.length && from + 1 < WORLDS.length ? from + 1 : from;
    enter(HUB, was === 'play' ? hubDoor(next).x - 22 : null);
  }
  function toRoom(w, l) { mode = 'play'; world = w; level = l; pal = WORLDS[w]; enter(WORLDS[w].levels[l]); }

  // Close the iris on the player, swap the room, open it again.
  function go(fn) {
    if (wipe) return;
    fx.ix = S.x + 6; fx.iy = S.y + 9; fx.irisColor = pal.wall;
    wipe = { t: 0, fn };
  }
  const openWorld = w => go(() => toRoom(w, save.done[w] % WORLDS[w].levels.length));

  function finished() {
    const w = world, l = level;
    save.done[w] = Math.max(save.done[w], l + 1); store();
    if (l + 1 < WORLDS[w].levels.length) go(() => toRoom(w, l + 1));
    else if (w + 1 === WORLDS.length) go(() => { toHub(); ending(); });
    else go(toHub);
  }

  function drawHub(c, p, doorway, label) {
    WORLDS.forEach((wd, w) => {
      const d = hubDoor(w), open = unlocked(w), sh = locked.w === w && clock - locked.t < 0.25 ? Math.sin((clock - locked.t) * 60) * 2 : 0;
      doorway(c, { ...d, x: d.x + sh }, open ? { ink: wd.ink, lite: wd.air, wall: wd.wall } : { ink: p.ink, lite: p.lite, wall: p.wall }, open ? 1 : 0);
      if (!open) return;
      const n = wd.levels.length, k = Math.min(n, save.done[w]);
      for (let i = 0; i < n; i++) { c.fillStyle = p.ink; c.globalAlpha = i < k ? 1 : 0.25; c.fillRect(d.x + 11 - n * 2.5 + i * 5 + 1, d.y - 12, 3, 3); }
      c.globalAlpha = 1;
    });
  }
  function hubText(c, p, label) {
    'TRUST ISSUES'.split('').forEach((ch, i, all) => {        // one letter is not holding on very well
      c.save(); c.translate(320 + (i - (all.length - 1) / 2) * 27, 76); if (i === 9) { c.translate(3, 7); c.rotate(0.3 + Math.sin(clock * 1.8) * 0.05); }
      label(c, ch, 0, 0, 58, p.lite); c.restore();
    });
    const w = nearDoor();
    const s = w < 0 ? (touch ? 'Walk to a door, or tap one' : 'Walk to a door') : unlocked(w)
      ? `${WORLDS[w].name}: jump to go in` : `Locked. Finish ${WORLDS[w - 1].name} first`;
    label(c, s, 320, 284, 24, p.lite);
  }

  // --- input
  const down = new Set(), pad = { l: false, r: false, j: false };
  const LEFT = ['ArrowLeft', 'KeyA'], RIGHT = ['ArrowRight', 'KeyD'], JUMP = ['ArrowUp', 'KeyW', 'Space', 'KeyZ'];
  const any = list => list.some(k => down.has(k));
  let jumpWas = false;
  const read = () => ({ l: any(LEFT) || pad.l, r: any(RIGHT) || pad.r, j: any(JUMP) || pad.j });

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    Sound.wake();
    if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); if (!e.repeat) (paused ? resume : pause)(); return; }
    if (paused) return;
    if ([...LEFT, ...RIGHT, ...JUMP, 'ArrowDown'].includes(e.code)) { e.preventDefault(); if (!e.repeat) down.add(e.code); }
    if (e.repeat) return;
    if (e.code === 'KeyR' && mode === 'play' && !wipe) enter(S.def);
    if (e.code === 'KeyM') setMute(!save.mute);
    if (e.code === 'Enter' && mode === 'hub') tryDoor(nearDoor());
  });
  addEventListener('keyup', e => down.delete(e.code));
  addEventListener('blur', () => { down.clear(); pad.l = pad.r = pad.j = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play' && !paused) pause(); });

  function tryDoor(w) {
    if (w < 0 || wipe) return false;
    if (unlocked(w)) { Sound.play('win'); openWorld(w); return true; }
    locked = { w, t: clock }; Sound.play('nope'); return false;
  }
  cv.addEventListener('pointerdown', e => {
    Sound.wake();
    if (mode !== 'hub' || paused) return;
    const x = (e.clientX - view.ox) / view.s, y = (e.clientY - view.oy) / view.s;
    tryDoor(WORLDS.findIndex((_, w) => { const d = hubDoor(w); return Math.abs(x - d.x - 11) < 30 && y > d.y - 24 && y < F + 10; }));
  });

  // The left pad is one surface: slide a thumb across it to change direction.
  const mv = $('pad-move'), jp = $('pad-jump');
  let mvId = null;
  const steer = e => { const b = mv.getBoundingClientRect(); pad.l = e.clientX < b.left + b.width / 2; pad.r = !pad.l; mv.dataset.dir = pad.l ? 'l' : 'r'; };
  mv.addEventListener('pointerdown', e => { e.preventDefault(); Sound.wake(); mvId = e.pointerId; mv.setPointerCapture(mvId); steer(e); });
  mv.addEventListener('pointermove', e => { if (e.pointerId === mvId) steer(e); });
  const mvUp = e => { if (e.pointerId === mvId) { mvId = null; pad.l = pad.r = false; mv.dataset.dir = ''; } };
  ['pointerup', 'pointercancel'].forEach(n => mv.addEventListener(n, mvUp));
  jp.addEventListener('pointerdown', e => { e.preventDefault(); Sound.wake(); jp.setPointerCapture(e.pointerId); pad.j = true; jp.dataset.on = '1'; });
  ['pointerup', 'pointercancel'].forEach(n => jp.addEventListener(n, () => { pad.j = false; jp.dataset.on = ''; }));
  addEventListener('contextmenu', e => { if (touch) e.preventDefault(); });
  addEventListener('touchstart', () => { if (!touch) { touch = fx.touch = true; resize(); } }, { passive: true });

  // --- menus
  function setMute(on) { save.mute = on; Sound.mute(on); $('sound').setAttribute('aria-pressed', on); $('sound').setAttribute('aria-label', on ? 'Turn sound on' : 'Turn sound off'); store(); }
  function pause() {
    if (paused || wipe) return;
    paused = true; down.clear(); pad.l = pad.r = pad.j = false; $('menu').hidden = false; $('ending').hidden = true; armed = false;
    $('m-restart').hidden = $('m-doors').hidden = $('m-rooms').hidden = mode === 'hub';
    $('m-open').hidden = WORLDS.every((_, w) => unlocked(w));
    $('m-reset').textContent = 'Erase progress';
    const rooms = $('m-rooms'); rooms.textContent = '';
    if (mode === 'play') WORLDS[world].levels.forEach((l, i) => {
      const b = document.createElement('button');
      b.textContent = i + 1; b.setAttribute('aria-label', `Room ${i + 1}: ${l.title}`); b.disabled = !save.open && i > save.done[world];
      if (i === level) b.setAttribute('aria-current', 'true');
      b.onclick = () => { resume(); go(() => toRoom(world, i)); };
      rooms.append(b);
    });
    $('m-resume').focus({ preventScroll: true });
  }
  function resume() { paused = false; $('menu').hidden = $('ending').hidden = true; acc = 0; if (document.activeElement) document.activeElement.blur(); }
  function ending() {
    const t = Math.round(save.time), m = Math.floor(t / 60);
    $('e-stats').textContent = `${save.deaths} ${save.deaths === 1 ? 'death' : 'deaths'} in ${m ? m + ' min ' : ''}${t % 60} s`;
    paused = true; $('ending').hidden = false; Sound.play('end'); $('e-doors').focus({ preventScroll: true });
  }
  let armed = false;
  $('home').onclick = () => { $('home').blur(); go(toHub); };
  $('sound').onclick = () => { Sound.wake(); setMute(!save.mute); $('sound').blur(); };
  $('pause').onclick = () => (paused ? resume() : pause());
  $('m-resume').onclick = $('e-doors').onclick = resume;
  $('m-restart').onclick = () => { resume(); enter(S.def); };
  $('m-doors').onclick = () => { resume(); go(toHub); };
  $('m-open').onclick = () => { save.open = true; store(); resume(); };
  $('m-reset').onclick = () => {
    if (!armed) { armed = true; $('m-reset').textContent = 'Press again to erase it all'; return; }
    save = Object.assign(fresh(), { mute: save.mute }); store(); resume(); go(() => { world = 0; mode = 'hub'; toHub(); });
  };

  // --- effects
  function burst(n, x, y, speed, up, lite) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
      fx.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up * S.g, r: 2 + Math.random() * 3.5, life: 0.35 + Math.random() * 0.35, lite });
    }
  }
  function react(name) {
    Sound.play(name);
    const x = S.x + 6, y = S.y + 9, foot = S.g > 0 ? S.y + 18 : S.y;
    if (name === 'die') {
      save.deaths++; store(); paint(); shake = 7;
      burst(22, x, Math.max(0, Math.min(350, y)), 230, 60);
      if (S.why !== 'fall') { fx.marks.push({ x, y }); if (fx.marks.length > 14) fx.marks.shift(); }
    } else if (name === 'thud') shake = Math.max(shake, 5);
    else if (name === 'rumble') shake = Math.max(shake, 2.5);
    else if (name === 'land') { fx.squash = 1; burst(3, x, foot, 45, 20); }
    else if (name === 'jump') burst(3, x, foot, 45, 0);
    else if (name === 'win') burst(12, x, y, 130, 50, true);
  }

  function tick() {
    clock += DT;
    if (wipe) {
      wipe.t += DT;
      if (!wipe.half && wipe.t >= 0.3) { wipe.half = true; wipe.fn(); fx.irisColor = pal.wall; }
      fx.iris = wipe.half ? Math.min(1, (wipe.t - 0.3) / 0.35) : Math.max(0, 1 - wipe.t / 0.3);
      if (wipe.t >= 0.65) { wipe = null; fx.iris = 1; }
    }
    const inp = read();
    if (wipe && !wipe.half) { inp.l = inp.r = inp.j = false; }
    if (mode === 'hub') {
      if (inp.j && !jumpWas && nearDoor() >= 0 && !wipe) { tryDoor(nearDoor()); inp.j = false; pad.j = false; JUMP.forEach(k => down.delete(k)); }
    } else if (!S.won) save.time += DT;
    jumpWas = inp.j;
    if (!(wipe && !wipe.half && mode === 'hub')) {
      step(S, inp);
      for (const n of S.ev) react(n);
    }
    if (S.dead && S.t - S.dead > 0.5 && !wipe) { const m = fx.marks; enter(S.def); fx.marks = m; S.held = inp.j; }
    if (S.won && S.t - S.won > 0.22 && !wipe) finished();
    for (const b of fx.bits) { b.vy += 700 * S.g * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.life -= DT; }
    if (fx.bits.length) fx.bits = fx.bits.filter(b => b.life > 0);
    fx.squash = Math.max(0, fx.squash - DT * 8); shake = Math.max(0, shake - DT * 26);
    if (clock > blinkAt) { fx.blink = clock < blinkAt + 0.12; if (!fx.blink) blinkAt = clock + 1.5 + Math.random() * 3; }
  }

  function resize() {
    const vw = innerWidth, vh = innerHeight;
    document.body.classList.toggle('touch', touch);
    const tall = touch && vh > vw;
    fx.dpr = Math.min(2.5, devicePixelRatio || 1);
    cv.width = Math.round(vw * fx.dpr); cv.height = Math.round(vh * fx.dpr);
    view = fit(vw, vh, tall ? 230 : 0);
  }
  addEventListener('resize', resize);

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (!paused) { acc += dt; while (acc >= DT) { tick(); acc -= DT; if (paused) break; } }
    const k = calm.matches ? 0 : shake * view.s;
    fx.shx = (Math.random() - 0.5) * k; fx.shy = (Math.random() - 0.5) * k;
    scene(ctx, view, S, pal, fx);
    requestAnimationFrame(frame);
  }

  function start(d) {
    resize(); setMute(save.mute);
    if (d && d.play && WORLDS[d.w] && WORLDS[d.w].levels[d.l]) toRoom(d.w, d.l); else toHub();
    requestAnimationFrame(frame);
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ play: mode === 'play', w: world, l: level }));
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});

  // Handy in the console: Game.room(4, 0) jumps to room 5-1.
  window.Game = { room: toRoom, get state() { return S; }, get where() { return { mode, world, level }; }, unlock() { save.open = true; }, press(l, r, j) { pad.l = l; pad.r = r; pad.j = j; } };
})();
