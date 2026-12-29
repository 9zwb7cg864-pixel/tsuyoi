# 衣装GLBの小さな穴（境界の輪）をふさぐ。--ymin/--ymax の高さにある、辺が --maxlen 本以下の輪だけ。
# 使い方: python3 fill_holes.py <glb> [--ymin 0.05 --ymax 0.36 --maxlen 8]
import json, struct, argparse
import numpy as np
from collections import defaultdict
ap = argparse.ArgumentParser(); ap.add_argument('glb'); ap.add_argument('--ymin', type=float, default=0.05); ap.add_argument('--ymax', type=float, default=0.36); ap.add_argument('--maxlen', type=int, default=8)
a = ap.parse_args()
b = open(a.glb, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); b0 = 20 + jl + 8
binlen = struct.unpack('<I', b[20 + jl:24 + jl])[0]; binb = bytearray(b[b0:b0 + binlen])
pr = j['meshes'][0]['primitives'][0]
def view(i):
    x = j['accessors'][i]; v = j['bufferViews'][x['bufferView']]; return x, v
xp, vp = view(pr['attributes']['POSITION']); P = np.frombuffer(bytes(binb), np.float32, xp['count'] * 3, vp.get('byteOffset', 0)).reshape(-1, 3)
xi, vi = view(pr['indices']); assert xi['componentType'] == 5125 and pr['indices'] == len(j['accessors']) - 1 or True
I = np.frombuffer(bytes(binb), np.uint32, xi['count'], vi.get('byteOffset', 0) + xi.get('byteOffset', 0)).reshape(-1, 3)
key = np.round(P / 1e-4).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
rep = {}
for k in range(len(inv)): rep.setdefault(inv[k], k)
cnt = defaultdict(int); dire = {}
for t in I:
    w = inv[t]
    for p, q in ((w[0], w[1]), (w[1], w[2]), (w[2], w[0])):
        cnt[(min(p, q), max(p, q))] += 1; dire[(p, q)] = 1
nxt = {}
for (p, q), c in cnt.items():
    if c != 1: continue
    if (p, q) in dire: nxt[q] = p   # 穴の輪は逆向きにたどる
    else: nxt[p] = q
new = []; seen = set(); pos = np.zeros((inv.max() + 1, 3)); pos[inv] = P
for s in list(nxt):
    if s in seen: continue
    loop = [s]; cur = s; ok = True
    while True:
        cur = nxt.get(cur)
        if cur is None or len(loop) > a.maxlen: ok = False; break
        if cur == s: break
        loop.append(cur)
    for v in loop: seen.add(v)
    if not ok or len(loop) < 3: continue
    ys = pos[loop, 1]
    if ys.min() < a.ymin or ys.max() > a.ymax: continue
    for k in range(1, len(loop) - 1): new.append([rep[loop[0]], rep[loop[k]], rep[loop[k + 1]]])
    print('穴', len(loop), '辺 y=%.3f' % ys.mean(), 'x=%.3f z=%.3f' % tuple(pos[loop][:, [0, 2]].mean(0)))
if not new: print('穴なし'); raise SystemExit
I2 = np.concatenate([I, np.array(new, np.uint32)]).astype(np.uint32)
# 索引を最後に付け直す（BINの最後へ）
off = len(binb); off += (4 - off % 4) % 4; binb += b'\0' * (off - len(binb)); binb += I2.tobytes()
j['bufferViews'].append({'buffer': 0, 'byteOffset': off, 'byteLength': I2.nbytes, 'target': 34963})
xi = dict(xi); xi['bufferView'] = len(j['bufferViews']) - 1; xi['count'] = int(I2.size); xi.pop('byteOffset', None)
j['accessors'].append(xi); pr['indices'] = len(j['accessors']) - 1
j['buffers'][0]['byteLength'] = len(binb)
js = json.dumps(j).encode(); js += b' ' * ((4 - len(js) % 4) % 4); binb += b'\0' * ((4 - len(binb) % 4) % 4)
open(a.glb, 'wb').write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(binb)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(binb)) + b'BIN\0' + bytes(binb))
print('ふさいだ三角形', len(new))
