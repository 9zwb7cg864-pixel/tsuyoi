#!/usr/bin/env python3
"""Tripoで作った「衣装を着たキャラ」のGLBを、ゲーム用の cos_<名前>.glb にする。

サンタ衣装（2026-12）で通ったやり方をそのまま自動にしたもの:
  1. meshopt圧縮をほどく（decode.mjs）
  2. 向きをそろえる（Tripoは前が+x → ゲームは前が+z、右手がx<0）。横幅0.91に拡大
  3. たて：腕の高さを0.705に合わせ、そこから下の胴は「ゲームの胴の下端」まで縦につぶす（上は平行移動だけ）
  4. 脚とくつは捨てて、sausage3.glb の脚とくつ（y<0.335）に差し替え（Tripoの脚は膜・がに股が出る）。
     足のテクスチャはソーセージのを全キャラ共通で使う
  5. 腕は芯を骨の線（肩→手首）に寄せ、そでを細くする
  6. 骨の印 _BONE を付ける（上着・帽子は位置に関係なく胴=0）
  7. 縁取り用に法線をならす（目のでこぼこで黒い殻が飛び出さないように）。法線は必ずfloat32
  8. 書き出し（属性ごとに別のbufferView、テクスチャはTripo 2048 + 足 1024 の横並びJPEG）

使い方:
  python3 build_cos.py tripo.glb ../../cos_<キャラ>_<名前>.glb [--sleeve 0.55] [--smooth 12] [--flip]
"""
import argparse, io, json, os, struct, subprocess, sys, tempfile
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'sausage-smash')   # ゲームのフォルダ
BASE = os.path.join(GAME, 'sausage3.glb')             # 脚とくつの元

# ゲームの骨（game.html の SAUB と同じ値）
SH = np.array([0.10, 0.707, -0.07]); EL = np.array([0.21, 0.707, -0.07]); WR = np.array([0.397, 0.70, -0.04])
HIP_Y = 0.335          # これより下は脚とくつ（sausage3のまま）
CROTCH = 0.07          # 脚のあいだはこれだけ上まで捨てる（お尻の結び目）
ARM_Y = 0.705          # 腕の芯の高さ
WIDTH = 0.91           # 指先から指先まで


# ---------------------------------------------------------------- GLB 読み書き
def load_glb(path):
    b = open(path, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jl]); b0 = 20 + jl + 8

    def acc(i):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a['componentType']]
        es = np.dtype(dt).itemsize * n; st = bv.get('byteStride', es)
        o = b0 + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        raw = np.frombuffer(b, np.uint8, (a['count'] - 1) * st + es, o)
        arr = np.lib.stride_tricks.as_strided(raw, (a['count'], es), (st, 1)).copy().view(dt).reshape(a['count'], n)
        return arr if n > 1 else arr[:, 0]

    pr = j['meshes'][0]['primitives'][0]
    if len(j['meshes']) > 1 or len(j['meshes'][0]['primitives']) > 1:
        sys.exit('メッシュが複数ある：Tripoで「分割しない」で作り直す')
    mat = j['materials'][pr.get('material', 0)]
    tex = mat['pbrMetallicRoughness']['baseColorTexture']['index']
    im = j['images'][j['textures'][tex]['source']]
    bv = j['bufferViews'][im['bufferView']]; o = b0 + bv.get('byteOffset', 0)
    img = Image.open(io.BytesIO(b[o:o + bv['byteLength']])).convert('RGB')
    A = {k: acc(v).astype(np.float32) if k != '_BONE' else acc(v) for k, v in pr['attributes'].items()}
    return A, acc(pr['indices']).astype(np.uint32).reshape(-1, 3), img


def write_glb(path, P, N, UV, BN, I, jpg, B2=None, BW=None):
    chunks, views, accs = [], [], []

    def add(data, target=None):
        off = sum(len(c) for c in chunks)
        chunks.append(data + b'\0' * (-len(data) % 4))
        v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target: v['target'] = target
        views.append(v); return len(views) - 1

    img_v = add(jpg)

    def acc(arr, typ, ct, target, mm=False):
        a = {'bufferView': add(arr.tobytes(), target), 'componentType': ct, 'count': len(arr), 'type': typ}
        if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        accs.append(a); return len(accs) - 1

    attrs = {'POSITION': acc(P.astype(np.float32), 'VEC3', 5126, 34962, True),
             'NORMAL': acc(N.astype(np.float32), 'VEC3', 5126, 34962),          # float32必須（int8だと縁取りが巨大化した）
             'TEXCOORD_0': acc(UV.astype(np.float32), 'VEC2', 5126, 34962),
             '_BONE': acc(BN.astype(np.float32), 'SCALAR', 5126, 34962)}
    if B2 is not None:   # 2つ目の骨と、1つ目の骨の重み（肩あてなど、胴と腕のあいだで少しずつ動く点）
        attrs['_BONE2'] = acc(B2.astype(np.float32), 'SCALAR', 5126, 34962)
        attrs['_BW'] = acc(BW.astype(np.float32), 'SCALAR', 5126, 34962)
    ix = acc(I.reshape(-1).astype(np.uint32), 'SCALAR', 5125, 34963)
    j = {'asset': {'version': '2.0', 'generator': 'sausage-smash tools/skin/build_cos.py'},
         'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0}],
         'meshes': [{'primitives': [{'attributes': attrs, 'indices': ix, 'material': 0, 'mode': 4}]}],
         'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0}, 'doubleSided': True}],
         'textures': [{'source': 0, 'sampler': 0}], 'samplers': [{}],
         'images': [{'bufferView': img_v, 'mimeType': 'image/jpeg'}],
         'accessors': accs, 'bufferViews': views}
    bin_ = b''.join(chunks); js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    j['buffers'] = [{'byteLength': len(bin_)}]
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_))
    out += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bin_), 0x004E4942) + bin_
    open(path, 'wb').write(out)


# ---------------------------------------------------------------- 形の処理
def sm(t):
    t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)


def surface_points(P, I, n=20, seed=0):
    r = np.random.default_rng(seed).random((len(I), n, 2))
    r = np.where(r.sum(2, keepdims=True) > 1, 1 - r, r)
    return (P[I[:, 0]][:, None] * (1 - r.sum(2, keepdims=True)) + P[I[:, 1]][:, None] * r[..., :1] + P[I[:, 2]][:, None] * r[..., 1:]).reshape(-1, 3)


def weld_key(P):
    return np.unique(np.round(P, 5), axis=0, return_inverse=True)[1].ravel()


def smooth_normals(P, I, iters, keep=None):
    """位置で溶接 → 面積重みの法線 → となりと平均をiters回（縁取りが目のでこぼこで飛び出さないように）"""
    key = weld_key(P); nk = key.max() + 1
    F = key[I]
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    n = np.zeros((nk, 3))
    for k in range(3): np.add.at(n, F[:, k], fn)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    e = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]
    e = np.r_[e, e[:, ::-1]]
    deg = np.bincount(e[:, 0], minlength=nk)[:, None]
    for _ in range(iters):
        s = np.zeros_like(n); np.add.at(s, e[:, 0], n[e[:, 1]])
        n = 0.5 * n + 0.5 * s / np.maximum(deg, 1)
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    out = n[key]
    if keep is not None: out[keep] = 0  # 呼ぶ側で上書きする印
    return out.astype(np.float32)



