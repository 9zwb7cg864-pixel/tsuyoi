// ランキング・称号・プロフィール：ゲーム側のつなぎ役。画面（rk/index.html）を重ね、サーバーとのやり取り・技の数え上げ・試合の後の知らせをする。
// サーバーで新しいランキングが動いていない間（me の答えに fresh が無い間）は何もしない。今までのランキングとプロフィールのまま。
{const $=id=>document.getElementById(id),D=()=>window.__spDbg,W=()=>D()&&D().W||{},call=async(a,b={})=>{try{return D()&&D().A?await D().call(a,b):{err:'net'};}catch(e){return{err:'net'};}};
let F=null,shown=false,ok=false,go=null,res=null,seenT=0;
const Q=[],raf=window.requestAnimationFrame.bind(window);let hold=false;window.requestAnimationFrame=cb=>hold?(Q.push(cb),0):raf(cb);
const vis=on=>{shown=on;if(F)F.style.display=on?'block':'none';hold=on;if(on)F.focus();else for(const c of Q.splice(0))raf(c);};
// ---- 技の数え上げ：自分（P[0]）の分だけ。1試合ごとに0から ----
const T0=()=>({jump:0,perfect:0,counter:0,returns:0,slide:0,zone:0,rally:0,wonRally:0,broken:0,spare:0,smash:0,net:0,drop:0,serve:0});
// SENT＝結果と一緒に送った（送る）技の数。[試合の鍵, 数] を最後の12試合ぶん、読み込み直しても残す
let TS=T0();const SK='ss-ts',SENT=new Map((()=>{try{const v=JSON.parse(localStorage.getItem(SK)||'[]');return Array.isArray(v)?v.filter(x=>Array.isArray(x)&&x.length===2):[];}catch(e){return[];}})()),live=()=>NET&&NET.started&&!window.__RP&&!window.DEMO&&!window.PRAC,SM=['smash','halfsmash'],NT=['net','spinnet','stop'],DR=['drop','sdrop','cut'];
const inZ=q=>{try{return znOK(q)&&(q.zn||0)>=TEC.flow.zn;}catch(e){return false;}};
{const f=window.netStart;window.netStart=function(){if(shown)vis(false);return f.apply(this,arguments);};}   // 試合が始まる時は、開いている画面を閉じる
{const f=window.startMatch;window.startMatch=function(){TS=T0();return f.apply(this,arguments);};}   // 「もう一度」はここから始まる。試合ごとに0から
{const f=window.fire;window.fire=function(i,p0,type,ax,power,q,ex){if(i!==0||!live()||!MS)return f.apply(this,arguments);
 const was=B.live&&B.hitter>=0&&tm(B.hitter)===1&&SM.includes(B.type),a=[MS.shots,MS.perf,MS.jsN],z=inZ(P[0]),r=f.apply(this,arguments);
 if(MS&&MS.shots>a[0]){TS.perfect+=MS.perf-a[1];TS.jump+=MS.jsN-a[2];if(was)TS.returns++;if(ex&&ex.kind==='slide')TS.slide++;if(B.jr)TS.counter++;}
 if(!z&&inZ(P[0]))TS.zone++;return r;};}
{const f=window.rkHit;window.rkHit=function(hi){const q=P[hi],s=q&&q.rkS;const r=f.apply(this,arguments);if(live()&&tm(hi)===1&&q&&!s&&q.rkS)TS.broken++;return r;};
 const l=window.rkLose;window.rkLose=function(t){if(live()&&t===1&&phase!=='over')TS.broken++;return l.apply(this,arguments);};}
{const f=window.endPoint;window.endPoint=function(w){if(live()&&MS){TS.rally=Math.max(TS.rally,MS.rally|0);
 if(w===0){TS.wonRally=Math.max(TS.wonRally,MS.rally|0);if(B.hitter===0){if(B.js||SM.includes(B.type)||B.type==='kill')TS.smash++;else if(NT.includes(B.type))TS.net++;else if(DR.includes(B.type))TS.drop++;else if(B.type==='long'||B.type==='short')TS.serve++;}}}return f.apply(this,arguments);};}
// 結果を送る時に、その試合の技の数を添える。初めて送る時に決めて残し、送り直しには同じ数を使う。
// 今終わった試合の結果だと番号で確かめられない時（前の試合の送り直しなど）は、何も添えない
const id=(a,b)=>a==='rate2'?'2:'+b.code+':'+(b.n|0):a+':'+(b.m||'');
const mine=(a,b)=>{const n=NET;if(!n||!n.started||phase!=='over')return false;return a==='rate'?!!b.m&&!n.multi&&n.fm===b.m:a==='lunchEnd'?!!b.m&&!!n.lunch&&n.lunch.m===b.m:!!n.multi&&!!n.dq&&n.dq.code===b.code&&(n.dq.n|0)===(b.n|0);};
const report=(a,b)=>{if(!ok||!b||b.solo||!['rate','rate2','lunchEnd'].includes(a))return b;const k=id(a,b);let t=SENT.get(k);
 if(!t&&mine(a,b)){t={...TS,spare:P[0]&&P[0].rkS?1:0};for(const x in t)if(!t[x])delete t[x];SENT.set(k,t);while(SENT.size>12)SENT.delete(SENT.keys().next().value);try{localStorage.setItem(SK,JSON.stringify([...SENT]));}catch(e){}}return t?{...b,ts:t}:b;};
// ---- 試合の後：組の点・昇格決定・新しい称号 ----
const got=(a,j)=>{if(!j||!j.rkd||!['rate','rff','rate2','dqff'].includes(a))return;const d=j.rkd,k=a==='rate2'||a==='dqff'?'d':'s';res={k,...d,t:Date.now()};if(d.goNew)go={k,to:d.go};pill();};
function pill(){let b=$('rkP');if(res&&phase!=='over'&&phase!=='menu')res.t=0;   // 次の試合が始まったら消す（試合の最中には出さない）
 const on=res&&Date.now()-res.t<9000&&phase==='over'&&!shown;if(!on){if(b)b.remove();return;}if(b)return;b=document.createElement('div');b.id='rkP';b.style.cssText='position:fixed;left:24%;top:62%;transform:translateX(-50%);z-index:9000;padding:7px 16px;border-radius:18px;background:rgba(23,10,46,.94);border:3px solid '+(res.goNew?'#ff6bb0':'#ffd23f')+';color:#fff;font:900 14px/1.2 sans-serif;white-space:nowrap;pointer-events:none';
 b.textContent=res.goNew?`昇格決定！ 月曜から${res.go}部`:res.add?`組の点 +${res.add}（今週 ${res.p}点）`:'今日の組の点は、もう上限です';document.body.appendChild(b);}
const home=()=>ok&&!shown&&!NET&&phase==='menu'&&!(typeof SR!=='undefined'&&SR.on)&&$('vH')&&$('vH').classList.contains('on')&&!document.hidden&&!($('tnF')&&$('tnF').style.display==='block');
{const f=window.goHome;window.goHome=function(){const n=NET&&NET.started;const r=f.apply(this,arguments);res=null;pill();if(n&&ok)setTimeout(check,1800);return r;};}
async function check(){if(!home())return;if(go){const g=go;go=null;openRk('go',g);return;}if(Date.now()-seenT<4000)return;seenT=Date.now();const j=await call('tseen',{keys:[]});if(j&&j.fresh&&j.fresh.length&&home())openRk('tgot',j);}
setInterval(()=>{pill();if(!ok&&Array.isArray(W().fresh)){ok=true;setTimeout(check,2500);}},700);
// 名前を open にすると、ブラウザの window.open（新しい窓を開く）を置きかえてしまい、GoogleやAppleのログインの窓が開かない（2026-12-27）
function openRk(v='',o){try{sfxInit();for(const[k,f]of[['lxT','lx_tap'],['lxR','lx_reveal'],['lxK','lx_rank'],['gr','ga_gr'],['gsr','ga_gsr']])sfxLoad(k,'ui/'+f+'.mp3?v=1');}catch(e){}
 RKL.first=[v,o];if(!F){F=document.createElement('iframe');F.id='rkF';F.title='ランキング';F.allow='clipboard-write';F.style.cssText='position:fixed;left:0;top:0;width:100%;height:100%;border:0;z-index:2147480000;display:none;background:#1b0b42';F.src='rk/index.html';document.body.appendChild(F);}else F.contentWindow.RK?.open(v,o);vis(true);}
const click=s=>{const e=document.querySelector(s);if(e)e.click();return!!e;};
window.RKL={live:1,call,out:report,in:got,first:['',null],open:openRk,on:()=>ok,
 close(){vis(false);try{D().refresh();homeDraw();}catch(e){}},
 me:()=>{const c=(()=>{try{return PRF.ch.eq||'sausage';}catch(e){return'sausage';}})();let f='';try{const k=PRF.cos.eq[c];if(k&&COSD.some(x=>x&&x.k===k&&x.glb))f=k;}catch(e){}return{nm:String(PRF.name||'').slice(0,12),ch:c,cs:f,lv:PRF.lv|0,fid:String((window.__frDbg&&__frDbg.ME)||PRF.fid||'')};},
 lg:i=>{try{return LG[i][0];}catch(e){return'';}},
 // プロフィールのビルド：[欄の名前, 絵, 物の名前]
 bd(p){const L=(k)=>(window.__grDbg?.LIST?.[k]||[]).find(x=>String(x.id)===p[k]),t=TECHS.find(t=>t.id===p.tech),r=(window.RKD||[]).find(r=>String(r.id)===p.rk);let th='';try{if(r&&window.rkThumb)th=rkThumb(r.id);}catch(e){}const c=p.cs&&COSD.find(x=>x&&x.k===p.cs);
  return[['ソース','../ui/sx_'+(t?t.id:'none')+'.webp?v=2',t?t.n:'なし'],['ラケット',th||'../ui/ic2_rackets.webp?v=1',r?r.n:'スタンダード'],['シューズ','../ui/gi_sh.webp?v=1',L('sh')?.n||'なし'],['ガット','../ui/gi_gt.webp?v=1',L('gt')?.n||'なし'],['衣装',c?'../ui/cos_'+p.cs+'.webp':'../ui/gi_hd.webp?v=1',c?c.n:L('hd')?.n||'なし']];},
 async rename(n){n=String(n||'').trim().slice(0,12);if(!n||n===PRF.name)return'';if(ngBad(n))return'その名前は使えません';const r=await nmClaim(n);if(r.err)return r.err==='taken'?'その名前はもう使われています':'その名前は使えません';PRF.name=n;pfSave();homeDraw();return'';},
 snd(k,v,r,d){try{window.sfx?.(k,v,r,d);}catch(e){}},
 // ランク戦へ：ホームのモードをランク戦に合わせて、いつもの「プレイ」を押す
 play(k){vis(false);if(ssCasLv()){ssToast('ランク戦はレベル5からです');return;}ssCasSet(false);const m=k==='d'?'drand':'rand';if(!click(`#vD [data-m="${m}"]`))return;setTimeout(()=>{click('#vD [data-a="cs:0"],[data-a="cs:0"]');setTimeout(()=>click('#vH [data-a="play"]'),250);},60);}};
document.addEventListener('click',e=>{if(!ok||!e.target.closest)return;const stop=()=>{e.stopPropagation();e.preventDefault();};
 if(e.target.closest('#uRk')){stop();openRk('grp');}else if(e.target.closest('#vH [data-a=name]')){stop();openRk('pf');}},true);
{const f=window.ssProf;if(f)window.ssProf=q=>ok?openRk('see',q):f(q);}
}
