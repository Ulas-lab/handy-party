/* Sumo-Kugeln: die anderen von der bröckelnden Plattform rempeln. */
(function (root) {
  'use strict';
  const { f, turn, dir } = Kit;
  const W = 15, H = 10, CELL = 0.66, R = 0.6, CX = W / 2, CY = H / 2, SAFE = 8, SHRINK = 42, WARN = 1.6, KINDS = ['schild', 'tempo'];
  const SIZE = { 2: [5.2, 3.8], 3: [5.8, 4.1], 4: [6.4, 4.5] };

  /* Sechseckfelder, sortiert in der Reihenfolge, in der sie wegbrechen (außen zuerst). */
  function field(n, rng) {
    const [rx, ry] = SIZE[Math.min(4, Math.max(2, n))], out = [];
    for (let j = -6; j <= 6; j++) for (let i = -7; i <= 7; i++) {
      const x = (i + (j & 1) / 2) * CELL * 1.74, y = j * CELL * 1.51, d = Math.hypot(x / rx, y / ry);
      if (d <= 1) out.push([f(CX + x), f(CY + y), d + rng() * 0.16]);
    }
    return out.sort((a, b) => b[2] - a[2]).map(c => [c[0], c[1]]);
  }

  const create = c => Match(c, m => {
    let cells, men, items, gone, warned, nextItem, uid = 1;
    const count = t => t < SAFE ? 0 : t < SAFE + SHRINK ? Math.floor((t - SAFE) / SHRINK * (cells.length - 7)) : t < 58 ? cells.length - 7 : Math.min(cells.length, cells.length - 7 + Math.floor((t - 58) * 1.2));
    const firm = (x, y, from) => { for (let i = from; i < cells.length; i++) if (Math.hypot(cells[i][0] - x, cells[i][1] - y) < CELL * 1.05) return true; return false; };
    const living = () => [...m.alive].filter(id => !men[id].out);

    function think(id, t, level, dt) {
      if ((t.wait -= dt) > 0) return;
      t.wait = [0.24, 0.12, 0.05][level];
      const foes = living().filter(q => q !== id).map(q => men[q]).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y));
      const home = Math.atan2(CY - t.y, CX - t.x), look = [0.4, 0.55, 0.65][level], from = level ? warned : gone;
      if (!firm(t.x + t.vx * look, t.y + t.vy * look, from) || !firm(t.x, t.y, from)) { t.want = home; return; }
      if (!foes.length) { t.want = Math.hypot(CX - t.x, CY - t.y) > 0.3 ? home : null; return; }
      const foe = foes[0], dist = Math.hypot(foe.x - t.x, foe.y - t.y), a = Math.atan2(foe.y + foe.vy * 0.15 * level - t.y, foe.x + foe.vx * 0.15 * level - t.x);
      const mine = Math.hypot(t.x - CX, t.y - CY), his = Math.hypot(foe.x - CX, foe.y - CY);
      const item = level && items.find(i => Math.hypot(i.x - t.x, i.y - t.y) < 2.2 && firm(i.x, i.y, warned));
      if (item) { t.want = Math.atan2(item.y - t.y, item.x - t.x); return; }
      // Von innen nach außen drücken; steht der Gegner weiter innen, erst um ihn herum.
      const out = Math.atan2(foe.y - CY, foe.x - CX), good = Math.abs(turn(out - a)) < 1.3 || his < 0.8;
      if (good || mine < his) t.want = a + (c.rng() - 0.5) * [0.9, 0.35, 0.1][level];
      else { const gx = foe.x - Math.cos(out) * 1.4, gy = foe.y - Math.sin(out) * 1.4; t.want = Math.atan2(gy - t.y, gx - t.x); }
      const land = firm(t.x + Math.cos(a) * 2, t.y + Math.sin(a) * 2, from), edge = !firm(foe.x + Math.cos(a) * 2.6, foe.y + Math.sin(a) * 2.6, from);
      if (t.cool <= 0 && dist < 2.4 && good && (land || dist < 1.5) && c.rng() < [0.12, 0.35, edge ? 0.95 : 0.3][level]) { t.want = a; t.tap = true; }
    }

    return {
      first: 5, rounds: 5, every: 0.05, hold: true,
      setup() {
        cells = field(m.ids.length, c.rng); men = {}; items = []; gone = warned = 0; nextItem = 5;
        const [rx, ry] = SIZE[Math.min(4, Math.max(2, m.ids.length))], off = c.rng() * 6.28;
        m.ids.forEach((id, i) => { const a = off + i / m.ids.length * 2 * Math.PI; men[id] = { x: CX + Math.cos(a) * rx * 0.6, y: CY + Math.sin(a) * ry * 0.6, vx: 0, vy: 0, want: null, cool: 0, dash: 0, heavy: 0, fast: 0, off: 0, wait: 0 }; });
      },
      input(id, a) { const t = men[id]; if ('d' in a) t.want = dir(a.d); if (a.b) t.tap = true; },
      sim(dt) {
        gone = count(m.time); warned = Math.max(gone, count(m.time + WARN));
        const ids = living();
        for (const id of ids) {
          const t = men[id];
          if (id in m.bots) think(id, t, m.bots[id], dt);
          t.cool -= dt; t.dash -= dt; t.heavy -= dt; t.fast -= dt;
          if (t.want !== null) { const p = t.fast > 0 ? 12.5 : 8.5; t.vx += Math.cos(t.want) * p * dt; t.vy += Math.sin(t.want) * p * dt; }
          if (t.tap && t.cool <= 0) {
            const a = t.want !== null ? t.want : Math.atan2(t.vy, t.vx);
            t.vx += Math.cos(a) * 4.8; t.vy += Math.sin(a) * 4.8; t.dash = 0.35; t.cool = 1.8; c.emit(['shot', t.x, t.y]);
          }
          t.tap = false;
          const k = Math.exp(-2 * dt); t.vx *= k; t.vy *= k; t.x += t.vx * dt; t.y += t.vy * dt;
          const n = items.findIndex(i => Math.hypot(i.x - t.x, i.y - t.y) < 0.8);
          if (n >= 0) { const it = items.splice(n, 1)[0]; if (it.k) t.fast = 5; else t.heavy = 5; c.emit(['pick', it.x, it.y]); }
        }
        for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
          const a = men[ids[i]], b = men[ids[j]], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01;
          if (d >= 2 * R) continue;
          const nx = dx / d, ny = dy / d, gap = (2 * R - d) / 2, rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          a.x -= nx * gap; a.y -= ny * gap; b.x += nx * gap; b.y += ny * gap;
          if (rel <= 0) continue;
          const ma = (a.dash > 0 ? 2.2 : 1) * (a.heavy > 0 ? 3 : 1), mb = (b.dash > 0 ? 2.2 : 1) * (b.heavy > 0 ? 3 : 1), q = (1.55 * rel + 0.8) / (1 / ma + 1 / mb);
          a.vx -= nx * q / ma; a.vy -= ny * q / ma; b.vx += nx * q / mb; b.vy += ny * q / mb;
          if (rel > 4) { c.emit(['boom', a.x + nx * R, a.y + ny * R, 0.45, 0]); c.emit(['hit', b.x, b.y, ids[j]]); c.emit(['hit', a.x, a.y, ids[i]]); } else if (rel > 1) c.emit(['clang', a.x, a.y]);
        }
        for (const id of ids) {
          const t = men[id];
          t.off = firm(t.x, t.y, gone) ? 0 : t.off + dt;
          if (t.off > 0.09) { t.out = true; m.kill(id); c.emit(['boom', t.x, t.y, 0.9, id]); }
        }
        items = items.filter(i => firm(i.x, i.y, gone));
        if ((nextItem -= dt) <= 0) {
          nextItem = 6;
          if (items.length < 2 && warned < cells.length) { const q = cells[m.int(warned, cells.length - 1)]; items.push({ i: uid++, x: q[0], y: q[1], k: m.int(0, 1) }); }
        }
      },
      map: () => ({ cells }),
      snap: () => ({ p: living().map(id => { const t = men[id]; return [id, f(t.x), f(t.y), t.heavy > 0 ? 1 : 0, t.fast > 0 ? 1 : 0, t.dash > 0 ? 1 : 0, f(Math.max(0, t.cool / 1.8))]; }), i: items.map(i => [i.x, i.y, i.k]), n: gone, w: warned }),
      get men() { return men; }, get cells() { return cells; }
    };
  });

  const hex = (g, x, y, s, a) => { g.beginPath(); for (let k = 0; k < 6; k++) g[k ? 'lineTo' : 'moveTo'](x + Math.cos(k * Math.PI / 3 + Math.PI / 6 + a) * s, y + Math.sin(k * Math.PI / 3 + Math.PI / 6 + a) * s); g.closePath(); };
  /* Kugel mit grimmigem Blick; a = Rollrichtung. */
  function ball(g, x, y, s, col, a, spin) {
    g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(x + s * 0.14, y + s * 0.7, s, s * 0.5, 0, 0, 7); g.fill();
    Looks.halo(g, x, y, s * 1.8, col, 0.6);
    g.fillStyle = col; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
    g.strokeStyle = 'rgba(7,6,15,.6)'; g.lineWidth = s * 0.13; g.save(); g.translate(x, y); g.rotate(a); const k = Math.cos(spin); g.beginPath(); g.ellipse(0, 0, s * Math.abs(k) * 0.9 + 0.01, s * 0.94, 0, k > 0 ? -1.57 : 1.57, k > 0 ? 1.57 : 4.71); g.stroke(); g.restore();
    g.strokeStyle = 'rgba(7,6,15,.45)'; g.lineWidth = s * 0.1; g.beginPath(); g.arc(x, y, s * 0.95, 0, 7); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(x - s * 0.36, y - s * 0.55, s * 0.24, s * 0.13, -0.6, 0, 7); g.fill();
    const ex = x + Math.cos(a) * s * 0.2, ey = y + Math.sin(a) * s * 0.16;
    g.fillStyle = '#07060f'; g.beginPath(); g.ellipse(ex - s * 0.27, ey, s * 0.13, s * 0.21, 0, 0, 7); g.ellipse(ex + s * 0.27, ey, s * 0.13, s * 0.21, 0, 0, 7); g.fill();
    g.strokeStyle = '#07060f'; g.lineWidth = s * 0.13; g.lineCap = 'round'; g.beginPath(); g.moveTo(ex - s * 0.5, ey - s * 0.4); g.lineTo(ex - s * 0.12, ey - s * 0.24); g.moveTo(ex + s * 0.5, ey - s * 0.4); g.lineTo(ex + s * 0.12, ey - s * 0.24); g.stroke();
  }
  const client = {
    W, H, quer: true, delay: 60, control: 'stick', button: 'tempo', edge: '#a56bff', open: true, hint: 'Rempel sie runter!',
    energy: (S, p) => 1 - p[6],
    draw(g, S) {
      const s = S.snap, cells = S.map.cells, d = S.sumo = S.sumo || { n: s.n, fall: [], look: {} };
      Looks.still(g, 'sumo', W, H, k => {
        k.fillStyle = '#07060f'; k.fillRect(0, 0, W, H);
        for (let i = 9; i > 0; i--) { k.strokeStyle = `rgba(255,106,61,${0.04 + 0.02 * (9 - i)})`; k.lineWidth = 0.05; hex(k, CX, CY, i * 1.05, i * 0.07); k.stroke(); }
        for (let i = 0; i < 70; i++) { k.fillStyle = `rgba(207,202,255,${Math.random() * 0.5})`; k.fillRect(Math.random() * W, Math.random() * H, 0.04, 0.04); }
      });
      for (; d.n < s.n; d.n++) d.fall.push({ c: cells[d.n], t: S.t });
      d.fall = d.fall.filter(q => S.t - q.t < 900);
      for (const q of d.fall) { const k = (S.t - q.t) / 900, x = q.c[0] + (q.c[0] - CX) * k * 0.12, y = q.c[1] + k * k * 0.8; hex(g, x, y, CELL * (1 - k * 0.7), k * 1.5); g.globalAlpha = 1 - k; g.fillStyle = '#3a130c'; g.fill(); g.strokeStyle = '#ff6a3d'; g.lineWidth = 0.05; g.stroke(); g.globalAlpha = 1; }
      g.fillStyle = '#1a0f2e'; for (let i = s.n; i < cells.length; i++) { hex(g, cells[i][0], cells[i][1] + 0.18, CELL * 0.95, 0); g.fill(); }
      const blink = 0.5 + 0.5 * Math.sin(S.t / 70);
      g.lineWidth = 0.045;
      for (let i = s.n; i < cells.length; i++) {
        const [x, y] = cells[i], hot = i < s.w, r = i / cells.length;
        hex(g, x, y, CELL * 0.95, 0); g.fillStyle = hot ? '#5a1a16' : r > 0.85 ? '#4b2c86' : r > 0.5 ? '#33206a' : '#271953'; g.fill(); g.strokeStyle = hot ? '#ff6a3d' : '#7f5bee'; g.stroke();
        if (hot) { Looks.halo(g, x, y, 0.9, '#ff3d3d', 0.3 + 0.4 * blink); g.strokeStyle = '#ffb01f'; g.beginPath(); g.moveTo(x - 0.35, y - 0.18); g.lineTo(x - 0.08, y - 0.04); g.lineTo(x + 0.06, y + 0.18); g.lineTo(x + 0.35, y + 0.24); g.stroke(); }
      }
      for (const i of s.i) { const col = i[2] ? '#ffb01f' : '#28e7ff'; Looks.halo(g, i[0], i[1], 0.9, col, 0.7); Looks.icon(g, KINDS[i[2]], i[0], i[1], 0.7 + 0.05 * Math.sin(S.t / 180), col); }
      for (const p of s.p) {
        const o = d.look[p[0]] = d.look[p[0]] || { x: p[1], y: p[2], a: 0, spin: 0, h: [] }, dx = p[1] - o.x, dy = p[2] - o.y, v = Math.hypot(dx, dy), col = S.color(p[0]);
        if (v > 0.004) o.a += turn(Math.atan2(dy, dx) - o.a) * 0.25;
        o.spin += v / R; o.x = p[1]; o.y = p[2]; o.h.push([p[1], p[2]]); if (o.h.length > 12) o.h.shift();
        if (p[5] || p[4]) Looks.neon(g, col, 0.22, () => o.h.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
        ball(g, p[1], p[2], R, col, o.a, o.spin);
        if (p[3]) Looks.neon(g, '#28e7ff', 0.06, () => g.arc(p[1], p[2], R + 0.16, 0, 7), true);
        S.tag(p[0], p[1], p[2] - 0.95);
      }
    },
    thumb(g) {
      for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) { hex(g, 60 + i * 34 + (j & 1) * 17, 6 + j * 29, 18.5, 0); g.fillStyle = '#33206a'; g.fill(); g.strokeStyle = '#7f5bee'; g.lineWidth = 1.5; g.stroke(); }
      Looks.halo(g, 172, 62, 50, '#ffb01f', 0.9); ball(g, 130, 74, 32, '#c6ff3d', -0.3, 1); ball(g, 212, 48, 32, '#ff3d81', 2.8, 2);
    }
  };
  (root.Games = root.Games || {}).sumo = { name: 'Sumo-Kugeln', info: 'Rempel alle von der Plattform!', max: 4, create, client };
})(globalThis);
