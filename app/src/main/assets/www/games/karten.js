/* Karten-Chaos: Karten ablegen nach Farbe oder Zahl, wie Uno. Karte = Farbe*15 + Wert; Farbe 4 = Farbwahl. */
(function (root) {
  'use strict';
  const SKIP = 10, TURN = 11, TWO = 12, WILD = 13, FOUR = 14, HAND = 7, CALL = 4;
  const col = k => Math.floor(k / 15), val = k => k % 15;
  function deck() {
    const d = [];
    for (let c = 0; c < 4; c++) for (let v = 0; v < 13; v++) { d.push(c * 15 + v); if (v) d.push(c * 15 + v); }
    for (let i = 0; i < 4; i++) d.push(60 + WILD, 60 + FOUR);
    return d;
  }
  const worth = k => val(k) < 10 ? val(k) : val(k) < WILD ? 20 : 50;

  const create = c => Brett(c, m => {
    const ids = m.ids, n = ids.length, at = i => ids[((i % n) + n) % n];
    let hands, pile, heap, color, dir, who, drawn, uno, press, last;
    const fits = k => col(k) === 4 || col(k) === color || val(k) === val(heap[heap.length - 1]);
    function next(k) { who = (((who + dir * k) % n) + n) % n; drawn = null; m.wait = [ids[who]]; }
    function take(id, k) {
      let got = 0;
      for (; k > 0; k--) {
        if (!pile.length) { const top = heap.pop(); pile = m.shuffle(heap); heap = [top]; }
        if (!pile.length) break;
        hands[id].push(pile.pop()); got++;
      }
      if (hands[id].length !== 1) delete uno[id];
      return got;
    }
    function finish() { const by = new Map(), key = id => hands[id].length * 1000 + hands[id].reduce((s, k) => s + worth(k), 0); ids.forEach(id => by.set(key(id), [...(by.get(key(id)) || []), id])); m.rank([...by.keys()].sort((a, b) => a - b).map(k => by.get(k))); }
    function act(id, a) {
      if (a.u === 1) { if (!(id in uno)) return false; delete uno[id]; c.emit(['ruf', 'Uno! {}!', id]); return true; }
      if (id !== ids[who]) return false;
      const hand = hands[id];
      if (a.z === 1) {
        if (drawn !== null) return false;
        c.emit(['ton', 'drop']); last = { id, k: -1 };
        if (take(id, 1) && fits(hand[hand.length - 1])) drawn = hand[hand.length - 1]; else next(1);
        return true;
      }
      if (a.p === 1) { if (drawn === null) return false; next(1); return true; }
      const i = Number.isInteger(a.k) ? hand.indexOf(a.k) : -1;
      if (i < 0 || !fits(a.k) || (drawn !== null && a.k !== drawn)) return false;
      if (col(a.k) === 4 && !(Number.isInteger(a.f) && a.f >= 0 && a.f < 4)) return false;
      hand.splice(i, 1); heap.push(a.k); color = col(a.k) === 4 ? a.f : col(a.k); last = { id, k: a.k }; delete uno[id]; c.emit(['ton', 'karte']);
      if (!hand.length) { finish(); return true; }
      if (hand.length === 1) { uno[id] = CALL; press[id] = c.rng() < [0.6, 0.85, 0.97][m.bots[id]] ? 0.7 + c.rng() * 2 : 99; }
      const v = val(a.k), foe = at(who + dir);
      if (v === TWO || v === FOUR) { take(foe, v === TWO ? 2 : 4); c.emit(['ton', 'boom']); c.emit(['ruf', v === TWO ? 'Plus two, {}!' : 'Plus four, {}!', foe]); }
      if (v === TURN) dir = -dir;
      next(v === SKIP || v === TWO || v === FOUR || (v === TURN && n === 2) ? 2 : 1);
      return true;
    }
    return {
      rounds: 1, limit: 45, act,
      setup() {
        pile = m.shuffle(deck()); heap = []; hands = {}; uno = {}; press = {}; dir = 1; drawn = null; last = null;
        ids.forEach(id => hands[id] = pile.splice(-HAND));
        const i = pile.findIndex(k => val(k) < 10); heap.push(pile.splice(i, 1)[0]); color = col(heap[0]);
        who = m.int(0, n - 1); m.wait = [ids[who]];
      },
      tick(dt) {
        for (const id of ids) {
          if (!(id in uno)) continue;
          uno[id] -= dt;
          if (id in m.bots ? CALL - uno[id] > press[id] : c.offlineFor(id) > 0) { act(id, { u: 1 }); m.changed(); }
          else if (uno[id] <= 0) { take(id, 2); delete uno[id]; c.emit(['ton', 'hit']); c.emit(['ruf', '{} forgot Uno! Plus two!', id]); m.changed(); }
        }
        if (m.time > 1500) finish();
      },
      auto(id, level) {
        const hand = hands[id], can = drawn !== null ? [drawn] : hand.filter(fits);
        if (!can.length) return { z: 1 };
        const many = [0, 1, 2, 3].map(q => hand.filter(k => col(k) === q).length), f = level === 2 || (level && c.rng() < 0.5) ? many.indexOf(Math.max(...many)) : m.int(0, 3), foe = hands[at(who + dir)].length;
        const rate = k => { const v = val(k), hurts = v === TWO || v === FOUR || v === SKIP || (v === TURN && n === 2); if (level === 0) return c.rng(); if (level === 1) return (col(k) === 4 ? -1 : 0) + c.rng() * 1.5; return (col(k) === 4 ? -6 : many[col(k)]) + (hurts ? (foe <= 2 ? 20 : 1.5) : 0) + c.rng() * 0.5; };
        const k = can.map(q => [rate(q), q]).sort((a, b) => b[0] - a[0])[0][1];
        return { k, f };
      },
      view: id => ({ hand: [...(hands[id] || [])].sort((a, b) => a - b), n: Object.fromEntries(ids.map(q => [q, hands[q].length])), top: heap[heap.length - 1], color, dir, drawn: id === ids[who] ? drawn : null, uno: Object.keys(uno).map(Number), last, all: m.phase === 'end' ? hands : null }),
      get hands() { return hands; }, get pile() { return pile; }, get heap() { return heap; }, get uno() { return uno; }, get turn() { return ids[who]; },
      set(o) { if ('hands' in o) hands = o.hands; if ('heap' in o) heap = o.heap; if ('color' in o) color = o.color; if ('who' in o) { who = ids.indexOf(o.who); m.wait = [o.who]; } }
    };
  });

  const C4 = ['#c6ff3d', '#28e7ff', '#ff3d81', '#ffb01f'], NAMES = ['Grün', 'Blau', 'Pink', 'Orange'];
  const fitsTop = (m, k) => col(k) === 4 || col(k) === m.color || val(k) === val(m.top);
  const face = (h, k) => { const v = val(k); return v < 10 ? String(v) : v === SKIP ? Looks.svg('aus') : v === TURN ? Looks.svg('dreh') : v === TWO ? '+2' : v === FOUR ? '+4' : ''; };
  function card(h, k, props, cls, tag) {
    const w = col(k) === 4, e = h((tag || 'div') + '.karte' + (cls || '') + (w ? '.bunt' : ''), { ...props, style: `--k:${w ? '#fff' : C4[col(k)]};` + ((props || {}).style || '') }, h('i', null, face(h, k)), w && h('u', null, C4.map(q => h('s', { style: 'background:' + q }))));
    if (tag === 'button') e.setAttribute('aria-label', (w ? 'Farbwahl ' : NAMES[col(k)] + ' ') + (val(k) < 10 ? val(k) : { 10: 'Aussetzen', 11: 'Richtungswechsel', 12: 'plus 2', 13: '', 14: 'plus 4' }[val(k)]));
    return e;
  }
  const client = {
    tisch: true, quer: true, hint: 'Gleiche Farbe oder gleiche Zahl. Bei der letzten Karte „Uno!“ drücken!',
    chip: (m, id) => m.n[id],
    ask: T => T.m.drawn !== null ? 'Legen oder weiter?' : T.m.hand.some(k => fitsTop(T.m, k)) ? 'Du bist dran!' : 'Nichts passt, zieh eine Karte!',
    render(T, h, old) {
      const m = T.m, mine = T.mine, can = k => mine && fitsTop(m, k) && (m.drawn === null || m.drawn === k), play = (k, f) => { T.ui.pick = null; T.act({ k, f }); };
      const box = T.feld.querySelector('.hand'), left = box ? box.scrollLeft : 0;
      const seats = m.ids.filter(id => id !== T.you).map(id => h('div.sitz' + (m.wait.includes(id) ? '.zug' : ''), { style: '--g:' + T.color(id) }, h('b', null, T.name(id)), h('div.faecher', null, Array.from({ length: Math.min(m.n[id], 12) }, () => h('i'))), h('span', null, m.uno.includes(id) ? 'Uno?' : m.n[id] + (m.n[id] === 1 ? ' Karte' : ' Karten'))));
      const top = card(h, m.top, null, '.oben'), hand = h('div.hand', null, m.hand.map((k, i) => card(h, k, { onclick: () => { if (!can(k)) return; if (col(k) === 4) { T.ui.pick = k; T.paint(T.m); } else play(k); } }, (can(k) ? '.geht' : '') + (m.drawn === k && m.hand.indexOf(k) === i ? '.neu' : ''), 'button')));
      requestAnimationFrame(() => { hand.scrollLeft = left; if (old && m.last && m.last.k >= 0 && (!old.last || JSON.stringify(old.last) !== JSON.stringify(m.last) || old.top !== m.top)) { const from = m.last.id === T.you ? hand : T.feld.querySelectorAll('.sitz')[m.ids.filter(id => id !== T.you).indexOf(m.last.id)]; if (from) T.slide(top, from, 240); } });
      return [
        h('div.sitze', null, seats),
        h('div.mitte', { style: '--k:' + C4[m.color] },
          h('button.karte.stapel' + (mine && m.drawn === null ? '.geht' : ''), { label: 'Karte ziehen', disabled: !mine || m.drawn !== null, onclick: () => T.act({ z: 1 }) }, h('i', null, 'Zieh')),
          h('div.ablage', null, top), h('div.farbe', null, Looks.svg('dreh', 'ico' + (m.dir < 0 ? ' links' : '')), h('b', null, NAMES[m.color])),
          m.drawn !== null && mine && h('button.blue.small', { onclick: () => T.act({ p: 1 }) }, 'Weiter'),
          m.uno.includes(T.you) && h('button.uno', { onclick: () => T.act({ u: 1 }) }, 'Uno!')),
        hand,
        T.ui.pick != null && mine && h('div.wahl', null, h('b', null, 'Welche Farbe?'), h('div', null, C4.map((q, i) => h('button', { label: NAMES[i], style: 'background:' + q, onclick: () => play(T.ui.pick, i) }, NAMES[i]))))
      ];
    },
    thumb(g) {
      const one = (x, y, a, c, s) => { g.save(); g.translate(x, y); g.rotate(a); Looks.halo(g, 0, 0, 62, c, 0.5); g.fillStyle = '#0d0b1d'; g.strokeStyle = c; g.lineWidth = 4; g.beginPath(); g.roundRect(-29, -43, 58, 86, 9); g.fill(); g.stroke(); g.fillStyle = c; g.font = 'italic 900 42px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, -2, 3); g.restore(); };
      one(96, 74, -0.32, '#28e7ff', '7'); one(158, 62, -0.05, '#ff3d81', '+4'); one(222, 72, 0.24, '#c6ff3d', '2');
    }
  };
  (root.Games = root.Games || {}).karten = { name: 'Karten-Chaos', info: 'Wie Uno: Werd als Erster alle Karten los', create, client, deck };
})(globalThis);
