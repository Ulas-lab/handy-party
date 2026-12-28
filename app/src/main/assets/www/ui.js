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

  // ---------- Verbindung ----------
  const toHost = m => host ? host.receive(Room.ME, m) : hostEp && Native.send(hostEp, JSON.stringify(m), false);
  function reset(msg) {
    clearTimeout(retry); clearInterval(tickTimer);
    Native.stop();
    if (arena) arena.destroy();
    host = room = arena = result = hostEp = target = null; arenaNo = -1; requests = []; found.clear(); lost = false; tries = 0;
    mode = 'home'; error = msg || ''; render();
  }
  function openRoom(solo) {
    error = '';
    host = new Room.Host({
      name: myName(), games: Games,
      send: (ep, m, skip) => ep === Room.ME ? setTimeout(() => host && receive(m), 0) : Native.send(ep, JSON.stringify(m), skip),
      onRequests: r => { if (r.length > requests.length) playSound('pick'); requests = r; if (!arena) render(); else ask(); },
      drop: ep => Native.disconnect(ep)
    });
    mode = 'room';
    host.level = +(store.get('level') || 1);
    // Allein braucht es weder Funk noch Berechtigungen.
    if (solo) { host.addBot(); host.addBot(); } else Native.host(myName() + '|' + rnd().slice(0, 8));
    host.solo = solo;
    tickTimer = setInterval(() => host.tick(), 12);
  }
  function search() { error = ''; found.clear(); mode = 'search'; render(); Native.discover(); }
  function join(id) { target = found.get(id); tries = 0; mode = 'join'; render(); dial(id); }
  function dial(id) { hostEp = id; Native.connect(id, myName()); }
  function redial() { hostEp = null; clearTimeout(retry); retry = setTimeout(() => { found.clear(); Native.discover(); }, 1200); }
  function leave() { if (host) host.close(); else toHost({ t: 'bye' }); setTimeout(() => reset(), 150); }
  function askLeave() {
    if (document.querySelector('.over.quit')) return;
    const o = over(el('h2', null, host ? (host.solo ? 'Spiel beenden?' : 'Raum für alle schließen?') : 'Raum verlassen?'),
      host && room && room.game && btn('Nur dieses Spiel beenden', () => { o.remove(); host.finish(false); }, 'blue'),
      btn(host ? (host.solo ? 'Zum Startbildschirm' : 'Raum schließen') : 'Verlassen', leave), btn('Weiterspielen', () => o.remove(), 'plain'));
    o.classList.add('quit');
  }

  window.onNative = json => {
    const e = JSON.parse(json);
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
    else if (e.type === 'connected') toHost({ t: 'hello', v: Room.VERSION, name: myName(), token: store.get('token') });
    else if (e.type === 'connectFailed') { if (lost || ++tries < 4) redial(); else reset('Verbindung hat nicht geklappt. Versuch es noch einmal.'); }
    else if (e.type === 'disconnected') { lost = true; redial(); showLost(); }
    else if (e.type === 'message') { const m = parse(e.data); if (m) receive(m); }
  };
  const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };
  function showLost() { if (!document.querySelector('.over.lost')) over(el('div', { className: 'spin' }), el('h2', null, 'Verbindung weg, ich suche den Gastgeber …'), btn('Abbrechen', () => reset(), 'plain')).classList.add('lost'); }

  // ---------- Nachrichten vom Gastgeber (auch vom eigenen Handy) ----------
  function receive(m) {
    if (m.t === 'wait') { mode = 'wait'; lost = false; render(); }
    else if (m.t === 'no') reset(m.why);
    else if (m.t === 'closed') reset('Der Gastgeber hat den Raum geschlossen.');
    else if (m.t === 'room') {
      room = m; mode = 'room';
      if (lost) { lost = false; document.querySelectorAll('.over.lost').forEach(o => o.remove()); }
      if (m.game) {
        if (arenaNo !== m.no || !arena) {
          if (arena) arena.destroy();
          result = null; arenaNo = m.no; Looks.Backdrop.stop();
          arena = new Arena(app, Games[m.game], { room, act: a => toHost({ t: 'act', no: arenaNo, a }), onQuit: askLeave });
        } else arena.setRoom(m);
      } else { if (arena) { arena.destroy(); arena = null; } render(); }
    }
    else if (m.t === 'result') { if (m.rows.length) result = m; render(); }
    else if (!arena || m.no !== arenaNo) return;
    else if (m.t === 'map') arena.onMap(m.m);
    else if (m.t === 's') arena.onSnap(m.s);
    else if (m.t === 'ev') arena.onEvent(m.e);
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

  function render() {
    if (arena) return;
    if (mode === 'home') {
      const name = el('input', { value: store.get('name') || '', placeholder: 'Dein Name', maxLength: 12, oninput: () => { store.set('name', name.value); a.disabled = b.disabled = s.disabled = !name.value.trim(); } });
      const none = !(store.get('name') || '').trim();
      const a = btn('Raum öffnen', () => openRoom(false), '', none), b = btn('Mitspielen', search, 'blue', none), s = btn('Alleine gegen Computer', () => openRoom(true), 'plain', none);
      page(el('div', { className: 'grow' }), logo(), el('div', { className: 'sub' }, 'Zusammen zocken, auch ohne Internet'), warn(), name, a, b, s,
        el('div', { className: 'note' }, 'Einer öffnet den Raum, die anderen tippen auf „Mitspielen“. Bluetooth und WLAN müssen an sein, eine WLAN-Verbindung braucht ihr nicht.'), el('div', { className: 'grow' }),
        el('div', { className: 'row' }, el('span', { className: 'note', style: 'flex:1' }, 'Version ' + Native.version()), btn('Update holen', () => Native.update(), 'plain small')));
    } else if (mode === 'search') {
      page(el('h1', null, 'Räume in der Nähe'), el('div', { className: 'spin' }), [...found].map(([id, f]) => btn('Bei ' + f.name + ' mitspielen', () => join(id))),
        !found.size && el('div', { className: 'sub' }, 'Suche läuft. Das kann einige Sekunden dauern.'), el('div', { className: 'grow' }), btn('Zurück', () => reset(), 'plain'));
    } else if (mode === 'join' || mode === 'wait') {
      page(el('div', { className: 'grow' }), el('div', { className: 'spin' }), el('h2', { style: 'text-align:center' }, mode === 'join' ? 'Verbinde mit ' + target.name + ' …' : target.name + ' muss dich noch reinlassen'),
        el('div', { className: 'grow' }), btn('Abbrechen', () => reset(), 'plain'));
    } else if (room) {
      const on = room.players.filter(p => p.online).length;
      page(el('h1', null, host && host.solo ? 'Alleine zocken' : 'Die Runde'), host && reqCards(),
        el('div', { className: 'card' }, [...room.players].sort((a, b) => b.score - a.score).map(p => el('div', { className: 'row' + (p.online ? '' : ' off') }, dot(p.color), el('b', null, p.name + (p.id === room.you ? ' (du)' : '')), p.host && !(host && host.solo) && el('span', { className: 'note' }, 'Gastgeber'), p.bot && el('span', { className: 'note' }, 'Computer'), !p.online && el('span', { className: 'note' }, 'weg'), el('span', { className: 'pts' }, p.score)))),
        host && botCard(),
        host ? el('div', null, el('h2', { style: 'margin-bottom:9px' }, on < 2 ? (host.solo ? 'Füge einen Computergegner hinzu' : 'Warte auf Mitspieler …') : 'Was spielen wir?'),
          [[true, 'Handy quer'], [false, 'Handy hoch']].map(([quer, title]) => [el('div', { className: 'kind' }, title),
            Object.entries(Games).filter(([, g]) => !!g.client.quer === quer).map(([id, g]) => el('button', { className: 'game', disabled: !host.fits(g), onclick: () => host.start(id) }, Looks.thumb(id), el('div', null, el('span', null, g.name), el('small', null, g.info), el('small', { className: 'seats' }, '2 bis ' + (g.max || Room.MAX_PLAYERS) + ' Spieler'))))]))
          : el('div', { className: 'sub' }, 'Der Gastgeber sucht das nächste Spiel aus.'),
        el('div', { className: 'grow' }), btn('Raum verlassen', askLeave, 'plain'));
      if (result) {
        const r = result;
        over(Looks.svg('pokal', 'ico cup'), el('h1', null, r.rows[0].pts > (r.rows[1] ? r.rows[1].pts : -1) ? r.rows[0].name + ' gewinnt!' : 'Gleichstand!'), el('div', { className: 'sub' }, Games[r.game].name),
          el('div', { className: 'card' }, r.rows.map((p, i) => el('div', { className: 'row' }, el('span', { className: 'pts' }, i + 1 + '.'), dot(p.color), el('b', null, p.name), el('span', { className: 'pts' }, '+' + p.pts)))),
          btn('Weiter', () => { result = null; render(); }));
      }
    }
    if (lost) showLost();
  }
  render();
})();
