// 見本のサーバー。返す形は大会サーバー（TOURNAMENT.md の API）に合わせてある。ゲームに入れる時は TN_API を本物の呼び出しに替える
{
const NM=['もちもち','ハイバック','ゆずポン','カットの鬼','しろくま','ネット前命','たこわさ','バド部2年','みそラーメン','ロブ職人','ねこぜ','ドロップ姫','サムライ','むぎちゃ','ペンギン','ナイトウ','ころっけ','エース候補','ひなた','スマ太郎','あずき','レシーブ王','ほたて','ふくろう','クリア番長','ぽんず','すずめ','ラリー好き','こたつ','くじら','いちご','だいふく'];
const FIG='chorizo_boxer chorizo_cowboy chorizo_firefighter chorizo_football chorizo_ninja chorizo_rock chorizo_snowboard frank_adventurer frank_aloha frank_chef frank_ousama frank_samurai sausage_detective sausage_explorer sausage_knight sausage_pilot wiener_basket wiener_diver wiener_happi wiener_matador'.split(' '),now=()=>Math.floor(Date.now()/1000),day=86400;
let seq=0;const DB=new Map(),U={gem:640,rt:1142,drt:1090,nm:(parent.TNT&&parent.TNT.nm())||'あなた',ch:(parent.TNT&&parent.TNT.ch())||'sausage',fig:(parent.TNT&&parent.TNT.fig())||'',lv:12,made:0};
const mk=o=>{const id='t'+(++seq),t={id,th:0,n:'',ds:'',sg:1,pair:1,cap:8,min:4,pw:'',rtMin:0,rtMax:0,seed:0,bo:[],third:0,fixed:0,t0:now()+3600,deadlines:[],wait:3,watch:0,pz:0,split:[100,0,0],play:1,off:0,host:'もちもち',mine:0,st:'open',players:[],teams:[],matches:[],ranks:null,changes:[],round:0,serial:0,...o};
 const c=o.c||0;for(let i=0;i<c;i++)add(t,NM[(i*7+seq*3)%32]);if(o.joined)add(t,U.nm);DB.set(id,t);return t;};
const add=(t,nm)=>{const k=t.players.length+1;t.players.push({k,nm,rt:nm===U.nm?U.rt:900+(k*137+seq*31)%420,fig:nm===U.nm?U.fig:FIG[(k*7+seq*5)%FIG.length],ch:nm===U.nm?U.ch:FIG[(k*7+seq*5)%FIG.length].split('_')[0]});return k;};
const cnt=t=>t.sg?t.players.length:Math.ceil(t.players.length/2),meK=t=>t.players.find(p=>p.nm===U.nm)?.k??null,myT=t=>t.teams.findIndex(x=>x.includes(meK(t)));
const R=t=>t.matches.filter(m=>m.round===t.round),los=m=>m.b==null?null:m.win===m.a?m.b:m.a;
const rounds=t=>Math.ceil(Math.log2(Math.max(2,t.teams.length)));
function draw(t){const ps=t.players.slice();const i=ps.findIndex(p=>p.nm===U.nm);if(i>0)ps.unshift(...ps.splice(i,1));t.teams=t.sg?ps.map(p=>[p.k]):ps.reduce((a,p,j)=>(j%2?a[a.length-1].push(p.k):a.push([p.k]),a),[]);let o=[0,1];while(o.length<t.teams.length)o=o.flatMap(i=>[i,o.length*2-1-i]);t.st='live';round(t,o.map(i=>t.teams[i]?i:null),[]);}
function round(t,T,L){t.round++;const a=(x,y,third)=>t.matches.push({id:++t.serial,round:t.round,a:x,b:y,third,need:t.bo[t.round-1]||1,games:[],win:y==null?x:null,playing:0,until:now()+t.wait*60});if(T.length===2&&t.third&&L.length===2)a(L[0],L[1],1);for(let i=0;i<T.length;i+=2)a(T[i],T[i+1],0);}
function play(m,w){while(m.games.filter(g=>g.win===w).length<m.need){const l=3+Math.floor(Math.random()*7);m.games.push({win:w,pts:w===m.a?[11,l]:[l,11]});}m.win=w;m.playing=0;}
function next(t){while(t.st==='live'&&R(t).every(m=>m.win!=null)){const main=R(t).filter(m=>!m.third);if(main.length===1){fin(t);break;}round(t,main.map(m=>m.win),main.map(los).filter(i=>i!=null));if(myT(t)<0||!R(t).some(m=>[m.a,m.b].includes(myT(t))))R(t).forEach(m=>play(m,m.a));}}
function fin(t){t.st='done';const f=R(t).find(m=>!m.third),b=R(t).find(m=>m.third);t.ranks=[[f.win],[los(f)]];if(b)t.ranks.push([b.win],[los(b)]);for(let r=t.round-(b?2:1);r>0;r--)t.ranks.push(t.matches.filter(m=>m.round===r).map(los).filter(i=>i!=null));t.got=0;t.ranks.slice(0,3).forEach((x,i)=>{if(x[0]===myT(t)&&t.pz&&myT(t)>=0){t.got=Math.floor(t.pz*(t.split[i]||0)/100);U.gem+=t.got;}});}
const mine=t=>{const i=myT(t);return i<0?null:R(t).find(m=>m.win==null&&[m.a,m.b].includes(i))||null;};
const sum=t=>({id:t.id,th:t.th,n:t.n,sg:t.sg,cap:t.cap,cnt:cnt(t),st:t.st,t0:t.t0,pw:t.pw?1:0,rtMin:t.rtMin||0,rtMax:t.rtMax,pz:t.pz,off:t.off,host:t.host,per:t.deadlines.length?Math.max(1,Math.round((t.deadlines[0]-t.t0)/day)):0,round:t.round,rounds:t.teams.length?rounds(t):0,pl:t.st==='live'?R(t).filter(x=>x.playing&&x.win==null).map(x=>{const p=i=>t.teams[i].map(k=>t.players.find(y=>y.k===k));return{id:x.id,a:p(x.a).map(y=>y.nm).join('・'),b:p(x.b).map(y=>y.nm).join('・'),ca:p(x.a)[0].ch,cb:p(x.b)[0].ch};}):[],joined:meK(t)!=null?1:0,isHost:t.mine});
const view=t=>JSON.parse(JSON.stringify({...sum(t),ds:t.ds,pair:t.pair,min:t.min,seed:t.seed,bo:t.bo,third:t.third,fixed:t.fixed,deadlines:t.deadlines,wait:t.wait,watch:t.watch,split:t.split,play:t.play,teams:t.teams,ranks:t.ranks,changes:t.changes,players:t.players,matches:t.matches,me:meK(t),next:mine(t),got:t.got||0}));
const at=(d,h)=>{const x=new Date();x.setDate(x.getDate()+d);x.setHours(h,0,0,0);return Math.floor(x/1000);};
mk({n:'年末ソーセージ杯',th:0,off:1,host:'運営',cap:32,min:8,c:21,pz:500,split:[60,30,10],third:1,t0:at(6,20),bo:[1,1,1,1,2],watch:4,ds:'今年最後の公式大会です。準決勝からは1試合ずつ、みんなで観戦します。'});
const mk1=()=>mk({n:'初心者だけの大会',th:3,cap:8,min:4,c:6,joined:1,pz:100,split:[50,30,20],third:1,rtMax:1200,t0:now()+754,bo:[1,1,2],ds:'始めたばかりの人どうしで楽しくやりましょう！'}),T1=mk1();
mk({n:'夜のペア大会',th:5,sg:0,cap:16,min:4,c:10,pw:'yoru',t0:at(0,22)<now()?at(1,22):at(0,22),host:'ドロップ姫',ds:'ペアで申し込んでください。合言葉は配信で言います。'});
mk({n:'部活の人あつまれ',th:1,cap:16,c:9,pz:50,t0:at(1,19),host:'バド部2年'});
mk({n:'雪の日カップ',th:6,cap:32,c:3,pz:300,split:[70,30,0],t0:at(3,21),host:'しろくま'});
mk({n:'レート1100まで',th:4,cap:16,c:8,rtMax:1100,t0:at(1,21),host:'ふくろう'});
mk({n:'1400以上ガチ杯',th:2,cap:16,c:14,rtMin:1400,pz:400,split:[70,30,0],t0:at(2,21),host:'カットの鬼',ds:'本気の人だけ。準決勝から2ゲーム先取です。',bo:[1,1,2,2]});
mk({n:'中級ダブルス',th:5,sg:0,cap:8,c:8,rtMin:1000,rtMax:1300,pz:80,t0:at(2,20),host:'ロブ職人'});
mk({n:'1週間でゆっくり大会',th:2,cap:16,c:12,t0:at(1,0),deadlines:[at(3,0),at(5,0),at(7,0),at(9,0)],host:'こたつ',ds:'回戦ごとに2日あります。都合のいい時間にどうぞ。'});
const T2=mk({n:'決勝だけみんなで見る会',th:7,cap:16,c:16,pz:200,watch:4,host:'ラリー好き',t0:now()-1500});draw(T2);R(T2).forEach(m=>play(m,m.a));T2.matches.length&&(()=>{const mm=R(T2);round(T2,mm.map(m=>m.win),[]);R(T2).forEach(m=>play(m,m.a));const n=R(T2);round(T2,n.map(m=>m.win),[]);const s=R(T2);play(s[0],s[0].a);s[1].playing=1;s[1].games=[];})();
const T6=mk({n:'ペアの日',th:5,sg:0,cap:8,c:16,pz:120,split:[70,30,0],host:'ゆずポン',t0:now()-400});draw(T6);R(T6).forEach(m=>{if(m.win==null)m.playing=1;});
const mk3=()=>{const T3=mk({n:'クランのみんなで',th:7,cap:8,c:7,joined:1,mine:1,host:U.nm,pz:60,split:[60,40,0],third:0,t0:now()-600,watch:0});draw(T3);R(T3).forEach((m,i)=>{if(m.win==null&&i!==0)i===1?(m.playing=1):play(m,m.a);});return T3;},T3=mk3();
const T4=mk({n:'先週のソーセージ杯',th:0,cap:8,c:7,joined:1,pz:200,split:[60,30,10],third:1,host:'運営',off:1,t0:now()-7*day});draw(T4);while(T4.st==='live'){R(T4).forEach(m=>m.win==null&&play(m,[m.a,m.b].includes(myT(T4))?myT(T4):m.a));next(T4);}
const T5=mk({n:'朝活バドミントン',th:1,cap:16,min:8,c:3,joined:1,st:'cancel',t0:now()-day,host:'むぎちゃ'});
const wait=(x,ms=220)=>new Promise(r=>setTimeout(()=>r(x),ms));
window.TN_U=U;window.TN_IDS={wait:T1.id,live:T2.id,host:T3.id,done:T4.id,cancel:T5.id};
// 途中経過はこの端末に覚えておく（読み込み直しても続きから。1日たったら最初から）
const SK='tnTry4';try{const s=JSON.parse(localStorage.getItem(SK)||'null');if(s&&now()-s.t<day&&s.nm===U.nm){DB.clear();for(const t of s.db)DB.set(t.id,t);seq=s.seq;Object.assign(U,s.u,{ch:U.ch,fig:U.fig});}}catch(e){}
const keep=()=>{try{localStorage.setItem(SK,JSON.stringify({t:now(),nm:U.nm,db:[...DB.values()],seq,u:U}));}catch(e){}};
// 試験用：「初心者だけの大会」と「クランのみんなで」は、終わったら新しいものを自動で作る（何回でも試せるように）
const again=()=>{let ch=0;for(const [k,n,st,f] of [['wait','初心者だけの大会','open',mk1],['host','クランのみんなで','live',mk3]]){let t=[...DB.values()].reverse().find(x=>x.n===n&&x.st===st);if(!t){t=f();ch=1;}TN_IDS[k]=t.id;}if(ch)keep();};again();
window.TN_RESET=()=>{try{localStorage.removeItem(SK);}catch(e){}location.reload();};
window.TN_API=async(a,b={})=>{if(a==='tnls')again();const r=await call(a,b);if(!['tnls','tnget'].includes(a))keep();return r;};
const call=async(a,b)=>{const t=DB.get(b.id);
 if(a==='tnls'){const l=[...DB.values()].map(sum).filter(x=>!b.q||x.n.includes(b.q)).sort((x,y)=>y.off-x.off||x.t0-y.t0);return wait({list:l});}
 if(a==='tnmk'){if(b.pz>U.gem)return wait({err:'gem'});U.gem-=b.pz;U.made=1;const x=mk({...b,host:U.nm,mine:1,st:'open',players:[],joined:b.play});return wait({id:x.id});}
 if(!t)return wait({err:'id'});
 if(a==='tnget')return wait(view(t),60);
 if(a==='tnjoin'){if(t.pw&&b.pw!==t.pw)return wait({err:'pw'});if(t.rtMax&&(t.sg?U.rt:U.drt)>t.rtMax)return wait({err:'rate'});if(t.rtMin&&(t.sg?U.rt:U.drt)<t.rtMin)return wait({err:'low'});if(cnt(t)>=t.cap)return wait({err:'full'});add(t,U.nm);if(!t.sg&&t.pair)add(t,'ドロップ姫');return wait({ok:1});}
 if(a==='tnleave'){const i=t.players.findIndex(p=>p.nm===U.nm);if(i>=0)t.players.splice(i,1);return wait({ok:1});}
 if(a==='tnstop'){t.st='stop';if(t.mine)U.gem+=t.pz;return wait({ok:1});}
 if(a==='tnfix'){const m=t.matches.find(x=>x.id===b.match);if([m.a,m.b].includes(myT(t)))return wait({err:'self'});const nx=t.matches.filter(x=>x.round===m.round+1&&[x.a,x.b].includes(m.win));if(nx.some(x=>x.win!=null||x.games.length))return wait({err:'started'});nx.forEach(x=>x[x.a===m.win?'a':'b']=b.win);t.changes.push({match:m.id,from:m.win,win:b.win,t:now()});m.win=b.win;m.fx=1;return wait({ok:1});}
 // ここから下は見本だけの操作（時間を進める・試合を終える）
 if(a==='_start'){const u=t.sg?1:2,z=Math.max(t.players.length+t.players.length%u,Math.min(t.cap,8)*u);for(let i=0;t.players.length<z&&i<32;i++){const n=NM[(i*5+3)%32];if(!t.players.some(p=>p.nm===n))add(t,n);}t.t0=now();draw(t);if(myT(t)>=0)R(t).forEach(m=>{if(m.win==null&&![m.a,m.b].includes(myT(t)))play(m,m.a);});else R(t).forEach(m=>{if(m.win==null)m.playing=1;});return wait({ok:1});}
 if(a==='_adv'){R(t).forEach(m=>m.win==null&&play(m,Math.random()<.5?m.a:m.b));const M=R(t).filter(m=>!m.third);if(M.length===1)fin(t);else{round(t,M.map(m=>m.win),M.map(los).filter(i=>i!=null));R(t).forEach(m=>{if(m.win==null)m.playing=1;});}return wait({ok:1});}
 if(a==='_seen'){const m=t.matches.find(x=>x.id===b.match);if(m&&m.win==null){m.games=b.games.map(([x,y])=>({win:x>y?m.a:m.b,pts:[x,y]}));m.win=m.games.filter(g=>g.win===m.a).length>m.games.length/2?m.a:m.b;m.playing=0;const me=myT(t),ot=x=>x.win==null&&![x.a,x.b].includes(me);R(t).forEach(x=>ot(x)&&play(x,x.a));if(R(t).every(x=>x.win!=null)){const M=R(t).filter(x=>!x.third);if(M.length===1)fin(t);else round(t,M.map(x=>x.win),M.map(los).filter(i=>i!=null));}if(t.st==='live')R(t).forEach(x=>{if(ot(x))x.playing=1;});}return wait({ok:1});}
 if(a==='_play'){const m=mine(t);if(m){if(b.games){m.games=b.games.map(([x,y])=>({win:x>y?myT(t):(m.a===myT(t)?m.b:m.a),pts:m.a===myT(t)?[x,y]:[y,x]}));m.playing=0;m.win=b.win?myT(t):(m.a===myT(t)?m.b:m.a);}else play(m,b.win?myT(t):(m.a===myT(t)?m.b:m.a));R(t).forEach(x=>x.win==null&&play(x,x.a));next(t);R(t).forEach(x=>{if(t.st==='live'&&x.win==null&&![x.a,x.b].includes(myT(t)))play(x,x.a);});}return wait({ok:1});}
 return wait({err:'action'});};
}
