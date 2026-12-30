/* Neon-Look: Farben, Symbole, Leuchteffekte, Hintergrund und Spielbilder. */
(function (root) {
  'use strict';
  const COLORS = ['#c6ff3d', '#28e7ff', '#ff3d81', '#ffb01f', '#a56bff', '#ff6a3d', '#4d8dff', '#f4f4ff'];
  // Eigene Symbole im 24er-Raster, gefüllt mit "evenodd".
  const ICONS = {
    turbo: 'M3 4l8 8-8 8h5l8-8-8-8zM12 4l8 8-8 8h3l7-8-7-8z',
    fire: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 6a6 6 0 1 1 0 12a6 6 0 0 1 0-12zM11 0h2v6h-2zM11 18h2v6h-2zM0 11h6v2H0zM18 11h6v2h-6zM12 10a2 2 0 1 0 0 4a2 2 0 0 0 0-4z',
    bomb: 'M10 8a7.5 7.5 0 1 0 0 15a7.5 7.5 0 0 0 0-15zM7 11a4 4 0 0 0-2 4h2a3 3 0 0 1 2-3zM14 8l3-3 2 2-3 3zM19 0l1 3 3-1-1 3 2 1-4 1-2-3z',
    stern: 'M12 0l3.500 8 8.500 1-6.500 5.500 2 8.500-7.500-4.500-7.500 4.500 2-8.500L0 9l8.500-1z',
    schild: 'M12 1l9 3v8c0 6-4 9-9 11c-5-2-9-5-9-11V4zM12 4L6 6v6c0 4 2 6 6 8z',
    rakete: 'M12 0c4 3 5 8 4 13l4 4v4l-5-2h-6l-5 2v-4l4-4C7 8 8 3 12 0zM12 6a2 2 0 1 0 0 4a2 2 0 0 0 0-4zM10 20h4l-2 4z',
    mine: 'M12 5a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM12 9a3 3 0 1 1 0 6a3 3 0 0 1 0-6zM11 0h2v4h-2zM11 20h2v4h-2zM0 11h4v2H0zM20 11h4v2h-4z',
    dreifach: 'M11 23V8H7l5-8 5 8h-4v15zM2 21l2-12-3 1 3-6 4 5-3-0.300L4 21zM22 21l-2-12 3 1-3-6-4 5 3-0.300L20 21z',
    weite: 'M12 0l4 5h-3v5h6V7l5 5-5 5v-3h-6v5h3l-4 5-4-5h3v-5H5v3l-5-5 5-5v3h6V5H8z',
    tempo: 'M14 0L3 14h7l-2 10L21 9h-8z',
    robot: 'M11 0h2v4h7v14H4V4h7zM7 8v4h4V8zM13 8v4h4V8zM8 14v2h8v-2zM1 8h2v6H1zM21 8h2v6h-2zM7 20h10v3H7z',
    pokal: 'M6 1h12v3h5v4c0 3-2 5-6 5c-1 2-2 3-4 3v3h4v4H7v-4h4v-3c-2 0-3-1-4-3c-4 0-6-2-6-5V4h5zM3 6v2c0 1 1 2 3 3V6zM18 6v5c2-1 3-2 3-3V6z',
    links: 'M20 3v18L4 12z',
    rechts: 'M4 3v18l16-9z',
    sprung: 'M12 1l10 11h-6v6H8v-6H2zM5 20h14v3H5z',
    aus: 'M12 1a11 11 0 1 0 0 22a11 11 0 0 0 0-22zM12 4.500a7.500 7.500 0 0 1 4.400 1.500L6 16.400A7.500 7.500 0 0 1 12 4.500zM18 7.600A7.500 7.500 0 0 1 7.600 18z',
    dreh: 'M8 2l6 6-6 6v-4H6a3 3 0 0 0-3 3v1H0v-1a6 6 0 0 1 6-6h2zM16 22l-6-6 6-6v4h2a3 3 0 0 0 3-3v-1h3v1a6 6 0 0 1-6 6h-2z',
    faust: 'M4 9l3-5h3l1 2 1-2h3l1 2h3l2 4v5l-4 5v3H8v-3l-4-4zM7 10v2h10v-2z',
    hammer: 'M2 3h14l5 4v4h-7v12H9V11H2z',
    hand: 'M6 11V5a1.500 1.500 0 0 1 3 0v5h1V2.500a1.500 1.500 0 0 1 3 0V10h1V4a1.500 1.500 0 0 1 3 0v7h1V7a1.500 1.500 0 0 1 3 0v8c0 5-3 8-8 8c-4 0-6-2-8-5l-4-6c1-2 3-1 5-1z',
    lampe: 'M12 1a8 8 0 0 0-5 14.200V18h10v-2.800A8 8 0 0 0 12 1zM11 5h2v4h3l-5 6v-4H8zM8 19h8v2H8zM10 22h4v2h-4z',
    rauch: 'M7 20a5 5 0 0 1-1-9.900A6 6 0 0 1 17.500 8A6 6 0 0 1 18 20zM7 11h4v2H7zM12 14h5v2h-5z',
    gitter: 'M2 2h20v3H2zM2 19h20v3H2zM4 5h3v14H4zM10.500 5h3v14h-3zM17 5h3v14h-3z',
    schiff: 'M1 13c3-2 6-3 11-3s8 1 11 3c-2 4-6 6-11 6s-9-2-11-6zM7 9c0-3 2-6 5-6s5 3 5 6c-3-1-7-1-10 0zM5 13v2h3v-2zM10.500 14v2h3v-2zM16 13v2h3v-2z',
    ball: 'M12 1a11 11 0 1 0 0 22a11 11 0 0 0 0-22zM12 7l5 3.6-1.900 5.900H8.900L7 10.600zM11 3h2v3h-2zM3 11l3-1 .7 1.900-3 1zM21 11l-3-1-.7 1.900 3 1zM7.500 17l1.600 1.200-1.800 2.500-1.600-1.200zM16.500 17l-1.600 1.200 1.800 2.500 1.600-1.200z',
    herz: 'M12 22L2 12C-1 8 1 3 6 3c3 0 5 2 6 4c1-2 3-4 6-4c5 0 7 5 4 9z',
    krone: 'M2 6l5 5 5-8 5 8 5-5-2 14H4z',
    karten: 'M2 5l11-3 1 3H9v14l-3 1zM10 6h12v17H10zM16 10l-3 4.500 3 4.500 3-4.500z',
    uhr: 'M12 1a11 11 0 1 0 0 22a11 11 0 0 0 0-22zM12 4a8 8 0 1 1 0 16a8 8 0 0 1 0-16zM11 6h2v5.500l4 2.500-1 1.700-5-3.200z',
    note: 'M8 3l13-2v16a4 4 0 1 1-3-3.900V7l-7 1v11a4 4 0 1 1-3-3.900z',
    mund: 'M2 3h20v13H11l-6 6v-6H2zM6 7v2h12V7zM6 11v2h8v-2z',
    frage: 'M12 1c5 0 8 3 8 7c0 3-2 5-4 6.500c-1.500 1-2 1.500-2 3.500h-4c0-4 1-5 3-6.500c1.500-1 3-2 3-3.500c0-2-1.500-3-4-3c-2.500 0-4 1.500-4 4H4c0-5 3-8 8-8zM10 19.500h4V23h-4z',
    drift: 'M2 20c0-9 5-14 13-14V1l8 7-8 7v-5C9 10 6 13 6 20zM10 20c0-4 2-6 5-6v3c-1 0-2 1-2 3z',
    oel: 'M12 1c4 6 7 9 7 14a7 7 0 0 1-14 0c0-5 3-8 7-14zM8 14a4 4 0 0 0 4 5v-2a2 2 0 0 1-2-3z',
    magnet: 'M2 12a10 10 0 0 1 20 0v5h-6v-5a4 4 0 0 0-8 0v5H2zM2 19h6v4H2zM16 19h6v4h-6z',
    zu: 'M3 5l2-2 7 7 7-7 2 2-7 7 7 7-2 2-7-7-7 7-2-2 7-7z'
  };
  /* Ältere Handys kennen roundRect noch nicht. */
  const CR = root.CanvasRenderingContext2D; if (CR && !CR.prototype.roundRect) CR.prototype.roundRect = function (x, y, w, h, r) { r = Math.max(0, Math.min(+(Array.isArray(r) ? r[0] : r) || 0, Math.abs(w) / 2, Math.abs(h) / 2)); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };
  /* Sparstufe der gezeichneten Spiele: 3 volles Bild, 2 und 1 gröber, 0 auch ohne Leuchten. */
  let spar = 3;
  const paths = {};
  const svg = (name, cls) => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 24 24" class="${cls || 'ico'}" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${ICONS[name]}"/></svg>`; return t.content.firstChild; };
  function icon(g, name, x, y, size, col) {
    g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24); g.fillStyle = col;
    g.fill(paths[name] = paths[name] || new Path2D(ICONS[name]), 'evenodd'); g.restore();
  }
  /* Leuchtlinie aus drei Lagen; viel billiger als shadowBlur. path() zeichnet nur den Pfad. */
  function neon(g, col, w, path, hot) {
    g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = col;
    for (const [k, a] of spar < 1 ? [[1, 1]] : spar < 2 ? [[2.6, 0.22], [1, 1]] : [[5, 0.1], [2.6, 0.22], [1, 1]]) { g.lineWidth = w * k; g.globalAlpha = a; g.beginPath(); path(); g.stroke(); }
    if (hot) { g.strokeStyle = '#fff'; g.lineWidth = w * 0.35; g.globalAlpha = 0.85; g.beginPath(); path(); g.stroke(); }
    g.restore();
  }
  const halos = {};
  /* Weicher Lichtfleck, einmal vorgerendert. */
  function halo(g, x, y, r, col, a) {
    if (spar < 1) return;
    let c = halos[col];
    if (!c) {
      c = halos[col] = document.createElement('canvas'); c.width = c.height = 64;
      const h = c.getContext('2d'), q = h.createRadialGradient(32, 32, 0, 32, 32, 32);
      q.addColorStop(0, col); q.addColorStop(0.35, col + '66'); q.addColorStop(1, col + '00'); h.fillStyle = q; h.fillRect(0, 0, 64, 64);
    }
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a == null ? 0.6 : a; g.drawImage(c, x - r, y - r, 2 * r, 2 * r); g.restore();
  }

  // ---------- Spielbilder für die Auswahl ----------
  const THUMBS = {
    tron(g) {
      neon(g, '#28e7ff', 4, () => { g.moveTo(-10, 78); g.lineTo(96, 78); g.lineTo(96, 34); g.lineTo(190, 34); }, true);
      neon(g, '#ff3d81', 4, () => { g.moveTo(330, 100); g.lineTo(226, 100); g.lineTo(226, 62); g.lineTo(150, 62); }, true);
      halo(g, 190, 34, 34, '#28e7ff', 0.9); halo(g, 150, 62, 34, '#ff3d81', 0.9);
    },
    tanks(g) {
      neon(g, '#ff6a3d', 3, () => { g.moveTo(40, 10); g.lineTo(40, 60); g.lineTo(110, 60); g.moveTo(170, 120); g.lineTo(170, 70); g.moveTo(230, 20); g.lineTo(290, 20); g.lineTo(290, 70); });
      neon(g, '#ffb01f', 2, () => { g.moveTo(92, 92); g.lineTo(200, 14); g.lineTo(244, 50); }, true);
      tank(g, 78, 102, -0.62, 46, '#c6ff3d'); tank(g, 250, 88, 3.6, 46, '#28e7ff'); halo(g, 244, 50, 26, '#ffb01f', 1);
    },
    bombs(g) {
      g.fillStyle = 'rgba(255,61,129,.5)'; g.fillRect(-5, 48, 330, 24); g.fillRect(140, -5, 24, 130);
      g.fillStyle = '#ffd1e0'; g.fillRect(-5, 56, 330, 8); g.fillRect(148, -5, 8, 130);
      halo(g, 152, 60, 90, '#ff3d81', 0.9);
      for (const [x, y] of [[66, 12], [66, 84], [214, 12], [214, 84]]) block(g, x, y, 28, '#a56bff');
      icon(g, 'bomb', 152, 58, 44, '#fff');
    }
  };
  /* Unbewegter Hintergrund: einmal gezeichnet, danach nur noch kopiert. */
  const stills = {};
  function still(g, key, W, H, paint) {
    let c = stills[key];
    if (!c) { c = stills[key] = document.createElement('canvas'); const k = 1000 / Math.max(W, H); c.width = W * k; c.height = H * k; const h = c.getContext('2d'); h.scale(k, k); paint(h); }
    g.drawImage(c, 0, 0, W, H);
  }
  function thumb(id) {
    const c = document.createElement('canvas'); c.width = 640; c.height = 240; const g = c.getContext('2d'); g.scale(2, 2);
    g.strokeStyle = 'rgba(140,130,255,.13)'; g.beginPath(); for (let i = 0; i < 320; i += 20) { g.moveTo(i, 0); g.lineTo(i, 120); g.moveTo(0, i); g.lineTo(320, i); } g.stroke();
    g.translate(118, 4); g.scale(0.78, 0.78); (THUMBS[id] || Games[id].client.thumb)(g);
    const foto = Games[id].client.foto; if (foto) { const i = new Image(); i.onload = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(i, 0, 0, c.width, c.height); }; i.src = foto; } // bis dahin die Zeichnung
    return c;
  }
  /* Schwebepanzer; s = Länge. */
  function tank(g, x, y, a, s, col) {
    g.save(); g.translate(x, y); halo(g, 0, 0, s * 1.05, col, 0.45); g.rotate(a); g.scale(s, s);
    g.fillStyle = '#0a0916'; g.strokeStyle = col; g.lineWidth = 0.07; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0.5, -0.2); g.lineTo(0.5, 0.2); g.lineTo(0.28, 0.42); g.lineTo(-0.46, 0.42); g.lineTo(-0.34, 0); g.lineTo(-0.46, -0.42); g.lineTo(0.28, -0.42); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = col; g.fillRect(0.05, -0.08, 0.65, 0.16); g.beginPath(); g.arc(0, 0, 0.2, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.fillRect(0.56, -0.08, 0.14, 0.16); g.restore();
  }
  function block(g, x, y, s, col) {
    const c = s * 0.18;
    g.beginPath(); g.moveTo(x + c, y); g.lineTo(x + s, y); g.lineTo(x + s, y + s - c); g.lineTo(x + s - c, y + s); g.lineTo(x, y + s); g.lineTo(x, y + c); g.closePath();
    g.fillStyle = '#17132e'; g.fill(); g.strokeStyle = col; g.lineWidth = s * 0.055; g.stroke();
  }

  // ---------- Hintergrund der Menüs: Lichtspuren auf einem Raster ----------
  const Backdrop = {
    start() {
      if (this.on) return;
      this.on = true;
      if (!this.c) { this.c = document.createElement('canvas'); this.c.id = 'back'; document.body.prepend(this.c); }
      this.c.hidden = false;
      const G = 36, c = this.c, g = c.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let runners = [], last = 0;
      const spawn = i => ({ col: COLORS[(i * 1 + 1) % 5], x: Math.floor(Math.random() * c.width / G), y: Math.floor(Math.random() * c.height / G), d: Math.floor(Math.random() * 4), k: 0, pts: [] });
      const frame = t => {
        if (!this.on) return;
        if (!still) requestAnimationFrame(frame);
        if (t - last < 33) return;
        last = t;
        if (c.width !== innerWidth || c.height !== innerHeight) { c.width = innerWidth; c.height = innerHeight; runners = [0, 1, 2, 3].map(spawn); if (still) runners.forEach(r => { for (let i = 0; i < 90; i++) step(r); }); }
        g.clearRect(0, 0, c.width, c.height);
        g.strokeStyle = 'rgba(140,130,255,.07)'; g.lineWidth = 1; g.beginPath();
        for (let x = 0.5; x < c.width; x += G) { g.moveTo(x, 0); g.lineTo(x, c.height); }
        for (let y = 0.5; y < c.height; y += G) { g.moveTo(0, y); g.lineTo(c.width, y); }
        g.stroke();
        runners.forEach((r, i) => {
          if (!still) step(r);
          if (r.x < -2 || r.y < -2 || r.x * G > c.width + 72 || r.y * G > c.height + 72) runners[i] = spawn(i);
          if (r.pts.length < 2) return;
          g.globalAlpha = 0.5; neon(g, r.col, 2, () => { r.pts.forEach((p, j) => j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); }); g.globalAlpha = 1;
          const h = r.pts[r.pts.length - 1]; halo(g, h[0], h[1], 20, r.col, 0.7);
        });
      };
      const D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      function step(r) {
        r.k += 0.14;
        if (r.k >= 1) { r.x += D[r.d][0]; r.y += D[r.d][1]; r.k = 0; if (Math.random() < 0.3) r.d = (r.d + (Math.random() < 0.5 ? 1 : 3)) % 4; }
        r.pts.push([(r.x + D[r.d][0] * r.k) * G + 0.5, (r.y + D[r.d][1] * r.k) * G + 0.5]); if (r.pts.length > 90) r.pts.shift();
      }
      requestAnimationFrame(frame);
    },
    stop() { this.on = false; if (this.c) this.c.hidden = true; }
  };
  Object.assign(root, { COLORS, Looks: { svg, icon, neon, halo, still, thumb, tank, block, Backdrop, get spar() { return spar; }, set spar(n) { spar = n; } } });
})(globalThis);
