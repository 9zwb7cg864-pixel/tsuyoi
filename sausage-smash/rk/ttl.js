// 称号の画面。数えるのも渡すのもサーバーがする
window.TTL=(()=>{
// 種類：[名前, ふつうの札]。札 11（黒と金）は、その種類でいちばん難しい称号に使う
const GP=[['打つ',2],['守る',1],['勝ち方',3],['続ける',0],['キャラ',6],['集める',7],['仲間',8],['ランキング',4],['大会',5],['季節・ひねり',10]];
let L=TTLN.map(([k,g,n,c,,p],i)=>({i,k,g,n,c,t:1,h:0,p:p??GP[g][1],ok:false,off:/^cup/.test(k)}));
// 札の左右の絵にかからないように、文字を置ける所（左・右のあき）
const SD=[[.2,.2],[.2,.2],[.235,.13],[.21,.2],[.22,.19],[.23,.2],[.24,.21],[.29,.25],[.25,.23],[.26,.24],[.27,.25],[.26,.27]];
const o=(n,t,x='')=>`<span class="uo${n}" style="${x}">${t}</span>`,num=n=>n.toLocaleString();
let g=-1,sel=0,on=-1,sc=0;const at=k=>L.findIndex(x=>x.k===k);
// サーバーの答えを入れる。list＝進み、title＝つけている称号
const load=j=>{if(j.list)for(const q of j.list){const x=L[at(q.key)];if(x){x.t=q.target;x.h=q.n;x.ok=!!q.ok;x.off=false;}}else for(const k of j.titles||[]){const x=L[at(k)];if(x){x.ok=true;x.h=x.t;x.off=false;}}if(j.title!=null)on=at(j.title);};
const chars=t=>[...t].length;
// 札。w＝横幅。文字は札の中央に、長さに合わせた大きさで入れる
const plate=(x,w,c='')=>`<div class="tp p${x.p} ${[4,5,9,11].includes(x.p)&&!c.includes('lk')?'sh':''} ${c}" style="width:${w}px;height:${w*163/640|0}px;--m:url(img/tp${x.p}.webp)"><i style="background-image:var(--m)"></i><b style="left:${SD[x.p][0]*100}%;right:${SD[x.p][1]*100}%;font-size:${Math.min(w*.092,w*(1-SD[x.p][0]-SD[x.p][1]-.045)/chars(x.n)).toFixed(1)}px"><s>${x.n}</s></b></div>`;
const row=(x,w)=>`<div class="tc ${x.i===sel?'on':''}" data-a="tsel:${x.i}">${plate(x,w,x.ok?'':'lk')}${x.ok?(x.i===on?o(1,'つけている','font-size:11px;color:#ffe066'):o(1,x.c,'font-size:10.5px;color:#d9d0fb')):x.t===1?o(1,x.c,'font-size:10.5px;color:#a99ee0'):`<div class="tb"><em><u style="width:${Math.max(3,100*x.h/x.t)}%"></u></em>${o(1,`あと ${num(x.t-x.h)}`,'font-size:11px')}</div>`}</div>`;
const list=()=>L.filter(x=>!x.off&&(g<0?x.ok:x.g===g)).sort((a,b)=>b.ok-a.ok||b.h/b.t-a.h/a.t);
const html=({me,face,btn,W=844})=>{const x=L[sel],n=L.filter(q=>q.ok).length;return`<div class="bgi d" style="background-image:url(img/bg_grp.jpg)"></div>
 <div class="hd"><div class="row">${btn('◀ もどる','go:pf','ub')}${o(3,'称号','font-size:24px')}</div></div>
 <div class="tl"><div class="up uc ud tn">${o(1,`集めた称号 <b class="yel" style="font-size:17px">${n}</b> / ${L.filter(q=>!q.off).length}`,'font-size:13px')}</div>
  <span class="pf" style="background-image:url(${face})"></span><div class="tv">${o(3,me,'font-size:20px;line-height:24px')}<div data-a="tinfo:${x.i}:s" style="cursor:pointer">${plate(x,Math.min(262,W*.36-8)|0,x.ok?'':'lk')}</div></div>
  ${x.ok?o(1,x.c,'font-size:12.5px'):o(1,x.c+(x.t>1?`（${num(x.h)} / ${num(x.t)}）`:''),'font-size:12.5px;color:#cfc6f2')}
  ${x.ok?x.i===on?btn('外す','toff','','','width:200px;height:44px'):btn('これをつける','tput','uy','','width:200px;height:44px;font-size:19px'):btn('まだ持っていません','none','','','width:200px;height:44px;opacity:.6;font-size:15px')}</div>
 <div class="tr"><div class="tg sc" id="tg">${[['集めた',0],...GP].map(([t],i)=>`<div class="up ${g===i-1?'uy':''}" data-a="tcat:${i-1}"><span class="uo1">${t}</span></div>`).join('')}</div><div class="tw sc" id="tw">${list().map(x=>row(x,Math.min(224,(W*.64-40-6-22-6)/2-10)|0)).join('')}</div></div>`;};
const got=(x,btn,w=550,more=0)=>`<div class="tgot"><div class="up ud flat tk">${o(1,'新しい称号','font-size:16px;color:#7fe3ff')}</div>${plate(x,w|0,'big sh')}<div class="tgc">${o(2,x.c,'font-size:18px')}${more?`<div>${o(1,`ほかにも ${more}個 手に入れています`,'font-size:14px;color:#ffe066')}</div>`:''}</div><div class="row tgb">${btn(more?'一覧を見る':'とじる',more?'ttl':'home','','l')}${btn('これをつける','tgput','uy','l')}</div></div>`;
// 札を押した時の概要。by＝だれの札か（''なら自分）、bs＝下に並べるボタン
const info=(i,by,bs,w=400)=>{const x=L[i],q=Math.min(100,100*x.h/x.t);return`<div class="mod" data-a="close"><div class="up ti" data-a="none"><div class="row" style="gap:7px"><span class="pt" style="background:#7fe3ff">${GP[x.g][0]}</span>${x.p===11?'<span class="pt" style="background:#ffd23f">この種類で いちばん難しい</span>':''}</div>
 ${plate(x,w,!by&&!x.ok?'lk':'')}<div class="col tic">${o(1,'もらえる条件','font-size:12px;color:#cfc6f2')}${o(2,x.c,'font-size:19px;line-height:25px')}</div>
 ${x.ok?o(1,by?'あなたも持っています':'獲得ずみ','font-size:13px;color:#7dff9a'):x.t>1?`<div class="tb" style="max-width:320px;width:320px">${o(1,by?'あなた':'いま','font-size:12px')}<em><u style="width:${Math.max(3,q)}%"></u></em>${o(1,`${num(x.h)} / ${num(x.t)}`,'font-size:12px')}</div>`:o(1,by?'あなたは まだ持っていません':'まだ持っていません','font-size:13px;color:#cfc6f2')}
 <div class="row">${bs}</div></div></div>`;};
return{get L(){return L},sd:SD,plate,html,got,info,get g(){return g},get sel(){return sel},cat(v){g=+v;const l=list();sel=l[0]?.i??sel;sc=0;},pick(v){sel=+v;},load,at,focus(k){const i=at(k);if(i>=0){sel=i;g=-1;}return L[i];},get on(){return L[on]}};
})();
