/* Panzer-Duell: Labyrinth, abprallende Schüsse, Extras. Eine Einheit = ein Labyrinthfeld. */
(function (root) {
  'use strict';
  const W = 14, H = 8, T = 0.06, R = 0.27, BR = 0.07, HP = 3, ZONE_AT = 60, ZONE_TIME = 30;
  const KINDS = ['schild', 'rakete', 'mine', 'dreifach'];

  function maze(m) {
    const v = new Set(), h = new Set(); // v: Wand links von Feld x,y; h: Wand über Feld x,y
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (x) v.add(y * W + x); if (y) h.add(y * W + x); }
    const seen = new Set([0]), st = [0];
    while (st.length) {
      const i = st[st.length - 1], x = i % W, y = (i - x) / W, o = [];
      if (x && !seen.has(i - 1)) o.push([i - 1, v, i]);
      if (x < W - 1 && !seen.has(i + 1)) o.push([i + 1, v, i + 1]);
      if (y && !seen.has(i - W)) o.push([i - W, h, i]);
      if (y < H - 1 && !seen.has(i + W)) o.push([i + W, h, i + W]);
      if (!o.length) { st.pop(); continue; }
      const [n, set, wall] = o[m.int(0, o.length - 1)];
      set.delete(wall); seen.add(n); st.push(n);
    }
    // Etwa die Hälfte der übrigen Wände weg: mehr Wege, weniger Sackgassen.
    for (const s of [v, h]) for (const w of [...s]) if (m.c.rng() < 0.5) s.delete(w);
    return { v: [...v], h: [...h] };
  }
  const rects = z => [
    ...z.v.map(i => [i % W - T, Math.floor(i / W) - T, 2 * T, 1 + 2 * T]),
    ...z.h.map(i => [i % W - T, Math.floor(i / W) - T, 1 + 2 * T, 2 * T]),
    [-1, -1, W + 2, 1 + T], [-1, H - T, W + 2, 1 + T], [-1, -1, 1 + T, H + 2], [W - T, -1, 1 + T, H + 2]
  ];
  const inWall = (rs, x, y, r) => rs.some(q => x + r > q[0] && x - r < q[0] + q[2] && y + r > q[1] && y - r < q[1] + q[3]);
  const zone = time => time < ZONE_AT ? 9 : Math.max(0, 8.1 * (1 - (time - ZONE_AT) / ZONE_TIME));

  const create = c => Match(c, m => {
    let z, walls, tanks, shots, items, mines, nextItem, uid = 1, wallV, wallH;
    const cellOf = o => Math.min(H - 1, Math.max(0, Math.floor(o.y))) * W + Math.min(W - 1, Math.max(0, Math.floor(o.x)));
    const near = i => {
      const x = i % W, y = Math.floor(i / W), o = [];
      if (x && !wallV.has(i)) o.push(i - 1);
      if (x < W - 1 && !wallV.has(i + 1)) o.push(i + 1);
      if (y && !wallH.has(i)) o.push(i - W);
      if (y < H - 1 && !wallH.has(i + W)) o.push(i + W);
      return o;
    };
    /* Kürzester Weg zum ersten Feld, das goal erfüllt; liefert das nächste Feld auf dem Weg. */
    function route(from, goal) {
      const bad = new Set(mines.map(cellOf)), prev = new Map([[from, -1]]), q = [from];
      for (const i of q) {
        if (goal(i)) { let k = i; while (prev.get(k) !== from && prev.get(k) !== -1) k = prev.get(k); return k; }
        for (const n of near(i)) if (!prev.has(n) && !bad.has(n)) { prev.set(n, i); q.push(n); }
      }
      return from;
    }
    const sees = (a, b) => { const n = Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) / 0.08); for (let k = 1; k < n; k++) if (inWall(walls, a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n, BR)) return false; return true; };
    function think(id, t, level, dt) {
      t.fire = false;
      if ((t.wait = (t.wait || 0) - dt) > 0) return;
      t.wait = [0.22, 0.12, 0.05][level];
      // Ausweichen: Schüsse, die gleich treffen würden (auch eigene Abpraller), und Minen in der Nähe.
      if (c.rng() < [0, 0.5, 1][level]) {
        let best = 0.75, dir = null;
        for (const s of shots) {
          if (s.own === id && s.age < 0.15) continue;
          const dx = t.x - s.x, dy = t.y - s.y, v2 = s.vx * s.vx + s.vy * s.vy, tc = (dx * s.vx + dy * s.vy) / v2;
          if (tc < 0 || tc > best) continue;
          const ox = dx - s.vx * tc, oy = dy - s.vy * tc;
          if (Math.hypot(ox, oy) > 0.45) continue;
          best = tc;
          const a = Math.atan2(s.vy, s.vx), side = Math.sign(ox * -s.vy + oy * s.vx) || 1;
          const go = q => !inWall(walls, t.x + Math.cos(q) * 0.4, t.y + Math.sin(q) * 0.4, R);
          dir = [a + side * Math.PI / 2, a - side * Math.PI / 2].find(go) ?? null;
        }
        const mine = mines.find(q => Math.hypot(q.x - t.x, q.y - t.y) < 0.8);
        if (dir === null && mine) dir = Math.atan2(t.y - mine.y, t.x - mine.x) + 0.2;
        if (dir !== null) { t.want = dir; t.wait = 0.05; return; }
      }
      const foes = living().filter(q => q !== id).map(q => tanks[q]).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y));
      if (!foes.length) { t.want = null; return; }
      const dist = o => Math.hypot(o.x - t.x, o.y - t.y), foe = foes.find(o => sees(t, o)), here = cellOf(t), r = zone(m.time);
      const calm = i => Math.hypot(i % W + 0.5 - W / 2, Math.floor(i / W) + 0.5 - H / 2) < Math.max(0.8, r - 0.8);
      if (t.extra === 'mine' && dist(foes[0]) < 3) { t.tap = true; return; }
      if (foe && calm(here) && dist(foe) < [4, 7, 12][level]) {
        // Zielen (schwer: mit Vorhalt); dazwischen immer wieder ausweichen statt stur draufzufahren.
        t.mood = (t.mood || 0) + t.wait;
        if (t.mood % 2.4 < [1.4, 1.6, 1.7][level]) {
          const lead = level === 2 && foe.want !== null ? dist(foe) / 3.1 * 1.2 : 0;
          const a = Math.atan2(foe.y + Math.sin(foe.a) * lead - t.y, foe.x + Math.cos(foe.a) * lead - t.x);
          if (t.aimT === undefined || c.rng() < 0.3) t.aimT = (c.rng() - 0.5) * [0.7, 0.3, 0.1][level];
          t.want = a + t.aimT;
          const off = Math.abs(Math.atan2(Math.sin(t.want - t.a), Math.cos(t.want - t.a)));
          if (off < 0.15 && c.rng() < [0.25, 0.5, 0.9][level]) t.tap = true;
          return;
        }
      }
      const goalItem = items.length && level && !t.extra ? new Set(items.map(cellOf)) : null, foeCells = new Set(foes.map(cellOf));
      if (t.roam === undefined || t.roam === here || c.rng() < 0.02) t.roam = m.int(0, W * H - 1);
      let next = !calm(here) ? route(here, calm)
        : foe ? route(here, i => i === t.roam)
        : route(here, i => foeCells.has(i) || (goalItem && goalItem.has(i)));
      // Erst in die Feldmitte, dann abbiegen: so bleibt niemand an Ecken hängen.
      const cx = here % W + 0.5, cy = Math.floor(here / W) + 0.5, across = Math.abs(next - here) === 1 ? Math.abs(t.y - cy) : Math.abs(t.x - cx);
      if (next !== here && across > 0.16) next = here;
      const tx = next % W + 0.5 - t.x, ty = Math.floor(next / W) + 0.5 - t.y;
      t.want = Math.hypot(tx, ty) < 0.08 ? null : Math.atan2(ty, tx);
    }
    function hurt(id, dmg) {
      const t = tanks[id];
      if (t.shield) { t.shield = false; c.emit(['clang', t.x, t.y]); return; }
      t.hp -= dmg;
      if (t.hp <= 0) { t.hp = 0; m.kill(id); c.emit(['boom', t.x, t.y, 0.9, id]); } else c.emit(['hit', t.x, t.y, id]);
    }
    const living = () => [...m.alive].filter(id => tanks[id].hp > 0);
    function blast(x, y, r, dmg) {
      c.emit(['boom', x, y, r, 0]);
      for (const id of living()) if (Math.hypot(tanks[id].x - x, tanks[id].y - y) < r + R) hurt(id, dmg);
    }
    function fire(id, t) {
      if (t.extra === 'mine') { mines.push({ i: uid++, x: t.x, y: t.y, arm: 1.2 }); t.extra = null; t.cool = 0.4; c.emit(['pick', t.x, t.y]); return; }
      const add = (a, kind) => { const v = kind ? 5.5 : 3.1; shots.push({ i: uid++, own: id, x: t.x, y: t.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: kind ? 3 : 5, age: 0, kind }); };
      if (t.extra === 'rakete') { add(t.a, 1); t.extra = null; }
      else if (t.extra === 'dreifach') { [-0.25, 0, 0.25].forEach(d => add(t.a + d, 0)); t.extra = null; }
      else if (shots.filter(s => s.own === id).length < 4) add(t.a, 0);
      else return;
      t.cool = 0.35; c.emit(['shot', t.x, t.y]);
    }
    return {
      first: 5, rounds: 5, every: 0.05, hold: true,
      setup() {
        z = maze(m); walls = rects(z); wallV = new Set(z.v); wallH = new Set(z.h); tanks = {}; shots = []; items = []; mines = []; nextItem = 3;
        const spots = [];
        m.ids.forEach(id => {
          // Aus 30 Zufallsfeldern das nehmen, das am weitesten von allen anderen weg ist.
          let best = null, far = -1;
          for (let k = 0; k < 30; k++) {
            const s = [m.int(0, W - 1) + 0.5, m.int(0, H - 1) + 0.5], d = Math.min(99, ...spots.map(o => Math.hypot(o[0] - s[0], o[1] - s[1])));
            if (d > far) { far = d; best = s; }
          }
          spots.push(best);
          tanks[id] = { x: best[0], y: best[1], a: Math.atan2(H / 2 - best[1], W / 2 - best[0]), want: null, hp: HP, cool: 0, burn: 0, shield: false, extra: null };
        });
      },
      input(id, a) {
        const t = tanks[id];
        if ('d' in a) t.want = Number.isInteger(a.d) && a.d >= 0 && a.d < 32 ? a.d / 32 * 2 * Math.PI : null;
        if ('b' in a) { t.fire = !!a.b; if (a.b) t.tap = true; }
      },
      sim(dt) {
        const rad = zone(m.time);
        for (const id of living()) {
          const t = tanks[id];
          t.cool -= dt;
          if (id in m.bots) think(id, t, m.bots[id], dt);
          if (t.want !== null) {
            const diff = Math.atan2(Math.sin(t.want - t.a), Math.cos(t.want - t.a)), turn = 9 * dt;
            t.a += Math.max(-turn, Math.min(turn, diff));
            const v = 1.9 * Math.max(0, Math.cos(diff)) * dt, nx = t.x + Math.cos(t.a) * v, ny = t.y + Math.sin(t.a) * v;
            if (!inWall(walls, nx, t.y, R)) t.x = nx;
            if (!inWall(walls, t.x, ny, R)) t.y = ny;
          }
          if ((t.fire || t.tap) && t.cool <= 0) { t.tap = false; fire(id, t); }
          const k = items.findIndex(i => Math.hypot(i.x - t.x, i.y - t.y) < 0.5);
          if (k >= 0) { const it = items.splice(k, 1)[0]; if (it.k === 'schild') t.shield = true; else t.extra = it.k; c.emit(['pick', it.x, it.y]); }
          if (Math.hypot(t.x - W / 2, t.y - H / 2) > rad) { t.burn += dt; if (t.burn > 1) { t.burn = 0; hurt(id, 1); } } else t.burn = 0;
        }
        for (const s of shots) {
          s.age += dt;
          let wall = false;
          if (inWall(walls, s.x + s.vx * dt, s.y, BR)) { s.vx = -s.vx; wall = true; } else s.x += s.vx * dt;
          if (inWall(walls, s.x, s.y + s.vy * dt, BR)) { s.vy = -s.vy; wall = true; } else s.y += s.vy * dt;
          if (s.kind && wall) { s.dead = true; blast(s.x, s.y, 0.6, 2); continue; }
          for (const id of living()) {
            if (id === s.own && s.age < 0.3) continue;
            if (Math.hypot(tanks[id].x - s.x, tanks[id].y - s.y) < R + BR) { s.dead = true; if (s.kind) blast(s.x, s.y, 0.6, 2); else hurt(id, 1); break; }
          }
        }
        shots = shots.filter(s => !s.dead && s.age < s.life);
        for (const q of mines) {
          q.arm -= dt;
          if (q.arm <= 0 && living().some(id => Math.hypot(tanks[id].x - q.x, tanks[id].y - q.y) < 0.42)) { q.dead = true; blast(q.x, q.y, 0.7, 2); }
        }
        mines = mines.filter(q => !q.dead);
        if ((nextItem -= dt) <= 0) {
          nextItem = 5;
          const x = m.int(0, W - 1) + 0.5, y = m.int(0, H - 1) + 0.5;
          if (items.length < 5 && !items.some(i => i.x === x && i.y === y)) items.push({ x, y, k: KINDS[m.int(0, 3)] });
        }
      },
      map: () => ({ W, H, v: z.v, h: z.h }),
      snap() {
        const f = n => Math.round(n * 100) / 100;
        return {
          p: m.ids.map(id => { const t = tanks[id]; return [id, f(t.x), f(t.y), f(t.a), t.hp, t.shield ? 1 : 0, t.extra ? KINDS.indexOf(t.extra) : -1]; }),
          b: shots.map(s => [s.i, f(s.x), f(s.y), s.kind]), i: items.map(i => [i.x, i.y, KINDS.indexOf(i.k)]),
          m: mines.map(q => [f(q.x), f(q.y), q.arm <= 0 ? 1 : 0]), z: f(zone(m.time))
        };
      },
      get tanks() { return tanks; }, get walls() { return walls; }, get shots() { return shots; }
    };
  });

  const HUE = { schild: '#28e7ff', rakete: '#ff6a3d', mine: '#ff3d81', dreifach: '#c6ff3d' };
  /* Boden aus Metallplatten und Mauern mit Vorderseite und Schatten; je Runde einmal gemalt. */
  function halle(S) {
    const PX = 88, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W * PX; c.height = H * PX; g.scale(PX, PX);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const q = g.createLinearGradient(x, y, x + 1, y + 1), k = (x * 7 + y * 5) % 3; q.addColorStop(0, ['#221e42', '#262148', '#1f1b3d'][k]); q.addColorStop(1, '#15122c'); g.fillStyle = q; g.fillRect(x, y, 1, 1);
      g.fillStyle = 'rgba(170,160,255,.10)'; g.fillRect(x, y, 1, 0.02); g.fillRect(x, y, 0.02, 1); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, y + 0.98, 1, 0.02); g.fillRect(x + 0.98, y, 0.02, 1);
      g.fillStyle = 'rgba(190,180,255,.22)'; for (const [a, b] of [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) g.fillRect(x + a - 0.015, y + b - 0.015, 0.03, 0.03);
      if ((x * 5 + y * 3) % 11 === 0) { g.fillStyle = 'rgba(255,176,31,.13)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x + 0.2 + i * 0.16, y + 0.7); g.lineTo(x + 0.28 + i * 0.16, y + 0.7); g.lineTo(x + 0.4 + i * 0.16, y + 0.3); g.lineTo(x + 0.32 + i * 0.16, y + 0.3); g.fill(); } }
    }
    const wand = [...S.map.v.map(i => [i % W - T, Math.floor(i / W) - T, 2 * T, 1 + 2 * T]), ...S.map.h.map(i => [i % W - T, Math.floor(i / W) - T, 1 + 2 * T, 2 * T])], HO = 0.13;
    g.fillStyle = 'rgba(0,0,0,.38)'; for (const w of wand) g.fillRect(w[0] + 0.1, w[1] + 0.16, w[2], w[3]);
    g.fillStyle = '#3a2f8f'; for (const w of wand) g.fillRect(w[0], w[1] + 0.02, w[2], w[3] + HO - 0.06);
    g.fillStyle = '#c9c0ff'; for (const w of wand) g.fillRect(w[0], w[1] - 0.05, w[2], w[3]);
    g.fillStyle = '#7f6dff'; for (const w of wand) g.fillRect(w[0] + 0.025, w[1] - 0.025, w[2] - 0.05, w[3] - 0.05);
    return c;
  }
  const client = {
    onMap(S) { if (!S.board) S.board = halle(S); },
    W, H, quer: true, delay: 60, control: 'stick', button: 'fire', edge: '#ff6a3d',
    label: (S, p) => p[6] >= 0 ? KINDS[p[6]] : null,
    draw(g, S) {
      const s = S.snap;
      g.drawImage(S.board, 0, 0, W, H);
      for (const i of s.i) {
        const k = KINDS[i[2]], b = 0.03 * Math.sin(S.t / 180);
        Looks.halo(g, i[0], i[1], 0.6 + b, HUE[k], 0.5); Looks.icon(g, k, i[0], i[1], 0.44 + b, HUE[k]);
      }
      for (const q of s.m) { g.globalAlpha = q[2] ? 0.4 : 1; Looks.icon(g, 'mine', q[0], q[1], 0.36, '#ff3d81'); g.globalAlpha = 1; }
      for (const p of s.p) {
        if (p[4] <= 0) continue;
        g.fillStyle = 'rgba(0,0,0,.42)'; g.beginPath(); g.ellipse(p[1] + 0.05, p[2] + 0.09, 0.31, 0.26, 0, 0, 7); g.fill();
        Looks.tank(g, p[1], p[2], p[3], 0.6, S.color(p[0]));
        if (p[5]) Looks.neon(g, '#28e7ff', 0.04, () => g.arc(p[1], p[2], 0.45, 0, 7), true);
        for (let k = 0; k < HP; k++) { g.fillStyle = k < p[4] ? S.color(p[0]) : 'rgba(255,255,255,.18)'; g.fillRect(p[1] - 0.27 + k * 0.19, p[2] + 0.4, 0.15, 0.06); }
        S.tag(p[0], p[1], p[2] - 0.55);
      }
      // Leuchtschweif aus der letzten Position jedes Schusses.
      const old = S.shots || new Map(), now = new Map();
      for (const b of s.b) {
        const h = old.get(b[0]) || []; h.push([b[1], b[2]]); if (h.length > 9) h.shift(); now.set(b[0], h);
        const col = b[3] ? '#ff6a3d' : '#ffe9a8';
        if (h.length > 1) Looks.neon(g, col, b[3] ? 0.09 : 0.05, () => h.forEach((q, j) => j ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
        Looks.halo(g, b[1], b[2], b[3] ? 0.5 : 0.3, col, 0.9); g.fillStyle = '#fff'; g.beginPath(); g.arc(b[1], b[2], b[3] ? 0.1 : BR, 0, 7); g.fill();
      }
      S.shots = now;
      if (s.z < 9) {
        g.fillStyle = 'rgba(255,30,90,.22)'; g.beginPath(); g.rect(0, 0, W, H); g.arc(W / 2, H / 2, s.z, 0, 2 * Math.PI, true); g.fill();
        Looks.neon(g, '#ff3d81', 0.05, () => g.arc(W / 2, H / 2, s.z, 0, 7));
      }
    }
  };
  (root.Games = root.Games || {}).tanks = { name: 'Panzer-Duell', info: 'Schüsse prallen ab, auch auf dich!', create, client };
})(globalThis);
