# 衣装GLBの絵の色味だけを直す（形は変えない）。Tripoが黄ばませた白・暗くした肌を、案の絵の色へ寄せる
#   python3 tone_region.py <glb> --from R G B --to R G B --tol 45 [--box X0 X1 Y0 Y1 Z0 Z1]
# 決まった色に近い画素ほど強く、(to/from) を掛ける。濃淡は残る。--box は、その範囲の面の画素だけ
import argparse, io, json, struct
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
ap = argparse.ArgumentParser(); ap.add_argument('glb')
ap.add_argument('--from', dest='src', type=float, nargs=3, default=[0, 0, 0]); ap.add_argument('--to', type=float, nargs=3, default=[0, 0, 0])
ap.add_argument('--rect', type=int, nargs=4, action='append', default=[], help='絵の中の四角（画素）を、左右の色でならして消す（Tripoが描いた小さなゴミ）')
ap.add_argument('--tol', type=float, default=45); ap.add_argument('--box', type=float, nargs=6); ap.add_argument('--paint', action='store_true', help='掛けずに to の色で塗る')
a = ap.parse_args()
b = open(a.glb, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); b0 = 28 + jl
iv = j['images'][0]['bufferView']; v = j['bufferViews'][iv]; o = b0 + v.get('byteOffset', 0)
img = Image.open(io.BytesIO(b[o:o + v['byteLength']])).convert('RGB'); W, H = img.size
f = np.asarray(img).astype(np.float32)
hue = lambda c: c / (np.linalg.norm(c, axis=-1, keepdims=True) + 1e-6)
src = np.array(a.src, np.float32); to = np.array(a.to, np.float32)
for x0, y0, x1, y1 in a.rect:
    L = f[y0:y1, x0 - 4:x0].mean(1); R = f[y0:y1, x1:x1 + 4].mean(1); u = np.linspace(0, 1, x1 - x0)[None, :, None]
    f[y0:y1, x0:x1] = L[:, None] * (1 - u) + R[:, None] * u
w = np.clip(1.5 - np.linalg.norm(f - src, axis=2) / a.tol, 0, 1)
if a.src == a.to and not a.paint: w[:] = 0
if a.box:
    def acc(i):
        x = j['accessors'][i]; q = j['bufferViews'][x['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[x['type']]
        return np.frombuffer(b, np.float32 if x['componentType'] == 5126 else np.uint32, x['count'] * n, b0 + q.get('byteOffset', 0)).reshape(-1, n)
    at = j['meshes'][0]['primitives'][0]; P = acc(at['attributes']['POSITION']); UV = acc(at['attributes']['TEXCOORD_0']); I = acc(at['indices']).reshape(-1, 3)
    c = P[I].mean(1); x = a.box; T = np.where((c[:, 0] > x[0]) & (c[:, 0] < x[1]) & (c[:, 1] > x[2]) & (c[:, 1] < x[3]) & (c[:, 2] > x[4]) & (c[:, 2] < x[5]))[0]
    mk = Image.new('L', (W, H), 0); d = ImageDraw.Draw(mk)
    for t in T: d.polygon([(UV[k, 0] * W, UV[k, 1] * H) for k in I[t]], fill=255)
    w = w * (np.asarray(mk.filter(ImageFilter.MaxFilter(5))) > 0)
w = w[..., None]
f = f * (1 - w) + (np.broadcast_to(to, f.shape) if a.paint else np.clip(f * to / np.maximum(src, 1), 0, 255)) * w
buf = io.BytesIO(); Image.fromarray(np.clip(f, 0, 255).astype(np.uint8)).save(buf, 'JPEG', quality=88); new = buf.getvalue()
chunks = []; off = 0
for i, q in enumerate(j['bufferViews']):
    d = new if i == iv else b[b0 + q.get('byteOffset', 0):b0 + q.get('byteOffset', 0) + q['byteLength']]
    q['byteOffset'] = off; q['byteLength'] = len(d); d += b'\0' * (-len(d) % 4); chunks.append(d); off += len(d)
bn = b''.join(chunks); j['buffers'][0]['byteLength'] = len(bn); js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(a.glb, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(bn)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bn), 0x004E4942) + bn)
print('塗り直した画素', int((w > .5).sum()), 'バイト', 28 + len(js) + len(bn))
