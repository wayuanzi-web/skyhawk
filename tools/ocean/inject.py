"""把 tools/ocean/p*.js 依序串起來，注入 index.html 的 /*==OCEAN_SIM_BEGIN==*/…/*==OCEAN_SIM_END==*/ 區塊（沒有就插在「主迴圈」註解之前），並確保主迴圈有一行 OCEAN.frame(rdt)。
用法：python3 tools/ocean/inject.py          改了 tools/ocean/p*.js 之後跑（index.html 的區塊由它產生；不要直接改 index.html 裡的區塊）
      python3 tools/ocean/inject.py --check  檢查兩邊是否一致"""
import re,glob,os,sys
root=os.path.join(os.path.dirname(__file__),'..','..')
src=''.join(re.sub(r'/\*P\d_END\*/\n?','',open(f,encoding='utf-8').read()) for f in sorted(glob.glob(os.path.join(os.path.dirname(__file__),'p*.js'))))
assert src.startswith('/*==OCEAN_SIM_BEGIN==*/')
src=src.rstrip()+'\n/*==OCEAN_SIM_END==*/\n'
f=os.path.join(root,'index.html');s=open(f,encoding='utf-8').read()
B,E='/*==OCEAN_SIM_BEGIN==*/','/*==OCEAN_SIM_END==*/\n'
if '--check' in sys.argv:
    a=s.index(B);b=s.index(E)+len(E);print('一致' if s[a:b]==src else '不一致：index.html 的區塊和 tools/ocean/p*.js 不同（先確認哪邊是新的）');sys.exit(0 if s[a:b]==src else 1)
if B in s:
    a=s.index(B);b=s.index(E)+len(E);s=s[:a]+src+s[b:]
else:
    tag='/* ---------- 主迴圈 ---------- */';assert s.count(tag)==1;s=s.replace(tag,src+tag)
line='  OCEAN.frame(rdt);\n';anchor='  // 0.37：沉沒過場浪高降到三成'
if 'OCEAN.frame(rdt);' not in s:
    assert s.count(anchor)==1;s=s.replace(anchor,line+anchor)
open(f,'w',encoding='utf-8').write(s);print('injected',len(src),'bytes; index.html',len(s))
