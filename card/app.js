"use strict";
const $=id=>document.getElementById(id);
const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
const RELAY="https://bocch.9zwb7cg864.workers.dev/";
let tt;function toast(t){const e=$("toast");e.textContent=t;e.classList.add("on");clearTimeout(tt);tt=setTimeout(()=>e.classList.remove("on"),1700)}
function show(id){["home","editor","deck","wait","battle","swap"].forEach(x=>$(x).classList.toggle("hide",x!==id));$("over").classList.add("hide");window.scrollTo(0,0)}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

// ---- 保存しているカード・デッキ・勝利条件 ----
let myCards=[],oldCards=[];try{const all=JSON.parse(store.get("cg3-cards")||"[]");myCards=all.filter(c=>!CG.validate(c));oldCards=all.filter(c=>CG.validate(c))}catch(e){myCards=[]} // ルールが変わって作れなくなったカードは消さずに残す（使えないだけ）
let deckIds,deckWin;
try{const d=JSON.parse(store.get("cg3-deck")||"null");deckIds=d.ids;deckWin=d.win}catch(e){}
if(!Array.isArray(deckIds)){deckIds=CG.PRESETS[0].ids.slice();deckWin=CG.PRESETS[0].win}
// 勝利条件の数を変えたとき：前の版で選んでいた「やさしい／ふつう／むずかしい」をそのまま引き継ぐ
if(store.get("cg3-wv")!=="2"){const OLD={waza:[10,13,16],marks:[9,12,15]};
  if(deckWin&&OLD[deckWin.k]){const t=OLD[deckWin.k].indexOf(deckWin.n);if(t>=0)deckWin={k:deckWin.k,n:CG.WINS[deckWin.k].ns[t]}}
  store.set("cg3-wv","2")}
if(store.get("cg3-wv")!=="3"){const OLD={broke:[2,3,4]};
  if(deckWin&&OLD[deckWin.k]){const t=OLD[deckWin.k].indexOf(deckWin.n);if(t>=0)deckWin={k:deckWin.k,n:CG.WINS[deckWin.k].ns[t]}}
  store.set("cg3-wv","3")}
if(!CG.validWin(deckWin))deckWin=null;
// 画像：鍵→小さく縮めた画像。自分の画像は保存し、相手の画像はその対戦の間だけ持つ
let IMG={};try{IMG=JSON.parse(store.get("cg3-img")||"{}")||{}}catch(e){IMG={}}
function saveImg(){const used=new Set(myCards.map(c=>c.img).filter(Boolean));try{if(ed&&ed.img)used.add(ed.img)}catch(e){}const o={};for(const k of used)if(IMG[k])o[k]=IMG[k];store.set("cg3-img",JSON.stringify(o))}
const IMGOK=u=>typeof u==="string"&&/^data:image\/(webp|jpeg|png|gif);base64,[A-Za-z0-9+/=]+$/.test(u)&&u.length<(u.startsWith("data:image/gif")?90000:24000); // 動くGIFだけ大きめまで許す
const imgKey=u=>CG.hash(u).toString(36);
function imgUrl(c){return c&&c.img&&IMG[c.img]?IMG[c.img]:""}
// 選んだ写真を、真ん中を切り抜いて小さくする
// 動くGIF：コマを読み取って重ね合わせ、真ん中を切り抜いて小さな動くGIFに作り直す。大きすぎたら、小さく・コマを減らしてやり直す
const b64=u8=>{let s="";for(let i=0;i<u8.length;i+=8192)s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));return btoa(s)};
async function shrinkGif(file){
  if(typeof GIFKIT==="undefined")return null;
  const gif=GIFKIT.parseGIF(await file.arrayBuffer());const fr=GIFKIT.decompressFrames(gif,true).slice(0,400);
  if(fr.length<2)return null;
  const W0=gif.lsd.width,H0=gif.lsd.height,BW=160,BH=120;
  const full=document.createElement("canvas");full.width=W0;full.height=H0;const fg=full.getContext("2d");
  const pc=document.createElement("canvas"),pg=pc.getContext("2d");
  const sc=Math.max(BW/W0,BH/H0),dw=W0*sc,dh=H0*sc;
  const snaps=[];let prev=null;
  for(const f of fr){
    if(prev&&prev.disposalType===2)fg.clearRect(prev.dims.left,prev.dims.top,prev.dims.width,prev.dims.height);
    pc.width=f.dims.width;pc.height=f.dims.height;pg.putImageData(new ImageData(new Uint8ClampedArray(f.patch),f.dims.width,f.dims.height),0,0);
    fg.drawImage(pc,f.dims.left,f.dims.top);
    const s=document.createElement("canvas");s.width=BW;s.height=BH;const g=s.getContext("2d");
    g.fillStyle="#0d1119";g.fillRect(0,0,BW,BH);g.drawImage(full,(BW-dw)/2,(BH-dh)/2,dw,dh);
    snaps.push({c:s,d:f.delay>=20?f.delay:100});prev=f;
  }
  for(const t of [{W:160,H:120,max:30,col:64},{W:128,H:96,max:20,col:48},{W:96,H:72,max:14,col:32},{W:80,H:60,max:10,col:24}]){
    const step=Math.ceil(snaps.length/t.max),enc=GIFKIT.GIFEncoder();
    const cv=document.createElement("canvas");cv.width=t.W;cv.height=t.H;const g=cv.getContext("2d");
    for(let i=0;i<snaps.length;i+=step){
      let d=0;for(let k=i;k<Math.min(i+step,snaps.length);k++)d+=snaps[k].d;
      g.drawImage(snaps[i].c,0,0,t.W,t.H);const px=g.getImageData(0,0,t.W,t.H).data;
      const pal=GIFKIT.quantize(px,t.col),idx=GIFKIT.applyPalette(px,pal);
      enc.writeFrame(idx,t.W,t.H,{palette:pal,delay:d});
    }
    enc.finish();const u="data:image/gif;base64,"+b64(enc.bytes());
    if(IMGOK(u))return u;
  }
  return null;
}
function shrink(file){
  if(file.type==="image/gif")return shrinkGif(file).catch(()=>null).then(u=>u||shrinkStill(file));
  return shrinkStill(file);
}
function shrinkStill(file){return new Promise((ok,ng)=>{
  const r=new FileReader();r.onerror=()=>ng("読めませんでした");
  r.onload=()=>{const im=new Image();im.onerror=()=>ng("画像として読めませんでした");im.onload=()=>{
    const W=200,H=150,cv=document.createElement("canvas");cv.width=W;cv.height=H;const g=cv.getContext("2d");
    const sc=Math.max(W/im.width,H/im.height),w=im.width*sc,h=im.height*sc;g.drawImage(im,(W-w)/2,(H-h)/2,w,h);
    let u="";for(const q of [0.72,0.6,0.5,0.4]){u=cv.toDataURL("image/webp",q);if(!u.startsWith("data:image/webp"))u=cv.toDataURL("image/jpeg",q);if(u.length<20000)break}
    IMGOK(u)?ok(u):ng("画像が大きすぎます");};im.src=r.result};
  r.readAsDataURL(file)})}
