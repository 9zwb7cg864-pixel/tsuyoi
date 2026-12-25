// node --test ss-app/scripts/iap.test.mjs。ゲーム本体のスクリプトを、通信・時刻・iOS を模擬して実行する。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const game = readFileSync(new URL("../../sausage-smash/game.html", import.meta.url), "utf8");
function section(title, end) {
  const start = game.indexOf("/* ===== " + title);
  const last = game.indexOf("\n})();", game.indexOf(end, start));
  assert.ok(start >= 0 && last > start);
  return new vm.Script(game.slice(start, last + 6), { filename: "game.html" });
}
const shop = section("ショップ・ジェム", "window.__spDbg=");
const pass = section("バトルパス・毎日", "window.__bpDbg=");
const item = { state: "ok", jws: "test-proof", tid: "1" };
const flush = () => new Promise(resolve => setImmediate(resolve));

async function fixture(native = true) {
  const events = [], messages = [], timers = new Map(), listeners = {}, intervals = {};
  let now = Date.parse("2026-12-17T00:00:00Z"), seq = 0;
  const account = { id: "A", age: "adult", gem: 60, rs: 1, bpu: 0 };
  const appAccountToken = crypto.randomUUID();
  const mock = {
    me: () => ({ ...account }),
    iapchk: () => ({ ok: 1, appAccountToken }),
    purchase: () => item,
    iap: () => ({ ...account, bpu: 1, iap: 1 }),
    pending: () => ({ list: [] }),
    products: ({ ids }) => ({ products: ids.map(id => ({ id, price: "¥960" })) })
  };
  function invoke(key, arg) {
    events.push(key);
    return mock[key]?.(arg) || {};
  }
  const el = () => ({ style: {}, appendChild() {}, addEventListener() {} });
  const toast = el();
  Object.defineProperty(toast, "textContent", { set: value => messages.push(value) });
  const listen = (type, fn) => (listeners[type] ||= []).push(fn);
  const ctx = vm.createContext({
    console, crypto, PRF: {}, RKD: [], pfSave() {},
    Date: class extends Date { static now() { return now; } },
    location: { hostname: "localhost", search: "" }, navigator: { userAgent: "" },
    document: {
      createElement: el, head: el(), body: el(), visibilityState: "visible",
      getElementById: id => id === "spT" ? toast : null, querySelector: () => null,
      querySelectorAll: () => [], addEventListener: listen
    },
    localStorage: { getItem: key => key === "ss-acct" ? '{"id":"A"}' : null, setItem() {} },
    sessionStorage: { getItem: () => null, setItem() {} },
    addEventListener: listen, setInterval(fn) { intervals[fn.name] = fn; }, clearInterval() {},
    setTimeout(fn, delay) {
      // ホーム画面のマウントと描画用タイマーは対象外。
      if (delay < 1000) return;
      timers.set(++seq, { fn, at: now + delay });
      return seq;
    },
    clearTimeout: id => timers.delete(id),
    async fetch(url, opts) {
      const result = await invoke(url.split("/").pop(), JSON.parse(opts.body));
      return { status: result.err ? 409 : 200, json: async () => result };
    },
    Capacitor: { isNativePlatform: () => native, nativePromise: async (_, key, arg) => invoke(key, arg) }
  });
  ctx.window = ctx;
  shop.runInContext(ctx);
  pass.runInContext(ctx);
  await ctx.__spDbg.refresh();
  events.length = 0;
  async function fire(type) { for (const fn of listeners[type]) fn(); await flush(); }
  async function advance(ms) {
    const end = now + ms;
    while (true) {
      const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      now = next[1].at;
      timers.delete(next[0]);
      next[1].fn();
      await flush();
    }
    now = end;
  }
  const count = key => events.filter(e => e === key).length;
  return { ctx, mock, account, events, messages, count, fire, advance, appAccountToken, intervals };
}

test("購入済みならパス画面から1回だけ読み直し、購入しない", async () => {
  const f = await fixture();
  f.mock.iapchk = () => ({ err: "already" });
  f.account.bpu = 1;
  f.ctx.bpUpBuy();
  await flush();
  assert.deepEqual(f.events, ["iapchk", "me"]);
  assert.equal(f.ctx.__spDbg.W.bpu, 1);
});

