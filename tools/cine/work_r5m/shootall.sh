#!/bin/bash
# 全部機位：shootall.sh <輸出根目錄（out/before 或 out/after）>；PAGE 環境變數可改載 index_p.html
cd /home/claude/sk_r5m; O=$1; mkdir -p $O
SHOTS=tools/cine/shots_u.json node test/cine/shots.js $O/u > $O/u.log 2>&1
SHOTS=tools/cine/shots_bow.json node test/cine/shots.js $O/shots_bow > $O/shots_bow.log 2>&1
SHOTS=tools/cine/shots3.json node test/cine/shots.js $O/shots3 > $O/shots3.log 2>&1
node test/cine/shots.js $O/shots3 H1 H2 H3 H4 > $O/shotsH.log 2>&1
SHOTS=tools/cine/shots_aa.json node test/cine/shots.js $O/aa > $O/aa.log 2>&1
SHOTS=tools/cine/shots_stern.json node test/cine/shots.js $O/stern > $O/stern.log 2>&1
SHOTS=tools/cine/shots_anc.json node test/cine/shots.js $O/anc > $O/anc.log 2>&1
node test/cine/elev.js $O/elev > $O/elev.log 2>&1
node test/cine/ortho.js $O/ortho 8 > $O/ortho_js.log 2>&1
python3 tools/cine/ortho.py $O/ortho > $O/ortho.log 2>&1
python3 tools/cine/bow_ortho.py $O/ortho > $O/bow_ortho.log 2>&1
echo DONE > $O/done.txt