function allCards(){return CG.STARTER.concat(myCards)}
function cardById(id){return allCards().find(c=>c.id===id)}
function saveCards(){oldCards=oldCards.filter(o=>!myCards.some(c=>c.id===o.id));store.set("cg3-cards",JSON.stringify(myCards.concat(oldCards)));saveImg()}
function saveDeck(){const seen=new Set();let fz=0;deckIds=[...new Set(deckIds)].filter(id=>{const c=cardById(id);if(!c)return false;const k=CG.abilityKey(c);if(seen.has(k))return false;if(c.type==="fuse"&&++fz>CG.FUSE_DECK)return false;seen.add(k);return true});store.set("cg3-deck",JSON.stringify({ids:deckIds,win:deckWin}))}
saveDeck();
function deckCards(){return deckIds.map(cardById).filter(Boolean)}
// 勝負（2本先取）：ids は この勝負で使うデッキ。試合の間に2枚まで入れ替えられる（保存したデッキは変えない）
let match=null;
function saveMatch(){store.set("cg-match",JSON.stringify({base:match.base,g:match.g,res:match.res,ids:match.ids}))}
function newMatch(base){match={base,g:1,res:{},ids:deckIds.slice()};saveMatch()}
function playCards(){const ids=match&&match.ids.length===CG.DECK&&match.ids.every(cardById)?match.ids:deckIds;return ids.map(cardById).filter(Boolean)}
function score(){const v=Object.values(match?match.res:{});return [v.filter(x=>x==="w").length,v.filter(x=>x==="l").length]}
function matchDone(){const s=score();return s[0]>=2||s[1]>=2}

const TYPE={waza:"技",dev:"装置",fuse:"伏せ",curse:"呪い"};
const HUE={waza:350,dev:205,fuse:42,curse:285}; // 種類ごとの色
const gem=(k,v,cls="")=>`<div class="gemw ${k}"><div class="gem ${cls}">${v}</div></div>`;
function cardEl(c,cls=""){
  const d=document.createElement("div");d.className="card "+(c.type==="waza"?"spell ":"")+cls;
  d.style.setProperty("--h",HUE[c.type]);d.style.setProperty("--s","38%");
  const fx=CG.cardText(c).map((t,i)=>`<div${i===0&&(c.kw||c.type==="curse")?' class="kw"':""}>${esc(t)}</div>`).join("");
  const u=imgUrl(c);
  d.innerHTML=gem("c",CG.cost(c))+`<div class="art${u?" pic":""}"${u?` style="background-image:url(${u})"`:""}></div><div class="nm">${esc(c.name)}</div>`+
    `<div class="rb"><span>${TYPE[c.type]}${c.ghost?"（分身）":""}</span></div><div class="tx">${fx}</div>`;
  return d;
}

// ---- ホーム ----
$("nm").value=store.get("cg-name")||"";
$("nm").oninput=()=>store.set("cg-name",$("nm").value.trim());
function homeStat(){const n=deckIds.length;$("deckstat").innerHTML=(n===CG.DECK?"デッキ：8枚そろっています":`デッキが${n}枚です（8枚にすると対戦できます）`)+`<br>勝利条件：${esc(CG.winText(deckWin))}（初期ライフ${CG.startLife(deckWin)}）`}
function needReady(){
  if(!$("nm").value.trim()){toast("名前を入れてね");$("nm").focus();return false}
  if(deckIds.length!==CG.DECK){toast("デッキを8枚にしてね");return false}
  return true;
}
$("bcpu").onclick=()=>{if(needReady())startCpu()};
$("bmk").onclick=()=>{if(needReady())enterRoom(String(1000+Math.floor(Math.random()*9000)))};
$("bjoin").onclick=()=>{const c=$("rcode").value.trim();if(!/^\d{4}$/.test(c)){toast("4桁の部屋番号を入れてね");return}if(needReady())enterRoom(c)};
// 試合の間に開いたときは、新しいカードを作るだけ（今あるカードの編集や削除はできない）
let edSwap=false;
function edMode(on){edSwap=on;$("edmine").classList.toggle("hide",on);$("enew").classList.toggle("hide",on)}
function edDone(){edMode(false);show("swap");renderSwap()}
$("bedit").onclick=()=>{edMode(false);show("editor");edNew();renderMy()};
$("bdeck").onclick=()=>{show("deck");renderDeck()};

// ---- カード作成 ----
let ed;
function edNew(){ed={id:"",name:"",img:"",type:"waza",kw:"",fx:[{tr:"cast",cd:"",cn:0,k:"dmg",n:2,t:"",v:""}]};edLoad()}
function edLoad(){
  $("esave").textContent=ed.id?"上書き保存":"保存";$("emode").textContent=ed.id?"「"+ed.name+"」を編集中":"新しいカード";
  $("ename").value=ed.name;ed.img=ed.img||"";$("eimgdel").classList.toggle("hide",!ed.img);
  [...$("etype").children].forEach(b=>b.classList.toggle("on",b.dataset.v===ed.type));
  edRender();
}
const TR0={waza:"cast",dev:"ts",fuse:"xw"};
function trList(){return ed.type==="dev"?CG.DEV_TR:ed.type==="fuse"?CG.FUSE_TR:["cast"]}
$("etype").onclick=e=>{const v=e.target.dataset.v;if(!v||v===ed.type)return;ed.type=v;ed.fx.forEach(f=>{f.tr=TR0[v]});edLoad()};
$("ename").oninput=()=>{ed.name=$("ename").value;edPrev()};
$("eaddfx").onclick=()=>{if(ed.fx.length>=2)return;const f={tr:TR0[ed.type],cd:"",cn:0,k:"",n:1,t:"",v:""};ed.fx.push(f);f.k=kindList(f)[0];edRender()};
function kindList(f){const used=ed.fx.slice(0,ed.fx.indexOf(f)).filter(o=>o.tr===f.tr).map(o=>o.k); // 上の効果を優先して、下の効果のほうを変える
  return Object.keys(CG.KINDS).filter(k=>!used.includes(k)&&(k==="negate"?f.tr==="xw"||f.tr==="xd":k==="reflect"?f.tr==="xh":k==="dmg"?ed.type!=="fuse":k==="copy"?ed.type==="waza":k==="sac"?ed.type!=="fuse":true))}
