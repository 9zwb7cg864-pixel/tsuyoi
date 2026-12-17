/* ===== 利用状況の集計（bocch と同じ仕組み）=====
   ・遊んだ時間・試合の数・訪問を、bocch の中継サーバーの Sausage Smash 用の置き場（ss-v1-stats）に送る
   ・送るのは端末ごとのランダムIDと数だけ（名前・フレンド番号・試合の記録は送らない）
   ・入口（index.html）とゲーム本体（game.html）の両方で読む。?nostat=1 を付けると送らない
   ・見るページ：stats/（パスワードは bocch の利用状況と同じ） */
(function(){
 var Q=location.search;
 var RELAY='https://bocch.9zwb7cg864.workers.dev/';
 {var m=Q.match(/[?&]relay=([^&]+)/);if(m&&/^(localhost|127\.0\.0\.1)$/.test(location.hostname))RELAY=decodeURIComponent(m[1]);}   // 手元の試験だけ
 var OFF=/[?&](nostat|edit|pose|demo)=/.test(Q)||!!window.__ssGo;
 var LS={g:function(k){try{return localStorage.getItem(k);}catch(e){return null;}},s:function(k,v){try{localStorage.setItem(k,v);}catch(e){}}};
 function sid(){var v=LS.g('ss-sid');if(!v||!/^[a-z0-9]{8,32}$/.test(v)){v=(Math.random().toString(36).slice(2,10)+Date.now().toString(36)).replace(/[^a-z0-9]/g,'');LS.s('ss-sid',v);}return v;}
 function send(o,beacon){if(OFF)return;try{var d=sid();if(!d)return;var b={d:d};for(var k in o)b[k]=o[k];var body=JSON.stringify(b),url=RELAY+'ss-v1-tally/note';   // 「stats」「hit」は広告ブロッカーに止められやすいので別名で送る
  if(beacon&&navigator.sendBeacon&&navigator.sendBeacon(url,body))return;fetch(url,{method:'POST',body:body,keepalive:true}).catch(function(){});}catch(e){}}
 var jd=function(){return new Date(Date.now()+9*3600e3).toISOString().slice(0,10);};
 var alone=false;try{alone=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches;}catch(e){}
 /* 端末ごとに1回だけ */
 function first(k,f){if(LS.g(k))return;LS.s(k,'1');var o={};o[f]=1;send(o);}
 /* 入口の計測：初めて来た端末の初日だけ、各段階を1回ずつ */
 var ent=false;{var e=LS.g('ss-ent');if(e===null&&!LS.g('ss-fd')){LS.s('ss-ent',jd());ent=true;}else ent=e===jd();}
 function once(k,o,b){if(!ent||LS.g('ss-e-'+k))return;LS.s('ss-e-'+k,'1');send(o,b);}
 var game=/game(\.html)?$/.test(location.pathname);
 window.ssStat={send:send,first:first,once:once,ent:function(){return ent;},
  feat:function(f){send({ft:f});}};
 if(OFF)return;
 /* 開いた（すぐ帰った人も含む）と、来た場所・言語・端末 */
 once('n0',{n0:1});
 {var q=new URLSearchParams(Q),rf=(q.get('ref')||q.get('utm_source')||'').toLowerCase(),h='',ref=document.referrer;try{var r0=sessionStorage.getItem('ss-ref');if(r0!==null)ref=r0;}catch(x){}try{h=new URL(ref).hostname.toLowerCase();}catch(x){}
  var src=rf?(/^(tt|tiktok)$/.test(rf)?'tt':/yt|youtube/.test(rf)?'yt':/^x$|twitter/.test(rf)?'x':/note/.test(rf)?'nt':/^igs$/.test(rf)?'igs':/^ig$|instagram/.test(rf)?'ig':/^dc$|discord/.test(rf)?'dc':/^rd$|reddit/.test(rf)?'rd':/^ln$|line/.test(rf)?'ln':'o')
   :(!h||/github\.io$/.test(h))?'dr':/(youtube\.com|youtu\.be)$/.test(h)?'yt':/(^|\.)(t\.co|x\.com|twitter\.com)$/.test(h)?'x':/note\.com$/.test(h)?'nt':/(^|\.)google\./.test(h)?'gs':/(bing|yahoo|duckduckgo|naver)\./.test(h)?'sr':/reddit\.com$/.test(h)?'rd':/(^|\.)instagram\.com$/.test(h)?'ig':/(^|\.)discord(app)?\.com$/.test(h)?'dc':/(^|\.)line\.me$/.test(h)?'ln':/(^|\.)tiktok\.com$/.test(h)?'tt':/(facebook|threads)\./.test(h)?'sn':'o';
  var lg=(((navigator.language||'').slice(0,2).toLowerCase()).match(/^[a-z]{2}$/)||['xx'])[0];
  var dv=(/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform)))?'m':'d';
  once('x',{src:src,lg:lg,dv:dv});}
 /* 開いた端末を数える（表示が落ち着いてから）。初めて開いた日を覚え、次の日・7日以内にまた来たかを1回だけ送る */
 setTimeout(function(){var o={o:1},today=jd(),fd=LS.g('ss-fd');
  if(!fd){LS.s('ss-fd',today);o.nv=1;}
  else if(fd!==today){var diff=Math.round((Date.parse(today)-Date.parse(fd))/864e5);
   if(diff===1&&!LS.g('ss-r1')){LS.s('ss-r1','1');o.r1=1;if(alone)o.ar1=1;}
   if(diff>=1&&diff<=7&&!LS.g('ss-r7')){LS.s('ss-r7','1');o.r7=1;}}
  if(game&&alone&&!LS.g('ss-a2l')){LS.s('ss-a2l','1');o.a2l=1;}   // ホーム画面のアイコンから開いた
  send(o);},4000);
 /* 1試合も始めずに離れるまでの時間（初日だけ） */
 function quit(){if(LS.g('ss-fs')||!ent)return;var t=performance.now()/1000;var o={};o[t<10?'q1':t<30?'q2':t<120?'q3':'q4']=1;once('q',o,true);}
 addEventListener('pagehide',quit);document.addEventListener('visibilitychange',function(){if(document.hidden)quit();});
})();
