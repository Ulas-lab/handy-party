/* Weltraum-Jagd: Raumschiffe, Asteroiden und ein Schwarzes Loch, das am Ende alles verschlingt. */
(function (root) {
  'use strict';
  const { f, turn, dir, clamp } = Kit;
  const W = 18, H = 10, CX = W / 2, CY = H / 2, R = 0.42, HP = 5, GROW_AT = 50, GROW = 35, KINDS = ['schild', 'rakete', 'dreifach'];
  const hole = t => t < GROW_AT ? 0.85 : 0.85 + (t - GROW_AT) / GROW * 10;

  const create = c => Match(c, m => {
    let ships, shots, rocks, items, nextItem, nextRock, uid = 1;
    const living = () => m.ids.filter(id => m.alive.has(id) && ships[id].hp > 0);
    const pull = (x, y, k) => { const dx = CX - x, dy = CY - y, d = Math.hypot(dx, dy) || 0.1, a = Math.min(9, 13 * k / (d * d)); return [dx / d * a, dy / d * a]; };
    function rock(x, y, r) { const a = c.rng() * 6.28, v = 0.5 + c.rng() * 0.9; rocks.push({ i: uid++, x, y, r, hp: Math.ceil(r * 3), vx: Math.cos(a) * v, vy: Math.sin(a) * v }); }
    function hurt(id, dmg) {
      const t = ships[id];
      if (t.safe > 0) return;
      if (t.shield) { t.shield = false; t.safe = 0.5; c.emit(['clang', t.x, t.y]); return; }
      t.hp -= dmg; t.safe = 0.35;
      if (t.hp <= 0) { t.hp = 0; m.kill(id); c.emit(['boom', t.x, t.y, 1.2, id]); } else { c.emit(['hit', t.x, t.y, id]); c.emit(['boom', t.x, t.y, 0.4, 0]); }
    }
    function fire(id, t) {
      const add = (a, k) => shots.push({ i: uid++, own: id, x: t.x + Math.cos(a) * 0.5, y: t.y + Math.sin(a) * 0.5, a, v: k ? 6 : 12, k, age: 0 });
      if (t.extra === 'rakete') { add(t.a, 1); t.extra = null; t.cool = 0.4; }
      else if (t.ammo < 1) return;
      else { t.ammo--; if (t.triple > 0) { t.triple--; [-0.2, 0, 0.2].forEach(d => add(t.a + d, 0)); } else add(t.a, 0); t.cool = 0.2; }
      c.emit(['shot', t.x, t.y]);
    }

    function think(id, t, level, dt) {
      t.fire = false; t.mood += dt;
      if ((t.wait -= dt) > 0) return;
      t.wait = [0.2, 0.1, 0.04][level];
      const hr = hole(m.time), away = Math.atan2(t.y - CY, t.x - CX), hd = Math.hypot(t.x - CX, t.y - CY), look = 0.5;
      const hd2 = Math.hypot(t.x + t.vx * look - CX, t.y + t.vy * look - CY);
      if (Math.min(hd, hd2) < hr + [1.1, 1.4, 1.7][level]) { t.want = away + Math.sign(turn(Math.atan2(t.vy, t.vx) - away)) * 0.5; return; }
      // Kollisionskurs mit einem Brocken?
      if (c.rng() < [0.4, 0.8, 1][level]) for (const r of rocks) {
        const dx = r.x - t.x, dy = r.y - t.y, vx = r.vx - t.vx, vy = r.vy - t.vy, v2 = vx * vx + vy * vy + 0.01, s = clamp(-(dx * vx + dy * vy) / v2, 0, 0.8), ox = dx + vx * s, oy = dy + vy * s;
        if (Math.hypot(ox, oy) < r.r + R + 0.25) { const a = Math.atan2(dy, dx), side = Math.sign(turn(Math.atan2(t.vy, t.vx) - a)) || 1; t.want = a + side * 1.9; if (Math.abs(turn(a - t.a)) < 0.3 && t.cool <= 0) t.tap = true; return; }
      }
      const foes = living().filter(q => q !== id).map(q => ships[q]).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y)), foe = foes[0];
      if (!foe) { t.want = null; return; }
      const dist = Math.hypot(foe.x - t.x, foe.y - t.y), item = level && !t.extra && items.find(i => Math.hypot(i.x - t.x, i.y - t.y) < dist && Math.hypot(i.x - CX, i.y - CY) > hr + 1.5);
      if (item && t.mood % 5 > 3) { t.want = Math.atan2(item.y - t.y, item.x - t.x); return; }
      if (t.ammo >= 1 && t.mood % 4 < [1.8, 2.4, 2.9][level]) {
        const lead = dist / 12 * [0, 0.7, 1][level], a = Math.atan2(foe.y + foe.vy * lead - t.y, foe.x + foe.vx * lead - t.x);
        if (c.rng() < 0.25) t.err = (c.rng() - 0.5) * [0.8, 0.42, 0.14][level];
        t.want = a + t.err;
        if (Math.abs(turn(t.want - t.a)) < 0.12 && dist < [7, 9, 12][level] && c.rng() < [0.35, 0.6, 0.9][level]) t.tap = true;
        return;
      }
      if (!t.roam || Math.hypot(t.roam[0] - t.x, t.roam[1] - t.y) < 1.2) t.roam = [1 + c.rng() * (W - 2), 1 + c.rng() * (H - 2)];
      t.want = Math.atan2(t.roam[1] - t.y, t.roam[0] - t.x);
    }

    return {
      first: 5, rounds: 5, every: 0.05, hold: true,
      setup() {
        ships = {}; shots = []; rocks = []; items = []; nextItem = 3; nextRock = 12;
        const n = m.ids.length, spots = [[2, 2], [W - 2, H - 2], [W - 2, 2], [2, H - 2]];
        m.ids.forEach((id, i) => { const [x, y] = spots[(i + m.round) % (n === 2 ? 2 : 4)]; ships[id] = { x, y, vx: 0, vy: 0, a: Math.atan2(CY - y, CX - x) + 0.6, want: null, hp: HP, ammo: 5, cool: 0, safe: 1, shield: false, extra: null, triple: 0, wait: 0, mood: c.rng() * 4, err: 0 }; });
        for (let k = 0; k < (n === 2 ? 4 : 6); k++) { const a = k / (n === 2 ? 4 : 6) * 6.28 + c.rng(); rock(CX + Math.cos(a) * 5, CY + Math.sin(a) * 3.4, 0.45 + c.rng() * 0.55); }
      },
      input(id, a) { const t = ships[id]; if ('d' in a) t.want = dir(a.d); if ('b' in a) { t.fire = !!a.b; if (a.b) t.tap = true; } },
      sim(dt) {
        const hr = hole(m.time), box = (o, r) => { let b = false; if (o.x < r) { o.x = r; o.vx = Math.abs(o.vx) * 0.7; b = true; } if (o.x > W - r) { o.x = W - r; o.vx = -Math.abs(o.vx) * 0.7; b = true; } if (o.y < r) { o.y = r; o.vy = Math.abs(o.vy) * 0.7; b = true; } if (o.y > H - r) { o.y = H - r; o.vy = -Math.abs(o.vy) * 0.7; b = true; } return b; };
        for (const id of living()) {
          const t = ships[id];
          if (id in m.bots) think(id, t, m.bots[id], dt);
          t.cool -= dt; t.safe -= dt; t.ammo = Math.min(5, t.ammo + 1.1 * dt);
          if (t.want !== null) { const d = turn(t.want - t.a), k = 7.5 * dt; t.a = turn(t.a + clamp(d, -k, k)); const p = 9 * Math.max(0.15, Math.cos(d)); t.vx += Math.cos(t.a) * p * dt; t.vy += Math.sin(t.a) * p * dt; }
          const [px, py] = pull(t.x, t.y, 1), k = Math.exp(-1.7 * dt); t.vx = (t.vx + px * dt) * k; t.vy = (t.vy + py * dt) * k; t.x += t.vx * dt; t.y += t.vy * dt; box(t, R);
          if ((t.fire || t.tap) && t.cool <= 0) fire(id, t);
          t.tap = false;
          const n = items.findIndex(i => Math.hypot(i.x - t.x, i.y - t.y) < 0.75);
          if (n >= 0) { const it = items.splice(n, 1)[0]; if (it.k === 'schild') t.shield = true; else if (it.k === 'rakete') t.extra = it.k; else { t.triple = 5; t.ammo = 5; } c.emit(['pick', it.x, it.y]); }
          if (Math.hypot(t.x - CX, t.y - CY) < hr) { t.hp = 0; m.kill(id); c.emit(['boom', t.x, t.y, 1.2, id]); }
        }
        const ids = living();
        for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
          const a = ships[ids[i]], b = ships[ids[j]], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, o = 2 * R - d;
          if (o <= 0) continue;
          const nx = dx / d, ny = dy / d, v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny; a.x -= nx * o / 2; a.y -= ny * o / 2; b.x += nx * o / 2; b.y += ny * o / 2;
          if (v > 0) { a.vx -= nx * v; a.vy -= ny * v; b.vx += nx * v; b.vy += ny * v; c.emit(['clang', a.x, a.y]); }
        }
        for (const r of rocks) {
          const [px, py] = pull(r.x, r.y, 0.12); r.vx += px * dt; r.vy += py * dt; const v = Math.hypot(r.vx, r.vy); if (v > 2) { r.vx *= 2 / v; r.vy *= 2 / v; }
          r.x += r.vx * dt; r.y += r.vy * dt; box(r, r.r);
          if (Math.hypot(r.x - CX, r.y - CY) < hr) { r.dead = true; continue; }
          for (const id of ids) { const t = ships[id], dx = t.x - r.x, dy = t.y - r.y, d = Math.hypot(dx, dy) || 0.01; if (t.hp > 0 && d < r.r + R) { const nx = dx / d, ny = dy / d; t.x = r.x + nx * (r.r + R); t.y = r.y + ny * (r.r + R); t.vx = nx * 3.5; t.vy = ny * 3.5; hurt(id, 1); } }
        }
        for (const s of shots) {
          s.age += dt;
          if (s.k) { const foe = living().filter(q => q !== s.own).map(q => ships[q]).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0]; if (foe) s.a += clamp(turn(Math.atan2(foe.y - s.y, foe.x - s.x) - s.a), -3 * dt, 3 * dt); }
          const [px, py] = pull(s.x, s.y, 1.4), vx = Math.cos(s.a) * s.v + px * dt * 2, vy = Math.sin(s.a) * s.v + py * dt * 2; s.a = Math.atan2(vy, vx);
          s.x += Math.cos(s.a) * s.v * dt; s.y += Math.sin(s.a) * s.v * dt;
          if (s.x < 0 || s.x > W || s.y < 0 || s.y > H || s.age > (s.k ? 4 : 2) || Math.hypot(s.x - CX, s.y - CY) < hr) { s.dead = true; if (s.k) c.emit(['boom', s.x, s.y, 0.5, 0]); continue; }
          const r = rocks.find(q => !q.dead && Math.hypot(q.x - s.x, q.y - s.y) < q.r + 0.1);
          if (r) { s.dead = true; r.hp -= s.k ? 9 : 1; if (r.hp <= 0) { r.dead = true; c.emit(['boom', r.x, r.y, r.r, 0]); if (r.r > 0.6) { rock(r.x - 0.2, r.y, r.r * 0.6); rock(r.x + 0.2, r.y, r.r * 0.6); } } continue; }
          for (const id of living()) if (id !== s.own && Math.hypot(ships[id].x - s.x, ships[id].y - s.y) < R + 0.14) { s.dead = true; ships[id].vx += Math.cos(s.a) * 2; ships[id].vy += Math.sin(s.a) * 2; hurt(id, s.k ? 2 : 1); break; }
        }
        shots = shots.filter(s => !s.dead); rocks = rocks.filter(r => !r.dead); items = items.filter(i => Math.hypot(i.x - CX, i.y - CY) > hr + 0.3);
        if ((nextRock -= dt) <= 0) { nextRock = 9; if (rocks.length < 7 && hr < 3) { const e = m.int(0, 3), x = [0.8, W - 0.8, CX, CX][e], y = [CY, CY, 0.8, H - 0.8][e]; if (living().every(id => Math.hypot(ships[id].x - x, ships[id].y - y) > 3)) rock(x, y, 0.45 + c.rng() * 0.5); } }
        if ((nextItem -= dt) <= 0) { nextItem = m.ids.length === 2 ? 5 : 6; const x = 1.2 + c.rng() * (W - 2.4), y = 1.2 + c.rng() * (H - 2.4); if (items.length < 3 && Math.hypot(x - CX, y - CY) > hr + 1.6) items.push({ x, y, k: KINDS[m.int(0, 2)] }); }
      },
      map: () => ({}),
      snap: () => ({
        p: living().map(id => { const t = ships[id]; return [id, f(t.x), f(t.y), f(t.a), t.hp, t.shield ? 1 : 0, t.extra ? 1 : t.triple > 0 ? 2 : 0, t.want !== null ? 1 : 0, f(t.ammo / 5)]; }),
        b: shots.map(s => [s.i, f(s.x), f(s.y), f(s.a), s.k]), r: rocks.map(r => [r.i, f(r.x), f(r.y), f(r.r)]), i: items.map(i => [f(i.x), f(i.y), KINDS.indexOf(i.k)]), h: f(hole(m.time))
      }),
      get ships() { return ships; }, get shots() { return shots; }, get rocks() { return rocks; }
    };
  });

  const HULL = [[0.62, 0], [0.09, 0.2], [-0.13, 0.53], [-0.42, 0.49], [-0.29, 0.18], [-0.29, -0.18], [-0.42, -0.49], [-0.13, -0.53], [0.09, -0.2]];
  const poly = (g, p) => { p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); };
  function ship(g, x, y, a, s, col, flame) {
    g.save(); g.translate(x, y); Looks.halo(g, 0, 0, s * 1.1, col, 0.6); g.rotate(a); g.scale(s, s);
    if (flame) { g.globalCompositeOperation = 'lighter'; for (const o of [-0.16, 0.16]) { g.fillStyle = col; g.beginPath(); poly(g, [[-0.3, o - 0.09], [-0.7 - flame * 0.5, o], [-0.3, o + 0.09]]); g.fill(); g.fillStyle = '#fff'; g.beginPath(); poly(g, [[-0.3, o - 0.05], [-0.5 - flame * 0.15, o], [-0.3, o + 0.05]]); g.fill(); } g.globalCompositeOperation = 'source-over'; }
    g.fillStyle = '#0a0916'; g.beginPath(); poly(g, HULL); g.fill(); Looks.neon(g, col, 0.055, () => poly(g, HULL));
    g.fillStyle = col; g.beginPath(); for (const k of [1, -1]) poly(g, [[-0.13, 0.48 * k], [-0.37, 0.44 * k], [-0.24, 0.2 * k], [0.02, 0.2 * k]]); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0.16, 0, 0.2, 0.09, 0, 0, 7); g.fill(); g.restore();
  }
  /* Form eines Brockens, aus seiner Nummer abgeleitet: auf allen Handys gleich. */
  function rockAt(g, i, x, y, r, a) {
    const p = []; for (let k = 0; k < 10; k++) { const q = k / 10 * 6.283, d = r * (0.86 + 0.2 * Math.abs(Math.sin(i * 12.9 + k * 78.2))); p.push([Math.cos(q) * d, Math.sin(q) * d]); }
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#292248'; g.beginPath(); poly(g, p); g.fill(); Looks.neon(g, '#9a8cff', Math.min(0.06, r * 0.1), () => poly(g, p));
    g.fillStyle = 'rgba(7,6,15,.55)'; for (let k = 0; k < 3; k++) { const q = k * 2.1 + i; g.beginPath(); g.arc(Math.cos(q) * r * 0.45, Math.sin(q) * r * 0.45, r * (0.13 + 0.05 * k), 0, 7); g.fill(); } g.restore();
  }
  function blackHole(g, x, y, r, t) {
    Looks.halo(g, x, y, r * 3.6, '#ff6a3d', 0.5); g.save(); g.translate(x, y); g.rotate(-0.3); g.lineCap = 'round';
    for (let i = 0; i < 13; i++) { const q = r * (1.18 + i * 0.11), a = t / (500 + i * 90) + i * 2.4; g.globalAlpha = 0.9 - i * 0.06; g.strokeStyle = i < 4 ? '#fff3c9' : i < 8 ? '#ffb01f' : '#ff3d81'; g.lineWidth = r * 0.055; g.beginPath(); g.ellipse(0, 0, q, q * 0.62, 0, a, a + 2.2); g.stroke(); }
    g.restore(); g.fillStyle = '#000'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); Looks.neon(g, '#ffe9a8', Math.min(0.07, r * 0.08), () => g.arc(x, y, r, 0, 7), true);
  }
  const HUE = ['#28e7ff', '#ff6a3d', '#c6ff3d'];
  const client = {
    W, H, quer: true, delay: 60, control: 'stick', button: 'fire', edge: '#4d8dff', angle: 3,
    energy: (S, p) => p[8], label: (S, p) => [null, 'rakete', 'dreifach'][p[6]],
    draw(g, S) {
      const s = S.snap;
      Looks.still(g, 'jagd', W, H, k => {
        k.fillStyle = '#07060f'; k.fillRect(0, 0, W, H); for (const [x, y, r, col, a] of [[3, 2, 5, '#a56bff', 0.22], [15, 8, 6, '#ff3d81', 0.16], [14, 1, 4, '#4d8dff', 0.22]]) Looks.halo(k, x, y, r, col, a);
        for (let i = 0; i < 230; i++) { k.globalAlpha = Math.random() * 0.7 + 0.1; k.fillStyle = i % 9 ? '#cfcaff' : '#28e7ff'; const q = Math.random() * 0.045 + 0.015; k.fillRect(Math.random() * W, Math.random() * H, q, q); } k.globalAlpha = 1;
      });
      blackHole(g, CX, CY, s.h, S.t);
      const seen = S.rocks || new Map(), next = new Map();
      for (const r of s.r) { const o = seen.get(r[0]) || { x: r[1], y: r[2] }; o.x += (r[1] - o.x) * 0.25; o.y += (r[2] - o.y) * 0.25; next.set(r[0], o); rockAt(g, r[0], o.x, o.y, r[3], S.t / 2500 * (r[0] % 2 ? 1 : -1)); }
      S.rocks = next;
      for (const i of s.i) { Looks.halo(g, i[0], i[1], 0.85, HUE[i[2]], 0.6); Looks.icon(g, KINDS[i[2]], i[0], i[1], 0.7 + 0.05 * Math.sin(S.t / 180), HUE[i[2]]); }
      for (const b of s.b) {
        if (b[4]) { Looks.halo(g, b[1], b[2], 0.6, '#ff6a3d', 1); g.save(); g.translate(b[1], b[2]); g.rotate(b[3] + Math.PI / 2); Looks.icon(g, 'rakete', 0, 0, 0.6, '#ff6a3d'); g.restore(); }
        else { const x = Math.cos(b[3]) * 0.3, y = Math.sin(b[3]) * 0.3; Looks.neon(g, '#ffe9a8', 0.08, () => { g.moveTo(b[1] - x, b[2] - y); g.lineTo(b[1] + x, b[2] + y); }, true); }
      }
      for (const p of s.p) {
        ship(g, p[1], p[2], p[3], 0.95, S.color(p[0]), p[7] ? 0.7 + 0.3 * Math.sin(S.t / 30) : 0);
        if (p[5]) Looks.neon(g, '#28e7ff', 0.05, () => g.arc(p[1], p[2], 0.7, 0, 7), true);
        for (let k = 0; k < HP; k++) { g.fillStyle = k < p[4] ? S.color(p[0]) : 'rgba(255,255,255,.18)'; g.fillRect(p[1] - 0.45 + k * 0.18, p[2] + 0.72, 0.14, 0.08); }
        S.tag(p[0], p[1], p[2] - 0.95);
      }
    },
    thumb(g) { blackHole(g, 170, 58, 26, 900); rockAt(g, 3, 262, 26, 20, 0); rockAt(g, 5, 60, 22, 14, 1); Looks.neon(g, '#ffe9a8', 3, () => { g.moveTo(140, 104); g.lineTo(162, 100); g.moveTo(186, 96); g.lineTo(208, 92); }, true); ship(g, 96, 96, -0.18, 50, '#c6ff3d', 0.8); ship(g, 262, 84, 2.6, 46, '#ff3d81', 0); }
  };
  (root.Games = root.Games || {}).jagd = { name: 'Weltraum-Jagd', info: 'Laser, Asteroiden und ein Schwarzes Loch', max: 4, create, client };
})(globalThis);
