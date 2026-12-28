/* Neon-Hockey: jeder verteidigt sein Tor; wer keine Leben mehr hat, ist raus und sein Tor wird zur Wand. */
(function (root) {
  'use strict';
  const { f, dir, clamp } = Kit;
  const W = 15, H = 10, B = 0.35, K = 1.5, R = 0.72, PR = 0.34, CX = W / 2, CY = H / 2;
  // Tore: 0 links, 1 rechts, 2 oben, 3 unten. o = Richtung nach außen, half = halbe Breite.
  const GOALS = [{ x: B, y: CY, ox: -1, oy: 0, half: 1.9 }, { x: W - B, y: CY, ox: 1, oy: 0, half: 1.9 }, { x: CX, y: B, ox: 0, oy: -1, half: 2.2 }, { x: CX, y: H - B, ox: 0, oy: 1, half: 2.2 }];
  const Q = Math.SQRT1_2, CORNER = (CX - B) * Q + (CY - B) * Q - K * Q;
  const WALLS = [...GOALS.map(g => [g.ox, g.oy, Math.abs((g.x - CX) * g.ox + (g.y - CY) * g.oy)]), [Q, Q, CORNER], [-Q, Q, CORNER], [Q, -Q, CORNER], [-Q, -Q, CORNER]];
  const LOOSE = [8, 20, 34, 50]; // ab dann kommt je ein weiterer Puck dazu

  const create = c => Match(c, m => {
    let men, pucks, items, nextItem, uid = 1, added;
    // Menschen bekommen zuerst die Tore links und rechts.
    const order = [...m.ids].sort((a, b) => (a in m.bots) - (b in m.bots)), slot = Object.fromEntries(order.map((id, i) => [id, i % 4]));
    const owner = i => order.find(id => slot[id] === i && m.alive.has(id) && men[id].lives > 0);
    const living = () => m.ids.filter(id => m.alive.has(id) && men[id].lives > 0);
    const drop = wait => pucks.push({ i: uid++, x: CX + (c.rng() - 0.5) * 2, y: CY, vx: 0, vy: 0, wait });

    function think(id, t, level, dt) {
      if ((t.think -= dt) > 0) return;
      t.think = [0.2, 0.1, 0.04][level];
      const g = GOALS[slot[id]], along = p => g.ox ? p.y - g.y : p.x - g.x, depth = p => -((p.x - g.x) * g.ox + (p.y - g.y) * g.oy);
      // Gefährlichster Puck: der, der zuerst an der eigenen Linie ist.
      let best = null, bt = 99;
      for (const p of pucks) { if (p.wait > 0) continue; const out = p.vx * g.ox + p.vy * g.oy, q = out > 0.5 ? depth(p) / out : 5 + depth(p); if (q < bt) { bt = q; best = p; } }
      const go = (x, y) => { const d = Math.hypot(x - t.x, y - t.y); t.want = d < 0.12 ? null : Math.atan2(y - t.y, x - t.x); };
      const guard = a => { const d = 1.05; go(g.x - g.ox * d + (g.ox ? 0 : a), g.y - g.oy * d + (g.oy ? 0 : a)); };
      if (!best) return guard(0);
      const err = t.err = c.rng() < 0.15 ? (c.rng() - 0.5) * [2.6, 1.1, 0.25][level] : t.err || 0, dp = depth(best), out = best.vx * g.ox + best.vy * g.oy, dist = Math.hypot(best.x - t.x, best.y - t.y);
      if (dp < [3, 4.5, 6][level] && (out < 3 || dist < 1.6) && depth(t) < dp + 0.3) {
        // Hinter den Puck und in Richtung eines fremden Tors schlagen.
        const foe = living().filter(q => q !== id).sort((a, b) => men[a].lives - men[b].lives)[0], e = foe ? GOALS[slot[foe]] : { x: CX, y: CY };
        const a = Math.atan2(e.y - best.y, e.x - best.x) + err * 0.2, px = best.x + best.vx * 0.1 - Math.cos(a) * 0.95, py = best.y + best.vy * 0.1 - Math.sin(a) * 0.95;
        if (Math.hypot(px - t.x, py - t.y) < 0.45 || dist < 1.2) { t.want = Math.atan2(best.y - t.y, best.x - t.x); if (level && t.cool <= 0 && dist < 1.8 && c.rng() < 0.5) t.tap = true; } else go(px, py);
        return;
      }
      const time = out > 0.5 ? Math.max(0, dp - 1) / out : 0, side = along({ x: best.x + (g.ox ? 0 : best.vx * time), y: best.y + (g.oy ? 0 : best.vy * time) });
      guard(clamp((out > 0.5 ? side : along(best) * 0.45) + err, -g.half, g.half));
    }

    function goal(id, p) {
      const t = men[id], g = GOALS[slot[id]];
      if (t.shield) { t.shield = false; const s = p.vx * g.ox + p.vy * g.oy; p.vx -= 2 * s * g.ox; p.vy -= 2 * s * g.oy; p.x -= g.ox * 0.7; p.y -= g.oy * 0.7; c.emit(['clang', p.x, p.y]); return; }
      p.dead = true; t.lives--;
      if (t.lives <= 0) { m.kill(id); c.emit(['boom', g.x, g.y, 1.6, id]); } else { c.emit(['boom', p.x, p.y, 1.1, 0]); c.emit(['hit', p.x, p.y, id]); }
    }
    function walls(p, dt) {
      WALLS.forEach(([nx, ny, d], i) => {
        const s = (p.x - CX) * nx + (p.y - CY) * ny - (d - PR);
        if (s <= 0 || p.dead) return;
        if (i < 4) { const id = owner(i), g = GOALS[i]; if (id !== undefined && Math.abs(g.ox ? p.y - g.y : p.x - g.x) < g.half) { if (s > 2 * PR) goal(id, p); return; } }
        p.x -= nx * s; p.y -= ny * s;
        const v = p.vx * nx + p.vy * ny;
        if (v > 0) { p.vx -= 1.95 * v * nx; p.vy -= 1.95 * v * ny; p.vx += (c.rng() - 0.5) * 0.3; p.vy += (c.rng() - 0.5) * 0.3; if (v > 2) c.emit(['drop', p.x, p.y]); }
      });
    }

    return {
      first: 5, rounds: 3, every: 0.05, hold: true,
      setup() {
        men = {}; pucks = []; items = []; nextItem = 9; added = 0;
        for (const id of m.ids) { const g = GOALS[slot[id]]; men[id] = { x: g.x - g.ox * 1.4, y: g.y - g.oy * 1.4, vx: 0, vy: 0, want: null, lives: 3, cool: 0, dash: 0, shield: false, think: 0 }; }
        drop(0.4);
      },
      input(id, a) { const t = men[id]; if ('d' in a) t.want = dir(a.d); if (a.b) t.tap = true; },
      sim(dt) {
        for (const id of living()) {
          const t = men[id], bot = id in m.bots, top = bot ? [4, 5.4, 6.6][m.bots[id]] : 6.8;
          if (bot) think(id, t, m.bots[id], dt);
          t.cool -= dt; t.dash -= dt;
          if (t.tap && t.cool <= 0) { t.dash = 0.16; t.cool = 1.3; t.da = t.want !== null ? t.want : Math.atan2(CY - t.y, CX - t.x); c.emit(['shot', t.x, t.y]); }
          t.tap = false;
          const go = t.dash > 0 ? t.da : t.want, sp = t.dash > 0 ? 13 : top, tx = go === null ? 0 : Math.cos(go) * sp, ty = go === null ? 0 : Math.sin(go) * sp, k = Math.min(1, (t.dash > 0 ? 40 : 14) * dt);
          t.vx += (tx - t.vx) * k; t.vy += (ty - t.vy) * k; t.x += t.vx * dt; t.y += t.vy * dt;
          const n = items.findIndex(i => Math.hypot(i.x - t.x, i.y - t.y) < 1);
          if (n >= 0) { const it = items.splice(n, 1)[0]; if (it.k) { if (pucks.length < 5) { drop(0); drop(0); } } else t.shield = true; c.emit(['pick', it.x, it.y]); }
        }
        const ids = living();
        for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
          const a = men[ids[i]], b = men[ids[j]], d = Math.hypot(b.x - a.x, b.y - a.y) || 0.01, o = (2 * R - d) / 2;
          if (o > 0) { const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o; }
        }
        const fence = t => WALLS.forEach(([nx, ny, d]) => { const s = (t.x - CX) * nx + (t.y - CY) * ny - (d - R); if (s > 0) { t.x -= nx * s; t.y -= ny * s; } });
        ids.forEach(id => fence(men[id]));
        for (const p of pucks) {
          if (p.wait > 0) { if ((p.wait -= dt) > 0) continue; }
          if (!p.vx && !p.vy) { const g = GOALS[slot[ids[m.int(0, ids.length - 1)]]], a = Math.atan2(g.y - p.y, g.x - p.x) + (c.rng() - 0.5) * 1.2; p.vx = Math.cos(a) * 4; p.vy = Math.sin(a) * 4; }
          for (let k = 0; k < 3 && !p.dead; k++) {
            p.x += p.vx * dt / 3; p.y += p.vy * dt / 3;
            for (const id of ids) {
              const t = men[id], dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy) || 0.01, o = R + PR - d;
              if (o <= 0) continue;
              const nx = dx / d, ny = dy / d, rel = (p.vx - t.vx) * nx + (p.vy - t.vy) * ny;
              p.x += nx * o; p.y += ny * o;
              if (rel < 0) { p.vx -= 1.9 * rel * nx; p.vy -= 1.9 * rel * ny; if (rel < -7) c.emit(['boom', p.x, p.y, 0.4, 0]); else if (rel < -1) c.emit(['clang', p.x, p.y]); }
            }
            walls(p, dt);
            // Zwischen Schläger und Wand eingeklemmt: der Schläger gibt nach.
            for (const id of ids) { const t = men[id], d = Math.hypot(p.x - t.x, p.y - t.y) || 0.01, o = R + PR - d; if (o > 0.001) { t.x -= (p.x - t.x) / d * o; t.y -= (p.y - t.y) / d * o; } }
          }
          const v = Math.hypot(p.vx, p.vy) || 0.01, want = clamp(v > 6 ? v - 1.2 * dt * (v - 6) : v + 3 * dt, 3.5, 15);
          p.vx *= want / v; p.vy *= want / v;
        }
        if (pucks.some(p => p.dead)) pucks = pucks.filter(p => !p.dead);
        while (added < LOOSE.length && m.time > LOOSE[added]) { added++; drop(0); }
        while (pucks.length < 1 + added) drop(0.9);
        // Ab 60 s werden die Pucks immer schneller, nach 90 s gewinnt, wer mehr Leben hat.
        if (m.time > 60) for (const p of pucks) { p.vx *= 1 + 0.6 * dt; p.vy *= 1 + 0.6 * dt; }
        if (m.time > 90) { const l = living(), top = Math.max(...l.map(id => men[id].lives)), tie = l.every(id => men[id].lives === top); for (const id of l) if (tie || men[id].lives < top) { men[id].lives = 0; m.kill(id); } }
        if ((nextItem -= dt) <= 0) { nextItem = 11; if (items.length < 2) items.push({ x: 4 + c.rng() * 7, y: 2.5 + c.rng() * 5, k: m.int(0, 1) }); }
      },
      map: () => ({ slot }),
      snap: () => ({ p: living().map(id => { const t = men[id]; return [id, f(t.x), f(t.y), t.lives, t.shield ? 1 : 0, f(Math.max(0, t.cool / 1.3))]; }), b: pucks.map(p => [p.i, f(p.x), f(p.y), p.wait > 0 ? 1 : 0]), i: items.map(i => [f(i.x), f(i.y), i.k]) }),
      get men() { return men; }, get pucks() { return pucks; }, slot
    };
  });

  const RINK = [[B + K, B], [W - B - K, B], [W - B, B + K], [W - B, H - B - K], [W - B - K, H - B], [B + K, H - B], [B, H - B - K], [B, B + K]];
  const rink = g => { RINK.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); };
  const mouth = (g, o) => { g.moveTo(o.x - (o.ox ? 0 : o.half), o.y - (o.oy ? 0 : o.half)); g.lineTo(o.x + (o.ox ? 0 : o.half), o.y + (o.oy ? 0 : o.half)); };
  function mallet(g, x, y, r, col) {
    Looks.halo(g, x, y, r * 2, col, 0.7); g.fillStyle = '#0a0916'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    Looks.neon(g, col, r * 0.14, () => g.arc(x, y, r * 0.92, 0, 7), true); g.fillStyle = col; g.beginPath(); g.arc(x, y, r * 0.5, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(x - r * 0.15, y - r * 0.18, r * 0.22, r * 0.14, -0.6, 0, 7); g.fill();
  }
  function puck(g, x, y, r) { Looks.halo(g, x, y, r * 2.8, '#ffffff', 0.7); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#6fa8ff'; g.lineWidth = r * 0.25; g.beginPath(); g.arc(x, y, r * 0.58, 0, 7); g.stroke(); }
  const client = {
    W, H, quer: true, delay: 60, control: 'stick', button: 'turbo', edge: '#6fa8ff', open: true, hint: 'Beschütze dein Tor!',
    flip: (map, you) => map.slot[you] === 1,
    energy: (S, p) => 1 - p[5],
    draw(g, S) {
      const s = S.snap, slot = S.map.slot;
      Looks.still(g, 'hockey', W, H, k => {
        k.fillStyle = '#07060f'; k.fillRect(0, 0, W, H);
        const q = k.createRadialGradient(CX, CY, 0.5, CX, CY, 8.5); q.addColorStop(0, '#122447'); q.addColorStop(1, '#080a1c'); k.fillStyle = q; k.beginPath(); rink(k); k.fill(); k.save(); k.clip();
        k.fillStyle = 'rgba(150,215,255,.13)'; for (let y = 0.6; y < H; y += 0.4) for (let x = 0.5; x < W; x += 0.4) { k.beginPath(); k.arc(x, y, 0.032, 0, 7); k.fill(); }
        k.strokeStyle = 'rgba(111,168,255,.4)'; k.lineWidth = 0.05; k.beginPath(); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { k.moveTo(CX + a * 0.92, CY + b * 0.92); k.lineTo(CX + a * 6.8, CY + b * 4.6); } k.stroke(); k.restore();
        Looks.neon(k, '#6fa8ff', 0.05, () => k.arc(CX, CY, 1.3, 0, 7)); Looks.neon(k, '#8fb4ff', 0.09, () => rink(k), true);
      });
      const by = Object.fromEntries(s.p.map(p => [slot[p[0]], p]));
      GOALS.forEach((o, i) => {
        const p = by[i]; if (!p) return;
        const col = S.color(p[0]), a = Math.atan2(-o.oy, -o.ox);
        g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 0.05; g.globalAlpha = 0.1; g.beginPath(); g.arc(o.x, o.y, 2.7, a - Math.PI / 2, a + Math.PI / 2); g.fill(); g.globalAlpha = 0.5; g.stroke(); g.globalAlpha = 1;
        Looks.halo(g, o.x, o.y, 1.5, col, 0.5); Looks.neon(g, col, 0.14, () => mouth(g, o), true);
        if (p[4]) Looks.neon(g, '#28e7ff', 0.1, () => { g.save(); g.translate(-o.ox * 0.35, -o.oy * 0.35); mouth(g, o); g.restore(); }, true);
        g.globalAlpha = 0.6; S.text(String(p[3]), o.x - o.ox * 0.65 + (o.ox ? 0 : 1.6), o.y - o.oy * 0.65 + (o.oy ? 0 : 1.35), 1, col); g.globalAlpha = 1;
      });
      for (const i of s.i) { const col = i[2] ? '#a56bff' : '#28e7ff'; Looks.halo(g, i[0], i[1], 0.9, col, 0.7); Looks.icon(g, i[2] ? 'dreifach' : 'schild', i[0], i[1], 0.75, col); }
      const old = S.tail || new Map(), now = new Map();
      for (const b of s.b) {
        const h = old.get(b[0]) || []; h.push([b[1], b[2]]); if (h.length > 9) h.shift(); now.set(b[0], h);
        if (b[3] && Math.floor(S.t / 120) % 2) continue;
        if (h.length > 1 && !b[3]) Looks.neon(g, '#9fc4ff', 0.13, () => h.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
        puck(g, b[1], b[2], PR);
      }
      S.tail = now;
      for (const p of s.p) { mallet(g, p[1], p[2], R, S.color(p[0])); const y = p[2] - 1.1 * S.up; S.tag(p[0], p[1], y < 0.7 || y > H - 0.7 ? p[2] + 1.1 * S.up : y); }
    },
    thumb(g) {
      Looks.neon(g, '#8fb4ff', 4, () => { g.moveTo(20, -10); g.lineTo(20, 130); g.moveTo(300, -10); g.lineTo(300, 20); g.moveTo(300, 104); g.lineTo(300, 130); }, true);
      Looks.neon(g, '#28e7ff', 5, () => { g.moveTo(300, 26); g.lineTo(300, 98); }, true); Looks.neon(g, '#9fc4ff', 6, () => { g.moveTo(130, 78); g.lineTo(206, 44); }); puck(g, 212, 42, 13); mallet(g, 92, 86, 30, '#c6ff3d'); mallet(g, 258, 74, 28, '#28e7ff');
    }
  };
  (root.Games = root.Games || {}).hockey = { name: 'Neon-Hockey', info: 'Schieß in die anderen Tore, schütz deins!', max: 4, create, client };
})(globalThis);
