// 大会：ゲーム側のつなぎ役。画面（tn/index.html）を重ね、サーバーとのやり取り・試合の部屋・結果の報告をする。
// 大会の試合は結果の画面を通さないので、レート・コイン・ミッション・ランチボックス・エナジーは動かない。
{const $=id=>document.getElementById(id),D=()=>window.__spDbg,AC=()=>D()&&D().A,call=async(a,b={})=>{try{return AC()?await D().call(a,b):{err:'net'};}catch(e){return{err:'net'};}};
const net=j=>!j||j.err==='net'||(j._s|0)>=500,sleep=ms=>new Promise(r=>setTimeout(r,ms)),now=()=>Math.floor((window.ssNow?ssNow():Date.now())/1000);
let F=null,shown=false,mode=0,mine=[],R=null,watchOn=null;
// 画面が出ている間は、後ろのゲームの描画を止める
const Q=[],raf=window.requestAnimationFrame.bind(window);let hold=false;window.requestAnimationFrame=cb=>hold?(Q.push(cb),0):raf(cb);
const vis=on=>{shown=on;if(F)F.style.display=on?'block':'none';hold=on;if(on)F.focus();else for(const c of Q.splice(0))raf(c);pill();};
const T=()=>F&&F.contentWindow.TN;
const chOf=()=>{try{const k=PRF.ch&&PRF.ch.eq;return['sausage','chorizo','frank','wiener','bologna'].includes(k)?k:'sausage';}catch(e){return'sausage';}};
// ---- 結果の報告：届くまで送り直す。閉じても次に開いた時に続きを送る ----
const PK='ss-tnres',getP=()=>{try{const v=JSON.parse(localStorage.getItem(PK)||'[]');return Array.isArray(v)?v:[];}catch(e){return[];}},setP=v=>{try{v.length?localStorage.setItem(PK,JSON.stringify(v.slice(-20))):localStorage.removeItem(PK);}catch(e){}};
const same=(a,b)=>a.id===b.id&&a.gi===b.gi;
let sending=0;async function flush(){if(sending)return;sending=1;try{for(;;){const L=getP().filter(p=>Date.now()-p.t<1800000);setP(L);const p=L[0];if(!p)break;if(!AC()){await sleep(2000);continue;}const j=await call('tnres',{tn:p.id,gi:p.gi,win:p.win,pts:p.pts});if(!net(j))setP(getP().filter(x=>!same(x,p)));else await sleep(2500);}}finally{sending=0;}}
const report=(n,win,p)=>{if(n.tn.sent)return;n.tn.sent=1;const r={id:n.tn.id,gi:n.tn.gi,win,pts:p,t:Date.now()};setP([...getP().filter(x=>!same(x,r)),r]);flush();};
// ---- 試合中の合図（切れた時に、どちらが抜けたかをサーバーが決めるため） ----
const beat=fin=>{const n=NET;if(!n||!n.tn||!n.started||n.tn.sent&&!fin)return;const s=window.ssStAt||0,aw=s>n.t0&&Date.now()-s>3000?Math.min(600000,Date.now()-s):0;call('rhb',{m:n.code,s:[pts[0]|0,pts[1]|0],sv:server===0?1:0,aw,...(fin?{fin:1}:{})});};
setInterval(()=>beat(0),5000);{let k0='';setInterval(()=>{const n=NET;if(!n||!n.tn||!n.started){k0='';return;}const k=pts[0]+'-'+pts[1];if(k!==k0){if(k0)beat(phase==='over'?1:0);k0=k;}},300);}
// ---- 部屋 ----
const drop=()=>{const n=NET;if(n&&n.tn&&!n.started){try{n.close();}catch(e){}NET=null;}window.DQSQ=0;};
function join(o,m){
 try{window.srStop&&srStop();window.dqQuit&&dqQuit();}catch(e){}
 if(typeof phase!=='undefined'&&phase!=='menu')goHome();if(NET){try{NET.close();}catch(e){}NET=null;}
 if(window.PRAC){window.PRAC=null;document.body.classList.remove('prac');}
 const host=!!m.host,info={id:o.id,gi:m.gi,fixed:o.fixed,kit:o.fixed&&o.kit||null,t:Date.now()};let k=0;
 const open=()=>{const n=mkNet(host,m.code,{onErr:e=>{if(NET!==n||n.started)return;try{n.close();}catch(x){}NET=null;if(R!==o||++k>24)return;setTimeout(()=>{if(R===o&&!NET)open();},e&&e.type==='unavailable-id'?2500:1300);},onClose:()=>{if(NET===n&&!n.started&&!host){try{n.close();}catch(x){}NET=null;setTimeout(()=>{if(R===o&&!NET&&++k<=24)open();},1300);}}});
  n.tn=info;n.opNm=o.sg?o.r[1-o.seat]:undefined;if(!o.sg){n.dq={code:m.code,r:o.r.slice()};if(host){n.multi=true;n.seat=0;n.roster=o.r.slice();}else window.DQSQ=o.seat;}NET=n;};open();}
// 待っている間は4秒おきに「来た」と伝え、組めたら部屋を作る／入る。25秒つながらなければ聞き直す
async function loop(o){let at=0,gi=0;while(R===o){if(NET&&NET.tn&&NET.started)return;
  if(gi&&Date.now()-at>40000){drop();gi=0;}
  const j=await call('tnready',{tn:o.id,bv:typeof BALV!=='undefined'?BALV:0});if(R!==o)return;if(NET&&NET.tn&&NET.started)return;
  if(j.m){if(j.m.gi!==gi){drop();gi=j.m.gi;at=Date.now();join(o,j.m);}T()?.st({go:1});}
  else if(net(j))T()?.st({net:1});else if(j.err){T()?.st({err:j.err});if(j.err!=='ver'){stop();return;}}
  else{if(gi){drop();gi=0;}T()?.st({w:1,hold:j.hold});}
  await sleep(4000);}}
const stop=()=>{R=null;drop();};
{const f=window.netStart;window.netStart=function(){const n=NET,r=f.apply(this,arguments);if(n&&n.tn){R=null;window.DQSQ=0;vis(false);if(n.multi&&!n.host)n.dq.r&&(n.roster=n.dq.r.slice());setTimeout(()=>beat(0),400);}return r;};}
// 試合が終わった時（最後の点・相手が抜けた）：結果の画面を出さず、報告して大会の画面へ戻る
const back=(n,win,p)=>{report(n,win,p);const i={id:n.tn.id,gi:n.tn.gi,win,pts:p};
 /* 部屋を作った側がすぐ閉じると、遅れている相手に最後の点が届かず「切れた」と見なされる。8秒つないだままにしてから閉じる */
 if(NET===n){NET=null;setTimeout(()=>{try{n.close();}catch(e){}},n.host&&n.ok?8000:0);}h0.call(window);vis(true);T()?.back(i);};
{const f=window.resLater;window.resLater=function(g,ms){const n=NET;if(!n||!n.tn||window.__RP)return f.apply(this,arguments);
 if(phase==='over'&&n.multi&&n.host)for(const d of[0,700])setTimeout(()=>{try{n.send({t:'tnend',p:[pts[0]|0,pts[1]|0]});}catch(e){}},d);   // ダブルス：最後の点が届きそこねた端末にも、終わりを知らせる
 return f(()=>{if(NET!==n||phase!=='over')return g();
  const sr=window.showResult;let w=null;window.showResult=x=>{w=!!x;};try{g();}catch(e){}window.showResult=sr;back(n,w==null?pts[0]>pts[1]:w,[pts[0]|0,pts[1]|0]);},ms);};}
const h0=window.goHome;window.goHome=function(){const n=NET;if(!n||!n.tn||window.__RP)return h0.apply(this,arguments);if(!n.started){drop();return h0.apply(this,arguments);}
 // 相手とのつながりが切れていれば「残った側」、つながったまま出たなら自分の負け
 back(n,phase==='over'?pts[0]>pts[1]:!n.ok,[pts[0]|0,pts[1]|0]);};
// 15秒なにも届かなければ、切れたとみなす
setInterval(()=>{const n=NET;if(n&&n.tn&&n.started&&n.ok&&phase!=='over'&&phase!=='menu'&&n.rxAt&&!document.hidden&&(!n.multi||!n.host)&&Date.now()-n.rxAt>15000){n.ok=false;say('相手との接続が切れました',2000);setTimeout(()=>{if(NET===n)goHome();},1500);}},2000);
// ---- 全員そろえるビルド：自分も相手も、開いた人が決めた同じ装備にする（決めていなければ最初の装備）。持っているかどうかは関係ない ----
// ステータス（全員同じ合計を無料で振り直せる）は本人のまま。衣装は見た目だけなので、そのキャラの物なら着たまま出られる
const CHN=['sausage','chorizo','frank','wiener','bologna','hotdog'],fx=()=>NET&&NET.tn&&NET.tn.fixed,kit=()=>{const k=NET.tn.kit||{},G=window.__grDbg?.LIST||{},n=(t,v)=>G[t]?.[v|0]?v|0:0;
  return{ch:Math.max(0,CHN.indexOf(k.ch)),rk:window.RKD?.[k.rk|0]?k.rk|0:0,sh:n('sh',k.sh),gt:n('gt',k.gt),it:n('it',k.it),so:k.so&&TECHS.some(t=>t.id===k.so)?k.so:null};},
 base=g=>{if(!g)return g;const k=kit(),c=window.grFix?.({...g,ch:k.ch});return{...g,sh:k.sh,gt:k.gt,it:k.it,ch:k.ch,cs:c?.cs|0};};
{const f=window.grMine;if(f)window.grMine=()=>{const g=f();return fx()?base(g):g;};const t=window.tkMine;window.tkMine=()=>fx()?[kit().so]:t();const r=window.rkApply;if(r)window.rkApply=function(){r.apply(this,arguments);if(fx()){rkUse(P[0],kit().rk);P[0].rkSp=null;}};
 const o=window.onNet;window.onNet=function(m){if(m&&m.t==='tnend'){const n=NET;if(n&&n.tn&&n.multi&&!n.host&&n.started&&(m.fs|0)===0&&Array.isArray(m.p)&&phase!=='over'&&phase!=='menu'){const f=n.seat&1;pts[0]=m.p[f]|0;pts[1]=m.p[1-f]|0;phase='over';B.live=false;try{updScore();}catch(e){}say(pts[0]>pts[1]?'あなたの勝ち！':'相手の勝ち',1400);resLater(()=>showResult(pts[0]>pts[1]),1500);}return;}if(m&&m.t==='bld'&&fx()){m.tk=[kit().so];m.rk=kit().rk;m.rs=null;m.b=null;m.gr=base(m.gr);}return o.apply(this,arguments);};}
// ---- 観戦：試合をしている人の端末から記録を受け取る（今ある観戦と同じ仕組み） ----
setInterval(()=>{const w=watchOn;if(!w)return;const on=window.ssLive&&ssLive.on;if(on){w.on=1;try{if(NET&&NET.stub&&!NET.opNm)NET.opNm=w.n2;}catch(e){}}if(w.on?!on:Date.now()-w.t>12000){watchOn=null;window.__tnW=0;vis(true);T()?.seen(w,!!w.on);}},300);
// ---- ホーム：入口のボタンと、試合の呼び出し ----
let last=0;async function poll(){if(!AC()||NET&&NET.started)return;last=Date.now();const j=await call('tnmine',{live:1});if(net(j)||j.err)return;mode=j.mode|0;mine=j.list||[];btn();pill();}
const live=()=>mine.some(t=>t.st==='live'||t.st==='open'&&t.joined&&t.t0-now()<900);
setInterval(()=>{if(document.hidden||!AC())return;if(!last||live()&&!shown&&Date.now()-last>(mine.some(t=>t.st==='live'&&!t.per)?10000:30000)||Date.now()-last>1800000)poll();},2000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&live())poll();});
// 大会のボタン：ガチャの右どなりに、同じ大きさで置く。ガチャの位置は画面の大きさで変わるので、いつも合わせ直す（イベントの絵に重ねない。12/24）
function lay(){const b=$('tnB'),g=$('uGaH');if(!b||!g||!g.offsetWidth)return;const o={left:g.offsetLeft+g.offsetWidth+8+'px',top:g.offsetTop+'px',width:g.offsetWidth+'px',height:g.offsetHeight+'px'};for(const k in o)if(b.style[k]!==o[k])b.style[k]=o[k];b.style.visibility='';}
setInterval(lay,500);
function btn(){const H=$('vH');let b=$('tnB');if(!mode&&!mine.length){if(b)b.remove();return;}if(!H||b)return;b=document.createElement('div');b.id='tnB';b.className='up ua ug ucl tp';b.style.cssText='box-sizing:border-box;visibility:hidden';
 b.innerHTML='<div style="height:32px;display:flex;align-items:center"><img src="tn/img/ic2_rackets.webp" alt="" style="width:36px;height:34px;object-fit:contain;margin-top:-2px"></div><span class="uo2" style="font-size:12px;line-height:15px">大会</span><span class="uo1" style="position:absolute;right:-5px;top:-7px;background:#e8253c;border:2px solid #170a2e;border-radius:9px;padding:0 5px;font-size:9px;line-height:13px;color:#fff">ベータ</span>';H.appendChild(b);b.addEventListener('click',e=>{e.stopPropagation();e.preventDefault();TNT.open();},true);lay();}
