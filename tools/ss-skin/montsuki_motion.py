"""紋付袴v5専用。後ろ身頃を脇まで一枚にし、v5の背紋と波を写す。

tools/ss-skin で実行（生成時のみ追加で python3 -m pip install scipy jpeglib==1.0.2）
mkdir -p /tmp/v5
node decode.mjs src/sausage_montsuki_v5_parts.glb /tmp/v5/plain.glb
python3 parts_load.py /tmp/v5/plain.glb
EYECAP=1 python3 merge_parts.py /tmp/v5/m.glb tripo_part_11,tripo_part_7
SKIN_DUMP=/tmp/v5/raw.npz python3 build_cos.py /tmp/v5/m.glb /tmp/v5/v5.glb --hakama --hakamaleg --hw 0.15 --armx 0.39 --sleeve 1 --face 0.13
python3 montsuki_motion.py /tmp/v5/v5.glb /tmp/v5/raw.npz ../../sausage-smash/cos_sausage_montsuki.glb
"""
import io
import json
import struct
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import jpeglib
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, map_coordinates
from build_cos import load_glb, write_glb, smooth_normals, EL, WR

src, dump, dst = sys.argv[1:]
a, faces, _ = load_glb(src)
data = Path(src).read_bytes()
size = struct.unpack_from('<I', data, 12)[0]
view = json.loads(data[20:20 + size])['bufferViews'][0]
start = 28 + size + view.get('byteOffset', 0)
jpg = data[start:start + view['byteLength']]
raw = np.load(dump)
p, uv = a['POSITION'].astype(float), a['TEXCOORD_0']
# merge_parts の v5 アトラス。半径で脚を除去する前の羽織・袴を使う。
u, v = (uv * [6144, 4096]).T
coat = (u < 2560) & (v < 2560)
pants = (u >= 2560) & (u < 4096) & (v < 1536)
hands = (u >= 3072) & (u < 4096) & (v >= 2560) & (v < 3072)
head = (u >= 1024) & (u < 2048) & (v >= 2560) & (v < 3584)
assert (coat.sum(), pants.sum(), hands.sum(), head.sum()) == (4693, 2318, 822, 417)
cloth = np.where(coat | pants)[0]
p[cloth] = raw['P'][cloth]
tri = raw['I']
tri = tri[(coat | pants)[tri[:, 0]]]
n = a['NORMAL'].copy()
n[cloth] = smooth_normals(p, tri, 12)[cloth]
# 頭と襟を一緒に下げ、顔の縦横比を保つ。足・手はゲームの関節に合わせる。
dy = p[:, 1].max() - 1
p[(u < 4096) & ~hands, 1] -= dy
rows = np.column_stack((p, n, uv))
# game.html の montsukiStep と共通。30 背中、43 前身頃、31/32 袖、33/34 袴、
# 35/36 手袋、37 頭、38 襟・腰板・飾り、39/40 袴のひだ、41/42 袖山。1〜10は従来の手足。
vertices, indices, cache = [], [], {}
dark = (0.002, 0.002)  # アトラスの黒地
lining_uv = (.11169434, .5116272)  # v5の背紋の下の黒地


def vertex(row, bone):
    key = (bone, row.tobytes())
    if key not in cache:
        cache[key] = len(vertices)
        vertices.append((*row, bone))
    return cache[key]


def polygon(poly, bone):
    ids = [vertex(r, bone) for r in poly]
    for j in range(2, len(ids)):
        if len({ids[0], ids[j-1], ids[j]}) == 3:
            indices.append((ids[0], ids[j-1], ids[j]))


