#!/bin/bash
# 第一輪「後」：候選資產（ext 錨）＋index_p.html 全機位；再換 std 錨近景檔拍錨的比較（U3 U5 U6 N1 N2）；「前」補拍錨近景（N*）
cd /home/claude/sk_r5m; T=${1:-t2}
cp out/build/before_yamato.glb assets/yamato.glb; cp out/build/before_yamato_cine.glb assets/yamato_cine.glb
unset PAGE; SHOTS=tools/cine/shots_anc.json node test/cine/shots.js out/before/anc > out/before/anc.log 2>&1
cp out/build/${T}_game.glb assets/yamato.glb; cp out/build/${T}_cine.glb assets/yamato_cine.glb
export PAGE=index_p.html; rm -rf out/after; tools/cine/work_r5m/shootall.sh out/after
cp out/build/${T}std_cine.glb assets/yamato_cine.glb
SHOTS=tools/cine/shots_u.json node test/cine/shots.js out/after_std/u U3 U5 U6 > out/after_std_u.log 2>&1
SHOTS=tools/cine/shots_anc.json node test/cine/shots.js out/after_std/anc N1 N2 > out/after_std_anc.log 2>&1
cp out/build/${T}_cine.glb assets/yamato_cine.glb
unset PAGE; SHOTS=tools/cine/shots_stern.json node test/cine/shots.js out/after_nodiff/stern S2 S5 S5g > out/after_nodiff_stern.log 2>&1   # 沒套 diff：planes 節點照常顯示（出擊前狀態 1 架零式水偵）、AA25t 位置畫成無防盾型
echo DONE > out/after1_done.txt
