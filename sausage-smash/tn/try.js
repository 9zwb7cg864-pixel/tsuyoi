// 大会の試験ページ（プレビューの game.html?tn の時だけ読み込む）。本物のゲームに大会の画面を重ね、試合はCPUと打つ。
// 大会のデータは見本（mock.js）で、サーバーには何も送らない。試合の結果はふつうの結果の画面を通さないので、レート・コイン・ミッションは動かない。
{const $=id=>document.getElementById(id);let G=null;
const F=document.createElement('iframe');F.id='tnF';F.title='大会';F.style.cssText='position:fixed;left:0;top:0;width:100%;height:100%;border:0;z-index:2147480000;display:none;background:#1b0b42';
// 大会の画面が出ている間は、後ろのゲームの描画を止める（スマホで演出がかくつかないように）
const Q=[],raf=window.requestAnimationFrame.bind(window);let hold=false;window.requestAnimationFrame=cb=>hold?(Q.push(cb),0):raf(cb);
const vis=on=>{F.style.display=on?'block':'none';hold=on;if(on)F.focus();else for(const c of Q.splice(0))raf(c);};
const LV=rt=>rt<980?0:rt<1080?1:rt<1180?2:rt<1280?3:4;   // 相手のレートから、CPUの強さを決める
window.TNT={nm:()=>{try{return String(PRF.nm||PRF.name||'').slice(0,12);}catch(e){return'';}},ch:()=>{try{const k=PRF.ch&&PRF.ch.eq;return ['sausage','chorizo','frank','wiener','bologna'].includes(k)?k:'sausage';}catch(e){return'sausage';}},
 fig:()=>{try{const k=PRF.cos.eq[PRF.ch.eq||'sausage'];return k&&COSD.some(x=>x&&x.k===k&&x.glb)?k:'';}catch(e){return'';}},
 snd(k,v,r,d){try{window.sfx?.(k,v,r,d);}catch(e){}},
 open(){try{sfxInit();for(const[k,f]of[['si_start','si_start'],['si_card','si_card'],['lxT','lx_tap'],['lxR','lx_reveal'],['lxK','lx_rank'],['lxG','lx_rare'],['gr','ga_gr'],['gsr','ga_gsr']])sfxLoad(k,'ui/'+f+'.mp3?v=1');}catch(e){}
 if(!F.src){F.src='tn/index.html';document.body.appendChild(F);}else F.contentWindow.TN?.open();vis(true);},close(){vis(false);},
 play(o){G={...o,g:[]};vis(false);dblSet(!!o.dbl);$('go').click();},G:()=>G};
const l0=cpuLv,d0=cpuLvD;window.cpuLv=()=>G?LV(G.rt):l0();window.cpuLvD=()=>G?[2,LV(G.rt),LV(G.rt)]:d0();
const w0=window.scrWin;window.scrWin=()=>G?G.pts:w0?w0():11;
window.tnName=i=>{if(!G)return'';const f=G.foe.split('・');return i===2?G.mate||'':i===3?f[1]||f[0]:f[0];};
const n0=window.scrNames;window.scrNames=()=>G?[PRF.name,G.foe]:n0?n0():null;
const r0=resLater;window.resLater=(f,ms)=>r0(()=>{if(!G||NET||DEMO||window.__RP)return f();
 G.g.push([pts[0],pts[1]]);const won=G.g.filter(x=>x[0]>x[1]).length,lost=G.g.length-won;
 if(won<G.need&&lost<G.need){startMatch(G.g.length%2);try{say('ゲーム '+won+' - '+lost,1600);}catch(e){}return;}
 const g=G.g;G=null;goHome();vis(true);F.contentWindow.TN.back(g);},ms);
const h0=window.goHome;window.goHome=function(){const was=G;G=null;const r=h0.apply(this,arguments);if(was){vis(true);F.contentWindow.TN.back(null);}return r;};
const t=setInterval(()=>{const H=$('vH');if(!H||$('tnB'))return;const b=document.createElement('div');b.id='tnB';b.className='up ua ug ucl tp';b.style.cssText='left:calc(max(14px,var(--sal)) + 90px);top:132px;width:76px;height:52px';
 b.innerHTML='<img class="uim" src="tn/img/ic2_rackets.webp" style="width:32px;height:30px;object-fit:contain"><span class="uo2" style="font-size:12px;line-height:14px">大会</span>';H.appendChild(b);
 b.addEventListener('click',e=>{e.stopPropagation();e.preventDefault();TNT.open();},true);},500);
}
