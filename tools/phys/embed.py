# 把 tools/phys/yphys.js（YPHYS_BEGIN…END 原文）＋ tools/phys/sink_game.js 放進 index.html 的 /*==SINK_PHYS_BEGIN==*/…/*==SINK_PHYS_END==*/ 區塊
import re,sys,os
R=os.path.join(os.path.dirname(__file__),'..','..')
ih=os.path.join(R,'index.html');s=open(ih,encoding='utf-8').read()
y=open(os.path.join(R,'tools/phys/yphys.js'),encoding='utf-8').read();a=y.index('/*==YPHYS_BEGIN==*/');b=y.index('/*==YPHYS_END==*/')+len('/*==YPHYS_END==*/');core=y[a:b]
g=open(os.path.join(R,'tools/phys/sink_game.js'),encoding='utf-8').read()
blk='/*==SINK_PHYS_BEGIN==*/\n'+core+'\nconst SHOD='+open(os.path.join(R,'tools/phys/shokaku.json'),encoding='utf-8').read().strip()+';\nconst KGRD='+open(os.path.join(R,'tools/phys/kagero.json'),encoding='utf-8').read().strip()+';\nconst SHPD='+open(os.path.join(R,'tools/phys/ships.json'),encoding='utf-8').read().strip()+';\n'+g.rstrip()+'\n/*==SINK_PHYS_END==*/\n'
if '/*==SINK_PHYS_BEGIN==*/' in s:
  i=s.index('/*==SINK_PHYS_BEGIN==*/');j=s.index('/*==SINK_PHYS_END==*/')+len('/*==SINK_PHYS_END==*/\n');s=s[:i]+blk+s[j:]
else:
  k=s.index('/*==SINK_YAMATO_END==*/\n')+len('/*==SINK_YAMATO_END==*/\n');s=s[:k]+blk+s[k:]
# 唯一改動既有程式的地方：updYM 的大和進水公式在物理接手時跳過（S.sph）
s=s.replace("if(S.kind!=='dd'){const f=Math.min(dt*.7,S.frL);","if(S.kind!=='dd'&&!S.sph){const f=Math.min(dt*.7,S.frL);")
open(ih,'w',encoding='utf-8').write(s);print('embedded',len(blk),'bytes')
