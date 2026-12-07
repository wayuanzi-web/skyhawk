#!/bin/bash
# 效能重量（機器沒有別的 Chrome 時前後背對背量）：perf 前（v0.44 資產＋index.html）→ perf 後（本輪資產＋index_p.html）
cd /home/claude/sk_r5m
cp out/build/before_yamato.glb assets/yamato.glb; cp out/build/before_yamato_cine.glb assets/yamato_cine.glb
unset PAGE; node test/cine/perf5.js out/perf_before.json > out/perf_before.log 2>&1
cp out/build/yamato_final.glb assets/yamato.glb; cp out/build/yamato_cine_final.glb assets/yamato_cine.glb
PAGE=index_p.html node test/cine/perf5.js out/perf_after.json > out/perf_after.log 2>&1
python3 tools/cine/work_r5m/perf_compare.py > out/perf_compare.log 2>&1
echo DONE > out/perf_done.txt
