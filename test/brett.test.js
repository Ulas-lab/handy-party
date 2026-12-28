const test = require('node:test'), assert = require('node:assert'), { make, rng } = require('./setup');
const ALL = ['karten', 'schiffe', 'dame', 'wuerfel', 'vier'], pick = process.env.SPIELE ? process.env.SPIELE.split(',') : ALL;
/* Ein ganzes Spiel nur mit Computern; liefert Punkte, Dauer und den langsamsten Rechenschritt. */
function run(id, levels, seed) {
  const g = make(id, levels.length, seed, {}, Object.fromEntries(levels.map((l, i) => [i + 1, l]))); let t = 0, worst = 0;
  while (!g.done && t < 4000) { const a = performance.now(); g.step(0.025); worst = Math.max(worst, performance.now() - a); t += 0.025; }
  assert(g.done, id + ' endet'); assert(Object.values(g.scores).every(s => Number.isInteger(s) && s % 10 === 0)); return { g, t, worst };
}
for (const id of pick) {
  test(id + ': Computer spielen in jeder erlaubten Größe zu Ende', () => { for (const n of [2, 3, 4, 8]) if (n <= (Games[id].max || 8)) for (let k = 0; k < 3; k++) { const { g } = run(id, Array.from({ length: n }, (_, i) => (i + k) % 3), n * 10 + k); assert(JSON.stringify(g.map(1)).length < 20000); } });
  test(id + ': jede Stufe ist stärker als die vorige', () => {
    const N = { karten: 1500, schiffe: 200, wuerfel: 40, dame: 16, vier: 14 }[id], duel = (a, b) => { let x = 0, y = 0, w = 0; for (let k = 0; k < N; k++) { const r = run(id, k % 2 ? [a, b] : [b, a], 500 + k), s = r.g.scores; x += s[k % 2 ? 1 : 2]; y += s[k % 2 ? 2 : 1]; w = Math.max(w, r.worst); } return [x, y, Math.round(w)]; };
    const l = duel(0, 1), h = duel(1, 2); console.log(id, 'L/M', l, 'M/S', h); assert(l[1] > l[0]); assert(h[1] > h[0]); assert(h[2] < 400, 'Rechenzeit je Zug');
  });
}
if (!process.env.SPIELE) {
  test('Brettspiele: Unsinn wird abgelehnt, wer fehlt oder trödelt, wird vertreten', () => {
    for (const id of ALL) {
      const off = {}, g = make(id, 2, 4, off); g.start(); const rev = g.mapRev;
      for (const a of [null, 5, 'x', [], {}, { k: 999 }, { s: 'x' }, { s: [[0, 0, 0]] }, { s: -1 }, { v: 0, n: 1 }, { e: 1.5 }, { q: 1, i: 5 }, { w: 3 }, { b: 99 }, { b: 0 }]) for (const p of [1, 2, 7]) assert.equal(g.input(p, a), false, id + JSON.stringify(a));
      assert.equal(g.mapRev, rev); off[1] = off[2] = 9000; g.run(3); assert(g.mapRev > rev, id + ': Vertretung'); off[1] = off[2] = 0; let t = 0; while (!g.done && t < 9000) { g.step(0.025); t += 0.025; } assert(g.done, id + ' endet auch ohne Eingaben');
    }
  });
  test('Geheimes bleibt geheim: Karten und Schiffe der anderen', () => {
    const k = make('karten', 3); k.start(); assert.deepEqual(k.map(2).hand, [...k.spec.hands[2]].sort((a, b) => a - b)); assert.equal(k.map(2).all, null); assert(!('hands' in k.map(2)));
    const s = make('schiffe', 2, 1, { 1: 9000, 2: 9000 }); s.start(); s.run(1.2); assert(s.spec.started); assert.deepEqual(s.map(1).fleet, s.spec.fleet[1]); assert(!JSON.stringify(s.map(1)).includes(JSON.stringify(s.spec.fleet[2])));
  });
  test('Karten: passt nur Farbe oder Wert, Sonderkarten wirken, Uno vergessen kostet zwei', () => {
    assert.equal(Games.karten.deck().length, 108);
    const g = make('karten', 3), s = g.spec; g.start(); const set = (h, who = 1) => s.set({ hands: h, heap: [5], color: 0, who });
    set({ 1: [15 + 7, 3, 60 + 13, 15 + 5], 2: [1, 2], 3: [1, 2] });
    assert.equal(g.input(1, { k: 22 }), false); assert.equal(g.input(2, { k: 1 }), false); assert.equal(g.input(1, { k: 73 }), false, 'Farbe fehlt'); assert(g.input(1, { k: 20 }), 'gleiche Zahl'); assert.equal(s.turn, 2); assert.equal(g.map(1).color, 1);
    set({ 1: [10, 3, 4], 2: [1, 2], 3: [1, 2] }); g.input(1, { k: 10 }); assert.equal(s.turn, 3);
    set({ 1: [12, 3, 4], 2: [1, 2], 3: [1, 2] }); g.input(1, { k: 12 }); assert.equal(s.hands[2].length, 4); assert.equal(s.turn, 3);
    set({ 1: [11, 3, 4], 2: [1, 2], 3: [1, 2] }); g.input(1, { k: 11 }); assert.equal(s.turn, 3); assert(g.input(3, { k: 1 })); assert.equal(s.turn, 2);
    set({ 1: [3, 4], 2: [1, 2, 6], 3: [1, 2, 6] }); g.input(1, { k: 3 }); assert(1 in s.uno); g.run(4.2); assert.equal(s.hands[1].length, 3);
    set({ 1: [3, 4], 2: [1, 2, 6], 3: [1, 2, 6] }); g.input(1, { k: 3 }); assert(g.input(1, { u: 1 })); g.run(4.2); assert.equal(s.hands[1].length, 1);
    set({ 1: [3], 2: [1], 3: [1, 2] }); g.input(1, { k: 3 }); assert.equal(g.phase, 'end'); assert.deepEqual(g.scores, { 1: 50, 2: 30, 3: 20 });
  });
  test('Karten: keine geht verloren, der Stapel wird neu gemischt', () => { const g = make('karten', 2, 3, {}, { 1: 0, 2: 0 }), s = g.spec; g.start(); for (let i = 0; i < 9000 && g.phase === 'play'; i++) { g.step(0.025); assert.equal(s.pile.length + s.heap.length + s.hands[1].length + s.hands[2].length, 108); } });
  test('Schiffe: Aufstellung ohne Berührung, Treffer darf weiter, versenkt markiert den Rand', () => {
    const S = Games.schiffe, r = rng(1), ok = [[0, 0, 0], [0, 2, 0], [0, 4, 0], [0, 6, 0], [0, 8, 0]]; for (let i = 0; i < 200; i++) assert(S.valid(S.random(r)));
    assert(S.valid(ok)); assert(!S.valid([[0, 0, 0], [0, 1, 0], [0, 4, 0], [0, 6, 0], [0, 8, 0]])); assert(!S.valid([[6, 0, 0], ...ok.slice(1)]));
    const g = make('schiffe'); g.start(); g.input(1, { s: ok }); g.input(2, { s: ok }); g.spec.first(1);
    assert.equal(g.input(2, { q: 1, i: 0 }), false); assert(g.input(1, { q: 2, i: 80 })); assert(g.input(1, { q: 2, i: 81 })); assert.equal(g.spec.marks[2][80], 3); assert.equal(g.spec.marks[2][90], 4);
    assert(g.input(1, { q: 2, i: 99 })); assert.equal(g.input(1, { q: 2, i: 98 }), false, 'nach Wasser ist der andere dran'); g.spec.first(1);
    for (const [y, l] of [[0, 5], [2, 4], [4, 3], [6, 3]]) for (let x = 0; x < l; x++) assert(g.input(1, { q: 2, i: y * 10 + x })); assert.equal(g.winner, 1); assert(g.map(2).all);
  });
  test('Dame: Schlagzwang, Mehrfachschlag, fliegende Dame, Teams', () => {
    const { moves, play, start } = Games.dame, put = o => { const b = new Array(64).fill(0); for (const k in o) b[k] = o[k]; return b; }, at = (x, y) => y * 8 + x;
    assert.equal(moves(start(), 1, -1).length, 7); assert.equal(moves(start(), -1, -1).length, 7);
    let b = put({ [at(2, 5)]: 1, [at(3, 4)]: -1, [at(5, 2)]: -1, [at(7, 6)]: 1 }), l = moves(b, 1, -1); assert.deepEqual(l, [[at(2, 5), at(4, 3), at(3, 4)]]);
    let k; [b, k] = play(b, l[0]); assert.equal(k, at(4, 3)); [b, k] = play(b, moves(b, 1, k)[0]); assert.equal(k, -1); assert.equal(b.filter(p => p < 0).length, 0);
    assert.equal(moves(put({ [at(3, 4)]: 1, [at(4, 5)]: -1 }), 1, -1).some(q => q[2] >= 0), false, 'Steine schlagen nicht rückwärts');
    assert.equal(moves(put({ [at(0, 7)]: 2, [at(3, 4)]: -1 }), 1, -1).length, 4, 'Dame landet auf jedem freien Feld dahinter');
    assert.equal(play(put({ [at(1, 1 + 0)]: 0, [at(2, 1)]: 1 }), [at(2, 1), at(1, 0), -1])[0][at(1, 0)], 2);
    const g = make('dame', 3); g.start(); const seen = []; for (let i = 0; i < 8; i++) { const id = g.wait[0]; seen.push(id); assert(g.input(id, g.spec.auto(id, 0))); while (g.spec.lock >= 0) break; } assert.equal(new Set(seen).size, 3); assert.equal(g.spec.team[0].length, 2);
    const e = make('dame'); e.start(); e.spec.b = put({ [at(2, 5)]: 1, [at(3, 4)]: -1 }); const w = e.wait[0]; e.input(w, { v: at(2, 5), n: at(4, 3) }); assert.equal(e.winner, w); assert.equal(e.scores[w], 50);
  });
  test('Würfel: Punkte wie beim Kniffel, drei Würfe, Bonus', () => {
    const { points: p, total } = Games.wuerfel;
    assert.deepEqual([p(2, [3, 3, 1, 3, 6]), p(6, [3, 3, 1, 3, 6]), p(6, [3, 3, 1, 2, 6]), p(7, [4, 4, 4, 4, 2]), p(8, [2, 2, 5, 5, 5]), p(8, [2, 2, 5, 5, 6]), p(9, [1, 2, 3, 4, 6]), p(9, [3, 4, 4, 5, 6]), p(9, [1, 2, 3, 5, 6]), p(10, [2, 3, 4, 5, 6]), p(10, [1, 2, 3, 4, 6]), p(11, [6, 6, 6, 6, 6]), p(12, [1, 2, 3, 4, 6])], [9, 16, 0, 18, 25, 0, 30, 30, 0, 40, 0, 50, 16]);
    assert.equal(total([3, 6, 9, 12, 15, 18, ...new Array(7).fill(null)]), 98);
    const g = make('wuerfel'); g.start(); assert.equal(g.input(1, { e: 0 }), false, 'erst würfeln'); for (let i = 0; i < 3; i++) { const old = g.spec.dice[1]; assert(g.input(1, { w: [1, 1, 0, 0, 0] })); if (i) assert.deepEqual(g.spec.dice[1].slice(0, 2), old.slice(0, 2)); } assert.equal(g.input(1, { w: [0, 0, 0, 0, 0] }), false);
    assert(g.input(1, { e: 12 })); assert.equal(g.input(1, { e: 11 }), false, 'nur ein Feld je Runde'); g.input(2, { w: [] }); g.input(2, { e: 12 }); assert.equal(g.map(1).turn, 2); g.input(1, { w: [] }); assert.equal(g.input(1, { e: 12 }), false, 'Feld ist voll');
  });
  test('Vier: Reihe in alle Richtungen, volle Spalte, Bombe sprengt und lässt nachrutschen', () => {
    const { line, blast } = Games.vier, b = (...r) => r.join('').split('').map(Number);
    assert(line(b('0001', '0010', '0100', '1000'), 4, 4, 9)); assert(line(b('1000', '0100', '0010', '0001'), 4, 4, 0)); assert(line(b('0000', '1111'), 4, 2, 5)); assert(!line(b('0000', '1121'), 4, 2, 5));
    const [n, gone] = blast(b('0000', '0100', '2200', '1210', '1111'), 4, 5, 1); assert.equal(gone.length, 3); assert.deepEqual(n, b('0000', '0000', '0000', '1210', '1111'));
    const g = make('vier'); g.start(); assert.equal(g.input(1, { b: 3 }), false, 'leeres Brett'); for (let i = 0; i < 3; i++) { assert(g.input(1, { s: 0 })); assert(g.input(2, { s: 0 })); } assert.equal(g.input(1, { s: 0 }), false); assert(g.input(1, { b: 0 })); assert(g.input(2, { s: 1 })); assert.equal(g.input(1, { b: 0 }), false, 'nur eine Bombe'); assert.equal(g.spec.b.filter(Boolean).length, 5);
    for (let i = 0; i < 3; i++) { g.input(1, { s: 6 }); g.input(2, { s: 2 + i % 2 * 2 }); } g.input(1, { s: 6 }); assert.equal(g.winner, 1); assert.equal(g.scores[1], 30); g.run(8.2); assert.equal(g.round, 2); assert.equal(g.wait[0], 2);
  });
}
