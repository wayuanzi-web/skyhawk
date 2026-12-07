#!/bin/bash
# 「前」：v0.44 資產＋index.html，新機位（艦艉／主桅）；既有機位沿用上一輪 out/after（同資產、同測試程式）
cd /home/claude/sk_r5m; O=out/before; mkdir -p $O
cmp -s assets/yamato.glb out/build/before_yamato.glb && cmp -s assets/yamato_cine.glb out/build/before_yamato_cine.glb || { echo "assets not before"; exit 1; }
unset PAGE; SHOTS=tools/cine/shots_stern.json node test/cine/shots.js $O/stern > $O/stern.log 2>&1
echo DONE > $O/stern_done.txt
