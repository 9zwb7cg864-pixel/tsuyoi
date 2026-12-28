import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import THREE from '../sausage-smash/three.min.js';

const game = readFileSync(new URL('../sausage-smash/game.html', import.meta.url), 'utf8');
function section(start, end) {
  const i = game.indexOf(start), j = game.indexOf(end, i);
  assert.ok(i >= 0 && j > i, start);
  return game.slice(i, j);
}

function court() {
  const ctx = {
    THREE, performance, PCFG: {}, PREFIX: '', Peer: class { on() {} }, cpuLv: () => 0,
    B: {}, P: Array.from({length: 4}, () => ({x: 0, z: 3, side: 1})),
    server: 0, phase: 'rally', tm: i => i & 1, shut: {position: new THREE.Vector3()}
  };
  ctx.window = ctx;
  runInNewContext([
    section('const FASTT=', 'document.addEventListener(\'visibilitychange\''),
    section('let netT=', 'let LITE='),
    section('const shuttleView=', 'function frame0(')
  ].join('\n'), ctx);
  ctx.NET = Object.assign(ctx.mkNet(true, 'local'), {started: true, ok: true});
  return ctx;
}

test('通常時は毎秒30回、250ms遅れたコマでは最後の位置だけ送る', () => {
  const c = court(), packets = [];
  c.NET.conn = {send: m => packets.push(m)};
  c.SIMT = dt => {
    for (let i = 0; i < Math.round(dt * 120); i++) {
      c.P[0].x++;
      c.netStep(1/120);
    }
  };
  for (let i = 0; i < 60; i++) c.matchTicks(1/60);
  assert.equal(packets.filter(m => m.t === 'p').length, 30);
  packets.length = 0;
  c.matchTicks(0.25);
  assert.deepEqual(packets.filter(m => m.t === 'p').map(m => m.x), [148]);
});

test('4人の部屋で位置を打球より先に送り、他の席からの転送はまとめない', () => {
  const c = court(), packets = [];
  c.NET.multi = true;
  c.P[2].ai = true;
  c.NET.conns = [{send: m => packets.push(m), fast: {open: true, send: m => packets.push(m)}}];
  c.SIMT = () => {
    for (let i = 1; i <= 5; i++) {
      c.P[2].x = i;
      c.netStep(1/30);
      if (i === 2) c.NET.send({t:'hit'});
      if (i === 3) c.NET.send({t:'p', fs:3, k:97});
    }
  };
  c.matchTicks(5/30);
  assert.deepEqual(packets.map(m => m.t), ['p','pc','hit','p','p','pc']);
  assert.equal(packets[3].k, 97);
  assert.equal(packets[3].fs, 3);
  assert.equal(packets[5].a[0][1], 5);
});

test('相手の返球の表示だけを補正し、2コマ後には実際の位置に戻す', () => {
  const c = court(), b = c.B;
  c.P[1].isNet = true;
  const draw = () => c.drawShuttlePosition(1/60).z;
  const shot = (hitter,z) => Object.assign(b, {
    hitter, live:true, t:0.1, traj:{land:{t:1}}, pos:Object.freeze({x:0,y:2,z})
  });
  shot(0,-5);
  assert.equal(draw(), -5);
  shot(1,-2);
  assert.equal(draw(), -2.75);
  assert.equal(draw(), -2.375);
  assert.equal(draw(), -2);
  assert.equal(b.t, 0.1);
  shot(0,-4);
  assert.equal(draw(), -4);
  shot(1,-0.3);
  assert.equal(draw(), -0.3);
});

