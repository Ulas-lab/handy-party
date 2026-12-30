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
