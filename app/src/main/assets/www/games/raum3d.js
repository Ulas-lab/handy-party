/* Gemeinsames 3D-Werkzeug: eine Leinwand unter den Anzeigen, Sparstufen, Funken, Figuren. Benutzt von kart3d.js und kristall3d.js. */
(function (root) {
  'use strict';
  const RAUSCHEN = `float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}`;
  const ENDE = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
  // Stufe 3: Leuchten und Schatten, 2: Schatten, 1: einfache Auflösung, 0: Sparbild
  const STUFEN = [{ px: 0.7 }, { px: 1 }, { px: 1.5, schatten: true }, { px: 1.5, schatten: true, bloom: true }], MAXP = 420;
  let D, R, leinwand, comp, laden = null, kaputt = false, stufe = 3, mess = {}, sicht = null, vorbau = null, groesse = '';
  const gebaut = new Set(), bleibt = new Set(), FARB = {};
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });

  /* v: { dateien, bauen(K), neu() }. Lädt beim ersten Mal nach und nach, bis dahin false. */
  function bereit(v) {
    if (kaputt) return false;
    if (!laden) laden = (root.Drei ? Promise.resolve() : script('3d/three.js')).then(aufbau);
    if (!v.laden) v.laden = laden.then(() => Promise.all(v.dateien.map(script))).then(() => { v.bauen(K); gebaut.add(v); if (sicht === v) einhaengen(); }).catch(e => { kaputt = true; console.warn('3D nicht möglich: ' + (e && e.message)); });
    return !!R && gebaut.has(v);
  }
  function aufbau() {
    D = K.D = root.Drei; leinwand = document.createElement('canvas'); leinwand.className = 'raum';
    const gl = leinwand.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw Error('kein WebGL 2');
    const r = new D.WebGLRenderer({ canvas: leinwand, context: gl, antialias: true }); r.toneMapping = D.ACESFilmicToneMapping; r.shadowMap.type = D.PCFShadowMap;
    // Android nimmt einer App im Hintergrund manchmal die Grafik weg: neu aufbauen, sonst Sicht von oben
    let warte; leinwand.addEventListener('webglcontextlost', () => { R = K.R = null; clearTimeout(warte); warte = setTimeout(() => { kaputt = true; leinwand.remove(); }, 5000); });
    leinwand.addEventListener('webglcontextrestored', () => { clearTimeout(warte); if (kaputt) return; R = K.R = r; for (const v of gebaut) v.neu(); if (sicht) einhaengen(); });
    comp = new D.EffectComposer(r, new D.WebGLRenderTarget(8, 8, { samples: 4, type: D.HalfFloatType })); comp.addPass(new D.RenderPass(new D.Scene(), new D.PerspectiveCamera())); comp.addPass(new D.UnrealBloomPass(new D.Vector2(8, 8), 0.32, 0.5, 1)); comp.addPass(new D.OutputPass());
    K.punkt = bild(64, 64, g => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(0.35, '#ffffffa0'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }); bleibt.add(K.punkt);
    try { stufe = Math.min(3, +(localStorage.getItem('stufe3d') || 3)); } catch (e) { stufe = 3; }
    R = K.R = r;
  }
  const einhaengen = () => { if (vorbau && R) { vorbau.prepend(leinwand); groesse = ''; } };
  function start(el, v) { vorbau = el; sicht = v; mess = { n: -30, sum: 0, vor: 0, fest: false }; if (bereit(v)) { stufe = Math.min(3, stufe + 1); einhaengen(); } }
  function stop() { vorbau = sicht = null; if (leinwand) leinwand.remove(); }

  // ---------- Bausteine ----------
  const farbe = (c, k = 1) => new D.Color(c).multiplyScalar(k), glatt = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const bild = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new D.CanvasTexture(c); t.wrapS = t.wrapT = D.RepeatWrapping; t.colorSpace = D.SRGBColorSpace; t.anisotropy = 4; return t; };
  const bemalt = (g, c) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, q = new D.Color(c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([q.r, q.g, q.b], i * 3); g.setAttribute('color', new D.BufferAttribute(a, 3)); return g; };
  const roh = (s, A) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new A(u.buffer); };
  /* Gebackene Figur: Punkte, Farben, Dreiecke; h senkt sie ab. */
  const figur = ([p, c, i], h) => { const g = new D.BufferGeometry(), P = Float32Array.from(roh(p, Int16Array), v => v / 8000), C = Float32Array.from(roh(c, Uint8Array), v => Math.pow(v / 255, 2.2)); for (let k = 1; k < P.length; k += 3) P[k] -= h; g.setAttribute('position', new D.BufferAttribute(P, 3)); g.setAttribute('color', new D.BufferAttribute(C, 3)); g.setIndex(new D.BufferAttribute(roh(i, Uint16Array), 1)); g.computeVertexNormals(); return g; };
  const weg = o => o.traverse(q => { if (q.isInstancedMesh) q.dispose(); if (q.geometry && !bleibt.has(q.geometry)) q.geometry.dispose(); const m = q.material; if (m && !bleibt.has(m)) { if (m.map && !bleibt.has(m.map)) m.map.dispose(); m.dispose(); } });

  /* Funken, Feuer, Rauch: ein einziges Punktenetz je Szene */
  const rgb = c => FARB[c] || (FARB[c] = (q => [q.r, q.g, q.b])(new D.Color(c)));
  function staub(szene) {
    const g = new D.BufferGeometry(), a = (n, k) => { const q = new D.BufferAttribute(new Float32Array(MAXP * k), k); q.setUsage(D.DynamicDrawUsage); g.setAttribute(n, q); return q; }, p = a('position', 3), fc = a('fc', 4), u = { value: 300 }; let liste = [], einmal = [];
    const m = new D.Points(g, new D.ShaderMaterial({ uniforms: { px: u }, transparent: true, depthWrite: false, blending: D.AdditiveBlending, vertexShader: 'attribute vec4 fc;varying vec3 c;uniform float px;void main(){c=fc.rgb;vec4 q=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*q;gl_PointSize=min(160.,fc.a*px/max(.3,-q.z));}', fragmentShader: 'varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.0,d);gl_FragColor=vec4(c*a*a*1.8,1.);' + ENDE })); m.frustumCulled = false; m.renderOrder = 5; szene.add(m);
    return {
      funke(x, y, z, c, r, life = 0, vx = 0, vy = 0, vz = 0, fall = 0) { const q = { x, y, z, c: rgb(c), r, life, max: life, vx, vy, vz, fall }; if (life) { if (liste.length < 300) liste.push(q); } else if (einmal.length < 120) einmal.push(q); },
      stauben(dt, cam) {
        u.value = K.hoehe / (2 * Math.tan(cam.fov * Math.PI / 360)); liste = liste.filter(q => (q.life -= dt) > 0); let i = 0;
        for (const q of liste) { q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.vy -= q.fall * dt; if (q.y < 0.05 && q.fall) { q.y = 0.05; q.vy *= -0.4; } const k = q.life / q.max; p.setXYZ(i, q.x, q.y, q.z); fc.setXYZW(i++, q.c[0] * k, q.c[1] * k, q.c[2] * k, q.r); }
        for (const q of einmal) { p.setXYZ(i, q.x, q.y, q.z); fc.setXYZW(i++, ...q.c, q.r); } einmal = [];
        p.needsUpdate = fc.needsUpdate = true; g.setDrawRange(0, i);
      }
    };
  }

  // ---------- Bild ----------
  /* Zu langsam? Eine Stufe sparsamer. Hilft das nicht, bremst etwas anderes (z. B. Stromsparen auf 30 Bilder). */
  function messen(ms) {
    if (ms > 250 || ++mess.n <= 0) return; mess.sum += ms; if (mess.n < 45) return;
    const mittel = mess.sum / mess.n; mess.n = -12; mess.sum = 0; if (mess.fest) return;
    if (mess.vor && mittel > mess.vor * 0.92 && mittel < 37) { stufe = Math.min(3, stufe + 1); mess.fest = true; mess.vor = 0; return; }
    if (mittel > 21.5 && stufe > 0) { mess.vor = mittel; stufe--; } else mess.vor = 0;
    try { localStorage.setItem('stufe3d', stufe); } catch (e) { /* Dann eben nächstes Mal neu messen. */ }
  }
  function anpassen(szene, cam, sonne, cw, ch) {
    const s = STUFEN[stufe], px = Math.min(s.px, root.devicePixelRatio || 1), k = [cw, ch, stufe].join(), w = Math.max(1, Math.round(cw * px)), h = Math.max(1, Math.round(ch * px));
    if (k !== groesse) { groesse = k; R.setPixelRatio(1); R.setSize(w, h, false); if (s.bloom) { comp.setPixelRatio(1); comp.setSize(w, h); } } cam.aspect = w / h; K.hoehe = h;
    R.shadowMap.enabled = !!s.schatten; if (szene.userData.schatten !== !!s.schatten) { szene.userData.schatten = sonne.castShadow = !!s.schatten; szene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
  }
  function zeig(szene, cam, dt, licht, glanz) { R.toneMappingExposure = licht; if (STUFEN[stufe].bloom) { comp.passes[0].scene = szene; comp.passes[0].camera = cam; comp.passes[1].strength = glanz; comp.render(dt); } else R.render(szene, cam); }
  /* Ort in der Welt -> Bildpunkte [x, y, Entfernung]; hinter der Kamera: null */
  function ort(cam, x, y, h, cw, ch) { const v = new D.Vector3(x, h, y), d = v.distanceTo(cam.position); v.project(cam); return v.z > 1 ? null : [(v.x * 0.5 + 0.5) * cw, (0.5 - v.y * 0.5) * ch, d]; }

  const K = { RAUSCHEN, ENDE, hoehe: 300, bleibt, farbe, glatt, bild, bemalt, figur, weg, staub, messen, anpassen, zeig, ort };
  root.Raum3D = { start, stop, bereit, get stufe() { return stufe; }, set stufe(n) { stufe = n; mess.fest = true; groesse = ''; }, get kaputt() { return kaputt; }, get info() { return R && R.info.render; } };
})(window);
