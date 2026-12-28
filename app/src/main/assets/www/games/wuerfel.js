/* Würfel-Fieber: wie Kniffel, aber alle würfeln gleichzeitig. Felder 0-5 = Einer bis Sechser, 6-12 unterer Teil. */
(function (root) {
  'use strict';
  const NAMES = ['Einer', 'Zweier', 'Dreier', 'Vierer', 'Fünfer', 'Sechser', 'Dreierpasch', 'Viererpasch', 'Full House', 'Kleine Straße', 'Große Straße', 'Kniffel', 'Chance'];
  const PAR = [2, 5, 8, 11, 14, 17, 22, 13, 18, 20, 22, 14, 22]; // übliche Punktzahl je Feld, für den Computer
  function points(k, d) {
    const n = [0, 0, 0, 0, 0, 0], sum = d.reduce((a, b) => a + b, 0); d.forEach(v => n[v - 1]++);
    const most = Math.max(...n), run = n.map(v => v ? 1 : 0).join('');
    if (k < 6) return n[k] * (k + 1);
    return [most >= 3 ? sum : 0, most >= 4 ? sum : 0, most === 5 || (n.includes(3) && n.includes(2)) ? 25 : 0, /1111/.test(run) ? 30 : 0, /11111/.test(run) ? 40 : 0, most === 5 ? 50 : 0, sum][k - 6];
  }
  const upper = s => s.slice(0, 6).reduce((a, b) => a + (b || 0), 0), total = s => s.reduce((a, b) => a + (b || 0), 0) + (upper(s) >= 63 ? 35 : 0);

  const create = c => Brett(c, m => {
    let sheet, dice, rolls, turn;
    const die = () => m.int(1, 6);
    function begin() { m.ids.forEach(id => { dice[id] = [0, 0, 0, 0, 0]; rolls[id] = 3; }); m.wait = [...m.ids]; }
    /* Wert eines Wurfs, wenn man jetzt eintragen müsste: [Wert, Feld]. */
    const best = (s, d) => { let b = [-1e9, 0]; for (let k = 0; k < 13; k++) { if (s[k] !== null) continue; const p = points(k, d), v = p - PAR[k] + (k < 6 && p >= 3 * (k + 1) ? 4 : 0); if (v > b[0]) b = [v, k]; } return b; };
    return {
      rounds: 1, limit: 75,
      setup() { sheet = {}; dice = {}; rolls = {}; turn = 1; m.ids.forEach(id => sheet[id] = new Array(13).fill(null)); begin(); },
      act(id, a) {
        if (!m.wait.includes(id)) return false;
        if (Array.isArray(a.w)) {
          if (!rolls[id]) return false;
          dice[id] = dice[id].map((v, i) => v && rolls[id] < 3 && a.w[i] === 1 ? v : die()); rolls[id]--;
          if (points(11, dice[id])) { c.emit(['ton', 'pick']); c.emit(['ruf', 'Jackpot! {}!', id]); }
          return true;
        }
        if (!Number.isInteger(a.e) || a.e < 0 || a.e > 12 || sheet[id][a.e] !== null || rolls[id] === 3) return false;
        sheet[id][a.e] = points(a.e, dice[id]); m.wait = m.wait.filter(q => q !== id);
        if (!m.wait.length) {
          if (turn++ < 13) begin();
          else { const by = {}; m.ids.forEach(q => (by[total(sheet[q])] = by[total(sheet[q])] || []).push(q)); m.rank(Object.keys(by).map(Number).sort((p, q) => q - p).map(k => by[k])); }
        }
        return true;
      },
      auto(id, level) {
        const s = sheet[id], d = dice[id];
        if (rolls[id] === 3) return { w: [0, 0, 0, 0, 0] };
        if (rolls[id] && !(level === 0 && c.rng() < 0.45)) {
          let top = level === 2 ? best(s, d)[0] + 1 : -1e9, keep = null;
          if (level < 2) { const n = [0, 0, 0, 0, 0, 0]; d.forEach(v => n[v - 1]++); const v = n.lastIndexOf(Math.max(...n)) + 1; if (best(s, d)[0] < 6 && n[v - 1] < 5) keep = d.map(q => q === v ? 1 : 0); }
          else for (let q = 0; q < 31; q++) { let sum = 0; const mask = d.map((_, i) => q >> i & 1); for (let k = 0; k < 70; k++) sum += best(s, d.map((v, i) => mask[i] ? v : die()))[0]; if (sum / 70 > top) { top = sum / 70; keep = mask; } }
          if (keep) return { w: keep };
        }
        return { e: best(s, d)[1] };
      },
      view: id => ({ sheet, turn: Math.min(13, turn), dice: dice[id] || null, rolls: rolls[id], others: Object.fromEntries(m.ids.map(q => [q, dice[q]])), total: Object.fromEntries(m.ids.map(q => [q, total(sheet[q])])) }),
      get dice() { return dice; }, get sheet() { return sheet; }, get rolls() { return rolls; }
    };
  });

  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const face = (h, v) => Array.from({ length: 9 }, (_, i) => h('i' + (v && PIPS[v].includes(i) ? '.an' : '')));
  const client = {
    tisch: true, hint: 'Alle würfeln gleichzeitig, 13 Runden lang!',
    chip: (m, id) => m.total[id],
    ask: T => T.m.rolls === 3 ? 'Würfeln!' : T.m.rolls ? 'Würfel behalten oder eintragen?' : 'Such dir ein Feld aus!',
    render(T, h, old) {
      const m = T.m, u = T.ui, mine = T.mine, order = [T.you, ...m.ids.filter(id => id !== T.you)].filter(id => m.sheet[id]), rolled = mine && m.rolls < 3, box = T.feld.querySelector('.block');
      if (!mine || m.rolls === 3) u.keep = [0, 0, 0, 0, 0]; u.keep = u.keep || [0, 0, 0, 0, 0];
      const fresh = old && old !== m && m.dice && String(old.dice) + old.rolls !== String(m.dice) + m.rolls && rolled, scroll = box ? box.scrollTop : 0;
      if (fresh) playSound('wurf');
      const row = (name, f, cls) => h('tr' + (cls || ''), null, h('th', null, name), order.map(f));
      const line = k => row(NAMES[k], id => {
        const v = m.sheet[id][k];
        if (id === T.you && rolled && v === null) { const p = points(k, m.dice); return h('td.ich', null, h('button.trag' + (p ? '' : '.null'), { label: NAMES[k] + ' ' + p + ' Punkte', onclick: () => T.act({ e: k }) }, String(p))); }
        return h('td' + (id === T.you ? '.ich' : '') + (old && old !== m && old.sheet && old.sheet[id][k] === null && v !== null ? '.frisch' : ''), null, v === null ? '' : String(v));
      });
      const block = h('div.block', null, h('table', null, h('tbody', null,
        h('tr', null, h('th', null, `Runde ${m.turn} von 13`), order.map(id => h('td.kopf', { style: 'color:' + T.color(id) }, T.name(id).slice(0, order.length > 4 ? 3 : 6)))),
        [0, 1, 2, 3, 4, 5].map(line), row('Bonus ab 63', id => { const s = upper(m.sheet[id]); return h('td' + (id === T.you ? '.ich' : ''), null, s >= 63 ? '+35' : s + '/63'); }, '.summe'), [6, 7, 8, 9, 10, 11, 12].map(line), row('Gesamt', id => h('td' + (id === T.you ? '.ich' : ''), null, String(m.total[id])), '.summe'))));
      requestAnimationFrame(() => { block.scrollTop = scroll; });
      return [block, m.dice && h('div.becher', { style: '--g:' + T.color(T.you) },
        h('div.wuerfel', null, m.dice.map((v, i) => h('button.w' + (u.keep[i] ? '.halt' : '') + (fresh && !u.keep[i] ? '.roll' : ''), { style: `animation-delay:${i * 40}ms`, disabled: !rolled || !m.rolls, label: 'Würfel ' + v, onclick: () => { u.keep[i] = 1 - u.keep[i]; playSound('karte'); T.paint(T.m); } }, face(h, v)))),
        h('button', { disabled: !mine || !m.rolls || u.keep.every(Boolean), onclick: () => { T.act({ w: u.keep }); } }, !mine ? 'Eingetragen' : m.rolls ? `Würfeln (${m.rolls})` : 'Feld antippen'))];
    },
    thumb(g) {
      const w = (x, y, a, c, v) => { g.save(); g.translate(x, y); g.rotate(a); Looks.halo(g, 0, 0, 58, c, 0.6); g.fillStyle = '#0d0b1d'; g.strokeStyle = c; g.lineWidth = 4; g.beginPath(); g.roundRect(-30, -30, 60, 60, 12); g.fill(); g.stroke(); g.fillStyle = c; for (const p of PIPS[v]) { g.beginPath(); g.arc((p % 3 - 1) * 17, (Math.floor(p / 3) - 1) * 17, 5.5, 0, 7); g.fill(); } g.restore(); };
      w(100, 72, -0.3, '#28e7ff', 5); w(176, 46, 0.2, '#ff3d81', 6); w(250, 80, -0.1, '#ffb01f', 3);
    }
  };
  (root.Games = root.Games || {}).wuerfel = { name: 'Würfel-Fieber', info: 'Wie Kniffel, aber alle gleichzeitig', create, client, points, total };
})(globalThis);
