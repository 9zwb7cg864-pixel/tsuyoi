# 衣装GLBの一部（位置の範囲内の面）の、決まった色に近い画素だけを別の色に塗り替える（明るさの濃淡は残す）
# 例：ひつじの背中の結び（こげ茶→案の絵の金）
#   python3 recolor_region.py <glb> --box X0 X1 Y0 Y1 Z0 Z1 --from 70 40 25 --tol 70 --to 225 175 60
import sys, io, json, struct, argparse
import numpy as np
from PIL import Image, ImageDraw
ap = argparse.ArgumentParser(); ap.add_argument('glb')
ap.add_argument('--box', type=float, nargs=6, required=True); ap.add_argument('--from', dest='src', type=int, nargs=3, required=True)
ap.add_argument('--tol', type=float, default=70); ap.add_argument('--to', type=int, nargs=3, required=True)
a = ap.parse_args()
b = open(a.glb, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); b0 = 20 + jl + 8
pr = j['meshes'][0]['primitives'][0]
def acc(i):
    x = j['accessors'][i]; v = j['bufferViews'][x['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[x['type']]
    return np.frombuffer(b, dtype=np.float32 if x['componentType'] == 5126 else np.uint32, count=x['count'] * n, offset=b0 + v.get('byteOffset', 0)).reshape(x['count'], n)
P = acc(pr['attributes']['POSITION']); UV = acc(pr['attributes']['TEXCOORD_0']); I = acc(pr['indices'])[:, 0].reshape(-1, 3)
iv = j['bufferViews'][j['images'][0]['bufferView']]; o = b0 + iv.get('byteOffset', 0)
img = Image.open(io.BytesIO(b[o:o + iv['byteLength']])).convert('RGB'); W, H = img.size
x0, x1, y0, y1, z0, z1 = a.box; c = P[I].mean(1)
T = np.where((c[:, 0] > x0) & (c[:, 0] < x1) & (c[:, 1] > y0) & (c[:, 1] < y1) & (c[:, 2] > z0) & (c[:, 2] < z1))[0]
mask = Image.new('L', (W, H), 0); d = ImageDraw.Draw(mask)
for t in T: d.polygon([(UV[k, 0] * W, UV[k, 1] * H) for k in I[t]], fill=255)
m = np.asarray(mask) > 0; px = np.asarray(img).copy(); f = px.astype(np.float32)
near = np.linalg.norm(f - np.array(a.src), axis=2) < a.tol
sel = m & near
lum = f.mean(2, keepdims=True) / max(1, np.mean(a.src))
new = np.clip(lum * np.array(a.to, np.float32), 0, 255).astype(np.uint8)
px[sel] = new[sel]
print(f'面 {len(T)}・塗り替えた画素 {int(sel.sum())}')
buf = io.BytesIO(); Image.fromarray(px).save(buf, 'JPEG', quality=92); jp = buf.getvalue()
# 画像を差し替えて書き直す（画像は bufferView 0 にある前提＝build_cos.py の出力）
assert j['images'][0]['bufferView'] == 0
binb = b[b0:b0 + struct.unpack('<I', b[20 + jl:24 + jl])[0]]
old = iv['byteLength']; pad = lambda x: x + b'\0' * ((4 - len(x) % 4) % 4)
rest_off = iv.get('byteOffset', 0) + ((old + 3) // 4) * 4
newbin = pad(jp) + binb[rest_off:]; delta = len(pad(jp)) - rest_off
iv['byteLength'] = len(jp)
for k, v in enumerate(j['bufferViews']):
    if k != 0: v['byteOffset'] = v.get('byteOffset', 0) + delta
j['buffers'][0]['byteLength'] = len(newbin)
js = json.dumps(j).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
out = b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(newbin)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(newbin)) + b'BIN\0' + newbin
open(a.glb, 'wb').write(out)
