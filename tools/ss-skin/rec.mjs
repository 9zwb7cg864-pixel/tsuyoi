// 試合中の衣装を30fpsのなめらかな動画にする（ゲームの時計を1/30秒ずつ進めて1枚ずつ撮る）
//   node rec.mjs <衣装キー> <出力mp4> [秒数]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
const HERE = path.dirname(fileURLToPath(import.meta.url)), GAME = path.resolve(HERE, '../../sausage-smash');
const [key, out, secs = '10'] = process.argv.slice(2);
const K = key.includes('_') ? 'cos_' + key : key;   // キャラ名だけならキャラそのもの
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/game.html'; const f = path.join(GAME, p);
  if (!f.startsWith(GAME)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(d); }); }).listen(0);
const br = await chromium.launch({ executablePath: fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : '/usr/bin/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
pg.on('pageerror', e => console.log('page error:', e.message));
await pg.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, r => r.abort());
await pg.addInitScript(() => { let T = 0, Q = []; performance.now = () => T; window.requestAnimationFrame = cb => (Q.push(cb), Q.length);
  window.cancelAnimationFrame = () => {}; window.__step = dt => { T += dt; const q = Q; Q = []; q.forEach(f => { try { f(T); } catch (e) { console.log(e); } }); }; });
await pg.goto(`http://127.0.0.1:${srv.address().port}/game.html?demo=1`, { waitUntil: 'domcontentloaded' });
for (let i = 0; i < 600; i++) { await pg.evaluate(() => window.__step(1000 / 30)); await pg.waitForTimeout(15);
  if (await pg.evaluate(() => typeof P !== 'undefined' && P[0] && P[0].rig && P[0].rig.sau && window.sauSwap && typeof phase !== 'undefined' && phase === 'rally')) break; }
await pg.evaluate(k => { const s0 = window.sauSwap; window.sauSwap = (R, kk) => s0(R, R === P[0].rig ? k : kk); s0(P[0].rig, k);
  const r0 = renderer.render.bind(renderer); window.__yaw = 0;
  renderer.render = (s, c) => { const q = P[0], a = window.__yaw * Math.PI / 180; c.position.set(q.x + Math.sin(a) * 4.2, 1.5, q.z - Math.cos(a) * 4.2); c.lookAt(q.x, 0.9, q.z); c.fov = 36; c.updateProjectionMatrix(); r0(s, c); }; }, K);
for (let i = 0; i < 200; i++) { await pg.evaluate(() => window.__step(1000 / 30)); await pg.waitForTimeout(10);
  if (await pg.evaluate(k => P[0].rig.sau.M && P[0].rig.sau.M.ready && P[0].rig.sau.M.k === k, K)) break; }
const dir = fs.mkdtempSync('/tmp/rec-'), N = Math.round(+secs * 30);
if (process.env.BEFORE_GLB) await (await import("./montsuki_stretch.mjs")).measure(pg, process.env.BEFORE_GLB, N);
for (let i = 0; i < N; i++) {
  const url = await pg.evaluate(y => { window.__yaw = y; window.__step(1000 / 30); window.measureFrame?.(); return renderer.domElement.toDataURL('image/jpeg', 0.92); }, 20 * Math.sin(i / N * Math.PI * 2) + (i / N) * 360);
  fs.writeFileSync(path.join(dir, String(i).padStart(4, '0') + '.jpg'), Buffer.from(url.split(',')[1], 'base64'));
}
if (process.env.BEFORE_GLB) console.log(JSON.stringify(await pg.evaluate(() => window.stretchReport()), null, 2));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(dir, '%04d.jpg'), '-vf', 'scale=1280:-2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', out]);
console.log('wrote', out); await br.close(); srv.close();
