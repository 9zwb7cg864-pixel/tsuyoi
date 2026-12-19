import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// 通信がとぎれた後のリプレイが生の試合とずれる件（版12/19t）：
// z（点数・サーブ権・流れ）に toServe を呼んだ回数（7つ目）を入れ、リプレイで合わせる
const game = readFileSync(new URL('../sausage-smash/game.html', import.meta.url), 'utf8');
function section(start, end) {
  const i = game.indexOf(start), j = game.indexOf(end, i);
  assert.ok(i >= 0 && j > i, start);
  return game.slice(i, j);
}

// zRec・zApply を、試合の状態だけの小さな入れ物で動かす。toServe・endPoint は呼ばれた順に数える
function court(phase = 'serve') {
  const ctx = {
    pts: [0, 0], server: 0, phase, endT: 0, B: {live: false}, P: [{sta: 1}, {sta: 1}], DBL: false, SVP: [[0, 2], [1, 3]],
    SR: {s: 7}, REC: {rv: 10, ev: [], done: false}, calls: [], updScore() {},
    endPoint(w) { ctx.calls.push('endPoint' + w); ctx.phase = 'point'; }
  };
  ctx.window = ctx;
  ctx.toServe = () => { ctx.calls.push('toServe'); ctx.svpAt = JSON.stringify(ctx.SVP); ctx.phase = 'serve'; };
  runInNewContext(section('const PHC={menu:0', '/* 入力・通信を、次の回の頭へ回す */') +
    ';window.T={zRec,zApply,get SVN(){return SVN},set SVN(v){SVN=v}};', ctx);
  return ctx;
}
const zs = c => c.REC.ev.filter(e => e[1] === 'z').map(e => [e[0], e[2][3], e[2][6]]);

test('記録：流れが serve のままの「サーブからやり直し」も z に残る（7つ目＝toServe の回数）', () => {
  const c = court();
  c.toServe(); c.T.zRec(10);   // 試合の始めのサーブ
  c.T.zRec(11);                // 何も変わらない：記録しない
  c.toServe(); c.T.zRec(20);   // 通信が戻ってやり直し（点数・流れは同じ）
  assert.deepEqual(zs(c), [[10, 1, 1], [20, 1, 2]]);
  assert.ok(c.REC.ev.every(e => e[2].length === 7));   // 1対1 はサーブの順番を入れない
});

test('ダブルス：サーブの順番（SVP）も z の8つ目に残し、リプレイは toServe の前に合わせる', () => {
  const c = court();
  c.DBL = true;
  c.toServe(); c.T.zRec(10);
  c.SVP = [[2, 0], [1, 3]]; c.T.zRec(11);   // 点数の合わせ直し（msc）で順番だけ変わった
  assert.deepEqual(c.REC.ev.filter(e => e[1] === 'z').map(e => [...e[2][7]]), [[0, 2, 1, 3], [2, 0, 1, 3]]);
  const r = court();
  r.DBL = true; r.T.SVN = 1;
  r.T.zApply([1, 5, 3, 1, 7, [1, 1, 1, 1], 2, [2, 0, 3, 1]]);
  assert.deepEqual(r.calls, ['toServe']);
  assert.equal(r.svpAt, JSON.stringify([[2, 0], [3, 1]]));
});

test('リプレイ：記録より toServe が少なければ、呼んで合わせる', () => {
  const c = court();
  c.T.SVN = 1;
  c.T.zApply([0, 0, 0, 1, 7, [1, 1], 2]);
  assert.deepEqual(c.calls, ['toServe']);
  assert.equal(c.T.SVN, 2);
  c.T.zApply([0, 0, 0, 1, 7, [1, 1], 2]);   // 同じ回数：もう呼ばない
  assert.deepEqual(c.calls, ['toServe']);
});

test('リプレイ：リプレイの方が多く呼んでいたら、回数を生の試合に合わせ直す（やり直しはしない）', () => {
  const c = court();
  c.T.SVN = 5;
  c.T.zApply([0, 0, 0, 1, 7, [1, 1], 3]);
  assert.deepEqual(c.calls, []);
  assert.equal(c.T.SVN, 3);
});

test('リプレイ：ラリー中に z が serve なら、前と同じく toServe する', () => {
  const c = court('rally');
  c.T.SVN = 2;
  c.T.zApply([0, 0, 0, 1, 7, [1, 1], 3]);
  assert.deepEqual(c.calls, ['toServe']);
  assert.equal(c.T.SVN, 3);
});

test('リプレイ：回数の無い前の版の記録は、サーブ待ちの間に点数かサーブ権が変わった時だけやり直す', () => {
  const c = court();
  c.T.zApply([0, 0, 0, 1, 7, [1, 1]]);   // 何も変わらない
  assert.deepEqual(c.calls, []);
  c.T.zApply([1, 0, 0, 1, 7, [1, 1]]);   // サーブ待ちのまま点数の合わせ直し（sc）
  assert.deepEqual(c.calls, ['toServe']);
  c.T.zApply([1, 0, 1, 1, 7, [1, 1]]);   // サーブ権だけ変わった
  assert.deepEqual(c.calls, ['toServe', 'toServe']);
  assert.deepEqual([c.pts, c.server], [[1, 0], 1]);
});

test('リプレイ：点が入った z は、いつもの点の流れ（endPoint）で入れる', () => {
  const c = court('rally');
  c.T.SVN = 1;
  c.T.zApply([1, 0, 0, 3, 7, [1, 1], 1]);
  assert.deepEqual(c.calls, ['endPoint0']);
  assert.equal(c.phase, 'point');
});

test('通信が戻ってサーブからやり直したコマは h の 3、リプレイはそのコマの計算の前にやり直す', () => {
  assert.equal((game.match(/toServe\(\);window\.__stSk=3;/g) || []).length, 2);   // 1対1・ダブルスの部屋を作った側
  assert.match(game, /if\(RP&&RP\.fz===3\)\{RP\.fz=0;try\{toServe\(\);\}catch\(e\)\{\}\}/);
});
