# 曲線圖：橫傾、縱傾（各剛體）、重心高度、進水量、事件標記。用法：python3 plot.py in.json out.png
import json,sys
import matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as plt
from matplotlib import font_manager
for f in ['Noto Sans CJK TC','Noto Sans CJK JP','WenQuanYi Zen Hei','Droid Sans Fallback','AR PL UMing TW']:
  if any(f in x.name for x in font_manager.fontManager.ttflist):plt.rcParams['font.family']=f;break
J=json.load(open(sys.argv[1]));dt=J['dt'];n=J['n'];t=[i*dt for i in range(n)];G=J['G']
fig,ax=plt.subplots(4,1,figsize=(11,10),sharex=True);fig.suptitle(J['label'],fontsize=12)
cols=['#2a6fdb','#e0602f','#3aa655','#9b59b6','#c0392b','#16a085','#7f8c8d','#d35400','#8e44ad','#27ae60']
for k,b in enumerate(J['bodies']):
  c=cols[k%len(cols)]
  ax[0].plot(t,[None if v is None else abs(v) for v in b['rl']],color=c,lw=1.2,label=b['name'])
  ax[1].plot(t,b['tr'],color=c,lw=1.2,label=b['name'])
  ax[2].plot(t,b['y'],color=c,lw=1.2,label=b['name'])
ax[0].set_ylabel('|橫傾| °');ax[1].set_ylabel('縱傾 °（艏沉＋）');ax[2].set_ylabel('重心高 m')
ax[3].plot(t,[G[i*6+3]/1000 for i in range(n)],color='#2a6fdb');ax[3].set_ylabel('進水 kt')
if J.get('clock'):
  a2=ax[3].twinx();a2.plot(t,[G[i*6+4]/60 for i in range(n)],color='#999',lw=.8,ls='--');a2.set_ylabel('進水時鐘 分',color='#999')
mk={'crackStart':'#e67e22','split':'#c0392b','breakDone':'#8e0000','mag':'#ff0000','capsize':'#2c3e50','vertical':'#16a085','lightsOut':'#f1c40f','deckEdge':'#3498db','submerged':'#7f8c8d','crackArrest':'#27ae60','keelBlast':'#8e44ad'}
seen=set()
for e in J['ev']:
  if e['type'] in mk:
    for a in ax:a.axvline(e['t'],color=mk[e['type']],lw=.8,alpha=.6)
    if (e['type'],round(e['t'])) not in seen:
      seen.add((e['type'],round(e['t'])));ax[0].text(e['t'],ax[0].get_ylim()[1]*.98,e['type'],rotation=90,fontsize=7,va='top',color=mk[e['type']])
for a in ax[:3]:a.grid(alpha=.3);a.legend(fontsize=7,loc='upper left',ncol=4)
ax[3].grid(alpha=.3);ax[3].set_xlabel('物理時間 s')
plt.tight_layout();plt.savefig(sys.argv[2],dpi=90)
