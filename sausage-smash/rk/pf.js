// プロフィールの試験。名前・レベル・顔はこの端末のもの、記録とビルドは見本
window.PF=(()=>{
const o=(n,t,x='')=>`<span class="uo${n}" style="${x}">${t}</span>`,num=n=>n.toLocaleString();
const RT={s:{rt:0,mx:1142,w:268,l:241},d:{rt:0,mx:1066,w:54,l:49}};
const REC=[['ジャンプスマッシュ',1240],['勝ち',412],['PERFECT',2588],['最長の連勝',7],['カウンター',131],['最長のラリー',47],['壊したラケット',19],['大会の優勝',0]];
const CHN=[['sausage','ソーセージ',300],['chorizo','チョリソー',64],['frank','フランクフルト',31]];
const BLD=[['ソース','../ui/sx_hayai.webp?v=2','ホットソース',1],['ラケット','../ui/ic2_rackets.webp?v=1','スタンダード'],['シューズ','../ui/gi_sh.webp?v=1','なし'],['ガット','../ui/gi_gt.webp?v=1','なし'],['衣装','../ui/gi_hd.webp?v=1','なし']];
let tab=0,peer=0,show=[10,23,31];   // 飾っている称号（3枚まで）
const lb=(t)=>o(1,t,'font-size:11px;color:#cfc6f2');
const rate=(k,g)=>{const r=RT[k],n=r.w+r.l,p=Math.round(100*r.w/n);return`<div class="pr"><div class="row" style="justify-content:space-between">${o(2,k==='s'?'シングルス':'ダブルス','font-size:13px')}${o(1,`${g.lv}部 ${g.no}組`,'font-size:12px;color:#7fe3ff')}</div>
 <div class="row" style="gap:12px;align-items:center">${o(3,num(g.rt),'font-size:27px;line-height:30px;color:#ffd23f')}<div class="col" style="gap:0;align-items:flex-start">${lb(`今シーズン最高 <b class="yel">${num(Math.max(r.mx,g.rt))}</b>`)}${o(1,`<b style="color:#7dff9a">${r.w}勝</b> <b style="color:#ff9a9a">${r.l}敗</b>　勝率${p}%`,'font-size:12px')}</div></div></div>`;};
const recs=()=>`<div class="pg">${REC.map(([a,b])=>`<div>${lb(a)}${o(2,num(b),'font-size:17px;line-height:20px')}</div>`).join('')}</div>`;
const chs=()=>`<div class="pl">${CHN.map(([k,n,w],i)=>`<div class="row"><i style="background-image:url(../ui/ch_${k}.webp)"></i>${o(2,n,'font-size:14px;flex:1;text-align:left')}${o(2,num(w)+'勝',`font-size:${i?14:18}px;${i?'':'color:#ffe066'}`)}</div>`).join('')}</div>`;
const bld=()=>`<div class="pb">${BLD.map(([l,i,n,c])=>`<div>${lb(l)}<i class="${c?'cv':''}" style="background-image:url(${i})"></i>${o(1,n,'font-size:9.5px;white-space:nowrap')}</div>`).join('')}</div>`;
const html=({me,face,lv,fid,gs,btn})=>{const T=TTL,on=T.on;return`<div class="bgi d" style="background-image:url(img/bg_grp.jpg)"></div>
 <div class="hd"><div class="row">${btn('◀ もどる',peer?'pfpeer:0':'home','ub')}${o(3,peer?'相手からの見え方':'プロフィール','font-size:22px')}</div>${peer?'':`<div class="row" style="gap:7px">${btn('相手からの見え方','pfpeer:1','','xs')}${btn('画像にする','pfimg','','xs')}</div>`}</div>
 <div class="up ud ph"><span class="pf" style="background-image:url(${face})"></span>
  <div class="col pn"><div class="row" style="gap:8px">${o(3,me,'font-size:25px;line-height:30px;white-space:nowrap')}${peer?'':btn('名前を変える','pfname','','xs','height:28px;font-size:12px;padding:0 10px')}</div>
   <div class="row" style="gap:6px"><span class="pt" style="background:#ffd23f">Lv ${lv}</span><span class="pt" style="background:#c9d3e0">シルバー</span>${o(1,'クラン　あつあつ鉄板部','font-size:13px')}</div>
   ${peer?'':`<div class="row" style="gap:7px">${lb('フレンド番号')}${o(2,fid,'font-size:14px;letter-spacing:1px')}${btn('コピー','pfcopy','','xs','height:26px;font-size:12px;padding:0 10px')}</div>`}</div>
  <div class="col pv" ${peer?'':'data-a="ttl"'}>${T.plate(on,302)}${peer?'':o(1,'称号を変える ›','font-size:12px;color:#ffe066')}</div></div>
 <div class="pw"><div class="up ud pc1">${rate('s',gs.s)}<hr>${rate('d',gs.d)}</div>
  <div class="up ud pc2"><div class="ptb">${['記録','キャラ','ビルド'].map((t,i)=>`<div class="${tab===i?'on':''}" data-a="pftab:${i}">${o(1,t)}</div>`).join('')}</div>${[recs,chs,bld][tab]()}</div>
  <div class="up ud pc3">${o(2,'自慢の称号','font-size:13px')}${[0,1,2].map(i=>{const x=T.L[show[i]];return`<div class="ps" ${peer?'':`data-a="pfslot:${i}"`}>${x?T.plate(x,190):peer?'':`<div class="pe">${o(1,'＋ かざる','font-size:13px')}</div>`}</div>`;}).join('')}</div></div>
 ${peer?`<div class="pfr">${btn('フレンド申請','none','uy','','width:210px;height:42px')}</div>`:''}`;};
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
return{html,slot,image,tab(v){tab=+v;},peer(v){peer=+v;},set(i,v){show=show.map((q,k)=>k!==+i&&q===+v?null:q);show[+i]=+v<0?null:+v;}};
})();