test("購入済みの読み直し失敗を案内し、古い値で成功にしない", async () => {
  const f = await fixture();
  f.mock.iapchk = () => ({ err: "already" });
  f.mock.me = () => { throw Error("offline"); };
  assert.equal(await f.ctx.ssIapBuy("bp960"), false);
  assert.match(f.messages.at(-1), /もう一度/);
});

test("購入前に送った me が付与後に届いても残高とパスを戻さない", async () => {
  const f = await fixture(), slow = Promise.withResolvers();
  f.mock.me = () => slow.promise;
  const old = f.ctx.__spDbg.refresh();
  let purchaseToken;
  f.mock.purchase = opts => { purchaseToken = opts.appAccountToken; return item; };
  assert.equal(await f.ctx.ssIapBuy("bp960"), true);
  assert.equal(purchaseToken, f.appAccountToken);
  slow.resolve({ ...f.account, gem: 0, cwg: 1 });
  await old;
  assert.equal(f.ctx.__spDbg.W.bpu, 1);
  assert.equal(f.ctx.__spDbg.W.gem, 60);
});

test("復帰時は me を待ち、更新通知が重なっても同じ取引の付与後に1回だけ終了", async () => {
  const f = await fixture(), me = Promise.withResolvers(), give = Promise.withResolvers();
  f.mock.me = () => me.promise;
  f.mock.pending = () => ({ list: [item, item] });
  f.mock.iap = () => give.promise;
  await f.fire("visibilitychange");
  await f.fire("ssIapUpdate");
  assert.equal(f.count("pending"), 0);
  me.resolve({ ...f.account });
  await flush();
  assert.equal(f.count("iap"), 1);
  assert.equal(await f.ctx.ssIapBuy("bp960"), false);
  assert.equal(f.count("purchase"), 0);
  assert.equal(f.count("finish"), 0);
  give.resolve({ ...f.account, iap: 1, bpu: 1, dup: 1 });
  await flush();
  assert.equal(f.count("finish"), 1);
  assert.equal(f.count("iap"), 1);
  assert.equal(f.ctx.__spDbg.W.bpu, 1);
});

test("30秒以内の復帰は残り時間後に再確認。長い確認中も重ねない", async () => {
  const f = await fixture(), slow = Promise.withResolvers();
  await f.advance(6000);
  await f.advance(10000);
  await f.fire("visibilitychange");
  f.mock.pending = () => slow.promise;
  await f.advance(19999);
  assert.equal(f.count("pending"), 1);
  await f.advance(1);
  assert.equal(f.count("pending"), 2);
  await f.advance(31000);
  await f.fire("ssIapUpdate");
  assert.equal(f.count("pending"), 2);
  f.mock.pending = () => ({ list: [] });
  slow.resolve({ list: [] });
  await flush();
  assert.equal(f.count("pending"), 3);
});

test("購入中に届いた通知では確認時刻を消費せず、承認待ちに移ると確認する", async () => {
  const f = await fixture(), slow = Promise.withResolvers();
  f.mock.purchase = () => slow.promise;
  const buy = f.ctx.ssIapBuy("bp960");
  await f.fire("ssIapUpdate");
  await f.advance(8000);
  assert.equal(f.count("pending"), 0);
  f.mock.pending = () => ({ list: [item] });
  slow.resolve({ state: "pending" });
  await buy;
  await flush();
  assert.equal(f.count("pending"), 1);
  assert.equal(f.count("finish"), 1);
});

test("保留・別アカウント・通信失敗を区別し、未付与の取引を終了しない", async () => {
  for (const [reply, message] of [
    [{ err: "limit", held: 1 }, /お問い合わせ/],
    [{ err: "account" }, /購入したアカウント/],
    [null, /通信が戻る/]
  ]) {
    const f = await fixture();
    f.mock.iap = () => { if (!reply) throw Error("offline"); return reply; };
    assert.equal(await f.ctx.ssIapBuy("bp960"), false);
    assert.match(f.messages.at(-1), message);
    assert.equal(f.count("finish"), 0);
  }
});

