#!/bin/bash
# 最終驗證鏈第二段（遊戲檔改 LOD0 水上機螺旋槳之後）：未套 diff 艦艉 → 回歸（套 diff）→ 回歸（未套 diff）→ 檢視頁自測
cd /home/claude/sk_r5m; set -x
cp out/build/yamato_final.glb assets/yamato.glb; cp out/build/yamato_cine_final.glb assets/yamato_cine.glb
unset PAGE; rm -rf out/after_nodiff; SHOTS=tools/cine/shots_stern.json node test/cine/shots.js out/after_nodiff/stern S2 S5 S5g > out/after_nodiff_stern.log 2>&1
rm -rf out/regress_p out/regress
PAGE=index_p.html tools/cine/work_r5m/regress.sh out/regress_p
tools/cine/work_r5m/regress.sh out/regress
node tools/cine/work_r5m/viewer5_shot.js > out/viewer/viewer_shot.log 2>&1
sha256sum assets/yamato.glb assets/yamato_cine.glb out/build/yamato_final.glb out/build/yamato_cine_final.glb > out/final_assets.txt
echo FINAL_DONE > out/final_done.txt
