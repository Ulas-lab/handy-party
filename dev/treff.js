/* Kleiner MQTT-Vermittler über WebSocket, nur zum Testen ohne Internet. */
const crypto = require('crypto');
module.exports = http => {
  const all = new Set();
  http.on('upgrade', (q, s) => {
    s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Protocol: mqtt\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
    s.setNoDelay(true); const me = { subs: new Set(), send: b => { if (s.destroyed) return; const n = b.length; s.write(Buffer.concat([n < 126 ? Buffer.from([130, n]) : Buffer.from([130, 126, n >> 8, n & 255]), b])); } }; all.add(me);
    let buf = Buffer.alloc(0), mq = Buffer.alloc(0); s.on('error', () => {}); s.on('close', () => all.delete(me)); me.drop = () => s.destroy();
    s.on('data', d => {
      buf = Buffer.concat([buf, d]);
      while (buf.length > 5) {
        let n = buf[1] & 127, p = 2; if (n === 126) { n = buf.readUInt16BE(2); p = 4; } if (buf.length < p + 4 + n) return;
        const key = buf.subarray(p, p + 4), b = Buffer.from(buf.subarray(p + 4, p + 4 + n)), op = buf[0] & 15; for (let i = 0; i < n; i++) b[i] ^= key[i & 3]; buf = buf.subarray(p + 4 + n);
        if (op === 8) return s.end(); if (op === 2) mq = Buffer.concat([mq, b]);
      }
      while (mq.length > 1) {
        let n = 0, p = 1, m = 1, b; do { b = mq[p++]; n += (b & 127) * m; m *= 128; } while (b & 128); if (mq.length < p + n) return;
        const raw = Buffer.from(mq.subarray(0, p + n)), body = raw.subarray(p), kind = raw[0] >> 4, text = o => body.toString('utf8', o + 2, o + 2 + body.readUInt16BE(o)); mq = mq.subarray(p + n);
        if (kind === 1) me.send(Buffer.from([0x20, 2, 0, 0])); else if (kind === 8) { me.subs.add(text(2)); me.send(Buffer.from([0x90, 3, body[0], body[1], 0])); }
        else if (kind === 12) me.send(Buffer.from([0xd0, 0])); else if (kind === 3) { const t = text(0); all.forEach(o => { if (o.subs.has(t)) o.send(raw); }); }
      }
    });
  });
  return { drop() { all.forEach(o => o.drop()); } };
};
