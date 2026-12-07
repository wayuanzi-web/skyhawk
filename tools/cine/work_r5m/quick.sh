#!/bin/bash
# 快速驗證（套 diff 的 index_p.html）：quick.sh <輸出資料夾>
cd /home/claude/sk_r5m; O=$1; mkdir -p $O
export PAGE=index_p.html
SHOTS=tools/cine/shots_u.json node test/cine/shots.js $O/u > $O/u.log 2>&1
node test/cine/elev.js $O/elev E1 E2 E3 > $O/elev.log 2>&1
SHOTS=tools/cine/shots_aa.json node test/cine/shots.js $O/aa A1 A2 > $O/aa.log 2>&1
echo DONE > $O/done.txt