def clip(poly, x, side, bone, center):
    # 同じ辺を両方向から切っても交点が一致するようにする。切り口は黒い裏地で閉じる。
    out, ends = [], []
    for r, s in zip(poly, poly[1:] + poly[:1]):
        inside = side * (r[0] - x) >= 0
        if inside:
            out.append(r)
        if inside != (side * (s[0] - x) >= 0):
            lo, hi = (r, s) if r[0] < s[0] else (s, r)
            t = lo + (hi - lo) * ((x - lo[0]) / (hi[0] - lo[0]))
            t[0] = x
            t[3:6] /= max(np.linalg.norm(t[3:6]), 1e-8)
            out.append(t)
            ends.append((inside, t))
    if ends:
        # 縁取りが切り口で二重にならないよう、境界の法線も表地と共有する。
        edge = [np.r_[t[:6], dark] for _, t in sorted(ends, key=lambda e: e[0])]
        polygon([*edge, np.array([x, *center, -side, 0, 0, *dark])], bone)
    return out


for f in tri:
    poly = list(rows[f])
    if coat[f[0]]:
        # 袖の中に焼き込まれた元の腕は袖口で切る。
        if np.max(abs(p[f, 0])) > .328:
            side = np.sign(p[f[0], 0])
            poly = clip(poly, side*.324, -side, 31+int(side > 0), (.67, -.065))
            if not poly:
                continue
        for i, side in enumerate((-1, 1)):
            seam = side * .132
            if np.max(p[f, 0] * side) > .132:
                polygon(clip(poly, seam, side, 31+i, (.48, .016)), 31+i)
                poly = clip(poly, seam, -side, 30, (.48, .016))
            if not poly:
                break
        polygon(poly, 30)
    elif raw['P'][f, 1].min() >= .10:  # 元の靴・脚を除く
        for i, side in enumerate((-1, 1)):
            polygon(clip(poly, 0, side, 33+i, (.22, .02)), 33+i)

for f in faces:
    j = f[0]
    if coat[j] or pants[j]:
        continue
    if u[j] >= 4096:
        if p[f, 1].max() > .075:
            continue
        bone = 9 + int(p[f, 0].mean() > 0)
    elif hands[j]:
        side = np.sign(p[j, 0])
        bone = 35 + int(side > 0)
        polygon(clip(list(rows[f]), side*.36, side, bone, (.675, -.06)), bone)
        continue
    elif head[j]:
        bone = 37
    elif p[f, 1].max() < .08 or abs(p[j, 0]) > .25:
        continue  # 靴と手首の小片
    else:
        bone = 38
    polygon(rows[f], bone)

# 袖・袴の内側から手首・足首まで、無地の手足を関節ごとに重ねる。
for i, side in enumerate((-1, 1)):
    hip = np.array([-.04 if i == 0 else .05, .35, -.025])
    knee = hip.copy()
    knee[1] = .228
    ankle = np.array([hip[0], .075, -.02])
    el, wr = [x * [side, 1, 1] for x in (EL, WR)]
    for bone, a0, end, radius in [(2+2*i, el, wr, .017), (5+2*i, hip, knee, .020),
                                  (6+2*i, knee, ankle, .020)]:
        d = end - a0
        d /= np.linalg.norm(d)
        e = np.cross(d, [0, 0, 1])
        e /= np.linalg.norm(e)
        rings = []
        for center, scale, tip in [(a0-d*radius*.7, .01, -1), (a0, 1, 0),
                                   (end, 1, 0), (end+d*radius*.7, .01, 1)]:
            ring = []
            for angle in np.arange(10) * np.pi / 5:
                normal = e*np.cos(angle) + np.cross(d, e)*np.sin(angle)
                ring.append(np.r_[center + normal*radius*scale, d*tip if tip else normal, .79628, .20338])
            rings.append(ring)
        for low, high in zip(rings, rings[1:]):
            for k in range(10):
                polygon([low[k-1], low[k], high[k], high[k-1]], bone)

