'use strict';
// Run: node test.js   (uses a fake phone folder, never touches real files)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { spawnSync } = require('child_process');
const SCRIPT = path.join(__dirname, 'organize.js');

function snapshot(root) {
  const out = {};
  (function w(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) w(f);
      else out[path.relative(root, f)] = crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');
    }
  })(root);
  return out;
}
function mk(root, rel, content, ageDays = 30) {
  const f = path.join(root, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
  const t = new Date(Date.now() - ageDays * 86400000);
  fs.utimesSync(f, t, t);
}
function setup() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-'));
  const root = path.join(base, 'shared');
  const home = path.join(base, 'home');
  mk(root, 'Download/photo1.jpg', 'AAA');
  mk(root, 'Download/IMG_20230415_101010.jpg', 'BBB');
  mk(root, 'Download/IMG_20230415_101010 (copy).jpg', 'BBB'); // duplicate of previous
  mk(root, 'Download/song.mp3', 'music');
  mk(root, 'Download/cv.pdf', 'pdf1');
  mk(root, 'Download/app.apk', 'apk');
  mk(root, 'Download/data.zip', 'zip');
  mk(root, 'Download/weird.xyz', 'x');
  mk(root, 'Download/video.mp4', 'vid');
  mk(root, 'Download/unfinished.crdownload', 'half');
  mk(root, 'Download/new.pdf', 'fresh', 0); // just created: must be left alone
  mk(root, 'Download/.hidden', 'h');
  mk(root, 'Download/sub/deep.png', 'png');
  mk(root, 'Download/sub/cv.pdf', 'pdf2');
  mk(root, 'DCIM/Camera/cam.jpg', 'camera');
  mk(root, 'Android/data/x/y.txt', 'app data');
  mk(root, 'WhatsApp/Media/a.jpg', 'wa');
  return { base, root, home };
}
function run(ctx, args, input) {
  return spawnSync('node', [SCRIPT, ...args, '--root', ctx.root], { env: { ...process.env, ORGANIZER_HOME: ctx.home }, encoding: 'utf8', input });
}

test('preview changes nothing (default, non-interactive)', () => {
  const c = setup(); const before = snapshot(c.root);
  const r = run(c, []);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /PREVIEW/);
  assert.deepStrictEqual(snapshot(c.root), before);
  assert.ok(!fs.existsSync(path.join(c.home, 'logs')));
});

test('organize moves files by type, leaves others, never loses data, undo restores exactly', () => {
  const c = setup(); const before = snapshot(c.root);
  const r = run(c, ['--yes']);
  assert.strictEqual(r.status, 0, r.stderr);
  const after = snapshot(c.root);
  assert.strictEqual(Object.keys(after).length, Object.keys(before).length, 'file count unchanged');
  assert.deepStrictEqual(Object.values(after).sort(), Object.values(before).sort(), 'same contents');
  const has = (p) => fs.existsSync(path.join(c.root, p));
  assert.ok(has('Download/Organized/Images/2023-04/IMG_20230415_101010.jpg'), 'date from file name');
  assert.ok(has('Download/Organized/Audio'));
  assert.ok(has('Download/Organized/Apps'));
  assert.ok(has('Download/Organized/Archives'));
  assert.ok(has('Download/Organized/Videos'));
  assert.ok(has('Download/Organized/Other'));
  assert.ok(has('Download/unfinished.crdownload'), 'partial download untouched');
  assert.ok(has('Download/new.pdf'), 'fresh file untouched');
  assert.ok(has('Download/.hidden'), 'hidden untouched');
  assert.ok(has('Download/sub/deep.png'), 'subfolder untouched without --deep');
  assert.ok(has('DCIM/Camera/cam.jpg') && has('WhatsApp/Media/a.jpg') && has('Android/data/x/y.txt'));
  const u = run(c, ['undo', '--yes']);
  assert.strictEqual(u.status, 0, u.stderr);
  assert.deepStrictEqual(snapshot(c.root), before, 'exactly the original tree');
  assert.ok(!has('Download/Organized'), 'empty folders removed');
});

test('--deep handles name collisions without overwriting, and is idempotent', () => {
  const c = setup(); const before = snapshot(c.root);
  run(c, ['--deep', '--yes']);
  const mid = snapshot(c.root);
  assert.strictEqual(Object.keys(mid).length, Object.keys(before).length);
  assert.deepStrictEqual(Object.values(mid).sort(), Object.values(before).sort());
  const pdfs = Object.keys(mid).filter((k) => k.endsWith('.pdf') && k.includes('cv'));
  assert.strictEqual(pdfs.length, 2, 'both cv.pdf kept: ' + pdfs);
  const r2 = run(c, ['--deep', '--yes']);
  assert.match(r2.stdout, /Nothing to organize/);
  run(c, ['undo', '--yes']);
  assert.deepStrictEqual(snapshot(c.root), before);
});

