// ランキングの試験ページ（プレビューの game.html?rk の時だけ）。ホームの「ランキング」を試験の画面に替え、試合はCPUと打つ
// ふつうの結果の画面を通さないので、レート・コイン・ミッションは動かない
{const $=id=>document.getElementById(id);let G=null;const F=document.createElement('iframe');F.title='ランキング';F.style.cssText='position:fixed;left:0;top:0;width:100%;height:100%;border:0;z-index:2147480000;display:none;background:#1b0b42';
const Q=[],raf=window.requestAnimationFrame.bind(window);let hold=false;window.requestAnimationFrame=cb=>hold?(Q.push(cb),0):raf(cb);
const vis=on=>{F.style.display=on?'block':'none';hold=on;if(on)F.focus();else for(const c of Q.splice(0))raf(c);};
window.RKTRY={nm:()=>{try{return String(PRF.name||'').slice(0,12);}catch(e){return'';}},fig:()=>{try{const k=PRF.cos.eq[PRF.ch.eq||'sausage'];return k&&COSD.some(x=>x&&x.k===k&&x.glb)?k:'';}catch(e){return'';}},
 snd(k,v,r,d){try{window.sfx?.(k,v,r,d);}catch(e){}},lv:()=>{try{return PRF.lv|0;}catch(e){return 0;}},ch:()=>{try{return PRF.ch.eq||'';}catch(e){return'';}},first:'',open(v=''){RKTRY.first=v;try{sfxInit();for(const[k,f]of[['lxT','lx_tap'],['lxR','lx_reveal'],['lxK','lx_rank'],['gr','ga_gr'],['gsr','ga_gsr']])sfxLoad(k,'ui/'+f+'.mp3?v=1');}catch(e){}
  if(!F.src){F.src='rk/index.html';document.body.appendChild(F);}else{vis(true);F.contentWindow.RK?.open(v);}vis(true);},close(){vis(false);},play(o){G=o;vis(false);dblSet(!!o.dbl);$('go').click();},G:()=>G};
const l0=cpuLv;window.cpuLv=()=>G?G.lv:l0();const d0=cpuLvD;window.cpuLvD=()=>G?[2,G.lv,G.lv]:d0();const w0=window.scrWin;window.scrWin=()=>G?G.pts:w0?w0():11;window.tnName=i=>{if(!G)return'';const f=G.foe.split('・');return i===2?G.mate:i===3?f[1]:f[0];};const n0=window.scrNames;window.scrNames=()=>G?[PRF.name,G.foe]:n0?n0():null;
const r0=resLater;window.resLater=(f,ms)=>r0(()=>{if(!G||NET||DEMO||window.__RP)return f();const w=pts[0]>pts[1];G=null;goHome();vis(true);F.contentWindow.RK.after(w);},ms);
const h0=window.goHome;window.goHome=function(){const was=G;G=null;const r=h0.apply(this,arguments);if(was){vis(true);F.contentWindow.RK.open();}return r;};
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('#uRk')){e.stopPropagation();e.preventDefault();RKTRY.open();}else if(e.target.closest&&e.target.closest('#vH [data-a=name]')){e.stopPropagation();e.preventDefault();RKTRY.open('pf');}},true);}
