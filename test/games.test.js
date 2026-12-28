const test = require('node:test'), assert = require('node:assert'), { make, rng } = require('./setup');

for (const id of ['tron', 'tanks', 'bombs']) for (const n of [2, 5, 8]) test(`${id}: ${n} Zufallsspieler spielen bis zum Ende`, () => {
  const g = make(id, n, n * 7), r = rng(n); let t = 0, big = 0, rounds = 0;
  while (!g.done && t < 1200) {
    for (const p of g.ids) if (r() < 0.15) g.input(p, { d: Math.floor(r() * (id === 'tanks' ? 33 : 5)) - 1, b: r() < 0.4 ? 1 : 0 });
    g.step(0.025); t += 0.025; rounds = g.round;
    const s = g.takeSnap(); if (s) big = Math.max(big, JSON.stringify(s).length);
    if (id === 'tanks') for (const p of g.alive) { const k = g.spec.tanks[p]; assert(k.x > 0 && k.x < 14 && k.y > 0 && k.y < 8, 'Panzer in der Arena'); }
    if (id === 'bombs') for (const p of g.alive) { const k = g.spec.men[p], c = g.spec.grid[Math.round(k.y) * 13 + Math.round(k.x)]; assert(c !== 1 && c !== 2, 'Figur steckt in Wand'); }
  }
  assert(g.done, 'Spiel endet'); assert.equal(rounds, 5);
  assert(big < 2500, 'Spielstand klein: ' + big); assert(JSON.stringify(g.map()).length < 20000);
  assert(Object.values(g.scores).every(s => Number.isInteger(s) && s % 10 === 0));
});

test('Match: Sieger bekommt Überlebens- und Siegpunkte, Getrennte scheiden aus', () => {
  const off = {}, g = make('tanks', 3, 1, off); g.start(); assert.equal(g.phase, 'play');
  off[2] = 6000; g.run(0.05); assert(!g.alive.has(2)); assert.equal(g.scores[1], 10);
  off[3] = 6000; g.run(0.05); assert.equal(g.phase, 'end'); assert.equal(g.winner, 1); assert.equal(g.scores[1], 30);
});
test('Match: endet, wenn dauerhaft nur noch einer verbunden ist', () => { const g = make('tron', 2, 1, { 2: 100 }); g.run(21); assert(g.done); });

test('Tron: keine Wende um 180 Grad, Wand und Spur sind tödlich, Turbo doppelt so schnell', () => {
  const g = make('tron'); g.run(3.05); const [a, b] = [g.spec.bikes[1], g.spec.bikes[2]];
  Object.assign(a, { x: 5, y: 20, d: 1 }); Object.assign(b, { x: 5, y: 40, d: 1 });
  g.input(1, { d: 3 }); g.input(2, { b: 1 }); g.run(0.45);
  assert.equal(a.d, 1); assert(b.x - 5 >= 2 * (a.x - 5) - 1 && b.x > a.x);
  g.spec.grid.fill(3, 20 * 40, 21 * 40); g.run(0.1); assert.equal(g.phase, 'end'); assert.equal(g.winner, 2);
});
test('Tron: frontal auf dasselbe Feld ist unentschieden', () => {
  const g = make('tron'); g.run(3.05);
  Object.assign(g.spec.bikes[1], { x: 10, y: 20, d: 1 }); Object.assign(g.spec.bikes[2], { x: 12, y: 20, d: 3 });
  g.run(0.1); assert.equal(g.phase, 'end'); assert.equal(g.winner, null);
});
test('Panzer: Schuss prallt ab und trifft; Schild fängt einen Treffer', () => {
  const g = make('tanks'); g.start(); const s = g.spec; s.walls.splice(0, s.walls.length - 4);
  Object.assign(s.tanks[1], { x: 12, y: 4.5, a: 0 }); Object.assign(s.tanks[2], { x: 9, y: 4.5, shield: true });
  g.input(1, { b: 1 }); g.input(1, { b: 0 }); g.run(0.1); assert.equal(s.shots.length, 1);
  s.tanks[1].y = 1; g.run(2.5); assert.equal(s.tanks[2].shield, false); assert.equal(s.tanks[2].hp, 3); assert.equal(s.shots.length, 0);
});
test('Bomben: sprengt Kiste, Säule schützt, Kettenreaktion, eigene Bombe tötet', () => {
  const g = make('bombs'); g.run(3.05); const s = g.spec; s.grid.fill(0); s.grid[2] = 2; s.grid[1 * 13 + 1] = 1;
  Object.assign(s.men[1], { x: 0, y: 0 }); Object.assign(s.men[2], { x: 12, y: 16 });
  g.input(1, { b: 1 }); g.run(0.05); assert.equal(s.bombs.length, 1);
  s.bombs.push({ x: 0, y: 2, own: 2, r: 2, t: 99 }); g.input(1, { d: 1 }); g.run(0.2); assert(s.men[1].x > 0.4);
  Object.assign(s.men[1], { x: 0, y: 1, d: -1 }); g.run(2.1);
  assert.notEqual(s.grid[2], 2); assert.equal(s.bombs.length, 0); assert.equal(g.winner, 2);
});
test('Bomben: Bombe versperrt den Weg, um Ecken wird geführt', () => {
  const g = make('bombs'); g.run(3.05); const s = g.spec; s.grid.fill(0); s.grid[13 + 1] = 1;
  s.bombs.push({ x: 4, y: 0, own: 2, r: 1, t: 99 }); Object.assign(s.men[1], { x: 1.3, y: 0 });
  g.input(1, { d: 2 }); g.run(1); assert.equal(s.men[1].x, 2); assert(s.men[1].y > 1);
  Object.assign(s.men[1], { x: 2, y: 0 }); g.input(1, { d: 1 }); g.run(1.5); assert.equal(s.men[1].x, 3);
});
test('Stick gilt über den Rundenwechsel, Funkabriss lässt los, Knopf im Countdown zählt nicht', () => {
  const off = {}, g = make('bombs', 2, 1, off); g.input(1, { b: 1 }); g.run(3.1); assert.equal(g.spec.bombs.length, 0);
  g.kill(1); g.run(0.05); assert.equal(g.phase, 'end'); g.input(1, { d: 2 }); g.run(3.1); assert.equal(g.round, 2); assert.equal(g.spec.men[1].d, 2);
  off[1] = 100; g.run(0.05); assert.equal(g.spec.men[1].d, -1);
});
