// Testseite mit drei simulierten Handys: node dev/server.js, dann http://localhost:8347
const http = require('http'), fs = require('fs'), path = require('path');
const www = path.join(__dirname, '../app/src/main/assets/www'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x').pathname, f = u === '/' ? path.join(__dirname, 'dev.html') : path.join(www, path.normalize(u));
  if (u !== '/' && !f.startsWith(www)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': (types[path.extname(f)] || 'text/plain') + '; charset=utf-8', 'Cache-Control': 'no-store' }); r.end(e ? '' : d); });
}).listen(8347, '127.0.0.1', () => console.log('http://localhost:8347'));
