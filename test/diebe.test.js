const test = require('node:test'), assert = require('node:assert'), { make, rng } = require('./setup');
const calm = (n = 2, seed = 1) => { const g = make('diebe', n, seed); g.start(); const s = g.spec; for (const id in s.men) if (id > 100) s.men[id].jail = 999; return [g, s, s.men]; };
for (const n of [2, 3, 4]) test(`Diebe: ${n} Zufallsspieler spielen bis zum Ende, jeder ist gleich oft Wächter`, () => {
  const g = make('diebe', n, n * 5), r = rng(n), was = {}; let t = 0, big = 0, no = 0;
  while (!g.done && t < 1500) {
    if (g.round !== no) { no = g.round; was[g.spec.guard] = (was[g.spec.guard] || 0) + 1; assert.equal(Object.keys(g.spec.men).length, 4); }
    for (const p of g.ids) if (r() < 0.05) g.input(p, { d: Math.floor(r() * 33) - 1, b: r() < 0.4 ? 1 : 0, s: r() < 0.05 ? 1 : 0 });
    g.step(0.025); t += 0.025; const s = g.takeSnap(); if (s) { const txt = JSON.stringify(s); big = Math.max(big, txt.length); assert(!/null|NaN/.test(txt), txt); }
  }
  assert(g.done); assert(big < 500, 'klein: ' + big); assert.equal(new Set(Object.values(was)).size, 1); assert.equal(Object.keys(was).length, n);
});
test('Museum: alle Räume, Beute und Ausgänge sind erreichbar, immer 28 Stücke und mehr als genug fürs Ziel', () => {
  for (let k = 0; k < 150; k++) {
    const g = make('diebe', 2, k), q = g.spec.museum, W = 55, H = 36, solid = [...q.walls, ...q.pillars, ...q.loot.map(l => [l[0], l[1], 1, 1]), q.cage], c = (v, a, b) => Math.max(a, Math.min(b, v));
    const block = (x, y) => solid.some(r => Math.hypot(c(x, r[0], r[0] + r[2]) - x, c(y, r[1], r[1] + r[3]) - y) < 0.4), seen = new Set(['27,20']), todo = [[27, 20]]; assert(!block(27.5, 20.5));
    while (todo.length) { const [x, y] = todo.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + a, v = y + b, id = u + ',' + v; if (u < 0 || v < 0 || u >= W || v >= H || seen.has(id) || block(u + 0.5, v + 0.5)) continue; seen.add(id); todo.push([u, v]); } }
    assert.equal(q.loot.length, 28); for (const l of q.loot) assert([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => seen.has(l[0] + a + ',' + (l[1] + b))), 'Beute ' + l + ' Seed ' + k); for (const e of q.exits) assert(seen.has(Math.floor(e[0]) + ',' + Math.floor(e[1])), 'Ausgang Seed ' + k);
    assert(!block(27.5, 20), 'Wächter startet frei');
  }
});
test('Diebe: stehen bleiben klaut, laufen nicht, der Ausgang bringt Punkte', () => {
  const [g, s, men] = calm(), t = men[2], i = s.museum.loot.findIndex(q => q[2] === 1), [x, y] = s.museum.loot[i]; Object.assign(men[1], { x: 27, y: 20.5 });
  Object.assign(t, { x: x + 0.5, y: y - 0.5 }); g.run(1.2); assert(t.work > 0.3 && s.have[i]); g.run(1.4); assert(!s.have[i]); assert.deepEqual(t.bag, [i]); const bell = () => g.events.some(e => e[0] === 'alarm'); assert(!bell(), 'Alarm kommt später'); Object.assign(t, { x: 27, y: 24.5 }); g.run(3.2); assert(bell());
  Object.assign(t, { x: s.museum.exits[0][0], y: s.museum.exits[0][1] }); g.run(0.1); assert.equal(g.scores[2], 10); assert.equal(s.out, 1); assert.equal(t.bag.length, 0);
});
test('Wächter: Berühren genügt, ohne Knopf und aus jeder Richtung, Beute kommt zurück; Rauch und Schonzeit schützen', () => {
  const [g, s, men] = calm(), [w, t] = [men[1], men[2]], set = x => { Object.assign(w, { x: 20, y: 10.2, a: 0, slow: 0 }); Object.assign(t, { x, y: 10.2, jail: 0, safe: 0 }); };
  s.have[0] = false; t.bag = [0]; set(21.2); g.run(0.1); assert.equal(t.jail, 0, 'daneben ist nicht berührt'); set(20.9); t.safe = 1; g.run(0.1); assert.equal(t.jail, 0, 'Schonzeit');
  set(21.2); g.input(2, { s: 1 }); g.run(0.05); t.x = 20.9; g.run(0.1); assert.equal(t.jail, 0, 'im Rauch'); t.x = 23; g.run(5);
  set(19.1); g.step(0.025); assert(t.jail > 0, 'auch von hinten'); assert(s.have[0]); assert.equal(t.bag.length, 0); assert.equal(g.scores[1], 10); g.run(12.2); assert.equal(t.jail, 0); assert(t.safe > 0);
  assert(s.light === 0); g.input(1, { b: 1 }); g.run(0.1); assert(s.light > 0, 'der große Knopf macht Licht'); assert(w.used);
});
test('Sicht: Kegel, Wände und Säulen verdecken, Licht zeigt alles nur einmal', () => {
  const [g, s, men] = calm(), [w, t] = [men[1], men[2]]; Object.assign(w, { x: 24, y: 18.5, a: 0 }); Object.assign(t, { x: 29.5, y: 18.5 }); assert(s.sees(1, 2)); w.a = Math.PI; assert(!s.sees(1, 2)); w.a = -Math.PI / 2; Object.assign(t, { x: 20, y: 4 }); w.x = 20;
  t.x = 1; t.y = 1; assert(!s.sees(1, 2)); g.input(1, { s: 1 }); g.run(0.1); assert(s.sees(1, 2)); g.run(3.2); assert(!s.sees(1, 2)); g.input(1, { s: 1 }); g.run(0.1); assert(!s.sees(1, 2));
});
test('Diebe: Niemand tut etwas, nach 90 Sekunden gewinnt der Wächter', () => { const [g] = calm(); g.run(90.2); assert.equal(g.phase, 'end'); assert.equal(g.winner, 1); assert.equal(g.scores[1], 20); });
test('Käfig: ein anderer Dieb befreit durch Berühren und bekommt Punkte', () => {
  const [g, s, men] = calm(3), q = s.museum.cage, [a, b] = [men[2], men[3]]; Object.assign(men[1], { x: 27, y: 20.5 });
  Object.assign(a, { x: q[0] + 1, y: q[1] + 1, jail: 8 }); men[101].jail = 0; men[101].jail = 999; g.run(0.5); assert(a.jail > 0);
  Object.assign(b, { x: q[0] - 0.6, y: q[1] + 1 }); g.run(0.05); assert.equal(a.jail, 0); assert(a.safe > 0); assert(Math.hypot(a.x - b.x, a.y - b.y) < 0.5); assert.equal(g.scores[3], 10); assert(g.events.some(e => e[0] === 'frei'));
});
test('Großer Schatz: nur mit leerem Sack, sofort Alarm, langsam, 50 Punkte und zählt dreifach', () => {
  const [g, s, men] = calm(), t = men[2], q = s.museum.loot[0]; assert.equal(q[2], 4); Object.assign(men[1], { x: 3, y: 34 });
  s.have[1] = false; t.bag = [1]; Object.assign(t, { x: q[0] + 0.5, y: q[1] - 0.5 }); g.run(4.5); assert(s.have[0]);
  s.have[1] = true; t.bag = []; g.run(4.2); assert(!s.have[0]); assert.deepEqual(t.bag, [0]); assert(g.events.some(e => e[0] === 'alarm'));
  Object.assign(t, { x: s.museum.exits[2][0], y: s.museum.exits[2][1] }); g.run(0.1); assert.equal(g.scores[2], 50); assert.equal(s.out, 3);
});
test('Schleichen ist lautlos und langsam, Gehen leise, Rennen laut, für Diebe und Wächter', () => {
  const [g, s, men] = calm(), los = (id, w, b) => { const t = men[id]; Object.assign(men[3 - id], { x: 3, y: 34 }); Object.assign(t, { x: 25.7, y: 20.5, vx: 0, vy: 0, a: 0, power: 1 }); const x = t.x; if (id === 2) g.input(2, { b }); g.input(id, w ? { d: 0, w } : { d: 0 }); g.run(0.4); const o = [t.x - x, t.loud]; g.input(id, { d: -1 }); g.run(0.2); assert.equal(t.loud, 0, 'steht still'); return o; };
  for (const id of [1, 2]) { const l = [1, 4, 5, 8].map(w => los(id, w, 0)); assert.deepEqual(l.map(q => q[1]), [0, 0, 1, 2]); for (let i = 1; i < 4; i++) assert(l[i][0] > l[i - 1][0]); assert.deepEqual(los(id, 0, 0)[1], 2, 'ohne Angabe volles Tempo'); assert.equal(los(id, 99, 0)[1], 2); }
  const lauf = los(2, 8, 1); assert.equal(lauf[1], 3); assert(lauf[0] > los(2, 8, 0)[0]);
});
test('Computer-Wächter hört Rennende in der Nähe, Schleichende und weit Entfernte nicht', () => {
  const nah = (dist, w) => { let da = 0; for (let k = 1; k < 9; k++) { const g = make('diebe', 2, k, {}, { 1: 1 }); g.start(); const s = g.spec, men = s.men; for (const id in men) if (id > 100) men[id].jail = 999; s.museum.walls.length; const t = men[2]; for (let i = 0; i < 40; i++) { Object.assign(men[1], { x: 27.5, y: 20.5, a: Math.PI / 2, vx: 0, vy: 0 }); Object.assign(t, { x: 27.5, y: 20.5 - dist, vx: 0, vy: 0, safe: 1 }); g.input(2, { d: 0, w }); g.step(0.025); } if (men[1].goal && Math.hypot(men[1].goal[0] - 27.5, men[1].goal[1] - 20.5 + dist) < 1.5) da++; } return da; };
  assert(nah(8, 8) >= 6, 'laut und nah: ' + nah(8, 8)); assert(nah(8, 3) <= 2, 'leise'); assert(nah(14, 8) <= 2, 'zu weit weg');
});