// 名前を指定するところで選べるカード（自分のカードと、はじめからあるカード）
function nameList(){const me=(ed.name||"").trim();return [...new Set(allCards().map(c=>c.name))].filter(n=>n&&n!==me)}
function fixFx(f){
  if(!trList().includes(f.tr))f.tr=TR0[ed.type];
  if(!kindList(f).includes(f.k))f.k=kindList(f)[0];
  const K=CG.KINDS[f.k];
  if(K.tg){const ok=f.tr==="cast"||f.tr==="set";if(f.t!=="pick"&&f.t!=="rand")f.t=ok?"pick":"rand";if(!ok)f.t="rand"}else f.t="";
  if(f.k==="call"){if(!f.ref||!nameList().includes(f.ref))f.ref=nameList()[0]||""}else delete f.ref;
  if(!K.v)f.v="";
  if(K.n){if(!f.v)f.n=Math.max(K.n[0],Math.min(K.n[1],f.n||K.n[0]))}else f.n=0;
}
const opt=(v,l,cur)=>`<option value="${v}"${v===cur?" selected":""}>${esc(l)}</option>`;
function edRender(){
  const box=$("efx");box.innerHTML="";
  ed.fx.forEach((f,i)=>{
    fixFx(f);const K=CG.KINDS[f.k];
    const r=document.createElement("div");r.className="fxrow";
    const trSel=ed.type!=="waza"?`<select data-f="tr">${trList().map(v=>opt(v,CG.TRIG[v],f.tr)).join("")}</select>`:`<span class="sub">使ったとき</span>`;
    const cdCur=f.cd?f.cd+":"+f.cn:"";
    const cdSel=`<select data-f="cd"><option value="">条件なし</option>${Object.entries(CG.COND).map(([k,o])=>o.ns.map(n=>opt(k+":"+n,o.label(n)+"なら",cdCur)).join("")).join("")}</select>`;
    const kSel=`<select data-f="k">${kindList(f).map(v=>opt(v,CG.KINDS[v].label,f.k)).join("")}</select>`;
    const tSel=K.tg&&(f.tr==="cast"||f.tr==="set")?`<select data-f="t">${opt("pick","選んだ装置",f.t)}${opt("rand","ランダムな装置",f.t)}</select>`:f.k==="call"?`<select data-f="ref">${nameList().map(n=>opt(n,"「"+n+"」",f.ref)).join("")}</select>`:"";
    const vSel=K.v?`<select data-f="v"><option value="">数を決める</option>${Object.entries(CG.VARS).map(([k,o])=>opt(k,"X＝"+o.label,f.v)).join("")}</select>`:"";
    const nStep=K.n&&!f.v?`<div class="step"><button data-n="-1">−</button><span>${f.n}</span><button data-n="1">＋</button></div>`:"";
    r.innerHTML=`<div class="row">${trSel}<button data-del style="margin-left:auto;padding:6px 10px">消す</button></div><div class="row">${cdSel}</div><div class="row">${kSel}${tSel}</div><div class="row">${vSel}${nStep}</div><div class="sub">${esc(CG.fxLine(f))}</div>`;
    r.querySelectorAll("select").forEach(s=>s.onchange=()=>{
      if(s.dataset.f==="cd"){if(s.value){const [k,n]=s.value.split(":");f.cd=k;f.cn=+n}else{f.cd="";f.cn=0}}
      else f[s.dataset.f]=s.value;
      edRender()});
    r.querySelectorAll("[data-n]").forEach(b=>b.onclick=()=>{f.n+= +b.dataset.n;edRender()});
    r.querySelector("[data-del]").onclick=()=>{ed.fx.splice(i,1);edRender()};
    box.appendChild(r);
  });
  $("eaddfx").classList.toggle("hide",ed.fx.length>=2);
  kwRender();
  edPrev();
}
// 特性（1枚に1つ）
const KWHELP={seal:"ドキンダム型。強い効果を、封印が外れるまで眠らせる",grow:"働くたびに数が増えていく",innate:"最初の手札に必ず来る",ether:"すぐ使わないと消える代わりに安い",exhaust:"1回きりの代わりに安い",
  counter:"相手のターンに殴られたら手札から飛び出す",free:"条件を満たすとタダ",delay:"遅れて効く代わりに安い",part:"3つ揃えば勝ち",evo:"自分の装置の上に重ねて、効果を足す",combine:"指定したカードと一緒に出る"};
function fixKw(){
  if(ed.kw&&!(CG.KW[ed.kw]&&CG.KW[ed.kw].types.includes(ed.type)))ed.kw="";
  const k=ed.kw;
  if(k==="seal"){if(![1,2,3,4].includes(ed.kn))ed.kn=2;if(!CG.SEAL_TR[ed.kt])ed.kt="waza";ed.kl=ed.kl?1:0}
  else if(k==="delay"){if(![1,2,3].includes(ed.kn))ed.kn=1}
  else if(k==="free"){if(!CG.COND[ed.kc]||!CG.COND[ed.kc].ns.includes(ed.kn)){ed.kc="combo";ed.kn=3}}
  else if(k==="combine"){if(!ed.kr||!nameList().includes(ed.kr))ed.kr=nameList()[0]||""}
}
function kwRender(){
  fixKw();const B=$("ekw"),k=ed.kw;
  const kSel=`<select data-k="kw"><option value="">特性なし</option>${Object.entries(CG.KW).filter(([,o])=>o.types.includes(ed.type)).map(([v,o])=>opt(v,o.label+"："+KWHELP[v],k)).join("")}</select>`;
  let more="";
  if(k==="seal")more=`<div class="row"><span class="sub">封印の数</span><div class="step"><button data-kn="-1">−</button><span>${ed.kn}</span><button data-kn="1">＋</button></div></div>`+
    `<div class="row"><select data-k="kt">${Object.entries(CG.SEAL_TR).map(([v,l])=>opt(v,l+"に1つ外れる",ed.kt)).join("")}</select></div>`+
    `<label class="row" style="gap:6px"><input type="checkbox" data-k="kl"${ed.kl?" checked":""}> 場を離れたら自分の負け（その分安くなる）</label>`;
  if(k==="delay")more=`<div class="row"><span class="sub">何ターン後</span><div class="step"><button data-kn="-1">−</button><span>${ed.kn}</span><button data-kn="1">＋</button></div></div>`;
  if(k==="free")more=`<div class="row"><select data-k="kc">${Object.entries(CG.COND).map(([c,o])=>o.ns.map(n=>opt(c+":"+n,o.label(n)+"ならコスト0",ed.kc+":"+ed.kn)).join("")).join("")}</select></div>`;
  if(k==="combine")more=`<div class="row"><select data-k="kr">${nameList().map(n=>opt(n,"「"+n+"」と合体",ed.kr)).join("")}</select></div>`;
  B.innerHTML=`<div><b>特性</b> <span class="sub">1枚に1つまで。つけなくてもいい</span></div><div class="row">${kSel}</div>${more}${k?`<div class="sub">${esc(CG.kwText(edCard()))}</div>`:""}`;
  B.querySelectorAll("select").forEach(s=>s.onchange=()=>{const v=s.value;
    if(s.dataset.k==="kc"){const [c,n]=v.split(":");ed.kc=c;ed.kn=+n}else ed[s.dataset.k]=v;
    if(s.dataset.k==="kw"){ed.kn=undefined}
    edRender()});
  B.querySelectorAll("[data-kn]").forEach(b=>b.onclick=()=>{const mx=k==="seal"?4:3;ed.kn=Math.max(1,Math.min(mx,ed.kn+ +b.dataset.kn));edRender()});
  const cb=B.querySelector('[data-k="kl"]');if(cb)cb.onchange=()=>{ed.kl=cb.checked?1:0;edRender()};
}
function edCard(){return Object.assign({id:ed.id,name:ed.name.trim()||"（名前）",img:ed.img||"",type:ed.type,fx:ed.fx.map(f=>Object.assign({},f))},ed.kw?{kw:ed.kw,kn:ed.kn,kt:ed.kt,kl:ed.kl,kc:ed.kc,kr:ed.kr}:{})}
function edPrev(){
  const c=edCard();$("eprev").innerHTML="";$("eprev").appendChild(cardEl(c,"big"));
  const k=c.fx.length?CG.cost(c):0;
  $("ecost").innerHTML=`コスト <span class="pill">${k}</span>`;
  const same=c.fx.length&&allCards().find(x=>x.id!==ed.id&&CG.abilityKey(x)===CG.abilityKey(c));
  $("eerr").textContent=CG.validate(Object.assign({},c,{name:ed.name}))||(same?`「${same.name}」と同じ能力。保存はできるが、デッキには片方しか入らない`:"");
}
$("esave").onclick=()=>{
  const raw=Object.assign(edCard(),{name:ed.name});const err=CG.validate(raw);if(err){toast(err);return}
  const c=CG.clean(raw);
  const was=!!ed.id;
  if(ed.id){c.id=ed.id;const i=myCards.findIndex(x=>x.id===ed.id);if(i>=0)myCards[i]=c;else myCards.push(c)}
  else{c.id="u"+Date.now().toString(36)+Math.floor(Math.random()*1e4);myCards.push(c)}
  saveCards();renderMy();toast(was?"「"+c.name+"」を上書きした":"「"+c.name+"」を保存した");
  if(edSwap){edDone();toast("「"+c.name+"」を控えに入れた。デッキのカードと入れ替えてね");return}
  edNew(); // 保存したら次の新しいカードへ。続けて保存しても上書きにならない
};
$("enew").onclick=edNew;
$("eimgbtn").onclick=()=>$("eimg").click();
$("eimg").onchange=async()=>{const f=$("eimg").files[0];$("eimg").value="";if(!f)return;
  try{const u=await shrink(f);const k=imgKey(u);IMG[k]=u;ed.img=k;$("eimgdel").classList.remove("hide");edPrev()}catch(e){toast(String(e))}};
