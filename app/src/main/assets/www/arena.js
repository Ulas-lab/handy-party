/* Spielfläche: Canvas, flüssige Darstellung zwischen Spielständen, Steuerung, Effekte. */
(function (root) {
  'use strict';

  const sound = name => root.playSound(name);

  // Auflösung je Sparstufe. Ruckelt ein Handy, wird das Bild etwas gröber statt langsam; gemerkt bis zum nächsten Spiel.
  const FEIN = [1, 1, 1.5, 2];
  const merke = n => { try { localStorage.setItem('stufe2d', n); } catch (e) { /* Dann eben nächstes Mal neu messen. */ } };

  class Arena {
    constructor(el, def, o) {
      this.cl = def.client; this.o = o; this.room = o.room;
      this.snaps = []; this.sparks = []; this.rings = []; this.blitze = []; this.kx = this.ky = 0;
      let alt = 3; try { alt = +(localStorage.getItem('stufe2d') || 3); } catch (e) { /* volle Stufe */ } this.spar(Math.min(3, (alt >= 0 ? alt : 3) + 1)); this.mess = { n: -40, sum: 0, vor: 0, fest: false }; this.S = null; this.lastBeep = null;
      el.innerHTML = '<div id="play"><div id="bar"><div class="chips"></div><button class="plain" aria-label="Beenden"></button></div><div id="stage"><canvas></canvas></div><div id="pads"><div id="fire"><u></u><span></span></div></div></div>';
      this.el = el.firstChild; this.el.classList.toggle('quer', !!this.cl.quer); this.el.classList.toggle('voll', !!this.cl.full); this.el.classList.toggle('ganz', !!this.cl.ganz); // ganz: Spielfeld bis an alle Ränder, Knöpfe durchscheinend darüber
      Native.landscape(!!this.cl.quer); Native.action(true);
      this.canvas = el.querySelector('canvas'); this.g = this.canvas.getContext('2d');
      this.chips = el.querySelector('.chips'); this.fire = el.querySelector('#fire');
      this.setIcon(this.cl.button);
      el.querySelector('#bar button').append(Looks.svg('zu'));
      this.el.style.setProperty('--g', this.color(this.room.you)); if (this.cl.start) this.cl.start(el.querySelector('#stage'), o.act);
      el.querySelector('#bar button').onclick = o.onQuit;
      const pads = el.querySelector('#pads');
      if (this.cl.control === 'seiten') { const l = this.fire.cloneNode(true); l.className = 'left'; l.lastChild.replaceChildren(Looks.svg('links')); pads.prepend(l); this.left = l; if (this.cl.ganz) this.haelften(pads); }
      else pads.insertAdjacentHTML('afterbegin', this.cl.control === 'swipe' ? '<div id="swipe">' + (this.cl.quer ? 'Wische auf dieser Hälfte zum Lenken' : 'Wische irgendwo in die Richtung, in die du fahren willst') + '</div>' : '<div id="stick"><i></i></div>');
      // Weitere Knöpfe neben dem großen: [Taste, Symbol]
      this.more = (this.cl.extra || []).map(([key, icon]) => { const b = document.createElement('div'); b.className = 'extra ' + key; b.append(Looks.svg(icon)); pads.append(b); return { key, el: b }; });
      this.knob = el.querySelector('#stick i');
      if (this.cl.pace) this.knob.parentNode.classList.add('tempo');
      this.controls(pads);
      const frame = () => { if (this.dead) return; this.raf = requestAnimationFrame(frame); this.draw(); };
      frame();
    }
    spar(n) { this.stufe = Looks.spar = n; }
    /* Schnitt über 45 Bilder: zu langsam -> eine Stufe sparsamer. Hilft das nicht, bremst etwas anderes, dann zurück. */
    messen(ms) {
      const q = this.mess; if (ms > 250 || q.fest || this.S.raum || ++q.n <= 0) return; q.sum += ms; if (q.n < 45) return;
      const mittel = q.sum / q.n; q.n = -12; q.sum = 0;
      if (q.vor && mittel > q.vor * 0.92 && mittel < 37) { this.spar(Math.min(3, this.stufe + 1)); q.fest = true; q.vor = 0; } else if (mittel > 21.5 && this.stufe > 0) { q.vor = mittel; this.spar(this.stufe - 1); } else { q.vor = 0; return; }
      merke(this.stufe);
    }
    destroy() { this.dead = true; Looks.spar = 3; if (this.cl.stop) this.cl.stop(); Native.action(false); Native.landscape(false); cancelAnimationFrame(this.raf); }
    setIcon(name) { if (this.iconName !== name) { this.iconName = name; this.fire.lastChild.replaceChildren(Looks.svg(name)); } }
    /* Laufzeit bis zum Gastgeber und zurück; nur beim Mitspieler. */
    funk(ms, netz) { if (!this.funkEl) { this.funkEl = document.createElement('div'); this.funkEl.id = 'funk'; this.chips.after(this.funkEl); } this.funkEl.className = ms > 300 ? 'schlecht' : ms > 150 ? 'lahm' : ''; this.funkEl.textContent = (netz ? ms > 300 ? 'Internet zu langsam: ' : 'Internet ' : 'Funk ') + Math.round(ms) + ' ms'; }
    setRoom(r) { this.room = r; this.bar(); }
    player(id) { return this.room.players.find(p => p.id === id); }
    color(id) { const p = this.player(id); return p ? COLORS[p.color % 8] : '#888'; }

    // ---------- Nachrichten ----------
    onMap(m) {
      Klang.Ansage.map(this.S && this.S.map, m, id => { const p = this.player(id); return p ? p.name : ''; });
      const fresh = !this.S || this.S.map.round !== m.round;
      if (fresh) { this.snaps = []; this.S = { snap: null, color: id => this.color(id) }; }
      this.S.map = m; this.mapAt = performance.now();
      if (this.halb) { this.el.classList.toggle('zeigt', m.phase === 'count'); this.el.classList.toggle('erste', m.round === 1); }
      if (this.cl.onMap) this.cl.onMap(this.S);
      this.bar();
    }
    onSnap(s) {
      if (!this.S) return;
      const at = performance.now(), gap = at - (this.snapAt || at); this.snapAt = at;
      // Kommt der Funk ungleichmäßig, etwas mehr Puffer: lieber 60 ms später als ruckelig.
      this.lag = Math.min(130, Math.max(gap < 400 ? gap * 1.1 : 0, (this.lag || 0) * 0.985));
      this.snaps.push({ at, s, used: false });
    }
    onEvent(e) {
      const [k, x, y, size, id] = e;
      if (!(this.cl.still && this.cl.still.includes(k))) sound(k); if (this.cl.onEvent) this.cl.onEvent(this.S, e);
      if (k === 'boom') {
        const col = id ? this.color(id) : '#ffb01f';
        for (let i = 0; i < 26; i++) { const a = Math.random() * 7, v = (0.25 + Math.random()) * size * 3.4; this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: size * 0.11, t: 0.55, col: i % 4 ? col : '#fff' }); }
        this.rings.push({ x, y, r: size, t: 0, col });
        this.blitze.push({ x, y, r: size, t: 0 }); this.stoss(x, y, id ? 9 : 4);
        if (id === this.room.you) Native.vibrate(200);
      } else if (k === 'hit') {
        const s = this.cl.H * 0.035; for (let i = 0; i < 9; i++) { const a = Math.random() * 7, v = (0.5 + Math.random()) * s * 9; this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: s * 0.18, t: 0.28, col: i % 3 ? this.color(size) : '#fff' }); }
        this.blitze.push({ x, y, r: s * 1.6, t: 0.25 }); if (size === this.room.you) { Native.vibrate(60); this.stoss(x, y, 6); }
      }
    }
    /* Ein einziger Ruck weg vom Treffer, der sanft zurückgleitet: kein Zittern, das schwindelig macht. */
    stoss(x, y, n) { const V = this.S && this.S.view, X = V ? V.x + x * V.k : x, Y = V ? V.y + y * V.k : y, dx = this.cl.W / 2 - X, dy = this.cl.H / 2 - Y, d = Math.hypot(dx, dy) || 1, s = this.S && this.S.up < 0 ? -1 : 1; this.kx = dx / d * n * s; this.ky = (dx || dy ? dy / d : 1) * n * s; }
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
      let moveId = null, fireId = null, sx = 0, sy = 0, lastDir = -1, sentAt = 0, timer = null, lastW = 8, lastP = 1; // lastW: Tempo 1 bis 8, nur bei cl.pace
      const send = (d, w = 8) => { // höchstens alle 40 ms, die letzte Richtung kommt aber immer an
        if (d === lastDir && (w === lastW || d < 0)) return;
        const was = lastDir; lastDir = d; lastW = w;
        clearTimeout(timer);
        const go = () => { sentAt = performance.now(); this.o.act(this.cl.pace ? { d: lastDir, w: lastW } : { d: lastDir }, true); };
        const wait = 40 - (performance.now() - sentAt);
        if (wait <= 0 || d < 0 || was < 0) go(); else timer = setTimeout(go, wait);
      };
      // Lenkrad statt Richtung: nur links und rechts zählen, in der Mitte feiner
      let lastL = 0, sentL = 0, timerL = null;
      const lenke = l => { if (l === lastL) return; lastL = l; clearTimeout(timerL); const go = () => { sentL = performance.now(); this.o.act({ l: lastL }, true); }, wait = 40 - (performance.now() - sentL); if (wait <= 0 || !l) go(); else timerL = setTimeout(go, wait); };
      const keys = [{ key: 'b', el: this.fire }, ...this.more], held = new Map(); // Finger -> Knopf, falls es mehrere gibt
      const press = (k, on) => { k.el.classList.toggle('on', on); this.o.act({ [k.key]: on ? 1 : 0 }); };
      const setFire = on => { this.fire.classList.toggle('on', on); this.o.act({ b: on ? 1 : 0 }); };
      // Knapp an der Diagonale bleibt die bisherige Achse, sonst flattert die Richtung.
      const four = (x, y) => Math.abs(x) * (lastDir % 2 === 1 ? 1.25 : lastDir >= 0 ? 0.8 : 1) > Math.abs(y) ? (x > 0 ? 1 : 3) : (y > 0 ? 2 : 0);
      let hx = 0, hy = 0; // Ruheplatz des Sticks
      const place = () => { this.knob.parentNode.style.transform = `translate(${sx - hx}px,${sy - hy}px)`; };
      const steer = e => {
        const x = e.clientX - sx, y = e.clientY - sy, len = Math.hypot(x, y);
        if (kind === 'swipe') { if (len > 22) { this.o.act({ d: four(x, y) }); sx = e.clientX; sy = e.clientY; } return; }
        const max = this.knob.parentNode.offsetWidth * 0.36, k = Math.min(1, max / (len || 1));
        this.knob.style.transform = `translate(${x * k}px,${y * k}px)`;
        // Zieht der Daumen weiter hinaus, kommt der Stick mit: Umlenken geht dann ohne langen Rückweg.
        if (len > max * 1.4) { const m = 1 - max * 1.4 / len; sx += x * m; sy += y * m; place(); }
        if (this.cl.lenk) { const q = Math.max(-1, Math.min(1, x / max)); return lenke(Math.sign(q) * Math.round(Math.pow(Math.abs(q), 1.35) * 8)); }
        if (len < 9) send(-1);
        else if (kind === 'pad') send(four(x, y));
        else {
          const a = Math.atan2(y, x) / (2 * Math.PI) * 32 + 32 + (this.flipped() ? 16 : 0), off = Math.abs((a - lastDir + 48) % 32 - 16);
          const to = lastDir < 0 || off > 0.7 ? Math.round(a) % 32 : lastDir; // kleines Zittern des Daumens nicht melden
          if (!this.cl.pace) return send(to);
          const p = Math.min(1, len / (max * 1.25)); if (lastDir < 0 || Math.abs(p - lastP) > 0.05 || p === 1) lastP = p; // bis 60 % Ausschlag: schleichen (1 bis 4)
          const w = lastP <= 0.6 ? Math.max(1, Math.ceil(lastP / 0.6 * 4)) : 4 + Math.ceil((lastP - 0.6) / 0.4 * 4);
          this.knob.parentNode.classList.toggle('leise', w <= 4); send(to, w);
        }
      };
      el.addEventListener('pointerdown', e => {
        if (e.target.closest('button')) return;
        const p = pads.getBoundingClientRect(), f = this.fire.getBoundingClientRect();
        const quer = this.cl.quer, onFire = quer ? e.clientX > innerWidth / 2 : e.clientY > p.top && e.clientX > f.left - 25;
        if (onFire && this.more.length) { // der nächstgelegene Knopf zählt, danebentippen ist erlaubt
          const far = k => { const r = k.el.getBoundingClientRect(); return Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) - r.width / 2; };
          const k = keys.reduce((a, b) => far(b) < far(a) ? b : a); if (![...held.values()].includes(k)) { held.set(e.pointerId, k); press(k, true); }
        } else if (onFire && fireId === null) { fireId = e.pointerId; setFire(true); }
        else if (!onFire && moveId === null && (kind === 'swipe' || quer || e.clientY > p.top - 30)) {
          moveId = e.pointerId;
          if (kind !== 'swipe') { const s = this.knob.parentNode.getBoundingClientRect(); hx = s.left + s.width / 2; hy = s.top + s.height / 2; }
          sx = e.clientX; sy = e.clientY; // Der Stick springt unter den Daumen, egal wo er aufsetzt.
          if (kind !== 'swipe') { place(); this.knob.parentNode.classList.add('on'); }
        }
      });
      el.addEventListener('pointermove', e => { if (e.pointerId === moveId) steer(e); });
      const up = e => {
        if (held.has(e.pointerId)) { press(held.get(e.pointerId), false); held.delete(e.pointerId); }
        if (e.pointerId === fireId) { fireId = null; setFire(false); }
        if (e.pointerId === moveId) { moveId = null; if (kind !== 'swipe') { this.knob.style.transform = this.knob.parentNode.style.transform = ''; this.knob.parentNode.classList.remove('on', 'leise'); if (this.cl.lenk) lenke(0); else send(-1); } }
      };
      ['pointerup', 'pointercancel'].forEach(k => el.addEventListener(k, up));
    }

    /* Zwei Knöpfe statt Stick: linke Bildschirmhälfte links (3), rechte rechts (1); der zuletzt gedrückte gilt. */
    /* Beide Bildhälften als Tippfläche: beim Countdown groß gezeigt, beim Tippen leuchtet der Rand. */
    haelften(pads) {
      this.halb = [['l', 'links', 'Links'], ['r', 'rechts', 'Rechts']].map(([k, icon, wort]) => { const h = document.createElement('div'), t = document.createElement('b'), z = document.createElement('small'); h.className = 'half ' + k; t.textContent = wort; z.textContent = 'Hier überall tippen'; h.append(Looks.svg(icon), t, z); pads.prepend(h); return h; });
    }
    tippring(e) { const r = document.createElement('div'); r.className = 'tippring'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; setTimeout(() => r.remove(), 420); this.el.append(r); }
    sides(el) {
      const down = new Map();
      const tell = () => { const d = [...down.values()].pop() || -1; this.left.classList.toggle('on', d === 3); this.fire.classList.toggle('on', d === 1); if (this.halb) this.halb.forEach((h, i) => h.classList.toggle('on', d === (i ? 1 : 3))); if (d !== this.side) { this.side = d; this.o.act({ d }, true); } };
      el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; down.set(e.pointerId, e.clientX < innerWidth / 2 ? 3 : 1); tell(); if (this.halb) this.tippring(e); });
      ['pointerup', 'pointercancel'].forEach(k => el.addEventListener(k, e => { if (down.delete(e.pointerId)) tell(); }));
    }
    /* Bild auf dem Kopf, damit zu zweit jeder sein Tor links hat (Hockey). */
    flipped() { return !!(this.cl.flip && this.S && this.S.map && this.cl.flip(this.S.map, this.room.you)); }

    // ---------- Bild ----------
    /* Zeigt den Stand von vor `delay` ms, gemischt aus den beiden Spielständen darum herum. */
    current(now) {
      const t = now - Math.max(this.cl.delay, this.lag || 0), q = this.snaps, S = this.S;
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
      const cv = this.canvas, g = this.g, dpr = Math.min(FEIN[this.stufe], devicePixelRatio || 1), cw = cv.clientWidth, ch = cv.clientHeight;
      if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
      // In echten Pixeln löschen: sonst sammelt sich in einer angeschnittenen Randreihe das Leuchten an.
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const S = this.S, now = performance.now(), dt = Math.min(0.05, (now - (this.prev || now)) / 1000), roh = now - (this.prev || now); this.prev = now;
      if (!S) return; this.messen(roh);
      if (this.cl.full) this.cl.W = Math.max(14, (cw - 8) / (ch - 4) * this.cl.H); // Bild füllt den ganzen Schirm
      const { W, H } = this.cl, u = Math.min((cw - 8) / W, (ch - 4) / H), m = S.map;
      const weich = Math.exp(-dt * 11); this.kx *= weich; this.ky *= weich;
      const ox = (cw - W * u) / 2 + this.kx, oy = (ch - H * u) / 2 + this.ky;
      S.t = now; S.you = this.room.you; S.name = id => { const p = this.player(id); return p ? p.name.slice(0, 8) : ''; }; S.up = this.flipped() ? -1 : 1;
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
          // Zusatzknöpfe können je nach Rolle ein anderes Symbol zeigen und verbraucht sein: {Taste: [Symbol, verbraucht]}
          const more = this.cl.more && this.cl.more(S, mine); if (more) for (const k of this.more) { const [name, used] = more[k.key]; if (k.name !== name) { k.name = name; k.el.style.display = name ? '' : 'none'; if (name) k.el.replaceChildren(Looks.svg(name)); } k.el.classList.toggle('leer', used); }
        }
      }
      // Druckwellen; S.view = Kamera des Spiels, falls es eine hat
      if (S.raum) this.rings = [], this.sparks = [], this.blitze = []; // Die 3D-Ansicht hat eigene Funken
      const V = S.view; g.save(); if (V) { g.translate(V.x, V.y); g.scale(V.k, V.k); }
      this.blitze = this.blitze.filter(b => (b.t += dt / 0.16) < 1);
      for (const b of this.blitze) { // kurzer weißer Stern genau am Treffer
        g.globalAlpha = 1 - b.t; g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 + b.r, r = b.r * (i % 2 ? 0.45 : 1.15) * (0.6 + b.t * 0.5); g.lineTo(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r); } g.fill(); g.globalAlpha = 1;
      }
      this.rings = this.rings.filter(r => (r.t += dt / 0.45) < 1);
      for (const r of this.rings) { g.globalAlpha = 1 - r.t; Looks.halo(g, r.x, r.y, r.r * (1.2 + r.t), r.col, 0.7 * (1 - r.t)); g.strokeStyle = '#fff'; g.lineWidth = r.r * 0.12 * (1 - r.t); g.beginPath(); g.arc(r.x, r.y, r.r * (0.3 + 1.5 * Math.sqrt(r.t)), 0, 7); g.stroke(); }
      g.globalAlpha = 1;
      this.sparks = this.sparks.filter(p => (p.t -= dt) > 0);
      g.lineCap = 'round'; const zaeh = Math.exp(-dt * 3.5);
      for (const p of this.sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= zaeh; p.vy *= zaeh; g.globalAlpha = Math.min(1, p.t * 3); g.strokeStyle = p.col; g.lineWidth = p.r; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.07, p.y - p.vy * 0.07); g.stroke(); }
      g.globalAlpha = 1; g.restore();
      if (!this.cl.open) Looks.neon(g, this.cl.edge, 1.6 / u, () => g.rect(0, 0, W, H));
      g.restore(); S.up = 1;
      this.caption(S, m, now, cw, ch, W, H, u);
    }
    caption(S, m, now, cw, ch, W, H, u) {
      const mid = (a, b, col) => { const k = this.g; k.fillStyle = 'rgba(7,6,15,.82)'; k.beginPath(); k.moveTo(0, ch / 2 - 50); k.lineTo(cw, ch / 2 - 78); k.lineTo(cw, ch / 2 + 50); k.lineTo(0, ch / 2 + 78); k.fill(); k.fillStyle = col || this.cl.edge; k.beginPath(); k.moveTo(0, ch / 2 - 50); k.lineTo(cw, ch / 2 - 78); k.lineTo(cw, ch / 2 - 74); k.lineTo(0, ch / 2 - 46); k.fill(); S.text(a, W / 2, H / 2 - (b ? 14 / u : 0), (a.length > 13 ? 30 : a.length > 2 ? 40 : 72) / u, col); if (b) S.text(b, W / 2, H / 2 + 34 / u, 17 / u); };
      if (m.phase === 'count') {
        const n = Math.max(1, Math.ceil(m.clock - (now - this.mapAt) / 1000));
        if (n !== this.lastBeep) { this.lastBeep = n; sound('beep'); }
        mid(String(n), this.cl.quer && m.round === 1 && ch > cw ? 'Dreh dein Handy quer!' : typeof this.cl.hint === 'function' ? this.cl.hint(S) : m.round === 1 && this.cl.hint ? this.cl.hint : `Runde ${m.round} von ${m.rounds}`);
      } else if (m.phase === 'play') {
        if (this.lastBeep !== 0) { this.lastBeep = 0; sound('go'); }
        if (m.alive.includes(this.room.you)) this.rausSeit = 0;
        else if (this.cl.raus && m.ids.includes(this.room.you)) { // mitten im Bild und nur kurz, denn am Rand spielt der Geist
          this.rausSeit = this.rausSeit || now; if (now - this.rausSeit < 4000) { const k = this.g; k.fillStyle = 'rgba(7,6,15,.8)'; k.fillRect(0, ch / 2 - 24, cw, 48); S.text(this.cl.raus, W / 2, H / 2, 19 / u); }
        } else S.text(m.ids.includes(this.room.you) ? 'Du bist raus, gleich geht’s weiter' : 'Du bist beim nächsten Spiel dabei', W / 2, (this.cl.ganz ? 84 : 16) / u, 14 / u);
      } else {
        const o = this.cl.outcome && this.cl.outcome(S); if (o) return mid(o[0], `${this.cl.wort || 'Runde'} ${m.round} von ${m.rounds}`, o[1]);
        const w = m.winner && this.player(m.winner);
        mid(!w ? 'Unentschieden!' : w.id === this.room.you ? 'Gewonnen!' : w.name + ' gewinnt', `Runde ${m.round} von ${m.rounds}`, w ? this.color(w.id) : '#fff');
      }
    }
  }
  root.Arena = Arena;
})(window);
