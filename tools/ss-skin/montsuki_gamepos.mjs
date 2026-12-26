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
const formalThumb = mode === 'thumb' && key === 'sausage_montsuki';
const ch = key.split('_')[0];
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

await wear(key);await pg.waitForTimeout(1500);
const r=await pg.evaluate(()=>{const R=P[0].rig,m=R.sau.m;m.updateMatrixWorld();const g=m.geometry,pa=g.attributes.position;const q=P[0];
 return {n:pa.count,arr:Array.from(pa.array),mw:m.matrixWorld.elements,px:q.x,pz:q.z,uv:Array.from(g.attributes.uv.array.slice(0,20)),idx:g.index?g.index.count:0};});
fs.writeFileSync('/tmp/ny/neck/gamepos.json',JSON.stringify(r));console.log(r.n,r.idx,r.mw,r.px,r.pz);
await br.close(); srv.close(); process.exit(0);
