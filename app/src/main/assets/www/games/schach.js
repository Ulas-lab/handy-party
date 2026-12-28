/* Neon-Schach mit allen Regeln (Rochade, en passant, Umwandlung zur Dame, Patt, Remis). Zu dritt oder viert als Teams.
   Stellung {b, s, c, e}: b = 64 Felder ab a8, Weiß positiv (1 Bauer 2 Springer 3 Läufer 4 Turm 5 Dame 6 König),
   s = Seite am Zug, c = Rochaderechte (1 K, 2 D weiß, 4 K, 8 D schwarz), e = Feld für en passant oder -1. */
(function (root) {
  'use strict';
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]], ALL = [...LINE, ...DIAG], JUMP = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const start = () => ({ b: [4, 2, 3, 5, 6, 3, 2, 4].map(p => -p).concat(new Array(8).fill(-1), new Array(32).fill(0), new Array(8).fill(1), [4, 2, 3, 5, 6, 3, 2, 4]), s: 1, c: 15, e: -1 });
  const on = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8;
  /* Greift Seite s das Feld i an? */
  function hits(b, i, s) {
    const x = i & 7, y = i >> 3;
    for (const dx of [-1, 1]) if (on(x + dx, y + s) && b[(y + s) * 8 + x + dx] === s) return true;
    for (const [dx, dy] of JUMP) if (on(x + dx, y + dy) && b[(y + dy) * 8 + x + dx] === 2 * s) return true;
    for (let k = 0; k < 8; k++) {
      const [dx, dy] = ALL[k]; let a = x + dx, c = y + dy, n = 1;
      while (on(a, c)) { const p = b[c * 8 + a] * s; if (p) { if (p === 5 || p === (k < 4 ? 4 : 3) || n === 1 && p === 6) return true; break; } a += dx; c += dy; n++; }
    }
    return false;
  }
  const check = (b, s) => hits(b, b.indexOf(6 * s), -s);
  function pseudo(S, caps) {
    const { b, s } = S, out = [];
    for (let i = 0; i < 64; i++) {
      const p = b[i] * s; if (p <= 0) continue; const x = i & 7, y = i >> 3;
      if (p === 1) {
        const f = i - 8 * s, last = y === (s > 0 ? 1 : 6);
        if (!b[f] && (!caps || last)) { out.push([i, f]); if (!caps && y === (s > 0 ? 6 : 1) && !b[f - 8 * s]) out.push([i, f - 8 * s]); }
        for (const dx of [-1, 1]) if (on(x + dx, y - s)) { const t = f + dx; if (b[t] * s < 0 || t === S.e) out.push([i, t]); }
      } else if (p === 2 || p === 6) {
        for (const [dx, dy] of p === 2 ? JUMP : ALL) if (on(x + dx, y + dy)) { const t = (y + dy) * 8 + x + dx, q = b[t] * s; if (q < 0 || !q && !caps) out.push([i, t]); }
        if (p === 6 && !caps) {
          const r = s > 0 ? S.c & 3 : S.c >> 2 & 3;
          if (r && !hits(b, i, -s)) { if (r & 1 && !b[i + 1] && !b[i + 2] && !hits(b, i + 1, -s)) out.push([i, i + 2]); if (r & 2 && !b[i - 1] && !b[i - 2] && !b[i - 3] && !hits(b, i - 1, -s)) out.push([i, i - 2]); }
        }
      } else for (const [dx, dy] of p === 3 ? DIAG : p === 4 ? LINE : ALL) { let a = x + dx, c = y + dy; while (on(a, c)) { const t = c * 8 + a, q = b[t] * s; if (q > 0) break; if (q < 0 || !caps) out.push([i, t]); if (q) break; a += dx; c += dy; } }
    }
    return out;
  }
  const RIGHT = { 60: 3, 63: 1, 56: 2, 4: 12, 7: 4, 0: 8 };
  function play(S, [f, t]) {
    const b = S.b.slice(), s = S.s, p = b[f] * s; b[t] = b[f]; b[f] = 0;
    if (p === 1) { if (t === S.e) b[t + 8 * s] = 0; if (t < 8 || t > 55) b[t] = 5 * s; }
    if (p === 6 && Math.abs(t - f) === 2) { const r = t > f ? f + 3 : f - 4; b[(f + t) / 2] = b[r]; b[r] = 0; }
    return { b, s: -s, c: S.c & ~(RIGHT[f] || 0) & ~(RIGHT[t] || 0), e: p === 1 && Math.abs(t - f) === 16 ? (f + t) / 2 : -1 };
  }
  const moves = S => pseudo(S).filter(mv => !check(play(S, mv).b, S.s));
  const key = S => S.b.join() + S.s + S.c + '/' + S.e;
  /* Reicht das Material beider Seiten nicht mehr zum Matt? */
  const thin = b => { const l = b.filter(p => p && Math.abs(p) !== 6).map(Math.abs); return !l.length || l.length === 1 && (l[0] === 2 || l[0] === 3); };

  const VAL = [0, 100, 320, 335, 500, 950, 0];
  function rate(S) {
    let v = 0, big = 0; const { b } = S; for (let i = 0; i < 64; i++) if (Math.abs(b[i]) > 1 && Math.abs(b[i]) < 6) big++;
    for (let i = 0; i < 64; i++) {
      const p = b[i]; if (!p) continue; const s = p > 0 ? 1 : -1, k = p * s, x = i & 7, y = s > 0 ? i >> 3 : 7 - (i >> 3), mid = 3.5 - Math.max(Math.abs(x - 3.5), Math.abs(y - 3.5));
      v += s * (VAL[k] + (k === 1 ? (6 - y) * (big < 7 ? 12 : 4) + (mid >= 2 ? 14 : 0) : k === 2 ? mid * 12 : k === 3 ? mid * 7 - (y === 7 ? 12 : 0) : k === 4 ? (y === 1 ? 18 : 0) : k === 5 ? mid * 3 : big > 5 ? (y === 7 ? (x > 5 || x < 3 ? 28 : 0) : -22 * (7 - y)) : mid * 14));
    }
    return v * S.s;
  }
  const order = (S, l) => l.map(mv => { const q = Math.abs(S.b[mv[1]]); return [q ? 10 * VAL[q] - VAL[Math.abs(S.b[mv[0]])] + 1e4 : 0, mv]; }).sort((a, z) => z[0] - a[0]).map(q => q[1]);
  function calm(S, lo, hi, bud) {
    const base = rate(S); if (base >= hi || --bud.n < 0) return base; if (base > lo) lo = base;
    for (const mv of order(S, pseudo(S, true))) { if (Math.abs(S.b[mv[1]]) === 6) return 9e4; const v = -calm(play(S, mv), -hi, -lo, bud); if (v >= hi) return v; if (v > lo) lo = v; }
    return lo;
  }
  function search(S, depth, lo, hi, bud, deep) {
    if (depth <= 0) return deep ? calm(S, lo, hi, bud) : rate(S);
    if (--bud.n < 0) return 0;
    let any = false;
    for (const mv of order(S, pseudo(S))) { const n = play(S, mv); if (check(n.b, S.s)) continue; any = true; const v = -search(n, depth - 1, -hi, -lo, bud, deep); if (v >= hi) return v; if (v > lo) lo = v; }
    return any ? lo : check(S.b, S.s) ? -5e4 - depth : 0;
  }
  /* Schrittweise tiefer, bis das Rechenbudget verbraucht ist; so bleibt der Zug auch auf langsamen Handys kurz. */
  function think(S, level, rng, seen) {
    let l = order(S, moves(S)); if (level === 0 && rng() < 0.3) return l[Math.floor(rng() * l.length)];
    const bud = { n: [900, 2500, 9000][level] }, max = [1, 2, 5][level], noise = [90, 25, 4][level], fuzz = new Map(l.map(mv => [mv, rng() * noise - (seen && seen[key(play(S, mv))] || 0) * 40])); let best = l[0];
    for (let d = 1; d <= max; d++) {
      const got = []; let lo = -1e9;
      for (const mv of l) { const v = -search(play(S, mv), d - 1, -1e9, -lo + noise + 90, bud, level > 0) + fuzz.get(mv); if (bud.n < 0 && d > 1) break; got.push([v, mv]); if (v > lo) lo = v; }
      if (bud.n < 0 && d > 1) break;
      got.sort((a, z) => z[0] - a[0]); l = got.map(q => q[1]); best = l[0];
    }
    return best;
  }

  const create = c => Brett(c, m => {
    let S, team, turns, quiet, last, seen, legal;
    const ix = () => S.s > 0 ? 0 : 1, turn = () => { const t = team[ix()]; m.wait = [t[turns[ix()] % t.length]]; };
    const set = n => { S = n; legal = moves(S); };
    return {
      rounds: 1, limit: 60,
      setup() { const l = m.shuffle([...m.ids]); team = [l.filter((_, i) => i % 2 === 0), l.filter((_, i) => i % 2)]; turns = [0, 0]; quiet = 0; last = null; seen = {}; set(start()); turn(); },
      act(id, a) {
        if (id !== m.wait[0]) return false;
        const mv = legal.find(q => q[0] === a.v && q[1] === a.n); if (!mv) return false;
        const man = Math.abs(S.b[mv[0]]) === 1, hit = S.b[mv[1]] || man && mv[1] === S.e, win = team[ix()]; turns[ix()]++;
        set(play(S, mv)); last = mv; quiet = man || hit ? 0 : quiet + 1; if (man || hit) seen = {}; const k = key(S); seen[k] = (seen[k] || 0) + 1;
        c.emit(['ton', hit ? 'hit' : 'karte']); if (man && Math.abs(S.b[mv[1]]) === 5) c.emit(['ton', 'pick']);
        const chk = check(S.b, S.s);
        if (!legal.length) { if (chk) { c.emit(['ruf', 'Checkmate!']); m.rank([win, team[ix()]]); } else m.rank([m.ids]); }
        else if (quiet >= 100 || seen[k] >= 3 || thin(S.b)) m.rank([m.ids]);
        else { if (chk) c.emit(['ruf', 'Check!']); turn(); }
        return true;
      },
      auto(id, level) { const mv = think(S, level, c.rng, seen); return { v: mv[0], n: mv[1] }; },
      view: () => ({ b: S.b, team, side: S.s, last, moves: m.phase === 'play' ? legal : [], check: check(S.b, S.s) }),
      set, get S() { return S; }, get team() { return team; }
    };
  });

  // Eigene Figuren im 24er-Raster.
  const FIG = {
    1: 'M12 4a4 4 0 0 1 2.600 7l2.400 6H7l2.400-6A4 4 0 0 1 12 4zM5 18h14v3H5z',
    2: 'M8 2l3 2c5 0 8 4 8 9v4H8c0-4 4-5 4-8l-5 3-3-2 3-5zM5 18h14v3H5z',
    3: 'M12 1l2 2-1 1c3 2 4 4 4 7c0 2-1 4-2 6H9c-1-2-2-4-2-6c0-3 1-5 4-7l-1-1zM11 8v2H9v2h2v3h2v-3h2v-2h-2V8zM5 18h14v3H5z',
    4: 'M5 3h3v2h2.500V3h3v2H16V3h3v6h-2v8H7V9H5zM4 18h16v3H4z',
    5: 'M2 6l4 4 1.500-7L12 9l4.500-6L18 10l4-4-3 11H5zM4 18h16v3H4z',
    6: 'M11 0h2v2h2v2h-2v2c5-2 9 0 9 4c0 3-2 5-4 7H6c-2-2-4-4-4-7c0-4 4-6 9-4V4H9V2h2zM4 18h16v3H4z'
  };
  const NAME = ['', 'Bauer', 'Springer', 'Läufer', 'Turm', 'Dame', 'König'];
  const fig = k => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 24 24" class="figur" aria-hidden="true"><path fill-rule="evenodd" d="${FIG[k]}"/></svg>`; return t.content.firstChild; };
  const client = {
    tisch: true, hint: 'Tipp eine Figur an, dann das Ziel!',
    chip: (m, id) => m.b.filter(p => p && (p > 0) === m.team[0].includes(id)).length,
    ask: T => T.m.check ? 'Schach! Rette deinen König.' : 'Du bist dran!',
    render(T, h, old) {
      const m = T.m, u = T.ui, flip = m.team[1].includes(T.you), mine = T.mine, can = new Set(mine ? m.moves.map(q => q[0]) : []), col = s => T.color(m.team[s > 0 ? 0 : 1][0]), cell = []; if (!can.has(u.sel)) u.sel = -1;
      const to = new Set(m.moves.filter(q => q[0] === u.sel).map(q => q[1])), names = t => t.map(id => T.name(id)).join(' + ');
      for (let k = 0; k < 64; k++) {
        const i = flip ? 63 - k : k, p = m.b[i], a = Math.abs(p);
        cell[i] = h('button.f' + ((i % 8 + (i >> 3)) % 2 ? '.dunkel' : '') + (to.has(i) ? p ? '.beute' : '.hin' : '') + (m.last && m.last.includes(i) ? '.letzt' : '') + (m.check && p === 6 * m.side ? '.alarm' : ''), { label: 'abcdefgh'[i % 8] + (8 - (i >> 3)) + (p ? ' ' + NAME[a] : ''), onclick: () => { if (!mine) return; if (to.has(i)) { const v = u.sel; u.sel = -1; T.act({ v, n: i }); } else if (can.has(i)) { u.sel = u.sel === i ? -1 : i; playSound('karte'); T.paint(T.m); } } },
          p ? h('div.schachfigur' + (p < 0 ? '.hohl' : '') + (u.sel === i ? '.wahl1' : ''), { style: '--g:' + col(p) }, fig(a)) : null);
      }
      if (old && old.phase === 'play' && m.last && String(old.last) !== String(m.last)) { const s = cell[m.last[1]].firstChild; if (s) T.slide(s, cell[m.last[0]]); }
      const top = flip ? 0 : 1, seat = t => h('div.seite', { style: '--g:' + col(t ? -1 : 1) }, h('b', null, names(m.team[t])));
      return [seat(top), h('div.brett.acht.schach', null, flip ? cell.reverse() : cell), seat(1 - top)];
    },
    thumb(g) {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 9; x++) { g.fillStyle = (x + y) % 2 ? '#241d4d' : '#0e0b20'; g.fillRect(40 + x * 32, y * 32 - 4, 32, 32); }
      const f = (k, x, y, c, s) => { Looks.halo(g, x, y, s * 0.8, c, 0.55); g.save(); g.translate(x - s / 2, y - s / 2); g.scale(s / 24, s / 24); g.fillStyle = c; g.fill(new Path2D(FIG[k]), 'evenodd'); g.restore(); };
      f(2, 110, 62, '#c6ff3d', 70); f(6, 190, 58, '#c6ff3d', 76); f(5, 268, 62, '#ff3d81', 68);
    }
  };
  (root.Games = root.Games || {}).schach = { name: 'Neon-Schach', info: 'Setz den König matt, zu viert im Team', max: 4, create, client, start, moves, play, check, think, key };
})(globalThis);
