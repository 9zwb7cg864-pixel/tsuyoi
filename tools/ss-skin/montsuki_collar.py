"""紋付袴：えりを首に沿わせ、首とえりの間のすき間をなくす（montsuki_motion.py の出力にかける仕上げ）

  python3 montsuki_collar.py <元glb> <出力glb>

1. 首（骨37）のくびれを戻し、えりの中を体で満たす
2. 胸元の布（骨38・43）を体の近くへ寄せる
3. 頭の断面を測り、首を一周する半襟（白）と衿（黒）を厚みつきで作り直す
"""
import json, struct, sys
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

src, dst = sys.argv[1:3]
b = open(src, 'rb').read(); jl = struct.unpack_from('<I', b, 12)[0]; j = json.loads(b[20:20+jl]); b0 = 28+jl
pr = j['meshes'][0]['primitives'][0]


def acc(i):
    x = j['accessors'][i]; v = j['bufferViews'][x['bufferView']]
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[x['type']]; dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[x['componentType']]
    return np.frombuffer(b, dt, x['count']*n, b0+v.get('byteOffset', 0)+x.get('byteOffset', 0)).reshape(-1, n).copy()


A = {k: acc(i) for k, i in pr['attributes'].items()}
P = A['POSITION'].astype(float); UV = A['TEXCOORD_0']; B = A['_BONE'].ravel(); I = acc(pr['indices']).reshape(-1, 3).astype(np.int64)
smooth = lambda t: np.clip(t, 0, 1)**2*(3-2*np.clip(t, 0, 1))

# 古い衿（白い線＋黒い帯）だけを外す：白と黒地の決まったUVだけでできた、V字の高さの部品
lining = UV[(B == 38) & (abs(UV-[.11169434, .3410848]).max(1) < 1e-4)][0]
w = np.unique(np.round(P, 5), axis=0, return_inverse=True)[1].ravel()
e = np.concatenate([I[:, :2], I[:, 1:]]); n = w.max()+1
part = connected_components(coo_matrix((np.ones(len(e)), (w[e[:, 0]], w[e[:, 1]])), (n, n)), directed=False)[1][w]
drop = []
for c in np.unique(part[B == 38]):
    v = part == c
    black = np.linalg.norm(UV[v]-lining, axis=1) < 1e-4
    if len(np.unique(UV[v], axis=0)) <= 2 and black.any() and .54 < P[v, 1].min() and P[v, 1].max() > .69:
        drop.append(c)
        if not black.all(): ivory = UV[v][~black][0]
print('外した古い衿', len(drop)); assert len(drop) == 3
I = I[~np.isin(part[I[:, 0]], drop)]

# 首のくびれを戻す（見えない衿の下だけ細いまま）
h = B == 37; y = P[:, 1]
old = h*np.clip((.70-y)/.092, 0, 1); new = h*np.clip((.595-y)/.06, 0, 1)
P[:, 0] *= (1-.42*new)/(1-.42*old); P[:, 2] *= (1-.59*new)/(1-.59*old)
# 胸元の布を寄せる
f = np.isin(B, [38, 43])*smooth((y-.47)/.13)*smooth((P[:, 2]-.0)/.06)*smooth((.15-abs(P[:, 0]))/.05)
P[:, 2] -= .026*f

# 頭の断面の半径。試合とホームで頭の傾きが違うので、大きい方に合わせる
CZ = -.008; T = I[B[I[:, 0]] == 37]
heads = []
for tilt in (-.206, -.36):
    q = P[T].copy(); cy, sy = np.cos(tilt), np.sin(tilt); yy, zz = q[..., 1]-.66, q[..., 2].copy()
    q[..., 1] = .66+cy*yy-sy*zz; q[..., 2] = sy*yy+cy*zz; heads.append(q)


def radius(ang, yv):
    d = np.array([np.sin(ang), 0, np.cos(ang)]); o = np.array([0, yv, CZ]); best = 0
    for q in heads:
        e1, e2 = q[:, 1]-q[:, 0], q[:, 2]-q[:, 0]; pv = np.cross(d, e2); det = (e1*pv).sum(1)
        ok = abs(det) > 1e-12; det = np.where(ok, det, 1); tv = o-q[:, 0]
        u = (tv*pv).sum(1)/det; qv = np.cross(tv, e1); v = (qv*d).sum(1)/det; t = (e2*qv).sum(1)/det
        m = ok & (u >= -1e-6) & (v >= -1e-6) & (u+v <= 1+1e-6) & (t > 0) & (t < .135)
        if m.any(): best = max(best, t[m].max())
    return best


