// 団体戦の見本（試作）。決まった相手・決まった結果で、画面の流れだけを見る
const st=document.getElementById('stage'),$=q=>st.querySelector(q);
const ME=[['あなた','me'],['ごぼう','sausage_santa'],['Mika','frank_wizard'],['たろ','frank_samurai'],['kaze','wiener_santa'],['ゆず','frank_hoodie']],OP=[['Leo','frank_blackcoat'],['もち','chorizo_santa'],['Rin','frank_ousama'],['そら','frank_santa'],['ジン','frank_samurai']];
const TS=['第1ダブルス','第2ダブルス','シングルス'],NEED=[2,2,1];let V='call',cur=0,OD=[[],[],[]],won=[],T=[];
const fig=(p,s='')=>`<div class="pp" style="${s}"><img src="${p[1]==='me'?'../tn/img/me':'../ui/cos_'+p[1]+'_big'}.webp" alt=""><span class="uo1">${p[0]}</span></div>`;
const mk=(i,z)=>`<i class="mk" style="width:${z}px;height:${z}px;--p:${i%6*20}% ${(i/6|0)*100/3}%"></i>`,cr=(o,s)=>`<div class="crest ${o?'cR':'cB'} ${s?'cs':''}">${mk(o?10:3,s?22:70)}</div>`;
const btn=(t,a,c='uy',l='l')=>`<div class="up ug btn ${c} ${l}" data-a="${a}"><span class="uo2">${t}</span></div>`,pt=o=>won.filter(x=>x===o).length;
const OO=[[0,1],[3,4],[2]],PIN=[['ナイス！','sausage','#ffb400'],['よろしく！','frank','#4ad8ff'],['ドンマイ！','wiener','#7dff9a'],['おつかれ！','chorizo','#ff6bb0']];
const pin=(p,i)=>`<div class="pin" data-a="pin" data-i="${i}" style="--c:${p[2]}"><img src="../tn/img/ch_${p[1]}.webp" alt=""><b class="uo1">${p[0]}</b></div>`;
const S={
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
 <div class="row">${cr(0,1)}<span class="uo2">ふくやま組</span></div><span class="uo3" style="font-size:32px;color:#ffe066">${won.length?pt(0)+' - '+pt(1):'オーダー公開！'}</span><div class="row"><span class="uo2">ミッドナイト</span>${cr(1,1)}</div></div>
 ${TS.map((t,i)=>{const w=won[i];return`<div class="vsr ${won.length?"again":""}" style="--d:${.3+i*.7}s"><div class="sd up flat ub ${w===0?'w':w===1?'l':''}">${OD[i].map(k=>fig(ME[k])).join('')}</div><div style="text-align:center"><div class="uo2" style="font-size:16px">${t}</div><div class="uo2 yel" style="font-size:${w==null&&i===won.length?15:18}px">${w===0?'勝ち！':w===1?'負け':i===won.length?'つぎの試合':'―'}</div></div><div class="sd up flat ur ${w===1?'w':w===0?'l':''}">${OO[i].map(k=>fig(OP[k])).join('')}</div></div>`}).join('')}</div>
 <div class="bt" style="bottom:10px">${btn(won.length===2?'さいごの1試合へ':'試合へ','bench','uy','')}</div>`,
bench:()=>{const i=won.length,out=ME.map((m,k)=>k).filter(k=>OD.flat().includes(k)&&!OD[i].includes(k)),oo=[0,1,2,3,4].filter(k=>!OO[i].includes(k));
 return`<div class="crt"></div><div class="sb up ud">${cr(0,1)}<span class="uo2">${OD[i].map(k=>ME[k][0]).join('・')}</span><span class="uo3 yel" style="font-size:26px" id="sc">9 - 9</span><span class="uo2">${OO[i].map(k=>OP[k][0]).join('・')}</span>${cr(1,1)}</div>
 <div class="ctr uo1" style="top:62px;font-size:13px;z-index:4">${TS[i]}　クランの勝ち数 ${pt(0)} - ${pt(1)}</div>
 <div class="bench bL" style="bottom:96px">${out.map(k=>fig(ME[k])).join('')}</div><div class="bench bR" style="bottom:96px">${oo.map(k=>fig(OP[k])).join('')}</div>
 <div class="bar up">${PIN.map(pin).join('')}</div>`},
end:()=>`<div class="ctr uo3 pop" style="top:20px;font-size:46px;color:#ffe066">ふくやま組の勝ち！</div><div class="ctr uo3" style="top:84px;font-size:34px">2 - 1</div>
 <div class="ctr" style="bottom:70px;height:190px;display:flex;gap:6px;align-items:flex-end">${OD.flat().map((k,j)=>fig(ME[k],`height:${j===4?190:160}px`)).join('')}</div><div class="bt">${btn('もう一度見る','again','ub','')}</div>`};
const later=(f,ms)=>T.push(setTimeout(f,ms));
function draw(e=1){if(e)T.splice(0).forEach(clearTimeout);st.innerHTML=`<div class="scr ${V==='open'||V==='end'?'bgE':''} ${e?'ent':''}">${S[V]()}</div>`;if(e&&V==='bench')rally();}
function fly(p,side,n){const b=st.querySelectorAll(side?'.bR .pp':'.bL .pp')[n];if(!b)return;const d=document.createElement('div');d.className='fly';d.innerHTML=pin(p,0);d.style.cssText=`left:${b.parentNode.offsetLeft+b.offsetLeft+4}px;bottom:200px`;$('.scr').append(d);setTimeout(()=>d.remove(),1900);}
// 決まった点の流れ：1試合目は勝ち、2試合目は負け、3試合目は勝ち
function rally(){const i=won.length,r=[0,1,0][i],Q=r?[[9,10],[10,10],[10,11]]:[[10,9],[10,10],[11,10]];
 later(()=>fly(PIN[0],0,1),900);later(()=>fly(PIN[1],1,0),1500);
 Q.forEach((q,k)=>later(()=>{$('#sc').textContent=q.join(' - ');const w=k===1?1-r:r;fly(PIN[0],w,0);later(()=>fly(PIN[k===1?2:0],w?0:1,1),500);},2800+k*2600));
 later(()=>{won.push(r);V=won.length===3?'end':'open';draw();},11200);}
st.onclick=e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,i=+b.dataset.i;
 if(a==='slot'){if(cur===i)OD[i]=[];cur=i;return draw(0);}
 if(a==='mem'){const o=OD.findIndex(x=>x.includes(i));if(o>=0)OD[o]=OD[o].filter(x=>x!==i);else{if(OD[cur].length>=NEED[cur])cur=[0,1,2].find(k=>OD[k].length<NEED[k])??cur;if(OD[cur].length<NEED[cur])OD[cur].push(i);if(OD[cur].length>=NEED[cur])cur=[0,1,2].find(k=>OD[k].length<NEED[k])??cur;}return draw(0);}
 if(a==='open'&&OD.flat().length<5)return;if(a==='no')return;
 if(a==='pin')return fly(PIN[i],0,2);
 if(a==='again'){won=[];OD=[[],[],[]];cur=0;V='call';return draw();}
 V=a;draw();};
const fit=()=>{const w=innerWidth,h=innerHeight,R=h>w*1.05,a=R?h:w,b=R?w:h,W=Math.max(720,Math.min(940,390*a/b)),k=Math.min(a/W,b/390),x=(a-W*k)/2,y=(b-390*k)/2;st.style.width=W+'px';st.style.transform=R?`translate(${b-y}px,${x}px) rotate(90deg) scale(${k})`:`translate(${x}px,${y}px) scale(${k})`;};
addEventListener('resize',fit);fit();draw();
