#!/usr/bin/env python3
"""Tripoで作った新キャラのGLBを、ゲーム用の ch_<名前>.glb にする（ホットドッグ 2026-12-24）。

衣装の build_cos.py とちがい、脚とくつもTripoのものをそのまま使う。
  1. 向きと大きさをそろえる（前+x→+z、指先から指先まで0.91）
  2. たて：くつはそのまま、脚は胴の下端が BODY_Y に来るよう縮め、胴は腕の芯が0.705に来るよう伸び縮み
  3. 脚の芯をゲームの骨の位置へ寄せる
  4. ひざ・ひじに輪の切れ目を足す（リトポロジー後の手足は1本の長い面で、曲げると折れる）
  5. 腕を胴から切り離して胴の中（肩の骨）まで伸ばし、胴の穴はパンの色でふさぐ
  6. 骨の印 _BONE、縁取り用の法線、書き出し

衣装（キャラの脚・くつのまま着せる物）は --costume を付けて cos_<キー>.glb に書き出す。

使い方: python3 build_ch.py tripo.glb ../../sausage-smash/ch_<名前>.glb --bottom 0.395 --hw 0.165
  --bottom：そろえた後の、胴の下端の高さ　--hw：胴の半幅（腕との境目）
"""
import argparse, io, os, subprocess, tempfile
import numpy as np
from PIL import Image
from build_cos import load_glb, write_glb, smooth_normals, surface_points, weld_key, HERE, ARM_Y, WIDTH

LEGX = (-0.04, 0.05); LEGZ = -0.025      # ゲームの脚の骨（SAUB.hip）
BODY_Y = 0.345                           # 胴の下端（脚の付け根0.35のすぐ下）
SHOE = 0.12                              # これより下（くつ）は縮めない
SH_X = 0.10                              # 肩の骨


