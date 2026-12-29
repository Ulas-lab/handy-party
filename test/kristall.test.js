const test = require('node:test'), assert = require('node:assert'), { make, rng } = require('./setup');
const spiel = (n = 2, round = 1) => { const g = make('kristall', n); while (g.round < round || g.phase !== 'play') { if (g.phase === 'play') g.spec.left = 0; g.step(0.025); } return [g, g.spec, g.spec.men]; };
/* Alle still in freie Ecken stellen, damit nur passiert, was der Test auslöst. */
const ruhe = (s, ...l) => { for (const t of Object.values(s.men)) Object.assign(t, { x: 1, y: 9.5, vx: 0, vy: 0, kx: 0, ky: 0, want: null, fire: false, tap: false, sup: false, wait: 99, safe: 0, seen: 0, dead: 0, ammo: 3, cool: 0, kr: 0 }); for (const [t, x, y, hero] of l) { Object.assign(t, { x, y, a: 0 }); if (hero !== undefined) { t.hero = hero; t.hp = Kristall.HELD[hero].hp; } } };
const partner = (M, t) => Object.values(M).find(o => o !== t && o.team === t.team), gegner = (M, t) => Object.values(M).filter(o => o.team !== t.team);

for (const n of [2, 3, 4]) test(`Kristall: ${n} Zufallsspieler spielen alle drei Arenen bis zum Ende`, () => {
  const g = make('kristall', n, n * 5), r = rng(n), seen = new Set(); let t = 0, big = 0;
  while (!g.done && t < 700) { seen.add(g.map().track); assert.equal(Object.keys(g.spec.men).length, 4); assert.equal(Object.values(g.map().teams).filter(q => q).length, 2); for (const p of g.ids) if (r() < 0.1) g.input(p, { d: Math.floor(r() * 33) - 1, b: r() < 0.5 ? 1 : 0, s: r() < 0.2 ? 1 : 0, h: Math.floor(r() * 4) }); g.step(0.025); t += 0.025; for (const m of Object.values(g.spec.men)) if (!m.dead && !m.dash) assert(!g.spec.solid(g.spec.tile(m.x, m.y)), 'steckt in der Wand'); const s = g.takeSnap(); if (s) { const txt = JSON.stringify(s); big = Math.max(big, txt.length); assert(!/null|NaN/.test(txt), txt); } }
  assert(g.done); assert.equal(seen.size, 3); assert(big < 1500, 'klein: ' + big);
});
test('Arenen: gespiegelt und überall erreichbar', () => {
  Kristall.KARTEN.forEach((K, i) => { const z = Kristall.karte(i); assert.equal(z.length, 19); z.forEach(r => { assert.equal(r.length, 30); assert.equal(r, [...r].reverse().join('')); });
    const frei = (x, y) => z[y] && z[y][x] && !'#wk'.includes(z[y][x]), da = new Set(['2,9']), l = [[2, 9]]; assert(frei(2, 9)); for (const [x, y] of l) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + a) + ',' + (y + b); if (frei(x + a, y + b) && !da.has(k)) { da.add(k); l.push([x + a, y + b]); } }
    z.forEach((r, y) => [...r].forEach((q, x) => { if (!'#wk'.includes(q)) assert(da.has(x + ',' + y), K.name + ' ' + x + ',' + y); })); });
});
test('Wer umfällt, verliert alle Kristalle und kommt wieder', () => {
  const [g, s, M] = spiel(), t = M[1], o = gegner(M, t)[0]; ruhe(s, [t, 13, 15.5, 1], [o, 16, 15.5]); o.kr = 6; o.hp = 10; const vor = s.gems.length; g.input(1, { b: 1 }); g.input(1, { b: 0 }); g.run(0.4); assert(o.dead > 0); assert.equal(o.kr, 0); assert(s.gems.length >= vor + 6); assert(t.power > 0 || o.hp === 0); g.run(4.2); assert.equal(o.dead, 0); assert.equal(o.hp, Kristall.HELD[o.hero].hp);
});
test('Zehn Kristalle zwölf Sekunden halten gewinnt, ein Verlust stoppt den Countdown', () => {
  const [g, s, M] = spiel(), t = M[1]; ruhe(s, [t, 2, 9.5]); t.kr = 10; for (const o of gegner(M, t)) o.x = 28; g.run(6); assert.equal(s.hold.team, t.team); assert(s.hold.t < 7); t.kr = 8; g.run(0.1); assert.equal(s.hold.team, -1); t.kr = 10; for (const o of Object.values(M)) o.wait = 99; g.run(11); assert.equal(g.phase, 'play'); g.run(1.3); assert.equal(g.phase, 'end'); assert.equal(g.map().result, t.team); assert(g.map().won.includes(1)); assert(g.scores[1] >= 25);
});
test('Büsche verstecken, Nähe und Schießen verraten', () => {
  const [g, s, M] = spiel(), t = M[1], o = gegner(M, t)[0]; let b; s.grid.forEach((r, j) => r.forEach((q, i) => { if (q === 'b' && !b) b = [i + 0.5, j + 0.5]; })); ruhe(s, [t, ...b]); for (const q of gegner(M, t)) Object.assign(q, { x: 27.5, y: 9.5 }); assert(!s.visible(o.team, 1)); Object.assign(o, { x: b[0] + 1.5, y: b[1] }); assert(s.visible(o.team, 1)); Object.assign(o, { x: 27.5 }); g.input(1, { b: 1 }); g.step(0.025); assert(s.visible(o.team, 1)); g.input(1, { b: 0 }); g.run(1.6); assert(!s.visible(o.team, 1));
});
test('Super: Wumms bricht Mauern, Dotti heilt das Team, ohne Ladung passiert nichts', () => {
  let [g, s, M] = spiel(), t = M[1], w; s.grid.forEach((r, j) => r.forEach((q, i) => { if (q === '#' && !w && i > 3 && !s.solid(r[i - 1]) && !s.solid(r[i - 2])) w = [i, j]; })); ruhe(s, [t, w[0] - 1, w[1] + 0.5, 0]); for (const o of gegner(M, t)) Object.assign(o, { x: 28, y: 9.5, safe: 99 }); t.power = 0; g.input(1, { s: 1 }); g.run(0.5); assert.equal(s.grid[w[1]][w[0]], '#'); Object.assign(t, { x: w[0] - 1, y: w[1] + 0.5, a: 0, power: 1 }); g.input(1, { s: 1 }); g.run(0.6); assert.equal(s.grid[w[1]][w[0]], '.'); assert.equal(t.power, 0); assert(g.map().rows[w[1]][w[0]] === '.');
  [g, s, M] = spiel(); t = M[1]; const p = partner(M, t); ruhe(s, [t, 3, 9.5, 3], [p, 4, 9.5, 0]); p.hp = 1000; for (const o of gegner(M, t)) Object.assign(o, { x: 28, safe: 99 }); t.power = 1; g.input(1, { s: 1 }); g.run(2); assert(p.hp > 1800, 'geheilt ' + p.hp);
});
test('Heldenwahl, Zusammen und Gegeneinander', () => {
  const g = make('kristall', 2); g.step(0.025); assert.equal(g.map().mode, 1); assert.equal(g.map().teams[1], g.map().teams[2]); g.input(2, { z: 2 }); assert.notEqual(g.map().teams[1], g.map().teams[2]); g.input(1, { h: 2 }); assert.equal(g.map().hero[1], 2); const p = partner(g.spec.men, g.spec.men[1]); assert.notEqual(p.hero, 2, 'Partner weicht aus'); assert(g.clock > 10); g.input(2, { h: 2 }); assert(g.clock <= 3.2, 'alle bereit'); while (g.phase !== 'play') g.step(0.025); g.input(1, { h: 0 }); assert.equal(g.map().hero[1], 2, 'im Spiel fest');
});
test('Unsinnige Eingaben und verlorene Verbindung stören nicht', () => {
  const off = {}, g = make('kristall', 3, 1, off); g.step(0.025); for (const a of [{ h: 9 }, { h: 'x' }, { h: -1 }, { z: 7 }, { d: NaN }, { d: 1e9 }, { d: 'x' }, { b: {}, s: 'x' }]) g.input(1, a); while (g.phase !== 'play') g.step(0.025); for (const a of [{ d: NaN }, { d: null }, { h: 1 }, { s: 5 }]) g.input(1, a); g.run(2); off[1] = 1; const m = g.spec.men[1], x = m.x, y = m.y; let weit = 0; for (let i = 0; i < 24; i++) { g.run(0.5); weit = Math.max(weit, Math.hypot(m.x - x, m.y - y)); } assert(!/null|NaN/.test(JSON.stringify(g.spec.snap()))); assert(weit > 0.5, 'Computer übernimmt');
});
