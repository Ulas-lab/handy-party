/* Gemeinsamer Ablauf aller Brett-, Karten- und Würfelspiele: wer dran ist, Bedenkzeit, Computerzüge, Punkte. */
(function (root) {
  'use strict';
  const AWAY_MS = 5000, POINTS = [50, 30, 20, 10];
  /* spec: {rounds, limit (Bedenkzeit s), setup(), act(id,a) -> gültig?, auto(id,stärke) -> a, view(id) -> Spielstand aus Sicht von id, tick(dt)}
     m.wait = Spieler, auf deren Zug gewartet wird. */
  root.Brett = function (c, build) {
    const m = {
      ids: c.players, alive: new Set(c.players), scores: {}, done: false, mapRev: 0, reliable: true, bots: c.bots || {}, c,
      phase: 'count', round: 0, clock: 0, winner: null, won: [], wait: [], time: 0,
      int: (a, b) => a + Math.floor(c.rng() * (b - a + 1)),
      shuffle(l) { for (let i = l.length - 1; i > 0; i--) { const j = m.int(0, i); [l[i], l[j]] = [l[j], l[i]]; } return l; },
      changed() { m.mapRev++; },
      /* Runde vorbei: won = Sieger (leer = unentschieden), pts = {id: Punkte}. */
      end(won, pts) { m.phase = 'end'; m.clock = 5; m.won = won; m.winner = won[0] || null; m.wait = []; for (const id in pts) m.scores[id] += pts[id]; m.changed(); },
      /* Wie end, aber aus einer Rangliste [[Erste], [Zweite], ...]; Gleichstand teilt sich den Rang. */
      rank(groups) { const pts = {}; let k = 0; for (const g of groups) { for (const id of g) pts[id] = POINTS[k] || 0; k += g.length; } m.end(groups.length > 1 ? groups[0] : [], pts); }
    };
    m.ids.forEach(id => m.scores[id] = 0);
    const spec = build(m), since = {}, pause = {}, lazy = new Set();
    m.spec = spec;
    const isBot = id => id in m.bots;
    const limit = id => c.think === 0 ? Infinity : lazy.has(id) ? 8 : c.think || spec.limit || 60; // Wer eine Frist verschläft, hält die Runde danach nicht mehr auf.
    function rest(id) { since[id] = 0; pause[id] = [...m.alive].every(isBot) ? 0.2 : 0.9 + c.rng() * 0.9; }
    function begin() { m.round++; m.phase = 'count'; m.clock = m.round === 1 ? 4 : 3; m.winner = null; m.won = []; m.time = 0; m.alive = new Set(m.ids); m.ids.forEach(rest); spec.setup(); m.changed(); }
    function apply(id, a) { if (m.phase !== 'play' || !spec.act(id, a)) return false; rest(id); m.changed(); return true; }
    m.step = dt => {
      if (m.phase === 'play') {
        m.time += dt; if (spec.tick) spec.tick(dt);
        for (const id of m.ids) {
          if (m.phase !== 'play') return;
          if (!m.wait.includes(id)) { since[id] = 0; continue; }
          since[id] += dt;
          if (since[id] < (isBot(id) ? pause[id] : c.offlineFor(id) > AWAY_MS ? 1 : limit(id))) continue;
          if (!isBot(id)) lazy.add(id);
          if (!apply(id, spec.auto(id, isBot(id) ? m.bots[id] : 1))) throw new Error('Computerzug ungültig');
        }
      } else if ((m.clock -= dt) <= 0) {
        if (m.phase === 'count') { m.phase = 'play'; m.ids.forEach(rest); m.changed(); } else if (m.round >= spec.rounds) m.done = true; else begin();
      }
    };
    m.input = (id, a) => { if (!m.ids.includes(id) || !a) return false; if (!apply(id, a)) return false; lazy.delete(id); return true; };
    m.map = id => ({ ...spec.view(id), phase: m.phase, round: m.round, rounds: spec.rounds, clock: m.clock, winner: m.winner, won: m.won, wait: m.wait, left: m.wait.includes(id) && limit(id) < Infinity ? limit(id) - since[id] : null, alive: [...m.alive], sums: m.scores, ids: m.ids });
    m.takeSnap = () => null;
    begin();
    return m;
  };
})(globalThis);
