# ランチボックスの差し替え

透過 WebP、全9枚とも **256 × 256 px**。既存のアイコンと同じ太い輪郭のアニメ調。下表の名前でこのフォルダに上書きする。透明な余白を切り取らない。

| 色 | 本体 | ふた |
| --- | --- | --- |
| 茶 | `lunch_body_brown.webp` | `lunch_lid_brown.webp` |
| 銀 | `lunch_body_silver.webp` | `lunch_lid_silver.webp` |
| 金 | `lunch_body_gold.webp` | `lunch_lid_gold.webp` |
| 虹 | `lunch_body_rainbow.webp` | `lunch_lid_rainbow.webp` |

- 本体とふたは同じ左上を原点に重ねる。左右中心は x=128。色が変わっても大きさと留め具の位置をそろえる。
- 本体はおおむね x=21〜235、y=128〜220。ふたが飛んだ時に見える内側の縁も入れる。
- ふたはおおむね x=17〜239、y=29〜152。閉じた時に手前から本体上端を覆う。取っ手と留め具はふたに含める。
- 共通の光は `lunch_light.webp`。中心 (128, 128) から広がる光だけを入れる。開封時に箱と報酬の後ろで拡大・回転する。
- ホームと試合結果の小さいアイコンにも茶の本体とふたを共用する。

## 手元での確認

`sausage-smash` で `python3 -m http.server 8892 --bind 127.0.0.1` を実行し、`http://127.0.0.1:8892/game.html?lunchDemo=rainbow` を開く。末尾に `brown`、`silver`、`gold`、`rainbow` を指定できる。試し開けは箱を消費せず、報酬も付かない。音の確認は「もう一度」を押す。画面を押すと最後まで進む。

演出の設定は `game.html` の `lxFX` にまとめてある。サーバーが返した色まで順に進む。
