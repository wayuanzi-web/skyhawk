# 拼圖：python3 sheet.py out.jpg 標題 img1 label1 img2 label2 ...（4×2）
import sys
from PIL import Image,ImageDraw,ImageFont
out,title=sys.argv[1],sys.argv[2];a=sys.argv[3:];items=list(zip(a[0::2],a[1::2]))
ims=[Image.open(f).convert('RGB') for f,_ in items];w,h=ims[0].size;s=0.5;tw,th=int(w*s),int(h*s);cols=4;rows=(len(ims)+cols-1)//cols
F=None
for fp in ['/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc']:
  try:F=ImageFont.truetype(fp,16);FT=ImageFont.truetype(fp,20);break
  except Exception:pass
sheet=Image.new('RGB',(cols*tw,rows*(th+24)+34),(18,18,20));d=ImageDraw.Draw(sheet);d.text((8,6),title,fill=(240,235,220),font=FT)
for i,(im,(f,lab)) in enumerate(zip(ims,items)):
  x=(i%cols)*tw;y=34+(i//cols)*(th+24);sheet.paste(im.resize((tw,th)),(x,y));d.text((x+6,y+th+2),lab,fill=(220,215,200),font=F)
sheet.save(out,quality=86)