/* ---- ラグ対策の通信（nx）：遅れの測り・時計合わせ・通り道の選び方・4人の部屋の回し方 ---- */
class FakeConn {
  constructor(peer, label) { this.peer = peer; this.label = label || 'main'; this.open = true; this.h = {}; this.sent = []; this.dataChannel = {bufferedAmount: 0}; }
  on(e, f) { (this.h[e] = this.h[e] || []).push(f); return this; }
  send(m) { this.sent.push(JSON.parse(JSON.stringify(m))); }
  emit(e, ...a) { for (const f of this.h[e] || []) f(...a); }
  close() { this.open = false; }
}
function netCtx(opt = {}) {
  const peers = [];
  class FakePeer {
    constructor() { this.h = {}; this.out = []; peers.push(this); }
    on(e, f) { (this.h[e] = this.h[e] || []).push(f); }
    emit(e, ...a) { for (const f of this.h[e] || []) f(...a); }
    connect(id, o) { const c = new FakeConn(id, o && o.label); this.out.push(c); return c; }
    destroy() {}
  }
  const ctx = {
    THREE, clock: 1000, PCFG: {}, PREFIX: '', Peer: FakePeer, cpuLv: () => 0, rx: [], starts: 0,
    $: () => ({textContent: ''}), PRF: {name: 'me'}, ngSafe: s => s, phase: 'rally', T: 0,
    B: {}, P: Array.from({length: 4}, () => ({x: 0, z: 3, side: 1})), setTimeout: (f) => { ctx.timers.push(f); }, clearTimeout: () => {}, timers: [],
    poseBatch: null, flushPoses() {}
  };
  ctx.performance = {now: () => ctx.clock};
  ctx.onNet = m => { ctx.rx.push(m); };
  ctx.netStart = () => { ctx.starts++; };
  ctx.window = ctx;
  if (opt.lag != null) ctx.SS_LAG = opt.lag;
  runInNewContext(section('const FASTT=', 'document.addEventListener(\'visibilitychange\''), ctx);
  ctx.peers = peers;
  ctx.ev = code => runInNewContext(code, ctx);   // const で作った物（mkPx・nxNow など）は、この中で呼ぶ
  return ctx;
}
// 1対1：部屋を作った側（host）と入った側（join）を作り、つながった所まで進める
function pair1(opt) {
  const c = netCtx(opt), n = c.mkNet(!!opt.host, '1234');
  c.NET = n;
  const peer = c.peers[0];
  let main, fast;
  if (opt.host) {
    peer.emit('open');
    main = new FakeConn('guest'); fast = new FakeConn('guest', 'fast');
    if (opt.fastFirst) { peer.emit('connection', fast); fast.emit('open'); }
    peer.emit('connection', main); main.emit('open');
    if (!opt.fastFirst) { peer.emit('connection', fast); fast.emit('open'); }
  } else {
    peer.emit('open');
    [main, fast] = peer.out;
    main.emit('open'); fast.emit('open');
  }
  return {c, n, main, fast};
}

test('返事（pong）から片道の遅れと時計の差を出す。待たされた回より、往復が短い回の差を使う', () => {
  const c = netCtx(), px = c.ev('mkPx()');
  // 相手の時計は自分より 5000ms 進んでいる。往復40ms（行き20・帰り20）
  c.clock = 2040; c.nxPong(px, {a: 2000, b: 2020 + 5000});
  assert.equal(px.off, 5000);
  assert.equal(px.lat, 0.02);
  // 帰りだけ160ms待たされた回：差の見積もりは 80ms ずれるが、往復の短い回のほうを使い続ける
  c.clock = 3200; c.nxPong(px, {a: 3000, b: 3020 + 5000});
  assert.equal(px.off, 5000);
  assert.ok(px.lat > 0.02 && px.lat < 0.1);
  // 相手の時計が大きく飛んだ（画面を離れた等）：前の控えは捨てて、新しい差にする
  c.clock = 4040; c.nxPong(px, {a: 4000, b: 4020 + 9000});
  assert.equal(px.off, 9000);
  // 古い版の返事（b なし）：遅れだけ測り、時計の差は変えない
  c.clock = 5040; c.nxPong(px, {a: 5000});
  assert.equal(px.off, 9000);
});

test('届いた知らせの「何秒前か」（el）は、使う直前に決めて 0〜0.3 秒に収める。通信で届いた el・tl は信じない', () => {
  const {c, n, main} = pair1({host: false});
  main.emit('data', {t: 'start', nx: 1});
  c.clock = 2040; main.emit('data', {t: 'pong', a: 2000, b: 2020 + 5000});   // 時計の差 5000
  c.rx.length = 0;
  c.clock = 3000; main.emit('data', {t: 'hit', ts: 2950 + 5000, el: 0.001, tl: 1, p: {}, v: {}});
  const m = c.rx[0];
  assert.equal(m.el, undefined);
  assert.equal(m.tl, 2950);   // 自分の時計で 2950 に打たれた
  c.clock = 3016; c.nxFin(m);
  assert.equal(m.el, 0.066);
  assert.equal(m.tl, undefined);
  const far = {tl: 100}; c.clock = 3000; c.nxFin(far); assert.equal(far.el, undefined);   // ありえない値は使わない（平均の遅れで進める）
  const big = {tl: 2500}; c.nxFin(big); assert.equal(big.el, 0.3);
  // 相手が古い版（nx の印なし）なら、時刻が付いていても使わない
  const o = pair1({host: false});
  o.main.emit('data', {t: 'start'});
  o.c.clock = 2040; o.main.emit('data', {t: 'pong', a: 2000, b: 7020});
  o.c.rx.length = 0; o.main.emit('data', {t: 'hit', ts: 7000, p: {}, v: {}});
  assert.equal(o.c.rx[0].tl, undefined);
});

