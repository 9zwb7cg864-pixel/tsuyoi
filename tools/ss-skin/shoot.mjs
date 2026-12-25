// ゲームの中で衣装を着せて撮る（確認用の絵と、ショップ・スキン欄に使う衣装の絵）
//
//   node shoot.mjs check <衣装キー> [glbのフォルダ] [出力フォルダ]
//      → <出力>/<キー>_check.jpg … 構えのポーズを 前・斜め・横・後ろ から。元のキャラ（衣装なし）を上の段に並べる
//   node shoot.mjs thumb <衣装キー> [glbのフォルダ] [出力フォルダ]
//      → <出力>/cos_<キー>.webp（160px、構えのポーズ・背景なし）と cos_<キー>_big.webp（480px）
//
//   衣装キー：例 sausage_santa（キャラ名_衣装名。COSDに無ければその場で足して着せる）
//   glbのフォルダ：cos_<キー>.glb をここから読む（省くとゲームのフォルダのもの）
//
// Tポーズの絵は使わない（12/16「Tポーズはだめ」）。ゲームの ?pose=ready で撮る。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GAME = path.resolve(HERE, '../../sausage-smash');
const [mode = 'check', key = 'sausage_santa', glbDir0 = GAME, outDir = '/tmp/skin-shots', tag = ''] = process.argv.slice(2);
const glbDir = path.resolve(glbDir0);
const base = !key.includes('_');                    // hotdog のようにキャラ名だけなら、衣装ではなくキャラそのものを撮る（上の段はソーセージ）
let ch = key.split('_')[0];
const formalThumb = mode === 'thumb' && key === 'sausage_montsuki';
fs.mkdirSync(outDir, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.json': 'application/json', '.css': 'text/css', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/') p = '/game.html';
  let f = path.join(GAME, p);
  const b = path.basename(p);
  if (/^cos_.*\.glb$/.test(b) && fs.existsSync(path.join(glbDir, b))) f = path.join(glbDir, b);   // 作ったばかりの衣装を読む
  if (!f.startsWith(GAME) && !f.startsWith(path.resolve(glbDir))) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
}).listen(0);
const port = srv.address().port;

const exe = ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f));
const br = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await br.newPage({ viewport: { width: 900, height: 900 } });
pg.on('pageerror', e => console.log('page error:', e.message, e.stack));
await pg.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, r => r.abort());       // 外への通信はしない
await pg.goto(`http://127.0.0.1:${port}/game.html?pose=ready`, { waitUntil: 'domcontentloaded' });
await pg.waitForFunction(() => typeof P !== 'undefined' && P[0] && P[0].rig && P[0].rig.sau && window.COSD, null, { timeout: 60000 });

// 着せる（cos=null なら元のキャラ）
const wear = async cos => {
  if (base) { ch = cos ? key : 'sausage'; cos = null; }
  await pg.evaluate(([ch, cos]) => {
    if (cos && !COSD.find(x => x && x.k === cos)) COSD.push({ k: cos, ch, n: 'test', glb: 1, noHat: 1 });
    PRF.ch = Object.assign({}, PRF.ch, { eq: ch, own: Object.assign({}, PRF.ch && PRF.ch.own, { [ch]: 1 }) });
    PRF.cos = { own: cos ? { [cos]: 1 } : {}, eq: cos ? { [ch]: cos } : {} };
  }, [ch, cos]);
  const want = cos ? 'cos_' + cos : ch;
  await pg.waitForFunction(w => { const R = P[0].rig; return R.sauK === w && R.sau && R.sau.M && R.sau.M.ready && R.sau.M.k === w; }, want, { timeout: 60000 });
  await pg.waitForTimeout(800);
};

