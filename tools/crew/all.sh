#!/bin/bash
# 三個區塊依序注入 index.html
cd "$(dirname "$0")/../.." && python3 tools/phys/embed.py && python3 tools/ocean/inject.py && python3 tools/crew/inject.py && python3 tools/ui/embed.py && node -e "const m=require('fs').readFileSync('index.html','utf8').match(/<script type=\"module\">([\s\S]*?)<\/script>/);require('fs').writeFileSync('/tmp/m.mjs',m[1])" && node --check /tmp/m.mjs && echo SYNTAX_OK
