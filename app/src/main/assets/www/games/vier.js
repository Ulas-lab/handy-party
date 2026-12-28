/* Vier-Knaller: Vier gewinnt für 2 bis 4, jeder hat pro Runde eine Bombe. Brett zeilenweise, Zeile 0 oben, Wert = Spielernummer ab 1. */
(function (root) {
  'use strict';
  const drop = (b, w, h, x) => { for (let y = h - 1; y >= 0; y--) if (!b[y * w + x]) return y * w + x; return -1; };
  /* Gewinnreihe durch Feld i, sonst null. */
  function line(b, w, h, i) {
    const p = b[i], x = i % w, y = (i - x) / w; if (!p) return null;
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const l = [i]; for (const s of [1, -1]) for (let a = x + s * dx, c = y + s * dy; a >= 0 && a < w && c >= 0 && c < h && b[c * w + a] === p; a += s * dx, c += s * dy) l.push(c * w + a);
      if (l.length > 3) return l;
    }
    return null;
  }
  /* Bombe auf Spalte x: sprengt die obersten Steine im Umkreis von einem Feld, der Rest rutscht nach. */
  function blast(b, w, h, x) {
    const n = b.slice(), t = drop(b, w, h, x), y = t < 0 ? 0 : Math.min(h - 1, (t - x) / w + 1), gone = [];
    for (let c = y - 1; c <= y + 1; c++) for (let a = x - 1; a <= x + 1; a++) if (a >= 0 && a < w && c >= 0 && c < h && n[c * w + a]) { n[c * w + a] = 0; gone.push(c * w + a); }
    for (let a = 0; a < w; a++) { const s = []; for (let c = h - 1; c >= 0; c--) if (n[c * w + a]) s.push(n[c * w + a]); for (let c = h - 1; c >= 0; c--) n[c * w + a] = s[h - 1 - c] || 0; }
    return [n, gone, y * w + x];
  }
  function rate(b, w, h, me) {
    let v = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      if (x + 3 * dx >= w || y + 3 * dy >= h || y + 3 * dy < 0) continue;
      let p = 0, n = 0; for (let k = 0; k < 4; k++) { const q = b[(y + k * dy) * w + x + k * dx]; if (!q) continue; if (p && q !== p) { n = -1; break; } p = q; n++; }
      if (n > 0) v += (p === me ? 1 : -1) * [0, 1, 6, 25][n];
    }
    return v;
  }

  const create = c => Brett(c, m => {
    const n = m.ids.length, w = n > 2 ? 9 : 7, h = n > 2 ? 7 : 6; let b, who, bomb, last, win, fx;
    const mid = Array.from({ length: w }, (_, i) => i).sort((p, q) => Math.abs(p - (w - 1) / 2) - Math.abs(q - (w - 1) / 2));
    /* me maximiert, alle anderen spielen gegen me. */
    function search(q, turn, me, depth, lo, hi) {
      if (depth === 0) return rate(q, w, h, me);
      let any = false, best = turn === me ? -1e9 : 1e9;
      for (const x of mid) {
        const i = drop(q, w, h, x); if (i < 0) continue; any = true; q[i] = turn;
        const v = line(q, w, h, i) ? (turn === me ? 1e5 + depth : -1e5 - depth) : search(q, turn % n + 1, me, depth - 1, lo, hi); q[i] = 0;
        if (turn === me) { best = Math.max(best, v); lo = Math.max(lo, v); } else { best = Math.min(best, v); hi = Math.min(hi, v); }
        if (lo >= hi) break;
      }
      return any ? best : 0;
    }
    function pass() { who = (who + 1) % n; m.wait = [m.ids[who]]; }
    const won = (l, p) => { win = l; m.end([m.ids[p - 1]], { [m.ids[p - 1]]: 30 }); };
    return {
      rounds: 3, limit: 45, w, h,
      setup() { b = new Array(w * h).fill(0); who = (m.round - 1) % n; bomb = m.ids.map(() => true); last = -1; win = null; fx = null; m.wait = [m.ids[who]]; },
      act(id, a) {
        const p = who + 1; if (id !== m.ids[who]) return false; fx = null;
        if (Number.isInteger(a.b) && a.b >= 0 && a.b < w) {
          if (!bomb[who] || !b.some(Boolean)) return false;
          const [q, gone, at] = blast(b, w, h, a.b); if (!gone.length) return false;
          b = q; bomb[who] = false; last = -1; fx = { at, gone }; c.emit(['ton', 'boom']); c.emit(['ruf', 'Boom!']);
          // Nachrutschende Steine können eine Reihe schließen: Zuerst zählt der Werfer.
          for (let k = 0; k < n; k++) { const z = (who + k) % n + 1; for (let i = 0; i < w * h; i++) if (b[i] === z) { const l = line(b, w, h, i); if (l) { won(l, z); return true; } } }
          pass(); return true;
        }
        if (!Number.isInteger(a.s) || a.s < 0 || a.s >= w) return false;
        const i = drop(b, w, h, a.s); if (i < 0) return false;
        b[i] = p; last = i; c.emit(['ton', 'drop']); const l = line(b, w, h, i);
        if (l) won(l, p); else if (b.every(Boolean)) m.end([], Object.fromEntries(m.ids.map(q => [q, 10]))); else pass();
        return true;
      },
      auto(id, level) {
        const p = who + 1, depth = [1, 2, n === 2 ? 5 : 4][level], cols = mid.filter(x => drop(b, w, h, x) >= 0);
        const score = x => { const i = drop(b, w, h, x); b[i] = p; const v = line(b, w, h, i) ? 1e6 : search(b, p % n + 1, p, depth, -1e9, 1e9); b[i] = 0; return v + c.rng() * [30, 6, 1][level]; };
        if (level === 0 && c.rng() < 0.25) return { s: cols[m.int(0, cols.length - 1)] };
        const l = cols.map(x => [score(x), x]).sort((q, r) => r[0] - q[0]);
        // Sieht der Computer keine Rettung mehr, zündet er seine Bombe.
        if (level && l[0][0] < -9e4 && bomb[who]) {
          const t = mid.map(x => { const [q, gone] = blast(b, w, h, x); return gone.length ? [search(q, p % n + 1, p, depth, -1e9, 1e9), x] : [-1e9, x]; }).sort((q, r) => r[0] - q[0])[0];
          if (t[0] > -9e4) return { b: t[1] };
        }
        return { s: l[0][1] };
      },
      view: id => ({ w, h, b, last, win, fx, bomb: Object.fromEntries(m.ids.map((q, i) => [q, bomb[i]])) }),
      get b() { return b; }, set b(v) { b = v; }
    };
  });

  const client = {
    tisch: true, hint: 'Vier in einer Reihe. Jeder hat eine Bombe!',
    ask: T => T.ui.bomb ? 'Wohin mit der Bombe?' : 'Du bist dran!',
    render(T, h, old) {
      const m = T.m, u = T.ui, mine = T.mine, bomb = m.bomb[T.you]; if (!mine || !bomb) u.bomb = false;
      const cell = m.b.map((p, i) => h('button.loch' + (m.win && m.win.includes(i) ? '.sieg' : ''), { label: 'Spalte ' + (i % m.w + 1), onclick: () => { if (!mine) return; const x = i % m.w; if (u.bomb) { u.bomb = false; T.act({ b: x }); } else T.act({ s: x }); } }, h('div', p ? { style: '--g:' + T.color(m.ids[p - 1]), className: 'chipp' } : null)));
      if (old && old !== m && m.last >= 0 && old.last !== m.last) { const x = m.last % m.w, y = (m.last - x) / m.w; cell[m.last].firstChild.animate([{ transform: `translateY(-${(y + 1) * 115}%)` }, { transform: 'none' }], { duration: 110 + y * 55, easing: 'cubic-bezier(.5,0,1,.6)' }); }
      if (old && old !== m && m.fx && String(old.fx && old.fx.at) !== String(m.fx.at)) m.fx.gone.forEach(i => cell[i].classList.add('knall'));
      return [h('div.brett.vier' + (u.bomb ? '.bombe' : ''), { style: `--n:${m.w};--h:${m.h}` }, cell),
        h('div.knoepfe', null, h('button' + (u.bomb ? '' : '.plain'), { disabled: !mine || !bomb || !m.b.some(Boolean), onclick: () => { u.bomb = !u.bomb; T.paint(T.m); } }, Looks.svg('bomb'), !bomb && m.bomb[T.you] !== undefined ? 'Bombe verbraucht' : u.bomb ? 'Doch nicht' : 'Bombe'))];
    },
    thumb(g) {
      const C = ['', '#c6ff3d', '#ff3d81', '#28e7ff'], b = [[0, 0, 0, 2, 0, 0, 0, 0], [0, 3, 2, 1, 0, 3, 0, 0], [2, 1, 1, 3, 2, 1, 3, 0], [1, 3, 2, 2, 1, 3, 2, 1]];
      b.forEach((r, y) => r.forEach((p, x) => { const a = 62 + x * 31, c = 4 + y * 31; g.fillStyle = '#0a0916'; g.beginPath(); g.arc(a, c, 12, 0, 7); g.fill(); if (!p) return; Looks.halo(g, a, c, 26, C[p], 0.45); g.strokeStyle = C[p]; g.lineWidth = 4.5; g.beginPath(); g.arc(a, c, 10, 0, 7); g.stroke(); }));
      Looks.halo(g, 240, 26, 50, '#ffb01f', 0.9); Looks.icon(g, 'bomb', 240, 24, 40, '#fff');
    }
  };
  (root.Games = root.Games || {}).vier = { name: 'Vier-Knaller', info: 'Vier gewinnt mit Bomben', max: 4, create, client, line, blast, drop };
})(globalThis);
