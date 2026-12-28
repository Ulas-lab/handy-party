/* Gemeinsamer Ablauf aller Arenaspiele: Countdown, Runde bis einer übrig ist, Punkte, nächste Runde. */
(function (root) {
  'use strict';
  const COUNT = 3, END = 3, AWAY_MS = 5000;

  /* Kleine Rechenhelfer für alle Spiele. */
  root.Kit = {
    f: n => Math.round(n * 100) / 100,
    turn: a => Math.atan2(Math.sin(a), Math.cos(a)),            // Winkel auf -PI..PI
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    dir: d => Number.isInteger(d) && d >= 0 && d < 32 ? d / 32 * 2 * Math.PI : null // Stickrichtung -> Winkel
  };

  /* spec: {first (erster Countdown in s, z. B. zum Drehen des Handys), rounds, hold (Richtung gilt, bis sie losgelassen wird), every (s zwischen Spielständen, 0 = Spiel meldet selbst über m.dirty), setup(), sim(dt), map(), snap(), input(id,a)} */
  root.Match = function (c, build) {
    const m = {
      ids: c.players, alive: new Set(), scores: {}, done: false, mapRev: 0, reliable: false, dirty: false,
      phase: 'count', round: 0, clock: 0, winner: null, c,
      bots: c.bots || {}, // id -> Stärke 0 leicht, 1 mittel, 2 schwer
      int: (a, b) => a + Math.floor(c.rng() * (b - a + 1)),
      kill(id) { if (m.alive.has(id)) dying.add(id); },
      changed() { m.mapRev++; }
    };
    const dying = new Set(), held = {};
    let sinceSnap = 0, lonely = 0;
    m.ids.forEach(id => m.scores[id] = 0);
    const spec = build(m);
    m.reliable = !spec.every;

    function begin() {
      m.round++; m.phase = 'count'; m.clock = m.round === 1 && spec.first || COUNT; m.winner = null; m.time = 0;
      m.alive = new Set(m.ids); dying.clear();
      spec.setup();
      // Wer den Stick über den Rundenwechsel festhält, fährt weiter.
      if (spec.hold) for (const id in held) spec.input(+id, { d: held[id] });
      m.dirty = true; m.changed();
    }
    function bury() {
      if (!dying.size) return;
      dying.forEach(id => m.alive.delete(id));
      dying.clear();
      m.alive.forEach(id => m.scores[id] += 10);
      if (m.alive.size <= 1) {
        m.phase = 'end'; m.clock = END;
        m.winner = [...m.alive][0] || null;
        if (m.winner) m.scores[m.winner] += 10;
      }
      m.dirty = true; m.changed();
    }
    m.step = dt => {
      // Bei Funkabriss loslassen, sonst läuft die Figur von allein weiter.
      if (spec.hold) for (const id of m.ids) if (held[id] >= 0 && c.offlineFor(id) > 0) { held[id] = -1; spec.input(id, { d: -1 }); }
      lonely = m.ids.filter(id => c.offlineFor(id) === 0).length < 2 ? lonely + dt : 0;
      if (lonely > 20) { m.done = true; return; }
      sinceSnap += dt;
      if (m.phase === 'play') {
        for (const id of m.alive) if (c.offlineFor(id) > AWAY_MS) m.kill(id);
        // Sind nur noch Computergegner übrig, läuft der Rest der Runde im Zeitraffer.
        const speed = [...m.alive].every(id => id in m.bots) ? 4 : 1;
        for (let k = 0; k < speed && m.phase === 'play'; k++) { m.time += dt; spec.sim(dt); bury(); }
      } else if ((m.clock -= dt) <= 0) {
        if (m.phase === 'count') { m.phase = 'play'; m.changed(); }
        else if (m.round >= spec.rounds) m.done = true;
        else begin();
      }
    };
    m.input = (id, a) => {
      if (!m.ids.includes(id)) return;
      if (spec.hold && 'd' in a) held[id] = Number.isInteger(a.d) ? a.d : -1;
      if (!m.alive.has(id)) return;
      if (m.phase === 'play' || !a.b) spec.input(id, a); // Knopf im Countdown zählt nicht.
    };
    m.map = () => ({ ...spec.map(), phase: m.phase, round: m.round, rounds: spec.rounds, clock: m.clock, winner: m.winner, alive: [...m.alive], sums: m.scores, ids: m.ids });
    m.takeSnap = () => {
      if (spec.every ? sinceSnap < spec.every - 1e-6 : !m.dirty) return null;
      sinceSnap = 0; m.dirty = false;
      return spec.snap();
    };
    m.spec = spec;
    begin();
    return m;
  };
})(globalThis);