TIP, SIDE, BACK = .606, .700, .718
def line(a):   # 衿の上の縁の高さ。前はV字、横から後ろは首の後ろへゆるく上がる
    a = abs(a); s = np.radians(72)
    return TIP+(SIDE-TIP)*(np.sin(a)/np.sin(s))**.92 if a < s else SIDE+(BACK-SIDE)*smooth((a-s)/(np.pi-s))


N = 73; ang = np.linspace(-np.pi, np.pi, N)
R = np.array([[radius(a, line(a)-d) for d in (0, .012, .045)] for a in ang])
R[0] = R[-1] = np.maximum(R[1], R[-2])   # 真後ろは面の継ぎ目で測り損ねる
k = np.array([1, 4, 6, 4, 1])/16
for c in range(3):   # 頭の粗い面の角を衿に写さない
    s = R[:-1, c]
    s = np.maximum(s, sum(kk*np.roll(s, i-2) for i, kk in enumerate(k)))
    for _ in range(2): s = sum(kk*np.roll(s, i-2) for i, kk in enumerate(k))   # 左右は頭の形のまま（そろえるとすき間が出る）
    R[:, c] = np.r_[s, s[0]]+.001
R[:, 1] = np.maximum(R[:, 1], R[:, 0]-.004); R[:, 2] = np.maximum(R[:, 2], R[:, 1]-.004)
print('首の半径 前/横/後ろ', R[36].round(3), R[50].round(3), R[0].round(3))
nv, nu, nn, ni = [], [], [], []


# 衿より上へ飛び出した羽織の切れ端は、衿の中へ下げる
r0 = np.hypot(P[:, 0], P[:, 2]-CZ); a0 = np.arctan2(P[:, 0], P[:, 2]-CZ); top = np.array([line(a) for a in a0])-.024
m = np.isin(B, [30, 38, 43]) & (r0 < .165) & (P[:, 1] > top)
P[m, 1] = top[m]
r1 = np.interp(a0[m], ang, R[:, 1])+.004; q = np.minimum(1, r1/r0[m])
P[m, 0] *= q; P[m, 2] = CZ+(P[m, 2]-CZ)*q
print('衿の中へ入れた点', m.sum())
# 腕を上げた時に袖山の内側の端が衿へかぶらないよう、少し下げる
m = np.isin(B, [41, 42]); P[m, 1] -= .026*smooth((.215-abs(P[m, 0]))/.07)*smooth((P[m, 1]-.60)/.07)
# 胸元の布に残った肌色の切れ端は黒い裏地にする
from PIL import Image; import io
iv = j['bufferViews'][j['images'][0]['bufferView']]; o = b0+iv.get('byteOffset', 0)
img = np.asarray(Image.open(io.BytesIO(b[o:o+iv['byteLength']])).convert('RGB')).astype(int); H, W = img.shape[:2]
F = np.where(np.isin(B[I[:, 0]], [38, 43]) & (P[I].mean(1)[:, 1] > .5))[0]; bad = np.zeros(len(F), bool)
for wt in [((i+.3)/12.9, (k2+.3)/12.9, (12-i-k2+.3)/12.9) for i in range(13) for k2 in range(13-i)]:
    u = np.einsum('ijk,j->ik', UV[I[F]], wt); c = img[np.clip((u[:, 1]*H).astype(int), 0, H-1), np.clip((u[:, 0]*W).astype(int), 0, W-1)]
    bad |= (c[:, 0] > 90) & (c[:, 0]-c[:, 1] > 55) & (c[:, 0]-c[:, 2] > 65)
print('黒くした面', bad.sum())
under = np.where((B[I[:, 0]] == 37) & (P[I][:, :, 1].max(1) < .59))[0]   # 衿の下に隠れる首の先も黒に
F = np.r_[F[bad], under]; bad = np.ones(len(F), bool)
x = I[F[bad]].ravel(); base = len(P)   # 面だけ点を複製して1色に（となりの絵をにじませない）
P = np.vstack([P, P[x]]); B = np.r_[B, B[x]]; UV = np.vstack([UV, np.tile(lining, (len(x), 1))]).astype(np.float32)
A['NORMAL'] = np.vstack([A['NORMAL'], A['NORMAL'][x]]); I[F[bad]] = (base+np.arange(len(x))).reshape(-1, 3)


