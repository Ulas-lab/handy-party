/* Internet-Räume ohne eigenen Server: Die Handys finden sich über öffentliche MQTT-Vermittler (Treff) und reden dann direkt
   miteinander (WebRTC). Über die Vermittler gehen nur verschlüsselte Verbindungsdaten; der Schlüssel steckt im Raumcode.
   Netz hat dieselbe Schnittstelle wie die Funkverbindung in Native. */
(function (root) {
  'use strict';
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne I, O, 0 und 1, die verwechselt man
  const BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.nextcloud.com:443' }];
  const LEN = 8, MAX_GUESTS = 8, OPEN_MS = 15000, ANSWER_MS = 90000;
  const NO_NET = 'Keine Verbindung ins Internet. Schau nach WLAN oder mobilen Daten.';
  const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, LEN);
  const showCode = c => c.slice(0, 4) + '-' + c.slice(4);
  const random = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => LETTERS[b & 31]).join('');
  const newCode = () => random(LEN);
  const enc = new TextEncoder(), dec = new TextDecoder();

  // ---------- Treffpunkt: winziger MQTT-Client, nur was hier gebraucht wird ----------
  const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  function packet(head, body) { const n = []; let l = body.length; do { n.push(l % 128 | (l > 127 ? 128 : 0)); l = Math.floor(l / 128); } while (l); const out = new Uint8Array(1 + n.length + body.length); out[0] = head; out.set(n, 1); out.set(body, 1 + n.length); return out; }

  /* Bleibt mit allen erreichbaren Vermittlern verbunden; jede Nachricht geht über alle. on(objekt) bekommt Doppelte, up() meldet die erste Verbindung. */
  class Treff {
    constructor(code, own, on, up) { this.code = code; this.own = own; this.on = on; this.up = up; this.links = []; this.off = false; this.ready = this.start(); }
    async start() {
      const base = await crypto.subtle.importKey('raw', enc.encode(this.code), 'PBKDF2', false, ['deriveBits']);
      const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('handy-party-raum'), iterations: 150000 }, base, 384));
      this.key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
      this.topic = 'handyparty/' + Array.from(bits.slice(32), b => b.toString(16).padStart(2, '0')).join('') + '/';
      if (!this.off) this.links = (root.NETZ_TREFF || BROKERS).map(url => ({ url, ws: null, live: false, fails: 0 })); this.links.forEach(l => this.dial(l));
    }
    dial(l) {
      if (this.off) return; clearTimeout(l.again); const ws = l.ws = new WebSocket(l.url, 'mqtt'); ws.binaryType = 'arraybuffer'; let buf = new Uint8Array(0);
      const late = setTimeout(() => { if (!l.live) ws.close(); }, 8000);
      ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('hp' + random(16))]));
      ws.onmessage = e => {
        const add = new Uint8Array(e.data), all = new Uint8Array(buf.length + add.length); all.set(buf); all.set(add, buf.length); buf = all;
        for (;;) {
          let n = 0, p = 1, m = 1, b; do { if (p >= buf.length) return; b = buf[p++]; n += (b & 127) * m; m *= 128; } while (b & 128 && p < 5);
          if (buf.length < p + n) return; const kind = buf[0] >> 4, body = buf.slice(p, p + n); buf = buf.slice(p + n);
          if (kind === 2 && body[1] === 0) ws.send(packet(0x82, [0, 1, ...str(this.topic + this.own), 0]));
          else if (kind === 9) { l.live = true; l.fails = 0; clearTimeout(late); l.beat = setInterval(() => ws.readyState === 1 && ws.send(packet(0xc0, [])), 25000); if (this.up) this.up(); }
          else if (kind === 3) this.open(body.slice(2 + (body[0] << 8 | body[1])));
        }
      };
      ws.onclose = () => { clearTimeout(late); clearInterval(l.beat); if (l.ws !== ws) return; l.live = false; l.fails++; if (!this.off) l.again = setTimeout(() => this.dial(l), Math.min(15000, 1000 * l.fails)); };
      ws.onerror = () => {};
    }
    /* Fremde oder verfälschte Nachrichten lassen sich nicht entschlüsseln und fallen weg. */
    async open(data) { try { const m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, this.key, data.slice(12)))); if (!this.off && m && typeof m === 'object') this.on(m); } catch (e) { /* nicht für uns */ } }
    async send(to, m) {
      const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, enc.encode(JSON.stringify(m))));
      const p = packet(0x30, [...str(this.topic + to), ...iv, ...ct]); for (const l of this.links) if (l.live && l.ws.readyState === 1) l.ws.send(p);
    }
    get live() { return this.links.some(l => l.live); }
    /* Die App war im Hintergrund (Link verschicken!): Leitungen können tot sein, ohne dass es jemand gemerkt hat. */
    renew() { for (const l of this.links) { const old = l.ws; l.ws = null; l.live = false; clearInterval(l.beat); if (old) old.close(); this.dial(l); } }
    stop() { this.off = true; for (const l of this.links) { clearTimeout(l.again); clearInterval(l.beat); if (l.ws) l.ws.close(); } }
  }

  // ---------- Direktverbindung ----------
  /* Alle Wege sammeln, dann reicht eine einzige Nachricht je Richtung. */
  const gathered = pc => new Promise(ok => { const t = setTimeout(ok, 3000); pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }; });
  /* Eine Leitung: Kanal r kommt sicher an, Kanal s (Spielstände) lässt Verlorenes weg, statt darauf zu warten. */
  class Leitung {
    constructor(on) { this.on = on; this.pc = new RTCPeerConnection({ iceServers: root.NETZ_ICE || ICE }); this.ch = {}; this.open = this.gone = false;
      this.pc.onconnectionstatechange = () => { const s = this.pc.connectionState; clearTimeout(this.weak); if (s === 'failed' || s === 'closed') this.end(); else if (s === 'disconnected') this.weak = setTimeout(() => this.end(), 7000); };
      this.pc.ondatachannel = e => this.add(e.channel); }
    add(c) {
      this.ch[c.label] = c; c.onmessage = e => { if (!this.gone && typeof e.data === 'string') this.on.message(e.data); };
      const go = () => { if (!this.open && ['r', 's'].every(k => this.ch[k] && this.ch[k].readyState === 'open')) { this.open = true; this.on.open(); } };
      c.onopen = go; c.onclose = () => this.end(); go();
    }
    async offer() { this.add(this.pc.createDataChannel('r')); this.add(this.pc.createDataChannel('s', { ordered: true, maxRetransmits: 0 })); const g = gathered(this.pc); await this.pc.setLocalDescription(); await g; return this.pc.localDescription.sdp; }
    async answer(sdp) { await this.pc.setRemoteDescription({ type: 'offer', sdp }); const g = gathered(this.pc); await this.pc.setLocalDescription(); await g; return this.pc.localDescription.sdp; }
    send(data, skippable) { const c = this.ch[skippable ? 's' : 'r']; if (!c || c.readyState !== 'open' || skippable && c.bufferedAmount > 6000) return; c.send(data); }
    end() { if (this.gone) return; this.gone = true; clearTimeout(this.weak); this.on.gone(this.open); this.pc.close(); }
    /* Erst kurz ausreden lassen ("Raum geschlossen"), dann auflegen. */
    close() { this.gone = true; clearTimeout(this.weak); setTimeout(() => this.pc.close(), 400); }
  }

  class Netz {
    constructor(emit) { this.emit = emit; this.lines = new Map(); this.off = false; this.no = 0; }
    host(onCode) {
      this.code = newCode(); let known = false; const peers = this.peers = new Map(); // Gast -> {n, id, line, reply}
      const late = this.late = setTimeout(() => { if (!known) this.emit({ type: 'netzFehler', text: NO_NET }); }, 20000);
      this.meet(new Treff(this.code, 'h', m => this.asked(m, peers), () => { if (!known) { known = true; clearTimeout(late); onCode(this.code); } }));
    }
    meet(t) {
      this.treff = t; t.ready.catch(() => { if (!this.off) this.emit(this.peers ? { type: 'netzFehler', text: 'Dieses Handy kann das leider nicht. Aktualisiere „Android System WebView“ im Play Store.' } : { type: 'connectFailed', id: 'netz', final: true, text: 'Dieses Handy kann das leider nicht. Aktualisiere „Android System WebView“ im Play Store.' }); });
      let hid = 0; this.seen = () => { if (document.hidden) hid = Date.now(); else if (hid && Date.now() - hid > 4000 && this.treff) this.treff.renew(); }; document.addEventListener('visibilitychange', this.seen);
    }
    async asked(m, peers) {
      if (m.k !== 'rein' || typeof m.g !== 'string' || typeof m.sdp !== 'string') return;
      const old = peers.get(m.g); if (old && old.n === m.n) { if (old.reply) this.treff.send(m.g, old.reply); return; }
      if (old) { old.line.end(); peers.delete(m.g); }
      if (peers.size >= MAX_GUESTS) return this.treff.send(m.g, { k: 'voll', n: m.n });
      const id = 'n' + ++this.no, p = { n: m.n, id, reply: null }; peers.set(m.g, p);
      p.line = new Leitung({ open: () => this.emit({ type: 'connected', id }), message: data => this.emit({ type: 'message', id, data }), gone: was => { this.lines.delete(id); if (peers.get(m.g) === p) peers.delete(m.g); if (was) this.emit({ type: 'disconnected', id }); } });
      this.lines.set(id, p.line); setTimeout(() => { if (!p.line.open) p.line.end(); }, OPEN_MS + 10000);
      try { p.reply = { k: 'da', n: m.n, sdp: await p.line.answer(m.sdp) }; this.treff.send(m.g, p.reply); } catch (e) { p.line.end(); }
    }
    async connect(code) {
      if (this.treff) this.treff.stop(); clearInterval(this.ask); clearTimeout(this.late); document.removeEventListener('visibilitychange', this.seen);
      this.code = code; const me = this.me = this.me || random(10), n = ++this.no; let got = false, sdp = null, over = false; const at = Date.now();
      const fail = (text, final) => { if (over || this.off || this.no !== n) return; over = true; clearInterval(this.ask); clearTimeout(this.late); if (!line.gone) line.close(); this.treff.stop(); this.emit({ type: 'connectFailed', id: 'netz', text, final }); };
      const line = new Leitung({
        open: () => { over = true; this.blocked = 0; clearInterval(this.ask); clearTimeout(this.late); this.treff.stop(); this.emit({ type: 'connected', id: 'netz' }); },
        message: data => this.emit({ type: 'message', id: 'netz', data }),
        gone: was => { if (was) this.emit({ type: 'disconnected', id: 'netz' }); else blocked(); }
      });
      const blocked = () => { this.blocked = (this.blocked || 0) + 1; fail('Eure Handys kommen nicht direkt zueinander. Das liegt am Internetanschluss, meist am Mobilfunk. Versucht es beide im WLAN.', this.blocked > 1); };
      this.lines.set('netz', line);
      const tell = () => { if (!got && sdp && this.treff.live) this.treff.send('h', { k: 'rein', g: me, n, sdp }); };
      this.meet(new Treff(code, me, m => {
        if (m.n !== n || got) return;
        if (m.k === 'voll') return fail('Der Raum ist voll.', true);
        if (m.k === 'da' && typeof m.sdp === 'string') { got = true; line.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch(blocked); this.late = setTimeout(blocked, OPEN_MS); }
      }, tell));
      this.ask = setInterval(() => { tell(); const t = Date.now() - at; if (!this.treff.live && t > 20000) fail(NO_NET, true); else if (!got && t > ANSWER_MS) fail('Der Raum antwortet nicht. Hat der Gastgeber die App offen, und stimmt der Code?', true); }, 2500);
      try { sdp = await line.offer(); tell(); } catch (e) { fail('Dieses Handy kann keine Direktverbindung aufbauen.', true); }
    }
    send(id, data, skippable) { const l = this.lines.get(id); if (l) l.send(data, skippable); }
    disconnect(id) { const l = this.lines.get(id); if (l) setTimeout(() => l.end(), 400); }
    stop() { this.off = true; clearInterval(this.ask); clearTimeout(this.late); if (this.seen) document.removeEventListener('visibilitychange', this.seen); if (this.treff) this.treff.stop(); this.lines.forEach(l => l.close()); this.lines.clear(); }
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
  const LINK = 'https://ulas-lab.github.io/handy-party/#';
  Object.assign(root, { Netz, Treff, Messer, NetzCode: { cleanCode, showCode, newCode, LEN, link: c => LINK + c } });
})(globalThis);
