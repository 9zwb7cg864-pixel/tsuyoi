// App Store Connect：アプリの版を審査に出す手伝い（鍵は TestFlight に上げるのと同じ API キー）。
// 使い方: node asc-review.mjs <鍵のファイル> <鍵の番号> <発行者> <やること> <版> <ビルド番号>
//   status  … 今の状態を見るだけ（版・ビルド・「このバージョンの新機能」・審査の状態）。何も変えない
//   prepare … 版を作り（無ければ）、ビルドを選び、「このバージョンの新機能」を whatsnew-<版>.json の文にする。審査にはまだ出さない
//   submit  … prepare で用意した版を審査に出す
//   cancel  … 審査待ちの版を審査から取り下げる（版だけ付ける）
//   release … 承認ずみで公開待ちの版を公開する（版とビルド番号を付ける）
//   listing … 言語ごとのストアの文（説明・キーワードなど）を見るだけ
// ログは誰でも見られる所に出るので、審査用の連絡先などは出さない（版・状態・公開される文だけ）。
import fs from 'node:fs'; import crypto from 'node:crypto';
const [keyPath, kid, iss, mode = 'status', ver = '', bno = ''] = process.argv.slice(2), BUNDLE = 'com.sausagesmash.game';
const key = fs.readFileSync(keyPath), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
let tok = '', tokT = 0;
const jwt = () => { const now = Math.floor(Date.now() / 1000); if (tok && now - tokT < 300) return tok; const hp = b64({ alg: 'ES256', kid, typ: 'JWT' }) + '.' + b64({ iss, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' });
  tok = hp + '.' + crypto.sign('sha256', Buffer.from(hp), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url'); tokT = now; return tok; };
const api = async (p, method = 'GET', body) => { const r = await fetch('https://api.appstoreconnect.apple.com/v1/' + p, { method, body: body ? JSON.stringify(body) : undefined, headers: { Authorization: 'Bearer ' + jwt(), 'Content-Type': 'application/json' } });
  const j = await r.json().catch(() => ({})); return { s: r.status, ok: r.status < 300, j, d: j.data, e: (j.errors || []).map(x => (x.code || '') + ' ' + (x.title || '') + ' / ' + (x.detail || '') + (x.meta && x.meta.associatedErrors ? ' ← ' + Object.values(x.meta.associatedErrors).flat().map(y => (y.code || '') + ' ' + (y.detail || y.title || '')).join(' ; ') : '')).join(' | ').slice(0, 2400) }; };
const die = (m, r) => { console.log('NG  ' + m, r ? r.s + ' ' + r.e : ''); process.exit(1); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const A = await api('apps?filter[bundleId]=' + BUNDLE + '&fields[apps]=bundleId,name,primaryLocale'); const app = (A.d || [])[0]; if (!app) die('アプリが見つかりません', A);
console.log('アプリ:', app.attributes.name, ' 番号:', app.id, ' おもな言語:', app.attributes.primaryLocale);
const versions = async () => { const r = await api('apps/' + app.id + '/appStoreVersions?filter[platform]=IOS&limit=10&include=build&fields[appStoreVersions]=versionString,appStoreState,appVersionState,releaseType,createdDate,build&fields[builds]=version,processingState'); if (!r.ok) die('版の一覧が読めません', r);
  const B = Object.fromEntries((r.j.included || []).filter(x => x.type === 'builds').map(x => [x.id, x.attributes]));
  return r.d.map(v => ({ id: v.id, v: v.attributes.versionString, st: v.attributes.appVersionState || v.attributes.appStoreState, rel: v.attributes.releaseType, at: v.attributes.createdDate, b: (() => { const d = v.relationships && v.relationships.build && v.relationships.build.data; return d && B[d.id] ? B[d.id].version : ''; })() })); };
const locs = async vid => { const r = await api('appStoreVersions/' + vid + '/appStoreVersionLocalizations?fields[appStoreVersionLocalizations]=locale,whatsNew&limit=50'); if (!r.ok) die('言語ごとの文が読めません', r); return r.d.map(x => ({ id: x.id, locale: x.attributes.locale, whatsNew: x.attributes.whatsNew || '' })); };
const builds = async () => { const r = await api('builds?filter[app]=' + app.id + '&filter[processingState]=PROCESSING,FAILED,INVALID,VALID&sort=-uploadedDate&limit=8&include=preReleaseVersion&fields[builds]=version,processingState,expired,uploadedDate,usesNonExemptEncryption,preReleaseVersion&fields[preReleaseVersions]=version'); if (!r.ok) die('ビルドの一覧が読めません', r);
  const P = Object.fromEntries((r.j.included || []).filter(x => x.type === 'preReleaseVersions').map(x => [x.id, x.attributes.version]));
  return r.d.map(x => ({ id: x.id, n: x.attributes.version, st: x.attributes.processingState, exp: x.attributes.expired, at: x.attributes.uploadedDate, enc: x.attributes.usesNonExemptEncryption, v: (() => { const d = x.relationships && x.relationships.preReleaseVersion && x.relationships.preReleaseVersion.data; return d ? P[d.id] : ''; })() })); };
const subs = async () => { const r = await api('reviewSubmissions?filter[app]=' + app.id + '&filter[platform]=IOS&limit=10&fields[reviewSubmissions]=state,submittedDate,platform'); if (!r.ok) { console.log('（審査の一覧は読めません）', r.s, r.e); return []; } return r.d.map(x => ({ id: x.id, st: x.attributes.state, at: x.attributes.submittedDate })); };
const show = async () => { const V = await versions(); console.log('--- 版'); for (const v of V) console.log(' ', v.v, v.st, 'ビルド' + (v.b || '（なし）'), '公開のしかた:' + v.rel, (v.at || '').slice(0, 16));
  const Bs = await builds(); console.log('--- 新しいビルド'); for (const x of Bs) console.log(' ', x.v, 'ビルド' + x.n, x.st, x.exp ? '期限切れ' : '', '暗号の申告:' + x.enc, (x.at || '').slice(0, 16));
  { const r = await api('apps/' + app.id + '/buildUploads?limit=6&sort=-uploadedDate'); console.log('--- 上げた記録'); if (!r.ok) console.log('  （読めません）', r.s, r.e.slice(0, 300)); else for (const x of r.d) { const a = x.attributes || {}, st = a.state || {}; console.log(' ', a.cfBundleShortVersionString, 'ビルド' + a.cfBundleVersion, st.state || JSON.stringify(st).slice(0, 80), (a.uploadedDate || a.createdDate || '').slice(0, 16), [...(st.errors || []), ...(st.warnings || [])].map(e => (e.code || '') + ' ' + (e.description || '')).join(' ; ').slice(0, 600)); } }
  const S = await subs(); console.log('--- 審査'); for (const x of S) console.log(' ', x.st, (x.at || '').slice(0, 16)); if (!S.length) console.log('  （なし）');
  for (const v of V.slice(0, 2)) { console.log('--- 「このバージョンの新機能」', v.v); for (const l of await locs(v.id)) console.log('  [' + l.locale + ']', JSON.stringify(l.whatsNew)); }
  const I = await api('apps/' + app.id + '/inAppPurchasesV2?limit=50&fields[inAppPurchases]=productId,state'); if (I.ok) { console.log('--- アプリ内課金'); for (const x of I.d) console.log(' ', x.attributes.productId, x.attributes.state); }
  return { V, Bs, S }; };
if (mode === 'status') { await show(); process.exit(0); }
// iapnew … iap-new.json の商品を1つ登録する（種類・名前・値段・売る国・審査用の画像）。もうある物は作り直さず、足りない所だけ入れる。審査にはまだ出さない
if (mode === 'iapnew') {
  const N = JSON.parse(fs.readFileSync(new URL('./iap-new.json', import.meta.url), 'utf8'));
  const r = await api('apps/' + app.id + '/inAppPurchasesV2?limit=50'); if (!r.ok) die('商品が読めません', r);
  let x = r.d.find(y => y.attributes.productId === N.productId);
  if (!x) { const c = await api('../v2/inAppPurchases', 'POST', { data: { type: 'inAppPurchases', attributes: { name: N.name, productId: N.productId, inAppPurchaseType: 'CONSUMABLE', reviewNote: N.reviewNote }, relationships: { app: { data: { type: 'apps', id: app.id } } } } }); if (!c.ok) die('商品を作れません', c); x = c.d; console.log('OK  商品を作りました', N.productId); }
  const own = { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: x.id } } };
  const L = await api('../v2/inAppPurchases/' + x.id + '/inAppPurchaseLocalizations?limit=50'); if (!L.ok) die('文が読めません', L);
  for (const [locale, t] of Object.entries(N.loc)) { if (L.d.some(l => l.attributes.locale === locale)) continue; const c = await api('inAppPurchaseLocalizations', 'POST', { data: { type: 'inAppPurchaseLocalizations', attributes: { locale, name: t[0], description: t[1] }, relationships: own } }); if (!c.ok) die('[' + locale + '] の文を入れられません', c); console.log('OK  文', locale); }
  const S = await api('inAppPurchasePriceSchedules/' + x.id + '/manualPrices?limit=5');
  if (!S.ok || !S.d.length) { const P = await api('../v2/inAppPurchases/' + x.id + '/pricePoints?filter[territory]=JPN&limit=8000'); if (!P.ok) die('値段の一覧が読めません', P);
    const pt = P.d.find(y => +y.attributes.customerPrice === N.yen); if (!pt) die('日本の ' + N.yen + ' 円がありません');
    const c = await api('inAppPurchasePriceSchedules', 'POST', { data: { type: 'inAppPurchasePriceSchedules', relationships: { inAppPurchase: { data: { type: 'inAppPurchases', id: x.id } }, baseTerritory: { data: { type: 'territories', id: 'JPN' } }, manualPrices: { data: [{ type: 'inAppPurchasePrices', id: '${p}' }] } } },
      included: [{ type: 'inAppPurchasePrices', id: '${p}', attributes: { startDate: null }, relationships: { inAppPurchaseV2: own.inAppPurchaseV2, inAppPurchasePricePoint: { data: { type: 'inAppPurchasePricePoints', id: pt.id } } } }] }); if (!c.ok) die('値段を入れられません', c); console.log('OK  値段', N.yen, '円'); }
  const V = await api('../v2/inAppPurchases/' + x.id + '/inAppPurchaseAvailability');
  if (!V.ok || !V.d) { const T = await api('territories?limit=200'); if (!T.ok) die('国の一覧が読めません', T); const c = await api('inAppPurchaseAvailabilities', 'POST', { data: { type: 'inAppPurchaseAvailabilities', attributes: { availableInNewTerritories: true }, relationships: { inAppPurchase: { data: { type: 'inAppPurchases', id: x.id } }, availableTerritories: { data: T.d.map(t => ({ type: 'territories', id: t.id })) } } } }); if (!c.ok) die('売る国を入れられません', c); console.log('OK  売る国', T.d.length); }
  const I = await api('../v2/inAppPurchases/' + x.id + '/appStoreReviewScreenshot');
  if (!I.d) { const f = fs.readFileSync(new URL('./' + N.shot, import.meta.url)); const c = await api('inAppPurchaseAppStoreReviewScreenshots', 'POST', { data: { type: 'inAppPurchaseAppStoreReviewScreenshots', attributes: { fileName: N.shot, fileSize: f.length }, relationships: own } }); if (!c.ok) die('画像を入れられません', c);
    for (const o of c.d.attributes.uploadOperations) { const u = await fetch(o.url, { method: o.method, headers: Object.fromEntries(o.requestHeaders.map(h => [h.name, h.value])), body: f.subarray(o.offset, o.offset + o.length) }); if (!u.ok) die('画像を送れません ' + u.status); }
    const d = await api('inAppPurchaseAppStoreReviewScreenshots/' + c.d.id, 'PATCH', { data: { type: 'inAppPurchaseAppStoreReviewScreenshots', id: c.d.id, attributes: { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(f).digest('hex') } } }); if (!d.ok) die('画像を確定できません', d); console.log('OK  審査用の画像'); await sleep(15000); }
}
// iapshow … アプリ内課金の商品の設定（種類・名前・値段・売る国の数・審査用の画像の有無）を見るだけ
if (mode === 'iapshow' || mode === 'iapnew') {
  const r = await api('apps/' + app.id + '/inAppPurchasesV2?limit=50'); if (!r.ok) die('商品が読めません', r);
  for (const x of r.d) { console.log('---', x.attributes.productId, JSON.stringify(x.attributes));
    const L = await api('../v2/inAppPurchases/' + x.id + '/inAppPurchaseLocalizations?limit=50'); for (const l of L.d || []) console.log('  文', JSON.stringify(l.attributes));
    const P = await api('inAppPurchasePriceSchedules/' + x.id + '/manualPrices?include=inAppPurchasePricePoint,territory&limit=50'); console.log('  値段', P.ok ? (P.j.included || []).map(y => y.type === 'territories' ? y.id : JSON.stringify(y.attributes)).join(' ') : P.s + ' ' + P.e);
    const B = await api('inAppPurchasePriceSchedules/' + x.id + '/baseTerritory'); console.log('  基準の国', B.d && B.d.id);
    const V = await api('../v2/inAppPurchases/' + x.id + '/inAppPurchaseAvailability?include=availableTerritories&limit[availableTerritories]=50'); console.log('  売る国', V.ok ? JSON.stringify(V.d.attributes) + ' ' + JSON.stringify(((V.d.relationships || {}).availableTerritories || {}).meta || {}) + ' 例 ' + (V.j.included || []).slice(0, 5).map(y => y.id).join() : V.s + ' ' + V.e);
    const I = await api('../v2/inAppPurchases/' + x.id + '/appStoreReviewScreenshot'); console.log('  審査用の画像', I.d ? JSON.stringify({ n: I.d.attributes.fileName, st: I.d.attributes.assetDeliveryState && I.d.attributes.assetDeliveryState.state }) : 'なし'); }
  process.exit(0);
}
// reviews … 新しいレビューを見るだけ（題名・星・日付・返事の有無。本文は先頭だけ）
// reply   … review-reply.json の題名（title）と本文の書き出し（starts）が合うレビュー1件に、body の文で返事を出す。もう返事があれば出さない（12/21）
if (mode === 'reviews' || mode === 'reply') {
  const r = await api('apps/' + app.id + '/customerReviews?sort=-createdDate&limit=50&include=response'); if (!r.ok) die('レビューが読めません', r);
  const resp = new Set((r.j.included || []).filter(x => x.type === 'customerReviewResponses').map(x => x.id));
  const has = x => !!(x.relationships && x.relationships.response && x.relationships.response.data);
  if (mode === 'reviews') { for (const x of r.d) { const a = x.attributes; console.log('--- ' + a.createdDate + ' 星' + a.rating + ' [' + a.territory + '] ' + JSON.stringify(a.title) + (has(x) ? ' （返事あり）' : '') + '\n    ' + JSON.stringify(String(a.body || '').slice(0, 80))); } process.exit(0); }
  const R = JSON.parse(fs.readFileSync(new URL('./review-reply.json', import.meta.url), 'utf8'));
  const hit = r.d.filter(x => x.attributes.title === R.title && String(x.attributes.body || '').startsWith(R.starts));
  if (hit.length !== 1) die('合うレビューが ' + hit.length + ' 件（1件の時だけ返事を出す）');
  const x = hit[0]; if (has(x)) { console.log('このレビューにはもう返事があります。出しません'); process.exit(0); }
  const w = await api('customerReviewResponses', 'POST', { data: { type: 'customerReviewResponses', attributes: { responseBody: R.body }, relationships: { review: { data: { type: 'customerReviews', id: x.id } } } } });
  if (!w.ok) die('返事を出せません', w);
  console.log('OK  返事を出しました（状態：' + (w.d.attributes.state || '') + '）。App Store の審査の後に表示されます');
  process.exit(0);
}
if (mode === 'listing') {   // 言語ごとのストアの文（説明・キーワード・宣伝文・URL・サブタイトル）を見るだけ。どれも App Store に公開される文なので、ログに出してよい
  const V = await versions(), v = V.find(x => x.v === ver) || V[0];
  const r = await api('appStoreVersions/' + v.id + '/appStoreVersionLocalizations?limit=50'); if (!r.ok) die('言語ごとの文が読めません', r);
  for (const x of r.d) { const a = x.attributes; console.log('--- 版 ' + v.v + ' [' + a.locale + ']'); for (const k of ['description', 'keywords', 'promotionalText', 'supportUrl', 'marketingUrl']) console.log('  ' + k + ': ' + JSON.stringify(a[k])); }
  const ai = await api('apps/' + app.id + '/appInfos?limit=10'); for (const info of (ai.d || [])) { const L = await api('appInfos/' + info.id + '/appInfoLocalizations?limit=50'); for (const x of (L.d || [])) { const a = x.attributes; console.log('--- アプリの情報 ' + (info.attributes.state || info.attributes.appStoreState) + ' [' + a.locale + '] name=' + JSON.stringify(a.name) + ' subtitle=' + JSON.stringify(a.subtitle) + ' privacyPolicyUrl=' + JSON.stringify(a.privacyPolicyUrl)); } }
  process.exit(0);
}
if (mode === 'cancel') {   // 審査待ちの版を審査から取り下げる（App Store Connect の「審査から取り下げ」と同じ）。審査中・承認ずみの版には何もしない
  if (!ver) die('取り下げる版を付けてください');
  const v = (await versions()).find(x => x.v === ver); if (!v) die('版 ' + ver + ' がありません');
  if (v.st !== 'WAITING_FOR_REVIEW') die('版 ' + ver + ' は審査待ちではありません: ' + v.st);
  let hit = null; for (const S of (await subs()).filter(x => x.st === 'WAITING_FOR_REVIEW')) { const it = await api('reviewSubmissions/' + S.id + '/items?include=appStoreVersion&limit=20');
    if (it.ok && (it.d || []).some(x => x.relationships && x.relationships.appStoreVersion && x.relationships.appStoreVersion.data && x.relationships.appStoreVersion.data.id === v.id)) { hit = S; break; } }
  if (!hit) die('版 ' + ver + ' の入った審査待ちの申し込みが見つかりません');
  const r = await api('reviewSubmissions/' + hit.id, 'PATCH', { data: { type: 'reviewSubmissions', id: hit.id, attributes: { canceled: true } } }); if (!r.ok) die('取り下げられません', r);
  console.log('OK  版 ' + ver + ' を審査から取り下げました: ' + (r.d && r.d.attributes && r.d.attributes.state));
  await sleep(4000); await show(); process.exit(0);
}
if (mode === 'release') {   // 承認ずみで公開待ち（手動）の版を App Store に公開する。版とビルド番号が合っている時だけ
  if (!ver || !bno) die('公開する版とビルド番号を付けてください');
  const v = (await versions()).find(x => x.v === ver); if (!v) die('版 ' + ver + ' がありません');
  if (v.st !== 'PENDING_DEVELOPER_RELEASE') die('版 ' + ver + ' は公開待ちではありません: ' + v.st);
  if (String(v.b || '') !== String(bno)) die('版 ' + ver + ' のビルドが ' + bno + ' ではありません: ' + v.b);
  const r = await api('appStoreVersionReleaseRequests', 'POST', { data: { type: 'appStoreVersionReleaseRequests', relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: v.id } } } } }); if (!r.ok) die('公開できません', r);
  console.log('OK  版 ' + ver + '（ビルド' + bno + '）を公開しました');
  await sleep(4000); await show(); process.exit(0);
}
if (!ver || !bno) die('版とビルド番号を付けてください');
const EDIT = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'];
if (mode === 'prepare') {
  const WN = JSON.parse(fs.readFileSync(new URL('./whatsnew-' + ver + '.json', import.meta.url), 'utf8'));
  let V = await versions(), v = V.find(x => x.v === ver);
  if (!v) { const prev = V[0]; const r = await api('appStoreVersions', 'POST', { data: { type: 'appStoreVersions', attributes: { platform: 'IOS', versionString: ver, ...(prev && prev.rel ? { releaseType: prev.rel === 'SCHEDULED' ? 'MANUAL' : prev.rel } : {}) }, relationships: { app: { data: { type: 'apps', id: app.id } } } } });
    if (!r.ok) die('版 ' + ver + ' を作れません', r); console.log('OK  版 ' + ver + ' を作りました'); V = await versions(); v = V.find(x => x.v === ver); }
  if (!EDIT.includes(v.st)) die('版 ' + ver + ' は今は直せない状態です: ' + v.st);
  if (v.rel !== 'MANUAL') { const r = await api('appStoreVersions/' + v.id, 'PATCH', { data: { type: 'appStoreVersions', id: v.id, attributes: { releaseType: 'MANUAL' } } }); if (!r.ok) die('公開のしかたを「手動」にできません', r); console.log('OK  公開のしかたを「手動」にしました（承認されても、公開ボタンを押すまで出ない）'); }
  let b = null; for (let i = 0; i < 40; i++) { b = (await builds()).find(x => x.n === String(bno) && x.v === ver); if (b && b.st === 'VALID') break; console.log('  ビルド' + bno + ' の処理待ち…', b ? b.st : '（まだ見えない）'); if (b && (b.st === 'INVALID' || b.st === 'FAILED')) die('ビルドが使えません: ' + b.st); await sleep(30000); }
  if (!b || b.st !== 'VALID') die('ビルド' + bno + ' の処理が終わりません');
  if (b.enc == null) { const r = await api('builds/' + b.id, 'PATCH', { data: { type: 'builds', id: b.id, attributes: { usesNonExemptEncryption: false } } }); console.log(r.ok ? 'OK  暗号の申告（使っていない）を入れました' : 'NG  暗号の申告 ' + r.s + ' ' + r.e); }
  { const r = await api('appStoreVersions/' + v.id + '/relationships/build', 'PATCH', { data: { type: 'builds', id: b.id } }); if (!r.ok) die('ビルドを選べません', r); console.log('OK  ビルド' + bno + ' を選びました'); }
  for (const l of await locs(v.id)) { const t = WN[l.locale] || WN['*']; if (!t) { console.log('  [' + l.locale + '] の文が whatsnew に無いので、そのまま'); continue; }
    const r = await api('appStoreVersionLocalizations/' + l.id, 'PATCH', { data: { type: 'appStoreVersionLocalizations', id: l.id, attributes: { whatsNew: t } } }); if (!r.ok) die('[' + l.locale + '] の文を入れられません', r); console.log('OK  [' + l.locale + '] の文を入れました'); }
  { const sf = new URL('./subtitle.json', import.meta.url); if (fs.existsSync(sf)) {   // アプリ名の下の一言（サブタイトル）。言語ごと。審査に出す版と一緒にしか変えられない
    const SUB = JSON.parse(fs.readFileSync(sf, 'utf8')), ai = await api('apps/' + app.id + '/appInfos?fields[appInfos]=appStoreState,state&limit=10'); if (!ai.ok) die('アプリの情報が読めません', ai);
    const info = (ai.d || []).find(x => !['READY_FOR_SALE', 'READY_FOR_DISTRIBUTION', 'REPLACED_WITH_NEW_INFO'].includes(x.attributes.state || x.attributes.appStoreState)); if (!info) die('直せるアプリの情報がありません（サブタイトル）');
    const L = await api('appInfos/' + info.id + '/appInfoLocalizations?fields[appInfoLocalizations]=locale,name,subtitle&limit=50'); if (!L.ok) die('サブタイトルが読めません', L);
    for (const [loc, sub] of Object.entries(SUB)) { if (sub.length > 30) die('[' + loc + '] のサブタイトルが30文字を超えています');
      const x = (L.d || []).find(y => y.attributes.locale === loc);
      if (x && x.attributes.subtitle === sub) { console.log('OK  [' + loc + '] のサブタイトルは入っています'); continue; }
      const r = x ? await api('appInfoLocalizations/' + x.id, 'PATCH', { data: { type: 'appInfoLocalizations', id: x.id, attributes: { subtitle: sub } } })
                  : await api('appInfoLocalizations', 'POST', { data: { type: 'appInfoLocalizations', attributes: { locale: loc, name: app.attributes.name, subtitle: sub }, relationships: { appInfo: { data: { type: 'appInfos', id: info.id } } } } });
      if (!r.ok) die('[' + loc + '] のサブタイトルを入れられません', r); console.log('OK  [' + loc + '] のサブタイトルを入れました: ' + sub); } } }
  { const lf = new URL('./listing.json', import.meta.url); if (fs.existsSync(lf)) {   // 日本語以外のストアのページ（説明・キーワード・宣伝文・URL）。listing.json の言語だけ入れる
    const LS = JSON.parse(fs.readFileSync(lf, 'utf8')), r0 = await api('appStoreVersions/' + v.id + '/appStoreVersionLocalizations?limit=50'); if (!r0.ok) die('言語ごとの文が読めません', r0);
    for (const [loc, o] of Object.entries(LS)) { const x = r0.d.find(y => y.attributes.locale === loc), at = {}; for (const k of ['description', 'keywords', 'promotionalText', 'supportUrl', 'marketingUrl']) if (o[k] != null) at[k] = o[k];
      if ((at.keywords || '').length > 100) die('[' + loc + '] のキーワードが100文字を超えています'); if ((at.promotionalText || '').length > 170) die('[' + loc + '] の宣伝文が170文字を超えています');
      const r = x ? await api('appStoreVersionLocalizations/' + x.id, 'PATCH', { data: { type: 'appStoreVersionLocalizations', id: x.id, attributes: at } })
                  : await api('appStoreVersionLocalizations', 'POST', { data: { type: 'appStoreVersionLocalizations', attributes: { locale: loc, ...at, whatsNew: WN[loc] || WN['*'] }, relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: v.id } } } } });
      if (!r.ok) die('[' + loc + '] のページの文を入れられません', r); console.log('OK  [' + loc + '] のページの文を入れました');
      if (o.privacyPolicyUrl) { const ai = await api('apps/' + app.id + '/appInfos?limit=10'), info = (ai.d || []).find(y => !['READY_FOR_SALE', 'READY_FOR_DISTRIBUTION', 'REPLACED_WITH_NEW_INFO'].includes(y.attributes.state || y.attributes.appStoreState)); if (!info) die('直せるアプリの情報がありません（プライバシーポリシー）');
        const L = await api('appInfos/' + info.id + '/appInfoLocalizations?limit=50'), y = (L.d || []).find(z => z.attributes.locale === loc); if (!y) die('[' + loc + '] のアプリの情報がありません');
        const r2 = await api('appInfoLocalizations/' + y.id, 'PATCH', { data: { type: 'appInfoLocalizations', id: y.id, attributes: { privacyPolicyUrl: o.privacyPolicyUrl } } }); if (!r2.ok) die('[' + loc + '] のプライバシーポリシーを入れられません', r2); console.log('OK  [' + loc + '] のプライバシーポリシーのURLを入れました'); } } } }
  { const nf = new URL('./reviewnotes-' + ver + '.txt', import.meta.url); if (fs.existsSync(nf)) {   // 審査メモ（App Review への説明）。連絡先などはログに出さない
    const notes = fs.readFileSync(nf, 'utf8').trim(); const g = await api('appStoreVersions/' + v.id + '/appStoreReviewDetail');
    if (g.ok && g.d && g.d.id) { const r = await api('appStoreReviewDetails/' + g.d.id, 'PATCH', { data: { type: 'appStoreReviewDetails', id: g.d.id, attributes: { notes } } }); if (!r.ok) die('審査メモを入れられません', r); console.log('OK  審査メモを入れました（' + notes.length + '文字）'); }
    else die('審査の連絡先の欄がまだ無いので、審査メモを入れられません。App Store Connect で入れてから、もう一度 prepare を動かしてください', g); } }
  await show(); process.exit(0);
}
if (mode === 'submit') {
  const V = await versions(), v = V.find(x => x.v === ver); if (!v) die('版 ' + ver + ' がありません。先に prepare を動かしてください');
  if (v.rel !== 'MANUAL') die('版 ' + ver + ' の公開のしかたが「手動」ではありません（' + v.rel + '）。先に prepare を動かしてください');
  if (v.b !== String(bno)) die('版 ' + ver + ' に選ばれているビルドが ' + (v.b || 'なし') + ' です（' + bno + ' のはず）');
  if (!EDIT.includes(v.st)) die('版 ' + ver + ' は今は出せない状態です: ' + v.st);
  { const nf = new URL('./reviewnotes-' + ver + '.txt', import.meta.url); if (fs.existsSync(nf)) { const g = await api('appStoreVersions/' + v.id + '/appStoreReviewDetail'); const have = (g.d && g.d.attributes && g.d.attributes.notes || '').trim(); if (have !== fs.readFileSync(nf, 'utf8').trim()) die('審査メモが入っていません（または内容が違います）。先に prepare を動かしてください'); console.log('OK  審査メモが入っていることを確かめました'); } }
  for (const l of await locs(v.id)) if (!l.whatsNew.trim()) die('[' + l.locale + '] の「このバージョンの新機能」が空です');
  let S = (await subs()).find(x => x.st === 'READY_FOR_REVIEW');
  if (!S) { const r = await api('reviewSubmissions', 'POST', { data: { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: { data: { type: 'apps', id: app.id } } } } }); if (!r.ok) die('審査の申し込みを作れません', r); S = { id: r.d.id }; console.log('OK  審査の申し込みを作りました'); }
  { const have = await api('reviewSubmissions/' + S.id + '/items?include=appStoreVersion&limit=20'); const inIt = have.ok && (have.d || []).some(x => x.relationships && x.relationships.appStoreVersion && x.relationships.appStoreVersion.data && x.relationships.appStoreVersion.data.id === v.id);
    if (!inIt) { const r = await api('reviewSubmissionItems', 'POST', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: { data: { type: 'reviewSubmissions', id: S.id } }, appStoreVersion: { data: { type: 'appStoreVersions', id: v.id } } } } }); if (!r.ok) die('版を審査の申し込みに入れられません', r); console.log('OK  版 ' + ver + ' を申し込みに入れました'); } }
  { const f = new URL('./iap-new.json', import.meta.url);   // 新しい商品（iap-new.json）が「出せる」状態なら、版より先に商品も審査に出す
    if (fs.existsSync(f)) { const pid = JSON.parse(fs.readFileSync(f, 'utf8')).productId, r = await api('apps/' + app.id + '/inAppPurchasesV2?limit=50'), x = (r.d || []).find(y => y.attributes.productId === pid); if (!x) die('商品 ' + pid + ' が見つかりません', r);
      if (x.attributes.state === 'READY_TO_SUBMIT') { const c = await api('inAppPurchaseSubmissions', 'POST', { data: { type: 'inAppPurchaseSubmissions', relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: x.id } } } } }); if (!c.ok) die('商品 ' + pid + ' を審査に出せません（版もまだ出していません）', c); console.log('OK  商品 ' + pid + ' を審査に出しました'); }
      else if (['WAITING_FOR_REVIEW', 'IN_REVIEW', 'APPROVED'].includes(x.attributes.state)) console.log('商品 ' + pid + ' は出してあります: ' + x.attributes.state);
      else die('商品 ' + pid + ' は出せない状態です: ' + x.attributes.state); } }
  { const r = await api('reviewSubmissions/' + S.id, 'PATCH', { data: { type: 'reviewSubmissions', id: S.id, attributes: { submitted: true } } }); if (!r.ok) die('審査に出せません', r); console.log('OK  審査に出しました: ' + (r.d && r.d.attributes && r.d.attributes.state)); }
  await sleep(4000); await show(); process.exit(0);
}
die('やることは status / prepare / submit / cancel / release のどれかです');
