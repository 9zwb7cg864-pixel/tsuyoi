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
    disc:  { label: n => `自分の捨て札が${n}枚以上`, ns: [4, 6], m: [0.8, 0.65] },
    lostdev:{ label: n => `自分の装置が合計${n}個以上壊されている`, ns: [1, 2], m: [0.8, 0.65] },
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
    curse:   { label: "相手の山札に呪いを混ぜる", n: [1, 2], w: 0.45 },
    bounce:  { label: "相手の装置を手札に戻す", n: null, tg: { pick: 1.0, rand: 0.75 } },
    stop:    { label: "相手の装置を止める", n: null, tg: { pick: 0.8, rand: 0.6 } },
    revive:  { label: "捨て札の装置を場に戻す", n: null, w: 1.1 },
    copy:    { label: "分身を手札に加える（技専用）", n: null, w: 0.7 },
    sap:     { label: "相手の次のターンの力を減らす", n: [1, 2], w: 0.6 },
    sac:     { label: "自分の装置を1つ壊す", n: null, w: -0.5 },
    seek:    { label: "山札から装置を1枚探す", n: null, w: 0.9 },
    call:    { label: "山札から名前を指定して探す", n: null, w: 1.0 },
  };
  // カードの特性（1枚に1つまで）。m は値段の倍率、a は値段の足し算
  const KW = {
    seal:    { label: "封印", types: ["dev"] },
    grow:    { label: "成長", types: ["waza", "dev"] },
    innate:  { label: "開幕", types: ["waza", "dev", "fuse"] },
    ether:   { label: "儚い", types: ["waza", "dev"] },
    exhaust: { label: "使い捨て", types: ["waza"] },
    counter: { label: "迎撃", types: ["waza"] },
    free:    { label: "軽減", types: ["waza", "dev"] },
    delay:   { label: "時限", types: ["waza"] },
    part:    { label: "部品", types: ["dev"] },
    evo:     { label: "進化", types: ["dev"] },
    combine: { label: "合体", types: ["waza"] },
  };
  const SEAL_TR = { waza: "自分が技を使うたび", ts: "自分のターン開始時", hurt: "自分がダメージを受けるたび", owaza: "相手が技を使うたび" };
  const SEAL_M = [0.7, 0.55, 0.42, 0.33], SEAL_TM = { waza: 1.15, ts: 1, hurt: 1.1, owaza: 1.05 }, DELAY_M = [0.65, 0.5, 0.4];
  const TGK = ["break", "bounce", "stop"]; // 相手の装置を対象にする効果
  let SEAL_GUARD = 3; // 封印の守り：封印中は相手の効果を受けない。目覚めた後は、コスト3のカードの効果でしか狙えない
  // 相手の効果で狙えるか（src＝その効果を出したカード）
  function hittable(d, src) { if (SEAL_GUARD >= 1 && d.seal) return false; if (SEAL_GUARD >= 3 && d.card.kw === "seal" && !(src && cost(src) >= 3)) return false; return true; }
  function aim(s, i, f, ctx) { const src = ctx.card || (ctx.dev && ctx.dev.card); const L = s.p[1 - i].devs.filter(d => hittable(d, src)); return f.t === "pick" ? L.find(x => x.uid === ctx.tg) : L.length ? L[ri(s, L.length)] : null; }
  const NOFUSE = ["copy", "sac"];
  const VARS = {
    played: { label: "このターンに使ったカードの数", ev: 2 }, devs: { label: "自分の装置の数", ev: 1.8 },
    marks: { label: "自分の印の数", ev: 3 }, lost: { label: "失ったライフ÷3", ev: 2 },
    disc: { label: "自分の捨て札の数÷2", ev: 2 }, lostdev: { label: "壊された自分の装置の数", ev: 1.5 },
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
    if (K.tg) p = K.tg[f.t]; else if (!K.n) p = K.w;
    else p = K.w * (f.v ? Math.min(VARS[f.v].ev, K.n[1]) : f.n);
    p *= TM[f.tr];
    if (REPEAT_TR.includes(f.tr) && ["break", "discard", "bounce", "stop", "curse", "sap"].includes(f.k)) p *= 2; // 何度も相手の邪魔をする効果は倍の値段
    if (f.cd) p *= COND[f.cd].m[COND[f.cd].ns.indexOf(f.cn)];
    return p;
  }
  function kwMul(c) {
    switch (c.kw) {
      case "seal": return SEAL_M[c.kn - 1] * SEAL_TM[c.kt] * (c.kl ? 0.65 : 1);
      case "grow": return 1.35; case "ether": return 0.8; case "exhaust": return 0.75; case "counter": return 1.25;
      case "delay": return DELAY_M[c.kn - 1]; case "evo": return 0.7;
    }
    return 1;
  }
  function kwAdd(c) { return { innate: 0.3, free: 0.75, part: 0.75, combine: 0.5 }[c.kw] || 0; }
  function cost(c) {
    if (c.type === "curse") return 0;
    let pos = 0, neg = 0;
    for (const f of c.fx || []) { const p = fxPts(f); if (p >= 0) pos += p; else neg += p; }
    return Math.max(1, Math.ceil(pos * kwMul(c) + kwAdd(c) + Math.max(-1, neg) - 0.25));
  }
  // 実際に払う力：「軽減」は条件を満たしていれば0
  function ecost(s, i, c) { return c.kw === "free" && condOK(s, i, { cd: c.kc, cn: c.kn }, {}) ? 0 : cost(c); }
  function kwText(c) {
    switch (c.kw) {
      case "seal": return `【封印${c.kn}】${SEAL_TR[c.kt]}に1つ外れる。全部外れるまで効果は働かず、相手の効果も受けない（「置いたとき」は外れきったときに働く）。目覚めた後は、コスト3のカードの効果でしか狙われない` + (c.kl ? "。このカードが場を離れたら自分の負け" : "");
      case "grow": return "【成長】効果が働くたび、この対戦の間ずっと数が1ずつ増える";
      case "innate": return "【開幕】最初の手札に必ず入る";
      case "ether": return "【儚い】自分のターン終了時に手札にあると捨て札に行く";
      case "exhaust": return "【使い捨て】使うとこの対戦から消える";
      case "counter": return "【迎撃】相手のターンにダメージを受けたとき、手札にあれば力を使わず自動で使う（1ターンに1回）";
      case "free": return `【軽減】${COND[c.kc].label(c.kn)}なら、コスト0で使える`;
      case "delay": return `【時限${c.kn}】使うと、${c.kn}ターン後の自分のターン開始時に効果が働く`;
      case "part": return "【部品】自分のターン開始時、場に封印のない部品が3つあれば勝ち";
      case "evo": return "【進化】自分の一番新しい装置の上に重ねて置く。下の装置の効果も働き続ける。壊されたり戻されたりしたときは、上のカードだけが離れて下の装置が残る";
      case "combine": return `【合体】使ったとき、手札に「${c.kr}」があれば、それも力を使わずに一緒に使う`;
    }
    return "";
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
      case "curse": s = `相手の山札に「呪い」を${N}枚混ぜる`; break;
      case "bounce": s = f.t === "pick" ? "選んだ相手の装置を持ち主の手札に戻す" : "相手の装置をランダムに1つ手札に戻す"; break;
      case "stop": s = (f.t === "pick" ? "選んだ相手の装置" : "相手の装置をランダムに1つ") + "、持ち主の次のターン終了まで止める"; break;
      case "revive": s = "自分の捨て札から装置をランダムに1つ場に戻す"; break;
      case "copy": s = "このカードの分身（使うと消える）を手札に加える"; break;
      case "sap": s = `相手の次のターンの力を${N}減らす`; break;
      case "sac": s = "自分の他の装置をランダムに1つ壊す"; break;
      case "seek": s = "山札から装置をランダムに1枚手札に加える"; break;
      case "call": s = `山札から「${f.ref || "？"}」を手札に加える`; break;
    }
    if (f.v) s += `（X＝${VARS[f.v].label}）`;
    return s;
  }
  function fxLine(f) { return (TRIG[f.tr] ? TRIG[f.tr] + "：" : "") + (f.cd ? COND[f.cd].label(f.cn) + "なら、" : "") + fxText(f); }
  const CURSE_TEXT = "使えない。自分のターン終了時に手札にあると、1ダメージを受けて消える";
  function cardText(c) { if (c.type === "curse") return [CURSE_TEXT]; const k = kwText(c); return (k ? [k] : []).concat((c.fx || []).map(fxLine)); }
  function needPick(c) { return (c.fx || []).some(f => TGK.includes(f.k) && f.t === "pick" && (f.tr === "cast" || f.tr === "set")); }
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
      if (K.tg) { if (!(f.t in K.tg)) return "対象が不正です"; if (f.t === "pick" && f.tr !== "cast" && f.tr !== "set") return "「選んだ装置」は技か、置いたときだけ"; }
      if (f.k === "copy" && c.type !== "waza") return "「分身」は技だけ";
      if (f.k === "sac" && c.type === "fuse") return "伏せカードに「自分の装置を壊す」は入れられません";
      if (f.k === "call") { const r = String(f.ref || "").trim(); if (!r || r.length > 12) return "探すカードの名前を選んでください"; if (r === name) return "自分自身は探せません"; }
      if (f.v) { if (!K.v || !VARS[f.v]) return "数の決め方が不正です"; }
      else if (K.n && !(Number.isInteger(f.n) && f.n >= K.n[0] && f.n <= K.n[1])) return `${K.label}の数は${K.n[0]}〜${K.n[1]}`;
      if (f.cd) { if (!COND[f.cd] || !COND[f.cd].ns.includes(f.cn)) return "条件が不正です"; }
    }
    const pairs = fx.map(f => f.tr + "|" + f.k);
    if (new Set(pairs).size !== pairs.length) return "1枚のカードに、同じタイミングの同じ効果は1つまで";
    if (c.kw) {
      const W = KW[c.kw]; if (!W) return "特性が不正です";
      if (!W.types.includes(c.type)) return `「${W.label}」はこの種類のカードにはつけられません`;
      if (c.kw === "seal") { if (![1, 2, 3, 4].includes(c.kn) || !SEAL_TR[c.kt]) return "封印の数か外れ方が不正です"; }
      if (c.kw === "delay") { if (![1, 2, 3].includes(c.kn)) return "時限のターン数が不正です"; }
      if (c.kw === "free") { if (!COND[c.kc] || !COND[c.kc].ns.includes(c.kn)) return "軽減の条件が不正です"; }
      if (c.kw === "combine") { const r = String(c.kr || "").trim(); if (!r || r.length > 12) return "合体する相手のカードを選んでください"; if (r === name) return "自分自身とは合体できません"; }
      if (c.kw === "grow" && !fx.some(f => KINDS[f.k].n && !f.v)) return "「成長」は数のある効果（Xでないもの）が必要";
      if ((c.kw === "counter" || c.kw === "delay") && needPick(c)) return "迎撃・時限のカードに「選んだ装置」は使えません";
    }
    if (cost(c) > 3) return "強すぎます（コストが3を超えました）";
    return null;
  }
  // 能力が同じかどうか：名前は見ずに、種類と効果だけで比べる
  function abilityKey(c) {
    const o = clean(c);
    return o.type + "|" + JSON.stringify([o.kw, o.kn, o.kt, o.kc, o.kl, o.kr]) + JSON.stringify(o.fx.map(f => [f.tr, f.cd, f.cn, f.k, f.t, f.n, f.v, f.ref]));
  }
  function clean(c) {
    return {
      id: String(c.id || ""), name: String(c.name).trim().slice(0, 12), type: c.type, img: /^[0-9a-z]{1,12}$/.test(String(c.img || "")) ? String(c.img) : "",
      fx: (c.fx || []).map(f => { const o = { tr: f.tr, cd: f.cd || "", cn: f.cd ? f.cn : 0, k: f.k, t: KINDS[f.k] && KINDS[f.k].tg ? f.t : "", n: KINDS[f.k] && KINDS[f.k].n && !f.v ? f.n : 0, v: f.v || "" }; if (f.k === "call") o.ref = String(f.ref || "").trim().slice(0, 12); return o; }),
      ...cleanKw(c),
    };
  }
  function cleanKw(c) {
    const k = c.kw && KW[c.kw] ? c.kw : ""; if (!k) return {};
    const o = { kw: k };
    if (k === "seal") { o.kn = c.kn; o.kt = c.kt; o.kl = c.kl ? 1 : 0; }
    if (k === "delay") o.kn = c.kn;
    if (k === "free") { o.kc = c.kc; o.kn = c.kn; }
    if (k === "combine") o.kr = String(c.kr || "").trim().slice(0, 12);
    return o;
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
      let deck = decks[i].map(c => clean(c)); shuffle(s, deck);
      deck = deck.filter(c => c.kw !== "innate").concat(deck.filter(c => c.kw === "innate")); // 開幕のカードは最初の手札に入る（山札は後ろから引く）
      const w = wins && wins[i] ? { k: wins[i].k, n: wins[i].n } : null;
      s.p.push({ name: names[i], life: startLife(w), shield: 0, energy: 0, deck, hand: [], disc: [], devs: [], fuse: [], marks: 0, wazaTotal: 0, brokeTotal: 0, played: 0, used: [], echo: 0, tn: 0, hold: 0, wc: w, sap: 0, lostDev: 0, wait: [], gone: 0, cnt: -1 });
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
      if (!s.p[i].devs.includes(d) || d.seal || d.off) continue; // 封印中・止められている装置は働かない
      let hit = false;
      for (const f of d.fx) if (f.tr === tr && (!filter || filter(d))) { runFx(s, i, f, { dev: d }); hit = true; }
      if (hit && d.card.kw === "grow") d.card.g = (d.card.g || 0) + 1;
    }
  }
  // 封印：決まったきっかけで1つずつ外れ、全部外れたら目覚める
  function unseal(s, i, tr) {
    const p = s.p[i];
    for (const d of p.devs.slice()) {
      if (!d.seal || d.card.kt !== tr || !p.devs.includes(d) || s.win != null) continue;
      d.seal--; ev(s, { t: "dev", uid: d.uid }); log(s, `「${d.name}」の封印が1つ外れた（残り${d.seal}）`);
      if (!d.seal) { log(s, `「${d.name}」が目覚めた！`); ev(s, { t: "stamp", text: "目覚め" }); for (const f of d.card.fx) if (f.tr === "set") runFx(s, i, f, { dev: d, tg: d.tg }); }
    }
  }
  const CURSE = () => ({ id: "curse", name: "呪い", type: "curse", img: "", fx: [] });
  // 使い終わった技の行き先：分身は消える、使い捨てはこの対戦から消える、ほかは捨て札
  function dest(s, i, c) { const p = s.p[i]; if (c.ghost) return; if (c.kw === "exhaust") { p.gone++; return; } p.disc.push(c); }
  // 技の効果を出す（成長も数える）
  function cast(s, i, c, tg, times) {
    for (let t = 0; t < times; t++) for (const f of c.fx) runFx(s, i, f, { tg, card: c });
    if (c.kw === "grow") c.g = (c.g || 0) + 1;
  }
  // 装置を場に置く（進化なら一番新しい装置の上に重ねる）
  function placeDev(s, i, c, tg) {
    const p = s.p[i], cp = f => Object.assign({}, f);
    const d = { uid: s.uid++, name: c.name, fx: c.fx.map(cp), card: c, under: [], tg };
    if (c.kw === "evo" && p.devs.length) {
      const b = p.devs[p.devs.length - 1]; p.devs.splice(p.devs.indexOf(b), 1);
      d.under = [b.card].concat(b.under || []); d.fx = d.fx.concat(b.fx.map(cp)); d.below = b; // 下の装置はそのまま持っておく
      log(s, `「${b.name}」が「${c.name}」に進化した`); ev(s, { t: "stamp", text: "進化" });
    }
    if (c.kw === "seal") d.seal = c.kn;
    p.devs.push(d);
    if (!d.seal) for (const f of c.fx) if (f.tr === "set") runFx(s, i, f, { dev: d, tg });
    for (const o of p.devs.slice()) if (o !== d && !o.seal && !o.off) for (const f of o.fx) if (f.tr === "dev") runFx(s, i, f, { dev: o });
    return d;
  }
  // 装置が場を離れる（壊れる・手札に戻る）。封印で「場を離れたら負け」なら持ち主の負け
  function leave(s, owner, d) {
    const o = s.p[owner]; const j = o.devs.indexOf(d); if (j < 0) return false;
    if (d.below) o.devs.splice(j, 1, d.below); else o.devs.splice(j, 1); // 進化した装置は上だけが離れ、下の装置が残る
    if (d.card.kw === "seal" && d.card.kl && s.win == null) { s.win = 1 - owner; s.winBy = "seal"; log(s, `封印の「${d.name}」が場を離れた。${o.name}の負け`); }
    return true;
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
      if (!s.inHurt) { s.inHurt = true; fire(s, i, "hurt"); unseal(s, i, "hurt"); s.inHurt = false; }
      // 迎撃：相手のターンにダメージを受けたら、手札の迎撃の技を自動で使う（1ターンに1回）
      if (i !== s.cur && !s.inCnt && p.cnt !== s.turn && p.life > 0 && s.win == null) {
        const h = p.hand.findIndex(c => c.kw === "counter");
        if (h >= 0) {
          const c = p.hand.splice(h, 1)[0]; p.cnt = s.turn; s.inCnt = true; const keep = SRC;
          log(s, `${p.name}の「${c.name}」が迎撃！`); ev(s, { t: "trap", who: i, card: c }); p.wazaTotal++;
          cast(s, i, c, null, 1); dest(s, i, c); SRC = keep; s.inCnt = false;
        }
      }
    } else ev(s, { t: "dmg", to: i, n: 0, from });
  }
  function breakDev(s, owner, d, by) {
    const o = s.p[owner]; if (!o.devs.includes(d)) return;
    ev(s, { t: "break", uid: d.uid });
    leave(s, owner, d); o.disc.push(d.card); o.lostDev++;
    if (by != null && by !== owner) s.p[by].brokeTotal++; // 自分で壊したものは「壊した数」に入らない
    log(s, `${o.name}の「${d.name}」が壊れた`);
    for (const f of d.fx) if (f.tr === "broken") runFx(s, owner, f, { dev: d });
  }
  function count(s, i, v) {
    const p = s.p[i];
    return v === "played" ? p.played : v === "devs" ? p.devs.length : v === "marks" ? p.marks : v === "lost" ? Math.floor(Math.max(0, startLife(p.wc) - p.life) / 3) : v === "disc" ? Math.floor(p.disc.length / 2) : v === "lostdev" ? p.lostDev : 0;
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
      case "disc": return p.disc.length >= n;
      case "lostdev": return p.lostDev >= n;
    }
    return false;
  }
  function runFx(s, i, f, ctx) {
    if (++s.ch > 60) return; // 無限ループ止め
    if (!condOK(s, i, f, ctx)) return;
    const me = s.p[i], en = s.p[1 - i], K = KINDS[f.k];
    const src = ctx.card || (ctx.dev && ctx.dev.card);
    const n = f.v ? Math.min(K.n[1], count(s, i, f.v)) : K.n ? Math.min(K.n[1], f.n + (src && src.kw === "grow" ? src.g || 0 : 0)) : f.n;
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
        const d = aim(s, i, f, ctx);
        if (d) breakDev(s, 1 - i, d, i); break;
      }
      case "mark": me.marks = Math.min(25, me.marks + n); log(s, `${me.name}が印を${n}個得た`); num(i, "印+" + n); break;
      case "unmark": en.marks = Math.max(0, en.marks - n); log(s, `${en.name}の印が${n}個消えた`); num(1 - i, "印-" + n); break;
      case "pain": dmgP(s, i, n); break;
      case "echo": me.echo = 1; log(s, `${me.name}の次の技は2回発動`); num(i, "反響"); break;
      case "sweep": if (en.fuse.length) { const t = en.fuse.splice(ri(s, en.fuse.length), 1)[0]; en.disc.push(t.card); log(s, `${en.name}の伏せカード「${t.name}」が壊れた`); ev(s, { t: "trap", who: 1 - i, card: t.card, broken: true }); } break;
      case "recall": if (me.disc.length && me.hand.length < MAXHAND) { const c = me.disc.splice(ri(s, me.disc.length), 1)[0]; me.hand.push(c); log(s, `${me.name}が「${c.name}」を拾った`); num(i, "回収"); } break;
      case "curse": for (let k = 0; k < n; k++) en.deck.splice(ri(s, en.deck.length + 1), 0, CURSE()); log(s, `${en.name}の山札に呪いが${n}枚混ざった`); num(1 - i, "呪い+" + n); break;
      case "bounce": case "stop": {
        const d = aim(s, i, f, ctx);
        if (!d) break;
        if (f.k === "stop") { d.off = 1; ev(s, { t: "dev", uid: d.uid }); log(s, `${en.name}の「${d.name}」が止められた`); num(1 - i, "停止"); break; }
        ev(s, { t: "break", uid: d.uid }); leave(s, 1 - i, d);
        if (en.hand.length < MAXHAND) en.hand.push(d.card); else en.disc.push(d.card);
        log(s, `${en.name}の「${d.name}」が手札に戻った`); num(1 - i, "手札へ"); break;
      }
      case "revive": {
        const L = me.disc.filter(c => c.type === "dev");
        if (!L.length || (me.devs.length >= SLOTS)) break;
        const c = L[ri(s, L.length)]; me.disc.splice(me.disc.indexOf(c), 1);
        log(s, `${me.name}の「${c.name}」が捨て札から戻った`); ev(s, { t: "play", who: i, card: c }); placeDev(s, i, c, null); break;
      }
      case "copy": if (src && me.hand.length < MAXHAND) { me.hand.push(Object.assign({}, src, { fx: src.fx.map(x => Object.assign({}, x)), ghost: 1, g: 0 })); log(s, `${me.name}が「${src.name}」の分身を手に入れた`); num(i, "分身"); } break;
      case "sap": en.sap = Math.min(3, en.sap + n); log(s, `${en.name}の次のターンの力が${n}減る`); num(1 - i, "力-" + n); break;
      case "sac": { const L = me.devs.filter(d => d !== ctx.dev && !d.seal); if (L.length) breakDev(s, i, L[ri(s, L.length)], null); break; }
      case "seek": { const L = me.deck.filter(c => c.type === "dev"); if (L.length && me.hand.length < MAXHAND) { const c = L[ri(s, L.length)]; me.deck.splice(me.deck.indexOf(c), 1); me.hand.push(c); log(s, `${me.name}が山札から「${c.name}」を探した`); num(i, "サーチ"); } break; }
      case "call": { const c = me.deck.find(x => x.name === f.ref); if (c && me.hand.length < MAXHAND) { me.deck.splice(me.deck.indexOf(c), 1); me.hand.push(c); log(s, `${me.name}が山札から「${c.name}」を探した`); num(i, "サーチ"); } break; }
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
    if (p.devs.filter(d => d.card.kw === "part" && !d.seal).length >= 3) { s.win = s.cur; s.winBy = "parts"; log(s, `${p.name}の部品が3つ揃った！`); return; }
    p.shield = 0; p.played = 0; p.used = []; p.echo = 0;
    p.energy = Math.max(ENERGY, p.energy); // 力が4以上残っていれば、そのまま持ち越す。3以下なら3に戻る
    if (p.sap) { p.energy = Math.max(0, p.energy - p.sap); p.sap = 0; }
    if (p.tn > 1) draw(s, s.cur, Math.max(0, HAND - p.hand.length));
    ev(s, { t: "turn", who: s.cur });
    unseal(s, s.cur, "ts");
    // 時限：待っていた技を数え、0になったら効果を出す
    for (const w of p.wait.slice()) {
      if (--w.left > 0 || s.win != null) continue;
      p.wait.splice(p.wait.indexOf(w), 1); SRC = { who: s.cur, uid: null };
      log(s, `時限の「${w.card.name}」が発動！`); ev(s, { t: "play", who: s.cur, card: w.card });
      cast(s, s.cur, w.card, null, 1); dest(s, s.cur, w.card); check(s); SRC = null;
    }
    fire(s, s.cur, "ts"); check(s);
  }
  function targets(s, i, c) { return needPick(c) ? s.p[1 - i].devs.filter(d => hittable(d, c)).map(d => d.uid) : []; }
  function canPlay(s, i, c) {
    const p = s.p[i];
    if (c.type === "curse") return false;
    const devOK = c.type !== "dev" || (c.kw === "evo" ? p.devs.length >= 1 : p.devs.length < SLOTS); // 進化は自分の装置の上にしか置けない
    return s.win == null && s.cur === i && ecost(s, i, c) <= p.energy && p.played < MAXPLAY && devOK && !(c.type === "fuse" && p.fuse.length >= FUSE);
  }
  // 1手を適用する。ルール違反なら何もしないで false
  function apply(s, a, who) {
    if (s.win != null || who !== s.cur || !a) return false;
    const p = s.p[who]; s.ch = 0; s.ev = []; SRC = null;
    if (a.a === "play") {
      const c = p.hand[a.h]; if (!c || !canPlay(s, who, c)) return false;
      const list = targets(s, who, c); let tg = null;
      if (list.length) { if (!list.includes(a.tg)) return false; tg = a.tg; }
      p.energy -= ecost(s, who, c); p.hand.splice(a.h, 1); p.played++; p.used.push({ n: c.name, t: c.type }); // このターンに使ったカード（画面で見せる）
      if (c.type === "fuse") {
        p.fuse.push({ uid: s.uid++, name: c.name, fx: c.fx.map(f => Object.assign({}, f)), card: c });
        log(s, `${p.name}がカードを1枚伏せた`); ev(s, { t: "play", who, card: c, fuse: true });
      } else if (c.type === "waza") {
        const times = p.echo ? 2 : 1; p.echo = 0; p.wazaTotal++;
        log(s, `${p.name}が「${c.name}」を使った` + (times > 1 ? "（2回発動）" : "")); ev(s, { t: "play", who, card: c });
        const tr = traps(s, 1 - who, "xw");
        if (tr.negate) { log(s, `「${c.name}」は打ち消された`); ev(s, { t: "stamp", text: "打ち消し" }); dest(s, who, c); }
        else if (c.kw === "delay") { p.wait.push({ uid: s.uid++, card: c, left: c.kn }); log(s, `「${c.name}」は${c.kn}ターン後に発動する`); ev(s, { t: "num", to: who, text: "時限" + c.kn }); }
        else {
          cast(s, who, c, tg, times); dest(s, who, c);
          // 合体：指定したカードが手札にあれば、力を使わずに一緒に使う
          const h = c.kw === "combine" ? p.hand.findIndex(x => x.name === c.kr && x.type !== "curse") : -1;
          if (h >= 0 && s.win == null) {
            const m = p.hand[h];
            if (m.type === "waza") { p.hand.splice(h, 1); log(s, `「${m.name}」と合体！`); ev(s, { t: "play", who, card: m }); p.wazaTotal++; cast(s, who, m, null, 1); dest(s, who, m); }
            else if (m.type === "dev" && (m.kw === "evo" ? p.devs.length : p.devs.length < SLOTS)) { p.hand.splice(h, 1); log(s, `「${m.name}」と合体！`); ev(s, { t: "play", who, card: m }); placeDev(s, who, m, null); }
          }
        }
        fire(s, who, "waza"); unseal(s, who, "waza");
        fire(s, 1 - who, "owaza"); unseal(s, 1 - who, "owaza");
      } else {
        log(s, `${p.name}が装置「${c.name}」を置いた`); ev(s, { t: "play", who, card: c });
        const tr = traps(s, 1 - who, "xd");
        if (tr.negate) { log(s, `「${c.name}」は打ち消された`); ev(s, { t: "stamp", text: "打ち消し" }); p.disc.push(c); }
        else placeDev(s, who, c, tg);
      }
      check(s);
    } else if (a.a === "end") {
      fire(s, who, "te"); check(s);
      // 呪いは手札にあると1ダメージで消える。儚いカードは捨て札へ。止められた装置は動き出す
      for (const c of p.hand.filter(c => c.type === "curse")) { p.hand.splice(p.hand.indexOf(c), 1); log(s, `${p.name}が呪いで傷ついた`); SRC = null; dmgP(s, who, 1); }
      for (const c of p.hand.filter(c => c.kw === "ether")) { p.hand.splice(p.hand.indexOf(c), 1); dest(s, who, c); log(s, `${p.name}の「${c.name}」が消えた（儚い）`); }
      for (const d of p.devs) if (d.off) d.off--;
      check(s);
      if (s.win == null) { s.cur = 1 - s.cur; startTurn(s); }
    } else return false;
    s.n++;
    return true;
  }

  // ---- CPU：1手先を全部試して、一番よくなる手を選ぶ ----
  function score(s, i) {
    if (s.win === i) return 1e6; if (s.win === 1 - i) return -1e6; if (s.win === -1) return -50;
    const me = s.p[i], op = s.p[1 - i];
    const dv = p => p.devs.reduce((a, d) => a + 1.5 + cost(d.card) * 0.9 + (d.under || []).reduce((b, u) => b + 1 + cost(u) * 0.9, 0) - (d.seal ? 0.3 * d.seal : 0) - (d.off ? 1 : 0), 0);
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
  const K = (c, kw) => Object.assign(c, kw); // 特性をつける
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
    { name: "禁断デッキ", ids: ["uqn1", "uqn2", "uqn3", "s01", "s07", "s04", "s05", "s24"], win: null, cards: [
      K(D("uqn1", "禁断の炉", "", [F("set", "dmg", 8), F("ts", "dmg", 4)]), { kw: "seal", kn: 3, kt: "waza", kl: 1 }),
      K(T("uqn2", "鍵探し", "", [Object.assign(F("cast", "call", 0), { ref: "禁断の炉" }), F("cast", "draw", 1)]), { kw: "innate" }),
      K(T("uqn3", "火の粉", "", [F("cast", "dmg", 1)]), { kw: "ether" }),
    ] },
    { name: "部品デッキ", ids: ["uqp1", "uqp2", "uqp3", "uqp4", "uqp5", "s04", "s05", "s24"], win: null, cards: [
      K(D("uqp1", "左腕", "", [F("ts", "shield", 1)]), { kw: "part" }),
      K(D("uqp2", "右腕", "", [F("ts", "heal", 1)]), { kw: "part" }),
      K(D("uqp3", "頭", "", [F("ts", "mark", 1)]), { kw: "part" }),
      T("uqp4", "発掘", "", [F("cast", "seek", 0)]),
      T("uqp5", "再生", "", [F("cast", "revive", 0)]),
    ] },
    { name: "呪いデッキ", ids: ["uqc1", "uqc2", "uqc3", "uqc4", "s16", "s02", "s09", "s24"], win: null, cards: [
      T("uqc1", "呪術", "", [F("cast", "curse", 2)]),
      T("uqc2", "枯渇", "", [F("cast", "sap", 2)]),
      T("uqc3", "凍結", "", [F("cast", "stop", 0, { t: "pick" })]),
      D("uqc4", "呪いの壺", "", [F("set", "curse", 1), F("broken", "curse", 2)]),
    ] },
    { name: "進化デッキ", ids: ["uqe1", "uqe2", "uqe3", "uqe4", "uqe5", "uqe6", "uqe7", "s05"], win: null, cards: [
      D("uqe1", "卵", "", [F("ts", "shield", 2)]),
      K(D("uqe2", "幼体", "", [F("ts", "dmg", 2)]), { kw: "evo" }),
      K(D("uqe3", "成体", "", [F("ts", "dmg", 3)]), { kw: "evo" }),
      K(T("uqe4", "成長拳", "", [F("cast", "dmg", 1)]), { kw: "grow" }),
      K(T("uqe5", "迎撃弾", "", [F("cast", "dmg", 2)]), { kw: "counter" }),
      K(T("uqe6", "時限爆弾", "", [F("cast", "dmg", 6)]), { kw: "delay", kn: 1 }),
      T("uqe7", "孵化", "", [F("cast", "seek", 0)]),
    ] },
    { name: "解体屋デッキ", ids: ["upe1", "upe2", "upe3", "s24", "s10", "s02", "s09", "upe4"], win: { k: "broke", n: 5 }, cards: [
      D("upe1", "解体屋", "", [F("owaza", "break", 0, { t: "rand" })]),
      D("upe2", "手癖", "", [F("owaza", "discard", 1)]),
      D("upe3", "茨の城", "", [F("owaza", "dmg", 2)]),
      T("upe4", "手札崩し", "", [F("cast", "discard", 2)]),
    ] },
  ];

  G.CG = { setGuard: v => { SEAL_GUARD = v; }, MAXPLAY, KW, SEAL_TR, TGK, NOFUSE, CURSE_TEXT, kwText, ecost, abilityKey, HAND, ENERGY, SLOTS, FUSE, FUSE_DECK, DECK, TRIG, DEV_TR, FUSE_TR, COND, KINDS, VARS, WINS, winTier, startLife, winText, validWin, cost, fxText, fxLine, cardText, needPick, validate, clean,
    newGame, apply, targets, canPlay, progress, metric, cpuMove, hash, STARTER, PRESETS };
  if (typeof module !== "undefined") module.exports = G.CG;
})(typeof window !== "undefined" ? window : globalThis);
