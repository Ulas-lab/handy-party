/* Schreibt version.json für das Update in der App. Aufruf: node dev/version.js "Was ist neu" – nachdem Handy-Party.apk committet ist.
   Die Adresse zeigt fest auf diesen Commit, damit APK und Prüfsumme immer zusammenpassen. */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), root = path.join(__dirname, '..');
const git = (...a) => execFileSync('git', a, { cwd: root, maxBuffer: 1e9 });
const apk = git('show', 'HEAD:Handy-Party.apk'), gradle = git('show', 'HEAD:app/build.gradle').toString();
if (!apk.equals(fs.readFileSync(path.join(root, 'Handy-Party.apk')))) throw new Error('Handy-Party.apk ist noch nicht committet');
const v = {
  code: +/versionCode (\d+)/.exec(gradle)[1], name: /versionName '([^']+)'/.exec(gradle)[1], notes: process.argv[2] || '', size: apk.length,
  sha256: require('crypto').createHash('sha256').update(apk).digest('hex'), url: `https://raw.githubusercontent.com/Ulas-lab/handy-party/${git('rev-parse', 'HEAD').toString().trim()}/Handy-Party.apk`
};
fs.writeFileSync(path.join(root, 'version.json'), JSON.stringify(v, null, 2) + '\n'); console.log(v);
