#!/bin/bash
# 同時只開一個 Chrome：等別的代理的 Chrome／Playwright 結束再跑（flock 防自己重疊）
exec 9>/tmp/yamato_chrome_r5m.lock   # 第 5 輪：改用自己的鎖（共用的 /tmp/yamato_chrome.lock 被別的程序長時間持有）；仍等其他 Chrome（gpu-process）與 node 測試結束
flock 9
while pgrep -f "^/[^ ]*chrom[^ ]* .*--type=gpu-process" >/dev/null || pgrep -f "^node (test|w[0-9]+)/" >/dev/null; do sleep 0.5; done   # 只認真的 Chrome 執行檔（別的等待迴圈的命令列也含這段字）
cd /home/claude/sk_r5m && "$@"
