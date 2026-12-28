/* Flotten-Kampf: Schiffe versenken für 2 bis 4. Schiff = [x, y, d] (d 0 waagerecht, 1 senkrecht), Längen in LENS. */
(function (root) {
  'use strict';
  const N = 10, LENS = [5, 4, 3, 3, 2];
  const cells = (s, len) => Array.from({ length: len }, (_, i) => (s[1] + (s[2] ? i : 0)) * N + s[0] + (s[2] ? 0 : i));
  const around = i => { const out = [], x = i % N, y = (i - x) / N; for (let b = Math.max(0, y - 1); b <= Math.min(N - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(N - 1, x + 1); a++) out.push(b * N + a); return out; };
  const inside = (s, len) => Array.isArray(s) && [0, 1].every(k => Number.isInteger(s[k]) && s[k] >= 0 && s[k] < N) && (s[2] === 0 || s[2] === 1) && s[s[2]] + len <= N;
  /* Alle Schiffe im Feld, keins berührt ein anderes. */
  function valid(list) {
    if (!Array.isArray(list) || list.length !== LENS.length) return false;
    const block = new Set();
    for (let i = 0; i < LENS.length; i++) { if (!inside(list[i], LENS[i])) return false; const c = cells(list[i], LENS[i]); if (c.some(q => block.has(q))) return false; c.forEach(q => around(q).forEach(p => block.add(p))); }
    return true;
  }
  function random(rng) {
    for (;;) {
      const list = [];
      for (const len of LENS) for (let k = 0; k < 60; k++) { const d = rng() < 0.5 ? 0 : 1, a = Math.floor(rng() * (N - len + 1)), b = Math.floor(rng() * N), s = d ? [b, a, 1] : [a, b, 0], mine = cells(s, len); if (!list.some((q, i) => cells(q, LENS[i]).some(p => around(p).some(r => mine.includes(r))))) { list.push(s); break; } }
      if (list.length === LENS.length) return list;
    }
  }

  const create = c => Brett(c, m => {
    let fleet, marks, hits, who, started, out, shot; // marks: 0 unbekannt, 1 Wasser, 2 Treffer, 3 versenkt, 4 sicher leer
    const left = id => LENS.map((l, i) => i).filter(i => hits[id][i] < LENS[i]);
    function next() { do who = (who + 1) % m.ids.length; while (!m.alive.has(m.ids[who])); m.wait = [m.ids[who]]; }
    return {
      rounds: 1, limit: 60,
      setup() { fleet = {}; marks = {}; hits = {}; started = false; out = []; shot = null; m.ids.forEach(id => { marks[id] = new Array(N * N).fill(0); hits[id] = LENS.map(() => 0); }); m.wait = [...m.ids]; },
      act(id, a) {
        if (!started) {
          if (fleet[id] || !valid(a.s)) return false;
          fleet[id] = a.s.map(s => s.slice(0, 3)); m.wait = m.wait.filter(q => q !== id);
          if (!m.wait.length) { started = true; who = m.int(0, m.ids.length - 1); m.wait = [m.ids[who]]; c.emit(['ruf', 'Fire at will!']); }
          return true;
        }
        const q = a.q, i = a.i;
        if (id !== m.ids[who] || q === id || !m.alive.has(q) || !Number.isInteger(i) || i < 0 || i >= N * N || marks[q][i]) return false;
        const k = fleet[q].findIndex((s, j) => cells(s, LENS[j]).includes(i));
        if (k < 0) { marks[q][i] = 1; shot = [q, i, 1, id]; c.emit(['ton', 'platsch']); next(); return true; }
        marks[q][i] = 2; hits[q][k]++; shot = [q, i, 2, id]; c.emit(['ton', 'boom']);
        if (hits[q][k] === LENS[k]) {
          const ship = cells(fleet[q][k], LENS[k]); ship.forEach(p => { marks[q][p] = 3; around(p).forEach(r => { if (!marks[q][r]) marks[q][r] = 4; }); }); shot[2] = 3;
          if (!left(q).length) { m.alive.delete(q); out.unshift([q]); if (m.alive.size === 1) m.rank([[...m.alive], ...out]); } else c.emit(['ruf', 'Ship sunk!']);
        }
        return true; // Treffer: gleich noch einmal
      },
      auto(id, level) {
        if (!started) return { s: random(c.rng) };
        const foes = [...m.alive].filter(q => q !== id), open = q => marks[q].some(v => v === 2);
        const q = level ? foes.sort((a, b) => open(b) - open(a) || left(a).length - left(b).length)[0] : foes[m.int(0, foes.length - 1)], b = marks[q], free = b.map((v, i) => i).filter(i => !b[i]);
        const pick = l => l[m.int(0, l.length - 1)];
        if (level < 2) {
          const wounded = b.map((v, i) => i).filter(i => b[i] === 2);
          if (wounded.length && (level || c.rng() < 0.35)) {
            const near = i => [i % N ? i - 1 : -1, i % N < N - 1 ? i + 1 : -1, i - N, i + N].filter(p => p >= 0 && p < N * N && !b[p]);
            const line = wounded.length > 1 ? wounded.flatMap(i => near(i).filter(p => wounded.includes(2 * i - p))) : [], l = line.length ? line : wounded.flatMap(near);
            if (l.length) return { q, i: pick(l) };
          }
          const grid = level ? free.filter(i => (i % N + Math.floor(i / N)) % 2) : free; // jedes Schiff liegt auf mindestens einem dieser Felder
          return { q, i: pick(grid.length ? grid : free) };
        }
        // Schwer: zählt, wie viele mögliche Schiffslagen jedes Feld bedecken.
        const heat = new Array(N * N).fill(0);
        for (const j of left(q)) for (let d = 0; d < 2; d++) for (let i = 0; i < N * N; i++) { const s = [i % N, Math.floor(i / N), d]; if (!inside(s, LENS[j])) continue; const p = cells(s, LENS[j]); if (p.some(r => b[r] && b[r] !== 2)) continue; const w = Math.pow(30, p.filter(r => b[r] === 2).length); p.forEach(r => { if (!b[r]) heat[r] += w; }); }
        const best = Math.max(...free.map(i => heat[i])); return { q, i: pick(free.filter(i => heat[i] === best)) };
      },
      view: id => ({ started, fleet: fleet[id] || null, marks: Object.fromEntries(m.ids.map(q => [q, marks[q].join('')])), ships: Object.fromEntries(m.ids.map(q => [q, left(q).map(i => LENS[i])])), shot, all: m.phase === 'end' ? fleet : null }),
      get fleet() { return fleet; }, get marks() { return marks; }, get started() { return started; }, first(id) { who = m.ids.indexOf(id); m.wait = [id]; }
    };
  });

  /* Zeichnet ein Seefeld. ships: Liste oder null; tap(i): Feld angetippt. */
  function sea(T, h, marks, ships, col, tap, aim, shot) {
    const own = new Map(); (ships || []).forEach((s, k) => cells(s, LENS[k]).forEach((i, n) => own.set(i, [s[2], n === 0, n === LENS[k] - 1])));
    return h('div.see' + (tap ? '.ziel' : ''), { style: '--g:' + col }, Array.from({ length: N * N }, (_, i) => {
      const v = marks[i], o = own.get(i), e = h((tap ? 'button' : 'div') + '.m' + v + (o ? '.schiff' + (o[0] ? '.hoch' : '') + (o[1] ? '.bug' : '') + (o[2] ? '.heck' : '') : '') + (aim === i ? '.visier' : '') + (shot === i ? '.frisch' : ''), tap ? { onclick: () => tap(i), label: 'ABCDEFGHIJ'[i % N] + (Math.floor(i / N) + 1) } : null, h('i'));
      return e;
    }));
  }
  /* Aufstellen: ziehen verschiebt, antippen dreht. */
  function setup(T, h) {
    const u = T.ui, m = T.m; u.ships = u.ships || random(Math.random);
    const ready = !!m.fleet, field = sea(T, h, '0'.repeat(N * N), m.fleet || u.ships, T.color(T.you));
    if (!ready) {
      const at = e => { const r = field.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * N), Math.floor((e.clientY - r.top) / r.height * N)]; };
      const attempt = (k, s) => { const l = u.ships.map((q, j) => j === k ? s : q); if (!valid(l)) return false; u.ships = l; return true; };
      field.classList.add('bau');
      field.onpointerdown = e => {
        const [x, y] = at(e), k = u.ships.findIndex((s, j) => cells(s, LENS[j]).includes(y * N + x)); if (k < 0) return;
        const s0 = u.ships[k]; let moved = false; T.el.setPointerCapture(e.pointerId);
        const move = f => { const [a, b] = at(f); if (a === x && b === y && !moved) return; moved = true; const s = [s0[0] + a - x, s0[1] + b - y, s0[2]]; if (String(s) !== String(u.ships[k]) && attempt(k, s)) { playSound('karte'); T.paint(T.m); } };
        const up = () => {
          T.el.removeEventListener('pointermove', move); T.el.removeEventListener('pointerup', up); T.el.removeEventListener('pointercancel', up);
          if (moved || T.m.fleet) return;
          // Drehen; passt es nicht, das nächstliegende freie Feld nehmen.
          const c = []; for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) c.push([Math.hypot(a - s0[0], b - s0[1]), a, b]);
          for (const [d, a, b] of c.sort((p, q) => p[0] - q[0])) { if (d > 4) break; if (attempt(k, [a, b, 1 - s0[2]])) { playSound('karte'); return T.paint(T.m); } }
          playSound('hit');
        };
        T.el.addEventListener('pointermove', move); T.el.addEventListener('pointerup', up); T.el.addEventListener('pointercancel', up);
      };
    }
    return [h('div.hinweis', null, ready ? 'Deine Flotte steht!' : 'Ziehen verschiebt ein Schiff, Antippen dreht es.'), field,
      h('div.knoepfe', null, h('button.plain', { disabled: ready, onclick: () => { u.ships = random(Math.random); T.paint(T.m); } }, 'Neu mischen'), h('button', { disabled: ready || !T.mine, onclick: () => T.act({ s: u.ships }) }, 'Bereit!'))];
  }
  const client = {
    tisch: true, hint: 'Versteck deine Flotte und versenk die anderen!',
    chip: (m, id) => m.ships[id].length,
    ask: T => T.m.started ? (T.ui.aim != null ? 'Ziel erfasst. Feuer frei!' : 'Du bist dran! Such dir ein Ziel.') : 'Stell deine Flotte auf!',
    render(T, h, old) {
      const m = T.m, u = T.ui; if (!m.started) return setup(T, h);
      const foes = m.ids.filter(id => id !== T.you), turn = m.wait[0], fresh = old && JSON.stringify(old.shot) !== JSON.stringify(m.shot);
      if (!foes.includes(u.foe) || (!m.alive.includes(u.foe) && T.mine)) u.foe = foes.find(id => m.alive.includes(id)) || foes[0];
      if (fresh && m.shot && m.shot[0] !== T.you && m.shot[3] !== T.you) u.foe = m.shot[0];
      if (!T.mine || (u.aim != null && m.marks[u.foe][u.aim] !== '0')) u.aim = null;
      if (fresh && m.shot[0] === T.you && m.shot[2] > 1) Native.vibrate(120);
      const spot = id => fresh && m.shot[0] === id ? m.shot[1] : -1, reveal = id => m.all && m.all[id];
      return [
        h('div.reiter', null, foes.map(id => h('button' + (u.foe === id ? '' : '.plain'), { style: u.foe === id ? 'background:' + T.color(id) : '', onclick: () => { u.foe = id; u.aim = null; T.paint(T.m); } }, T.name(id) + (m.alive.includes(id) ? '' : ' ✕')))),
        sea(T, h, m.marks[u.foe], reveal(u.foe), T.color(u.foe), i => { if (!T.mine || m.marks[u.foe][i] !== '0') return; u.aim = i; playSound('karte'); T.paint(T.m); }, u.aim, spot(u.foe)),
        h('div.unten', null, h('div.klein' + (m.shot && m.shot[0] === T.you && fresh ? '.alarm' : ''), null, sea(T, h, m.marks[T.you] || '0'.repeat(N * N), m.fleet, T.color(T.you), null, null, spot(T.you))),
          h('div.rechts', null, h('small', null, 'Noch im Wasser bei ' + T.name(u.foe)), h('div.flotte', null, m.ships[u.foe].map(l => h('i', { style: `width:${l * 13}px;background:${T.color(u.foe)}` }))), h('button.feuer', { disabled: u.aim == null, onclick: () => { const i = u.aim; u.aim = null; T.act({ q: u.foe, i }); } }, 'Feuer!')))
      ];
    },
    thumb(g) {
      for (let y = 0; y < 5; y++) for (let x = 0; x < 11; x++) { g.fillStyle = '#0d2036'; g.fillRect(30 + x * 27, -4 + y * 27, 25, 25); }
      const ship = (x, y, l, c) => { Looks.halo(g, x + l * 13, y + 13, l * 20, c, 0.5); g.fillStyle = c; g.beginPath(); g.roundRect(x + 2, y + 3, l * 27 - 6, 19, 10); g.fill(); g.fillStyle = '#07060f'; for (let i = 0; i < l; i++) { g.beginPath(); g.arc(x + 13 + i * 27, y + 12, 4, 0, 7); g.fill(); } };
      ship(84, 23, 4, '#28e7ff'); ship(165, 77, 3, '#28e7ff'); Looks.halo(g, 205, 36, 60, '#ff6a3d', 1); Looks.icon(g, 'fire', 205, 35, 44, '#fff');
    }
  };
  (root.Games = root.Games || {}).schiffe = { name: 'Flotten-Kampf', info: 'Schiffe versenken: Finde alle Schiffe', max: 4, create, client, valid, random, LENS };
})(globalThis);