$("eimgdel").onclick=()=>{ed.img="";$("eimgdel").classList.add("hide");edPrev()};
$("edback").onclick=()=>{if(edSwap){edDone();return}show("home");homeStat()};
function renderMy(){
  const L=$("mylist");L.innerHTML="";
  if(!myCards.length){L.innerHTML='<div class="sub">まだありません</div>';return}
  myCards.forEach(c=>{
    const w=document.createElement("div");w.className="col";w.style.gap="4px";
    const e=cardEl(c);e.style.cursor="pointer";e.onclick=()=>{ed=JSON.parse(JSON.stringify(c));edLoad();window.scrollTo(0,0)};
    const del=document.createElement("button");del.textContent="消す";del.style.padding="4px";
    del.onclick=()=>{if(!confirmDel(c))return;myCards=myCards.filter(x=>x.id!==c.id);saveCards();saveDeck();renderMy();if(ed.id===c.id)edNew()};
    w.append(e,del);L.appendChild(w);
  });
}
let delArm=null;function confirmDel(c){if(delArm===c.id){delArm=null;return true}delArm=c.id;toast("もう一度押すと消えます");setTimeout(()=>{if(delArm===c.id)delArm=null},2500);return false}

// ---- デッキと勝利条件 ----
function renderWin(){
  const k=deckWin?deckWin.k:"";
  $("wk").innerHTML=`<option value="">なし（ライフを0にするだけ）</option>`+Object.keys(CG.WINS).map(x=>opt(x,CG.WINS[x].label("○"),k)).join("");
  const W=k&&CG.WINS[k];
  $("wn").classList.toggle("hide",!W||W.only!=null);
  if(W&&W.only==null)$("wn").innerHTML=W.ns.map((n,i)=>`<option value="${n}"${deckWin.n===n?" selected":""}>${n}（${["やさしい","ふつう","むずかしい"][i]}）</option>`).join("");
  $("winfo").textContent=`初期ライフ ${CG.startLife(deckWin)}　やさしい条件ほど初期ライフが少ない（16／18／20、条件なしは20）`;
}
$("wk").onchange=()=>{const k=$("wk").value;deckWin=k?{k,n:CG.WINS[k].only!=null?3:CG.WINS[k].ns[1]}:null;saveDeck();renderWin()};
$("wn").onchange=()=>{deckWin={k:deckWin.k,n:+$("wn").value};saveDeck();renderWin()};
function renderDeck(){
  renderWin();
  $("dkn").textContent=deckIds.length;
  const L=$("dklist");L.innerHTML="";
  allCards().slice().sort((a,b)=>deckIds.includes(b.id)-deckIds.includes(a.id)||(b.id[0]==="u")-(a.id[0]==="u")||CG.cost(a)-CG.cost(b)).forEach(c=>{
    const on=deckIds.includes(c.id);
    const twin=!on&&deckCards().find(x=>CG.abilityKey(x)===CG.abilityKey(c));
    const fz=!on&&!twin&&c.type==="fuse"&&deckCards().filter(x=>x.type==="fuse").length>=CG.FUSE_DECK?deckCards().find(x=>x.type==="fuse"):null;
    const r=document.createElement("div");r.className="dk";if(on)r.style.borderColor="var(--ice)";
    const u=imgUrl(c);
    r.innerHTML=`<span class="pill">${CG.cost(c)}</span>${u?`<span class="th" style="background-image:url(${u})"></span>`:""}<div class="info"><b>${esc(c.name)}</b> <span class="sub">${TYPE[c.type]}</span>${c.id[0]==="u"?' <span class="sub">自作</span>':''}<div class="sub">${CG.cardText(c).map(esc).join(" / ")}</div></div>${twin?`<div class="sub" style="color:#ffb3b3">「${esc(twin.name)}」と同じ能力</div>`:""}${fz?`<div class="sub" style="color:#ffb3b3">伏せはデッキに1枚まで（「${esc(fz.name)}」が入っている）</div>`:""}<button class="${on?"pri":""}"${twin||fz?" disabled":""}>${on?"外す":"入れる"}</button>`;
    r.querySelector("button").onclick=()=>{
      if(on)deckIds=deckIds.filter(x=>x!==c.id);else{if(deckIds.length>=CG.DECK){toast("デッキは8枚まで");return}if(twin){toast("同じ能力のカードは1枚まで");return}if(fz){toast("伏せカードはデッキに1枚まで");return}deckIds.push(c.id)}
      saveDeck();renderDeck();
    };
    L.appendChild(r);
  });
}
CG.PRESETS.forEach(P=>{const b=document.createElement("button");b.textContent="見本「"+P.name+"」";
  b.onclick=()=>{(P.cards||[]).forEach(c=>{const o=CG.clean(c);const i=myCards.findIndex(x=>x.id===o.id);if(i>=0)myCards[i]=o;else myCards.push(o)});saveCards();deckIds=P.ids.slice();deckWin=P.win?{k:P.win.k,n:P.win.n}:null;saveDeck();renderDeck();toast(P.name+"を入れた")};
  $("dkbtns").appendChild(b)});
$("dkclr").onclick=()=>{deckIds=[];saveDeck();renderDeck()};
$("dkback").onclick=()=>{show("home");homeStat()};

