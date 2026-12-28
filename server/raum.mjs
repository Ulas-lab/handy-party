/* Ein Internet-Raum: ein Gastgeber, bis zu acht Gäste. Reicht Nachrichten nur weiter und speichert nichts.
   Gastgeber -> Server {to, d} oder {kick}; Server -> Gastgeber {in}, {out}, {from, d}. Gäste senden und bekommen den reinen Text. */
const MAX_GUESTS = 8, MAX_SIZE = 65536, MAX_RATE = 300;
export const CODE = /^[A-HJ-NP-Z2-9]{5}$/;
export class Raum {
  constructor(now = Date.now) { this.now = now; this.host = null; this.key = null; this.guests = new Map(); this.no = 0; }
  /* peer: {send(text), close(code, grund)}. Liefert {message(text), closed()}. */
  join(role, key, peer) {
    const none = { message() {}, closed() {} }, refuse = (code, why) => { peer.close(code, why); return none; };
    let at = this.now(), count = 0;
    const fine = text => { const t = this.now(); if (t - at > 1000) { at = t; count = 0; } if (typeof text === 'string' && text.length <= MAX_SIZE && ++count <= MAX_RATE) return true; peer.close(4008, 'zu viel'); return false; };
    if (role === 'host') {
      if (!key || this.key && this.key !== key) return refuse(4009, 'Code belegt');
      const old = this.host; this.key = key; this.host = peer; if (old) old.close(4010, 'ersetzt');
      peer.send('{"da":1}'); for (const id of this.guests.keys()) peer.send(JSON.stringify({ in: id }));
      return {
        message: text => {
          if (this.host !== peer || !fine(text)) return; let m; try { m = JSON.parse(text); } catch (e) { return; }
          if (!m || typeof m !== 'object') return;
          const g = this.guests.get(m.to || m.kick); if (!g) return;
          if (m.kick) g.close(4003, 'getrennt'); else if (typeof m.d === 'string') g.send(m.d);
        },
        closed: () => { if (this.host !== peer) return; this.host = this.key = null; for (const g of [...this.guests.values()]) g.close(4002, 'Gastgeber weg'); this.guests.clear(); }
      };
    }
    if (!this.host) return refuse(4004, 'Kein Raum');
    if (this.guests.size >= MAX_GUESTS) return refuse(4005, 'Voll');
    const id = 'n' + ++this.no; this.guests.set(id, peer); peer.send('{"t":"da"}'); this.host.send(JSON.stringify({ in: id }));
    return {
      message: text => { if (this.guests.get(id) === peer && fine(text) && this.host) this.host.send(JSON.stringify({ from: id, d: text })); },
      closed: () => { if (this.guests.delete(id) && this.host) this.host.send(JSON.stringify({ out: id })); }
    };
  }
}