def cut(P, UV, I, ax, val, pick):
    """平面 P[:,ax]=val をまたぐ面のうち pick(面の3点) のものを切る。辺ごとに点を共有する"""
    P, UV = list(P), list(UV); out = []; new = {}
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in new:
            a, b = k; t = (val - P[a][ax]) / (P[b][ax] - P[a][ax])
            new[k] = len(P); P.append(P[a] + (P[b] - P[a]) * t); UV.append(UV[a] + (UV[b] - UV[a]) * t)
        return new[k]
    for f in I:
        s = [np.sign(P[v][ax] - val) if abs(P[v][ax] - val) > 1e-6 else 0 for v in f]
        if not (1 in s and -1 in s) or not pick(np.array([P[v] for v in f])): out.append(tuple(f)); continue
        poly = []
        for i in range(3):
            a, b = f[i], f[(i + 1) % 3]; poly.append((a, s[i]))
            if s[i] * s[(i + 1) % 3] < 0: poly.append((mid(a, b), 0))
        for sd in (1, -1):
            q = [v for v, t in poly if t * sd >= 0]
            out += [(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)]
    return np.array(P), np.array(UV), np.array(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('dst')
    ap.add_argument('--bottom', type=float, required=True)
    ap.add_argument('--hw', type=float, required=True)
    ap.add_argument('--armr', type=float, default=0.055, help='腕の付け根のまわりで、この半径までの胴の面を張り替える')
    ap.add_argument('--smooth', type=int, default=40)
    ap.add_argument('--costume', action='store_true', help='胴がでこぼこの衣装（門松など）。腕の穴は当て布でなく穴のふちだけでふさぎ、胴の底の色も塗り直さない')
    a = ap.parse_args()
    plain = os.path.join(tempfile.mkdtemp(), 'plain.glb')
    subprocess.run(['node', os.path.join(HERE, 'decode.mjs'), os.path.abspath(a.src), plain], check=True, cwd=HERE, stdout=subprocess.DEVNULL)
    A, I, img = load_glb(plain)
    P = A['POSITION'].astype(float); UV = A['TEXCOORD_0'].astype(float)
    P = np.c_[-P[:, 2], P[:, 1], P[:, 0]]
    P[:, 1] -= P[:, 1].min(); P *= WIDTH / np.ptp(P[:, 0]); P[:, 0] -= (P[:, 0].max() + P[:, 0].min()) / 2

    # 左右のくつは内側でくっついていることがある → x=0 で切り離して切り口をふさぎ、点ごとに左右を覚える（UVの3列目）
    P, UV, I = cut(P, UV, I, 0, 0.0, lambda q: q[:, 1].max() < 0.2)
    low = P[I][:, :, 1].max(1) < 0.2; left = P[I].mean(1)[:, 0] > 0
    mid = np.unique(I[low & left]); mid = mid[np.abs(P[mid, 0]) < 1e-5]; m = {v: len(P) + i for i, v in enumerate(mid)}
    I[low & left] = np.vectorize(lambda v: m.get(v, v), otypes=[int])(I[low & left])
    P = np.r_[P, P[mid]]; UV = np.r_[UV, UV[mid]]
    side = (P[:, 0] > 0).astype(float); side[np.unique(I[left])] = 1; side[np.unique(I[~left & low])] = 0
    UV = np.c_[UV, side]
    for sd_ in (0, 1):
        F = I[low & (left == bool(sd_))]; key = weld_key(P); cnt = {}
        for t in F:
            for u, v in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): cnt.setdefault(tuple(sorted((key[u], key[v]))), []).append((u, v))
        loop = [e[0] for e in cnt.values() if len(e) == 1 and abs(P[e[0][0]][0]) < 1e-5 and abs(P[e[0][1]][0]) < 1e-5]
        print(f'くつの内側{sd_}: 切り口{len(loop)}辺')
        if loop:
            c = P[np.unique(np.array(loop))].mean(0); n = len(P)
            P = np.r_[P, np.concatenate([[P[v], P[u], c] for u, v in loop])]; UV = np.r_[UV, np.concatenate([[UV[v], UV[u], (UV[u] + UV[v]) / 2] for u, v in loop])]
            I = np.r_[I, n + np.arange(len(loop) * 3).reshape(-1, 3)]

    S = surface_points(P, I)
    armS = S[(np.abs(S[:, 0]) > a.hw + 0.02) & (np.abs(S[:, 0]) < 0.31)]
    ya = (armS[:, 1].min() + armS[:, 1].max()) / 2
    legS = S[(S[:, 1] > 0.15) & (S[:, 1] < 0.32)]
    lc = [(q.min(0) + q.max(0)) / 2 for q in (legS[legS[:, 0] < 0], legS[legS[:, 0] > 0])]
    P[:, 2] += LEGZ - (lc[0][2] + lc[1][2]) / 2
    P[:, 1] = np.where(P[:, 1] > ya, P[:, 1] - ya + ARM_Y, np.interp(P[:, 1], [0, SHOE, a.bottom, ya], [0, SHOE, BODY_Y, ARM_Y]))

    for y in (0.365, 0.336, 0.30, 0.26, 0.243, 0.228, 0.213, 0.19, 0.15):
        P, UV, I = cut(P, UV, I, 1, y, lambda q: (np.abs(q[:, 0]) < 0.15).all())
    w = np.clip((BODY_Y + 0.02 - P[:, 1]) / 0.02, 0, 1)
    hx = np.clip(np.abs(P[:, 0]) / 0.032, 0, 1); w *= np.where(P[:, 1] > 0.2, hx * hx * (3 - 2 * hx), 1)   # 脚のあいだの胴の底は動かさない（左右に裂ける）
    P[:, 0] += w * np.where(UV[:, 2] < 0.5, LEGX[0] - lc[0][0], LEGX[1] - lc[1][0])
    for x in (a.hw + 0.012, 0.20, 0.21, 0.22, 0.27):
        for s in (-1, 1): P, UV, I = cut(P, UV, I, 0, s * x, lambda q: True)

    # 腕を胴から切り離す
    armS = surface_points(P, I); armS = armS[(np.abs(armS[:, 0]) > a.hw + 0.02) & (np.abs(armS[:, 0]) < 0.31)]
    cy, cz = [(armS[:, k].min() + armS[:, k].max()) / 2 for k in (1, 2)]
    tw = np.asarray(img); H, W = tw.shape[:2]
    soft = []
    for s in (-1, 1):
        q = P[I]; side = (q[:, :, 0] * s > 0.08).all(1)
        far = (q[:, :, 0] * s > a.hw + 0.005)
        br = side & far.any(1) & ~far.all(1)                          # 腕の筒の付け根の面
        near = np.unique(I[br][~far[br]])
        m = {v: len(P) + i for i, v in enumerate(near)}
        c = P[near].copy(); c[:, 0] = s * SH_X
        if a.costume:                                                  # 穴のふち（胴の側に残る辺）を1色の扇でふさぐ
            key = weld_key(P); cnt = {}
            for t in I[br]:
                for u, v in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): cnt.setdefault(tuple(sorted((key[u], key[v]))), []).append((u, v))
            nk = set(key[near]); ed = [e[0] for e in cnt.values() if len(e) == 1 and key[e[0][0]] in nk and key[e[0][1]] in nk]
            rim = np.unique(np.array(ed)); mid = P[rim].mean(0)
            d = np.hypot(P[:, 1] - cy, P[:, 2] - cz); nb = np.where((P[:, 0] * s > 0.10) & (P[:, 0] * s < a.hw) & (d > 0.03) & (d < 0.08))[0]
            col = tw[(UV[nb, 1] * H).astype(int) % H, (UV[nb, 0] * W).astype(int) % W].astype(int)
            uvc = UV[nb[np.abs(col - np.median(col, 0)).sum(1).argmin()]]; cap = np.array(ed)
        I[br] = np.vectorize(lambda v: m.get(v, v))(I[br]); P = np.r_[P, c]; UV = np.r_[UV, UV[near]]
        if a.costume:
            n = len(P); e = len(cap); print(f'腕{s:+d}: 付け根{br.sum()}面 ふち{e}辺 x={mid[0]:.3f} 色{tw[int(uvc[1]*H)%H,int(uvc[0]*W)%W]}')
            P = np.r_[P, P[cap[:, 0]], P[cap[:, 1]], np.tile(mid, (e, 1))]; UV = np.r_[UV, np.tile(uvc, (3 * e, 1))]
            # 穴のまわりの胴に残った腕の色（茶色）の輪も、同じ色で塗る
            q = P[I]; cen = q.mean(1); cand = np.where((q[:, :, 0] * s > SH_X + 0.005).all(1) & (q[:, :, 0] * s < a.hw + 0.004).all(1) & (np.hypot(cen[:, 1] - cy, cen[:, 2] - cz) < 0.07))[0]
            g = np.array([(i, j, 6 - i - j) for i in range(7) for j in range(7 - i)]) / 6
            uu = np.einsum('gk,fkc->fgc', g, UV[I[cand]][:, :, :2]); cc = tw[(uu[..., 1] * H).astype(int) % H, (uu[..., 0] * W).astype(int) % W].astype(int)
            hit = cand[((cc[..., 0] > cc[..., 1] + 8) & (cc[..., 0] < 150)).any(1)]; n2 = len(P); print(f'  茶色の輪{len(hit)}面')
            P = np.r_[P, P[I[hit]].reshape(-1, 3)]; UV = np.r_[UV, np.tile(uvc, (3 * len(hit), 1))]; I[hit] = n2 + np.arange(3 * len(hit)).reshape(-1, 3)
            i_ = np.arange(e); I = np.r_[I, np.c_[n + i_, n + e + i_, n + 2 * e + i_]]; continue
        # 付け根のまわりのくぼみ（茶色く塗った所）を捨てて、パンの色で張り直す
        cen = q.mean(1); hole = side & ~far.any(1) & (np.hypot(cen[:, 1] - cy, cen[:, 2] - cz) < a.armr)
        r = np.hypot(P[:, 1] - cy, P[:, 2] - cz); near = np.where((P[:, 0] * s > 0.13) & (r > a.armr) & (r < a.armr + 0.05) & (np.abs(P[:, 0]) < a.hw))[0]
        col = tw[(UV[near, 1] * H).astype(int) % H, (UV[near, 0] * W).astype(int) % W].astype(int)
        uvc = UV[near[np.abs(col - np.median(col, 0)).sum(1).argmin()]]          # まわりの胴のまん中の色
        # まわりの胴の面を2次の曲面で写し取り、丸い当て布でふさぐ
        f = lambda y, z: np.c_[np.ones(len(y)), y - cy, z - cz, (y - cy) ** 2, (y - cy) * (z - cz), (z - cz) ** 2]
        co = np.linalg.lstsq(f(P[near, 1], P[near, 2]), P[near, 0], rcond=None)[0]
        print(f'腕{s:+d}: 付け根{br.sum()}面 くぼみ{hole.sum()}面 曲面のずれ{np.abs(f(P[near,1],P[near,2])@co-P[near,0]).max():.4f} 色{tw[int(uvc[1]*H)%H,int(uvc[0]*W)%W]}')
        K, M = 40, 8; rr = np.linspace(0, a.armr + 0.012, M + 1)[1:]; th = np.arange(K) * 2 * np.pi / K
        yy = np.r_[cy, (cy + rr[:, None] * np.cos(th)).ravel()]; zz = np.r_[cz, (cz + rr[:, None] * np.sin(th)).ravel()]
        soft.append((s, co)); n = len(P); P = np.r_[P, np.c_[f(yy, zz) @ co + s * 0.0008, yy, zz]]; UV = np.r_[UV, np.tile(uvc, (len(yy), 1))]
        T = [(0, 1 + i, 1 + (i + 1) % K) for i in range(K)]
        for m_ in range(M - 1):
            for i in range(K):
                p, q_ = 1 + m_ * K + i, 1 + m_ * K + (i + 1) % K; T += [(p, p + K, q_ + K), (p, q_ + K, q_)]
        T = np.array(T); I = np.r_[I[~hole], n + (T if s > 0 else T[:, ::-1])]
    used = np.unique(I); rm = -np.ones(len(P), int); rm[used] = np.arange(len(used)); P, UV, I = P[used], UV[used], rm[I]

    # 胴の下端（脚ではない所）が骨の高さより下に出ると、ももに付いて裂ける → 色で脚と見分けて胴のままにする
    legy = tw[(UV[:, 1] * H).astype(int) % H, (UV[:, 0] * W).astype(int) % W].max(1) < 130
    # 骨の印
    sd = (UV[:, 2] > 0.5).astype(int); UV = UV[:, :2]
    x, y, z = P.T; ax_ = np.abs(x)
    inarm = (ax_ > a.hw + 0.005) & (y > 0.6) | (np.abs(ax_ - SH_X) < 1e-9)
    legc = np.where(sd == 1, LEGX[1], LEGX[0]); r = np.hypot(x - legc, z - LEGZ)
    B = np.zeros(len(P))
    leg = (y < 0.337) & ((y < 0.29) | legy); B[leg] = (np.where(y > 0.228, 5, 6) + sd * 2)[leg]
    shoe = (y < 0.075) | (y < 0.145) & (r > 0.031)
    B[shoe] = (9 + sd)[shoe]
    B[inarm] = (np.where(ax_ < 0.21, 1, 2) + sd * 2)[inarm]
    # もも：y=0.336の輪で胴と切り離し、ももは胴の中までまっすぐ伸ばし、胴の側は底で平らにふさぐ
    isl = (B >= 5) & (B <= 8); br = isl[I].any(1) & (B[I] == 0).any(1); ring = np.unique(I[br][isl[I[br]]])
    m = {v: len(P) + i for i, v in enumerate(ring)}; key = weld_key(P); cnt = {}
    for t in I[isl[I].all(1)]:
        for u, v in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): cnt.setdefault(tuple(sorted((key[u], key[v]))), []).append((u, v))
    loop = np.array([e[0] for e in cnt.values() if len(e) == 1 and min(P[e[0][0]][1], P[e[0][1]][1]) > 0.33])
    I[br] = np.vectorize(lambda v: m.get(v, v), otypes=[int])(I[br])                    # 胴の側の輪は別の点に
    P = np.r_[P, P[ring]]; UV = np.r_[UV, UV[ring]]; B = np.r_[B, np.zeros(len(ring))]; sd = np.r_[sd, sd[ring]]; legy = np.r_[legy, legy[ring]]
    stub = (B == 0) & legy & (P[:, 1] < BODY_Y + 0.008); P[stub, 1] = BODY_Y + 0.008
    for k_ in (0, 1):                                                                    # ふた（胴）と、のばした筒（もも）
        L = loop[sd[loop[:, 0]] == k_]; n = len(P); c = P[np.unique(L)].mean(0); c[1] = BODY_Y + 0.008
        a_, b_ = P[L[:, 0]].copy(), P[L[:, 1]].copy(); a_[:, 1] = b_[:, 1] = BODY_Y + 0.008
        e = len(L); ax0 = np.array([LEGX[k_], 0, LEGZ]); lv = []                                     # 筒の先は丸く閉じる（開いた時に切り口が見えない）
        for h, g in ((None, 1), (0.352, 1), (0.362, 0.92), (0.370, 0.7), (0.375, 0.4), (0.377, 0.02)):
            pr = []
            for q in (P[L[:, 0]].copy(), P[L[:, 1]].copy()):
                if h: q = ax0 + (q - ax0) * [g, 1, g]; q[:, 1] = h
                pr.append(q)
            lv.append(pr)
        U1, U2 = UV[L[:, 0]], UV[L[:, 1]]; nl = len(lv)
        P = np.r_[P, a_, b_, np.tile(c, (e, 1)), np.concatenate([q for pr in lv for q in pr])]
        UV = np.r_[UV, U1, U2, U1, np.tile(np.r_[U1, U2], (nl, 1))]
        B = np.r_[B, np.zeros(3 * e), np.full(2 * nl * e, 5 + 2 * k_)]; m_ = (3 + 2 * nl) * e
        legy = np.r_[legy, np.ones(m_, bool)]; sd = np.r_[sd, np.full(m_, k_)]
        i_ = np.arange(e); A_ = lambda j: n + j * e + i_
        I = np.r_[I, np.c_[A_(0), A_(1), A_(2)]]
        for j in range(nl - 1): p, r_ = 3 + 2 * j, 5 + 2 * j; I = np.r_[I, np.c_[A_(p + 1), A_(p), A_(r_)], np.c_[A_(p + 1), A_(r_), A_(r_ + 1)]]
        print(f'もも{k_}: 切り口{e}辺')
    # 胴の底に残った脚の色のにじみは、近くの胴の色で塗る
    cl = tw[(UV[:, 1] * H).astype(int) % H, (UV[:, 0] * W).astype(int) % W].astype(int)
    zone = (B == 0) & (P[:, 1] < 0.42); good = np.where(zone & (cl[:, 0] > 185))[0]
    q = P[I]; b_ = UV[I].mean(1); fc = tw[(b_[:, 1] * H).astype(int) % H, (b_[:, 0] * W).astype(int) % W].astype(int)
    bad = (not a.costume) & zone[I].all(1) & ((fc[:, 0] < 175) | (cl[I][:, :, 0] < 175).any(1))
    cen = q[bad].mean(1); src = good[((cen[:, None] - P[good][None]) ** 2).sum(2).argmin(1)]
    n = len(P); P = np.r_[P, q[bad].reshape(-1, 3)]; UV = np.r_[UV, np.repeat(UV[src], 3, 0)]; B = np.r_[B, np.zeros(bad.sum() * 3)]
    I[bad] = n + np.arange(bad.sum() * 3).reshape(-1, 3); print(f'にじみ塗り{bad.sum()}面')
    x, y, z = P.T
    N = smooth_normals(P, I, a.smooth)
    for s, co in soft:                                               # 当て布のふちが影で見えないよう、まわりも同じ曲面の向きへなじませる
        dy, dz = y - cy, z - cz; r = np.hypot(dy, dz)
        q = np.c_[np.ones(len(P)), -(co[1] + 2 * co[3] * dy + co[4] * dz), -(co[2] + co[4] * dy + 2 * co[5] * dz)] * s
        q /= np.linalg.norm(q, axis=1)[:, None]
        w = np.clip((a.armr + 0.05 - r) / 0.038, 0, 1) * ((B == 0) & (x * s > 0.12)); w = (w * w * (3 - 2 * w))[:, None]
        N = N * (1 - w) + q * w; N /= np.linalg.norm(N, axis=1)[:, None]
    if a.costume:                                                    # 離れた薄い飾り（扇など）は、まん中から外向きの短い法線に（ならすと縁取りが片側へずれて切れる）
        key = weld_key(P); par = np.arange(key.max() + 1)
        def root(v):
            while par[v] != v: par[v] = par[par[v]]; v = par[v]
            return v
        for t in key[I]:
            r0 = root(t[0]); par[root(t[1])] = r0; par[root(t[2])] = r0
        comp = np.array([root(v) for v in key])
        for c_ in np.unique(comp):
            k_ = np.where(comp == c_)[0]; q = P[k_]
            if (B[k_] == 0).all() and 8 < len(k_) < 200 and np.ptp(q, 0).max() < 0.15:
                d = q - (q.min(0) + q.max(0)) / 2; N[k_] = 0.45 * d / (np.linalg.norm(d, axis=1)[:, None] + 1e-9); print(f'離れた飾り：{len(k_)}点')
    buf = io.BytesIO(); img.resize((2048, 2048), Image.LANCZOS).save(buf, 'JPEG', quality=90)
    write_glb(a.dst, P, N, UV, B, I, buf.getvalue())
    print(f'腕の高さ{ya:.3f} 点{len(P)} 面{len(I)} 高さ{y.max():.3f} 骨{np.bincount(B.astype(int)).tolist()} {os.path.getsize(a.dst)//1024}KB')


if __name__ == '__main__': main()
