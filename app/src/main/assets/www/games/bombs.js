/* Bomben-Labyrinth. Felder: 0 frei, 1 Säule, 2 Kiste, 3 Reichweite, 4 Extrabombe, 5 Tempo, 6 Schild. */
(function (root) {
  'use strict';
  const W = 19, H = 11, FUSE = 2.2, FLAME = 0.45, CLOSE_AT = 75, SPUK = 5, DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const SPAWN = [[0, 0], [18, 10], [18, 0], [0, 10], [6, 0], [12, 10], [12, 0], [6, 10]], ICON = { 3: ['weite', '#ffb01f'], 4: ['bomb', '#ff3d81'], 5: ['tempo', '#c6ff3d'], 6: ['schild', '#28e7ff'] };
  const SPIRAL = (() => {
    const out = []; let a = 0, b = 0, c = W - 1, d = H - 1;
    while (a <= c && b <= d) {
      for (let x = a; x <= c; x++) out.push([x, b]);
      for (let y = b + 1; y <= d; y++) out.push([c, y]);
      if (d > b) for (let x = c - 1; x >= a; x--) out.push([x, d]);
      if (c > a) for (let y = d - 1; y > b; y--) out.push([a, y]);
      a++; b++; c--; d--;
    }
    return out;
  })();

  /* Platz s auf dem Rand (im Uhrzeigersinn ab links oben) -> [x, y, Richtung nach innen]. */
  const RAND = 2 * (W - 1 + H - 1);
  const rand = s => { s = (s % RAND + RAND) % RAND; if (s < W - 1) return [s, 0, 2]; s -= W - 1; if (s < H - 1) return [W - 1, s, 3]; s -= H - 1; if (s < W - 1) return [W - 1 - s, H - 1, 0]; return [0, H - 1 - (s - W + 1), 1]; };
  const randBei = (x, y) => { let best = 0, d = 99; for (let s = 0; s < RAND; s++) { const q = rand(s), e = Math.abs(q[0] - x) + Math.abs(q[1] - y); if (e < d) { d = e; best = s; } } return best; };

  const create = c => Match(c, m => {
    let geister, grid, men, bombs, flames, closed;
    const at = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 1 : grid[y * W + x];
    const bombAt = (x, y) => bombs.find(b => b.x === x && b.y === y);
    const free = (x, y) => { const k = at(x, y); return k !== 1 && k !== 2 && !bombAt(x, y); };

    function move(p, dist) {
      if (p.d < 0) return;
      // u = Laufachse, w = Querachse; quer wird zur Feldmitte gezogen, damit man leicht um Ecken kommt.
      const horiz = p.d % 2 === 1, sign = p.d === 1 || p.d === 2 ? 1 : -1, u = horiz ? 'x' : 'y', w = horiz ? 'y' : 'x';
      const cu = Math.round(p[u]), cw = Math.round(p[w]), ok = (a, b) => horiz ? free(a, b) : free(b, a);
      let lane = cw;
      const past = (p[u] - cu) * sign >= -1e-6;
      if (!ok(cu + sign, cw) && past) {
        const o = p[w] - cw, side = cw + Math.sign(o);
        if (Math.abs(o) > 0.12 && ok(cu, side) && ok(cu + sign, side)) lane = side; else { p[u] = cu; return; }
      }
      const off = lane - p[w], fix = Math.min(Math.abs(off), dist);
      p[w] += Math.sign(off) * fix;
      let rest = dist - fix;
      if (rest <= 0) return;
      if (!ok(cu + sign, lane)) rest = Math.min(rest, Math.max(0, (cu - p[u]) * sign));
      p[u] += sign * rest;
    }
    const reach = b => {
      const out = [b.y * W + b.x];
      for (const [dx, dy] of DIRS) for (let k = 1; k <= b.r; k++) { const x = b.x + dx * k, y = b.y + dy * k, v = at(x, y); if (v === 1) break; out.push(y * W + x); if (v >= 2 || bombAt(x, y)) break; }
      return out;
    };
    /* Feld -> [Beginn, Ende] der Gefahr in Sekunden, Kettenreaktionen eingerechnet. */
    function danger(list) {
      const time = new Map(list.map(b => [b, b.t]));
      for (let again = true; again;) {
        again = false;
        for (const b of list) { const r = reach(b); for (const o of list) if (time.get(o) > time.get(b) && r.includes(o.y * W + o.x)) { time.set(o, time.get(b)); again = true; } }
      }
      const out = new Map();
      const add = (i, a, e) => { const o = out.get(i); out.set(i, o ? [Math.min(o[0], a), Math.max(o[1], e)] : [a, e]); };
      for (const b of list) for (const i of reach(b)) add(i, time.get(b), time.get(b) + FLAME);
      for (const [i, t] of flames) add(i, 0, t);
      for (let k = closed; k < Math.min(SPIRAL.length, closed + 14); k++) { const t = CLOSE_AT + k * 0.22 - m.time; if (t < 3) add(SPIRAL[k][1] * W + SPIRAL[k][0], t, 1e9); }
      return out;
    }
    /* Breitensuche mit Zeitplan: nur Felder, die beim Durchlaufen nicht brennen. Liefert [Richtung, Schritte] oder null. */
    function way(p, risk, goal, strict) {
      const x0 = Math.round(p.x), y0 = Math.round(p.y), s = y0 * W + x0, seen = new Set([s]), q = [[x0, y0, -1, 0]];
      for (const [x, y, first, n] of q) {
        if (goal(x, y, n)) return [first, n];
        for (let d = 0; d < 4; d++) {
          const a = x + DIRS[d][0], b = y + DIRS[d][1], i = b * W + a;
          if (seen.has(i) || !free(a, b)) continue;
          const r = risk.get(i), t = (n + 0.4) / p.v;
          if (r && strict) continue;
          if (r && t + 1.7 / p.v > r[0] - 0.1 && t < r[1] + 0.1) continue;
          seen.add(i); q.push([a, b, first < 0 ? d : first, n + 1]);
        }
      }
      return null;
    }
    function think(id, p, level, dt) {
      p.rest = (p.rest || 0) - dt;
      if ((p.wait = (p.wait || 0) - dt) > 0) return;
      p.wait = [0.2, 0.1, 0.05][level];
      const x = Math.round(p.x), y = Math.round(p.y), risk = danger(bombs), safe = (a, b) => !risk.has(b * W + a);
      if (level === 0 && c.rng() < 0.25) return; // träumt gelegentlich
      if (!safe(x, y)) { const w = way(p, risk, safe); if (w) p.d = w[0]; return; }
      const foes = [...m.alive].filter(q => q !== id).map(q => men[q]);
      const mine = (a, b) => reach({ x: a, y: b, r: p.r });
      const worth = (a, b) => {
        const r = mine(a, b), crates = r.filter(i => grid[i] === 2).length;
        return crates + (foes.some(f => r.includes(Math.round(f.y) * W + Math.round(f.x))) ? [1, 2, 4][level] : 0);
      };
      if (p.rest <= 0 && bombs.filter(b => b.own === id).length < p.max && !bombAt(x, y) && worth(x, y) > 0) {
        // Erst in die Feldmitte: am Rand läge die Bombe schon im Nachbarfeld und der Fluchtplan wäre falsch.
        const ox = x - p.x, oy = y - p.y;
        if (Math.abs(ox) + Math.abs(oy) > 0.25) { p.d = Math.abs(ox) > Math.abs(oy) ? (ox > 0 ? 1 : 3) : (oy > 0 ? 2 : 0); return; }
        // Nur legen, wenn danach ein sicherer Fluchtweg bleibt.
        const r2 = danger([...bombs, { x, y, r: p.r, t: FUSE }]), w = way(p, r2, (a, b) => !r2.has(b * W + a));
        if (w) { p.drop = true; p.d = w[0]; p.rest = [3, 1, 0.3][level]; return; }
      }
      const w = way(p, risk, (a, b, n) => safe(a, b) && (at(a, b) > 2 || (n > 0 && worth(a, b) > 0)), level > 0)
        || way(p, risk, (a, b, n) => n > 0 && safe(a, b) && c.rng() < 0.15, level > 0);
      p.d = w ? w[0] : -1;
    }
    /* Ausgeschiedene schweben am Rand entlang und werfen schwache Bomben hinein. */
    function spuk(id, q, dt) {
      q.cool = Math.max(0, q.cool - dt);
      if (id in m.bots) { if ((q.wait -= dt) <= 0) { q.wait = 1 + c.rng() * 2; q.d = m.int(0, 3); } if (!q.cool && c.rng() < dt * [0.1, 0.15, 0.2][m.bots[id]]) q.wirf = true; }
      if (q.d >= 0) { // die Richtung am Stick zählt, an den Ecken geht es um die Kurve
        const [x, y] = rand(q.s), best = [1, -1].map(v => { const p = rand(q.s + v * 0.6); return [v, (p[0] - x) * DIRS[q.d][0] + (p[1] - y) * DIRS[q.d][1]]; }).sort((a, b) => b[1] - a[1])[0];
        if (best[1] > 0.05) q.s = (q.s + best[0] * 7 * dt + RAND) % RAND;
      }
      if (!q.wirf) return; q.wirf = false; if (q.cool > 0) return;
      const [x, y, d] = rand(Math.round(q.s)), near = (a, b) => [...m.alive].some(o => Math.round(men[o].x) === a && Math.round(men[o].y) === b);
      for (let k = 3; k < W; k++) { const a = x + DIRS[d][0] * k, b = y + DIRS[d][1] * k; if (a < 0 || b < 0 || a >= W || b >= H) break; if (!free(a, b) || near(a, b)) continue; bombs.push({ x: a, y: b, own: id, r: 1, t: FUSE, spuk: true }); q.cool = SPUK; c.emit(['wurf', x, y]); break; }
    }
    function explode(b) {
      if (b.gone) return;
      b.gone = true; bombs = bombs.filter(q => q !== b);
      const lit = [[b.x, b.y]];
      for (const [dx, dy] of DIRS) for (let k = 1; k <= b.r; k++) {
        const x = b.x + dx * k, y = b.y + dy * k, v = at(x, y);
        if (v === 1) break;
        lit.push([x, y]);
        const o = bombAt(x, y); if (o) { explode(o); break; }
        if (v === 2) { const z = c.rng(); grid[y * W + x] = z < 0.14 ? 3 : z < 0.28 ? 4 : z < 0.36 ? 5 : z < 0.42 ? 6 : 0; m.changed(); break; }
        if (v > 2) { grid[y * W + x] = 0; m.changed(); break; }
      }
      lit.forEach(([x, y]) => { flames.set(y * W + x, FLAME); });
      c.emit(['boom', b.x + 0.5, b.y + 0.5, 1.2, 0]);
    }
    return {
      first: 5, rounds: 5, every: 0.05, hold: true,
      setup() {
        grid = new Uint8Array(W * H); bombs = []; flames = new Map(); closed = 0; men = {}; geister = {};
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const nearSpawn = SPAWN.some(s => Math.abs(s[0] - x) + Math.abs(s[1] - y) <= 2);
          grid[y * W + x] = x % 2 && y % 2 ? 1 : !nearSpawn && c.rng() < 0.68 ? 2 : 0;
        }
        // Zu zweit starten Spieler gegenüber; jede Runde wechseln die Plätze.
        m.ids.forEach((id, i) => { const s = SPAWN[m.ids.length <= 4 ? (i + m.round) % m.ids.length : (i + m.round) % 8]; men[id] = { x: s[0], y: s[1], d: -1, max: 1, r: 2, v: 3.4, shield: false, safe: 0 }; });
      },
      input(id, a) {
        const p = men[id];
        if ('d' in a) p.d = Number.isInteger(a.d) && a.d >= 0 && a.d < 4 ? a.d : -1;
        if (a.b) p.drop = true;
      },
      ghost(id, a) { const q = geister[id]; if (!q) return; if ('d' in a) q.d = Number.isInteger(a.d) && a.d >= 0 && a.d < 4 ? a.d : -1; if (a.b) q.wirf = true; },
      sim(dt) {
        for (const id of m.alive) {
          const p = men[id];
          p.safe -= dt;
          if (id in m.bots) think(id, p, m.bots[id], dt);
          move(p, p.v * dt);
          const x = Math.round(p.x), y = Math.round(p.y), k = at(x, y);
          if (p.drop) {
            p.drop = false;
            if (!bombAt(x, y) && bombs.filter(b => b.own === id).length < p.max) { bombs.push({ x, y, own: id, r: p.r, t: FUSE }); c.emit(['drop', x, y]); }
          }
          if (k > 2) {
            if (k === 3) p.r = Math.min(8, p.r + 1); else if (k === 4) p.max = Math.min(6, p.max + 1); else if (k === 5) p.v = Math.min(5.4, p.v + 0.5); else p.shield = true;
            grid[y * W + x] = 0; m.changed(); c.emit(['pick', x + 0.5, y + 0.5]);
          }
        }
        for (const id in geister) spuk(+id, geister[id], dt);
        for (const [i, t] of flames) if (t <= dt) flames.delete(i); else flames.set(i, t - dt);
        for (const b of [...bombs]) if ((b.t -= dt) <= 0) explode(b);
        const die = (id, p) => { m.kill(id); geister[id] = { s: randBei(p.x, p.y), d: -1, cool: 2, wait: 0, wirf: false }; c.emit(['boom', p.x + 0.5, p.y + 0.5, 0.9, id]); };
        for (const id of m.alive) {
          const p = men[id];
          if (p.safe > 0 || !flames.has(Math.round(p.y) * W + Math.round(p.x))) continue;
          if (p.shield) { p.shield = false; p.safe = 1; c.emit(['clang', p.x + 0.5, p.y + 0.5]); } else { p.dead = true; die(id, p); }
        }
        // Zu lange gespielt: Die Mauer wächst spiralförmig von außen zu.
        while (closed < SPIRAL.length && m.time > CLOSE_AT + closed * 0.22) {
          const [x, y] = SPIRAL[closed++];
          grid[y * W + x] = 1; bombs = bombs.filter(b => b.x !== x || b.y !== y); m.changed();
          for (const id of m.alive) if (!men[id].dead && Math.round(men[id].x) === x && Math.round(men[id].y) === y) { men[id].dead = true; die(id, men[id]); }
        }
      },
      map: () => ({ W, H, grid: Array.from(grid).join('') }),
      snap() {
        const f = n => Math.round(n * 100) / 100;
        return { p: m.ids.map(id => { const p = men[id], q = !m.alive.has(id) && geister[id]; if (q) { const [x, y] = rand(q.s); return [id, f(x), f(y), 0, 0, 0, q.d, f(1 - q.cool / SPUK)]; } return [id, f(p.x), f(p.y), m.alive.has(id) ? 1 : 0, p.shield ? 1 : 0, p.max - bombs.filter(b => b.own === id).length, p.d, 1]; }), o: bombs.map(b => b.spuk ? [b.x, b.y, f(b.t), b.own] : [b.x, b.y, f(b.t)]), f: [...flames.keys()] };
      },
      get men() { return men; }, get grid() { return grid; }, get bombs() { return bombs; }, get geister() { return geister; }
    };
  });

  /* Bodenplatten, Säule und Kiste mit sichtbarer Vorderseite; einmal gemalt, danach nur kopiert. */
  function bausteine(PX) {
    const teil = f => { const c = document.createElement('canvas'); c.width = c.height = PX; const g = c.getContext('2d'); g.scale(PX, PX); f(g); return c; };
    const lauf = (g, y0, y1, a, b) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
    const boden = (a, b) => teil(g => { g.fillStyle = lauf(g, 0, 1, a, b); g.fillRect(0, 0, 1, 1); g.fillStyle = 'rgba(160,150,255,.10)'; g.fillRect(0, 0, 1, 0.03); g.fillRect(0, 0, 0.03, 1); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 0.97, 1, 0.03); g.fillRect(0.97, 0, 0.03, 1); });
    return [boden('#1d1a3c', '#17142f'), boden('#231f47', '#1b1738'),
      teil(g => { g.fillStyle = lauf(g, 0.7, 1, '#3d30a0', '#1c1650'); g.fillRect(0.02, 0.6, 0.96, 0.38); g.fillStyle = lauf(g, 0, 0.74, '#8d7dff', '#5a49d6'); g.fillRect(0.02, 0.02, 0.96, 0.72); g.fillStyle = '#c4baff'; g.fillRect(0.02, 0.02, 0.96, 0.06); g.fillRect(0.02, 0.7, 0.96, 0.04); g.fillStyle = lauf(g, 0.18, 0.6, '#4a3bbd', '#6a59ea'); g.fillRect(0.2, 0.18, 0.6, 0.42); }),
      teil(g => { g.fillStyle = lauf(g, 0.7, 1, '#6b3514', '#331607'); g.fillRect(0.05, 0.6, 0.9, 0.36); g.fillStyle = lauf(g, 0.05, 0.74, '#e08a3c', '#b4602a'); g.fillRect(0.05, 0.05, 0.9, 0.69); g.fillStyle = 'rgba(70,28,8,.55)'; for (const y of [0.26, 0.48]) g.fillRect(0.12, y, 0.76, 0.035); g.strokeStyle = '#ffc27a'; g.lineWidth = 0.07; g.strokeRect(0.1, 0.1, 0.8, 0.59); g.lineWidth = 0.075; g.beginPath(); g.moveTo(0.15, 0.64); g.lineTo(0.85, 0.15); g.stroke(); g.fillStyle = '#ffe0b0'; for (const [x, y] of [[0.1, 0.1], [0.9, 0.1], [0.1, 0.69], [0.9, 0.69]]) g.fillRect(x - 0.045, y - 0.045, 0.09, 0.09); g.fillStyle = '#ffb060'; g.fillRect(0.05, 0.74, 0.9, 0.03); })];
  }
  const client = {
    W, H, quer: true, delay: 60, control: 'pad', button: 'bomb', edge: '#ff3d81', raus: 'Du bist ein Geist: Flieg am Rand und wirf Bomben!',
    energy: (S, p) => p[7],
    /* Wände und Kisten ändern sich selten: einmal malen, dann nur kopieren. */
    onMap(S) {
      const PX = 56, B = client.bau = client.bau || bausteine(PX), c = S.board || document.createElement('canvas'), g = c.getContext('2d'); if (c.width !== W * PX) { c.width = W * PX; c.height = H * PX; g.scale(PX, PX); }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const k = +S.map.grid[y * W + x];
        g.drawImage(B[(x + y) % 2], x, y, 1, 1);
        if (k !== 1 && k !== 2 && (y === 0 || '12'.includes(S.map.grid[(y - 1) * W + x]))) { g.fillStyle = 'rgba(0,0,0,.42)'; g.fillRect(x, y, 1, 0.2); } // Schatten der Wand darüber
        if (k === 1) g.drawImage(B[2], x, y, 1, 1);
        else if (k === 2) g.drawImage(B[3], x, y, 1, 1);
        else if (k > 2) { Looks.halo(g, x + 0.5, y + 0.5, 0.75, ICON[k][1], 0.6); Looks.icon(g, ICON[k][0], x + 0.5, y + 0.5, 0.62, ICON[k][1]); }
      }
      S.board = c;
    },
    draw(g, S) {
      const s = S.snap;
      g.drawImage(S.board, 0, 0, W, H);
      for (const b of s.o) {
        const hot = b[2] < 0.6, beat = Math.sin(b[2] * 12), col = hot ? '#ff3d81' : b[3] ? '#b8f4ff' : '#ffb01f', // Geisterbomben sind hell und schwach
          x = b[0] + 0.5, y = b[1] + 0.5;
        // Leuchtendes Feld, denn direkt nach dem Ablegen verdeckt die Figur die Bombe.
        g.globalAlpha = 0.4 + 0.2 * beat; g.fillStyle = col; g.fillRect(b[0], b[1], 1, 1); g.globalAlpha = 1;
        Looks.halo(g, x, y, 0.9 + 0.15 * beat, col, 0.6);
        g.fillStyle = '#07060f'; g.beginPath(); g.arc(x, y, 0.33 + 0.04 * beat, 0, 7); g.fill(); g.strokeStyle = col; g.lineWidth = 0.08; g.stroke();
        g.strokeStyle = '#fff'; g.lineWidth = 0.09; g.beginPath(); g.arc(x, y, 0.2, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * b[2] / FUSE); g.stroke();
      }
      const lit = new Set(s.f);
      for (const i of s.f) {
        const x = i % W, y = Math.floor(i / W), h = lit.has(i - 1) && x > 0 || lit.has(i + 1) && x < W - 1, v = lit.has(i - W) || lit.has(i + W);
        Looks.halo(g, x + 0.5, y + 0.5, 1.1, '#ff3d81', 0.55);
        const w = 0.62 + 0.1 * Math.sin(S.t / 25 + i), beam = (q, col) => { g.fillStyle = col; if (h || !v) g.fillRect(x, y + 0.5 - q / 2, 1, q); if (v || !h) g.fillRect(x + 0.5 - q / 2, y, q, 1); };
        beam(w, '#ff3d81'); beam(w * 0.62, '#ffb01f'); beam(w * 0.28, '#fff');
      }
      for (const p of s.p) {
        if (!p[3]) { if (S.map.phase === 'play') geist(g, S, p); continue; }
        const x = p[1] + 0.5, y = p[2] + 0.5, col = S.color(p[0]), look = p[6] === 1 ? 0.08 : p[6] === 3 ? -0.08 : 0, hop = p[6] >= 0 ? Math.abs(Math.sin(S.t / 90)) * 0.05 : 0;
        g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(x, y + 0.4, 0.36, 0.13, 0, 0, 7); g.fill(); Looks.halo(g, x, y, 0.8, col, 0.5);
        // Helmkopf mit Leuchtvisier
        g.fillStyle = col; g.beginPath(); g.moveTo(x - 0.24, y - 0.4 - hop); g.lineTo(x + 0.24, y - 0.4 - hop); g.lineTo(x + 0.4, y - 0.18 - hop); g.lineTo(x + 0.4, y + 0.2 - hop); g.lineTo(x + 0.22, y + 0.4 - hop); g.lineTo(x - 0.22, y + 0.4 - hop); g.lineTo(x - 0.4, y + 0.2 - hop); g.lineTo(x - 0.4, y - 0.18 - hop); g.fill();
        g.fillStyle = '#07060f'; g.fillRect(x - 0.3 + look, y - 0.17 - hop, 0.6, 0.26);
        g.fillStyle = '#fff'; g.fillRect(x - 0.18 + look, y - 0.1 - hop, 0.1, 0.12); g.fillRect(x + 0.08 + look, y - 0.1 - hop, 0.1, 0.12);
        if (p[4]) Looks.neon(g, '#28e7ff', 0.05, () => g.arc(x, y, 0.54, 0, 7), true);
        S.tag(p[0], x, y - 0.78);
      }
    }
  };
  function geist(g, S, p) {
    const x = p[1] + 0.5, y = p[2] + 0.5, col = S.color(p[0]); Looks.halo(g, x, y, 0.95, col, 0.55); g.save(); g.translate(x, y); g.globalAlpha = 0.8;
    g.fillStyle = col; g.beginPath(); g.arc(0, -0.08, 0.36, Math.PI, 0); g.lineTo(0.36, 0.4); for (let i = 0; i < 3; i++) { g.lineTo(0.24 - i * 0.24, 0.26); g.lineTo(0.12 - i * 0.24, 0.4); } g.lineTo(-0.36, 0.4); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(-0.13, -0.08, 0.1, 0, 7); g.arc(0.13, -0.08, 0.1, 0, 7); g.fill(); g.fillStyle = '#07060f'; g.beginPath(); g.arc(-0.12, -0.06, 0.05, 0, 7); g.arc(0.14, -0.06, 0.05, 0, 7); g.fill(); g.restore();
    if (p[7] >= 1) Looks.icon(g, 'bomb', x + 0.34, y + 0.3, 0.34, '#fff'); if (p[0] === S.you) S.tag(p[0], x, y + (p[2] < 1 ? 0.75 : -0.75));
  }
  (root.Games = root.Games || {}).bombs = { name: 'Bomben-Labyrinth', info: 'Kisten sprengen, Gegner erwischen', create, client };
})(globalThis);
