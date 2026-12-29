const test = require('node:test'), assert = require('node:assert'), { make, rng } = require('./setup');
function raum(gaeste = 1, bots = 0) {
  const box = {}; let t = 0;
  const h = new Room.Host({ name: 'Ben', games: Games, now: () => t, rng: rng(7), send: (ep, m) => (box[ep] = box[ep] || []).push(JSON.parse(JSON.stringify(m))) });
  for (let i = 0; i < gaeste; i++) { h.receive('G' + i, { t: 'hello', v: Room.VERSION, name: 'Gast' + i, token: 't' + i }); h.answer('G' + i, true); }
  for (let i = 0; i < bots; i++) h.addBot();
  return { h, last: (ep, k) => (box[ep] || []).filter(m => m.t === k).pop(), pass(ms) { for (const e = t + ms; t < e;) { t += 12; h.tick(); } }, ende(pts) { h.game.ids.forEach((id, i) => h.game.scores[id] = pts[i] || 0); h.finish(true); } };
}
test('Nach dem Spiel stimmen alle ab: Nochmal zuerst, alle gewählt -> es startet von allein', () => {
  const { h, last, pass, ende } = raum(1, 1); h.start('tron'); ende([50, 30, 10]);
  const w = last('G0', 'room').wahl; assert.equal(w.opts[0], 'tron'); assert.equal(new Set(w.opts).size, 3); assert(!Games[w.opts[1]].client.tisch);
  h.receive('G0', { t: 'wahl', i: 9 }); h.receive('G0', { t: 'wahl', i: 'x' }); h.receive('G0', { t: 'wahl', i: 2 }); h.receive('G0', { t: 'wahl', i: 0 }); pass(5000); assert.equal(h.game, null, 'wartet auf den Gastgeber');
  h.receive(Room.ME, { t: 'wahl', i: 0 }); assert.equal(last('G0', 'wahl').wahl.sieg, 0); h.receive('G0', { t: 'wahl', i: 1 }); pass(1700); assert.equal(h.gameId, 'tron'); assert.equal(last('G0', 'room').wahl, null);
});
test('Gleichstand entscheidet der Gastgeber; wer geht, hält nicht auf; Gastgeber kann sofort starten oder abbrechen', () => {
  const { h, pass, ende } = raum(2); h.start('bombs'); ende([1]); let o = h.wahl.opts; h.receive('G0', { t: 'wahl', i: 2 }); h.receive(Room.ME, { t: 'wahl', i: 1 }); h.disconnected('G1'); pass(1700); assert.equal(h.gameId, o[1]);
  h.finish(true); o = h.wahl.opts; h.receive(Room.ME, { t: 'wahl', i: 1 }); assert.equal(h.wahl.sieg, -1); h.zaehle(true); pass(1700); assert.equal(h.gameId, o[1]); h.finish(true); h.keineWahl(); assert.equal(h.wahl, null); assert(h.start('dame'));
});
test('Punkte nach Platz: gleiche Punktzahl teilt den Platz, Lob ist wahr', () => {
  const { h, last, ende } = raum(2); h.start('tanks'); ende([40, 90, 40]); let r = last('G0', 'result').rows; assert.deepEqual(r.map(q => q.plus), [5, 3, 3]); assert.equal(r[0].id, 2); assert.match(r[1].lob, /geholt/);
  h.start('tanks'); ende([80, 90, 0]); r = last('G0', 'result').rows; assert.equal(r[1].lob, '40 Punkte mehr als letztes Mal!'); assert.deepEqual(h.players.map(p => p.score), [6, 10, 5]);
});
for (const n of [3, 5]) test(`Party-Cup mit ${n} Spielen: keine Wiederholung, Finale zählt doppelt, Siegerehrung am Schluss`, () => {
  const { h, last, pass, ende } = raum(1); assert(h.startCup(n, false)); const war = [];
  for (let k = 0; k < n; k++) {
    assert.equal(h.wahl.opts.length, 3); for (const id of h.wahl.opts) { assert(!war.includes(id)); assert(!Games[id].client.tisch && !Games[id].team); }
    h.receive('G0', { t: 'wahl', i: 0 }); h.receive(Room.ME, { t: 'wahl', i: 0 }); pass(1700); war.push(h.gameId); if (h.gameId === 'tron') assert.equal(h.game.spec.rounds, 3); ende(k ? [10, 20] : [20, 10]);
  }
  const c = last('G0', 'result').cup; assert(c.finale); assert.equal(h.cup, null); assert.equal(h.wahl, null); assert.deepEqual(c.stand.map(p => p.pts), [3 + 5 * (n - 2) + 10, 5 + 3 * (n - 2) + 6]); assert.equal(c.stand[0].name, 'Gast0');
});
test('Cup: abgebrochenes Spiel zählt nicht, gemischt gibt es auch Brettspiele, frei gewähltes Spiel beendet ihn', () => {
  const { h, last, ende } = raum(1); h.startCup(3, true); let brett = 0; for (let i = 0; i < 20; i++) { h.neueWahl(); brett += h.wahl.opts.filter(o => Games[o].client.tisch).length; } assert(brett);
  h.start(h.wahl.opts[0]); h.finish(false); assert.equal(h.cup.k, 0); assert(h.wahl); assert.equal(last('G0', 'room').cup.n, 3); h.start('schiff'); assert.equal(h.cup, null); ende([20, 20]); assert.equal(last('G0', 'result').fazit.titel, 'Bis Sektor 1 gekommen!');
});
test('Zu fünft bietet der Cup nur Spiele an, in die alle passen', () => { const { h } = raum(4); h.startCup(5, false); assert(h.wahl.opts.length); for (const o of h.wahl.opts) assert(!(Games[o].max < 5)); });

