#!/bin/bash
cd /home/claude/sk_r5m
PAGE=index_p.html node test/cine/perf3.js out/perf_after.json > out/perf_after.log 2>&1
node tools/cine/work_r5m/viewer3_shot.js > out/viewer/viewer_shot.log 2>&1
echo LAST_DONE > out/last_done.txt
