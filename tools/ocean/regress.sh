#!/bin/bash
# 回歸測試（一次只開一個 Chrome）：bash tools/ocean/regress.sh [輸出資料夾=out/ocean/regress]
cd "$(dirname "$0")/../.." ; O=${1:-out/ocean/regress}; mkdir -p $O
run(){ n=$1; shift; while pgrep -x chrome >/dev/null; do sleep 3; done; echo "== $n: $*"; timeout 1500 "$@" > $O/$n.log 2>&1; echo "   exit $? ; $(grep -c '失敗\|FAIL\|PAGEERR\|CONSOLE' $O/$n.log) 行含 失敗/FAIL/PAGEERR/CONSOLE"; }
run golden node test/golden.js
run layout node test/layout.js
run home node test/home.js
run yamato node test/yamato.js
run sinkY_ten node test/sinkY.js ten
run sinkY_flow node test/sinkY.js flow
