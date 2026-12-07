#!/bin/bash
cd /home/claude/sk_r5m; PAGE=index_p.html SHOTS=tools/cine/shots_aa.json node test/cine/shots.js out/after/aa > out/after/aa.log 2>&1; PAGE=index_p.html SHOTS=tools/cine/shots_u.json node test/cine/shots.js out/after/u U1 > out/after/u_U1.log 2>&1; echo AA_DONE > out/aa_done.txt
