const test = require('node:test'), assert = require('node:assert'), { make, rng } = require('./setup');
const spiel = (n = 2, round = 1, id = 'kristall') => { const g = make(id, n); while (g.round < round || g.phase !== 'play') { if (g.phase === 'play') g.spec.left = 0; g.step(0.025); } return [g, g.spec, g.spec.men]; };
/* Alle still in freie Ecken stellen, damit nur passiert, was der Test auslöst. */
const ruhe = (s, ...l) => { for (const t of Object.values(s.men)) Object.assign(t, { x: 1, y: 10.5, vx: 0, vy: 0, kx: 0, ky: 0, want: null, fire: false, tap: false, sup: false, wait: 99, safe: 0, seen: 0, dead: 0, ammo: 3, cool: 0, kr: 0, still: 0, wurf: 0, superAt: -9 }); for (const [t, x, y, hero] of l) { Object.assign(t, { x, y, a: 0 }); if (hero !== undefined) { t.hero = hero; t.hp = Kristall.HELD[hero].hp; } } };
const partner = (M, t) => Object.values(M).find(o => o !== t && o.team === t.team), gegner = (M, t) => Object.values(M).filter(o => o.team !== t.team);

for (const n of [2, 3, 4]) test(`Kristall: ${n} Zufallsspieler spielen alle drei Arenen bis zum Ende`, () => {
  const g = make('kristall', n, n * 5), r = rng(n), seen = new Set(); let t = 0, big = 0;
  while (!g.done && t < 700) { seen.add(g.map().track); assert.equal(Object.keys(g.spec.men).length, 4); assert.equal(Object.values(g.map().teams).filter(q => q).length, 2); for (const p of g.ids) if (r() < 0.1) g.input(p, { d: Math.floor(r() * 33) - 1, b: r() < 0.5 ? 1 : 0, s: r() < 0.2 ? 1 : 0, h: Math.floor(r() * 4) }); g.step(0.025); t += 0.025; for (const m of Object.values(g.spec.men)) if (!m.dead && !m.dash) assert(!g.spec.solid(g.spec.tile(m.x, m.y)), 'steckt in der Wand'); const s = g.takeSnap(); if (s) { const txt = JSON.stringify(s); big = Math.max(big, txt.length); assert(!/null|NaN/.test(txt), txt); } }
  assert(g.done); assert.equal(seen.size, 3); assert(big < 1900, 'klein: ' + big);
});
test('Arenen: gespiegelt und überall erreichbar', () => {
  Kristall.KARTEN.forEach((K, i) => { const z = Kristall.karte(i); assert.equal(z.length, 21); z.forEach(r => { assert.equal(r.length, 34); assert.equal(r, [...r].reverse().join('')); });
    const frei = (x, y) => z[y] && z[y][x] && !'#wkt'.includes(z[y][x]), da = new Set(['2,10']), l = [[2, 10]]; assert(frei(2, 10)); for (const [x, y] of l) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + a) + ',' + (y + b); if (frei(x + a, y + b) && !da.has(k)) { da.add(k); l.push([x + a, y + b]); } }
    z.forEach((r, y) => [...r].forEach((q, x) => { if (!'#wkt'.includes(q)) assert(da.has(x + ',' + y), K.name + ' ' + x + ',' + y); })); });
});
test('Wer umfällt, verliert alle Kristalle und kommt wieder', () => {
  const [g, s, M] = spiel(), t = M[1], o = gegner(M, t)[0]; ruhe(s, [t, 13, 17.5, 1], [o, 16, 17.5]); o.kr = 6; o.hp = 10; const vor = s.gems.length; g.input(1, { b: 1 }); g.input(1, { b: 0 }); g.run(0.4); assert(o.dead > 0); assert.equal(o.kr, 0); assert(s.gems.length >= vor + 6); assert(t.power > 0 || o.hp === 0); g.run(4.2); assert.equal(o.dead, 0); assert.equal(o.hp, Kristall.HELD[o.hero].hp);
});
test('Zehn Kristalle zwölf Sekunden halten gewinnt, ein Verlust stoppt den Countdown', () => {
  const [g, s, M] = spiel(), t = M[1]; ruhe(s, [t, 2, 10.5]); t.kr = 10; for (const o of gegner(M, t)) o.x = 32; g.run(6); assert.equal(s.hold.team, t.team); assert(s.hold.t < 7); t.kr = 8; g.run(0.1); assert.equal(s.hold.team, -1); t.kr = 10; for (const o of Object.values(M)) o.wait = 99; g.run(11); assert.equal(g.phase, 'play'); g.run(1.3); assert.equal(g.phase, 'end'); assert.equal(g.map().result, t.team); assert(g.map().won.includes(1)); assert(g.scores[1] >= 25);
});
test('Büsche verstecken, Nähe und Schießen verraten', () => {
  const [g, s, M] = spiel(), t = M[1], o = gegner(M, t)[0]; let b; s.grid.forEach((r, j) => r.forEach((q, i) => { if (q === 'b' && !b) b = [i + 0.5, j + 0.5]; })); ruhe(s, [t, ...b]); for (const q of gegner(M, t)) Object.assign(q, { x: 31.5, y: 10.5 }); assert(!s.visible(o.team, 1)); Object.assign(o, { x: b[0] + 1.5, y: b[1] }); assert(s.visible(o.team, 1)); Object.assign(o, { x: 31.5 }); g.input(1, { b: 1 }); g.step(0.025); assert(s.visible(o.team, 1)); g.input(1, { b: 0 }); g.run(1.6); assert(!s.visible(o.team, 1));
});
test('Super: Wumms bricht Mauern, Dotti heilt das Team, ohne Ladung passiert nichts', () => {
  let [g, s, M] = spiel(), t = M[1], w; s.grid.forEach((r, j) => r.forEach((q, i) => { if (q === '#' && !w && i > 3 && !s.solid(r[i - 1]) && !s.solid(r[i - 2])) w = [i, j]; })); ruhe(s, [t, w[0] - 1, w[1] + 0.5, 0]); for (const o of gegner(M, t)) Object.assign(o, { x: 32, y: 10.5, safe: 99 }); t.power = 0; g.input(1, { s: 1 }); g.run(0.5); assert.equal(s.grid[w[1]][w[0]], '#'); Object.assign(t, { x: w[0] - 1, y: w[1] + 0.5, a: 0, power: 1 }); g.input(1, { s: 1 }); g.run(0.6); assert.equal(s.grid[w[1]][w[0]], '.'); assert.equal(t.power, 0); assert(g.map().rows[w[1]][w[0]] === '.');
  [g, s, M] = spiel(); t = M[1]; const p = partner(M, t); ruhe(s, [t, 3, 10.5, 3], [p, 4, 10.5, 0]); p.hp = 1000; for (const o of gegner(M, t)) Object.assign(o, { x: 32, safe: 99 }); t.power = 1; g.input(1, { s: 1 }); g.run(2); assert(p.hp > 1800, 'geheilt ' + p.hp);
});
test('Heldenwahl, Zusammen und Gegeneinander', () => {
  const g = make('kristall', 2); g.step(0.025); assert.equal(g.map().mode, 1); assert.equal(g.map().teams[1], g.map().teams[2]); g.input(2, { z: 2 }); assert.notEqual(g.map().teams[1], g.map().teams[2]); g.input(1, { h: 2 }); assert.equal(g.map().hero[1], 2); const p = partner(g.spec.men, g.spec.men[1]); assert.notEqual(p.hero, 2, 'Partner weicht aus'); assert(g.clock > 10); g.input(2, { h: 2 }); assert(g.clock <= 3.2, 'alle bereit'); while (g.phase !== 'play') g.step(0.025); g.input(1, { h: 0 }); assert.equal(g.map().hero[1], 2, 'im Spiel fest');
});
test('Unsinnige Eingaben und verlorene Verbindung stören nicht', () => {
  const off = {}, g = make('kristall', 3, 1, off); g.step(0.025); for (const a of [{ h: 9 }, { h: 'x' }, { h: -1 }, { z: 7 }, { d: NaN }, { d: 1e9 }, { d: 'x' }, { b: {}, s: 'x' }]) g.input(1, a); while (g.phase !== 'play') g.step(0.025); for (const a of [{ d: NaN }, { d: null }, { h: 1 }, { s: 5 }]) g.input(1, a); g.run(2); off[1] = 1; const m = g.spec.men[1], x = m.x, y = m.y; let weit = 0; for (let i = 0; i < 24; i++) { g.run(0.5); weit = Math.max(weit, Math.hypot(m.x - x, m.y - y)); } assert(!/null|NaN/.test(JSON.stringify(g.spec.snap()))); assert(weit > 0.5, 'Computer übernimmt');
});

