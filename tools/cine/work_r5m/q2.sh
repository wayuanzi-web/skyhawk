#!/bin/bash
cd /home/claude/sk_r5m; O=$1; mkdir -p $O; export PAGE=index_p.html
node test/cine/elev.js $O/elev E1 E2 > $O/elev.log 2>&1
node test/cine/ortho.js $O/ortho 8 > $O/ortho_js.log 2>&1
python3 tools/cine/ortho.py $O/ortho > $O/ortho.log 2>&1; python3 tools/cine/bow_ortho.py $O/ortho > $O/bow_ortho.log 2>&1
echo DONE > $O/done.txt
