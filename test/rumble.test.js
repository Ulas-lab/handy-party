const test = require('node:test'), assert = require('node:assert'), { make, rng } = require('./setup');
for (const n of [2, 3, 4]) test(`Rumble: ${n} Zufallsspieler spielen bis zum Ende`, () => {
  const g = make('rumble', n, n * 7), r = rng(n); let t = 0, big = 0;
  while (!g.done && t < 1500) { for (const p of g.ids) if (r() < 0.15) g.input(p, { d: Math.floor(r() * 33) - 1, b: r() < 0.4 ? 1 : 0, j: r() < 0.3 ? 1 : 0, s: r() < 0.2 ? 1 : 0 }); g.step(0.025); t += 0.025; const s = g.takeSnap(); if (s) { const txt = JSON.stringify(s); big = Math.max(big, txt.length); assert(!txt.includes('null'), txt); } }
  assert(g.done); assert(big < 1200, 'klein: ' + big);
});
test('Rumble: Niemand tut etwas, der Meteoritenregen beendet die Runde trotzdem', () => { const g = make('rumble'); g.start(); let t = 0; while (g.phase === 'play' && t < 400) { g.step(0.025); t += 0.025; } assert(g.phase === 'end' && t < 220, 'nach ' + t); });
const duel = () => { const g = make('rumble'); g.start(); const [a, b] = [g.spec.men[1], g.spec.men[2]]; Object.assign(a, { x: 15, face: 1 }); Object.assign(b, { x: 16.3, face: -1 }); return [g, a, b]; };
test('Rumble: Schlag trifft einmal, mehr Prozent heißt weiterer Flug, Schild hält', () => {
  let [g, a, b] = duel(); g.input(1, { b: 1 }); g.input(1, { b: 0 }); g.run(0.2); assert.equal(b.dmg, 6); const v0 = b.vx; assert(v0 > 2);
  [g, a, b] = duel(); b.dmg = 120; g.input(1, { b: 1 }); g.input(1, { b: 0 }); g.run(0.2); assert(b.vx > v0 * 1.7);
  [g, a, b] = duel(); b.shield = true; g.input(1, { b: 1 }); g.run(0.2); assert.equal(b.dmg, 0); assert(!b.shield);
});
test('Rumble: gehalten lädt auf, losgelassen fliegt der Gegner bei hohen Prozent raus und verliert ein Leben', () => {
  const [g, a, b] = duel(); g.input(1, { b: 1 }); g.run(1.1); assert(a.load > 0.5); Object.assign(b, { x: a.x + 1.4, y: 12.5, vx: 0, vy: 0, on: 0, dmg: 170, stun: 0 }); g.input(1, { b: 0 }); g.run(1.6); assert.equal(b.lives, 2); assert(b.dmg < 20); assert(b.safe > 0);
});
test('Rumble: Doppelsprung erreicht höhere Plattformen, Spezial rettet neben der Arena, Runterdrücken fällt durch', () => {
  let [g, a, b] = duel(); a.x = 7; g.input(1, { j: 1 }); g.run(0.9); assert.equal(a.on, 1); g.input(1, { d: 8 }); g.run(0.6); assert.equal(a.on, 0);
  g.input(1, { d: -1 }); g.input(1, { j: 1 }); g.run(0.35); g.input(1, { j: 1 }); g.run(0.1); assert.equal(a.jumps, 0); g.input(1, { j: 1 }); assert.equal(a.jumps, 0);
  Object.assign(a, { x: 2.5, y: 14, vx: 0, vy: 5, on: -1, jumps: 0, boost: true }); g.input(1, { d: 0 }); g.input(1, { s: 1 }); g.run(1); assert.equal(a.on, 0); assert.equal(a.lives, 3);
});
