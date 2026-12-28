const test = require('node:test'), assert = require('node:assert'), { make, rng } = require('./setup');
/* Punktsumme je Spieler über mehrere komplette Spiele nur mit Computergegnern. */
function league(id, levels, games) {
  const sum = levels.map(() => 0); let time = 0, rounds = 0, worst = 0;
  for (let k = 0; k < games; k++) {
    const g = make(id, levels.length, 100 + k, {}, Object.fromEntries(levels.map((l, i) => [i + 1, l]))); let t = 0;
    while (!g.done && t < 1500) { const a = performance.now(); g.step(0.025); worst = Math.max(worst, performance.now() - a); t += 0.025; if (g.phase === 'play') time += 0.1; }
    assert(g.done, id + ' endet'); rounds += g.round; levels.forEach((_, i) => sum[i] += g.scores[i + 1]);
  }
  return { sum, sec: +(time / rounds).toFixed(1), worst: +worst.toFixed(1) };
}
for (const id of (process.env.SPIELE || 'tron,tanks,bombs').split(',')) test(id + ': schwere Gegner schlagen leichte, Runden haben normale Länge', () => {
  const r = league(id, [0, 2, 0, 2], 12), s = league(id, [0, 1], 20), h = league(id, [1, 2], 20);
  console.log(id, 'L/S/L/S', r, 'L/M', s, 'M/S', h);
  assert(r.sum[1] + r.sum[3] > 1.3 * (r.sum[0] + r.sum[2])); assert(r.sec > 4 && r.sec < 90, 'normale Länge'); assert(s.sum[1] > s.sum[0] && h.sum[1] > h.sum[0], 'jede Stufe ist stärker als die vorige');
});
test('Allein: Mensch und zwei Computer, Gegner machen Platz für echte Spieler', () => {
  let t = 0; const box = [], h = new Room.Host({ name: 'Ben', games: Games, now: () => t, rng: rng(5), send: (ep, m) => box.push([ep, m]) });
  h.addBot(); h.addBot(); assert.deepEqual(h.players.map(p => !!p.bot), [false, true, true]);
  for (const g of Object.keys(Games).filter(k => !Games[k].client.tisch)) { assert(h.start(g)); for (let i = 0; i < 6e4 && h.game; i++) { t += 12; h.tick(); } assert.equal(h.game, null, g); }
  assert(box.every(([ep]) => ep === Room.ME)); assert(h.players.slice(1).some(p => p.score > 0));
  for (let i = 0; i < 9; i++) h.addBot(); assert.equal(h.players.length, 8); assert.equal(new Set(h.players.map(p => p.name)).size, 8);
  h.receive('A', { t: 'hello', v: Room.VERSION, name: 'Mia', token: 'x' }); h.answer('A', true);
  assert.equal(h.players.length, 8); assert.equal(h.players.filter(p => p.bot).length, 6); assert(h.byEp('A'));
});