test('1対1：相手も新しい通信なら、遅れの問いと打球の写しを速い通り道へ。古い版の相手には今までどおり', () => {
  const {c, n, main, fast} = pair1({host: true});
  assert.deepEqual(main.sent[0], {t: 'start', nx: 1});
  n.judge = true;
  // まだ相手の版が分からない：全部ふつうの通り道
  n.send({t: 'ping', a: 1}); n.send({t: 'hx', j: 'a'});
  assert.deepEqual(fast.sent, []);
  assert.equal(main.sent.filter(m => m.t === 'ping').length, 1);
  assert.equal(main.sent.filter(m => m.t === 'hx').length, 0);
  // 相手から「新しい通信」の印が届いた後
  main.emit('data', {t: 'hello', n: 'x', nx: 1});
  n.px.pend = 0;
  n.send({t: 'ping', a: 2}); n.send({t: 'hx', j: 'a'}); n.send({t: 'hit', j: 'a'}); n.send({t: 'p', x: 1, z: 1});
  assert.deepEqual(fast.sent.map(m => m.t), ['ping', 'hx', 'p']);
  assert.equal(main.sent.filter(m => m.t === 'hit').length, 1);
  assert.equal(typeof fast.sent[2].ts, 'number');   // 位置に時刻
  // 返事が3回続けて来ない：次の問いはふつうの通り道で測り直す
  n.send({t: 'ping', a: 3}); n.send({t: 'ping', a: 4});
  assert.equal(fast.sent.filter(m => m.t === 'ping').length, 3);
  n.send({t: 'ping', a: 5});
  assert.equal(fast.sent.filter(m => m.t === 'ping').length, 3);
  assert.equal(main.sent.filter(m => m.t === 'ping').length, 2);
  // 返事（pong）は、問いが来た通り道で返す
  c.onNet = m => { if (m.t === 'ping') n.send({t: 'pong', a: m.a, b: c.ev('nxNow()')}); };
  fast.emit('data', {t: 'ping', a: 77}); main.emit('data', {t: 'ping', a: 78});
  assert.equal(fast.sent.filter(m => m.t === 'pong')[0].a, 77);
  assert.equal(main.sent.filter(m => m.t === 'pong')[0].a, 78);
  // 古い版の相手（印なし）：速い通り道に行くのは位置だけ
  const o = pair1({host: true});
  o.n.judge = true; o.main.emit('data', {t: 'hello', n: 'x'});
  o.n.send({t: 'ping', a: 1}); o.n.send({t: 'hx', j: 'a'}); o.n.send({t: 'p', x: 1, z: 1});
  assert.deepEqual(o.fast.sent.map(m => m.t), ['p']);
  // 新しい通信を切った時（SS_LAG=0）：印も時刻も付けない
  const z = pair1({host: true, lag: 0});
  assert.deepEqual(z.main.sent[0], {t: 'start'});
  z.main.emit('data', {t: 'hello', n: 'x', nx: 1});
  z.n.send({t: 'ping', a: 1}); z.n.send({t: 'p', x: 1, z: 1});
  assert.equal(z.main.sent.filter(m => m.t === 'ping').length, 1);
  assert.equal(z.fast.sent[0].ts, undefined);
});

