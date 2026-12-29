const test = require('node:test'), assert = require('node:assert'), { make, rng } = require('./setup');
const lone = (round = 1) => { const g = make('kart', 2); while (g.round < round || g.phase !== 'play') { if (g.phase === 'play') { for (const id in g.spec.karts) g.spec.karts[id].place = 1; } g.step(0.025); } return [g, g.spec, g.spec.karts, g.spec.track]; };
const put = (T, t, p, off = 0, v = 0) => { const q = T.at(p, off); Object.assign(t, { x: q[0], y: q[1], a: q[2], p, off, rest: 0, vx: Math.cos(q[2]) * v, vy: Math.sin(q[2]) * v, want: q[2], lenk: null, spin: 0, fall: 0, safe: 0 }); };
for (const n of [2, 3, 4]) test(`Karts: ${n} Zufallsspieler fahren alle vier Strecken bis zum Ende`, () => {
  const g = make('kart', n, n * 3), r = rng(n), seen = new Set(); let t = 0, big = 0;
  while (!g.done && t < 1500) { seen.add(g.map().track); assert.equal(Object.keys(g.spec.karts).length, 4); for (const p of g.ids) if (r() < 0.08) g.input(p, { d: Math.floor(r() * 33) - 1, b: r() < 0.3 ? 1 : 0, j: r() < 0.4 ? 1 : 0 }); g.step(0.025); t += 0.025; const s = g.takeSnap(); if (s) { const txt = JSON.stringify(s); big = Math.max(big, txt.length); assert(!/null|NaN/.test(txt), txt); } }
  assert(g.done); assert.equal(seen.size, 4); assert(big < 900, 'klein: ' + big);
});
test('Strecken: überall breit genug, Kurven nicht zu eng, Abschnitte berühren sich nicht', () => {
  for (const T of KartTracks) { assert(T.half * 2 > 5 * 0.95, 'fünf Karts nebeneinander'); for (let i = 0; i < T.N; i++) { assert(Math.abs(T.bend[i]) < 1 / (T.half + 0.4), T.name + ' Kurve ' + i); for (let j = i + 40; j < Math.min(T.N, i + T.N - 40); j++) assert(Math.hypot(T.P[i][0] - T.P[j][0], T.P[i][1] - T.P[j][1]) > 2 * T.half + 2, T.name); } }
});
test('Drift lädt den Turbo, Loslassen zündet ihn, geradeaus lädt nichts', () => {
  const [g, s, k, T] = lone(), t = k[1]; const i = T.bend.findIndex((b, j) => j > 20 && Math.abs(b) > 0.12); put(T, t, i - 8, 0, 11); t.drift = true; for (let n = 0; n < 40; n++) { t.want = T.at(t.p + 9)[2]; g.step(0.025); } assert(t.charge > 0.4, 'geladen ' + t.charge); g.input(1, { j: 0 }); g.step(0.025); assert(t.boost > 0.4);
});
test('Items: Rakete trifft den Vordermann, Schild hält sie ab, Öl dreht, Blitz bremst nur die vorne', () => {
  const [g, s, k, T] = lone(), set = () => { put(T, k[1], 60); put(T, k[2], 74, 1); put(T, k[101], 20); put(T, k[102], 10); for (const o in k) Object.assign(k[o], { shield: 0, slow: 0, item: -1 }); g.step(0.025); };
  set(); k[1].item = 0; g.input(1, { b: 1 }); assert.equal(s.shots[0].to, 2); g.run(0.7); assert(k[2].spin > 0); assert.equal(k[1].item, -1);
  g.run(3); set(); k[2].shield = 5; k[1].item = 0; g.input(1, { b: 1 }); g.run(0.7); assert.equal(k[2].spin, 0); assert.equal(k[2].shield, 0);
  g.run(3); set(); k[1].item = 5; g.input(1, { b: 1 }); assert(k[2].slow > 0 && !k[101].slow && !k[1].slow);
  g.run(3); set(); k[2].item = 2; g.input(2, { b: 1 }); assert.equal(s.oils.length, 1); const o = s.oils[0]; Object.assign(k[1], { x: o.x, y: o.y, safe: 0 }); g.step(0.025); assert(k[1].spin > 0); g.step(0.025); assert.equal(s.oils.length, 0);
});
test('Bande hält auf, ohne Bande stürzt man ab und kommt zurück auf die Strecke', () => {
  let [g, s, k, T] = lone(1); put(T, k[1], 50, T.half - 0.6, 10); k[1].want = k[1].a + 1.2; g.run(0.5); assert(Math.abs(k[1].off) <= T.half - 0.4); assert(!k[1].fall);
  [g, s, k, T] = lone(3); assert.equal(T.edge, 'abgrund'); put(T, k[1], 50, T.half - 0.3, 10); k[1].want = k[1].a + 1.4; g.run(0.5); assert(k[1].fall > 0); g.run(1.4); assert.equal(k[1].fall, 0); assert(Math.abs(k[1].off) < T.half);
});
test('Ziel: Reihenfolge gibt Punkte, Rückwärtsfahren zählt keine Runde, nach dem Ersten läuft die Zeit ab', () => {
  const [g, s, k, T] = lone(); put(T, k[2], 3 * T.N - 3, 0, 11); put(T, k[1], 40, 0, 5); put(T, k[101], 30); put(T, k[102], 20); g.run(0.6); assert.equal(k[2].place, 1); assert.equal(g.scores[2], 40); assert.equal(g.phase, 'play'); g.run(15.2); assert.equal(g.phase, 'end'); assert.equal(g.winner, 2); assert.equal(s.result.length, 4); assert(g.scores[1] > 0);
  const [h, , q, U] = lone(); put(U, q[1], 2, 0, 11); q[1].a += Math.PI; q[1].vx *= -1; q[1].vy *= -1; q[1].want = q[1].a; h.run(1); assert(q[1].p < 0 && !q[1].place);
});
test('Lenken hinter dem Kart: links, rechts, Lenkhilfe folgt der Straße, Verbindungsabbruch lässt los', () => {
  const [g, s, k, T] = lone(), t = k[1], i = T.bend.findIndex((b, j) => j > 20 && Math.abs(b) < 0.01); for (const [l, sg] of [[8, 1], [-8, -1]]) { put(T, t, i, 0, 8); g.input(1, { l }); const a = t.a; g.run(0.2); assert(Kit.turn(t.a - a) * sg > 0.3, l + ': ' + Kit.turn(t.a - a)); }
  for (const l of [NaN, 'x', null, 99, -1e9]) { g.input(1, { l }); assert(Math.abs(t.lenk) <= 1); }
  const [h, , q, U] = lone(); put(U, q[1], 5, 0, 8); h.input(1, { l: 0 }); const from = q[1].p; h.run(20); assert(q[1].p - from > 250, 'ohne Lenken voran: ' + (q[1].p - from));
  const off = {}, o = make('kart', 2, 1, off); o.start(); o.input(1, { l: 8 }); off[1] = 1; o.step(0.025); assert.equal(o.spec.karts[1].lenk, 0);
});
for (const strecke of [1, 2, 3, 4]) test('Lenken wie ein Kind (grob, spät) schafft Strecke ' + strecke, () => {
  const [g, s, k, T] = lone(strecke), t = k[1]; let falls = 0, was = 0, zeit = 0; while (!t.place && g.phase === 'play' && zeit < 100) { if (Math.round(zeit * 40) % 8 === 0) { const q = T.at(t.p + 11, 0), d = Kit.turn(Math.atan2(q[1] - t.y, q[0] - t.x) - t.a); g.input(1, { l: Math.abs(d) < 0.12 ? 0 : Math.max(-8, Math.min(8, Math.round(d * 12))) }); } g.step(0.025); zeit += 0.025; if (t.fall && !was) falls++; was = t.fall; }
  assert(t.p > 1.5 * T.N, 'Runden ' + t.p / T.N); assert(falls <= 3, 'Stürze ' + falls);
});