test("不足した商品だけを再取得して先に届いた値段も残す", async () => {
  const f = await fixture(), requests = [];
  f.mock.products = ({ ids }) => {
    requests.push([...ids]);
    return { products: ids.filter(id => requests.length > 1 || !id.endsWith("bp960")).map(id => ({ id, price: "¥960" })) };
  };
  await f.advance(16000);
  assert.equal(requests[0].length, 7);
  assert.deepEqual(requests[1], ["com.sausagesmash.game.bp960"]);
  assert.equal(Object.keys(f.ctx.__iapP).length, 7);
});

test("特典を受け取った後に古い srack が返っても本数と次の購入を戻さない", async () => {
  const f = await fixture(), ack = Promise.withResolvers();
  f.ctx.RKD[91] = { r: "SR", id: 91 };
  const gift = { srGift: { id: "91", count: 1 }, srNotice: 1, gear: { rk: ["91"] } };
  f.mock.srack = () => ack.promise;
  f.mock.iap = () => ({ ...f.account, ...gift, iap: 1, gem: 740 });
  await f.ctx.ssIapBuy("p1220");
  f.mock.iap = () => ({ ...f.account, ...gift, iap: 1, gem: 740, bpu: 1 });
  f.mock.purchase = () => ({ ...item, tid: "2" });
  await f.ctx.ssIapBuy("bp960");
  ack.resolve({ ...f.account, srNotice: 0 });
  await flush();
  assert.equal(f.count("srack"), 1);
  assert.equal(f.ctx.PRF.rk.own[91], 1);
  assert.equal(f.ctx.__spDbg.W.bpu, 1);
});

test("通信失敗で再送した取引の保留は案内し、付与済みを確認するまで終了しない", async () => {
  const f = await fixture();
  f.mock.pending = () => ({ list: [item] });
  f.mock.iap = () => { throw Error("offline"); };
  await f.advance(6000);
  assert.match(f.messages.at(-1), /通信が戻る/);
  f.mock.iap = () => ({ err: "already", held: 1 });
  await f.advance(30000);
  assert.match(f.messages.at(-1), /お問い合わせ/);
  assert.equal(f.count("finish"), 0);
  f.mock.iap = () => ({ ...f.account, iap: 1, dup: 1, bpu: 1 });
  await f.fire("ssIapUpdate");
  await f.advance(30000);
  assert.equal(f.count("finish"), 1);
  assert.equal(f.ctx.__spDbg.W.bpu, 1);
});

// 実際のビルド画面とショップのクリック処理を、必要な要素だけ用意して試す。
async function screens(native = true) {
  const f = await fixture(native), { ctx } = f;
  class Node {
    style = {};
    dataset = {};
    classList = { contains: () => true };
    appendChild(child) { nodes[child.id] = child; child.parentNode = this; }
    addEventListener(type, fn) { this[type] = fn; }
    querySelector() { return null; }
  }
  const nodes = { gM: new Node(), vY: { parentNode: new Node() }, spMi: new Node(), spM: new Node(), spT: ctx.document.getElementById("spT") };
  const del = new Node();
  ctx.Node = Node;
  ctx.document.createElement = () => new Node();
  ctx.document.getElementById = id => nodes[id];
  ctx.document.querySelector = selector => selector === '[data-k="delGo"]' ? del : null;
  ctx.localStorage.clear = () => f.events.push("clear");
  ctx.open = () => f.events.push("open");
  f.account.xc = "test";
  await ctx.__spDbg.refresh();
  function pick() {
    f.intervals.chSlot();
    nodes.gCh.click({ stopPropagation() {} });
    return nodes.spMi.innerHTML;
  }
  async function click(k) {
    nodes.vSp.click({ target: { closest: () => ({ dataset: { k } }) }, stopPropagation() {} });
    await flush();
    return nodes.spMi.innerHTML;
  }
  return { ...f, pick, click, html: () => nodes.spMi.innerHTML };
}

