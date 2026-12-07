#!/bin/bash
# 最終驗證鏈（同時只開一個 Chrome，依序）：perf 前 → 拍攝（後，套 diff）→ perf 後 → 錨 std 比較 → 未套 diff 艦艉 → 回歸（套 diff）→ 回歸（未套 diff）→ 檢視頁
cd /home/claude/sk_r5m; set -x
cp out/build/before_yamato.glb assets/yamato.glb; cp out/build/before_yamato_cine.glb assets/yamato_cine.glb
unset PAGE; node test/cine/perf5.js out/perf_before.json > out/perf_before.log 2>&1
cp out/build/yamato_final.glb assets/yamato.glb; cp out/build/yamato_cine_final.glb assets/yamato_cine.glb
rm -rf out/after; export PAGE=index_p.html; tools/cine/work_r5m/shootall.sh out/after
node test/cine/perf5.js out/perf_after.json > out/perf_after.log 2>&1
cp out/build/yamato_cine_std.glb assets/yamato_cine.glb; rm -rf out/after_std
SHOTS=tools/cine/shots_u.json node test/cine/shots.js out/after_std/u U3 U5 U6 > out/after_std_u.log 2>&1
SHOTS=tools/cine/shots_anc.json node test/cine/shots.js out/after_std/anc N1 N2 > out/after_std_anc.log 2>&1
cp out/build/yamato_cine_final.glb assets/yamato_cine.glb
unset PAGE; rm -rf out/after_nodiff; SHOTS=tools/cine/shots_stern.json node test/cine/shots.js out/after_nodiff/stern S2 S5 S5g > out/after_nodiff_stern.log 2>&1
echo SHOTS_DONE > out/final_shots_done.txt
PAGE=index_p.html tools/cine/work_r5m/regress.sh out/regress_p
tools/cine/work_r5m/regress.sh out/regress
sha256sum assets/yamato.glb assets/yamato_cine.glb out/build/yamato_final.glb out/build/yamato_cine_final.glb > out/final_assets.txt
echo FINAL_DONE > out/final_done.txt
