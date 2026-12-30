const test = require('node:test'), assert = require('node:assert'), { make, rng } = require('./setup');
const { BAHNEN, wand, boden, W, H, K, KX } = Crashbahn;
const los = (n, b, seed = 3) => { const g = make('crash', n, seed); g.start(); g.spec.bahn(b); return g; };
test('Bahnen: jede hat Namen, Tipp und einen freien Startplatz auf den Rädern', () => {
  assert.equal(BAHNEN.length, 8); assert.equal(new Set(BAHNEN.map(b => b.name)).size, 8);
  for (const b of BAHNEN) { assert(b.tip); for (const x of [3.2 * KX, 3.6 * KX, 6.6 * KX, W / 2, W - 6.6 * KX, W - 3.6 * KX, W - 3.2 * KX]) { const q = wand(b, x, boden(b, x)); assert(Math.abs(q.d - 0.42) < 0.03, b.name + ' ' + x + ': ' + q.d); assert(q.ny < -0.5, b.name + ' ' + x + ' steht'); } }
});
test('Fünf Runden bringen fünf verschiedene Bahnen, alle kommen dran', () => {
  const alle = new Set(); for (let k = 1; k < 9; k++) { const g = make('crash', 2, k, {}, { 1: 1, 2: 1 }), da = []; let r = 0; for (let t = 0; !g.done && t < 40000; t++) { if (g.round !== r) { r = g.round; da.push(g.map().nr); } g.step(0.025); } assert(g.done); assert.equal(da.length, 5); assert.equal(new Set(da).size, 5); da.forEach(n => alle.add(n)); } assert.equal(alle.size, 8);
});
BAHNEN.forEach((B, b) => {
  test(B.name + ': niemand verlässt die Bahn oder steckt fest', () => {
    for (const seed of [1, 2, 3]) { const g = los(4, b, seed), r = rng(seed); for (let i = 0; i < 2400 && g.phase === 'play'; i++) { for (const p of g.ids) if (r() < 0.12) g.input(p, { d: [-1, 1, 3][Math.floor(r() * 3)] }); g.step(0.025); for (const id of g.alive) { const c = g.spec.cars[id]; assert(!c.out && Number.isFinite(c.x + c.y + c.a + c.v), 'Zahl'); assert(wand(B, c.x, c.y).d > -0.1, B.name + ' draußen ' + c.x + ',' + c.y); } } assert(!/null|NaN/.test(JSON.stringify(g.spec.snap()))); }
  });
  test(B.name + ': mit Schwung geht es über die Decke', () => {
    const g = los(2, b), a = g.spec.cars[1]; g.spec.cars[2].out = true; let d = 1, st = 0, oben = 0;
    for (let i = 0; i < 1600 && !oben && g.phase === 'play'; i++) { if (a.mode === 0) { st = Math.abs(a.v) < 1 ? st + 1 : 0; if (st > 12) { d = 4 - d; st = -20; } g.input(1, { d }); } else if (a.mode === 1) { const n = wand(B, a.x, a.y), o = Kit.turn(Math.atan2(n.nx, -n.ny) - a.a); g.input(1, { d: Math.abs(o) < 0.4 ? -1 : o > 0 ? 1 : 3 }); } else g.input(1, { d: i % 7 ? -1 : a.last === 1 ? 3 : 1 }); g.step(0.025); if (a.mode === 0 && a.y < H * 0.4 && wand(B, a.x, a.y).ny > 0.9) oben = 1; } assert(oben);
  });
});
test('Mond: weniger Schwerkraft, Flipper: Kugel schleudert, Hügel: schnell abheben, langsam rollen', () => {
  const fall = b => { const g = los(2, b), a = g.spec.cars[1]; Object.assign(a, { x: 3, y: 3, mode: 1, vx: 0, vy: 0, a: 0 }); g.run(0.4); return a.y; }; assert(fall(4) < fall(0) - 0.3);
  const g = los(2, 7), a = g.spec.cars[1]; Object.assign(a, { x: 5 * KX, y: 4.2 * K - 1.6, mode: 1, vx: 0, vy: 2, a: 0 }); g.run(0.3); assert(a.vy < -1, 'nach oben: ' + a.vy);
  for (const [v, luft] of [[10, true], [2.5, false]]) { const h = los(2, 1), c = h.spec.cars[1]; h.spec.cars[2].out = true; Object.assign(c, { x: 4.9 * KX, y: 8.4 * K, v: v * Math.sqrt(K) }); let oben = false; for (let i = 0; i < 14; i++) { h.step(0.025); oben = oben || c.mode === 1; } assert.equal(oben, luft, 'Tempo ' + v); }
});
test('Aufrappeln: gemächliches Tippen reicht, das Auto landet auf den Rädern und ist kurz geschützt', () => {
  BAHNEN.forEach((B, b) => {
    const g = los(2, b), a = g.spec.cars[1], z = g.spec.cars[2]; z.out = true; Object.assign(a, { mode: 2, lie: 3, falls: 1, swing: 0, last: 0, v: 0 });
    let d = 1, da = 0; for (let i = 0; i < 400 && !da; i++) { if (a.mode === 2 && i % 11 === 0) { g.input(1, { d }); d = 4 - d; } g.spec.sim(0.025); assert(!a.out, B.name + ': nicht hochgekommen'); if (a.mode === 0) da = 1; }
    assert(da, B.name + ': steht wieder'); assert(a.safe > 0.5, B.name + ': Schutz ' + a.safe); assert.equal(g.spec.snap().p[0][8], 2);
    z.out = false; a.v = 0; a.d = -1; Object.assign(z, { x: a.x + 1.2, y: a.y, v: -9, mode: 0, safe: 0 }); g.spec.sim(0.025); assert.equal(a.mode, 0, B.name + ': Rempler prallt ab');
  });
});
// ---------- Items und Fahrzeuge ----------
const platz = (n = 2) => { const g = los(n, 0); for (const id of g.ids) Object.assign(g.spec.cars[id], { safe: 0, v: 0, d: -1, x: 3 * KX + id * 4, y: boden(BAHNEN[0], 3 * KX + id * 4), art: 0, face: 1, a: 0 }); return g; };
test('Items: selten, jede Sorte einmal je Runde, verrückte erst später', () => {
  const ab = {}; for (let s = 1; s <= 25; s++) { const g = make('crash', 4, s, {}, { 1: 1, 2: 1, 3: 1, 4: 1 }); let da = [], r = 0, alt = 0;
    for (let i = 0; !g.done && i < 40000; i++) { g.step(0.025); if (g.round !== r) { r = g.round; da = []; alt = 0; } const n = g.spec.items; if (n.length > alt) { const k = n[n.length - 1].k; assert(g.time > 6.9, 'nicht gleich am Anfang'); assert(!da.includes(k)); da.push(k); ab[k] = Math.min(ab[k] || 9, r); assert(da.length <= (r < 4 ? 2 : 3), r + ': ' + da); } alt = n.length; } assert(g.done); }
  assert.deepEqual(ab, { 0: 1, 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 3, 7: 4 });
});
test('Riesenauto: wächst, wirft andere um und bleibt selbst stehen', () => {
  const g = platz(), a = g.spec.cars[1], b = g.spec.cars[2]; g.spec.nimm(1, 3); for (let i = 0; i < 24; i++) { b.v = 0; g.spec.sim(0.025); } assert(a.s > 1.6); Object.assign(b, { x: a.x + 2, v: -12 }); a.v = 0;
  for (let i = 0; i < 6; i++) g.spec.sim(0.025); assert.equal(a.mode, 0); assert.notEqual(b.mode, 0); for (let i = 0; i < 300; i++) g.spec.sim(0.025); assert(Math.abs(a.s - 1) < 0.05, 'schrumpft zurück');
});
test('Schrumpfstrahl trifft nur die anderen', () => { const g = platz(3); g.spec.nimm(1, 5); g.spec.sim(0.025); const c = g.spec.cars; assert.equal(c[1].klein, 0); assert(c[2].klein > 0 && c[3].klein > 0); });
test('Boxhandschuh schlägt nur nach vorn und nur einmal', () => {
  const g = platz(), a = g.spec.cars[1], b = g.spec.cars[2]; g.spec.nimm(1, 4); a.face = -1; b.x = a.x + 2.5; g.spec.sim(0.025); assert.equal(b.mode, 0, 'hinten passiert nichts'); a.face = 1; a.v = 0; g.spec.sim(0.025); assert.equal(b.mode, 1); assert.equal(a.faust, 0);
});
test('Bananen: drei Schalen, andere rutschen aus, Schild schützt', () => {
  const g = platz(), a = g.spec.cars[1], b = g.spec.cars[2]; g.spec.cars[2].out = true; g.spec.nimm(1, 2); a.d = 1; let most = 0; for (let i = 0; i < 70; i++) { g.spec.sim(0.025); most = Math.max(most, g.spec.schalen.length); } assert.equal(most, 3); a.out = true; b.out = false;
  const leg = () => { g.spec.schalen.length = 0; g.spec.schalen.push({ x: b.x, y: b.y + 0.25, a: 0, von: 1, alt: 0 }); }; Object.assign(b, { mode: 0, safe: 0, shield: true, v: 0 }); leg(); g.spec.sim(0.025); assert.equal(b.mode, 0); assert(!b.shield); b.safe = 0; leg(); g.spec.sim(0.025); assert.equal(b.mode, 1);
});
test('Heiße Bombe: springt beim Rempeln über und knallt nach sieben Sekunden', () => {
  const g = platz(), a = g.spec.cars[1], b = g.spec.cars[2]; g.spec.nimm(1, 6); for (let i = 0; i < 40; i++) g.spec.sim(0.025); Object.assign(b, { x: a.x + 1.2, v: -3 }); g.spec.sim(0.025); assert.equal(a.bombe, 0); assert(b.bombe > 5);
  g.events.length = 0; a.out = true; b.d = -1; for (let i = 0; i < 260; i++) g.spec.sim(0.025); assert.equal(b.bombe, 0); assert(g.events.some(e => e[0] === 'boom'));
});
test('Kopfüber-Welt: erst Warnung, dann fallen alle an die Decke und wieder zurück, auf den Rädern', () => {
  BAHNEN.forEach((B, k) => { const g = los(2, k), a = g.spec.cars[1], z = g.spec.cars[2]; z.out = true; a.d = -1; const y0 = a.y; g.spec.nimm(1, 7); for (let i = 0; i < 36; i++) { a.v = 0; g.spec.sim(0.025); } assert(a.y > y0 - 1, B.name + ' Warnung'); let oben = 9;
    for (let i = 0; i < 320; i++) { g.spec.sim(0.025); if (g.spec.welt > 0) oben = Math.min(oben, a.y); } assert.equal(g.spec.welt, 0); assert(oben < H * 0.45, B.name + ' oben ' + oben); assert(a.y > H * 0.5, B.name + ' unten ' + a.y); assert(!a.out); assert.equal(a.falls, 0, B.name + ' aufs Dach'); });
});
test('Fahrzeugwahl: gilt nur vor Runde 1, startet schneller, wenn alle fertig sind', () => {
  const g = make('crash', 2, 3); assert(g.clock > 11); g.input(1, { h: 3 }); g.input(2, { h: 99 }); assert.equal(g.map().autos[1], 3); assert.equal(g.map().autos[2], 0); assert(g.clock > 11); g.input(2, { h: 4, vor: 1 }); assert.deepEqual(g.map().fertig, [1]); g.input(2, { h: 1 }); assert(g.clock <= 4);
  g.start(); g.input(1, { h: 0 }); assert.equal(g.spec.cars[1].art, 3); assert.equal(g.spec.cars[2].art, 1);
});
test('Sehr volles Chaos: mit allen Items bleibt jedes Auto in der Bahn', () => {
  BAHNEN.forEach((B, k) => { const g = los(4, k), r = rng(k + 1); for (let i = 0; i < 1500 && g.phase === 'play'; i++) { if (i % 60 === 0) g.spec.nimm(1 + Math.floor(r() * 4), Math.floor(r() * 8)); for (const p of g.ids) if (r() < 0.12) g.input(p, { d: [-1, 1, 3][Math.floor(r() * 3)] }); g.step(0.025); for (const id of g.alive) { const c = g.spec.cars[id]; assert(Number.isFinite(c.x + c.y + c.v + c.a), B.name); assert(c.x > -0.5 && c.x < W + 0.5 && c.y > -0.5 && c.y < H + 0.5, B.name + ` ${c.x} ${c.y}`); } } });
});