test("アプリでは未取得なら300ジェム。古い投稿ボタンの操作も無効で、取得済みなら使える", async () => {
  const f = await screens();
  const cards = f.pick();
  assert.doesNotMatch(cards, /𝕏|xco/);
  assert.match(cards, /data-k="cd:frank"[^]*?300/);
  assert.match(await f.click("cd:frank"), /data-k="ch:frank"[^]*?300 で買う/);
  const before = f.html();
  for (const k of ["xco", "xs", "xp", "xv", "portal"]) assert.equal(await f.click(k), before);
  for (const op of ["xclaim", "xshare"]) assert.equal((await f.ctx.__spDbg.call(op)).err, "forbidden");
  assert.equal(f.count("open") + f.count("xclaim") + f.count("xshare"), 0);
  assert.equal(f.ctx.location.href, undefined);
  f.account.chars = ["frank"];
  await f.ctx.__spDbg.refresh();
  assert.match(f.pick(), /data-k="use:frank"/);
});

test("ウェブでは投稿と半額の案内を維持。アプリの特商法・返金・解約はアプリ用", async () => {
  for (const app of [false, true]) {
    const f = await screens(app), cards = f.pick();
    if (!app) {
      assert.match(cards, /data-k="xco"[^]*?𝕏で無料/);
      assert.match(await f.click("xco"), /data-k="xs"/);
    }
    const law = await f.click("law");
    assert.match(law, /お客様都合[^]*商品(?:が届かない|未着)[^]*二重決済[^]*販売対象外[^]*Appleに返金を申請/);
    if (app) {
      assert.doesNotMatch(law, /Stripe|960円|半額|支払い方法の変更/);
      assert.match(law, /App Store[^]*ブラウザ版ですべての月パスを解約/);
    }
    else assert.match(law, /960円[^]*未受け取り[^]*インドネシア・タイ[^]*ブラウザ版のジェムと月パスだけが半額[^]*バトルパスのアップグレードは960円[^]*保留/);
  }
});

test("解約するまで削除の確認に進まず、アプリでは外部決済のボタンを出さない", async () => {
  for (const app of [false, true]) {
    const f = await screens(app);
    f.account.pass = true;   // 旧サーバーの応答
    await f.ctx.__spDbg.refresh();
    f.ctx.ssDel();
    assert.match(f.html(), /月パスの解約が先に必要です/);
    assert.doesNotMatch(f.html(), /delGo/);
    assert.equal(f.html().includes('data-k="portal"'), !app);
    if (app) assert.match(f.html(), /ブラウザ版ですべての月パスを解約/);
    f.mock.passcheck = () => ({ err: "pass" });
    assert.doesNotMatch(await f.click("delCheck"), /data-k="delGo"/);
    f.mock.passcheck = () => ({ ok: 1 });
    f.account.passCancel = true;
    f.account.passRenewing = false;
    assert.match(await f.click("delCheck"), /data-k="delGo"/);
    assert.equal(f.count("adel"), 0);
    f.mock.adel = () => ({ ok: 1 });
    await f.click("delGo");
    await f.click("delGo");
    assert.equal(f.count("adel"), 1);
    assert.equal(f.count("clear"), 1);
    assert.ok(f.messages.includes("アカウントを削除しました"));
  }
});

test("画面表示後に購読が始まった場合と認証失敗時は端末のデータを消さない", async () => {
  for (const err of ["pass", "auth", "verify", "gone"]) {
    const f = await screens();
    f.ctx.ssDel();
    f.mock.adel = () => ({ err });
    await f.click("delGo");
    await f.click("delGo");
    if (err === "pass") assert.match(f.html(), /月パスの解約が先に必要です/);
    else assert.match(f.html(), /アカウントを確認できません。端末のデータは消していません/);
    assert.equal(f.count("adel"), 1);
    assert.equal(f.count("clear"), 0);
    assert.equal(f.count("del"), 0);
  }
});

test("不明な応答、通信失敗、別タブのアカウント変更では端末のデータを残す", async () => {
  for (const mode of ["empty", "offline", "error", "switch"]) {
    const f = await screens();
    f.ctx.ssDel();
    f.ctx.fetch = async () => {
      if (mode === "offline") throw Error("offline");
      if (mode === "switch") f.ctx.localStorage.getItem = () => '{"id":"B"}';
      return { status: mode === "error" ? 500 : 200, json: async () => mode === "empty" ? {} : { ok: 1 } };
    };
    await f.click("delGo");
    await f.click("delGo");
    assert.equal(f.count("clear") + f.count("del"), 0);
    assert.ok(!f.messages.includes("アカウントを削除しました"));
    assert.match(f.html(), /端末のデータは消していません/);
  }
});
