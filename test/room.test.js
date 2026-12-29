const test = require('node:test'), assert = require('node:assert'), { rng } = require('./setup');
function setup() {
  const box = {}; let t = 0;
  const h = new Room.Host({ name: 'Ben', games: Games, now: () => t, rng: rng(3), send: (ep, m, skip) => (box[ep] = box[ep] || []).push(JSON.parse(JSON.stringify({ ...m, skip }))) });
  return { h, box, last: (ep, k) => (box[ep] || []).filter(m => m.t === k).pop(), pass(ms) { for (let e = t + ms; t < e;) { t += 12; h.tick(); } } };
}
const hello = (name, token) => ({ t: 'hello', v: Room.VERSION, name, token });
test('Beitritt braucht das Ja des Gastgebers, Token bleibt geheim', () => {
  const { h, last } = setup(); h.receive('A', hello('Anna|x\n', 'geheim')); assert(last('A', 'wait')); assert.equal(h.players.length, 1);
  h.receive('A', { t: 'act', a: {} }); h.answer('A', true);
  const r = last('A', 'room'); assert.equal(r.players[1].name, 'Annax'); assert(!JSON.stringify(r).includes('geheim'));
  h.receive('B', hello('Carl', 'c')); h.answer('B', false); assert(last('B', 'no')); assert.equal(h.players.length, 2);
});
test('Falsche Version und voller Raum werden abgelehnt', () => {
  const { h, last } = setup(); h.receive('X', { ...hello('X', 'x'), v: 99 }); assert(last('X', 'no'));
  for (let i = 0; i < 7; i++) { h.receive('p' + i, hello('P' + i, 't' + i)); h.answer('p' + i, true); }
  assert.equal(new Set(h.players.map(p => p.color)).size, 8); h.receive('Y', hello('Y', 'y')); assert(last('Y', 'no'));
});
test('Spiel startet erst zu zweit; Wiedereinstieg bekommt Platz und Spielstand zurück', () => {
  const { h, last, pass } = setup(); assert.equal(h.start('tron'), false);
  h.receive('A', hello('Anna', 'a')); h.answer('A', true); assert(h.start('tanks')); pass(1000);
  assert(last('A', 's').skip); assert.equal(last('A', 'map').skip, false);
  h.disconnected('A'); pass(1000); h.receive('A2', hello('Anna', 'a'));
  assert.equal(h.players.length, 2); assert.equal(last('A2', 'room').you, 2); assert(last('A2', 'map')); pass(4500); assert(h.game.alive.has(2));
});
test('Wer während des Spiels geht, verschwindet danach; Punkte werden gezählt', () => {
  const { h, last, pass } = setup(); h.receive('A', hello('Anna', 'a')); h.answer('A', true); h.start('bombs'); pass(3200);
  h.receive('A', { t: 'bye' }); pass(30000); assert.equal(h.game, null); assert.equal(h.players.length, 1);
  assert.equal(h.players[0].score, 5); assert(last(Room.ME, 'result').rows.length === 2);
});
test('Unsinnige Eingaben schaden nicht', () => {
  const { h, pass } = setup(); h.receive('A', hello('Anna', 'a')); h.answer('A', true);
  for (const g of Object.keys(Games)) { h.start(g); pass(5200); for (const a of [{ d: 'x' }, { d: 1e9 }, { d: null, b: {} }, [], { d: -5 }, { d: 1.5 }]) h.receive('A', { t: 'act', no: h.gameNo, a }); h.receive('A', null); h.receive('A', 5); pass(500); h.finish(false); }
});
test('Spiele für höchstens vier: Computer setzen aus, zu viele Menschen sperren das Spiel', () => {
  const { h } = setup(); for (let i = 0; i < 5; i++) h.addBot();
  for (const k of ['a', 'b']) { h.receive(k, hello(k, k)); h.answer(k, true); }
  assert(h.start('crash')); assert.equal(h.game.ids.length, 4); assert.equal(h.game.ids.filter(i => i in h.game.bots).length, 1); assert(h.game.ids.includes(h.byEp('b').id)); h.finish(false);
  for (const k of ['c', 'd']) { h.receive(k, hello(k, k)); h.answer(k, true); }
  assert.equal(h.start('sumo'), false); assert(h.start('tanks'));
});
/* Zäher Funk: jede Nachricht belegt die Strecke 60 ms. Gemessen wird, wie lange nach 3 s Stickkreisen die letzte Richtung braucht. */
function funk(withSteer) {
  let t = 0, busy = 0, back = 0, done = null, ev = []; const at = (when, f) => ev.push({ when, f }), wire = f => { busy = Math.max(busy, t) + 60; at(busy, f); };
  const got = a => { if (a.d === 99) done = t; };
  const s = new Room.Steer((a, q) => wire(() => { got(a); back = Math.max(back, t) + 60; at(back, () => s.ack(q)); }), () => t);
  for (; t < 9000 && done === null; t++) { if (t <= 3000 && t % 40 === 0) { const a = { d: t === 3000 ? 99 : t / 40 % 32 }; if (withSteer) s.push(a); else wire(() => got(a)); } const due = ev.filter(e => e.when <= t); ev = ev.filter(e => e.when > t); due.forEach(e => e.f()); }
  return done - 3000;
}
test('Stick staut sich auch bei zähem Funk nicht, die letzte Richtung kommt immer an', () => { const alt = funk(false), neu = funk(true); console.log('Verzögerung alt/neu in ms', alt, neu); assert(alt > 1000); assert(neu <= 240); });
