/* Spielfläche: Canvas, flüssige Darstellung zwischen Spielständen, Steuerung, Effekte, Töne. */
(function (root) {
  'use strict';

  let ac = null;
  function sound(name) {
    try {
      ac = ac || new AudioContext();
      if (ac.state === 'suspended') ac.resume();
      const [f, to, len, type, vol] = { boom: [140, 30, 0.4, 'sawtooth', 0.22], shot: [520, 160, 0.1, 'square', 0.06], hit: [240, 90, 0.16, 'square', 0.12], pick: [600, 1200, 0.13, 'sine', 0.13], clang: [900, 500, 0.15, 'triangle', 0.14], drop: [200, 140, 0.08, 'sine', 0.15], beep: [440, 440, 0.12, 'sine', 0.15], go: [880, 880, 0.3, 'sine', 0.17] }[name];
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
    } catch (e) { /* Ohne Ton weiterspielen. */ }
  }

  class Arena {
    constructor(el, def, o) {
      this.cl = def.client; this.o = o; this.room = o.room;
      this.snaps = []; this.sparks = []; this.rings = []; this.shake = 0; this.S = null; this.lastBeep = null;
      el.innerHTML = '<div id="play"><div id="bar"><div class="chips"></div><button class="plain" aria-label="Beenden"></button></div><div id="stage"><canvas></canvas></div><div id="pads"><div id="fire"><u></u><span></span></div></div></div>';
      this.el = el.firstChild; this.el.classList.toggle('quer', !!this.cl.quer); Native.landscape(!!this.cl.quer);
      this.canvas = el.querySelector('canvas'); this.g = this.canvas.getContext('2d');
      this.chips = el.querySelector('.chips'); this.fire = el.querySelector('#fire');
      this.setIcon(this.cl.button);
      el.querySelector('#bar button').append(Looks.svg('zu'));
      this.el.style.setProperty('--g', this.color(this.room.you));
      el.querySelector('#bar button').onclick = o.onQuit;
      const pads = el.querySelector('#pads');
      if (this.cl.control === 'seiten') { const l = this.fire.cloneNode(true); l.className = 'left'; l.lastChild.replaceChildren(Looks.svg('links')); pads.prepend(l); this.left = l; }
      else pads.insertAdjacentHTML('afterbegin', this.cl.control === 'swipe' ? '<div id="swipe">' + (this.cl.quer ? 'Wische auf dieser Hälfte zum Lenken' : 'Wische irgendwo in die Richtung, in die du fahren willst') + '</div>' : '<div id="stick"><i></i></div>');
      this.knob = el.querySelector('#stick i');
      this.controls(pads);
      const frame = () => { if (this.dead) return; this.raf = requestAnimationFrame(frame); this.draw(); };
      frame();
    }
    destroy() { this.dead = true; Native.landscape(false); cancelAnimationFrame(this.raf); }
    setIcon(name) { if (this.iconName !== name) { this.iconName = name; this.fire.lastChild.replaceChildren(Looks.svg(name)); } }
    setRoom(r) { this.room = r; this.bar(); }
    player(id) { return this.room.players.find(p => p.id === id); }
    color(id) { const p = this.player(id); return p ? COLORS[p.color % 8] : '#888'; }

    // ---------- Nachrichten ----------
    onMap(m) {
      const fresh = !this.S || this.S.map.round !== m.round;
      if (fresh) { this.snaps = []; this.S = { snap: null, color: id => this.color(id) }; }
      this.S.map = m; this.mapAt = performance.now();
      if (this.cl.onMap) this.cl.onMap(this.S);
      this.bar();
    }
    onSnap(s) { if (this.S) this.snaps.push({ at: performance.now(), s, used: false }); }
    onEvent(e) {
      const [k, x, y, size, id] = e;
      sound(k);
      if (k === 'boom') {
        const col = id ? this.color(id) : '#ffb01f';
        for (let i = 0; i < 26; i++) { const a = Math.random() * 7, v = Math.random() * size * 3.4; this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: size * 0.13, t: 0.55, col }); }
        this.rings.push({ x, y, r: size, t: 0, col });
        this.shake = Math.max(this.shake, id ? 9 : 4);
        if (id === this.room.you) Native.vibrate(200);
      } else if (k === 'hit' && size === this.room.you) { Native.vibrate(60); this.shake = 6; }
    }
    bar() {
      if (!this.S) return;
      const m = this.S.map;
      this.chips.replaceChildren(...m.ids.map(id => {
        const c = document.createElement('div'), p = this.player(id);
        c.className = 'chip' + (m.alive.includes(id) ? '' : ' dead') + (id === this.room.you ? ' me' : '');
        c.style.background = this.color(id); c.style.setProperty('--g', this.color(id));
        c.textContent = (p ? p.name.slice(0, m.ids.length > 4 ? 1 : 5) : '?') + ' ' + m.sums[id];
        return c;
      }));
    }

    // ---------- Steuerung ----------
    controls(pads) {
      const kind = this.cl.control, el = this.el;
      if (kind === 'seiten') return this.sides(el);
      let moveId = null, fireId = null, sx = 0, sy = 0, lastDir = -1, sentAt = 0, timer = null;
      const send = d => { // höchstens alle 40 ms, die letzte Richtung kommt aber immer an
        if (d === lastDir) return;
        lastDir = d;
        clearTimeout(timer);
        const go = () => { sentAt = performance.now(); this.o.act({ d: lastDir }); };
        const wait = 40 - (performance.now() - sentAt);
        if (wait <= 0 || d < 0) go(); else timer = setTimeout(go, wait);
      };
      const setFire = on => { this.fire.classList.toggle('on', on); this.o.act({ b: on ? 1 : 0 }); };
      const four = (x, y) => Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : (y > 0 ? 2 : 0);
      const steer = e => {
        const x = e.clientX - sx, y = e.clientY - sy, len = Math.hypot(x, y);
        if (kind === 'swipe') { if (len > 22) { this.o.act({ d: four(x, y) }); sx = e.clientX; sy = e.clientY; } return; }
        const k = Math.min(1, this.knob.parentNode.offsetWidth * 0.32 / (len || 1));
        this.knob.style.transform = `translate(${x * k}px,${y * k}px)`;
        if (len < 12) send(-1);
        else if (kind === 'pad') send(four(x, y));
        else send((Math.round(Math.atan2(y, x) / (2 * Math.PI) * 32) + 32 + (this.flipped() ? 16 : 0)) % 32);
      };
      el.addEventListener('pointerdown', e => {
        if (e.target.closest('button')) return;
        const p = pads.getBoundingClientRect(), f = this.fire.getBoundingClientRect();
        const quer = this.cl.quer, onFire = quer ? e.clientX > innerWidth / 2 : e.clientY > p.top && e.clientX > f.left - 25;
        if (onFire && fireId === null) { fireId = e.pointerId; setFire(true); }
        else if (!onFire && moveId === null && (kind === 'swipe' || quer || e.clientY > p.top - 30)) {
          moveId = e.pointerId;
          if (kind === 'swipe') { sx = e.clientX; sy = e.clientY; }
          else { const s = this.knob.parentNode.getBoundingClientRect(); sx = s.left + s.width / 2; sy = s.top + s.height / 2; steer(e); }
        }
      });
      el.addEventListener('pointermove', e => { if (e.pointerId === moveId) steer(e); });
      const up = e => {
        if (e.pointerId === fireId) { fireId = null; setFire(false); }
        if (e.pointerId === moveId) { moveId = null; if (kind !== 'swipe') { this.knob.style.transform = ''; send(-1); } }
      };
      ['pointerup', 'pointercancel'].forEach(k => el.addEventListener(k, up));
    }

    /* Zwei Knöpfe statt Stick: linke Bildschirmhälfte links (3), rechte rechts (1); der zuletzt gedrückte gilt. */
    sides(el) {
      const down = new Map();
      const tell = () => { const d = [...down.values()].pop() || -1; this.left.classList.toggle('on', d === 3); this.fire.classList.toggle('on', d === 1); if (d !== this.side) { this.side = d; this.o.act({ d }); } };
      el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; down.set(e.pointerId, e.clientX < innerWidth / 2 ? 3 : 1); tell(); });
      ['pointerup', 'pointercancel'].forEach(k => el.addEventListener(k, e => { if (down.delete(e.pointerId)) tell(); }));
    }
    /* Bild auf dem Kopf, damit zu zweit jeder sein Tor links hat (Hockey). */
    flipped() { return !!(this.cl.flip && this.S && this.S.map && this.cl.flip(this.S.map, this.room.you)); }

    // ---------- Bild ----------
    /* Zeigt den Stand von vor `delay` ms, gemischt aus den beiden Spielständen darum herum. */
    current(now) {
      const t = now - this.cl.delay, q = this.snaps, S = this.S;
      if (!q.length) return null;
      // Erst alle fälligen Stände übernehmen (Tron-Spur!), dann alte wegwerfen: auch bei Rucklern geht nichts verloren.
      for (const n of q) if (!n.used && (n.at <= t || n === q[0])) { n.used = true; if (this.cl.onSnap) this.cl.onSnap(S, n.s); }
      while (q.length > 2 && q[1].at <= t) q.shift();
      if (q.length === 1) return q[0].s;
      let [a, b] = q;
      if (b.at <= t) { if (!b.used) { b.used = true; if (this.cl.onSnap) this.cl.onSnap(S, b.s); } return b.s; }
      const k = Math.max(0, Math.min(1, (t - a.at) / (b.at - a.at || 1)));
      const ang = this.cl.angle; // Stelle des Drehwinkels in p, falls er mitgemischt werden soll
      const mix = (A, B) => B.map(p => { const o = A.find(q => q[0] === p[0]); if (!o || Math.hypot(o[1] - p[1], o[2] - p[2]) > 3) return p; const r = p.slice(); r[1] = o[1] + (p[1] - o[1]) * k; r[2] = o[2] + (p[2] - o[2]) * k; if (ang) r[ang] = o[ang] + Kit.turn(p[ang] - o[ang]) * k; return r; });
      const s = { ...b.s, p: mix(a.s.p, b.s.p) };
      if (b.s.b) s.b = mix(a.s.b, b.s.b);
      for (const n of this.cl.blend || []) s[n] = a.s[n] + (b.s[n] - a.s[n]) * k;
      return s;
    }
    draw() {
      const cv = this.canvas, g = this.g, dpr = Math.min(2, devicePixelRatio || 1), cw = cv.clientWidth, ch = cv.clientHeight;
      if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
      // In echten Pixeln löschen: sonst sammelt sich in einer angeschnittenen Randreihe das Leuchten an.
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const S = this.S, now = performance.now(), dt = Math.min(0.05, (now - (this.prev || now)) / 1000); this.prev = now;
      if (!S) return;
      const { W, H } = this.cl, u = Math.min((cw - 8) / W, (ch - 4) / H), m = S.map;
      this.shake *= 0.86;
      const ox = (cw - W * u) / 2 + (Math.random() - 0.5) * this.shake, oy = (ch - H * u) / 2 + (Math.random() - 0.5) * this.shake;
      S.t = now; S.you = this.room.you; S.up = this.flipped() ? -1 : 1;
      S.text = (s, x, y, size, col) => { g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.font = `italic 900 ${Math.max(6, size * u)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col || '#fff'; if (S.up < 0) { x = W - x; y = H - y; } g.fillText(s, ox + x * u, oy + y * u); g.restore(); };
      S.tag = (id, x, y) => {
        const p = this.player(id), mine = id === this.room.you;
        S.text(mine ? (m.phase === 'count' ? 'DU ▼' : '▼') : p ? p.name.slice(0, 6) : '', x, y, (mine ? 14 : 10) / u, mine ? '#fff' : 'rgba(255,255,255,.75)');
      };
      g.save(); g.translate(ox, oy); g.scale(u, u);
      // Explosionen enden am Arenarand; oben bleibt Platz für Namen.
      g.beginPath(); g.rect(-6 / u, -24 / u, W + 12 / u, H + 30 / u); g.clip();
      if (S.up < 0) { g.translate(W, H); g.scale(-1, -1); }
      g.fillStyle = '#0a0817'; g.fillRect(0, 0, W, H);
      const s = this.current(now);
      if (s) {
        S.snap = s;
        this.cl.draw(g, S);
        const mine = s.p.find(p => p[0] === this.room.you);
        if (mine) {
          this.fire.firstChild.style.height = this.cl.energy ? (1 - this.cl.energy(S, mine)) * 100 + '%' : '0';
          this.setIcon((this.cl.label && this.cl.label(S, mine)) || this.cl.button);
        }
      }
      // Druckwellen
      this.rings = this.rings.filter(r => (r.t += dt / 0.45) < 1);
      for (const r of this.rings) { g.globalAlpha = 1 - r.t; Looks.halo(g, r.x, r.y, r.r * (1.2 + r.t), r.col, 0.7 * (1 - r.t)); g.strokeStyle = '#fff'; g.lineWidth = r.r * 0.12 * (1 - r.t); g.beginPath(); g.arc(r.x, r.y, r.r * (0.3 + 1.5 * Math.sqrt(r.t)), 0, 7); g.stroke(); }
      g.globalAlpha = 1;
      this.sparks = this.sparks.filter(p => (p.t -= dt) > 0);
      for (const p of this.sparks) { p.x += p.vx * dt; p.y += p.vy * dt; g.globalAlpha = Math.min(1, p.t * 3); g.fillStyle = p.col; g.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); }
      g.globalAlpha = 1;
      if (!this.cl.open) Looks.neon(g, this.cl.edge, 1.6 / u, () => g.rect(0, 0, W, H));
      g.restore(); S.up = 1;
      this.caption(S, m, now, cw, ch, W, H, u);
    }
    caption(S, m, now, cw, ch, W, H, u) {
      const mid = (a, b, col) => { const k = this.g; k.fillStyle = 'rgba(7,6,15,.82)'; k.beginPath(); k.moveTo(0, ch / 2 - 50); k.lineTo(cw, ch / 2 - 78); k.lineTo(cw, ch / 2 + 50); k.lineTo(0, ch / 2 + 78); k.fill(); k.fillStyle = col || this.cl.edge; k.beginPath(); k.moveTo(0, ch / 2 - 50); k.lineTo(cw, ch / 2 - 78); k.lineTo(cw, ch / 2 - 74); k.lineTo(0, ch / 2 - 46); k.fill(); S.text(a, W / 2, H / 2 - (b ? 14 / u : 0), (a.length > 13 ? 30 : a.length > 2 ? 40 : 72) / u, col); if (b) S.text(b, W / 2, H / 2 + 34 / u, 17 / u); };
      if (m.phase === 'count') {
        const n = Math.max(1, Math.ceil(m.clock - (now - this.mapAt) / 1000));
        if (n !== this.lastBeep) { this.lastBeep = n; sound('beep'); }
        mid(String(n), this.cl.quer && m.round === 1 && ch > cw ? 'Dreh dein Handy quer!' : m.round === 1 && this.cl.hint ? this.cl.hint : `Runde ${m.round} von ${m.rounds}`);
      } else if (m.phase === 'play') {
        if (this.lastBeep !== 0) { this.lastBeep = 0; sound('go'); }
        if (!m.alive.includes(this.room.you)) S.text(m.ids.includes(this.room.you) ? 'Du bist raus, gleich geht’s weiter' : 'Du bist beim nächsten Spiel dabei', W / 2, 16 / u, 14 / u);
      } else {
        const w = m.winner && this.player(m.winner);
        mid(!w ? 'Unentschieden!' : w.id === this.room.you ? 'Gewonnen!' : w.name + ' gewinnt', `Runde ${m.round} von ${m.rounds}`, w ? this.color(w.id) : '#fff');
      }
    }
  }
  root.Arena = Arena; root.playSound = sound;
})(window);