# 同じ柄の面を伸ばさずに、重なりの深さで丈を変える。
# 39/40は袴の内側のヒダ。41/42は腕と回る袖山、31/32は下に垂れるたもと。
def cut_plane(poly, value, above, axis=1):
    out = []
    for r, s in zip(poly, poly[1:] + poly[:1]):
        inside = (r[axis] >= value) == above
        if inside:
            out.append(r)
        if inside != ((s[axis] >= value) == above):
            lo, hi = (r, s) if r[axis] < s[axis] else (s, r)
            t = lo + (hi - lo) * ((value - lo[axis]) / (hi[axis] - lo[axis]))
            t[axis] = value
            t[3:6] /= max(np.linalg.norm(t[3:6]), 1e-8)
            out.append(t)
    return out


source = np.asarray(vertices)
triangles = indices
vertices, indices, cache = [], [], {}
for ids in triangles:
    bone = int(source[ids[0], 8])
    poly = list(source[list(ids), :8])
    if bone == 30:
        # 背中心は切らずに、脇で前後に分ける。後ろ身頃は肩を支点にして一枚で開く。
        for r in poly:
            t = np.clip((.055-r[2]) / .105, 0, 1)
            angle = .31 * t*t*(3-2*t)
            if r[1] < .63:
                c, s = np.cos(angle), np.sin(angle)
                y, z = r[1]-.63, r[2]+.065
                r[1], r[2] = .63+c*y-s*z, -.065+s*y+c*z
                r[4], r[5] = c*r[4]-s*r[5], s*r[4]+c*r[5]
        polygon(cut_plane(poly, -.022, True, 2), 43)
        rear = cut_plane(poly, -.022, False, 2)
        # 襟のみ残す。元の背面と切断面は新しい表地の内側に残さない。
        polygon(cut_plane(rear, .690, True), 43)
    elif bone in (31, 32):
        crown = cut_plane(poly, .51, True)
        for r in crown:
            if np.array_equal(r[6:8], dark):
                r[6:8] = lining_uv
        polygon(crown, bone + 10)
        # 重なった面がちらつかないよう、たもとの上端を袖の中に入れる。
        tail = cut_plane(poly, .608, False)
        for r in tail:
            w = np.clip((r[1] - .49) / .118, 0, 1)
            r[0] += (np.sign(r[0]) * .225 - r[0]) * w * .18
            r[2] += (-.018 - r[2]) * w * .22
        polygon(tail, bone)
    elif bone in (33, 34):
        # 腰板は胴に残し、左右に開く脚の付け根を隠す。
        cx = -.071 if bone == 33 else .071
        polygon(cut_plane(poly, .324, True), 38)
        outer = cut_plane(cut_plane(poly, .349, False), .12, True)
        for r in outer:
            w = .87 + .13 * np.clip((r[1] - .12) / .15, 0, 1)
            r[0] = (r[0]-cx)*w + cx
            r[2] = (r[2]-.023)*w*.87 + .023
            r[3:6] *= np.clip((r[1]-.12)/.075, 0, 1)
        polygon(outer, bone)
        pleat = cut_plane(poly, .348, False)
        for r in pleat:
            w = .91 + .035 * np.clip((r[1] - .10) / .20, 0, 1)
            r[0] = (r[0]-cx)*w + cx
            r[2] = (r[2]-.023)*w*.87 + .023
            r[3:6] *= np.clip((.245-r[1])/.10, 0, 1)
        polygon(pleat, bone + 6)
    else:
        polygon(poly, bone)