def tube(prof, uv, a_range, ink):
    """prof(i) = 断面の (r, y) の列。閉じた輪にして厚みを出す"""
    base = len(P)+len(nv); idx = list(a_range); m = len(prof(idx[0])); pts = []
    for i in idx:
        for r, yy in prof(i): pts.append([r*np.sin(ang[i]), yy, CZ+r*np.cos(ang[i])])
    pts = np.array(pts); tris = []
    for a in range(len(idx)-1):
        for c in range(m):
            p, q = a*m+c, a*m+(c+1) % m; tris += [[p, p+m, q+m], [p, q+m, q]]
    tris = np.array(tris); g = np.zeros_like(pts); fn = np.cross(pts[tris[:, 1]]-pts[tris[:, 0]], pts[tris[:, 2]]-pts[tris[:, 0]])
    ctr = np.repeat(pts.reshape(-1, m, 3).mean(1), m, 0)
    if ((pts[tris].mean(1)-ctr[tris[:, 0]])*fn).sum() < 0: tris = tris[:, ::-1]; fn = -fn
    for c in range(3): np.add.at(g, tris[:, c], fn)
    g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-12)
    g *= np.tile(ink, len(idx))[:, None]   # 縁取りの太さ。衿どうしの重なり目には線を出さない
    nv.extend(pts); nn.extend(g); nu.extend([uv]*len(pts)); ni.extend((tris+base).tolist())


L = [line(a) for a in ang]
tube(lambda i: [(R[i, 0]-.006, L[i]-.004), (R[i, 0]+.002, L[i]+.001), (R[i, 0]+.008, L[i]-.001),
                (R[i, 1]+.012, L[i]-.016), (R[i, 1]-.006, L[i]-.018)], ivory, range(N), [.02]*5)
tube(lambda i: [(R[i, 1]+.002, L[i]-.012), (R[i, 1]+.013, L[i]-.0095), (R[i, 1]+.018, L[i]-.013),
                (R[i, 2]+.024, L[i]-.052), (R[i, 2]+.002, L[i]-.054)], lining, range(N), [.02, .1, .2, 1, .5])

P = np.vstack([P, nv]); m = len(nv)
A['POSITION'] = P.astype(np.float32); A['NORMAL'] = np.vstack([A['NORMAL'], nn]).astype(np.float32)
A['TEXCOORD_0'] = np.vstack([UV, nu]).astype(np.float32); A['_BONE'] = np.r_[B, np.full(m, 38)].astype(A['_BONE'].dtype)[:, None]
I = np.vstack([I, ni]).astype(np.uint32)
# 使わなくなった点は残す（袴の点の番号をゲームが使うため）
blobs = [b[o:o+iv['byteLength']]]
views, accs = [None], []
for k2, arr in list(A.items())+[('idx', I.reshape(-1, 1))]:
    i = pr['indices'] if k2 == 'idx' else pr['attributes'][k2]; x = dict(j['accessors'][i]); x.pop('byteOffset', None)
    x.update(count=len(arr), bufferView=len(blobs), componentType=5125 if k2 == 'idx' else 5126)
    if 'min' in x: x['min'], x['max'] = arr.min(0).tolist(), arr.max(0).tolist()
    if k2 == 'idx': pr['indices'] = len(accs)
    else: pr['attributes'][k2] = len(accs)
    accs.append(x); blobs.append(arr.tobytes())
out, vs = b'', []
for d in blobs:
    vs.append(dict(buffer=0, byteOffset=len(out), byteLength=len(d))); out += d+b'\0'*(-len(d) % 4)
j['images'][0]['bufferView'] = 0; j['bufferViews'] = vs; j['accessors'] = accs; j['buffers'][0]['byteLength'] = len(out)
js = json.dumps(j).encode(); js += b' '*(-len(js) % 4)
open(dst, 'wb').write(b'glTF'+struct.pack('<III', 2, 28+len(js)+len(out), len(js))+b'JSON'+js+struct.pack('<I', len(out))+b'BIN\0'+out)
print('面', len(I), '大きさ', 28+len(js)+len(out))