test('undo when original name is taken in the meantime keeps both', () => {
  const c = setup();
  run(c, ['--yes']);
  mk(c.root, 'Download/photo1.jpg', 'NEWER FILE'); // user created same name after
  const u = run(c, ['undo', '--yes']);
  assert.match(u.stdout, /\(1\) suffix/);
  assert.strictEqual(fs.readFileSync(path.join(c.root, 'Download/photo1.jpg'), 'utf8'), 'NEWER FILE');
  assert.strictEqual(fs.readFileSync(path.join(c.root, 'Download/photo1 (1).jpg'), 'utf8'), 'AAA');
});

test('dupes: reports without touching; --move-dupes moves extras, undo restores', () => {
  const c = setup(); const before = snapshot(c.root);
  const r = run(c, ['dupes']);
  assert.match(r.stdout, /1 sets of duplicates/);
  assert.deepStrictEqual(snapshot(c.root), before);
  const m = run(c, ['dupes', '--move-dupes', '--yes']);
  assert.strictEqual(m.status, 0, m.stderr);
  assert.strictEqual(Object.keys(snapshot(c.root)).length, Object.keys(before).length);
  assert.ok(fs.readdirSync(path.join(c.root, 'Duplicates-Review')).length === 1);
  run(c, ['undo', '--yes']);
  assert.deepStrictEqual(snapshot(c.root), before);
});

test('safety: refuses whole storage, Android folder, path escape', () => {
  const c = setup();
  assert.notStrictEqual(run(c, ['--folder', '.', '--yes']).status, 0);
  assert.notStrictEqual(run(c, ['--folder', 'Android', '--yes']).status, 0);
  assert.notStrictEqual(run(c, ['--folder', '../..', '--yes']).status, 0);
  assert.notStrictEqual(run(c, ['--folder', 'Nope', '--yes']).status, 0);
});

test('big lists files; missing storage gives the setup hint', () => {
  const c = setup();
  assert.match(run(c, ['big']).stdout, /Biggest/);
  const r = spawnSync('node', [SCRIPT, '--root', '/nonexistent-xyz'], { encoding: 'utf8' });
  assert.notStrictEqual(r.status, 0);
  assert.match(r.stderr, /termux-setup-storage/);
});

test('empty folder & many files', () => {
  const c = setup(); fs.rmSync(path.join(c.root, 'Download'), { recursive: true });
  fs.mkdirSync(path.join(c.root, 'Download'));
  assert.match(run(c, ['--yes']).stdout, /Nothing to organize/);
  for (let i = 0; i < 600; i++) mk(c.root, `Download/f${i}.txt`, 'c' + i);
  const before = snapshot(c.root);
  run(c, ['--yes']);
  assert.strictEqual(Object.keys(snapshot(c.root)).length, 603);
  run(c, ['undo', '--yes']);
  assert.deepStrictEqual(snapshot(c.root), before);
});

// ---------- v1.2.0 ----------

test('--only Images moves images and leaves everything else', () => {
  const c = setup(); const before = snapshot(c.root);
  const r = run(c, ['--only', 'Images', '--yes']);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(c.root, 'Download/Organized/Images')));
  assert.ok(!fs.existsSync(path.join(c.root, 'Download/Organized/Documents')), 'no Documents folder');
  assert.ok(fs.existsSync(path.join(c.root, 'Download/cv.pdf')), 'pdf stayed');
  assert.strictEqual(Object.keys(snapshot(c.root)).length, Object.keys(before).length);
  run(c, ['undo', '--yes']);
  assert.deepStrictEqual(snapshot(c.root), before);
});

test('--only accepts Arabic category names', () => {
  const c = setup();
  const r = run(c, ['--only', 'صور', '--yes']);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(c.root, 'Download/Organized/Images')));
  assert.ok(fs.existsSync(path.join(c.root, 'Download/song.mp3')), 'audio untouched');
});