// ---- 対戦の画面 ----
let S=null,me=0,mode=null,sel=null,overShown=false;
let dragging=null; // 引っ張っている最中の後片付け
function dragTap(el,o){
  el.style.touchAction="none";let st=null;
  el.addEventListener("pointerdown",e=>{st={x:e.clientX,y:e.clientY,drag:false};try{el.setPointerCapture(e.pointerId)}catch(_){}});
  el.addEventListener("pointermove",e=>{
    if(!st)return;
    if(!st.drag&&Math.hypot(e.clientX-st.x,e.clientY-st.y)>10){if(!o.can()){return}st.drag=true;o.start(e)}
    if(st.drag)o.move(e)});
  el.addEventListener("pointerup",e=>{if(!st)return;const d=st.drag;st=null;if(d){const f=dragging;dragging=null;f&&f();o.end(e)}else o.tap(e)});
  el.addEventListener("pointercancel",()=>{st=null;const f=dragging;dragging=null;f&&f()});
  el.addEventListener("click",e=>e.stopPropagation());
}
function rawTurn(){return S&&S.cur===me&&S.win==null&&mode!=="watch"} // 動きの途中でも、ルール上は自分の番か
function myTurn(){return rawTurn()&&!busy}
let after=null; // 動きの途中で出したカードは、動きが終わってから使う
let prev={life:[null,null],cur:null,hand:0,devs:{}};
function resetPrev(){prev={life:[null,null],cur:null,hand:0,devs:{}};q=[];busy=false;VIEW=null;after=null;$("stage").innerHTML=""}
function banner(t){const e=$("banner");e.textContent=t;e.classList.remove("on");void e.offsetWidth;e.classList.add("on")}
let VIEW=null,q=[],busy=false; // VIEW＝動きを見せている途中の盤面
function render(){
  if(!S)return;
  const keepHand=!!dragging&&!!VIEW; // 動きを見せている間に引っ張り始めたカードは、そのまま持たせておく
  if(dragging&&!keepHand){const f=dragging;dragging=null;f()}
  const Z=VIEW||S,P=Z.p[me],O=Z.p[1-me],my=myTurn();
  const handT=sel&&!VIEW?CG.targets(S,me,P.hand[sel.h]):[];
  const head=(p,i,mine)=>{
    const d=prev.life[i]!=null?p.life-prev.life[i]:0;
    let pips="";for(let k=0;k<Math.max(CG.ENERGY,p.energy);k++)pips+=`<span class="pip${k<p.energy?" on":" max"}"></span>`;
    let backs="";if(!mine){const m=p.hand.length;for(let k=0;k<m;k++)backs+=`<i style="--r:${(k-(m-1)/2)*5}deg"></i>`}
    const pr=CG.progress(p);
    return `<div class="ldr"><div class="lp${d<0?" hit":""}"><b>${p.life}</b><i>LP</i>${d?`<span class="float${d>0?" up":""}">${d>0?"+":""}${d}</span>`:""}</div><div class="pn">${esc(p.name)}</div></div>`+
      `<div class="midc"><div class="ppr"><span class="l">力</span><span><b>${p.energy}</b></span><span class="pips">${pips}</span></div>`+
      `<div class="st2"><span class="sh">盾<b>${p.shield}</b></span><span class="mk">印<b>${p.marks}</b></span><span>技<b>${p.wazaTotal}</b></span><span class="nowc${p.played>=CG.MAXPLAY?" full":""}" data-who="${i}">今<b>${p.played}</b>/${CG.MAXPLAY}</span><span>山<b>${p.deck.length}</b></span><span>捨<b>${p.disc.length}</b></span>${p.echo?'<span style="color:#bfe0ff">反響中</span>':""}${p.wait&&p.wait.length?`<span style="color:#ffd27a">時限${p.wait.map(w=>w.left).join("・")}</span>`:""}${p.sap?`<span style="color:#ff8a8a">次の力-${p.sap}</span>`:""}</div>`+
      `<div class="wc${pr&&pr[0]>=pr[1]?" near":""}">勝利条件：${esc(CG.winText(p.wc))}${pr?`　<b>${pr[0]}</b>/${pr[1]}`:""}</div></div>`+(mine?"":`<div class="backs">${backs}</div>`);
  };
  $("ohead").innerHTML=head(O,1-me,false);$("mhead").innerHTML=head(P,me,true);
  document.querySelectorAll("#battle .nowc").forEach(e=>e.addEventListener("click",ev=>{ev.stopPropagation();showUsed(+e.dataset.who)}));
  const be=$("bend");be.disabled=!my;be.className=my?"pri":"";be.innerHTML=my?"<span>ターン<br>終了</span>":Z.cur===me?"<span>…</span>":"<span>相手の<br>ターン</span>";
  const seen={};
  const dv=(d,mine)=>{
    const e=document.createElement("div");seen[d.uid]=1;
    const isT=!mine&&handT.includes(d.uid);
    e.className="unit"+(isT?" tgt":"");e.dataset.uid=d.uid;
    const u=imgUrl(d.card);if(u){e.classList.add("pic");e.style.backgroundImage=`linear-gradient(#07090d55,#07090de6 70%),url(${u})`}
    e.style.setProperty("--h",HUE.dev);e.style.setProperty("--s","38%");
    if(prev.devs[d.uid])e.style.animation="none";
    const tags=(d.seal?`<b>封印${d.seal}</b>`:"")+(d.off?`<b class="f">停止中</b>`:"")+(d.under&&d.under.length?`<b>進化</b>`:"")+(d.card.kw==="part"?`<b>部品</b>`:"")+(d.card.kw==="grow"&&d.card.g?`<b>+${d.card.g}</b>`:"");
    if(d.seal||d.off)e.style.filter="grayscale(.7) brightness(.8)";
    e.innerHTML=`<div class="ft">${d.fx.map(f=>esc(CG.fxLine(f))).join("<br>")}</div>${tags?`<div class="kws" style="top:-9px">${tags}</div>`:""}<div class="nm">${esc(d.name)}</div>`;
    e.addEventListener("click",ev=>{ev.stopPropagation();tapDev(d,mine,isT)});
    return e;
  };
  const fill=(el,p,mine)=>{
    el.innerHTML="";p.devs.forEach(d=>el.appendChild(dv(d,mine)));
    for(let k=p.devs.length;k<CG.SLOTS;k++){const e=document.createElement("div");e.className="unit slot";el.appendChild(e)}
    for(let k=0;k<CG.FUSE;k++){const t=p.fuse[k],e=document.createElement("div");e.className="fz"+(t?" on":"")+(t&&mine?" mine":"");
      if(t){seen[t.uid]=1;e.dataset.uid=t.uid;if(prev.devs[t.uid])e.style.animation="none";e.innerHTML=mine?`<span>${esc(t.name)}</span>`:"<span>✦</span>";
        e.addEventListener("click",ev=>{ev.stopPropagation();if(mine){const key="f"+t.uid;if(shown===key)detail(null);else detail(t.card,key)}else toast("相手の伏せカード。中身は見えない")})}
      el.appendChild(e)}
  };
  fill($("oboard"),O,false);fill($("mboard"),P,true);
  const H=$("hand");const n=P.hand.length;
  if(!keepHand){H.innerHTML="";
  const W=Math.min(innerWidth,720)-44,ov=n>1?Math.min(4,(W-n*98)/(n-1)):0;H.classList.toggle("tight",n>4);
  P.hand.forEach((c,h)=>{
    const ok=rawTurn()&&CG.canPlay(S,me,c);
    const e=cardEl(c,(ok?"ok ":rawTurn()?"cant ":"")+(sel&&sel.h===h?"sel":""));
    if(h)e.style.marginLeft=ov+"px";e.style.zIndex=h+1;const o=h-(n-1)/2;e.style.setProperty("--r",o*(n>5?1.6:2.5)+"deg");e.style.setProperty("--y",o*o*(n>5?.7:1.4)+"px");
    if(h<prev.hand)e.style.animation="none";
    dragTap(e,{tap:()=>tapHand(c,h),can:()=>rawTurn(),
      start:()=>{detail(null);sel=null;const g=cardEl(c,"ghost");document.body.appendChild(g);e.style.opacity=".25";
        dragging=()=>{g.remove();e.style.opacity="";$("mboard").classList.remove("drop")};e._g=g},
      move:ev=>{const g=e._g;g.style.left=ev.clientX+"px";g.style.top=ev.clientY+"px";$("mboard").classList.toggle("drop",ok&&ev.clientY<H.getBoundingClientRect().top)},
      end:ev=>{if(ev.clientY<H.getBoundingClientRect().top)playHand(c);else render()}});
    H.appendChild(e);
  });}
  $("lastlog").textContent=S.log.slice(-2).join(" ／ ");
  prev={life:[Z.p[0].life,Z.p[1].life],cur:Z.cur,hand:n,devs:seen};
  if(!VIEW&&!busy&&S.win!=null&&!overShown){overShown=true;setTimeout(()=>{
    $("ovt").textContent=S.win<0?"引き分け":mode==="watch"?S.p[S.win].name+"の勝ち":S.win===me?"勝ち！":"負け…";
    if(match&&mode!=="watch"){match.res[match.g]=S.win<0?"d":S.win===me?"w":"l";saveMatch();const sc=score();
      $("ovm").textContent=sc[0]+" - "+sc[1];$("ovagain").textContent=matchDone()?"もう一勝負（最初から）":"次の試合へ";
      if(matchDone())$("ovt").textContent=sc[0]>=2?"勝負に勝った！":"勝負に負けた…"}
    else{$("ovm").textContent="";$("ovagain").textContent="もう一局"}
    $("ovopp").classList.toggle("hide",!(match&&match.opp)||mode==="watch");
    $("ovs").textContent=S.winBy==="parts"?"部品が3つ揃った":S.winBy==="seal"?"封印のカードが場を離れた":S.winBy==="cond"?`勝利条件「${CG.winText(S.p[S.win].wc)}」を達成`:S.winBy==="time"?"60ターンで決着がつかなかった":S.win<0?"":"ライフが0になった";
    $("over").classList.remove("hide")},700)}
}
// ---- 動き：ルールが残した出来事を1つずつ見せる ----
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const lpEl=i=>document.querySelector((i===me?"#mhead":"#ohead")+" .lp");
const uidEl=u=>document.querySelector(`#battle [data-uid="${u}"]`);
const mid=el=>{const r=el.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]};
async function fly(from,to,cls){
  if(!from||!to)return;const [x1,y1]=mid(from),[x2,y2]=mid(to);
  const d=document.createElement("div");d.className="dot "+(cls||"");d.style.left=x1+"px";d.style.top=y1+"px";document.body.appendChild(d);
  try{await d.animate([{transform:"translate(-50%,-50%) scale(.6)"},{transform:`translate(calc(-50% + ${x2-x1}px),calc(-50% + ${y2-y1}px)) scale(1.3)`}],{duration:230,easing:"ease-in"}).finished}catch(e){}
  d.remove();
}
function label(i,text){const h=lpEl(i);if(!h)return;const s=document.createElement("span");s.className="float up lab";s.textContent=text;h.appendChild(s)}
async function stage(card,hidden,who,ms){
  const st=$("stage");st.innerHTML="";
  const e=hidden?Object.assign(document.createElement("div"),{className:"card big back",innerHTML:"<span>✦</span>"}):cardEl(card,"big");
  e.classList.add(who===me?"fromMe":"fromOp");st.appendChild(e);await wait(ms);
}
async function stamp(text){const st=$("stage");const s=document.createElement("div");s.className="stamp";s.textContent=text;st.appendChild(s);const c=st.querySelector(".card:not(.flip)");if(c)c.classList.add("dead");await wait(700)}
async function step(e){
  const V=JSON.parse(e.st);
  if(e.t==="dmg"){const src=e.from&&e.from.uid!=null?uidEl(e.from.uid):$("stage").firstElementChild||(e.from?lpEl(e.from.who):null);await fly(src,lpEl(e.to),e.n?"":"blk")}
  if(e.t==="break"){const el=uidEl(e.uid);if(el){el.classList.add("shatter");await wait(380)}}
  if(e.t==="turn")$("stage").innerHTML="";
  VIEW=V;render();
  switch(e.t){
    case "play":await stage(e.card,e.fuse&&e.who!==me,e.who,e.who===me?430:900);if(e.fuse)$("stage").innerHTML="";break;
    case "trap":{const c=cardEl(e.card,"big");$("stage").appendChild(c);c.classList.add(e.broken?"dead":"flip");const s=document.createElement("div");s.className="stamp small";s.textContent=e.broken?"伏せカード破壊":e.card.kw==="counter"?"迎撃":"伏せカード発動";$("stage").appendChild(s)}await wait(950);break;
    case "stamp":await stamp(e.text);break;
    case "dev":{const el=uidEl(e.uid);if(el){el.classList.add("pulse")}await wait(240);break}
    case "dmg":if(!e.n)label(e.to,"防いだ");await wait(300);break;
    case "num":label(e.to,e.text);await wait(330);break;
    case "turn":if(mode!=="watch")banner(e.who===me?"あなたのターン":"相手のターン");await wait(520);break;
  }
}
async function run(){
  if(busy)return;busy=true;
  while(q.length){const e=q.shift();try{await step(e)}catch(err){console.error(err)}}
  $("stage").innerHTML="";VIEW=null;busy=false;render();
  if(after){const f=after;after=null;f()}
  if(mode==="cpu")cpuTurn();
}
function enqueue(evs){for(const e of evs)q.push(e);run()}
let shown=null; // 今大きく出しているカード
// このターンに使ったカードの一覧（相手の伏せは中身を隠す）
function showUsed(i){
  const Z=VIEW||S,p=Z.p[i],mine=i===me;
  const L=(p.used||[]).map((u,k)=>`${k+1}. ${u.t==="fuse"&&!mine?"伏せカード":esc(u.n)}<span class="sub">（${TYPE[u.t]}）</span>`);
  $("logfull").innerHTML=`<b>${mine?"自分":"相手"}が${Z.cur===i?"このターン":"前のターン"}に使ったカード ${p.played}/${CG.MAXPLAY}</b><br><span class="sub">1ターンに使えるのは${CG.MAXPLAY}枚まで</span><br><br>`+(L.length?L.join("<br>"):"まだ使っていない")+'<br><br><span class="sub">タップで閉じる</span>';
  $("logfull").classList.remove("hide");
}
function detail(x,key){const D=$("detail");D.innerHTML="";shown=null;if(!x)return;D.appendChild(cardEl(x,"big"));shown=key||null}
function tapHand(c,h){
  const key="h"+JSON.stringify(c);
  if(shown===key)detail(null);else detail(c,key);
  if(sel){sel=null;render()}
}
function playHand(c){
  if(!rawTurn())return;
  if(busy){after=()=>playHand(c);return}
  const p=S.p[me],k=JSON.stringify(c),h=p.hand.findIndex(x=>JSON.stringify(x)===k);
  if(h<0){render();return}
  if(!CG.canPlay(S,me,c)){toast(CG.cost(c)>p.energy?"エネルギーが足りない":c.type==="dev"&&p.devs.length>=CG.SLOTS?"装置は3つまで":c.type==="fuse"&&p.fuse.length>=CG.FUSE?"伏せカードは1枚まで":p.played>=CG.MAXPLAY?`1ターンに使えるのは${CG.MAXPLAY}枚まで`:"今は使えない");sel=null;render();return}
  const T=CG.targets(S,me,c);
  if(T.length){sel={h};detail(c,"h"+k);toast("壊す装置を選んで");render();return}
  sel=null;detail(null);act({a:"play",h,tg:null});
}
function tapDev(d,mine,isT){
  if(isT&&sel&&myTurn()){const h=sel.h;sel=null;detail(null);act({a:"play",h,tg:d.uid});return}
  const key="d"+d.uid;
  if(shown===key)detail(null);else detail(d.card,key);
  if(sel){sel=null;render()}
}
$("bend").onclick=e=>{e.stopPropagation();sel=null;detail(null);act({a:"end"})};
$("battle").onclick=()=>{detail(null);if(sel){sel=null;render()}};
$("blog").onclick=e=>{e.stopPropagation();$("logfull").innerHTML=S.log.map(esc).join("<br>")+'<br><br><span class="sub">タップで閉じる</span>';$("logfull").classList.remove("hide")};
$("logfull").onclick=()=>$("logfull").classList.add("hide");
$("ovhome").onclick=()=>{leave();show("home");homeStat()};
$("ovagain").onclick=()=>{$("over").classList.add("hide");
  if(match&&!matchDone()&&(mode==="cpu"||mode==="online")){openSwap();return}
  if(mode==="cpu")startCpu();else if(mode==="online")rematch();else{leave();show("home")}};
