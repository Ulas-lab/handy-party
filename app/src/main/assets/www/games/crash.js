/* Kopfüber-Crash: mit Schwung über Wände und Decke fahren und die anderen aufs Dach werfen. */
(function (root) {
  'use strict';
  const { f, turn, clamp } = Kit;
  const W = 18, H = 10, B = 0.35, C = 2.7, G = 12, UP = 0.42, R = 0.5, LIE = 3, HURRY = 30;
  const BAR = { x0: W / 2 - 1.7, x1: W / 2 + 1.7, y: 5, r: 0.36 }, KINDS = ['tempo', 'schild'];

  /* Abstand zur Bahn (Rechteck mit runden Ecken) und Richtung von der Bahn weg ins Innere. */
  function wall(x, y) {
    const px = x - W / 2, py = y - H / 2, qx = Math.abs(px) - (W / 2 - B - C), qy = Math.abs(py) - (H / 2 - B - C);
    if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy) || 1; return { d: C - l, nx: -Math.sign(px) * qx / l, ny: -Math.sign(py) * qy / l }; }
    return qx > qy ? { d: C - qx, nx: -Math.sign(px) || 1, ny: 0 } : { d: C - qy, nx: 0, ny: -Math.sign(py) || -1 };
  }
  const lean = n => Math.atan2(n.nx, -n.ny); // Drehung eines Autos, das hier auf den Rädern steht

  /* Auto: mode 0 fährt auf der Bahn (v = Tempo entlang der Bahn, + heißt am Boden nach rechts), 1 fliegt, 2 liegt auf dem Dach. */
  const create = c => Match(c, m => {
    let cars, items, nextItem;
    const living = () => m.ids.filter(id => m.alive.has(id) && !cars[id].out);
    // Jeder Sturz verkürzt die Zeit beim nächsten Mal; ab HURRY wird es für alle knapper.
    const lieTime = t => Math.max(0.5, LIE - t.falls * 0.55 - Math.max(0, m.time - HURRY) * 0.08);

    function fly(t, vx, vy, w) { t.mode = 1; t.vx = vx; t.vy = vy; t.w = w; t.air = 0; }
    const speed = t => { if (t.mode) return [t.vx, t.vy]; const n = wall(t.x, t.y); return [-n.ny * t.v, n.nx * t.v]; };
    function rock(t, d) { // Auf dem Dach: abwechselnd links und rechts tippen schaukelt auf.
      if (t.mode !== 2 || d < 0 || d === t.last) return;
      t.last = d; t.swing += 0.13; t.kick = d === 1 ? 1 : -1;
      if (t.swing >= 1) { t.lock = 1.05; fly(t, 0, -6.4, Math.PI * t.kick); t.safe = 1.2; }
    }

    function think(id, t, level, dt) {
      if ((t.wait -= dt) > 0) return;
      t.wait = [0.2, 0.1, 0.05][level];
      if (t.mode === 2) { t.wait = [0.34, 0.24, 0.17][level] * (0.7 + c.rng() * 0.6); rock(t, t.last === 1 ? 3 : 1); return; }
      if (t.mode === 1) { // Im Flug auf die Räder drehen.
        const top = t.vy < -2 && t.y < 3, off = turn((top ? Math.PI : 0) - t.a), soon = turn(off - t.w * [0, 0.1, 0.16][level]);
        t.d = c.rng() < [0.45, 0.12, 0][level] ? -1 : Math.abs(soon) < 0.25 ? -1 : soon > 0 ? 1 : 3; return;
      }
      const foes = living().filter(q => q !== id).map(q => cars[q]).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y)), foe = foes[0];
      if (!foe) return;
      const low = t.y > H - 2, foeLow = foe.y > H - 3, dx = foe.x - t.x, fv = speed(foe);
      if ((t.plan -= t.wait) > 0) return;
      t.plan = [0.7, 0.4, 0.2][level];
      if (low && foeLow) {
        const closing = Math.sign(dx) * t.v, his = -Math.sign(dx) * fv[0];
        // Unterlegen? Dann weg und Schwung holen, statt sich rammen zu lassen.
        if (level && his > closing + 1.5 && Math.abs(dx) < 6 && c.rng() < 0.4 + level * 0.25) t.d = dx > 0 ? 3 : 1;
        else if (level && Math.abs(t.v) > 5 && Math.abs(dx) > 5 && c.rng() < 0.5) t.d = t.v > 0 ? 1 : 3; // Runde über die Decke
        else t.d = dx > 0 ? 1 : 3;
      } else if (Math.abs(t.v) > 3) t.d = t.v > 0 ? 1 : 3; // Schwung behalten
      else if (low) t.d = c.rng() < 0.7 ? (dx > 0 ? 1 : 3) : (dx > 0 ? 3 : 1);
      if (level < 2 && c.rng() < [0.22, 0.06][level]) t.d = [-1, 1, 3][m.int(0, 2)];
      // Über dem Gegner von der Decke fallen lassen.
      if (level && t.y < 2 && Math.abs(dx) < 1.5 && foe.y > 6 && c.rng() < 0.5) t.d = t.v > 0 ? 3 : 1;
    }

    function crash(ia, ib) {
      const a = cars[ia], b = cars[ib], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, nx = dx / d, ny = dy / d;
      const va = speed(a), vb = speed(b), sa = va[0] * nx + va[1] * ny, sb = -(vb[0] * nx + vb[1] * ny), rel = sa + sb, gap = 1.3 - d;
      const shove = (t, s) => { t.x += nx * s; t.y += ny * s; const n = wall(t.x, t.y); if (n.d < UP) { t.x += n.nx * (UP - n.d); t.y += n.ny * (UP - n.d); } };
      shove(a, -gap / 2); shove(b, gap / 2);
      if (rel <= 0) return;
      if (rel < 3.2) { // Nur geschubst
        for (const [t, v, s] of [[a, vb, -1], [b, va, 1]]) if (t.mode === 0) { const n = wall(t.x, t.y); t.v = (v[0] * -n.ny + v[1] * n.nx) * 0.8; } else { t.vx += nx * s * rel * 0.6; t.vy += ny * s * rel * 0.6; }
        return;
      }
      c.emit(['boom', a.x + dx / 2, a.y + dy / 2, 0.55, 0]);
      const hit = (id, t, s, power, soft) => {
        if (t.safe > 0) return;
        if (t.shield) { t.shield = false; t.safe = 0.8; c.emit(['clang', t.x, t.y]); return; }
        c.emit(['hit', t.x, t.y, id]); t.safe = 0.25;
        const n = wall(t.x, t.y), jump = 3 + power * (soft ? 0.25 : 0.42), v = t.mode ? [t.vx * 0.3, t.vy * 0.3] : [n.nx * jump, n.ny * jump];
        const side = Math.sign(nx * s) || 1, w = side * clamp(1.6 + power * (soft ? 0.18 : 0.36), 2, 6.5) * (1 + Math.min(0.3, m.time * 0.006));
        if (t.mode === 2) { t.vx += nx * s * power * 0.6; return; }
        fly(t, v[0] + nx * s * power * 0.55, v[1] + Math.min(0, ny * s * power * 0.4), w); t.lock = soft ? 0.3 : 0.5 + Math.min(0.6, m.time * 0.012); // kurz nicht steuerbar
      };
      // Wer schneller ankommt, gewinnt den Rempler; Turbo zählt extra.
      const pa = sa + (a.fast > 0 ? 3 : 0), pb = sb + (b.fast > 0 ? 3 : 0), even = Math.abs(pa - pb) < 1.4;
      const slow = t => { if (t.mode) { t.vx *= 0.4; t.vy = Math.min(t.vy * 0.3, -1.5); } else t.v *= 0.45; };
      if (even) { hit(ia, a, -1, rel, true); hit(ib, b, 1, rel, true); } else if (pa > pb) { hit(ib, b, 1, rel); slow(a); } else { hit(ia, a, -1, rel); slow(b); }
    }

    return {
      first: 5, rounds: 5, every: 0.05, hold: true,
      setup() {
        cars = {}; items = []; nextItem = 5;
        const spots = { 2: [3.6, W - 3.6], 3: [3.4, W / 2, W - 3.4], 4: [3.2, 6.6, W - 6.6, W - 3.2] }[m.ids.length], k = m.int(0, 3);
        m.ids.forEach((id, i) => { const x = spots[(i + k) % spots.length]; cars[id] = { x, y: H - B - UP, a: 0, v: 0, vx: 0, vy: 0, w: 0, mode: 0, falls: 0, d: -1, face: x < W / 2 ? 1 : -1, last: 0, swing: 0, kick: 0, lie: 0, lock: 0, safe: 0, fast: 0, shield: false, wait: 0, plan: 0 }; });
      },
      input(id, a) { const t = cars[id]; if ('d' in a) { t.d = a.d === 1 || a.d === 3 ? a.d : -1; rock(t, t.d); } },
      sim(dt) {
        for (const id of living()) {
          const t = cars[id];
          if (id in m.bots) think(id, t, m.bots[id], dt);
          const go = t.d === 1 ? 1 : t.d === 3 ? -1 : 0; t.safe -= dt; t.fast -= dt; t.lock -= dt;
          if (t.mode === 0) {
            const n = wall(t.x, t.y), top = t.fast > 0 ? 15 : 11.5;
            // An der Wand zieht der Motor schwächer: ohne Anlauf kommt man nicht bis zur Decke.
            t.v += go * (Math.sign(go) !== Math.sign(t.v) ? 17 : t.fast > 0 ? 17 : 10) * (1 - 0.25 * Math.abs(n.nx)) * dt + n.nx * G * dt; // Fahrtrichtung (-ny, nx): Schwerkraftanteil ist nx
            t.v *= Math.exp(-(go ? 0.12 : 0.7) * dt); t.v = clamp(t.v, -top, top);
            t.x += -n.ny * t.v * dt; t.y += n.nx * t.v * dt;
            const q = wall(t.x, t.y); t.x += q.nx * (UP - q.d); t.y += q.ny * (UP - q.d); t.a = lean(q);
            if (Math.abs(t.v) > 0.6) t.face = Math.sign(t.v);
            // Zu langsam für die Decke: abfallen.
            if (q.ny > 0.12 && Math.abs(t.v) < 1 + 4.2 * q.ny) fly(t, -q.ny * t.v + q.nx, q.nx * t.v + q.ny, 0);
          } else if (t.mode === 1) {
            t.air += dt;
            if (t.lock <= 0) t.w += clamp(go * 6 - t.w, -(go ? 15 : 2.5) * dt, (go ? 15 : 2.5) * dt);
            t.vy += G * dt; t.vx += go * 1.5 * dt; t.a = turn(t.a + t.w * dt); t.x += t.vx * dt; t.y += t.vy * dt;
            // Fliegender Balken in der Mitte: Autos prallen ab.
            const bx = clamp(t.x, BAR.x0, BAR.x1), ex = t.x - bx, ey = t.y - BAR.y, l = Math.hypot(ex, ey) || 0.01, o = BAR.r + R - l;
            if (o > 0) { const nx = ex / l, ny = ey / l, v = t.vx * nx + t.vy * ny; t.x += nx * o; t.y += ny * o; if (v < 0) { t.vx -= 1.7 * v * nx; t.vy -= 1.7 * v * ny; t.vx += (t.x < W / 2 ? -1 : 1) * 1.2; t.w += (c.rng() - 0.5) * 5; if (v < -2) c.emit(['clang', t.x, t.y]); } }
            const n = wall(t.x, t.y), ux = Math.sin(t.a), uy = -Math.cos(t.a), stand = ux * n.nx + uy * n.ny, need = UP + 0.4 * Math.abs(ux * n.ny - uy * n.nx);
            if (n.d < need) {
              const v = t.vx * n.nx + t.vy * n.ny;
              if (v < 0 && stand > 0.25) { t.mode = 0; t.lock = 0; t.v = -n.ny * t.vx + n.nx * t.vy; t.x += n.nx * (UP - n.d); t.y += n.ny * (UP - n.d); t.a = lean(n); if (v < -4) c.emit(['drop', t.x, t.y]); }
              else {
                t.x += n.nx * (need - n.d); t.y += n.ny * (need - n.d);
                if (v < 0) { t.vx -= 1.25 * v * n.nx; t.vy -= 1.25 * v * n.ny; }
                if (n.ny < -0.8) { t.mode = 2; t.lie = lieTime(t); t.falls++; t.swing = 0; t.last = 0; t.y = H - B - UP; c.emit(['hit', t.x, t.y, id]); }
                else if (stand < 0.25 && v < 0) t.w = -t.w * 0.4 + (n.nx || 0.3) * 1.5;
              }
            }
          } else {
            t.vx *= Math.exp(-2.5 * dt); t.x = clamp(t.x + t.vx * dt, C + B, W - C - B); t.kick *= Math.exp(-5 * dt);
            const flat = Math.PI + t.kick * (0.15 + t.swing * 0.5); t.a = turn(t.a + turn(flat - t.a) * Math.min(1, 14 * dt));
            t.swing = Math.max(0, t.swing - 0.18 * dt);
            if ((t.lie -= dt) <= 0) { t.out = true; m.kill(id); c.emit(['boom', t.x, t.y, 1.3, id]); }
          }
          const k = items.findIndex(i => Math.hypot(i.x - t.x, i.y - t.y) < 1);
          if (k >= 0 && t.mode < 2) { const it = items.splice(k, 1)[0]; if (it.k) t.shield = true; else t.fast = 4; c.emit(['pick', it.x, it.y]); }
        }
        const ids = living();
        for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (Math.hypot(cars[ids[i]].x - cars[ids[j]].x, cars[ids[i]].y - cars[ids[j]].y) < 1.3) crash(ids[i], ids[j]);
        if ((nextItem -= dt) <= 0) { nextItem = 7; const p = [[W / 2, BAR.y - 1], [1.2, H / 2], [W - 1.2, H / 2], [W / 2, 1.2], [5, H - 1.2], [W - 5, H - 1.2]][m.int(0, 5)]; if (items.length < 2 && !items.some(i => i.x === p[0] && i.y === p[1])) items.push({ x: p[0], y: p[1], k: c.rng() < 0.6 ? 0 : 1 }); }
        // Nach 75 s gewinnt, wer am seltensten auf dem Dach lag.
        if (m.time > 75) { const l = living(), low = Math.min(...l.map(id => cars[id].falls)), tie = l.every(id => cars[id].falls === low); for (const id of l) if (tie || cars[id].falls > low) m.kill(id); }
      },
      map: () => ({}),
      snap: () => ({ p: living().map(id => { const t = cars[id]; return [id, f(t.x), f(t.y), f(t.a), t.face, t.mode, f(t.mode === 2 ? t.lie : 0), t.fast > 0 ? 1 : 0, t.shield ? 1 : 0, f(t.swing), t.d === -1 ? 0 : 1]; }), i: items.map(i => [i.x, i.y, i.k]) }),
      get cars() { return cars; }
    };
  });

  const poly = (g, p) => { p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); };
  /* Auto um seine Mitte; s = Länge / 2, face -1 schaut nach links, roll = Raddrehung. */
  function car(g, x, y, a, s, col, face, flame, roll) {
    g.save(); g.translate(x, y); g.rotate(a); Looks.halo(g, 0, 0, s * 1.45, col, 0.6); g.scale(s * (face || 1), s); g.translate(0, UP);
    if (flame) { g.globalCompositeOperation = 'lighter'; g.fillStyle = col; g.beginPath(); poly(g, [[-0.82, -0.52], [-1.3 - flame, -0.36], [-0.82, -0.24]]); g.fill(); g.fillStyle = '#fff'; g.beginPath(); poly(g, [[-0.82, -0.44], [-1.05 - flame * 0.4, -0.36], [-0.82, -0.3]]); g.fill(); g.globalCompositeOperation = 'source-over'; }
    const b = [[-0.88, -0.2], [-0.94, -0.56], [-0.64, -0.63], [-0.34, -0.96], [0.27, -0.96], [0.58, -0.6], [1, -0.45], [1.02, -0.2]];
    g.fillStyle = col; g.beginPath(); poly(g, b); g.fill(); Looks.neon(g, col, 0.05, () => poly(g, b));
    g.fillStyle = '#0a0916'; g.beginPath(); poly(g, [[-0.42, -0.63], [-0.24, -0.87], [-0.04, -0.87], [-0.04, -0.63]]); poly(g, [[0.06, -0.63], [0.06, -0.87], [0.24, -0.87], [0.42, -0.63]]); g.fill(); g.fillRect(-1, -0.84, 0.27, 0.09); g.fillRect(-0.91, -0.84, 0.09, 0.27);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(-0.72, -0.42, 1.4, 0.07); g.fillStyle = '#fff'; g.fillRect(0.88, -0.42, 0.15, 0.12);
    for (const w of [-0.54, 0.6]) { g.fillStyle = '#07060f'; g.beginPath(); g.arc(w, -0.22, 0.25, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 0.06; g.beginPath(); g.arc(w, -0.22, 0.15, 0, 7); g.moveTo(w - Math.cos(roll) * 0.15, -0.22 - Math.sin(roll) * 0.15); g.lineTo(w + Math.cos(roll) * 0.15, -0.22 + Math.sin(roll) * 0.15); g.stroke(); }
    g.restore();
  }
  const track = g => g.roundRect ? g.roundRect(B, B, W - 2 * B, H - 2 * B, C) : (g.moveTo(B + C, B), g.arcTo(W - B, B, W - B, H - B, C), g.arcTo(W - B, H - B, B, H - B, C), g.arcTo(B, H - B, B, B, C), g.arcTo(B, B, W - B, B, C), g.closePath());
  const HUE = ['#ffb01f', '#28e7ff'];
  const client = {
    W, H, quer: true, delay: 60, control: 'seiten', button: 'rechts', edge: '#4d8dff', angle: 3, open: true,
    draw(g, S) {
      const s = S.snap;
      Looks.still(g, 'crash', W, H, k => {
        k.fillStyle = '#07060f'; k.fillRect(0, 0, W, H); k.save(); k.beginPath(); track(k); k.clip();
        let q = k.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#0d0a26'); q.addColorStop(0.55, '#25104a'); q.addColorStop(1, '#4a1250'); k.fillStyle = q; k.fillRect(0, 0, W, H);
        for (const [x, d, col] of [[4, 3.3, COLORS[1]], [W - 4, -3.3, COLORS[2]], [W / 2, 0, COLORS[4]]]) { q = k.createLinearGradient(0, B, 0, 7.5); q.addColorStop(0, col + '55'); q.addColorStop(1, col + '00'); k.fillStyle = q; k.beginPath(); poly(k, [[x - 0.2, B], [x + 0.2, B], [x + d + 2, 7.5], [x + d - 2, 7.5]]); k.fill(); }
        for (let r = 0; r < 5; r++) for (let x = -0.2; x < W; x += 0.45) { const y = 4 + r * 0.63 + Math.random() * 0.15, o = (r & 1) * 0.2; k.globalAlpha = 0.12 + r * 0.035; k.fillStyle = COLORS[Math.floor(Math.random() * 5)]; k.beginPath(); k.arc(x + o, y, 0.15, 0, 7); k.fill(); k.fillRect(x + o - 0.18, y + 0.18, 0.36, 0.36); } k.globalAlpha = 1;
        k.fillStyle = '#120a26'; k.fillRect(0, 7.15, W, H); k.restore(); Looks.neon(k, '#4d8dff', 0.16, () => track(k), true);
        Looks.halo(k, W / 2, BAR.y, 2.4, COLORS[4], 0.3); k.fillStyle = '#191236'; k.strokeStyle = '#191236'; k.lineCap = 'round'; k.lineWidth = BAR.r * 2; k.beginPath(); k.moveTo(BAR.x0, BAR.y); k.lineTo(BAR.x1, BAR.y); k.stroke();
        Looks.neon(k, '#8a63ff', 0.09, () => { k.moveTo(BAR.x0, BAR.y - BAR.r); k.lineTo(BAR.x1, BAR.y - BAR.r); k.arc(BAR.x1, BAR.y, BAR.r, -Math.PI / 2, Math.PI / 2); k.lineTo(BAR.x0, BAR.y + BAR.r); k.arc(BAR.x0, BAR.y, BAR.r, Math.PI / 2, Math.PI * 1.5); }, true);
      });
      for (const i of s.i) { Looks.halo(g, i[0], i[1], 1, HUE[i[2]], 0.75); Looks.icon(g, KINDS[i[2]], i[0], i[1], 0.8 + 0.06 * Math.sin(S.t / 180), HUE[i[2]]); }
      const look = S.cars = S.cars || {};
      for (const p of s.p) {
        const o = look[p[0]] = look[p[0]] || { h: [], roll: 0, x: p[1], y: p[2] }, col = S.color(p[0]), v = Math.hypot(p[1] - o.x, p[2] - o.y), ux = Math.sin(p[3]), uy = -Math.cos(p[3]);
        o.roll += v * 4; o.x = p[1]; o.y = p[2];
        // Leuchtspur der Räder auf der Bahn
        o.h.push(p[5] === 0 ? [p[1] - ux * 0.32, p[2] - uy * 0.32] : null); if (o.h.length > (p[7] ? 40 : 24)) o.h.shift();
        Looks.neon(g, col, p[7] ? 0.14 : 0.07, () => o.h.forEach((q, i) => { if (q) o.h[i - 1] ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }));
        car(g, p[1], p[2], p[3], 1, col, p[4], p[10] || p[7] ? (p[7] ? 1.1 : 0.45) + 0.15 * Math.sin(S.t / 25) : 0, o.roll);
        if (p[8]) Looks.neon(g, '#28e7ff', 0.06, () => g.arc(p[1], p[2], 1.15, 0, 7), true);
        const mine = p[0] === S.you;
        if (p[5] === 2) {
          const y = p[2] - 1.75; Looks.halo(g, p[1], y, 1.1, col, 0.6); g.fillStyle = '#0a0916'; g.beginPath(); g.arc(p[1], y, 0.6, 0, 7); g.fill();
          g.lineWidth = 0.15; g.strokeStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.arc(p[1], y, 0.6, 0, 7); g.stroke(); g.strokeStyle = col; g.beginPath(); g.arc(p[1], y, 0.6, -Math.PI / 2, -Math.PI / 2 + 6.283 * Math.min(1, p[6] / LIE)); g.stroke();
          S.text(String(Math.ceil(p[6])), p[1], y, 0.65);
          if (mine) { S.text('Links! Rechts! Links!', W / 2, 2, 0.75, '#ffb01f'); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(W / 2 - 2.5, 2.6, 5, 0.22); g.fillStyle = '#c6ff3d'; g.fillRect(W / 2 - 2.5, 2.6, 5 * Math.min(1, p[9]), 0.22); }
          else S.tag(p[0], p[1], y - 0.95);
        } else { const side = Math.abs(ux) > 0.7; S.tag(p[0], p[1] + (side ? (p[1] < W / 2 ? 1.5 : -1.5) : 0), p[2] + (side ? 0 : p[2] < 2 ? 1.25 : -1.15)); }
      }
    },
    thumb(g) {
      Looks.neon(g, '#4d8dff', 5, () => { g.moveTo(-20, 10); g.lineTo(230, 10); g.arc(230, 60, 50, -1.57, 1.57); g.lineTo(-20, 110); }, true); Looks.neon(g, '#c6ff3d', 4, () => { g.moveTo(170, 18); g.lineTo(230, 18); g.arc(230, 60, 42, -1.57, 0.9); });
      car(g, 142, 28, Math.PI, 32, '#c6ff3d', 1, 0.6, 0); car(g, 70, 92, 0, 30, '#ffb01f', 1, 0.6, 0); Looks.halo(g, 112, 88, 30, '#ffb01f', 1); car(g, 162, 88, Math.PI + 0.25, 30, '#ff3d81', 1, 0, 0);
    }
  };
  (root.Games = root.Games || {}).crash = { name: 'Kopfüber-Crash', info: 'Fahr über die Decke, wirf alle aufs Dach!', max: 4, create, client };
})(globalThis);