// カメラ：renderer.render の直前に、選手のまわりの決めた位置へ
await pg.evaluate(() => {
  const r0 = renderer.render.bind(renderer);
  renderer.render = (s, c) => {
    const V = window.__VIEW;
    if (V) {
      const q = P[0], a = V.yaw * Math.PI / 180;
      c.position.set(q.x + Math.sin(a) * V.d, V.y, q.z - Math.cos(a) * V.d);   // yaw 0 = 正面（選手はカメラ側の -z を向いている）
      c.lookAt(q.x, V.ly, q.z); c.fov = V.fov || 30; c.updateProjectionMatrix();
    }
    if (window.__ONLY) {                                                         // 背景なし：選手とラケットだけ
      const R = P[0].rig, keep = new Set([R.sau.m, R.sau.o, R.rhead, R.shaft && R.shaft.g, R.sau.hat].filter(Boolean));
      const hid = [];
      for (const o of s.children) if (o.visible && !keep.has(o) && !o.isLight) { o.visible = false; hid.push(o); }
      const bg = s.background, fog = s.fog; s.fog = null;
      if (window.__ONLY === 'transparent') {
        // ガットの半透明部分にも背景色を残さない。
        const out = window.__alpha || (window.__alpha = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }));
        if (out.domElement.width !== 900) out.setSize(900, 900);
        s.background = null;
        out.render(s, c);
      } else {
        s.background = new THREE.Color(window.__ONLY);
        r0(s, c);
      }
      hid.forEach(o => o.visible = true); s.background = bg; s.fog = fog; return;
    }
    r0(s, c);
  };
});
const shot = async (view, only) => {
  await pg.evaluate(([v, o]) => { window.__VIEW = v; window.__ONLY = o; }, [view, only || null]);
  await pg.waitForTimeout(350);
  const url = await pg.evaluate(() => { renderer.render(scene, camera); return (window.__alpha || renderer).domElement.toDataURL('image/png'); });   // 描いてすぐ読む（preserveDrawingBufferが無いので）
  return Buffer.from(url.split(',')[1], 'base64');
};

