// ゲームのルール部分（画面とは切り離してある。両方の端末で同じ手順を再生すれば同じ結果になる）
// 第2版：攻撃力・体力なし。カードは「技」と「装置」だけ。勝利条件も自分で作る。
(function (G) {
  const HAND = 4, MAXHAND = 7, ENERGY = 3, SLOTS = 3, FUSE = 1, FUSE_DECK = 1, DECK = 8, MAXLIFE = 35, MAXPLAY = 12, MAXTURN = 60;
  const TRIG = {
    cast: "", set: "置いたとき", ts: "自分のターン開始時", te: "自分のターン終了時", waza: "自分が技を使うたび",
    owaza: "相手が技を使うたび", hurt: "自分がダメージを受けるたび", dev: "自分が他の装置を置くたび", broken: "壊されたとき",
    xw: "相手が技を使ったとき", xd: "相手が装置を置いたとき", xh: "相手からダメージを受けたとき",
  };
  const TM = { cast: 1, set: 1, ts: 2.6, te: 2.6, waza: 2.6, owaza: 1.6, hurt: 1.6, dev: 0.9, broken: 0.6, xw: 0.8, xd: 0.8, xh: 0.8 };
  const REPEAT_TR = ["ts", "te", "waza", "owaza", "hurt", "dev"];
  const DEV_TR = ["set", "ts", "te", "waza", "owaza", "hurt", "dev", "broken"];
  const FUSE_TR = ["xw", "xd", "xh"]; // 伏せカードは相手のターン中に1回だけ発動する
  const COND = {
    combo: { label: n => `このターンにカードを${n}枚以上使っている`, ns: [2, 3, 4], m: [0.8, 0.6, 0.5] },
    devs:  { label: n => `自分の装置が${n}個以上ある`, ns: [1, 2, 3], m: [0.85, 0.7, 0.55] },
    low:   { label: n => `自分のライフが${n}以下`, ns: [7, 4], m: [0.7, 0.5] },
    marks: { label: n => `自分の印が${n}個以上`, ns: [3, 6], m: [0.8, 0.6] },
    behind:{ label: () => `相手のライフが自分より多い`, ns: [1], m: [0.75] },
    ocombo:{ label: n => `相手がこのターンにカードを${n}枚以上使っている`, ns: [2, 3], m: [0.85, 0.7] },
  };
  // 効果の種類。w は1あたりの重さ（マイナスはデメリット＝安くなる）
  const KINDS = {
    dmg:     { label: "ダメージ", n: [1, 8], v: 1, w: 0.5 },
    heal:    { label: "回復", n: [1, 8], v: 1, w: 0.55 },
    shield:  { label: "シールド", n: [1, 10], v: 1, w: 0.35 },
    draw:    { label: "ドロー", n: [1, 2], w: 0.9 },
    energy:  { label: "エネルギー", n: [1, 2], w: 1 },
    discard: { label: "相手の手札を捨てる", n: [1, 2], w: 1 },
    break:   { label: "装置を壊す", n: null, tg: { pick: 1.3, rand: 1 } },
    mark:    { label: "印を得る", n: [1, 4], v: 1, w: 0.5 },
    unmark:  { label: "相手の印を消す", n: [1, 4], w: 0.4 },
    pain:    { label: "自分にダメージ", n: [1, 5], w: -0.35 },
    echo:    { label: "反響（次の技を2回発動）", n: null, w: 1.4 },
    recall:  { label: "捨て札から拾う", n: null, w: 0.8 },
    sweep:   { label: "伏せカードを壊す", n: null, w: 0.8 },
    negate:  { label: "打ち消す（伏せ専用）", n: null, w: 1.7 },
    reflect: { label: "跳ね返す（伏せ専用）", n: null, w: 1.4 },
  };
  const VARS = {
    played: { label: "このターンに使ったカードの数", ev: 2 }, devs: { label: "自分の装置の数", ev: 1.8 },
    marks: { label: "自分の印の数", ev: 3 }, lost: { label: "失ったライフ÷3", ev: 2 },
  };
  // 勝利条件：自分のターン開始時に満たしていれば勝ち。ns は やさしい→むずかしい
  const WINS = {
    life:   { label: n => `自分のライフが${n}以上`, ns: [27, 30, 33] },
    marks:  { label: n => `印が${n}個以上`, ns: [15, 18, 21] },
    waza:   { label: n => `この対戦で技を${n}回使った`, ns: [18, 22, 26] },
    shield: { label: n => `シールドが${n}以上`, ns: [8, 11, 14] },
    broke:  { label: n => `相手の装置を合計${n}個壊した`, ns: [3, 4, 5] },
    devs:   { label: n => `装置3つを保ったまま、自分のターンを${n}回続けて迎える`, ns: [4, 5, 6] },
  };
  const TIER_LIFE = [16, 18, 20], NOWIN_LIFE = 20;
  function winTier(w) { return w ? (WINS[w.k].only != null ? WINS[w.k].only : WINS[w.k].ns.indexOf(w.n)) : -1; }
  function startLife(w) { return w ? TIER_LIFE[winTier(w)] : NOWIN_LIFE; }
  function winText(w) { return w ? WINS[w.k].label(w.n) : "なし"; }
  function validWin(w) { return w == null || (w && WINS[w.k] && (WINS[w.k].only != null ? w.n === 3 : WINS[w.k].ns.includes(w.n))); }

  function fxPts(f) {
    const K = KINDS[f.k]; let p;
    if (f.k === "break") p = K.tg[f.t]; else if (!K.n) p = K.w;
    else p = K.w * (f.v ? Math.min(VARS[f.v].ev, K.n[1]) : f.n);
    p *= TM[f.tr];
    if (REPEAT_TR.includes(f.tr) && (f.k === "break" || f.k === "discard")) p *= 2; // 何度も相手の邪魔をする効果は倍の値段
    if (f.cd) p *= COND[f.cd].m[COND[f.cd].ns.indexOf(f.cn)];
    return p;
  }
  function cost(c) {
    let pos = 0, neg = 0;
    for (const f of c.fx || []) { const p = fxPts(f); if (p >= 0) pos += p; else neg += p; }
    return Math.max(1, Math.ceil(pos + Math.max(-1, neg) - 0.25));
  }
  function fxText(f) {
    const N = f.v ? "X" : f.n; let s = "";
    switch (f.k) {
      case "dmg": s = `相手に${N}ダメージ`; break;
      case "heal": s = `ライフを${N}回復`; break;
      case "shield": s = `シールドを${N}得る`; break;
      case "draw": s = `カードを${N}枚引く`; break;
      case "energy": s = `エネルギーを${N}得る`; break;
      case "discard": s = `相手の手札をランダムに${N}枚捨てさせる`; break;
      case "break": s = f.t === "pick" ? "選んだ相手の装置を壊す" : "相手の装置をランダムに1つ壊す"; break;
      case "mark": s = `印を${N}個得る`; break;
      case "unmark": s = `相手の印を${N}個消す`; break;
      case "pain": s = `自分に${N}ダメージ`; break;
      case "echo": s = "次に使う技を2回発動する"; break;
      case "recall": s = "捨て札からランダムに1枚拾う"; break;
      case "sweep": s = "相手の伏せカードをランダムに1枚壊す"; break;
      case "negate": s = f.tr === "xd" ? "その装置を打ち消す" : "その技を打ち消す"; break;
      case "reflect": s = "そのダメージを相手に跳ね返す"; break;
    }
    if (f.v) s += `（X＝${VARS[f.v].label}）`;
    return s;
  }
  function fxLine(f) { return (TRIG[f.tr] ? TRIG[f.tr] + "：" : "") + (f.cd ? COND[f.cd].label(f.cn) + "なら、" : "") + fxText(f); }
  function cardText(c) { return (c.fx || []).map(fxLine); }
  function needPick(c) { return (c.fx || []).some(f => f.k === "break" && f.t === "pick" && (f.tr === "cast" || f.tr === "set")); }
  function validate(c) {
    if (!c || typeof c !== "object") return "カードが壊れています";
    const name = String(c.name || "").trim();
    if (!name) return "名前を入れてください";
    if (name.length > 12) return "名前は12文字まで";
    if (c.type !== "waza" && c.type !== "dev" && c.type !== "fuse") return "種類が不正です";
    if (c.img != null && c.img !== "" && !/^[0-9a-z]{1,12}$/.test(String(c.img))) return "画像が不正です";
    const fx = c.fx;
    if (!Array.isArray(fx) || !fx.length) return "効果を1つ以上入れてください";
    if (fx.length > 2) return "効果は2つまで";
    for (const f of fx) {
      if (!f || typeof f !== "object") return "効果が不正です";
      const K = KINDS[f.k]; if (!K) return "効果が不正です";
      if (c.type === "waza" ? f.tr !== "cast" : !(c.type === "dev" ? DEV_TR : FUSE_TR).includes(f.tr)) return "タイミングが不正です";
      if (c.type === "fuse" && f.k === "dmg") return "伏せカードにダメージは入れられません";
      if (f.k === "negate" && f.tr !== "xw" && f.tr !== "xd") return "「打ち消す」は、相手が技を使ったとき・装置を置いたときの伏せカードだけ";
      if (f.k === "reflect" && f.tr !== "xh") return "「跳ね返す」は、ダメージを受けたときの伏せカードだけ";
      if (f.k === "break") { if (!(f.t in K.tg)) return "対象が不正です"; if (f.t === "pick" && f.tr !== "cast" && f.tr !== "set") return "「選んだ装置」は技か、置いたときだけ"; }
      if (f.v) { if (!K.v || !VARS[f.v]) return "数の決め方が不正です"; }
      else if (K.n && !(Number.isInteger(f.n) && f.n >= K.n[0] && f.n <= K.n[1])) return `${K.label}の数は${K.n[0]}〜${K.n[1]}`;
      if (f.cd) { if (!COND[f.cd] || !COND[f.cd].ns.includes(f.cn)) return "条件が不正です"; }
    }
    const pairs = fx.map(f => f.tr + "|" + f.k);
    if (new Set(pairs).size !== pairs.length) return "1枚のカードに、同じタイミングの同じ効果は1つまで";
    if (cost(c) > 3) return "強すぎます（コストが3を超えました）";
    return null;
  }
  // 能力が同じかどうか：名前は見ずに、種類と効果だけで比べる
  function abilityKey(c) {
    const o = clean(c);
    return o.type + "|" + JSON.stringify(o.fx.map(f => [f.tr, f.cd, f.cn, f.k, f.t, f.n, f.v]));
  }
  function clean(c) {
    return {
      id: String(c.id || ""), name: String(c.name).trim().slice(0, 12), type: c.type, img: /^[0-9a-z]{1,12}$/.test(String(c.img || "")) ? String(c.img) : "",
      fx: (c.fx || []).map(f => ({ tr: f.tr, cd: f.cd || "", cn: f.cd ? f.cn : 0, k: f.k, t: f.k === "break" ? f.t : "", n: KINDS[f.k].n && !f.v ? f.n : 0, v: f.v || "" })),
    };
  }

  // ---- 乱数（同じ種なら同じ結果） ----
  function rnd(s) { let t = (s.rs = (s.rs + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function ri(s, n) { return Math.floor(rnd(s) * n); }
  function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = ri(s, i + 1); [a[i], a[j]] = [a[j], a[i]]; } }
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function log(s, t) { if (s.sim) return; s.log.push(t); if (s.log.length > 60) s.log.shift(); }
  // 画面で1つずつ見せるための出来事。その時点の盤面も一緒に残す
  let SRC = null;
  function ev(s, o) { if (s.sim) return; o.st = JSON.stringify(s, (k, v) => (k === "ev" || k === "log" ? undefined : v)); s.ev.push(o); }

  function newGame(seed, names, decks, wins) {
    const s = { rs: seed >>> 0, turn: 0, uid: 1, p: [], log: [], ev: [], win: null, winBy: "", n: 0, cur: 0, ch: 0 };
    for (let i = 0; i < 2; i++) {
      const deck = decks[i].map(c => clean(c)); shuffle(s, deck);
      const w = wins && wins[i] ? { k: wins[i].k, n: wins[i].n } : null;
      s.p.push({ name: names[i], life: startLife(w), shield: 0, energy: 0, deck, hand: [], disc: [], devs: [], fuse: [], marks: 0, wazaTotal: 0, brokeTotal: 0, played: 0, used: [], echo: 0, tn: 0, hold: 0, wc: w });
    }
    s.cur = rnd(s) < 0.5 ? 0 : 1;
    draw(s, s.cur, HAND); draw(s, 1 - s.cur, HAND + 1);
    log(s, `${s.p[s.cur].name}の先攻`);
    startTurn(s);
    return s;
  }
  function metric(p, k) { return k === "life" ? p.life : k === "marks" ? p.marks : k === "waza" ? p.wazaTotal : k === "shield" ? p.shield : k === "broke" ? p.brokeTotal : k === "devs" ? p.hold : 0; }
  function progress(p) { return p.wc ? [metric(p, p.wc.k), p.wc.n] : null; }
  function draw(s, i, n) {
    const p = s.p[i];
    for (let k = 0; k < n; k++) {
      if (p.hand.length >= MAXHAND) return;
      if (!p.deck.length) { if (!p.disc.length) return; p.deck = p.disc; p.disc = []; shuffle(s, p.deck); }
      p.hand.push(p.deck.pop());
    }
  }
  function fire(s, i, tr, filter) {
    for (const d of s.p[i].devs.slice()) {
      if (!s.p[i].devs.includes(d)) continue;
      for (const f of d.fx) if (f.tr === tr && (!filter || filter(d))) runFx(s, i, f, { dev: d });
    }
  }
  // 伏せカード：持ち主の相手のターン中だけ発動。発動したら捨て札へ
  function traps(s, owner, tr) {
    const o = s.p[owner], res = { negate: false, reflect: false };
    if (s.cur === owner) return res;
    for (const t of o.fuse.slice()) {
      const ctx = {};
      if (!o.fuse.includes(t) || !t.fx.some(f => f.tr === tr && condOK(s, owner, f, ctx))) continue;
      o.fuse.splice(o.fuse.indexOf(t), 1); o.disc.push(t.card);
      log(s, `${o.name}の伏せカード「${t.name}」が発動！`); ev(s, { t: "trap", who: owner, card: t.card });
      for (const f of t.fx) {
        if (f.tr !== tr || !condOK(s, owner, f, ctx)) continue;
        if (f.k === "negate") res.negate = true; else if (f.k === "reflect") res.reflect = true; else runFx(s, owner, f, ctx);
      }
    }
    return res;
  }
  function dmgP(s, i, n) {
    const p = s.p[i]; if (n <= 0) return;
    const b = Math.min(p.shield, n); p.shield -= b; const r = n - b;
    if (b) log(s, `${p.name}のシールドが${b}防いだ`);
    const from = SRC;
    if (r > 0) {
      if (!s.inRef) {
        s.inRef = true; const t = traps(s, i, "xh"); s.inRef = false;
        if (t.reflect) { log(s, `ダメージが跳ね返された`); ev(s, { t: "stamp", text: "跳ね返し" }); s.inRef = true; SRC = { who: i, uid: null }; dmgP(s, 1 - i, r); SRC = from; s.inRef = false; return; }
      }
      p.life -= r; log(s, `${p.name}に${r}ダメージ`); ev(s, { t: "dmg", to: i, n: r, from });
      if (!s.inHurt) { s.inHurt = true; fire(s, i, "hurt"); s.inHurt = false; }
    } else ev(s, { t: "dmg", to: i, n: 0, from });
  }
  function breakDev(s, owner, d, by) {
    const o = s.p[owner]; const j = o.devs.indexOf(d); if (j < 0) return;
    ev(s, { t: "break", uid: d.uid });
    o.devs.splice(j, 1); o.disc.push(d.card); s.p[by].brokeTotal++;
    log(s, `${o.name}の「${d.name}」が壊れた`);
    for (const f of d.fx) if (f.tr === "broken") runFx(s, owner, f, { dev: d });
  }
  function count(s, i, v) {
    const p = s.p[i];
    return v === "played" ? p.played : v === "devs" ? p.devs.length : v === "marks" ? p.marks : v === "lost" ? Math.floor(Math.max(0, startLife(p.wc) - p.life) / 3) : 0;
  }
  function condOK(s, i, f, ctx) {
    if (!f.cd) return true;
    const p = s.p[i], n = f.cn;
    switch (f.cd) {
      case "combo": return p.played >= n;
      case "devs": return p.devs.length >= n;
      case "low": return p.life <= n;
      case "marks": return p.marks >= n;
      case "behind": return s.p[1 - i].life > p.life;
      case "ocombo": return s.p[1 - i].played >= n;
    }
    return false;
  }
  function runFx(s, i, f, ctx) {
    if (++s.ch > 60) return; // 無限ループ止め
    if (!condOK(s, i, f, ctx)) return;
    const me = s.p[i], en = s.p[1 - i], K = KINDS[f.k];
    const n = f.v ? Math.min(K.n[1], count(s, i, f.v)) : f.n;
    if (K.n && n <= 0) return;
    const live = ctx.dev && me.devs.includes(ctx.dev), keep = SRC;
    SRC = { who: i, uid: live ? ctx.dev.uid : null };
    if (live) ev(s, { t: "dev", uid: ctx.dev.uid });
    const num = (to, text) => ev(s, { t: "num", to, text });
    switch (f.k) {
      case "dmg": dmgP(s, 1 - i, n); break;
      case "heal": me.life = Math.min(MAXLIFE, me.life + n); log(s, `${me.name}が${n}回復`); num(i, "回復+" + n); break;
      case "shield": me.shield = Math.min(20, me.shield + n); log(s, `${me.name}がシールド${n}`); num(i, "盾+" + n); break;
      case "draw": draw(s, i, n); log(s, `${me.name}が${n}枚引いた`); num(i, "ドロー" + n); break;
      case "energy": me.energy += n; log(s, `${me.name}がエネルギー${n}`); num(i, "力+" + n); break;
      case "discard":
        for (let k = 0; k < n && en.hand.length; k++) { const c = en.hand.splice(ri(s, en.hand.length), 1)[0]; en.disc.push(c); log(s, `${en.name}の「${c.name}」が捨てられた`); num(1 - i, "手札破壊"); }
        break;
      case "break": {
        const d = f.t === "pick" ? en.devs.find(x => x.uid === ctx.tg) : en.devs[ri(s, en.devs.length || 1)];
        if (d) breakDev(s, 1 - i, d, i); break;
      }
      case "mark": me.marks = Math.min(25, me.marks + n); log(s, `${me.name}が印を${n}個得た`); num(i, "印+" + n); break;
      case "unmark": en.marks = Math.max(0, en.marks - n); log(s, `${en.name}の印が${n}個消えた`); num(1 - i, "印-" + n); break;
      case "pain": dmgP(s, i, n); break;
      case "echo": me.echo = 1; log(s, `${me.name}の次の技は2回発動`); num(i, "反響"); break;
      case "sweep": if (en.fuse.length) { const t = en.fuse.splice(ri(s, en.fuse.length), 1)[0]; en.disc.push(t.card); log(s, `${en.name}の伏せカード「${t.name}」が壊れた`); ev(s, { t: "trap", who: 1 - i, card: t.card, broken: true }); } break;
      case "recall": if (me.disc.length && me.hand.length < MAXHAND) { const c = me.disc.splice(ri(s, me.disc.length), 1)[0]; me.hand.push(c); log(s, `${me.name}が「${c.name}」を拾った`); num(i, "回収"); } break;
    }
    SRC = keep;
  }
  function check(s) {
    if (s.win != null) return;
    const d0 = s.p[0].life <= 0, d1 = s.p[1].life <= 0;
    if (d0 && d1) s.win = -1; else if (d0) s.win = 1; else if (d1) s.win = 0;
    if (s.win != null) { s.winBy = "life"; log(s, s.win < 0 ? "引き分け" : `${s.p[s.win].name}の勝ち！`); }
  }
  function startTurn(s) {
    const p = s.p[s.cur]; p.tn++; s.turn++;
    if (s.turn > MAXTURN) { s.win = -1; s.winBy = "time"; log(s, "決着がつかず引き分け"); return; }
    p.hold = p.devs.length >= SLOTS ? p.hold + 1 : 0; // 装置3つを保ったまま迎えたターンの数（崩れたら0に戻る）
    if (p.wc && p.tn > 1 && metric(p, p.wc.k) >= p.wc.n) { s.win = s.cur; s.winBy = "cond"; log(s, `${p.name}が勝利条件「${winText(p.wc)}」を達成！`); return; }
    p.shield = 0; p.played = 0; p.used = []; p.echo = 0;
    p.energy = Math.max(ENERGY, p.energy); // 力が4以上残っていれば、そのまま持ち越す。3以下なら3に戻る
    if (p.tn > 1) draw(s, s.cur, Math.max(0, HAND - p.hand.length));
    ev(s, { t: "turn", who: s.cur });
    fire(s, s.cur, "ts"); check(s);
  }
  function targets(s, i, c) { return needPick(c) ? s.p[1 - i].devs.map(d => d.uid) : []; }
  function canPlay(s, i, c) {
    const p = s.p[i];
    return s.win == null && s.cur === i && cost(c) <= p.energy && p.played < MAXPLAY && !(c.type === "dev" && p.devs.length >= SLOTS) && !(c.type === "fuse" && p.fuse.length >= FUSE);
  }
  // 1手を適用する。ルール違反なら何もしないで false
  function apply(s, a, who) {
    if (s.win != null || who !== s.cur || !a) return false;
    const p = s.p[who]; s.ch = 0; s.ev = []; SRC = null;
    if (a.a === "play") {
      const c = p.hand[a.h]; if (!c || !canPlay(s, who, c)) return false;
      const list = targets(s, who, c); let tg = null;
      if (list.length) { if (!list.includes(a.tg)) return false; tg = a.tg; }
      p.energy -= cost(c); p.hand.splice(a.h, 1); p.played++; p.used.push({ n: c.name, t: c.type }); // このターンに使ったカード（画面で見せる）
      if (c.type === "fuse") {
        p.fuse.push({ uid: s.uid++, name: c.name, fx: c.fx.map(f => Object.assign({}, f)), card: c });
        log(s, `${p.name}がカードを1枚伏せた`); ev(s, { t: "play", who, card: c, fuse: true });
      } else if (c.type === "waza") {
        const times = p.echo ? 2 : 1; p.echo = 0; p.wazaTotal++;
        log(s, `${p.name}が「${c.name}」を使った` + (times > 1 ? "（2回発動）" : "")); ev(s, { t: "play", who, card: c });
        const tr = traps(s, 1 - who, "xw");
        if (tr.negate) { log(s, `「${c.name}」は打ち消された`); ev(s, { t: "stamp", text: "打ち消し" }); }
        else for (let t = 0; t < times; t++) for (const f of c.fx) runFx(s, who, f, { tg });
        p.disc.push(c);
        fire(s, who, "waza");
        fire(s, 1 - who, "owaza");
      } else {
        log(s, `${p.name}が装置「${c.name}」を置いた`); ev(s, { t: "play", who, card: c });
        const tr = traps(s, 1 - who, "xd");
        if (tr.negate) { log(s, `「${c.name}」は打ち消された`); ev(s, { t: "stamp", text: "打ち消し" }); p.disc.push(c); }
        else {
          const d = { uid: s.uid++, name: c.name, fx: c.fx.map(f => Object.assign({}, f)), card: c };
          p.devs.push(d);
          for (const f of d.fx) if (f.tr === "set") runFx(s, who, f, { dev: d, tg });
          for (const o of p.devs.slice()) if (o !== d) for (const f of o.fx) if (f.tr === "dev") runFx(s, who, f, { dev: o });
        }
      }
      check(s);
    } else if (a.a === "end") {
      fire(s, who, "te"); check(s);
      if (s.win == null) { s.cur = 1 - s.cur; startTurn(s); }
    } else return false;
    s.n++;
    return true;
  }

  // ---- CPU：1手先を全部試して、一番よくなる手を選ぶ ----
  function score(s, i) {
    if (s.win === i) return 1e6; if (s.win === 1 - i) return -1e6; if (s.win === -1) return -50;
    const me = s.p[i], op = s.p[1 - i];
    const dv = p => p.devs.reduce((a, d) => a + 1.5 + cost(d.card) * 0.9, 0);
    const pg = p => { if (!p.wc) return 0; const r = Math.min(1, metric(p, p.wc.k) / p.wc.n); return r * r * 12; };
    const fz = p => p.fuse.reduce((a, t) => a + 1 + cost(t.card) * 0.9, 0);
    return fz(me) - op.fuse.length * 1.2 + (me.life - op.life) + Math.min(me.shield, 10) * 0.45 - Math.min(op.shield, 10) * 0.3 + dv(me) - dv(op) + me.hand.length * 0.1 - op.hand.length * 0.4 +
      me.energy * 0.12 + pg(me) - pg(op) + me.marks * 0.25 - op.marks * 0.2 + me.wazaTotal * 0.05 + (me.echo ? 2.2 : 0);
  }
  function cpuMove(s, i) {
    const p = s.p[i]; let best = null, bv = score(s, i) + 0.01;
    for (let h = 0; h < p.hand.length; h++) {
      const c = p.hand[h]; if (!canPlay(s, i, c)) continue;
      const ts = targets(s, i, c);
      for (const tg of ts.length ? ts : [null]) {
        const t = JSON.parse(JSON.stringify(s, (k, v) => (k === "log" ? [] : v))); t.sim = true;
        t.p[1 - i].fuse.forEach(x => (x.fx = [])); // 相手の伏せカードの中身は知らないものとして考える
        const a = { a: "play", h, tg };
        if (!apply(t, a, i)) continue;
        const v = score(t, i);
        if (v > bv) { bv = v; best = a; }
      }
    }
    return best || { a: "end" };
  }

  // ---- はじめから入っているカード ----
  const F = (tr, k, n, o = {}) => ({ tr, k, n: n || 0, t: o.t || "", v: o.v || "", cd: o.cd || "", cn: o.cn || 0 });
  const T = (id, name, tribe, fx) => ({ id, name, type: "waza", fx });
  const D = (id, name, tribe, fx) => ({ id, name, type: "dev", fx });
  const Z = (id, name, tribe, fx) => ({ id, name, type: "fuse", fx });
  const STARTER = [
    T("s01", "小火", "炎", [F("cast", "dmg", 2)]),
    T("s02", "火球", "炎", [F("cast", "dmg", 3)]),
    T("s03", "連撃", "炎", [F("cast", "dmg", 0, { v: "played" })]),
    T("s04", "身構え", "守", [F("cast", "shield", 3)]),
    T("s05", "治療", "守", [F("cast", "heal", 3)]),
    T("s06", "大治療", "守", [F("cast", "heal", 5)]),
    T("s07", "ひらめき", "", [F("cast", "draw", 2)]),
    T("s08", "加速", "", [F("cast", "energy", 2, { cd: "combo", cn: 3 })]),
    T("s09", "妨害", "", [F("cast", "discard", 1)]),
    T("s10", "分解", "", [F("cast", "break", 0, { t: "pick" })]),
    T("s11", "反響", "", [F("cast", "echo", 0)]),
    T("s12", "刻印", "印", [F("cast", "mark", 2)]),
    T("s13", "印の解放", "印", [F("cast", "dmg", 0, { v: "marks" })]),
    T("s14", "血の代償", "", [F("cast", "pain", 3), F("cast", "draw", 2)]),
    T("s15", "印消し", "", [F("cast", "unmark", 3)]),
    D("s16", "焼却炉", "炎", [F("ts", "dmg", 1)]),
    D("s17", "自動盾", "守", [F("ts", "shield", 2)]),
    D("s18", "魔力炉", "", [F("ts", "energy", 1)]),
    D("s19", "追撃機", "炎", [F("waza", "dmg", 1)]),
    D("s20", "刻印機", "印", [F("waza", "mark", 1)]),
    D("s21", "反撃装置", "守", [F("hurt", "dmg", 1)]),
    D("s22", "治癒の泉", "守", [F("te", "heal", 1)]),
    Z("s23", "打ち消し", "", [F("xw", "negate", 0)]),
    Z("s24", "鏡", "", [F("xh", "reflect", 0)]),
    Z("s25", "落とし穴", "", [F("xd", "negate", 0)]),
    Z("s26", "足止め", "", [F("xw", "discard", 1)]),
    Z("s27", "連鎖封じ", "", [F("xw", "negate", 0, { cd: "ocombo", cn: 3 })]),
    T("s28", "罠探し", "", [F("cast", "sweep", 0), F("cast", "draw", 1)]),
  ];
  const PRESETS = [
    { name: "基本デッキ", ids: ["s01", "s02", "s03", "s16", "s19", "s10", "s07", "s24"], win: null },
    { name: "印デッキ", ids: ["s20", "s12", "s13", "s07", "s04", "s05", "s17", "s21"], win: { k: "marks", n: 15 } },
    { name: "要塞デッキ", ids: ["s06", "s05", "s17", "s04", "s21", "s22", "s24", "s10"], win: { k: "life", n: 30 } },
    { name: "痛みデッキ", ids: ["s14", "upa1", "upa2", "s21", "upa3", "upa4", "s13", "upa5"], win: { k: "marks", n: 15 }, cards: [
      T("upa1", "自傷の刃", "痛", [F("cast", "pain", 2), F("cast", "dmg", 4)]),
      T("upa2", "瀬戸際", "痛", [F("cast", "dmg", 6, { cd: "low", cn: 7 })]),
      D("upa3", "怒りの炉", "痛", [F("hurt", "mark", 1)]),
      D("upa4", "痛みの泉", "痛", [F("hurt", "heal", 1)]),
      T("upa5", "血の儀式", "痛", [F("cast", "pain", 1), F("cast", "mark", 1)]),
    ] },
    { name: "連鎖デッキ", ids: ["upb1", "s19", "s01", "s03", "upb2", "s08", "upb3", "upb4"], win: { k: "waza", n: 22 }, cards: [
      D("upb1", "共鳴炉", "鎖", [F("waza", "energy", 1, { cd: "combo", cn: 3 })]),
      T("upb2", "連鎖反応", "鎖", [F("cast", "draw", 2, { cd: "combo", cn: 3 })]),
      T("upb3", "速読", "鎖", [F("cast", "draw", 1, { cd: "combo", cn: 2 })]),
      T("upb4", "再利用", "鎖", [F("cast", "recall", 0), F("cast", "energy", 1)]),
    ] },
    { name: "待ち伏せデッキ", ids: ["upd1", "upd2", "upd3", "s13", "s04", "s12", "s17", "s05"], win: { k: "marks", n: 15 }, cards: [
      Z("upd1", "印の罠", "罠", [F("xw", "mark", 3)]),
      D("upd2", "監視者", "罠", [F("owaza", "mark", 1)]),
      D("upd3", "棘の壁", "罠", [F("owaza", "dmg", 1)]),
    ] },
    { name: "妨害デッキ", ids: ["upc1", "upc2", "s09", "upc3", "s10", "s24", "s16", "s02"], win: null, cards: [
      D("upc1", "監視塔", "罰", [F("owaza", "dmg", 1)]),
      D("upc2", "吸収壁", "罰", [F("owaza", "shield", 2)]),
      T("upc3", "強奪", "罰", [F("cast", "discard", 2)]),
    ] },
    { name: "解体屋デッキ", ids: ["upe1", "upe2", "upe3", "s24", "s10", "s02", "s09", "upe4"], win: { k: "broke", n: 5 }, cards: [
      D("upe1", "解体屋", "", [F("owaza", "break", 0, { t: "rand" })]),
      D("upe2", "手癖", "", [F("owaza", "discard", 1)]),
      D("upe3", "茨の城", "", [F("owaza", "dmg", 2)]),
      T("upe4", "手札崩し", "", [F("cast", "discard", 2)]),
    ] },
  ];

  G.CG = { MAXPLAY, abilityKey, HAND, ENERGY, SLOTS, FUSE, FUSE_DECK, DECK, TRIG, DEV_TR, FUSE_TR, COND, KINDS, VARS, WINS, winTier, startLife, winText, validWin, cost, fxText, fxLine, cardText, needPick, validate, clean,
    newGame, apply, targets, canPlay, progress, metric, cpuMove, hash, STARTER, PRESETS };
  if (typeof module !== "undefined") module.exports = G.CG;
})(typeof window !== "undefined" ? window : globalThis);