const rowHtml=c=>{const u=imgUrl(c);return `<span class="pill">${CG.cost(c)}</span>${u?`<span class="th" style="background-image:url(${u})"></span>`:""}<div class="info"><b>${esc(c.name)}</b> <span class="sub">${TYPE[c.type]}</span><div class="sub">${CG.cardText(c).map(esc).join(" / ")}</div></div>`};
function oppList(el){el.innerHTML="";match.opp.cards.forEach(c=>{const r=document.createElement("div");r.className="dk";r.innerHTML=rowHtml(c);el.appendChild(r)})}
$("ovopp").onclick=()=>{const L=$("logfull");L.innerHTML=`<h2>${esc(match.opp.name)}のデッキ</h2><div class="sub">勝利条件：${esc(CG.winText(match.opp.win))}</div><div class="col" id="ovlist" style="margin-top:10px"></div><br><span class="sub">タップで閉じる</span>`;oppList($("ovlist"));L.classList.remove("hide")};
// ---- 試合の間：相手のデッキを見て、2枚まで入れ替える ----
let swFrom=null,swStart=[];
const MAXSWAP=2;
function openSwap(){swStart=match.ids.slice();swFrom=null;show("swap");renderSwap()}
function renderSwap(){
  const sc=score();$("swsc").textContent=sc[0]+" - "+sc[1];
  $("swow").textContent=match.opp?"勝利条件："+CG.winText(match.opp.win):"";
  if(match.opp)oppList($("swopp"));else $("swopp").innerHTML="";
  const used=match.ids.filter(id=>!swStart.includes(id)).length;
  $("swn").textContent=`入れ替え ${used}/${MAXSWAP}枚`;
  const M=$("swmine");M.innerHTML="";
  match.ids.map(cardById).forEach(c=>{const r=document.createElement("div");r.className="dk";const on=swFrom===c.id;if(on)r.style.borderColor="var(--gold)";else if(!swStart.includes(c.id))r.style.borderColor="var(--ice)";
    r.innerHTML=rowHtml(c)+`<button class="${on?"pri":""}">${on?"やめる":"替える"}</button>`;
    r.querySelector("button").onclick=()=>{swFrom=on?null:c.id;renderSwap()};M.appendChild(r)});
  const B=$("swbench");B.innerHTML="";
  const bench=allCards().filter(c=>!match.ids.includes(c.id)).sort((a,b)=>swStart.includes(b.id)-swStart.includes(a.id)||(b.id[0]==="u")-(a.id[0]==="u")||CG.cost(a)-CG.cost(b));
  bench.forEach(c=>{const r=document.createElement("div");r.className="dk";r.innerHTML=rowHtml(c)+`<button${swFrom?"":" disabled"}>入れる</button>`;
    r.querySelector("button").onclick=()=>{
      const ids=match.ids.map(id=>id===swFrom?c.id:id),cs=ids.map(cardById);
      if(ids.filter(id=>!swStart.includes(id)).length>MAXSWAP){toast("入れ替えは2枚まで");return}
      if(new Set(cs.map(x=>CG.abilityKey(x))).size!==CG.DECK){toast("同じ能力のカードは1枚まで");return}
      if(cs.filter(x=>x.type==="fuse").length>CG.FUSE_DECK){toast("伏せカードはデッキに1枚まで");return}
      match.ids=ids;swFrom=null;saveMatch();renderSwap()};
    B.appendChild(r)});
}
$("swgo").onclick=()=>{match.g++;saveMatch();if(mode==="cpu")startCpu(true);else enterRoom(match.base+match.g)};
$("swnew").onclick=()=>{edMode(true);show("editor");edNew()};
$("swquit").onclick=()=>{leave();show("home");homeStat()};

