/* Turbo-Karts in 3D: Werkzeug in raum3d.js. Ohne 3D (altes Handy) zeichnet kart.js weiter von oben. */
(function (root) {
  'use strict';
  /* c: Farben der Bauten von unten nach oben, dicht: Nebel, kerb: Farbe der Randsteine */
  const STIL = [
    { fog: '#2a0f52', dicht: 0.017, c: ['#28e7ff', '#8a4dff', '#ff3d81'], kante: '#28e7ff', weg: '#241c44', licht: '#ff8ad8', oben: '#b8a8ff', unten: '#40306a', hell: 2.2, kerb: '#ff2f6a' },
    { fog: '#6fb0e6', dicht: 0.011, c: ['#2f8cff', '#7fe0ff', '#ffffff'], kante: '#ffffff', weg: '#6aa9d8', licht: '#fff0d8', oben: '#cfe4ff', unten: '#3a4a9a', hell: 1.35, kerb: '#2f7bff' },
    { fog: '#5a1408', dicht: 0.018, c: ['#ff3a0a', '#ff8a1f', '#ffe066'], kante: '#ffb01f', weg: '#3a2a30', licht: '#ffb070', oben: '#ffc8a8', unten: '#ff5a1f', hell: 2, kerb: '#ff5a1f' },
    { fog: '#0a0524', dicht: 0.009, c: ['#a56bff', '#ff3dc8', '#28e7ff'], kante: '#ff7af0', weg: '#2c1f66', licht: '#c8b8ff', oben: '#b8a8ff', unten: '#40306a', hell: 2.2, kerb: '#a56bff' }
  ];
  // Himmel je Strecke; a = Himmelsrichtung, y = Höhe. Wird einmal in ein Bild gerechnet.
  const HIMMEL = [
    `c=mix(vec3(.75,.12,.42),vec3(.05,.02,.2),smoothstep(0.,.42,y));vec2 q=vec2(abs(a-.35)<1.6?sin(a-.35):9.,y-.17);float R=length(q)/.2;float str=step(.32,fract(q.y*26.))+step(.03,q.y);c=mix(c,mix(vec3(1.,.15,.5),vec3(1.,.8,.25),smoothstep(-.18,.18,q.y))*1.25,smoothstep(1.,.97,R)*clamp(str,0.,1.));c+=vec3(1.,.25,.5)*.3*exp(-R*1.3);c+=st*smoothstep(.15,.5,y);`,
    `c=mix(vec3(.62,.85,1.),vec3(.1,.34,.78),smoothstep(0.,.55,y));float k=n(vec2(a*5.,y*3.));c+=vec3(.2,1.,.65)*.5*smoothstep(.45,.9,k)*smoothstep(.1,.3,y)*smoothstep(.85,.4,y);float mt=.07+.1*n(vec2(a*7.,1.))+.05*n(vec2(a*23.,4.));c=mix(c,mix(vec3(.45,.68,.93),vec3(.95,.98,1.),smoothstep(mt-.05,mt,y)),smoothstep(mt+.004,mt,y));`,
    `c=mix(vec3(1.,.32,.06),vec3(.1,.02,.05),smoothstep(-.02,.4,y));c+=vec3(.5,.12,.02)*smoothstep(.4,.9,n(vec2(a*6.,y*9.)))*smoothstep(.6,.1,y);float x=abs(a-.3);float mt=min(.42-x*.75+.03*n(vec2(a*30.,2.)),.31);c=mix(c,vec3(.09,.03,.05),smoothstep(mt+.004,mt,y));float l=smoothstep(.02,.0,abs(a-.3+.05*sin(y*26.)))+smoothstep(.016,.0,abs(a-.42-.06*sin(y*20.)));c+=vec3(1.4,.4,.05)*l*step(y,mt)*.9;c+=vec3(1.5,.5,.1)*exp(-length(vec2(a-.3,y-.36))*11.);`,
    `c=mix(vec3(.12,.03,.3),vec3(.01,.01,.06),smoothstep(-.3,.6,y));c+=vec3(.6,.1,.6)*.6*pow(n(vec2(a*3.,y*4.))*n(vec2(a*7.+3.,y*9.)),1.3);c+=vec3(.05,.35,.7)*.5*pow(n(vec2(a*4.+9.,y*5.)),3.);c+=st*1.3;`
  ];
  // Aussehen der Bauten: l = Ort im Körper, H/mx = Höhe jetzt/höchstens, ak = wie wach, g = Farbe nach Höhe
  const BAU = [
    `float u=abs(l.x)>.4995?l.z:l.x;vec3 body=vec3(.05,.03,.13)*(.5+li);if(N.y>.5){vec2 e=abs(l.xz);c=body+g*smoothstep(.41,.44,max(e.x,e.y))*(1.+2.*ak);}else{float s=fract(y/.62),fl=floor(y/.62),a=step(.2,s)*step(s,.78),sp=floor(I.w*3.+1.5),q=fract((u+.5)*sp);a*=step(.1,q)*step(q,.9)*step(abs(u),.45);float an=step(.3,h(vec2(fl,floor((u+.5)*sp)+I.w*50.)));c=body+g*g*a*(.05+.1*an+ak*(.18+1.15*an)+step(H-1.3,y)*ak*1.5);c+=g*g*smoothstep(.47,.5,abs(u))*(.3+1.1*ak);}`,
    `float f=pow(1.-max(dot(N,V),0.),2.);c=mix(g*g*.5,vec3(.5,.8,1.),.12)*(.35+.8*li)+vec3(.8,.95,1.)*f*.8+g*ak*.35;c+=vec3(1.)*pow(max(dot(reflect(-V,N),normalize(vec3(.4,.75,.35))),0.),24.)*.8;`,
    `vec2 p=vec2(atan(l.z,l.x)*2.,y*.8);float s=abs(fract(y*.55+.25*sin(p.x*3.+I.y*9.))-.5);float cr=smoothstep(.42,.5,s)+smoothstep(.93,1.,sin(p.x*4.+sin(y*1.7+I.y)*1.4));c=vec3(.07,.035,.045)*(.25+li)+g*g*cr*(.35+1.3*ak);if(N.y>.5)c=vec3(1.5,.45,.05)*(.4+ak);c+=vec3(.9,.25,.03)*exp(-y*.9);`,
    `c=g*g*(.12+.45*li)+g*pow(1.-max(dot(N,V),0.),2.)*.35;if(N.y>.5)c=g*g*(.35+.9*ak);`
  ];
  const BODEN = [
    `c=vec3(.012,.006,.035);vec2 q=abs(fract(p/2.)-.5),f=fwidth(p/2.);c+=vec3(.55,.12,.95)*max(smoothstep(.5-f.x*1.6,.5,q.x),smoothstep(.5-f.y*1.6,.5,q.y))*(.35+1.1*b);`,
    `c=mix(vec3(.2,.45,.8),vec3(.72,.86,1.),n(p*.5)*.6+n(p*2.)*.3);c+=.25*step(.985,h(floor(p*9.)));`,
    `float k=n(p*.35+vec2(t*.12,0.))+.5*n(p*1.1-vec2(0.,t*.2)),v=abs(k-.75);c=mix(vec3(1.9,.75,.08),vec3(.55,.05,.01),smoothstep(0.,.3,v));c=mix(c,vec3(.06,.015,.02),smoothstep(.22,.34,v)*.92);c*=.75+.5*b;`
  ];
  /* Reihen neben der Straße: [Abstand, Breite, kleinste und größte Höhe] */
  const REIHEN = [[1.35, 1.7, 1.2, 3.2], [4.1, 2.4, 4, 8], [7.6, 3.4, 8, 15], [12.5, 5, 12, 22]];
  let D, K, szene, cam, sonne, himmelslicht, welt, laeuft = false, alt = null, karts = {}, uT, uB, kamera = null, farbe, glatt, bild, bemalt, figur, weg, funke, stauben;
  const V = (...a) => new D.Vector3(...a);
  function bauen(k) {
    K = k; D = K.D; ({ farbe, glatt, bild, bemalt, figur, weg } = K); szene = new D.Scene(); cam = new D.PerspectiveCamera(62, 2, 0.1, 400); uT = { value: 0 }; uB = { value: 0 };
    himmelslicht = new D.HemisphereLight('#fff', '#444', 2); sonne = new D.DirectionalLight('#fff', 2.6); sonne.shadow.mapSize.set(1024, 1024); Object.assign(sonne.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 }); sonne.shadow.bias = -0.002; sonne.shadow.normalBias = 0.03;
    szene.add(himmelslicht, sonne, sonne.target); ({ funke, stauben } = K.staub(szene)); teile();
  }
  const sicht = { dateien: ['3d/fahrer.js'], bauen, neu() { if (welt) szene.remove(welt.g); welt = null; } };

  // ---------- Bausteine ----------
  let teil = null;
  function teile() {
    const lack = [], rest = [], rb = (w, h, d, x, y, z, c, ra = 0.09) => { const g = new D.RoundedBoxGeometry(w, h, d, 2, Math.min(ra, w / 2.01, h / 2.01, d / 2.01)); g.translate(x, y, z); (c ? rest : lack).push(bemalt(g, c || '#fff')); }, dk = '#1a1730', ch = '#c8cce8';
    rb(1.75, 0.2, 0.8, 0, 0.24, 0, dk); rb(0.62, 0.3, 0.62, 0.68, 0.36, 0, 0, 0.14); rb(0.5, 0.16, 0.96, 0.95, 0.24, 0, 0, 0.08); rb(0.8, 0.32, 0.2, -0.12, 0.4, 0.44, 0, 0.1); rb(0.8, 0.32, 0.2, -0.12, 0.4, -0.44, 0, 0.1); rb(0.2, 0.62, 0.62, -0.52, 0.62, 0, dk); rb(0.42, 0.3, 0.66, -0.76, 0.42, 0, ch, 0.08); rb(0.26, 0.06, 1.15, -0.92, 0.92, 0, 0, 0.03);
    for (const q of [-0.4, 0.4]) { rb(0.08, 0.42, 0.06, -0.9, 0.7, q, dk, 0.02); rb(0.1, 0.13, 0.2, 0.92, 0.42, q * 0.55, '#fffbe0', 0.04); const a = new D.CylinderGeometry(0.085, 0.07, 0.42, 10); a.rotateZ(Math.PI / 2.3); a.translate(-1, 0.5, q * 0.62); rest.push(bemalt(a, ch)); }
    const lr = new D.TorusGeometry(0.17, 0.035, 6, 14); lr.rotateX(-0.5); lr.rotateY(Math.PI / 2); lr.translate(0.3, 0.7, 0); rest.push(bemalt(lr, dk));
    const rad = (ra, b) => { const a = new D.CylinderGeometry(ra, ra, b, 18), f = new D.CylinderGeometry(ra * 0.55, ra * 0.55, b + 0.02, 6); a.rotateX(Math.PI / 2); f.rotateX(Math.PI / 2); return D.mergeGeometries([bemalt(a, '#1a1730'), bemalt(f, '#e8ecff')]); };
    const rakete = [new D.CylinderGeometry(0.13, 0.13, 0.55, 12), new D.ConeGeometry(0.13, 0.3, 12)]; rakete[1].translate(0, 0.42, 0); const fl = [0, 1, 2].map(i => { const g = new D.BoxGeometry(0.03, 0.2, 0.2); g.translate(0, -0.2, 0.18); g.rotateY(i * 2.094); return g; });
    const rk = D.mergeGeometries([bemalt(rakete[0], '#f4f4ff'), bemalt(rakete[1], '#ff3d81'), ...fl.map(g => bemalt(g, '#ff3d81'))]); rk.rotateZ(-Math.PI / 2);
    teil = { lack: D.mergeGeometries(lack), rest: D.mergeGeometries(rest), vorn: rad(0.25, 0.24), hinten: rad(0.31, 0.32), fahrer: root.KartFahrer.map(q => ({ h: q.h, kopf: figur(q.k, q.h), rumpf: figur(q.r, 0) })), bunt: new D.MeshPhongMaterial({ vertexColors: true, shininess: 25, specular: '#333344' }), stoff: new D.MeshLambertMaterial({ vertexColors: true, side: 2 }), punkt: K.punkt, rakete: rk, flach: new D.PlaneGeometry(1, 1), kugel: new D.SphereGeometry(1.15, 20, 14), ring: new D.RingGeometry(1.02, 1.16, 36),
      kiste: new D.RoundedBoxGeometry(0.85, 0.85, 0.85, 2, 0.1), kistenbild: bild(128, 128, g => { const q = g.createLinearGradient(0, 0, 128, 128); q.addColorStop(0, '#ff3dc8'); q.addColorStop(0.5, '#8a4dff'); q.addColorStop(1, '#28e7ff'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(6, 6, 116, 116); g.fillStyle = '#fff'; g.font = '900 92px system-ui'; g.textAlign = 'center'; g.fillText('?', 64, 97); }) };
    teil.flach.rotateX(-Math.PI / 2); teil.ring.rotateX(-Math.PI / 2); for (const q of Object.values(teil)) K.bleibt.add(q);
  }
  function kartBauen(nr, col) {
    const g = new D.Group(), innen = new D.Group(), netz = (geo, mat) => { const m = new D.Mesh(geo, mat); m.castShadow = true; return m; }; innen.scale.setScalar(0.82); g.add(innen);
    innen.add(netz(teil.lack, new D.MeshPhongMaterial({ color: col, shininess: 90, specular: '#999999', emissive: col, emissiveIntensity: 0.12 })), netz(teil.rest, teil.bunt));
    const raeder = [[0.66, 0.53, 1], [0.66, -0.53, 1], [-0.62, 0.58, 0], [-0.62, -0.58, 0]].map(([x, z, v]) => { const o = new D.Group(), m = netz(v ? teil.vorn : teil.hinten, teil.bunt); o.position.set(x, v ? 0.25 : 0.31, z); o.add(m); innen.add(o); return [o, m, v]; });
    const f = teil.fahrer[nr % 4], fig = new D.Group(), kopf = netz(f.kopf, teil.stoff); kopf.position.y = f.h; fig.add(netz(f.rumpf, teil.stoff), kopf); fig.scale.setScalar(0.47); fig.position.set(-0.2, 0.1, 0); fig.rotation.y = Math.PI / 2; innen.add(fig);
    const schein = new D.Mesh(teil.flach, new D.MeshBasicMaterial({ map: teil.punkt, color: col, transparent: true, opacity: 0.45, blending: D.AdditiveBlending, depthWrite: false })); schein.scale.set(2.9, 1, 2.1); schein.position.y = 0.035;
    const dunkel = new D.Mesh(teil.flach, new D.MeshBasicMaterial({ map: teil.punkt, color: '#000', transparent: true, opacity: 0.6, depthWrite: false })); dunkel.scale.set(2, 1, 1.4); dunkel.position.y = 0.03;
    const schild = new D.Mesh(teil.kugel, new D.MeshPhongMaterial({ color: '#28e7ff', emissive: '#28e7ff', emissiveIntensity: 0.5, transparent: true, opacity: 0.28, shininess: 120, depthWrite: false })); schild.position.y = 0.5;
    const ziel = new D.Mesh(teil.ring, new D.MeshBasicMaterial({ color: farbe('#ff2f3d', 1.8), transparent: true, opacity: 0.9, depthWrite: false })); ziel.position.y = 0.05; g.add(schein, dunkel, schild, ziel); szene.add(g);
    return { g, innen, raeder, kopf, fig, schild, ziel, dunkel, schein, lenk: 0, roll: 0, col };
  }

  function ereignis(e) {
    if (!K || !K.R || !laeuft) return; const [k, x, y, n] = e, zufall = v => (Math.random() - 0.5) * v;
    if (k === 'boom') for (let i = 0; i < 46; i++) funke(x, 0.6, y, ['#ffe08a', '#ffb01f', '#ff5a1f', '#ff3d81'][i % 4], (i % 3 ? 0.35 : 0.9) * n, 0.35 + Math.random() * 0.5, zufall(9), Math.random() * 7, zufall(9), 9);
    if (k === 'clang') for (let i = 0; i < 12; i++) funke(x, 0.4, y, '#fff2c0', 0.16, 0.3, zufall(8), Math.random() * 4, zufall(8), 9);
    if (k === 'ziel') for (let i = 0; i < 60; i++) funke(x + zufall(3), 1.5 + Math.random() * 2, y + zufall(3), ['#c6ff3d', '#28e7ff', '#ff3d81', '#ffb01f'][i % 4], 0.3, 1 + Math.random(), zufall(6), 3 + Math.random() * 5, zufall(6), 6);
    if (k === 'sturz') for (let i = 0; i < 26; i++) funke(x, -0.4, y, welt && welt.k === 2 ? '#ff7a1f' : '#a56bff', 0.5, 0.8, zufall(4), 3 + Math.random() * 5, zufall(4), 8);
    if (k === 'blitz' && kamera) kamera.hell = 1;
  }

  // ---------- Strecke ----------
  function strecke(T, k) {
    if (welt && welt.T === T) return; if (welt) { szene.remove(welt.g); weg(welt.g); welt.himmel.dispose(); }
    const st = STIL[k], g = new D.Group(), N = T.N, at = (i, o = 0, y = 0) => { const q = T.at(i, o); return [q[0], y, q[1], q[2]]; }, nebel = { fc: { value: farbe(st.fog) }, fd: { value: st.dicht }, auge: { value: cam.position }, t: uT, b: uB };
    szene.add(g); szene.fog = new D.FogExp2(st.fog, st.dicht); himmelslicht.color.set(st.oben); himmelslicht.groundColor.set(st.unten); himmelslicht.intensity = st.hell; sonne.color.set(st.licht); sonne.intensity = k === 1 ? 2.1 : 2.6;
    // Himmel: einmal rechnen, danach nur noch ein Bild
    const himmel = new D.WebGLRenderTarget(2048, 768, { generateMipmaps: false, minFilter: D.LinearFilter, depthBuffer: false }), q0 = new D.Mesh(new D.PlaneGeometry(2, 2), new D.ShaderMaterial({ depthTest: false, toneMapped: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 v;${K.RAUSCHEN}void main(){float a=(v.x-.5)*6.28318,y=v.y*1.3-.3;vec3 c;vec2 g=vec2(a*60.,y*70.);float st=step(.985,h(floor(g)))*smoothstep(.45,.1,length(fract(g)-.5));${HIMMEL[k]}c=pow(max(c,0.),vec3(${k === 1 ? '1.5' : '1.75'}));gl_FragColor=vec4(sqrt(clamp(c*.4,0.,1.)),1.);}` })), s0 = new D.Scene(); s0.add(q0); K.R.setRenderTarget(himmel); K.R.render(s0, new D.OrthographicCamera(-1, 1, 1, -1, 0, 1)); K.R.setRenderTarget(null); q0.geometry.dispose(); q0.material.dispose();
    const dom = new D.Mesh(new D.SphereGeometry(300, 32, 16), new D.ShaderMaterial({ side: D.BackSide, depthWrite: false, uniforms: { m: { value: himmel.texture } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}', fragmentShader: 'varying vec3 d;uniform sampler2D m;void main(){vec3 e=normalize(d);vec3 c=texture2D(m,vec2(atan(e.z,e.x)/6.28318+.5,(e.y+.3)/1.3)).rgb;gl_FragColor=vec4(c*c*2.5,1.);' + K.ENDE })); dom.renderOrder = -1; g.add(dom);
    if (k === 3) { const p = new D.Mesh(new D.SphereGeometry(26, 32, 24), new D.MeshLambertMaterial({ color: '#ff9a4d', emissive: '#5a1a50', fog: false })); p.position.set(150, 42, 60); const rt = bild(256, 1, h => { for (let i = 0; i < 256; i++) { h.fillStyle = `rgba(255,${200 - i * 0.3},${150 + i * 0.4},${0.25 + 0.6 * Math.abs(Math.sin(i * 0.17) * Math.cos(i * 0.05))})`; h.fillRect(i, 0, 1, 1); } }), rg = new D.RingGeometry(34, 58, 64, 1), u = rg.attributes.uv, w = rg.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, (Math.hypot(w.getX(i), w.getY(i)) - 34) / 24, 0); const m = new D.Mesh(rg, new D.MeshBasicMaterial({ map: rt, transparent: true, side: 2, fog: false })); m.position.copy(p.position); m.rotation.set(1.25, 0.35, 0); g.add(p, m); }
    else { const b = new D.Mesh(new D.PlaneGeometry(500, 500), new D.ShaderMaterial({ uniforms: nebel, vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `varying vec3 w;uniform float t,b,fd;uniform vec3 fc,auge;${K.RAUSCHEN}void main(){vec2 p=w.xz;vec3 c;${BODEN[k]}float d=length(w-auge);c=mix(fc,c,exp(-pow(d*fd,2.)));gl_FragColor=vec4(c,1.);${K.ENDE}` })); b.rotation.x = -Math.PI / 2; b.position.set(45, k === 2 ? -1.2 : -0.06, 26); g.add(b); }
    // Bänder entlang der Strecke: Straße, Randsteine, Bande, Leuchtkante
    const band = (o1, o2, y1, y2, mat, rep = 1) => { const p = [], u = [], x = []; for (let i = 0; i <= N; i++) { p.push(...at(i, o1, y1).slice(0, 3), ...at(i, o2, y2).slice(0, 3)); u.push(0, i / N * rep, 1, i / N * rep); if (i < N) { const j = i * 2; x.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); } } const b = new D.BufferGeometry(); b.setAttribute('position', new D.Float32BufferAttribute(p, 3)); b.setAttribute('uv', new D.Float32BufferAttribute(u, 2)); b.setIndex(x); b.computeVertexNormals(); if (b.attributes.normal.getY(0) < 0) { b.setIndex(x.reverse()); b.computeVertexNormals(); } const m = new D.Mesh(b, mat); m.receiveShadow = o1 !== o2; g.add(m); return m; };
    const h = T.half, len = T.len, asphalt = bild(256, 256, (c, w) => { c.fillStyle = st.weg; c.fillRect(0, 0, w, w); for (let i = 0; i < 1800; i++) { c.fillStyle = Math.random() < 0.5 ? '#ffffff0c' : '#0000001c'; c.fillRect(Math.random() * w, Math.random() * w, 1.5, k === 1 ? 14 : 2); } if (k === 3) { const q = c.createLinearGradient(0, 0, w, 0); ['#ff3d81', '#ffb01f', '#c6ff3d', '#28e7ff', '#a56bff', '#ff3dc8'].forEach((f, i) => q.addColorStop(i / 5, f)); c.globalAlpha = 0.5; c.fillStyle = q; c.fillRect(0, 0, w, w); c.globalAlpha = 0.35; c.fillStyle = '#120a3a'; for (let i = 0; i < 8; i++) { c.fillRect(0, i * 32, w, 4); c.fillRect(i * 32, 0, 3, w); } c.globalAlpha = 1; } c.fillStyle = '#ffffffb0'; c.fillRect(w / 2 - 3, 30, 6, 95); c.fillStyle = '#ffffff70'; c.fillRect(8, 0, 4, w); c.fillRect(w - 12, 0, 4, w); });
    band(-h, h, 0, 0, k === 1 ? new D.MeshPhongMaterial({ map: asphalt, side: 2, shininess: 70, specular: '#8899aa' }) : new D.MeshLambertMaterial({ map: asphalt, side: 2, emissive: k === 3 ? '#ffffff' : '#000', emissiveMap: k === 3 ? asphalt : null, emissiveIntensity: 0.35 }), len / 6);
    const kerb = bild(8, 64, c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 8, 64); c.fillStyle = st.kerb; c.fillRect(0, 0, 8, 32); }), glut = new D.MeshBasicMaterial({ color: farbe(st.kante, k === 1 ? 1 : 2.1), side: 2 }), grau = new D.MeshLambertMaterial({ color: ['#1a1238', '#bfe2ff', '#2a1418', '#3a2590'][k], side: 2 }), stein = new D.MeshLambertMaterial({ map: kerb, side: 2 });
    for (const q of [-1, 1]) { band(q * h, q * (h + 0.45), 0.02, 0.1, stein, Math.round(len / 1.6)); if (T.edge === 'bande') { band(q * (h + 0.5), q * (h + 0.501), 0, 0.42, grau); band(q * (h + 0.5), q * (h + 0.501), 0.42, 0.53, glut); } else { band(q * (h + 0.45), q * (h + 0.6), 0.1, -1.3, grau); band(q * (h + 0.4), q * (h + 0.5), 0.12, 0.12, glut); } }
    // Start und Ziel: Schachbrett und Bogen
    const schach = bild(256, 48, c => { for (let a = 0; a < 3; a++) for (let b = 0; b < 16; b++) { c.fillStyle = (a + b) % 2 ? '#fff' : '#111'; c.fillRect(b * 16, a * 16, 16, 16); } }), z = at(0), tor = new D.Group(), linie = new D.Mesh(new D.PlaneGeometry(h * 2, 1.2), new D.MeshLambertMaterial({ map: schach })); linie.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); linie.position.y = 0.015; linie.receiveShadow = true; tor.add(linie);
    const pf = new D.MeshLambertMaterial({ color: '#2a2158' }), tafel = bild(512, 64, c => { c.fillStyle = '#120c2c'; c.fillRect(0, 0, 512, 64); for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) if (i < 4 || i > 11) { c.fillStyle = (i + j) % 2 ? '#fff' : '#111'; c.fillRect(i * 32, j * 16, 32, 16); } c.fillStyle = '#c6ff3d'; c.font = 'italic 900 46px system-ui'; c.textAlign = 'center'; c.fillText('ZIEL', 256, 49); });
    for (const q of [-1, 1]) { const p = new D.Mesh(new D.BoxGeometry(0.4, 4.4, 0.4), pf); p.position.set(0, 2.2, q * (h + 0.95)); tor.add(p); } const tb = new D.Mesh(new D.PlaneGeometry(h * 2 + 2.3, 0.95), new D.MeshBasicMaterial({ map: tafel, side: 2 })); tb.rotation.y = -Math.PI / 2; tb.position.y = 4.2; tor.add(tb); tor.position.set(z[0], 0, z[2]); tor.rotation.y = -z[3]; g.add(tor);
    // Turbofelder
    const pfeil = bild(64, 64, c => { c.fillStyle = '#0c2208'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#c6ff3d'; for (const o of [0, 32]) { c.beginPath(); for (const [x, y] of [[5, 28], [32, 5], [59, 28], [59, 17], [32, -6], [5, 17]]) c.lineTo(x, y + o); c.fill(); } });
    for (const [i, o] of T.pad) { const q = at(i, o, 0.03), m = new D.Mesh(new D.PlaneGeometry(1.7, 2.3), new D.MeshBasicMaterial({ map: pfeil, color: farbe('#fff', 1.7) })); m.position.set(...q.slice(0, 3)); m.rotation.set(-Math.PI / 2, 0, -q[3] - Math.PI / 2); g.add(m); }
    // Bauten: wachsen beim Vorbeifahren aus dem Boden und wippen im Takt
    let saat = 77 + k; const rnd = () => (saat = saat * 16807 % 2147483647) / 2147483647, bau = [], frei = (x, y, r) => T.P.every((p, i) => i % 3 || Math.hypot(p[0] - x, p[1] - y) > h + r);
    REIHEN.forEach(([o, b, lo, hi], reihe) => { for (const q of [-1, 1]) for (let i = 0; i < N; i += (b + 0.45) * 2) { const a = at(i + reihe, q * (h + o + b / 2)), w = b * (0.72 + rnd() * 0.28), max = lo + rnd() * (hi - lo), f = Math.floor(rnd() * 8), v = rnd(), dreh = rnd() * 3; if (!frei(a[0], a[2], w * 0.62 + 0.5) || bau.some(e => Math.hypot(e.x - a[0], e.z - a[2]) < (e.w + w) * 0.56)) continue; bau.push({ x: a[0], z: a[2], a: -a[3] + (k ? dreh : 0), w, i: i + reihe, max: k === 3 ? max * 0.75 : max, f, v }); } });
    const geo = [() => new D.BoxGeometry(1, 1, 1), () => new D.ConeGeometry(0.62, 1, 5), () => new D.CylinderGeometry(0.42, 0.62, 1, 6), () => new D.CylinderGeometry(0.55, 0.55, 1, 6)][k]().toNonIndexed(); geo.translate(0, 0.5, 0); geo.computeVertexNormals(); let zahl = 0; for (const b of bau) { b.n = k === 3 ? Math.ceil(b.max * 1.3) + 1 : 1; b.ab = zahl; zahl += b.n; }
    const inf = new D.InstancedBufferAttribute(new Float32Array(zahl * 4), 4); inf.setUsage(D.DynamicDrawUsage); geo.setAttribute('inf', inf);
    const netz = new D.InstancedMesh(geo, new D.ShaderMaterial({ uniforms: { ...nebel, c1: { value: farbe(st.c[0]) }, c2: { value: farbe(st.c[1]) }, c3: { value: farbe(st.c[2]) } }, vertexShader: 'attribute vec4 inf;varying vec4 I;varying vec3 w,n,l;void main(){I=inf;l=position;vec4 q=modelMatrix*instanceMatrix*vec4(position,1.);w=q.xyz;mat3 m=mat3(instanceMatrix);n=normalize(m*(normal/max(vec3(1e-6),vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])))));gl_Position=projectionMatrix*viewMatrix*q;}',
      fragmentShader: `varying vec4 I;varying vec3 w,n,l;uniform vec3 c1,c2,c3,fc,auge;uniform float t,b,fd;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}void main(){float H=I.x,mx=I.y,ak=I.z,y=l.y*H;vec3 N=normalize(n);float d=length(w-auge);vec3 V=normalize(auge-w);float k=clamp(${k === 3 ? 'I.w' : 'y/max(mx,1.)'},0.,1.);vec3 g=k<.5?mix(c1,c2,k*2.):mix(c2,c3,k*2.-1.);float li=.5+.5*dot(N,normalize(vec3(.4,.75,.35)));vec3 c;${BAU[k]}c=mix(fc,c,exp(-pow(d*fd,2.)));gl_FragColor=vec4(c,1.);${K.ENDE}` }), zahl); netz.frustumCulled = false; netz.instanceMatrix.setUsage(D.DynamicDrawUsage); g.add(netz);
    // Kisten und Reifenspuren
    const kisten = new D.InstancedMesh(teil.kiste, new D.MeshLambertMaterial({ map: teil.kistenbild, emissiveMap: teil.kistenbild, emissive: '#fff', emissiveIntensity: 0.6 }), T.crate.length); kisten.castShadow = true; kisten.frustumCulled = false; g.add(kisten);
    const spur = new D.InstancedMesh(new D.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new D.MeshBasicMaterial({ color: k === 1 ? '#ffffff' : '#000000', transparent: true, opacity: k === 1 ? 0.5 : 0.35, depthWrite: false }), 240); spur.count = 0; spur.frustumCulled = false; g.add(spur);
    welt = { T, k, g, himmel, bau, netz, inf, kisten, kz: T.crate.map(() => 0), kp: T.crate.map(b => at(b[0], b[1])), spur, sn: 0, pfeil, oel: [], raketen: {}, neu: true };
  }
  const pegel = (f, p) => 0.55 * Math.exp(-((p + (f % 2) * 0.5) % 1) * 2.6) + 0.45 * Math.abs(Math.sin(p * 0.785 + f * 2.1) * Math.cos(p * 0.41 + f));
  let puppe = null;
  function equalizer(ich, takt, t) {
    const { bau, netz, inf, T, k } = welt, N = T.N, d0 = puppe || (puppe = new D.Object3D()), knapp = Raum3D.stufe === 0; let neu = false;
    for (const b of bau) {
      let d = ((b.i - ich) % N + N) % N; if (d > N * 0.62) d -= N; d *= 0.5; const v = d + b.v * 4, wach = glatt(knapp ? 34 : 58, knapp ? 20 : 34, v) * glatt(-16, -8, d); // weit vorn hoch, erst hinter der Kamera wieder weg
      if (wach < 0.002 && b.ruht && !welt.neu) continue; b.ruht = wach < 0.002; neu = true;
      const p = 0.35 + 0.25 * pegel(b.f, takt), h = 0.35 + b.max * wach * 0.85; // Höhe bleibt ruhig, nur das Licht atmet im Takt: Wippen macht schwindelig
      if (k === 3) for (let q = 0; q < b.n; q++) { const o = Math.min(1, Math.max(0, h - q)), s = Math.max(o, 0.001), w = b.w * (0.55 + 0.45 * o) * (1 - 0.03 * q) * s; d0.position.set(b.x, -1.6 + q * 1.05 - (1 - o) * 0.6, b.z); d0.rotation.set(0, b.a + q * 0.22 , 0); d0.scale.set(w, 0.55 * s, w); d0.updateMatrix(); netz.setMatrixAt(b.ab + q, d0.matrix); inf.setXYZW(b.ab + q, 0.55, 1, wach * (0.3 + 0.9 * p) * (h - q < 1.6 ? 1.5 : 0.5), q / b.n); }
      else { d0.position.set(b.x, k === 2 ? -1.2 : 0, b.z); d0.rotation.set(0, b.a, 0); d0.scale.set(b.w, h, b.w); d0.updateMatrix(); netz.setMatrixAt(b.ab, d0.matrix); inf.setXYZW(b.ab, h, b.max, wach * (0.45 + 0.75 * p), b.w); }
    }
    if (neu) netz.instanceMatrix.needsUpdate = inf.needsUpdate = true; welt.neu = false;
  }

  // ---------- Bild ----------
  /* o: { T, nr, s, me, aim, col(id), phase, rest (Sekunden bis zum Start), t, cw, ch } */
  function zeichne(o) {
    const { T, s, aim, t } = o, dt = Math.min(0.1, (t - (alt || t)) / 1000); if (alt) K.messen(t - alt); alt = t; strecke(T, o.nr); K.anpassen(szene, cam, sonne, o.cw, o.ch);
    const sek = t / 1000, takt = Klang.takt ? Klang.takt() : sek * 2.67; uT.value = sek % 1000; uB.value = 0.3 + 0.25 * Math.exp(-(takt % 1) * 3); welt.pfeil.offset.y = -sek * 1.6 % 1;
    const Q = kamera && kamera.T === T ? kamera : (kamera = { T, a: aim[3], x: aim[1], y: aim[2], weit: 0, hell: 0, id: aim[0], p: aim[7] }); if (Q.id !== aim[0]) { Q.id = aim[0]; Q.a = aim[3]; }
    // Karts
    const ids = s.p.map(p => p[0]).sort((a, b) => a - b); for (const id in karts) if (!ids.includes(+id)) { szene.remove(karts[id].g); weg(karts[id].g); delete karts[id]; }
    const aussen = Raum3D.stufe < 2;
    for (const p of s.p) {
      const [id, x, z, a, , fl, lad] = p, nr = ids.indexOf(id); let k = karts[id]; if (k && (k.nr !== nr || k.farbe !== o.col(id))) { szene.remove(k.g); weg(k.g); k = null; } if (!k) { k = karts[id] = kartBauen(nr, o.col(id)); k.nr = nr; k.farbe = o.col(id); k.a = a; k.x = x; k.z = z; }
      const v = dt ? Math.min(20, Math.hypot(x - k.x, z - k.z) / dt) : 0, da = Kit.turn(a - k.a); k.lenk += (Kit.clamp(dt ? da / dt * 0.16 : 0, -0.5, 0.5) - k.lenk) * Math.min(1, dt * 9); k.a = a; k.x = x; k.z = z; k.v = v; k.roll += v * dt / 0.3;
      const faellt = fl & 64; k.fall = faellt ? (k.fall || 0) + dt : 0; k.dreh = fl & 8 ? (k.dreh || 0) + dt * 12.6 : 0; k.klein = (k.klein || 1) + ((fl & 16 ? 0.62 : 1) - (k.klein || 1)) * Math.min(1, dt * 8);
      k.g.position.set(x, 0.02 - k.fall * k.fall * 9, z); k.g.rotation.set(0, -a - k.dreh, 0); k.innen.rotation.set(k.lenk * 0.16 + k.fall * 3, 0, v > 1 ? Math.sin(t / 33 + nr) * 0.008 : 0); k.innen.scale.setScalar(0.82 * k.klein); k.g.visible = !(fl & 256 && Math.floor(t / 90) % 2) && (id === aim[0] || Math.hypot(x - cam.position.x, z - cam.position.z) > 2.5); // nicht vor der Linse
      for (const [r, m, vorn] of k.raeder) { m.rotation.z = -k.roll % 6.283; if (vorn) r.rotation.y = -k.lenk; } k.kopf.rotation.y = -k.lenk * 1.1; k.fig.rotation.x = -k.lenk * 0.25;
      k.schild.visible = !!(fl & 4); if (fl & 4) k.schild.scale.setScalar(1 + 0.05 * Math.sin(t / 90)); k.ziel.visible = s.b.some(b => b[4] === id); if (k.ziel.visible) { const q = 1 + 0.15 * Math.sin(t / 70); k.ziel.scale.set(q, 1, q); } k.dunkel.visible = aussen && !faellt; k.schein.visible = !faellt;
      if (faellt) continue; const cs = Math.cos(a), sn = Math.sin(a), ort = (vor, seit) => [x + cs * vor - sn * seit, z + sn * vor + cs * seit];
      if (fl & 2) for (const q of [-0.21, 0.21]) for (let i = 0; i < 5; i++) { const w = ort(-0.95 - i * 0.17 * (0.7 + Math.random() * 0.6), q); funke(w[0], 0.42, w[1], ['#ffffff', '#ffe08a', '#ffb01f', '#ff5a1f', '#ff2f2f'][i], (0.34 - i * 0.03) * (0.8 + Math.random() * 0.4)); }
      if (fl & 1 && dt) for (const q of [-0.5, 0.5]) { const w = ort(-0.6, q); if (Math.random() < 0.8) funke(w[0], 0.12, w[1], lad > 0.95 ? '#ff3d81' : lad > 0.4 ? '#28e7ff' : '#ffffff', 0.17, 0.35, -cs * 3 + (Math.random() - 0.5) * 3, 1.5 + Math.random() * 3, -sn * 3 + (Math.random() - 0.5) * 3, 9); }
      if (fl & 8 && Math.random() < 0.5) funke(x, 0.4, z, '#8d86b5', 0.7, 0.5, (Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2);
      if (fl & 16 && Math.random() < 0.3) funke(x + (Math.random() - 0.5) * 0.8, 0.9 + Math.random() * 0.5, z + (Math.random() - 0.5) * 0.8, '#ffe14d', 0.28, 0.2);
      if (fl & 32) { const g = s.p.find(q => q[8] === p[8] - 1); if (g && Math.hypot(g[1] - x, g[2] - z) < 24) for (let i = 1; i < 16; i++) { const u = i / 16, w = Math.sin(u * 18 - t / 40) * 0.25 * Math.sin(u * 3.14); funke(x + (g[1] - x) * u - sn * w, 0.6 + w, z + (g[2] - z) * u + cs * w, '#ff3dc8', 0.25); } }
      if (fl & 9 && v > 2 && t - (k.spur || 0) > 45) { k.spur = t; const d0 = puppe || (puppe = new D.Object3D()); d0.rotation.set(0, -a, 0); d0.scale.set(0.55, 1, 0.16); for (const q of [-0.46, 0.46]) { const w = ort(-0.5, q); d0.position.set(w[0], 0.012, w[1]); d0.updateMatrix(); welt.spur.setMatrixAt(welt.sn++ % 240, d0.matrix); } welt.spur.count = Math.min(240, welt.sn); welt.spur.instanceMatrix.needsUpdate = true; }
    }
    // Kisten, Öl, Raketen
    const d1 = puppe || (puppe = new D.Object3D()); welt.kp.forEach((q, i) => { welt.kz[i] += ((s.k[i] === '1' ? 1 : 0) - welt.kz[i]) * Math.min(1, dt * 12); d1.position.set(q[0], 0.78 + 0.1 * Math.sin(sek * 3 + i), q[2]); d1.rotation.set(0.35, sek * 1.6 + i, 0.25); d1.scale.setScalar(Math.max(0.001, welt.kz[i])); d1.updateMatrix(); welt.kisten.setMatrixAt(i, d1.matrix); }); welt.kisten.instanceMatrix.needsUpdate = true;
    while (welt.oel.length < s.o.length) { const m = new D.Mesh(new D.CircleGeometry(0.85, 24), new D.MeshPhongMaterial({ color: '#0a0714', specular: '#c88aff', shininess: 60, emissive: '#3a1a6a', emissiveIntensity: 0.5 })); m.rotation.x = -Math.PI / 2; welt.g.add(m); welt.oel.push(m); } welt.oel.forEach((m, i) => { const q = s.o[i]; m.visible = !!q; if (q) { m.position.set(q[0], 0.025, q[1]); m.scale.set(1 + 0.05 * Math.sin(sek * 2 + i), 0.85, 1); } });
    for (const i in welt.raketen) if (!s.b.some(b => b[0] === +i)) { welt.g.remove(welt.raketen[i]); delete welt.raketen[i]; }
    for (const [i, x, z, a] of s.b) { let m = welt.raketen[i]; if (!m) { m = welt.raketen[i] = new D.Mesh(teil.rakete, teil.bunt); m.scale.setScalar(1.25); welt.g.add(m); } m.position.set(x, 0.55, z); m.rotation.set(0, -a, 0); m.rotateX(sek * 9); for (let q = 0; q < 3; q++) funke(x - Math.cos(a) * (0.5 + q * 0.15), 0.55, z - Math.sin(a) * (0.5 + q * 0.15), ['#fff', '#ffb01f', '#ff5a1f'][q], 0.4); if (dt) funke(x - Math.cos(a) * 0.8, 0.55, z - Math.sin(a) * 0.8, '#6a5f8a', 0.45, 0.4); }
    // Kamera: hinter dem eigenen Kart, vor dem Start und im Ziel ein Schwenk
    const ich = karts[aim[0]], turbo = aim[5] & 2 ? 1 : 0; if (!(aim[5] & 64)) { Q.x = aim[1]; Q.y = aim[2]; Q.p = aim[7]; } Q.a += Kit.turn(aim[3] - Q.a) * (1 - Math.exp(-dt * 5)); Q.weit += (turbo - Q.weit) * Math.min(1, dt * 4);
    const zielt = o.phase === 'count' ? Math.min(1, Math.max(0, (o.rest - 1.2) / 5)) * 2.6 : o.phase === 'end' || aim[5] & 128 ? 2.5 : 0; Q.dreh = o.phase === 'count' ? zielt : (Q.dreh || 0) + (zielt - (Q.dreh || 0)) * Math.min(1, dt * 1.4);
    const w = Q.a + Q.dreh, fern = 4.2 + Q.weit * 0.5; let cx = Q.x - Math.cos(w) * fern, cy = Q.y - Math.sin(w) * fern; { const N = T.N; let best = 1e9, j = 0; const p0 = Math.round(aim[7]); for (let i = -14; i <= 14; i++) { const n = ((p0 + i) % N + N) % N, p = T.P[n], d = (p[0] - cx) ** 2 + (p[1] - cy) ** 2; if (d < best) { best = d; j = n; } } const p = T.P[j], a = T.A[j], quer = -Math.sin(a) * (cx - p[0]) + Math.cos(a) * (cy - p[1]), zu = quer - Kit.clamp(quer, -T.half - 0.7, T.half + 0.7); cx += Math.sin(a) * zu; cy -= Math.cos(a) * zu; }
    const vor = 5.5 * Math.cos(Q.dreh); cam.position.set(cx, 2.3, cy); cam.lookAt(Q.x + Math.cos(Q.a) * vor, 0.75, Q.y + Math.sin(Q.a) * vor); cam.fov = 60 + Q.weit * 11; cam.updateProjectionMatrix();
    sonne.target.position.set(Q.x + Math.cos(Q.a) * 6, 0, Q.y + Math.sin(Q.a) * 6); sonne.position.copy(sonne.target.position).add(V(9, 20, 7)); Q.hell *= Math.exp(-dt * 6); himmelslicht.intensity = STIL[o.nr].hell * (1 + Q.hell * 3);
    equalizer(Q.p, takt, sek); stauben(dt, cam); K.zeig(szene, cam, dt, o.nr === 1 ? 0.9 : 1.05, o.nr === 1 ? 0.12 : 0.32); return ich;
  }
  root.Kart3D = { start(el) { laeuft = true; kamera = null; Raum3D.start(el, sicht); }, stop() { laeuft = false; Raum3D.stop(); }, bereit: () => Raum3D.bereit(sicht), zeichne, ort: (...a) => K.ort(cam, ...a), ereignis, get kaputt() { return Raum3D.kaputt; } };
})(window);