def cap_bottom(P, I, UV):
    """下に開いた穴（脚や結び目を捨てた跡）をふさぐ。穴のふちの点を複製し、1色（ふちで一番多い色の点のUV）で扇形に張る"""
    e = np.sort(np.r_[I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]], 1)
    u, c = np.unique(e, axis=0, return_counts=True)
    b = u[c == 1]
    b = b[(P[b, 1] < HIP_Y + CROTCH + 0.03).all(1)]
    if not len(b): return I, P, UV
    adj = {}
    for x, y in b: adj.setdefault(x, []).append(y); adj.setdefault(y, []).append(x)
    seen = set(); loops = []
    for st in adj:
        if st in seen: continue
        lp = [st]; seen.add(st); prev = None; cur = st
        while True:
            nx = [n for n in adj[cur] if n != prev and n not in seen]
            if not nx: break
            prev, cur = cur, nx[0]; seen.add(cur); lp.append(cur)
        if len(lp) >= 3: loops.append(lp)
    newP = [P]; newUV = [UV]; tris = [I]; n = len(P); k = 0
    for lp in loops:
        lp = np.array(lp)
        uvc = UV[lp[len(lp) // 2]]
        q = np.r_[P[lp], [P[lp].mean(0)]]
        newP.append(q); newUV.append(np.tile(uvc, (len(q), 1)))
        m = len(lp); ids = n + np.arange(m); cen = n + m
        f = np.c_[ids, np.roll(ids, -1), np.full(m, cen)]
        tris.append(f); n += m + 1; k += 1          # 片面だけ（裏表両方だと法線が打ち消し合って黒くなった）
    print(f'下の穴 {k}個をふさいだ')
    return np.concatenate(tris).astype(I.dtype), np.concatenate(newP), np.concatenate(newUV).astype(UV.dtype)

def tri_raster(uv2, W, H):
    """UVの三角形(3,2)が覆う画素の (列, 行, 重心座標3) を返す"""
    px = uv2 * [W, H]
    x0, y0 = np.floor(px.min(0)).astype(int); x1, y1 = np.ceil(px.max(0)).astype(int)
    x0 = max(x0, 0); y0 = max(y0, 0); x1 = min(x1, W - 1); y1 = min(y1, H - 1)
    if x1 < x0 or y1 < y0: return None
    gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
    a, b, c = px
    d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(d) < 1e-12: return None
    l0 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / d
    l1 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / d
    l2 = 1 - l0 - l1
    m = (l0 > -0.02) & (l1 > -0.02) & (l2 > -0.02)
    if not m.any(): return None
    return (gx[m] - 0.5).astype(int), (gy[m] - 0.5).astype(int), np.c_[l0[m], l1[m], l2[m]]


def face_paint(img, P, I, UV, bP, bI, bUV, bimg, skin_fix=True, dy=0.13, project=True):
    """Tripoが顔を描かなかった頭に、sausage3の顔（目・まゆ・口）を正面から写す。頭のオレンジはsausage3の肌色へ"""
    t = np.asarray(img).copy(); H, W = t.shape[:2]
    bt = np.asarray(bimg); bh, bw = bt.shape[:2]
    skin = np.array([186, 83, 44], float)
    if skin_fix:   # Tripoの明るいオレンジ → sausage3の肌（明るさの比は残す）
        f = t.astype(float)
        om = (f[..., 0] > 150) & (f[..., 1] > 35) & (f[..., 1] < 125) & (f[..., 2] < 70) & (f[..., 0] > f[..., 1] * 1.9)
        k = np.clip(f[..., 0] / 235.0, 0.3, 1.2)[om]
        t[om] = np.clip(skin[None] * k[:, None], 0, 255).astype(np.uint8)
        # Tripoが肌に描いた細い線・しみ（顔の下書きの残り）を消す：まわりがほとんど肌の画素は肌の色で埋める（12/21「顔に変な線」）
        from PIL import ImageFilter
        sk = (np.linalg.norm(t.astype(float) - skin, axis=-1) < 60)
        def box(a_): return np.asarray(Image.fromarray(a_).filter(ImageFilter.BoxBlur(9))).astype(float)
        frac = box((sk * 255).astype(np.uint8)) / 255
        acc = np.stack([box((t[..., c] * sk).astype(np.uint8)) for c in range(3)], -1)
        fill = (~sk) & (frac > 0.6)
        t[fill] = np.clip(acc[fill] / frac[fill][:, None], 0, 255).astype(np.uint8)
        print(f'肌の上の線を消した画素 {int(fill.sum())}')
    if not project: return Image.fromarray(t)
    # sausage3 の正面の地図（x,y → 一番手前のUV）
    R = 0.0015; X0, X1, Y0, Y1 = -0.11, 0.11, 0.55, 1.02
    gw, gh = int((X1 - X0) / R), int((Y1 - Y0) / R)
    zb = np.full((gh, gw), -9.0); muv = np.zeros((gh, gw, 2))
    for tri in bI:
        q = bP[tri]
        if (np.abs(q[:, 0]) > 0.105).any() or q[:, 1].max() < Y0: continue
        g = tri_raster(np.c_[(q[:, 0] - X0) / (X1 - X0), (q[:, 1] - Y0) / (Y1 - Y0)], gw, gh)
        if g is None: continue
        cx, cy, l = g; z = l @ q[:, 2]; uv = l @ bUV[tri]
        w_ = z > zb[cy, cx]; zb[cy[w_], cx[w_]] = z[w_]; muv[cy[w_], cx[w_]] = uv[w_]
    bc = bt[np.clip((muv[..., 1] * bh).astype(int), 0, bh - 1), np.clip((muv[..., 0] * bw).astype(int), 0, bw - 1)].astype(float)
    feat = np.clip((np.linalg.norm(bc - skin, axis=-1) - 45) / 40, 0, 1) * (zb > -9)
    feat[: int((0.70 - Y0) / R)] = 0     # 顔（目・まゆ y0.71〜）より下は写さない：腕の付け根の茶色が ほおに黒いしみとして写っていた（紋付袴v5 12/21）
    # 対応：腕より上は縦にのばして頭のてっぺんを合わせる、横は頭の幅を合わせる
    head = (P[:, 1] > ARM_Y + 0.08) & (np.abs(P[:, 0]) < 0.15)     # 頭（腕・そでの先は入れない）
    top = P[:, 1].max(); ky = (top - ARM_Y) / (bP[:, 1].max() - ARM_Y)
    cw = np.percentile(np.abs(P[head, 0]), 99); bwid = np.percentile(np.abs(bP[(bP[:, 1] > ARM_Y + 0.08) & (np.abs(bP[:, 0]) < 0.105), 0]), 99)
    kx = bwid / cw
    n = 0
    for tri in I:
        q = P[tri]
        if q[:, 1].max() < ARM_Y - 0.02 + dy * 0.5: continue
        fn_ = np.cross(q[1] - q[0], q[2] - q[0]); ln = np.linalg.norm(fn_)
        if ln < 1e-12 or fn_[2] / ln < 0.2: continue
        g = tri_raster(UV[tri].astype(np.float64), W, H)
        if g is None: continue
        cx, cy, l = g; p3 = l @ q
        xb = p3[:, 0] * kx; yb = p3[:, 1] - dy
        gi = np.clip(((xb - X0) / R).astype(int), 0, gw - 1); gj = np.clip(((yb - Y0) / R).astype(int), 0, gh - 1)
        al = feat[gj, gi][:, None]
        cur = t[cy, cx].astype(float)
        if q[:, 1].min() > 0.8:      # えりより上：Tripoがほおに描いた茶色のしみ・赤い点も肌に
            wm = (cur[:, 0] > 80) & (cur[:, 0] > cur[:, 1] * 1.4)
            cur[wm] = skin
        isskin = np.linalg.norm(cur - skin, axis=1) < 60    # 服の上には描かない
        al = al * isskin[:, None]
        t[cy, cx] = (cur * (1 - al) + bc[gj, gi] * al).astype(np.uint8); n += int((al > 0.5).sum())
    print(f'顔を写した画素 {n}  （横{kx:.2f}倍・{dy}上へ）')
    return Image.fromarray(t)


def hakama_tubes(a, P, N, UV, BN, B2, BW, I, bP):
    """袴を左右2本の筒にする（紋付袴v3 12/21）。Tripoの袴は1本のスカートで、ゲームの大きく開いた脚を包めず箱のように見えた。
    筒は sausage3 の脚の芯にそって置き、もも(5/7)→すね(6/8)について動く（ひざは混ぜる、上の端は胴と混ぜる）。"""
    ycut, r0, r1 = a.hakamatube
    KN = 0.228
    drop = (P[I, 1].mean(1) < ycut) | (P[I, 1].min(1) < ycut - 0.03)   # すそから下へのびた細い面（Tripoの脚の残り）も
    I = I[~drop]
    if B2 is None: B2 = np.zeros(len(P), np.float32); BW = np.ones(len(P), np.float32)
    u0, v0, u1, v1 = a.hkuv
    ytop, ybot = HIP_Y - 0.005, 0.082
    ys = np.linspace(ytop, ybot, 16)
    NS = 32
    th = np.linspace(0, 2 * np.pi, NS + 1)
    TP, TN, TU, TB, T2, TW, TI = [], [], [], [], [], [], []
    for sd in (0, 1):
        sg = 1 if sd else -1
        for ri, y in enumerate(ys):
            m = (np.abs(bP[:, 1] - y) < 0.012) & (bP[:, 0] * sg > 0.005)
            cx, cz = (bP[m, 0].mean(), bP[m, 2].mean()) if m.any() else (sg * 0.06, 0.0)
            t = (ytop - y) / (ytop - ybot)
            r = r0 + (r1 - r0) * t
            rz = r * 1.1
            # 上の端は真ん中で左右がふれるように、内側を寄せる
            for k, a_ in enumerate(th):
                ca, sa = np.cos(a_), np.sin(a_)
                TP.append((cx + r * ca, y, cz + rz * sa))
                TN.append((ca, 0.0, sa))
                uu = (k / NS * 2) % 1.0 if k < NS // 2 else 1 - ((k / NS * 2) % 1.0)
                if k == NS: uu = 0.0
                if k == NS // 2: uu = 1.0
                TU.append((u0 + (u1 - u0) * uu, v0 + (v1 - v0) * t))
                if y > KN + 0.04:
                    b, b2, w = 5 + sd * 2, 0, 1.0
                    wt = sm((y - (HIP_Y - 0.05)) / 0.045)   # 腰のすぐ下は胴と混ぜる（羽織の中に隠れる）
                    if wt > 0: b, b2, w = 0, 5 + sd * 2, wt
                elif y < KN - 0.04:
                    b, b2, w = 6 + sd * 2, 0, 1.0
                else:
                    b, b2, w = 5 + sd * 2, 6 + sd * 2, float(sm((y - (KN - 0.04)) / 0.08))
                TB.append(b); T2.append(b2); TW.append(w)
        base = len(P) + len(TP) - 16 * (NS + 1) * 1
        for ri in range(15):
            for k in range(NS):
                p0 = base + ri * (NS + 1) + k; p1 = p0 + 1; q0 = p0 + NS + 1; q1 = q0 + 1
                TI.append((p0, p1, q0)); TI.append((p1, q1, q0))
    TP = np.array(TP); TN = np.array(TN); nT = len(TP)
    TI = np.array(TI)
    # 内側（すその中から見える面）：同じ点を複製して裏向きに
    allP = np.r_[P, TP]; allN = np.r_[N, TN]
    allUV = np.r_[UV, np.array(TU)]
    allB = np.r_[BN, TB]; allB2 = np.r_[B2, T2].astype(np.float32); allW = np.r_[BW, TW].astype(np.float32)
    I = np.r_[I, TI]
    print(f'袴の筒：Tripoの面を {int(drop.sum())} 捨て、筒 {len(TI)}面')
    return allP, allN, allUV, allB, allB2, allW, I


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('dst')
    ap.add_argument('--sleeve', type=float, default=0.55, help='肩口のそでの太さ（元の何倍）。手首に向かって1へ戻る')
    ap.add_argument('--smooth', type=int, default=40, help='縁取り用に法線をならす回数（12だと目と口のまわりに輪の線が出た→40）')
    ap.add_argument('--flip', action='store_true', help='前後が逆に出たとき')
    ap.add_argument('--hw', type=float, default=None, help='胴の半幅（腕との境目）。省くと自動')
    ap.add_argument('--legr', type=float, default=0.06, help='--cape のとき、脚の芯からこの距離までを脚として捨てる')
    ap.add_argument('--cape', action='store_true', help='腰より下の長いマント・すそを残す（脚とくつだけ捨てる。残した分は胴=0について動く）')
    ap.add_argument('--shoulder', type=float, default=None, help='肩あて・大きなえり・ケープの肩：胴の半幅からここ(--hw)まで、胴と上腕のあいだで少しずつ動かす（値＝胴の半幅。甲冑0.12 12/16）。腕をまっすぐ細くするのは --hw より外だけ')
    ap.add_argument('--capeaway', type=float, default=None, help='--shoulder と一緒に：腕の芯(y,z)からこの距離より離れた布は胴について動く（名探偵のケープ 0.08）')
    ap.add_argument('--armtop', type=float, default=0.8, help='これより上は腕にしない（はちまきの結び目など頭の横の飾りが腕に引っぱられて伸びたら下げる）')
    ap.add_argument('--armbot', type=float, default=0.0, help='肩から先でこれより下は腕にしない（腕の下になびくマフラーが腕に引っぱられたら上げる）')
    ap.add_argument('--armbotside', type=int, default=0, help='--armbot を片側だけに：1=+x側、-1=-x側、0=両側')
    ap.add_argument('--dropinner', type=float, default=None, help='--cape：マントの内側（|x|<この値・腰より下）に残ったTripoの脚・くつを場所で捨てる（獅子舞 0.12）')
    ap.add_argument('--dropz', type=float, default=0.07, help='--dropinner で脚とみなす前後の幅（すそが前で閉じた服は0.07のまま。前が開いたマントは0.3）')
    ap.add_argument('--nogap', action='store_true', help='--cape の背中のすき間閉じをしない（Tripoのマントの背中が閉じているとき。閉じると1色の平らな面が出た：獅子舞 12/24）')
    ap.add_argument('--novfix', action='store_true', help='--cape の背中のV字塗り・折れ目ならしをしない（片側だけのマントで黒い穴が出たとき）')
    ap.add_argument('--crotch', type=float, default=None, help='脚のあいだを押しつぶす高さ（既定0.07）。長いすその服で後ろに四角い切れ込みが出たら0に')
    ap.add_argument('--crotchw', type=float, default=0.075, help='押しつぶす幅（真ん中から）。半ズボンのすそから脚が切れて見えたら広げる（アメフト0.16）')
    ap.add_argument('--hem', type=float, nargs=3, default=None, metavar=('Y0', 'Y1', 'YT'), help='すそY0をY1まで下げる（YTより上は動かさない）。短パンのすそが高くて脚が切れて見えたら（アメフト 0.447 0.31 0.6）')
    ap.add_argument('--hembone', action='store_true', help='--hem でのばしたすそを、ももについて動かす（短パンの筒）')
    ap.add_argument('--hakama', action='store_true', help='足首までの袴・ズボン：腰より下の布を残し（--cape と同じ）、骨12にする（ゲームが胴について動かし、ひざ・足首の位置へずらす。回さないので広いすそが開かない。紋付袴 12/21）')
    ap.add_argument('--armx', type=float, default=None, help='腕の高さ・芯を |x|>この値 の点（手）だけで測る。広いそでのたもとが腕より下に垂れる服用（紋付袴v5 0.39）')
    ap.add_argument('--basehead0', type=float, default=None, metavar='BOT', help='sausage3 の BOT より上（頭・顔・結び目）を原寸のまま足す。Tripoの頭は先に捨てておく（紋付袴v5 12/21、Codexと相談）')
    ap.add_argument('--collar', type=float, nargs=2, default=None, metavar=('Y0', 'TOP'), help='胴まわり（|x|<hw+0.05）の Y0 より上をちぢめ、えりのてっぺんを TOP に下げる。原寸の sausage3 の目（y0.71〜）をえりで隠さないため（紋付袴v5 0.66 0.705）')
    ap.add_argument('--wrap', type=float, default=None, help='胴まわりの服が sausage3 の体より内側にある所を、体の外へこの距離まで押し出す（原寸の頭が背中から突き抜けた 紋付袴v5 0.008）')
    ap.add_argument('--wrapy', type=float, default=0.36, help='--wrap をかける下の端（紋付袴v5 0.69＝顔のまわりだけ。ゲームは衣装の下にsausage3の目を描くので、頭が細いと目が透けて黒いしみに見えた）')
    ap.add_argument('--basehead', type=float, nargs=2, default=None, metavar=('CUT', 'BOT'), help='Tripoの頭（肌色でCUTより上）を捨てて sausage3 の頭（顔つき）に差し替える。sausage3のBOT〜てっぺんを CUT-0.02〜Tripoのてっぺんへ合わせる（紋付袴 0.76 0.62、12/21「顔に変な線」）')
    ap.add_argument('--facesmooth', type=int, default=20, help='--face のとき頭の彫りをならす回数')
    ap.add_argument('--facesmoothy', type=float, default=None, help='--face のならしを始める高さ（省くと腕+0.09）。この値を使うと頭のオレンジの点だけならす（紋付袴v5 0.70）')
    ap.add_argument('--hidetol', type=float, default=0.002, help='--facesmoothy のとき、頭の表からこの距離の内側（と手前）にある服の面を捨てる')
    ap.add_argument('--sleevehang', action='store_true', help='振袖・紋付の広いそで：腕より下の布をゲームで真下へ垂らす（骨21〜24）')
    ap.add_argument('--vuni', action='store_true', help='足元〜腕の芯を一様にのばす（袴・長いすそで柄が縦にのびるのを減らす）')
    ap.add_argument('--hakamaleg', action='store_true', help='--hakama で、袴を骨12でなく もも・すねに付ける（すそが細い袴。紋付袴v3）')
    ap.add_argument('--hkx', type=float, default=0.02, help='--hakamaleg：真ん中から脚へ移る幅')
    ap.add_argument('--hky', type=float, default=0.04, help='--hakamaleg：腰から脚へ移る高さ')
    ap.add_argument('--skin', action='store_true', help='Tripoの明るいオレンジの肌を sausage3 の肌色に（顔は描かない）')
    ap.add_argument('--face', type=float, default=None, help='Tripoの頭に顔が無いとき（値＝顔を元の位置から上へずらす量。えりで隠れるので 紋付袴0.13）：sausage3の目・まゆ・口を正面から写し、頭のオレンジを肌色に（紋付袴 12/21）')
    ap.add_argument('--hakamatube', type=float, nargs=3, default=None, metavar=('YCUT', 'R0', 'R1'),
                    help='袴を左右2本の筒に作り直す（紋付袴v3 12/21）：Tripoの YCUT より下（袴のすそ・くつ）を捨て、もも・すねについて動く筒（上の半径R0→すそR1）を足す。柄は --hkuv の縞を貼る')
    ap.add_argument('--hkuv', type=float, nargs=4, default=None, metavar=('U0', 'V0', 'U1', 'V1'), help='--hakamatube の筒に貼るTripoのテクスチャの範囲（0〜1）')
    ap.add_argument('--report', default=None, help='数字をJSONで書き出す先')
    a = ap.parse_args()
    if a.hakamatube: a.hakama = True
    if a.hakama: a.cape = True; a.novfix = True     # 形は長いマントと同じ扱い（脚とくつだけ捨てる）。背中のすき間閉じ・V字塗りはしない

    tmp = tempfile.mkdtemp()
    plain = os.path.join(tmp, 'plain.glb')
    subprocess.run(['node', os.path.join(HERE, 'decode.mjs'), os.path.abspath(a.src), plain], check=True, cwd=HERE, stdout=subprocess.DEVNULL)
    A, I, img = load_glb(plain)
    P = A['POSITION'].astype(np.float64); UV = A['TEXCOORD_0']

    # 1) 向き：細い方の軸が奥行き。Tripoは前が+x
    ext = np.ptp(P, axis=0)
    if ext[0] < ext[2]:      # 奥行き=x、横=z → 前+xを+zへ（右手がx<0）
        P = np.c_[-P[:, 2], P[:, 1], P[:, 0]]
    if a.flip: P[:, 0] *= -1; P[:, 2] *= -1
    s = WIDTH / np.ptp(P[:, 0])
    P[:, 1] -= P[:, 1].min(); P *= s
    P[:, 0] -= (P[:, 0].max() + P[:, 0].min()) / 2

    ax = np.abs(P[:, 0])
    ya = np.median(P[ax > 0.3, 1])                       # 腕の芯の高さ（Tポーズ）
    if a.armx: ya = np.median(P[ax > a.armx, 1])          # 垂れた広いそでを入れず、手（そで口より外）だけで腕の高さを測る（紋付袴v5 12/21）
    # 胴の半幅（腕との境目）：わきの下の少し下を、面の上に点をまいて測る（ローポリは頂点がまばらなので）
    S = surface_points(P, I)
    band = [np.percentile(np.abs(S[np.abs(S[:, 1] - yy) < 0.01, 0]), 99.5) for yy in np.arange(ya - 0.14, ya - 0.07, 0.01)]
    hw = a.hw if a.hw else round(max(band) + 0.02, 3)
    print(f'scale {s:.3f}  腕の高さ {ya:.3f}→{ARM_Y}  胴の半幅 {hw:.3f}')
    base_A, base_I, base_img = load_glb(BASE)
    bP = base_A['POSITION'].astype(np.float64)
    # 前後：Tripoの脚（ひざのあたり）が、差し替えるsausage3の脚と同じ奥行きに来るように
    legz = lambda Q: np.median(Q[(Q[:, 1] > 0.10) & (Q[:, 1] < 0.30), 2])
    P[:, 2] += legz(surface_points(bP, base_I)) - legz(S)

    # 2) たて：足元からHIP_Yまではそのまま（どのサンタでも0.335→0.335だった）、
    #    HIP_Y〜腕の芯は腕が0.705に来るよう伸び縮み、腕から上は平行移動
    y = P[:, 1].copy()
    k = (ARM_Y - HIP_Y) / (ya - HIP_Y)
    P[:, 1] = np.where(y >= ya, y - ya + ARM_Y, np.where(y > HIP_Y, HIP_Y + (y - HIP_Y) * k, y))
    if a.vuni:   # 足元〜腕を一様にのばす（袴など腰より下も服のとき。腰〜腕だけ1.5倍近くのばすと柄が縦にのびた 12/21）
        P[:, 1] = np.where(y >= ya, y - ya + ARM_Y, y * ARM_Y / ya)
        print(f'たて：足元〜腕を一様に {ARM_Y / ya:.2f}倍（腰〜腕だけなら {k:.2f}倍だった）')

    # 3) 腕：芯を骨の線に寄せて、そでを細くする（帽子 y>0.8 は腕にしない）
    arm = (np.abs(P[:, 0]) > hw) & (np.abs(P[:, 1] - ARM_Y) < 0.16) & (P[:, 1] < a.armtop)
    armlow = (P[:, 1] < a.armbot) & (np.abs(P[:, 0]) > hw + 0.04) & ((a.armbotside == 0) | (np.sign(P[:, 0]) == a.armbotside))     # 腕の下になびく飾り（パイロットのマフラーなど）は胴について動く
    arm &= ~armlow
    for sd in (-1, 1):
        m = arm & (np.sign(P[:, 0]) == sd)
        if not m.any(): continue
        xs = np.abs(P[m, 0])
        bins = np.arange(hw, 0.47, 0.01)
        cy = np.interp(xs, bins, [np.median(P[m][np.abs(xs - b) < 0.01, 1]) if (np.abs(xs - b) < 0.01).sum() > 2 else np.nan for b in bins])
        cz = np.interp(xs, bins, [np.median(P[m][np.abs(xs - b) < 0.01, 2]) if (np.abs(xs - b) < 0.01).sum() > 2 else np.nan for b in bins])
        cy = np.where(np.isnan(cy), np.nanmedian(cy), cy); cz = np.where(np.isnan(cz), np.nanmedian(cz), cz)
        if a.armx:   # 腕の芯＝手の中心の高さ・奥行きで一定（たもとの点で芯が下へずれ、そで全体が持ち上がるのを防ぐ）
            hd = m & (np.abs(P[:, 0]) > a.armx)
            cy = np.full_like(xs, np.median(P[hd, 1])); cz = np.full_like(xs, np.median(P[hd, 2]))
        t = np.clip((xs - SH[0]) / (WR[0] - SH[0]), 0, 1)
        ty = SH[1] + (WR[1] - SH[1]) * t; tz = SH[2] + (WR[2] - SH[2]) * t
        kk = a.sleeve + (1 - a.sleeve) * sm((xs - 0.27) / 0.13)
        w = sm((xs - hw) / 0.03)                          # 肩の付け根は少しずつ
        ny = ty + (P[m, 1] - cy) * kk; nz = tz + (P[m, 2] - cz) * kk
        P[m, 1] = P[m, 1] * (1 - w) + ny * w; P[m, 2] = P[m, 2] * (1 - w) + nz * w

    if a.collar:
        y0c, topc = a.collar
        tor = sm((hw + 0.05 - np.abs(P[:, 0])) / 0.03)
        hi = P[:, 1] > y0c; mx = P[(np.abs(P[:, 0]) < hw + 0.05), 1].max()
        ny = y0c + (P[:, 1] - y0c) * (topc - y0c) / (mx - y0c)
        P[hi, 1] = P[hi, 1] * (1 - tor[hi]) + ny[hi] * tor[hi]
        print(f'えり：胴まわりの {y0c}より上を {mx:.3f}→{topc} にちぢめた')
    if a.wrap is not None:
        # sausage3 の体の太さ（高さ0.01ごと・向き24方向の一番外）より内側の服の点を外へ
        th_b = np.arctan2(bP[:, 0], bP[:, 2]); r_b = np.hypot(bP[:, 0], bP[:, 2])
        yb = np.clip(((bP[:, 1] - 0.3) / 0.01).astype(int), 0, 59); tb = ((th_b + np.pi) / (2 * np.pi) * 24).astype(int) % 24
        body = (bP[:, 1] > 0.3) & (bP[:, 1] < 0.9) & ~((np.abs(bP[:, 0]) > 0.105) & (bP[:, 1] < 0.8))
        R = np.zeros((60, 24)); np.maximum.at(R, (yb[body], tb[body]), r_b[body])
        R = np.maximum(R, np.roll(R, 1, 1)); R = np.maximum(R, np.roll(R, -1, 0))
        th_c = np.arctan2(P[:, 0], P[:, 2]); r_c = np.hypot(P[:, 0], P[:, 2])
        yc = np.clip(((P[:, 1] - 0.3) / 0.01).astype(int), 0, 59); tc = ((th_c + np.pi) / (2 * np.pi) * 24).astype(int) % 24
        need = R[yc, tc] + a.wrap
        mw = (P[:, 1] > a.wrapy) & (P[:, 1] < 0.9) & (np.abs(P[:, 0]) < hw + 0.02) & (r_c < need) & (R[yc, tc] > 0)
        f = need[mw] / np.maximum(r_c[mw], 1e-6); P[mw, 0] *= f; P[mw, 2] *= f
        print(f'体の外へ押し出した点 {int(mw.sum())}')
    # 4) 脚とくつはsausage3に差し替え：Tripoの下側を捨てる
    if os.environ.get('SKIN_DUMP'): np.savez(os.environ['SKIN_DUMP'], P=P, I=I, UV=UV, img=np.asarray(img))
    if not a.cape:
        # 脚のあいだ（真ん中）はもう少し上で切る：Tripoはキャラのお尻の結び目を作るので、服のすそから「足の残骸」のように出る（12/16）
        #    捨てると穴が開くので、真ん中の点は切る高さまで押し上げてつぶし、後ろ・前へ飛び出た分も胴の中へ寄せる
        D = 0.0
        if a.hem:   # すそを下へのばす：短パンのすそ(y0)が脚の付け根より上で終わり、脚が切れて見えた（アメフト 12/16）
            y0, y1, yt = a.hem                                  # y0〜yt を y1〜yt へ伸ばす（y0より下は同じだけ下げる）
            yy = P[:, 1]; k_ = (yt - y1) / (yt - y0)
            P[:, 1] = np.where(yy >= yt, yy, np.where(yy >= y0, yt - (yt - yy) * k_, yy - (y0 - y1)))
            D = max(0.0, HIP_Y - y1)
        keepT = (P[I, 1] >= HIP_Y - 0.02 - D).all(1)
        I = I[keepT]
        CR = CROTCH if a.crotch is None else a.crotch
        ycut = HIP_Y - D + CR * sm((a.crotchw - np.abs(P[:, 0])) / 0.03)
        up = P[:, 1] < ycut
        ring = (P[:, 1] > HIP_Y + CR) & (P[:, 1] < HIP_Y + CR + 0.04) & (np.abs(P[:, 0]) < a.crotchw + 0.015)
        if ring.sum() > 10:
            z0, z1 = np.percentile(P[ring, 2], [3, 97])
            P[up, 2] = np.clip(P[up, 2], z0, z1)
        low = P[:, 1] < ycut + 0.003
        P[:, 1] = np.maximum(P[:, 1], ycut)
        # つぶした底の面は、すぐ上の服の色で塗る（脚・結び目の色が底に残って見えた）
        #    Tripoの脚の残り（すその中に見える茶色の筒）も同じ色に：sausage3の脚の色に近い面
        bt = np.asarray(base_img); bh_, bw_ = bt.shape[:2]; bU = base_A['TEXCOORD_0']
        lg = (bP[:, 1] > 0.1) & (bP[:, 1] < 0.3)
        legcol = np.median(bt[np.clip((bU[lg, 1] * bh_).astype(int), 0, bh_ - 1), np.clip((bU[lg, 0] * bw_).astype(int), 0, bw_ - 1)][:, :3], 0)
        tw = np.asarray(img); th_, tw_ = tw.shape[:2]
        vc = tw[np.clip((UV[:, 1] * th_).astype(int), 0, th_ - 1), np.clip((UV[:, 0] * tw_).astype(int), 0, tw_ - 1)][:, :3].astype(int)
        legv = (np.linalg.norm(vc - legcol, axis=1) < 45) & (P[:, 1] < HIP_Y + 0.1) & (np.abs(P[:, 0]) < 0.12)
        T = np.where(low[I].all(1) | legv[I].all(1))[0]
        src = np.where(~low & (P[:, 1] < ycut + 0.05) & (P[:, 1] > ycut + 0.01) & (np.abs(P[:, 0]) < 0.08))[0]   # 真ん中だけ見る（すそが短くお尻が見える服で、上着の色の三角が出た）
        if len(T) and len(src):
            k = np.unique(I[T]); nm = -np.ones(len(P), int); nm[k] = len(P) + np.arange(len(k))
            cs = tw[np.clip((UV[src, 1] * th_).astype(int), 0, th_ - 1), np.clip((UV[src, 0] * tw_).astype(int), 0, tw_ - 1)][:, :3].astype(int) // 24
            # すぐ上で一番多い色＝服の色。前と後ろで別々に選ぶ（前の開いたはっぴは胴の色、後ろはすその色）
            zc = np.median(P[src, 2]); uvk = np.zeros((len(k), 2), UV.dtype)
            for fr in (True, False):
                ss = (P[src, 2] > zc) == fr
                if not ss.any(): ss = np.ones(len(src), bool)
                q, inv, cnt = np.unique(cs[ss], axis=0, return_inverse=True, return_counts=True)
                best = src[ss][np.where(inv.ravel() == cnt.argmax())[0][0]]
                uvk[(P[k, 2] > zc) == fr] = UV[best]
            P = np.r_[P, P[k]]; UV = np.r_[UV, uvk]; I[T] = nm[I[T]]
            print(f'底の {len(T)}面を服の色に')
    if a.cape:
        # 長いマント：脚とくつ（sausage3の脚の芯のまわり）だけ捨てて、ほかの腰より下（マントのすそ）は残す
        lg = bP[(bP[:, 1] > 0.10) & (bP[:, 1] < 0.30)]
        cen = [np.median(lg[np.sign(lg[:, 0]) == sd][:, [0, 2]], axis=0) for sd in (-1, 1)]
        d = np.min([np.hypot(P[:, 0] - c[0], P[:, 2] - c[1]) for c in cen], axis=0)
        leg = (P[:, 1] < HIP_Y) & ((d < a.legr) | ((P[:, 1] < 0.10) & (d < 0.13)))
        keepT = ~leg[I].any(1) | (P[I, 1] >= HIP_Y - 0.02).any(1)    # 胴につながる面は残して、脚の点を腰の高さへ上げる（いつもと同じ）
        I = I[keepT]
        P[leg, 1] = np.maximum(P[leg, 1], HIP_Y)
        if a.dropinner:
            _t = np.asarray(img); _h, _w = _t.shape[:2]
            _c = _t[np.clip((UV[:, 1] * _h).astype(int), 0, _h - 1), np.clip((UV[:, 0] * _w).astype(int), 0, _w - 1)].astype(int)
            _clo = (_c.max(1) - _c.min(1) < 40) | ((_c[:, 0] > _c[:, 1] + 50) & (_c[:, 0] > _c[:, 2] + 30))   # 白・灰・茶・赤（マントの緑・金ではない）
            _lo = (((P[:, 1] < HIP_Y - 0.01) & (np.abs(P[:, 0]) < a.dropinner) & (P[:, 2] > -min(max(a.dropz, 0.07), 0.12)) & (P[:, 2] < a.dropz)) | ((P[:, 1] < 0.07) & (np.abs(P[:, 0]) < a.dropinner + 0.07) & (P[:, 2] > -0.12) & _clo))   # 脚は胴の芯の近く（すその前後の布は残す）
            _clo = (_c.max(1) - _c.min(1) < 40) | ((_c[:, 0] > _c[:, 1] + 50) & (_c[:, 0] > _c[:, 2] + 30))   # 白・灰・茶・赤（マントの緑・金ではない）
            _brn = (_c.max(1) < 140) & (_c[:, 0] > _c[:, 1]) & (_c[:, 1] >= _c[:, 2] - 5) & (_c[:, 0] - _c[:, 2] < 90)   # 脚の茶色（胴の赤は除く）
            _lo |= (P[:, 1] < HIP_Y + 0.05) & (np.abs(P[:, 0]) < a.dropinner) & (P[:, 2] > -min(max(a.dropz, 0.07), 0.12)) & (P[:, 2] < a.dropz) & _brn
            _dr = _lo[I].all(1)
            I = I[~_dr]; print(f'マントの内側の脚・くつ {int(_dr.sum())}面を捨てた')
        # 背中のすそ：Tripoは脚のあいだで後ろのマントに縦のすき間を空けがち→中心へ寄せて閉じる
        lz = np.mean([c[1] for c in cen])
        TOP = ARM_Y - 0.03                                   # 背中のすき間は肩の下まで閉じる
        tw = np.asarray(img); th_, tw_ = tw.shape[:2]
        col = tw[np.clip((UV[:, 1] * th_).astype(int), 0, th_ - 1), np.clip((UV[:, 0] * tw_).astype(int), 0, tw_ - 1)].astype(int)
        # マントの色＝腰より下・うしろの点で一番多い色（王様なら赤、黒コートなら黒）。これに近い色を「マントの色」とみなす
        cm = (P[:, 1] < HIP_Y - 0.03) & (P[:, 1] > 0.06) & ~leg & (P[:, 2] < lz - 0.02) & ~(col > 200).all(1)   # すその白い毛は除く
        if cm.any():
            q = col[cm] // 32; u, inv, cn = np.unique(q, axis=0, return_inverse=True, return_counts=True)
            coat = np.median(col[cm][inv.ravel() == np.argmax(cn)], axis=0)
        else: coat = np.array([150, 20, 20])
        redish = np.linalg.norm(col - coat, axis=1) < 70
        bk = (P[:, 1] < TOP) & ~leg & (P[:, 2] < lz - 0.05) & ((P[:, 1] < HIP_Y) | (redish & (P[:, 2] < lz - 0.09)))   # 腰より上は胴の背中を避けて、うしろのマントだけ
        cb = bk & (np.abs(P[:, 0]) < 0.2)
        ys = np.arange(0.0, TOP, 0.02)
        gy = np.array([np.abs(P[cb & (np.abs(P[:, 1] - y0) < 0.02), 0]).min() if (cb & (np.abs(P[:, 1] - y0) < 0.02)).any() else np.nan for y0 in ys])
        gy = np.where(np.isnan(gy), np.nanmedian(gy) if np.isfinite(gy).any() else 0, gy)
        g = float(np.max(gy)) if len(gy) else 0.0
        if g > 0.004 and not a.hakama and not a.nogap:      # 袴は脚のあいだが分かれているのが正しい
            R = 0.2; ax_ = np.abs(P[:, 0]); m = bk & (ax_ < R)
            gv = np.minimum(np.interp(P[:, 1], ys, gy), R - 0.02)   # 高さごとのすき間の半幅
            fade = sm((TOP - P[:, 1]) / 0.04)          # 腰より上へは少しずつ戻す
            nx = np.sign(P[:, 0]) * np.maximum(ax_ - gv, 0) * R / (R - gv)
            # すき間のふちの絵（茶色い脚が焼き込まれている）は、少し外側のマントの色を借りる
            src = np.where(m & (ax_ > gv + 0.05) & (ax_ < gv + 0.09))[0]
            dst = np.where(m & (ax_ < gv + 0.05))[0]
            if len(src) and len(dst):
                # ふちの面は点を複製し、面ごとに同じ高さ・同じ側の少し外のマントの色1色で塗る（点ごとに替えると絵がにじむ）
                dm = np.zeros(len(P), bool); dm[dst] = True
                T = np.where(dm[I].any(1))[0]
                if len(T):
                    cen_ = P[I[T]].mean(1)
                    nU = []
                    for c3 in cen_:
                        cc = src[np.sign(P[src, 0]) == (np.sign(c3[0]) or 1)]
                        if redish[cc].any(): cc = cc[redish[cc]]          # マントの色の点から借りる（脚の茶色を拾わない）
                        cc = cc if len(cc) else src
                        wh = cc[(col[cc] > 200).all(1)]                   # すその白い毛のあたりは白を借りる
                        if c3[1] < 0.06 and len(wh): cc = wh
                        nU.append(UV[cc[np.argmin(np.abs(P[cc, 1] - c3[1]) + 0.3 * np.abs(P[cc, 2] - c3[2]))]])
                    n0 = len(P); flat_ = I[T].ravel()
                    P = np.r_[P, P[flat_]]; UV = np.r_[UV, np.repeat(np.array(nU), 3, 0)]
                    leg = np.r_[leg, leg[flat_]]; col = np.r_[col, col[flat_]]; redish = np.r_[redish, redish[flat_]]
                    bk = np.r_[bk, bk[flat_]]; m = np.r_[m, m[flat_]]; fade = np.r_[fade, fade[flat_]]; nx = np.r_[nx, nx[flat_]]
                    I[T] = (n0 + np.arange(len(T) * 3)).reshape(-1, 3)
            P[m, 0] = P[m, 0] * (1 - fade[m]) + nx[m] * fade[m]

    if a.cape and not a.novfix:
        # 背中の真ん中（腰の上〜ベルトの上）にTripoが胴の色・ベルトをV字に描いていることがある→マントの赤で塗る
        v = np.where((P[:, 1] > HIP_Y + 0.02) & (P[:, 1] < 0.6) & (P[:, 2] < lz - 0.06) & (np.abs(P[:, 0]) < 0.05))[0]
        tw = np.asarray(img); th_, tw_ = tw.shape[:2]
        c2 = tw[np.clip((UV[:, 1] * th_).astype(int), 0, th_ - 1), np.clip((UV[:, 0] * tw_).astype(int), 0, tw_ - 1)].astype(int)
        red = np.where((P[:, 1] > 0.58) & (P[:, 1] < 0.66) & (P[:, 2] < lz - 0.06) & (np.abs(P[:, 0]) < 0.05) & (np.linalg.norm(c2 - coat, axis=1) < 40))[0]
        # 折れ目をならす：まわりの一番うしろ（マントの面）へそろえる
        fl = np.where((P[:, 1] > HIP_Y + 0.01) & (P[:, 1] < 0.62) & (P[:, 2] < lz - 0.06) & (np.abs(P[:, 0]) < 0.07))[0]
        if len(fl):
            Z = P[fl, 2].copy()
            for t, k2 in enumerate(fl):
                nb = fl[(np.abs(P[fl, 1] - P[k2, 1]) < 0.02) & (np.abs(P[fl, 0] - P[k2, 0]) < 0.05)]
                Z[t] = P[nb, 2].min()
            P[fl, 2] = Z
        # すそのうしろ・脚のあいだに焼き込まれた脚の茶色→マントの色で塗る（面だけ点を複製）
        legc = np.median(col[leg], axis=0) if leg.any() else None
        if legc is not None and len(red):
            c3_ = tw[np.clip((UV[:, 1] * th_).astype(int), 0, th_ - 1), np.clip((UV[:, 0] * tw_).astype(int), 0, tw_ - 1)].astype(int)
            bw = (P[:, 1] < HIP_Y + 0.02) & (P[:, 2] < lz) & (np.abs(P[:, 0]) < 0.12) & (np.linalg.norm(c3_ - legc, axis=1) < 60) & (np.linalg.norm(c3_ - coat, axis=1) > 50)
            if bw.any():
                T = np.where(bw[I].all(1) | (bw[I].sum(1) >= 2))[0]
                if len(T):
                    k = np.unique(I[T]); nm = -np.ones(len(P), int); nm[k] = len(P) + np.arange(len(k))
                    P = np.r_[P, P[k]]; UV = np.r_[UV, np.tile(UV[red[0]], (len(k), 1))]; I[T] = nm[I[T]]
                    print(f'すそのうしろの脚の色 {len(T)}面をマントの色に')
        if len(v) and len(red):
            vm = np.zeros(len(P), bool); vm[v] = True
            T = np.where(vm[I].any(1))[0]                        # その面だけ点を複製して塗る（となりの面の絵はそのまま）
            k = np.unique(I[T]); nm = -np.ones(len(P), int); nm[k] = len(P) + np.arange(len(k))
            P = np.r_[P, P[k]]; UV = np.r_[UV, np.tile(UV[red[0]], (len(k), 1))]; I[T] = nm[I[T]]
            print(f'背中のV字 {len(T)}面をマントの色に')

    # 骨の印
    BN = np.zeros(len(P), np.float32)
    axp = np.abs(P[:, 0]); sd = (P[:, 0] > 0).astype(int)
    isarm = (axp > hw) & (P[:, 1] > 0.6) & (P[:, 1] < a.armtop) & ~((P[:, 1] < a.armbot) & (axp > hw + 0.04) & ((a.armbotside == 0) | (np.sign(P[:, 0]) == a.armbotside)))
    BN[isarm] = np.where(axp[isarm] < EL[0], 1, 2) + sd[isarm] * 2
    B2 = BW = None
    if a.shoulder:   # 胴の半幅〜hw：上腕(1/3)と胴(0)を混ぜる。肩あてが腕と一緒に回りつつ、胴から裂けない
        zone = (axp > a.shoulder) & (axp <= hw) & (P[:, 1] > 0.6) & (P[:, 1] < a.armtop)
        B2 = np.zeros(len(P), np.float32); BW = np.ones(len(P), np.float32)
        BN[zone] = 1 + sd[zone] * 2
        BW[zone] = sm((axp[zone] - a.shoulder) / (hw - a.shoulder))
        BW[isarm & (axp < hw + 0.03)] = 1   # 外側はそのまま腕
        # hwのすぐ外も少しだけ胴を混ぜる（境目の段差をなくす）
        edge = isarm & (axp < hw + 0.03) & (BN < 3) | isarm & (axp < hw + 0.03)
        BW[edge] = 0.85 + 0.15 * sm((axp[edge] - hw) / 0.03); B2[edge] = 0
        if a.capeaway:   # 腕の芯から離れた布（ケープのすそ・肩あての下）は胴に寄せる
            d = np.hypot(P[:, 1] - ARM_Y, P[:, 2] - SH[2])
            c = sm((d - a.capeaway) / 0.05)
            m = (zone | isarm) & (BN > 0)
            BW[m] = BW[m] * (1 - c[m]); B2[m] = 0
        print(f'肩のまぜ {zone.sum()}点')
    if a.hembone and not a.cape:   # 腰より下にのばしたすそ（短パンの筒）は、もも（骨5/7）について動く
        hb = (P[:, 1] < HIP_Y - 0.005) & (np.abs(P[:, 0]) > 0.012)
        BN[hb] = 5 + sd[hb] * 2
    if a.hakama:
        # 袴：左右の筒を もも(5/7)・すね(6/8) について動かす。ひざのまわりは もも と すね を混ぜる。
        #   真ん中(|x|<0.06)と腰のすぐ下は胴(0)を混ぜる：左右の骨の点を1枚の面がまたぐとゲームが面を消すので、
        #   真ん中の点は胴を1つ目の骨にして、脚の骨を2つ目に（裂け目・穴が出ない）
        if a.hakamatube:
            # 袴は筒で作り直すので、Tripoの腰より下（羽織のすそ・中の袴の上）は胴について動く
            lo = P[:, 1] < HIP_Y
            BN[lo] = 0
            if B2 is not None: B2[lo] = 0; BW[lo] = 1
            full = lo; mix = lo & False
        elif a.hakamaleg:
            # 細い袴（紋付袴 v3 12/21）：左右それぞれ もも→すね について動く。真ん中・腰の近くは胴と混ぜて裂けないように
            KN = 0.228
            if B2 is None: B2 = np.zeros(len(P), np.float32); BW = np.ones(len(P), np.float32)
            lo = P[:, 1] < HIP_Y + 0.01
            ax_ = np.abs(P[:, 0]); sd_ = (P[:, 0] > 0).astype(int); y_ = P[:, 1]
            thigh = 5 + sd_ * 2; shin = 6 + sd_ * 2
            wl = sm(ax_ / a.hkx) * sm((HIP_Y + 0.01 - y_) / a.hky)
            lb = np.where(y_ > KN, thigh, shin)
            full = lo & (wl > 0.999); mix = lo & ~full
            BN[full] = lb[full]; BW[full] = 1; B2[full] = 0
            kb = full & (np.abs(y_ - KN) < 0.04)
            BN[kb] = thigh[kb]; B2[kb] = shin[kb]; BW[kb] = sm((y_[kb] - (KN - 0.04)) / 0.08)
            BN[mix] = 0; B2[mix] = lb[mix]; BW[mix] = 1 - wl[mix]
        else:
            #   12/21「すその動きがおかしすぎる」：もも・すねに付けると広いすそが脚と一緒に回って皿のように開いた
            #   → 腰より下はぜんぶ骨12。ゲーム（sauStep）が胴について動かし、ひざ・足首の位置へずらすだけ（回さない）
            lo = P[:, 1] < HIP_Y
            BN[lo] = 12
            if B2 is not None: B2[lo] = 0; BW[lo] = 1
            full = lo; mix = lo & False
        print(f'袴：脚について動く {full.sum()}点・胴と混ぜる {mix.sum()}点')
    elif a.cape: BN[P[:, 1] < HIP_Y - 0.005] = 11          # 腰より下のマント＝11（ゲームで胴について動き、さらに揺れる）
    if a.sleevehang:
        # 広いそでのたもと（腕の芯より下に垂れた布）：ゲームで腕の芯から真下へ垂らす（骨20+腕。12/21「全然自然じゃない」板のように腕と回っていた）
        if B2 is None: B2 = np.zeros(len(P), np.float32); BW = np.ones(len(P), np.float32)
        arm = (BN >= 1) & (BN <= 4) & (BW >= 0.999)
        h = sm((ARM_Y - 0.03 - P[:, 1]) / 0.06)
        f = arm & (h > 0)
        B2[f] = BN[f] + 20; BW[f] = 1 - h[f]
        print(f'たもと：垂らす点 {int(f.sum())}')
    if a.face is not None:
        # Tripoは顔の無い頭にも目のくぼみ・ほおのふくらみを彫る→縁取りの線が顔に出た（12/21「顔に変な線」）。首から上を縮まないならし方（Taubin）で平らに
        _, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True); inv = inv.ravel(); nv = inv.max() + 1
        Q = np.zeros((nv, 3)); np.add.at(Q, inv, P); Q /= np.bincount(inv, minlength=nv)[:, None]
        e = inv[np.r_[I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]]; deg = np.maximum(np.bincount(e.ravel(), minlength=nv), 1)[:, None]
        wq = sm((Q[:, 1] - (ARM_Y + 0.09)) / 0.04)[:, None]
        if a.facesmoothy is not None:   # 頭が低い服（紋付袴v5）：目のくぼみが y0.72〜0.8 にあり、ならす範囲の外で縁取りが黒いしみになった→下げる。服を崩さないよう頭のオレンジの点だけ
            t_ = np.asarray(img); th_, tw_ = t_.shape[:2]
            cu = t_[np.clip((UV[:, 1] * th_).astype(int), 0, th_ - 1), np.clip((UV[:, 0] * tw_).astype(int), 0, tw_ - 1)].astype(float)
            orv = ((cu[:, 0] > 150) & (cu[:, 1] > 35) & (cu[:, 1] < 125) & (cu[:, 2] < 70)).astype(float)
            ov = np.zeros(nv); np.maximum.at(ov, inv, orv)
            wq = (sm((Q[:, 1] - a.facesmoothy) / 0.03) * ov)[:, None]
        for it in range(2 * a.facesmooth):
            acc = np.zeros_like(Q); np.add.at(acc, e[:, 0], Q[e[:, 1]]); np.add.at(acc, e[:, 1], Q[e[:, 0]])
            Q += (0.5 if it % 2 == 0 else -0.53) * wq * (acc / deg - Q)
        P = Q[inv]
        if a.facesmoothy is not None:
            # 頭の中に入りこんだ黒いえりの裏：縁取り（0.016外へ）が顔の表に出て黒いしみになった（紋付袴v5 12/21）→頭の中にある服の面を捨てる
            ovv = ov[inv] > 0
            gx_ = np.clip(((P[:, 0] + 0.15) / 0.01).astype(int), 0, 29); gy_ = np.clip(((P[:, 1] - 0.6) / 0.01).astype(int), 0, 49)
            zf = np.full((30, 50), -9.0); zb_ = np.full((30, 50), 9.0)
            np.maximum.at(zf, (gx_[ovv], gy_[ovv]), P[ovv, 2]); np.minimum.at(zb_, (gx_[ovv], gy_[ovv]), P[ovv, 2])
            inside = ~ovv & (P[:, 1] > a.facesmoothy - 0.02) & (P[:, 2] < zf[gx_, gy_] + a.hidetol) & (P[:, 2] > zb_[gx_, gy_] - 0.002) if a.hidetol < 1 else ~ovv & (P[:, 1] > a.facesmoothy)
            dropc = inside[I].all(1); I = I[~dropc]
            print(f'頭の中の服の面を捨てた {int(dropc.sum())}')
    N = smooth_normals(P, I, a.smooth)
    if a.hakamatube:
        P, N, UV, BN, B2, BW, I = hakama_tubes(a, P, N, UV, BN, B2, BW, I, bP)

    # 足：sausage3の y<0.335 にかかる面ぜんぶ（ももの面は上の端が胴の中 y≤0.42 にあり、その点は胴=0として付いていく）
    lo = bP[:, 1] < HIP_Y
    bI = base_I[lo[base_I].any(1)]
    knot = (bP[:, 1] > 0.25) & (bP[:, 2] > 0.012)              # sausage3のお尻の結び目は持ってこない（脚だけ）
    bI = bI[~knot[bI].any(1)]
    bu = np.unique(bI); br = -np.ones(len(bP), int); br[bu] = np.arange(len(bu))
    LP = bP[bu]; LN = base_A['NORMAL'][bu]; LUV = base_A['TEXCOORD_0'][bu].astype(np.float64); LI = br[bI]
    lsd = (LP[:, 0] > 0).astype(int)
    LB = np.where(LP[:, 1] > 0.228, 5, np.where(LP[:, 1] > 0.075, 6, 9)) + np.where(LP[:, 1] > 0.075, lsd * 2, lsd)
    LB = np.where(LP[:, 1] >= HIP_Y, 0, LB)

    HP = HN = HUV = HI = None
    if a.basehead:
        cut, bot = a.basehead
        t_ = np.asarray(img); th, tw = t_.shape[:2]
        cu = t_[np.clip((UV[:, 1] * th).astype(int), 0, th - 1), np.clip((UV[:, 0] * tw).astype(int), 0, tw - 1)].astype(float)
        skv = (cu[:, 0] > 150) & (cu[:, 1] > 35) & (cu[:, 1] < 125) & (cu[:, 2] < 70)      # Tripoの頭のオレンジ
        top = P[:, 1].max(); hm = (P[:, 1] > cut) & skv
        hz = np.median(P[hm, 2]); hx = np.percentile(np.abs(P[hm, 0]), 99)
        drop = (P[I, 1].mean(1) > cut) & skv[I].all(1) | (P[I, 1].min(1) > top - 0.06)
        I = I[~drop]
        bm = (bP[:, 1] >= bot) & ~((np.abs(bP[:, 0]) > 0.105) & (bP[:, 1] < 0.8))        # 腕の付け根は持ってこない
        hI = base_I[bm[base_I].all(1)]
        hu = np.unique(hI); hr = -np.ones(len(bP), int); hr[hu] = np.arange(len(hu))
        b0 = bP[hu]; btop = bP[:, 1].max()
        bwd = np.percentile(np.abs(bP[(bP[:, 1] > 0.8) & (np.abs(bP[:, 0]) < 0.105), 0]), 99)
        k = (top - (cut - 0.02)) / (btop - bot)
        HP = np.c_[b0[:, 0] * hx / bwd, cut - 0.02 + (b0[:, 1] - bot) * k, b0[:, 2] * hx / bwd + hz]
        HN = base_A['NORMAL'][hu]; HUV = base_A['TEXCOORD_0'][hu].astype(np.float64); HI = hr[hI]
        LI = np.r_[LI, HI + len(LP)]; LP = np.r_[LP, HP]; LN = np.r_[LN, HN]; LUV = np.r_[LUV, HUV]; LB = np.r_[LB, np.zeros(len(HP), LB.dtype)]
        img = face_paint(img, P, I, UV, bP, base_I, base_A['TEXCOORD_0'], base_img, project=False)   # 残ったTripoの肌（えりの間）を同じ色に
        print(f'頭を差し替え：Tripoの面 {int(drop.sum())} を捨て、sausage3の頭 {len(HI)}面（縦{k:.2f}倍・横{hx / bwd:.2f}倍）')
    if a.basehead0 is not None:
        bm = (bP[:, 1] >= a.basehead0) & ~((np.abs(bP[:, 0]) > 0.105) & (bP[:, 1] < 0.8))      # 腕の付け根は持ってこない
        hI = base_I[bm[base_I].all(1)]
        hu = np.unique(hI); hr = -np.ones(len(bP), int); hr[hu] = np.arange(len(hu))
        HP = bP[hu]; HN = base_A['NORMAL'][hu]; HUV = base_A['TEXCOORD_0'][hu].astype(np.float64); HI = hr[hI]
        LI = np.r_[LI, HI + len(LP)]; LP = np.r_[LP, HP]; LN = np.r_[LN, HN]; LUV = np.r_[LUV, HUV]; LB = np.r_[LB, np.zeros(len(HP), LB.dtype)]
        print(f'頭：sausage3 の y>={a.basehead0} を原寸で {len(HI)}面')
    if a.skin and a.face is None: img = face_paint(img, P, I, UV, bP, base_I, base_A['TEXCOORD_0'], base_img, project=False)
    if a.face is not None: img = face_paint(img, P, I, UV, bP, base_I, base_A['TEXCOORD_0'], base_img, dy=a.face)
    # 5) テクスチャ：左 2048×2048＝Tripo、右 1024×2048＝足の部分を切り抜いて拡大
    W = 3072; H = 2048
    atlas = Image.new('RGB', (W, H), (255, 255, 255))
    atlas.paste(img.resize((2048, 2048), Image.LANCZOS), (0, 0))
    bw, bh = base_img.size
    u0, v0 = LUV.min(0) - 0.004; u1, v1 = LUV.max(0) + 0.004
    crop = base_img.crop((int(u0 * bw), int(v0 * bh), int(np.ceil(u1 * bw)), int(np.ceil(v1 * bh))))
    sc = min(1024 / crop.width, 2048 / crop.height)
    cw, ch = int(crop.width * sc), int(crop.height * sc)
    atlas.paste(crop.resize((cw, ch), Image.LANCZOS), (2048, 0))
    u0p, v0p = int(u0 * bw) / bw, int(v0 * bh) / bh
    LUVn = np.c_[(2048 + (LUV[:, 0] - u0p) * bw * sc) / W, ((LUV[:, 1] - v0p) * bh * sc) / H]
    UVn = np.c_[UV[:, 0] * 2048 / W, UV[:, 1]]
    buf = io.BytesIO(); atlas.save(buf, 'JPEG', quality=88); jpg = buf.getvalue()

    # 合体
    PP = np.r_[P, LP]; NN = np.r_[N, LN]; UU = np.r_[UVn, LUVn]; BB = np.r_[BN, LB]; II = np.r_[I, LI + len(P)]
    if B2 is not None: B2 = np.r_[B2, np.zeros(len(LP), np.float32)]; BW = np.r_[BW, np.ones(len(LP), np.float32)]
    write_glb(a.dst, PP, NN, UU, BB, II, jpg, B2, BW)
    rep = {'hw': hw, 'scale': round(s, 4), 'arm_y_raw': round(float(ya), 4), 'verts': len(PP), 'tris': len(II),
           'top': round(float(PP[:, 1].max()), 3), 'bytes': os.path.getsize(a.dst)}
    print(json.dumps(rep, ensure_ascii=False))
    if a.report: json.dump(rep, open(a.report, 'w'), ensure_ascii=False)
    if len(PP) > 15000: print('注意：頂点が多い（約1万が目安）。Tripoのリトポロジーで減らす')


if __name__ == '__main__':
    main()
