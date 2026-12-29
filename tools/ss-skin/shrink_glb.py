"""衣装GLBを小さくする：同じ点をまとめ、番号・法線・UV・骨を整数にし、絵のJPEGを圧縮し直す（形と面は変えない）
  python3 shrink_glb.py <元glb> <出力glb> <JPEGの質>
ゲームの読み込みが normalized の整数を読める版で使う。"""
import io, json, struct, sys
import numpy as np
from PIL import Image
src, dst, q = sys.argv[1], sys.argv[2], int(sys.argv[3])
b = open(src, 'rb').read(); jl = struct.unpack_from('<I', b, 12)[0]; j = json.loads(b[20:20+jl]); b0 = 28+jl
pr = j['meshes'][0]['primitives'][0]


def acc(i):
    x = j['accessors'][i]; v = j['bufferViews'][x['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[x['type']]
    return np.frombuffer(b, {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[x['componentType']], x['count']*n, b0+v.get('byteOffset', 0)+x.get('byteOffset', 0)).reshape(-1, n)


P, N, UV, B = (acc(pr['attributes'][k]) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0', '_BONE')); I = acc(pr['indices']).ravel()
assert set(pr['attributes']) == {'POSITION', 'NORMAL', 'TEXCOORD_0', '_BONE'} and UV.min() >= 0 and UV.max() <= 1
n8 = np.round(np.clip(N, -1, 1)*127).astype(np.int8); u16 = np.round(UV*65535).astype(np.uint16); b8 = B.astype(np.uint8)
row = np.concatenate([P.view(np.uint8).reshape(len(P), -1), n8.view(np.uint8), u16.view(np.uint8).reshape(len(P), -1), b8], 1)
used = np.zeros(len(P), bool); used[I] = True; keep = B.ravel() == 33   # 袴は点の並びをゲームが使うので、まとめない
key = np.concatenate([row, np.where(keep, np.arange(len(P))+1, 0).astype('<u4').view(np.uint8).reshape(-1, 4)], 1)
_, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); rep = first[inv.ravel()]
sel = np.zeros(len(P), bool); sel[rep[used | keep]] = True; new = np.cumsum(sel)-1; I = new[rep[I]]; assert sel.sum() < 65536
im = j['images'][0]; v = j['bufferViews'][im['bufferView']]; o = b0+v.get('byteOffset', 0)
f = io.BytesIO(); Image.open(io.BytesIO(b[o:o+v['byteLength']])).convert('RGB').save(f, 'JPEG', quality=q, optimize=True, progressive=True)
blobs, accs = [f.getvalue()], []


def add(a, ct, typ, norm=False, **kw):
    accs.append(dict(bufferView=len(blobs), componentType=ct, count=len(a), type=typ, **({'normalized': True} if norm else {}), **kw)); blobs.append(a.tobytes()); return len(accs)-1


p = P[sel]
pr['attributes'] = {'POSITION': add(p, 5126, 'VEC3', min=p.min(0).tolist(), max=p.max(0).tolist()), 'NORMAL': add(n8[sel], 5120, 'VEC3', True),
                    'TEXCOORD_0': add(u16[sel], 5123, 'VEC2', True), '_BONE': add(b8[sel], 5121, 'SCALAR')}
pr['indices'] = add(I.astype(np.uint16)[:, None], 5123, 'SCALAR')
out, vs = b'', []
for d in blobs: vs.append(dict(buffer=0, byteOffset=len(out), byteLength=len(d))); out += d+b'\0'*(-len(d) % 4)
im['bufferView'] = 0; im['mimeType'] = 'image/jpeg'; j['bufferViews'] = vs; j['accessors'] = accs; j['buffers'] = [{'byteLength': len(out)}]
js = json.dumps(j, separators=(',', ':')).encode(); js += b' '*(-len(js) % 4)
open(dst, 'wb').write(b'glTF'+struct.pack('<III', 2, 28+len(js)+len(out), len(js))+b'JSON'+js+struct.pack('<I', len(out))+b'BIN\0'+out)
print('点', len(P), '→', int(sel.sum()), '面', len(I)//3, '絵', len(blobs[0]), '全体', len(b), '→', 28+len(js)+len(out))