function act(a){
  if(!myTurn())return;
  const seq=S.n;if(!CG.apply(S,a,me)){render();return}
  if(mode==="online")send({t:"act",seq,act:a});
  enqueue(S.ev);
}
const HINT="カードは上に引っ張って使う。タップで内容を見る";

// ---- CPU練習 ----
let cpuTimer=null;
function startCpu(keep){
  leave();mode="cpu";me=0;overShown=false;sel=null;resetPrev();
  if(!(keep&&match&&match.base==="cpu")){newMatch("cpu");match.cpu=Math.floor(Math.random()*CG.PRESETS.length)}
  const P=CG.PRESETS[match.cpu],oc=P.ids.map(id=>CG.clean(CG.STARTER.concat(P.cards||[]).find(c=>c.id===id)));
  match.opp={name:"CPU（"+P.name+"）",cards:oc,win:P.win};
  S=CG.newGame(Math.floor(Math.random()*4e9),[$("nm").value.trim(),"CPU"],[playCards(),oc],[deckWin,P.win]);
  show("battle");detail(null);toast(HINT);render();enqueue(S.ev);
}
function cpuTurn(){
  clearTimeout(cpuTimer);
  if(mode!=="cpu"||S.win!=null||S.cur!==1||busy)return;
  cpuTimer=setTimeout(()=>{if(mode!=="cpu"||S.cur!==1||busy)return;const a=CG.cpuMove(S,1);if(!CG.apply(S,a,1))CG.apply(S,{a:"end"},1);enqueue(S.ev)},350);
}

