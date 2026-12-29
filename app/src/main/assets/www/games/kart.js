/* Turbo-Karts: Rennen mit Drift-Turbo und sechs Items. Vier Strecken, immer vier Karts. */
(function (root) {
  'use strict';
  const { f, turn, dir, clamp } = Kit;
  const LAPS = 3, FIELD = 4, VMAX = 11, R = 0.52, SPIN = 1, FALL = 1.1, WAIT = 15, LIMIT = 150, POINTS = [40, 25, 15, 5];
  const ITEMS = ['rakete', 'turbo', 'oel', 'schild', 'magnet', 'tempo'];
  // Gewicht je Item nach Platz: Wer hinten liegt, bekommt öfter die starken.
  const LUCK = [[0, 2, 4, 4, 0, 0], [4, 2, 2, 2, 1, 0], [3, 3, 1, 1, 2, 1], [2, 4, 0, 1, 3, 2]];

  // ---------- Strecken ----------
  /* len: Länge einer Runde, half: halbe Breite, grip/slide: Haftung normal und beim Driften, edge: 'bande' oder 'abgrund'; pads/boxes: Stellen als Anteil der Runde. */
  const TRACKS = [
    { name: 'Neon-Stadt', tip: 'Fahr über die grünen Turbo-Felder!', col: '#28e7ff', col2: '#ff3d81', ground: '#0d0b20', road: '#1f1b3d', len: 185, half: 3.1, grip: 7, slide: 2.3, edge: 'bande', pads: [[0.1, 1], [0.4, -1.2], [0.71, 1.2]], boxes: [0.2, 0.53, 0.85],
      pts: [[420, 1180], [380, 700], [620, 360], [1050, 330], [1330, 560], [1620, 700], [1960, 470], [2350, 420], [2620, 720], [2500, 1120], [2080, 1240], [1720, 1080], [1360, 1090], [1080, 1330], [720, 1440]] },
    { name: 'Eis-Gletscher', tip: 'Vorsicht, glatt! Früh lenken.', col: '#9ff4ff', col2: '#5f8dff', ground: '#16325a', road: '#7fb4da', len: 185, half: 3.4, grip: 2.5, slide: 1.4, edge: 'bande', pads: [[0.16, 0], [0.62, 0]], boxes: [0.08, 0.42, 0.78],
      pts: [[400, 960], [480, 480], [900, 300], [1250, 560], [1560, 860], [1880, 560], [2280, 330], [2640, 640], [2560, 1130], [2100, 1370], [1620, 1300], [1200, 1130], [840, 1370]] },
    { name: 'Vulkan-Ring', tip: 'Ohne Bande: Fall nicht in die Lava!', col: '#ffb01f', col2: '#ff5a3d', ground: '#5a1408', road: '#2c1e2a', len: 190, half: 3.2, grip: 7, slide: 2.4, edge: 'abgrund', pads: [[0.3, 0], [0.8, 0]], boxes: [0.12, 0.45, 0.7],
      pts: [[380, 860], [640, 400], [1140, 340], [1420, 700], [1760, 900], [2020, 560], [2380, 340], [2700, 680], [2560, 1200], [2060, 1380], [1560, 1330], [1080, 1190], [680, 1340]] },
    { name: 'Weltraum-Schleife', tip: 'Keine Bande: Bleib auf der Bahn!', col: '#a56bff', col2: '#ff3d81', ground: '#05040f', road: '#2a2154', len: 200, half: 3.1, grip: 5.5, slide: 2, edge: 'abgrund', pads: [[0.22, 1], [0.5, 0], [0.88, -1]], boxes: [0.07, 0.36, 0.64],
      pts: [[380, 880], [580, 420], [1080, 300], [1620, 420], [2120, 300], [2640, 440], [2720, 900], [2380, 1240], [1980, 980], [1600, 830], [1320, 1120], [1040, 1420], [600, 1330]] }
  ];
  function shape(t) {
    const raw = [], n = t.pts.length;
    for (let i = 0; i < n; i++) { const [a, b, d, e] = [-1, 0, 1, 2].map(k => t.pts[(i + k + n) % n]); for (let s = 0; s < 60; s++) { const u = s / 60, q = k => 0.5 * (2 * b[k] + (d[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * u * u + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * u * u * u); raw.push([q(0), q(1)]); } }
    const m = raw.length, cum = [0]; for (let i = 0; i < m; i++) cum.push(cum[i] + Math.hypot(raw[(i + 1) % m][0] - raw[i][0], raw[(i + 1) % m][1] - raw[i][1]));
    const k = t.len / cum[m], N = Math.round(t.len / 0.5), P = []; // gleichmäßig alle halbe Einheit ein Punkt
    for (let i = 0, j = 0; i < N; i++) { const s = i / N * cum[m]; while (cum[j + 1] < s) j++; const u = (s - cum[j]) / (cum[j + 1] - cum[j]), a = raw[j], b = raw[(j + 1) % m]; P.push([(a[0] + (b[0] - a[0]) * u) * k, (a[1] + (b[1] - a[1]) * u) * k]); }
    for (let r = 0; r < 14; r++) { const o = P.map(p => p.slice()); for (let i = 0; i < N; i++) for (const c of [0, 1]) P[i][c] = (o[(i + N - 1) % N][c] + 2 * o[i][c] + o[(i + 1) % N][c]) / 4; } // Knicke glätten
    const A = P.map((p, i) => { const a = P[(i + N - 1) % N], b = P[(i + 1) % N]; return Math.atan2(b[1] - a[1], b[0] - a[0]); });
    const bend = A.map((_, i) => turn(A[(i + 6) % N] - A[(i + N - 6) % N]) / 6); // Krümmung: 1 / Kurvenradius
    const at = (i, off = 0) => { const q = ((i % N) + N) % N, j = Math.floor(q), u = q - j, l = (j + 1) % N, a = A[j] + turn(A[l] - A[j]) * u; return [P[j][0] + (P[l][0] - P[j][0]) * u - Math.sin(a) * off, P[j][1] + (P[l][1] - P[j][1]) * u + Math.cos(a) * off, a]; };
    const xs = P.map(p => p[0]), ys = P.map(p => p[1]), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    return Object.assign(t, { N, P, A, bend, at, box, pad: t.pads.map(([s, o]) => [Math.round(s * N), o]), crate: t.boxes.flatMap(s => [-2, -1, 0, 1, 2].map(o => [Math.round(s * N), o * (t.half - 0.7) / 2])) });
  }
  TRACKS.forEach(shape);
  /* Nächster Streckenpunkt in der Umgebung von i: [Schritte seit i, seitlicher Abstand, Rest in Fahrtrichtung]. */
  function locate(T, i, x, y) {
    let best = 1e9, step = 0; const N = T.N; for (let k = -9; k <= 9; k++) { const p = T.P[((i + k) % N + N) % N], d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y); if (d < best) { best = d; step = k; } }
    const j = ((i + step) % N + N) % N, p = T.P[j], a = T.A[j], dx = x - p[0], dy = y - p[1]; return [step, -Math.sin(a) * dx + Math.cos(a) * dy, clamp(Math.cos(a) * dx + Math.sin(a) * dy, -0.5, 0.5), a];
  }

  // ---------- Regeln ----------
  const create = c => Match(c, m => {
    const lenkt = {}; let T, karts, order, crates, oils, shots, uid = 1, first, npc, result, fin;
    const n = m.ids.length, all = () => Object.keys(karts).map(Number).filter(id => id > 100 || m.alive.has(id));
    const lvl = id => id > 100 ? 1 : id in m.bots ? m.bots[id] : -1, far = t => t.p + t.rest * 2;
    const rank = () => { order = all().sort((a, b) => (karts[a].place || 9) - (karts[b].place || 9) || far(karts[b]) - far(karts[a])); };
    const ahead = id => { const i = order.indexOf(id); return i > 0 && !karts[order[i - 1]].place ? order[i - 1] : 0; };
    function guard(t) { if (t.shield > 0) { t.shield = 0; t.safe = 0.6; c.emit(['clang', f(t.x), f(t.y)]); return true; } return t.safe > 0 || t.fall > 0; }
    function spin(id) {
      const t = karts[id]; if (guard(t)) return; t.spin = SPIN; t.boost = t.charge = t.magnet = 0;
      c.emit(['dreher', f(t.x), f(t.y)]); if (id < 100) c.emit(['hit', f(t.x), f(t.y), id]);
    }
    function use(id, t) {
      const k = ITEMS[t.item], g = ahead(id); if (t.item < 0 || t.spin > 0 || t.fall > 0 || t.place) return; t.item = -1; t.keep = 0;
      if (k === 'rakete') { shots.push({ i: uid++, own: id, to: g, p: far(t) + 2, off: t.off, age: 0 }); c.emit(['shot', f(t.x), f(t.y)]); }
      if (k === 'turbo') t.boost = 1.5;
      if (k === 'oel') { const q = T.at(t.p - 3, t.off); oils.push({ x: q[0], y: q[1], own: id, left: 30, age: 0 }); if (oils.length > 9) oils.shift(); c.emit(['drop', f(q[0]), f(q[1])]); }
      if (k === 'schild') t.shield = 9;
      if (k === 'magnet') t.magnet = 2.6;
      if (k === 'tempo') { c.emit(['blitz', f(t.x), f(t.y)]); for (const o of order) { if (o === id) break; if (!karts[o].place && !guard(karts[o])) karts[o].slow = 2.6; } }
    }
    function draw(place) { const w = LUCK[Math.min(3, place)]; let r = c.rng() * w.reduce((a, b) => a + b, 0); return w.findIndex(q => (r -= q) < 0); }

    // ---------- Computerfahrer ----------
    function think(id, t, level) {
      const v = Math.hypot(t.vx, t.vy), look = Math.round(5 + v * 0.55), bend = T.bend[((t.p + look) % T.N + T.N) % T.N], wide = T.half - 1.2;
      if (c.rng() < 0.03) t.lane = (c.rng() - 0.5) * [3.4, 2.4, 1.6][level];
      let off = clamp(t.lane + bend * [4, 9, 13][level], -wide, wide);
      const near = (list, reach) => list.filter(q => { const d = q[0] - (t.p % T.N + T.N) % T.N; return (d + T.N) % T.N < reach; });
      if (level && t.item < 0) { const b = near(T.crate.filter((_, i) => crates[i] <= 0), 24).sort((a, b) => Math.abs(a[1] - t.off) - Math.abs(b[1] - t.off))[0]; if (b) off = b[1]; }
      if (level) { const p = near(T.pad, 22)[0]; if (p) off = p[1]; }
      if (level) for (const o of oils) { const d = locate(T, (t.p + look) % T.N, o.x, o.y); if (Math.hypot(o.x - t.x, o.y - t.y) < 9 && Math.abs(d[1] - off) < 1.3) off = clamp(d[1] + (d[1] > 0 ? -1.7 : 1.7), -wide, wide); }
      const q = T.at(t.p + look, off); t.want = Math.atan2(q[1] - t.y, q[0] - t.x) + (c.rng() - 0.5) * [0.3, 0.12, 0.05][level];
      const now = Math.abs(T.bend[((t.p + 6) % T.N + T.N) % T.N]); t.drift = level > 0 && T.grip > 3 && (t.drift ? now > 0.05 && t.charge < 1 : now > [1, 0.1, 0.085][level]);
      if (t.item >= 0 && (t.keep += t.pause) > t.sure) {
        const k = ITEMS[t.item], g = ahead(id), gap = g ? far(karts[g]) - far(t) : 99, i = order.indexOf(id), b = order[i + 1], back = b ? far(t) - far(karts[b]) : 99;
        if (!level || k === 'rakete' && (g && gap < 60) || k === 'turbo' && now < 0.05 || k === 'oel' && back < 20 || k === 'schild' && (back < 40 || shots.some(s => s.to === id)) || k === 'magnet' && g && gap < 50 || k === 'tempo' && i > 0 || t.keep > 9) use(id, t);
      }
    }

    // ---------- Fahren ----------
    function drive(id, t, dt) {
      for (const k of ['boost', 'slow', 'shield', 'magnet', 'safe']) t[k] = Math.max(0, t[k] - dt);
      const level = lvl(id), auto = level >= 0 || t.place;
      if (t.fall > 0) {
        t.x += t.vx * dt * 0.5; t.y += t.vy * dt * 0.5; if ((t.fall -= dt) > 0) return;
        t.fall = 0; t.p -= 4; const q = T.at(t.p, 0); Object.assign(t, { x: q[0], y: q[1], a: q[2], vx: Math.cos(q[2]) * 4, vy: Math.sin(q[2]) * 4, off: 0, rest: 0, safe: 1.6, charge: 0 });
      }
      if (auto && (t.wait -= dt) <= 0) { t.wait = t.pause = [0.2, 0.1, 0.06][Math.max(0, level)] || 0.1; think(id, t, level < 0 ? 1 : level); }
      if (t.spin > 0) { t.spin -= dt; t.vx *= Math.exp(-2.6 * dt); t.vy *= Math.exp(-2.6 * dt); if (t.spin <= 0) { t.spin = 0; t.safe = 1.5; } }
      else {
        let d = t.want === null ? 0 : turn(t.want - t.a); const rate = (t.drift ? 4.4 : 3.5) * dt;
        if (t.lenk !== null && !auto) { // Lenkhilfe: Ohne Lenken folgt das Kart sanft der Straße
          const hilf = turn(T.A[((t.p + 5) % T.N + T.N) % T.N] - t.a); d = t.lenk * 0.45; t.a = turn(t.a + clamp(t.lenk * rate * 0.85 + clamp(hilf, -1, 1) * (1 - Math.abs(t.lenk)) * 1.6 * dt, -rate, rate));
        } else t.a = turn(t.a + clamp(d, -rate, rate));
        const cs = Math.cos(t.a), sn = Math.sin(t.a); let go = t.vx * cs + t.vy * sn, side = -t.vx * sn + t.vy * cs;
        // Aufholhilfe: hinten etwas schneller, vorne etwas langsamer
        const gap = far(karts[order[0]]) - far(t), g = t.magnet > 0 && ahead(id), near = g && far(karts[g]) - far(t) < 90;
        let top = VMAX * (1 + clamp(gap / 1500, 0, 0.07)) * (level >= 0 ? [0.88, 0.945, 0.985][level] : 1); if (gap < 1) top *= 0.985;
        if (t.boost > 0) top *= 1.42; else if (near) { top *= 1.32; karts[g].drag = 0.1; } if (t.drag > 0) { t.drag -= dt; top *= 0.86; } if (t.slow > 0) top *= 0.55; if (t.place) top *= 0.8;
        top *= 1 - 0.22 * Math.min(1, Math.abs(d)); go += (top - go) * (1 - Math.exp(-dt * (t.boost > 0 || t.slow > 0 ? 5 : go > top ? 1.2 : 1.7))); side *= Math.exp(-dt * (t.drift ? T.slide : T.grip));
        t.vx = cs * go - sn * side; t.vy = sn * go + cs * side;
        if (t.drift) { if (Math.abs(side) > (T.grip < 3 ? 2.2 : 1.1) && go > 4) t.charge = Math.min(1, t.charge + dt / 0.95); } else if (t.charge > 0) { if (t.charge > 0.4) t.boost = Math.max(t.boost, 0.25 + t.charge * 0.75); t.charge = 0; }
      }
      t.x += t.vx * dt; t.y += t.vy * dt;
      const q = locate(T, ((t.p % T.N) + T.N) % T.N, t.x, t.y); t.p += q[0]; t.off = q[1]; t.rest = q[2];
      if (T.edge === 'abgrund') { if (Math.abs(t.off) > T.half + 0.35) { t.fall = FALL; t.boost = t.charge = t.magnet = t.spin = 0; c.emit(['sturz', f(t.x), f(t.y)]); if (id < 100) c.emit(['hit', f(t.x), f(t.y), id]); return; } }
      else { const lim = T.half - 0.5, over = Math.abs(t.off) - lim; if (over > 0) { const s = Math.sign(t.off), nx = -Math.sin(q[3]) * s, ny = Math.cos(q[3]) * s, v = t.vx * nx + t.vy * ny; t.x -= nx * over; t.y -= ny * over; t.off = s * lim; if (v > 0) { t.vx = (t.vx - nx * v * 1.35) * (1 - Math.min(0.3, v * 0.05)); t.vy = (t.vy - ny * v * 1.35) * (1 - Math.min(0.3, v * 0.05)); if (v > 3.5) c.emit(['clang', f(t.x), f(t.y)]); } } }
      if (t.place) return;
      for (const [i, o] of T.pad) { const p = T.at(i, o); if (Math.hypot(p[0] - t.x, p[1] - t.y) < 1.15 && t.boost < 0.6) t.boost = 0.8; }
      T.crate.forEach((b, i) => { if (crates[i] > 0) return; const p = T.at(b[0], b[1]); if (Math.hypot(p[0] - t.x, p[1] - t.y) < 0.95) { crates[i] = 4; if (t.item < 0) { t.item = draw(order.indexOf(id) + (order.length < 4 && order.indexOf(id) === order.length - 1 ? 1 : 0)); t.keep = 0; t.sure = 0.6 + c.rng() * 2; } } });
      for (const o of oils) if (o.left > 0 && !(o.own === id && o.age < 1.2) && t.spin <= 0 && Math.hypot(o.x - t.x, o.y - t.y) < 0.95) { if (t.safe <= 0) o.left = 0; spin(id); }
      if (t.p + t.rest * 2 >= LAPS * T.N) { t.place = ++fin; t.time = m.time; t.item = -1; if (id < 100) m.scores[id] += POINTS[t.place - 1]; if (first === null) first = m.time; c.emit(['ziel', f(t.x), f(t.y)]); m.changed(); }
    }
    function rockets(dt) {
      for (const s of shots) {
        s.age += dt; const g = karts[s.to], near = g && !g.place && far(g) - s.p; s.p += 19 * dt * 2; if (near !== undefined && near !== false && near < 30) s.off += clamp(g.off - s.off, -9 * dt, 9 * dt); else s.off *= Math.exp(-dt);
        const q = T.at(s.p, s.off); [s.x, s.y, s.a] = q;
        for (const id of all()) { const t = karts[id]; if (id === s.own || t.place || t.fall > 0 || Math.hypot(t.x - s.x, t.y - s.y) > 1) continue; s.age = 99; c.emit(['boom', f(s.x), f(s.y), 1.1, 0]); spin(id); break; }
        if (s.age < 99 && s.age > (s.to ? 6 : 2.5)) { s.age = 99; c.emit(['boom', f(s.x), f(s.y), 0.6, 0]); }
      }
      shots = shots.filter(s => s.age < 99);
    }
    function finish() {
      rank(); result = order.slice(); for (const id of result) if (!karts[id].place) { karts[id].place = ++fin; if (id < 100) m.scores[id] += POINTS[Math.min(3, karts[id].place - 1)]; }
      m.winner = result[0] < 100 ? result[0] : null; m.phase = 'end'; m.clock = 5; m.dirty = true; m.changed();
    }

    return {
      first: 7, rounds: TRACKS.length, every: 0.05, hold: true,
      setup() {
        T = TRACKS[(m.round - 1) % TRACKS.length]; karts = {}; oils = []; shots = []; first = null; fin = 0; result = null; crates = T.crate.map(() => 0);
        npc = Array.from({ length: Math.max(0, FIELD - n) }, (_, i) => 101 + i);
        const start = [...m.ids.map((_, i) => m.ids[(i + m.round - 1) % n]), ...npc];
        start.forEach((id, i) => { const p = -4 - i * 3, off = i % 2 ? 1.3 : -1.3, q = T.at(p, off); karts[id] = { x: q[0], y: q[1], a: q[2], vx: 0, vy: 0, p, off, rest: 0, want: null, lenk: lenkt[id] || 0, drift: false, charge: 0, boost: 0, slow: 0, shield: 0, magnet: 0, safe: 0, spin: 0, fall: 0, drag: 0, item: -1, keep: 0, sure: 1, place: 0, lane: (c.rng() - 0.5) * 2, wait: 0, pause: 0.1 }; });
        order = start.slice();
      },
      /* d: Fahrtrichtung (Sicht von oben), l: links/rechts von -8 bis 8 (Sicht hinter dem Kart) */
      input(id, a) { const t = karts[id]; if ('d' in a) { t.want = dir(a.d); t.lenk = t.want !== null ? null : t.lenk === null ? null : 0; } if ('l' in a) t.lenk = lenkt[id] = clamp((+a.l || 0) / 8, -1, 1); if ('j' in a) t.drift = !!a.j; if (a.b && m.phase === 'play') use(id, t); },
      sim(dt) {
        rank(); crates = crates.map(q => Math.max(0, q - dt)); for (const o of oils) { o.left -= dt; o.age += dt; } oils = oils.filter(o => o.left > 0);
        for (const id of m.ids) if (karts[id].lenk && c.offlineFor(id) > 0) karts[id].lenk = lenkt[id] = 0;
        const ids = all(); for (const id of ids) drive(id, karts[id], dt);
        for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
          const a = karts[ids[i]], b = karts[ids[j]], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, o = 2 * R - d; if (o <= 0 || a.fall > 0 || b.fall > 0) continue;
          const nx = dx / d, ny = dy / d, v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny; a.x -= nx * o / 2; a.y -= ny * o / 2; b.x += nx * o / 2; b.y += ny * o / 2; if (v > 0) { a.vx -= nx * v * 0.7; a.vy -= ny * v * 0.7; b.vx += nx * v * 0.7; b.vy += ny * v * 0.7; if (v > 2.5) c.emit(['clang', f(a.x), f(a.y)]); }
        }
        rockets(dt);
        // Schluss, wenn alle Menschen im Ziel sind, sonst kurz nach dem Ersten
        const real = m.ids.filter(id => m.alive.has(id) && !(id in m.bots)), open = (real.length ? real : m.ids.filter(id => m.alive.has(id))).some(id => !karts[id].place);
        if (!open || first !== null && m.time > first + WAIT || m.time > LIMIT) finish();
      },
      map: () => ({ track: TRACKS.indexOf(T), laps: LAPS, result, shout: result && result[0] > 100 ? 'Finish!' : undefined }),
      snap() {
        rank(); return {
          p: all().map(id => { const t = karts[id]; return [id, f(t.x), f(t.y), f(t.a), t.item, (t.drift && t.charge > 0 ? 1 : 0) + (t.boost > 0 ? 2 : 0) + (t.shield > 0 ? 4 : 0) + (t.spin > 0 ? 8 : 0) + (t.slow > 0 ? 16 : 0) + (t.magnet > 0 ? 32 : 0) + (t.fall > 0 ? 64 : 0) + (t.place ? 128 : 0) + (t.safe > 0 ? 256 : 0), f(t.charge), t.p, order.indexOf(id) + 1]; }),
          b: shots.map(s => [s.i, f(s.x || 0), f(s.y || 0), f(s.a || 0), s.to]).filter(s => s[1] || s[2]), o: oils.map(o => [f(o.x), f(o.y)]), k: crates.map(q => q > 0 ? 0 : 1).join(''), z: first === null ? -1 : Math.max(0, Math.ceil(first + WAIT - m.time)), u: f(m.time)
        };
      },
      get karts() { return karts; }, get track() { return T; }, get order() { return order; }, get shots() { return shots; }, get oils() { return oils; }, get result() { return result; }
    };
  });

  // ---------- Bild ----------
  const H = 12, LIME = '#c6ff3d', CYAN = '#28e7ff', PINK = '#ff3d81', ORANGE = '#ffb01f', NPC = { 101: ['Rudi', '#d9d3ff'], 102: ['Rosi', '#d09a6a'], 103: ['Rolf', '#8f9bb8'] };
  /* Zierde neben der Strecke, auf jedem Handy gleich: [x, y, Radius, ...] */
  function scenery(T) {
    let seed = 7 + TRACKS.indexOf(T); const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, out = [], [x0, y0, x1, y1] = T.box, k = TRACKS.indexOf(T);
    const free = (x, y, r) => T.P.every((p, i) => i % 2 || Math.hypot(p[0] - x, p[1] - y) > T.half + r);
    for (let t = 0; t < 2600 && out.length < [95, 110, 130, 0][k]; t++) {
      const x = x0 - 16 + rnd() * (x1 - x0 + 32), y = y0 - 10 + rnd() * (y1 - y0 + 20), r = k === 0 ? 1.1 + rnd() * 1.4 : k === 1 ? 0.35 + rnd() * 0.75 : 0.5 + rnd() * 1.1;
      if (!free(x, y, r * (k ? 1 : 1.35) + 0.7) || out.some(q => Math.hypot(q[0] - x, q[1] - y) < (q[2] + r) * (k ? 1 : 1.45))) continue;
      out.push([x, y, r, rnd(), Array.from({ length: 12 }, rnd)]);
    }
    const glow = []; for (let i = 0; i < [0, 0, 90, 26][k]; i++) glow.push([x0 - 14 + rnd() * (x1 - x0 + 28), y0 - 9 + rnd() * (y1 - y0 + 18), 2 + rnd() * (k === 2 ? 4 : 9), rnd()]);
    const stars = []; if (k === 3) for (let i = 0; i < 500; i++) stars.push([rnd() * 60, rnd() * 30, 0.02 + rnd() * 0.06, rnd()]);
    return { out, glow, stars, k };
  }
  function deco(g, D, seen, T, cam, W, time) {
    if (D.k === 0) { g.strokeStyle = '#1b1740'; g.lineWidth = 0.04; g.beginPath(); for (let x = Math.floor((cam.x - W / 2) / 1.5) * 1.5; x < cam.x + W / 2 + 1; x += 1.5) { g.moveTo(x, cam.y - H); g.lineTo(x, cam.y + H); } for (let y = Math.floor((cam.y - H / 2) / 1.5) * 1.5; y < cam.y + H / 2 + 1; y += 1.5) { g.moveTo(cam.x - W, y); g.lineTo(cam.x + W, y); } g.stroke(); }
    for (const s of D.stars) { const x = ((s[0] - cam.x * 0.35) % 60 + 60) % 60 + cam.x - 30, y = ((s[1] - cam.y * 0.35) % 30 + 30) % 30 + cam.y - 15; if (!seen(x, y, 0.1)) continue; g.globalAlpha = 0.25 + s[3] * 0.7; g.fillStyle = '#fff'; g.fillRect(x, y, s[2], s[2]); } g.globalAlpha = 1;
    for (const q of D.glow) if (seen(q[0], q[1], q[2])) Looks.halo(g, q[0], q[1], q[2], D.k === 2 ? (q[3] < 0.5 ? '#ff5a1f' : '#ffb01f') : (q[3] < 0.5 ? '#5a2bff' : '#ff3d81'), (D.k === 2 ? 0.4 : 0.2) * (1 + 0.25 * Math.sin(time / 600 + q[3] * 9)));
    for (const [x, y, r, v, w] of D.out) {
      if (!seen(x, y, r * 1.5)) continue; const poly = (n, fn) => { g.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * 6.283, z = fn(i); g.lineTo(x + Math.cos(a) * z, y + Math.sin(a) * z); } g.closePath(); };
      if (D.k === 0) { // Hochhaus von oben
        const b = r * (0.8 + w[0] * 0.35), h = r * (0.8 + w[1] * 0.35), col = [CYAN, PINK, '#a56bff', ORANGE][Math.floor(v * 4)]; g.fillStyle = 'rgba(7,6,15,.6)'; g.fillRect(x - b + 0.2, y - h + 0.26, b * 2, h * 2); g.fillStyle = '#231d4b'; g.fillRect(x - b, y - h, b * 2, h * 2); Looks.neon(g, col, 0.05, () => g.rect(x - b, y - h, b * 2, h * 2));
        g.globalAlpha = 0.75; for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#ffe08a' : col; g.fillRect(x - b + 0.25 + Math.floor(w[i] * (b * 2 - 0.5) / 0.36) * 0.36, y - h + 0.25 + Math.floor(w[(i + 5) % 12] * (h * 2 - 0.5) / 0.36) * 0.36, 0.16, 0.16); } g.globalAlpha = 1;
      } else if (D.k === 1) { g.fillStyle = 'rgba(11,31,61,.55)'; g.beginPath(); g.arc(x + 0.13, y + 0.17, r, 0, 7); g.fill(); for (const [q, cl] of [[1, '#1d6b6b'], [0.68, '#4fb3a8'], [0.36, '#e8fbff']]) { g.fillStyle = cl; poly(16, i => r * q * (i % 2 ? 0.72 : 1)); g.fill(); } }
      else { g.fillStyle = '#2b1016'; poly(9, i => r * (0.75 + w[i] * 0.3)); g.fill(); g.strokeStyle = '#ff7a2f'; g.lineWidth = 0.07; g.stroke(); }
    }
    if (D.k === 3) { const x = (T.box[0] + T.box[2]) / 2 + 4, y = T.box[1] + (T.box[3] - T.box[1]) * 0.36; if (seen(x, y, 7)) { g.fillStyle = '#5b3fc0'; g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(x - 0.6, y - 0.6, 1.6, 0, 7); g.fill(); g.save(); g.translate(x, y); g.rotate(-0.35); g.strokeStyle = ORANGE; g.lineWidth = 0.3; g.beginPath(); g.ellipse(0, 0, 4.2, 0.9, 0, 0, 7); g.stroke(); g.restore(); } }
  }
  /* Nur das sichtbare Stück der Straße, dafür in voller Schärfe. runs = [Anfang, Ende] der sichtbaren Abschnitte. */
  function road(g, T, runs) {
    const line = (off, a, b) => { for (let i = a; i <= b; i++) { const j = ((i % T.N) + T.N) % T.N, p = T.P[j], w = T.A[j], x = p[0] - Math.sin(w) * off, y = p[1] + Math.cos(w) * off; if (i === a) g.moveTo(x, y); else g.lineTo(x, y); } };
    const seg = T.len / T.N, pen = (w, col, dash) => { g.strokeStyle = col; g.lineWidth = w; for (const [a, b] of runs) { g.setLineDash(dash || []); g.lineDashOffset = a * seg % (dash ? dash[0] + dash[1] : 1); g.beginPath(); line(0, a, b); g.stroke(); } g.setLineDash([]); };
    g.save(); g.lineJoin = 'round'; g.lineCap = 'butt';
    if (T.edge === 'bande') { pen(T.half * 2 + 0.6, '#f4f4ff'); pen(T.half * 2 + 0.6, T.col2, [0.7, 0.7]); } else pen(T.half * 2 + 0.5, T.grip > 6 ? '#7a2a14' : '#5a48b0');
    pen(T.half * 2, T.road); g.globalAlpha = 0.35; pen(0.08, T.grip < 3 ? '#fff' : T.col, [0.9, 1.1]); g.globalAlpha = 1;
    if (T.grip < 3) { g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 0.06; g.beginPath(); for (const [a, b] of runs) for (let i = a; i < b; i++) if (((i % T.N) + T.N) % T.N % 5 === 0) { const j = ((i % T.N) + T.N) % T.N, q = T.at(j, Math.sin(j * 7.3) * (T.half - 0.8)); g.moveTo(q[0] - 0.45, q[1] + 0.13); g.lineTo(q[0] + 0.45, q[1] - 0.13); } g.stroke(); }
    g.restore();
    for (const s of [-T.half, T.half]) for (const [a, b] of runs) Looks.neon(g, T.col, 0.07, () => line(s, a, b));
  }
  function goal(g, T) { const q = T.at(0); g.save(); g.translate(q[0], q[1]); g.rotate(q[2]); const n = 12, h = T.half * 2 / n; for (let a = 0; a < 3; a++) for (let b = 0; b < n; b++) { g.fillStyle = (a + b) % 2 ? '#fff' : '#0a0916'; g.fillRect(a * 0.36 - 0.54, b * h - T.half, 0.36, h); } g.restore(); }
  function pad(g, q, t) { g.save(); g.translate(q[0], q[1]); g.rotate(q[2]); Looks.halo(g, 0, 0, 1.9, LIME, 0.45); g.fillStyle = '#10250a'; g.beginPath(); g.roundRect(-0.95, -0.7, 1.9, 1.4, 0.18); g.fill(); Looks.neon(g, LIME, 0.06, () => g.roundRect(-0.95, -0.7, 1.9, 1.4, 0.18)); for (let i = 0; i < 3; i++) { const x = -0.5 + i * 0.52; g.globalAlpha = 0.35 + 0.65 * Math.max(0, Math.sin(t / 110 - i * 1.1)); g.fillStyle = LIME; g.beginPath(); g.moveTo(x - 0.26, -0.45); g.lineTo(x + 0.2, 0); g.lineTo(x - 0.26, 0.45); g.lineTo(x - 0.05, 0); g.fill(); } g.restore(); }
  function crate(g, S, x, y, a, t) { Looks.halo(g, x, y, 0.95, ORANGE, 0.55); g.save(); g.translate(x, y); g.rotate(a + Math.sin(t / 400 + x) * 0.2); g.fillStyle = '#3b2408'; g.beginPath(); g.roundRect(-0.38, -0.38, 0.76, 0.76, 0.13); g.fill(); g.strokeStyle = ORANGE; g.lineWidth = 0.07; g.stroke(); g.restore(); Looks.icon(g, 'frage', x, y, 0.5, '#fff'); }
  function slick(g, x, y) { g.save(); g.translate(x, y); g.fillStyle = '#07060f'; const p = () => { for (let i = 0; i <= 30; i++) { const a = i / 30 * 6.283, r = 0.72 + 0.12 * Math.sin(a * 5) + 0.08 * Math.cos(a * 3); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r * 0.85); } }; g.beginPath(); p(); g.fill(); Looks.neon(g, '#a56bff', 0.05, p); g.strokeStyle = CYAN; g.lineWidth = 0.07; g.beginPath(); g.arc(-0.1, -0.05, 0.36, 3.4, 4.8); g.stroke(); g.restore(); }
  /* Kart von oben, s = 1: rund 1,3 Einheiten lang. */
  function kart(g, x, y, a, col, o = {}) {
    const s = (o.s || 1) * 0.0128; g.save(); g.translate(x, y); Looks.halo(g, 0, 0, 1.3 * (o.s || 1), col, 0.45); g.rotate(a); g.scale(s, s);
    g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.roundRect(-40, -24, 88, 60, 16); g.fill();
    if (o.turbo) { const w = 0.8 + 0.4 * Math.random(); for (const q of [-12, 12]) for (const [l, cl] of [[120, '#ff5a1f'], [80, ORANGE], [42, '#fff']]) { g.fillStyle = cl; g.beginPath(); g.moveTo(-40, q - 9); g.quadraticCurveTo(-60, q - 13, -40 - l * w, q); g.quadraticCurveTo(-60, q + 13, -40, q + 9); g.fill(); } }
    g.fillStyle = '#0a0916'; g.strokeStyle = '#8b84bd'; g.lineWidth = 3; for (const q of [-35, 21]) { g.beginPath(); g.roundRect(-38, q, 26, 14, 4); g.fill(); g.stroke(); }
    for (const q of [-30, 30]) { g.save(); g.translate(28, q); g.rotate(o.steer || 0); g.beginPath(); g.roundRect(-11, -6, 22, 12, 4); g.fill(); g.stroke(); g.restore(); }
    g.fillStyle = '#14112b'; g.fillRect(20, -28, 14, 56); g.fillStyle = col; g.beginPath(); g.moveTo(-40, -20); g.lineTo(8, -21); g.lineTo(46, -11); g.quadraticCurveTo(56, 0, 46, 11); g.lineTo(8, 21); g.lineTo(-40, 20); g.closePath(); g.fill();
    g.fillStyle = '#07060f'; g.beginPath(); g.roundRect(-26, -14, 36, 28, 9); g.fill(); g.fillStyle = '#fff'; g.fillRect(14, -3.5, 36, 7); g.fillStyle = col; g.fillRect(-48, -25, 9, 50); g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(-48, -25, 9, 50);
    g.fillStyle = '#f4f4ff'; g.beginPath(); g.arc(-8, 0, 15, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(-8, 0, 15, 2, 4.28); g.fill(); g.fillStyle = '#0a0916'; g.beginPath(); g.roundRect(-3, -10, 8, 20, 4); g.fill(); g.restore();
  }
  function rocket(g, x, y, a, s = 1) { g.save(); g.translate(x, y); Looks.halo(g, 0, 0, 1.2 * s, ORANGE, 0.8); g.rotate(a); g.scale(s * 0.015, s * 0.015); for (const [w, cl] of [[60, '#ff5a1f'], [38, ORANGE], [18, '#fff']]) { g.fillStyle = cl; g.beginPath(); g.moveTo(-22, -9); g.lineTo(-22 - w, 0); g.lineTo(-22, 9); g.fill(); } g.fillStyle = PINK; for (const q of [-1, 1]) { g.beginPath(); g.moveTo(-22, q * 7); g.lineTo(-28, q * 21); g.lineTo(-4, q * 8); g.fill(); } g.fillStyle = '#f4f4ff'; g.beginPath(); g.moveTo(-22, -10); g.lineTo(12, -10); g.quadraticCurveTo(28, -6, 34, 0); g.quadraticCurveTo(28, 6, 12, 10); g.lineTo(-22, 10); g.fill(); g.fillStyle = PINK; g.beginPath(); g.moveTo(14, -10); g.quadraticCurveTo(29, -6, 34, 0); g.quadraticCurveTo(29, 6, 14, 10); g.fill(); g.restore(); }

  const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  /* Platz, Runde, Karte, Hinweise: in beiden Ansichten gleich. unter: Platz für den Turbo-Balken */
  function anzeige(g, S, T, me, col, unter) {
    const s = S.snap, m = S.map, W = client.W, t = S.t;
    const q = g.createLinearGradient(0, 0, 0, 2.2); q.addColorStop(0, 'rgba(7,6,15,.8)'); q.addColorStop(1, 'rgba(7,6,15,0)'); g.fillStyle = q; g.fillRect(0, 0, W, 2.2);
    if (me) { S.text(me[8] + '.', 1.5, 1.15, 1.7, col(S.you)); S.text('von ' + s.p.length, 3.4, 1.4, 0.46, '#cfcaf0'); const lap = clamp(Math.floor(me[7] / T.N) + 1, 1, m.laps); S.text(lap === m.laps ? 'Letzte Runde!' : 'Runde ' + lap + ' von ' + m.laps, W / 2, 0.62, 0.62, lap === m.laps ? ORANGE : '#fff'); }
    S.text(clock(s.u), W / 2, 1.25, 0.44, '#aaa5cf');
    const z = 4.3 / (T.box[2] - T.box[0]), mx = W - 5.2 - T.box[0] * z, my = 0.55 - T.box[1] * z; if (!T.mini) { T.mini = new Path2D(); T.P.forEach((p, i) => i ? T.mini.lineTo(p[0], p[1]) : T.mini.moveTo(p[0], p[1])); T.mini.closePath(); }
    g.save(); g.translate(mx, my); g.scale(z, z); g.lineJoin = 'round'; g.strokeStyle = 'rgba(7,6,15,.8)'; g.lineWidth = 6.5; g.stroke(T.mini); g.strokeStyle = '#6a5fb0'; g.lineWidth = 3.2; g.stroke(T.mini); for (const p of s.p.slice().sort((a, b) => (a === me) - (b === me))) { g.fillStyle = col(p[0]); g.strokeStyle = p === me ? '#fff' : '#07060f'; g.lineWidth = 0.9; g.beginPath(); g.arc(p[1], p[2], p === me ? 2.7 : 2.1, 0, 7); g.fill(); g.stroke(); } g.restore();
    if (m.phase !== 'play' || !me) return;
    const say = (txt, c1, bg) => { const w = txt.length * 0.38 + 0.9; g.fillStyle = bg || 'rgba(7,6,15,.8)'; g.beginPath(); g.roundRect(W / 2 - w / 2, 1.75, w, 0.9, 0.15); g.fill(); S.text(txt, W / 2, 2.21, 0.54, c1); };
    const w = Kit.turn(me[3] - T.A[((me[7] % T.N) + T.N) % T.N]); if (Math.abs(w) < 2 || me[5] & 72) S.right = t;
    if (me[5] & 128) say('Im Ziel als ' + me[8] + '.!', col(S.you)); else if (s.b.some(b => b[4] === S.you)) say('Rakete kommt!', '#fff', '#e02f3f'); else if (t - S.right > 700) say('Falsche Richtung!', '#fff', '#e02f3f');
    else if (s.z >= 0) say('Noch ' + s.z + ' Sekunden!', ORANGE); else if (s.u < 6 && m.round === 1) say('Drift halten, loslassen: Turbo!', CYAN);
    if (me[5] & 1 && unter) { const x = unter[0] - 0.8, y = unter[1]; g.fillStyle = 'rgba(7,6,15,.8)'; g.fillRect(x - 0.06, y - 0.06, 1.72, 0.28); g.fillStyle = me[6] > 0.95 ? PINK : me[6] > 0.4 ? CYAN : '#cfcaf0'; g.fillRect(x, y, 1.6 * me[6], 0.16); }
  }
  /* Sicht hinter dem Kart: Kart3D zeichnet die Welt darunter, hier kommen nur Namen und Anzeigen darüber. */
  function raum(g, S, T, me, aim, col) {
    const s = S.snap, m = S.map, W = client.W, cv = g.canvas, cw = cv.clientWidth, ch = cv.clientHeight, u = Math.min((cw - 8) / W, (ch - 4) / H), ox = (cw - W * u) / 2, oy = (ch - H * u) / 2;
    if (!Kart3D.bereit()) return S.text('Strecke wird aufgebaut …', W / 2, H / 2, 0.6, '#cfcaf0');
    S.raum = true; if (S.zaehlt !== m.clock || S.phase !== m.phase) { S.zaehlt = m.clock; S.phase = m.phase; S.seit = S.t; }
    Kart3D.zeichne({ T, nr: m.track, s, me, aim, col, phase: m.phase, rest: m.clock - (S.t - S.seit) / 1000, t: S.t, cw, ch });
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.restore();
    const hin = (x, y, h) => { const q = Kart3D.ort(x, y, h, cw, ch); return q && [(q[0] - ox) / u, (q[1] - oy) / u, q[2]]; };
    for (const p of s.p) { if (p === me && m.phase !== 'count' || p[5] & 64) continue; const q = hin(p[1], p[2], 1.75); if (!q || q[2] > 26) continue; const z = clamp(5 / q[2], 0.28, 0.5); S.text(p[0] > 100 ? NPC[p[0]][0] : p === me ? 'DU' : S.name(p[0]), q[0], q[1], z, col(p[0])); }
    anzeige(g, S, T, me, col, [W / 2, H - 1.1]);
  }

  const client = {
    W: 26, H, full: true, open: true, quer: true, delay: 60, angle: 3, control: 'stick', button: 'frage', extra: [['j', 'drift']], edge: LIME, wort: 'Rennen',
    foto: '3d/karte.jpg', start: el => root.Kart3D && Kart3D.start(el), stop: () => root.Kart3D && Kart3D.stop(), get lenk() { return !!root.Kart3D && !Kart3D.kaputt; }, onEvent: (S, e) => root.Kart3D && Kart3D.ereignis(e),
    hint: S => { const T = TRACKS[S.map.track]; return T.name + ': ' + T.tip; },
    label: (S, p) => ITEMS[p[4]] || 'frage', energy: (S, p) => p[4] >= 0 ? 1 : 0, more: () => ({ j: ['drift', false] }),
    outcome: S => { const i = (S.map.result || []).indexOf(S.you); return i < 0 ? ['Ziel!', LIME] : [i ? i + 1 + '. Platz' : 'Gewonnen!', S.color(S.you)]; },
    onSnap(S, s) {
      const me = s.p.find(p => p[0] === S.you), was = S.mine; S.mine = me; if (!me || !was) return;
      if (me[5] & 2 && !(was[5] & 2)) { playSound('turbo'); Native.vibrate(35); } if (me[4] >= 0 && was[4] < 0) playSound('pick'); if (me[5] & 16 && !(was[5] & 16)) Native.vibrate(120);
      if (s.b.some(b => b[4] === S.you) && S.t - (S.warned || 0) > 450) { S.warned = S.t; playSound('beep'); Native.vibrate(25); }
    },
    draw(g, S) {
      const s = S.snap, m = S.map, W = client.W, T = TRACKS[m.track], t = S.t, col = id => id > 100 ? NPC[id][1] : S.color(id), me = s.p.find(p => p[0] === S.you), aim = me || s.p.slice().sort((a, b) => a[8] - b[8])[0]; if (!aim) return;
      if (client.lenk) return raum(g, S, T, me, aim, col); S.raum = false;
      if (S.deco === undefined) { S.deco = scenery(T); S.skid = []; S.dust = []; }
      // Kamera schaut etwas voraus
      const sees = me && m.phase !== 'end' ? 3.2 : 1, tx = aim[1] + Math.cos(aim[3]) * sees, ty = aim[2] + Math.sin(aim[3]) * sees * 0.62, V = S.cam = S.cam || { x: tx, y: ty, t }, dt = Math.min(0.1, (t - V.t) / 1000), e = 1 - Math.exp(-dt * 5.5); V.t = t;
      if (Math.hypot(tx - V.x, ty - V.y) > 14) { V.x = tx; V.y = ty; } V.x += (tx - V.x) * e; V.y += (ty - V.y) * e; S.view = { k: 1, x: W / 2 - V.x, y: H / 2 - V.y };
      const seen = (x, y, r) => Math.abs(x - V.x) < W / 2 + r && Math.abs(y - V.y) < H / 2 + r;
      const runs = [], out = T.P.findIndex(p => !seen(p[0], p[1], T.half + 1.5)); let on = -1; for (let i = out; i <= out + T.N; i++) { const p = T.P[i % T.N], v = seen(p[0], p[1], T.half + 1.5); if (v && on < 0) on = i - 1; if (!v && on >= 0) { runs.push([on, i]); on = -1; } }
      g.fillStyle = T.ground; g.fillRect(-1, -1, W + 2, H + 2); g.save(); g.translate(S.view.x, S.view.y);
      deco(g, S.deco, seen, T, V, W, t); road(g, T, runs); goal(g, T);
      for (const [i, o] of T.pad) { const q = T.at(i, o); if (seen(q[0], q[1], 2)) pad(g, q, t); }
      // Reifenspuren
      for (const p of s.p) if (p[5] & 9 && !(p[5] & 64)) S.skid.push([p[1] - Math.cos(p[3]) * 0.35, p[2] - Math.sin(p[3]) * 0.35, p[3], t]); S.skid = S.skid.filter(q => t - q[3] < 2600).slice(-260);
      g.strokeStyle = T.grip < 3 ? '#e8fbff' : '#050409'; g.lineWidth = 0.17; for (const q of S.skid) if (seen(q[0], q[1], 1)) { g.globalAlpha = 0.4 * (1 - (t - q[3]) / 2600); const x = -Math.sin(q[2]) * 0.36, y = Math.cos(q[2]) * 0.36; const dx = Math.cos(q[2]) * 0.2, dy = Math.sin(q[2]) * 0.2; g.beginPath(); for (const k of [-1, 1]) { g.moveTo(q[0] + x * k - dx, q[1] + y * k - dy); g.lineTo(q[0] + x * k + dx, q[1] + y * k + dy); } g.stroke(); } g.globalAlpha = 1;
      for (const o of s.o) if (seen(o[0], o[1], 1)) slick(g, o[0], o[1]);
      T.crate.forEach((b, i) => { const q = T.at(b[0], b[1]); if (s.k[i] === '1' && seen(q[0], q[1], 1)) crate(g, S, q[0], q[1], q[2], t); });
      // Funken und Rauch
      const puff = (x, y, cl, r, life, v) => S.dust.push([x, y, (Math.random() - 0.5) * v, (Math.random() - 0.5) * v, r, cl, life, life]);
      for (const p of s.p) if (seen(p[1], p[2], 1)) { const bx = p[1] - Math.cos(p[3]) * 0.55, by = p[2] - Math.sin(p[3]) * 0.55; if (p[5] & 1) for (let i = 0; i < 2; i++) puff(bx + (Math.random() - 0.5) * 0.7, by + (Math.random() - 0.5) * 0.7, p[6] > 0.95 ? PINK : p[6] > 0.4 ? CYAN : '#fff', 0.07, 0.3, 5); if (p[5] & 8) puff(p[1], p[2], '#8d86b5', 0.2, 0.5, 3); }
      for (const b of s.b) if (seen(b[1], b[2], 1)) puff(b[1] - Math.cos(b[3]) * 0.7, b[2] - Math.sin(b[3]) * 0.7, '#cfcaf0', 0.16, 0.45, 1);
      S.dust = S.dust.filter(q => (q[6] -= dt) > 0).slice(-160); for (const q of S.dust) { q[0] += q[2] * dt; q[1] += q[3] * dt; g.globalAlpha = q[6] / q[7] * 0.85; g.fillStyle = q[5]; g.beginPath(); g.arc(q[0], q[1], q[4], 0, 7); g.fill(); } g.globalAlpha = 1;
      for (const p of s.p) if (p[5] & 32 && !(p[5] & 64)) { const o = s.p.find(q => q[8] === p[8] - 1); if (o && Math.hypot(o[1] - p[1], o[2] - p[2]) < 18) { g.globalAlpha = 0.7; Looks.neon(g, PINK, 0.06, () => { for (let i = 0; i <= 12; i++) { const u = i / 12, z = Math.sin(u * 18 - t / 40) * 0.25 * Math.sin(u * 3.14), a = Math.atan2(o[2] - p[2], o[1] - p[1]), x = p[1] + (o[1] - p[1]) * u - Math.sin(a) * z, y = p[2] + (o[2] - p[2]) * u + Math.cos(a) * z; if (i) g.lineTo(x, y); else g.moveTo(x, y); } }); g.globalAlpha = 1; } }
      for (const p of s.p.slice().sort((a, b) => (a === me) - (b === me))) {
        if (!seen(p[1], p[2], 2)) continue; const fl = p[5], fall = fl & 64; S.fallAt = S.fallAt || {}; if (fall) S.fallAt[p[0]] = S.fallAt[p[0]] || t; else S.fallAt[p[0]] = 0;
        const size = fall ? Math.max(0, 1 - (t - S.fallAt[p[0]]) / 700) : fl & 16 ? 0.72 : 1; if (size < 0.03) continue; if (fl & 256 && Math.floor(t / 90) % 2) g.globalAlpha = 0.45;
        const o = S.turned = S.turned || {}, d = Kit.turn(p[3] - (o[p[0]] === undefined ? p[3] : o[p[0]])); o[p[0]] = p[3];
        kart(g, p[1], p[2], p[3] + (fl & 8 || fall ? t / 75 : 0), col(p[0]), { s: size, turbo: fl & 2, steer: clamp(d * 14, -0.55, 0.55) }); g.globalAlpha = 1;
        if (fl & 4) { Looks.halo(g, p[1], p[2], 1.4, CYAN, 0.5); Looks.neon(g, CYAN, 0.06, () => g.arc(p[1], p[2], 0.95, 0, 7)); } if (fl & 16) Looks.icon(g, 'tempo', p[1] + 0.7, p[2] - 0.7, 0.6, ORANGE);
      }
      for (const b of s.b) { if (seen(b[1], b[2], 1)) rocket(g, b[1], b[2], b[3]); const o = s.p.find(p => p[0] === b[4]); if (o && Math.hypot(o[1] - b[1], o[2] - b[2]) < 16) { g.save(); g.translate(o[1], o[2]); g.rotate(t / 300); Looks.neon(g, '#ff3d3d', 0.06, () => { g.arc(0, 0, 1.15, 0, 7); for (let i = 0; i < 4; i++) { const a = i * 1.5708; g.moveTo(Math.cos(a) * 0.95, Math.sin(a) * 0.95); g.lineTo(Math.cos(a) * 1.4, Math.sin(a) * 1.4); } }); g.restore(); } }
      g.restore();
      for (const p of s.p) { const x = p[1] + S.view.x, y = p[2] + S.view.y; if (!seen(p[1], p[2], 0) || p[5] & 64) continue; if (p[0] > 100) S.text(NPC[p[0]][0], x, y - 1.05, 0.38, NPC[p[0]][1]); else S.tag(p[0], x, y - 1.1); }
      anzeige(g, S, T, me, col, me && [me[1] + S.view.x, me[2] + S.view.y + 1]);
    },
    thumb(g) {
      g.fillStyle = '#0d0b20'; g.fillRect(-20, -10, 360, 140); g.save(); g.lineJoin = 'round'; const way = () => { g.moveTo(-20, 116); g.bezierCurveTo(90, 118, 110, 20, 210, 34); g.bezierCurveTo(260, 40, 290, 70, 350, 66); };
      const pen = (w, col, d) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(d || []); g.beginPath(); way(); g.stroke(); }; pen(78, '#f4f4ff'); pen(78, PINK, [14, 14]); pen(68, '#1f1b3d'); pen(1.5, CYAN, [14, 16]); g.setLineDash([]); g.restore();
      g.save(); g.translate(240, 44); g.scale(40, 40); kart(g, 0, 0, 0.3, CYAN, { s: 1.05, turbo: 1 }); g.restore(); rocket40(g, 166, 40, -0.12); g.save(); g.translate(100, 74); g.scale(40, 40); kart(g, 0, 0, -0.95, LIME, { s: 1.15, steer: -0.4 }); g.restore();
    }
  };
  function rocket40(g, x, y, a) { g.save(); g.translate(x, y); g.scale(36, 36); rocket(g, 0, 0, a); g.restore(); }

  root.KartTracks = TRACKS;
  (root.Games = root.Games || {}).kart = { name: 'Turbo-Karts', info: 'Driften, überholen, abschießen', max: 4, create, client };
})(globalThis);
