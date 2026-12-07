#!/bin/bash
# 快速重建＋預覽：b.sh tag [cams ids]
cd /home/claude/sk_r5m; export GLTF_TRANSFORM=/home/claude/sk_air/node_modules/.bin/gltf-transform
T=$1; shift
CINE=1 KEEP_RAW=1 python3 tools/build_ship.py tools/yamato.json out/build/${T}_cine.glb > out/build/${T}_cine.log 2>&1 || { tail -20 out/build/${T}_cine.log; exit 1; }
grep -h "REPORT" out/build/${T}_cine.log | python3 -c "import json,sys;r=json.loads(sys.stdin.read()[7:]);t=r['triangles'];print('cine',r['bytes'],t['LOD0'],t['hull'],t['fine'],t['nodes'])"
python3 tools/cine/work_r5m/prev.py out/build/${T}_cine.glb.raw.glb out/prev/${T}_ ${CAMS:-tools/cine/work_r5m/cams.json} $@ > out/prev/${T}.log 2>&1 || tail -5 out/prev/${T}.log