# 後ろ身頃の左右で頂点を共有する。脇の折り返しまで一続きの表地で、
# 背中心、袖付けの近く、裾のいずれも同じ骨30だけで動かす。
def back_panel():
    # 肩から裾の断面。高さ、半幅、背中心の奥行き、脇の奥行き。
    profile = np.array([
        [.713, .116, -.067, -.003],
        [.676, .145, -.093,  .019],
        [.617, .151, -.114,  .033],
        [.535, .157, -.144,  .045],
        [.440, .164, -.159,  .058],
        [.351, .174, -.181,  .061],
        [.280, .176, -.208,  .041],
        [.232, .178, -.224,  .025],
    ])
    # 前端は袖の内側へ回り込む。裾はなだらかな弧を描く。
    t = np.linspace(-1, 1, 33)
    theta = t * 1.73
    along = np.linspace(0, 1, 25)
    y, width, rear, side = [np.interp(along, (.713-profile[:, 0])/.481, col)[:, None]
                            for col in profile.T]
    x = width * np.sin(theta)
    z = rear + (side-rear) * (1-np.cos(theta)) / (1-np.cos(1.73))
    yy = y - .018 * t**2 * (1-along[:, None]) + .028 * t**2 * along[:, None]
    xyz = np.stack([x, yy, z], axis=2)
    normal = np.cross(np.gradient(xyz, axis=1), np.gradient(xyz, axis=0))
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    # 襟に入る上端の縁取りは抑える。
    normal *= np.clip(along[:, None]*14, 0, 1)[:, :, None]
    tex = np.stack(np.meshgrid((2184+704*(t+1)/2)/3072, (1104+840*along)/2048), axis=2)
    panel = np.concatenate([xyz, normal, tex], axis=2)
    start = len(vertices)
    first_face = len(indices)
    for upper, lower in zip(panel, panel[1:]):
        for j in range(len(t)-1):
            polygon([upper[j], upper[j+1], lower[j+1], lower[j]], 30)
    assert len(vertices)-start == len(t)*len(along)
    # 片側ずつ別の頂点を作ると、同じ位置でも境界が生じる。
    # 外周以外は必ず二つの三角形で同じ辺を共有することを確認する。
    faces = np.asarray(indices[first_face:])
    edges = np.vstack((faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]))
    _, counts = np.unique(np.sort(edges, axis=1), axis=0, return_counts=True)
    assert counts.max() == 2
    assert np.count_nonzero(counts == 1) == 2*(len(t)+len(along)-2)

    # 脇と裾は同じ縁の頂点を使って内側へ折り、正面からも厚みを見せる。
    for edge in (panel[-1], panel[:, 0], panel[:, -1]):
        fold = edge.copy()
        fold[:, 0] *= .96
        fold[:, 1] += .005
        fold[:, 2] += .006
        fold[:, 3:6] *= -1
        for j in range(1, len(edge)):
            polygon([edge[j-1], edge[j], fold[j], fold[j-1]], 30)


back_panel()

# 大きく前屈して背中が浮いた時も、脇と股の奥に向こう側の景色が透けないようにする。
last = []
for y, width, depth, z in [(.68, .082, .04, .006), (.56, .106, .05, .012), (.37, .108, .066, .012),
                           (.29, .097, .062, .012), (.255, .056, .045, .01), (.249, 0, 0, .01)]:
    ring = [np.array([width*np.cos(a), y, z+depth*np.sin(a), 0, 0, 0, *dark])
            for a in np.arange(16)*np.pi/8]
    if last:
        for j in range(16):
            polygon([last[j-1], last[j], ring[j], ring[j-1]], 38)
    last = ring

vtx = np.asarray(vertices)
# 出力精度で面積がほぼゼロになる切り口の三角形を除く。
indices = np.asarray(indices)
xyz = vtx[:, :3].astype(np.float32).astype(float)
va, vb, vc = xyz[indices].transpose(1, 0, 2)
area2 = np.linalg.norm(np.cross(vb-va, vc-va), axis=1)
cut_coat = np.isin(vtx[indices[:, 0], 8], [30, 43])
indices = indices[~cut_coat | (area2 > 1e-12)]
assert set(range(30, 44)).issubset(vtx[:, 8])
assert np.isfinite(vtx).all() and vtx[:, 1].max() == 1 and vtx[:, 1].min() == 0
# 袖と胴、袴の左右など別々に動く部分をつなぐ面は作らない。
assert np.all(np.ptp(vtx[indices, 8], axis=1) == 0)