const tmp = fs.mkdtempSync('/tmp/shoot-');
if (mode === 'spin') {
  // ぐるっと：衣装を45度ずつ8方向から（構えのポーズ）
  await wear(key);
  const files = [];
  for (let i = 0; i < 8; i++) { const f = path.join(tmp, `s${i}.png`); fs.writeFileSync(f, await shot({ yaw: i * 45, d: 4.2, y: 1.25, ly: 0.9, fov: 28 }, '#d8dde8')); files.push(f); }
  const out = path.join(outDir, `${key}${tag}_spin.jpg`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap(f => ['-i', f]), '-filter_complex',
    files.map((_, i) => `[${i}:v]crop=600:760:150:40[v${i}]`).join(';') + ';' +
    `[v0][v1][v2][v3]hstack=4[t];[v4][v5][v6][v7]hstack=4[b];[t][b]vstack=2`, '-q:v', '2', out]);
  console.log('wrote', out);
} else if (mode === 'close') {
  // 前に言われた所を大きく：顔（目の縁）と、お尻の後ろ（脚の残骸）。上：元のキャラ　下：衣装
  const views = [{ yaw: 0, d: 1.5, y: +(process.env.FY || 1.3), ly: +(process.env.FY || 1.3), fov: 24 }, { yaw: 35, d: 1.5, y: +(process.env.FY || 1.3), ly: +(process.env.FY || 1.3), fov: 24 },
                 { yaw: 180, d: 2.2, y: 0.55, ly: 0.75, fov: 26 }, { yaw: 150, d: 2.2, y: 0.4, ly: 0.7, fov: 26 }];
  const files = [];
  for (const [row, cos] of [['a', null], ['b', key]]) {
    await wear(cos);
    for (let i = 0; i < views.length; i++) { const f = path.join(tmp, `${row}${i}.png`); fs.writeFileSync(f, await shot(views[i], '#d8dde8')); files.push(f); }
  }
  const out = path.join(outDir, `${key}${tag}_close.jpg`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap(f => ['-i', f]), '-filter_complex',
    files.map((_, i) => `[${i}:v]crop=600:600:150:150,scale=360:360[v${i}]`).join(';') + ';' +
    `[v0][v1][v2][v3]hstack=4[t];[v4][v5][v6][v7]hstack=4[b];[t][b]vstack=2`, '-q:v', '3', out]);
  console.log('wrote', out);
} else if (mode === 'at') {
  // 気になる所を大きく：AT='[{"yaw":180,"d":1.6,"y":0.5,"ly":0.6,"fov":20}, …]'
  await wear(key);
  const files = [];
  for (const [i, v] of JSON.parse(process.env.AT).entries()) { const f = path.join(tmp, `v${i}.png`); fs.writeFileSync(f, await shot(v, '#d8dde8')); files.push(f); }
  const out = path.join(outDir, `${key}${tag}_at.jpg`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap(f => ['-i', f]), '-filter_complex', files.map((_, i) => `[${i}:v]scale=640:640[v${i}]`).join(';') + ';' + files.map((_, i) => `[v${i}]`).join('') + `hstack=${files.length}`, '-q:v', '3', out]);
} else if (mode === 'feet') {
  // 足元を大きく（下駄・くつ）：前・斜め・横・後ろ。上：元のキャラ　下：衣装
  const views = [0, 40, 90, 180].map(yaw => ({ yaw, d: +(process.env.FD || 2.6), y: +(process.env.FYY || 0.4), ly: +(process.env.FLY || 0.12), fov: +(process.env.FF || 26) }));
  const files = [];
  for (const [row, cos] of [['a', null], ['b', key]]) {
    await wear(cos);
    for (let i = 0; i < views.length; i++) { const f = path.join(tmp, `${row}${i}.png`); fs.writeFileSync(f, await shot(views[i], '#d8dde8')); files.push(f); }
  }
  const out = path.join(outDir, `${key}${tag}_feet.jpg`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap(f => ['-i', f]), '-filter_complex',
    files.map((_, i) => `[${i}:v]crop=600:600:150:150,scale=360:360[v${i}]`).join(';') + ';' +
    `[v0][v1][v2][v3]hstack=4[t];[v4][v5][v6][v7]hstack=4[b];[t][b]vstack=2`, '-q:v', '3', out]);
  console.log('wrote', out);
} else if (mode === 'check') {
  const views = [{ yaw: 0 }, { yaw: 40 }, { yaw: 90 }, { yaw: 180 }].map(v => Object.assign({ d: 4.6, y: 1.3, ly: 0.95, fov: 28 }, v));
  const files = [];
  for (const [row, cos] of [['a', null], ['b', key]]) {
    await wear(cos);
    for (let i = 0; i < views.length; i++) { const f = path.join(tmp, `${row}${i}.png`); fs.writeFileSync(f, await shot(views[i], '#d8dde8')); files.push(f); }
  }
  const out = path.join(outDir, `${key}${tag}_check.jpg`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap(f => ['-i', f]), '-filter_complex',
    files.map((_, i) => `[${i}:v]crop=600:760:150:40,scale=300:380[v${i}]`).join(';') + ';' +
    `[v0][v1][v2][v3]hstack=4[t];[v4][v5][v6][v7]hstack=4[b];[t][b]vstack=2`, '-q:v', '3', out]);
  console.log('wrote', out, '（上：元のキャラ　下：衣装　左から 前・斜め・横・後ろ）');
} else {
  await wear(key);
  const G = '#ff00ff';   // マゼンタで抜く（緑だとラケットのふちまで抜けた）
  const raw = path.join(tmp, 'g.png');
  const pose = formalThumb ? { yaw: 9, d: 5.8, y: .88, ly: .73, fov: 26 } : { yaw: -10, d: 5.4, y: 1.25, ly: 0.8, fov: 26 };
  fs.writeFileSync(raw, await shot(pose, formalThumb ? 'transparent' : G));
  // 背景色を抜いて、まわりを切って正方形に
  for (const [name, px] of [[`cos_${key}.webp`, 160], [`cos_${key}_big.webp`, 480]]) {
    const out = path.join(outDir, name);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-vf',
      (formalThumb ? '' : 'colorkey=0xff00ff:0.28:0.06,') + `crop=640:640:130:110,scale=${px}:${px}:flags=lanczos`, '-c:v', 'libwebp', '-lossless', '0', '-q:v', '90', out]);
    console.log('wrote', out);
  }
}
await br.close(); srv.close();