test('1対1：速い通り道で来た打球の写しは hit として1回だけ使う。使った打球の写し（番号も打った時刻も同じ）は捨てる', () => {
  const {c, n, main, fast} = pair1({host: false});
  main.emit('data', {t: 'start', nx: 1});
  c.rx.length = 0;
  fast.emit('data', {t: 'hx', j: '1/0/1', ts: 100, p: {}, v: {}});
  assert.equal(c.rx.length, 0);   // 判定の作り（judge）になる前は使わない
  n.judge = true;
  fast.emit('data', {t: 'hx', j: '1/0/1', ts: 100, p: {}, v: {}});
  assert.equal(c.rx[0].t, 'hit'); assert.equal(c.rx[0].xp, 1);
  assert.equal(c.rx[0].jk, '1/0/1@100');   // 打球の印は知らせ自身に付ける（数えない印＝記録の JSON には出ない）
  assert.ok(!JSON.stringify(c.rx[0]).includes('jk'));
  n.hjA = [c.rx[0].jk];   // 試合の計算がこの打球を使った（onNet の hit で NET.hjA に m.jk を足す）
  main.emit('data', {t: 'hit', j: '1/0/1', ts: 100, p: {}, v: {}}); fast.emit('data', {t: 'hx', j: '1/0/1', ts: 100, p: {}, v: {}});
  assert.equal(c.rx.length, 1);
  main.emit('data', {t: 'hit', j: '1/0/2', ts: 900, p: {}, v: {}});
  assert.equal(c.rx.length, 2); assert.equal(c.rx[1].xp, undefined);
  fast.emit('data', {t: 'px', j: '1/0/2', w: 'me', jk: 'x'});
  assert.equal(c.rx[2].t, 'pt'); assert.equal(c.rx[2].jk, undefined);   // 通信で届いた jk は信じない
});