// ---------- Eigene Ideen: Gras, Werfen, Team-Super, Halbzeit ----------
const busch = s => { for (let j = 0; j < s.grid.length; j++) for (let i = 0; i < 34; i++) if (s.grid[j][i] === 'b') return [i + 0.5, j + 0.5]; };
test('Glühwürmchen verraten, wer länger als drei Sekunden still im Gras sitzt', () => {
  const [g, s, M] = spiel(), t = M[1], z = () => s.snap().p.find(p => p[0] === 1)[9] & 16; ruhe(s, [t, ...busch(s)]); g.run(2.5); assert(!z()); g.run(0.8); assert(z()); assert(!s.visible(1 - t.team, 1), 'man sieht nur die Glühwürmchen'); t.vx = 4; g.step(0.025); assert(!z(), 'bewegen hilft');
});
test('Kristalle werfen: Partner fängt, Gegner fängt ab, der Countdown läuft weiter', () => {
  let [g, s, M] = spiel(), t = M[1], p = partner(M, t); ruhe(s, [t, 14, 17.5], [p, 19, 17.5]); t.kr = 5; p.kr = 6; g.run(1); const h = s.hold.t; assert.equal(s.hold.team, t.team); g.input(1, { w: 1 }); g.step(0.025); assert.equal(t.kr, 2); assert.equal(s.hold.team, t.team, 'zählt auch in der Luft'); g.run(1); assert.equal(p.kr, 9); assert(s.hold.t < h - 0.9);
  [g, s, M] = spiel(); t = M[1]; p = partner(M, t); const o = gegner(M, t)[0]; ruhe(s, [t, 12, 17.5], [p, 20, 17.5], [o, 16, 17.5]); t.kr = 3; o.safe = 9; g.input(1, { w: 1 }); g.run(1); assert.equal(o.kr, 3); assert.equal(p.kr, 0);
  t.kr = 0; g.input(1, { w: 1 }); assert.equal(s.shots.filter(b => b.kind === 5).length, 0, 'ohne Kristalle nichts');
});
test('Team-Super: nur wenn beide kurz nacheinander zünden', () => {
  for (const [warte, geht] of [[1, true], [4, false]]) { const [g, s, M] = spiel(), t = M[1], p = partner(M, t), o = gegner(M, t)[0]; ruhe(s, [t, 14, 17.5, 3], [p, 17, 17.5, 3]); t.power = p.power = 1; p.sup = true; g.run(warte); Object.assign(o, { x: 20, y: 17.5, hero: 0, hp: 5600, safe: 0 }); g.events.length = 0; g.input(1, { s: 1 }); g.step(0.025); assert.equal(g.events.some(e => e[0] === 'team'), geht); assert.equal(o.hp < 5600, geht); }
});
test('Halbzeit: jede Karte verändert sich einmal und bleibt gespiegelt', () => {
  for (const id of ['kristall', 'bandenball', 'letzter']) for (const runde of [1, 2, 3]) {
    const [g, s] = spiel(4, runde, id), nr = g.map().track, zahl = q => s.grid.flat().filter(x => x === q).length, b = zahl('b'), t = zahl('t'), wand = zahl('#'); for (const q of Object.values(s.men)) { q.wait = 1e6; q.want = null; } g.events.length = 0; s.left = { kristall: 60, bandenball: 85, letzter: 90 }[id] + 3; g.step(0.025); assert.equal(s.snap().a, 3, 'Ansage'); g.run(3.1); assert.equal(g.events.filter(e => e[0] === 'wandel').length, 1);
    if (nr === 0) { g.run(6.5); assert(id === 'kristall' ? s.gems.length >= 6 : s.sterne.length >= 4, id + ' Regen'); } if (nr === 1) assert(zahl('b') > b + 20); if (nr === 2) { assert(t > 6); assert.equal(zahl('t'), 0); } assert.equal(zahl('#'), wand); s.grid.forEach(z => assert.equal(z.join(''), [...z].reverse().join('')));
  }
});
// ---------- Banden-Ball ----------
test('Banden-Ball: aufnehmen, schießen, Tor, Anstoß, drei Tore gewinnen', () => {
  const [g, s, M] = spiel(2, 1, 'bandenball'), t = M[1], vor = t.team ? -1 : 1, x = t.team ? 6 : 28; ruhe(s); s.grid.forEach(z => z.fill('.')); assert.equal(Object.keys(s.snap()).includes('bx'), true);
  for (let k = 1; k <= 3; k++) { ruhe(s); for (const o of gegner(M, t)) Object.assign(o, { x: 17, y: 2 }); Object.assign(partner(M, t), { x: 17, y: 19 }); Object.assign(t, { x, y: 10.5, a: t.team ? 3 : 0.2 }); Object.assign(s.ball, { x: x + vor * 0.4, y: 10.5, vx: 0, vy: 0 }); g.step(0.025); assert.equal(s.ball.owner, t); g.input(1, { b: 1 }); g.input(1, { b: 0 }); g.step(0.025); assert.equal(s.ball.owner, null); g.run(1); assert.equal(s.tore[t.team], k); if (k < 3) { assert.equal(g.phase, 'play'); assert(Math.abs(s.ball.x - 17) < 0.1, 'Anstoß'); g.run(2); } }
  assert.equal(g.phase, 'end'); assert.equal(g.map().result, t.team); assert(g.scores[1] >= 40);
});
test('Banden-Ball: Abspielen, Ball prallt ab, wer umfällt verliert ihn, Verlängerung räumt Mauern weg', () => {
  const [g, s, M] = spiel(2, 1, 'bandenball'), t = M[1], p = partner(M, t), o = gegner(M, t)[0]; ruhe(s, [t, 14, 17.5, 1], [p, 19, 17.5]); s.ball.owner = t; g.input(1, { w: 1 }); g.run(0.9); assert.equal(s.ball.owner, p); p.hp = 10; Object.assign(o, { x: 21, y: 17.5, hero: 0, tap: true }); g.step(0.025); assert(p.dead > 0); assert.equal(s.ball.owner, null);
  ruhe(s); Object.assign(s.ball, { owner: null, last: null, x: 5, y: 1, vx: 0, vy: -12 }); g.run(0.4); assert(s.ball.y > 0.2); assert(s.ball.vy > 0); s.left = 0.01; g.step(0.025); assert.equal(g.phase, 'play'); assert(s.left > 40); assert(!s.grid.flat().some(q => '#kt'.includes(q))); assert.equal(s.snap().q, 2); s.left = 0.01; g.step(0.025); assert.equal(g.map().result, -1);
});
// ---------- Letzter Held ----------
test('Letzter Held: jeder gegen jeden, drei Leben, dann raus, der Letzte gewinnt', () => {
  const [g, s, M] = spiel(4, 1, 'letzter'); assert.equal(new Set(Object.values(g.map().teams)).size, 4); assert.equal(g.map().mode, 0); ruhe(s); for (const t of Object.values(M)) t.hp = 1e6;
  for (const id of [2, 3, 4]) for (let k = 0; k < 3; k++) { while (M[id].dead) { g.step(0.025); for (const t of Object.values(M)) t.wait = 99; } assert.equal(M[id].leben, 3 - k); Object.assign(M[id], { x: 14, y: 17.5, hp: 1, safe: 0 }); Object.assign(M[1], { x: 13, y: 17.5, hero: 0, hp: 1e6, tap: true, cool: 0, ammo: 3 }); g.step(0.025); assert(M[id].dead > 0); }
  assert.equal(g.phase, 'end'); assert.equal(g.map().result, M[1].team); assert.deepEqual(g.map().won, [1]); assert(g.scores[1] > g.scores[4] && g.scores[4] > g.scores[3] && g.scores[3] > g.scores[2]);
});
test('Letzter Held: Kisten geben Sterne, Sterne machen stärker, der Nebel tut weh und beendet die Runde', () => {
  const [g, s, M] = spiel(2, 1, 'letzter'), t = M[1]; ruhe(s); t.hp = 1000; s.sterne.length = 0; s.sterne.push({ n: 1, x: 1, y: 10.5, age: 1 }); for (const o of gegner(M, t)) o.x = 32; g.step(0.025); assert.equal(t.stark, 1); assert(t.hp >= 1400); const p = s.snap().p.find(q => q[0] === 1); assert.equal(p[11], 1); assert.equal(p[12], 3);
  const k = [14, 17], f = [-1, 0]; s.grid[17][14] = 'k'; s.grid[17][13] = '.'; Object.assign(t, { x: k[0] + 0.5 + f[0], y: k[1] + 0.5 + f[1], hero: 0 }); s.sterne.length = 0; for (let i = 0; i < 2; i++) { t.cool = 0; t.tap = true; g.step(0.025); } assert.equal(s.grid[k[1]][k[0]], '.'); assert.equal(s.sterne.length, 1);
  ruhe(s); t.hp = 3000; s.left = 40; g.run(1.2); assert(s.nebel < 10); assert(t.hp < 2500, 'Nebel ' + t.hp); for (let i = 0; i < 6000 && g.phase === 'play'; i++) g.step(0.025); assert.equal(g.phase, 'end');
});
for (const id of ['bandenball', 'letzter']) for (const n of [2, 3, 4]) test(`${id}: ${n} Zufallsspieler spielen alle Arenen zu Ende`, () => {
  const g = make(id, n, n * 7), r = rng(n), seen = new Set(); let t = 0, big = 0; while (!g.done && t < 700) { seen.add(g.map().track); for (const p of g.ids) if (r() < 0.1) g.input(p, { d: Math.floor(r() * 33) - 1, b: r() < 0.5 ? 1 : 0, s: r() < 0.2 ? 1 : 0, w: r() < 0.2 ? 1 : 0, h: Math.floor(r() * 4), z: 1 }); g.step(0.025); t += 0.025; for (const m of Object.values(g.spec.men)) if (!m.dead && !m.dash) assert(!g.spec.solid(g.spec.tile(m.x, m.y)), 'steckt fest'); const s = g.takeSnap(); if (s) { const txt = JSON.stringify(s); big = Math.max(big, txt.length); assert(!/null|NaN/.test(txt), txt); } } assert(g.done); assert.equal(seen.size, 3); assert(big < 1900, 'klein: ' + big);
});
