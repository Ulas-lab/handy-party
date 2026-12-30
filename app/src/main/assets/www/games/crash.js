/* Kopfüber-Crash: mit Schwung über Wände und Decke fahren und die anderen aufs Dach werfen. */
(function (root) {
  'use strict';
  const { f, turn, clamp } = Kit;
  const { K, KX, W, H, BAHNEN, balken, boden } = root.Crashbahn, Q = Math.sqrt(K), // größere Bahn: Tempo wächst mit der Wurzel, dann reicht der Schwung genauso weit nach oben
    UP = 0.42, R = 0.5, LIE = 3, HURRY = 22;
  const KINDS = ['tempo', 'schild'];
  const lean = n => Math.atan2(n.nx, -n.ny); // Drehung eines Autos, das hier auf den Rädern steht

  /* Auto: mode 0 fährt auf der Bahn (v = Tempo entlang der Bahn, + heißt am Boden nach rechts), 1 fliegt, 2 liegt auf dem Dach. */
  const create = c => Match(c, m => {
    let cars, items, nextItem, bahn, nr, G, uhr; const stapel = [], wall = (x, y) => Crashbahn.wand(bahn, x, y);
    const living = () => m.ids.filter(id => m.alive.has(id) && !cars[id].out);
    // Jeder Sturz verkürzt die Zeit beim nächsten Mal; ab HURRY wird es für alle knapper.
    const lieTime = t => Math.max(0.5, LIE - t.falls * 0.55 - Math.max(0, m.time - HURRY) * 0.1);

    function fly(t, vx, vy, w) { t.mode = 1; t.vx = vx; t.vy = vy; t.w = w; t.air = 0; }
    const speed = t => { if (t.mode === 1) return [t.vx, t.vy]; const n = wall(t.x, t.y); return [-n.ny * t.v, n.nx * t.v]; };
    function rock(t, d) { // Auf dem Dach: abwechselnd links und rechts tippen schaukelt auf.
      if (t.mode !== 2 || d < 0 || d === t.last) return;
      t.last = d; t.swing += 0.15; t.kick = d === 1 ? 1 : -1;
      if (t.swing >= 1) { t.lock = 1.05 / Math.sqrt(G / 12); { const n = wall(t.x, t.y), k = Math.sqrt(G / 12); fly(t, n.nx * 3, -6.4 * k, Math.PI * t.kick * k); }; t.safe = 2.1; t.auf = true; } // Schutz bis gut eine Sekunde nach der Landung
    }

    function think(id, t, level, dt) {
      if ((t.wait -= dt) > 0) return;
      t.wait = [0.2, 0.1, 0.05][level];
      if (t.mode === 2) { t.wait = [0.34, 0.24, 0.17][level] * (0.7 + c.rng() * 0.6); rock(t, t.last === 1 ? 3 : 1); return; }
      if (t.mode === 1) { // Im Flug auf die Räder drehen.
        let x = t.x, y = t.y, vy = t.vy, n; for (let i = 0; i < 9; i++) { x += t.vx * 0.09; y += vy * 0.09; vy += G * 0.09; n = wall(x, y); if (n.d < 0.6) break; }
        const off = turn(lean(n) - t.a), soon = turn(off - t.w * [0, 0.1, 0.16][level]);
        t.d = c.rng() < [0.45, 0.12, 0][level] ? -1 : Math.abs(soon) < 0.25 ? -1 : soon > 0 ? 1 : 3; return;
      }
      const foes = living().filter(q => q !== id).map(q => cars[q]).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y)), foe = foes[0];
      if (!foe) return;
      const low = wall(t.x, t.y).ny < -0.5, foeLow = Math.abs(foe.y - t.y) < 2, dx = foe.x - t.x, fv = speed(foe);
      // Am Hang hängen geblieben: zurückrollen und neu Schwung holen.
      t.haengt = Math.abs(t.v) < 1.2 && t.d > 0 ? (t.haengt || 0) + t.wait : 0; if (t.haengt > 0.45) { t.d = t.d === 1 ? 3 : 1; t.plan = 0.8; t.haengt = 0; return; }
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
      if (level && !low && t.y < H / 2 && Math.abs(dx) < 1.5 && foe.y > t.y + 3 && c.rng() < 0.5) t.d = t.v > 0 ? 3 : 1;
    }

    function crash(ia, ib) {
      const a = cars[ia], b = cars[ib], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, nx = dx / d, ny = dy / d;
      const va = speed(a), vb = speed(b), sa = va[0] * nx + va[1] * ny, sb = -(vb[0] * nx + vb[1] * ny), rel = sa + sb, gap = 1.3 - d;
      const shove = (t, s) => { t.x += nx * s; t.y += ny * s; const n = wall(t.x, t.y); if (n.d < UP) { t.x += n.nx * (UP - n.d); t.y += n.ny * (UP - n.d); } };
      shove(a, -gap / 2); shove(b, gap / 2);
      if (rel <= 0) return;
      if (rel < 3.6) { // Nur geschubst
        for (const [t, v, s] of [[a, vb, -1], [b, va, 1]]) if (t.mode === 0) { const n = wall(t.x, t.y); t.v = (v[0] * -n.ny + v[1] * n.nx) * 0.8; } else { t.vx += nx * s * rel * 0.6; t.vy += ny * s * rel * 0.6; }
        return;
      }
      c.emit(['boom', a.x + dx / 2, a.y + dy / 2, 0.55, 0]);
      const hit = (id, t, s, power, soft) => {
        if (t.safe > 0) return; t.auf = false;
        if (t.shield) { t.shield = false; t.safe = 0.8; c.emit(['clang', t.x, t.y]); return; }
        c.emit(['hit', t.x, t.y, id]); t.safe = 0.25;
        const n = wall(t.x, t.y), jump = 3 + power * (soft ? 0.25 : 0.42), v = t.mode ? [t.vx * 0.3, t.vy * 0.3] : [n.nx * jump, n.ny * jump];
        const side = Math.sign(nx * s) || 1, w = side * clamp(1.6 + power * (soft ? 0.17 : 0.33), 2, 6.5) * (1 + Math.min(0.3, m.time * 0.006));
        if (t.mode === 2) { t.v += nx * s * power * 0.6 * (-n.ny || 1); return; }
        fly(t, v[0] + nx * s * power * 0.55, v[1] + Math.min(0, ny * s * power * 0.4), w); t.lock = soft ? 0.3 : 0.5 + Math.min(0.6, m.time * 0.012); // kurz nicht steuerbar
      };
      // Wer schneller ankommt, gewinnt den Rempler; Turbo zählt extra.
      const pa = sa + (a.fast > 0 ? 3 : 0), pb = sb + (b.fast > 0 ? 3 : 0), even = Math.abs(pa - pb) < 1.4;
      const slow = t => { if (t.mode === 1) { t.vx *= 0.4; t.vy = Math.min(t.vy * 0.3, -1.5); } else t.v *= 0.45; };
      if (even) { hit(ia, a, -1, rel, true); hit(ib, b, 1, rel, true); } else if (pa > pb) { hit(ib, b, 1, rel); slow(a); } else { hit(ia, a, -1, rel); slow(b); }
    }

    function bauen(i) {
      nr = i; bahn = BAHNEN[nr]; G = 12 * (bahn.g || 1); uhr = c.rng() * 5; cars = {}; items = []; nextItem = 5;
      const spots = { 2: [3.6 * KX, W - 3.6 * KX], 3: [3.4 * KX, W / 2, W - 3.4 * KX], 4: [3.2 * KX, 6.6 * KX, W - 6.6 * KX, W - 3.2 * KX] }[m.ids.length], k = m.int(0, 3);
      m.ids.forEach((id, i) => { const x = spots[(i + k) % spots.length]; cars[id] = { x, y: boden(bahn, x), a: 0, v: 0, vx: 0, vy: 0, w: 0, mode: 0, falls: 0, d: -1, face: x < W / 2 ? 1 : -1, last: 0, swing: 0, kick: 0, lie: 0, lock: 0, safe: 0, fast: 0, shield: false, wait: 0, plan: 0 }; cars[id].a = lean(wall(x, cars[id].y)); });
    }

    return {
      first: 5, rounds: 5, every: 0.05, hold: true,
      setup() {
        if (!stapel.length) { stapel.push(...BAHNEN.keys()); for (let i = stapel.length - 1; i > 0; i--) { const j = m.int(0, i); [stapel[i], stapel[j]] = [stapel[j], stapel[i]]; } }
        bauen(stapel.pop());
      },
      bahn: i => bauen(i),
      input(id, a) { const t = cars[id]; if ('d' in a) { t.d = a.d === 1 || a.d === 3 ? a.d : -1; rock(t, t.d); } },
      sim(dt) {
        uhr += dt; const stangen = balken(bahn, uhr);
        for (const id of living()) {
          const t = cars[id];
          if (id in m.bots) think(id, t, m.bots[id], dt);
          const go = t.d === 1 ? 1 : t.d === 3 ? -1 : 0; t.safe -= dt; t.fast -= dt; t.lock -= dt;
          if (t.mode === 0) {
            const n = wall(t.x, t.y), top = (t.fast > 0 ? 15 : 11.5) * Q;
            // An der Wand zieht der Motor schwächer: ohne Anlauf kommt man nicht bis zur Decke.
            t.v += go * (Math.sign(go) !== Math.sign(t.v) ? 17 : t.fast > 0 ? 17 : 10) * (bahn.motor || 1) * (1 - 0.25 * Math.abs(n.nx)) * dt + n.nx * G * dt; // Fahrtrichtung (-ny, nx): Schwerkraftanteil ist nx
            t.v *= Math.exp(-(go ? 0.12 : 0.7) / Q * dt); if (Math.abs(t.v) > top) t.v -= Math.sign(t.v) * Math.min(Math.abs(t.v) - top, (t.pfeil > -1.5 ? 4 : 99) * dt);
            t.x += -n.ny * t.v * dt; t.y += n.nx * t.v * dt;
            for (const p of bahn.turbo || []) if (Math.hypot(t.x - p[0], t.y - p[1]) < 1) { if (!(t.pfeil > 0)) c.emit(['turbo', t.x, t.y]); t.pfeil = 0.5; t.v = clamp(t.v + Math.sign(t.v || t.face) * 45 * dt, -15 * Q, 15 * Q); } t.pfeil -= dt;
            const q = wall(t.x, t.y), weg = turn(Math.atan2(q.ny, q.nx) - Math.atan2(n.ny, n.nx)), biegung = weg / (t.v * dt || 1); t.x += q.nx * (UP - q.d); t.y += q.ny * (UP - q.d); t.a = lean(q);
            if (Math.abs(t.v) > 0.6) t.face = Math.sign(t.v);
            // Zu langsam für die Decke: abfallen.
            if (biegung > 0.04 && t.v * t.v * biegung > Math.max(0, -q.ny * G) + 3) { fly(t, -q.ny * t.v + q.nx * 0.5, q.nx * t.v + q.ny * 0.5, t.v * biegung * 0.35); t.lock = 0.4; } // Über die Kuppe hinaus: abheben
            else if (q.ny > 0.12 && Math.abs(t.v) < (1 + 4.2 * q.ny) * Q * Math.sqrt(G / 12)) fly(t, -q.ny * t.v + q.nx, q.nx * t.v + q.ny, 0);
          } else if (t.mode === 1) {
            t.air += dt;
            if (t.lock <= 0) t.w += clamp(go * 6 - t.w, -(go ? 15 : 2.5) * dt, (go ? 15 : 2.5) * dt);
            t.vy += G * dt; t.vx += go * 1.5 * dt; t.a = turn(t.a + t.w * dt); t.x += t.vx * dt; t.y += t.vy * dt;
            // Nach dem Aufrappeln hilft das Auto beim Aufsetzen mit.
            if (t.auf && t.safe > 0 && t.vy > 0) { const n = wall(t.x, t.y); if (n.ny < -0.5) { t.w *= Math.exp(-6 * dt); t.a = turn(t.a + turn(lean(n) - t.a) * Math.min(1, 7 * dt)); } }
            // Hindernisse in der Luft: Autos prallen ab, drehende Flügel schlagen zu.
            for (const b of stangen) { const ex0 = b.x1 - b.x0, ey0 = b.y1 - b.y0, k = clamp(((t.x - b.x0) * ex0 + (t.y - b.y0) * ey0) / (ex0 * ex0 + ey0 * ey0 || 1), 0, 1), bx = b.x0 + ex0 * k, by = b.y0 + ey0 * k, ex = t.x - bx, ey = t.y - by, l = Math.hypot(ex, ey) || 0.01, o = b.r + R - l;
              if (o > 0) { const nx = ex / l, ny = ey / l, v = (t.vx + b.dreh * (by - b.y)) * nx + (t.vy - b.dreh * (bx - b.x)) * ny; t.x += nx * o; t.y += ny * o; if (v < 0) { const z = b.kick - 1.7 * v; t.vx += z * nx; t.vy += z * ny; if (Math.abs(nx) < 0.5) t.vx += (t.x < b.x ? -1 : 1) * 1.2; t.w += (c.rng() - 0.5) * 5; if (v < -2 || b.kick > 1) c.emit(['clang', t.x, t.y]); } } }
            const n = wall(t.x, t.y), ux = Math.sin(t.a), uy = -Math.cos(t.a), stand = ux * n.nx + uy * n.ny, need = UP + 0.4 * Math.abs(ux * n.ny - uy * n.nx);
            if (n.d < need) {
              const v = t.vx * n.nx + t.vy * n.ny;
              if (v < 0 && stand > 0.25) { t.mode = 0; t.lock = 0; t.v = -n.ny * t.vx + n.nx * t.vy; t.x += n.nx * (UP - n.d); t.y += n.ny * (UP - n.d); t.a = lean(n); if (v < -4) c.emit(['drop', t.x, t.y]); }
              else {
                t.x += n.nx * (need - n.d); t.y += n.ny * (need - n.d);
                if (v < 0) { t.vx -= 1.25 * v * n.nx; t.vy -= 1.25 * v * n.ny; }
                if (n.ny < -0.72 && stand <= 0.25) { t.mode = 2; t.lie = lieTime(t); t.falls++; t.swing = 0; t.last = 0; t.v = -n.ny * t.vx + n.nx * t.vy; const q = wall(t.x, t.y); t.x += q.nx * (UP - q.d); t.y += q.ny * (UP - q.d); c.emit(['hit', t.x, t.y, id]); }
                else if (stand < 0.25 && v < 0) t.w = -t.w * 0.4 + (n.nx || 0.3) * 1.5;
              }
            }
          } else {
            const n = wall(t.x, t.y); t.v = (t.v + n.nx * G * dt) * Math.exp(-2.5 * dt); t.x += -n.ny * t.v * dt; t.y += n.nx * t.v * dt; const q = wall(t.x, t.y); t.x += q.nx * (UP - q.d); t.y += q.ny * (UP - q.d);
            if (q.ny > -0.3) { fly(t, q.nx - q.ny * t.v, q.ny + q.nx * t.v, 0); continue; } // über die Kante gerutscht
            t.kick *= Math.exp(-5 * dt);
            const flat = lean(q) + Math.PI + t.kick * (0.15 + t.swing * 0.5); t.a = turn(t.a + turn(flat - t.a) * Math.min(1, 14 * dt));
            t.swing = Math.max(0, t.swing - 0.18 * dt);
            if ((t.lie -= dt) <= 0) { t.out = true; m.kill(id); c.emit(['boom', t.x, t.y, 1.3, id]); }
          }
          const k = items.findIndex(i => Math.hypot(i.x - t.x, i.y - t.y) < 1);
          if (k >= 0 && t.mode < 2) { const it = items.splice(k, 1)[0]; if (it.k) t.shield = true; else t.fast = 4; c.emit(['pick', it.x, it.y]); }
        }
        const ids = living();
        for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (Math.hypot(cars[ids[i]].x - cars[ids[j]].x, cars[ids[i]].y - cars[ids[j]].y) < 1.3) crash(ids[i], ids[j]);
        if ((nextItem -= dt) <= 0) { nextItem = 7; const p = [[W / 2, 4 * K], [1.2, H / 2], [W - 1.2, H / 2], [W / 2, 1.2], [5 * KX, boden(bahn, 5 * KX) - 0.4], [W - 5 * KX, boden(bahn, W - 5 * KX) - 0.4], [3.5 * KX, 2.5 * K], [W - 3.5 * KX, 2.5 * K]][m.int(0, 7)]; if (items.length < 2 && wall(p[0], p[1]).d > 0.7 && !items.some(i => i.x === p[0] && i.y === p[1])) items.push({ x: p[0], y: p[1], k: c.rng() < 0.6 ? 0 : 1 }); }
        // Nach 75 s gewinnt, wer am seltensten auf dem Dach lag.
        if (m.time > 75) { const l = living(), low = Math.min(...l.map(id => cars[id].falls)), tie = l.every(id => cars[id].falls === low); for (const id of l) if (tie || cars[id].falls > low) m.kill(id); }
      },
      map: () => ({ nr }),
      snap: () => ({ w: f(uhr), p: living().map(id => { const t = cars[id]; return [id, f(t.x), f(t.y), f(t.a), t.face, t.mode, f(t.mode === 2 ? t.lie : 0), t.fast > 0 ? 1 : 0, t.shield ? 1 : t.auf && t.safe > 0 ? 2 : 0, f(t.swing), t.d === -1 ? 0 : 1]; }), i: items.map(i => [i.x, i.y, i.k]) }),
      get cars() { return cars; }, get wall() { return wall; }, get nr() { return nr; }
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
  const pfad = (g, l) => { l.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.closePath(); };
  const HUE = ['#ffb01f', '#28e7ff'];
  /* Hintergrund je Bahn; wird nur einmal gezeichnet und steht still. */
  function kulisse(k, nr, bahn) {
    const W = Crashbahn.W / K, H = Crashbahn.H / K, M = W / 2, B = W / 18; k.scale(K, K); // gezeichnet auf 10 Felder Höhe, M = Mitte
    let q; const z = (n, fn) => { for (let i = 0; i < n; i++) fn(Math.random() * W, Math.random() * H, i); }, kreis = (x, y, r, c) => { k.fillStyle = c; k.beginPath(); k.arc(x, y, r, 0, 7); k.fill(); };
    if (nr === 0 || nr === 5 || nr === 7) { // Halle mit Scheinwerfern und Publikum
      for (const [x, d, col] of [[4, 3.3, COLORS[1]], [W - 4, -3.3, COLORS[2]], [W / 2, 0, bahn.kante]]) { q = k.createLinearGradient(0, 0.35, 0, 7.5); q.addColorStop(0, col + '55'); q.addColorStop(1, col + '00'); k.fillStyle = q; k.beginPath(); poly(k, [[x - 0.2, 0.35], [x + 0.2, 0.35], [x + d + 2, 7.5], [x + d - 2, 7.5]]); k.fill(); }
      for (let r = 0; r < 5; r++) for (let x = -0.2; x < W; x += 0.45) { const y = 4 + r * 0.63 + Math.random() * 0.15, o = (r & 1) * 0.2; k.globalAlpha = 0.12 + r * 0.035; k.fillStyle = COLORS[Math.floor(Math.random() * 5)]; k.beginPath(); k.arc(x + o, y, 0.15, 0, 7); k.fill(); k.fillRect(x + o - 0.18, y + 0.18, 0.36, 0.36); } k.globalAlpha = 1; k.fillStyle = bahn.himmel[0]; k.fillRect(0, 7.15, W, H);
    }
    if (nr === 1) { Looks.halo(k, M, 6, 6, '#ffd23d', 0.5); kreis(M, 6, 2.1, '#ffdf7a'); for (const [y, h, c] of [[6.6, 1.6, '#8a2f2e'], [7.6, 1.2, '#4a1626']]) { k.fillStyle = c; k.beginPath(); k.moveTo(0, H); for (let x = 0; x <= W; x += 0.3) k.lineTo(x, y + Math.sin(x * 0.9 + y) * h * 0.5 + Math.sin(x * 2.1) * 0.15); k.lineTo(W, H); k.fill(); } }
    if (nr === 2) { for (let r = 9; r > 0.5; r -= 0.9) { k.strokeStyle = '#7ff5ff'; k.globalAlpha = 0.05 + (9 - r) * 0.018; k.lineWidth = 0.09; k.beginPath(); k.ellipse(M, 5, r * B, r * 0.54, 0, 0, 7); k.stroke(); } for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; k.beginPath(); k.moveTo(M + Math.cos(a) * 1.4, 5 + Math.sin(a) * 0.8); k.lineTo(M + Math.cos(a) * 9 * B, 5 + Math.sin(a) * 4.9); k.stroke(); } k.globalAlpha = 1; }
    if (nr === 3) { z(16, (x, y, i) => { k.fillStyle = i % 2 ? '#0c3a28' : '#125238'; const h = 2.5 + Math.random() * 3.5, X = i * 1.15 * B; k.beginPath(); poly(k, [[X - 0.9, 9], [X, 9 - h], [X + 0.9, 9]]); k.fill(); }); k.fillStyle = '#28a8c8'; k.globalAlpha = 0.45; k.fillRect(0, 8.2, W, 2); k.globalAlpha = 1; for (let i = 0; i < 26; i++) { k.fillStyle = '#c8fff0'; k.globalAlpha = 0.25; k.fillRect(Math.random() * W, 8.35 + Math.random() * 1.2, 0.8, 0.05); } k.globalAlpha = 1; }
    if (nr === 4) { z(130, (x, y) => { k.globalAlpha = 0.3 + Math.random() * 0.7; kreis(x, y * 0.8, 0.02 + Math.random() * 0.04, '#fff'); }); k.globalAlpha = 1; Looks.halo(k, M, 3, 3, '#4da8ff', 0.4); kreis(M, 3, 1.3, '#2a6ad0'); kreis(M - 0.4, 2.6, 0.5, '#4ac070'); kreis(M + 0.5, 3.4, 0.4, '#4ac070'); k.fillStyle = '#4a4a6a'; k.beginPath(); k.moveTo(0, H); for (let x = 0; x <= W; x += 0.3) k.lineTo(x, 8 + Math.sin(x * 0.8) * 0.4); k.lineTo(W, H); k.fill(); z(9, (x, y) => { k.fillStyle = '#34344e'; k.beginPath(); k.ellipse(x, 8.8 + y * 0.07, 0.6, 0.16, 0, 0, 7); k.fill(); }); }
    if (nr === 6) { for (const x of [4.4 * B, 13.6 * B]) { Looks.halo(k, x, 5, 4, '#d070ff', 0.35); for (let r = 3.6; r > 0.4; r -= 0.8) { k.strokeStyle = '#e8b0ff'; k.globalAlpha = 0.14; k.lineWidth = 0.1; k.beginPath(); k.arc(x, 5, r, 0, 7); k.stroke(); } } k.globalAlpha = 1; z(140, (x, y) => { k.globalAlpha = 0.35; const u = Math.random() * 2 - 1; kreis(M + u * (0.5 + Math.random() * 1.6), y, 0.045, '#ffd98a'); }); k.globalAlpha = 1; }
  }
  const client = {
    W, H, quer: true, ganz: true, delay: 60, control: 'seiten', button: 'rechts', edge: '#4d8dff', angle: 3, open: true, blend: ['w'],
    hint: S => BAHNEN[S.map.nr].name + ': ' + BAHNEN[S.map.nr].tip,
    draw(g, S) {
      const s = S.snap, bahn = BAHNEN[S.map.nr];
      Looks.still(g, 'crash' + S.map.nr, W, H, k => {
        k.fillStyle = '#07060f'; k.fillRect(0, 0, W, H); k.save(); k.beginPath(); pfad(k, bahn.linien[0]); k.clip();
        let q = k.createLinearGradient(0, 0, 0, H); q.addColorStop(0, bahn.himmel[0]); q.addColorStop(0.55, bahn.himmel[1]); q.addColorStop(1, bahn.himmel[2]); k.fillStyle = q; k.fillRect(0, 0, W, H);
        kulisse(k, S.map.nr, bahn); k.restore();
        for (const [i, l] of bahn.linien.entries()) { if (i) { k.fillStyle = '#0c0a1c'; k.beginPath(); pfad(k, l); k.fill(); } Looks.neon(k, bahn.kante, i ? 0.11 : 0.16, () => pfad(k, l), true); }
      });
      for (const p of bahn.turbo || []) for (let i = -1; i < 2; i++) { const an = 0.35 + 0.65 * Math.max(0, Math.sin(S.t / 110 - Math.abs(i) * 1.4)), y = p[1] - 0.16; g.globalAlpha = an; Looks.neon(g, '#ffb01f', 0.09, () => { for (const d of [-1, 1]) { g.moveTo(p[0] + i * 0.55 + d * 0.05, y - 0.14); g.lineTo(p[0] + i * 0.55 + d * 0.22, y); g.lineTo(p[0] + i * 0.55 + d * 0.05, y + 0.14); } }); g.globalAlpha = 1; }
      for (const b of balken(bahn, s.w || 0)) {
        const col = b.kick > 1 ? '#ffb01f' : b.dreh ? '#ffffff' : bahn.kante; Looks.halo(g, b.x, b.y, 1.4 + Math.hypot(b.x1 - b.x, b.y1 - b.y) * 0.6, col, 0.35); g.lineCap = 'round';
        for (const [w, q] of [[b.r * 2, col], [b.r * 2 - 0.16, '#191236']]) { g.strokeStyle = q; g.lineWidth = w; g.beginPath(); g.moveTo(b.x0, b.y0); g.lineTo(b.x1 + 0.001, b.y1); g.stroke(); }
        if (b.dreh || b.kick > 1) { g.fillStyle = col; g.beginPath(); g.arc(b.x, b.y, b.r * 0.45, 0, 7); g.fill(); }
      }
      for (const i of s.i) { Looks.halo(g, i[0], i[1], 1, HUE[i[2]], 0.75); Looks.icon(g, KINDS[i[2]], i[0], i[1], 0.8 + 0.06 * Math.sin(S.t / 180), HUE[i[2]]); }
      const look = S.cars = S.cars || {};
      for (const p of s.p) {
        const o = look[p[0]] = look[p[0]] || { h: [], roll: 0, x: p[1], y: p[2] }, col = S.color(p[0]), v = Math.hypot(p[1] - o.x, p[2] - o.y), ux = Math.sin(p[3]), uy = -Math.cos(p[3]);
        o.roll += v * 4; o.x = p[1]; o.y = p[2];
        // Leuchtspur der Räder auf der Bahn
        o.h.push(p[5] === 0 ? [p[1] - ux * 0.32, p[2] - uy * 0.32] : null); if (o.h.length > (p[7] ? 40 : 24)) o.h.shift();
        Looks.neon(g, col, p[7] ? 0.14 : 0.07, () => o.h.forEach((q, i) => { if (q) o.h[i - 1] && Math.hypot(q[0] - o.h[i - 1][0], q[1] - o.h[i - 1][1]) < 1.2 ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }));
        car(g, p[1], p[2], p[3], 1, col, p[4], p[10] || p[7] ? (p[7] ? 1.1 : 0.45) + 0.15 * Math.sin(S.t / 25) : 0, o.roll);
        if (p[8] === 1) Looks.neon(g, '#28e7ff', 0.06, () => g.arc(p[1], p[2], 1.15, 0, 7), true);
        if (p[8] === 2) { g.globalAlpha = 0.45 + 0.35 * Math.sin(S.t / 70); Looks.neon(g, '#ffffff', 0.05, () => g.arc(p[1], p[2], 1.1, 0, 7), true); g.globalAlpha = 1; } // gerade aufgestanden: kurz geschützt
        const mine = p[0] === S.you;
        if (p[5] === 2) {
          const y = p[2] - 1.75; Looks.halo(g, p[1], y, 1.1, col, 0.6); g.fillStyle = '#0a0916'; g.beginPath(); g.arc(p[1], y, 0.6, 0, 7); g.fill();
          g.lineWidth = 0.15; g.strokeStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.arc(p[1], y, 0.6, 0, 7); g.stroke(); g.strokeStyle = col; g.beginPath(); g.arc(p[1], y, 0.6, -Math.PI / 2, -Math.PI / 2 + 6.283 * Math.min(1, p[6] / LIE)); g.stroke();
          S.text(String(Math.ceil(p[6])), p[1], y, 0.65);
          if (mine) { S.text('Links! Rechts! Links!', W / 2, 3.4, 0.95, '#ffb01f'); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(W / 2 - 3, 4.1, 6, 0.28); g.fillStyle = '#c6ff3d'; g.fillRect(W / 2 - 3, 4.1, 6 * Math.min(1, p[9]), 0.28); }
          else S.tag(p[0], p[1], y - 0.95);
        } else { const side = Math.abs(ux) > 0.7; S.tag(p[0], p[1] + (side ? (p[1] < W / 2 ? 1.5 : -1.5) : 0), p[2] + (side ? 0 : p[2] < 2 ? 1.25 : -1.15)); }
      }
    },
    thumb(g) {
      Looks.neon(g, '#4d8dff', 5, () => { g.moveTo(-20, 10); g.lineTo(230, 10); g.arc(230, 60, 50, -1.57, 1.57); g.lineTo(-20, 110); }, true); Looks.neon(g, '#c6ff3d', 4, () => { g.moveTo(170, 18); g.lineTo(230, 18); g.arc(230, 60, 42, -1.57, 0.9); });
      car(g, 142, 28, Math.PI, 32, '#c6ff3d', 1, 0.6, 0); car(g, 70, 92, 0, 30, '#ffb01f', 1, 0.6, 0); Looks.halo(g, 112, 88, 30, '#ffb01f', 1); car(g, 162, 88, Math.PI + 0.25, 30, '#ff3d81', 1, 0, 0);
    }
  };
  (root.Games = root.Games || {}).crash = { name: 'Kopfüber-Crash', info: 'Acht Bahnen: über die Decke, alle aufs Dach!', max: 4, create, client };
})(globalThis);
