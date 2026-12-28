const test = require('node:test'), assert = require('node:assert'), http = require('http'); require('./setup'); require('../app/src/main/assets/www/netz.js');
const wait = ms => new Promise(r => setTimeout(r, ms)), until = async (f, ms = 5000) => { for (let t = 0; t < ms; t += 10) { if (f()) return; await wait(10); } throw Error('Zeit abgelaufen: ' + f); };
async function up() { const srv = http.createServer(), b = require('../dev/treff')(srv); await new Promise(r => srv.listen(0, '127.0.0.1', r)); return { url: 'ws://127.0.0.1:' + srv.address().port, drop: b.drop, end: () => { b.drop(); srv.close(); } }; }
test('Treff: Nachrichten kommen an, fremder Code liest nichts, ein ausgefallener Vermittler stört nicht, nach Abriss geht es weiter', async () => {
  const a = await up(), b = await up(); globalThis.NETZ_TREFF = [a.url, b.url, 'ws://127.0.0.1:9']; const H = [], G = [], X = []; const code = NetzCode.newCode(); assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);
  const h = new Treff(code, 'h', m => H.push(m)), g = new Treff(code, 'g1', m => G.push(m)), x = new Treff(NetzCode.newCode(), 'h', m => X.push(m)); await until(() => [h, g, x].every(t => t.links.filter(l => l.live).length === 2));
  const big = 'ü'.repeat(3000); g.send('h', { big }); await until(() => H.length === 2); assert.equal(H[0].big, big); h.send('g1', { n: 1 }); await until(() => G.length === 2); assert.equal(X.length, 0);
  a.end(); await wait(50); g.send('h', { n: 2 }); await until(() => H.length === 3); b.drop(); await until(() => !h.live); await until(() => h.live && g.live); g.send('h', { n: 3 }); await until(() => H.some(m => m.n === 3));
  h.renew(); await until(() => h.live); g.send('h', { n: 4 }); await until(() => H.some(m => m.n === 4)); [h, g, x].forEach(t => t.stop()); b.end();
});
test('Raumcode: Kleinschreibung, Bindestrich und Link', () => { assert.equal(NetzCode.cleanCode(' ab2d-efgh '), 'AB2DEFGH'); assert.equal(NetzCode.showCode('AB2DEFGH'), 'AB2D-EFGH'); assert(NetzCode.link('AB2DEFGH').endsWith('#AB2DEFGH')); });
test('Messer: gute, mittlere und zu langsame Verbindung, Hänger zählen, kein Flackern', () => {
  let t = 0; const m = new Messer(() => t), go = ms => { const n = m.ping(); t += ms; m.pong(n); return m.change(); }; go(40); go(50); assert.equal(go(45), 0); assert.equal(go(45), -1);
  for (let i = 0; i < 7; i++) go(220); assert.equal(m.level, 1); for (let i = 0; i < 7; i++) go(420); assert.equal(m.level, 2); for (let i = 0; i < 7; i++) go(290); assert.equal(m.level, 2, 'knapp darunter bleibt es langsam'); for (let i = 0; i < 7; i++) go(60); assert.equal(m.level, 0);
  m.ping(); t += 2500; assert(m.ms >= 2500); assert.equal(m.change(), 2);
});
test('Raum: Verbindungsgüte steht bei allen, Laufzeitmessung wird beantwortet', () => {
  const out = [], h = new Room.Host({ send: (ep, m) => ep === 'n1' && out.push(m), name: 'A', games: Games, now: () => 0 }); h.receive('n1', { t: 'hello', v: Room.VERSION, name: 'B', token: 'x' }); h.answer('n1', true);
  h.receive('n1', { t: 'netz', level: 2, ms: 480.4 }); assert.deepEqual(out.at(-1).players[1].net, { level: 2, ms: 480 }); h.receive('n1', { t: 'ping', n: 7 }); assert.deepEqual(out.at(-1), { t: 'pong', n: 7 });
});
