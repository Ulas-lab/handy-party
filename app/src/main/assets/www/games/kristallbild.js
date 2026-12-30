/* Kristall-Bande: Heldenwahl, Anzeigen und die flache Ansicht für Handys ohne 3D. */
(function (root) {
  'use strict';
  root.KristallBild = (K, art) => {
    const solo = art === 'solo', balls = art === 'ball';
    const { HELD, KARTEN, GOAL, TOR, TORE, STARK, NX, NY, GUT, BOES, LILA, GOLD } = K, H = 12, KLEIN = 0.75, NPC = { 101: 'Rudi', 102: 'Rosi', 103: 'Rolf' }, { clamp } = Kit;
    let wahl = null, act = null;
    const voll = () => !!root.Kristall3D && !Kristall3D.kaputt, uhr = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };

    // ---------- Heldenwahl ----------
    function waehler(stage) {
      const box = el('div', 'heldenwahl'), karten = el('div', 'helden'), kopf = el('b', 'kopf'), team = el('div', 'team');
      const held = HELD.map((h, i) => { const b = el('button', 'held'), bild = el('i'); bild.style.backgroundPosition = i * 100 / 3 + '% 0'; b.style.setProperty('--h', h.col); b.append(bild, el('b', '', h.name), el('span', '', h.tip), el('small', '', '★ ' + h.gross)); b.onclick = () => { act({ h: i }); playSound('beep'); }; karten.append(b); return b; });
      const paar = [['Zusammen', 1], ['Gegeneinander', 2]].map(([t, z]) => { const b = el('button', 'small', t); b.onclick = () => act({ z }); return b; }); box.append(kopf, karten, team); box.hidden = true; stage.append(box); return { box, held, kopf, team, paar };
    }
    function wahlZeigen(S) {
      if (!wahl) return; const m = S.map, rest = m.clock - (performance.now() - S.seit) / 1000, da = m.phase === 'count' && rest > 3.2 && m.ids.includes(S.you) && innerWidth > innerHeight; wahl.box.hidden = !da; const play = wahl.box.closest('#play'); if (play) play.classList.toggle('waehlt', da); if (!da) return;
      const key = [m.hero[S.you], m.mode, m.ready, S.map.round, Object.values(m.teams)].join('|'); wahl.kopf.textContent = (m.ready.includes(S.you) ? 'Warte auf die anderen … ' : 'Wähle deinen Helden! ') + Math.ceil(rest - 3); if (key === S.wahl) return; S.wahl = key;
      wahl.held.forEach((b, i) => { b.classList.toggle('an', i === m.hero[S.you]); }); const mate = Object.keys(m.teams).map(Number).find(id => id !== S.you && m.teams[id] === m.teams[S.you]), name = id => NPC[id] || S.name(id), foe = Object.keys(m.teams).map(Number).filter(id => m.teams[id] !== m.teams[S.you]);
      wahl.team.replaceChildren(el('span', '', solo ? 'Jeder gegen jeden: ' + foe.map(name).join(', ') + ' und du' : `Du und ${name(mate)} (${HELD[m.hero[mate]].name}) gegen ${foe.map(name).join(' und ')}`), ...(m.mode ? wahl.paar : [])); wahl.paar.forEach((b, i) => b.classList.toggle('plain', m.mode !== i + 1));
    }

    // ---------- Anzeigen ----------
    function kristall(g, x, y, z, an) { g.save(); g.translate(x, y); g.scale(z, z); g.globalAlpha *= an ? 1 : 0.22; for (const [c, l] of [['#0a0618', [[0, -1.25], [0.92, -0.33], [0, 1.25], [-0.92, -0.33]]], ['#a04dff', [[0, -1], [0.75, -0.25], [0, 1], [-0.75, -0.25]]], ['#e0c0ff', [[0, -1], [-0.75, -0.25], [-0.08, -0.08]]]]) { g.fillStyle = c; g.beginPath(); l.forEach(p => g.lineTo(...p)); g.fill(); } g.restore(); }
    function stern(g, x, y, z) { g.fillStyle = '#0a0618'; for (const [q, c] of [[1.25, '#0a0618'], [1, GOLD]]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = z * q * (i % 2 ? 0.45 : 1); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); } }
    const kugel = (g, x, y, r) => { g.fillStyle = '#0a0618'; g.beginPath(); g.arc(x, y, r * 1.12, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); Looks.icon(g, 'ball', x, y, r * 2, '#ff7a1f'); };
    const kasten = (g, x, y, w, h, c, r = 0.1) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, Math.max(0, w), h, r); g.fill(); };
    function schild(g, S, p, x, y, gut) {
      const ich = p[0] === S.you, w = ich ? 1.9 : 1.6, h = HELD[p[4]], c = gut ? GUT : BOES; S.text(NPC[p[0]] || (ich ? 'DU' : S.name(p[0])), x, y - 0.3, 0.36, '#fff');
      kasten(g, x - w / 2 - 0.05, y - 0.05, w + 0.1, 0.3, '#0a0618'); kasten(g, x - w / 2, y, w * p[5] / (h.hp + STARK * (p[11] || 0)), 0.2, c, 0.06); if (ich) for (let i = 0; i < 3; i++) { const q = w / 3; kasten(g, x - w / 2 + i * q, y + 0.29, q - 0.06, 0.13, '#0a0618c0', 0.04); kasten(g, x - w / 2 + i * q, y + 0.29, (q - 0.06) * clamp(p[7] / 10 - i, 0, 1), 0.13, p[7] / 10 - i >= 1 ? GOLD : '#a06a10', 0.04); }
      if (p[6]) { kristall(g, x + w / 2 + 0.3, y + 0.1, 0.24, true); S.text(String(p[6]), x + w / 2 + 0.72, y + 0.12, 0.48, '#fff'); } if (p[11]) { stern(g, x - w / 2 - 0.32, y + 0.1, 0.24); S.text(String(p[11]), x - w / 2 - 0.7, y + 0.12, 0.42, GOLD); }
      if (p[9] & 1 && ich) { const auf = p[9] & 18; S.text(p[9] & 2 ? 'Entdeckt!' : auf ? 'Beweg dich, die Glühwürmchen verraten dich!' : 'Versteckt', x, y - 0.75, 0.32, auf ? '#ff8a96' : '#8affc0'); }
    }
    function anzeige(g, S, me, team) {
      const s = S.snap, m = S.map, W = client.W, x = W / 2, wir = s.c[team], die = s.c[1 - team];
      if (solo) { const da = s.p.filter(p => !(p[9] & 128)).length; kasten(g, x - 4.4, 0.2, 8.8, 1, '#0a0618c8', 0.25); if (me) S.text('♥'.repeat(me[12]) || 'Raus', x - 2.8, 0.74, 0.62, '#ff5a7a'); S.text(uhr(s.u), x, 0.74, 0.5, '#fff'); S.text(`Noch ${da} Helden`, x + 2.6, 0.74, 0.46, GOLD); }
      else if (balls) { kasten(g, x - 3.2, 0.2, 6.4, 1, '#0a0618c8', 0.25); for (let i = 0; i < TORE; i++) { g.globalAlpha = i < wir ? 1 : 0.2; kugel(g, x - 2.7 + i * 0.6, 0.7, 0.23); g.globalAlpha = i < die ? 1 : 0.2; kugel(g, x + 2.7 - i * 0.6, 0.7, 0.23); } g.globalAlpha = 1; }
      else kasten(g, x - 4.6, 0.2, 9.2, 1, '#0a0618c8', 0.25); if (!solo && !balls) for (let i = 0; i < GOAL; i++) { kristall(g, x - 4.2 + i * 0.34, 0.7, 0.22, i < wir); kristall(g, x + 4.2 - i * 0.34, 0.7, 0.22, i < die); }
      if (!solo) { const q = balls ? 3.8 : 5.2; S.text(String(wir), x - q, 0.75, 0.95, GUT); S.text(String(die), x + q, 0.75, 0.95, BOES); } if (!solo) S.text(uhr(s.u), x, 0.74, 0.5, s.u <= 10 ? GOLD : '#fff'); if (m.phase !== 'play') return;
      const say = (t, c, bg) => { const w = t.length * 0.36 + 0.9; kasten(g, x - w / 2, 1.4, w, 0.85, bg || '#0a0618c8', 0.18); S.text(t, x, 1.84, 0.5, c); }, [h, rest] = s.h, n = Math.ceil(rest), an = S.wandel ? S.t - S.wandel.t : 9e9, K0 = KARTEN[m.track], regenTxt = m.track === 0 && (solo || balls) ? 'Sternenregen!' : K0.event, freund = me && !solo && s.p.find(p => p[0] !== me[0] && m.teams[p[0]] === team);
      if (S.tor && S.t - S.tor.t < 2200 && s.q === 1) say(S.tor.team === team ? 'TOR für euch!' : 'Tor für die anderen!', '#fff', S.tor.team === team ? '#0f7a40e0' : '#b01f34e0');
      else if (S.duo && S.t - S.duo < 1500) say('TEAM-SUPER!', '#1a0f00', '#ffb01ff0');
      else if (freund && freund[9] & 32 && me[8] >= 100 && !(me[9] & 64)) say('Jetzt auch Super drücken: Team-Super!', '#1a0f00', '#ffb01ff0');
      else if (s.a > 0 && h < 0) say(`Gleich: ${regenTxt} ${s.a}`, '#e0c0ff'); else if (an < 2500) say(S.wandel.nr === 3 ? 'Verlängerung: Das nächste Tor gewinnt!' : regenTxt, '#e0c0ff');
      else       if (h >= 0) { say(h === team ? `Noch ${n}: Haltet die Kristalle fest!` : `Noch ${n}: Holt euch die Kristalle!`, '#fff', h === team ? '#0f7a40e0' : '#b01f34e0'); if (n <= 5 && S.tick !== n) { S.tick = n; playSound('beep'); } }
      else if (me && me[9] & 128) say('Du bist raus. Schau zu, wer gewinnt!', '#fff'); else if (me && me[9] & 64) say(`Gleich geht’s weiter: ${Math.ceil(me[10])}`, '#fff'); else if (solo && me && Math.hypot(me[1] - NX / 2, me[2] - NY / 2) > s.r - 0.3) say('Raus aus dem Nebel!', '#fff', '#7a1fb0e0'); else if (balls && me && s.w === me[0]) say('Schieß aufs Tor!', '#1a0f00', '#ffb01ff0'); else if (me && me[8] >= 100) say('Super ist bereit!', '#1a0f00', '#ffb01ff0'); else if (s.u > 105 + (solo ? 0 : 6)) say(solo ? 'Zerstöre Kisten: Sterne machen dich stärker!' : balls ? 'Bringt den Ball ins rote Tor!' : `Sammelt ${GOAL} Kristalle!`, '#e0c0ff');
      if (me && me[9] & 64) { g.fillStyle = 'rgba(40,6,20,.35)'; g.fillRect(-2, -2, W + 4, H + 4); }
    }

    /* Pfeil am Rand: wo die Mine liegt oder wer die Kristalle der Gegner trägt. */
    function weiser(g, S, me, team, hin) {
      const s = S.snap, foe = s.h[0] === 1 - team && s.p.filter(p => S.map.teams[p[0]] !== team && p[6] && p[9] & 2 && !(p[9] & 64)).sort((a, b) => b[6] - a[6])[0], z = balls ? [s.bx, s.by] : foe ? [foe[1], foe[2]] : [NX / 2, NY / 2]; if (!me || solo && Math.hypot(me[1] - NX / 2, me[2] - NY / 2) < s.r - 0.3) return;
      const W = client.W, q = hin(z[0], z[1], 0.5); if (q && q[0] > 0.3 && q[0] < W - 0.3 && q[1] > 1.4 && q[1] < H - 0.3) return;
      const a = Math.atan2(z[1] - me[2], z[0] - me[1]), k = Math.min((W / 2 - 1.3) / Math.max(0.01, Math.abs(Math.cos(a))), 3.4 / Math.max(0.01, Math.abs(Math.sin(a)))), x = W / 2 + Math.cos(a) * k, y = H / 2 + 0.5 + Math.sin(a) * k;
      g.fillStyle = foe ? BOES : LILA; g.beginPath(); g.arc(x, y, 0.55, 0, 7); g.fill(); g.beginPath(); for (const [d, l] of [[0, 1.05], [0.75, 0.52], [-0.75, 0.52]]) g.lineTo(x + Math.cos(a + d) * l, y + Math.sin(a + d) * l); g.fill(); g.fillStyle = '#0a0618'; g.beginPath(); g.arc(x, y, 0.45, 0, 7); g.fill(); if (balls) kugel(g, x, y, 0.36); else if (!solo) kristall(g, x, y, 0.27, true); else Looks.icon(g, 'herz', x, y, 0.5, GUT);
    }

    // ---------- Flache Ansicht ----------
    function flach(g, S, me, team, gut, sieht) {
      const s = S.snap, m = S.map, W = client.W, st = [['#2b2358', '#251e4e', '#7a63f0', '#1fae9a'], ['#5f9a34', '#558c2c', '#c49660', '#1f7a3a'], ['#5f4240', '#563a38', '#c8683e', '#8a9a30']][m.track], V = S.cam = S.cam || { x: S.blick[0], y: S.blick[1] };
      const rx = Math.max(0, NX / 2 - W / 2 / KLEIN + 0.5), ry = Math.max(0, NY / 2 - H / 2 / KLEIN + 1); V.x += (clamp(S.blick[0], NX / 2 - rx, NX / 2 + rx) - V.x) * 0.1; V.y += (clamp(S.blick[1], NY / 2 - ry, NY / 2 + ry) - V.y) * 0.1; S.view = { k: KLEIN, x: W / 2 - V.x * KLEIN, y: H / 2 - V.y * KLEIN }; g.save(); g.translate(S.view.x, S.view.y); g.scale(KLEIN, KLEIN);
      const buesche = []; m.rows.forEach((r, j) => [...r].forEach((q, i) => { g.fillStyle = q === 'w' ? '#2a7fc0' : (i + j) % 2 ? st[0] : st[1]; g.fillRect(i, j, 1.02, 1.02); if (q === '#' || q === 't') { kasten(g, i, j + 0.12, 1, 0.88, '#00000060'); kasten(g, i + 0.02, j - 0.08, 0.96, 0.96, q === 't' ? GOLD : st[2], 0.12); } if (q === 'k') { kasten(g, i + 0.06, j + 0.06, 0.88, 0.88, '#7a4a1c'); kasten(g, i + 0.16, j + 0.16, 0.68, 0.68, '#c98436', 0.05); } if (q === 'b') buesche.push([i, j]); }));
      if (balls) for (const [x, t] of [[-0.9, 0], [NX, 1]]) kasten(g, x, NY / 2 - TOR, 0.9, TOR * 2, gut(t) ? GUT : BOES, 0.1); else if (!solo) kasten(g, NX / 2 - 1, NY / 2 - 1, 2, 2, '#4a1a90', 1); for (const z of s.z) { g.globalAlpha = 0.3; g.fillStyle = GUT; g.beginPath(); g.arc(z[0], z[1], z[2], 0, 7); g.fill(); g.globalAlpha = 1; } for (const q of s.g) kristall(g, q[1], q[2], 0.32, true); for (const q of s.o) stern(g, q[1], q[2], 0.42);
      for (const b of s.b) { if (b[4] === 5) kristall(g, b[1], b[2] - Math.sin(b[8] * 3.14), 0.42, true); else if (b[4] > 2) { g.strokeStyle = gut(b[5]) ? GUT : BOES; g.lineWidth = 0.08; g.beginPath(); g.arc(b[6], b[7], b[4] === 4 ? 2.9 : 1.55, 0, 7); g.stroke(); g.fillStyle = '#17132f'; g.beginPath(); g.arc(b[1], b[2] - Math.sin(b[8] * 3.14) * 1.4, 0.32, 0, 7); g.fill(); } else { const l = b[4] === 2 ? 1.2 : 0.35; Looks.neon(g, ['#ffd23d', '#4dff9a', '#28e7ff'][b[4]], 0.12, () => { g.moveTo(b[1] - Math.cos(b[3]) * l, b[2] - Math.sin(b[3]) * l); g.lineTo(b[1] + Math.cos(b[3]) * l, b[2] + Math.sin(b[3]) * l); }); } }
      for (const p of s.p) if (!(p[9] & 64) && sieht(p)) { const h = HELD[p[4]]; g.fillStyle = gut(m.teams[p[0]]) ? GUT : BOES; g.beginPath(); g.arc(p[1], p[2], 0.55, 0, 7); g.fill(); g.fillStyle = '#14112b'; g.beginPath(); g.arc(p[1], p[2], 0.46, 0, 7); g.fill(); Looks.icon(g, ICON[p[4]], p[1], p[2], 0.55, h.col); g.strokeStyle = '#fff'; g.lineWidth = 0.1; g.beginPath(); g.moveTo(p[1] + Math.cos(p[3]) * 0.5, p[2] + Math.sin(p[3]) * 0.5); g.lineTo(p[1] + Math.cos(p[3]) * 0.8, p[2] + Math.sin(p[3]) * 0.8); g.stroke(); }
      g.globalAlpha = 0.6; for (const [i, j] of buesche) kasten(g, i, j, 1, 1, st[3], 0.3); g.globalAlpha = 1; for (const p of s.p) if (p[9] & 16 && !(p[9] & 64)) for (let i = 0; i < 6; i++) { g.fillStyle = '#f0ff6a'; g.beginPath(); g.arc(p[1] + Math.sin(S.t / 500 + i * 2) * 0.8, p[2] + Math.cos(S.t / 640 + i) * 0.7, 0.08, 0, 7); g.fill(); }
      if (balls) kugel(g, s.bx, s.by, 0.34); if (solo && s.r < 21) { g.fillStyle = 'rgba(140,40,220,.5)'; g.beginPath(); g.rect(-9, -9, NX + 18, NY + 18); g.moveTo(NX / 2 + s.r, NY / 2); g.arc(NX / 2, NY / 2, s.r, 0, Math.PI * 2, true); g.fill(); }
      g.restore(); return (x, y) => [x * KLEIN + S.view.x, (y - 1.05) * KLEIN + S.view.y, 9];
    }

    const ICON = ['hammer', 'fire', 'bomb', 'herz'];
    const client = {
      W: 26, H, full: true, open: true, quer: true, delay: 60, angle: 3, control: 'stick', button: 'fire', extra: solo ? [['s', 'stern']] : [['s', 'stern'], ['w', 'hand']], edge: LILA, foto: `3d/${art}.jpg`, blend: balls ? ['bx', 'by'] : solo ? ['r'] : [], still: ['frei'],
      start(stage, a) { act = a; wahl = waehler(stage); if (root.Kristall3D) Kristall3D.start(stage); }, stop() { wahl = null; if (root.Kristall3D) Kristall3D.stop(); },
      hint: S => KARTEN[S.map.track].name + ': ' + KARTEN[S.map.track].tip, label: (S, p) => balls && S.snap.w === p[0] ? 'ball' : ICON[p[4]], energy: (S, p) => p[7] / 30, more: (S, p) => ({ s: ['stern', p[8] < 100], w: ['hand', balls ? S.snap.w !== p[0] : !p[6]] }),
      outcome: S => { const r = S.map.result, t = S.map.teams[S.you] || 0; if (solo && r >= 0 && r !== t) { const id = Object.keys(S.map.teams).map(Number).find(q => S.map.teams[q] === r); return [(NPC[id] || S.name(id)) + ' gewinnt!', BOES]; } return r < 0 ? ['Unentschieden!', '#fff'] : r === t ? ['Gewonnen!', GUT] : ['Verloren!', BOES]; },
      onMap(S) { S.seit = performance.now(); S.zahlen = S.zahlen || []; },
      onEvent(S, e) { if (root.Kristall3D) Kristall3D.ereignis(e); if (S && e[0] === 'wandel') S.wandel = { nr: e[1], t: performance.now() }; if (S && e[0] === 'tor') S.tor = { team: e[3], t: performance.now() }; if (S && e[0] === 'team' && e[5] === S.map.teams[S.you]) S.duo = performance.now(); if (S && S.zahlen && (e[0] === 'hit' || e[0] === 'heil')) S.zahlen.push({ x: e[1] + Math.random() * 0.6 - 0.3, y: e[2], t: performance.now(), s: e[0] === 'hit' ? String(e[4]) : '+' + e[4], c: e[0] === 'heil' ? GUT : e[3] === S.you ? '#ff8a96' : '#fff' }); },
      draw(g, S) {
        const s = S.snap, m = S.map, W = client.W, me = s.p.find(p => p[0] === S.you), team = me ? m.teams[S.you] : 0, gut = t => t === team, sieht = p => gut(m.teams[p[0]]) || !!(p[9] & 256 << team) || !!(me && me[9] & 128) || m.phase === 'end'; wahlZeigen(S); S.blick = me ? me[9] & 64 && me[10] > 1 && S.blick ? S.blick : [me[1], me[2]] : [NX / 2, NY / 2]; let hin; S.raum = false;
        if (voll()) {
          if (!Kristall3D.bereit()) return S.text('Arena wird aufgebaut …', W / 2, H / 2, 0.6, '#cfcaf0');
          const cv = g.canvas, cw = cv.clientWidth, ch = cv.clientHeight, u = Math.min((cw - 8) / W, (ch - 4) / H), ox = (cw - W * u) / 2, oy = (ch - H * u) / 2; S.raum = true;
          Kristall3D.zeichne({ art, rows: m.rows, nr: m.track, runde: m.round, s, me, blick: S.blick, team: id => m.teams[id], gut, sieht, t: S.t, cw, ch }); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.restore();
          hin = (x, y, h) => { const q = Kristall3D.ort(x, y, h, cw, ch); return q && [(q[0] - ox) / u, (q[1] - oy) / u, q[2]]; };
        } else hin = flach(g, S, me, team, gut, sieht);
        for (const p of s.p) { if (p[9] & 64 || !sieht(p)) continue; const q = hin(p[1], p[2], 2.05); if (q) schild(g, S, p, q[0], q[1] - 0.35, gut(m.teams[p[0]])); }
        S.zahlen = (S.zahlen || []).filter(z => S.t - z.t < 700); for (const z of S.zahlen) { const k = (S.t - z.t) / 700, q = hin(z.x, z.y, 1.4 + k * 0.9); if (q) { g.globalAlpha = 1; S.text(z.s, q[0], q[1], 0.55 * (1.2 - 0.3 * k), z.c); } }
        if (m.phase === 'play') weiser(g, S, me, team, hin);
        anzeige(g, S, me, team);
      },
      thumb(g) { g.fillStyle = '#251e4e'; g.fillRect(-20, -10, 360, 140); for (let i = 0; i < 9; i++) kasten(g, i * 40 - 20 + (i % 2) * 12, i % 3 ? 96 : -14, 36, 34, '#7a63f0', 6); if (balls) kugel(g, 160, 56, 34); else if (solo) stern(g, 160, 58, 40); else kristall(g, 160, 54, 34, true); for (const [x, c, k] of [[70, GUT, 'hammer'], [250, BOES, 'fire']]) { g.fillStyle = c; g.beginPath(); g.arc(x, 58, 26, 0, 7); g.fill(); Looks.icon(g, k, x, 58, 30, '#14112b'); } }
    };
    return client;
  };
})(window);
