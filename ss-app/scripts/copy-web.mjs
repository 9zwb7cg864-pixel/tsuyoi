// ゲームのファイル（sausagesmash.com と同じもの）をアプリの中に入れる。管理用のページと試験用のファイルは入れない
import fs from 'node:fs'; import path from 'node:path';
const SRC = process.env.SS_SRC || new URL('../../sausage-smash', import.meta.url).pathname, DST = 'www';
const SKIP = new Set(['game_t.html', 't1.html', 't2.html', 't3.html', 't4.html', 'oldgame.html', 'lag.html', 'stats', 'reports', 'sales', '_headers', 'robots.txt', 'sitemap.xml', 'ref', 'app', 'fansite', 'ads.txt', 'app-ads.txt', 'index.html']);
fs.rmSync(DST, { recursive: true, force: true }); fs.mkdirSync(DST);
for (const n of fs.readdirSync(SRC)) { if (SKIP.has(n) || n.startsWith('.')) continue; fs.cpSync(path.join(SRC, n), path.join(DST, n), { recursive: true }); }
fs.rmSync(path.join(DST, 'chara', 'admin.html'), { force: true });
// アプリの版の番号（ゲームの SSV）。App Store に出す版を上げるたびに1つ進める（1.0＝2、1.0.1＝3、1.0.2＝4。1.0.3 はビルド28＝5 を審査から取り下げ、ビルド29〜＝6、1.0.4・1.0.5＝7、1.0.6＝8、1.0.7＝9、1.0.8＝10、1.0.9＝11、1.0.10＝12（出さずに 1.1.0 へまとめた）、1.1.0＝13）。
// サーバーの APP_VER がこれより大きいと「App Storeで更新してください」が出る。APP_MIN がこれより大きいと、6 以上のアプリはゲーム全体を止めて
// App Store へ案内する（5 以下はオンライン対戦だけ止まる）。ブラウザ版の番号は変えない
const APP_SSV = 13;
{ const g = path.join(DST, 'game.html'); let s = fs.readFileSync(g, 'utf8'), hit = 0;
  s = s.replace(/const SSV=(\d+);/, (_, n) => { hit++; return 'const SSV=' + Math.max(+n, APP_SSV) + ';'; });
  if (hit !== 1) { console.error('game.html に const SSV= が見つかりません'); process.exit(1); }
  fs.writeFileSync(g, s); }
// アプリはゲームの画面から始める
fs.copyFileSync(path.join(DST, 'game.html'), path.join(DST, 'index.html'));
console.log('copied', fs.readdirSync(DST).length, 'items');
