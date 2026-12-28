/* Robo-Raten (Galgenmännchen): Einer gibt ein Wort vor, die anderen raten reihum Buchstaben. Jeder Fehler kostet den Roboter ein Teil. */
(function (root) {
  'use strict';
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ', OFTEN = 'ENISRATHLUOGKBMCFPDZWÜÄÖVJXYQ', LIVES = 10;
  const WORDS = ('APFEL AMPEL AFFE AUTO ANANAS ABENTEUER ASTRONAUT AMEISE ANKER BAGGER BANANE BAUM BESEN BIENE BLUME BRILLE BROT BUTTER BADEWANNE BAHNHOF BUCHSTABE BLITZ BRÜCKE COMPUTER CLOWN COMIC DACHS DELFIN DINOSAURIER DRACHE DUSCHE DSCHUNGEL DONNER EIDECHSE EIS EISENBAHN ELEFANT ENTE ERDBEERE ESEL EULE FAHRRAD FEDER FENSTER FERNSEHER FEUERWEHR FISCH FLASCHE FLUGZEUG FROSCH FUCHS FUSSBALL FAMILIE FERIEN GABEL GARTEN GEBURTSTAG GEHEIMNIS GESPENST GIRAFFE GITARRE GLOCKE GURKE GEWITTER HAMSTER HANDSCHUH HASE HAUS HEXE HIMMEL HONIG HOSE HUND HUBSCHRAUBER HÖHLE IGEL INDIANER INSEL INSEKT JACKE JAGUAR JOGHURT JUBEL KAFFEE KAKTUS KAMEL KANINCHEN KAROTTE KARTOFFEL KATZE KÄSE KINO KIRSCHE KLAVIER KOFFER KOMPASS KÖNIG KRAKE KROKODIL KUCHEN KÜHLSCHRANK LAMPE LATERNE LEHRER LEITER LÖFFEL LÖWE LUFTBALLON LABYRINTH MARIENKÄFER MARMELADE MAUS MEER MESSER MILCH MOND MOTORRAD MÜCKE MUSIK MUSCHEL NACHT NASE NASHORN NEBEL NUDEL NILPFERD OFEN OHR ORANGE OSTERHASE OKTOPUS PALME PAPAGEI PFANNKUCHEN PFERD PILZ PINGUIN PIRAT PIZZA PLANET POLIZEI PUPPE PYRAMIDE QUALLE QUARK QUATSCH RAKETE RAUPE REGENBOGEN REGENSCHIRM ROBOTER RUCKSACK RITTER RUTSCHE SCHAUKEL SCHILDKRÖTE SCHLANGE SCHLOSS SCHLÜSSEL SCHMETTERLING SCHNECKE SCHNEEMANN SCHOKOLADE SCHULE SCHWIMMBAD SEEPFERDCHEN SOMMER SONNE SPAGHETTI SPIEGEL SPINNE STERN STRAND STUHL SCHATZ TASCHE TELEFON TEPPICH TIGER TISCH TOMATE TRAKTOR TROMMEL TREPPE TURNSCHUH UHR UNTERHOSE URLAUB U-BOOT VAMPIR VOGEL VULKAN VERKLEIDUNG WALD WASSERFALL WINTER WOLKE WÜRFEL WURST WÜSTE XYLOPHON YOGA ZAHNBÜRSTE ZAUBERER ZEBRA ZELT ZIRKUS ZITRONE ZUG ZWERG').split(' ').filter(w => !w.includes('-'));
  /* Eingabe säubern: Großbuchstaben, ß wird SS; null, wenn es kein einzelnes Wort aus 3 bis 14 Buchstaben ist. */
  const clean = w => { if (typeof w !== 'string' || w.length > 40) return null; const s = w.trim().toUpperCase().replace(/ẞ/g, 'SS'); return s.length > 2 && s.length < 15 && [...s].every(x => ABC.includes(x)) ? s : null; };

  const create = c => Brett(c, m => {
    const n = m.ids.length; let word, host, who, tried, wrong, gain, last, used = new Set();
    const guessers = () => m.ids.filter(id => id !== host), ask = () => { const g = guessers(); m.wait = [g[who % g.length]]; }, mask = () => [...word].map(x => tried.includes(x) ? x : '');
    const pick = () => { const l = WORDS.filter(w => !used.has(w)); return l[m.int(0, l.length - 1)]; };
    return {
      rounds: n === 2 ? 4 : n, limit: 45,
      setup() { host = m.ids[(m.round - 1) % n]; word = ''; who = m.round - 1; tried = ''; wrong = 0; gain = {}; last = null; m.wait = [host]; },
      act(id, a) {
        if (id !== m.wait[0]) return false;
        if (!word) { const w = a.z === 1 ? pick() : clean(a.w); if (!w) return false; word = w; used.add(w); c.emit(['ton', 'go']); ask(); return true; }
        const x = a.l; if (typeof x !== 'string' || x.length !== 1 || !ABC.includes(x) || tried.includes(x)) return false;
        tried += x; last = { id, x, ok: word.includes(x) };
        if (last.ok) {
          gain[id] = (gain[id] || 0) + 10; c.emit(['ton', 'pick']);
          if (mask().every(Boolean)) { gain[id] += 20; m.end([id], gain); }
        } else { wrong++; who++; c.emit(['ton', wrong >= LIVES ? 'boom' : 'hit']); if (wrong >= LIVES) m.end([host], { ...gain, [host]: 40 }); else ask(); }
        return true;
      },
      auto(id, level) {
        if (!word) return { z: 1 };
        const free = [...OFTEN].filter(x => !tried.includes(x)), see = mask();
        if (c.rng() < [0, 0.55, 1][level]) { // passende Wörter durchgehen und den häufigsten Buchstaben nehmen
          const fit = WORDS.filter(w => w.length === see.length && [...w].every((x, i) => see[i] ? see[i] === x : !tried.includes(x)));
          if (fit.length) { const sum = x => fit.filter(w => w.includes(x)).length; return { l: free.map(x => [sum(x), x]).sort((p, q) => q[0] - p[0])[0][1] }; }
        }
        return { l: free[Math.min(free.length - 1, Math.floor(c.rng() * [9, 3, 1][level]))] };
      },
      view: id => ({ host, len: word.length, mask: word ? mask() : [], word: word && (id === host || m.phase === 'end') ? word : null, tried, bad: [...tried].filter(x => !word.includes(x)).join(''), wrong, last }),
      get word() { return word; }
    };
  });

  /* Der Roboter aus zehn Teilen, das erste geht zuerst verloren. */
  const PARTS = ['M96 6h8v16h-8zM93 0h14v9H93z', 'M52 34h10v18H52z', 'M138 34h10v18h-10z', 'M20 82h16v44H20zM16 128h24v12H16z', 'M164 82h16v44h-16zM160 128h24v12h-24z', 'M64 146h20v34H64zM56 182h32v12H56z', 'M116 146h20v34h-20zM112 182h32v12h-32z', 'M84 88h32v26H84z', 'M42 72h116v70H42zM76 80v42h48V80z', 'M66 22h68v46H66zM78 34v14h14V34zM108 34v14h14V34zM82 55v5h36v-5z'];
  const robo = (wrong, hot) => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 -4 200 202" class="robo" aria-hidden="true">${PARTS.map((d, i) => `<path fill-rule="evenodd" d="${d}" class="${i < wrong ? i === wrong - 1 && hot ? 'ab' : 'fort' : ''}"/>`).join('')}</svg>`; return t.content.firstChild; };
  const client = {
    tisch: true, hint: 'Einer gibt das Wort vor, die anderen raten!',
    ask: T => T.m.len ? 'Welcher Buchstabe?' : 'Denk dir ein Wort aus!',
    render(T, h, old) {
      const m = T.m, u = T.ui, mine = T.mine;
      if (!m.len) {
        if (m.host !== T.you) return [robo(0), h('div.hinweis', null, T.name(m.host) + ' denkt sich ein Wort aus …')];
        const send = () => { if (clean(u.input.value)) T.act({ w: u.input.value }); else { u.err.textContent = 'Bitte ein einzelnes Wort aus 3 bis 14 Buchstaben.'; } };
        if (!u.input) { u.input = h('input', { placeholder: 'Dein Wort', maxLength: 14, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, onkeydown: e => { if (e.key === 'Enter') send(); } }); u.err = h('div.hinweis', null, 'Halte dein Handy so, dass keiner mitliest.'); }
        return [robo(0), h('div.wortwahl', null, u.input, u.err, h('div.knoepfe', null, h('button.plain', { disabled: !mine, onclick: () => T.act({ z: 1 }) }, 'Zufallswort'), h('button', { disabled: !mine, onclick: send }, 'Los!')))];
      }
      const hot = old && old.wrong < m.wrong, end = m.phase === 'end';
      return [robo(m.wrong, hot), h('div.hinweis', null, m.last ? `${T.name(m.last.id)}: ${m.last.x} ${m.last.ok ? 'ist drin' : 'ist nicht drin'}` : `Wort von ${T.name(m.host)}`, `, noch ${LIVES - m.wrong} Fehler frei`),
        h('div.wort', { style: '--n:' + m.len }, m.mask.map((x, i) => h('b' + (x ? m.last && m.last.x === x && old && old.tried !== m.tried ? '.neu' : '' : m.word ? '.geheim' : ''), null, x || (m.word ? m.word[i] : '')))),
        h('div.abc', null, [...ABC].map(x => h('button' + (m.tried.includes(x) ? m.bad.includes(x) ? '.falsch' : '.richtig' : ''), { disabled: !mine || end || m.tried.includes(x), onclick: () => T.act({ l: x }) }, x)))];
    },
    thumb(g) {
      g.save(); g.translate(48, 8); g.scale(0.54, 0.54); Looks.halo(g, 100, 100, 130, '#28e7ff', 0.5); PARTS.forEach((d, i) => { g.fillStyle = i === 1 || i === 4 ? '#3a3266' : '#28e7ff'; g.fill(new Path2D(d), 'evenodd'); }); g.restore();
      g.font = 'italic 900 34px system-ui,sans-serif'; g.textAlign = 'center'; [...'R_B_'].forEach((x, i) => { const a = 180 + i * 36; g.fillStyle = '#ffb01f'; g.fillRect(a - 14, 80, 28, 5); if (x !== '_') { g.fillStyle = '#fff'; g.fillText(x, a, 72); } });
    }
  };
  (root.Games = root.Games || {}).galgen = { name: 'Robo-Raten', info: 'Galgenmännchen mit Roboter', create, client, clean, WORDS, ABC };
})(globalThis);
