/* Rauswurf: Laufspiel für 2 bis 4 mit je vier Figuren. Stelle je Figur: -1 Haus, 0..39 Rundweg ab eigenem Start, 40..43 Ziel. */
(function (root) {
  'use strict';
  const PATH = []; { let x = 0, y = 4; PATH.push([x, y]); for (const [dx, dy, n] of [[1, 0, 4], [0, -1, 4], [1, 0, 2], [0, 1, 4], [1, 0, 4], [0, 1, 2], [-1, 0, 4], [0, 1, 4], [-1, 0, 2], [0, -1, 4], [-1, 0, 4], [0, -1, 1]]) for (let i = 0; i < n; i++) PATH.push([x += dx, y += dy]); }
  const GOAL = [[1, 5, 1, 0], [5, 1, 0, 1], [9, 5, -1, 0], [5, 9, 0, -1]], YARD = [[0, 0], [9, 0], [9, 9], [0, 9]];
  const cellOf = (seat, pos, i) => pos < 0 ? [YARD[seat][0] + i % 2, YARD[seat][1] + (i >> 1)] : pos < 40 ? PATH[(pos + seat * 10) % 40] : [GOAL[seat][0] + GOAL[seat][2] * (pos - 40), GOAL[seat][1] + GOAL[seat][3] * (pos - 40)];
  /* Figuren, die mit w ziehen dürfen: Bei einer 6 muss eine heraus, und der Start wird zuerst geräumt. */
  function legal(p, w) {
    const ok = i => { const a = p[i], t = a < 0 ? 0 : a + w; if (a < 0 && w !== 6 || t > 43 || p.includes(t)) return false; for (let k = Math.max(40, a + 1); k < t; k++) if (p.includes(k)) return false; return true; };
    const l = [0, 1, 2, 3].filter(ok), yard = p.some(a => a < 0);
    if (yard && w === 6 && !p.includes(0)) return l.filter(i => p[i] < 0);
    const s = p.indexOf(0); return yard && s >= 0 && l.includes(s) ? [s] : l;
  }

  const create = c => Brett(c, m => {
    const n = m.ids.length, seat = Object.fromEntries(m.ids.map((id, i) => [id, n === 2 ? i * 2 : i])); let pos, who, die, tries, last, roll;
    const now = () => m.ids[who], abs = (id, a) => a < 0 || a > 39 ? -1 : (a + seat[id] * 10) % 40;
    const victim = (id, t) => { const at = abs(id, t); if (at < 0) return null; for (const q of m.ids) if (q !== id) { const k = pos[q].findIndex(a => abs(q, a) === at); if (k >= 0) return [q, k]; } return null; };
    /* Kann ohne 6 niemand ziehen, gibt es drei Versuche. */
    const stuck = id => !pos[id].some(a => a >= 0 && a < 40) && [1, 2, 3, 4, 5].every(w => !legal(pos[id], w).length);
    const begin = () => { die = 0; tries = stuck(now()) ? 3 : 1; m.wait = [now()]; }, pass = () => { who = (who + 1) % n; begin(); };
    const far = id => pos[id].reduce((s, a) => s + a + 1, 0);
    return {
      rounds: 1, limit: 30,
      setup() { pos = Object.fromEntries(m.ids.map(id => [id, [-1, -1, -1, -1]])); who = m.int(0, n - 1); last = null; roll = null; begin(); },
      act(id, a) {
        if (id !== now()) return false;
        if (!die) {
          if (a.r !== 1) return false;
          die = m.int(1, 6); roll = { id, w: die, no: (roll ? roll.no : 0) + 1 }; c.emit(['ton', 'wurf']);
          if (!legal(pos[id], die).length) { if (die === 6) begin(); else if (--tries > 0) die = 0; else pass(); }
          return true;
        }
        if (!legal(pos[id], die).includes(a.z)) return false;
        const from = pos[id][a.z], t = from < 0 ? 0 : from + die, v = victim(id, t);
        pos[id] = pos[id].slice(); pos[id][a.z] = t; last = { id, i: a.z, from, no: (last ? last.no : 0) + 1 };
        if (v) { pos[v[0]] = pos[v[0]].slice(); pos[v[0]][v[1]] = -1; c.emit(['ton', 'hit']); c.emit(['ruf', '{} is kicked out!', v[0]]); } else c.emit(['ton', t > 39 ? 'pick' : 'karte']);
        if (pos[id].every(q => q > 39)) { const l = [...m.ids].sort((p, q) => far(q) - far(p)), g = []; for (const q of l) if (g.length && far(g[g.length - 1][0]) === far(q)) g[g.length - 1].push(q); else g.push([q]); m.rank(g); } else if (die === 6) begin(); else pass();
        return true;
      },
      auto(id, level) {
        if (!die) return { r: 1 };
        const l = legal(pos[id], die); if (level === 0) return { z: l[m.int(0, l.length - 1)] };
        /* Wie viele Gegner stehen 1 bis 6 Felder dahinter? */
        const risk = a => { const at = abs(id, a); if (at < 0) return 0; let k = 0; for (const q of m.ids) if (q !== id) { for (const b of pos[q]) { const o = abs(q, b); if (o >= 0) { const d = (at - o + 40) % 40; if (d > 0 && d < 7 && b + d < 40) k++; } } if (at === seat[q] * 10 && pos[q].some(b => b < 0)) k++; } return k; };
        const rate = i => { const a = pos[id][i], t = a < 0 ? 0 : a + die, v = victim(id, t); let s = v ? 30 + pos[v[0]][v[1]] : 0; if (level === 1) return s + t * 0.1 + c.rng() * 6; if (t > 39 && a < 40) s += 5; if (a > 39) s -= 6; return s + (risk(a) * (a + 8) - risk(t) * (t + 8)) * 0.2 + t * 0.6 + c.rng(); };
        return { z: l.map(i => [rate(i), i]).sort((p, q) => q[0] - p[0])[0][1] };
      },
      view: id => ({ pos, seat, die, last, roll, tries, can: die && m.phase === 'play' ? legal(pos[now()], die) : [] }),
      set(o) { if (o.pos) pos = o.pos; if (o.who !== undefined) who = o.who; begin(); if (o.die) die = o.die; }, get pos() { return pos; }, get die() { return die; }
    };
  });

  const DOTS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
  const client = {
    tisch: true, hint: 'Mit einer 6 kommst du heraus!',
    chip: (m, id) => m.pos[id].filter(a => a > 39).length + '/4',
    ask: T => T.m.die ? 'Welche Figur zieht?' : T.m.tries > 1 ? `Würfeln! Noch ${T.m.tries} Versuche.` : 'Würfeln!',
    render(T, h, old) {
      const m = T.m, mine = T.mine, bySeat = Object.fromEntries(m.ids.map(id => [m.seat[id], id])), place = ([x, y]) => `left:${x / 11 * 100}%;top:${y / 11 * 100}%`, kids = [], figs = {};
      const col = s => bySeat[s] ? T.color(bySeat[s]) : '#4a4280';
      PATH.forEach((q, i) => kids.push(h('i.feld' + (i % 10 ? '' : '.start'), { style: place(q) + (i % 10 ? '' : ';--g:' + col(i / 10)) })));
      for (let s = 0; s < 4; s++) for (let k = 0; k < 4; k++) { kids.push(h('i.feld.ziel', { style: place(cellOf(s, 40 + k)) + ';--g:' + col(s) })); if (bySeat[s]) kids.push(h('i.feld.haus', { style: place(cellOf(s, -1, k)) + ';--g:' + col(s) })); }
      for (const id of m.ids) m.pos[id].forEach((a, i) => { const go = mine && id === T.you && m.can.includes(i); figs[id + '/' + i] = h('button.figur4' + (go ? '.geht' : ''), { label: `Figur ${i + 1} von ${T.name(id)}`, disabled: !go, style: place(cellOf(m.seat[id], a, i)) + ';--g:' + T.color(id), onclick: () => T.act({ z: i }) }); kids.push(figs[id + '/' + i]); });
      if (old && old.phase === 'play' && m.last && (!old.last || old.last.no !== m.last.no)) { // Schritt für Schritt laufen
        const { id, i, from } = m.last, to = m.pos[id][i], e = figs[id + '/' + i], end = cellOf(m.seat[id], to, i), steps = from < 0 ? [[-1], [0]] : Array.from({ length: to - from + 1 }, (_, k) => [from + k]);
        if (to >= 0) e.animate(steps.map(([a]) => { const p = cellOf(m.seat[id], a, i); return { transform: `translate(${(p[0] - end[0]) * 100}%,${(p[1] - end[1]) * 100}%)` }; }), { duration: 110 * steps.length, easing: 'linear' });
      }
      const r = m.roll, w = r ? r.w : 0, neu = r && old && (!old.roll || old.roll.no !== r.no), dice = h('div.w' + (neu ? '.roll' : ''), { style: '--g:' + (r ? T.color(r.id) : '#7f78b8') + ';border-color:var(--g)' }, Array.from({ length: 9 }, (_, i) => h('i' + (DOTS[w].includes(i) ? '.an' : ''))));
      return [h('div.lauf', null, kids), h('div.wurf', null, dice, h('span', null, r ? `${T.name(r.id)}: ${r.w}` : ''), h('button', { disabled: !mine || !!m.die, onclick: () => T.act({ r: 1 }) }, 'Würfeln'))];
    },
    thumb(g) {
      const C = ['#c6ff3d', '#28e7ff', '#ff3d81', '#ffb01f'], f = (x, y, c, on) => { g.beginPath(); g.arc(x, y, 11, 0, 7); g.fillStyle = on ? c : '#0a0916'; if (on) Looks.halo(g, x, y, 30, c, 0.7); g.fill(); g.strokeStyle = on ? '#fff' : c; g.lineWidth = 3; g.stroke(); };
      for (let i = 0; i < 9; i++) { f(50 + i * 30, 32, i === 2 ? C[0] : '#6a5fb5', false); f(50 + i * 30, 90, i === 6 ? C[2] : '#6a5fb5', false); } f(290, 61, '#6a5fb5', false);
      f(110, 32, C[0], true); f(200, 32, C[1], true); f(230, 90, C[2], true); f(80, 90, C[3], true);
    }
  };
  (root.Games = root.Games || {}).rauswurf = { name: 'Rauswurf', info: 'Alle vier Figuren ins Ziel bringen', max: 4, create, client, legal, PATH, cellOf };
})(globalThis);
