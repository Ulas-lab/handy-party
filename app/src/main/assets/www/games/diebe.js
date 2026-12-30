/* Diebe im Museum: Einer ist Wächter mit Taschenlampe, die anderen tragen im Dunkeln Beute hinaus. Wen der Wächter berührt, der sitzt im Käfig, bis ihn ein anderer Dieb berührt. Jeder ist reihum Wächter. */
(function (root) {
  'use strict';
  const { f, turn, dir, clamp } = Kit;
  const RW = 11, RH = 9, NX = 5, NY = 4, MW = RW * NX, MH = RH * NY, R = 0.4, TIME = 90, GOAL = 16, FULL = 2, TEAM = 3;
  const REACH = 10.5, HALF = 0.42, NEAR = 1.7, JAIL = 12, LIGHT = 3, SMOKE = 2.6, LATE = 3, BIG = 4, FREE = 2.2, HEAR = [0, 6, 10, 16], BELL = 18, SNEAK = 4, KLIRR = 16, TOUCH = 0.95; // HEAR: so weit trägt der Schall je Lautstärke, KLIRR: so weit das Rütteln am Käfig, BELL: so weit der Alarm, SNEAK: bis zu diesem Tempo (1 bis 8) lautlos; TOUCH: so nah am Wächter ist man gefangen; LATE: so viele Sekunden nach dem Klauen geht der Alarm los
  const STEP = [1, -1, MW, -MW], SLOTS = [[2, 2], [8, 2], [2, 6], [8, 6], [5, 4]], WORTH = [20, 10, 10, 10, 50], COUNT = [1, 1, 1, 1, 3]; // Krone, Diamant, Vase, Maske, großer Schatz; COUNT: zählt fürs Ziel

  /* Eintritt eines Strahls in ein Rechteck [x, y, b, h], Infinity = vorbei. */
  function enter(x, y, dx, dy, r) {
    let a = 0, b = Infinity;
    if (Math.abs(dx) < 1e-9) { if (x < r[0] || x > r[0] + r[2]) return Infinity; } else { const p = (r[0] - x) / dx, q = (r[0] + r[2] - x) / dx; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); }
    if (Math.abs(dy) < 1e-9) { if (y < r[1] || y > r[1] + r[3]) return Infinity; } else { const p = (r[1] - y) / dy, q = (r[1] + r[3] - y) / dy; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); }
    return a <= b ? a : Infinity;
  }
  const clear = (rects, x, y, tx, ty) => { const d = Math.hypot(tx - x, ty - y) || 1e-6, dx = (tx - x) / d, dy = (ty - y) / d; return !rects.some(r => enter(x, y, dx, dy, r) < d); };

  /* Zwanzig Räume, jede Runde andere Türen, Beuteplätze und Ausgänge. Die zwei mittleren Räume bilden die große Halle. */
  function build(m) {
    const doors = [], id = (x, y) => y * NX + x, hall = [id(2, 1), id(2, 2)];
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { if (x < NX - 1) doors.push({ a: id(x, y), b: id(x + 1, y), x, y, v: 1 }); if (y < NY - 1) doors.push({ a: id(x, y), b: id(x, y + 1), x, y, v: 0 }); }
    const open = new Set(doors), big = doors.find(d => d.a === hall[0] && d.b === hall[1]);
    const joined = () => { const seen = new Set([0]); let more = true; while (more) { more = false; for (const d of open) if (seen.has(d.a) !== seen.has(d.b)) { seen.add(d.a); seen.add(d.b); more = true; } } return seen.size === NX * NY; };
    const deg = r => [...open].filter(d => d.a === r || d.b === r).length;
    for (let k = 0; k < 7; k++) { const d = doors[m.int(0, doors.length - 1)]; if (d === big || !open.has(d) || deg(d.a) < 3 || deg(d.b) < 3) continue; open.delete(d); if (!joined()) open.add(d); }
    const T = 0.2, walls = [[-0.2, -0.2, MW + 0.4, 0.4], [-0.2, MH - T, MW + 0.4, 0.4], [-0.2, -0.2, 0.4, MH + 0.4], [MW - T, -0.2, 0.4, MH + 0.4]];
    for (const d of doors) {
      if (d === big) continue;
      const gap = open.has(d) ? 3 : 0, len = d.v ? RH : RW, at = m.int(1, len - 4), x0 = d.x * RW, y0 = d.y * RH;
      const piece = (a, b) => { if (b - a > 0.05) walls.push(d.v ? [x0 + RW - T, y0 + a, 0.4, b - a] : [x0 + a, y0 + RH - T, b - a, 0.4]); };
      if (gap) { piece(-T, at); piece(at + gap, len + T); } else piece(-T, len + T);
    }
    const loot = [[RW * 2 + 5, RH * 2 - 1, BIG]], pillars = [], rooms = [...Array(NX * NY).keys()].filter(r => !hall.includes(r)), inner = rooms.filter(r => r % NX && r % NX < NX - 1), jail = inner[m.int(0, inner.length - 1)], rich = new Set();
    while (rich.size < 7) rich.add(rooms[m.int(0, rooms.length - 1)]);
    const cage = [(jail % NX) * RW + 4.5, Math.floor(jail / NX) * RH + 3.5, 2, 2];
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
      const s = SLOTS.slice(), take = () => { const q = s.splice(m.int(0, s.length - 1), 1)[0]; return [x * RW + q[0], y * RH + q[1]]; }, mid = hall.includes(id(x, y)); if (id(x, y) === jail) s.pop();
      if (mid) { loot.push([x * RW + 5, y * RH + 4, 0]); s.pop(); } else for (let k = rich.has(id(x, y)) ? 2 : 1; k; k--) loot.push([...take(), m.int(1, 3)]);
      for (let k = 0; k < (mid ? 3 : 1); k++) pillars.push([...take(), 1, 1]);
    }
    const row = low => m.int(low, low + 1) * RH + RH / 2, exits = [[1.5, row(0)], [MW - 1.5, row(2)], [1.5, row(2)], [MW - 1.5, row(0)]];
    return { walls, pillars, loot, exits, cage };
  }

  const create = c => Match(c, m => {
    let men, map, vis, solid, grid, have, clouds, light, out, caught, guard, clues, bells, npc;
    const queue = new Int16Array(MW * MH), n = m.ids.length, thieves = () => Object.keys(men).map(Number).filter(id => id !== guard && (id > 100 || m.alive.has(id)));
    const at = (x, y) => clamp(Math.floor(y), 0, MH - 1) * MW + clamp(Math.floor(x), 0, MW - 1), cx = i => i % MW + 0.5, cy = i => Math.floor(i / MW) + 0.5;
    const hidden = t => clouds.some(q => Math.hypot(q.x - t.x, q.y - t.y) < SMOKE * 0.85);
    const free = t => !t.jail && t.safe <= 0, big = t => t.bag.some(i => map.loot[i][2] === BIG), full = t => t.bag.length >= FULL || big(t);
    const pen = () => [map.cage[0] + 1, map.cage[1] + 1];

    // ---------- Wegsuche ----------
    /* Schritte von (x, y) zu jedem Feld; no(i) sperrt Felder zusätzlich. */
    function field(x, y, no) {
      const d = new Int16Array(MW * MH).fill(-1), q = queue; let end = 1; q[0] = at(x, y); d[q[0]] = 0;
      for (let k = 0; k < end; k++) for (let j = 0; j < 4; j++) { const i = q[k] + STEP[j]; if (i < 0 || i >= d.length || d[i] >= 0 || grid[i] || no && no(i)) continue; d[i] = d[q[k]] + 1; q[end++] = i; }
      return d;
    }
    const need = (t, x, y) => clear(vis, t.x, t.y, x, y) && [-1, 1].every(s => { const a = Math.atan2(y - t.y, x - t.x) + Math.PI / 2; return clear(solid, t.x + Math.cos(a) * s * (R + 0.03), t.y + Math.sin(a) * s * (R + 0.03), x + Math.cos(a) * s * (R + 0.03), y + Math.sin(a) * s * (R + 0.03)); });
    /* Richtung auf dem kürzesten Weg; near = Abstand, ab dem das Ziel als erreicht gilt. */
    function toward(t, x, y, near, no) {
      if (Math.hypot(x - t.x, y - t.y) < near) return null;
      let d = field(x, y, no), i = at(t.x, t.y); if (d[i] < 0) d = field(x, y);
      if (d[i] < 0) { // auf einem gesperrten Feld (Ecke gestreift): nächstes freies suchen
        const o = [1, -1, MW, -MW, MW + 1, MW - 1, 1 - MW, -1 - MW].map(s => i + s).filter(j => d[j] >= 0).sort((a, b) => d[a] - d[b])[0]; return o === undefined ? t.want : Math.atan2(cy(o) - t.y, cx(o) - t.x);
      }
      let go = i; for (let k = 0, j = i; k < 7 && d[j] > 0; k++) { j = [1, -1, MW, -MW].map(s => j + s).find(q => d[q] === d[j] - 1); if (j === undefined) break; if (k && !need(t, cx(j), cy(j))) break; go = j; }
      return go === i ? Math.atan2(y - t.y, x - t.x) : Math.atan2(cy(go) - t.y, cx(go) - t.x);
    }

    // ---------- Regeln ----------
    const sees = (g, t) => { if (light > 0) return true; const d = Math.hypot(t.x - g.x, t.y - g.y); return !hidden(t) && (d < NEAR || d < REACH && Math.abs(turn(Math.atan2(t.y - g.y, t.x - g.x) - g.a)) < HALF) && clear(vis, g.x, g.y, t.x, t.y); };
    function home(t) { const g = men[guard], e = map.exits.slice().sort((a, b) => Math.hypot(b[0] - g.x, b[1] - g.y) - Math.hypot(a[0] - g.x, a[1] - g.y))[0]; t.x = e[0]; t.y = e[1] + (c.rng() - 0.5); t.vx = t.vy = 0; }
    function lose(t) { for (const i of t.bag) have[i] = true; t.bag = []; t.work = 0; }
    function grab(id, t) {
      c.emit(['boom', f(t.x), f(t.y), 1, id > 100 ? 0 : id]); if (id < 100) c.emit(['hit', f(t.x), f(t.y), id]);
      lose(t); t.jail = JAIL; t.run = false; t.shake = 1.5; caught++; if (caught % 2 === 0 && men[guard].used) { men[guard].used = false; c.emit(['neu', guard]); } m.scores[guard] = (m.scores[guard] || 0) + 10; m.changed();
      t.x = pen()[0] + (id % 3 - 1) * 0.45; t.y = pen()[1] + (id % 2 - 0.5) * 0.5; t.vx = t.vy = 0;
    }
    /* Wer den Käfig berührt, lässt alle heraus. */
    function rescue(id, t) {
      const p = pen(); if (Math.hypot(p[0] - t.x, p[1] - t.y) > FREE) return;
      const mates = thieves().filter(o => men[o].jail > 0 && men[o].jail < JAIL - 1); if (!mates.length) return;
      for (const o of mates) { const q = men[o]; q.jail = 0; q.safe = 2; q.power = 1; q.empty = false; q.x = t.x; q.y = t.y; q.wait = 0; t.got += 10; if (id < 100) m.scores[id] += 10; }
      clues.push({ x: t.x, y: t.y, loud: true }); c.emit(['frei', f(t.x), f(t.y)]); m.changed();
    }
    function finish(won) { // won: Die Diebe haben genug
      if (!won) m.scores[guard] += 20;
      const best = m.ids.filter(id => id !== guard && m.alive.has(id)).sort((a, b) => men[b].got - men[a].got)[0];
      m.winner = won ? best || null : guard; m.phase = 'end'; m.clock = 4; m.dirty = true; map.stolen = won; map.shout = won ? 'The thieves win!' : 'The guard wins!'; m.changed();
    }

    // ---------- Computergegner ----------
    function thinkGuard(t, level) {
      const prey = thieves().map(id => men[id]).filter(q => free(q) && sees(t, q)).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0];
      t.w = level ? 8 : 6; // der leichte Wächter ist langsamer
      if (prey) { t.goal = [prey.x + prey.vx * 0.2 * level, prey.y + prey.vy * 0.2 * level]; t.hot = m.time; t.look = 0; if (Math.hypot(prey.x - t.x, prey.y - t.y) < 2) { t.spin = null; t.want = Math.atan2(t.goal[1] - t.y, t.goal[0] - t.x); return; } }
      else if (clues.length) { const k = clues.filter(q => level !== 1 || q.loud).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0]; if (k && Math.hypot(k.x - t.x, k.y - t.y) < [18, 20, 26][level]) { t.goal = [k.x, k.y]; t.hot = m.time; } }
      clues = [];
      if (level && !t.used && m.time > 20 && m.time - t.hot > 5) t.tapS = 0.15;
      if (t.goal && Math.hypot(t.goal[0] - t.x, t.goal[1] - t.y) < 1.4) { if (t.look < [0, 3, 2][level] && m.time - t.hot < 6) { t.look++; t.want = null; t.spin = t.a + 1.25; return; } t.goal = null; t.look = 0; }
      if (!t.goal) { t.spin = null; const s = map.loot.filter((q, i) => have[i]).concat(map.exits.map(e => [e[0] - 0.5, e[1] - 0.5])); if (level && thieves().some(id => men[id].jail > 0)) for (let k = 0; k < 5; k++) s.push([pen()[0] - 2.5, pen()[1] - 0.5]); const q = s[m.int(0, s.length - 1)]; t.goal = [q[0] + 0.5, q[1] + 0.5]; }
      t.spin = null; t.want = toward(t, t.goal[0], t.goal[1], 1.3);
    }
    function thinkThief(t, level) {
      const w = men[guard], real = Math.hypot(w.x - t.x, w.y - t.y), lit = sees(w, t), open = real < 13 && clear(vis, w.x, w.y, t.x, t.y);
      if (open || real < HEAR[w.loud]) t.seen = { x: w.x, y: w.y, at: m.time }; // Auch der Computer weiß nur, was er sieht oder hört, und merkt es sich kurz
      const g = t.seen && m.time - t.seen.at < 4 ? t.seen : { x: -99, y: -99 }, gap = Math.hypot(g.x - t.x, g.y - t.y);
      const fear = [2.6, 4.2, 4][level], scared = lit && gap < [4, 7.5, 7][level] || gap < fear && (open || level === 2 && gap < 3);
      t.run = false; t.w = 8;
      if (scared) t.flee = [0.5, 0.9, 0.7][level];
      if (t.flee > 0) {
        t.flee -= t.pause; if (level && !t.used && open && gap < 2.6) t.tapS = 0.15;
        const gd = field(g.x, g.y), od = field(t.x, t.y); let best = null, top = -1e9;
        for (let k = 0; k < [5, 12, 26][level]; k++) { const i = m.int(0, MW * MH - 1); if (grid[i] || od[i] < 3 || od[i] > 22) continue; const s = Math.min(18, gd[i]) - od[i] * 0.45 - (gd[i] < od[i] ? 14 : 0) - (clear(vis, g.x, g.y, cx(i), cy(i)) ? 4 : 0); if (s > top) { top = s; best = i; } }
        t.run = level > 0 || gap < 2; if (best !== null) t.want = toward(t, cx(best), cy(best), 0.5, i => Math.hypot(cx(i) - g.x, cy(i) - g.y) < Math.min(gap - 0.5, 3)); return;
      }
      t.w = gap < [5, 9, 12][level] ? [6, SNEAK, SNEAK][level] : 8; // in Hörweite schleichen
      const avoid = level ? i => Math.hypot(cx(i) - g.x, cy(i) - g.y) < Math.min(gap - 0.5, [0, 3, 4.5][level]) : null, od = field(t.x, t.y), left = TIME - m.time;
      if (!level && c.rng() < 0.15) { t.want = null; t.run = false; t.wait = 1; return; } // leichte Gegner bleiben öfter stehen und schauen sich um
      const mate = thieves().some(o => men[o].jail > 2.5 && men[o].jail < JAIL - 1), p = pen();
      if (mate && !big(t) && Math.hypot(p[0] - g.x, p[1] - g.y) > [5, 6, 7][level]) { // Kumpel befreien, wenn der Weg kurz genug ist und kein anderer näher dran ist
        const door = [[-2, 0], [2, 0], [0, -2], [0, 2]].map(q => [p[0] + q[0], p[1] + q[1]]).map(q => [q, od[at(q[0], q[1])]]).filter(q => q[1] >= 0).sort((a, b) => a[1] - b[1])[0];
        const first = !thieves().some(o => men[o] !== t && !men[o].jail && Math.hypot(men[o].x - p[0], men[o].y - p[1]) < Math.hypot(t.x - p[0], t.y - p[1]));
        if (door && first && door[1] < [6, 26, 40][level]) { t.aim = -1; t.want = toward(t, door[0][0], door[0][1], 0.1, avoid); t.run = level > 0 && gap > 14 && t.power > 0.6; return; }
      }
      const exit = map.exits.map(e => [e, od[at(e[0], e[1])] + (Math.hypot(e[0] - g.x, e[1] - g.y) < 6 ? 12 * level : 0)]).sort((a, b) => a[1] - b[1])[0];
      const goal = map.loot.map((q, i) => [i, Math.min(...[1, -1, MW, -MW].map(s => { const v = od[at(q[0] + 0.5, q[1] + 0.5) + s]; return v < 0 ? 999 : v; })), q]).filter(q => have[q[0]] && (q[2][2] !== BIG || level && !t.bag.length && Math.hypot(q[2][0] - g.x, q[2][1] - g.y) > 13 && left > 25) && !thieves().some(o => men[o] !== t && men[o].aim === q[0] && men[o].jail <= 0)).map(q => [...q, q[1] - [3, 0, 0, 0, 6 * level][q[2][2]] + (Math.hypot(q[2][0] - g.x, q[2][1] - g.y) < 7 ? 9 * level : 0)]).sort((a, b) => a[3] - b[3])[0];
      if (full(t) || t.bag.length && (left < exit[1] / 3 + 4 || !goal)) { t.aim = -1; t.want = toward(t, exit[0][0], exit[0][1], 0.5, avoid); t.run = level === 2 && gap > 15 && t.power > 0.5; return; }
      if (!goal) { t.want = null; return; }
      t.aim = goal[0]; t.want = toward(t, goal[2][0] + 0.5, goal[2][1] + 0.5, 1.15, avoid);
      t.run = level > 0 && gap > 16 && t.power > 0.6;
    }

    function move(id, t, dt) {
      const boss = id === guard, bot = id > 100 ? 1 : id in m.bots ? m.bots[id] : -1;
      for (const k of ['grab', 'slow', 'tapS', 'safe']) t[k] = Math.max(0, t[k] - dt);
      if (t.jail > 0) {
        // Am Gitter rütteln: Krach lockt den Wächter weg von den anderen und verkürzt die Strafe um 1 s, höchstens alle 2 s.
        t.shake = Math.max(0, t.shake - dt); if (bot > 0 && !t.shake && c.rng() < dt * 0.25 * bot && Math.hypot(men[guard].x - t.x, men[guard].y - t.y) > 10) t.rattle = true;
        if (t.rattle && !t.shake) { t.shake = 2; t.jail = Math.max(0.05, t.jail - 1); if (Math.hypot(men[guard].x - t.x, men[guard].y - t.y) < KLIRR) clues.push({ x: t.x, y: t.y, loud: true }); c.emit(['gitter', f(t.x), f(t.y), id]); } t.rattle = false;
        if ((t.jail -= dt) <= 0) { t.jail = 0; t.safe = 2; home(t); } return;
      }
      if (bot >= 0 && (t.wait -= dt) <= 0) { t.wait = t.pause = [0.36, 0.22, 0.13][bot] * (0.8 + c.rng() * 0.4); if (boss) thinkGuard(t, bot); else thinkThief(t, bot); }
      if (t.tapS > 0 && !t.used) { t.used = true; t.tapS = 0; if (boss) { light = LIGHT; c.emit(['licht', f(t.x), f(t.y)]); } else { clouds.push({ x: t.x, y: t.y, left: 4.5 }); c.emit(['drop', f(t.x), f(t.y)]); } }
      const going = t.want !== null, fast = !boss && t.run && going && t.power > 0 && !t.empty;
      if (fast) { if ((t.power -= dt / 3.2) <= 0) { t.power = 0; t.empty = true; } } else { t.power = Math.min(1, t.power + dt / 5); if (t.power > 0.25) t.empty = false; }
      t.loud = !going ? 0 : fast ? 3 : t.w > 6 ? 2 : t.w > SNEAK ? 1 : 0;
      let v = boss ? 0.7 + 0.55 * t.w : (fast ? 6.1 : 0.6 + 0.45 * t.w) * (big(t) ? 0.78 : 1 - 0.07 * t.bag.length); if (t.slow > 0 || boss && hidden(t)) v *= 0.45;
      const a = t.want;
      const gx = a === null ? 0 : Math.cos(a) * v, gy = a === null ? 0 : Math.sin(a) * v, k = 1 - Math.exp(-dt * 16);
      t.vx += (gx - t.vx) * k; t.vy += (gy - t.vy) * k; t.x += t.vx * dt; t.y += t.vy * dt;
      const face = a === null ? t.spin : a; if (face != null) t.a = turn(t.a + clamp(turn(face - t.a), -dt * 7.5, dt * 7.5));
      for (const r of solid) { // aus Wänden, Säulen und Sockeln herausschieben
        const px = clamp(t.x, r[0], r[0] + r[2]), py = clamp(t.y, r[1], r[1] + r[3]), dx = t.x - px, dy = t.y - py, d = Math.hypot(dx, dy); if (d >= R) continue;
        if (d > 1e-6) { t.x = px + dx / d * R; t.y = py + dy / d * R; } else { t.x -= t.vx * dt * 1.5; t.y -= t.vy * dt * 1.5; }
      }
      t.x = clamp(t.x, 0.6, MW - 0.6); t.y = clamp(t.y, 0.6, MH - 0.6);
      if (!boss) { steal(id, t, dt); rescue(id, t); }
    }
    function steal(id, t, dt) {
      const i = !full(t) ? map.loot.findIndex((q, k) => have[k] && (q[2] !== BIG || !t.bag.length) && Math.hypot(q[0] + 0.5 - t.x, q[1] + 0.5 - t.y) < 1.45) : -1;
      if (i < 0 || t.want !== null || t.safe > 1) t.work = 0;
      else if ((t.work += dt / [3, 2.2, 2.2, 2.2, 4][map.loot[i][2]]) >= 1) { t.work = 0; have[i] = false; t.bag.push(i); bells.push({ i, x: t.x, y: t.y, left: map.loot[i][2] === BIG ? 0 : LATE }); }
      if (t.bag.length && map.exits.some(e => Math.hypot(e[0] - t.x, e[1] - t.y) < 1.5)) {
        if (full(t) && t.used) { t.used = false; c.emit(['neu', id]); } // voller Sack abgeliefert: neuer Rauch
        for (const k of t.bag) { const w = WORTH[map.loot[k][2]]; out += COUNT[map.loot[k][2]]; t.got += w; if (id < 100) m.scores[id] += w; }
        t.bag = []; c.emit(['pick']); m.changed();
      }
    }

    return {
      first: 7, rounds: n === 2 ? 4 : n, every: 0.05, hold: true,
      setup() {
        guard = m.ids[(m.round - 1) % n]; map = build(m); vis = [...map.walls, ...map.pillars]; solid = [...vis, ...map.loot.map(q => [q[0], q[1], 1, 1]), map.cage];
        grid = Array.from({ length: MW * MH }, (_, i) => solid.some(r => Math.hypot(clamp(cx(i), r[0], r[0] + r[2]) - cx(i), clamp(cy(i), r[1], r[1] + r[3]) - cy(i)) < R));
        have = map.loot.map(() => true); clouds = []; clues = []; bells = []; light = 0; out = 0; caught = 0; men = {};
        npc = Array.from({ length: Math.max(0, TEAM + 1 - n) }, (_, i) => 101 + i);
        const make = (x, y, a) => ({ x, y, a, vx: 0, vy: 0, want: null, run: false, bag: [], got: 0, work: 0, power: 1, empty: false, seen: null, loud: 0, w: 8, jail: 0, safe: 0, grab: 0, slow: 0, tapS: 0, shake: 0, rattle: false, used: false, wait: c.rng() * 0.3, pause: 0.2, goal: null, hot: 0, look: 0, spin: null, flee: 0, aim: -1 });
        men[guard] = make(MW / 2, MH / 2 + 2, 0);
        [...m.ids.filter(id => id !== guard), ...npc].forEach((id, i) => { const e = map.exits[i % 4]; men[id] = make(e[0], e[1], i % 2 ? Math.PI : 0); });
      },
      input(id, a) {
        const t = men[id], live = m.phase === 'play'; if ('d' in a) { t.want = dir(a.d); t.w = Number.isInteger(a.w) ? clamp(a.w, 1, 8) : 8; }
        if (t.jail > 0) { if ((a.b || a.s) && live) t.rattle = true; return; }
        if ('b' in a) { if (id === guard) { if (a.b && live) t.tapS = 0.2; } else t.run = !!a.b && live; }
        if (a.s && live) t.tapS = 0.2;
      },
      sim(dt) {
        if (!m.alive.has(guard)) return finish(true);
        light = Math.max(0, light - dt); for (const b of bells) if ((b.left -= dt) <= 0 && !have[b.i]) { if (map.loot[b.i][2] === BIG || Math.hypot(b.x - men[guard].x, b.y - men[guard].y) < BELL) clues.push({ x: b.x, y: b.y }); c.emit(['alarm']); } bells = bells.filter(b => b.left > 0); clouds = clouds.filter(q => (q.left -= dt) > 0);
        for (const id of m.ids) if (id !== guard && !m.alive.has(id) && men[id].bag.length) lose(men[id]);
        const ids = thieves(), g = men[guard]; move(guard, g, dt); for (const id of ids) move(id, men[id], dt);
        for (const id of ids) {
          const t = men[id]; if (!t.jail && Math.hypot(t.x - g.x, t.y - g.y) < Math.max(HEAR[t.loud], big(t) ? 9 : 0) && c.rng() < dt * 3) clues.push({ x: t.x, y: t.y, loud: true });
          if (free(t) && !hidden(t) && Math.hypot(t.x - g.x, t.y - g.y) < TOUCH && clear(vis, g.x, g.y, t.x, t.y)) { grab(id, t); g.grab = 0.35; g.slow = 0.3; } // Berühren genügt; grab: so lange greifen die Hände im Bild
        }
        if (clues.length > 12) clues = clues.slice(-12);
        if (out >= GOAL) finish(true); else if (m.time >= TIME) finish(false);
      },
      map: () => ({ ...map, guard, goal: GOAL }),
      snap: () => ({
        p: [guard, ...thieves()].map(id => { const t = men[id]; return [id, f(t.x), f(t.y), f(t.a), t.bag.length, (t.jail > 0 ? 2 : 0) + (t.safe > 0 ? 4 : 0) + (t.grab > 0 ? 8 : 0) + (t.used ? 16 : 0) + (big(t) ? 32 : 0) + (t.jail > 0 ? 0 : t.loud * 64), f(id === guard ? t.used ? 0 : 1 : t.power), f(Math.min(1, t.jail > 0 ? t.jail : t.work)), Math.ceil(t.jail)]; }),
        l: have.map(q => q ? 1 : 0).join(''), k: clouds.map(q => [f(q.x), f(q.y), f(q.left)]), z: Math.ceil(TIME - m.time), o: out, e: f(light)
      }),
      get men() { return men; }, get have() { return have; }, get guard() { return guard; }, get museum() { return map; }, get out() { return out; }, get light() { return light; }, sees: (a, b) => sees(men[a], men[b])
    };
  });

  // ---------- Bild ----------
  const NAMES = ['Krone gestohlen!', 'Diamant gestohlen!', 'Vase gestohlen!', 'Maske gestohlen!', 'Der große Schatz ist weg!'], GLOW = ['#ffb01f', '#28e7ff', '#ff3d81', '#ffd05c', '#ffffff'], NEARBY = 9, WARM = '#fff3c4', GREY = '#b9b2e0', H = 11, PX = 36;
  function thing(g, kind, x, y, s) { // s = 1: etwa eine Einheit groß
    g.save(); g.translate(x, y); g.scale(s / 46, s / 46); const p = (...q) => { g.beginPath(); q.forEach(a => g.lineTo(a[0], a[1])); g.fill(); };
    if (kind === 0) { g.fillStyle = '#ffb01f'; p([-18, 14], [-20, -10], [-9, 2], [0, -16], [9, 2], [20, -10], [18, 14]); g.fillStyle = '#ff3d81'; for (const q of [-10, 0, 10]) { g.beginPath(); g.arc(q, 8, 3, 0, 7); g.fill(); } }
    if (kind === 1) { g.fillStyle = '#9ff4ff'; p([-17, -6], [-9, -16], [9, -16], [17, -6], [0, 17]); g.strokeStyle = '#0a6f86'; g.lineWidth = 2; g.beginPath(); g.moveTo(-17, -6); g.lineTo(17, -6); g.moveTo(-6, -6); g.lineTo(0, 16); g.lineTo(6, -6); g.stroke(); }
    if (kind === 2) { g.fillStyle = '#ff7fae'; g.beginPath(); g.moveTo(-8, -17); g.lineTo(8, -17); g.lineTo(5, -9); g.quadraticCurveTo(22, 2, 7, 17); g.lineTo(-7, 17); g.quadraticCurveTo(-22, 2, -5, -9); g.fill(); g.fillStyle = '#fff'; g.fillRect(-12, 0, 24, 4); }
    if (kind === 3) { g.fillStyle = '#ffd05c'; g.beginPath(); g.ellipse(0, 0, 14, 18, 0, 0, 7); g.fill(); g.fillStyle = '#4a2a00'; g.fillRect(-9, -6, 6, 5); g.fillRect(3, -6, 6, 5); g.fillRect(-6, 6, 12, 4); }
    if (kind === BIG) { g.scale(1.55, 1.55); g.fillStyle = '#fff'; p([-17, -6], [-9, -16], [9, -16], [17, -6], [0, 17]); g.fillStyle = '#ff8fd8'; p([-17, -6], [-6, -6], [0, 17]); g.fillStyle = '#8fe9ff'; p([17, -6], [6, -6], [0, 17]); g.fillStyle = '#ffe28a'; p([-9, -16], [9, -16], [6, -6], [-6, -6]); }
    g.restore();
  }
  /* Das ganze Museum als Bild: einmal beleuchtet, einmal dunkel. */
  function paint(m, lit) {
    const c = document.createElement('canvas'); c.width = (MW + 1) * PX; c.height = (MH + 1) * PX; const g = c.getContext('2d'); g.scale(PX, PX); g.translate(0.5, 0.5);
    g.fillStyle = lit ? '#2b2552' : '#0e0c1f'; g.fillRect(0, 0, MW, MH); g.fillStyle = lit ? '#342d63' : '#131028'; for (let y = 0; y < MH; y++) for (let x = y % 2; x < MW; x += 2) g.fillRect(x, y, 1, 1);
    const rug = (x, y, w, h, a, b) => { g.fillStyle = a; g.fillRect(x, y, w, h); g.strokeStyle = b; g.lineWidth = 0.09; g.strokeRect(x + 0.25, y + 0.25, w - 0.5, h - 0.5); };
    rug(RW * 2 + 1.5, RH + 1.5, RW - 3, RH * 2 - 3, lit ? '#5c2456' : '#1c0f25', lit ? '#a8447f' : '#2e1738');
    for (const [x, y] of [[1, 0], [3, 0], [0, 1], [4, 2], [1, 3], [3, 3]]) rug(x * RW + 3.5, y * RH + 1.5, 4, RH - 3, lit ? '#1f4a68' : '#0d1628', lit ? '#3f8fb8' : '#16263f');
    for (const e of m.exits) { const l = e[0] < MW / 2; g.fillStyle = lit ? 'rgba(198,255,61,.3)' : 'rgba(198,255,61,.16)'; g.fillRect(l ? 0.2 : MW - 2.2, e[1] - 1.5, 2, 3); }
    for (const w of m.walls) { g.fillStyle = lit ? '#4a3f8a' : '#1d183b'; g.strokeStyle = lit ? '#a56bff' : '#45387f'; g.lineWidth = lit ? 0.06 : 0.045; g.fillRect(...w); g.strokeRect(...w); }
    // Gemälde an den oberen Wänden
    for (const w of m.walls) if (w[2] > 3) for (let x = Math.ceil(w[0]) + 1, i = 0; x < w[0] + w[2] - 2; x += 4, i++) if (w[1] < MH - 1) { g.fillStyle = lit ? ['#ff3d81', '#28e7ff', '#ffb01f', '#c6ff3d'][(x + i) % 4] : '#221c44'; g.fillRect(x, w[1] + 0.42, 1.5, 0.26); g.strokeStyle = lit ? '#ffb01f' : '#372d64'; g.lineWidth = 0.04; g.strokeRect(x, w[1] + 0.42, 1.5, 0.26); }
    for (const p of m.pillars) { g.fillStyle = lit ? '#5a4fa0' : '#1d183b'; g.strokeStyle = lit ? '#c9b8ff' : '#45387f'; g.lineWidth = 0.06; g.beginPath(); g.arc(p[0] + 0.5, p[1] + 0.5, 0.52, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.arc(p[0] + 0.5, p[1] + 0.5, 0.3, 0, 7); g.stroke(); }
    for (const q of m.loot) { g.fillStyle = lit ? '#3c3370' : '#17132f'; g.strokeStyle = lit ? '#d9ccff' : '#45387f'; g.lineWidth = 0.05; g.beginPath(); g.roundRect(q[0], q[1], 1, 1, 0.14); g.fill(); g.stroke(); }
    for (const e of m.exits) { const x = e[0] < MW / 2 ? 0.1 : MW - 0.1; Looks.neon(g, '#c6ff3d', 0.12, () => { g.moveTo(x, e[1] - 1.5); g.lineTo(x, e[1] + 1.5); }); }
    return c;
  }
  /* Sichtbare Fläche von (x, y) aus, Winkel a - h bis a + h. */
  function area(rects, x, y, a, h, far) {
    const near = rects.filter(r => Math.hypot(clamp(x, r[0], r[0] + r[2]) - x, clamp(y, r[1], r[1] + r[3]) - y) < far), at = [], n = Math.ceil(h * 2 / 0.09); for (let i = 0; i <= n; i++) at.push(-h + 2 * h * i / n);
    for (const r of near) for (const [px, py] of [[r[0], r[1]], [r[0] + r[2], r[1]], [r[0], r[1] + r[3]], [r[0] + r[2], r[1] + r[3]]]) { const d = turn(Math.atan2(py - y, px - x) - a); for (const e of [-0.0005, 0.0005]) if (Math.abs(d + e) < h) at.push(d + e); }
    return at.sort((p, q) => p - q).map(d => { const dx = Math.cos(a + d), dy = Math.sin(a + d); let t = far; for (const r of near) t = Math.min(t, enter(x, y, dx, dy, r) + 0.3); t = Math.min(t, far); return [x + dx * t, y + dy * t]; });
  }
  const trace = (g, pts, x, y) => { g.beginPath(); if (x !== undefined) g.moveTo(x, y); for (const p of pts) g.lineTo(p[0], p[1]); g.closePath(); };
  function thief(g, x, y, a, col, bag, t) {
    g.save(); g.translate(x, y); Looks.halo(g, 0, 0, 1.2, col, 0.5); g.rotate(a); g.lineWidth = 0.09;
    if (bag) { g.fillStyle = '#6b4a2a'; g.strokeStyle = '#c99a5c'; g.lineWidth = 0.05; g.beginPath(); g.arc(-0.42, 0, 0.18 + bag * 0.07, 0, 7); g.fill(); g.stroke(); g.lineWidth = 0.09; }
    g.fillStyle = '#0a0916'; g.strokeStyle = col; g.beginPath(); g.arc(0, 0, 0.4, 0, 7); g.fill(); g.stroke(); g.fillStyle = col; g.fillRect(0.04, -0.33, 0.19, 0.66); g.fillStyle = '#fff'; g.beginPath(); g.arc(0.16, -0.14, 0.08, 0, 7); g.arc(0.16, 0.14, 0.08, 0, 7); g.fill();
    g.fillStyle = col; const s = Math.sin(t / 70) * 0.09; for (const q of [-1, 1]) { g.beginPath(); g.arc(0.24 + s * q, q * 0.43, 0.12, 0, 7); g.fill(); } g.restore();
  }
  function watch(g, x, y, a, grab, col) {
    g.save(); g.translate(x, y); Looks.halo(g, 0, 0, 1.4, WARM, 0.5); g.rotate(a); g.lineWidth = 0.09; g.fillStyle = '#14204a'; g.strokeStyle = '#f4f4ff'; g.beginPath(); g.arc(0, 0, 0.45, 0, 7); g.fill(); g.stroke();
    g.fillStyle = col; g.beginPath(); g.arc(-0.03, 0, 0.3, 0, 7); g.fill(); g.fillStyle = '#0a0916'; g.beginPath(); g.arc(0.03, 0, 0.33, -0.95, 0.95); g.fill(); g.fillStyle = '#ffb01f'; g.beginPath(); g.arc(-0.07, 0, 0.1, 0, 7); g.fill();
    g.fillStyle = '#ddd'; g.fillRect(0.32, 0.24, 0.42, 0.19); g.fillStyle = WARM; g.fillRect(0.7, 0.19, 0.12, 0.29); g.fillStyle = '#f4f4ff'; const q = grab ? 0.95 : 0.3; g.beginPath(); g.arc(q, -0.38, 0.15, 0, 7); g.fill(); if (grab) { g.beginPath(); g.arc(q, 0.3, 0.15, 0, 7); g.fill(); } g.restore();
  }

  /* Strahlen um den großen Schatz, auch im Dunkeln zu sehen. */
  function shine(g, x, y, T) { Looks.halo(g, x, y, 1.9 + 0.3 * Math.sin(T / 130), '#ffffff', 0.7); g.save(); g.translate(x, y); g.rotate(T / 900); g.fillStyle = '#fff'; g.globalAlpha = 0.55 + 0.4 * Math.sin(T / 90); for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(0.55, -0.07); g.lineTo(1.25, 0); g.lineTo(0.55, 0.07); g.fill(); } g.restore(); }
  function bars(g, q, shut, T) { g.fillStyle = 'rgba(255,127,174,.12)'; g.fillRect(...q); Looks.neon(g, shut ? '#ff7fae' : '#6d4a78', shut ? 0.1 + 0.03 * Math.sin(T / 150) : 0.06, () => { g.rect(...q); for (const d of [0.5, 1, 1.5]) { g.moveTo(q[0] + d, q[1]); g.lineTo(q[0] + d, q[1] + 2); } }); }

  const client = {
    W: 24, H, full: true, delay: 60, angle: 3, control: 'stick', pace: true, button: 'tempo', extra: [['s', 'rauch']], edge: '#ffb01f', open: true, quer: true,
    hint: S => S.map.guard === S.you ? 'Du bist der Wächter: Berühre die Diebe, um sie zu fangen!' : S.map.ids.includes(S.you) ? 'Du bist Dieb: Beute zum grünen Ausgang, leise schleichen!' : 'Du schaust zu',
    label: (S, p) => p[0] === S.map.guard ? 'lampe' : p[5] & 2 ? 'gitter' : 'tempo', still: ['gitter', 'neu'],
    onEvent(S, e) {
      if (e[0] === 'neu') { if (e[1] === S.you) { S.frisch = performance.now(); playSound('dran'); Native.vibrate(40); } return; }
      if (e[0] !== 'gitter' || !S || !S.old) return; const now = performance.now(), me = S.old.find(p => p[0] === S.you), d = me ? Math.hypot(e[1] - me[1], e[2] - me[2]) : 0; if (d > KLIRR && S.map.alive.includes(S.you)) return;
      playSound('gitter', 0.3 + 0.7 * (1 - d / KLIRR)); (S.noise = S.noise || []).push({ id: e[3], x: e[1], y: e[2], at: now, r: KLIRR, v: 13, l: 3 }); S.klirr = now; if (e[3] === S.you) Native.vibrate(60);
    },
    more: (S, p) => ({ s: [p[0] === S.map.guard ? '' : 'rauch', !!(p[5] & 16)] }),
    energy: (S, p) => clamp(p[6], 0, 1),
    outcome: S => S.map.stolen ? ['Die Diebe gewinnen!', '#c6ff3d'] : ['Der Wächter gewinnt!', '#ffb01f'],
    onMap(S) { if (!S.lit) { S.lit = paint(S.map, true); S.dark = paint(S.map, false); S.vis = [...S.map.walls, ...S.map.pillars]; } },
    onSnap(S, s) {
      const old = S.loot, now = performance.now(); S.loot = s.l; S.noise = S.noise || [];
      if (old) for (let i = 0; i < s.l.length; i++) if (old[i] === '1' && s.l[i] === '0') { const q = S.map.loot[i]; (S.gone = S.gone || {})[i] = { x: q[0] + 0.5, y: q[1] + 0.5, k: q[2], at: now + (q[2] === BIG ? 0 : LATE * 1000) }; }
      for (const i in S.gone) if (s.l[i] === '1') delete S.gone[i]; else if (S.gone[i].at <= now) { S.alarm = S.gone[i]; delete S.gone[i]; }
      const mine = s.p.find(p => p[0] === S.you), was = (S.old || []).filter(p => p[5] & 2 && p[8] > 1), out = was.filter(p => s.p.some(q => q[0] === p[0] && !(q[5] & 2)));
      if (mine && S.old && mine[0] !== S.map.guard) { const q = S.old.find(p => p[0] === S.you); if (q && mine[4] > q[4]) { playSound('pick'); Native.vibrate(40); } }
      if (out.length) S.freed = { me: out.some(p => p[0] === S.you), at: now };
      S.old = s.p;
      /* Geräusche: Jeder hört nur, was bis zu ihm trägt. Kreise gibt es sparsam: selten, klein und nie von anderen Dieben, die man ohnehin nicht fürchtet. */
      const spy = !mine || !S.map.alive.includes(S.you), S0 = S.step = S.step || {}, S1 = S.ring = S.ring || {}, chef = !!mine && mine[0] === S.map.guard, far = (x, y) => mine ? Math.hypot(x - mine[1], y - mine[2]) : 0;
      for (const p of s.p) {
        const l = p[5] >> 6, d = far(p[1], p[2]); if (!l || now - (S0[p[0]] || 0) < [0, 560, 420, 300][l] || !spy && d > HEAR[l]) continue;
        S0[p[0]] = now; const boot = p[0] === S.map.guard, own = p === mine; if (!spy) playSound(boot ? 'stiefel' : 'schritt', own ? 0.12 * l : 0.35 + 0.65 * (1 - d / HEAR[l]));
        if (spy || !own && !chef && !boot || now - (S1[p[0]] || 0) < (own ? 2400 : 1500)) continue;
        // Ist die Quelle nicht im Bild, läuft der Kreis bis zum Hörer, sonst bleibt er klein.
        const weit = !own && (Math.abs(p[1] - mine[1]) > 11 || Math.abs(p[2] - mine[2]) > 5); S1[p[0]] = now; S.noise.push({ id: p[0], x: p[1], y: p[2], at: now, r: own ? 0.8 + l * 0.5 : weit ? HEAR[l] : 1.5 + l, v: own ? 2.5 : weit ? 11 : 4.5, l, boot, zart: own ? 0.25 : 0.45 });
      }
      if (S.alarm && S.alarm !== S.rang) { S.rang = S.alarm; const q = S.alarm, r = q.k === BIG ? 70 : BELL; if (spy || far(q.x, q.y) < r) S.noise.push({ id: 0, x: q.x, y: q.y, at: now, r, v: q.k === BIG ? 28 : 13, l: 3 }); }
      S.noise = S.noise.filter(q => (now - q.at) / 1000 * q.v < q.r);
    },
    draw(g, S) {
      const s = S.snap, m = S.map, W = client.W, G = s.p.find(p => p[0] === m.guard), me = s.p.find(p => p[0] === S.you), boss = me === G && !!G, spy = !me || !m.alive.includes(S.you), T = S.t, all = s.e > 0 || spy || m.phase === 'end';
      const col = id => id > 100 ? GREY : S.color(id), over = m.phase === 'end' || spy || boss && s.e > 0; // over: ganzes Museum zeigen
      const zoom = over ? Math.min(W / (MW + 1), (H - 0.9) / (MH + 1)) : 1, aim = me || G;
      let tx = MW / 2, ty = MH / 2 - (over ? 0.45 / zoom : 0); if (!over && aim) { const pad = boss ? 1.6 : 0.8; tx = clamp(aim[1] + Math.cos(aim[3]) * pad, Math.min(MW / 2, W / 2 - 4), Math.max(MW / 2, MW - W / 2 + 6)); ty = clamp(aim[2] + Math.sin(aim[3]) * pad * 0.6, H / 2 - 1.2, MH - H / 2 + 0.8); }
      const V = S.cam = S.cam || { x: tx, y: ty, z: zoom, t: T }, dt = Math.min(0.1, (T - V.t) / 1000), e = 1 - Math.exp(-dt * 5); V.t = T; if (Math.hypot(tx - V.x, ty - V.y) > 14 && !over && V.z > 0.9) { V.x = tx; V.y = ty; } V.x += (tx - V.x) * e; V.y += (ty - V.y) * e; V.z += (zoom - V.z) * e;
      const k = V.z; S.view = { k, x: W / 2 - V.x * k, y: H / 2 - V.y * k }; const X = x => S.view.x + x * k, Y = y => S.view.y + y * k;
      const board = lit => { g.drawImage(lit ? S.lit : S.dark, -0.5, -0.5, MW + 1, MH + 1); m.loot.forEach((q, i) => { const x = q[0] + 0.5, y = q[1] + 0.5; if (s.l[i] === '1' || boss && S.gone && S.gone[i]) { if (lit) Looks.halo(g, x, y, 1.1, GLOW[q[2]], 0.6); g.globalAlpha = lit ? 1 : 0.5; thing(g, q[2], x, y, 1); g.globalAlpha = 1; } else { g.strokeStyle = lit ? '#ff5a3d' : 'rgba(255,90,61,.5)'; g.lineWidth = 0.05; g.setLineDash([0.14, 0.12]); g.strokeRect(q[0] + 0.2, q[1] + 0.2, 0.6, 0.6); g.setLineDash([]); } }); };
      const folk = () => { for (const p of s.p) if (p[0] !== m.guard && !(p[5] & 2)) { if (p[5] & 4 && Math.floor(T / 90) % 2) g.globalAlpha = 0.4; thief(g, p[1], p[2], p[3], col(p[0]), p[4], T + p[0] * 50); g.globalAlpha = 1; } };
      g.fillStyle = '#07060f'; g.fillRect(-1, -1, W + 2, H + 2); g.save(); g.translate(S.view.x, S.view.y); g.scale(k, k);
      // Hinter Wänden sehen Diebe den Wächter nur, wenn man ihn hört.
      const heard = !!G && (boss || all || !me || G[5] >> 6 && Math.hypot(G[1] - me[1], G[2] - me[2]) < HEAR[G[5] >> 6] || clear(S.vis, me[1], me[2], G[1], G[2])); S.gsee = clamp((S.gsee === undefined ? 1 : S.gsee) + (heard ? dt * 6 : -dt * 3), 0, 1);
      const cone = G && S.gsee > 0 && area(S.vis, G[1], G[2], G[3], HALF, REACH);
      board(all); const shut = s.p.some(p => p[5] & 2); if (s.l[0] === '1') shine(g, m.loot[0][0] + 0.5, m.loot[0][1] + 0.5, T);
      if (!all && me && !(me[5] & 2)) { // eigene Umgebung
        const r = boss ? NEAR : 5.4; g.save(); trace(g, area(S.vis, me[1], me[2], 0, Math.PI, r)); g.clip(); board(true);
        if (boss) folk(); else { const q = g.createRadialGradient(me[1], me[2], r * 0.35, me[1], me[2], r); q.addColorStop(0, 'rgba(14,12,31,.25)'); q.addColorStop(1, 'rgba(14,12,31,.97)'); g.fillStyle = q; g.fillRect(me[1] - r - 1, me[2] - r - 1, 2 * r + 2, 2 * r + 2); } g.restore();
      }
      if (cone) {
        if (!all && S.gsee > 0.5) { g.save(); trace(g, cone, G[1], G[2]); g.clip(); board(true); if (boss) folk(); g.restore(); }
        g.save(); trace(g, cone, G[1], G[2]); const q = g.createRadialGradient(G[1], G[2], 0.4, G[1], G[2], REACH); q.addColorStop(0, WARM); q.addColorStop(0.6, 'rgba(255,224,138,.5)'); q.addColorStop(1, 'rgba(255,224,138,0)'); g.globalAlpha = 0.42 * S.gsee; g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.fill(); g.restore();
      }
      if (all || !boss) folk();
      for (const p of s.p) if (p[5] & 2) thief(g, p[1], p[2], p[3], col(p[0]), 0, 0);
      const ruck = S.klirr && T - S.klirr < 350 ? Math.sin(T / 18) * 0.07 : 0; g.save(); g.translate(ruck, 0); bars(g, m.cage, shut, T); g.restore();
      for (const p of s.p) if (p[5] & 32) shine(g, p[1], p[2], T);
      if (over && k < 0.6) for (const p of s.p) if (p[0] !== m.guard && !(p[5] & 2)) Looks.neon(g, col(p[0]), 0.16, () => g.arc(p[1], p[2], 1.1, 0, 7));
      if (S.alarm && T - S.alarm.at < 2500) Looks.halo(g, S.alarm.x, S.alarm.y, 2.4, '#ff3d3d', 0.5 + 0.4 * Math.sin(T / 70));
      for (const q of S.noise || []) { // ein dünner Kreis, der sich ausbreitet und dabei verblasst
        const d = (T - q.at) / 1000 * q.v; if (d < 0.45 || d > q.r) continue; g.save(); g.strokeStyle = q.boot ? WARM : q.id ? col(q.id) : '#ff3d3d'; if (q.boot) g.setLineDash([0.55, 0.35]); // Stiefel des Wächters: gestrichelt
        g.globalAlpha = (1 - d / q.r) * (q.zart || 0.5); g.lineWidth = 0.07; g.beginPath(); g.arc(q.x, q.y, d, 0, 7); g.stroke(); g.restore();
      }
      for (const q of s.k) { g.globalAlpha = Math.min(1, q[2]) * (boss ? 1 : 0.42); for (let i = 0; i < 9; i++) { const a = i * 2.4 + T / 2600, r = i ? SMOKE * 0.55 : 0; g.fillStyle = i % 2 ? '#4b4470' : '#5d5688'; g.beginPath(); g.arc(q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r, SMOKE * 0.5, 0, 7); g.fill(); } g.globalAlpha = 1; }
      if (G && S.gsee > 0) { g.globalAlpha = S.gsee; watch(g, G[1], G[2], G[3], G[5] & 8, col(G[0])); g.globalAlpha = 1; }
      if (me && !boss && me[7] > 0 && !(me[5] & 2)) { const i = m.loot.findIndex((q, n) => s.l[n] === '1' && Math.hypot(q[0] + 0.5 - me[1], q[1] + 0.5 - me[2]) < 1.6); if (i >= 0) Looks.neon(g, '#ffb01f', 0.1, () => g.arc(m.loot[i][0] + 0.5, m.loot[i][1] + 0.5, 0.85, -Math.PI / 2, -Math.PI / 2 + me[7] * 6.283)); }
      g.restore();
      // Namen und Zeiger
      for (const p of s.p) { if (p[5] & 2 || boss && p !== G && !all || p === G && S.gsee < 0.5 || k < 0.6 && p !== me) continue; if (p[0] > 100) S.text('Gauner', X(p[1]), Y(p[2]) - 0.75, 0.32, GREY); else S.tag(p[0], X(p[1]), Y(p[2]) - 0.8); }
      const point = (x, y, c, size) => { const px = X(x), py = Y(y), ax = clamp(px, 4.4, W - 4.6), ay = clamp(py, 1.6, H - 0.8); if (Math.hypot(px - ax, py - ay) < 0.7) return; const a = Math.atan2(py - ay, px - ax); Looks.halo(g, ax, ay, size * 1.6, c, 0.6); g.save(); g.translate(ax, ay); g.rotate(a); g.scale(size, size); g.fillStyle = c; g.beginPath(); g.moveTo(0.6, 0); g.lineTo(-0.35, -0.45); g.lineTo(-0.1, 0); g.lineTo(-0.35, 0.45); g.fill(); g.restore(); };
      if (m.phase === 'play' && me && !over && !(me[5] & 2)) {
        if (boss) { /* keine Pfeile: Der Wächter muss hören und suchen */ }
        else if (me[4]) { if (shut) point(m.cage[0] + 1, m.cage[1] + 1, '#ff7fae', 0.7); const x = m.exits.slice().sort((a, b) => Math.hypot(a[0] - me[1], a[1] - me[2]) - Math.hypot(b[0] - me[1], b[1] - me[2]))[0]; point(x[0], x[1], '#c6ff3d', 1); }
        else { if (shut) point(m.cage[0] + 1, m.cage[1] + 1, '#ff7fae', 0.7); const near = m.loot.filter((q, i) => s.l[i] === '1').sort((a, b) => Math.hypot(a[0] - me[1], a[1] - me[2]) - Math.hypot(b[0] - me[1], b[1] - me[2]))[0]; if (near) point(near[0] + 0.5, near[1] + 0.5, '#ffb01f', 0.7); }
        const far = G ? Math.hypot(G[1] - me[1], G[2] - me[2]) : 99; if (!boss && (far < NEARBY && G[5] >> 6 || far < 2.5)) { // Schleicht der Wächter, bleibt es still. Herzklopfen: je näher der Wächter, desto schneller
          const gap = 300 + 700 * far / NEARBY; if (T - (S.beat || 0) > gap) { S.beat = T; playSound('herz'); Native.vibrate(far < 5 ? 35 : 20); }
          g.save(); g.strokeStyle = '#ff3d3d'; g.lineWidth = 0.34; g.globalAlpha = (1 - far / NEARBY) * Math.max(0.3, 1 - (T - S.beat) / 350); g.strokeRect(0, 0, W, H); g.restore(); }
      }
      // Kopfzeile
      g.fillStyle = 'rgba(7,6,15,.8)'; g.fillRect(0, 0, W, 0.95); const role = boss ? 'Wächter' : me ? 'Dieb' : ''; S.text(role, 2.2, 0.5, 0.52, boss ? '#ffb01f' : '#c6ff3d'); const sec = Math.max(0, s.z); S.text(Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'), W / 2, 0.5, 0.66, sec <= 10 && sec % 2 ? '#ff5a3d' : '#fff');
      const part = Math.min(1, s.o / m.goal); thing(g, 1, W - 7.6, 0.48, 0.7); g.fillStyle = '#2a2350'; g.beginPath(); g.roundRect(W - 7, 0.27, 4.6, 0.42, 0.2); g.fill(); if (part) { g.fillStyle = '#c6ff3d'; g.beginPath(); g.roundRect(W - 7, 0.27, 4.6 * part, 0.42, Math.min(0.2, 2.3 * part)); g.fill(); } S.text(Math.min(s.o, m.goal) + '/' + m.goal, W - 1.25, 0.5, 0.45, '#fff');
      if (m.phase !== 'play' || !me) return;
      const say = (t, c, bg) => { const w = t.length * 0.36 + 0.8; g.fillStyle = bg || 'rgba(7,6,15,.8)'; g.beginPath(); g.roundRect(W / 2 - w / 2, 1.15, w, 0.85, 0.15); g.fill(); S.text(t, W / 2, 1.59, 0.52, c); };
      if (me[5] & 2) say('Rüttel am Käfig! Frei in ' + me[8], '#ff7a6a');
      else if (S.frisch && T - S.frisch < 2000) say(boss ? 'Das Licht geht wieder!' : 'Neuer Rauch!', '#c6ff3d');
      else if (S.freed && T - S.freed.at < 2200) say(boss ? 'Käfig aufgebrochen!' : S.freed.me ? 'Du bist befreit, lauf!' : 'Befreit!', boss ? '#fff' : '#c6ff3d', boss ? '#e02f3f' : undefined);
      else if (s.e > 0) say('Licht an!', '#07060f', WARM);
      else if ((boss || S.alarm && S.alarm.k === BIG) && S.alarm && T - S.alarm.at < 2200) say(NAMES[S.alarm.k], '#fff', '#e02f3f');
      else if (boss && s.z > TIME - 8) say('Berühre die Diebe, um sie zu fangen!', '#ffb01f');
      else if (!boss && me[5] & 32) say('Du hast den Schatz! Raus hier!', '#c6ff3d');
      else if (!boss && me[4] >= FULL) say('Sack voll, ab zum Ausgang!', '#c6ff3d');
      else if (!boss && shut) say('Berühr den Käfig, dann ist er offen', '#ff9fc4');
      else if (!boss && !me[4] && !s.o && s.z > TIME - 12) say('Bleib neben Beute stehen zum Klauen', '#ffb01f');
    },
    thumb(g) {
      g.fillStyle = '#0e0c1f'; g.fillRect(-20, -10, 360, 140); g.fillStyle = '#131028'; for (let y = 0; y < 5; y++) for (let x = y % 2; x < 14; x += 2) g.fillRect(-20 + x * 28, -10 + y * 28, 28, 28);
      const q = g.createRadialGradient(60, 66, 5, 60, 66, 230); q.addColorStop(0, 'rgba(255,243,196,.75)'); q.addColorStop(1, 'rgba(255,224,138,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(60, 66); g.lineTo(290, -30); g.lineTo(290, 116); g.fill();
      Looks.halo(g, 250, 88, 40, '#28e7ff', 0.7); thing(g, 1, 250, 88, 44);
      g.save(); g.translate(60, 66); g.scale(48, 48); watch(g, 0, 0, -0.15, false, '#4d8dff'); g.restore(); g.save(); g.translate(182, 44); g.scale(44, 44); thief(g, 0, 0, 0.5, '#c6ff3d', 2, 0); g.restore();
    }
  };
  (root.Games = root.Games || {}).diebe = { name: 'Diebe im Museum', info: 'Klau im Dunkeln, einer ist Wächter', max: 4, create, client };
})(globalThis);
