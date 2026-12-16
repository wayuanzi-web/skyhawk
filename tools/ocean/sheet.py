"""把 test/cine/ocean.js 拍的各格拼成一張圖：python3 tools/ocean/sheet.py out/ocean [每列幾格=4] → out/ocean/<情境>_sheet.jpg"""
import sys,os,glob,re
from PIL import Image,ImageDraw
d=sys.argv[1] if len(sys.argv)>1 else 'out/ocean';cols=int(sys.argv[2]) if len(sys.argv)>2 else 4
names=sorted(set(re.match(r'(.+?)_\d\d_',os.path.basename(f)).group(1) for f in glob.glob(os.path.join(d,'*_[0-9][0-9]_*.png'))))
for n in names:
    fs=sorted(glob.glob(os.path.join(d,n+'_[0-9][0-9]_*.png')));ims=[Image.open(f).convert('RGB') for f in fs];w,h=ims[0].size;sc=min(1,640/w);tw,th=int(w*sc),int(h*sc)
    rows=(len(ims)+cols-1)//cols;S=Image.new('RGB',(cols*tw,rows*th),(0,0,0));dr=ImageDraw.Draw(S)
    for i,(f,im) in enumerate(zip(fs,ims)):
        x,y=(i%cols)*tw,(i//cols)*th;S.paste(im.resize((tw,th),Image.LANCZOS),(x,y));m=re.match(r'.+?_(\d\d)_([\d.]+)_(\w+)\.png',os.path.basename(f))
        dr.rectangle([x,y,x+150,y+15],fill=(0,0,0));dr.text((x+4,y+2),f'{m.group(1)} t={m.group(2)}s {m.group(3)}',fill=(255,255,255))
    o=os.path.join(d,n+'_sheet.jpg');S.save(o,quality=86);print(o,S.size)
