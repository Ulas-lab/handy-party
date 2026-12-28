/* Robo-Rumble: Plattform-Kampf. Je mehr Prozent, desto weiter fliegt man; wer aus der Arena fliegt, verliert ein Leben. y zählt nach unten. */
(function (root) {
  'use strict';
  const { f, dir, clamp } = Kit;
  const G = 36, RUN = 7.4, JUMP = 14.4, TALL = 1.6, LIVES = 3, RAIN = 90;
  /* Plattformen [links, rechts, y]; 0 ist der Boden, durch alle kann man von unten hindurchspringen. */
  const PLATS = [[4, 28, 12.5], [5.2, 8.8, 10], [11, 14.4, 10], [17.6, 21, 10], [23.2, 26.8, 10], [14, 18, 7.5], [8, 11.2, 7.4], [20.8, 24, 7.4]];
  const FLOOR = PLATS[0], OUT = { l: -3, r: 35, t: -6, b: 19 };
  /* dur Dauer, a..b gefährlicher Teil, dmg Prozent, base/grow Wucht, ang Flugwinkel, x/y/r Trefferkreis */
  const HITS = {
    jab: { pose: 3, dur: 0.26, a: 0.04, b: 0.16, dmg: 6, base: 5, grow: 0.05, ang: 0.5, x: 1, y: -0.85, r: 0.75 },
    up: { pose: 4, dur: 0.34, a: 0.05, b: 0.2, dmg: 8, base: 7, grow: 0.075, ang: 1.4, x: 0.25, y: -1.9, r: 0.95 },
    down: { pose: 5, dur: 0.4, a: 0.06, b: 0.32, dmg: 9, base: 6, grow: 0.08, ang: -1.2, x: 0, y: 0.1, r: 0.85 },
    smash: { pose: 6, dur: 0.46, a: 0.08, b: 0.24, dmg: 12, base: 7, grow: 0.12, ang: 0.6, x: 1.15, y: -0.9, r: 1.05 },
    boost: { pose: 9, dur: 0.36, a: 0, b: 0.3, dmg: 6, base: 6, grow: 0.05, ang: 1.3, x: 0, y: -1.1, r: 0.9 }
  };

  const create = c => Match(c, m => {
    let men, things, no, nextBox, nextRock;
    const living = () => m.ids.filter(id => m.alive.has(id) && !men[id].out);
    const outside = t => t.x < FLOOR[0] || t.x > FLOOR[1] || t.y > FLOOR[2] + 0.1;
    const over = (x, p) => x > p[0] - 0.2 && x < p[1] + 0.2;

    function hurt(v, id, h, side) {
      if (v.safe > 0) return false;
      if (v.shield) { v.shield = false; v.safe = 0.4; v.vx = side * 4; c.emit(['clang', f(v.x), f(v.y)]); return true; }
      v.dmg = Math.min(999, v.dmg + h.dmg);
      const s = h.base + h.grow * v.dmg, a = h.ang < 0 && v.on >= 0 ? 1.1 : h.ang; // Stampfer am Boden wirft hoch
      v.vx = side * Math.cos(a) * s; v.vy = -Math.sin(a) * s; v.on = -1; v.stun = 0.1 + s * 0.022; v.act = null; v.load = 0; v.keep = false;
      if (h.dmg >= 12) c.emit(['boom', f(v.x), f(v.y - 0.8), 0.7, 0]);
      c.emit(['hit', f(v.x), f(v.y - 0.8), id]); return true;
    }
    function strike(t, k, pow) { t.act = { h: HITS[k], k, t: 0, pow: pow || 0, hit: new Set() }; t.load = 0; }

    // ---------- Computergegner ----------
    function think(id, t, level, dt) {
      if (t.b && (t.hold -= dt) <= 0) t.b = false;
      if (t.stun > 0) return;
      const chance = p => c.rng() < p[level], home = t.x < 16 ? 0 : Math.PI;
      if ((t.wait -= dt) > 0) return;
      t.wait = [0.3, 0.17, 0.13][level] * (0.7 + c.rng() * 0.6);
      if (outside(t)) {
        t.want = home;
        if (t.vy > 0 && t.y > 9) { if (t.jumps > 0 && t.y > 10.5) t.tapJ = 0.1; else if (t.boost && t.y > 12.5 && chance([0.5, 0.85, 1])) t.tapS = 0.1; }
        return;
      }
      if (t.b) return;
      const rock = level && things.find(q => q.type === 2 && Math.abs(q.x - t.x) < 2.2);
      if (rock && chance([0, 0.5, 0.9])) { t.want = rock.x > t.x && t.x > 6 || t.x > 26 ? Math.PI : 0; return; }
      const foes = living().filter(q => q !== id).map(q => men[q]).filter(q => q.safe <= 0.3), far = q => Math.abs(q.x - t.x) + 1.4 * Math.abs(q.y - t.y);
      const foe = foes.sort((a, b) => far(a) - far(b) - (level === 2 ? (a.dmg - b.dmg) / 40 : 0))[0], box = level && things.filter(q => q.type === 1).sort((a, b) => far(a) - far(b))[0];
      const goal = box && (!foe || far(box) < far(foe) + level) ? box : foe;
      if (!goal) { t.want = Math.abs(t.x - 16) > 3 ? home : null; return; }
      const dx = goal.x - t.x, dy = goal.y - t.y, side = dx > 0 ? 0 : Math.PI;
      if (goal === foe && !t.act) {
        if (Math.abs(dx) < 1.9 && Math.abs(dy) < 1.2) {
          t.want = side; if (!chance([0.42, 0.66, 0.8])) return;
          t.tapB = 0.1; if (t.on >= 0 && foe.dmg > [90, 55, 45][level] && chance([0.2, 0.45, 0.55])) { t.b = true; t.hold = 0.35 + c.rng() * 0.5; } return;
        }
        if (Math.abs(dx) < 1.2 && dy < -1 && dy > -2.8 && chance([0.2, 0.5, 0.85])) { t.want = -Math.PI / 2; t.tapB = 0.1; return; }
        if (t.on < 0 && Math.abs(dx) < 0.9 && dy > 0.8 && dy < 2 && chance([0.1, 0.4, 0.8])) { t.want = Math.PI / 2; t.tapB = 0.1; return; }
        if (Math.abs(dy) < 1 && Math.abs(dx) > 3.5 && Math.abs(dx) < 11 && t.cool <= 0 && chance([0.05, 0.14, 0.24])) { t.want = side; t.face = Math.sign(dx); t.tapS = 0.1; return; }
      }
      if (dy > 1.5 && t.on > 0 && Math.abs(dx) < 4) { t.want = Math.PI / 2; return; }
      if (dy < -1.3 && Math.abs(dx) < 5 && (t.on >= 0 ? chance([0.4, 0.7, 0.9]) : t.vy > 2 && t.jumps > 0)) t.tapJ = 0.1;
      t.want = Math.abs(dx) < 0.4 || t.on === 0 && (t.x < 4.9 && dx < 0 || t.x > 27.1 && dx > 0) ? null : side;
    }

    function move(id, t, dt) {
      const bot = id in m.bots; if (bot) think(id, t, m.bots[id], dt);
      for (const k of ['stun', 'safe', 'cool', 'tapB', 'tapJ', 'tapS', 'drop', 'hammer', 'fast']) t[k] = Math.max(0, t[k] - dt);
      const free = t.stun <= 0, sx = t.want === null ? 0 : Math.cos(t.want), sy = t.want === null ? 0 : Math.sin(t.want), side = Math.abs(sx) < 0.3 ? 0 : Math.sign(sx);
      if (free) {
        const calm = !t.act && !t.load; if (side && calm) t.face = side;
        if (t.tapJ > 0 && (!t.act || t.act.k !== 'boost') && (t.on >= 0 || t.late > 0 || t.jumps > 0)) {
          if (t.on < 0 && t.late <= 0) t.jumps--; t.vy = t.on >= 0 || t.late > 0 ? -JUMP : -JUMP * 0.93; t.on = -1; t.late = 0; t.tapJ = 0; t.load = 0; t.puff = 0.18; c.emit(['drop', f(t.x), f(t.y)]);
        }
        if (t.tapS > 0 && calm) {
          if (sy < -0.6 || outside(t)) { if (t.boost) { t.boost = false; t.tapS = 0; strike(t, 'boost'); t.vy = -17; t.vx = side * 6; t.on = -1; c.emit(['wurf', f(t.x), f(t.y)]); } }
          else if (t.cool <= 0) { t.cool = 0.9; t.tapS = 0; things.push({ i: ++no, type: 0, x: t.x + t.face * 0.8, y: t.y - 0.85, vx: t.face * 13, vy: 0, own: id, left: 1.1 }); t.shoot = 0.18; c.emit(['shot', f(t.x), f(t.y)]); }
        }
        if (t.tapB > 0 && calm) {
          t.tapB = 0; t.keep = true;
          if (sy < -0.7) strike(t, 'up'); else if (sy > 0.7 && t.on < 0) { strike(t, 'down'); t.vy = Math.max(t.vy, 9); } else if (t.hammer > 0) strike(t, 'smash', 0.7); else strike(t, 'jab');
          c.emit([t.act.k === 'smash' ? 'wurf' : 'drop', f(t.x), f(t.y)]);
        } else if (!t.act && t.keep) { // Knopf nach dem ersten Schlag weiter gehalten: aufladen, loslassen haut zu
          if (t.b && t.load < 1) t.load = Math.min(1, t.load + dt / 0.9);
          else { t.keep = false; if (t.load > 0.12) { const p = t.load; strike(t, 'smash', p); c.emit(['wurf', f(t.x), f(t.y)]); } else t.load = 0; }
        }
        const top = RUN * (t.fast > 0 ? 1.45 : 1) * (t.load ? 0.3 : t.act && t.on >= 0 ? 0.35 : 1), go = sx * (side ? 1 : 0) * top, acc = (t.on >= 0 ? 70 : 34) * dt;
        t.vx += clamp(go - t.vx, -acc, acc);
        if (t.on > 0 && sy > 0.8 && calm) { t.on = -1; t.drop = 0.2; }
      } else t.vx *= 1 - (t.on >= 0 ? 5 : 0.5) * dt;
      t.x += t.vx * dt; t.late = t.on >= 0 ? 0.08 : t.late - dt; t.puff -= dt; t.shoot -= dt;
      if (t.on >= 0 && !over(t.x, PLATS[t.on])) t.on = -1;
      if (t.on < 0) {
        const from = t.y; t.vy += (free ? G : 27) * dt; if (free) t.vy = Math.min(t.vy, 18); t.y += t.vy * dt;
        if (t.vy > 0) { const i = PLATS.findIndex((p, k) => from <= p[2] + 0.001 && t.y >= p[2] && over(t.x, p) && !(k && t.drop > 0)); if (i >= 0) { t.y = PLATS[i][2]; t.vy = 0; t.on = i; t.jumps = 1; t.boost = true; if (t.act && t.act.k === 'down') t.act = null; } }
      }
      if (t.act && (t.act.t += dt) >= t.act.h.dur) t.act = null;
    }

    function fight(ids) {
      for (const id of ids) {
        const t = men[id], q = t.act; if (!q || q.t < q.h.a || q.t > q.h.b) continue;
        const h = q.k === 'smash' ? { ...q.h, dmg: 12 + Math.round(9 * q.pow), base: 7 + 3 * q.pow, grow: 0.12 + 0.04 * q.pow, r: t.hammer > 0 ? 1.35 : 1.05 } : q.h;
        for (const o of ids) { const v = men[o]; if (o === id || q.hit.has(o) || Math.hypot(v.x - t.x - t.face * h.x, v.y - TALL / 2 - t.y - h.y) > h.r + 0.55) continue; if (hurt(v, o, h, q.k === 'jab' || q.k === 'smash' ? t.face : Math.sign(v.x - t.x) || t.face)) q.hit.add(o); }
      }
    }

    function fly(ids, dt) {
      if ((nextBox -= dt) <= 0) { nextBox = 7 + c.rng() * 4; if (things.filter(q => q.type === 1).length < 2) things.push({ i: ++no, type: 1, kind: m.int(0, 3), x: 5.5 + c.rng() * 21, y: -3, vx: 0, vy: 3.4, left: 18 }); }
      if (m.time > RAIN && (nextRock -= dt) <= 0) { nextRock = Math.max(0.45, 2 - (m.time - RAIN) * 0.03); const v = men[ids[m.int(0, ids.length - 1)]]; things.push({ i: ++no, type: 2, x: clamp(v.x + (c.rng() - 0.5) * 3, 3, 29), y: -6, vx: 0, vy: 12, left: 3 }); }
      things = things.filter(q => {
        const from = q.y; q.x += q.vx * dt; q.y += q.vy * dt; if ((q.left -= dt) <= 0) return false;
        const land = q.vy > 0 && (q.type === 2 ? [FLOOR] : PLATS).find(p => from <= p[2] && q.y >= p[2] && over(q.x, p)), near = ids.find(id => id !== q.own && Math.hypot(men[id].x - q.x, men[id].y - 0.8 - q.y) < (q.type ? 1.15 : 0.85));
        if (q.type === 0) return !(near && hurt(men[near], near, { dmg: 7, base: 4.5, grow: 0.045, ang: 0.45 }, Math.sign(q.vx)));
        if (q.type === 1) {
          if (land) { q.y = land[2] - 0.001; q.vy = 0; }
          if (!near) return true;
          const t = men[near]; if (q.kind === 0) t.hammer = 8; else if (q.kind === 1) t.dmg = Math.max(0, t.dmg - 40); else if (q.kind === 2) t.shield = true; else t.fast = 7;
          c.emit(['pick', f(q.x), f(q.y)]); return false;
        }
        if (!land && !near) return true;
        c.emit(['boom', f(q.x), f(q.y), 1.6, 0]); for (const id of ids) { const v = men[id]; if (Math.hypot(v.x - q.x, v.y - 0.8 - q.y) < 2.3) hurt(v, id, { dmg: 14, base: 9, grow: 0.12, ang: 1 }, Math.sign(v.x - q.x) || 1); } return false;
      });
    }

    return {
      first: 6, rounds: 3, every: 0.05, hold: true,
      setup() {
        men = {}; things = []; no = 0; nextBox = 5; nextRock = 0; const n = m.ids.length;
        m.ids.forEach((id, i) => { const x = n === 1 ? 16 : 8 + 16 * i / (n - 1); men[id] = { x, y: FLOOR[2], vx: 0, vy: 0, on: 0, face: x < 16 ? 1 : -1, want: null, dmg: 0, lives: LIVES, jumps: 1, boost: true, stun: 0, safe: 0, cool: 0, tapB: 0, tapJ: 0, tapS: 0, drop: 0, late: 0, puff: 0, shoot: 0, hammer: 0, fast: 0, shield: false, act: null, load: 0, keep: false, b: false, hold: 0, wait: c.rng() * 0.4 }; });
      },
      input(id, a) {
        const t = men[id], live = m.phase === 'play'; if ('d' in a) t.want = dir(a.d);
        if ('b' in a) { t.b = !!a.b && live; if (t.b) t.tapB = 0.15; }
        if (a.j && live) t.tapJ = 0.13; if (a.s && live) t.tapS = 0.15;
      },
      sim(dt) {
        const ids = living(); for (const id of ids) move(id, men[id], dt); fight(ids); fly(ids, dt);
        for (const id of ids) {
          const t = men[id]; if (t.x > OUT.l && t.x < OUT.r && t.y > OUT.t && t.y < OUT.b) continue;
          c.emit(['boom', f(clamp(t.x, -1, 33)), f(clamp(t.y, -3, 16.5)), 2.2, id]);
          if (--t.lives <= 0) { t.out = true; m.kill(id); continue; }
          Object.assign(t, { x: 13 + c.rng() * 6, y: 3, vx: 0, vy: 0, on: -1, dmg: 0, stun: 0, safe: 2.5, act: null, load: 0, keep: false, jumps: 1, boost: true, hammer: 0, fast: 0, shield: false });
        }
      },
      map: () => ({ plats: PLATS }),
      snap: () => ({
        p: living().map(id => {
          const t = men[id], pose = t.stun > 0 ? 8 : t.act ? t.act.h.pose : t.load ? 7 : t.shoot > 0 ? 3 : t.on < 0 ? 2 : Math.abs(t.vx) > 1 ? 1 : 0;
          return [id, f(t.x), f(t.y), Math.round(t.dmg), t.lives, t.face, pose, f(t.act ? t.act.t / t.act.h.dur : t.load), (t.safe > 0 ? 1 : 0) + (t.hammer > 0 ? 2 : 0) + (t.shield ? 4 : 0) + (t.fast > 0 ? 8 : 0) + (t.puff > 0 ? 16 : 0), f(t.vx)];
        }),
        b: things.map(q => [q.i, f(q.x), f(q.y), q.type, q.kind || 0, q.own || 0]), r: m.time > RAIN ? 1 : 0
      }),
      get men() { return men; }, get things() { return things; }, set things(v) { things = v; }
    };
  });

  // ---------- Bild ----------
  const H = 11, KINDS = [['hammer', '#ffb01f'], ['herz', '#ff3d81'], ['schild', '#28e7ff'], ['tempo', '#c6ff3d']];
  /* Roboter, Füße bei (x, y), s = Größe (1 = 1,6 hoch). o: pose, k Fortschritt, face, t Zeit, hammer */
  function robot(g, x, y, s, col, o) {
    const p = o.pose, F = o.face, k = o.k || 0, run = Math.sin(o.t / 60), out = Math.sin(Math.min(1, k * 2.2) * Math.PI / 2);
    // Arme und Beine: [Ellbogen/Knie x, y, Hand/Fuß x, y], vorn ist +x
    let a1 = [-24, -34, -20, -22], a2 = [22, -34, 24, -22], l1 = [-10, -11, -11, 0], l2 = [10, -11, 11, 0], lean = 0;
    if (p === 1) { l1 = [-8 + 8 * run, -12, -4 - 18 * run, -4 * Math.max(0, run)]; l2 = [8 - 8 * run, -12, 4 + 18 * run, -4 * Math.max(0, -run)]; a1 = [-22, -36, -18 + 16 * run, -26]; a2 = [20, -36, 22 - 16 * run, -26]; lean = 0.14; }
    if (p === 2) { a1 = [-30, -54, -36, -70]; a2 = [28, -56, 34, -72]; l1 = [-16, -14, -22, -4]; l2 = [16, -16, 10, -2]; }
    if (p === 3) { a1 = [-24, -32, -28, -46]; a2 = [24, -48, 26 + 30 * out, -48]; l1 = [-16, -11, -24, 0]; l2 = [14, -12, 16, 0]; lean = 0.12; }
    if (p === 4) { a2 = [18, -76, 12, -76 - 34 * out]; a1 = [-26, -36, -30, -24]; lean = -0.12; }
    if (p === 5) { a1 = [-28, -52, -34, -66]; a2 = [28, -52, 34, -66]; l1 = [-4, -10, -3, 10]; l2 = [5, -10, 4, 10]; }
    if (p === 6) { a1 = [-28, -40, -34, -52]; a2 = [30, -50, 34 + 32 * out, -46]; l1 = [-20, -11, -30, 0]; l2 = [18, -14, 24, 0]; lean = 0.24; }
    if (p === 7) { a1 = [-26, -42, -40, -50]; a2 = [-6, -34, -30, -40]; l1 = [-16, -10, -20, 0]; l2 = [15, -10, 18, 0]; lean = -0.18 + Math.sin(o.t / 20) * 0.03; }
    if (p === 8) { a1 = [-32, -58, -44, -72]; a2 = [32, -56, 44, -66]; l1 = [-22, -16, -34, -10]; l2 = [22, -16, 30, -4]; lean = -0.5; }
    if (p === 9) { a1 = [-18, -68, -14, -92]; a2 = [18, -68, 14, -96]; l1 = [-6, -10, -7, 4]; l2 = [7, -10, 7, 4]; }
    g.save(); g.translate(x, y); g.scale(s * TALL / 92, s * TALL / 92); Looks.halo(g, 0, -44, p === 7 ? 80 + 40 * k : 78, col, p === 7 ? 0.5 + 0.5 * k : 0.45); g.scale(F, 1); g.rotate(lean);
    if (p === 9) for (const e of [-7, 7]) { g.fillStyle = '#ffb01f'; g.beginPath(); g.moveTo(e - 6, 4); g.lineTo(e + 6, 4); g.lineTo(e, 34 + 10 * Math.sin(o.t / 15 + e)); g.fill(); }
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = col; g.lineWidth = 9; g.beginPath();
    for (const [q, sx, sy] of [[l1, -8, -22], [l2, 8, -22], [a1, -12, -46], [a2, 12, -46]]) { g.moveTo(sx, sy); g.lineTo(q[0], q[1]); g.lineTo(q[2], q[3]); } g.stroke();
    if (o.hammer) { g.save(); g.translate(a2[2], a2[3]); g.rotate(p === 6 ? 1.5 * out : p === 7 ? -0.9 : 0.35); g.fillStyle = '#ffe2ad'; g.fillRect(-4, -46, 8, 54); g.fillStyle = '#ffb01f'; g.fillRect(-26, -68, 52, 28); g.fillStyle = '#fff3c9'; g.fillRect(-26, -68, 52, 7); g.restore(); }
    g.fillStyle = '#fff'; for (const q of [a1, a2]) { g.beginPath(); g.arc(q[2], q[3], q === a2 && (p === 3 || p === 6) ? 10 : 7, 0, 7); g.fill(); }
    g.fillStyle = '#0a0916'; g.lineWidth = 4; g.beginPath(); g.roundRect(-16, -54, 32, 34, 8); g.fill(); g.stroke(); g.beginPath(); g.roundRect(-20, -90, 40, 32, 10); g.fill(); g.stroke();
    g.fillStyle = '#fff'; const e = p === 8 ? 3 : 10; g.fillRect(-4, -80 + (10 - e) / 2, 6, e); g.fillRect(9, -80 + (10 - e) / 2, 6, e); g.restore();
  }
  function deck(g, p, i) {
    const h = i ? 0.24 : 1.5, col = i ? i > 5 ? '#ffb01f' : '#28e7ff' : '#a56bff', w = p[1] - p[0];
    g.fillStyle = '#17132e'; g.beginPath(); g.moveTo(p[0], p[2]); g.lineTo(p[1], p[2]); g.lineTo(p[1] - h * 1.2, p[2] + h); g.lineTo(p[0] + h * 1.2, p[2] + h); g.closePath(); g.fill();
    if (!i) { g.strokeStyle = 'rgba(165,107,255,.35)'; g.lineWidth = 0.05; g.beginPath(); for (let x = 2; x < w - 1; x += 2) { g.moveTo(p[0] + x, p[2] + 0.25); g.lineTo(p[0] + x + (x < w / 2 ? 0.5 : -0.5), p[2] + 1.3); } g.stroke(); }
    Looks.neon(g, col, 0.09, () => { g.moveTo(p[0], p[2]); g.lineTo(p[1], p[2]); }, true);
  }
  function crate(g, x, y, s, kind, t) { const [ic, col] = KINDS[kind], q = s * 0.5; Looks.halo(g, x, y, s * 1.3, col, 0.5 + 0.2 * Math.sin(t * 5)); Looks.block(g, x - q, y - q, s, col); Looks.icon(g, ic, x, y, s * 0.6, col); }

  const WORDS = ['BAMM!', 'ZACK!', 'KRACH!', 'RUMMS!'];
  const client = {
    W: 24, H, full: true, delay: 60, control: 'stick', button: 'faust', extra: [['j', 'sprung'], ['s', 'tempo']], edge: '#a56bff', open: true, quer: true, hint: 'Hau die anderen aus der Arena!',
    /* Großer Treffer: Schriftzug merken. */
    onSnap(S, s) {
      const was = S.was || {}, pops = S.pops = S.pops || []; S.was = {};
      for (const p of s.p) { if (was[p[0]] !== undefined && p[3] - was[p[0]] >= 12) pops.push({ x: p[1], y: p[2] - 2.2, at: performance.now(), w: WORDS[(p[3] + p[0]) % 4] }); S.was[p[0]] = p[3]; }
    },
    draw(g, S) {
      const s = S.snap, t = S.t / 1000, W = client.W, room = W / Math.max(8, W - 7); // room: links und rechts liegen Stick und Knöpfe über dem Bild
      // Kamera: möglichst alle im Bild und nah heran, aber die eigene Figur bleibt immer im mittleren Bereich.
      const xs = s.p.map(p => clamp(p[1], -2, 34)), ys = s.p.map(p => clamp(p[2], 0, 16)), any = xs.length > 0;
      const x0 = any ? Math.min(...xs) : 8, x1 = any ? Math.max(...xs) : 24, y0 = any ? Math.min(...ys) - 3.2 : 4, y1 = any ? Math.max(...ys) + 2.6 : 14;
      const w = clamp(Math.max((x1 - x0 + 4.5) * room, (y1 - y0) * W / H), W * 0.75, W * 1.45), mine = s.p.find(p => p[0] === S.you), h = w * H / W;
      let cx = (x0 + x1) / 2, cy = Math.min((y0 + y1) / 2, 18 - h / 2);
      if (mine) { const mx = clamp(mine[1], -2, 34), my = clamp(mine[2] - 0.8, -3, 16); cx = clamp(cx, mx - w * 0.2, mx + w * 0.2); cy = clamp(cy, my - h * 0.14, my + h * 0.13); }
      const V = S.cam = S.cam || { x: 16, y: 9, w: 32 }, dt = Math.min(0.1, (S.t - (V.t || S.t)) / 1000), e = 1 - Math.exp(-dt * 3.2); V.t = S.t; V.x += (cx - V.x) * e; V.y += (cy - V.y) * e; V.w += (w - V.w) * (w > V.w ? 1 - Math.exp(-dt * 6) : e);
      const k = W / V.w; S.view = { k, x: W / 2 - V.x * k, y: H / 2 - V.y * k }; const X = x => S.view.x + x * k, Y = y => S.view.y + y * k;
      Looks.still(g, 'rumble', W, H, q => {
        const r = q.createLinearGradient(0, 0, 0, H); r.addColorStop(0, '#0a0820'); r.addColorStop(1, '#241047'); q.fillStyle = r; q.fillRect(0, 0, W, H); Looks.halo(q, W / 2, H * 0.6, 9, '#a56bff', 0.35);
        q.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 80; i++) q.fillRect(i * 7.37 % W, i * 3.91 % (H * 0.7), 0.05, 0.05);
      });
      g.fillStyle = '#120d2b'; for (let i = 0; i < 26; i++) { const h = 1.2 + i * 83 % 150 / 50; g.fillRect(i * 1.3 - 4 - (V.x - 16) * 0.12, H - h - (V.y - 9) * 0.1, 1.1, h + 3); }
      g.save(); g.translate(S.view.x, S.view.y); g.scale(k, k);
      S.map.plats.forEach((p, i) => deck(g, p, i));
      for (const b of s.b) {
        if (b[3] === 0) { const col = S.color(b[5]); Looks.halo(g, b[1], b[2], 1, col, 0.9); g.fillStyle = '#fff'; g.beginPath(); g.arc(b[1], b[2], 0.2, 0, 7); g.fill(); g.strokeStyle = col; g.lineWidth = 0.1; g.stroke(); }
        else if (b[3] === 1) { const air = !S.map.plats.some(p => Math.abs(p[2] - b[2]) < 0.05); if (air) { g.strokeStyle = '#d5d2ee'; g.lineWidth = 0.05; g.beginPath(); g.arc(b[1], b[2] - 1.9, 0.8, Math.PI, 0); g.closePath(); g.moveTo(b[1] - 0.8, b[2] - 1.9); g.lineTo(b[1], b[2] - 0.9); g.lineTo(b[1] + 0.8, b[2] - 1.9); g.stroke(); } crate(g, b[1], b[2] - 0.5, 0.95, b[4], t); }
        else { Looks.halo(g, b[1], b[2], 2, '#ff6a3d', 0.9); Looks.neon(g, '#ffb01f', 0.12, () => { for (const q of [-0.35, 0, 0.35]) { g.moveTo(b[1] + q, b[2] - 0.6); g.lineTo(b[1] + q, b[2] - 2.6 + Math.abs(q) * 2); } }); g.fillStyle = '#5b2a1c'; g.strokeStyle = '#ffb01f'; g.lineWidth = 0.09; g.beginPath(); g.arc(b[1], b[2], 0.6, 0, 7); g.fill(); g.stroke(); }
      }
      for (const p of s.p) {
        const col = S.color(p[0]), fl = p[8]; if (fl & 1 && Math.floor(S.t / 90) % 2) g.globalAlpha = 0.45;
        if (p[6] === 8 && Math.abs(p[9]) > 8) Looks.neon(g, col, 0.07, () => { for (const q of [0.4, 0.8, 1.2]) { g.moveTo(p[1], p[2] - q); g.lineTo(p[1] - clamp(p[9] * 0.12, -3, 3), p[2] - q + 0.3); } });
        if (fl & 8) Looks.halo(g, p[1] - p[9] * 0.06, p[2] - 0.5, 1.2, '#c6ff3d', 0.6);
        robot(g, p[1], p[2], 1, col, { pose: p[6], k: p[7], face: p[5], t: S.t + p[0] * 97, hammer: fl & 2 });
        if (p[6] === 6 || p[6] === 3) Looks.neon(g, '#fff', 0.06, () => { const a = p[5] > 0 ? 0 : Math.PI, r = p[6] === 6 ? 1.7 : 1.2; g.arc(p[1], p[2] - 0.85, r, a - 0.6, a + 0.6); });
        if (fl & 4) Looks.neon(g, '#28e7ff', 0.07, () => g.arc(p[1], p[2] - 0.8, 1.15, 0, 7), true);
        if (fl & 16) Looks.neon(g, col, 0.05, () => g.ellipse(p[1], p[2] + 0.25, 0.65, 0.16, 0, 0, 7));
        g.globalAlpha = 1;
      }
      g.restore();
      for (const p of s.p) {
        const x = X(p[1]), y = Y(p[2] - 2), cxx = clamp(x, 0.7, W - 0.7), cyy = clamp(y, 0.6, H - 2.2);
        if (Math.abs(x - cxx) > 0.5 || y < -1.6 || y > H - 1.4) { // außerhalb des Bildes: Pfeil in seine Richtung, frei von Stick und Knöpfen
          const ax = clamp(x, 4.6, W - 7.2), ay = clamp(Y(p[2] - 0.8), 0.7, H - 2.4), a = Math.atan2(Y(p[2] - 0.8) - ay, x - ax); Looks.halo(g, ax, ay, 1, S.color(p[0]), 0.7); g.save(); g.translate(ax, ay); g.rotate(a); g.fillStyle = S.color(p[0]); g.beginPath(); g.moveTo(0.65, 0); g.lineTo(-0.35, -0.5); g.lineTo(-0.1, 0); g.lineTo(-0.35, 0.5); g.fill(); g.restore();
        } else S.tag(p[0], cxx, cyy);
      }
      S.pops = (S.pops || []).filter(q => S.t - q.at < 700); for (const q of S.pops) { const a = (S.t - q.at) / 700; g.globalAlpha = 1 - a * a; S.text(q.w, X(q.x), Y(q.y) - a, 0.75 + 0.5 * Math.min(1, a * 6), '#fff'); g.globalAlpha = 1; }
      if (s.r && S.map.phase === 'play' && S.map.alive.includes(S.you)) S.text('Meteoritenregen!', W / 2, 0.5, 0.55, Math.floor(t * 2) % 2 ? '#ffb01f' : '#fff');
      // Prozent und Leben
      const ids = S.map.ids, bw = 3.4, left = W / 2 - 1.4 - ids.length * bw / 2;
      ids.forEach((id, i) => {
        const p = s.p.find(q => q[0] === id), x = left + i * bw, col = S.color(id), y = H - 1.35; g.globalAlpha = p ? 1 : 0.35;
        g.fillStyle = 'rgba(10,9,22,.86)'; g.beginPath(); g.moveTo(x + 0.25, y); g.lineTo(x + bw - 0.1, y); g.lineTo(x + bw - 0.35, H - 0.1); g.lineTo(x, H - 0.1); g.fill(); g.fillStyle = col; g.fillRect(x + 0.12, y, 0.12, 1.25);
        const d = p ? p[3] : 0; S.text(p ? d + ' %' : 'raus', x + bw * 0.4, y + 0.66, 0.85, d >= 100 ? '#ff5a3d' : d >= 60 ? '#ffb01f' : '#fff');
        if (p) for (let q = 0; q < p[4]; q++) { g.fillStyle = col; g.beginPath(); g.arc(x + bw - 0.65, y + 0.25 + q * 0.37, 0.13, 0, 7); g.fill(); } g.globalAlpha = 1;
      });
    },
    thumb(g) {
      g.save(); g.scale(24, 24); deck(g, [0.5, 13, 4.3], 0); deck(g, [8, 12, 2.2], 1); g.restore();
      robot(g, 92, 102, 42, '#c6ff3d', { pose: 6, k: 0.5, face: 1, t: 0 }); Looks.halo(g, 148, 66, 40, '#ffb01f', 1); robot(g, 192, 72, 34, '#ff3d81', { pose: 8, face: -1, t: 0 }); robot(g, 262, 52, 30, '#ffb01f', { pose: 0, face: -1, t: 0, hammer: true });
    }
  };
  (root.Games = root.Games || {}).rumble = { name: 'Robo-Rumble', info: 'Hau alle aus der Arena!', max: 4, create, client };
})(globalThis);
