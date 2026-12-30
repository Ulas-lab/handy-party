/* Klang: Geräusche, berechnete Retro-Musik und Roboterstimme. Alles entsteht auf dem Handy, ohne Tondateien. */
(function (root) {
  'use strict';
  let ac = null, out, musicBus, voiceBus, wantSong = null, playing = null, turnNo = 0;
  const on = { musik: false, stimme: false };

  function ctx() {
    if (!ac) {
      ac = new AudioContext(); out = ac.createDynamicsCompressor(); out.connect(ac.destination);
      musicBus = ac.createGain(); musicBus.gain.value = 0.3; musicBus.connect(out);
      voiceBus = robot(ac, out);
    }
    if (ac.state === 'suspended' && !document.hidden) ac.resume().catch(() => {});
    return ac;
  }

  // ---------- Geräusche ----------
  const SOUNDS = { schuss: [180, 620, 0.14, 'square', 0.2], tor: [440, 1760, 0.7, 'square', 0.14], stern: [880, 1760, 0.28, 'triangle', 0.18], team: [110, 1320, 0.7, 'sawtooth', 0.16], wandel: [330, 660, 0.6, 'triangle', 0.18], raus: [420, 60, 0.6, 'sawtooth', 0.16], item: [520, 1560, 0.22, 'square', 0.1], faust: [240, 70, 0.16, 'square', 0.28], rutsch: [1400, 260, 0.45, 'sine', 0.2], gitter: [1250, 380, 0.3, 'square', 0.16], stiefel: [95, 45, 0.13, 'square', 0.3], neu: [660, 1320, 0.3, 'triangle', 0.16], gut: [660, 1100, 0.16, 'triangle', 0.18], schade: [300, 90, 0.4, 'sawtooth', 0.14], sirene: [520, 1040, 0.6, 'square', 0.1], tipp: [420, 520, 0.05, 'triangle', 0.16], axt: [700, 160, 0.2, 'sawtooth', 0.08], zauber: [500, 1500, 0.22, 'sine', 0.12], super: [200, 1100, 0.45, 'sawtooth', 0.12], heil: [660, 1320, 0.25, 'triangle', 0.13], bruch: [260, 60, 0.25, 'square', 0.12], turbo: [180, 720, 0.35, 'sawtooth', 0.09], dreher: [900, 200, 0.45, 'triangle', 0.13], blitz: [1400, 90, 0.35, 'square', 0.1], sturz: [500, 60, 0.7, 'sine', 0.2], ziel: [523, 1046, 0.4, 'square', 0.1], schritt: [150, 70, 0.09, 'triangle', 0.4], herz: [75, 38, 0.14, 'sine', 0.5], frei: [330, 1320, 0.3, 'triangle', 0.2], boom: [140, 30, 0.4, 'sawtooth', 0.22], shot: [520, 160, 0.1, 'square', 0.06], hit: [240, 90, 0.16, 'square', 0.12], pick: [600, 1200, 0.13, 'sine', 0.13], clang: [900, 500, 0.15, 'triangle', 0.14], drop: [200, 140, 0.08, 'sine', 0.15], beep: [440, 440, 0.12, 'sine', 0.15], go: [880, 880, 0.3, 'sine', 0.17], karte: [330, 520, 0.07, 'triangle', 0.16], wurf: [90, 260, 0.2, 'square', 0.07], platsch: [420, 70, 0.35, 'sine', 0.2], dran: [660, 990, 0.18, 'triangle', 0.16], alarm: [980, 620, 0.32, 'square', 0.07], licht: [1500, 300, 0.12, 'square', 0.08] };
  function sound(name, loud = 1) {
    try {
      const [f, to, len, type, vol] = SOUNDS[name], a = ctx(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
      o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
      g.gain.setValueAtTime(Math.max(0.002, vol * loud), t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(g).connect(out); o.start(t); o.stop(t + len);
    } catch (e) { /* Ohne Ton weiterspielen. */ }
  }

  // ---------- Musik ----------
  const MOLL = [0, 2, 3, 5, 7, 8, 10], DUR = [0, 2, 4, 5, 7, 9, 11], DOR = [0, 2, 3, 5, 7, 9, 10], PHR = [0, 1, 3, 5, 7, 8, 10], JAP = [0, 2, 3, 7, 8], LYD = [0, 2, 4, 6, 7, 9, 11];
  /* prog: Tonstufe je Takt. a/b: Melodie in Sechzehnteln, Ziffern = Stufen über dem Akkord, '.' hält, '-' Pause. bass ebenso; k/s/h: Trommeln. */
  const SONGS = {
    menu: { bpm: 104, key: 57, scale: DOR, prog: '0350', a: '4...2...0...2.4.', b: '7..6..4.2...4...', bass: '0.-.0.7.0.-.4.7.', k: 'x.......x.x.....', s: '....x.......x...', h: '..x...x...x...x.' },
    tron: { bpm: 128, key: 52, scale: MOLL, prog: '0526', a: '7.....4.6.....2.', b: '4.2.4.7.9...7.4.', bass: '0-00-00-0-00-07-', k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...xx' },
    tanks: { bpm: 116, key: 50, scale: MOLL, prog: '0034', a: '0.00.2.4.4...2..', b: '4..4.7.4.2.0....', bass: '0...4...0...4.4.', k: 'x.....x.x.......', s: '..xxx...x.xxx.x.', h: '................' },
    bombs: { bpm: 142, key: 60, scale: DUR, prog: '0340', a: '2.4.7-4.2.4.2-0.', b: '7-7-4.2.4-4-2.0.', bass: '0-..4-..0-..4-2-', k: 'x.......x.......', s: '....x.......x.x.', h: 'x.x.x.x.x.x.x.x.' },
    crash: { bpm: 164, key: 52, scale: DOR, prog: '0063', a: '0.0.2.0.4...2.0.', b: '7...6.4.2.4.0...', bass: '0.0.0.0.0.0.2.4.', k: 'x.x...x.x.x...x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
    hockey: { bpm: 150, key: 55, scale: DUR, prog: '0453', a: '4.4-7...4.4-2...', b: '0.2.4.7.9.7.4.2.', bass: '0-0-7-0-0-0-7-4-', k: 'x...x...x...x...', s: '....x..x....x...', h: '..x...x...x...x.' },
    sumo: { bpm: 108, key: 50, scale: JAP, prog: '0010', a: '5...4.3.2.....0.', b: '3.4.5...7.5.3...', bass: '0.......0...0...', k: 'x.....x.x...x.x.', s: '............x...', h: '....x.......x...' },
    jagd: { bpm: 124, key: 54, scale: LYD, prog: '0101', a: '9.......7...4...', b: '4..7..9..b..9.7.', bass: '0..0..0.0..0..7.', k: 'x..x..x...x.....', s: '....x.......x...', h: 'x..x..x.x..x..x.' },
    lava: { bpm: 170, key: 53, scale: PHR, prog: '0010', a: '0.1.2.4.7.4.2.1.', b: '7.8.7.4.7.8.7.4.', bass: '0.7.0.7.0.7.0.7.', k: 'x...x...x...x.x.', s: '....x.......x..x', h: '..x...x...x...x.' },
    rumble: { bpm: 156, key: 52, scale: MOLL, prog: '0053', a: '7.4.7-9.7.4.2-4.', b: 'b.9.7.4.7-7-9...', bass: '0-0-0.7-0-0-4.2.', k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
    diebe: { bpm: 100, key: 50, scale: MOLL, prog: '0050', a: '0..2..4-..4..2-.', b: '7-..6-..4-2-0...', bass: '0.-.2.-.4.-.5.4.', k: 'x.........x.....', s: '....x.......x...', h: 'x...x...x...x.x.' },
    kart: { bpm: 160, key: 57, scale: DUR, prog: '0534', a: '4.4.7.4.2.4.0...', b: '7.9.7.4.5.4.2...', bass: '0-0.7-0-0-0.4-7-', k: 'x...x...x...x.x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.xx' },
    kristall: { bpm: 138, key: 55, scale: DOR, prog: '0350', a: '0.4.7-4.2.4.0-2.', b: '7.9.b-9.7.4.2...', bass: '0.0-7.0-0.0-4.6.', k: 'x..x..x.x..x....', s: '....x.......x.x.', h: 'x.xxx.x.x.xxx.x.' },
    bandenball: { bpm: 146, key: 57, scale: DUR, prog: '0534', a: '4.4.2.4.7...4...', b: '7.9.7.4.2.4.7...', bass: '0-0-4-0-0-0-4-7-', k: 'x...x...x...x.x.', s: '....x..x....x...', h: '..x...x...x...xx' },
    letzter: { bpm: 128, key: 50, scale: PHR, prog: '0010', a: '0..1..4...2.1...', b: '7..4..2...1.0...', bass: '0.0-0.0-0.0-1.1-', k: 'x..x....x..x....', s: '....x.......x..x', h: 'x...x...x...x.x.' },
    schiff: { bpm: 132, key: 52, scale: DOR, prog: '0305', a: '0.4.0.7.0.4.2...', b: '7.7.9.7.4.2.4...', bass: '0-0-4-0-0-0-6-4-', k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.xxx.x.x.xx' },
    karten: { bpm: 112, key: 53, scale: DOR, prog: '0303', a: '4-.2-.0-..2.4-..', b: '7..4-.7.8-7-4...', bass: '0..0-.7-..0.4-6-', k: 'x..x....x.x.....', s: '....x.......x..x', h: 'x.xxx.xxx.xxx.xx' },
    schiffe: { bpm: 96, key: 50, scale: MOLL, prog: '0304', a: '0...2.4...4.2...', b: '7...6.4...2.4...', bass: '0.....0.4.....4.', k: 'x.......x.....x.', s: '............x...', h: 'x.....x.....x...' },
    dame: { bpm: 88, key: 57, scale: DUR, prog: '0534', a: '4.....2...0.....', b: '7...6...4...2...', bass: '0.......4.......', k: 'x.........x.....', s: '....x.......x...', h: '..x...x...x...x.' },
    wuerfel: { bpm: 134, key: 60, scale: DUR, prog: '0413', a: '4-24.-7-4-24.-2-', b: '7-97.-4-2-42.-0-', bass: '0-..4-..2-..4-..', k: 'x...x...x...x...', s: '..x...x...x...x.', h: 'x.x.x.x.x.x.x.x.' },
    muehle: { bpm: 92, key: 55, scale: DOR, prog: '0305', a: '4...2.4.7.......', b: '9...7...4.2.4...', bass: '0.....4.0.......', k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.' },
    schach: { bpm: 84, key: 50, scale: MOLL, prog: '0543', a: '7...4...2.4.0...', b: '4.6.7...9...7...', bass: '0.......0...4...', k: 'x.......x.......', s: '............x...', h: 'x...x...x...x...' },
    galgen: { bpm: 110, key: 52, scale: MOLL, prog: '0050', a: '0-2-4-..3-2-0-..', b: '7-6-4-..2-4-6-..', bass: '0-..4-..0-..4-..', k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
    rauswurf: { bpm: 126, key: 57, scale: DUR, prog: '0340', a: '0.2.4-4-5.4.2-..', b: '7.7-4.4-5.4.2.0.', bass: '0-..4-..0-..4-..', k: 'x...x...x...x...', s: '....x.......x.x.', h: '..x...x...x...x.' },
    vier: { bpm: 120, key: 58, scale: DUR, prog: '0350', a: '0.4.2.4.7...4...', b: '9.7.4.7.2...0...', bass: '0.-.7.-.0.-.4.-.', k: 'x.......x..x....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.xx' }
  };
  /* 16 Takte vorab in einen Puffer rechnen; im Spiel läuft dann nur noch eine Schleife. */
  function render(s) {
    const RATE = 22050, st = 15 / s.bpm, len = st * 256, a = new OfflineAudioContext(1, Math.round(len * RATE), RATE), mix = a.createGain(); mix.connect(a.destination);
    const pulse = d => { const n = 24, re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) { re[i] = 2 / (i * Math.PI) * Math.sin(i * Math.PI * d); } return a.createPeriodicWave(re, im); };
    const thin = pulse(0.125), wide = pulse(0.25), noise = a.createBuffer(1, RATE / 2, RATE), nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const echo = a.createDelay(1), back = a.createGain(); echo.delayTime.value = st * 3; back.gain.value = 0.3; echo.connect(back).connect(echo); back.connect(mix);
    const freq = d => 440 * Math.pow(2, (s.key + 12 * Math.floor(d / s.scale.length) + s.scale[d % s.scale.length] - 69) / 12);
    const tone = (t, l, f, wave, v, to) => {
      const o = a.createOscillator(), g = a.createGain(); if (typeof wave === 'string') o.type = wave; else o.setPeriodicWave(wave);
      o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.setTargetAtTime(v * 0.6, t + 0.02, 0.07); g.gain.setTargetAtTime(0, t + l * 0.85, 0.02);
      o.connect(g); g.connect(mix); if (to) g.connect(to); o.start(t); o.stop(Math.min(len, t + l + 0.08)); return o;
    };
    const hiss = (t, l, f, v) => { const n = a.createBufferSource(), h = a.createBiquadFilter(), g = a.createGain(); n.buffer = noise; h.type = 'highpass'; h.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + l); n.connect(h).connect(g).connect(mix); n.start(t, Math.random() * 0.2, l); };
    const line = (str, bar, root, play) => { for (let i = 0; i < 16; i++) { const c = str[i]; if (c === '.' || c === '-') continue; let l = 1; while (str[i + l] === '.') l++; play((bar * 16 + i) * st, l * st, parseInt(c, 16) + root); } };
    for (let bar = 0; bar < 16; bar++) {
      const part = bar >> 2, r = +s.prog[bar % 4], fill = bar % 8 === 7;
      line(s.bass, bar, r, (t, l, d) => { tone(t, Math.min(l, st * 3), freq(d) / 2, 'triangle', 0.5); tone(t, Math.min(l, st * 3), freq(d) / 2, wide, 0.1); });
      if (part) line(bar % 4 < 2 ? s.a : part === 1 ? s.a : s.b, bar, r, (t, l, d) => { const o = tone(t, l, freq(d + s.scale.length), part === 3 ? thin : wide, 0.2, echo); if (l > st * 2) { const v = a.createOscillator(), g = a.createGain(); v.frequency.value = 6; g.gain.value = 5; v.connect(g).connect(o.detune); v.start(t + st); v.stop(t + l); } });
      if (part !== 1) for (let i = 0; i < 16; i++) tone((bar * 16 + i) * st, st * 0.8, freq(r + [0, 2, 4, s.scale.length][i % 4]) * 2, thin, 0.055);
      for (let i = 0; i < 16; i++) {
        const t = (bar * 16 + i) * st;
        if (s.k[i] === 'x') { const o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11); g.gain.setValueAtTime(0.75, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.17); o.connect(g).connect(mix); o.start(t); o.stop(t + 0.18); }
        if (s.s[i] === 'x' || fill && i > 11) hiss(t, 0.13, 1400, 0.32);
        if (s.h[i] === 'x') hiss(t, 0.04, 7000, 0.14);
      }
    }
    return a.startRendering().then(b => { const d = b.getChannelData(0); let p = 0.01; for (const v of d) p = Math.max(p, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= 0.8 / p; return b; });
  }
  function halt() { if (!playing) return; const p = playing, t = ac.currentTime; playing = null; p.g.gain.setTargetAtTime(0, t, 0.12); p.n.stop(t + 0.7); }
  /* Lied wechseln (null = Stille); läuft nur, wenn Musik eingeschaltet ist. */
  function music(name) {
    if (name !== undefined) wantSong = name;
    const go = on.musik && wantSong && SONGS[wantSong] ? wantSong : null;
    if ((playing ? playing.name : null) === go) return;
    halt(); const no = ++turnNo;
    if (!go) return;
    render(SONGS[go]).then(b => {
      if (no !== turnNo) return;
      const a = ctx(), n = a.createBufferSource(), g = a.createGain(); n.buffer = b; n.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(1, a.currentTime, 0.25);
      n.connect(g).connect(musicBus); n.start(); playing = { n, g, name: go, seit: a.currentTime, takt: SONGS[go].bpm / 60 };
    }).catch(() => {});
  }

  // ---------- Roboterstimme ----------
  /* Ringmodulator, grobe Stufen und kurzes Metall-Echo machen aus der Handystimme einen Roboter. */
  function robot(a, dest) {
    const input = a.createGain(), ring = a.createGain(), osc = a.createOscillator(), dry = a.createGain(), crush = a.createWaveShaper(), comb = a.createDelay(0.1), fb = a.createGain(), wet = a.createGain(), high = a.createBiquadFilter(), end = a.createGain();
    const curve = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = Math.max(-1, Math.min(1, (i / 512 - 1) * 1.6)); curve[i] = Math.round(x * 14) / 14; }
    crush.curve = curve; ring.gain.value = 0; osc.type = 'square'; osc.frequency.value = 52; const depth = a.createGain(); depth.gain.value = 0.55; osc.connect(depth).connect(ring.gain); osc.start();
    dry.gain.value = 0.5; comb.delayTime.value = 0.0085; fb.gain.value = 0.55; wet.gain.value = 0.55; high.type = 'highpass'; high.frequency.value = 170; end.gain.value = 0.95;
    input.connect(ring).connect(crush); input.connect(dry).connect(crush); crush.connect(high); high.connect(end); high.connect(comb); comb.connect(fb).connect(comb); comb.connect(wet).connect(end); end.connect(dest);
    return input;
  }
  const words = new Map(); // Text -> {b: Tonpuffer | null, state: 'wait' | 'ok' | 'no'}
  let queue = [], speaking = false, failed = false;
  function fetchWord(text) {
    let w = words.get(text);
    if (!w) { if (words.size > 120) words.delete(words.keys().next().value); words.set(text, w = { state: 'wait', b: null }); Native.say(text); }
    return w;
  }
  /* Antwort der Android-Sprachausgabe: WAV als Base64, leer = geht nicht. */
  function heard(text, data) {
    const w = words.get(text); if (!w) return;
    if (!data) { words.delete(text); w.state = 'no'; failed = true; return next(); }
    const raw = atob(data), u = new Uint8Array(raw.length); for (let i = 0; i < u.length; i++) u[i] = raw.charCodeAt(i);
    ctx().decodeAudioData(u.buffer).then(b => { w.b = trim(b); w.state = 'ok'; failed = false; next(); }, () => { w.state = 'no'; next(); });
  }
  /* Stille am Anfang und Ende abschneiden, damit die Ansagen knackig kommen; Lautstärke angleichen. */
  function trim(b) {
    const d = b.getChannelData(0); let i = 0, j = d.length - 1, p = 0.01; for (const v of d) p = Math.max(p, Math.abs(v));
    while (i < j && Math.abs(d[i]) < p * 0.03) i++; while (j > i && Math.abs(d[j]) < p * 0.03) j--;
    i = Math.max(0, i - 200); const n = Math.min(d.length, j + 900) - i, r = ac.createBuffer(1, n, b.sampleRate), t = r.getChannelData(0); for (let k = 0; k < n; k++) t[k] = d[i + k] / p * 0.9;
    return r;
  }
  function next() {
    if (speaking) return;
    const now = performance.now(); queue = queue.filter(q => q.until > now && q.w.state !== 'no');
    if (!queue.length || queue[0].w.state !== 'ok') return;
    const q = queue.shift(), a = ctx(), n = a.createBufferSource(), t = a.currentTime;
    n.buffer = q.w.b; n.playbackRate.value = 0.94; n.connect(voiceBus); speaking = true;
    musicBus.gain.setTargetAtTime(0.1, t, 0.04);
    const done = () => { if (!speaking || n.over) return; n.over = true; speaking = false; if (!queue.length) musicBus.gain.setTargetAtTime(0.3, a.currentTime, 0.2); next(); };
    n.onended = done; setTimeout(done, n.buffer.duration * 1100 + 400); n.start();
  }
  /* Ansage einreihen. wichtig = alles Ältere verwerfen. Kommt sie zu spät, entfällt sie. */
  function say(text, wichtig) {
    if (!on.stimme) return;
    if (wichtig) queue = [];
    if (queue.length > 2) queue.shift();
    queue.push({ w: fetchWord(text), until: performance.now() + (wichtig ? 6000 : 3000) }); next();
  }
  const prepare = list => { if (on.stimme) list.forEach(fetchWord); };

  // ---------- Ansagen zum Spielverlauf ----------
  const Ansage = {
    start(names) { prepare(['Go!', 'Round 1', 'Game over!', 'Good game, everybody!', 'What a close game!', ...names.flatMap(n => [n + ' wins!', n + ' is out!']), 'Final round!', 'Round 2', 'Draw!']); },
    /* old/m: voriger und neuer Spielstand (map), name: id -> Name. */
    map(old, m, name) {
      if (!old || old.phase !== m.phase || old.round !== m.round) {
        if (m.phase === 'count') say(m.rounds > 1 && m.round === m.rounds ? 'Final round!' : 'Round ' + m.round, true);
        if (m.phase === 'play' && old) say('Go!', true);
        if (m.phase === 'end' && m.shout) return say(m.shout, true);
        if (m.phase === 'end') { const w = m.won || (m.winner ? [m.winner] : []); say(!w.length ? 'Draw!' : w.length > 1 ? w.map(name).join(' and ') + ' win!' : name(w[0]) + ' wins!', true); return; }
      }
      if (old && old.round === m.round && m.phase === 'play') for (const id of old.alive) if (!m.alive.includes(id)) say(name(id) + ' is out!');
    },
    cup(name) { say(name ? name + ' wins the party cup!' : 'Draw!', true); },
    result(rows, team) {
      const top = rows.filter(r => r.pts === rows[0].pts), next = rows.find(r => r.pts < rows[0].pts);
      say('Game over!', true); if (team) return say('Good game, everybody!');
      if (top.length === 1) say(top[0].name + ' wins!'); else say('Draw!');
      say(next && rows[0].pts - next.pts <= 20 ? 'What a close game!' : 'Good game, everybody!'); // Lob für alle statt Spott für den Letzten
    }
  };

  document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });
  addEventListener('pointerdown', () => { if (ac && ac.state === 'suspended') ac.resume().catch(() => {}); });
  /* Stelle im Lied in Schlägen, für Bilder im Takt; ohne Musik läuft die Uhr weiter. */
  const takt = () => playing ? (ac.currentTime - playing.seit) * playing.takt : performance.now() / 375;
  root.playSound = sound;
  root.Klang = {
    sound, music, takt, say, prepare, heard, on, SONGS, render, robot, words, Ansage, get failed() { return failed; }, get playing() { return playing && playing.name; },
    set(what, yes) { on[what] = yes; if (what === 'musik') music(); else if (!yes) queue = []; }
  };
})(window);
