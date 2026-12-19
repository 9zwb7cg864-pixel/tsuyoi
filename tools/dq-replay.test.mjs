import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import THREE from '../sausage-smash/three.min.js';

// ダブルスで相手がそろうのを待つ間にリプレイを開くと置いていかれる件（版12/19s）
const game = readFileSync(new URL('../sausage-smash/game.html', import.meta.url), 'utf8');
function section(start, end) {
  const i = game.indexOf(start), j = game.indexOf(end, i);
  assert.ok(i >= 0 && j > i, start);
  return game.slice(i, j);
}

// 4人の部屋を作った側（mkNet）。netStart は呼ばれた回数だけ数える
function room() {
  const ctx = {
    THREE, performance, PCFG: {}, PREFIX: '', Peer: class { on() {} }, cpuLv: () => 0,
    B: {}, P: Array.from({length: 4}, () => ({x: 0, z: 3, side: 1})),
    server: 0, phase: 'menu', tm: i => i & 1, shut: {position: new THREE.Vector3()},
    starts: 0, netStart() { ctx.starts++; }
  };
  ctx.window = ctx;
  runInNewContext(section('const FASTT=', "document.addEventListener('visibilitychange'"), ctx);
  const n = ctx.mkNet(true, 'local'), sent = [];
  n.multi = true;
  for (const seat of [1, 2, 3]) n.conns.push({seat, send: m => sent.push([seat, m.t])});
  return {ctx, n, sent};
}

test('部屋を作った側：今の NET でない部屋（リプレイの仮の NET に置きかわった等）は始めない', () => {
  const {ctx, n, sent} = room();
  ctx.NET = {ok: true, stub: true, started: true};
  n.go();
  assert.deepEqual(sent, []);
  assert.equal(ctx.starts, 0);
  assert.ok(!n.started);
});

test('部屋を作った側：今の NET の部屋は、3人に start を送って始める', () => {
  const {ctx, n, sent} = room();
  ctx.NET = n;
  n.go();
  assert.deepEqual(sent.map(s => s[1]), ['start', 'start', 'start']);
  assert.equal(ctx.starts, 1);
});

test('リプレイ・観戦・動画：本物の通信がある間と、相手がそろうのを待つ間は始めない', () => {
  const ctx = {};
  ctx.window = ctx;
  runInNewContext(section('const rpNg=', 'function rpStart(') + ';window.rpNg=rpNg;', ctx);
  ctx.NET = null;
  assert.equal(ctx.rpNg(), false);
  ctx.NET = {ok: true, stub: true, started: true};   // リプレイ用の仮の NET は数えない
  assert.equal(ctx.rpNg(), false);
  ctx.NET = {ok: false};   // つながる前の本物の部屋
  assert.equal(ctx.rpNg(), true);
  ctx.NET = null;
  ctx.dqGath = () => true;   // 相手がそろうのを待つ間（dqGo の後）
  assert.equal(ctx.rpNg(), true);
  ctx.dqGath = () => false;
  assert.equal(ctx.rpNg(), false);
});

test('リプレイを始める所：本物の NET を通信対戦のリプレイで置きかえない', () => {
  assert.match(section('function rpStart(', '\n'), /^function rpStart\(d,at\)\{if\(d&&d\.net&&NET&&!NET\.stub\)return false;/);
});
