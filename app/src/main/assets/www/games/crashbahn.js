/* Die Bahnen von Kopfüber-Crash. Eine Bahn besteht aus geschlossenen Linien: außen die Halle, innen Inseln, auf denen man auch fahren kann. */
(function (root) {
  'use strict';
  const K = 1.25, S = 1.2, W = 18, H = 10, B = 0.35, L = B / S, R = W - L, T = B, U = H - B;
  /* Vieleck mit runden Ecken [x, y, Radius], im Uhrzeigersinn (auf dem Bildschirm). Ergibt Punkte mit Richtung nach innen; bei Inseln nach außen. */
  function linie(ecken, insel) {
    ecken = ecken.map(([x, y, r]) => [x * S, y, r]); // breiter für den ganzen Bildschirm, die Rundungen bleiben rund
    const out = [], n = ecken.length, s = insel ? -1 : 1;
    ecken.forEach((e, i) => {
      const a = ecken[(i + n - 1) % n], b = ecken[(i + 1) % n], la = Math.hypot(a[0] - e[0], a[1] - e[1]), lb = Math.hypot(b[0] - e[0], b[1] - e[1]);
      const ux = (e[0] - a[0]) / la, uy = (e[1] - a[1]) / la, vx = (b[0] - e[0]) / lb, vy = (b[1] - e[1]) / lb, w = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy), q = Math.min(e[2] * Math.tan(Math.abs(w) / 2), la * 0.499, lb * 0.499), r = q / Math.tan(Math.abs(w) / 2);
      const z = Math.sign(w), cx = e[0] - ux * q - uy * r * z, cy = e[1] - uy * q + ux * r * z, von = Math.atan2(uy, ux), k = Math.max(2, Math.ceil(Math.abs(w) / 0.12));
      for (let j = 0; j <= k; j++) { const d = von + w * j / k, nx = -Math.sin(d), ny = Math.cos(d); out.push({ x: cx - nx * r * z, y: cy - ny * r * z, nx: nx * s, ny: ny * s }); }
    });
    return out;
  }
  const rund = (cx, cy, rx, ry, insel) => (cx *= S, rx *= insel ? 1 : S, Array.from({ length: 72 }, (_, i) => { const a = i / 72 * 2 * Math.PI, nx = -Math.cos(a) * ry, ny = -Math.sin(a) * rx, l = Math.hypot(nx, ny) * (insel ? -1 : 1); return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, nx: nx / l, ny: ny / l }; }));
  const halle = (c = 2.7) => linie([[L, T, c], [R, T, c], [R, U, c], [L, U, c]]);
  /* balken: runde Hindernisse in der Luft { x, y, l halbe Länge, r Dicke, dreh Tempo, hub Weg nach oben und unten, kick Abprall }; turbo: Leuchtpfeile auf der Bahn [x, y]; g Schwerkraft */
  const BAHNEN = [
    { name: 'Neon-Halle', tip: 'Mit Schwung über die Decke!', kante: '#4d8dff', himmel: ['#0d0a26', '#25104a', '#4a1250'], linien: [halle()], balken: [{ x: 9, y: 5, l: 1.7, r: 0.36 }] },
    { name: 'Achterbahn', tip: 'Spring über die Hügel!', kante: '#ffb01f', himmel: ['#2a0d1c', '#6a1e2c', '#d0602a'], linien: [linie([[L, T, 2.7], [R, T, 2.7], [R, U, 2.2], [14.4, U, 3], [12.3, 8.3, 1.6], [10.2, U, 2], [7.8, U, 2], [5.7, 8.3, 1.6], [3.6, U, 3], [L, U, 2.2]])], balken: [], motor: 1.3, turbo: [[9, U]] },
    { name: 'Große Röhre', tip: 'Alles rund, dreh Loopings!', kante: '#28e7ff', himmel: ['#03222e', '#07465a', '#0b7a80'], linien: [rund(9, 5, 8.65, 4.65), rund(9, 4.6, 1.25, 1.25, true)], balken: [], motor: 1.4, turbo: [[9, U]] },
    { name: 'Brücke', tip: 'Fahr oben drüber oder unten durch!', kante: '#4dff9a', himmel: ['#06281e', '#0e5038', '#3a8a3a'], linien: [halle(2.4), linie([[5, 5.7, 0.4], [6.6, 5.2, 1.5], [11.4, 5.2, 1.5], [13, 5.7, 0.4], [13, 6.4, 0.34], [5, 6.4, 0.34]], true)], balken: [] },
    { name: 'Mondkrater', tip: 'Wenig Schwerkraft: weit fliegen!', kante: '#d8d4ff', himmel: ['#04040e', '#12122c', '#3a3a5c'], g: 0.45, linien: [linie([[L, T, 2.2], [R, T, 2.2], [R, U, 2.4], [15, U, 1.5], [13.4, 8.8, 0.9], [11.6, U, 1.6], [6.4, U, 1.6], [4.6, 8.8, 0.9], [3, U, 1.5], [L, U, 2.4]])], balken: [{ x: 5.4, y: 4.6, l: 0, r: 0.8 }, { x: 12.6, y: 3.8, l: 0, r: 0.8 }] },
    { name: 'Windmühle', tip: 'Achtung, der Flügel dreht sich!', kante: '#ff3d81', himmel: ['#2a0620', '#5a0f3e', '#a02a5a'], linien: [halle()], balken: [{ x: 9, y: 5, l: 2.5, r: 0.3, dreh: 1.3, kick: 0.3 }] },
    { name: 'Sanduhr', tip: 'Zwei Kammern, eine Enge!', kante: '#a56bff', himmel: ['#160a38', '#3a1a78', '#7a3aa8'], linien: [linie([[L, T, 2.4], [5.2, T, 2.2], [8.2, 2.9, 1.8], [9.8, 2.9, 1.8], [12.8, T, 2.2], [R, T, 2.4], [R, U, 2.4], [12.8, U, 2.2], [9.8, 7.5, 1.8], [8.2, 7.5, 1.8], [5.2, U, 2.2], [L, U, 2.4]])], balken: [], motor: 1.3, turbo: [[3.6, U], [14.4, U]] },
    { name: 'Flipper', tip: 'Die Kugeln schleudern dich weg!', kante: '#c6ff3d', himmel: ['#101c08', '#28450e', '#5a7a14'], linien: [halle(3.2)], balken: [{ x: 5, y: 4.2, l: 0, r: 0.62, kick: 5 }, { x: 13, y: 4.2, l: 0, r: 0.62, kick: 5 }, { x: 9, y: 5.4, l: 0, r: 0.62, kick: 5, hub: 1.3 }], turbo: [[9, U]] }
  ];
  // Gezeichnet sind die Bahnen auf 18 mal 10 Felder; gespielt wird K-mal so groß und noch S-mal so breit, die Autos bleiben gleich.
  for (const b of BAHNEN) { b.linien.forEach(l => l.forEach(q => { q.x *= K; q.y *= K; })); b.balken.forEach(q => { for (const k of ['x', 'y', 'l', 'r', 'hub']) if (q[k]) q[k] *= k === 'x' ? K * S : K; }); if (b.turbo) b.turbo = b.turbo.map(([x, y]) => [x * K * S, y * K]); }
  /* Nächster Punkt der Bahn: d Abstand (innen positiv), n Richtung von der Bahn weg. */
  function wand(bahn, x, y) {
    let best = null;
    for (const l of bahn.linien) {
      let dd = 1e9, bi = 0, bk = 0;
      for (let i = 0, a = l[l.length - 1]; i < l.length; a = l[i++]) { const b = l[i], ex = b.x - a.x, ey = b.y - a.y, k = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey || 1))), px = x - a.x - ex * k, py = y - a.y - ey * k, d = px * px + py * py; if (d < dd) { dd = d; bi = i; bk = k; } }
      const b = l[bi], a = l[(bi + l.length - 1) % l.length]; let nx = a.nx + (b.nx - a.nx) * bk, ny = a.ny + (b.ny - a.ny) * bk; const n = Math.hypot(nx, ny) || 1; nx /= n; ny /= n;
      const px = x - a.x - (b.x - a.x) * bk, py = y - a.y - (b.y - a.y) * bk, d = Math.sqrt(dd) * (px * nx + py * ny < 0 ? -1 : 1); if (!best || d < best.d) best = { d, nx, ny };
    }
    return best;
  }
  /* Balken zur Zeit t: Enden und Mitte */
  const balken = (bahn, t) => bahn.balken.map(b => { const a = (b.dreh || 0) * t, y = b.y + (b.hub || 0) * Math.sin(t * 1.1), c = Math.cos(a) * b.l, s = Math.sin(a) * b.l; return { x: b.x, y, x0: b.x - c, y0: y - s, x1: b.x + c, y1: y + s, r: b.r, dreh: b.dreh || 0, kick: b.kick || 0 }; });
  /* Höhe, auf der ein Auto bei x unten auf der Bahn steht */
  const boden = (bahn, x) => { let y = H * K; while (y > 1 && wand(bahn, x, y).d < 0.42) y -= 0.01; return y; };
  root.Crashbahn = { K, KX: K * S, W: W * K * S, H: H * K, BAHNEN, wand, balken, boden };
})(globalThis);
