"""Artifact 用分檔版：dist2/index.html＋dist2/m/*.js（每個 glb 一支 base64 腳本），避開單檔 16 MB 上限"""
import base64,os
M=[('__GLB','fa18e'),('__GLB2','mig29'),('__GLB3','su27'),('__GLB4','yamato'),('__GLB5','shokaku'),('__GLB6','zuikaku'),('__GLB7','a6m5'),('__GLB8','kagero'),('__GLB9','cvn'),('__GLB10','ddg')]
from tools.ui.portable import portable
s=portable(open('index.html').read());tag='<script type="importmap">';assert s.count(tag)==1
os.makedirs('dist2/m',exist_ok=True)
for v,n in M: open(f'dist2/m/{n}.js','w').write(f'window.{v}="'+base64.b64encode(open(f'assets/{n}.glb','rb').read()).decode()+'";')
# 大和近景模型（yamato_cine.glb，≤10 MB）：另存 m/yamato_cine.js，但不放進 head；大和任務開始後遊戲才動態載入（每支 JS 都 < 16 MB）
open('dist2/m/yamato_cine.js','w').write('window.__GLB11="'+base64.b64encode(open('assets/yamato_cine.glb','rb').read()).decode()+'";')
# 殘骸（yamato_wreck.glb）：m/yamato_wreck.js（window.__GLB12），第一次沉沒才動態載入
open('dist2/m/yamato_wreck.js','w').write('window.__GLB12="'+base64.b64encode(open('assets/yamato_wreck.glb','rb').read()).decode()+'";')
for f in os.listdir('dist2/m'):assert os.path.getsize('dist2/m/'+f)<30e6,f
HEAD=('fa18e','cvn','ddg','mig29')   # 其他（大和組、Su-27）遊戲用到才由 MDL 動態載入
s=s.replace(tag,'<script>window.__SPLIT=1</script>'+''.join(f'<script src="m/{n}.js"></script>' for v,n in M if n in HEAD)+'\n'+tag)
open('dist2/index.html','w').write(s);print('ok')
