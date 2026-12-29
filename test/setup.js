const w = '../app/src/main/assets/www/';
['games/match', 'games/tron', 'games/tanks', 'games/bombs', 'games/crashbahn', 'games/crash', 'games/hockey', 'games/sumo', 'games/jagd', 'games/lava', 'games/rumble', 'games/diebe', 'games/kart', 'games/kristall', 'games/brett', 'games/karten', 'games/schiffe', 'games/dame', 'games/wuerfel', 'games/vier', 'games/muehle', 'games/schach', 'games/galgen', 'games/rauswurf', 'games/schiff', 'room'].forEach(f => require(w + f + '.js'));
exports.rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
exports.make = (id, n = 2, seed = 1, offline = {}, bots = {}) => {
  const events = [], g = Games[id].create({ players: Array.from({ length: n }, (_, i) => i + 1), bots, rng: exports.rng(seed), offlineFor: i => offline[i] || 0, emit: e => events.push(e) });
  g.events = events; g.run = s => { for (let i = 0; i < Math.round(s / 0.025); i++) if (!g.done) g.step(0.025); };
  g.start = () => { while (g.phase !== 'play') g.step(0.025); };
  return g;
};
