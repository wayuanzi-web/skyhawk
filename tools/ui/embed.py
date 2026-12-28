# tools/ui/first.js、base.js → index.html；並把模型內容雜湊寫進 AV（網址 ?v=，換模型後離線快取會自動更新）
import os,hashlib,json,re
D=os.path.dirname(os.path.abspath(__file__));R=os.path.join(D,'..','..');h=os.path.join(R,'index.html');s=open(h,encoding='utf-8').read()
def put(s,f,n,after=None):
    g=open(os.path.join(D,f),encoding='utf-8').read().rstrip()+'\n';A,B=f'/*=={n}_BEGIN==*/',f'/*=={n}_END==*/'
    if A in s:i=s.index(A);j=s.index(B)+len(B)+1;return s[:i]+g+s[j:]
    i=s.rindex('</script>');return s[:i]+g+s[i:]
s=put(s,'first.js','FIRST');s=put(s,'dd.js','DDK');s=put(s,'fleet.js','FLT');s=put(s,'kit.js','KIT');s=put(s,'cvin.js','CVI');s=put(s,'ddin.js','DDI');s=put(s,'shin.js','SHI');s=put(s,'boom.js','BOM');s=put(s,'camp.js','CAMP');s=put(s,'order.js','ORD');s=put(s,'arena.js','ARN');s=put(s,'base.js','BASE');s=put(s,'home.js','HOM');s=put(s,'sub.js','SUB');s=put(s,'eve.js','EVE');s=put(s,'duelrec.js','DUR')
s=s.replace('__SUBV__',hashlib.sha1(b''.join(open(os.path.join(R,'sub',f),'rb').read() for f in ('core.js','sub.js','scene.js','eve.js','eveview.js','duel.js','duelview.js','echo.js','core2.js','sub2.js','duel2.js','duelview2.js'))).hexdigest()[:8])   # 潛艇灰模兩檔合算的版本
av={f[:-4]:[hashlib.sha1(open(os.path.join(R,'assets',f),'rb').read()).hexdigest()[:8],os.path.getsize(os.path.join(R,'assets',f))//1024] for f in sorted(os.listdir(os.path.join(R,'assets'))) if f.endswith('.glb')}
s,n=re.subn(r'const AV=\{.*?\};',lambda m:'const AV='+json.dumps(av,separators=(',',':'))+';',s,count=1);assert n==1
open(h,'w',encoding='utf-8').write(s);print('ui ok',len(av),'models')
