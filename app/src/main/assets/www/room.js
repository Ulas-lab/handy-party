/* Raumlogik des Gastgebers: Mitspieler, Punkte, laufendes Spiel. Ohne DOM, damit sie in Node testbar ist. */
(function (root) {
  'use strict';
  const MAX_PLAYERS = 8, VERSION = 14, ME = '@me', PLATZ = [5, 3, 2, 1, 1, 1, 1, 1]; // PLATZ: Punkte je Rang, für alle Spiele gleich
  const BOT_NAMES = ['Robo', 'Blitz', 'Pixel', 'Zack', 'Krümel', 'Turbo', 'Schraube'];
  const cleanName = n => String(n == null ? '' : n).replace(/[\u0000-\u001f|]/g, '').trim().slice(0, 12) || 'Spieler';

  /* Stick eines Mitspielers: nur die neueste Richtung zählt. Höchstens zwei Meldungen sind unterwegs, bis der Gastgeber sie
     bestätigt; was dazwischen passiert, wird überschrieben statt angestellt. So kann sich der Funk nicht stauen. */
  class Steer {
    constructor(send, now) { this.send = send; this.now = now || Date.now; this.open = []; this.next = null; this.q = 0; this.ms = 0; }
    push(a) { const t = this.now(); this.open = this.open.filter(o => t - o.at < 700); if (this.open.length < 2) this.go(a); else this.next = a; }
    go(a) { this.next = null; this.open.push({ q: ++this.q, at: this.now() }); this.send(a, this.q); }
    /* Vor einem Knopfdruck: die gemerkte Richtung zuerst abschicken, damit die Reihenfolge stimmt. */
    flush() { if (this.next) this.go(this.next); }
    ack(q) { const o = this.open.find(p => p.q === q); if (!o) return; const ms = this.now() - o.at; this.ms = this.ms ? this.ms * 0.7 + ms * 0.3 : ms; this.open = this.open.filter(p => p.q > q); this.flush(); }
  }

  /* Ein wahrer Satz zu jedem Ergebnis: lieber der eigene Fortschritt als der letzte Platz. */
  function lob(rows, r, alt) {
    const vor = rows.filter(q => q.pts > r.pts).pop(), hinter = rows.find(q => q.pts < r.pts);
    if (alt !== undefined && r.pts > alt) return r.pts - alt + ' Punkte mehr als letztes Mal!';
    if (!vor) return hinter ? r.pts - hinter.pts <= 20 ? 'Hauchdünn gewonnen!' : 'Klarer Sieg!' : 'Genau gleich gut!';
    return vor.pts - r.pts <= 20 ? 'Nur ' + (vor.pts - r.pts) + ' Punkte hinter ' + vor.name + '!' : r.pts ? r.pts + ' Punkte geholt!' : 'Nächstes Mal wird’s deins!';
  }

  class Host {
    /* send(endpoint, msg, skippable): ME ist das eigene Handy; onRequests(list): offene Beitrittsanfragen. */
    constructor(o) {
      this.sendRaw = o.send;
      this.onRequests = o.onRequests || (() => {});
      this.drop = o.drop || (() => {});
      this.now = o.now || Date.now;
      this.rng = o.rng || Math.random;
      this.games = o.games;
      this.think = 0; // Bedenkzeit der Brettspiele in Sekunden, 0 = ohne Limit
      this.level = 1; // Stärke der Computergegner: 0 leicht, 1 mittel, 2 schwer
      this.players = [];   // {id, name, token, ep, online, since, score, color}
      this.requests = [];  // {ep, name, token}
      this.nextId = 1;
      this.wahl = null;    // Abstimmung über das nächste Spiel: {opts, votes: {id: Nr.}, sieg, at}
      this.cup = null;     // Party-Cup: {n, k (gespielt), pts: {id: Punkte}, alles, war}
      this.war = []; this.vorher = {}; // zuletzt gespielte Spiele; Punkte vom letzten Mal je Spiel und Spieler
      this.game = null; this.gameId = null; this.gameNo = 0; this.mapRev = -1;
      this.last = this.now();
      this.addPlayer(ME, o.name, null);
    }

    addPlayer(ep, name, token, bot) {
      let color = 0; while (this.players.some(p => p.color === color)) color++;
      const p = { id: this.nextId++, name: cleanName(name), token, ep, online: true, since: this.now(), score: 0, color, bot: !!bot, net: null };
      this.players.push(p);
      this.sync(p);
    }
    full() { return this.players.length >= MAX_PLAYERS; }
    addBot() {
      if (this.game || this.full()) return;
      this.addPlayer(null, BOT_NAMES.find(n => !this.players.some(p => p.name === n)) || 'Robo', null, true);
    }
    removeBot() {
      const bot = this.players.filter(p => p.bot).pop();
      if (!bot || this.game) return false;
      this.remove(bot);
      return true;
    }
    byEp(ep) { return this.players.find(p => p.ep === ep); }
    send(p, msg, skippable) {
      if (!p.online || p.bot) return;
      this.sendRaw(p.ep, msg, !!skippable);
    }
    all(msg, skippable) { this.players.forEach(p => this.send(p, msg, skippable)); }

    broadcastRoom() {
      const players = this.players.map(q => ({ id: q.id, name: q.name, online: q.online, score: q.score, color: q.color, host: q.ep === ME, bot: !!q.bot, net: q.online ? q.net : null }));
      this.players.forEach(p => this.send(p, { t: 'room', you: p.id, game: this.gameId, no: this.gameNo, players, wahl: this.wahlSicht(), cup: this.cup && { n: this.cup.n, k: this.cup.k, pts: this.cup.pts } }));
    }
    /* Spielstand aus Sicht von p: Karten und Schiffe der anderen bleiben geheim. */
    mapMsg(p) { return { t: 'map', no: this.gameNo, m: this.game.map(p.id) }; }
    allMaps() { this.players.forEach(p => { if (p.online && !p.bot) this.send(p, this.mapMsg(p)); }); }

    /* Neuer oder zurückgekehrter Spieler: Raum an alle, kompletter Spielstand an ihn. */
    sync(p) {
      this.broadcastRoom();
      if (this.game) this.send(p, this.mapMsg(p));
    }

    receive(ep, msg) {
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'hello') return this.hello(ep, msg);
      if (msg.t === 'ping') return this.sendRaw(ep, { t: 'pong', n: msg.n }, false);
      const p = this.byEp(ep);
      if (!p) return;
      if (msg.t === 'bye') return this.remove(p);
      if (msg.t === 'netz' && [0, 1, 2].includes(msg.level)) { p.net = { level: msg.level, ms: Math.min(9999, Math.round(+msg.ms) || 0) }; return this.broadcastRoom(); }
      if (msg.t === 'wahl') return this.stimme(p, msg.i);
      if (msg.t === 'act' && Number.isInteger(msg.q)) this.sendRaw(ep, { t: 'ok', q: msg.q }, false);
      if (msg.t === 'act' && this.game && msg.no === this.gameNo && msg.a && typeof msg.a === 'object') this.game.input(p.id, msg.a);
    }

    hello(ep, msg) {
      if (msg.v !== VERSION) return this.refuse(ep, 'Bitte auf beiden Handys dieselbe App-Version installieren.');
      const token = String(msg.token || '');
      const known = token && this.players.find(p => p.token === token);
      if (known) {
        if (known.online && known.ep !== ep) this.drop(known.ep);
        Object.assign(known, { ep, online: true, since: this.now(), left: false, net: null });
        return this.sync(known);
      }
      if (this.full() && !this.players.some(p => p.bot)) return this.refuse(ep, 'Der Raum ist voll.');
      this.requests = this.requests.filter(r => r.ep !== ep && r.token !== token);
      this.requests.push({ ep, name: cleanName(msg.name), token });
      this.sendRaw(ep, { t: 'wait' }, false);
      this.onRequests(this.requests);
    }
    refuse(ep, why) { this.sendRaw(ep, { t: 'no', why }, false); }

    answer(ep, yes) {
      const r = this.requests.find(q => q.ep === ep);
      if (!r) return;
      this.requests = this.requests.filter(q => q !== r);
      if (!yes) this.refuse(ep, 'Der Gastgeber hat abgelehnt.');
      else if (this.full() && !this.removeBot()) this.refuse(ep, 'Der Raum ist voll.');
      else this.addPlayer(r.ep, r.name, r.token);
      this.onRequests(this.requests);
    }

    disconnected(ep) {
      const n = this.requests.length;
      this.requests = this.requests.filter(r => r.ep !== ep);
      if (this.requests.length !== n) this.onRequests(this.requests);
      const p = this.byEp(ep);
      if (!p || !p.online) return;
      p.online = false; p.since = this.now();
      this.broadcastRoom(); this.zaehle();
    }

    /* Endgültig gegangen. Im laufenden Spiel bleibt der Platz bis zum Ende bestehen. */
    remove(p) {
      if (this.game) { p.online = false; p.since = -Infinity; p.left = true; }
      else this.players = this.players.filter(q => q !== p);
      this.broadcastRoom(); this.zaehle();
    }

    /* Genug Spieler da, und passen alle Menschen hinein? */
    fits(def) { const on = this.players.filter(p => p.online); return on.length > 1 && on.filter(p => !p.bot).length <= (def.max || MAX_PLAYERS); }

    // ---------- Abstimmung und Party-Cup ----------
    wahlSicht() { const w = this.wahl; return w && { opts: w.opts, votes: w.votes, sieg: w.sieg }; }
    /* Drei Vorschläge: nach einem Spiel zuerst dasselbe noch einmal, im Cup lauter frische. */
    neueWahl(letztes) {
      const on = this.players.filter(p => p.online), zaeh = on.some(p => p.net && p.net.level === 2), tisch = id => !!this.games[id].client.tisch, cup = this.cup;
      let l = Object.keys(this.games).filter(id => this.fits(this.games[id]) && (!zaeh || tisch(id)) && (!cup || !this.games[id].team && (cup.alles || zaeh || !tisch(id))));
      for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
      const war = cup ? cup.war : this.war, frisch = l.filter(id => !war.includes(id)); l = [...frisch, ...l.filter(id => war.includes(id))];
      let opts;
      if (cup) opts = l.slice(0, 3);
      else { l = l.filter(id => id !== letztes); const a = l.find(id => tisch(id) === tisch(letztes)); opts = [letztes, a, l.find(id => id !== a)].filter(id => id && this.fits(this.games[id])); }
      this.wahl = opts.length ? { opts, votes: {}, sieg: -1, at: 0 } : null;
    }
    stimme(p, i) {
      const w = this.wahl; if (!w || w.sieg >= 0 || !Number.isInteger(i) || i < 0 || i >= w.opts.length) return;
      w.votes[p.id] = i; this.zaehle(); this.zeigWahl();
    }
    zeigWahl() { this.all({ t: 'wahl', wahl: this.wahlSicht() }); }
    /* Haben alle Menschen gewählt, geht es kurz darauf von allein los. jetzt = der Gastgeber wartet nicht länger. */
    zaehle(jetzt) {
      const w = this.wahl; if (!w || w.sieg >= 0) return;
      const da = this.players.filter(p => p.online && !p.bot); if (!da.length || !jetzt && da.some(p => !(p.id in w.votes))) return;
      const n = w.opts.map((_, i) => da.filter(p => w.votes[p.id] === i).length), top = Math.max(...n), beste = n.map((_, i) => i).filter(i => n[i] === top), ich = w.votes[this.players[0].id];
      w.sieg = beste.includes(ich) ? ich : beste[Math.floor(this.rng() * beste.length)]; w.at = this.now() + (da.length > 1 ? 1600 : 350); this.zeigWahl();
    }
    keineWahl() { this.wahl = null; this.cup = null; this.broadcastRoom(); }
    startCup(n, alles) {
      if (this.game || this.players.filter(p => p.online).length < 2) return false;
      this.cup = { n, k: 0, pts: {}, alles: !!alles, war: [] }; this.neueWahl(); if (!this.wahl) this.cup = null;
      this.broadcastRoom(); return !!this.cup;
    }

    start(gameId) {
      const def = this.games[gameId];
      if (this.game || !def || !this.fits(def)) return false;
      if (this.cup && !(this.wahl && this.wahl.opts.includes(gameId))) this.cup = null; // frei gewähltes Spiel beendet den Cup
      this.wahl = null; this.war = [gameId, ...this.war.filter(q => q !== gameId)].slice(0, 5); if (this.cup) this.cup.war.push(gameId);
      // Hat das Spiel weniger Plätze, setzen zuerst Computergegner aus.
      const on = this.players.filter(p => p.online), seats = [...on.filter(p => !p.bot), ...on.filter(p => p.bot)].slice(0, def.max || MAX_PLAYERS);
      const ids = on.filter(p => seats.includes(p)).map(p => p.id);
      this.gameId = gameId; this.gameNo++; this.last = this.now();
      this.game = def.create({
        players: ids, rng: this.rng, think: this.think, kurz: !!this.cup,
        bots: Object.fromEntries(this.players.filter(p => p.bot && ids.includes(p.id)).map(p => [p.id, this.level])),
        offlineFor: id => { const p = this.players.find(q => q.id === id); return !p ? Infinity : p.online ? 0 : this.now() - p.since; },
        emit: e => this.all({ t: 'ev', no: this.gameNo, e })
      });
      this.mapRev = this.game.mapRev;
      this.broadcastRoom();
      this.allMaps();
      return true;
    }

    /* Alle paar ms aufrufen; rechnet in festen Schritten von 25 ms. */
    tick() {
      const t = this.now();
      if (!this.game) { const w = this.wahl; if (w && w.at && t >= w.at && !this.start(w.opts[w.sieg])) { this.wahl = null; if (this.cup) this.neueWahl(); this.broadcastRoom(); } return; }
      if (t - this.last > 500) this.last = t - 25; // App war im Hintergrund: Pause nicht nachholen.
      while (this.game && t - this.last >= 25) {
        this.last += 25;
        this.game.step(0.025);
        if (this.game.done) return this.finish(true);
      }
      if (!this.game) return;
      if (this.game.mapRev !== this.mapRev) { this.mapRev = this.game.mapRev; this.allMaps(); }
      const s = this.game.takeSnap();
      if (s) this.all({ t: 's', no: this.gameNo, s }, !this.game.reliable);
    }

    finish(count) {
      if (!this.game) return;
      const s = this.game.scores, rows = [];
      const game = this.gameId, cup = this.cup, fazit = count && this.game.fazit || null;
      if (count) for (const p of this.players) if (p.id in s) rows.push({ id: p.id, name: p.name, color: p.color, pts: s[p.id] });
      rows.sort((a, b) => b.pts - a.pts);
      if (rows.length && cup) cup.k++;
      const finale = !!cup && cup.k >= cup.n; // Das letzte Spiel im Cup zählt doppelt.
      for (const r of rows) {
        const rang = rows.findIndex(q => q.pts === r.pts), alt = this.vorher[game + r.id], p = this.players.find(q => q.id === r.id);
        r.platz = rang + 1; r.plus = PLATZ[rang] * (finale ? 2 : 1); p.score += r.plus; if (cup) cup.pts[r.id] = (cup.pts[r.id] || 0) + r.plus;
        if (!this.games[game].team) r.lob = lob(rows, r, alt); this.vorher[game + r.id] = r.pts;
      }
      this.game = null; this.gameId = null;
      this.players = this.players.filter(p => !p.left);
      const stand = cup && rows.length ? { n: cup.n, k: cup.k, finale, stand: this.players.map(p => ({ id: p.id, name: p.name, color: p.color, pts: cup.pts[p.id] || 0 })).sort((a, b) => b.pts - a.pts) } : null;
      if (finale) this.cup = this.wahl = null; else if (count || cup) this.neueWahl(game);
      this.broadcastRoom();
      this.all({ t: 'result', game, rows, fazit, cup: stand });
    }
    close() { this.players.forEach(p => { if (p.ep !== ME) this.send(p, { t: 'closed' }); }); }
  }
  root.Room = { Host, Steer, ME, VERSION, MAX_PLAYERS, cleanName };
})(globalThis);
