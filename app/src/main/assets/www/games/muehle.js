/* Neon-Mühle: 24 Punkte, drei Ringe zu je acht. Setzen, ziehen, mit drei Steinen springen. Zu dritt oder viert als Teams.
   Punkt = Ring*8 + Stelle (0 oben links, im Uhrzeigersinn); Seite 1 beginnt, Seite -1 folgt. */
(function (root) {
  'use strict';
  const BASE = [[0, 0], [3, 0], [6, 0], [6, 3], [6, 6], [3, 6], [0, 6], [0, 3]];
  const XY = Array.from({ length: 24 }, (_, i) => BASE[i % 8].map(v => 3 + (v - 3) * (3 - (i >> 3)) / 3));
  const NEXT = XY.map((_, i) => { const r = i >> 3, k = i % 8, l = [r * 8 + (k + 1) % 8, r * 8 + (k + 7) % 8]; if (k % 2) { if (r) l.push(i - 8); if (r < 2) l.push(i + 8); } return l; });
  const MILLS = []; for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k += 2) MILLS.push([r * 8 + k, r * 8 + k + 1, r * 8 + (k + 2) % 8]); for (let k = 1; k < 8; k += 2) MILLS.push([k, k + 8, k + 16]);
  const OF = XY.map((_, i) => MILLS.filter(l => l.includes(i)));
  const mill = (b, i) => OF[i].some(l => l.every(k => b[k] === b[i]));
  const count = (b, s) => { let n = 0; for (const p of b) if (p === s) n++; return n; };
  /* Steine, die Seite s wegnehmen darf: keine aus einer Mühle, außer es gibt nur solche. */
  const takes = (b, s) => { const all = []; for (let i = 0; i < 24; i++) if (b[i] === -s) all.push(i); const free = all.filter(i => !mill(b, i)); return free.length ? free : all; };
  /* Züge [von|-1, nach]; hand = Steine, die s noch setzen muss. */
  function moves(b, s, hand) {
    const out = [], free = []; for (let i = 0; i < 24; i++) if (!b[i]) free.push(i);
    if (hand) return free.map(i => [-1, i]);
    const fly = count(b, s) === 3;
    for (let i = 0; i < 24; i++) if (b[i] === s) for (const n of fly ? free : NEXT[i]) if (!b[n]) out.push([i, n]);
    return out;
  }
  const h = (hand, s) => hand[s > 0 ? 0 : 1];
  function rate(b, s, hand) {
    let v = (count(b, s) + h(hand, s) - count(b, -s) - h(hand, -s)) * 10;
    for (const l of MILLS) { let a = 0, z = 0; for (const k of l) if (b[k] === s) a++; else if (b[k]) z++; if (!z) v += [0, 0.2, 1.5, 3][a]; if (!a) v -= [0, 0.2, 1.5, 3][z]; }
    for (let i = 0; i < 24; i++) if (b[i]) for (const n of NEXT[i]) if (!b[n]) v += b[i] === s ? 0.25 : -0.25;
    return v;
  }
  /* Alle Folgestellungen eines Zugs, bei geschlossener Mühle eine je weggenommenem Stein. */
  function after(b, s, hand, [f, t]) {
    const n = b.slice(), q = hand.slice(); if (f >= 0) n[f] = 0; else q[s > 0 ? 0 : 1]--; n[t] = s;
    if (!mill(n, t)) return [[n, q, -1]];
    const l = takes(n, s); return l.length ? l.map(k => { const o = n.slice(); o[k] = 0; return [o, q, k]; }) : [[n, q, -1]];
  }
  const lost = (b, s, hand) => !h(hand, s) && count(b, s) < 3 || !moves(b, s, h(hand, s)).length;
  function search(b, s, hand, depth, lo, hi, bud) {
    if (lost(b, s, hand)) return -1000 - depth;
    if (depth <= 0 || --bud.n < 0) return rate(b, s, hand);
    let best = -1e9;
    for (const mv of moves(b, s, h(hand, s))) for (const [n, q] of after(b, s, hand, mv)) { const v = -search(n, -s, q, depth - 1, -hi, -lo, bud); if (v > best) best = v; if (v > lo) lo = v; if (lo >= hi) return best; }
    return best;
  }
  function think(b, s, hand, level, rng) {
    const l = moves(b, s, h(hand, s)); if (level === 0 && rng() < 0.3) return l[Math.floor(rng() * l.length)];
    const bud = { n: 14000 }, d = [0, 1, 3][level]; let best = -1e9, mv = l[0];
    for (const m of l) for (const [n, q] of after(b, s, hand, m)) { const v = -search(n, -s, q, d, -1e9, 1e9, bud) + rng() * [4, 1, 0.1][level]; if (v > best) { best = v; mv = m; } }
    return mv;
  }
  function grab(b, s, hand, level, rng) { const bud = { n: 9000 }; return takes(b, s).map(k => { const n = b.slice(); n[k] = 0; return [-search(n, -s, hand, [0, 1, 2][level], -1e9, 1e9, bud) + rng() * [12, 1, 0.1][level], k]; }).sort((p, q) => q[0] - p[0])[0][1]; }

  const create = c => Brett(c, m => {
    let b, side, team, turns, hand, take, quiet, last, seen;
    const ix = () => side > 0 ? 0 : 1, turn = () => { const t = team[ix()]; m.wait = [t[turns[ix()] % t.length]]; };
    function next() {
      take = false; turns[ix()]++; const win = team[ix()]; side = -side; const lose = team[ix()], key = b.join() + side; seen[key] = (seen[key] || 0) + 1;
      if (lost(b, side, hand)) m.rank([win, lose]); else if (quiet >= 60 || !hand[0] && !hand[1] && seen[key] >= 3) m.rank([m.ids]); else turn();
    }
    return {
      rounds: 1, limit: 60,
      setup() { const l = m.shuffle([...m.ids]); team = [l.filter((_, i) => i % 2 === 0), l.filter((_, i) => i % 2)]; b = new Array(24).fill(0); side = 1; turns = [0, 0]; hand = [9, 9]; take = false; quiet = 0; last = null; seen = {}; turn(); },
      act(id, a) {
        if (id !== m.wait[0]) return false;
        if (take) { if (!takes(b, side).includes(a.t)) return false; b = b.slice(); b[a.t] = 0; last = [last[0], last[1], a.t]; c.emit(['ton', 'hit']); next(); return true; }
        const mv = moves(b, side, hand[ix()]).find(q => q[0] === (a.v === undefined ? -1 : a.v) && q[1] === a.n); if (!mv) return false;
        b = b.slice(); if (mv[0] >= 0) { b[mv[0]] = 0; quiet++; } else hand[ix()]--; b[mv[1]] = side; last = [mv[0], mv[1], -1];
        if (mill(b, mv[1]) && takes(b, side).length) { take = true; quiet = 0; c.emit(['ton', 'pick']); return true; }
        c.emit(['ton', 'karte']); next(); return true;
      },
      auto(id, level) { if (take) return { t: grab(b, side, hand, level, c.rng) }; const [v, n] = think(b, side, hand, level, c.rng); return v < 0 ? { n } : { v, n }; },
      view: () => ({ b, team, side, last, hand, take, moves: m.phase !== 'play' ? [] : take ? takes(b, side) : moves(b, side, hand[ix()]) }),
      set(o) { if (o.b) b = o.b; if (o.hand) hand = o.hand; if (o.side) { side = o.side; turn(); } }, get b() { return b; }, get hand() { return hand; }, get team() { return team; }
    };
  });

  const client = {
    tisch: true, hint: 'Drei in einer Reihe: Stein wegnehmen!',
    chip: (m, id) => { const s = m.team[0].includes(id) ? 1 : -1; return m.b.filter(p => p === s).length + m.hand[s > 0 ? 0 : 1]; },
    ask: T => T.m.take ? 'Mühle! Nimm einen Stein weg.' : T.m.hand[T.m.side > 0 ? 0 : 1] ? 'Setz einen Stein!' : 'Zieh einen Stein!',
    render(T, el, old) {
      const m = T.m, u = T.ui, mine = T.mine, s = m.side, put = !m.take && m.moves.length && m.moves[0][0] < 0, col = q => T.color(m.team[q > 0 ? 0 : 1][0]), me = m.team[1].includes(T.you) ? -1 : 1;
      const can = new Set(mine && !m.take && !put ? m.moves.map(q => q[0]) : []); if (!can.has(u.sel)) u.sel = -1;
      const to = new Set(mine && !m.take ? m.moves.filter(q => q[0] === (put ? -1 : u.sel)).map(q => q[1]) : []), kill = new Set(mine && m.take ? m.moves : []);
      const cell = m.b.map((p, i) => el('button.punkt' + (to.has(i) ? put ? '.frei' : '.hin' : '') + (m.last && (m.last[0] === i || m.last[1] === i || m.last[2] === i) ? '.letzt' : ''), { label: 'Punkt ' + (i + 1), style: `left:${8 + XY[i][0] * 14}%;top:${8 + XY[i][1] * 14}%`, onclick: () => {
        if (!mine) return; if (m.take) { if (kill.has(i)) T.act({ t: i }); } else if (to.has(i)) { const v = u.sel; u.sel = -1; T.act(put ? { n: i } : { v, n: i }); } else if (can.has(i)) { u.sel = i; playSound('karte'); T.paint(T.m); } } },
        p ? el('div.stein' + (can.has(i) ? '.geht' : '') + (kill.has(i) ? '.weg' : '') + (u.sel === i ? '.wahl1' : ''), { style: '--g:' + col(p) }) : null));
      if (old && old.phase === 'play' && m.last && m.last[0] >= 0 && String(old.last) !== String(m.last) && m.last[2] < 0 && cell[m.last[1]].firstChild) T.slide(cell[m.last[1]].firstChild, cell[m.last[0]]);
      const seat = q => el('div.seite', { style: '--g:' + col(q) }, el('b', null, m.team[q > 0 ? 0 : 1].map(id => T.name(id)).join(' + ')), el('span.vorrat', null, Array.from({ length: m.hand[q > 0 ? 0 : 1] }, () => el('i'))));
      const lines = document.createElement('div'); lines.className = 'linien'; lines.innerHTML = '<svg viewBox="0 0 100 100"><path d="M8 8H92V92H8ZM22 22H78V78H22ZM36 36H64V64H36ZM50 8V36M50 64V92M8 50H36M64 50H92"/></svg>';
      return [seat(-me), el('div.muehle', null, lines, cell), seat(me)];
    },
    thumb(g) {
      Looks.neon(g, '#7a6be0', 2.5, () => { for (const r of [58, 38, 18]) g.rect(180 - r, 60 - r, 2 * r, 2 * r); g.moveTo(180, 2); g.lineTo(180, 42); g.moveTo(180, 78); g.lineTo(180, 118); g.moveTo(122, 60); g.lineTo(162, 60); g.moveTo(198, 60); g.lineTo(238, 60); });
      const s = (x, y, c) => { Looks.halo(g, x, y, 28, c, 0.6); g.fillStyle = '#0a0916'; g.strokeStyle = c; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); g.stroke(); };
      s(122, 60, '#c6ff3d'); s(142, 60, '#c6ff3d'); s(162, 60, '#c6ff3d'); s(180, 22, '#ff3d81'); s(218, 98, '#ff3d81'); s(238, 2, '#ff3d81');
    }
  };
  (root.Games = root.Games || {}).muehle = { name: 'Neon-Mühle', info: 'Drei in einer Reihe, zu viert im Team', max: 4, create, client, moves, takes, mill, MILLS, NEXT };
})(globalThis);