test('Bomben: Geist schwebt am Rand, wirft schwache Bomben mit Pause und bekommt keine Punkte', () => {
  const g = make('bombs', 3); g.start(); const s = g.spec; s.grid.fill(0); s.men[1].x = 0; s.men[1].y = 5; Object.assign(s.men[2], { x: 18, y: 10 }); Object.assign(s.men[3], { x: 18, y: 0 }); g.kill(1); s.geister[1] = undefined; delete s.geister[1];
  g.run(0.05); assert(!g.alive.has(1)); s.geister[1] = { s: 51, d: -1, cool: 0, wait: 0, wirf: false }; // 51 = (0, 5)
  let p = g.takeSnap() || s.snap(); p = s.snap().p[0]; assert.deepEqual([p[1], p[2], p[3]], [0, 5, 0]);
  const pts = g.scores[1]; g.input(1, { b: 1 }); g.run(0.05); assert.equal(s.bombs.length, 1); assert.deepEqual([s.bombs[0].x, s.bombs[0].y, s.bombs[0].r], [3, 5, 1]); g.input(1, { b: 1 }); g.run(0.1); assert.equal(s.bombs.length, 1, 'Pause'); assert.equal(g.scores[1], pts);
  g.input(1, { d: 0 }); g.run(0.5); p = s.snap().p[0]; assert.equal(p[1], 0); assert(p[2] < 2.5); g.run(0.5); g.input(1, { d: 1 }); g.run(1); p = s.snap().p[0]; assert(p[1] > 4 && p[2] === 0, 'um die Ecke'); assert(!g.alive.has(1));
  g.input(1, { d: -1 }); g.run(4); s.men[2].x = Math.round(s.snap().p[0][1]); s.men[2].y = 3; g.input(1, { b: 1 }); g.run(0.05); assert(!s.bombs.some(b => b.own === 1 && b.x === s.men[2].x && b.y === 3), 'nie direkt auf eine Figur');
});
test('Museum: Rundenwechsel übernimmt das Tempo, Rütteln verkürzt und lärmt höchstens alle 2 s', () => {
  const g = make('diebe', 2); g.start(); g.input(2, { d: 0, w: 2 }); g.spec.men[1].jail = 0; while (g.round === 1) g.step(0.025); assert.equal(g.round, 2); assert.equal(g.spec.men[2].w, 2);
  const h = make('diebe', 2); h.start(); const men = h.spec.men; for (const i in men) if (i > 100) men[i].jail = 999; Object.assign(men[2], { jail: 10, shake: 0 }); h.input(2, { b: 1 }); h.run(0.05); assert(men[2].jail < 9 && men[2].jail > 8.8); h.input(2, { s: 1 }); h.run(1); assert(men[2].jail > 7.8); assert.equal(h.events.filter(e => e[0] === 'gitter' && e[3] === 2).length, 1); assert(!men[2].used, 'Rauch bleibt erhalten');
  h.run(1.2); h.input(2, { b: 1 }); h.run(0.05); assert.equal(h.events.filter(e => e[0] === 'gitter' && e[3] === 2).length, 2);
});
test('Museum: voller Sack bringt neuen Rauch, jeder zweite Fang neues Licht', () => {
  const g = make('diebe', 2); g.start(); const s = g.spec, men = s.men, q = s.museum; for (const i in men) if (i > 100) men[i].jail = 999; Object.assign(men[1], { x: 27, y: 20.5 }); men[2].used = true; const bring = b => { b.forEach(i => s.have[i] = false); men[2].bag = b; men[2].x = q.exits[0][0]; men[2].y = q.exits[0][1]; g.run(0.05); };
  bring([1]); assert(men[2].used); bring([2, 3]); assert(!men[2].used); assert(g.events.some(e => e[0] === 'neu' && e[1] === 2));
  men[1].used = true; for (let k = 0; k < 2; k++) { assert(men[1].used); Object.assign(men[1], { x: 20, y: 10.2, a: 0, cool: 0, slow: 0 }); Object.assign(men[2], { x: 21.2, y: 10.2, jail: 0, safe: 0 }); g.input(1, { b: 1 }); g.run(0.4); assert(men[2].jail > 0); } assert(!men[1].used);
});

