/* Bildschirme und Verbindungsablauf. Fremde Texte werden nur als textContent eingesetzt. */
(function () {
  'use strict';
  const app = document.getElementById('app'), pre = new URLSearchParams(location.search).get('p') || '';
  const store = { get: k => localStorage.getItem(pre + k), set: (k, v) => localStorage.setItem(pre + k, v) };
  const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
  if (!store.get('token')) store.set('token', rnd());

  let mode = 'home';        // home | search | join | wait | room
  let host = null, room = null, arena = null, arenaNo = -1, result = null, requests = [], error = '';
  let found = new Map(), hostEp = null, target = null, lost = false, tries = 0, retry = null, tickTimer = null;

  function el(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const k in props || {}) if (k === 'style') e.style.cssText = props[k]; else e[k] = props[k];
    e.append(...kids.flat(9).filter(x => x != null && x !== false));
    return e;
  }
  const btn = (text, onclick, className, disabled) => el('button', { onclick, className: className || '', disabled: !!disabled }, text);
  const page = (...k) => { Looks.Backdrop.start(); app.replaceChildren(el('div', { className: 'page' }, ...k)); };
  const logo = () => el('h1', { className: 'logo' }, el('span', null, 'Handy'), el('span', null, 'Party'));
  const over = (...k) => { const o = el('div', { className: 'over' }, el('div', null, ...k)); app.append(o); return o; };
  const warn = () => error && el('div', { className: 'warn' }, error);
  const myName = () => Room.cleanName(store.get('name'));

  // ---------- Musik und Stimme ----------
  /* Nur ein Handy soll Musik machen, sonst klingt es durcheinander: Vorgabe ist an beim Gastgeber, aus bei den anderen. */
  const klangKey = k => k + (host ? '-gastgeber' : online ? '-internet' : '-gast'), klangOn = k => (store.get(klangKey(k)) || (host || online ? '1' : '0')) === '1';
  const klang = () => ['musik', 'stimme'].forEach(k => { if (Klang.on[k] !== klangOn(k)) Klang.set(k, klangOn(k)); });
  function klangRow() {
    const b = (k, text, ico) => { const e = btn('', () => { store.set(klangKey(k), klangOn(k) ? '0' : '1'); klang(); show(); if (k === 'stimme' && klangOn(k)) Klang.say('Hello ' + myName() + '!', true); }, 'small'), show = () => { e.className = 'small' + (klangOn(k) ? '' : ' plain'); e.replaceChildren(Looks.svg(ico), text + (klangOn(k) ? ' an' : ' aus')); }; show(); return e; };
    return el('div', { className: 'row klang' }, b('musik', 'Musik', 'note'), b('stimme', 'Stimme', 'mund'));
  }

  // ---------- Verbindung ----------
  let net = Native, online = false, code = '', messer = null, pinger = null, invite = ''; // invite: Raumcode aus einem angetippten Link
  let steer = null, hostName = '', quiet = false;
  const toHost = m => host ? host.receive(Room.ME, m) : hostEp && net.send(hostEp, JSON.stringify(m), false);
  /* Stickrichtungen (latest) gehen über den Stauschutz, alles andere wird sicher und in Reihenfolge verschickt. */
  function act(a, latest) {
    if (host) return toHost({ t: 'act', no: arenaNo, a });
    if (latest) return steer.push(a);
    steer.flush(); toHost({ t: 'act', no: arenaNo, a });
  }
  const newSteer = () => { steer = new Room.Steer((a, q) => toHost({ t: 'act', no: arenaNo, a, q })); };
  /* Im Actionspiel nicht nebenher nach neuen Handys funken, das bremst. Fehlt jemand, ist der Raum sofort wieder zu finden. */
  function radio() {
    if (!host || host.solo || online || !room) return;
    const want = !!(room.game && !Games[room.game].client.tisch && !Games[room.game].client.geduldig && room.players.every(p => p.online));
    if (want !== quiet) { quiet = want; if (quiet) Native.quiet(); else Native.reopen(hostName); }
  }
  function reset(msg) {
    clearTimeout(retry); clearInterval(tickTimer); clearInterval(pinger);
    net.stop(); net = Native; online = false; code = ''; messer = null;
    if (arena) arena.destroy(); ergebnisWeg();
    host = room = arena = result = hostEp = target = null; arenaNo = -1; requests = []; found.clear(); lost = false; tries = 0;
    mode = 'home'; error = msg || ''; Klang.music(null); render();
  }
  function openRoom(solo, internet) {
    error = '';
    if (internet) { online = true; net = new Netz(onEvent); }
    host = new Room.Host({
      name: myName(), games: Games,
      send: (ep, m, skip) => ep === Room.ME ? setTimeout(() => host && receive(m), 0) : net.send(ep, JSON.stringify(m), skip),
      onRequests: r => { if (r.length > requests.length) playSound('pick'); requests = r; if (!arena) render(); if (arena || ergebnis) ask(); },
      drop: ep => net.disconnect(ep)
    });
    mode = 'room';
    host.level = +(store.get('level') || 1); host.think = +(store.get('think') || 0);
    // Allein braucht es weder Funk noch Berechtigungen.
    if (solo) { host.addBot(); host.addBot(); } else if (internet) net.host(c => { code = c; render(); }); else Native.host(hostName = myName() + '|' + rnd().slice(0, 8));
    quiet = false;
    host.solo = solo;
    tickTimer = setInterval(() => host.tick(), 12);
  }
  function search() { error = ''; found.clear(); mode = 'search'; render(); Native.discover(); }
  function join(id) { target = found.get(id); tries = 0; mode = 'join'; render(); dial(id); }
  function dial(id) { hostEp = id; if (online) net.connect(code); else Native.connect(id, myName()); }
  function joinOnline(c) { error = ''; online = true; net = new Netz(onEvent); code = c; invite = ''; target = { name: 'Raum ' + NetzCode.showCode(c), key: c }; tries = 0; mode = 'join'; render(); dial('netz'); }
  /* Einladungslink angetippt: gleich beitreten; ohne Namen erst fragen, aus einem Raum heraus erst recht. */
  function invited(text) {
    const c = NetzCode.cleanCode(text); if (c.length !== NetzCode.LEN || c === code) return;
    const go = () => { if (mode !== 'home') reset(); if ((store.get('name') || '').trim()) joinOnline(c); else { invite = c; render(); } };
    if (!host && !room) return go();
    const o = over(el('h2', null, 'Einladung bekommen'), el('div', { className: 'note' }, host && !host.solo ? 'Dein Raum wird dafür geschlossen.' : 'Du verlässt dafür das laufende Spiel.'), btn('Einladung annehmen', () => { if (host) host.close(); else toHost({ t: 'bye' }); setTimeout(() => { reset(); go(); }, 150); }), btn('Hier bleiben', () => o.remove(), 'plain'));
  }
  /* Mitspieler im Internet: Laufzeit messen und dem Gastgeber melden, wenn sich die Güte ändert. */
  function measure() {
    clearInterval(pinger); messer = new Messer();
    const go = () => { toHost({ t: 'ping', n: messer.ping() }); if (messer.change() >= 0) toHost({ t: 'netz', level: messer.level, ms: messer.ms }); if (arena && arena.funk && messer.ms) arena.funk(messer.ms, true); };
    go(); pinger = setInterval(go, 1000);
  }
  function redial() { hostEp = null; clearTimeout(retry); clearInterval(pinger); if (online) { retry = setTimeout(() => dial('netz'), 1200); return; } retry = setTimeout(() => { found.clear(); Native.discover(); }, 1200); }
  function leave() { if (host) host.close(); else toHost({ t: 'bye' }); setTimeout(() => reset(), 150); }
  function askLeave() {
    if (document.querySelector('.over.quit')) return;
    const o = over(el('h2', null, host ? (host.solo ? 'Spiel beenden?' : 'Raum für alle schließen?') : 'Raum verlassen?'),
      klangRow(), host && room && room.game && btn('Nur dieses Spiel beenden', () => { o.remove(); host.finish(false); }, 'blue'),
      btn(host ? (host.solo ? 'Zum Startbildschirm' : 'Raum schließen') : 'Verlassen', leave), btn('Weiterspielen', () => o.remove(), 'plain'));
    o.classList.add('quit');
  }

  window.onNative = json => onEvent(JSON.parse(json));
  function onEvent(e) {
    if (e.type === 'update') return onUpdate(e.id, e.info);
    if (e.type === 'invite') return invited(e.id);
    if (e.type === 'voice') return Klang.heard(e.id, e.data);
    if (e.type === 'reopenFailed') { setTimeout(() => host && !quiet && !host.solo && Native.reopen(hostName), 2500); return; }
    if (e.type === 'netzFehler') return reset(e.text);
    if (e.type === 'back') { if (mode === 'home') Native.exit(); else if (mode === 'room') askLeave(); else reset(); }
    else if (e.type === 'denied') reset('Ohne die Berechtigung „Geräte in der Nähe“ (auf älteren Handys „Standort“) finden sich die Handys nicht. Tippe noch einmal oder erlaube sie in den Android-Einstellungen der App.');
    else if (e.type === 'error') { if (lost) redial(); else reset(e.text.startsWith('Kein Browser') ? e.text + '.' : e.text + '. Sind Bluetooth und WLAN an? Auf älteren Handys muss auch der Standort an sein.'); }
    else if (host) {
      if (e.type === 'disconnected') host.disconnected(e.id);
      if (e.type === 'message') host.receive(e.id, parse(e.data));
    } else if (e.type === 'found') {
      const i = e.name.lastIndexOf('|');
      found.set(e.id, { name: Room.cleanName(e.name.slice(0, i)), key: e.name.slice(i + 1) });
      if (mode === 'search') render();
      else if (target && !hostEp && found.get(e.id).key === target.key) dial(e.id);
    } else if (e.type === 'lost') { found.delete(e.id); if (mode === 'search') render(); }
    else if (e.id !== hostEp) return;
    else if (e.type === 'connected') { toHost({ t: 'hello', v: Room.VERSION, name: myName(), token: store.get('token') }); if (online) measure(); }
    else if (e.type === 'connectFailed' && online) { if (lost || !e.final && ++tries < 3) redial(); else reset(e.text); }
    else if (e.type === 'connectFailed') { if (lost || ++tries < 4) redial(); else reset('Verbindung hat nicht geklappt. Versuch es noch einmal.'); }
    else if (e.type === 'disconnected') { lost = true; redial(); showLost(); }
    else if (e.type === 'message') { const m = parse(e.data); if (m) receive(m); }
  }
  const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };
  function showLost() { if (!document.querySelector('.over.lost')) over(el('div', { className: 'spin' }), el('h2', null, 'Verbindung weg, ich suche den Gastgeber …'), btn('Abbrechen', () => reset(), 'plain')).classList.add('lost'); }

  // ---------- Nachrichten vom Gastgeber (auch vom eigenen Handy) ----------
  function receive(m) {
    if (m.t === 'ok') { if (steer) { steer.ack(m.q); if (!online && arena && arena.funk) arena.funk(steer.ms); } }
    else if (m.t === 'pong') { if (messer) messer.pong(m.n); }
    else if (m.t === 'wait') { mode = 'wait'; lost = false; render(); }
    else if (m.t === 'no') reset(m.why);
    else if (m.t === 'closed') reset('Der Gastgeber hat den Raum geschlossen.');
    else if (m.t === 'room') {
      room = m; mode = 'room'; radio();
      if (lost) { lost = false; document.querySelectorAll('.over.lost').forEach(o => o.remove()); }
      if (m.game) {
        if (arenaNo !== m.no || !arena) {
          if (arena) arena.destroy();
          result = null; ergebnisWeg(); arenaNo = m.no; newSteer(); if (host) store.set('zuletzt', [m.game, ...recent().filter(q => q !== m.game)].slice(0, 5).join(',')); Looks.Backdrop.stop();
          klang(); Klang.music(m.game); Klang.Ansage.start(m.players.filter(p => p.online).map(p => p.name));
          arena = new (Games[m.game].client.view || (Games[m.game].client.tisch ? Tisch : Arena))(app, Games[m.game], { room, act, onQuit: askLeave });
        } else arena.setRoom(m);
      } else { if (arena) { arena.destroy(); arena = null; } klang(); Klang.music('menu'); render(); }
    }
    else if (m.t === 'result') { if (m.rows.length) { result = m; if (m.cup && m.cup.finale) { const s = m.cup.stand; Klang.Ansage.cup(s[1] && s[1].pts === s[0].pts ? '' : s[0].name); playSound('ziel'); } else Klang.Ansage.result(m.rows, !!m.fazit); } render(); }
    else if (m.t === 'wahl') { if (room) { room.wahl = m.wahl; zeigErgebnis(); } }
    else if (!arena || m.no !== arenaNo) return;
    else if (m.t === 'map') arena.onMap(m.m);
    else if (m.t === 's') arena.onSnap(m.s);
    else if (m.t === 'ev') arena.onEvent(m.e);
  }

  // ---------- Updates ----------
  /* Beim Start fragt die App nach einer neuen Version; geladen wird erst auf Knopfdruck. */
  const updBox = el('div', { className: 'upd' }), updRow = el('div', { className: 'row' });
  let upd = { state: 'pruefen' };
  function startUpdate() { store.set('updateWunsch', Date.now()); upd = { state: 'laden', pct: 0 }; showUpdate(); Native.update(); }
  function showUpdate() {
    const { state, name, notes, pct, text } = upd, card = (...k) => updBox.replaceChildren(el('div', { className: 'card' }, ...k)), bar = p => el('div', { className: 'balken' }, el('i', { style: 'width:' + p + '%' }));
    if (state === 'neu') card(el('h2', null, 'Version ' + name + ' ist da!'), notes && el('div', { className: 'note' }, notes), btn('Jetzt updaten', startUpdate));
    else if (state === 'erlauben') card(el('b', null, 'Einmal erlauben, dann geht es von allein weiter'), el('div', { className: 'note' }, 'Schalte „Dieser Quelle vertrauen“ ein und geh zurück zu Handy-Party.'));
    else if (state === 'laden') card(el('b', null, 'Update wird geladen … ' + pct + ' %'), bar(pct));
    else if (state === 'einbauen') card(el('b', null, 'Update wird eingebaut …'), bar(100), el('div', { className: 'note' }, 'Gleich schließt sich die App. Öffne sie danach einfach wieder.'));
    else if (state === 'fehler') card(el('b', null, text), el('div', { className: 'row levels' }, btn('Nochmal', startUpdate, 'small'), btn('Im Browser laden', () => Native.openPage(), 'plain small')));
    else if (state === 'fertig') card(el('h2', null, 'Version ' + Native.version() + ' ist drauf!'), el('div', { className: 'note' }, 'Zusammen spielen geht nur, wenn alle dieselbe Version haben.'));
    else updBox.replaceChildren();
    const quiet = { pruefen: 'Suche nach Updates …', aktuell: 'ist aktuell', offline: 'Kein Internet für Updates' }[state];
    updRow.replaceChildren(el('span', { className: 'note', style: 'flex:1' }, 'Version ' + Native.version() + (state === 'aktuell' ? ' ' + quiet : quiet ? ' · ' + quiet : '')), ...(['aktuell', 'offline', 'fertig'].includes(state) ? [btn('Update suchen', () => { upd = { state: 'pruefen' }; showUpdate(); Native.checkUpdate(); }, 'plain small')] : []));
  }
  function onUpdate(state, info) { upd = { ...info, state }; if (state === 'fehler' || state === 'aktuell') store.set('updateWunsch', 0); showUpdate(); }
  function firstCheck() {
    const old = store.get('version'), now = Native.version(); store.set('version', now);
    if (old && old !== now) { store.set('updateWunsch', 0); upd = { state: 'fertig' }; return showUpdate(); }
    // Manche Handys beenden die App, sobald man das Installieren erlaubt: dann hier weitermachen.
    if (Date.now() - (+store.get('updateWunsch') || 0) < 300000 && Native.canUpdate()) { store.set('updateWunsch', 0); upd = { state: 'laden', pct: 0 }; showUpdate(); return Native.update(); }
    showUpdate(); Native.checkUpdate();
  }

  // ---------- Bildschirme ----------
  const dot = c => el('span', { className: 'dot', style: `background:${COLORS[c % 8]};--g:${COLORS[c % 8]}` });
  const reqCards = () => requests.map(r => el('div', { className: 'card' }, el('div', { className: 'row' }, el('b', null, r.name + ' will mitspielen'),
    btn('Nein', () => host.answer(r.ep, false), 'plain small'), btn('Ja', () => host.answer(r.ep, true), 'small'))));
  function ask() {
    document.querySelectorAll('.over.ask').forEach(o => o.remove());
    if (requests.length) { const o = over(...reqCards()); o.classList.add('ask'); o.style.cssText = 'bottom:auto;background:none;padding:52px 10px 0'; }
  }

  function botCard() {
    const n = room.players.filter(p => p.bot).length, names = ['Leicht', 'Mittel', 'Schwer'];
    return el('div', { className: 'card' },
      el('div', { className: 'row' }, el('b', null, Looks.svg('robot'), 'Computer'), btn('−', () => host.removeBot(), 'plain small', !n), el('span', { className: 'pts' }, n), btn('+', () => host.addBot(), 'plain small', host.full())),
      n > 0 && el('div', { className: 'row levels' }, names.map((t, i) => btn(t, () => { host.level = i; store.set('level', i); render(); }, 'small' + (host.level === i ? '' : ' plain')))));
  }

  // ---------- Spielauswahl in Gruppen ----------
  const GROUPS = [
    ['zuletzt', 'Zuletzt', 'uhr', 'Zuletzt gespielt'],
    ['kampf', 'Kampf', 'fire', 'Schießen, schleichen, rempeln', ['kristall', 'bandenball', 'letzter', 'diebe', 'rumble', 'tanks', 'bombs', 'jagd', 'sumo']],
    ['tempo', 'Tempo', 'tempo', 'Fahren, flitzen, springen', ['kart', 'crash', 'tron', 'hockey', 'lava']],
    ['brett', 'Brett', 'krone', 'Brettspiele zum Überlegen', ['schach', 'muehle', 'dame', 'vier', 'schiffe']],
    ['team', 'Team', 'hand', 'Alle zusammen gegen das Chaos', ['schiff']],
    ['karten', 'Karten', 'karten', 'Karten, Würfel und Raten', ['karten', 'wuerfel', 'rauswurf', 'galgen']]
  ];
  const recent = () => (store.get('zuletzt') || '').split(',').filter(id => Games[id]);
  /* Vor einem Actionspiel warnen, wenn das Internet eines Mitspielers zu langsam ist; Brettspiele gehen immer. */
  function play(id) {
    const slow = online && !Games[id].client.tisch && !Games[id].client.geduldig ? room.players.filter(p => p.online && p.net && p.net.level === 2) : [];
    if (!slow.length) return begin(id);
    const o = over(el('h2', null, 'Internet zu langsam für ' + Games[id].name), el('div', { className: 'card' }, slow.map(p => el('div', { className: 'row' }, dot(p.color), el('b', null, p.name), el('span', { className: 'netz n2' }, p.net.ms + ' ms')))),
      el('div', { className: 'note' }, 'Actionspiele brauchen höchstens etwa 300 ms, sonst ruckelt es und die Steuerung hängt nach. Brett- und Kartenspiele gehen trotzdem gut.'),
      btn('Anderes Spiel', () => o.remove()), btn('Trotzdem starten', () => { o.remove(); begin(id); }, 'plain'));
  }
  function begin(id) { host.start(id); }

  // ---------- Party-Cup, Ergebnis und Abstimmung ----------
  let ergebnis = null; // {key, box, karten}: liegt über der Seite und bleibt stehen, wenn sie neu gezeichnet wird
  const ergebnisWeg = () => { if (ergebnis) ergebnis.box.remove(); ergebnis = null; };
  function cupCard() {
    const alles = store.get('cupAlles') === '1', wahl = (t, a) => btn(t, () => { store.set('cupAlles', a ? '1' : '0'); render(); }, 'small' + (alles === a ? '' : ' plain'));
    return el('div', { className: 'card cup' }, el('div', { className: 'row' }, el('b', null, Looks.svg('pokal'), 'Party-Cup')), el('div', { className: 'note' }, 'Mehrere Spiele, ein Sieger. Ihr stimmt jedes Mal ab, das letzte Spiel zählt doppelt.'),
      el('div', { className: 'row levels' }, wahl('Nur Action', false), wahl('Alles gemischt', true)), el('div', { className: 'row levels' }, [3, 5].map(n => btn(n + ' Spiele', () => host.startCup(n, alles), 'small pink'))));
  }
  function podest(stand) {
    const top = stand.slice(0, 3), stufe = p => stand.findIndex(q => q.pts === p.pts); // Gleichstand teilt sich die Höhe
    return el('div', { className: 'podest' }, [1, 0, 2].filter(i => top[i]).map(i => { const p = top[i], s = stufe(p); return el('div', { style: '--g:' + COLORS[p.color % 8] }, s === 0 && Looks.svg('krone', 'ico krone'), Looks.svg('robot', 'ico figur'), el('b', null, p.name), el('i', { className: 'h' + s }, s + 1 + '.', el('small', null, p.pts + ' Punkte'))); }));
  }
  const konfetti = () => el('div', { className: 'konfetti' }, Array.from({ length: 26 }, (_, i) => el('i', { style: `left:${(i * 37) % 100}%;background:${COLORS[i % 8]};animation-delay:${(i * 0.37) % 2.4}s;animation-duration:${2.6 + (i % 5) * 0.4}s` })));
  const rang = (p, i, punkte, lob, cup) => el('div', { className: 'row' }, el('span', { className: 'pts' }, i + '.'), dot(p.color), el('b', null, p.name, lob && el('small', null, lob)), el('span', { className: 'pts' }, punkte), cup && el('span', { className: 'pts gesamt' }, Looks.svg('pokal'), cup.pts));
  function zeigErgebnis() {
    const w = room && !room.game && room.wahl, r = result, cup = r && r.cup || null;
    if (mode !== 'room' || arena || !w && !r) return ergebnisWeg();
    const key = JSON.stringify([w && w.opts, r && [r.game, r.rows, cup && cup.k], room.cup && room.cup.k]);
    if (!ergebnis || ergebnis.key !== key) {
      ergebnisWeg(); const finale = cup && cup.finale, weiter = () => { result = null; if (host && room.wahl) host.keineWahl(); else if (!room.wahl) ergebnisWeg(); };
      const kopf = finale ? [konfetti(), el('h1', null, cup.stand[1] && cup.stand[1].pts === cup.stand[0].pts ? 'Gleichstand im Cup!' : cup.stand[0].name + ' holt den Cup!'), podest(cup.stand), cup.stand.length > 3 && el('div', { className: 'card' }, cup.stand.slice(3).map(p => rang(p, cup.stand.findIndex(q => q.pts === p.pts) + 1, p.pts)))]
        : r && r.fazit ? [Looks.svg('schiff', 'ico cup'), el('h1', null, r.fazit.titel), el('div', { className: 'sub' }, r.fazit.text)]
        : r && [el('h1', null, r.rows[0].pts > (r.rows[1] ? r.rows[1].pts : -1) ? r.rows[0].name + ' gewinnt!' : 'Gleichstand!'), el('div', { className: 'sub' }, Games[r.game].name), el('div', { className: 'card' }, r.rows.map(p => rang(p, p.platz, '+' + p.plus, p.lob, cup && cup.stand.find(q => q.id === p.id))))];
      const c = room.cup, karten = w ? w.opts.map((id, i) => el('button', { className: 'game wahlkarte', onclick: () => { playSound('pick'); toHost({ t: 'wahl', i }); } }, Looks.thumb(id), el('div', null, r && !c && id === r.game && el('small', { className: 'nochmal' }, 'Nochmal!'), el('span', null, Games[id].name)), el('em'))) : [];
      const los = host && w && btn('Jetzt starten', () => host.zaehle(true), 'small'), box = el('div', { className: 'over ergebnis' }, el('div', null, kopf,
        w && el('h2', null, c ? (c.k + 1 === c.n ? 'Finale, zählt doppelt! Was spielen wir?' : 'Cup, Spiel ' + (c.k + 1) + ' von ' + c.n + ': Tippt eins an') : 'Was jetzt? Tippt eins an'), karten,
        w ? (host ? el('div', { className: 'row levels' }, los, btn(c ? 'Cup beenden' : 'Andere Spiele', weiter, 'plain small')) : el('div', { className: 'note' }, 'Los geht’s, wenn alle gewählt haben.')) : btn('Weiter', weiter)));
      document.body.append(box); ergebnis = { key, box, karten, los };
    }
    if (w) ergebnis.karten.forEach((k, i) => { k.classList.toggle('mein', w.votes[room.you] === i); k.classList.toggle('sieg', w.sieg === i); k.classList.toggle('weg', w.sieg >= 0 && w.sieg !== i); k.lastChild.replaceChildren(...room.players.filter(p => w.votes[p.id] === i).map(p => dot(p.color))); });
    if (ergebnis.los) ergebnis.los.disabled = !w || w.sieg >= 0 || !Object.keys(w.votes).length;
  }
  const gameCard = id => { const g = Games[id]; return el('button', { className: 'game', disabled: !host.fits(g), onclick: () => play(id) }, Looks.thumb(id), el('div', null, el('span', null, g.name), el('small', null, g.info), el('small', { className: 'seats' }, '2 bis ' + (g.max || Room.MAX_PLAYERS) + ' Spieler, Handy ' + (g.client.quer ? 'quer' : 'hoch')))); };
  const thinkRow = () => el('div', { className: 'row zeit' }, el('span', { className: 'note' }, 'Bedenkzeit'), [[0, 'Ohne Limit'], [60, '60 Sek.']].map(([sec, t]) => el('button', { className: 'small' + (host.think === sec ? '' : ' plain'), onclick: e => { host.think = sec; store.set('think', sec); e.target.closest('.zeit').replaceWith(thinkRow()); } }, t)));
  function gameList() {
    const box = el('div', { className: 'auswahl' }), tabs = GROUPS.filter(g => g[0] !== 'zuletzt' || recent().length);
    const show = () => {
      const now = tabs.find(g => g[0] === store.get('gruppe')) || tabs.find(g => g[0] === 'kampf'), ids = now[4] || recent();
      box.replaceChildren(el('div', { className: 'tabs' }, tabs.map(g => { const t = el('button', { className: g === now ? '' : 'plain', onclick: () => { store.set('gruppe', g[0]); show(); } }, Looks.svg(g[2]), g[1]); t.setAttribute('aria-pressed', g === now); return t; })),
        el('div', { className: 'kind' }, now[3]), ids.some(id => Games[id].client.tisch) ? thinkRow() : '', ...ids.map(gameCard));
    };
    show(); return box;
  }

  function render() {
    if (arena) return;
    if (mode === 'home') {
      const name = el('input', { value: store.get('name') || '', placeholder: 'Dein Name', maxLength: 12, oninput: () => { store.set('name', name.value); [a, b, s, w, i].forEach(x => x.disabled = !name.value.trim()); } });
      const none = !(store.get('name') || '').trim();
      const a = btn('Raum öffnen', () => openRoom(false), '', none), b = btn('Mitspielen', search, 'blue', none), w = btn('Über Internet spielen', () => { error = ''; mode = 'online'; render(); }, 'pink', none), i = btn('Einladung annehmen', () => joinOnline(invite), '', none), s = btn('Alleine gegen Computer', () => openRoom(true), 'plain', none);
      page(el('div', { className: 'grow' }), logo(), el('div', { className: 'sub' }, 'Zusammen zocken, auch ohne Internet'), warn(), updBox, name, invite && [el('div', { className: 'note' }, 'Du bist zum Raum ' + NetzCode.showCode(invite) + ' eingeladen. Gib deinen Namen ein, dann geht es los.'), i], a, b, w, s,
        el('div', { className: 'note' }, 'Einer öffnet den Raum, die anderen tippen auf „Mitspielen“. Bluetooth und WLAN müssen an sein, eine WLAN-Verbindung braucht ihr nicht.'), el('div', { className: 'grow' }),
        updRow);
    } else if (mode === 'online') {
      const inp = el('input', { className: 'code', placeholder: 'Code', maxLength: 12, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, oninput: () => { inp.value = NetzCode.cleanCode(inp.value); go.disabled = inp.value.length < NetzCode.LEN; }, onkeydown: e => { if (e.key === 'Enter' && !go.disabled) go.click(); } }), go = btn('Mitspielen', () => joinOnline(inp.value), 'blue', true);
      page(el('h1', null, 'Über Internet spielen'), el('div', { className: 'sub' }, 'Egal wie weit ihr auseinander seid'), warn(),
        el('div', { className: 'card' }, el('h2', null, 'Freunde einladen'), el('div', { className: 'note' }, 'Du schickst ihnen einen Link, zum Beispiel über WhatsApp. Sie tippen darauf und sind dabei.'), btn('Raum öffnen', () => { mode = 'room'; openRoom(false, true); render(); })),
        el('div', { className: 'card' }, el('h2', null, 'Code bekommen?'), inp, go), el('div', { className: 'grow' }), btn('Zurück', () => reset(), 'plain'));
    } else if (mode === 'search') {
      page(el('h1', null, 'Räume in der Nähe'), el('div', { className: 'spin' }), [...found].map(([id, f]) => btn('Bei ' + f.name + ' mitspielen', () => join(id))),
        !found.size && el('div', { className: 'sub' }, 'Suche läuft. Das kann einige Sekunden dauern.'), el('div', { className: 'grow' }), btn('Zurück', () => reset(), 'plain'));
    } else if (mode === 'join' || mode === 'wait') {
      page(el('div', { className: 'grow' }), el('div', { className: 'spin' }), el('h2', { style: 'text-align:center' }, mode === 'join' ? 'Verbinde mit ' + target.name + ' …' : (online ? 'Der Gastgeber' : target.name) + ' muss dich noch reinlassen'), online && mode === 'join' && el('div', { className: 'sub' }, 'Der Gastgeber muss die App dabei offen haben.'),
        el('div', { className: 'grow' }), btn('Abbrechen', () => reset(), 'plain'));
    } else if (room) {
      const on = room.players.filter(p => p.online).length;
      page(el('h1', null, host && host.solo ? 'Alleine zocken' : 'Die Runde'), online && host && el('div', { className: 'card einladung' }, code ? [el('div', { className: 'note' }, 'Raumcode'), el('b', { className: 'code' }, NetzCode.showCode(code)), btn('Einladung schicken', () => Native.share('Spiel mit mir Handy-Party! Tippe hier drauf: ' + NetzCode.link(code)), 'small'), el('div', { className: 'note' }, 'Komm nach dem Verschicken gleich hierher zurück: Nur wenn die App offen ist, können deine Freunde rein.')] : [el('div', { className: 'spin' }), el('div', { className: 'note' }, 'Raum wird im Internet geöffnet …')]), host && reqCards(),
        el('div', { className: 'card' }, [...room.players].sort((a, b) => b.score - a.score).map(p => el('div', { className: 'row' + (p.online ? '' : ' off') }, dot(p.color), el('b', null, p.name + (p.id === room.you ? ' (du)' : '')), p.host && !(host && host.solo) && el('span', { className: 'note' }, 'Gastgeber'), p.bot && el('span', { className: 'note' }, 'Computer'), !p.online && el('span', { className: 'note' }, 'weg'), p.net && el('span', { className: 'netz n' + p.net.level }, ['Internet gut', 'Internet mittel', 'Internet langsam'][p.net.level] + ' · ' + p.net.ms + ' ms'), el('span', { className: 'pts' }, p.score)))),
        host && botCard(),
        host ? el('div', null, el('h2', { style: 'margin-bottom:9px' }, on < 2 ? (host.solo ? 'Füge einen Computergegner hinzu' : 'Warte auf Mitspieler …') : 'Was spielen wir?'), on > 1 && cupCard(), gameList())
          : el('div', { className: 'sub' }, 'Der Gastgeber sucht das nächste Spiel aus.'),
        klangRow(), Klang.failed && el('div', { className: 'note' }, 'Dieses Handy hat keine Sprachausgabe. Installiere „Sprachdienste von Google“, dann spricht der Roboter.'),
        el('div', { className: 'grow' }), btn('Raum verlassen', askLeave, 'plain'));
    }
    zeigErgebnis();
    if (lost) showLost();
  }
  render(); firstCheck(); invited(Native.invite());
})();
