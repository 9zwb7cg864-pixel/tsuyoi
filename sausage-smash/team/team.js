// 団体戦の見本（試作）。決まった相手・決まった結果で、画面の流れだけを見る
const st=document.getElementById('stage'),$=q=>st.querySelector(q);
const ME=[['あなた','me'],['ごぼう','sausage_santa'],['Mika','frank_wizard'],['たろ','frank_samurai'],['kaze','wiener_santa'],['ゆず','frank_hoodie']],OP=[['Leo','frank_blackcoat'],['もち','chorizo_santa'],['Rin','frank_ousama'],['そら','frank_santa'],['ジン','frank_samurai']];
const TS=['第1ダブルス','第2ダブルス','シングルス'],NEED=[2,2,1];let V='list',cur=0,OD=[[],[],[]],won=[],T=[];
const fig=(p,s='')=>`<div class="pp" style="${s}"><img src="${p[1]==='me'?'../tn/img/me':'../ui/cos_'+p[1]+'_big'}.webp" alt=""><span class="uo1">${p[0]}</span></div>`;
const mk=(i,z)=>`<i class="mk" style="width:${z}px;height:${z}px;--p:${i%6*20}% ${(i/6|0)*100/3}%"></i>`,cr=(o,s)=>`<div class="crest ${o?'cR':'cB'} ${s?'cs':''}"${o?` style="background:${CL[pk][2]}"`:''}>${mk(o?CL[pk][1]:3,s?22:70)}</div>`;
const btn=(t,a,c='uy',l='l')=>`<div class="up ug btn ${c} ${l}" data-a="${a}"><span class="uo2">${t}</span></div>`,pt=o=>won.filter(x=>x===o).length;
const OO=[[0,1],[3,4],[2]],PIN=[0,1,2,3];const own=new Set(PIN);
// ピンズ：team/pins.webp（4列×3行）。はじめの4つは全員、ほかは衣装・パス・団体戦のおまけ
const pic=(p,z)=>`<i class="pn" style="width:${z}px;height:${z}px;background-position:${p%4*100/3}% ${(p>>2)*50}%"></i>`,pin=p=>`<div class="pin" data-a="pin" data-i="${p}">${pic(p,64)}</div>`;
const sbtn=()=>btn(used?'交代ずみ':'交代！','swap',used?'ugy off':'uk','');
const pbar=()=>[...own].map(pin).join('');
// 交代：団体戦で1回だけ。コートの1人と、ベンチの1人を入れかえる
let used=0,sw=null,SB={};const on=i=>SB[i]||OD[i],benchOf=i=>ME.map((m,k)=>k).filter(k=>!on(i).includes(k));
const swap=()=>{const i=won.length,c=on(i);if(sw==null&&c.length===1)sw=c[0];return`<div class="mod"><div class="up pop" style="width:560px;gap:10px"><div class="uo3" style="font-size:22px;text-align:center">${sw==null?'だれを下げる？':ME[sw][0]+'の代わりに、だれが入る？'}</div><div class="row" style="justify-content:center;gap:8px">${(sw==null?c:benchOf(i)).map(k=>`<div class="up mem flat ${sw==null?'ub':''}" data-a="${sw==null?'out':'in'}" data-i="${k}"><img src="${ME[k][1]==='me'?'../tn/img/me':'../ui/cos_'+ME[k][1]+'_big'}.webp" alt=""><span class="uo1">${ME[k][0]}</span></div>`).join('')}</div><div class="uo1" style="text-align:center;font-size:13px">交代は、この団体戦で1回だけ</div><div class="row" style="justify-content:center">${btn('やめる','shut','ugy','s')}</div></div></div>`;};
// 募集中のクラン：[名前, マーク, 色, 順位, いつ, ひとこと]
const CL=[['ミッドナイト',10,'#e0364c',9,'今すぐ','だれでもどうぞ！'],['羽根まつり',1,'#1fae5b',15,'今すぐ','はじめての団体戦です'],['Iron Net',21,'#5b6bd8',4,'今日 21:00','強い相手をさがしてます'],['もちもち連合',15,'#f08a24',28,'今日 22:30','楽しくやりましょう'],['ドラゴン部',8,'#8a3fd1',11,'明日 20:00','シングルスに自信あり']];
const WH=['今すぐ','今日 21:00','今日 22:00','明日 21:00'],WO=['ひとことなし','だれでもどうぞ！','強い相手をさがしてます','はじめてです'];let HR=0,hw=0,ho=1,pk=0;
const bd=(m,c)=>`<div class="crest cs" style="background:${c};width:46px;height:46px;border-radius:13px">${mk(m,31)}</div>`;
const S={
list:()=>`<div class="hd" style="align-items:center"><span class="uo3" style="font-size:24px">対戦を募集中のクラン</span>${HR?btn('募集をやめる','stop','ugy',''):btn('自分のクランで募集する','hire','uk','')}</div>
 <div class="bd sc col" style="gap:8px;padding:2px 4px 8px">${HR?`<div class="up flat uy row cl"><div class="crest cs cB" style="width:46px;height:46px;border-radius:13px">${mk(3,31)}</div><div class="w"><div class="uo2">ふくやま組<small class="uo1">募集中</small></div><div class="uo1 s2">${WO[ho]}</div></div><span class="uo2 tm">${WH[hw]}</span><span class="uo1" style="width:112px;text-align:center;font-size:13px">相手待ち</span></div>`:''}
 ${CL.map((c,i)=>`<div class="up flat row cl">${bd(c[1],c[2])}<div class="w"><div class="uo2">${c[0]}<small class="uo1">${c[3]}位</small></div><div class="uo1 s2">${c[5]}</div></div><span class="uo2 tm ${i<2?'yel':''}">${c[4]}</span>${btn('対戦する','pick" data-i="'+i,'uy','')}</div>`).join('')}</div>`,
pick:()=>{const c=CL[pk];return S.list()+`<div class="mod"><div class="up pop" style="width:430px;align-items:center;gap:10px">${bd(c[1],c[2])}<div class="uo2" style="font-size:21px">${c[0]}と対戦する？</div><div class="uo1" style="font-size:14px;text-align:center;line-height:1.6">${c[4]==='今すぐ'?'今いるメンバー5人で始めます':c[4]+'に始まります。クランのみんなに知らせます'}<br>第1ダブルス・第2ダブルス・シングルス</div><div class="row" style="gap:12px">${btn('やめる','list','ugy','')}${btn('対戦する！','order','uy','')}</div></div></div>`;},
hire:()=>S.list()+`<div class="mod"><div class="up pop" style="width:560px"><div class="uo2" style="font-size:20px;text-align:center">対戦相手を募集する</div>
 ${[['いつ',WH,hw,'hw'],['ひとこと',WO,ho,'ho']].map(([t,a,v,k])=>`<div class="ln"><span class="k uo1">${t}</span><div class="seg">${a.map((x,i)=>`<div class="up flat ${i===v?'uy':'ud'}" data-a="${k}" data-i="${i}"><span class="uo1">${x}</span></div>`).join('')}</div></div>`).join('')}
 <div class="row" style="gap:12px;justify-content:center">${btn('やめる','list','ugy','')}${btn('募集する！','post','uk','')}</div></div></div>`,
call:()=>`<div class="half hL"></div><div class="half hR"></div><div class="ctr uo3" style="top:16px;font-size:30px;z-index:2">挑戦状がとどいた！</div>
 <div class="ctr col" style="left:23%;top:88px;align-items:center;gap:12px">${cr(0)}<div class="uo3" style="font-size:24px">ふくやま組</div><div class="uo1" style="font-size:14px">クラン順位 12位</div></div>
 <div class="ctr col" style="left:77%;top:88px;align-items:center;gap:12px">${cr(1)}<div class="uo3" style="font-size:24px">ミッドナイト</div><div class="uo1" style="font-size:14px">クラン順位 9位</div></div>
 <div class="ctr uo3 pop" style="top:104px;font-size:62px;color:#ffe066">VS</div>
 <div class="ctr up ud" style="position:absolute;top:228px;padding:9px 20px;font-size:15px;line-height:1.6">土曜日 21:00<br><span class="yel">先に2勝したクランの勝ち</span></div>
 <div class="bt">${btn('ことわる','no','ugy')}${btn('うけて立つ！','order')}</div>`,
order:()=>`<div class="bd" style="top:12px"><div class="row" style="justify-content:center;font-size:23px;margin-bottom:9px"><span class="uo3">だれを、どこに出す？</span></div>
 <div class="row" style="gap:12px;align-items:stretch">${TS.map((t,i)=>`<div class="up slot ${i===cur?'on':''}" data-a="slot" data-i="${i}"><div class="t uo2">${t}</div><div class="figs">${Array.from({length:NEED[i]},(_,k)=>OD[i][k]!=null?fig(ME[OD[i][k]]):'<div class="pp e">＋</div>').join('')}</div></div>`).join('')}</div>
 <div class="row" style="gap:8px;margin-top:12px;justify-content:center">${ME.map((m,i)=>`<div class="up mem flat ${OD.flat().includes(i)?'used':''}" data-a="mem" data-i="${i}"><img src="${m[1]==='me'?'../tn/img/me':'../ui/cos_'+m[1]+'_big'}.webp" alt=""><span class="uo1">${m[0]}</span></div>`).join('')}</div></div>
 <div class="bt" style="bottom:10px;align-items:center"><span class="uo1" style="font-size:13px">相手には、試合が始まるまで見えない</span>${btn('これでいく！','open',OD.flat().length===5?'uy':'ugy off','')}</div>`,
open:()=>`<div class="bd" style="top:10px"><div class="row" style="justify-content:space-between;font-size:18px;height:42px">
 <div class="row">${cr(0,1)}<span class="uo2">ふくやま組</span></div><span class="uo3" style="font-size:32px;color:#ffe066">${won.length?pt(0)+' - '+pt(1):'オーダー公開！'}</span><div class="row"><span class="uo2">${CL[pk][0]}</span>${cr(1,1)}</div></div>
 ${TS.map((t,i)=>{const w=won[i];return`<div class="vsr ${won.length?"again":""}" style="--d:${.3+i*.7}s"><div class="sd up flat ub ${w===0?'w':w===1?'l':''}">${on(i).map(k=>fig(ME[k])).join('')}</div><div style="text-align:center"><div class="uo2" style="font-size:16px">${t}</div><div class="uo2 yel" style="font-size:${w==null&&i===won.length?15:18}px">${w===0?'勝ち！':w===1?'負け':i===won.length?'つぎの試合':'―'}</div></div><div class="sd up flat ur ${w===1?'w':w===0?'l':''}">${OO[i].map(k=>fig(OP[k])).join('')}</div></div>`}).join('')}</div>
 <div class="bt" style="bottom:10px">${btn(won.length===2?'さいごの1試合へ':'試合へ','bench','uy','')}</div>`,
bench:()=>{const i=won.length,out=benchOf(i),oo=[0,1,2,3,4].filter(k=>!OO[i].includes(k));
 return`<div class="crt"></div><div class="sb up ud">${cr(0,1)}<span class="uo2" id="nm">${on(i).map(k=>ME[k][0]).join('・')}</span><span class="uo3 yel" style="font-size:26px" id="sc">9 - 9</span><span class="uo2">${OO[i].map(k=>OP[k][0]).join('・')}</span>${cr(1,1)}</div>
 <div class="ctr uo1" style="top:62px;font-size:13px;z-index:4">${TS[i]}　クランの勝ち数 ${pt(0)} - ${pt(1)}</div>
 <div class="bench bL" id="bl" style="bottom:96px">${out.map(k=>fig(ME[k])).join('')}</div><div class="bench bR" style="bottom:96px">${oo.map(k=>fig(OP[k])).join('')}</div>
 <div class="swb" id="sbt">${sbtn()}</div><div class="bar up" id="pb">${pbar()}</div>`},
end:()=>`<div class="ctr uo3 pop" style="top:20px;font-size:46px;color:#ffe066">ふくやま組の勝ち！</div><div class="ctr uo3" style="top:84px;font-size:34px">2 - 1</div>
 <div class="ctr" style="bottom:104px;height:155px;display:flex;gap:6px;align-items:flex-end">${[...new Set([0,1,2].flatMap(k=>[...OD[k],...on(k)]))].map(k=>fig(ME[k],'height:150px')).join('')}</div><div class="up ud gift"><span class="uo1">勝ったクランだけの<br>限定ピンズ</span>${pic(11,72)}</div><div class="bt">${btn('もう一度見る','again','ub','')}</div>`};
