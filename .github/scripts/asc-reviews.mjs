// App Store Connect：アプリのレビューを見る・レビューに開発者として返信する（鍵は TestFlight に上げるのと同じ API キー）。
// 使い方: node asc-reviews.mjs <鍵のファイル> <鍵の番号> <発行者> <やること> <レビューの番号> <返信の文>
//   list  … 新しい順にレビューを見るだけ（番号・日付・星・国・題・本文・返信済みか）。アプリ内課金の種類も出す。何も変えない
//   reply … 番号のレビューに返信する（App Store に公開される）。ひろとさんの「はい」をもらった文だけ使う
// ログは誰でも見られる所に出る。出すのは App Store で公開されているレビューと、公開される返信の文だけ
import fs from 'node:fs'; import crypto from 'node:crypto';
const [keyPath, kid, iss, mode = 'list', rid = '', text = ''] = process.argv.slice(2), BUNDLE = 'com.sausagesmash.game';
const key = fs.readFileSync(keyPath), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => { const now = Math.floor(Date.now() / 1000), hp = b64({ alg: 'ES256', kid, typ: 'JWT' }) + '.' + b64({ iss, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' });
  return hp + '.' + crypto.sign('sha256', Buffer.from(hp), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url'); };
const api = async (p, method = 'GET', body) => { const r = await fetch('https://api.appstoreconnect.apple.com/v1/' + p, { method, body: body ? JSON.stringify(body) : undefined, headers: { Authorization: 'Bearer ' + jwt(), 'Content-Type': 'application/json' } });
  const j = await r.json().catch(() => ({})); return { s: r.status, ok: r.status < 300, j, d: j.data, e: (j.errors || []).map(x => (x.code || '') + ' ' + (x.title || '') + ' / ' + (x.detail || '')).join(' | ') }; };
const die = (m, r) => { console.log('NG  ' + m, r ? r.s + ' ' + r.e : ''); process.exit(1); };
const A = await api('apps?filter[bundleId]=' + BUNDLE + '&fields[apps]=name'); const app = (A.d || [])[0]; if (!app) die('アプリが見つかりません', A);
if (mode === 'list') {
  const I = await api('apps/' + app.id + '/inAppPurchasesV2?limit=50&fields[inAppPurchases]=productId,inAppPurchaseType,state');
  console.log('--- アプリ内課金（商品・種類・状態）'); if (I.ok) for (const x of I.d) console.log(' ', x.attributes.productId, x.attributes.inAppPurchaseType, x.attributes.state); else console.log('  （読めません）', I.s, I.e);
  const R = await api('apps/' + app.id + '/customerReviews?sort=-createdDate&limit=40&include=response&fields[customerReviews]=rating,title,body,createdDate,territory,response');
  if (!R.ok) die('レビューが読めません', R);
  const has = new Set((R.j.included || []).filter(x => x.type === 'customerReviewResponses').map(x => x.id));
  console.log('--- レビュー（新しい順）');
  for (const x of R.d) { const a = x.attributes, rs = x.relationships && x.relationships.response && x.relationships.response.data;
    console.log('[' + x.id + '] ' + (a.createdDate || '').slice(0, 16) + ' 星' + a.rating + ' ' + a.territory + (rs && has.has(rs.id) ? ' 返信済み' : '') + '\n  題: ' + a.title + '\n  本文: ' + String(a.body || '').replace(/\s+/g, ' ')); }
  process.exit(0);
}
if (mode === 'reply') {
  if (!rid || !text.trim()) die('レビューの番号と返信の文を付けてください');
  const r = await api('customerReviewResponses', 'POST', { data: { type: 'customerReviewResponses', attributes: { responseBody: text }, relationships: { review: { data: { type: 'customerReviews', id: rid } } } } });
  if (!r.ok) die('返信できませんでした', r);
  console.log('OK  返信しました:', r.d.id, r.d.attributes && r.d.attributes.state); process.exit(0);
}
die('やることは list か reply です');
