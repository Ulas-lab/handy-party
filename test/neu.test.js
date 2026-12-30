const test = require('node:test'), assert = require('node:assert'), { make, rng } = require('./setup');
const NEW = ['crash', 'hockey', 'sumo', 'jagd', 'lava'];
for (const id of NEW) for (const n of [2, 3, 4]) test(`${id}: ${n} Zufallsspieler spielen bis zum Ende`, () => {
  const g = make(id, n, n * 7), r = rng(n); let t = 0, big = 0; const { W, H } = Games[id].client;
  while (!g.done && t < 1500) {
    for (const p of g.ids) if (r() < 0.15) g.input(p, { d: Math.floor(r() * (id === 'crash' ? 5 : 33)) - 1, b: r() < 0.4 ? 1 : 0 });
    g.step(0.025); t += 0.025; const s = g.takeSnap();
    if (s) { const txt = JSON.stringify(s); big = Math.max(big, txt.length); assert(!txt.includes('null'), txt); for (const p of s.p) assert(p[1] >= -0.5 && p[1] <= W + 0.5 && (id === 'lava' || p[2] >= -0.5 && p[2] <= H + 0.5), 'in der Arena: ' + p); }
  }
  assert(g.done); assert(big < 1500, 'Spielstand klein: ' + big); assert(JSON.stringify(g.map()).length < 12000);
  assert(Object.values(g.scores).every(s => Number.isInteger(s) && s % 10 === 0));
});
test('Crash: mit Schwung über Wand und Decke, ohne Schwung rollt man zurück', () => {
  const g = make('crash'); g.start(); g.spec.bahn(0); const s = g.spec, a = s.cars[1], b = s.cars[2]; Object.assign(b, { x: 3.2 }); Object.assign(a, { x: 5.5 });
  g.input(1, { d: 1 }); let top = false; for (let i = 0; i < 160 && !top; i++) { b.x = 3.2; b.v = 0; g.step(0.025); top = a.mode === 0 && a.y < 1 && a.x < Crashbahn.W * 0.72; } assert(top, 'fährt über die Decke'); assert(Math.abs(Math.abs(a.a) - Math.PI) < 0.1);
  const h = make('crash'); h.start(); h.spec.bahn(0); const c = h.spec.cars[1]; Object.assign(h.spec.cars[2], { x: 3.2 }); Object.assign(c, { x: Crashbahn.W - 3.7 * Crashbahn.K, v: 3 }); h.input(1, { d: 1 }); let min = 9; for (let i = 0; i < 60; i++) { h.step(0.025); min = Math.min(min, c.y); } assert(min > 3, 'kommt nicht bis oben: ' + min);
});
test('Crash: Abstürzen von der Decke, Aufschaukeln rettet, Liegenbleiben scheidet aus', () => {
  const g = make('crash'); g.start(); g.spec.bahn(0); const a = g.spec.cars[1]; Object.assign(a, { x: 9, y: 9.23, mode: 2, a: Math.PI, lie: 3, swing: 0, last: 0 });
  for (let i = 0; i < 12 && a.mode === 2; i++) { g.input(1, { d: i % 2 ? 1 : 3 }); g.run(0.15); } assert.equal(a.mode, 1); g.input(1, { d: -1 }); g.run(1.6); assert.equal(a.mode, 0, 'steht wieder');
  Object.assign(a, { mode: 2, a: Math.PI, lie: 1, swing: 0 }); g.run(1.1); assert.equal(g.phase, 'end'); assert.equal(g.winner, 2);
  const h = make('crash'); h.start(); h.spec.bahn(0); const c = h.spec.cars[1]; Object.assign(c, { x: 9, y: 0.77, v: 2 }); h.run(0.1); assert.equal(c.mode, 1);
});
test('Crash: der Schnellere wirft den Langsameren hoch', () => {
  const g = make('crash'); g.start(); g.spec.bahn(0); const [a, b] = [g.spec.cars[1], g.spec.cars[2]]; Object.assign(a, { x: 7, v: 9, d: 1 }); Object.assign(b, { x: 9, v: 0 });
  g.run(0.2); assert.equal(b.mode, 1); assert.equal(a.mode, 0); assert(b.vx > 1);
});
test('Hockey: Gegentor kostet ein Leben, Schild hält, ohne Leben ist Schluss; Menschen sitzen links und rechts', () => {
  const g = make('hockey'); g.start(); const s = g.spec, shoot = () => { Object.assign(s.men[1], { x: 7, y: 1.2 }); s.pucks.length = 0; s.pucks.push({ i: 99, x: 2, y: 5, vx: -8, vy: 0, wait: 0 }); g.run(0.4); };
  shoot(); assert.equal(s.men[1].lives, 2); s.men[1].shield = true; shoot(); assert.equal(s.men[1].lives, 2); shoot(); shoot(); assert.equal(g.winner, 2);
  assert.deepEqual(make('hockey', 4, 1, {}, { 1: 1, 2: 1 }).spec.slot, { 3: 0, 4: 1, 1: 2, 2: 3 });
});
test('Hockey: Puck bleibt im Feld, auch zwischen Schläger und Wand', () => {
  const g = make('hockey', 2, 5); g.start(); const s = g.spec; for (let i = 0; i < 1200 && g.phase === 'play'; i++) { const p = s.pucks[0]; if (p) g.input(1, { d: (Math.round(Math.atan2(p.y - s.men[1].y, p.x - s.men[1].x) / 6.2832 * 32) + 32) % 32, b: i % 40 ? 0 : 1 }); g.step(0.025); for (const p of s.pucks) assert(p.y > 0 && p.y < 10 && p.x > -0.8 && p.x < 15.8, JSON.stringify(p)); }
});
test('Sumo: Rammstoß schiebt, neben der Plattform fällt man', () => {
  const g = make('sumo'); g.start(); const [a, b] = [g.spec.men[1], g.spec.men[2]]; Object.assign(a, { x: 6.1, y: 5, vx: 0, vy: 0 }); Object.assign(b, { x: 7.5, y: 5, vx: 0, vy: 0 });
  g.input(1, { d: 0, b: 1 }); g.run(0.3); assert(b.vx > 2 && b.vx > a.vx); Object.assign(b, { x: 14.8, y: 1 }); g.run(0.2); assert.equal(g.winner, 1);
});
test('Weltraum: Laser trifft, Schild hält, Schwarzes Loch verschlingt', () => {
  const g = make('jagd'); g.start(); const s = g.spec, [a, b] = [s.ships[1], s.ships[2]]; s.rocks.length = 0;
  Object.assign(a, { x: 3, y: 1.5, a: 0, vx: 0, vy: 0 }); Object.assign(b, { x: 7, y: 1.5, vx: 0, vy: 0, safe: 0 }); g.input(1, { b: 1 }); g.input(1, { b: 0 }); g.run(0.5); assert.equal(b.hp, 4);
  Object.assign(b, { x: 9, y: 4.5 }); g.run(0.1); assert.equal(g.winner, 1);
});
test('Lava: Sprung landet auf Plattform, brüchige bricht, Lava tötet, drei Münzen retten', () => {
  const g = make('lava'); g.start(); const s = g.spec, a = s.men[1], b = s.men[2]; s.plats[1] = [2, 4, 2, 1, 0]; for (const p of s.plats.slice(2)) p[4] = 0; Object.assign(a, { x: 2, y: 2 }); Object.assign(b, { x: 8 });
  g.input(1, { b: 1 }); g.input(1, { b: 0 }); g.run(0.9); assert.equal(a.on, 1); g.run(0.8); assert.notEqual(a.on, 1);
  Object.assign(b, { on: -1, y: s.cam + 0.9, save: true }); g.run(0.05); assert.equal(b.save, false); assert(b.vy > 10); Object.assign(b, { on: -1, y: s.cam + 0.5, vy: 0 }); g.run(0.05); assert.equal(g.winner, 1);
});
test('Lava: jede Plattform ist von der vorigen aus erreichbar', () => { for (let k = 0; k < 20; k++) { const p = make('lava', 2, k).spec.plats, rows = []; for (const q of p) { const r = rows[rows.length - 1]; r && r[0][1] === q[1] ? r.push(q) : rows.push([q]); }
  for (let i = 1; i < rows.length; i++) { assert(rows[i][0][1] - rows[i - 1][0][1] < 2.6); assert(rows[i].some(q => rows[i - 1].some(o => Math.abs(q[0] - o[0]) - (q[2] + o[2]) / 2 < 2.6))); } } });
