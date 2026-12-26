# 衣装GLBの「長さ0の法線」を、まわりの面から求め直す（位置で溶接して面積で平均→12回ならす）。
# 法線が0の点は縁取りがずれず、縁取りの面がすその表へ透けて黒い三角に見えた。
import json, struct, sys
import numpy as np
p = sys.argv[1]; b = bytearray(open(p, 'rb').read()); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); b0 = 20 + jl + 8
pr = j['meshes'][0]['primitives'][0]
def arr(i, dt, k):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; o = b0 + v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(bytes(b[o:o + a['count'] * k * 4]), dt).reshape(a['count'], k).copy(), o
P, _ = arr(pr['attributes']['POSITION'], np.float32, 3); N, no = arr(pr['attributes']['NORMAL'], np.float32, 3); I, _ = arr(pr['indices'], np.uint32, 1); I = I.reshape(-1, 3)
key = np.round(P / 1e-4).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); W = inv.max() + 1
fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
acc = np.zeros((W, 3))
for k in range(3): np.add.at(acc, inv[I[:, k]], fn)
acc /= np.linalg.norm(acc, axis=1, keepdims=True) + 1e-12
# ならす（となりの溶接点の平均）
E = np.r_[np.c_[inv[I[:, 0]], inv[I[:, 1]]], np.c_[inv[I[:, 1]], inv[I[:, 2]]], np.c_[inv[I[:, 2]], inv[I[:, 0]]]]
for _ in range(12):
    s = acc.copy(); np.add.at(s, E[:, 0], acc[E[:, 1]]); np.add.at(s, E[:, 1], acc[E[:, 0]]); acc = s / (np.linalg.norm(s, axis=1, keepdims=True) + 1e-12)
bad = np.linalg.norm(N, axis=1) < 0.5
if len(sys.argv) > 2:   # 骨の番号を渡すと、その骨の点だけ直す（紋付袴の紐・すその折り返しは、縁取りを出さないため わざと0）
    B, _ = arr(pr['attributes']['_BONE'], np.float32, 1); bad &= np.isin(B.ravel(), [float(v) for v in sys.argv[2:]])
N[bad] = acc[inv[bad]]
b[no:no + N.nbytes] = N.astype(np.float32).tobytes(); open(p, 'wb').write(bytes(b))
print('直した法線', int(bad.sum()), '/', len(N))
