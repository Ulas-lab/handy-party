const test = require('node:test'), assert = require('node:assert');
globalThis.window = globalThis;
require('../app/src/main/assets/www/arena.js');
test('Anzeige übernimmt nach einem Ruckler jeden Zwischenstand genau einmal und in Reihenfolge', () => {
  const seen = [], a = { cl: { delay: 95, onSnap: (S, s) => seen.push(s.n) }, S: {}, snaps: [] };
  for (let n = 0; n < 10; n++) a.snaps.push({ at: n * 90, s: { n, p: [[1, n, 0]] }, used: false });
  Arena.prototype.current.call(a, 95 + 500); assert.deepEqual(seen, [0, 1, 2, 3, 4, 5]);
  const s = Arena.prototype.current.call(a, 95 + 585); assert(s.p[0][1] > 6 && s.p[0][1] < 7);
  Arena.prototype.current.call(a, 5000); Arena.prototype.current.call(a, 5016); assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});
