/* Kristall-Bande in 3D: Arena schräg von oben. Werkzeug in raum3d.js; ohne 3D zeichnet kristallbild.js flach. */
(function (root) {
  'use strict';
  const NX = 34, NY = 21, CX = NX / 2, CZ = NY / 2, GRAS = 40, FERN = 1.35;
  const STIL = [
    { a: '#3a2f78', b: '#31286a', wand: '#4a3aa8', dach: '#7a63f0', gras: ['#0a3a5a', '#28f0d0'], rand: '#120c30', sonne: '#c8b8ff', oben: '#a090ff', unten: '#40205a', hell: 2.7, sonn: 2.4, wasser: ['#4a0a6a', '#ff3dc8'], band: '#ff3dc8', licht: 1.05, glanz: 0.3 },
    { a: '#7fc03a', b: '#6fb02e', wand: '#b98a58', dach: '#e2b77c', gras: ['#0f6a35', '#7fe04a'], rand: '#4f8a34', sonne: '#fff0d0', oben: '#ffffff', unten: '#8a9a5a', hell: 1.7, sonn: 2.5, wasser: ['#0a6fb0', '#3fd0f0'], licht: 0.85, glanz: 0.14 },
    { a: '#6a4a48', b: '#5f4240', wand: '#8a3f34', dach: '#d8794a', gras: ['#3a4a10', '#d8d850'], rand: '#2c1c20', sonne: '#ffd8a8', oben: '#ffd8c0', unten: '#5a2a30', hell: 1.9, sonn: 2.5, wasser: ['#0a6fb0', '#3fd0f0'], band: '#ffb01f', licht: 0.95, glanz: 0.22 }
  ];
  let D, K, farbe, bemalt, weg, funke, stauben, szene, cam, sonne, himmel, welt, teil, uT, uIch, leute = {}, schuesse = {}, wellen = [], alt = null, kam = null, laeuft = false, d0;
  const zuf = v => (Math.random() - 0.5) * v;

  function bauen(k) {
    K = k; D = K.D; ({ farbe, bemalt, weg } = K); d0 = new D.Object3D(); szene = new D.Scene(); cam = new D.PerspectiveCamera(31, 2, 0.5, 120); uT = { value: 0 }; uIch = { value: [0, 1].map(() => new D.Vector2(-99, 0)) };
    himmel = new D.HemisphereLight('#fff', '#444', 2); sonne = new D.DirectionalLight('#fff', 2.5); sonne.position.set(CX - 7, 15, CZ + 8); sonne.target.position.set(CX, 0, CZ); sonne.shadow.mapSize.set(2048, 2048); Object.assign(sonne.shadow.camera, { left: -20, right: 20, top: 16, bottom: -16, near: 1, far: 50 }); sonne.shadow.bias = -0.001; sonne.shadow.normalBias = 0.03;
    szene.add(himmel, sonne, sonne.target); ({ funke, stauben } = K.staub(szene));
    const flach = new D.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), ring = new D.RingGeometry(0.62, 0.74, 36).rotateX(-Math.PI / 2), scheibe = new D.CircleGeometry(0.62, 32).rotateX(-Math.PI / 2), kristall = new D.CylinderGeometry(0, 0.24, 0.38, 4), unten = new D.CylinderGeometry(0.24, 0, 0.3, 4); kristall.translate(0, 0.19, 0); unten.translate(0, -0.15, 0);
    const kg = D.mergeGeometries([bemalt(kristall, '#a63dff'), bemalt(unten, '#5a14e0')]); kg.computeVertexNormals();
    teil = {
      helden: root.Helden3D.map(q => ({ g: q.g, r: K.figur(q.r, 0), k: K.figur(q.k, 0), al: K.figur(q.al, 0), ar: K.figur(q.ar, 0), bl: K.figur(q.bl, 0), br: K.figur(q.br, 0) })), stoff: new D.MeshLambertMaterial({ vertexColors: true, side: 2 }),
      flach, ring, scheibe, kristall: kg, kristallStoff: new D.MeshPhongMaterial({ vertexColors: true, emissive: '#8a1fff', emissiveIntensity: 0.9, shininess: 90, flatShading: true }), kugel: new D.SphereGeometry(1, 18, 12), bogen: new D.RingGeometry(0.86, 1, 40, 1, 0, 4.2).rotateX(-Math.PI / 2), wellenring: new D.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2),
      bombe: new D.MeshPhongMaterial({ color: '#2a2340', shininess: 90, specular: '#aaaaff' }), bolzen: new D.BoxGeometry(0.62, 0.09, 0.09), bolzenStoff: new D.MeshBasicMaterial({ color: farbe('#ffd23d', 2) }), strahl: new D.BoxGeometry(2.4, 0.22, 0.22), strahlStoff: new D.MeshBasicMaterial({ color: farbe('#28e7ff', 2.2) }), heilStoff: new D.MeshBasicMaterial({ color: farbe('#4dff9a', 1.8) }),
      sternStoff: new D.MeshPhongMaterial({ color: '#ffd23d', emissive: '#ff9a00', emissiveIntensity: 0.8, shininess: 90, flatShading: true }), torStoff: new D.MeshPhongMaterial({ color: '#ffb01f', emissive: '#7a3a00', shininess: 60 }), ballStoff: new D.MeshPhongMaterial({ map: K.bild(256, 128, g => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#ff6a1f'; for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { g.beginPath(); for (let a = 0; a < 5; a++) g.lineTo(i * 43 + (j % 2) * 21 + 20 + Math.cos(a * 1.257) * 12, 24 + j * 40 + Math.sin(a * 1.257) * 11); g.fill(); } }), shininess: 80, emissive: '#333333' }),
      kiste: new D.RoundedBoxGeometry(0.88, 0.84, 0.88, 2, 0.06), mauer: new D.RoundedBoxGeometry(0.98, 0.95, 0.98, 2, 0.08), dach: new D.RoundedBoxGeometry(1.04, 0.24, 1.04, 2, 0.08), band: new D.BoxGeometry(1.0, 0.05, 1.0),
      holz: K.bild(128, 128, g => { g.fillStyle = '#b8743a'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#8f5526'; for (const y of [30, 62, 94]) g.fillRect(14, y, 100, 4); g.strokeStyle = '#7a4219'; g.lineWidth = 18; g.strokeRect(6, 6, 116, 116); g.lineWidth = 13; g.beginPath(); g.moveTo(16, 16); g.lineTo(112, 112); g.stroke(); g.fillStyle = '#ffdf9a'; for (const x of [9, 119]) for (const y of [9, 119]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } })
    };
    for (const q of Object.values(teil)) { if (Array.isArray(q)) q.forEach(h => Object.values(h).forEach(x => K.bleibt.add(x))); else K.bleibt.add(q); }
  }
  const sicht = { dateien: ['3d/helden.js'], bauen, neu() { if (welt) { szene.remove(welt.g); welt = null; } } };

  // ---------- Arena ----------
  /* Gras zum Verstecken: wiegt sich im Wind und wird um dich herum niedrig. Wächst es zur Halbzeit, wird es neu gebaut. */
  function saeen(rows, nr, g) {
    const st = STIL[nr]; let saat = 7 + nr; const rnd = () => (saat = saat * 16807 % 2147483647) / 2147483647, b = []; rows.forEach((z, j) => [...z].forEach((q, i) => { if (q === 'b') b.push([i + 0.5, j + 0.5]); }));
    const halm = new D.ConeGeometry(0.13, 1, 3, 2); halm.translate(0, 0.5, 0); halm.scale(1, 1, 0.6); const gras = new D.InstancedMesh(halm, new D.ShaderMaterial({ side: 2, uniforms: { t: uT, ich: uIch, a: { value: farbe(st.gras[0]) }, b: { value: farbe(st.gras[1]) }, hell: { value: nr === 1 ? 1 : 0.95 } },
      vertexShader: 'uniform float t;uniform vec2 ich[2];varying float hh;varying float s;void main(){hh=position.y;vec3 o=instanceMatrix[3].xyz;float d=min(distance(o.xz,ich[0]),distance(o.xz,ich[1]));vec4 q=instanceMatrix*vec4(position,1.);q.y*=mix(.42,1.,smoothstep(.75,1.6,d));q.x+=.16*hh*hh*sin(t*1.4+o.x*1.3+o.z);q.z+=.1*hh*hh;s=fract(o.x*7.3+o.z*3.1);gl_Position=projectionMatrix*viewMatrix*q;}',
      fragmentShader: `varying float hh,s;uniform vec3 a,b;uniform float hell;void main(){gl_FragColor=vec4(mix(a,b,smoothstep(.1,1.,hh))*(.8+.35*s)*hell,1.);${K.ENDE}` }), Math.max(1, b.length * GRAS)); let n = 0;
    for (let q = 0; q < GRAS; q++) for (const [x, z] of b) { d0.position.set(x + (rnd() - 0.5) * 1.02, 0, z + (rnd() - 0.5) * 1.02); d0.rotation.set((rnd() - 0.5) * 0.5, rnd() * 6, (rnd() - 0.5) * 0.5); d0.scale.set(1.3, 0.62 + rnd() * 0.42, 1.3); d0.updateMatrix(); gras.setMatrixAt(n++, d0.matrix); } gras.frustumCulled = false; g.add(gras);
    return { gras, halme: n, buesche: b.length };
  }
  function arena(rows, nr, runde, art, gut) {
    if (welt && welt.runde === runde && welt.nr === nr && welt.art === art) { if (welt.rows !== rows) fuellen(rows); return; }
    if (welt) { szene.remove(welt.g); weg(welt.g); } for (const id in schuesse) szene.remove(schuesse[id].o); schuesse = {};
    const st = STIL[nr], g = new D.Group(); let saat = 41 + nr; const rnd = () => (saat = saat * 16807 % 2147483647) / 2147483647; szene.add(g); szene.background = farbe(st.rand); szene.fog = new D.FogExp2(st.rand, 0.02 / FERN);
    himmel.color.set(st.oben); himmel.groundColor.set(st.unten); himmel.intensity = st.hell; sonne.color.set(st.sonne); sonne.intensity = st.sonn;
    const Z = 48, boden = K.bild(NX * Z, NY * Z, (c, w, h) => {
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { c.fillStyle = (i + j) % 2 ? st.a : st.b; c.fillRect(i * Z, j * Z, Z, Z); if (nr !== 1) { c.strokeStyle = '#ffffff10'; c.lineWidth = 2; c.strokeRect(i * Z + 2, j * Z + 2, Z - 4, Z - 4); } }
      for (let i = 0; i < 1500; i++) { c.fillStyle = rnd() < 0.5 ? '#ffffff12' : '#00000010'; c.beginPath(); c.ellipse(rnd() * w, rnd() * h, 2 + rnd() * 7, 2 + rnd() * 3, rnd() * 3, 0, 7); c.fill(); }
      if (nr === 1) for (let i = 0; i < 80; i++) { const x = rnd() * w, y = rnd() * h; c.fillStyle = ['#fff', '#ffe14d', '#ff8ab8'][i % 3]; for (let a = 0; a < 5; a++) { c.beginPath(); c.arc(x + Math.cos(a * 1.257) * 3, y + Math.sin(a * 1.257) * 3, 2.3, 0, 7); c.fill(); } c.fillStyle = '#ffb01f'; c.beginPath(); c.arc(x, y, 2, 0, 7); c.fill(); }
      if (nr === 2) for (let i = 0; i < 60; i++) { c.fillStyle = '#ffb01f30'; c.save(); c.translate(rnd() * w, i % 2 ? 6 : h - 6); c.rotate(0.7); c.fillRect(-14, -4, 28, 8); c.restore(); }
    });
    const bd = new D.Mesh(teil.flach, new D.MeshLambertMaterial({ map: boden })); bd.scale.set(NX, 1, NY); bd.position.set(NX / 2, 0, NY / 2); bd.receiveShadow = true; const au = new D.Mesh(teil.flach, new D.MeshLambertMaterial({ color: st.rand })); au.scale.set(150, 1, 150); au.position.set(CX, -0.03, CZ); g.add(bd, au);
    // Wasser
    const orte = { w: [] }; rows.forEach((z, j) => [...z].forEach((q, i) => { if (orte[q]) orte[q].push([i + 0.5, j + 0.5]); }));
    if (orte.w.length) g.add(new D.Mesh(D.mergeGeometries(orte.w.map(([x, z]) => teil.flach.clone().translate(x, 0.012, z))), new D.ShaderMaterial({ uniforms: { t: uT, a: { value: farbe(st.wasser[0]) }, b: { value: farbe(st.wasser[1]) } }, vertexShader: 'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 p;uniform float t;uniform vec3 a,b;void main(){vec2 q=p*3.;for(int i=0;i<3;i++)q+=.45*sin(q.yx*1.7+t*vec2(.6,.75)+float(i));float f=smoothstep(.93,.99,.5+.5*sin(q.x+q.y));gl_FragColor=vec4(mix(a,b,.4+.18*sin(q.x))+f*.3,1.);${K.ENDE}` })));
    // Mauern und Kisten
    const zahl = NX * NY, reihe = (geo, mat) => { const m = new D.InstancedMesh(geo, mat, zahl); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m; };
    const mauer = reihe(teil.mauer, new D.MeshLambertMaterial({ color: st.wand })), dach = reihe(teil.dach, new D.MeshPhongMaterial({ color: st.dach, shininess: 40, specular: '#444444' })), kiste = reihe(teil.kiste, new D.MeshLambertMaterial({ map: teil.holz })), band = st.band && reihe(teil.band, new D.MeshBasicMaterial({ color: farbe(st.band, 1.7) })); if (band) band.castShadow = false;
    // Zur Halbzeit öffnende Tore, Sterne, Ball, Fußballtore und Nebel
    const gatter = reihe(teil.mauer, teil.torStoff), sterne = new D.InstancedMesh(teil.kristall, teil.sternStoff, 24); sterne.castShadow = true; sterne.frustumCulled = false; g.add(sterne);
    const extra = {}; if (art === 'ball') {
      extra.ball = new D.Mesh(teil.kugel, teil.ballStoff); extra.ball.scale.setScalar(0.36); extra.ball.castShadow = true; g.add(extra.ball);
      for (const [x, t] of [[-0.55, 0], [NX + 0.55, 1]]) { const c = gut(t) ? Kristall.GUT : Kristall.BOES, l = [], T = Kristall.TOR, stab = (w, h, d, px, py, pz) => { const q = new D.BoxGeometry(w, h, d); q.translate(px, py, pz); l.push(q); }, v = x < 0 ? 0 : NX, hin = x < 0 ? -1.1 : NX + 1.1; for (const z of [CZ - T, CZ + T]) { stab(0.2, 1.9, 0.2, v, 0.95, z); stab(1.1, 0.12, 0.12, x, 1.8, z); } stab(0.2, 0.2, 2 * T + 0.2, v, 1.85, CZ); for (let i = 0; i <= 6; i++) stab(0.05, 1.8, 0.05, hin, 0.9, CZ - T + i * T / 3); for (let i = 1; i < 4; i++) stab(0.05, 0.05, 2 * T, hin, i * 0.5, CZ); g.add(new D.Mesh(D.mergeGeometries(l), new D.MeshBasicMaterial({ color: farbe(c, 1.3) }))); const bo = new D.Mesh(teil.flach, new D.MeshBasicMaterial({ color: farbe(c, 0.8), transparent: true, opacity: 0.45, depthWrite: false })); bo.scale.set(2.4, 1, 2 * T); bo.position.set(x < 0 ? 0.1 : NX - 0.1, 0.02, CZ); g.add(bo); }
    }
    if (art === 'solo') { extra.nebel = new D.Mesh(teil.flach, new D.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { t: uT, r: { value: 99 } }, vertexShader: 'varying vec2 p;void main(){vec4 q=modelMatrix*vec4(position,1.);p=q.xz;gl_Position=projectionMatrix*viewMatrix*q;}', fragmentShader: `varying vec2 p;uniform float t,r;void main(){vec2 q=p-vec2(${CX}.,${CZ});float d=length(q)-r;if(d<0.)discard;float n=.5+.25*sin(p.x*1.1+t*.5+sin(p.y*.9))+.25*sin(p.y*1.3-t*.4+sin(p.x*.7));gl_FragColor=vec4(mix(vec3(.2,.03,.4),vec3(.55,.14,.85),n)+(1.-smoothstep(0.,.35,d))*vec3(.6,.3,.7),smoothstep(0.,1.2,d)*(.5+.22*n)+(1.-smoothstep(0.,.35,d))*.5);${K.ENDE}` })); extra.nebel.scale.set(80, 1, 60); extra.nebel.position.set(CX, 0.05, CZ); extra.nebel.renderOrder = 9; g.add(extra.nebel); }
    // Kristallmine
    const wall = new D.Mesh(new D.TorusGeometry(0.95, 0.2, 8, 26).rotateX(Math.PI / 2), new D.MeshLambertMaterial({ color: ['#6a50e0', '#d8c0a0', '#a86a50'][nr], flatShading: true })), glut = new D.Mesh(new D.CircleGeometry(0.9, 28).rotateX(-Math.PI / 2), new D.MeshBasicMaterial({ color: '#7a2ae8' })); wall.position.set(CX, 0.1, CZ); wall.castShadow = wall.receiveShadow = true; glut.position.set(CX, 0.05, CZ); if (art === 'kristall') g.add(wall, glut);
    const steine = new D.InstancedMesh(teil.kristall, teil.kristallStoff, 44); steine.castShadow = true; steine.frustumCulled = false; g.add(steine);
    // Umgebung, steht still
    const fest = [], leucht = []; for (let q = 0; q < 210; q++) {
      const a = rnd() * 6.283, x = CX + Math.cos(a) * (CX + 2.4 + rnd() * 9), z = CZ + Math.sin(a) * (CZ + 2.3 + rnd() * 8); if (Math.abs(x - CX) < CX + 1.4 && Math.abs(z - CZ) < CZ + 1.3 || z > NY + 0.6) continue; const klotz = (geo, c, px, py, pz, l) => { geo.translate(px, py, pz); l.push(bemalt(geo, c)); };
      if (nr === 0) { const h = 1 + rnd() * 3.4, b = 1 + rnd(), c = farbe(['#28e7ff', '#ff3dc8', '#a56bff'][q % 3], 0.4 + rnd() * 0.9); klotz(new D.BoxGeometry(b, h, b), '#1c1444', x, h / 2, z, fest); for (let y = 0.4; y < h; y += 0.55) klotz(new D.BoxGeometry(b + 0.03, 0.1, b + 0.03), c, x, y, z, leucht); }
      if (nr === 1) { const y = 0.9 + rnd() * 1.1; klotz(new D.CylinderGeometry(0.16, 0.24, y, 6), '#7a4a28', x, y / 2, z, fest); for (let i = 0; i < 3; i++) klotz(new D.SphereGeometry(0.65 + rnd() * 0.4, 7, 5), ['#2f9a48', '#3fb556', '#258040'][i], x + (rnd() - 0.5) * 1.1, y + 0.3 + rnd() * 0.7, z + (rnd() - 0.5) * 1.1, fest); }
      if (nr === 2) { const h = 1 + rnd() * 3; if (q % 3) klotz(new D.BoxGeometry(1.2, h * 0.6, 1.2), ['#5a2f2c', '#6e3a30'][q % 2], x, h * 0.3, z, fest); else { klotz(new D.CylinderGeometry(0.4, 0.55, h + 1, 10), '#7a4a40', x, (h + 1) / 2, z, fest); klotz(new D.CylinderGeometry(0.46, 0.46, 0.25, 10), farbe('#ff8a2a', 1.2), x, h + 0.9, z, leucht); } }
    }
    const um = new D.Mesh(D.mergeGeometries(fest), new D.MeshLambertMaterial({ vertexColors: true, flatShading: nr === 1 })); um.castShadow = true; g.add(um); if (leucht.length) g.add(new D.Mesh(D.mergeGeometries(leucht), new D.MeshBasicMaterial({ vertexColors: true })));
    welt = { g, nr, runde, art, extra, gatter, sterne, mauer, dach, kiste, band, steine, pop: {} }; fuellen(rows);
  }
  function fuellen(rows) {
    const alt = welt.rows; welt.rows = rows; let a = 0, b = 0, tore = 0; const zahl = l => l ? l.join('').split('b').length : 0; if (zahl(alt) !== zahl(rows)) { if (welt.gras) { welt.g.remove(welt.gras); weg(welt.gras); } Object.assign(welt, saeen(rows, welt.nr, welt.g)); }
    const { mauer, dach, kiste, band } = welt; d0.rotation.set(0, 0, 0); d0.scale.set(1, 1, 1);
    const setz = (m, i, x, y, z) => { d0.position.set(x, y, z); d0.updateMatrix(); m.setMatrixAt(i, d0.matrix); };
    rows.forEach((r, j) => [...r].forEach((q, i) => { const x = i + 0.5, z = j + 0.5; if (q === '#') { setz(mauer, a, x, 0.47, z); if (band) setz(band, a, x, 0.82, z); setz(dach, a++, x, 0.98, z); } if (q === 't') { setz(welt.gatter, tore++, x, 0.47, z); } if (q === 'k') { d0.rotation.y = ((i * 7 + j * 3) % 5 - 2) * 0.05; setz(kiste, b++, x, 0.42, z); d0.rotation.y = 0; } }));
    mauer.count = dach.count = a; if (band) band.count = a; kiste.count = b; welt.gatter.count = tore; for (const m of [mauer, dach, kiste, band, welt.gatter]) if (m) m.instanceMatrix.needsUpdate = true;
  }

  // ---------- Helden ----------
  function held(nr, col) {
    const H = teil.helden[nr], g = new D.Group(), fig = new D.Group(), o = { g, fig, nr, col, gang: 0, schwung: 9, wurf: 9, treffer: 9 };
    for (const k of ['r', 'k', 'al', 'ar', 'bl', 'br']) { const m = o[k] = new D.Mesh(H[k], teil.stoff); m.position.set(...H.g[k]); m.castShadow = true; m.receiveShadow = true; fig.add(m); } fig.scale.setScalar(0.76); g.add(fig);
    if (nr === 2) { const b = o.bombe = new D.Mesh(teil.kugel, teil.bombe); b.scale.setScalar(0.27); b.position.set(-0.05, -0.5, 0.3); b.castShadow = true; o.ar.add(b); }
    const matt = (geo, k, op) => { const m = new D.Mesh(geo, new D.MeshBasicMaterial({ color: farbe(col, k), transparent: true, opacity: op, depthWrite: false })); m.position.y = 0.03; g.add(m); return m; }; o.ring = matt(teil.ring, 1, 0.95); o.boden = matt(teil.scheibe, 1, 0.25);
    o.dunkel = new D.Mesh(teil.flach, new D.MeshBasicMaterial({ map: K.punkt, color: '#000', transparent: true, opacity: 0.6, depthWrite: false })); o.dunkel.scale.set(1.5, 1, 1.5); o.dunkel.position.y = 0.025; g.add(o.dunkel);
    o.blase = new D.Mesh(teil.kugel, new D.MeshPhongMaterial({ color: '#28e7ff', emissive: '#28e7ff', emissiveIntensity: 0.4, transparent: true, opacity: 0.25, depthWrite: false })); o.blase.scale.setScalar(1.05); o.blase.position.y = 0.85; g.add(o.blase);
    if (nr === 0) { o.bogen = [0, 1, 2].map(i => { const m = new D.Mesh(teil.bogen, new D.MeshBasicMaterial({ color: farbe(i % 2 ? '#f6ffd0' : '#c6ff3d', 1.4), transparent: true, opacity: 0, side: 2, depthWrite: false })); m.scale.setScalar(2.1 - i * 0.35); m.position.y = 0.55 + i * 0.15; g.add(m); return m; }); }
    szene.add(g); return o;
  }
  function bewegen(p, o, dt, t) {
    const [, x, z, a, , , , mun, , fl] = p, v = dt ? Math.min(9, Math.hypot(x - (o.x === undefined ? x : o.x), z - (o.z === undefined ? z : o.z)) / dt) : 0; o.x = x; o.z = z; o.v = (o.v || 0) + (v - (o.v || 0)) * Math.min(1, dt * 12); o.gang += o.v * dt * 2.7; o.schwung += dt; o.wurf += dt; o.treffer += dt;
    const lauf = Math.min(1, o.v / 3), s = Math.sin(o.gang) * lauf, arm = Math.max(0, 1 - o.wurf / 0.45), dash = fl & 8;
    o.g.position.set(x, 0, z); o.g.visible = true; o.fig.rotation.set(dash ? 0.5 : 0.08 * lauf, Math.PI / 2 - a, 0, 'YXZ'); o.fig.position.y = Math.abs(Math.cos(o.gang)) * 0.06 * lauf + Math.sin(t / 420 + p[0]) * 0.008;
    o.bl.rotation.x = s * 0.85; o.br.rotation.x = -s * 0.85; o.al.rotation.x = -s * 0.7; o.ar.rotation.x = (o.nr === 1 ? -0.5 : 0) + s * 0.6 - arm * 1.5; o.k.rotation.y = Math.sin(t / 900 + p[0] * 2) * 0.12 * (1 - lauf);
    if (o.nr === 0) { const w = o.schwung / 0.36, an = w < 1; if (an) { o.fig.rotation.y += w * 6.283; o.ar.rotation.x = -1.4; o.al.rotation.x = -1.2; } o.bogen.forEach((m, i) => { m.visible = an; m.rotation.y = -w * 7 - i * 0.6; m.material.opacity = an ? 0.7 * (1 - w) : 0; }); }
    if (o.bombe) o.bombe.visible = mun >= 10; const q = o.treffer < 0.12 ? 1.1 : 1; o.fig.scale.setScalar(0.76 * q); o.blase.visible = !!(fl & 4); o.dunkel.visible = Raum3D.stufe < 2;
    if (dash) for (let i = 0; i < 3; i++) funke(x + zuf(0.6), 0.3 + Math.random(), z + zuf(0.6), '#c6ff3d', 0.5, 0.3);
  }

  // ---------- Schüsse ----------
  function flug(b, dt, t, gut) {
    const [n, x, z, a, art, team, tx, tz, k] = b; let q = schuesse[n];
    if (!q) {
      const o = new D.Group(); q = schuesse[n] = { o }; szene.add(o);
      if (art === 0) o.add(new D.Mesh(teil.bolzen, teil.bolzenStoff)); if (art === 1) { const m = new D.Mesh(teil.kugel, teil.heilStoff); m.scale.setScalar(0.14); o.add(m); } if (art === 2) o.add(new D.Mesh(teil.strahl, teil.strahlStoff));
      if (art === 5) { const m = q.m = new D.Group(); for (const [x, y] of [[0, 0.2], [-0.18, -0.1], [0.18, -0.1]]) { const e = new D.Mesh(teil.kristall, teil.kristallStoff); e.position.set(x, y, 0); e.castShadow = true; m.add(e); } o.add(m); }
      else if (art > 2) { const m = q.m = new D.Mesh(teil.kugel, teil.bombe), c = gut(team) ? Kristall.GUT : Kristall.BOES; m.scale.setScalar(art === 4 ? 0.5 : 0.27); m.castShadow = true; o.add(m); const r = art === 4 ? 2.9 : 1.55; q.ziel = [[teil.wellenring, 1, 0.95], [teil.scheibe, 1, 0.22]].map(([geo, l, op], i) => { const z0 = new D.Mesh(geo, new D.MeshBasicMaterial({ color: farbe(c, l), transparent: true, opacity: op, depthWrite: false })); z0.scale.setScalar(i ? r / 0.62 : r); z0.position.set(tx, 0.035 + i * 0.004, tz); o.add(z0); return z0; }); }
    }
    q.da = t; if (art === 5) { const h = 1 + 5 * k * (1 - k); q.m.position.set(x, h, z); q.m.rotation.y = t / 90; funke(x, h, z, '#b06bff', 0.7); return; }
    if (art > 2) { const h = 0.8 * (1 - k) + 4 * k * (1 - k) * (art === 4 ? 3.4 : 2.4) + 0.2; q.m.position.set(x, h, z); funke(x + zuf(0.1), h + (art === 4 ? 0.55 : 0.32), z, '#ffb01f', 0.4); if (dt) funke(x, h, z, '#8a7ab0', 0.3, 0.3); return; }
    q.o.position.set(x, 0.85, z); q.o.rotation.y = -a; funke(x, 0.85, z, ['#ffb01f', '#4dff9a', '#28e7ff'][art], [0.8, 0.9, 1.6][art]); if (dt) for (let i = 1; i < 3; i++) funke(x - Math.cos(a) * i * 0.2, 0.85 + (art === 1 ? zuf(0.3) : 0), z - Math.sin(a) * i * 0.2, ['#ff7a1f', '#4dff9a', '#28e7ff'][art], [0.35, 0.35, 0.6][art], 0.22);
  }
  function welle(x, z, r, c) { const m = new D.Mesh(teil.wellenring, new D.MeshBasicMaterial({ color: farbe(c, 1.6), transparent: true, depthWrite: false, side: 2 })); m.position.set(x, 0.12, z); szene.add(m); wellen.push({ m, r, t: 0 }); }

  function ereignis(e) {
    if (!K || !K.R || !laeuft) return; const [k, x, y, id, w] = e, o = leute[id];
    if (k === 'axt' && o) o.schwung = 0; if (['shot', 'wurf', 'zauber'].includes(k) && o) o.wurf = 0;
    if (k === 'super' && o) { o.wurf = 0; if (w === 0) o.schwung = 9; welle(x, y, 1.6, '#ffb01f'); }
    if (k === 'hit') { if (o) o.treffer = 0; for (let i = 0; i < 7; i++) funke(x, 0.9, y, '#fff2c0', 0.22, 0.3, zuf(6), Math.random() * 4, zuf(6), 9); }
    if (k === 'boom') { const r = id; for (let i = 0; i < 26 + r * 10; i++) funke(x + zuf(r), 0.4, y + zuf(r), ['#ffe08a', '#ffb01f', '#ff5a1f', '#8a6a90'][i % 4], (i % 3 ? 0.4 : 0.95) * (0.7 + r * 0.3), 0.3 + Math.random() * 0.45, zuf(4 + r * 2.5), Math.random() * 5, zuf(4 + r * 2.5), 7); welle(x, y, r, '#ffb01f'); }
    if (k === 'bruch' || k === 'clang') { const c = id ? STIL[welt ? welt.nr : 0].dach : '#d8944a'; for (let i = 0; i < (k === 'bruch' ? 22 : 7); i++) funke(x + zuf(0.8), 0.3 + Math.random() * 0.8, y + zuf(0.8), c, 0.28, 0.5, zuf(5), 1 + Math.random() * 4, zuf(5), 11); }
    if (k === 'team') { for (const [a, b] of [[e[1], e[2]], [e[3], e[4]]]) { welle(a, b, 4.4, '#ffb01f'); welle(a, b, 3, '#fff6c0'); for (let i = 0; i < 46; i++) { const w = i * 0.1366; funke(a, 0.6, b, ['#ffe08a', '#ffb01f', '#ffffff'][i % 3], 0.6, 0.6, Math.cos(w) * 9, 1 + Math.random() * 3, Math.sin(w) * 9, 4); } } }
    if (k === 'tor') for (let i = 0; i < 70; i++) funke(x, 1 + Math.random(), y + zuf(3), ['#38f08a', '#ffb01f', '#28e7ff', '#ff3d81'][i % 4], 0.4, 1, zuf(9), 3 + Math.random() * 5, zuf(9), 9);
    if (k === 'stern') for (let i = 0; i < 14; i++) funke(x, 0.6, y, '#ffd23d', 0.35, 0.5, zuf(4), 1 + Math.random() * 3, zuf(4), 5);
    if (k === 'heil') for (let i = 0; i < 12; i++) funke(x + zuf(0.9), 0.3 + Math.random(), y + zuf(0.9), '#4dff9a', 0.3, 0.6, 0, 1.6, 0);
    if (k === 'pick') for (let i = 0; i < 10; i++) funke(x, 0.6, y, '#c08aff', 0.28, 0.4, zuf(3), 1 + Math.random() * 3, zuf(3), 5);
  }

  /* o: { rows, nr, runde, s, me, blick [x, y], sieht(p), gut(team), t, cw, ch } */
  function zeichne(o) {
    const { s, t } = o, dt = Math.min(0.1, (t - (alt || t)) / 1000); if (alt) K.messen(t - alt); alt = t; arena(o.rows, o.nr, o.runde, o.art, o.gut); K.anpassen(szene, cam, sonne, o.cw, o.ch); const st = STIL[o.nr]; uT.value = t / 1000 % 1000;
    welt.gras.count = Math.round(welt.halme * (Raum3D.stufe ? 1 : 0.6) / Math.max(1, welt.buesche)) * welt.buesche;
    const da = new Set(); uIch.value.forEach(q => q.set(-99, 0)); let w = 0;
    for (const p of s.p) {
      const id = p[0], col = o.gut(o.team(id)) ? Kristall.GUT : Kristall.BOES; let q = leute[id]; if (q && (q.nr !== p[4] || q.col !== col)) { szene.remove(q.g); weg(q.g); q = null; } if (!q) q = leute[id] = held(p[4], col); da.add(String(id));
      if (p[9] & 16 && !(p[9] & 64)) for (let i = 0; i < 2; i++) funke(p[1] + Math.sin(t / 500 + i * 3) * 0.8, 1.1 + 0.4 * Math.sin(t / 380 + i * 2), p[2] + Math.cos(t / 610 + i * 2) * 0.7, '#f0ff6a', 0.4, 0.5, 0, 0.5, 0);
      if (p[9] & 64 || !o.sieht(p)) { q.g.visible = false; q.x = undefined; continue; } bewegen(p, q, dt, t); q.ring.scale.setScalar(p === o.me ? 1.12 : 1); if (p[9] & 1 && o.gut(o.team(id)) && w < 2) uIch.value[w++].set(p[1], p[2]);
      if (p[8] >= 100 && Math.random() < 0.25) funke(p[1] + zuf(1), 0.1, p[2] + zuf(1), '#ffb01f', 0.22, 0.7, 0, 1.8, 0);
    }
    for (const id in leute) if (!da.has(id)) { szene.remove(leute[id].g); weg(leute[id].g); delete leute[id]; }
    for (const b of s.b) flug(b, dt, t, o.gut); for (const n in schuesse) if (schuesse[n].da !== t) { szene.remove(schuesse[n].o); weg(schuesse[n].o); delete schuesse[n]; }
    // Kristalle: drei wachsen in der Mine, die anderen liegen herum
    let n = 0; const stein = (x, y, z, k, dreh) => { if (n > 43) return; d0.position.set(x, y, z); d0.rotation.set(0, dreh, 0); d0.scale.setScalar(k); d0.updateMatrix(); welt.steine.setMatrixAt(n++, d0.matrix); };
    if (o.art === 'kristall') { stein(CX, 0.75, CZ, 1.7, 0.4); stein(CX - 0.45, 0.45, CZ + 0.2, 1.1, 1.2); stein(CX + 0.45, 0.45, CZ + 0.15, 1.2, 2); funke(CX, 0.6, CZ, '#8a3dff', 2); }
    const jetzt = {}; for (const [id, x, z] of s.g) { const p = jetzt[id] = welt.pop[id] === undefined ? 0 : Math.min(1, welt.pop[id] + dt * 2.6), k = Math.hypot(x - CX, z - CZ) < 4 && p < 1 ? p : 1; stein(CX + (x - CX) * k, 0.5 + Math.sin(k * 3.14) * 1.6 * (k < 1) + 0.06 * Math.sin(t / 400 + id), CZ + (z - CZ) * k, 0.4 + 0.65 * p, t / 900 + id); funke(x, 0.5, z, '#8a3dff', 0.95 * p); } welt.pop = jetzt; welt.steine.count = n; welt.steine.instanceMatrix.needsUpdate = true;
    s.o.slice(0, 24).forEach(([id, x, z], i) => { d0.position.set(x, 0.62 + 0.08 * Math.sin(t / 350 + id), z); d0.rotation.set(0, t / 700 + id, 0); d0.scale.setScalar(1.25); d0.updateMatrix(); welt.sterne.setMatrixAt(i, d0.matrix); funke(x, 0.6, z, '#ffb01f', 1.1); }); welt.sterne.count = Math.min(24, s.o.length); welt.sterne.instanceMatrix.needsUpdate = true; const X = welt.extra;
    if (X.ball) { const b = X.ball, dx = s.bx - (b.px === undefined ? s.bx : b.px), dz = s.by - (b.pz === undefined ? s.by : b.pz); b.px = s.bx; b.pz = s.by; b.position.set(s.bx, 0.38, s.by); b.rotation.z -= dx * 2.6; b.rotation.x += dz * 2.6; if (Math.hypot(dx, dz) > 0.12) funke(s.bx, 0.4, s.by, '#ffb01f', 0.6, 0.25); }
    if (X.nebel) { X.nebel.material.uniforms.r.value = s.r; X.nebel.visible = s.r < 21; }
    // Heilkreise und Druckwellen
    welt.kreise = welt.kreise || []; while (welt.kreise.length < s.z.length) { const m = new D.Group(); for (const [geo, k, op, q] of [[teil.wellenring, 1, 0.8, 1], [teil.scheibe, 1, 0.2, 1 / 0.62]]) { const r = new D.Mesh(geo, new D.MeshBasicMaterial({ color: farbe('#1fe07a', k), transparent: true, opacity: op, depthWrite: false })); r.scale.setScalar(q); m.add(r); } welt.g.add(m); welt.kreise.push(m); }
    welt.kreise.forEach((m, i) => { const z = s.z[i]; m.visible = !!z; if (!z) return; m.position.set(z[0], 0.04, z[1]); m.scale.set(z[2], 1, z[2]); if (Math.random() < 0.5) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * z[2]; funke(z[0] + Math.cos(a) * r, 0.1, z[1] + Math.sin(a) * r, '#4dff9a', 0.3, 0.9, 0, 1.6, 0); } });
    wellen = wellen.filter(q => { q.t += dt / 0.4; const k = Math.min(1, q.t); q.m.scale.setScalar(q.r * (0.3 + 0.9 * Math.sqrt(k))); q.m.material.opacity = 0.9 * (1 - k); if (k < 1) return true; szene.remove(q.m); q.m.material.dispose(); return false; });
    // Kamera: ruhig, hält am Spielfeldrand an. Zu sehen sind 7,9 Felder nach hinten, 4,6 nach vorn und halb zu jeder Seite, alles mal FERN
    const [bx, bz] = o.blick, grenz = (v, a, b) => Math.max(a, Math.min(b, v)), rx = Math.max(0, CX + 1.5 - 4.3 * FERN * cam.aspect), z = grenz(bz, 7.9 * FERN - 6.5, NY + 0.6 - 4.6 * FERN);
    // In den Ecken geht es weiter mit, damit du nie aus dem Bild oder unter die Knöpfe gerätst
    const r = 0.277 * cam.aspect * (15.4 * FERN + 0.68 * (z - bz)) * (0.85 - 0.37 * grenz((bz - z + 2) / 5, 0, 1)), x = grenz(grenz(bx, CX - rx, CX + rx), bx - r, bx + r);
    if (!kam || kam.runde !== o.runde) kam = { x, z, runde: o.runde }; const e = 1 - Math.exp(-dt * 4); kam.x += (x - kam.x) * e; kam.z += (z - kam.z) * e;
    cam.position.set(kam.x, 11.4 * FERN, kam.z + 10.4 * FERN); cam.lookAt(kam.x, 0.2 * FERN, kam.z + 0.1 * FERN); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    stauben(dt, cam); K.zeig(szene, cam, dt, st.licht, st.glanz);
  }
  root.Kristall3D = { start(el) { laeuft = true; kam = null; alt = null; if (welt) { szene.remove(welt.g); weg(welt.g); welt = null; } Raum3D.start(el, sicht); }, stop() { laeuft = false; Raum3D.stop(); }, bereit: () => Raum3D.bereit(sicht), zeichne, ereignis, ort: (...a) => K.ort(cam, ...a), get kaputt() { return Raum3D.kaputt; } };
})(window);
