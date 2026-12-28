/* Cloudflare Worker: je Raumcode ein Durable Object, das die WebSockets verbindet. */
import { Raum, CODE } from './raum.mjs';
export default {
  async fetch(req, env) {
    const m = /^\/r\/([^/]+)$/.exec(new URL(req.url).pathname);
    if (!m || !CODE.test(m[1])) return new Response('Handy-Party', { status: m ? 400 : 200 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket erwartet', { status: 426 });
    return env.RAUM.get(env.RAUM.idFromName(m[1]), { locationHint: 'weur' }).fetch(req);
  }
};
export class RaumObjekt {
  constructor() { this.raum = new Raum(); }
  async fetch(req) {
    const q = new URL(req.url).searchParams, [client, ws] = Object.values(new WebSocketPair()); ws.accept();
    const quiet = f => { try { f(); } catch (e) { /* Gegenstelle ist schon weg. */ } };
    const me = this.raum.join(q.get('role'), q.get('key'), { send: t => quiet(() => ws.send(t)), close: (c, w) => quiet(() => ws.close(c, w)) });
    ws.addEventListener('message', e => me.message(e.data)); let open = true; const end = () => { if (open) { open = false; me.closed(); } };
    ws.addEventListener('close', () => { quiet(() => ws.close()); end(); }); ws.addEventListener('error', end);
    return new Response(null, { status: 101, webSocket: client });
  }
}
