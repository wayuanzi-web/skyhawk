#!/bin/bash
# 回歸：test/yamato.js、sinkY.js ten、sink.js flow、golden.js、viewer.js（同時只開一個 Chrome，依序跑）
# regress.sh [輸出資料夾=out/regress]；PAGE=index_p.html 時改用套了 out/index_suggest.diff 的頁面
cd /home/claude/sk_r5m; O=${1:-out/regress}; mkdir -p $O
sha256sum assets/yamato.glb assets/yamato_cine.glb out/build/yamato_final.glb out/build/yamato_cine_final.glb > $O/assets.txt 2>/dev/null
echo "PAGE=${PAGE:-index.html}" > $O/page.txt
for t in "yamato.js:yamato" "sinkY.js ten:sinkY_ten" "sink.js flow:sink_flow" "golden.js:golden" "viewer.js:viewer"; do
  cmd=${t%%:*}; log=$O/${t##*:}.log
  echo "### start $(date +%T) node test/$cmd" > $log
  timeout 2400 node test/$cmd >> $log 2>&1; echo "### rc=$? $(date +%T)" >> $log
done
echo REGRESS_DONE > $O/done.txt
