// アプリのID（com.sausagesmash.game）で「Appleでサインイン」を使えるようにする（もう使えるなら何もしない）。
// TestFlight に上げる前に1回呼ぶ。鍵は App Store Connect の API キー（ビルドと同じもの）。
import fs from 'node:fs'; import crypto from 'node:crypto';
const [keyPath, kid, iss, bundle = 'com.sausagesmash.game'] = process.argv.slice(2);
const b = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
const hp = b({ alg: 'ES256', kid, typ: 'JWT' }) + '.' + b({ iss, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' });
const jwt = hp + '.' + crypto.sign('sha256', Buffer.from(hp), { key: fs.readFileSync(keyPath), dsaEncoding: 'ieee-p1363' }).toString('base64url');
const api = async (p, o = {}) => { const r = await fetch('https://api.appstoreconnect.apple.com/v1/' + p, { ...o, headers: { Authorization: 'Bearer ' + jwt, 'Content-Type': 'application/json' } }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const L = await api('bundleIds?filter[identifier]=' + bundle + '&include=bundleIdCapabilities&limit=50');
const id = (L.j.data || []).find(x => x.attributes && x.attributes.identifier === bundle);
if (!id) { console.log('アプリのIDが見つかりません', L.s, JSON.stringify(L.j.errors || '').slice(0, 300)); process.exit(1); }
const caps = (L.j.included || []).filter(x => x.type === 'bundleIdCapabilities').map(x => x.attributes.capabilityType);
console.log('今の機能:', caps.join(', ') || '（なし）');
if (caps.includes('APPLE_ID_AUTH')) { console.log('Appleでサインイン：もう使えます'); process.exit(0); }
const R = await api('bundleIdCapabilities', { method: 'POST', body: JSON.stringify({ data: { type: 'bundleIdCapabilities', attributes: { capabilityType: 'APPLE_ID_AUTH', settings: [{ key: 'APPLE_ID_AUTH_APP_CONSENT', options: [{ key: 'PRIMARY_APP_CONSENT' }] }] }, relationships: { bundleId: { data: { type: 'bundleIds', id: id.id } } } } }) });
console.log('Appleでサインインを足す:', R.s, R.s < 300 ? 'できました' : JSON.stringify(R.j.errors || R.j).slice(0, 500));
process.exit(R.s < 300 ? 0 : 1);
