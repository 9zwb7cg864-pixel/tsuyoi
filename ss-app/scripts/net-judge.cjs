// node ss-app/scripts/net-judge.cjs [旧版のgame.html]  （Playwright と Chromium を使用）
// 実際のゲームの tick と通信処理を使う。描画、音、本番への接続を止め、PeerJS の送受信を遅延キューに替える。
const {chromium} = require('playwright');
const {readFileSync, existsSync} = require('node:fs');
const {execFileSync} = require('node:child_process');
const {resolve} = require('node:path');
const root = resolve(__dirname, '../../sausage-smash');
const read = file => readFileSync(resolve(root, file), 'utf8');
const baseline = execFileSync('git', ['show', '2b80f28:sausage-smash/game.html'], {cwd:root, maxBuffer:8e6});
const old = process.argv[2] ? readFileSync(process.argv[2]) : baseline;

async function main(){
 const executablePath = process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
 const browser = await chromium.launch({executablePath});
 try {
  const page = await browser.newPage({locale:'ja-JP'});
  await page.addInitScript(()=>{
   window.requestAnimationFrame = window.setInterval = ()=>0;
   window.fetch = ()=>new Promise(()=>{});
   window.AudioContext = undefined;
  });
  const files = {current:read('game.html'), baseline, old};
  await page.route('**/*', route=>{
   const file = new URL(route.request().url()).pathname.slice(1);
   const html = body=>route.fulfill({contentType:'text/html',body});
   if(file==='index')return html(['current','current','baseline','baseline','old']
    .map(k=>'<iframe src="/'+k+'"></iframe>').join(''));
   if(Object.hasOwn(files,file))return html(files[file]);
   if(file==='three.min.js')return route.fulfill({contentType:'text/javascript',body:read(file)+`
    THREE.WebGLRenderer=class {
     constructor({canvas}){this.domElement=canvas;this.shadowMap={}}
     setSize(){} setPixelRatio(){} setClearColor(){} render(){}
    }`});
   if(['peerjs.min.js','mig.js','st.js'].includes(file))return route.fulfill({path:resolve(root,file)});
   return route.abort();
  });
  await page.goto('http://localhost/index');
  console.table(await page.evaluate(run));
 } finally { await browser.close(); }
}