/* Alle Menschen führen Befehle aus, die ihnen zugerufen werden; warte = Sekunden bis zum Drücken. */
function crew(n, bots, warte, seed = 1) {
  const g = make('schiff', n, seed, {}, bots), seit = {}; let t = 0, big = 0; const mensch = g.ids.filter(i => !(i in bots));
  while (!g.done && t < 900) {
    g.step(0.025); t += 0.025; if (g.phase !== 'play') continue; const s = g.spec;
    if (s.alarm) { for (const id of mensch) if (warte < 90 && s.alarm.t > 1) g.input(id, { h: 1 }); continue; }
    for (const id of g.ids) { const b = s.befehl[id]; if (!b || !mensch.includes(b.bei)) continue; seit[b.no] = (seit[b.no] || 0) + 0.025; if (seit[b.no] < warte) continue; const i = s.pult[b.bei].findIndex(q => q.s === b.s); assert(i >= 0); for (let k = 0; k < 6 && g.phase === 'play' && s.befehl[id] === b; k++) g.input(b.bei, { p: i, v: b.v }); }
    big = Math.max(big, JSON.stringify(g.map(1)).length);
  }
  assert(g.done, 'endet'); assert(big < 1600, 'klein ' + big); return { g, t };
}
for (const n of [2, 4, 8]) test(`Raumschiff: ${n} schnelle Menschen kommen nach Hause, untätige stürzen ab`, () => {
  const a = crew(n, {}, 3); console.log(n, 'Menschen', Math.round(a.t), 's'); assert.equal(a.g.round, 5); assert.equal(a.g.fazit.titel, 'Ihr seid zu Hause!'); assert.equal(a.g.scores[1], 100); const b = crew(n, {}, 99); assert.equal(b.g.round, 1); assert.equal(b.g.scores[1], 0);
});
test('Raumschiff wird schwer genug', () => { const w = [6, 8, 10, 12].map(t => { let r = 0; for (let k = 0; k < 6; k++) r += crew(2, {}, t, 60 + k).g.scores[1] / 20; return +(r / 6).toFixed(1); }); console.log('geschaffte Sektoren bei 6/8/10/12 s je Befehl', w); assert(w[0] > w[3]); });
test('Raumschiff allein mit Computern: machbar, und die Computer rufen Befehle zu', () => {
  const weit = [0, 1, 2].map(l => { let s = 0; for (let k = 0; k < 6; k++) s += crew(3, { 2: l, 3: l }, 5, 40 + k).g.scores[1] / 20; return s / 6; }); console.log('Sektoren leicht/mittel/schwer', weit); assert(weit[0] >= 2); assert(weit[2] >= weit[0]);
  const g = make('schiff', 2, 3, {}, { 2: 1 }); g.start(); let ruf = 0; for (let i = 0; i < 400; i++) { g.step(0.025); ruf += g.map(1).rufe.length; } assert(ruf);
});
test('Raumschiff: Unsinn schadet nicht, Symbole sind eindeutig, wer weg ist, bekommt keine Befehle', () => {
  const off = {}, g = make('schiff', 8, 5, off); g.start(); const alle = g.ids.flatMap(i => g.spec.pult[i].map(q => q.s)); assert.equal(new Set(alle).size, 32); for (const a of [null, {}, { p: 9 }, { p: -1 }, { p: 'x' }, { p: 0, v: 77 }, { p: 1, v: null }, { h: 1 }, []]) g.input(1, a);
  off[3] = 9000; g.run(0.1); assert(!g.spec.befehl[3]); assert(Object.values(g.spec.befehl).every(b => b.bei !== 3)); off[3] = 0; g.run(0.1); assert(g.spec.befehl[3]);
});
test('Raumschiff: Asteroiden brauchen alle gleichzeitig, sonst kostet es zwei', () => {
  const g = make('schiff', 2, 2); g.start(); g.spec.weit = g.spec.ziel - 1; const nimm = () => { const b = Object.values(g.spec.befehl)[0]; g.input(b.bei, { p: g.spec.pult[b.bei].findIndex(q => q.s === b.s), v: b.v }); }; g.run(0.1); nimm(); assert.equal(g.phase, 'end'); while (g.phase !== 'play') g.step(0.025);
  g.spec.naechster = 0; g.run(0.1); assert(g.spec.alarm); const h = g.spec.huelle; g.input(1, { h: 1 }); g.run(3); assert(g.spec.alarm); g.input(2, { h: 1 }); g.run(0.7); assert(!g.spec.alarm); assert.equal(g.spec.huelle, h);
});
