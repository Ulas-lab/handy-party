/* Internet-Räume: gleiche Schnittstelle wie die Funkverbindung in Native, aber über den Vermittlungsserver. */
(function (root) {
  'use strict';
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne I, O, 0 und 1, die verwechselt man
  const WHY = { 4004: 'Diesen Raum gibt es nicht. Stimmt der Code?', 4005: 'Der Raum ist voll.' };
  const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => LETTERS[b & 31]).join('');

  /* emit(ereignis) bekommt dieselben Ereignisse wie window.onNative. */
  class Netz {
    constructor(server, emit) { this.server = server; this.emit = emit; this.ws = null; this.peers = new Set(); this.off = false; }
    open(role, key) { const ws = this.ws = new WebSocket(`${this.server}/r/${this.code}?role=${role}` + (key ? '&key=' + key : '')); return ws; }
    /* Raum öffnen; onCode(code), sobald er steht. Bei Verbindungsabriss wird er unter demselben Code wieder geöffnet. */
    host(onCode) { this.code = newCode(); this.key = newCode() + newCode() + newCode(); this.onCode = onCode; this.tries = 0; this.dialHost(); }
    dialHost() {
      const ws = this.open('host', this.key); let ok = false;
      const late = setTimeout(() => { if (!ok) ws.close(); }, 9000);
      ws.onmessage = e => {
        if (this.ws !== ws) return; const m = JSON.parse(e.data);
        if (m.da) { ok = true; this.tries = 0; clearTimeout(late); this.up = true; this.onCode(this.code); }
        else if (m.in) { this.peers.add(m.in); this.emit({ type: 'connected', id: m.in }); }
        else if (m.out) { this.peers.delete(m.out); this.emit({ type: 'disconnected', id: m.out }); }
        else if (m.from) this.emit({ type: 'message', id: m.from, data: m.d });
      };
      ws.onclose = e => {
        clearTimeout(late); if (this.off || this.ws !== ws) return;
        for (const id of this.peers) this.emit({ type: 'disconnected', id }); this.peers.clear();
        if (e.code === 4009 && !this.up) this.code = newCode();
        else if (!this.up && this.tries >= 2) return this.emit({ type: 'netzFehler', text: 'Der Spielserver ist nicht erreichbar. Hast du Internet?' });
        this.tries++; this.timer = setTimeout(() => this.dialHost(), Math.min(5000, 500 * this.tries));
      };
    }
    connect(code) {
      this.code = code; const ws = this.open('guest'); let ok = false;
      const late = setTimeout(() => { if (!ok) ws.close(); }, 9000);
      ws.onmessage = e => { if (this.ws !== ws) return; if (!ok) { ok = true; clearTimeout(late); return this.emit({ type: 'connected', id: 'netz' }); } this.emit({ type: 'message', id: 'netz', data: e.data }); };
      ws.onclose = e => { clearTimeout(late); if (this.off || this.ws !== ws) return; this.ws = null; this.emit(ok ? { type: 'disconnected', id: 'netz' } : { type: 'connectFailed', id: 'netz', text: WHY[e.code] || 'Der Spielserver ist nicht erreichbar. Hast du Internet?', final: e.code in WHY }); };
    }
    send(id, data, skippable) {
      const ws = this.ws; if (!ws || ws.readyState !== 1 || skippable && ws.bufferedAmount > 6000) return;
      ws.send(this.key ? JSON.stringify({ to: id, d: data }) : data);
    }
    disconnect(id) { if (this.key) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ kick: id })); } else if (this.ws) this.ws.close(); }
    stop() { this.off = true; clearTimeout(this.timer); if (this.ws) this.ws.close(); }
  }

  /* Misst laufend die Laufzeit zum Gastgeber. Stufe 0 gut, 1 mittel, 2 zu langsam für Actionspiele. */
  class Messer {
    constructor(now) { this.now = now || Date.now; this.l = []; this.open = new Map(); this.no = 0; this.level = -1; }
    ping() { const t = this.now(); for (const [n, at] of this.open) if (t - at > 4000) { this.open.delete(n); this.add(4000); } this.open.set(++this.no, t); return this.no; }
    pong(n) { const at = this.open.get(n); if (at === undefined) return; this.open.delete(n); this.add(this.now() - at); }
    add(ms) { this.l.push(ms); if (this.l.length > 7) this.l.shift(); }
    /* Mittelwert zählt, starke Schwankungen zählen halb dazu; hängende Anfragen gelten schon als langsam. */
    get ms() { const s = [...this.l].sort((a, b) => a - b); if (!s.length) return 0; const mid = s[s.length >> 1], hang = Math.max(0, ...[...this.open.values()].map(at => this.now() - at)); return Math.round(Math.max(mid + Math.max(0, (s[Math.max(0, s.length - 2)] - mid) / 2), hang > 1200 ? hang : 0)); }
    /* Neue Stufe oder -1, wenn sich nichts geändert hat; mit Abstand, damit die Anzeige nicht flackert. */
    change() { if (this.l.length < 3) return -1; const m = this.ms, d = this.level, lv = m > (d === 2 ? 260 : 320) ? 2 : m > (d >= 1 ? 130 : 170) ? 1 : 0; if (lv === d) return -1; return this.level = lv; }
  }
  Object.assign(root, { Netz, Messer, NetzCode: { cleanCode, newCode, LETTERS } });
})(globalThis);
