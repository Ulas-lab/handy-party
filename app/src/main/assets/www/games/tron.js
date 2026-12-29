/* Tron-Arena: Leuchtspuren auf einem Raster. Turbo = zwei Felder pro Takt, Spur hat regelmäßig Lücken. */
(function (root) {
  'use strict';
  const W = 60, H = 34, TICK = 0.09, DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const TRAIL = 16, GAP = 2, BOOST_USE = 0.055, BOOST_FILL = 0.011;

  const create = c => Match(c, m => {
    let bikes, grid, fresh, acc;
    const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !grid[y * W + x];
    /* Erreichbare Felder ab x,y, höchstens max. */
    function space(x, y, max) {
      if (!open(x, y)) return 0;
      const seen = new Set([y * W + x]), q = [[x, y]];
      for (let i = 0; i < q.length && q.length < max; i++) for (let d = 0; d < 4; d++) {
        const a = q[i][0] + DX[d], b = q[i][1] + DY[d], k = b * W + a;
        if (open(a, b) && !seen.has(k)) { seen.add(k); q.push([a, b]); }
      }
      return q.length;
    }
    /* Felder, die von x,y aus früher erreichbar sind als für jeden Gegner. */
    function territory(x, y, heads) {
      const owner = new Uint8Array(W * H), q = [[x, y, 1], ...heads.map(h => [h.x, h.y, 2])];
      let n = 0; owner[y * W + x] = 1;
      for (let i = 0; i < q.length; i++) {
        const [a, b, o] = q[i]; if (o === 1) n++;
        for (let d = 0; d < 4; d++) { const e = a + DX[d], f = b + DY[d]; if (open(e, f) && !owner[f * W + e]) { owner[f * W + e] = o; q.push([e, f, o]); } }
      }
      return n;
    }
    const run = (b, d) => { let n = 0; while (n < 20 && open(b.x + DX[d] * (n + 1), b.y + DY[d] * (n + 1))) n++; return n; };
    function think(id, level) {
      const b = bikes[id];
      b.boost = false;
      if (c.rng() < [0.12, 0.06, 0][level]) return; // kleine Unaufmerksamkeit
      const heads = [...m.alive].filter(q => q !== id).map(q => bikes[q]);
      let best = b.d, top = -1;
      for (const d of [b.d, (b.d + 1) % 4, (b.d + 3) % 4]) {
        const x = b.x + DX[d], y = b.y + DY[d], free = run(b, d);
        if (!free) continue;
        let s = level === 2 ? territory(x, y, heads) : level ? space(x, y, 45) : 50;
        // Am Rand entlang fahren spart Platz.
        if (level === 2) for (let e = 0; e < 4; e++) if (!open(x + DX[e], y + DY[e])) s += 1.5;
        s += Math.min(free, [3, 8, 3][level]) * 2 + c.rng() * [8, 5, 3][level] + (d === b.d ? 6 : 0);
        if (level && heads.some(h => Math.abs(h.x - x) + Math.abs(h.y - y) <= 1)) s -= 60; // möglicher Frontalcrash
        if (s > top) { top = s; best = d; }
      }
      b.d = best;
      b.boost = level > 0 && b.e > 0.6 && run(b, best) > 14 && heads.some(h => Math.hypot(h.x - b.x, h.y - b.y) < 14);
    }
    return {
      first: 5, rounds: 5, every: 0,
      setup() {
        grid = new Uint8Array(W * H); fresh = []; acc = 0; bikes = {};
        // Startplätze im Kreis, Fahrtrichtung quer zur Mitte, damit niemand sofort frontal zusammenstößt.
        const off = c.rng();
        m.ids.forEach((id, i) => {
          const a = (i + off) / m.ids.length * Math.PI * 2, x = Math.round(W / 2 + Math.cos(a) * W * 0.33), y = Math.round(H / 2 + Math.sin(a) * H * 0.33);
          const d = Math.abs(W / 2 - x) / W > Math.abs(H / 2 - y) / H ? (y < H / 2 ? 2 : 0) : (x < W / 2 ? 1 : 3);
          bikes[id] = { x, y, d, q: [], n: 0, e: 1, boost: false, slot: i + 1 };
          grid[y * W + x] = i + 1;
        });
      },
      input(id, a) {
        const b = bikes[id];
        if (Number.isInteger(a.d) && a.d >= 0 && a.d < 4) {
          const last = b.q.length ? b.q[b.q.length - 1] : b.d;
          if (b.q.length < 2 && (a.d - last) % 2 !== 0) b.q.push(a.d);
        }
        if ('b' in a) b.boost = !!a.b;
      },
      sim(dt) {
        acc += dt;
        if (acc < TICK - 1e-6) return;
        acc -= TICK; m.dirty = true;
        const run = new Map();
        for (const id of m.alive) {
          const b = bikes[id];
          if (id in m.bots) think(id, m.bots[id]);
          if (b.q.length) b.d = b.q.shift();
          b.fast = b.boost && b.e >= BOOST_USE;
          b.e = b.fast ? b.e - BOOST_USE : Math.min(1, b.e + BOOST_FILL);
          run.set(id, b.fast ? 2 : 1);
        }
        const dead = new Set();
        for (let s = 0; s < 2; s++) {
          const target = new Map();
          for (const [id, n] of run) {
            if (n <= s || dead.has(id)) continue;
            const b = bikes[id], x = b.x + DX[b.d], y = b.y + DY[b.d], cell = y * W + x;
            if (x < 0 || y < 0 || x >= W || y >= H || grid[cell]) { dead.add(id); continue; }
            if (target.has(cell)) { dead.add(id); dead.add(target.get(cell)); } else target.set(cell, id);
          }
          for (const [cell, id] of target) {
            const b = bikes[id];
            b.x = cell % W; b.y = (cell - b.x) / W;
            if (++b.n % (TRAIL + GAP) < TRAIL) { grid[cell] = b.slot; fresh.push(cell, b.slot); }
          }
        }
        dead.forEach(id => { m.kill(id); c.emit(['boom', bikes[id].x + 0.5, bikes[id].y + 0.5, 3, id]); });
      },
      // Die Spur als Text, ein Zeichen pro Feld.
      map: () => ({ W, H, grid: Array.from(grid).join('') }),
      snap() {
        const s = { p: m.ids.map(id => { const b = bikes[id]; return [id, b.x, b.y, b.d, m.alive.has(id) ? 1 : 0, b.fast ? 1 : 0, Math.round(b.e * 100)]; }), c: fresh };
        fresh = []; return s;
      },
      get bikes() { return bikes; }, get grid() { return grid; }
    };
  });

  const PX = 12; // Auflösung der Spur-Ebene je Feld
  /* Spur auf eine eigene Ebene malen; pro Bild wird sie nur noch kopiert. */
  function paint(S, cell, slot) {
    const g = S.trail, u = S.tief, x = (cell % W + 0.5) * PX, y = (Math.floor(cell / W) + 0.5) * PX, col = S.color(S.map.ids[slot - 1]);
    u.fillStyle = col; u.fillRect(x - PX * 0.52, y - PX * 0.52, PX * 1.04, PX * 1.04); u.fillStyle = 'rgba(6,4,20,.62)'; u.fillRect(x - PX * 0.52, y - PX * 0.52, PX * 1.04, PX * 1.04);
    Looks.halo(u, x, y, PX * 2, col, 0.25);
    g.fillStyle = col; g.fillRect(x - PX * 0.52, y - PX * 0.52, PX * 1.04, PX * 1.04);
    g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(x - PX * 0.2, y - PX * 0.2, PX * 0.4, PX * 0.4);
  }
  /* Dunkler Glasboden: Platten, feines Raster, Lichtschein in der Mitte; einmal gemalt. */
  const boden = g => {
    const q = g.createRadialGradient(W / 2, H / 2, 2, W / 2, H / 2, W * 0.6); q.addColorStop(0, '#152450'); q.addColorStop(0.55, '#0f1434'); q.addColorStop(1, '#0a0820'); g.fillStyle = q; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) { g.fillStyle = (x + y) / 4 % 2 ? 'rgba(90,120,255,.05)' : 'rgba(0,0,0,.14)'; g.fillRect(x, y, 4, 4); g.fillStyle = 'rgba(150,190,255,.07)'; g.beginPath(); g.moveTo(x + 0.3, y + 0.3); g.lineTo(x + 2.4, y + 0.3); g.lineTo(x + 0.3, y + 2.4); g.fill(); }
    g.strokeStyle = 'rgba(90,150,255,.28)'; g.lineWidth = 0.07; g.beginPath(); for (let x = 4; x < W; x += 4) { g.moveTo(x, 0); g.lineTo(x, H); } for (let y = 4; y < H; y += 4) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke();
    g.fillStyle = 'rgba(140,220,255,.5)'; for (let y = 4; y < H; y += 4) for (let x = 4; x < W; x += 4) g.fillRect(x - 0.12, y - 0.12, 0.24, 0.24);
  };
  const client = {
    W, H, quer: true, delay: 95, control: 'swipe', button: 'turbo', edge: '#28e7ff',
    onMap(S) {
      const lage = () => { const c = document.createElement('canvas'); c.width = W * PX; c.height = H * PX; return c.getContext('2d'); };
      if (!S.trail) { S.trail = lage(); S.tief = lage(); } // oben die Leuchtkante, darunter versetzt die dunkle Wandseite
      S.trail.clearRect(0, 0, W * PX, H * PX); S.tief.clearRect(0, 0, W * PX, H * PX);
      [...S.map.grid].forEach((k, i) => { if (+k) paint(S, i, +k); });
    },
    onSnap(S, s) { for (let i = 0; i < s.c.length; i += 2) paint(S, s.c[i], s.c[i + 1]); },
    energy: (S, p) => p[6] / 100,
    draw(g, S) {
      Looks.still(g, 'tron', W, H, boden);
      if (Looks.spar > 0) g.drawImage(S.tief.canvas, 0, 0.62, W, H); g.drawImage(S.tief.canvas, 0, 0.32, W, H);
      g.drawImage(S.trail.canvas, 0, -0.1, W, H);
      for (const p of S.snap.p) {
        if (!p[4]) continue;
        const x = p[1] + 0.5, y = p[2] + 0.5, col = S.color(p[0]), a = (p[3] - 1) * Math.PI / 2;
        Looks.halo(g, x, y, p[5] ? 5 : 3, col, 0.95);
        g.save(); g.translate(x, y); g.rotate(a);
        if (p[5]) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-1, -0.5); g.lineTo(-3.2 - Math.random(), 0); g.lineTo(-1, 0.5); g.fill(); }
        g.fillStyle = '#fff'; g.beginPath(); g.moveTo(1.5, 0); g.lineTo(-0.9, -0.85); g.lineTo(-0.4, 0); g.lineTo(-0.9, 0.85); g.fill();
        g.restore();
        S.tag(p[0], x, y - 2.6);
      }
    }
  };
  (root.Games = root.Games || {}).tron = { name: 'Tron-Arena', info: 'Wische zum Lenken. Fahr in keine Spur!', create, client };
})(globalThis);