test('--exclude leaves matching names alone', () => {
  const c = setup();
  const r = run(c, ['--exclude', '.mp3', '--yes']);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(c.root, 'Download/song.mp3')), 'mp3 excluded');
  assert.ok(fs.existsSync(path.join(c.root, 'Download/Organized/Images')));
  assert.match(run(c, ['--exclude', '.mp3']).stdout, /by --exclude|Nothing to organize/);
});

test('a name that cannot be created (too long) is shortened, never crashes, nothing lost', () => {
  const c = setup();
  const longBase = 'x'.repeat(250);
  mk(c.root, `Download/sub1/${longBase}.txt`, 'one');
  mk(c.root, `Download/sub2/${longBase}.txt`, 'two');
  const before = snapshot(c.root);
  const r = run(c, ['--deep', '--yes']);
  assert.strictEqual(r.status, 0, r.stderr);
  const after = snapshot(c.root);
  assert.strictEqual(Object.keys(after).length, Object.keys(before).length, 'both long files still exist');
  assert.deepStrictEqual(Object.values(after).sort(), Object.values(before).sort());
  for (const k of Object.keys(after)) assert.ok(Buffer.byteLength(path.basename(k)) <= 255, 'name fits: ' + k.length);
  run(c, ['undo', '--yes']);
  assert.deepStrictEqual(snapshot(c.root), before);
});

test('an unreadable sub-folder is skipped, not a crash', () => {
  const c = setup();
  mk(c.root, 'Download/locked/secret.jpg', 'locked');
  fs.chmodSync(path.join(c.root, 'Download/locked'), 0o000);
  const r = run(c, ['--deep', '--yes']);
  fs.chmodSync(path.join(c.root, 'Download/locked'), 0o755);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(c.root, 'Download/locked/secret.jpg')), 'unreadable folder untouched');
  assert.ok(fs.existsSync(path.join(c.root, 'Download/Organized/Images')));
});

test('find matches part of the name and changes nothing', () => {
  const c = setup(); const before = snapshot(c.root);
  const r = run(c, ['find', 'img_2023']);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /IMG_20230415_101010\.jpg/);
  assert.match(r.stdout, /Found 2 file\(s\)/);
  assert.deepStrictEqual(snapshot(c.root), before);
  assert.match(run(c, ['find', 'zzz-nothing']).stdout, /No file with/);
  assert.notStrictEqual(run(c, ['find']).status, 0);
});

test('dupes: same size but different content is not a duplicate; --min-size filters', () => {
  const c = setup();
  mk(c.root, 'Download/same1.bin', 'AAAA');
  mk(c.root, 'Download/same2.bin', 'BBBB'); // same size, different bytes
  mk(c.root, 'Download/tiny1.txt', 'x');
  mk(c.root, 'Download/tiny2.txt', 'x'); // real duplicate, 1 byte
  mk(c.root, 'Download/big1.dat', 'Z'.repeat(2048));
  mk(c.root, 'Download/big2.dat', 'Z'.repeat(2048)); // real duplicate, 2 KB
  const r = run(c, ['dupes', '--json']);
  const j = JSON.parse(r.stdout);
  assert.strictEqual(j.sets, 3, 'jpg pair, tiny pair, 2 KB pair: ' + r.stdout);
  const names = JSON.stringify(j.groups);
  assert.ok(!names.includes('same1.bin'), 'same-size files are not duplicates');
  const r2 = run(c, ['dupes', '--min-size', '1', '--json']);
  const j2 = JSON.parse(r2.stdout);
  assert.strictEqual(j2.sets, 1, 'only the 2 KB pair is above --min-size 1 (KB): ' + r2.stdout);
  assert.match(JSON.stringify(j2.groups), /big/);
});

test('undo --list shows the runs and undo --run N restores one of them', () => {
  const c = setup(); const before = snapshot(c.root);
  run(c, ['dupes', '--move-dupes', '--yes']); // run 1 (older)
  const afterDupes = snapshot(c.root);
  run(c, ['--yes']); // run 2 (newest)
  const list = run(c, ['undo', '--list']);
  assert.match(list.stdout, /Past runs/);
  assert.match(list.stdout, /organize/);
  assert.match(list.stdout, /dupes/);
  const back = run(c, ['undo', '--run', '1', '--yes']); // 1 = newest = the organize run
  assert.strictEqual(back.status, 0, back.stderr);
  assert.ok(!fs.existsSync(path.join(c.root, 'Download/Organized')), 'organize run undone');
  assert.ok(fs.existsSync(path.join(c.root, 'Duplicates-Review')), 'dupes run still applied');
  assert.deepStrictEqual(snapshot(c.root), afterDupes);
  run(c, ['undo', '--yes']);
  assert.deepStrictEqual(snapshot(c.root), before);
  assert.notStrictEqual(run(c, ['undo', '--run', '9']).status, 0);
});

