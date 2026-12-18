// ラグ対策の試験ページ（sausage-smash/lag.html）を、いまの game.html から作る。
//   node tools/mk-lag-page.mjs [もとにする game.html]   （何も付けなければ sausage-smash/game.html）
// ・本番の保存・アカウントと混ざらないよう、保存の置き場を「lg:」付きにし、アカウントの通信は止める（部屋の番号でつなぐ対戦だけできる）
// ・ホームの画面の上のボタンで「新／新＋なめらか／旧」を切りかえる（次に作る・入る部屋から効く）。試合中は右上の遅れの表示の横に、いまの相手と新しい通信で話しているかが出る
// ・検索に出さない。アプリには入れない（ss-app/scripts/copy-web.mjs の SKIP）
import {readFileSync, writeFileSync} from 'node:fs';
const src = process.argv[2] || new URL('../sausage-smash/game.html', import.meta.url), dst = new URL('../sausage-smash/lag.html', import.meta.url);
let s = readFileSync(src, 'utf8');
const rep = (a, b) => { if (s.split(a).length !== 2) throw new Error('置きかえる所が1つではない: ' + a.slice(0, 60)); s = s.replace(a, () => b); };
const head = `<meta charset="utf-8"><meta name="robots" content="noindex,nofollow">
<script>/* 試験ページの囲い（本番の保存・サーバーと混ざらないようにする） */(function(){var P='lg:',S=Storage.prototype,g=S.getItem,st=S.setItem,rm=S.removeItem,ky=S.key;
S.getItem=function(k){return g.call(this,P+k);};S.setItem=function(k,v){return st.call(this,P+k,v);};S.removeItem=function(k){return rm.call(this,P+k);};
S.clear=function(){var d=[];for(var i=0;i<this.length;i++){var k=ky.call(this,i);if(k&&k.indexOf(P)===0)d.push(k);}for(var j=0;j<d.length;j++)rm.call(this,d[j]);};
try{var io=IDBFactory.prototype.open,idl=IDBFactory.prototype.deleteDatabase;IDBFactory.prototype.open=function(n,v){return v===undefined?io.call(this,'lg-'+n):io.call(this,'lg-'+n,v);};IDBFactory.prototype.deleteDatabase=function(n){return idl.call(this,'lg-'+n);};}catch(e){}
var f0=window.fetch;window.fetch=function(u,o){try{var s=String(u&&u.url||u);if(/bocch\\.9zwb7cg864\\.workers\\.dev/.test(s)&&!/\\/ss-v1-acct\\/(turn|bst|ocheck)$/.test(s)&&!/\\/ss-v1-peer\\//.test(s))return Promise.reject(new TypeError('test page: blocked'));}catch(e){}return f0.apply(this,arguments);};
try{navigator.sendBeacon=function(){return true;};}catch(e){}
/* ラグ対策の切りかえ：1＝新、2＝新＋なめらか、0＝旧（今の本番と同じ通信） */
var m=parseInt(localStorage.getItem('ss-lagm'),10);if(!(m===0||m===1||m===2))m=1;window.SS_LAG=m;window.SS_LAGT=1;
addEventListener('DOMContentLoaded',function(){var b=document.createElement('button'),N={1:'ラグ対策：新',2:'ラグ対策：新＋なめらか',0:'ラグ対策：旧（今の本番と同じ）'};
 b.style.cssText='position:fixed;left:50%;transform:translateX(-50%);top:calc(66px + env(safe-area-inset-top));z-index:99999;white-space:nowrap;padding:9px 12px;border-radius:12px;border:2px solid #fff;background:#170a2e;color:#ffd23f;font:900 13px/1.2 "Hiragino Sans","Noto Sans JP",system-ui,sans-serif';
 var up=function(){b.textContent=N[window.SS_LAG]+'　▸ 押すと切りかえ';};up();
 b.addEventListener('click',function(e){e.stopPropagation();window.SS_LAG={1:2,2:0,0:1}[window.SS_LAG];try{localStorage.setItem('ss-lagm',String(window.SS_LAG));}catch(x){}up();});
 document.body.appendChild(b);
 setInterval(function(){try{var h=document.getElementById('uMd');b.style.display=(typeof NET!=='undefined'&&NET)||!h||!h.offsetParent?'none':'';}catch(x){}},400);});})();</script>`;   // ボタンはホームの画面だけに出す
rep('<meta charset="utf-8">', head);
{ const m = s.match(/' 版\d+\/\d+[a-z0-9]*'/g); if (!m || m.length !== 1) throw new Error('版の表示が見つからない'); s = s.replace(m[0], m[0].slice(0, -1) + " ラグ試験1'"); }
rep('<title>', '<title>【ラグ対策の試験】');
writeFileSync(dst, s);
console.log('lag.html', s.length);