def back_texture():
    # v5 の背中の模様を正面投影で一枚に展開する。元のUVの継ぎ目は新しい面に持ち込まない。
    atlas = np.array(Image.open(io.BytesIO(jpg)))
    w, h = 464, 840
    depth = np.full((h, w), 1.)
    coords = np.zeros((h, w, 2))
    for face in tri[coat[tri[:, 0]]]:
        q = p[face]
        if q[:, 2].min() >= -.010 or abs(q[:, 0].mean()) > .17:
            continue
        xy = (q[:, :2] - [-.132, .710]) * [w/.264, -h/.486] - .5
        x0, y0 = np.maximum(np.ceil(xy.min(0)).astype(int), 0)
        x1, y1 = np.minimum(np.floor(xy.max(0)).astype(int)+1, [w, h])
        if x1 <= x0 or y1 <= y0:
            continue
        (ax, ay), (bx, by) = xy[1:]-xy[0]
        det = ax*by - ay*bx
        if abs(det) < 1e-8:
            continue
        y, x = np.mgrid[y0:y1,x0:x1]
        dx, dy = x-xy[0, 0], y-xy[0, 1]
        a1, a2 = (by*dx-bx*dy)/det, (ax*dy-ay*dx)/det
        weights = np.stack((1-a1-a2, a1, a2), axis=2)
        z = weights @ q[:, 2]
        take = (weights.min(2) >= -1e-8) & (z < depth[y, x])
        depth[y[take], x[take]] = z[take]
        coords[y[take], x[take]] = weights[take] @ uv[face]
    sample = (coords * [atlas.shape[1], atlas.shape[0]] - .5).transpose(2, 0, 1)[::-1]
    colors = np.stack([map_coordinates(c, sample, order=1) for c in atlas.transpose(2, 0, 1)], axis=2)
    # 元のメッシュに面がない箇所は反対側の生地を優先し、残りは近傍から写す。
    holes = depth > -.01
    mirror = holes & ~holes[:, ::-1]
    colors[mirror] = colors[:, ::-1][mirror]
    gaps = holes & ~mirror
    colors = colors[tuple(distance_transform_edt(gaps, return_distances=False, return_indices=True))]
    # 左右の脇には同じ生地を折り返す。既存の顔や着物の画素は変更しない。
    assert atlas.shape == (2048, 3072, 3)
    assert not np.any((uv[:, 0] > 2/3) & (uv[:, 1] > .51))
    # 脇の端にわずかに写り込んだ袖の松が折り返しで二重にならないようにする。
    for edge in (colors, colors[:, ::-1]):
        edge[355:560, :36] = edge[355:560, 71:35:-1]
    patch = np.pad(colors, ((0, 0), (120, 120), (0, 0)), mode='reflect')
    # v5 の空き領域だけを JPEG のブロック単位で差し替える。
    # 顔と既存の衣装の係数は再圧縮せず、サイズも 3072×2048 のまま。
    with TemporaryDirectory() as tmp:
        src = Path(tmp) / 'v5.jpg'
        part = Path(tmp) / 'back.jpg'
        out = Path(tmp) / 'atlas.jpg'
        src.write_bytes(jpg)
        base = jpeglib.read_dct(str(src))
        assert np.array_equal(base.samp_factor, [[2, 2], [1, 1], [1, 1]])
        patch = np.pad(patch, ((16, 24), (24, 24), (0, 0)), mode='edge')
        Image.fromarray(patch).save(part, qtables=base.qt.reshape(2, 64).tolist(), subsampling=2)
        tile = jpeglib.read_dct(str(part))
        assert np.array_equal(base.qt, tile.qt)
        for channel, block in [('Y', 8), ('Cb', 16), ('Cr', 16)]:
            y, x = 1088//block, 2160//block
            piece = getattr(tile, channel)
            getattr(base, channel)[y:y+piece.shape[0], x:x+piece.shape[1]] = piece
        base.write_dct(str(out))
        return out.read_bytes()


write_glb(dst, vtx[:, :3], vtx[:, 3:6], vtx[:, 6:8], vtx[:, 8], indices, back_texture())
