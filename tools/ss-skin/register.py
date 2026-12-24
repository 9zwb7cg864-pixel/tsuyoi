#!/usr/bin/env python3
"""作った衣装をゲーム（game.html）に登録する。

  python3 register.py <キャラ>_<衣装> <表示名> --hw 0.148 [--price 3000] [--fx snow]

やること:
  - COSD の一番うしろに足す（番号は相手やリプレイにも送るので、並べ替え・削除はしない）
  - SAUHW に胴の半幅（build_cos.py が出した hw）を足す
  - 衣装モデルの読み込み番号（?v=cNNN）を1つ上げる（上げないとスマホが古いモデルを使い続ける）
  --price を付けるとショップで買える。付けないとバトルパスなど、配る側で渡す（サーバー bocch 側の作業）
  --fx snow：サンタと同じ「走った時だけ後ろに雪」。エフェクトは控えめに
"""
import argparse, os, re, sys

GAME = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'sausage-smash', 'game.html')
FX = {'snow': "fx:{t:'run',c:['#ffffff','#bfefff'],s:'flake'}"}

ap = argparse.ArgumentParser()
ap.add_argument('key'); ap.add_argument('name')
ap.add_argument('--hw', type=float, required=True)
ap.add_argument('--price', type=int)
ap.add_argument('--fx', choices=list(FX))
a = ap.parse_args()
ch = a.key.split('_')[0]
if ch not in ('sausage', 'chorizo', 'frank', 'wiener', 'bologna', 'hotdog'): sys.exit('キーは <キャラ>_<衣装>（例 frank_pirate）')

s = open(GAME, encoding='utf-8').read()
if f"k:'{a.key}'" in s: sys.exit('もう登録されている')

i0 = s.index('window.COSD=[null,')
end = s.index('}];', i0)                      # COSD のおわり
ent = f"{{k:'{a.key}',ch:'{ch}',n:'{a.name}',glb:1,noHat:1" + (f',p:{a.price}' if a.price else '') + (',' + FX[a.fx] if a.fx else '') + '}'
s = s[:end + 1] + ',\n ' + ent + s[end + 1:]

m = re.search(r"const SAUHW=\{([^}]*)\}", s)
s = s[:m.end() - 1] + f",cos_{a.key}:{a.hw}" + s[m.end() - 1:]

m = re.search(r"\?'c(\d+)':'1'\)", s)
if not m: sys.exit('読み込み番号（c550など）が見つからない：game.html の sauLoadK を確認')
s = s[:m.start()] + f"?'c{int(m.group(1)) + 1}':'1')" + s[m.end():]

open(GAME, 'w', encoding='utf-8').write(s)
print('登録した:', ent, f' SAUHW={a.hw}', f' 読み込み番号 c{int(m.group(1)) + 1}')
