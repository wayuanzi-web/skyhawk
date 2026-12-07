#!/bin/bash
# S3 機位改到略偏右舷（x 2.8、y 10.8：避開直立的艦艉旗桿、看得到前景彈射器與起重機迴轉室）後重拍前後
cd /home/claude/sk_r5m
cp out/build/before_yamato.glb assets/yamato.glb; cp out/build/before_yamato_cine.glb assets/yamato_cine.glb
unset PAGE; SHOTS=tools/cine/shots_stern.json node test/cine/shots.js out/before/stern S3 > out/before/stern_S3.log 2>&1
cp out/build/yamato_final.glb assets/yamato.glb; cp out/build/yamato_cine_final.glb assets/yamato_cine.glb
PAGE=index_p.html SHOTS=tools/cine/shots_stern.json node test/cine/shots.js out/after/stern S3 > out/after/stern_S3.log 2>&1
sha256sum assets/yamato.glb assets/yamato_cine.glb out/build/yamato_final.glb out/build/yamato_cine_final.glb > out/final_assets.txt
echo DONE > out/s3_done.txt