function pill(){let b=$('tnP');const t=mine.find(x=>x.call&&!x.call.hold&&(!x.per||x.call.foeHere)),on=t&&!shown&&!(NET&&NET.started)&&!watchOn;if(!on){if(b)b.remove();return;}
 if(!b){b=document.createElement('div');b.id='tnP';b.style.cssText='position:fixed;left:50%;top:calc(6px + env(safe-area-inset-top));transform:translateX(-50%);z-index:9998;display:flex;align-items:center;gap:10px;padding:6px 8px 6px 16px;border-radius:22px;background:rgba(23,10,46,.94);border:3px solid #ff6bb0;color:#fff;font:900 15px/1 sans-serif;box-shadow:0 3px 0 #170a2e;white-space:nowrap;cursor:pointer';
  b.innerHTML='<span></span><span style="background:#ffb400;color:#170a2e;border:2px solid #170a2e;border-radius:14px;padding:6px 12px;font-size:13px">コートへ</span>';b.addEventListener('click',e=>{e.stopPropagation();TNT.open(b.dataset.id);});for(const k of['pointerdown','touchstart'])b.addEventListener(k,e=>e.stopPropagation());document.body.appendChild(b);}
 b.dataset.id=t.id;const s=t.call.until-now();b.firstChild.textContent=t.per?t.call.foe+' さんが待っています':'大会の試合です　あと '+Math.max(0,Math.floor(s/60))+':'+String(Math.max(0,s)%60).padStart(2,'0');}
