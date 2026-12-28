/* Neon-Dame: 8x8, Schlagzwang, fliegende Dame. Zu dritt oder viert als Teams, die sich am Brett abwechseln.
   Brett: 64 Zahlen, +1 Stein / +2 Dame von Seite 1 (zieht nach oben), negativ für Seite -1. */
(function (root) {
  'use strict';
  const start = () => Array.from({ length: 64 }, (_, i) => { const x = i % 8, y = i >> 3; return (x + y) % 2 ? (y < 3 ? -1 : y > 4 ? 1 : 0) : 0; });
  const DIRS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  /* Züge eines Steins: [von, nach, geschlagen|-1]; caps = nur Schläge. */
  function from(b, i, caps, out) {
    const p = b[i], s = Math.sign(p), king = Math.abs(p) === 2, x = i % 8, y = i >> 3;
    for (const [dx, dy] of DIRS) {
      if (!king && dy !== -s) continue; // Steine ziehen und schlagen nur vorwärts
      let a = x + dx, c = y + dy, hit = -1;
      while (a >= 0 && a < 8 && c >= 0 && c < 8) {
        const j = c * 8 + a, q = b[j];
        if (!q) { if (hit >= 0 ? caps : !caps) out.push([i, j, hit]); if (!king) break; }
        else if (hit >= 0 || Math.sign(q) === s || !caps) break;
        else hit = j;
        a += dx; c += dy;
      }
    }
    return out;
  }
  /* Alle erlaubten Züge; lock = Stein, der weiterschlagen muss. */
  function moves(b, s, lock) {
    if (lock >= 0) return from(b, lock, true, []);
    const out = []; for (let i = 0; i < 64; i++) if (b[i] * s > 0) from(b, i, true, out);
    if (!out.length) for (let i = 0; i < 64; i++) if (b[i] * s > 0) from(b, i, false, out);
    return out;
  }
  /* Zug ausführen: [neues Brett, Stein der weiterschlagen muss | -1]. */
  function play(b, [f, t, hit]) {
    const n = b.slice(), p = b[f], s = Math.sign(p); n[f] = 0; n[t] = p; if (hit >= 0) n[hit] = 0;
    if (Math.abs(p) === 1 && t >> 3 === (s > 0 ? 0 : 7)) { n[t] = 2 * s; return [n, -1]; }
    return [n, hit >= 0 && from(n, t, true, []).length ? t : -1];
  }
  const rate = b => { let v = 0; for (let i = 0; i < 64; i++) { const p = b[i]; if (!p) continue; const s = Math.sign(p), y = i >> 3, x = i % 8; v += Math.abs(p) === 2 ? s * 3.2 : s * (1 + (s > 0 ? 7 - y : y) * 0.03 + (x === 0 || x === 7 ? 0.04 : 0) + (y === (s > 0 ? 7 : 0) ? 0.08 : 0)); } return v; };
  function search(b, s, lock, depth, lo, hi, budget) {
    const l = moves(b, s, lock); if (!l.length) return -100 - depth;
    if ((depth <= 0 && l[0][2] < 0) || --budget.n < 0) return s * rate(b);
    let best = -1e9;
    for (const mv of l) { const [n, k] = play(b, mv), v = k >= 0 ? search(n, s, k, depth, lo, hi, budget) : -search(n, -s, -1, depth - 1, -hi, -lo, budget); if (v > best) best = v; if (v > lo) lo = v; if (lo >= hi) break; }
    return best;
  }
  function think(b, s, lock, level, rng) {
    const l = moves(b, s, lock); if (l.length === 1) return l[0];
    if (level === 0 && rng() < 0.35) return l[Math.floor(rng() * l.length)];
    const budget = { n: 40000 };
    return l.map(mv => { const [n, k] = play(b, mv), d = [0, 2, 5][level]; return [(k >= 0 ? search(n, s, k, d, -1e9, 1e9, budget) : -search(n, -s, -1, d, -1e9, 1e9, budget)) + rng() * [0.6, 0.15, 0.03][level], mv]; }).sort((p, q) => q[0] - p[0])[0][1];
  }

  const create = c => Brett(c, m => {
    let b, side, team, count, lock, quiet, last;
    const now = () => team[side > 0 ? 0 : 1], turn = () => { const t = now(); m.wait = [t[count[side > 0 ? 0 : 1] % t.length]]; };
    return {
      rounds: 1, limit: 60,
      setup() { const l = m.shuffle([...m.ids]); team = [l.filter((_, i) => i % 2 === 0), l.filter((_, i) => i % 2)]; b = start(); side = 1; count = [0, 0]; lock = -1; quiet = 0; last = null; turn(); },
      act(id, a) {
        if (id !== m.wait[0]) return false;
        const mv = moves(b, side, lock).find(q => q[0] === a.v && q[1] === a.n); if (!mv) return false;
        const man = Math.abs(b[mv[0]]) === 1; [b, lock] = play(b, mv); last = [mv[0], mv[1]];
        c.emit(['ton', mv[2] >= 0 ? 'hit' : 'karte']); if (man && Math.abs(b[mv[1]]) === 2) { c.emit(['ton', 'pick']); c.emit(['ruf', '{} has a king!', id]); }
        quiet = man || mv[2] >= 0 ? 0 : quiet + 1;
        if (lock >= 0) return true;
        count[side > 0 ? 0 : 1]++; const win = now(); side = -side; const lose = now();
        if (!moves(b, side, -1).length) m.rank([win, lose]); else if (quiet >= 30) m.rank([m.ids]); else turn();
        return true;
      },
      auto(id, level) { const mv = think(b, side, lock, level, c.rng); return { v: mv[0], n: mv[1] }; },
      view: id => ({ b, team, side, last, moves: m.phase === 'play' ? moves(b, side, lock) : [], lock }),
      get b() { return b; }, set b(v) { b = v; }, get side() { return side; }, get team() { return team; }
    };
  });

  const client = {
    tisch: true, hint: 'Schlagen ist Pflicht!',
    chip: (m, id) => m.b.filter(p => p && (p > 0) === m.team[0].includes(id)).length,
    ask: T => T.m.lock >= 0 ? 'Weiterschlagen!' : T.m.moves.length && T.m.moves[0][2] >= 0 ? 'Du musst schlagen!' : 'Du bist dran!',
    render(T, h, old) {
      const m = T.m, u = T.ui, flip = m.team[1].includes(T.you), mine = T.mine, can = new Set(mine ? m.moves.map(q => q[0]) : []), col = s => T.color(m.team[s > 0 ? 0 : 1][0]);
      if (m.lock >= 0) u.sel = m.lock; if (!can.has(u.sel)) u.sel = -1;
      const to = new Set(m.moves.filter(q => q[0] === u.sel).map(q => q[1])), cell = [], names = t => t.map(id => T.name(id)).join(' + ');
      for (let k = 0; k < 64; k++) {
        const i = flip ? 63 - k : k, p = m.b[i], dark = ((i % 8) + (i >> 3)) % 2;
        cell[i] = h('button.f' + (dark ? '.dunkel' : '') + (to.has(i) && mine ? '.hin' : '') + (m.last && m.last.includes(i) ? '.letzt' : ''), { label: 'abcdefgh'[i % 8] + (8 - (i >> 3)), onclick: () => { if (!mine) return; if (to.has(i)) { const v = u.sel; u.sel = -1; T.act({ v, n: i }); } else if (can.has(i) && m.lock < 0) { u.sel = i; playSound('karte'); T.paint(T.m); } } },
          p ? h('div.stein' + (can.has(i) ? '.geht' : '') + (u.sel === i ? '.wahl1' : ''), { style: '--g:' + col(p) }, Math.abs(p) === 2 && Looks.svg('krone')) : null);
      }
      if (old && old.phase === 'play' && m.last && String(old.last) !== String(m.last)) { const s = cell[m.last[1]].firstChild; if (s) T.slide(s, cell[m.last[0]]); }
      const top = flip ? 0 : 1; // eigene Seite steht unten
      return [h('div.seite', { style: '--g:' + col(flip ? 1 : -1) }, h('b', null, names(m.team[top]))), h('div.brett.acht', null, flip ? cell.reverse() : cell), h('div.seite', { style: '--g:' + col(flip ? -1 : 1) }, h('b', null, names(m.team[1 - top])))];
    },
    thumb(g) {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 9; x++) { g.fillStyle = (x + y) % 2 ? '#241d4d' : '#0e0b20'; g.fillRect(40 + x * 32, y * 32 - 4, 32, 32); }
      const s = (x, y, c, k) => { Looks.halo(g, x, y, 34, c, 0.6); g.fillStyle = '#0a0916'; g.beginPath(); g.arc(x, y, 14, 0, 7); g.fill(); g.strokeStyle = c; g.lineWidth = 4; g.stroke(); if (k) Looks.icon(g, 'krone', x, y, 16, c); else { g.lineWidth = 2; g.beginPath(); g.arc(x, y, 7, 0, 7); g.stroke(); } };
      Looks.neon(g, '#c6ff3d', 3, () => { g.moveTo(120, 76); g.lineTo(184, 12); }, true); s(120, 76, '#c6ff3d', 1); s(152, 44, '#ff3d81'); s(216, 44, '#ff3d81'); s(248, 76, '#c6ff3d');
    }
  };
  (root.Games = root.Games || {}).dame = { name: 'Neon-Dame', info: 'Schlag alle Steine, zu viert im Team', max: 4, create, client, moves, play, start };
})(globalThis);
