import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// 通信・時計・描画先だけを差し替え、配布する HTML の関数をそのまま実行する。
const html = readFileSync(new URL('../sausage-smash/game.html', import.meta.url), 'utf8');
function part(a,b) {
  const i=html.indexOf(a), j=html.indexOf(b,i);
  assert.ok(i>=0 && j>i,a);
  return html.slice(i,j);
}
const code = part('let MSQ=0,RSH=0;', ' if(NET&&!NET.multi){') + '}\n' +
  part(' /* 試合ごとのレートの増減：',' /* 画面を点けたままにする') +
  part(' window.ssFf=function(n,told)', ' /* ダブルスのランダム：部屋を作った人が試合の途中で抜けた');
const first='first1234567', next='second123456';
const loss={id:'me',m:first,why:'done',rt:1460,d:-25};
function game(call) {
  let now=1000000;
  const jobs=[], nodes={}, store=new Map(), messages=[];
  const g=vm.createContext({
    call, A:{id:'me'}, W:null, chEq:()=>'', B:{}, say(){}, draw(){}, toast:x=>messages.push(x), ssProtLeft:()=>0,   // アプリ 1.0.6 のランク保護の残り
    Date:{now:()=>now}, setInterval(){}, clearTimeout(){},
    setTimeout(fn,ms){jobs.push({fn,ms});},
    localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
    document:{createElement:()=>({style:{},remove(){delete nodes[this.id];}})},
    $:k=>nodes[k], showResult(win){g.title=win?'WIN':'LOSE';delete nodes.rRate;},
  });
  nodes.rG2={style:{},appendChild:e=>nodes[e.id]=e};
  g.window=g;
  vm.runInContext(code,g);
  const start=m=>{
    g.NET={fm:m,opId:'op',rand:true,started:true,ok:true};
    g.phase='play';g.pts=[4,10];g.startMatch();
  };
  const run=ms=>{const i=jobs.findIndex(x=>x.ms===ms);assert.ok(i>=0,'timer '+ms);jobs.splice(i,1)[0].fn();};
  start(first);
  return {g,start,run,messages,advance:ms=>now+=ms,
    text:()=>[nodes.rRate?.innerHTML,nodes.rRate?.textContent].join('').replace(/<[^>]+>/g,'')};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test('先に相手が勝ちを申告。4分遅れの途中抜けの負けを次の WIN 11–9 に出さない',async()=>{
  const reply=Promise.withResolvers();
  const {g,start,advance,run,text,messages}=game((action,b)=>{
    assert.equal(action,'rff');assert.equal(b.m,first);assert.deepEqual([...b.sc],[4,10]);return reply.promise;
  });
  assert.equal(g.ssFf(g.NET),true);
  advance(240000);start(next);g.pts=[11,9];g.phase='over';
  g.resLater(()=>g.showResult(true),1600);
  reply.resolve(loss);await flush();
  run(1600);run(0);run(400);
  assert.equal(g.title,'WIN');
  assert.doesNotMatch(text(),/1485|1460|-25/);
  assert.equal(g.__rtLast,null);assert.deepEqual(messages,[]);
});
test('22秒後の聞き直しは元の番号で行い、次の試合の増減を保持する',async()=>{
  const sent=[];
  const {g,start,advance,run,text}=game(async(_,b)=>{
    sent.push(b.m);
    return sent.length===1?{id:'me',wait:1,m:first}:b.m===first?loss:{id:'me',m:next,d:20,rt:1500};
  });
  await g.rkSend(first,false);start(next);g.showResult(true);
  await g.rkSend(next,true);advance(22000);run(22000);await flush();
  assert.deepEqual(sent,[first,next,first]);assert.match(text(),/\+20/);assert.equal(g.__rtLast.d,20);
});
for(const win of [true,false])test((win?'WIN':'LOSE')+' と反対の増減は確認中にする',async()=>{
  const {g,text,messages}=game(async()=>({...loss,d:win?-25:25}));
  g.showResult(win);await g.rkSend(first,win);
  assert.match(text(),/確認中/);assert.doesNotMatch(text(),/25|1460/);assert.deepEqual(messages,[]);
});
test('別番号と番号なしの rate は表示を更新しない',async()=>{
  for(const m of [next,undefined]){
    const {g,text}=game(async()=>({...loss,m}));
    g.showResult(false);await g.rkSend(first,false);
    assert.equal(g.__rtLast,null);assert.doesNotMatch(text(),/-25/);
  }
});
test('同じ試合の途中抜けは結果画面が後から開いても表示する',async()=>{
  const {g,run,text}=game(async()=>loss);
  g.ssFf(g.NET);await flush();run(1600);run(0);
  assert.equal(g.title,'LOSE');assert.match(text(),/1485 → 1460-25/);
});
test('途中抜けの返事自体が別番号なら勝敗とレートを上書きしない',async()=>{
  const {g,text}=game(async()=>({...loss,m:next}));
  g.ssFf(g.NET);await flush();
  assert.equal(g.__rtLast,null);assert.equal(g.phase,'play');assert.equal(text(),'');
});
test('相手の番号がない旧版との試合も、遅れた返事を別の試合に出さない',async()=>{
  const reply=Promise.withResolvers();
  const {g,start,text,messages}=game(()=>reply.promise);
  const pending=g.rkSend(first,false,1);
  start(next);g.showResult(true);reply.resolve(loss);await pending;
  assert.equal(g.__rtLast,null);assert.equal(text(),'');assert.deepEqual(messages,[]);
});
test('22秒後に同じ試合の勝ちが確定したら表示する',async()=>{
  let count=0;
  const {g,advance,run,text}=game(async()=>++count===1?{id:'me',wait:1,m:first}:{id:'me',m:first,d:20,rt:1500});
  g.showResult(true);await g.rkSend(first,true);
  advance(22000);run(22000);await flush();
  assert.match(text(),/1480 → 1500\+20/);
});

function refereeGame(call) {
  const ctx=game(call), {g}=ctx;
  Object.assign(g,{DEMO:false,API:'https://local.invalid/ss-v1-acct/',clearInterval(){},
    WebSocket:class {constructor(){g.socket=this;} close(){}}
  });
  vm.runInContext(part(' const dqKey=', ' const hbSend=')+
    part(' function refStart(', ' const sm1=window.startMatch;')+
    part(' async function rk2Send(', ' const mt=()=>'),g);
  return ctx;
}

for(const multi of [false,true])test((multi?'ダブルス':'シングルス')+'の審判は再戦前・番号なしの返答を捨て、今の増減だけ表示する',()=>{
  const {g,text,start}=refereeGame();
  const m=first+'r1';
  function begin(key,n) {
    start(multi?null:key);
    if(multi)Object.assign(g.NET,{multi,dq:{code:first,n}});
    g.refStart(g.NET,key);
    g.phase='over';
    return j=>g.socket.onmessage({data:JSON.stringify(j)});
  }
  begin(first,0)(loss);
  g.showResult(false);g.rtShow();
  assert.match(text(),/-25/);
  const old=g.socket;
  const send=begin(m,1);
  g.showResult(true);
  old.onmessage({data:JSON.stringify(loss)});
  send(loss);send({...loss,m:undefined});
  assert.equal(g.__rtLast,null);assert.equal(text(),'');
  send({m,d:17,rt:1477});
  assert.equal(g.__rtLast.m,m);assert.match(text(),/1460 → 1477\+17/);
});

test('ダブルスの旧方式に戻った再戦で、前の試合の通知も増減も表示しない',async()=>{
  const m=first+'r1';
  const {g,text,messages}=refereeGame(async(_,b)=>b.n?{m,drt:1016,d:16}:{m:first,drt:984,d:-16});
  Object.assign(g.NET,{multi:true,dq:{code:first,n:1},refLegacy:m});
  g.showResult(true);
  await g.rk2Send(first,false,0,0);
  assert.equal(text(),'');assert.deepEqual(messages,[]);
  await g.rk2Send(first,true,0,1);
  assert.match(text(),/1000 → 1016\+16/);
});

for(const action of ['rate','rate2','rff'])test(action+' の返事が再戦後に届いてもアカウントだけ更新する',async()=>{
  const reply=Promise.withResolvers();
  const {g,start,text,messages}=refereeGame(a=>{assert.equal(a,action);return reply.promise;});
  g.W={id:'me',rt:1485};
  if(action==='rate2'){
    Object.assign(g.NET,{multi:true,dq:{code:first,n:0}});
    g.rk2Send(first,true,0,0);
  }else if(action==='rate')g.rkSend(first,true);
  else assert.ok(g.ssFf(g.NET));
  start(next);g.showResult(false);
  const result={id:'me',m:first,rt:1500,drt:1510,d:15};
  reply.resolve(result);await flush();
  assert.equal(g.W,result);assert.equal(g.__rtLast,null);
  assert.equal(text(),'');assert.deepEqual(messages,[]);
});

test('控えの送り直しでホームのレートを更新し、今の試合には表示しない',async()=>{
  const {g,start,run,text,messages}=game(async()=>loss);
  g.W={id:'me',rt:1485};
  vm.runInContext("rkqAdd('"+first+"',false,'op')",g);
  start(next);g.showResult(true);
  run(3000);run(3000);await flush();
  assert.equal(g.W.rt,1460);assert.equal(text(),'');assert.deepEqual(messages,[]);
});

for(const switched of [true,false])test(switched?'送信後にアカウントを切り替えたら反映しない':'返答のアカウントが異なれば反映しない',async()=>{
  const reply=Promise.withResolvers();
  const {g,text,messages}=game(()=>reply.promise);
  g.showResult(false);
  const pending=g.rkSend(first,false);
  if(switched)g.A={id:'other'};
  const current=g.W={id:g.A.id,rt:1600};
  reply.resolve({...loss,id:switched?'me':'other'});await pending;
  assert.equal(g.W,current);assert.equal(text(),'');assert.deepEqual(messages,[]);
});

for(const [name,a,b,expected] of [
  ['サーバー時刻が古い',{tnow:10},{tnow:11},1500],
  ['サーバー時刻が新しい',{xmas:{now:12}},{xmas:{now:11}},1460],
  ['同じ秒',{tnow:11},{tnow:11},1500],
  ['時刻なし',{},{},1500]
])test('返事が逆順でも新しい残高を保つ・'+name,async()=>{
  const reply=Promise.withResolvers();
  const {g,start,text}=game((_,x)=>x.m===first?reply.promise:{id:'me',m:next,rt:1500,d:20,...b});
  const pending=g.rkSend(first,false);
  start(next);g.showResult(true);await g.rkSend(next,true);
  reply.resolve({...loss,...a});await pending;
  assert.equal(g.W.rt,expected);assert.match(text(),/1480 → 1500\+20/);
});

test('審判が確定したレートを確定前の通信で戻さない',async()=>{
  const reply=Promise.withResolvers();
  const {g,start,text}=refereeGame(()=>reply.promise);
  g.W={id:'me',rt:1485,tnow:10};
  const pending=g.rkSend(first,false);
  start(next);g.refStart(g.NET,next);g.phase='over';g.showResult(true);
  g.socket.onmessage({data:JSON.stringify({m:next,d:15,rt:1500})});
  reply.resolve({...loss,tnow:11});await pending;
  assert.equal(g.W.rt,1500);assert.match(text(),/1485 → 1500\+15/);
});
