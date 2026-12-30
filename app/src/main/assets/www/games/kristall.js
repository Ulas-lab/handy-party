/* Kristall-Bande in drei Spielarten. Freie Plätze übernimmt der Computer.
   kristall: zwei gegen zwei, wer zehn Kristalle zwölf Sekunden lang behält, gewinnt.
   ball: zwei gegen zwei, drei Tore gewinnen. solo: jeder gegen jeden mit drei Leben, der Nebel wird enger. */
(function (root) {
  'use strict';
  const { f, turn, dir, clamp } = Kit;
  const NX = 34, NY = 21, R = 0.38, GOAL = 10, HOLD = 12, TIME = 120, BACK = 4, MX = NX / 2, MY = NY / 2, CHARGE = 4200,
    STILL = 3, DUO = 3, TOR = 2, TORE = 3, LEBEN = 3, STARK = 400; // stilles Sitzen im Gras, Zeit für das Team-Super, halbe Torbreite, Tore zum Sieg, Leben, Kraft je Stern
  const GUT = '#38f08a', BOES = '#ff4058', LILA = '#b06bff', GOLD = '#ffb01f';
  /* v Tempo in Feldern je Sekunde, lade Sekunden je Schuss, weit Reichweite, tief Schaden */
  const HELD = [
    { name: 'Wumms', tip: 'Axt-Wirbel aus der Nähe', gross: 'Rammt durch Wände', col: '#c6ff3d', hp: 5600, v: 4.6, lade: 1.0, weit: 2.1, tief: 1000, pause: 0.4 },
    { name: 'Blitza', tip: 'Trifft von ganz weit', gross: 'Strahl durch alles', col: '#28e7ff', hp: 2900, v: 4.4, lade: 1.5, weit: 9.5, tief: 1050, pause: 0.5 },
    { name: 'Bombo', tip: 'Wirft über Mauern', gross: 'Riesenbombe', col: '#ff3d81', hp: 3700, v: 4.3, lade: 1.5, weit: 6.6, tief: 950, pause: 0.5 },
    { name: 'Dotti', tip: 'Schuss heilt Freunde', gross: 'Heilkreis fürs Team', col: '#ffb01f', hp: 3400, v: 4.9, lade: 1.0, weit: 7.5, tief: 820, pause: 0.4 }
  ];
  /* Linke obere Hälfte bis zur Mittelreihe, der Rest ist gespiegelt: gleiche Chancen für beide. # Wand, k Kiste, b Busch, w Wasser, t Tor, das zur Halbzeit aufgeht. event: was zur Halbzeit passiert */
  const KARTEN = [
    { name: 'Neon-Platz', tip: 'Wer im Gras lauert, verrät sich!', event: 'Kristallregen!', half: ['.................', '..bb......##.....', '..bbbb....#.....b', '..bbbb....#.....b', '...............bb', '.##....k.........', '.#....bbb.....ww.', '......bbb..#.....', '...k.......#.....', '....bbb..........', '....bbbk.........'] },
    { name: 'Dschungel', tip: 'Zur Halbzeit wächst das Gras!', event: 'Das Gras wächst!', half: ['bb...............', 'bbb....###.....bb', 'b......##......bb', '....bb...........', '...bbb....www....', '##........w......', '##........w......', '#....bb........bb', '.....bbbb........', '...#..b..........', '...#.............'] },
    { name: 'Alte Fabrik', tip: 'Zur Halbzeit gehen die Tore auf!', event: 'Die Tore gehen auf!', half: ['.................', '..##....kk.......', '..#..........##tt', '.......bb........', '.......bb..#.....', '.k.........#...bb', '.##.....k........', '.##.....k........', '........t........', '....bbb.t........', '....bbb..........'] }
  ];
  const karte = i => { const h = KARTEN[i].half; return [...h, ...h.slice(0, -1).reverse()].map(z => z + [...z].reverse().join('')); };

  const bauart = art => c => Match(c, m => {
    const solo = art === 'solo', balls = art === 'ball', stein = art === 'kristall', HALB = TIME - (stein ? 60 : balls ? 35 : 30); // HALB: Restzeit, bei der sich die Karte verändert
    let men, grid, shots, gems, zones, crates, count, hold, left, spawn, nr, uid = 1, result, first = m.int(0, 2), ready, sterne, regen, tropf, passiert, ball, tore, anstoss, verl, nebel;
    const wahl = {}, held = {}, humans = m.ids.filter(id => !(id in m.bots)), npcLevel = Math.max(...m.ids.map(id => id in m.bots ? m.bots[id] : -1), -1);
    let mode = humans.length === 2 ? 1 : 2; // zu zweit: 1 zusammen, 2 gegeneinander
    const tile = (x, y) => x < 0 || y < 0 || x >= NX || y >= NY ? 'X' : grid[Math.floor(y)][Math.floor(x)], solid = q => q === '#' || q === 'k' || q === 'w' || q === 't' || q === 'X', wall = q => q === '#' || q === 'k' || q === 't' || q === 'X', maxhp = t => HELD[t.hero].hp + STARK * t.stark;
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), all = () => Object.values(men), foes = t => all().filter(o => o.team !== t.team && !o.dead), mates = t => all().filter(o => o.team === t.team && o !== t && !o.dead);
    const bush = t => tile(t.x, t.y) === 'b', visible = (team, o) => !o.dead && (!bush(o) || o.seen > 0 || all().some(q => q.team === team && !q.dead && dist(q, o) < 2.3)), ahnt = o => !o.dead && bush(o) && o.still > STILL; // Glühwürmchen verraten, wer lange still im Gras sitzt
    const level = id => id in m.bots ? m.bots[id] : id > 100 ? npcLevel < 0 ? 1 : npcLevel : m.alive.has(id) ? -1 : 1;
    const touch = (x, y, r, stop) => { for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) if (stop(tile(i, j)) && Math.hypot(x - clamp(x, i, i + 1), y - clamp(y, j, j + 1)) < r) return true; return false; };
    const line = (a, b, r, stop) => { const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / 0.25); for (let i = 1; i < n; i++) if (touch(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, r, stop)) return false; return true; };
    const free = (x, y) => { for (let r = 0; r < 6; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!solid(tile(Math.floor(x) + i, Math.floor(y) + j))) return { x: Math.floor(x) + i + 0.5, y: Math.floor(y) + j + 0.5 }; return { x: MX, y: MY }; };

    /* Wer mit wem: zu dritt und zu viert wechselt der Partner jede Runde. */
    function teams() { const l = m.ids.slice(); for (let k = 101; l.length < 4; k++) l.push(k); if (solo) return l.map((id, i) => [id, (i + m.round) % 4]); const mate = l[m.ids.length === 2 ? mode : (m.round - 1) % 3 + 1]; return l.map(id => [id, id === l[0] || id === mate ? 0 : 1]); }
    function line_up() {
      const list = teams(), used = [[], [], [], []]; men = {};
      for (const [id, team] of list) {
        if (wahl[id] === undefined || level(id) >= 0) { let h = m.int(0, 3); while (used[team].includes(h)) h = (h + 1) % 4; if (level(id) >= 0 && !ready.has(-1)) wahl[id] = h; else if (wahl[id] === undefined) wahl[id] = h; }
        used[team].push(wahl[id]);
        const k = used[team].length, t = men[id] = { id, team, hero: wahl[id], kr: 0, want: held[id] === undefined ? null : held[id], fire: false, tap: false, sup: false, goal: null, wait: c.rng() * 0.3, side: 1, superAt: -9, stark: 0, leben: LEBEN, raus: false, gift: 0, home: solo ? free(team % 2 ? NX - 4.5 : 4.5, team === 1 || team === 2 ? NY - 3.5 : 3.5) : free(team ? NX - 2.5 : 2.5, k === 1 ? MY - 1 : MY + 1) };
        place(t); t.safe = 0;
      }
      ready.add(-1); // Helden der Computer stehen für diese Runde fest
    }
    function place(t) { let p = t.home; if (solo && nebel < 21) { const d = dist(t.home, { x: MX, y: MY }), k = Math.min(1, Math.max(0, nebel - 2) / d); p = free(MX + (t.home.x - MX) * k, MY + (t.home.y - MY) * k); }
      Object.assign(t, { x: p.x, y: p.y, vx: 0, vy: 0, a: p.x > MX ? Math.PI : 0, hp: maxhp(t), still: 0, wurf: 0, ammo: 3, cool: 0, face: 0, power: t.power || 0, dead: 0, safe: 2, seen: 0, calm: 9, dash: 0, kx: 0, ky: 0, err: 0 }); }

    // ---------- Treffer ----------
    function smash(x, y, r, hard) {
      let any = false; for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) {
        const q = tile(i, j); if (q !== 'k' && !(hard && (q === '#' || q === 't')) || Math.hypot(x - clamp(x, i, i + 1), y - clamp(y, j, j + 1)) > r) continue;
        const key = j * NX + i; if (!hard && (crates[key] = (crates[key] || 0) + 1) < 2) { c.emit(['clang', i + 0.5, j + 0.5]); continue; }
        grid[j][i] = '.'; any = true; c.emit(['bruch', i + 0.5, j + 0.5, q === 'k' ? 0 : 1]); if (solo && q === 'k') stern(i + 0.5, j + 0.5);
      } if (any) m.changed();
    }
    function hurt(t, n, by, push) {
      if (t.dead || t.safe > 0) return; if (by) n = Math.round(n * (1 + 0.08 * by.stark)); t.hp -= n; t.calm = 0; t.seen = 1; if (by && !by.dead) by.power = Math.min(1, by.power + n / CHARGE);
      if (push) { t.kx += push[0]; t.ky += push[1]; } c.emit(['hit', f(t.x), f(t.y), t.id, n]); if (t.hp > 0) return;
      t.hp = 0; t.dead = BACK; t.dash = 0; c.emit(['boom', f(t.x), f(t.y), 1, t.id > 100 ? 0 : t.id]);
      for (let k = 0; k < t.kr; k++) { const a = k * 2.4 + 0.5, r = k ? 0.55 + 0.12 * k : 0; let p = { x: t.x + Math.cos(a) * r, y: t.y + Math.sin(a) * r }; if (solid(tile(p.x, p.y))) p = free(t.x, t.y); gems.push({ n: uid++, x: p.x, y: p.y, age: 0 }); }
      t.kr = 0; if (by && by.id < 100) m.scores[by.id] += 5; m.changed(); if (balls && ball.owner === t) los(t, 0, 0);
      if (solo) { for (let k = 0; k < Math.ceil(t.stark / 2); k++) stern(t.x + Math.cos(k * 2) * 0.7, t.y + Math.sin(k * 2) * 0.7); t.stark = Math.floor(t.stark / 2); if (--t.leben <= 0) { t.raus = true; t.dead = 1e6; c.emit(['raus', f(t.x), f(t.y), t.id]); if (t.id < 100) m.scores[t.id] += [0, 12, 5, 0][all().filter(q => !q.raus).length] || 0; } }
    }
    function heal(t, n, by) { const voll = maxhp(t); if (t.dead || t.hp >= voll) return; const k = Math.min(n, voll - t.hp); t.hp += k; if (by) by.power = Math.min(1, by.power + k / CHARGE * 0.7); if (n > 200) c.emit(['heil', f(t.x), f(t.y), t.id, Math.round(k)]); }
    function blast(b) {
      const big = b.kind === 4, r = big ? 2.9 : 1.55; c.emit(['boom', f(b.tx), f(b.ty), r, 0]); smash(b.tx, b.ty, big ? r * 0.8 : 1, big);
      for (const o of foes(b.by)) { const d = Math.hypot(o.x - b.tx, o.y - b.ty); if (d < r + 0.3) hurt(o, b.dmg, b.by, [(o.x - b.tx) / (d || 1) * 5, (o.y - b.ty) / (d || 1) * 5]); }
    }

    // ---------- Sterne, Werfen, Ball, Halbzeit ----------
    const stern = (x, y) => { if (solid(tile(x, y))) ({ x, y } = free(x, y)); sterne.push({ n: uid++, x, y, age: 0 }); };
    const krist = (x, y, age = 0) => { const p = free(x, y); gems.push({ n: uid++, x: p.x + (c.rng() - 0.5) * 0.4, y: p.y + (c.rng() - 0.5) * 0.4, age }); };
    const naechster = (t, weit) => mates(t).filter(q => dist(q, t) < weit).sort((a, b) => dist(a, t) - dist(b, t))[0];
    /* Kristalle zum Partner werfen (Gegner können sie abfangen), beim Ballspiel abspielen. */
    function werfen(t) {
      if (t.dead || t.wurf > 0 || t.dash > 0) return; const zu = naechster(t, 11);
      if (balls) { if (ball.owner !== t) return; const d = zu ? dist(zu, t) : 4, a = zu ? Math.atan2(zu.y + zu.vy * 0.3 - t.y, zu.x + zu.vx * 0.3 - t.x) : t.a; los(t, a, Math.min(17, 4 + d * 1.7)); t.wurf = 0.4; return; }
      const k = Math.min(3, t.kr); if (!k || !stein) return; t.kr -= k; t.wurf = 0.6; t.seen = 1; const p = zu || free(clamp(t.x + Math.cos(t.a) * 5, 1, NX - 1), clamp(t.y + Math.sin(t.a) * 5, 1, NY - 1)), a = Math.atan2(p.y - t.y, p.x - t.x); t.a = a; t.face = 0.25;
      shots.push({ n: uid++, kind: 5, by: t, zu, k, x: t.x, y: t.y, sx: t.x, sy: t.y, tx: p.x, ty: p.y, a, time: 0, all: Math.max(0.25, dist(p, t) / 12) }); c.emit(['wurf', f(t.x), f(t.y), t.id]);
    }
    function fliegt(b, dt) { // Kristalle in der Luft; true, solange sie fliegen
      if (b.zu && !b.zu.dead) { b.tx = b.zu.x; b.ty = b.zu.y; } b.time += dt; const k = Math.min(1, b.time / b.all); b.x = b.sx + (b.tx - b.sx) * k; b.y = b.sy + (b.ty - b.sy) * k;
      const dieb = b.time > 0.1 && foes(b.by).find(o => dist(o, b) < 0.8), o = dieb || k >= 1 && b.zu && !b.zu.dead && b.zu; if (o) { o.kr += b.k; c.emit(['pick', f(o.x), f(o.y), o.id]); return false; }
      if (k < 1) return true; for (let i = 0; i < b.k; i++) krist(b.x, b.y); return false;
    }
    function los(t, a, v) { ball.owner = null; ball.last = t; ball.frei = 0.4; ball.x = t.x; ball.y = t.y; ball.vx = Math.cos(a) * v; ball.vy = Math.sin(a) * v; ball.a = a; if (v) c.emit(['schuss', f(t.x), f(t.y), t.id]); }
    /* Schuss in Blickrichtung; grob in Richtung Tor gezielt, hilft das Spiel beim Treffen. */
    function schuss(t, big) {
      let a = t.a; const lv = level(t.id), z = Math.atan2(MY - t.y, (t.team ? 0 : NX) - t.x), d = Math.abs((t.team ? 0 : NX) - t.x); if (d < 13 && Math.abs(turn(z - a)) < 0.6 || lv >= 0) a = z + (lv < 0 ? 0 : (c.rng() - 0.5) * 2 * [0.3, 0.14, 0.05][lv]);
      if (big) { t.power = 0; smash(t.x + Math.cos(a) * 1.4, t.y + Math.sin(a) * 1.4, 1.2, true); } t.a = a; t.face = 0.3; t.cool = 0.4; los(t, a, big ? 24 : 16);
    }
    const imTor = y => Math.abs(y - MY) < TOR;
    function tor(team) {
      tore[team]++; c.emit(['tor', team ? 0.5 : NX - 0.5, MY, team]); if (ball.last && ball.last.team === team && ball.last.id < 100) m.scores[ball.last.id] += 5; if (tore[team] >= TORE || verl) return finish(team);
      anstoss = 2.2; shots = []; zones = []; for (const t of all()) { place(t); t.safe = 0.5; } neuerBall(); m.changed();
    }
    const neuerBall = () => { ball = { x: MX, y: MY, vx: 0, vy: 0, a: 0, owner: null, last: null, frei: 0 }; };
    function rollen(dt) {
      ball.frei -= dt; const o = ball.owner;
      if (o) { ball.x = o.x; ball.y = o.y; ball.a = o.a; if (imTor(o.y) && (o.team ? o.x < 0.9 : o.x > NX - 0.9)) { ball.last = o; tor(o.team); } return; }
      const v = Math.hypot(ball.vx, ball.vy), n = Math.max(1, Math.ceil(v * dt / 0.15)), zu = (x, y) => y < 0.28 || y > NY - 0.28 || (x < 0.28 || x > NX - 0.28) && !imTor(y) || touch(x, y, 0.26, q => q !== 'X' && solid(q));
      for (let i = 0; i < n; i++) {
        const x = ball.x + ball.vx * dt / n, y = ball.y + ball.vy * dt / n; if (zu(x, ball.y)) ball.vx *= -0.65; else ball.x = x; if (zu(ball.x, y)) ball.vy *= -0.65; else ball.y = y;
        if (ball.x < 0) return tor(1); if (ball.x > NX) return tor(0);
      }
      const k = Math.exp(-1.25 * dt); ball.vx *= k; ball.vy *= k; const t = all().filter(q => !q.dead && !q.dash && dist(q, ball) < 0.8 && (q !== ball.last || ball.frei <= 0)).sort((a, b) => dist(a, ball) - dist(b, ball))[0];
      if (t) { ball.owner = t; t.tap = false; t.fire = false; c.emit(['pick', f(t.x), f(t.y), t.id]); }
    }
    /* Halbzeit: Jede Karte verändert sich einmal. */
    function wandel() {
      passiert = true; if (nr === 0) { regen = 6; tropf = 0; }
      if (nr === 1) { const neu = []; grid.forEach((z, j) => z.forEach((q, i) => { if (q === '.' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => tile(i + a, j + b) === 'b') && Math.hypot(i + 0.5 - MX, j + 0.5 - MY) > 2 && i > 3 && i < NX - 4) neu.push([i, j]); })); for (const [i, j] of neu) grid[j][i] = 'b'; }
      if (nr === 2) grid.forEach((z, j) => z.forEach((q, i) => { if (q === 't') { z[i] = '.'; c.emit(['bruch', i + 0.5, j + 0.5, 1]); } }));
      c.emit(['wandel', nr]); m.changed();
    }
    function regnen(dt) { // immer gespiegelt, damit es für beide Seiten gleich ist
      regen -= dt; if ((tropf -= dt) > 0) return; tropf = stein ? 1.5 : 2.9; let x, y; for (let i = 0; i < 20; i++) { x = 3 + c.rng() * (MX - 5); y = 2 + c.rng() * (NY - 4); if (!solid(tile(x, y))) break; }
      for (const q of [x, NX - x]) { if (stein) krist(q, y); else stern(q, y); c.emit(['drop', f(q), f(y)]); }
    }

    // ---------- Zielen und Schießen ----------
    /* Zielt von selbst auf den nächsten sichtbaren Gegner; sonst in Blickrichtung. */
    function aim(t, weit, speed, lead, over) {
      const l = foes(t).filter(o => visible(t.team, o) && dist(o, t) < weit + 0.6).sort((a, b) => dist(a, t) - dist(b, t)); let o = l.find(q => over || line(t, q, 0.1, wall)) || l[0];
      if (!o && t.hero === 3) o = mates(t).filter(q => q.hp < maxhp(q) && dist(q, t) < weit).sort((a, b) => a.hp - b.hp)[0];
      if (!o) return { a: t.a, d: weit * 0.65, none: true };
      const s = dist(o, t) / speed * lead, x = o.x + o.vx * s - t.x, y = o.y + o.vy * s - t.y; return { a: Math.atan2(y, x), d: Math.min(weit, Math.hypot(x, y)), o };
    }
    function shoot(t, big) {
      const H = HELD[t.hero], lv = level(t.id), speed = [99, 16, 9, 12][t.hero], z = aim(t, big ? [5, 13, 8, 4][t.hero] : H.weit, speed, lv < 0 ? 0.6 : [0, 0.5, 0.9][lv], t.hero === 2 || big);
      const a = z.a + (lv < 0 ? 0 : (c.rng() - 0.5) * 2 * [0.38, 0.15, 0.05][lv]), dx = Math.cos(a), dy = Math.sin(a); t.a = a; t.face = 0.4; t.seen = 1; t.cool = H.pause; if (big) t.power = 0; else t.ammo -= 1;
      const go = (kind, v, weit, dmg) => shots.push({ n: uid++, kind, by: t, x: t.x + dx * 0.4, y: t.y + dy * 0.4, a, vx: dx * v, vy: dy * v, left: weit, dmg, hit: new Set() });
      const lob = (kind, dmg, time) => { const d = Math.max(1, z.d), tx = clamp(t.x + dx * d, 0.5, NX - 0.5), ty = clamp(t.y + dy * d, 0.5, NY - 0.5); shots.push({ n: uid++, kind, by: t, x: t.x, y: t.y, sx: t.x, sy: t.y, tx, ty, a, time: 0, all: time, dmg }); };
      c.emit([big ? 'super' : ['axt', 'shot', 'wurf', 'zauber'][t.hero], f(t.x), f(t.y), t.id, t.hero]);
      if (t.hero === 0) { if (big) { t.dash = 0.45; t.hits = new Set(); } else { for (const o of foes(t)) if (dist(o, t) < H.weit + 0.3 && line(t, o, 0.05, wall)) hurt(o, H.tief, t, [(o.x - t.x) * 1.5, (o.y - t.y) * 1.5]); smash(t.x, t.y, 1.3, false); } }
      if (t.hero === 1) big ? go(2, 24, 14, 1700) : go(0, speed, H.weit, H.tief);
      if (t.hero === 2) big ? lob(4, 2000, 0.95) : lob(3, H.tief, 0.3 + z.d * 0.075);
      if (t.hero === 3) big ? zones.push({ x: t.x, y: t.y, r: 3.2, left: 5, team: t.team, by: t }) : go(1, speed, H.weit, H.tief);
      if (!big) return; const zwei = mates(t).find(q => m.time - q.superAt < DUO); t.superAt = m.time; if (!zwei) return;
      // Team-Super: beide Partner kurz nacheinander
      t.superAt = zwei.superAt = -9; c.emit(['team', f(t.x), f(t.y), f(zwei.x), f(zwei.y), t.team]); for (const o of foes(t)) { const q = dist(o, t) < dist(o, zwei) ? t : zwei, d = dist(o, q); if (d < 4.2) hurt(o, 1500, t, [(o.x - q.x) / (d || 1) * 8, (o.y - q.y) / (d || 1) * 8]); } heal(t, 1500); heal(zwei, 1500);
    }

    // ---------- Computergegner ----------
    const queue = new Int16Array(NX * NY), step = [1, -1, NX, -NX];
    /* Richtung auf dem kürzesten Weg, Ecken werden abgeschnitten. */
    function toward(t, x, y) {
      const p = free(x, y), cell = q => Math.floor(q.y) * NX + Math.floor(q.x), d = new Int16Array(NX * NY).fill(-1), mid = i => ({ x: i % NX + 0.5, y: Math.floor(i / NX) + 0.5 }); let n = 1; queue[0] = cell(p); d[queue[0]] = 0;
      if (line(t, { x, y }, R, solid)) return Math.atan2(y - t.y, x - t.x);
      for (let k = 0; k < n; k++) for (const s of step) { const i = queue[k] + s; if (i < 0 || i >= d.length || d[i] >= 0 || Math.abs(i % NX - queue[k] % NX) > 1 || solid(grid[Math.floor(i / NX)][i % NX])) continue; d[i] = d[queue[k]] + 1; queue[n++] = i; }
      let i = cell(free(t.x, t.y)), go = i; if (d[i] < 0) return Math.atan2(y - t.y, x - t.x);
      for (let k = 0; k < 9 && d[i] > 0; k++) { i = step.map(s => i + s).find((j, q) => j >= 0 && j < d.length && d[j] === d[i] - 1 && Math.abs(j % NX - i % NX) < 2); if (i === undefined) break; if (k && !line(t, mid(i), R, solid)) break; go = i; }
      const q = mid(go); return Math.atan2(q.y - t.y, q.x - t.x);
    }
    function think(t, lv) {
      const H = HELD[t.hero], l = foes(t).filter(o => visible(t.team, o) || lv && ahnt(o)).sort((a, b) => dist(a, t) - dist(b, t)); let o = l[0]; const enemyHolds = hold.team === 1 - t.team, mine = hold.team === t.team;
      if (enemyHolds && lv) o = l.filter(q => q.kr).sort((a, b) => dist(a, t) - b.kr * 0.6 - dist(b, t) + a.kr * 0.6)[0] || o;
      const d = o ? dist(o, t) : 99, low = t.hp < maxhp(t) * [0, 0.3, 0.38][lv]; let to = null, back = false;
      if (c.rng() < 0.12) t.side = -t.side;
      if (lv && t.power >= 1 && mates(t).some(q => m.time - q.superAt < DUO && (level(q.id) < 0 || c.rng() < 0.03))) t.sup = true; // Team-Super mitmachen
      const gem = [...gems, ...sterne.filter(q => solo || t.power < 1 && dist(q, t) < 5)].map(q => [q, dist(q, t) + (lv > 1 && o && dist(q, o) < 2 ? 3 : 0)]).sort((a, b) => a[1] - b[1])[0];
      if (low && d < 9 || mine && lv && t.kr > 2) { to = t.home; back = true; if (mine && !low && dist(t, t.home) < 1.5) to = null; }
      else if (gem && gem[1] < (o && d < H.weit ? 2.5 : 18) && !(lv && enemyHolds && o)) to = gem[0];
      else if (o) {
        const like = t.hero ? H.weit * [0.5, 0.65, 0.75][lv] : 0.9, a = Math.atan2(o.y - t.y, o.x - t.x), see = t.hero === 2 || line(t, o, 0.1, wall);
        if (d > like || !see) to = o; else if (d < like * 0.6 && t.hero && lv) { const b = a + Math.PI + t.side * 0.5; to = { x: t.x + Math.cos(b) * 2, y: t.y + Math.sin(b) * 2 }; if (solid(tile(to.x, to.y))) to = t.home; }
        else if (lv && t.hero) { const b = a + t.side * 1.6; to = { x: t.x + Math.cos(b) * 1.3, y: t.y + Math.sin(b) * 1.3 }; if (solid(tile(to.x, to.y))) { t.side = -t.side; to = null; } }
      } else { const k = t.id * 2.1 + Math.floor(m.time / 4); to = { x: MX + Math.cos(k) * 2.4 + (enemyHolds ? (t.team ? -5 : 5) : 0), y: MY + Math.sin(k) * 2 }; if (dist(to, t) < 0.6) to = null; }
      if (stein && lv && t.kr && low && d < 5 && c.rng() < 0.3 && naechster(t, 9)) werfen(t);
      if (solo) { // Nebel meiden, angeschlagen Abstand suchen
        const z = Math.hypot(t.x - MX, t.y - MY); if (low && o && d < 6) to = free(clamp(t.x + (t.x - o.x) / (d || 1) * 3, 1, NX - 1), clamp(t.y + (t.y - o.y) / (d || 1) * 3, 1, NY - 1));
        if (z > nebel - [0.3, 1.2, 2][lv]) to = { x: MX, y: MY }; else if (to && Math.hypot(to.x - MX, to.y - MY) > nebel - 1) to = z > 2 ? { x: MX, y: MY } : null;
      }
      if (balls) {
        const ziel = { x: t.team ? 0.5 : NX - 0.5, y: MY }, vor = t.team ? -1 : 1, b = ball.owner, eng = o && d < 2.6;
        if (b === t) { to = ziel; back = true; if (dist(t, ziel) < [6, 8, 9][lv] && line(t, ziel, 0.3, solid) && c.rng() < [0.3, 0.6, 1][lv]) t.tap = true; else if (lv && eng && c.rng() < 0.3 && mates(t).some(q => (q.x - t.x) * vor > -2 && dist(q, t) < 11)) werfen(t); }
        else if (b && b.team === t.team) { if (!(o && d < H.weit)) to = { x: clamp(b.x + vor * 4, 2, NX - 2), y: clamp(b.y + (b.y > MY ? -4 : 4), 2, NY - 2) }; }
        else if (b) { to = !low && dist(b, t) < H.weit * 0.6 && t.hero ? to : b; if (visible(t.team, b) && dist(b, t) < H.weit) o = b; }
        else { const wer = [t, ...mates(t)].sort((p, q) => dist(p, ball) - dist(q, ball))[0]; if (wer === t || dist(t, ball) < 3) to = ball; else if (!(o && d < H.weit)) to = { x: (ball.x + (t.team ? NX : 0)) / 2, y: (ball.y + MY) / 2 }; }
      }
      t.want = to ? toward(t, to.x, to.y) : null;
      const see = o && (t.hero === 2 || line(t, o, 0.1, wall)); t.fire = !!see && !(balls && ball.owner === t) && d < H.weit * (t.hero ? 0.97 : 1.05) && c.rng() < [0.3, 0.75, 1][lv];
      if (!o && t.hero === 3 && lv && mates(t).some(q => q.hp < maxhp(q) * 0.8 && dist(q, t) < H.weit * 0.9 && line(t, q, 0.1, wall))) t.fire = true;
      if (!t.fire && lv > 0 && !o) { const i = Math.floor(t.x + Math.cos(t.want || 0)), j = Math.floor(t.y + Math.sin(t.want || 0)); if (tile(i, j) === 'k') t.fire = true; }
      if (!t.sup && !(balls && ball.owner === t) && t.power >= 1 && c.rng() < [0.15, 0.6, 1][lv]) t.sup = t.hero === 3 ? [t, ...mates(t)].some(q => dist(q, t) < 3 && q.hp < maxhp(q) * 0.6) : !!o && !back && d < [4.5, 11, 7.5][t.hero];
    }

    // ---------- Ablauf ----------
    function finish(team) {
      result = team; m.phase = 'end'; m.clock = 5; for (const id of m.ids) if (men[id].team === team && m.alive.has(id)) m.scores[id] += 25; for (const id of m.ids) m.scores[id] += men[id].kr * 2;
      m.winner = team < 0 ? null : m.ids.find(id => men[id].team === team) || null; m.dirty = true; m.changed();
    }
    /* Ist im Solo kein Mensch mehr dabei, läuft der Rest schneller. */
    function sim(dt) { schritt(dt); if (solo && humans.length && humans.every(id => men[id].raus)) for (let k = 0; k < 3 && m.phase === 'play'; k++) schritt(dt); }
    function schritt(dt) {
      if (anstoss > 0) { anstoss -= dt; for (const t of all()) { t.tap = t.sup = false; } return; }
      left -= dt; const list = all(); if (!passiert && left <= HALB) wandel(); if (regen > 0) regnen(dt);
      if (stein && (spawn -= dt) <= 0) { spawn = 3.6; if (gems.length + count[0] + count[1] < 20) { const a = c.rng() * 6.28, r = 1.5 + c.rng() * 1; const p = free(MX + Math.cos(a) * r * 1.3, MY + Math.sin(a) * r); gems.push({ n: uid++, x: p.x + (c.rng() - 0.5) * 0.4, y: p.y + (c.rng() - 0.5) * 0.4, age: 0 }); c.emit(['drop', f(p.x), f(p.y)]); } }
      for (const t of list) {
        if (t.dead) { if ((t.dead -= dt) <= 0) { place(t); c.emit(['frei', f(t.x), f(t.y)]); } continue; }
        const H = HELD[t.hero], lv = level(t.id); for (const k of ['cool', 'face', 'safe', 'seen', 'wurf']) t[k] = Math.max(0, t[k] - dt);
        t.calm += dt; t.ammo = Math.min(3, t.ammo + dt / H.lade); if (t.calm > 3 && t.face <= 0 && t.hp < maxhp(t)) t.hp = Math.min(maxhp(t), t.hp + maxhp(t) * 0.13 * dt);
        t.still = bush(t) && Math.hypot(t.vx, t.vy) < 0.8 ? t.still + dt : 0;
        if (lv >= 0 && (t.wait -= dt) <= 0) { t.wait = [0.45, 0.24, 0.13][lv]; think(t, lv); }
        if (balls && ball.owner === t) { if (t.sup && t.power >= 1) schuss(t, true); else if (t.tap && t.cool <= 0) schuss(t, false); t.tap = false; }
        else if (!t.dash) { if (t.sup && t.power >= 1) shoot(t, true); else if ((t.fire || t.tap) && t.ammo >= 1 && t.cool <= 0) { shoot(t, false); t.tap = false; } } if (t.ammo < 1 && t.cool <= 0 || !t.fire && t.cool <= 0) t.tap = false; t.sup = false;
        const go = t.dash > 0 ? t.a : t.want, v = t.dash > 0 ? 15 : H.v * (t.kr > 6 ? 0.92 : 1), gx = go === null ? 0 : Math.cos(go) * v, gy = go === null ? 0 : Math.sin(go) * v, k = Math.min(1, dt * (t.dash > 0 ? 30 : 14));
        t.vx += (gx - t.vx) * k; t.vy += (gy - t.vy) * k; t.x += (t.vx + t.kx) * dt; t.y += (t.vy + t.ky) * dt; t.kx *= 1 - Math.min(1, dt * 8); t.ky *= 1 - Math.min(1, dt * 8);
        if (go !== null && t.face <= 0) t.a = turn(t.a + clamp(turn(go - t.a), -14 * dt, 14 * dt));
        if (t.dash > 0) { smash(t.x + Math.cos(t.a) * 0.4, t.y + Math.sin(t.a) * 0.4, 0.55, true); for (const o of foes(t)) if (!t.hits.has(o.id) && dist(o, t) < 1.1) { t.hits.add(o.id); hurt(o, 1500, t, [Math.cos(t.a) * 9, Math.sin(t.a) * 9]); } t.dash -= dt; if (t.dash <= 0) t.dash = tile(t.x, t.y) === 'w' ? 0.03 : 0; }
      }
      for (const a of list) for (const b of list) if (a.id < b.id && !a.dead && !b.dead) { const d = dist(a, b), w = 0.7 - d; if (w > 0) { const x = (b.x - a.x) / (d || 1) * w / 2 || 0.01, y = (b.y - a.y) / (d || 1) * w / 2; a.x -= x; a.y -= y; b.x += x; b.y += y; } }
      for (const t of list) { // aus Wänden herausschieben, dabei an Ecken entlanggleiten
        if (t.dead) continue; for (let n = 0; n < 2; n++) for (let j = Math.floor(t.y - R); j <= t.y + R; j++) for (let i = Math.floor(t.x - R); i <= t.x + R; i++) { const q = tile(i, j); if (!solid(q) || q === 'X' || q === 'w' && t.dash > 0) continue; const x = t.x - clamp(t.x, i, i + 1), y = t.y - clamp(t.y, j, j + 1), d = Math.hypot(x, y); if (d > 0 && d < R) { t.x += x / d * (R - d); t.y += y / d * (R - d); } }
        t.x = clamp(t.x, R, NX - R); t.y = clamp(t.y, R, NY - R); if (solid(tile(t.x, t.y)) && !t.dash) Object.assign(t, free(t.x, t.y));
      }
      shots = shots.filter(b => {
        if (b.kind === 5) return fliegt(b, dt); if (b.kind > 2) { b.time += dt; const k = Math.min(1, b.time / b.all); b.x = b.sx + (b.tx - b.sx) * k; b.y = b.sy + (b.ty - b.sy) * k; if (k < 1) return true; blast(b); return false; }
        const n = Math.ceil(Math.hypot(b.vx, b.vy) * dt / 0.2); for (let i = 0; i < n; i++) {
          b.x += b.vx * dt / n; b.y += b.vy * dt / n; if ((b.left -= Math.hypot(b.vx, b.vy) * dt / n) <= 0 || tile(b.x, b.y) === 'X') return false;
          for (const o of list) { if (o.dead || o === b.by || b.hit.has(o.id) || dist(o, b) > (b.kind === 2 ? 0.8 : 0.55)) continue; if (o.team !== b.by.team) { b.hit.add(o.id); hurt(o, b.dmg, b.by); if (b.kind !== 2) return false; } else if (b.kind === 1 && o.hp < maxhp(o)) { b.hit.add(o.id); heal(o, 750, b.by); } }
          if (b.kind !== 2 && wall(tile(b.x, b.y))) { smash(b.x, b.y, 0.1, false); return false; }
        } return true;
      });
      zones = zones.filter(z => { for (const o of list) if (o.team === z.team && dist(o, z) < z.r) heal(o, 520 * dt, z.by); return (z.left -= dt) > 0; });
      gems = gems.filter(q => { if ((q.age += dt) < 0.35) return true; const t = list.filter(o => !o.dead && !o.dash && dist(o, q) < 0.85).sort((a, b) => dist(a, q) - dist(b, q))[0]; if (!t) return true; t.kr++; c.emit(['pick', f(q.x), f(q.y), t.id]); return false; });
      sterne = sterne.filter(q => { if ((q.age += dt) < 0.35) return true; const t = list.find(o => !o.dead && !o.dash && dist(o, q) < 0.85); if (!t) return true; if (solo) { if (t.stark < 6) { t.stark++; t.hp += STARK; } } else t.power = 1; c.emit(['stern', f(q.x), f(q.y), t.id]); return false; });
      if (balls) { rollen(dt); if (m.phase !== 'play' || left > 0) return; if (tore[0] !== tore[1]) return finish(tore[0] > tore[1] ? 0 : 1); if (verl) return finish(-1); verl = true; left = 45; for (const z of grid) z.forEach((q, i) => { if ('#kt'.includes(q)) z[i] = '.'; }); c.emit(['wandel', 3]); m.changed(); return; }
      if (solo) {
        const alt = TIME - left; nebel = alt < 25 ? 21 : Math.max(0, 21 - (alt - 25) * (alt < 85 ? 0.3 : 0.6)); if (alt > 85) nebel = Math.max(0, 3 - (alt - 85) * 0.12);
        for (const t of list) if (!t.dead) { t.gift = Math.hypot(t.x - MX, t.y - MY) > nebel ? t.gift + dt : 0; if (t.gift >= 0.5) { t.gift -= 0.5; hurt(t, Math.round(200 + alt * 4)); } }
        const da = list.filter(t => !t.raus); if (da.length <= 1) finish(da.length ? da[0].team : -1); return;
      }
      count = [0, 1].map(k => list.reduce((s, t) => s + (t.team === k ? t.kr : 0), 0) + shots.reduce((s, b) => s + (b.kind === 5 && b.by.team === k ? b.k : 0), 0));
      const lead = count[0] >= GOAL && count[0] > count[1] ? 0 : count[1] >= GOAL && count[1] > count[0] ? 1 : -1;
      if (lead !== hold.team) { hold = { team: lead, t: HOLD }; if (lead >= 0) c.emit(['alarm']); } else if (lead >= 0 && (hold.t -= dt) <= 0) return finish(lead);
      if (left <= 0) finish(count[0] > count[1] ? 0 : count[1] > count[0] ? 1 : -1);
    }
    const chosen = () => { if (m.phase === 'count' && m.clock > 3.2 && humans.every(id => ready.has(id))) m.clock = 3.2; m.changed(); };
    /* Bit 2: irgendein Gegner sieht dich; ab Bit 256 je Team: sieht dich. */
    const sicht = t => { let n = 0; for (let k = 0; k < (solo ? 4 : 2); k++) if (visible(k, t)) n |= 256 << k | (k === t.team ? 0 : 2); return n; };
    return {
      first: 14, rounds: 3, hold: true, every: 0.05,
      setup() { nr = (first + m.round - 1) % 3; grid = karte(nr).map(z => [...z]); shots = []; gems = []; zones = []; crates = {}; count = [0, 0]; hold = { team: -1, t: HOLD }; left = TIME; spawn = 1; result = -2; ready = new Set(); sterne = []; regen = 0; passiert = false; tore = [0, 0]; anstoss = 0; verl = false; nebel = 99; neuerBall(); line_up(); if (solo) for (const y of [MY - 3, MY + 3]) stern(MX, y); if (m.round > 1) m.clock = 8; if (!humans.length) m.clock = 3; m.dirty = true; },
      sim,
      input(id, a) {
        const t = men[id]; if ('d' in a) { held[id] = dir(a.d); if (level(id) < 0) t.want = held[id]; }
        if (m.phase === 'count') { if (Number.isInteger(a.h) && HELD[a.h]) { wahl[id] = t.hero = a.h; place(t); t.safe = 0; ready.add(id); for (const q of all()) if (q !== t && q.team === t.team && level(q.id) >= 0 && q.hero === a.h) { wahl[q.id] = q.hero = (a.h + m.int(1, 3)) % 4; place(q); q.safe = 0; } chosen(); } if ((a.z === 1 || a.z === 2) && m.ids.length === 2 && a.z !== mode && !solo) { mode = a.z; line_up(); m.changed(); } return; }
        if ('b' in a) { t.fire = !!a.b; if (a.b) t.tap = true; } if (a.s) t.sup = true; if (a.w === 1) werfen(t);
      },
      map: () => ({ track: nr, rows: grid.map(z => z.join('')), teams: Object.fromEntries(all().map(t => [t.id, t.team])), hero: Object.fromEntries(all().map(t => [t.id, t.hero])), ready: [...ready].filter(id => id > 0), mode: m.ids.length === 2 && !solo ? mode : 0, result, won: result >= 0 ? m.ids.filter(id => men[id].team === result) : [], shout: result >= 0 && !m.ids.some(id => men[id].team === result) ? 'Game over!' : undefined }),
      snap: () => ({ u: Math.max(0, Math.ceil(left)), c: balls ? tore : count, h: [hold.team, f(hold.t)], a: passiert ? 0 : Math.max(0, Math.ceil(left - HALB)) < 6 ? Math.max(0, Math.ceil(left - HALB)) : 0, o: sterne.map(q => [q.n, f(q.x), f(q.y)]),
        ...(balls ? { bx: f(ball.x + (ball.owner ? Math.cos(ball.owner.a) * 0.6 : 0)), by: f(ball.y + (ball.owner ? Math.sin(ball.owner.a) * 0.6 : 0)), w: ball.owner ? ball.owner.id : 0, q: anstoss > 0 ? 1 : verl ? 2 : 0 } : {}), ...(solo ? { r: f(nebel) } : {}),
        p: all().map(t => [t.id, f(t.x), f(t.y), f(t.a), t.hero, Math.ceil(t.hp), t.kr, Math.floor(t.ammo * 10), Math.floor(t.power * 100), (bush(t) ? 1 : 0) | sicht(t) | (t.safe > 0 ? 4 : 0) | (t.dash > 0 ? 8 : 0) | (ahnt(t) ? 16 : 0) | (m.time - t.superAt < DUO ? 32 : 0) | (t.dead ? 64 : 0) | (t.raus ? 128 : 0), t.raus ? 0 : f(t.dead), t.stark, solo ? t.leben : 0]),
        b: shots.map(b => [b.n, f(b.x), f(b.y), f(b.a), b.kind, b.by.team, ...(b.kind > 2 ? [f(b.tx), f(b.ty), f(b.time / b.all)] : [])]), g: gems.map(q => [q.n, f(q.x), f(q.y)]), z: zones.map(z => [f(z.x), f(z.y), z.r, f(z.left), z.team]) }),
      get men() { return men; }, get grid() { return grid; }, get gems() { return gems; }, get shots() { return shots; }, get hold() { return hold; }, get left() { return left; }, set left(v) { left = v; }, get ball() { return ball; }, get tore() { return tore; }, get sterne() { return sterne; }, get nebel() { return nebel; }, tile, solid, visible: (team, id) => visible(team, men[id])
    };
  });
  root.Kristall = { HELD, KARTEN, karte, GOAL, HOLD, NX, NY, GUT, BOES, LILA, GOLD, TOR, TORE, STARK, LEBEN };
  const spiel = (id, art, name, info) => { (root.Games = root.Games || {})[id] = { name, info, max: 4, create: bauart(art), client: root.KristallBild ? root.KristallBild(root.Kristall, art) : { quer: true } }; };
  spiel('kristall', 'kristall', 'Kristall-Bande', 'Zwei gegen zwei um die Kristalle');
  spiel('bandenball', 'ball', 'Banden-Ball', 'Zwei gegen zwei: Schieß den Ball ins Tor!');
  spiel('letzter', 'solo', 'Letzter Held', 'Jeder gegen jeden, der Nebel kommt näher');
})(globalThis);