test('the next organize warns that an earlier run is not undone', () => {
  const c = setup();
  run(c, ['--yes']);
  const r = run(c, []);
  assert.match(r.stdout, /not undone yet/);
});

test('--json output is parseable for report and big', () => {
  const c = setup();
  const rep = JSON.parse(run(c, ['report', '--json']).stdout);
  assert.ok(rep.total > 0 && rep.byCategory.Images.n >= 1);
  const big = JSON.parse(run(c, ['big', '--json', '--top', '3']).stdout);
  assert.strictEqual(big.files.length, 3);
  assert.ok(big.files[0].size >= big.files[2].size);
});

test('old logs are pruned but a run that was not undone is kept', () => {
  const c = setup();
  run(c, ['--yes']); // one real, not-undone run
  const logs = path.join(c.home, 'logs');
  const real = fs.readdirSync(logs)[0];
  // 50 fake finished runs, older than the real one by name
  for (let i = 0; i < 50; i++) {
    fs.writeFileSync(path.join(logs, `20200101-${String(i).padStart(6, '0')}-1-organize.jsonl`),
      JSON.stringify({ t: 'header', version: '1.0.0', kind: 'organize', createdAt: '2020-01-01T00:00:00Z', root: c.root }) + '\n' +
      JSON.stringify({ t: 'intent', id: 1, from: '/a', to: '/b', dirs: [] }) + '\n' +
      JSON.stringify({ t: 'restored', id: 1 }) + '\n');
  }
  assert.ok(fs.readdirSync(logs).length > 40);
  mk(c.root, 'Download/later.txt', 'new work'); // so the next organize really moves something
  run(c, ['--yes']);
  const left = fs.readdirSync(logs);
  assert.ok(left.length <= 41, 'logs pruned to 40, got ' + left.length);
  assert.ok(left.includes(real), 'the unfinished run was kept');
});

test('update: swaps in a newer file with a backup, refuses junk, survives no network', async () => {
  const { spawn } = require('child_process');
  const c = setup();
  const copy = path.join(c.base, 'organize.js');
  fs.copyFileSync(SCRIPT, copy);
  const src = fs.readFileSync(SCRIPT, 'utf8');
  const dir = path.join(c.base, 'srv');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'organize.js'), src.replace(/const VERSION = '[^']+';/, "const VERSION = '9.9.9';"));
  fs.writeFileSync(path.join(dir, 'junk'), 'this is not a script');
  // the server runs in its own process: spawnSync below would block an in-process one
  const code = "const h=require('http'),f=require('fs'),p=require('path');const d=" + JSON.stringify(dir) +
    ";h.createServer((q,s)=>{try{s.end(f.readFileSync(p.join(d,q.url.slice(1))))}catch(e){s.statusCode=404;s.end('no')}})" +
    ".listen(0,'127.0.0.1',function(){console.log(this.address().port)})";
  const srv = spawn('node', ['-e', code]);
  const port = await new Promise((res, rej) => {
    srv.stdout.once('data', (b) => res(String(b).trim()));
    srv.once('error', rej);
  });
  const runU = (url) => spawnSync('node', [copy, 'update'], {
    env: { ...process.env, ORGANIZER_UPDATE_URL: url, ORGANIZER_HOME: c.home }, encoding: 'utf8',
  });
  try {
    const bad = runU(`http://127.0.0.1:${port}/junk`);
    assert.notStrictEqual(bad.status, 0);
    assert.match(bad.stderr, /did not look like organize\.js/);
    const ok = runU(`http://127.0.0.1:${port}/organize.js`);
    assert.strictEqual(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /Updated .* -> 9\.9\.9/);
    assert.ok(fs.existsSync(copy + '.bak'), 'backup kept');
    assert.match(fs.readFileSync(copy, 'utf8'), /9\.9\.9/);
    assert.match(runU(`http://127.0.0.1:${port}/organize.js`).stdout, /Already up to date/);
  } finally {
    srv.kill();
  }
  const offline = spawnSync('node', [copy, 'update'], {
    env: { ...process.env, ORGANIZER_UPDATE_URL: 'http://127.0.0.1:9/x' }, encoding: 'utf8',
  });
  assert.notStrictEqual(offline.status, 0);
  assert.match(offline.stderr, /Nothing was changed/);
});
