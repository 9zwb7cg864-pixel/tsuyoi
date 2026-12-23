// プロフィールの試験。名前・レベル・顔はこの端末のもの、記録とビルドは見本
window.PF=(()=>{
const o=(n,t,x='')=>`<span class="uo${n}" style="${x}">${t}</span>`,num=n=>n.toLocaleString();
const REC=['ジャンスマ','勝ち','PERFECT','最長の連勝','カウンター','最長のラリー','壊したラケット','大会の優勝'];
const CHN={sausage:'ソーセージ',chorizo:'チョリソー',frank:'フランクフルト',wiener:'ウインナー'};
const SO=[['hayai','ホットソース']],B0=[['ソース'],['ラケット','../ui/ic2_rackets.webp?v=1'],['シューズ','../ui/gi_sh.webp?v=1'],['ガット','../ui/gi_gt.webp?v=1'],['衣装','../ui/gi_hd.webp?v=1']];
let tab=0,peer=0,show=[10,23,31],who=null;   // 飾っている称号（3枚まで）。who＝見ているほかの人（なければ自分）
// 自分の見本。r の t は部・組か全国の順位、walk は週ごとのレート
const mine=c=>({me:c.me,face:c.face,lv:c.lv,lg:'シルバー',cl:'あつあつ鉄板部',ti:TTL.on.i,show,
 r:{s:{rt:c.gs.s.rt,mx:Math.max(1142,c.gs.s.rt),w:268,l:241,t:`${c.gs.s.lv}部 ${c.gs.s.no}組`},d:{rt:c.gs.d.rt,mx:Math.max(1066,c.gs.d.rt),w:54,l:49,t:`${c.gs.d.lv}部 ${c.gs.d.no}組`}},
 rec:[1240,412,2588,7,131,47,19,0],ch:[['sausage',300],['chorizo',64],['frank',31]],bd:['ホットソース','スタンダード','なし','なし','なし'],walk:[1000,1012,1004,1031,1052,1044,1080,c.gs.s.rt]});
const lb=(t)=>o(1,t,'font-size:11px;color:#cfc6f2');
const rate=(k,r)=>{const n=r.w+r.l,p=n?Math.round(100*r.w/n):0;return`<div class="pr"><div class="row" style="justify-content:space-between">${o(2,k==='s'?'シングルス':'ダブルス','font-size:13px')}${o(1,r.t,'font-size:12px;color:#7fe3ff')}</div>
 <div class="row" style="gap:12px;align-items:center">${o(3,num(r.rt),'font-size:27px;line-height:30px;color:#ffd23f')}<div class="col" style="gap:0;align-items:flex-start">${lb(`今季最高 <b class="yel">${num(r.mx)}</b>`)}${o(1,`<b style="color:#7dff9a">${r.w}勝</b> <b style="color:#ff9a9a">${r.l}敗</b> ${p}%`,'font-size:12px')}</div></div></div>`;};
const recs=q=>`<div class="pg">${REC.map((a,i)=>`<div>${lb(a)}${o(2,num(q.rec[i]),'font-size:17px;line-height:20px')}</div>`).join('')}</div>`;
const chs=q=>`<div class="pl">${q.ch.map(([k,w],i)=>`<div class="row"><i style="background-image:url(../ui/ch_${k}.webp)"></i>${o(2,CHN[k],'font-size:14px;flex:1;text-align:left')}${o(2,num(w)+'勝',`font-size:${i?14:18}px;${i?'':'color:#ffe066'}`)}</div>`).join('')}</div>`;
const bld=q=>`<div class="pb">${B0.map(([l,i],n)=>`<div class="bi">${lb(l)}<i class="${n?'':'cv'}" style="background-image:url(${i||`../ui/sx_${SO[0][0]}.webp?v=2`})"></i><span class="uo1 bn">${q.bd[n]}</span></div>`).join('')}</div>`;
// レートの歩み（シングルス、週ごと）
const walk=q=>{const K=q.walk,W=270,H=104,mn=Math.min(...K),mx=Math.max(...K),P=K.map((v,j)=>[9+j*(W-22)/(K.length-1),H-10-(v-mn)/Math.max(1,mx-mn)*(H-24)].map(x=>x.toFixed(1))),D='M'+P.map(p=>p.join(' ')).join('L');return`<div class="pwk"><svg viewBox="0 0 ${W} ${H}"><path d="${D}" fill="none" stroke="#170a2e" stroke-width="8" stroke-linejoin="round"/><path class="grow" pathLength="1" style="animation-duration:.9s" d="${D}" fill="none" stroke="#ffe066" stroke-width="4" stroke-linejoin="round"/><circle cx="${P.at(-1)[0]}" cy="${P.at(-1)[1]}" r="6" fill="#ff6bb0" stroke="#170a2e" stroke-width="3"/></svg><div class="row" style="justify-content:space-between">${lb(`${K.length}週前 ${num(K[0])}`)}${o(1,`いま ${num(K.at(-1))}`,'font-size:12px;color:#ffe066')}</div></div>`;};
const TB=[['記録',recs],['キャラ',chs],['ビルド',bld],['歩み',walk]];
const html=c=>{const{fid,btn,W=844}=c,T=TTL,q=who||mine(c),ro=who||peer,nr=W<800,w0=nr?W*.35|0:302,w1=nr?166:190;return`<div class="bgi d" style="background-image:url(img/bg_grp.jpg)"></div>
 <div class="hd"><div class="row">${btn('◀ もどる',who?'pfback':peer?'pfpeer:0':'home','ub')}${o(3,peer&&!who?'相手からの見え方':'プロフィール','font-size:22px')}</div>${ro?'':`<div class="row" style="gap:7px">${btn('相手からの見え方','pfpeer:1','','xs')}${btn('画像にする','pfimg','','xs')}</div>`}</div>
 <div class="up ud ph"><span class="pf" style="background-image:url(${q.face})"></span>
  <div class="col pn"><div class="row" style="gap:8px"><span class="uo3 pnm">${q.me}</span>${ro?'':btn('名前を変える','pfname','','xs','height:28px;font-size:12px;padding:0 10px')}</div>
   <div class="row" style="gap:6px"><span class="pt" style="background:#ffd23f">Lv ${q.lv}</span><span class="pt" style="background:${q.lg==='王者'?'#ff6b9a':'#c9d3e0'}">${q.lg}</span><span class="uo1 pcl">${q.cl}</span></div>
   ${ro?'':`<div class="row" style="gap:7px">${lb('フレンド番号')}${o(2,fid,'font-size:14px;letter-spacing:1px')}${btn('コピー','pfcopy','','xs','height:26px;font-size:12px;padding:0 10px')}</div>`}</div>
  <div class="col pv"><div data-a="tinfo:${q.ti}:m">${T.plate(T.L[q.ti],w0)}</div>${ro?'':`<div data-a="ttl" style="padding:3px 14px">${o(1,'称号を変える ›','font-size:12px;color:#ffe066')}</div>`}</div></div>
 <div class="pw ${nr?'nr0':''}"><div class="up ud pc1">${rate('s',q.r.s)}<hr>${rate('d',q.r.d)}</div>
  <div class="up ud pc2"><div class="ptb">${TB.map(([t],i)=>`<div class="${tab===i?'on':''}" data-a="pftab:${i}">${o(1,t)}</div>`).join('')}</div>${TB[tab][1](q)}</div>
  <div class="up ud pc3">${o(2,'自慢の称号','font-size:13px')}${[0,1,2].map(i=>{const x=T.L[q.show[i]];return`<div class="ps" ${x?`data-a="tinfo:${x.i}:${i}"`:ro?'':`data-a="pfslot:${i}"`}>${x?T.plate(x,w1):ro?'':`<div class="pe">${o(1,'＋ かざる','font-size:13px')}</div>`}</div>`;}).join('')}</div></div>
 ${ro?`<div class="pfr">${btn('フレンド申請','none','uy','','width:210px;height:42px')}</div>`:''}`;};
const slot=(i,btn)=>`<div class="mod" data-a="close"><div class="up" data-a="none" style="width:700px"><div class="row" style="justify-content:space-between">${o(2,'かざる称号をえらぶ','font-size:17px')}<div class="row">${show[i]!=null?btn('外す',`pfset:${i}:-1`,'','xs'):''}${btn('とじる','close','','xs')}</div></div><div class="pk sc">${TTL.L.filter(x=>x.ok).map(x=>`<div class="tc ${show.includes(x.i)?'on':''}" data-a="pfset:${i}:${x.i}">${TTL.plate(x,190)}</div>`).join('')}</div></div></div>`;
const load=s=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=s;});
// SNSに貼る画像（1200×630）。札の文字も同じ位置に書く
async function image({me,face,lv,gs}){const c=document.createElement('canvas');c.width=1200;c.height=630;const x=c.getContext('2d'),F='"LIL","Hiragino Sans","Noto Sans JP","Noto Sans CJK JP",sans-serif',J='"Hiragino Sans","Noto Sans JP","Noto Sans CJK JP",sans-serif';
 const tx=(t,X,Y,z,col,al='left',f=F)=>{x.font=`900 ${z}px ${f}`;x.textAlign=al;x.textBaseline='middle';x.lineJoin='round';x.lineWidth=z*.24;x.strokeStyle='#170a2e';x.strokeText(t,X,Y);x.fillStyle=col;x.fillText(t,X,Y);};
 const box=(X,Y,W,H,R,f)=>{x.beginPath();x.roundRect(X,Y,W,H,R);x.fillStyle=f;x.fill();x.lineWidth=6;x.strokeStyle='#170a2e';x.stroke();};
 const [bg,fc]=await Promise.all([load('img/bg_grp.jpg'),load(face)]);if(bg){const k=Math.max(1200/bg.width,630/bg.height);x.drawImage(bg,(1200-bg.width*k)/2,630-bg.height*k,bg.width*k,bg.height*k);}x.fillStyle='rgba(18,8,46,.5)';x.fillRect(0,0,1200,630);
 const pl=async(t,X,Y,W)=>{const i=await load(`img/tp${t.p}.webp`),H=W*163/640;if(i)x.drawImage(i,X,Y,W,H);const s=TTL.sd[t.p],n=[...t.n].length,z=Math.min(W*.092,W*(1-s[0]-s[1]-.02)/n);tx(t.n,X+W*(s[0]+(1-s[1]))/2,Y+H/2,z,'#fff3c4','center',J);};
 box(50,46,1100,230,26,'#2c1666ee');if(fc){x.save();x.beginPath();x.roundRect(78,74,174,174,26);x.clip();const k=Math.max(174/fc.width,174/fc.height);x.drawImage(fc,78+(174-fc.width*k)/2,74+(174-fc.height*k)/2,fc.width*k,fc.height*k);x.restore();x.lineWidth=6;x.strokeStyle='#170a2e';x.beginPath();x.roundRect(78,74,174,174,26);x.stroke();}
 tx(me,280,122,50,'#fff');tx(`Lv ${lv}`,280,196,32,'#ffe066');await pl(TTL.on,600,96,520);
 [['シングルス','s'],['ダブルス','d']].forEach(([t,k],i)=>{const X=50+i*274;box(X,304,256,220,22,'#2c1666ee');tx(t,X+128,340,26,'#cfc6f2','center');tx(num(gs[k].rt),X+128,404,60,'#ffd23f','center');tx(`${gs[k].lv}部`,X+128,470,32,'#7fe3ff','center');});
 box(598,304,552,220,22,'#2c1666ee');const S=show.filter(i=>TTL.L[i]);for(let i=0;i<S.length;i++)await pl(TTL.L[S[i]],S.length===3?[612,880,746][i]:[612,880][i],S.length===3?(i<2?326:424):381,256);
 tx('Sausage Smash',50,580,38,'#fff');tx('sausagesmash.com',1150,580,30,'#ffe066','right');return c.toDataURL('image/png');}
return{html,slot,image,get ro(){return!!(who||peer)},tab(v){tab=+v;},peer(v){peer=+v;who=null;},see(q){who=q;tab=3;},set(i,v){show=show.map((q,k)=>k!==+i&&q===+v?null:q);show[+i]=+v<0?null:+v;}};
})();
