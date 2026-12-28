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
  window.Native = {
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
    exit() {}, version() { return 'Test'; }, update() {},
    landscape(on) { if (window.frameElement) frameElement.classList.toggle('quer', on); }
  };
  addEventListener('pagehide', () => Native.stop());
})();
