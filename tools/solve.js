// Proves every room can be finished: searches 0.1s button presses on the real engine, nearest-to-the-door first.
//   node tools/solve.js             all rooms (one process per world)
//   node tools/solve.js 3-4 5-1     some rooms
//   node tools/solve.js --json f    also write the winning inputs to a file
const { spawn } = require('child_process'), fs = require('fs');
require('../js/engine.js'); require('../js/levels.js');
const { create, clone, step } = globalThis.Engine, { WORLDS } = globalThis.Levels;
const HOLD = 12, LIMIT = 250000;
const MOVES = [[0, 1, 0], [0, 1, 1], [0, 0, 0], [0, 0, 1], [1, 0, 0], [1, 0, 1]].map(([l, r, j]) => ({ l, r, j }));

function key(S) {
  let k = `${S.x / 6 | 0},${S.y / 6 | 0},${Math.round(S.vx / 100)},${Math.round(S.vy / 100)},${S.held ? 1 : 0}${S.coy > 0 ? 1 : 0}${S.g}${S.inv}${S.rdir}|`;
  for (const t of S.trg) k += t >= 0 ? 1 : 0;
  for (const w of S.tw) k += `;${w.i}${w.k}${Math.round(S.ents[w.i][w.k] / 16)}${w.m === 'yoyo' ? ((S.t - w.t0) / w.d % 2 | 0) : ''}`;
  for (const e of S.ents) if (e.or) k += `;${Math.round(e.ph * 2.5) % 16}`; else if (e.chase) k += `;${Math.round(e.x / 12)}`;
  return k + '|' + S.q.length;
}

function solve(def) {
  const buckets = [], seen = new Set();
  let n = 0;
  const push = node => {
    const d = node.S.ents[def.idx.door], far = Math.hypot(d.x + 11 - node.S.x - 6, (d.y + 16 - node.S.y - 9) * 0.6);
    const p = Math.round(node.d + 1.3 * far / 15);
    (buckets[p] = buckets[p] || []).push(node);
  };
  push({ S: create(def), p: null, m: -1, d: 0 });
  for (let b = 0; b < buckets.length;) {
    if (!buckets[b] || !buckets[b].length) { b++; continue; }
    const node = buckets[b].pop();
    for (let m = 0; m < MOVES.length; m++) {
      const S = clone(node.S);
      for (let i = 0; i < HOLD && !S.dead && !S.won; i++) step(S, MOVES[m]);
      if (S.dead) continue;
      const child = { S, p: node, m, d: node.d + 1 };
      if (S.won) { const path = []; for (let c = child; c.p; c = c.p) path.unshift(c.m); return { path, t: S.t, n }; }
      const k = key(S);
      if (seen.has(k) || child.d > 250) continue;
      seen.add(k); push(child);
      if (++n > LIMIT) return { n };
    }
    node.S = null;
    while (b > 0 && buckets[b - 1] && buckets[b - 1].length) b--;
  }
  return { n };
}

function holdRight(def) {
  const S = create(def);
  for (let i = 0; i < 120 * 12 && !S.dead && !S.won; i++) step(S, { r: 1 });
  return S.won ? 'WINS' : S.dead ? `${S.why}@${Math.round(S.x)}` : 'stuck';
}

const args = process.argv.slice(2), only = args.filter(a => /^\d-\d$/.test(a));
const json = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;

if (only.length) {
  for (const name of only) {
    const [w, l] = name.split('-').map(Number), def = WORLDS[w - 1].levels[l - 1];
    const r = solve(def), walk = holdRight(def), ok = !!r.path && walk !== 'WINS';
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${def.title.padEnd(26)} ${(r.path ? r.t.toFixed(1) + 's' : 'NO ROUTE').padEnd(9)} ${String(r.n).padStart(6)} states   just walking: ${walk}`);
    if (args.includes('--paths')) console.log('PATH ' + name + ' ' + JSON.stringify(r.path || null));
  }
} else {
  Promise.all(WORLDS.map((w, wi) => new Promise(done => {
    let text = '';
    const p = spawn(process.execPath, ['--max-old-space-size=3000', __filename, '--paths', ...w.levels.map((_, li) => `${wi + 1}-${li + 1}`)]);
    p.stdout.on('data', d => { text += d; }); p.stderr.on('data', d => { text += d; }); p.on('close', () => done(text));
  }))).then(all => {
    const lines = all.join('').split('\n').filter(Boolean), paths = {};
    lines.filter(l => l.startsWith('PATH')).forEach(l => { const [, n, p] = l.split(' '); paths[n] = JSON.parse(p); });
    const shown = lines.filter(l => !l.startsWith('PATH'));
    console.log(shown.join('\n'));
    if (json) fs.writeFileSync(json, JSON.stringify(paths));
    const good = shown.filter(l => l.startsWith('ok')).length, total = WORLDS.reduce((s, w) => s + w.levels.length, 0);
    console.log(`${good} of ${total} rooms can be finished.`);
    process.exit(good === total ? 0 : 1);
  });
}
