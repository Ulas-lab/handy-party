/* Ansicht der Brett-, Karten- und Würfelspiele: Kopfzeile, Spielfeld aus Knöpfen, Statuszeile, Einblendungen. */
(function (root) {
  'use strict';
  /* h('div.klasse', {props}, ...Kinder): kleiner Baukasten; Texte landen immer als Text. */
  function h(sel, props, ...kids) {
    const [tag, ...cls] = sel.split('.'), e = document.createElement(tag); e.className = cls.join(' ');
    for (const k in props || {}) if (k === 'style') e.style.cssText = props[k]; else if (k === 'label') e.setAttribute('aria-label', props[k]); else e[k] = props[k];
    e.append(...kids.flat(9).filter(x => x != null && x !== false)); return e;
  }
  class Tisch {
    constructor(el, def, o) {
      this.cl = def.client; this.o = o; this.room = o.room; this.ui = {}; this.m = null;
      this.el = h('div', { id: 'tisch' }, h('div', { id: 'bar' }, this.chips = h('div.chips'), h('button.plain', { label: 'Beenden', onclick: o.onQuit }, Looks.svg('zu'))), this.feld = h('div', { id: 'feld' }), this.say = h('div', { id: 'dran' }));
      this.el.classList.toggle('quer', !!this.cl.quer); Native.landscape(!!this.cl.quer);
      el.replaceChildren(this.el);
      this.timer = setInterval(() => this.status(), 500);
    }
    destroy() { this.dead = true; clearInterval(this.timer); Native.landscape(false); }
    get you() { return this.room.you; }
    get mine() { return !!this.m && this.m.phase === 'play' && this.m.wait.includes(this.you); }
    player(id) { return this.room.players.find(p => p.id === id); }
    name(id) { const p = this.player(id); return p ? p.name : '?'; }
    color(id) { const p = this.player(id); return p ? COLORS[p.color % 8] : '#888'; }
    act(a) { this.o.act(a); }
    setRoom(r) { this.room = r; if (this.m) this.paint(); }
    onSnap() {}
    onMap(m) {
      const old = this.m, was = this.mine; this.m = m; this.at = performance.now();
      if (!old || old.round !== m.round) this.ui = {};
      Klang.Ansage.map(old, m, id => this.name(id));
      if (this.mine && !was) { playSound('dran'); Native.vibrate(40); }
      this.paint(old);
    }
    /* ['ton', Geräusch] oder ['ruf', Text, id?]: {} im Text wird zum Namen. */
    onEvent(e) { if (e[0] === 'ton') playSound(e[1]); else if (e[0] === 'ruf') Klang.say(e[1].replace('{}', this.name(e[2]))); }
    paint(old) {
      const m = this.m;
      this.chips.replaceChildren(...m.ids.map(id => h('div.chip' + (m.alive.includes(id) ? '' : '.dead') + (id === this.you ? '.me' : '') + (m.wait.includes(id) ? '.zug' : ''), { style: `background:${this.color(id)};--g:${this.color(id)}` }, this.name(id).slice(0, m.ids.length > 4 ? 3 : 6) + (this.cl.chip ? ' ' + this.cl.chip(m, id) : ' ' + m.sums[id]))));
      this.feld.replaceChildren(...[this.cl.render(this, h, old)].flat(9).filter(Boolean));
      if (m.phase !== 'play') {
        const w = m.won, text = m.phase === 'count' ? (m.rounds > 1 ? `Runde ${m.round} von ${m.rounds}` : 'Los geht’s!') : !w.length ? 'Unentschieden!' : w.includes(this.you) ? 'Gewonnen!' : w.map(id => this.name(id)).join(' und ') + (w.length > 1 ? ' gewinnen' : ' gewinnt');
        this.feld.append(h('div.banner' + (m.phase === 'end' ? '.spaet' : ''), { style: `--g:${w && w.length ? this.color(w[0]) : '#28e7ff'}` }, h('b', null, text), m.phase === 'count' && h('span', null, this.cl.hint)));
      }
      this.status();
    }
    status() {
      const m = this.m; if (!m) return;
      const left = m.left == null ? 99 : Math.ceil(m.left - (performance.now() - this.at) / 1000), who = m.wait.map(id => this.name(id));
      this.say.textContent = m.phase !== 'play' ? '' : this.mine ? ((this.cl.ask && this.cl.ask(this)) || 'Du bist dran!') + (left <= 15 ? ` Noch ${Math.max(0, left)} s` : '') : !m.alive.includes(this.you) ? 'Du bist raus' : who.length === 1 ? who[0] + ' ist dran' : who.length ? 'Warte auf ' + who.slice(0, 3).join(', ') + (who.length > 3 ? ' …' : '') : '';
      this.say.classList.toggle('ich', this.mine);
    }
    /* Lässt e von der Stelle der Kachel from hereingleiten. */
    slide(e, from, ms) { requestAnimationFrame(() => { if (!e.isConnected || !from.isConnected) return; const a = e.getBoundingClientRect(), b = from.getBoundingClientRect(); e.animate([{ transform: `translate(${b.left - a.left}px,${b.top - a.top}px)` }, { transform: 'none' }], { duration: ms || 260, easing: 'ease-out' }); }); }
  }
  root.Tisch = Tisch;
})(window);