setInterval(pill,1000);
window.TNT={live:1,call:async(a,b)=>{const j=await call(a,b);if(j&&(j.gem!=null||!j.err&&(a==='tnmk'&&b.fee||a==='tnstop'))&&D()){try{D().refresh();}catch(e){}}return j;},mode:()=>mode,setMine:l=>{mine=l;pill();},bv:()=>typeof BALV!=='undefined'?BALV:0,now,
 me:()=>{const w=D()&&D().W||{};return{gem:w.gem|0,rt:w.rt||1000,drt:w.drt||1000,nm:String(PRF.name||'').slice(0,12),ch:chOf(),fig:'',lv:PRF.lv|0};},
 // 全員そろえる装備の選択肢（番号・名前・レア度）。限定のラケットと、近日公開のキャラは出さない
 kits:()=>{const G=window.__grDbg?.LIST||{},soon=D()?.W?.soon||['bologna','hotdog'],L=a=>(a||[]).map((x,i)=>x&&!x.lim?{v:i,n:x.n,r:x.r||'N'}:null).filter(Boolean);
  return{ch:CHN.map((v,i)=>({v,n:['ソーセージ','チョリソー','フランクフルト','ウインナー','ボロニア','ホットドッグ'][i],r:'N'})).filter(x=>!soon.includes(x.v)),rk:L(window.RKD),sh:L(G.sh),gt:L(G.gt),it:L(G.it),so:[{v:'',n:'なし',r:'N'},...TECHS.map(t=>({v:t.id,n:t.n,r:'N'}))]};},
 friends:()=>{try{return __frDbg.FR.filter(f=>f&&!f.p&&/^\d{8}$/.test(String(f.id))).map(f=>({id:String(f.id),n:String(f.n||f.id),on:__frDbg.ST[f.id]?.s&&__frDbg.ST[f.id].s!=='off'?1:0}));}catch(e){return[];}},
 link:id=>(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform()?'https://sausagesmash.com/game':location.origin+location.pathname)+'?cup='+id,
 snd(k,v,r,d){try{window.sfx?.(k,v,r,d);}catch(e){}},
 open(id){try{sfxInit();for(const[k,f]of[['si_start','si_start'],['si_card','si_card'],['lxT','lx_tap'],['lxR','lx_reveal'],['lxK','lx_rank'],['lxG','lx_rare'],['gr','ga_gr'],['gsr','ga_gsr']])sfxLoad(k,'ui/'+f+'.mp3?v=1');}catch(e){}
  if(!F){F=document.createElement('iframe');F.id='tnF';F.title='大会';F.allow='clipboard-write';F.style.cssText='position:fixed;left:0;top:0;width:100%;height:100%;border:0;z-index:2147480000;display:none;background:#1b0b42';F.src='tn/index.html'+(id?'#'+id:'');document.body.appendChild(F);}else T()?.open(id);vis(true);},
 close(){stop();vis(false);poll();try{D().refresh();}catch(e){}},ready(o){stop();R=o;loop(o);},stop,
 watch(o){watchOn={...o,t:Date.now()};window.__tnW=1;vis(false);say('観戦につないでいます…',2500);frWatch(o.w,o.n);}};
if(getP().length)setTimeout(flush,4000);
{const m=location.search.match(/[?&]cup=([a-z0-9]{12})(&|$)/);if(m){const t=setInterval(()=>{if(AC()&&$('vH')&&phase==='menu'){clearInterval(t);TNT.open(m[1]);}},500);}}
}