// ---- オンライン（部屋番号で2人をつなぐ。お互いに同じ手を再生する） ----
let myId=store.get("cg-id");if(!myId){myId=Math.random().toString(36).slice(2,10);store.set("cg-id",myId)}
let room=null,ws=null,retry=0,joins=[],pend=[],left=true;
function pack(){const cards=playCards().map(c=>{const o=CG.clean(c);o.id="";if(!(o.img&&IMG[o.img]))o.img="";return o});return {cards,win:deckWin}}
const CHUNK=3000; // 中継は1件4KBまで。画像は3000文字ずつに分けて送る
async function sendImgs(){
  const keys=[...new Set(playCards().map(c=>c.img).filter(k=>k&&IMG[k]))];
  for(const k of keys){const u=IMG[k],n=Math.ceil(u.length/CHUNK);
    for(let i=0;i<n;i++)await send({t:"img",k,i,n,d:u.slice(i*CHUNK,(i+1)*CHUNK)})}
}
let parts={}; // 届いた画像のかけら
function onImg(m){
  const k=String(m.k||"");if(!/^[0-9a-z]{1,12}$/.test(k)||IMG[k])return;
  if(!(Number.isInteger(m.n)&&m.n>=1&&m.n<=40&&Number.isInteger(m.i)&&m.i>=0&&m.i<m.n&&typeof m.d==="string"))return;
  const p=parts[k]=parts[k]||{n:m.n,a:[]};p.a[m.i]=m.d;
  for(let i=0;i<p.n;i++)if(p.a[i]==null)return;
  const u=p.a.join("");delete parts[k];
  if(IMGOK(u)&&imgKey(u)===k){IMG[k]=u;if(!busy)render()} // 相手の画像はこの対戦の間だけ使う（保存はしない）
}
function unpack(d){
  try{
    if(!d||!Array.isArray(d.cards)||d.cards.length!==CG.DECK||!CG.validWin(d.win))return null;
    if(d.cards.some(c=>CG.validate(c)))return null;
    if(new Set(d.cards.map(c=>CG.abilityKey(c))).size!==CG.DECK)return null;
    if(d.cards.filter(c=>c.type==="fuse").length>CG.FUSE_DECK)return null;
    const cards=d.cards.map(c=>CG.clean(c)); // 画像の中身は別に届く（onImg）
    return {cards,win:d.win?{k:d.win.k,n:d.win.n}:null};
  }catch(e){return null}
}
function enterRoom(code){
  leave();left=false;room=code;mode="online";joins=[];pend=[];parts={};S=null;overShown=false;sel=null;resetPrev();
  const base=code.slice(0,4),g=code.length>4?+code.slice(4):1; // 2試合目からは「部屋番号＋試合の番号」の部屋に移る
  if(g===1)newMatch(base);
  else if(!(match&&match.base===base)){let m=null;try{m=JSON.parse(store.get("cg-match"))}catch(e){}
    if(m&&m.base===base&&Array.isArray(m.ids)&&m.res){match={base,g,res:m.res,ids:m.ids}}else newMatch(base)}
  match.g=g;match.opp=null;saveMatch();
  history.replaceState(null,"","?room="+code);
  $("wcode").textContent=base+(g>1?"（"+g+"試合目）":"");$("wstat").textContent="接続中…";show("wait");connect();
}
function connect(){
  if(left)return;
  const w=new WebSocket(RELAY.replace("https","wss")+"cardg3-"+room+"/ws?since=3h");ws=w;const first=!joins.some(j=>j.id===myId);
  w.onopen=()=>{retry=0;$("wstat").textContent=match&&match.g>1?"相手の入れ替えが終わるのを待っています…":"相手を待っています…";if(first)setTimeout(async()=>{if(ws===w&&!joins.some(j=>j.id===myId)&&joins.length<2){const m={t:"join",name:$("nm").value.trim(),deck:pack()};
    if(new TextEncoder().encode(JSON.stringify(m)).length>3900){toast("デッキの情報が大きすぎて送れない");return}
    await send(m);sendImgs()}},900)};
  w.onmessage=e=>{let ev;try{ev=JSON.parse(e.data)}catch(_){return}if(ev.event!=="message")return;let m;try{m=JSON.parse(ev.message)}catch(_){return}onMsg(m)};
  w.onclose=()=>{if(ws===w&&!left)setTimeout(connect,Math.min(15000,1000*2**retry++))};
}
function leave(){left=true;clearTimeout(cpuTimer);if(ws){const w=ws;ws=null;try{w.close()}catch(e){}}if(mode==="online"||mode==="watch")history.replaceState(null,"",location.pathname);mode=null}
async function send(m){m.id=myId;try{const r=await fetch(RELAY+"cardg3-"+room,{method:"POST",body:JSON.stringify(m)});if(!r.ok)toast("送れませんでした（"+r.status+"）")}catch(e){toast("送れませんでした。電波を確認してね")}}
function onMsg(m){
  if(!m||!m.id)return;
  if(m.t==="join"){
    if(joins.length>=2||joins.some(j=>j.id===m.id))return;
    const deck=unpack(m.deck);if(!deck)return;
    joins.push({id:m.id,name:String(m.name||"名無し").slice(0,10),deck});
    if(joins.length===2)begin();
  }else if(m.t==="img"){onImg(m)
  }else if(m.t==="act"){if(!pend.some(x=>x.id===m.id&&x.seq===m.seq))pend.push(m);flush()}
  else if(m.t==="next"&&S&&S.win!=null&&m.id!==myId&&joins.some(j=>j.id===m.id)&&/^\d{4}$/.test(m.room)){enterRoom(m.room)}
}
function begin(){
  const seed=CG.hash(room+joins[0].id+joins[1].id);
  S=CG.newGame(seed,joins.map(j=>j.name),joins.map(j=>j.deck.cards),joins.map(j=>j.deck.win));
  const i=joins.findIndex(j=>j.id===myId);me=i<0?0:i;if(i<0)mode="watch";
  else if(match){const o=joins[1-me];match.opp={name:o.name,cards:o.deck.cards,win:o.deck.win}}
  show("battle");detail(null);toast(mode==="watch"?"観戦中":HINT);render();const first=S.ev;flush(first);
}
function flush(first){
  if(!S)return;let moved=true,evs=first?first.slice():[],cnt=0;
  while(moved){moved=false;
    for(let k=0;k<pend.length;k++){const m=pend[k];
      if(m.seq<S.n){pend.splice(k--,1);continue}
      if(m.seq===S.n){pend.splice(k--,1);const who=joins.findIndex(j=>j.id===m.id);if(who>=0&&CG.apply(S,m.act,who)&&who!==me){evs=evs.concat(S.ev);cnt++}else if(who===me)cnt+=9;moved=true;break}
    }
  }
  if(cnt>3){q=[];if(!busy)render()}else if(evs.length)enqueue(evs);else if(!busy)render(); // 読み込み直しなどでまとめて届いたときは動きを省く
}
function rematch(){const c=String(1000+Math.floor(Math.random()*9000));send({t:"next",room:c}).then(()=>enterRoom(c))}
$("wcopy").onclick=()=>{const u=location.origin+location.pathname+"?room="+room;(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(()=>toast("コピーした"),()=>toast(u))};
$("wback").onclick=()=>{leave();show("home");homeStat()};

// ---- 引っ越し：claude.aiのページで作ったカードとデッキを、公開版に持っていく ----
const PUBLIC_URL="https://9zwb7cg864-pixel.github.io/tsuyoi/card/";
const ON_PUBLIC=location.hostname.endsWith("github.io");
function exportCode(){
  const keys=new Set(myCards.map(c=>c.img).filter(k=>k&&IMG[k]));const imgs={};for(const k of keys)imgs[k]=IMG[k];
  return encodeURIComponent(JSON.stringify({v:1,cards:myCards,deck:{ids:deckIds,win:deckWin},imgs}));
}
function importCode(code){
  let d;try{d=JSON.parse(decodeURIComponent(String(code).trim().replace(/^.*#import=/,"")))}catch(e){toast("コードが読めませんでした");return false}
  if(!d||d.v!==1||!Array.isArray(d.cards)){toast("コードが読めませんでした");return false}
  const imgs=d.imgs&&typeof d.imgs==="object"?d.imgs:{};
  for(const k in imgs)if(IMGOK(imgs[k])&&imgKey(imgs[k])===k)IMG[k]=imgs[k];
  let n=0;
  for(const raw of d.cards.slice(0,300)){
    if(!raw||!/^u[0-9a-z]{1,20}$/.test(String(raw.id||""))||CG.validate(raw))continue;
    const c=CG.clean(raw);c.id=raw.id;const i=myCards.findIndex(x=>x.id===c.id);if(i>=0)myCards[i]=c;else myCards.push(c);n++;
  }
  saveCards();
  if(d.deck&&Array.isArray(d.deck.ids)){deckIds=d.deck.ids.map(String);deckWin=CG.validWin(d.deck.win)?(d.deck.win?{k:d.deck.win.k,n:d.deck.win.n}:null):null;saveDeck()}
  homeStat();toast(`カード${n}枚とデッキを読み込んだ`);return true;
}
$("bexport").addEventListener("click",()=>{$("bexport").href=PUBLIC_URL+"#import="+exportCode()}); // 押した瞬間の中身で開く
$("bcopy").onclick=()=>{const c=exportCode();(navigator.clipboard?navigator.clipboard.writeText(c):Promise.reject()).then(()=>toast("コピーした。公開版で「コードを貼って読み込む」に貼り付けてね"),()=>{$("xcode").classList.remove("hide");$("xcode").value=c;$("xcode").select();toast("自動でコピーできなかった。表示されたコードを手でコピーしてね")})};
$("bpaste").onclick=()=>{const t=$("xcode");if(t.classList.contains("hide")||!t.value.trim()){t.value="";t.classList.remove("hide");t.focus();return}if(importCode(t.value)){t.value="";t.classList.add("hide")}};
if(ON_PUBLIC){$("bexport").classList.add("hide");$("xnote").textContent="claude.aiのページで作ったカードは、向こうの「公開版に持っていく」で入る。コードでも読み込める"}
if(location.hash.startsWith("#import=")){importCode(location.hash.slice(8));history.replaceState(null,"",location.pathname+location.search)}

// ---- はじめ ----
homeStat();
const qr=new URLSearchParams(location.search).get("room");
if(qr&&/^\d{4,6}$/.test(qr)){if($("nm").value.trim()&&deckIds.length===CG.DECK)enterRoom(qr);else{$("rcode").value=qr;toast("名前を入れて「部屋に入る」を押してね")}}
