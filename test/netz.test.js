const test = require('node:test'), assert = require('node:assert'), http = require('http'); require('./setup'); require('../app/src/main/assets/www/netz.js');
const wait = ms => new Promise(r => setTimeout(r, ms)), until = async (f, ms = 4000) => { for (let t = 0; t < ms; t += 10) { if (f()) return; await wait(10); } throw Error('Zeit abgelaufen: ' + f); };
async function up(lag) { const srv = http.createServer(), ws = require('../dev/ws')(srv, { lag }); await new Promise(r => srv.listen(0, '127.0.0.1', r)); return { url: 'ws://127.0.0.1:' + srv.address().port, drop: ws.drop, end: () => { ws.drop(); srv.close(); } }; }
test('Internet-Raum: Code, Beitritt, Nachrichten in beide Richtungen, Abriss und Rückkehr unter demselben Code', async () => {
  const s = await up(), H = [], G = [], h = new Netz(s.url, e => H.push(e)); let code; h.host(c => code = c); await until(() => code); assert.match(code, /^[A-HJ-NP-Z2-9]{5}$/);
  const g = new Netz(s.url, e => G.push(e)); g.connect(code); await until(() => G.length && H.length); assert.equal(G[0].type, 'connected'); const id = H[0].id; assert.equal(H[0].type, 'connected');
  const big = 'ä'.repeat(20000); h.send(id, big); g.send('netz', 'hallo'); await until(() => G.length > 1 && H.length > 1); assert.equal(G[1].data, big); assert.deepEqual(H[1], { type: 'message', id, data: 'hallo' });
  s.drop(); const old = code; code = null; await until(() => code); assert.equal(code, old); assert(H.some(e => e.type === 'disconnected')); assert.equal(G.at(-1).type, 'disconnected');
  g.connect(code); await until(() => G.at(-1).type === 'connected'); h.disconnect(H.at(-1).id); await until(() => G.at(-1).type === 'disconnected'); h.stop(); g.stop();
  const f = []; const x = new Netz(s.url, e => f.push(e)); x.connect('ZZZZZ'); await until(() => f.length); assert.equal(f[0].type, 'connectFailed'); assert(f[0].final); s.end();
});
test('Vermittlung: fremder Gastgeber wird abgewiesen, Flut und Übergröße trennen, Raum fasst acht Gäste', async () => {
  const { Raum } = require('../server/raum.mjs'), r = new Raum(() => 0), peer = () => { const p = { out: [], closed: null, send: t => p.out.push(t), close: c => p.closed = c }; return p; };
  const a = peer(), h = r.join('host', 'k1', a), b = peer(); r.join('host', 'k2', b); assert.equal(b.closed, 4009); const g = Array.from({ length: 9 }, peer), j = g.map(p => r.join('guest', null, p)); assert.equal(g[8].closed, 4005);
  j[0].message('x'.repeat(70000)); assert.equal(g[0].closed, 4008); for (let i = 0; i < 301; i++) j[1].message('x'); assert.equal(g[1].closed, 4008); for (const t of ['', '5', 'null', '{"to":"n3"}', '{"to":{}}']) h.message(t); assert.equal(g[2].out.length, 1);
  h.closed(); assert.equal(g[3].closed, 4002); const z = peer(); r.join('guest', null, z); assert.equal(z.closed, 4004);
});
test('Messer: gute, mittlere und zu langsame Verbindung, Hänger zählen, kein Flackern', () => {
  let t = 0; const m = new Messer(() => t), go = ms => { const n = m.ping(); t += ms; m.pong(n); return m.change(); }; go(40); go(50); assert.equal(go(45), 0); assert.equal(go(45), -1);
  for (let i = 0; i < 7; i++) go(220); assert.equal(m.level, 1); for (let i = 0; i < 7; i++) go(420); assert.equal(m.level, 2); for (let i = 0; i < 7; i++) go(290); assert.equal(m.level, 2, 'knapp darunter bleibt es langsam'); for (let i = 0; i < 7; i++) go(60); assert.equal(m.level, 0);
  m.ping(); t += 2500; assert(m.ms >= 2500); assert.equal(m.change(), 2);
});
test('Ein langsamer Mitspieler bekommt weniger Spielstände statt immer ältere', () => {
  let t = 0; const out = []; const h = new Room.Host({ send: (ep, m) => ep === 'n1' && out.push(m), name: 'A', games: Games, now: () => t, rng: require('./setup').rng(1) });
  h.receive('n1', { t: 'hello', v: Room.VERSION, name: 'B', token: 'x', flow: true }); h.answer('n1', true); assert(h.start('sumo')); const run = s => { for (let i = 0; i < s * 80; i++) { t += 12.5; h.tick(); } }, n = () => out.filter(m => m.t === 's').length;
  run(3); assert.equal(n(), 14); h.receive('n1', { t: 'sk', n: 10 }); run(3); assert.equal(n(), 24); h.receive('n1', { t: 'sk', n: 999 }); run(3); assert.equal(n(), 38);
  h.receive('n1', { t: 'netz', level: 2, ms: 480.4 }); assert.deepEqual(out.at(-1).players[1].net, { level: 2, ms: 480 }); h.receive('n1', { t: 'ping', n: 7 }); assert.deepEqual(out.at(-1), { t: 'pong', n: 7 });
});
