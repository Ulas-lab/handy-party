/* Nur zum Testen im Browser: ersetzt die Android-Bridge durch BroadcastChannel zwischen Tabs/iframes. */
(function () {
  if (window.Native) return;
  const ch = new BroadcastChannel('handy-party'), me = Math.random().toString(36).slice(2, 7), peers = new Set();
  const lag = +new URLSearchParams(location.search).get('lag') || 0;
  let hosting = null, looking = false;
  const post = (to, k, d) => ch.postMessage({ to, from: me, k, d });
  const emit = o => setTimeout(() => window.onNative(JSON.stringify(o)), lag);
  ch.onmessage = ({ data: m }) => {
    if (m.to && m.to !== me) return;
    if (m.k === 'who' && hosting) post(m.from, 'here', hosting);
    if (m.k === 'here' && looking) emit({ type: 'found', id: m.from, name: m.d });
    if (m.k === 'join' && hosting) { peers.add(m.from); post(m.from, 'joined'); emit({ type: 'connected', id: m.from }); }
    if (m.k === 'joined') { peers.add(m.from); emit({ type: 'connected', id: m.from }); }
    if (m.k === 'cut' && peers.delete(m.from)) emit({ type: 'disconnected', id: m.from });
    if (m.k === 'msg' && peers.has(m.from)) emit({ type: 'message', id: m.from, data: m.d });
  };
  const cut = id => { peers.delete(id); post(id, 'cut'); };
  const opt = new URLSearchParams(location.search);
  if (!opt.get('echt')) { window.NETZ_TREFF = ['ws://' + location.host + '/mqtt']; window.NETZ_ICE = []; } // ?echt=1: öffentliche Vermittler wie auf dem Handy
  /* ?netz=200 verzögert die Internetverbindung dieses Handys um 200 ms je Richtung. ?dicht=1: Direktverbindung klappt nie. */
  const far = +opt.get('netz'), raw = RTCDataChannel.prototype.send;
  if (far) RTCDataChannel.prototype.send = function (d) { setTimeout(() => { if (this.readyState === 'open') raw.call(this, d); }, far * 2); };
  if (opt.get('dicht')) window.NETZ_ICE = [{ urls: 'stun:127.0.0.1:9' }], RTCPeerConnection.prototype.setRemoteDescription = () => Promise.resolve();
  window.Native = {
    invite() { return opt.get('raum') || ''; },
    share(t) { window.shared = t; },
    host(n) { hosting = n; post(null, 'here', n); emit({ type: 'hosting' }); },
    discover() { looking = true; post(null, 'who'); },
    connect(id) { looking = false; post(id, 'join'); },
    send(id, d) { post(id, 'msg', d); },
    disconnect: cut,
    stop() { hosting = null; looking = false; [...peers].forEach(cut); },
    vibrate() {},
    /* Sprachausgabe des PCs über dev/server.js. */
    say(t) { fetch('/say?t=' + encodeURIComponent(t)).then(r => r.ok ? r.arrayBuffer() : null).then(b => emit({ type: 'voice', id: t, data: b ? btoa(Array.from(new Uint8Array(b), x => String.fromCharCode(x)).join('')) : '' })); },
    quiet() { hosting = null; }, reopen(n) { hosting = n; post(null, 'here', n); }, action() {},
    exit() {}, version() { return new URLSearchParams(location.search).get('v') || 'Test'; },
    /* ?upd=neu|fehler|offline spielt den Ablauf eines Updates vor. */
    checkUpdate() { const u = new URLSearchParams(location.search).get('upd'); emit({ type: 'update', id: u === 'offline' ? u : u ? 'neu' : 'aktuell', info: { name: '9.9', notes: 'Neues Spiel: Robo-Rumble' } }); },
    canUpdate() { return true; }, openPage() {},
    update() { let p = 0; const bad = new URLSearchParams(location.search).get('upd') === 'fehler', t = setInterval(() => { p += 10; if (bad && p > 40) { clearInterval(t); return emit({ type: 'update', id: 'fehler', info: { text: 'Das Laden hat nicht geklappt. Hast du Internet?' } }); } emit({ type: 'update', id: p > 100 ? 'einbauen' : 'laden', info: { pct: p } }); if (p > 100) clearInterval(t); }, 150); },
    landscape(on) { if (window.frameElement) frameElement.classList.toggle('quer', on); }
  };
  addEventListener('pagehide', () => Native.stop());
})();
