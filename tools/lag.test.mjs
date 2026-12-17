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
