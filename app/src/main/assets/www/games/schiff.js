/* Raumschiff-Panik: Alle retten zusammen ein Schiff. Der Befehl auf meinem Handy betrifft meist einen Knopf auf einem anderen, also muss man ihn laut rufen. */
(function (root) {
  'use strict';
  // Nur Bilder, die auch Android 7 schon kennt.
  const SYM = [['🍕', 'Pizza'], ['🍌', 'Banane'], ['🧀', 'Käse'], ['🚽', 'Klo'], ['👻', 'Geist'], ['🦄', 'Einhorn'], ['🐸', 'Frosch'], ['🐙', 'Krake'], ['🍭', 'Lolli'], ['🎸', 'Gitarre'], ['🐔', 'Huhn'], ['🥕', 'Karotte'], ['🍩', 'Donut'], ['🤖', 'Robo'], ['🍉', 'Melone'], ['🦆', 'Ente'], ['🎩', 'Hut'], ['🐌', 'Schnecke'], ['💩', 'Haufen'], ['🌵', 'Kaktus'], ['🍔', 'Burger'], ['🐷', 'Schwein'], ['🦈', 'Hai'], ['🚀', 'Rakete'], ['👑', 'Krone'], ['🐵', 'Affe'], ['🎈', 'Ballon'], ['🍦', 'Eis'], ['🔔', 'Glocke'], ['🐝', 'Biene'], ['🦊', 'Fuchs'], ['🥑', 'Avocado'], ['🐧', 'Pinguin']];
  const SEKTOREN = 5, HUELLE = 8, ZEIT = [16, 13, 10.5, 8.5, 7], ALARM = 9, SCHLEIM = 5, FARBEN = [['Rot', '#ff4d5e'], ['Blau', '#3d9bff'], ['Gelb', '#ffd23d']];
  // Regler-Arten: k Knopf, s Schalter 0/1, r Regler 1 bis 4, f Farbe 0 bis 2
  const gilt = (k, v) => Number.isInteger(v) && (k === 's' ? v === 0 || v === 1 : k === 'r' ? v >= 1 && v <= 4 : k === 'f' && v >= 0 && v < 3);

  function create(c) {
    const m = { ids: c.players, alive: new Set(c.players), scores: {}, done: false, mapRev: 0, reliable: true, phase: 'count', round: 0, clock: 0, winner: null, bots: c.bots || {}, fazit: null };
    const int = (a, b) => a + Math.floor(c.rng() * (b - a + 1)), bot = id => id in m.bots, da = id => c.offlineFor(id) === 0;
    let pult, befehl, huelle = HUELLE, weit, ziel, alarm, naechster, schleimIn, no = 0, allein = 0, verloren = false;
    m.ids.forEach(id => m.scores[id] = 0);
    const neu = () => { m.mapRev++; }, ton = (...e) => c.emit(e);

    const bis = text => ({ titel: 'Bis Sektor ' + m.round + ' gekommen!', text });
    function begin() {
      m.round++; m.phase = 'count'; m.clock = m.round === 1 ? 7 : 4; m.time = 0; weit = 0; ziel = 6 + 3 * m.ids.length; alarm = null; naechster = int(9, 16); schleimIn = 8; befehl = {}; pult = {}; m.shout = null; m.fazit = bis('Das Schiff fliegt noch.');
      const s = SYM.map((_, i) => i); for (let i = s.length - 1; i > 0; i--) { const j = int(0, i); [s[i], s[j]] = [s[j], s[i]]; }
      m.ids.forEach((id, n) => {
        const art = ['k', 's', 'r', m.round > 1 ? 'f' : 'k']; for (let i = 3; i > 0; i--) { const j = int(0, i); [art[i], art[j]] = [art[j], art[i]]; }
        pult[id] = art.map((k, i) => ({ s: s[n * 4 + i], k, v: k === 'r' ? int(1, 4) : k === 'f' ? int(0, 2) : 0, sl: 0 }));
      });
      neu();
    }
    /* Neuer Befehl für id: am liebsten ein Knopf bei einem anderen Menschen. */
    function auftrag(id) {
      const belegt = new Set(Object.values(befehl).map(b => b.s)), alt = befehl[id] && befehl[id].s, l = [];
      for (const o of m.ids) if (da(o)) for (const q of pult[o]) if (!belegt.has(q.s) && q.s !== alt) l.push([o, q, o === id ? bot(id) ? 0.2 : 1 : bot(o) ? 1.2 : 4]);
      if (!l.length) { delete befehl[id]; return; }
      let r = c.rng() * l.reduce((a, q) => a + q[2], 0), w = l[0]; for (const q of l) if ((r -= q[2]) <= 0) { w = q; break; }
      const [o, q] = w, dur = ZEIT[m.round - 1]; let v = 0; if (q.k === 's') v = 1 - q.v; else if (q.k === 'r') v = (q.v - 1 + int(1, 3)) % 4 + 1; else if (q.k === 'f') v = (q.v + int(1, 2)) % 3;
      const st = m.bots[o]; befehl[id] = { no: ++no, s: q.s, k: q.k, v, left: dur, dur, bei: o, bot: !bot(o) ? 0 : c.rng() < [0.14, 0.07, 0.02][st] ? 0 : dur * (1 - [0.5, 0.36, 0.25][st] * (0.8 + c.rng() * 0.5)) };
    }
    function schaden(n, id) { huelle = Math.max(0, huelle - n); ton('schade', id || 0); if (!huelle) schluss(false); }
    function schritt() { if (++weit >= ziel) schluss(true); }
    function schluss(gut) {
      if (m.phase !== 'play') return; m.phase = 'end'; m.clock = 5; alarm = null; befehl = {}; verloren = !gut;
      if (gut) { m.ids.forEach(id => m.scores[id] += 20); huelle = Math.min(HUELLE, huelle + 2); }
      m.shout = !gut ? 'Ship lost!' : m.round === SEKTOREN ? 'We are home!' : 'Sector cleared!';
      m.fazit = gut && m.round === SEKTOREN ? { titel: 'Ihr seid zu Hause!', text: 'Alle ' + SEKTOREN + ' Sektoren geschafft. Was für ein Team!' } : bis(gut ? 'Das Schiff fliegt noch.' : 'Beim nächsten Mal kommt ihr noch weiter!');
      neu();
    }
    /* q wurde gerade bedient: passt es zu einem offenen Befehl? */
    function pruefe(q) {
      for (const id of m.ids) { const b = befehl[id]; if (!b || b.s !== q.s || q.k !== 'k' && b.v !== q.v) continue; ton('gut', id); schritt(); if (m.phase !== 'play') return; auftrag(id); }
    }
    m.input = (id, a) => {
      if (!m.ids.includes(id) || !a || m.phase !== 'play') return;
      if (alarm) { if ('h' in a && !!a.h !== alarm.hand.has(id)) { if (a.h) alarm.hand.add(id); else alarm.hand.delete(id); neu(); } return; }
      const q = Number.isInteger(a.p) && pult[id][a.p]; if (!q) return;
      if (q.sl) { q.sl--; neu(); return; }
      if (q.k !== 'k') { if (!gilt(q.k, a.v) || a.v === q.v) return; q.v = a.v; }
      pruefe(q); neu();
    };
    function spiel(dt) {
      const leute = m.ids.filter(da);
      if (alarm) {
        alarm.left -= dt; alarm.t += dt; for (const id of leute) if (bot(id) && !alarm.hand.has(id) && alarm.t > 1 + (id % 3) * 0.6) { alarm.hand.add(id); neu(); }
        alarm.fest = leute.every(id => alarm.hand.has(id)) ? alarm.fest + dt : 0;
        if (alarm.fest > 0.5) { alarm = null; ton('gut', 0); schritt(); neu(); } else if (alarm.left <= 0) { alarm = null; schaden(2); neu(); }
        return;
      }
      m.time += dt;
      if (m.round > 1 && m.time > naechster) { naechster = m.round > 3 ? m.time + int(16, 24) : 1e9; alarm = { left: ALARM, t: 0, fest: 0, hand: new Set() }; ton('sirene'); neu(); return; }
      if (m.round > 2 && (schleimIn -= dt) <= 0) { schleimIn = int(8, 13); const l = leute.filter(id => !bot(id)); if (l.length) { const q = pult[l[int(0, l.length - 1)]][int(0, 3)]; if (!q.sl) { q.sl = SCHLEIM; ton('platsch'); neu(); } } }
      for (const id of m.ids) {
        if (m.phase !== 'play') return; const b = befehl[id];
        if (!da(id) || b && !da(b.bei)) { if (b) { delete befehl[id]; neu(); } if (!da(id)) continue; }
        if (!befehl[id]) { auftrag(id); neu(); continue; }
        b.left -= dt;
        if (b.bot && b.left <= b.bot) { const q = pult[b.bei].find(p => p.s === b.s); if (q.k !== 'k') q.v = b.v; pruefe(q); neu(); }
        else if (b.left <= 0) { schaden(1, id); if (m.phase === 'play') auftrag(id); neu(); }
      }
    }
    m.step = dt => {
      allein = m.ids.filter(da).length < 2 ? allein + dt : 0; if (allein > 20) { m.done = true; return; }
      if (m.phase === 'play') spiel(dt);
      else if ((m.clock -= dt) <= 0) { if (m.phase === 'count') { m.phase = 'play'; neu(); } else if (verloren || m.round >= SEKTOREN) m.done = true; else begin(); }
    };
    const zeig = b => b && { no: b.no, s: b.s, k: b.k, v: b.v, left: b.left, dur: b.dur };
    m.map = id => ({
      phase: m.phase, round: m.round, rounds: SEKTOREN, clock: m.clock, winner: null, alive: m.ids, ids: m.ids, sums: m.scores, shout: m.shout, gut: !verloren,
      huelle, voll: HUELLE, weit, ziel, pult: (pult[id] || []).map(q => ({ ...q })), befehl: zeig(befehl[id]) || null,
      rufe: m.ids.filter(o => bot(o) && befehl[o] && !bot(befehl[o].bei)).map(o => ({ von: o, ...zeig(befehl[o]) })), // Computer rufen als Sprechblase auf allen Handys
      alarm: alarm && { left: alarm.left, hand: [...alarm.hand] }
    });
    m.takeSnap = () => null;
    m.spec = { get pult() { return pult; }, get befehl() { return befehl; }, get huelle() { return huelle; }, set huelle(n) { huelle = n; }, get alarm() { return alarm; }, set naechster(t) { naechster = t; }, get weit() { return weit; }, set weit(n) { weit = n; }, get ziel() { return ziel; } };
    begin();
    return m;
  }

  // ---------- Bild ----------
  const el = (sel, ...kids) => { const [t, ...k] = sel.split('.'), e = document.createElement(t); e.className = k.join(' '); e.append(...kids.filter(q => q != null)); return e; };
  const satz = b => SYM[b.s][1] + (b.k === 'k' ? ' drücken!' : b.k === 's' ? b.v ? ' AN!' : ' AUS!' : ' auf ' + (b.k === 'r' ? b.v : FARBEN[b.v][0]) + '!');
  class Bruecke {
    constructor(box, def, o) {
      this.o = o; this.room = o.room; this.m = null; Native.landscape(false); Native.action(true);
      const zu = el('button.plain', Looks.svg('zu')); zu.setAttribute('aria-label', 'Beenden'); zu.onclick = o.onQuit;
      this.el = el('div', el('div', this.chips = el('div.chips'), zu), this.flug = el('div.flug', this.ship = el('i', Looks.svg('schiff')), el('b', '🌍')), this.huelle = el('div.huelle'), this.auftrag = el('div.auftrag'), this.rufe = el('div.rufe'), this.pult = el('div.pult'), this.deckel = el('div.deckel'));
      this.el.id = 'schiff'; this.el.firstChild.id = 'bar'; box.replaceChildren(this.el);
      this.los = e => { if (this.haelt) { this.haelt = false; this.o.act({ h: 0 }); } }; ['pointerup', 'pointercancel'].forEach(k => addEventListener(k, this.los));
      this.timer = setInterval(() => this.uhr(), 100);
    }
    destroy() { clearInterval(this.timer); ['pointerup', 'pointercancel'].forEach(k => removeEventListener(k, this.los)); Native.action(false); }
    player(id) { return this.room.players.find(p => p.id === id); }
    name(id) { const p = this.player(id); return p ? p.name : '?'; }
    color(id) { const p = this.player(id); return p ? COLORS[p.color % 8] : '#888'; }
    setRoom(r) { this.room = r; this.leute(); }
    onSnap() {}
    onEvent(e) {
      playSound(e[0]);
      if (e[0] === 'gut' && (e[1] === this.room.you || !e[1])) this.blink('ok'); if (e[0] === 'schade') { this.blink('au'); Native.vibrate(e[1] === this.room.you || !e[1] ? 200 : 60); }
    }
    blink(k) { this.el.classList.remove('ok', 'au'); void this.el.offsetWidth; this.el.classList.add(k); }
    leute() { if (this.m) this.chips.replaceChildren(...this.m.ids.map(id => { const c = el('div.chip' + (id === this.room.you ? '.me' : ''), this.name(id).slice(0, this.m.ids.length > 4 ? 3 : 7)); c.style.cssText = `background:${this.color(id)};--g:${this.color(id)}`; return c; })); }
    onMap(m) {
      const old = this.m; this.m = m; this.at = performance.now(); Klang.Ansage.map(old, m, id => this.name(id));
      if (!old || old.round !== m.round || old.ids.length !== m.ids.length) { this.leute(); this.bauPult(m); }
      this.ship.style.left = 4 + Math.min(1, m.weit / m.ziel) * 76 + '%';
      if (!old || old.huelle !== m.huelle) this.huelle.replaceChildren(...Array.from({ length: m.voll }, (_, i) => el('i' + (i < m.huelle ? '.da' : '')))), this.huelle.classList.toggle('not', m.huelle < 3);
      const b = m.befehl; if ((b && b.no) !== this.bno || !b) { this.bno = b && b.no; this.auftrag.replaceChildren(...b ? [el('small', 'Ruf laut:'), el('div', el('span', SYM[b.s][0]), this.wort(b)), el('u', this.balken = el('i'))] : [el('small', m.phase === 'play' ? 'Kein Befehl' : 'Gleich geht’s los')]); }
      const nah = r => m.pult.some(q => q.s === r.s) ? 0 : 1; m.rufe = m.rufe.sort((a, b) => nah(a) - nah(b)).slice(0, 3); const rufe = m.rufe.map(r => r.no).join(); // meine zuerst, höchstens drei if (rufe !== this.rno) { this.rno = rufe; this.rufe.replaceChildren(...m.rufe.map(r => { const mein = m.pult.some(q => q.s === r.s), e = el('div' + (mein ? '.mein' : ''), el('small', this.name(r.von) + ' ruft: '), SYM[r.s][0] + ' ', this.wort(r)); e.style.setProperty('--g', this.color(r.von)); return e; })); }
      m.pult.forEach((q, i) => this.zeigTeil(i, q)); this.zeigDeckel(m, old); this.uhr();
    }
    wort(b) { const w = el('b', satz(b)); if (b.k === 'f') w.style.color = FARBEN[b.v][1]; return w; }
    bauPult(m) {
      this.pult.replaceChildren(...m.pult.map((q, i) => {
        const teil = el('div.teil.' + q.k, el('header', el('span', SYM[q.s][0]), SYM[q.s][1])), n = q.k === 'r' ? 4 : q.k === 'f' ? 3 : 1, wahl = el('div.wahl' + n);
        for (let k = 0; k < n; k++) { const b = el('button', q.k === 'r' ? k + 1 : q.k === 'f' ? '' : q.k === 'k' ? 'DRÜCK' : 'AUS'); if (q.k === 'f') { b.style.background = FARBEN[k][1]; b.setAttribute('aria-label', FARBEN[k][0]); } b.dataset.k = k; wahl.append(b); }
        // Schon beim Berühren reagieren, nicht erst beim Loslassen.
        teil.addEventListener('pointerdown', e => {
          const now = this.m.pult[i]; if (this.m.phase !== 'play' || this.m.alarm) return; playSound(now.sl ? 'platsch' : 'tipp');
          if (now.sl) return this.o.act({ p: i }); const b = e.target.closest('button'); if (!b) return; b.classList.add('an'); setTimeout(() => b.classList.remove('an'), 140);
          this.o.act(q.k === 'k' ? { p: i } : { p: i, v: q.k === 's' ? 1 - now.v : q.k === 'r' ? +b.dataset.k + 1 : +b.dataset.k });
        });
        teil.append(wahl, el('div.schleim', el('b', 'Schleim! Tipp ihn weg!'))); return teil;
      }));
    }
    zeigTeil(i, q) {
      const t = this.pult.children[i]; if (!t) return; t.classList.toggle('voll', q.sl > 0); t.lastChild.style.opacity = 0.4 + q.sl * 0.12;
      const b = t.querySelectorAll('button'); if (q.k === 's') { b[0].textContent = q.v ? 'AN' : 'AUS'; b[0].classList.toggle('ein', !!q.v); } else if (q.k !== 'k') b.forEach((e, k) => e.classList.toggle('ein', q.k === 'r' ? k + 1 === q.v : k === q.v));
    }
    zeigDeckel(m, old) {
      const art = m.phase !== 'play' ? m.phase + m.round : m.alarm ? 'alarm' : ''; this.deckel.className = 'deckel' + (art ? ' da' : '') + (m.alarm ? ' alarm' : '');
      if (art !== this.art) {
        this.art = art; if (!m.alarm) this.haelt = false;
        if (m.alarm) {
          const b = el('button', el('span', '✋'), 'FESTHALTEN'); b.addEventListener('pointerdown', () => { this.haelt = true; this.o.act({ h: 1 }); });
          this.deckel.replaceChildren(el('h1', 'Asteroiden!'), el('p', 'Alle gleichzeitig drücken und halten!'), b, this.haende = el('div.haende'), el('u', this.abalken = el('i')));
        } else if (m.phase === 'count') this.deckel.replaceChildren(el('h1', 'Sektor ' + m.round + ' von ' + m.rounds), el('p', ['Lies deinen Befehl laut vor. Wer den Knopf hat, drückt ihn!', 'Neu: Farben und Asteroiden!', 'Neu: Schleim auf den Knöpfen!', 'Schneller! Mehr Asteroiden!', 'Letzter Sektor, gleich seid ihr zu Hause!'][m.round - 1]), this.zahl = el('b.zahl'));
        else if (m.phase === 'end') this.deckel.replaceChildren(el('h1', !m.gut ? 'Schiff kaputt!' : m.round === m.rounds ? 'Zu Hause!' : 'Sektor geschafft!'), el('p', m.gut ? 'Super Team! Das Schiff wird repariert.' : 'Das war stark bis Sektor ' + m.round + '!'));
      }
      if (m.alarm) this.haende.replaceChildren(...m.ids.map(id => { const e = el('i' + (m.alarm.hand.includes(id) ? '.da' : '')); e.style.setProperty('--g', this.color(id)); return e; }));
    }
    uhr() {
      const m = this.m; if (!m) return; const seit = (performance.now() - this.at) / 1000;
      if (m.phase === 'count' && this.zahl) { const n = Math.max(1, Math.ceil(m.clock - seit)); if (this.zahl.textContent !== String(n)) { this.zahl.textContent = n; if (n < 4) playSound('beep'); } }
      if (m.befehl && this.balken && m.phase === 'play') { const k = Math.max(0, (m.befehl.left - (m.alarm ? 0 : seit)) / m.befehl.dur); this.balken.style.width = k * 100 + '%'; this.auftrag.classList.toggle('eilig', k < 0.35); }
      if (m.alarm && this.abalken) this.abalken.style.width = Math.max(0, (m.alarm.left - seit) / ALARM * 100) + '%';
    }
  }
  const client = {
    view: Bruecke, geduldig: true, edge: '#28e7ff',
    thumb(g) {
      const q = g.createLinearGradient(0, 0, 320, 120); q.addColorStop(0, '#0b1d4a'); q.addColorStop(1, '#3a1050'); g.fillStyle = q; g.fillRect(-160, -10, 500, 160);
      g.fillStyle = '#fff'; for (let i = 0; i < 40; i++) { g.globalAlpha = 0.3 + (i % 5) * 0.14; g.fillRect((i * 97) % 330 - 10, (i * 53) % 130, 2, 2); } g.globalAlpha = 1;
      Looks.halo(g, 150, 58, 90, '#28e7ff', 0.8); Looks.icon(g, 'schiff', 150, 56, 104, '#e9fbff'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '34px sans-serif'; g.fillStyle = '#fff'; g.fillText('🍕', 245, 34); g.fillText('🚽', 262, 88); g.fillText('🦄', 52, 92);
    }
  };
  (root.Games = root.Games || {}).schiff = { name: 'Raumschiff-Panik', info: 'Alle zusammen: Ruft euch die Befehle zu!', team: true, create, client };
})(globalThis);