const later=(f,ms)=>T.push(setTimeout(f,ms));
function draw(e=1){if(e)T.splice(0).forEach(clearTimeout);st.innerHTML=`<div class="scr ${V==='open'||V==='end'?'bgE':''} ${e?'ent':''}">${S[V]()}</div>`;if(e&&V==='bench')rally();}
function fly(p,side,n){const b=st.querySelectorAll(side?'.bR .pp':'.bL .pp')[n];if(!b)return;const d=document.createElement('div');d.className='fly';d.innerHTML=pic(p,86);d.style.cssText=`left:${b.parentNode.offsetLeft+b.offsetLeft+4}px;bottom:200px`;$('.scr').append(d);setTimeout(()=>d.remove(),1900);}
// 決まった点の流れ：1試合目は勝ち、2試合目は負け、3試合目は勝ち
function rally(){const i=won.length,r=[0,1,0][i],Q=r?[[9,10],[10,10],[10,11]]:[[10,9],[10,10],[11,10]];
 later(()=>fly(1,0,1),900);later(()=>fly(1,1,0),1500);
 Q.forEach((q,k)=>later(()=>{$('#sc').textContent=q.join(' - ');const w=k===1?1-r:r;fly([3,5,7][k],w,0);later(()=>fly(k===1?4:3,w?0:1,1),500);},2800+k*3400));
 later(()=>{won.push(r);V=won.length===3?'end':'open';draw();},14000);}
