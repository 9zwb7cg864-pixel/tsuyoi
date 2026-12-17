// 何着かを続けて試合で着せ、30fpsのなめらかな1本の動画にする（衣装名を左上に出す）
//   node rec_many.mjs <出力mp4> <秒数/着> <キー:名前> [<キー:名前> ...]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
const HERE = path.dirname(fileURLToPath(import.meta.url)), GAME = path.resolve(HERE, '../../sausage-smash');
const [out, secs, ...items] = process.argv.slice(2);
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/game.html'; const f = path.join(GAME, p);
  if (!f.startsWith(GAME)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(d); }); }).listen(0);
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
pg.on('pageerror', e => console.log('page error:', e.message));
await pg.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, r => r.abort());
await pg.addInitScript(() => { let T = 0, Q = []; performance.now = () => T; window.requestAnimationFrame = cb => (Q.push(cb), Q.length);
  window.cancelAnimationFrame = () => {}; window.__step = dt => { T += dt; const q = Q; Q = []; q.forEach(f => { try { f(T); } catch (e) { console.log(e); } }); }; });
await pg.goto(`http://127.0.0.1:${srv.address().port}/game.html?demo=1`, { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 600; i++) { await pg.evaluate(() => window.__step(1000 / 30)); await pg.waitForTimeout(15);
  if (await pg.evaluate(() => typeof P !== 'undefined' && P[0] && P[0].rig && P[0].rig.sau && window.sauSwap && typeof phase !== 'undefined' && phase === 'play')) break; }
await pg.evaluate(() => { window.__k = null; const s0 = window.sauSwap; window.__s0 = s0; window.sauSwap = (R, kk) => s0(R, R === P[0].rig && window.__k ? 'cos_' + window.__k : kk);
  const r0 = renderer.render.bind(renderer); window.__yaw = 0;
  renderer.render = (s, c) => { const q = P[0], a = window.__yaw * Math.PI / 180; const sg = q.z >= 0 ? 1 : -1, dz = Math.min(Math.cos(a) * 4.4, Math.abs(q.z) - 0.4); c.position.set(q.x + Math.sin(a) * 4.4, 2.0, q.z - sg * dz); c.lookAt(q.x, 0.9, q.z); c.fov = 38; c.updateProjectionMatrix(); r0(s, c); }; });
const dir = fs.mkdtempSync('/tmp/recm-'), N = Math.round(+secs * 30); let n = 0; const marks = [];
for (const it of items) { const [key, name] = it.split(':');
  // 試合の外（キャラ選択の衣装）に関係なく P[0] だけ着替える。チームの色は元のまま
  await pg.evaluate(k => { window.__k = k; window.__s0(P[0].rig, 'cos_' + k); }, key);
  for (let i = 0; i < 200; i++) { await pg.evaluate(() => window.__step(1000 / 30)); if (await pg.evaluate(k => P[0].rig.sau.M && P[0].rig.sau.M.ready && P[0].rig.sau.M.k === 'cos_' + k, key)) break; }
  marks.push([n / 30, (n + N) / 30, name]);
  for (let i = 0; i < N; i++) {
    const url = await pg.evaluate(y => { window.__yaw = y; window.__step(1000 / 30); return renderer.domElement.toDataURL('image/jpeg', 0.9); }, (60 + 25 * Math.sin(i / N * Math.PI * 2)) * (i % 2 ? 1 : 1));
    fs.writeFileSync(path.join(dir, String(n++).padStart(5, '0') + '.jpg'), Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log('done', key);
}
const font = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc';
const vf = ['scale=1280:-2', ...marks.map(([a, b, t]) => `drawtext=fontfile=${font}:text='${t}':x=40:y=34:fontsize=56:fontcolor=white:borderw=5:bordercolor=black@0.8:enable='between(t,${a.toFixed(3)},${(b - 0.001).toFixed(3)})'`)].join(',');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(dir, '%05d.jpg'), '-vf', vf, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', out]);
console.log('wrote', out); await br.close(); srv.close();