test('1対1：「サーブからやり直し」で同じ番号のサーブを打ち直した時は、写しとまちがえて捨てない', () => {
  const {c, n, main, fast} = pair1({host: true});
  main.emit('data', {t: 'hello', n: 'x', nx: 1});
  n.judge = true; c.rx.length = 0;
  // 相手のサーブ（番号 1/3/1）を使った後で通信がとぎれ、サーブからやり直し（点数は同じ＝番号も同じ）
  fast.emit('data', {t: 'hx', j: '1/3/1', ts: 5000, type: 'long', p: {}, v: {}});
  main.emit('data', {t: 'p', x: 1, z: 1, ts: 5010});   // 打球を使う前に位置が届いても、打球の印は打球の知らせに残る
  n.hjA = [c.rx[0].jk];
  main.emit('data', {t: 'hit', j: '1/3/1', ts: 5000, type: 'long', p: {}, v: {}});   // とぎれる前の同じ打球（遅れて届いた）：捨てる
  assert.equal(c.rx.length, 2);
  // やり直しのサーブ：番号は同じ 1/3/1 だが打った時刻がちがう＝使う（前は番号だけで比べて捨て、サーブ待ちのまま止まっていた）
  fast.emit('data', {t: 'hx', j: '1/3/1', ts: 9200, type: 'long', p: {}, v: {}});
  assert.equal(c.rx.length, 3); assert.equal(c.rx[2].xp, 1); assert.equal(c.rx[2].jk, '1/3/1@9200');
  n.hjA.push(c.rx[2].jk);
  main.emit('data', {t: 'hit', j: '1/3/1', ts: 9200, type: 'long', p: {}, v: {}}); fast.emit('data', {t: 'hx', j: '1/3/1', ts: 9200, type: 'long', p: {}, v: {}});
  main.emit('data', {t: 'hit', j: '1/3/1', ts: 5000, type: 'long', p: {}, v: {}});   // やり直しの前の打球の写しも、まだ捨てる（使った印を最近8つ覚える）
  assert.equal(c.rx.length, 3);
  // 時刻の無い打球（新しい通信でない相手。写しは来ない）は、番号が同じでも捨てない
  n.hjA = [];
  main.emit('data', {t: 'hit', j: '1/4/1', type: 'long', p: {}, v: {}});
  assert.equal(c.rx[3].jk, undefined);
  main.emit('data', {t: 'hit', j: '1/4/1', type: 'long', p: {}, v: {}});
  assert.equal(c.rx.length, 5);
  // 試合の計算は、使った打球の印を知らせ自身（m.jk）から取る。記録中は知らせを写して次のコマまで待たせるので、写しにも印を付け直す
  assert.match(game, /if\(!acceptShot\(m\)\)return;if\(m\.jk\)\{const a=NET\.hjA\|\|\(NET\.hjA=\[\]\);a\.push\(m\.jk\);if\(a\.length>8\)a\.shift\(\);\}/);
  assert.match(game, /const c=JSON\.parse\(JSON\.stringify\(m\)\);if\(m\.jk!=null\)Object\.defineProperty\(c,'jk',\{value:m\.jk\}\);INQ\.push\(\['n',\[c,/);
});

test('位置の通り道が詰まっている時は、古い位置を送らずに捨てる（打球は必ず送る）', () => {
  const {n, main, fast} = pair1({host: true});
  fast.dataChannel.bufferedAmount = 5000;
  n.send({t: 'p', x: 1, z: 1}); n.send({t: 'hit', j: 'a'});
  assert.deepEqual(fast.sent, []);
  assert.equal(main.sent.filter(m => m.t === 'hit').length, 1);
  fast.dataChannel.bufferedAmount = 0;
  n.send({t: 'p', x: 2, z: 1});
  assert.equal(fast.sent.length, 1);
});

test('4人の部屋：速い通り道が先に開いても結び付く。jd を回す。遅れの問い・返事は回さない。回す時は自分の時計の時刻に直す', () => {
  const c = netCtx(), n = c.mkNet(true, '5678');
  c.NET = n; n.multi = true; n.seat = 0;
  const peer = c.peers[0]; peer.emit('open');
  const mk = id => ({main: new FakeConn(id), fast: new FakeConn(id, 'fast')});
  const g = [mk('a'), mk('b'), mk('c')];
  // 1人目は速い通り道が先に開く
  peer.emit('connection', g[0].fast); g[0].fast.emit('open');
  peer.emit('connection', g[0].main); g[0].main.emit('open');
  for (const x of g.slice(1)) { peer.emit('connection', x.main); x.main.emit('open'); peer.emit('connection', x.fast); x.fast.emit('open'); }
  assert.deepEqual(Array.from(n.conns, (x, i) => x.fast === g[i].fast), [true, true, true]);
  assert.equal(g[0].main.sent.filter(m => m.t === 'lobby').pop().nx, 1);
  // a・b は新しい通信、c は古い版
  g[0].main.emit('data', {t: 'hello', n: 'A', nx: 1}); g[1].main.emit('data', {t: 'hello', n: 'B', nx: 1}); g[2].main.emit('data', {t: 'hello', n: 'C'});
  for (const x of g) { x.main.sent.length = 0; x.fast.sent.length = 0; }
  c.rx.length = 0;
  // 席ごとの遅れと時計の差：a は往復40ms・時計+5000、c（古い版）は往復200ms
  c.clock = 2040; g[0].fast.emit('data', {t: 'pong', a: 2000, b: 7020});
  c.clock = 2200; g[2].main.emit('data', {t: 'pong', a: 2000});
  assert.equal(n.conns[0].px.off, 5000); assert.equal(n.conns[0].px.lat, 0.02); assert.equal(n.conns[2].px.lat, 0.1); assert.equal(n.conns[1].px.lat, null);
  assert.deepEqual(g.flatMap(x => x.main.sent.concat(x.fast.sent)), []);   // 返事はだれにも回さない
  // 遅れの問いは、その人にだけ、来た通り道で返す
  g[0].fast.emit('data', {t: 'ping', a: 9});
  assert.deepEqual(g[0].fast.sent.map(m => [m.t, m.a]), [['pong', 9]]);
  assert.deepEqual(g[1].main.sent.concat(g[1].fast.sent, g[2].main.sent, g[2].fast.sent), []);
  g[0].fast.sent.length = 0;
  // jd（ジャンプ中の向き変え）をほかの2人へ回す
  g[0].main.emit('data', {t: 'jd', d: 1});
  assert.equal(g[1].main.sent[0].t, 'jd'); assert.equal(g[2].main.sent[0].t, 'jd'); assert.equal(g[0].main.sent.length, 0);
  // a の打球（a の時計で 8000＝自分の時計で 3000）を回す：自分の時計の時刻を付ける
  c.clock = 3030; g[0].main.emit('data', {t: 'hit', ts: 8000, p: {}, v: {}});
  assert.equal(g[1].main.sent.pop().ts, 3000);
  assert.equal(c.rx.pop().tl, 3000);
  // c（古い版・時刻なし）の打球：その席の片道の遅れ（0.1秒）から見積もる
  c.clock = 4000; g[2].main.emit('data', {t: 'hit', p: {}, v: {}});
  assert.equal(g[0].main.sent.pop().ts, 3900);
  // 速い通り道で回すのは位置だけ
  g[1].fast.emit('data', {t: 'hx', j: 'x'}); g[1].fast.emit('data', {t: 'p', x: 1, z: 2, k: 5});
  assert.deepEqual(g[0].fast.sent.map(m => m.t), ['p']);
  assert.equal(g[0].fast.sent[0].k, 5); assert.equal(g[0].fast.sent[0].fs, n.conns[1].seat);
});

test('相手の位置：時刻の無い時は今までと同じ先読み。時刻がある時はその古さで進める。NXD>0 の時は2点の間から取る', () => {
  const c = netCtx();
  c.NET = {lat: 0.05};
  c.T = 10;
  const pl = {};
  let r = c.nxPos(pl, {x: 1, z: 2, vx: 2, vz: 0, at: 9.99});   // 今まで：平均の遅れ0.05＋届いてから0.01秒
  assert.ok(Math.abs(r[0] - (1 + 2 * 0.06)) < 1e-9); assert.equal(r[2], 18);
  r = c.nxPos(pl, {x: 1, z: 2, vx: 2, vz: 0, at: 9.99, ag: 0.12});
  assert.ok(Math.abs(r[0] - (1 + 2 * 0.13)) < 1e-9);
  r = c.nxPos(pl, {x: 1, z: 2, vx: 2, vz: 0, at: 9.5, ag: 0.12});   // 先読みは0.2秒まで
  assert.ok(Math.abs(r[0] - 1.4) < 1e-9);
  // 記録の位置を足していく（NXD=0.06）
  c.NXD = 0.06;
  const m = el => ({el});
  c.T = 10.00; const a = c.nxNp(pl, {x: 0, z: 0, vx: 3, vz: 0, at: c.T}, m(0.02));
  c.T = 10.033; const b = c.nxNp(pl, {x: 0.1, z: 0, vx: 3, vz: 0, at: c.T}, m(0.02));
  assert.equal(pl.netBuf.length, 2);
  c.T = 10.05;   // 描く時刻＝9.99。a（9.98）と b（10.013）の間
  r = c.nxPos(pl, b);
  assert.ok(Math.abs(r[0] - 0.1 * (9.99 - 9.98) / 0.033) < 1e-6); assert.equal(r[2], 26);
  c.T = 10.2;   // 新しい位置が来ない：最後の位置から先読み
  r = c.nxPos(pl, b);
  assert.ok(Math.abs(r[0] - (0.1 + 3 * (0.02 + 0.167 - 0.06))) < 1e-6);
  // 古いリプレイ（NXFIX=false）は今までの計算のまま
  c.NXFIX = false; c.T = 10;
  r = c.nxPos(pl, {x: 1, z: 2, vx: 2, vz: 0, at: 9.99, ag: 0.12});
  assert.ok(Math.abs(r[0] - (1 + 2 * 0.06)) < 1e-9);
});

test('今の部屋でない部屋に届いたデータは捨てる（ふつうの通り道も速い通り道も。打球の写しで別の試合が動かない）', () => {
  const {c, n, main, fast} = pair1({host: false});
  main.emit('data', {t: 'start', nx: 1});
  n.judge = true;
  c.rx.length = 0;
  fast.emit('data', {t: 'hx', j: 5, p: {}, v: {}});
  assert.equal(c.rx.length, 1);   // 今の部屋なら使う
  assert.equal(c.rx[0].t, 'hit');
  c.NET = {other: 1};   // 別の試合が始まった後に、前の部屋の通信が届いた
  c.rx.length = 0;
  fast.emit('data', {t: 'hx', j: 6, p: {}, v: {}});
  fast.emit('data', {t: 'p', x: 1, z: 2});
  main.emit('data', {t: 'hit', j: 7, p: {}, v: {}});
  assert.equal(c.rx.length, 0);
});

test('部屋を作った側：bind が false を返したら、その部屋を閉じて試合を始めない（ラグ対策の印を付けても同じ）', () => {
  const c = netCtx();
  let closed = 0;
  const n = c.mkNet(true, '1234', {bind: () => false});
  n.close = () => { closed++; };
  const peer = c.peers[0];
  peer.emit('open');
  const main = new FakeConn('guest');
  peer.emit('connection', main); main.emit('open');
  assert.equal(closed, 1);
  assert.equal(c.starts, 0);
  assert.equal(main.sent.filter(m => m.t === 'start').length, 0);
  // bind が通る時は、start に nx の印を付けて始める
  const c2 = netCtx(), n2 = c2.mkNet(true, '1234', {bind: x => { c2.NET = x; }});
  const p2 = c2.peers[0]; p2.emit('open');
  const m2 = new FakeConn('guest'); p2.emit('connection', m2); m2.emit('open');
  assert.equal(c2.starts, 1);
  assert.equal(m2.sent.find(m => m.t === 'start').nx, 1);
});

test('中継の一時パス：取れない時は開いている間に取り直す。取れていても20時間たったら取り直し、前のパスと入れかえる', async () => {
  let now = 1_000_000;
  const timers = [], calls = [];
  let reply = null;   // 次の turn の返事（null＝失敗、'hang'＝返事が来ない）
  const ctx = {
    PCFG: {config: {iceServers: [{urls: 'stun:a'}, {urls: 'stun:b'}]}},
    location: {search: '', hostname: 'sausagesmash.com'},
    Date: {now: () => now},
    Math, Promise, Array,
    AbortController,
    setTimeout: (f, ms) => { const t = {f, at: now + ms}; timers.push(t); return t; },
    clearTimeout: t => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
    setInterval: () => 0,
    document: {hidden: false, addEventListener() {}},
    fetch: (url, opt) => {
      calls.push(url); const r = reply;
      if (r === 'hang') return new Promise((ok, ng) => opt.signal.addEventListener('abort', () => ng(new Error('abort'))));
      return r ? Promise.resolve({json: () => Promise.resolve(r)}) : Promise.reject(new Error('net'));
    }
  };
  ctx.window = ctx;
  const flush = async () => { for (let i = 0; i < 10; i++) await new Promise(r => setImmediate(r)); };
  const tick = async ms => { now += ms; for (const t of timers.filter(t => t.at <= now)) { ctx.clearTimeout(t); t.f(); } await flush(); };
  runInNewContext(section('window.ssIce=(()=>', '\nconst FASTT='), ctx);
  // 起動の時に1回。失敗（サーバーが落ちている）
  await flush();
  assert.equal(calls.length, 1); assert.equal(ctx.ssIceOK, undefined);
  // 20秒たつまでは取り直さない。20秒たったら取り直す
  await tick(10000); ctx.ssIceChk(); await flush(); assert.equal(calls.length, 1);
  await tick(10001); ctx.ssIceChk(); await flush(); assert.equal(calls.length, 2);
  // また失敗：次は40秒後
  await tick(30000); ctx.ssIceChk(); await flush(); assert.equal(calls.length, 2);
  reply = {ice: [{urls: 'turn:x1', username: 'u1'}]};
  await tick(10001); ctx.ssIceChk(); await flush(); assert.equal(calls.length, 3);
  assert.equal(ctx.ssIceOK, 1);
  assert.deepEqual(ctx.PCFG.config.iceServers.map(x => x.urls), ['stun:a', 'stun:b', 'turn:x1']);
  // 取れている間は取り直さない。20時間たったら取り直して入れかえる（足し続けない）
  await tick(3600e3); ctx.ssIceChk(); await flush(); assert.equal(calls.length, 3);
  reply = {ice: [{urls: 'turn:x2', username: 'u2'}], nx: 0};
  await tick(20 * 3600e3); ctx.ssIceChk(); await flush(); assert.equal(calls.length, 4);
  assert.deepEqual(ctx.PCFG.config.iceServers.map(x => x.urls), ['stun:a', 'stun:b', 'turn:x2']);
  assert.equal(ctx.SS_NXOFF, 1);   // 止める入口（nx:0）は今までどおり
  // 取り直しが失敗しても、前のパスは残したまま、少しあけて取り直す
  reply = 'hang';
  await tick(21 * 3600e3); ctx.ssIceChk(); await flush(); assert.equal(calls.length, 5);
  ctx.ssIceChk(); await flush(); assert.equal(calls.length, 5);   // 返事を待っている間は重ねて頼まない
  await tick(10001);   // 10秒で打ち切る
  assert.deepEqual(ctx.PCFG.config.iceServers.map(x => x.urls), ['stun:a', 'stun:b', 'turn:x2']);
  reply = {ice: [{urls: 'turn:x3'}]};
  ctx.ssIceChk(); await flush(); assert.equal(calls.length, 5);
  await tick(20001); ctx.ssIceChk(); await flush(); assert.equal(calls.length, 6);
  assert.deepEqual(ctx.PCFG.config.iceServers.map(x => x.urls), ['stun:a', 'stun:b', 'turn:x3']);
});