st.onclick=e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,i=+b.dataset.i;
 if(a==='slot'){if(cur===i)OD[i]=[];cur=i;return draw(0);}
 if(a==='mem'){const o=OD.findIndex(x=>x.includes(i));if(o>=0)OD[o]=OD[o].filter(x=>x!==i);else{if(OD[cur].length>=NEED[cur])cur=[0,1,2].find(k=>OD[k].length<NEED[k])??cur;if(OD[cur].length<NEED[cur])OD[cur].push(i);if(OD[cur].length>=NEED[cur])cur=[0,1,2].find(k=>OD[k].length<NEED[k])??cur;}return draw(0);}
 if(a==='open'&&OD.flat().length<5)return;if(a==='no')return;
 if(a==='hw'||a==='ho'){if(a==='hw')hw=i;else ho=i;return draw(0);}if(a==='post'||a==='stop'){HR=a==='post'?1:0;V='list';return draw(0);}
 if(a==='pick'){pk=i;V='pick';return draw(0);}if(a==='list'||a==='hire'){V=a;return draw(0);}
 if(['swap','out','in','shut'].includes(a)){$('#sh')?.remove();if(a==='swap'){if(used)return;sw=null;}if(a==='out')sw=i;
  if(a==='in'){const n=won.length,o=sw;SB[n]=on(n).map(k=>k===o?i:k);used=1;$('#nm').textContent=on(n).map(k=>ME[k][0]).join('・');$('#bl').innerHTML=benchOf(n).map(k=>fig(ME[k])).join('');$('#sbt').innerHTML=sbtn();
   const d=document.createElement('div');d.className='cut';d.innerHTML=`<div class="uo3">交代！</div>${fig(ME[o],'filter:grayscale(.9) brightness(.7)')}<span class="uo3">▶</span>${fig(ME[i])}`;$('.scr').append(d);setTimeout(()=>d.remove(),2200);}
  else if(a!=='shut'){const d=document.createElement('div');d.id='sh';d.innerHTML=swap();$('.scr').append(d);}return;}
 if(a==='pin')return fly(i,0,2);
 if(a==='again'){won=[];used=0;SB={};OD=[[],[],[]];cur=0;V='list';HR=0;return draw();}
 V=a;draw();};
const fit=()=>{const w=innerWidth,h=innerHeight,R=h>w*1.05,a=R?h:w,b=R?w:h,W=Math.max(720,Math.min(940,390*a/b)),k=Math.min(a/W,b/390),x=(a-W*k)/2,y=(b-390*k)/2;st.style.width=W+'px';st.style.transform=R?`translate(${b-y}px,${x}px) rotate(90deg) scale(${k})`:`translate(${x}px,${y}px) scale(${k})`;};
addEventListener('resize',fit);fit();draw();
