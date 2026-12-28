/* Kleiner WebSocket-Server nur zum Testen, damit die Internet-Räume ohne Zusatzpakete auf dem PC laufen. lag = künstliche Laufzeit je Richtung in ms. */
const crypto = require('crypto'), { Raum, CODE } = require('../server/raum.mjs');
module.exports = (http, o = {}) => {
  const rooms = new Map(), socks = new Set();
  http.on('upgrade', (q, s) => {
    const u = new URL(q.url, 'http://x'), code = (/^\/r\/([^/]+)$/.exec(u.pathname) || [])[1]; if (!CODE.test(code || '')) return s.destroy();
    s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
    s.setNoDelay(true); socks.add(s); s.on('error', () => {});
    const later = f => { const l = +u.searchParams.get('lag') || o.lag || 0; if (l) setTimeout(f, l); else f(); };
    const frame = (op, b) => { if (s.destroyed) return; const n = b.length, h = n < 126 ? Buffer.from([128 | op, n]) : n < 65536 ? Buffer.from([128 | op, 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([128 | op, 127, 0, 0, 0, 0]), Buffer.from([n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255])]); s.write(Buffer.concat([h, b])); };
    const bye = (c, w) => { const b = Buffer.alloc(2); b.writeUInt16BE(c); frame(8, Buffer.concat([b, Buffer.from(w || '')])); s.end(); };
    if (!rooms.has(code)) rooms.set(code, new Raum());
    const me = rooms.get(code).join(u.searchParams.get('role'), u.searchParams.get('key'), { send: t => later(() => frame(1, Buffer.from(t))), close: (c, w) => later(() => bye(c, w)) });
    let buf = Buffer.alloc(0), open = true; const end = () => { if (open) { open = false; socks.delete(s); me.closed(); } };
    s.on('data', d => {
      buf = Buffer.concat([buf, d]);
      while (buf.length > 5) {
        let n = buf[1] & 127, p = 2; if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); p = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); p = 10; }
        if (buf.length < p + 4 + n) return; const key = buf.subarray(p, p + 4), b = Buffer.from(buf.subarray(p + 4, p + 4 + n)); for (let i = 0; i < n; i++) b[i] ^= key[i & 3];
        const op = buf[0] & 15; buf = buf.subarray(p + 4 + n); if (op === 8) { s.end(); end(); return; } if (op === 1) later(() => me.message(b.toString()));
      }
    });
    s.on('close', end);
  });
  return { drop() { socks.forEach(s => s.destroy()); } };
};
