#!/bin/sh
# Tripoのモデル1つから、衣装モデル・確認の絵・衣装の絵までを一度に作る
#   sh skin.sh <Tripoのglb> <キャラ>_<衣装>      例: sh skin.sh ~/dl/pirate.glb frank_pirate
# できるもの: ../../sausage-smash/cos_<キー>.glb、../../sausage-smash/ui/cos_<キー>.webp と _big.webp、/tmp/skin-shots/<キー>_check.jpg
set -e
cd "$(dirname "$0")"
[ -d node_modules ] || npm install --silent
python3 build_cos.py "$1" "../../sausage-smash/cos_$2.glb" --report "/tmp/skin-$2.json"
node shoot.mjs check "$2" ../../sausage-smash /tmp/skin-shots
node shoot.mjs thumb "$2" ../../sausage-smash ../../sausage-smash/ui
echo "胴の半幅 hw: $(python3 -c "import json;print(json.load(open('/tmp/skin-$2.json'))['hw'])")  → register.py に渡す"
