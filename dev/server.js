// Testseite mit drei simulierten Handys: node dev/server.js, dann http://localhost:8347
const { execFile } = require('child_process'), os = require('os');
const http = require('http'), fs = require('fs'), path = require('path');
const www = path.join(__dirname, '../app/src/main/assets/www'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg' };
/* Windows-Sprachausgabe als Ersatz für die des Handys. Der Text geht als Umgebungsvariable hinein, nie als Befehl. */
let no = 0;
function say(text, r) {
  const f = path.join(os.tmpdir(), `handy-party-${process.pid}-${++no}.wav`);
  const ps = "Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; try { $s.SelectVoiceByHints('NotSet', 'NotSet', 0, [Globalization.CultureInfo]'en-US') } catch {}; $s.SetOutputToWaveFile($env:SAY_FILE); $s.Speak($env:SAY_TEXT); $s.Dispose()";
  execFile('powershell.exe', ['-NoProfile', '-Command', ps], { env: { ...process.env, SAY_TEXT: String(text).slice(0, 80), SAY_FILE: f } }, () => fs.readFile(f, (e, d) => { r.writeHead(e ? 500 : 200, { 'Content-Type': 'audio/wav' }); r.end(e ? '' : d); if (!e) fs.unlink(f, () => {}); }));
}
const srv = http.createServer((q, r) => {
  if (q.url.startsWith('/say?')) return say(new URL(q.url, 'http://x').searchParams.get('t'), r);
  const u = new URL(q.url, 'http://x').pathname, f = u === '/' ? path.join(__dirname, 'dev.html') : path.join(www, path.normalize(u));
  if (u !== '/' && !f.startsWith(www)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': (types[path.extname(f)] || 'text/plain') + '; charset=utf-8', 'Cache-Control': 'no-store' }); r.end(e ? '' : d); });
});
require('./treff')(srv);
srv.listen(8347, '127.0.0.1', () => console.log('http://localhost:8347'));