function run(){
 const [host,guest,beforeA,beforeB,legacy] = Array.from(frames, w=>w.eval(`({
  init(i,lat,multi,send){
   NET={ok:true,host:i===0,lat,rand:true,seat:multi?i:0,multi,human:[1,1,1,1],roster:[],send,close(){},t0:Date.now()};
   P[0].ai=false;netStart();
  },
  tick:__rpDbg.tick, recv:m=>onNet(m), act:(g='side',ax=0)=>gesture(0,g,ax,.5),
  get ball(){return B},get phase(){return phase},get pts(){return pts},get server(){return server},
  get record(){return __rpDbg.REC},get paired(){return NET.judge},
  bounce(){
   P[0].gr={...grMine(),ch:4};P[0].x=B.traj.land.x;P[0].z=B.traj.land.z;
   CHF.jump(P[0],0,null);
  },
  judge(x,z,svc){B.hitter=0;B.svc=svc;return judgeLanding({x,z})},
  hit(type,p,ax=0){fire(0,p,type,ax,.7,'GOOD')},
  line(){
   P[0].tech=['curve'];
   fire(0,{x:1,y:2,z:4},'clear',.9490740585327149,.7,'LATE',{sc:37,bend:.5});
  },
  // 同じ打点・評価を指定し、実戦と同じ swingStep の中で打つ。
  swing(type,q,jump){
   if(jump)P[0].jmp={t0:T-.4,side:0,h:.8};
   const c=type==='stop'?{x:.1,y:1.75,z:1}:type==='kill'?{x:.3,y:2.1,z:.8}:{x:0,y:jump?2.8:2.4,z:4};
   beginSwing(0,'up',.5,.7,c,T+.03,q,type,q==='PERFECT'?95:70);
   Object.assign(P[0].sw,{type,press:0,stretch:0,kind:'oh'});
  },
  play(d,live){
   if(live){
    const tail=d.ev.filter(e=>e[0]>=100);
    d.ev=d.ev.filter(e=>e[0]<100);ssLive.start(d,100);ssLive.feed(tail,d.ticks);
   }else __rpDbg.rpStart(d);
   while(__rpDbg.TICK<d.ticks)__rpDbg.tick();
   const result=pts.join();
   __rpDbg.rpStop();return result;
  }
 })`));
 let peers,queue,now,sent,ms,filter;
 const valid = (ok,why)=>{if(!ok)throw Error(ms+'ms tick '+now+' '+why+' '+peers.map(p=>p.phase+' '+p.pts))};
 function init(players,estimate=ms){
  peers=players;queue=[];now=0;sent=[];filter=()=>true;
  const multi=peers.length>2;
  peers.forEach((p,i)=>p.init(i,estimate/1000,multi,m=>{
   if(['ping','pong'].includes(m.t))return; // 推定値を固定
   const data=JSON.parse(JSON.stringify(m));
   if(multi)data.fs=i;
   if(m.t!=='p')sent.push({i,...data});
   if(filter(data,i))peers.forEach((q,k)=>{if(i!==k)queue.push([now+ms*.12,q,data])});
  }));
  advance(40);
 }
 function advance(n=1){
  while(n--){
   while(queue.length&&queue[0][0]<=now){const [,p,m]=queue.shift();p.recv(m)}
   peers.forEach(p=>p.tick());now++;
  }
 }
 function until(done){
  for(let n=0;n<600;n++){advance();if(done())return}
  valid(false,'停止');
 }
 function serve(a,b,g='side'){
  a.act(g);until(()=>b.phase==='rally'&&b.ball.pos.z>=(g==='side'?1.2:3));
 }
 function result(a,b,w){
  valid(a.pts[w]===1&&a.pts[1-w]===0&&b.pts[1-w]===1&&b.pts[w]===0,'得点');
 }
 function reproduce(a,b,fixed){
  init([a,b]);serve(a,b);b.line();advance(300);
  valid(b.ball.traj.land.x<3.39&&(a.ball.traj.land.x>=-3.39)===fixed,'ライン際');
  result(a,b,fixed?1:0);
  // 片道の推定がまだ50msの時に床すれすれで返す。
  init([a,b],50);serve(a,b);b.hit('net',{x:-.76,y:1.05,z:1.7});
  until(()=>a.ball.hitter===1&&a.ball.pos.z>=.45);
  a.hit('kill',{x:a.ball.pos.x,y:1.97,z:.45});
  until(()=>b.ball.hitter===1&&b.ball.pos.y<=.44);
  b.hit('lift',b.ball.pos,.5);advance(320);
  result(a,b,!fixed&&ms===300?0:1);
 }
 function measure(a,b){
  let total=0,count=0;
  for(const [type,q,jump] of [['smash','PERFECT',true],['smash','PERFECT'],['smash','GOOD'],
      ['drive','PERFECT'],['drop','PERFECT'],['clear','GOOD'],['stop','GOOD'],['kill','GOOD']]){
   init([a,b]);serve(a,b,'up');b.swing(type,q,jump);
   const prev=count;
   until(()=>{
    const x=a.ball,y=b.ball;
    // 受信後、両画面で着地するまでの毎コマ。相手側の左右・前後を反転し3次元距離を測る。
    if(x.hitter===1&&y.hitter===0&&(x.t<x.traj.land.t||y.t<y.traj.land.t)){
     total+=Math.hypot(x.pos.x+y.pos.x,x.pos.y-y.pos.y,x.pos.z+y.pos.z);count++;
    }
    return a.phase==='point'&&b.phase==='point';
   });
   valid(count>prev&&b.ball.type===type&&!!b.ball.js===!!jump,'打球 '+type);
  }
  return +(total/count*100).toFixed(2);
 }
 function match(a,b,paired){
  init([a,b]);
  valid(!!a.paired===paired&&!!b.paired===paired,'対応の判定');
  for(let i=0;i<11;i++){
   if(!i){serve(a,b);b.act('clear',.35)}
   else b.act();
   const next=i===10?'over':'serve';
   until(()=>b.pts[0]===i+1&&a.phase===next&&b.phase===next);
   valid(a.pts.join()==='0,'+(i+1)&&b.pts.join()===(i+1)+',0'&&a.server===1&&b.server===0,'サーブ権');
   valid(sent.filter(m=>m.t==='pt').length===i+1,'二重通知');
  }
 }
 const rows=[];
 for(ms of [50,100,150,200,250,300]){
  reproduce(beforeA,beforeB,false);reproduce(host,guest,true);
  const before=measure(beforeA,beforeB),after=measure(host,guest);
  valid(after<before,'位置のずれ');
  match(host,legacy,false);match(legacy,guest,false);match(host,guest,true);
  init([host,guest,legacy,beforeA]);host.act();advance(350);
  const points=sent.filter(m=>m.t==='pt');
  valid(points.length===1&&points[0].i===0&&!points[0].j,'ダブルスの判定役');
  peers.forEach((p,i)=>valid(p.pts[i%2]===1&&p.server===(4-i)%4&&p.phase==='serve','ダブルスの同期'));
  rows.push({片道ms:ms,修正前cm:before,修正後cm:after});
 }
 ms=300;
 init([host,guest]);
 for(const [x,z,svc,reason] of [[0,.2,0,'ネット'],[3.39,-6.72,0,''],[3.391,-2,0,'アウト'],
    [0,-6.721,0,'アウト'],[0,-1.95,-1,'フォルト'],[.021,-2,-1,'フォルト'],[.02,-1.96,-1,'']]){
  const {w,why}=host.judge(x,z,svc);
  valid(why===reason&&w===(reason?1:0),'境界 '+[x,z,svc]);
 }
 init([host,guest]);serve(host,guest);
 filter=m=>{if(m.t==='pt')m.w='me';return true}; // 申告を反転しても軌道を優先
 advance(240);result(host,guest,0);
 const pt=sent.find(m=>m.t==='pt');
 host.recv(pt);advance();result(host,guest,0);
 serve(host,guest);host.recv(pt);advance();valid(!host.ball.confirmed,'前の球');
 guest.act('clear',.35);advance(420);
 valid(host.pts.join()==='1,1'&&guest.pts.join()==='1,1','返球');
 host.recv({t:'again'});guest.recv({t:'again'});advance(40);
 serve(host,guest);host.recv(pt);advance();valid(!host.ball.confirmed,'再戦前の点');
 guest.act('clear',.35);until(()=>host.ball.hitter===1);
 host.bounce();advance(520);result(host,guest,1);
 valid(guest.record.ev.some(e=>e[1]==='n'&&e[2][0].t==='bpop'),'跳ね上げの記録');
 init([host,guest]);filter=m=>m.t!=='pt';serve(host,guest);advance(300);result(host,guest,0);
 for(const [a,b] of [[host,guest],[beforeA,beforeB]]){
  init([a,b]);serve(a,b);b.act('clear',.35);advance(420);
  const records=[a,b].map(c=>JSON.parse(JSON.stringify({...c.record,ticks:now})));
  for(const live of [false,true])for(const [i,d] of records.entries()){
   valid(host.play(d,live)===(i?'1,0':'0,1'),live?'観戦':'リプレイ');
  }
 }
 return rows;
}
main().catch(e=>{console.error(e);process.exitCode=1});
