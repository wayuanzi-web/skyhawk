#!/bin/bash
# hp.sh tag variant ：原型＋2x2 拼圖（F 正面、L 低正面、Q 3/4、T 俯視）
cd /home/claude/sk_r5m; python3 tools/cine/work_r5m/hullproto.py $2 out/proto/$1_ > /tmp/hp_$1.log 2>&1 || tail -5 /tmp/hp_$1.log
python3 -c "
from PIL import Image
ims=[Image.open('out/proto/$1_%s.png'%k).convert('RGB').resize((480,360)) for k in 'FLQT']
c=Image.new('RGB',(960,720));[c.paste(im,((i%2)*480,(i//2)*360)) for i,im in enumerate(ims)];c.save('out/proto/$1_grid.png')"
