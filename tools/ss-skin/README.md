# Sausage Smash 衣装（スキン）の作り方

サンタ4体（2026-12）で通ったやり方。`build_cos.py` は、サンタの元データ（Tripoのモデル）から
いま本番に出ている4体とほぼ同じもの（ずれ1cm前後、骨の印は99%以上一致）を作り直せることを確かめてある。

## 決まりごと

- 衣装はキャラ専用（1着を全キャラで使い回さない）。キーは `<キャラ>_<衣装>`（例 `frank_pirate`）
- 絵や3Dの素材はコードで作らず、Tripo（画像はTripo内のNano Banana）で作る
- 顔はTripoに描き直させない。「元のキャラの顔・体の色はそのまま、服だけ着せる」と書く
- エフェクトは控えめ（サンタの雪は走った時だけ後ろに）
- 衣装の絵はTポーズにしない。ゲームの構えのポーズで撮る（`shoot.mjs thumb`）
- 見本はなめらかなmp4（30fps）で見せる。静止画・GIFは不可
- 本番に出す前に「どう作ったか」を伝えて「公開していいですか？」と聞く

## 1. Tripoで「着た姿」を作る（内部ブラウザ・ログイン済み）

1. そのキャラのキャンバスに、今のキャラの正面・後ろの絵を置く（`characters/ref_now/<キャラ>/`）
2. Nano Banana で服を描き足す。指示文のひな形：

   > この画像のキャラクターに〇〇の衣装を着せてください。顔（目・まゆ・口・目のまわり）と体の色・形は一切変えず、そのまま残してください。描き足すのは服と帽子だけです。Tポーズ、白い背景、正面（後ろの絵は後ろ向き）。手袋とくつは元のまま。

3. 正面＋後ろの2枚だけで Multi-view → HDモデル（横向きの描き直しは腕が崩れる）。分割しない・リグなし
4. HDができたらエージェントを止め、ノードのツールバー「リトポロジー」で約1万面
5. GLBを取る：モデルを選ぶと performance に `tripo-data.rg1.data.tripo3d.com/…_meshopt.glb` が出る → curl で保存
   （先に `performance.setResourceTimingBufferSize(5000)`）。保存先 `/mnt/project-files/<衣装>/tripo/`

## 2. ゲーム用に組み込む（ここから自動）

```sh
cd tools/ss-skin
sh skin.sh /mnt/project-files/pirate/tripo/pirate_frank_low.glb frank_pirate
python3 register.py frank_pirate 海賊 --hw <skin.shが出した値> [--price 3000] [--fx snow]
```

`skin.sh` がやること：

| 段 | 中身 |
|---|---|
| `build_cos.py` | meshoptをほどく → 前+x→+z、横0.91 → 腕の芯を0.705、腰(0.335)〜腕は伸び縮み、上は平行移動 → 脚とくつはsausage3のもの（足のテクスチャもソーセージ共通）→ 袖を腕の芯に寄せて細く（肩0.55倍→手首1倍）→ `_BONE`（上着・帽子は胴）→ 法線をならす（縁取りが目のでこぼこで飛び出さないように）→ float32で書き出し |
| `shoot.mjs close` | 顔の近く（目・口の縁取り）とお尻の後ろ（すそから脚や結び目が出ていないか）を大きく。上の段に元のキャラ。顔の高さは `FY=1.1` で変えられる → `/tmp/skin-shots/<キー>_close.jpg` |
| `shoot.mjs check` | ゲームの `?pose=ready` で着せて、前・斜め・横・後ろ。上の段に元のキャラ → `/tmp/skin-shots/<キー>_check.jpg` |
| `shoot.mjs thumb` | 構えのポーズ、背景を抜いた `ui/cos_<キー>.webp`（160px）と `_big.webp`（480px） |

`register.py`：COSDの一番うしろに追加、SAUHWに胴の半幅、読み込み番号 `?v=cNNN` を+1（上げないとスマホが古いモデルを使う）。

## 3. 確かめる

- 見せる前に必ず `_close.jpg` も見る（12/16 目の縁の輪・お尻の結び目を2回見逃した）
- `_check.jpg` で元のキャラと見比べる：脚が上着の下から出ているか、腕の付け根がちぎれていないか、帽子が腕に付いていないか
- うまくいかない時のつまみ：`--sleeve`（袖の太さ）、`--hw`（胴と腕の境目）、`--smooth`（縁取りのなめらかさ）、`--flip`（前後が逆）
- 試合で動かして見る：ブランチをpush → `https://<ブランチ>.sausage-smash.pages.dev/game.html?try`（全衣装を持っている扱い）
- 見本動画（30fps mp4）を作ってひろとさんに見せる

## 4. 配る・公開

- ショップ：`--price`。バトルパスなどで配るならサーバー（bocch `relay/`）側の `COS_BP` など
- 「どう作ったか」を伝える → 「公開していいですか？」→ OKならmainへ
- アプリにも入れるなら app-release の手順（版を上げてTestFlight→審査）

## まだ直っていないこと

- Tripoが目のふちを盛り上がった輪にすることがある（サンタ）。平らにする直しは「悪化」と言われて取り消した。
  まずは1の指示文で顔を描き直させないことで防ぐ

## 標準のやり方（12/16〜、ひろとさん「これが一番できがいい、次からこれで」）

1. ひろとさんの4方向の絵（正面・斜め・横・後ろ、Tポーズ、白背景を2×2に並べた1枚）から、正面（左上）と後ろ（右下）を切り出す
2. tsuyoi の `tripo-ref` ブランチの `sausage-smash/tripo_ref/<名前>/` に置いて push（`https://tripo-ref.sausage-smash.pages.dev/tripo_ref/<名前>/...` で配られる）
3. そのキャラのTripoキャンバスのチャット入力欄へ、JSで fetch → DataTransfer の drop で2枚を添付
4. 「画像生成は一切しない、添付2枚をそのまま Multi-view で1体、分割しない・リグなし・質問しない、HDのあと約1万面リトポロジー」と頼み、プランの Continue を押す（約120クレジット・約7分）
5. GLBを取り出して `build_cos.py`（広いそでなら --hw）→ `shoot.mjs check / close / spin` で確かめる

### 12/16 追加のオプション
- `--armbot Y --armbotside ±1`：腕の下になびく飾り（パイロットのマフラー）が腕に引っぱられるとき、その側の Y より下を腕にしない
- `--novfix`：`--cape` で片側だけのマント（冒険者）に黒い穴が出るとき、背中のV字塗り・折れ目ならしをしない
- `--crotch 0`：すその長い服（コック）で後ろに四角い切れ込みが出るとき
- `--hw` を変えたら game.html の SAUHW も同じ値に（ゲームはここを見て腕を決める）

### 紋付袴 v3 の再生成

`tools/ss-skin` で実行。既存の v3 素材だけを使う。

```sh
python3 build_cos.py src/sausage_montsuki_v3.glb ../../sausage-smash/cos_sausage_montsuki.glb --montsuki-v3
node shoot.mjs check sausage_montsuki
FY=1.075 node shoot.mjs close sausage_montsuki
node shoot.mjs spin sausage_montsuki
```

`--montsuki-v3` は `--hakama --vuni --skin --sleevehang` を含む。v3 の目と眉を残し、頭をならした後で頭頂を sausage3 に合わせる。袴の表地は中央の UV 境界で左右に分かれているので、内股の面を加えてから長辺を分割する。別のモデルに差し替えるときは前後の縁の頂点数と位置を確認する。
