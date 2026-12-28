/* Lava-Flucht: von Plattform zu Plattform nach oben, die Lava steigt immer schneller. Höhe y zählt nach oben. */
(function (root) {
  'use strict';
  const { f, dir, clamp } = Kit;
  const W = 10, H = 15, LAVA = 1.2, G = 27, JUMP = 12.8, SPRING = 18.5, RUN = 5.4, HW = 0.36, TALL = 1.15, SPAN = 260;

  /* Plattformen [x-Mitte, y, Breite, Art 0 fest | 1 brüchig | 2 Feder, Münze]. Jede ist von der vorigen aus erreichbar. */
  function tower(rng) {
    const out = [[W / 2, 2, W, 0, 0]]; let x = W / 2, y = 2;
    while (y < SPAN) {
      const h = Math.min(1, y / 120); y += 1.75 + rng() * 0.5;
      const w = 2.7 - h * 0.7 + rng() * 0.6, lim = w / 2 + 0.45, step = (1.3 + rng() * 2.1) * (rng() < 0.5 ? -1 : 1);
      x = x + step < lim || x + step > W - lim ? x - step : x + step; x = clamp(x, lim, W - lim);
      const kind = y > 8 && rng() < 0.17 + h * 0.15 ? 1 : rng() < 0.09 ? 2 : 0;
      out.push([f(x), f(y), f(w), kind, rng() < 0.4 ? 1 : 0]);
      if (rng() < 0.55 - h * 0.25) { const w2 = 1.7 + rng() * 0.6, x2 = x < W / 2 ? W - w2 / 2 - 0.5 - rng() : w2 / 2 + 0.5 + rng(); if (Math.abs(x2 - x) > (w + w2) / 2 + 0.4) out.push([f(x2), f(y), f(w2), rng() < 0.3 ? 1 : 0, rng() < 0.4 ? 1 : 0]); }
    }
    return out;
  }

  const create = c => Match(c, m => {
    let plats, men, cam, broken, cracks, taken;
    const living = () => m.ids.filter(id => m.alive.has(id) && !men[id].out);
    const over = (t, p, extra) => Math.abs(t.x - p[0]) < p[2] / 2 + extra;

    function think(id, t, level, dt) {
      t.fire = false;
      if ((t.wait -= dt) > 0) return;
      const go = x => { const d = x - t.x; t.want = Math.abs(d) < 0.12 ? null : d > 0 ? 0 : Math.PI; };
      if (t.on < 0) { // In der Luft: zur angepeilten Plattform lenken.
        const p = plats[t.goal]; if (p) go(clamp(t.x, p[0] - p[2] / 2 + 0.35, p[0] + p[2] / 2 - 0.35) + t.err); return;
      }
      const reach = [];
      plats.forEach((p, i) => {
        const dy = p[1] - t.y; if (i === t.on || broken.has(i) || dy < 0.3 || dy > 2.75) return;
        const time = (JUMP + Math.sqrt(JUMP * JUMP - 2 * G * dy)) / G, need = Math.max(0, Math.abs(p[0] - t.x) - p[2] / 2 + 0.25);
        reach.push({ i, p, need, ok: need < RUN * time * [0.8, 0.86, 0.9][level], v: dy + (p[3] === 2 ? 2 : 0) - (p[3] === 1 ? 0.4 : 0) + (level && p[4] && !taken.has(i) ? 0.5 : 0) - need * 0.3 });
      });
      reach.sort((a, b) => b.v - a.v);
      const best = reach.find(r => r.ok) || reach.sort((a, b) => a.need - b.need)[0];
      if (!best) { go(plats[t.on][0]); return; }
      if (best.ok) { t.goal = best.i; t.err = (c.rng() - 0.5) * [1.1, 0.35, 0][level]; t.tap = true; go(best.p[0]); }
      else go(clamp(best.p[0], plats[t.on][0] - plats[t.on][2] / 2 + 0.2, plats[t.on][0] + plats[t.on][2] / 2 - 0.2));
    }

    return {
      rounds: 5, every: 0.05, hold: true,
      setup() {
        plats = tower(c.rng); men = {}; cam = -1.6; broken = new Set(); cracks = new Map(); taken = new Set();
        m.ids.forEach((id, i) => { men[id] = { x: W * (i + 1) / (m.ids.length + 1), y: 2, vx: 0, vy: 0, on: 0, want: null, stun: 0, coins: 0, save: false, wait: 0, goal: -1, err: 0, late: 0 }; });
      },
      input(id, a) { const t = men[id]; if ('d' in a) t.want = dir(a.d); if ('b' in a) { t.fire = !!a.b; if (a.b) t.tap = 0.12; } },
      sim(dt) {
        const speed = (m.ids.length === 2 ? 0.8 : 0.65) + 0.036 * m.time, ids = living(), lead = Math.max(...ids.map(id => men[id].y));
        cam += Math.max(speed * dt, (lead - 9.5 - cam) * 1.6 * dt);
        for (const [i, t] of cracks) if (t - dt <= 0) { cracks.delete(i); broken.add(i); c.emit(['drop', plats[i][0], H - (plats[i][1] - cam)]); } else cracks.set(i, t - dt);
        for (const id of ids) {
          const t = men[id], bot = id in m.bots;
          if (bot) think(id, t, m.bots[id], dt);
          t.stun -= dt; t.late = t.on >= 0 ? 0.09 : t.late - dt; if (t.tap === true) t.tap = 0.05;
          const side = t.want === null || t.stun > 0 ? 0 : Math.cos(t.want), go = Math.abs(side) < 0.25 ? 0 : Math.sign(side) * Math.min(1, Math.abs(side) * 1.5) * RUN;
          t.vx += clamp(go - t.vx, -(t.on >= 0 ? 45 : 26) * dt, (t.on >= 0 ? 45 : 26) * dt);
          if ((t.fire || t.tap > 0) && t.late > 0 && t.stun <= 0) { t.vy = JUMP; t.on = -1; t.late = 0; t.tap = 0; c.emit(['drop', t.x, H - (t.y - cam)]); }
          if (t.tap > 0) t.tap -= dt;
          t.x = clamp(t.x + t.vx * dt, 0.75, W - 0.75);
          if (t.on >= 0 && (broken.has(t.on) || !over(t, plats[t.on], HW * 0.6))) t.on = -1;
          if (t.on < 0) {
            const from = t.y; t.vy = Math.max(-17, t.vy - G * dt); t.y += t.vy * dt;
            if (t.vy <= 0) for (let i = 0; i < plats.length; i++) {
              const p = plats[i]; if (p[1] > from + 0.001) break; // aufsteigend sortiert
              if (p[1] < t.y || broken.has(i) || !over(t, p, HW * 0.6)) continue;
              t.y = p[1];
              if (p[3] === 2) { t.vy = SPRING; c.emit(['pick', t.x, H - (t.y - cam)]); }
              else { t.vy = 0; t.on = i; if (p[3] === 1 && !cracks.has(i)) cracks.set(i, 0.7); if (bot) { t.want = null; t.wait = [0.42, 0.2, 0.05][m.bots[id]] * (0.6 + c.rng() * 0.8); } }
            }
          }
          for (let i = 0; i < plats.length; i++) { const p = plats[i]; if (p[1] > t.y + 2) break; if (p[4] && !taken.has(i) && p[1] > t.y - 2 && Math.hypot(p[0] - t.x, p[1] + 0.75 - t.y - 0.5) < 0.75) { taken.add(i); c.emit(['pick', p[0], H - (p[1] + 0.75 - cam)]); if (!t.save && ++t.coins === 3) { t.coins = 0; t.save = true; } } }
        }
        for (const a of ids) for (const b of ids) {
          if (a === b) continue;
          const t = men[a], o = men[b], dx = t.x - o.x, dy = t.y - o.y;
          if (t.vy < -1 && Math.abs(dx) < 0.7 && dy > 0.75 && dy < TALL + 0.1) { t.vy = 11.5; t.on = -1; o.stun = 0.4; o.vy = Math.min(o.vy, -3); c.emit(['hit', o.x, H - (o.y + 1 - cam), b]); }
          else if (a < b && Math.abs(dx) < 0.72 && Math.abs(dy) < 0.75) { const s = (dx < 0 ? -1 : 1) * (0.72 - Math.abs(dx)) / 2; t.x += s; o.x -= s; const v = t.vx; if ((t.vx - o.vx) * dx < 0) { t.vx = o.vx * 0.8; o.vx = v * 0.8; } }
        }
        for (const id of ids) {
          const t = men[id];
          if (t.y > cam + LAVA - 0.15) continue;
          if (t.save) { t.save = false; t.y = cam + LAVA; t.vy = 19; t.on = -1; c.emit(['boom', t.x, H - LAVA, 0.6, 0]); c.emit(['clang', t.x, H]); }
          else { t.out = true; m.kill(id); c.emit(['boom', t.x, H - LAVA, 1.1, id]); }
        }
      },
      map: () => ({ plats }),
      snap() {
        const near = i => plats[i][1] > cam - 1 && plats[i][1] < cam + H + 3;
        return { p: living().map(id => { const t = men[id]; return [id, f(t.x), f(t.y), t.on >= 0 ? 1 : 0, f(t.vx), t.coins, t.save ? 1 : 0, t.stun > 0 ? 1 : 0]; }), c: f(cam), g: [...broken].filter(near), k: [...taken].filter(near), w: [...cracks.keys()] };
      },
      get men() { return men; }, get plats() { return plats; }, get cam() { return cam; }
    };
  });

  function robot(g, x, y, s, col, o) {
    g.save(); g.translate(x, y); g.scale(s, s); Looks.halo(g, 0, -0.55, 1.1, col, 0.55); g.rotate(o.lean || 0);
    g.strokeStyle = col; g.lineWidth = 0.16; g.lineCap = 'round'; g.beginPath(); const k = o.step || 0;
    if (o.air) { g.moveTo(-0.16, -0.32); g.lineTo(-0.38, -0.1); g.moveTo(0.16, -0.32); g.lineTo(0.36, -0.2); g.moveTo(-0.27, -0.5); g.lineTo(-0.5, -0.8); g.moveTo(0.27, -0.5); g.lineTo(0.5, -0.8); }
    else { g.moveTo(-0.16, -0.28); g.lineTo(-0.18 + k * 0.2, -0.08); g.moveTo(0.16, -0.28); g.lineTo(0.18 - k * 0.2, -0.08); g.moveTo(-0.27, -0.5); g.lineTo(-0.44, -0.3 + k * 0.08); g.moveTo(0.27, -0.5); g.lineTo(0.44, -0.3 - k * 0.08); }
    g.stroke(); g.fillStyle = '#0a0916'; g.lineWidth = 0.07; g.beginPath(); g.rect(-0.25, -0.66, 0.5, 0.42); g.fill(); g.stroke();
    g.fillStyle = col; g.beginPath(); [[-0.28, -1.25], [0.28, -1.25], [0.44, -1.06], [0.44, -0.8], [0.28, -0.62], [-0.28, -0.62], [-0.44, -0.8], [-0.44, -1.06]].forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.fill();
    const e = (o.look || 0) * 0.08; g.fillStyle = '#07060f'; g.fillRect(-0.35 + e, -1.09, 0.7, 0.3); g.fillStyle = '#fff'; g.fillRect(-0.2 + e, -1.01, 0.12, o.dizzy ? 0.05 : 0.15); g.fillRect(0.1 + e, -1.01, 0.12, o.dizzy ? 0.05 : 0.15); g.restore();
  }
  function shelf(g, x, y, w, col, crack) {
    const l = x - w / 2; g.fillStyle = '#191236'; g.beginPath(); g.moveTo(l + 0.16, y); g.lineTo(l + w, y); g.lineTo(l + w - 0.22, y + 0.42); g.lineTo(l, y + 0.42); g.closePath(); g.fill(); g.globalAlpha = 0.5; g.strokeStyle = col; g.lineWidth = 0.04; g.stroke(); g.globalAlpha = 1;
    Looks.neon(g, col, 0.09, () => { g.moveTo(l + 0.16, y); g.lineTo(l + w, y); }, true);
    if (crack) { g.strokeStyle = '#ffb01f'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(x - 0.15, y); g.lineTo(x + 0.08, y + 0.18); g.lineTo(x - 0.06, y + 0.42); g.stroke(); }
  }
  function spring(g, x, y) { Looks.halo(g, x, y - 0.2, 0.8, '#28e7ff', 0.6); Looks.neon(g, '#28e7ff', 0.06, () => { g.moveTo(x - 0.35, y); g.lineTo(x + 0.35, y - 0.1); g.lineTo(x - 0.35, y - 0.2); g.lineTo(x + 0.35, y - 0.3); }, true); Looks.neon(g, '#28e7ff', 0.1, () => { g.moveTo(x - 0.45, y - 0.36); g.lineTo(x + 0.45, y - 0.36); }, true); }
  function coin(g, x, y, r) { Looks.halo(g, x, y, r * 2.4, '#ffb01f', 0.7); g.fillStyle = '#ffb01f'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#fff3c9'; g.fillRect(x - r * 0.2, y - r * 0.55, r * 0.4, r * 1.1); }
  function wave(g, y, amp, t, w, h) { g.beginPath(); g.moveTo(-1, h + 1); for (let x = -1; x <= w + 1.01; x += w / 40) g.lineTo(x, y + Math.sin(x * 14 / w + t) * amp + Math.sin(x * 33 / w - t * 1.7) * amp * 0.35); g.lineTo(w + 1, h + 1); g.closePath(); }
  const client = {
    W, H, delay: 60, control: 'stick', button: 'sprung', edge: '#ff6a3d', open: true, blend: ['c'], hint: 'Spring nach oben!',
    draw(g, S) {
      const s = S.snap, cam = s.c, Y = y => H - (y - cam), gone = new Set(s.g), got = new Set(s.k), warn = new Set(s.w), t = S.t / 1000;
      Looks.still(g, 'lava', W, H, k => {
        const q = k.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#0d0a22'); q.addColorStop(0.55, '#2a0f33'); q.addColorStop(1, '#7a1c18'); k.fillStyle = q; k.fillRect(0, 0, W, H);
        k.fillStyle = 'rgba(10,6,24,.45)'; for (const [x, w] of [[1.5, 0.9], [3.8, 0.6], [6.1, 1], [8, 0.5]]) k.fillRect(x, 0, w, H);
      });
      // Felswände, an die Höhe gebunden: sie laufen beim Klettern mit.
      const edge = (n, side) => 0.42 + 0.17 * Math.sin(n * 7.3 + side * 2);
      for (const side of [0, 1]) {
        const p = []; for (let n = Math.floor(cam) - 1; n < cam + H + 2; n++) p.push([side ? W - edge(n, 1) : edge(n, 0), Y(n)]);
        g.fillStyle = '#120b24'; g.beginPath(); g.moveTo(side * W, H + 2); p.forEach(q => g.lineTo(q[0], q[1])); g.lineTo(side * W, -2); g.fill();
        g.strokeStyle = '#ff6a3d'; g.lineWidth = 0.05; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke();
      }
      S.map.plats.forEach((p, i) => {
        const y = Y(p[1]); if (y < -1.5 || y > H + 1 || gone.has(i)) return;
        const x = p[0] + (warn.has(i) ? Math.sin(S.t / 18) * 0.05 : 0);
        shelf(g, x, y, p[2], warn.has(i) ? '#ff3d3d' : p[3] === 1 ? '#ffb01f' : '#8a63ff', p[3] === 1);
        if (p[3] === 2) spring(g, x, y);
        if (p[4] && !got.has(i)) coin(g, x, y - 0.75 + 0.06 * Math.sin(t * 4 + i), 0.2);
      });
      const look = S.men = S.men || {};
      for (const p of s.p) {
        const o = look[p[0]] = look[p[0]] || { d: 0 }, y = Y(p[2]), col = S.color(p[0]);
        o.d += ((Math.abs(p[4]) > 0.5 ? Math.sign(p[4]) : 0) - o.d) * 0.2;
        robot(g, p[1], y, 0.95, col, { air: !p[3], look: o.d, lean: p[4] * 0.02, dizzy: p[7], step: p[3] && Math.abs(p[4]) > 0.5 ? Math.sin(S.t / 55) : 0 });
        if (p[6]) Looks.neon(g, '#ffb01f', 0.05, () => g.arc(p[1], y - 0.6, 0.85, 0, 7), true);
        for (let k = 0; k < p[5]; k++) { g.fillStyle = '#ffb01f'; g.beginPath(); g.arc(p[1] - 0.12 + k * 0.24, y - 1.42, 0.08, 0, 7); g.fill(); }
        S.tag(p[0], p[1], y - 1.75);
      }
      for (let i = 0; i < 4; i++) Looks.halo(g, 1.3 + i * 2.5, H - 0.6, 3, '#ff6a3d', 0.35);
      wave(g, H - LAVA - 0.32, 0.16, -t * 1.3, W, H); g.fillStyle = '#c42a16'; g.fill();
      wave(g, H - LAVA, 0.16, t * 1.8, W, H); const q = g.createLinearGradient(0, H - LAVA - 0.2, 0, H); q.addColorStop(0, '#ffd24a'); q.addColorStop(0.3, '#ff7a1f'); q.addColorStop(1, '#e0261a'); g.fillStyle = q; g.fill(); g.strokeStyle = '#ffe08a'; g.lineWidth = 0.07; g.stroke();
      for (let i = 0; i < 22; i++) { const k = (t * (0.1 + i % 5 * 0.03) + i * 0.137) % 1; g.globalAlpha = 1 - k; g.fillStyle = i % 2 ? '#ffb01f' : '#ff6a3d'; const z = 0.05 + i % 3 * 0.025; g.fillRect((i * 3.7) % W + Math.sin(t * 2 + i) * 0.2, H - LAVA - k * 7, z, z); } g.globalAlpha = 1;
      if (S.map.alive.includes(S.you)) S.text(Math.round(Math.max(0, cam)) + ' m', W / 2, 0.55, 0.5);
    },
    thumb(g) {
      g.save(); g.scale(26, 26); shelf(g, 4.2, 3, 3, '#8a63ff'); shelf(g, 8.4, 1.75, 3, '#ffb01f', true); wave(g, 3.7, 0.16, 1, 13, 5); g.restore(); g.fillStyle = '#ff7a1f'; g.fill(); g.strokeStyle = '#ffe08a'; g.lineWidth = 3; g.stroke();
      coin(g, 262, 24, 8); robot(g, 106, 74, 40, '#c6ff3d', { look: 1 }); robot(g, 212, 45, 30, '#28e7ff', { look: 1 });
    }
  };
  (root.Games = root.Games || {}).lava = { name: 'Lava-Flucht', info: 'Hoch, höher, bloß nicht runterfallen!', max: 4, create, client };
})(globalThis);
