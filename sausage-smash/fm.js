/* ===== 初めての人の1試合目（2026-12-26 試作）=====
   初めて開いた人は、読み込みが終わったらホームを通らずに、いちばん弱いCPUとの5点の試合を始める。操作は試合の中で1つずつ出す。
   ログインボーナス・メール・投稿キャンペーンなどの窓は、1試合目が終わってホームに戻るまで出さない（fmAfter で待たせる）。
   window.FMH（まだ1試合目の前か）と fmAfter は game.html の先頭で決めている。?first=1 で、遊んだことのある端末でも試せる（本番では効かない） */
(function(){
 if(!window.FMH)return;
 const LS={g:k=>{try{return localStorage.getItem(k);}catch(e){return null;}},s:(k,v)=>{try{localStorage.setItem(k,v);}catch(e){}}};
 const PC=window.matchMedia&&matchMedia('(pointer:fine)').matches&&!('ontouchstart' in window),INK='#170a2e';
 const release=()=>{if(!window.FMH)return;window.FMH=false;const q=window.__fmQ||[];window.__fmQ=[];for(const f of q)try{f();}catch(e){}};
 if(!window.FMF&&((typeof PRF!=='undefined'&&PRF.games)|0)>0){release();return;}
 let on=false,seen=false;window.FM=()=>on;
 /* 強さと点数：この試合だけ */
 const lv0=window.cpuLv;window.cpuLv=function(){return on?0:lv0.apply(this,arguments);};
 const wn0=window.scrWin;window.scrWin=function(){return on&&!window.SCR?5:wn0?wn0.apply(this,arguments):11;};
 /* 操作の案内 */
 const o=[];for(let i=0;i<12;i++){const t=i/12*Math.PI*2;o.push((Math.cos(t)*2).toFixed(2)+'px '+(Math.sin(t)*2).toFixed(2)+'px 0 '+INK);}
 const st=document.createElement('style');st.textContent='#fm{position:fixed;z-index:30;left:50%;bottom:calc(var(--sab,0px) + 14px);transform:translateX(-50%);display:none;pointer-events:none;text-align:center;white-space:nowrap;color:#fff;font:900 20px/27px "LIL","Hiragino Sans","Noto Sans JP",system-ui,sans-serif;text-shadow:'+o.join(',')+'}'+
  '#fm.on{display:block}#fm .c{border:3px solid '+INK+';border-radius:14px;background:linear-gradient(180deg,#5b35b8,#3a1f7c);box-shadow:0 4px 0 '+INK+';padding:7px 20px 9px}#fm b{color:#ffe066;font-weight:900}#fm.ok .c{background:linear-gradient(180deg,#3bc46a,#1f8a45)}body.fm #hint,body.fmr #rXc,body.fmr #rHm{display:none!important}'+
  '.fmZ{position:fixed;z-index:29;bottom:0;top:42%;width:50%;display:none;pointer-events:none;align-items:center;justify-content:center;background:radial-gradient(closest-side,rgba(255,224,102,.30),rgba(255,224,102,0))}.fmZ.on{display:flex}.fmZ i{width:58px;height:58px;border-radius:50%;border:4px solid #fff;background:rgba(255,224,102,.75);box-shadow:0 0 0 3px '+INK+'}'+
  '#fmL{left:0}#fmR{right:0}#fmL i{animation:fmL 1.1s infinite ease-out}#fmR i{animation:fmR 1.1s infinite ease-out}@keyframes fmL{0%{transform:translate(-26px,0);opacity:0}25%{opacity:1}70%{transform:translate(44px,0);opacity:1}100%{transform:translate(52px,0);opacity:0}}@keyframes fmR{0%{transform:translate(0,40px);opacity:0}25%{opacity:1}70%{transform:translate(0,-40px);opacity:1}100%{transform:translate(0,-48px);opacity:0}}';
 document.head.appendChild(st);
 const C=document.createElement('div');C.id='fm';C.innerHTML='<div class="c"></div>';
 const ZL=document.createElement('div'),ZR=document.createElement('div');ZL.id='fmL';ZR.id='fmR';for(const z of[ZL,ZR]){z.className='fmZ';z.innerHTML='<i></i>';}
 const TX=PC?{sv:'<b>左ボタンを押したまま、上へ動かして</b> サーブ！',mv:'<b>WASD</b>で、球が落ちる輪へ動こう',ht:'輪が重なったら、<b>左ボタンを押したまま上へ</b>',ok:'ナイス！ その調子'}
  :{sv:'<b>右の親指を上にはじいて</b> サーブ！',mv:'<b>左の親指をはじいて</b> 球が落ちる輪へ動こう',ht:'輪が重なったら、<b>右の親指を上にはじく</b>',ok:'ナイス！ その調子'};
 let cur='';function card(k){if(k===cur)return;cur=k;C.classList.toggle('on',!!k);C.classList.toggle('ok',k==='ok');if(k)C.firstChild.innerHTML=TX[k];if(!PC){ZL.classList.toggle('on',k==='mv');ZR.classList.toggle('on',k==='sv'||k==='ht');}}
 let moved=0,hits=0,okT=0,lastF=-1;
 const ff=window.footFlick;if(ff)window.footFlick=function(i){const r=ff.apply(this,arguments);if(on&&i===0&&phase==='rally')moved++;return r;};
 if(PC)addEventListener('keydown',e=>{if(on&&e.key&&e.key.length===1&&'wasd'.includes(e.key.toLowerCase())&&phase==='rally')moved++;});
 const f0=window.fire;window.fire=function(i,p,type){if(on&&i===0&&type!=='long'&&type!=='short'){hits++;if(hits===2)okT=performance.now()+1300;}return f0.apply(this,arguments);};
 function guide(){if(!on)return;const now=performance.now();
  if(phase==='serve'&&server===0&&hits<4)return card('sv');
  if(now<okT)return card('ok');
  if(phase==='rally'&&hits<2&&B.live&&tm(B.hitter)===1)return card(P[0]&&landM.visible&&Math.hypot(landM.position.x-P[0].x,landM.position.z-P[0].z)>1.5&&moved<3?'mv':'ht');
  if(phase==='rally'&&hits<2&&B.live)return;card('');}
 function stop(){if(!on)return;on=false;document.body.classList.remove('fm');card('');}
 const sr=window.showResult;window.showResult=function(){const was=on;if(was){LS.s('ssTut','1');LS.s('ss-fm','1');}if(was)document.body.classList.add('fmr');const r=sr.apply(this,arguments);if(was)stop();return r;};
 /* 最初の結果画面（body.fmr）には、投稿とアプリの案内を出さない。次の試合かホームで元に戻す */
 const sm=window.startMatch;window.startMatch=function(){document.body.classList.remove('fmr');return sm.apply(this,arguments);};
 const sy=window.say;window.say=function(t){if(on&&/^あなたのサーブ/.test(String(t)))return;return sy.apply(this,arguments);};
 /* 始める：幕が消えて、ホームが出たらすぐ。部屋の番号つきのリンクで来た人は、その部屋を優先する */
 let n=0;const t=setInterval(()=>{n++;
  try{
   if(!seen){if(document.getElementById('ldc'))return;const H=document.getElementById('vH');
    if(!H||!H.classList.contains('on')||phase!=='menu'||(typeof NET!=='undefined'&&NET)||window.__RP||window.SCR){if(n>400){clearInterval(t);release();}return;}
    seen=true;LS.s('ss-fm','1');document.body.append(C,ZL,ZR);on=true;document.body.classList.add('fm');try{dblSet(false);}catch(e){}document.getElementById('go').click();
    if(phase==='menu'){stop();clearInterval(t);release();}
    return;}
   guide();
   if(phase==='menu'){stop();document.body.classList.remove('fmr');clearInterval(t);setTimeout(release,700);}
  }catch(e){}
 },60);
})();
