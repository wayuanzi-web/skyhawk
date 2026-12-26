# 其餘艦船的物理資料：我方航母 cvn、護航艦 ddg、運補船 cg、巡邏艇 pb → tools/phys/ships.json
# 剖面由遊戲模型自動切片（node tools/phys/slice.js 產生 tools/phys/slices.json）；分艙、重量、強度為遊戲用推定值，不是任何實艦的資料
import json,os
H=os.path.dirname(os.path.abspath(__file__));SL=json.load(open(os.path.join(H,'slices.json')));RHO=1.025
def interp(xs,ys,x):
    if x<=xs[0]:return ys[0]
    for i in range(len(xs)-1):
        if x<=xs[i+1]:t=(x-xs[i])/(xs[i+1]-xs[i]);return ys[i]+(ys[i+1]-ys[i])*t
    return ys[-1]
def ship(id,c):
    s=SL[c['sl']];Y=s['Y'];LV=c['lv'];ST=[];ov=c.get('ov',{})
    for i,o in enumerate(s['o']):
        z=o['z'];W=[(b-a)/2 for a,b in o['W']];K=c['keel'](z,o['lo']) if 'keel' in c else o['lo'];Yd=c['deck'](z)
        for j in range(1,len(W)):   # 切片邊界的零值補上
            if W[j]==0 and j and Y[j]<Yd-.2 and Y[j]>K+.3:W[j]=max(W[j-1],W[j+1] if j+1<len(W) else 0)
        w=[max(0,interp(Y,W,y)) if K<=y<=Yd else 0 for y in LV]
        if 'fix' in c:w=c['fix'](z,LV,w)
        D=c['half'](z,w);ST.append([z,round(D,2),round(interp(LV,w,0),2),round(Yd,2),round(K,2),0,2]+[round(x,2) for x in w])
    if 'end' in c:ST[0][0]=c['end'][0];ST[-1][0]=c['end'][1]
    def hb(z,y):
        k=0
        while k<len(ST)-2 and ST[k+1][0]<z:k+=1
        a,b=ST[k],ST[k+1];t=max(0,min(1,(z-a[0])/(b[0]-a[0])));L=lambda i:a[i]+(b[i]-a[i])*t;Yd,K=L(3),L(4)
        if y>Yd or y<K:return 0
        return interp(LV,[L(7+i) for i in range(len(LV))],y)
    def vol(z0,z1,y0,y1,side,off=None,out=0):
        V=X=0;n,m=24,20
        for i in range(n):
            z=z0+(z1-z0)*(i+.5)/n
            for j in range(m):
                y=y0+(y1-y0)*(j+.5)/m;w=hb(z,y);a,b=(0,w) if off is None else ((max(0,w-off),w) if out else (0,max(0,w-off)));dv=(b-a)*(z1-z0)/n*(y1-y0)/m
                if side==0:V+=2*dv
                else:V+=dv;X+=dv*(a+b)/2
        return V,(side*X/V if V else 0)
    V0=vol(ST[0][0],ST[-1][0],min(q[4] for q in ST),0,0)[0]*RHO;mass=c.get('mass') or round(V0*.97);FC=min(1,mass/V0);Z=[]
    for q in c['zn']:
        a=dict(id=q[0],z0=q[1],z1=q[2],side=q[3],y0=q[4],y1=q[5],perm=q[6],adj=q[7],off=q[8] if len(q)>8 else None,out=q[9] if len(q)>9 else 0)
        V,x=vol(a['z0'],a['z1'],a['y0'],a['y1'],a['side'],a['off'],a['out'])
        if V<=.05:raise SystemExit(f"{id} {q[0]} 容積 0")
        Z.append([a['id'],a['z0'],a['z1'],a['side'],a['y0'],a['y1'],round(V,2),a['perm'],round(x,2),round(V*a['perm']*RHO*FC,2),a['adj']])
    D=dict(id=id,mass=mass,lv=LV,st=ST,zn=Z,**c['d']);n=sum(g[2] for g in D['grid']);assert n==60,(id,n)
    print(id,'模型排水量',round(V0),'mass',mass,'艙容',round(sum(z[9] for z in Z)));return D
PS=((-1,'P'),(1,'S'));T=lambda t,x,z,w='torp':['t',t,w,x,0,z]
O={}
# ---- 我方航母（虛構艦）----
zn=[['B1',-158,-125,0,-11,4,.85,'M1 UF'],['M1',-125,-75,0,-11,4,.62,'B1 R1 VFP VFS UP US',4],['R1',-75,-45,0,-11,4,.7,'M1 BO1P BO1S VFP VFS UP US',4]]
R=[('BO1',-45,-15),('EO1',-15,12),('BO2',12,40),('EO2',40,68)]
for i,(n,a,b) in enumerate(R):
    for s,c in PS:zn.append([n+c,a,b,s,-11,4,.8,' '.join([n+('S' if c=='P' else 'P'),(R[i-1][0]+c) if i else 'R1',(R[i+1][0]+c) if i<3 else 'M2','VF'+c,'VA'+c,'U'+c]),4])
for s,c in PS:zn+=[['VF'+c,-125,0,s,-11,4,.6,f'M1 R1 BO1{c} EO1{c} VA{c} U{c}',4,1],['VA'+c,0,105,s,-10.5,4,.6,f'EO1{c} BO2{c} EO2{c} M2 VF{c} U{c}',4,1],['U'+c,-125,140,s,4,9.5,.88,('US' if c=='P' else 'UP')+' UH UF UA']]
zn+=[['M2',68,105,0,-10.5,4,.62,'EO2P EO2S A1 VAP VAS UP US',4],['A1',105,158,0,-6,4,.85,'M2 UA UP US'],['UF',-166,-125,0,4,17,.92,'UP US UH'],['UA',140,166,0,4,17,.92,'UP US UH'],['UH',-125,140,0,9.5,18.5,1.0,'UP US UF UA']]
def cvfix(z,LV,w):
    v=interp(LV,w,9);return [x if y<9.5 else min(x,v+(y-9)*1.2) for y,x in zip(LV,w)]   # 機庫壁以上的外飄（懸挑平台）不算浮力
O['cvn']=ship('cvn',dict(sl='cvn',lv=[-11.2,-9.5,-7.5,-5,-2.5,0,3,7,9,13,16],deck=lambda z:20.0,half=lambda z,w:max(4,min(36,18+(z+167)*.35)) if z<-110 else 36 if z<140 else 34,keel=lambda z,l:min(l,18),fix=cvfix,zn=zn,mass=95000,end=(-167.3,167),
 d=dict(gm=2.6,half=167,zhit=158,roll=22,cuts=[-125,-75,-45,-15,12,40,68,105],segs=[['艏',-167.3,-75],['舯',-75,68],['艉',68,167]],tur=[],mags=[['M1',-125,-75,'',420],['R1',-75,-45,'',220,'gas'],['M2',68,105,'',320],['A1',105,140,'',200,'gas']],
 grid=[[-167.3,-125,8],[-125,-75,9],[-75,-45,5],[-45,-15,6],[-15,12,5],[12,40,5],[40,68,5],[68,105,7],[105,167,10]],wt=[[-125,105,9000],[-45,68,14000],[-140,140,15000],[17,60,1500]],bb=[],nsub=dict(UP=5,US=5,UH=5,VFP=3,VFS=3,VAP=3,VAS=3),
 open={'*':[[7,.1],[8.8,.3]],'UH':[[12,2.2],[12,2.2],[17.5,2]],'UF':[[12,.4],[16,1]],'UA':[[9,.5],[15,1.5]]},bridge=[30,40,33],funnel=[30,44,45],bombY=12,hinge=8,kseg=1,cfp=1,upl=.3,sinkY=12,
 knob=dict(magTilt=999,torpA=11,torpY=-5,cfRate=16,kappa=3.6,cutk=.03,upA=.6),
 cases=dict(
  nkeel=dict(name='斷背',label='假設情境　龍骨下爆炸 2 發（V 字斷背，看得到機庫）',o=dict(tc=36,v0=6,tMax=220,upk=1,leak=.02,upA=1.6),hits=[['t',2,'keel',0,0,-14,dict(Q=760)],['t',9,'keel',0,0,-16,dict(Q=760)]]),
  ngas=dict(name='誘爆',label='假設情境　反艦飛彈命中、機庫與燃油誘爆',o=dict(tc=80,v0=7,tMax=230,upk=1,leak=.01,cf=0,upA=1.6),hits=[T(1,36,-50,'agm'),T(3,36,10,'agm'),['t',8,'mag',0,8,-60],T(10,1,-55),T(11,1,-20),['t',17,'mag',0,8,118],T(19,1,80)]),
  nbow=dict(name='艏沉',label='假設情境　艦艏兩舷中雷（艦艏先沉、艦艉翹起）',o=dict(tc=80,v0=6,ua=1,te=.5,tMax=220,kappa=16,tdmg=0,leak=.01,upA=1.2,pitchQ=8,upk=1),hits=[T(1,-1,-140),T(2,1,-132),T(5,-1,-118),T(6,1,-108),T(9,-1,-96),T(10,1,-86),T(13,-1,-68),T(14,1,-60)]),
  nside=dict(name='單舷',label='假設情境　單舷 8 雷（大傾斜）',o=dict(tc=110,v0=8,tMax=220,cf=0,inner=.6,upk=1,leak=.03,upA=3,kappa=20),hits=[T(1+i*2.5,1,z) for i,z in enumerate([-90,-50,-20,10,35,60,85,-70])]),
  nlight=dict(name='輕傷',label='假設情境　輕傷（1 雷 2 枚飛彈，注水扶正、不沉）',o=dict(tc=40,v0=9,tMax=75,torpA=5),hits=[T(1,1,-20),T(4,36,60,'agm'),T(6,36,-80,'agm')])))))
# ---- 我方護航艦（虛構艦）----
zn=[['B1',-73,-49,0,-6.2,2.2,.85,'M1 UF'],['M1',-49,-32,0,-6.2,2.2,.65,'B1 B2 VFP VFS UF UP US',1.6],['B2',-32,-16,0,-6.2,2.2,.8,'M1 BO1 VFP VFS UP US',1.6],['BO1',-16,-2,0,-6.2,2.2,.8,'B2 EO1 VFP VFS UP US',1.6],['EO1',-2,12,0,-6.2,2.2,.8,'BO1 BO2 VAP VAS UP US',1.6],['BO2',12,25,0,-6.2,2.2,.8,'EO1 EO2 VAP VAS UP US',1.6],['EO2',25,38,0,-6.1,2.2,.8,'BO2 M2 VAP VAS UP US',1.6]]
for s,c in PS:zn+=[['VF'+c,-49,-2,s,-6,2.2,.8,f'M1 B2 BO1 VA{c} U{c}',1.6,1],['VA'+c,-2,38,s,-6,2.2,.8,f'EO1 BO2 EO2 VF{c} U{c}',1.6,1],['U'+c,-32,62,s,2.2,7.1,.92,('US' if c=='P' else 'UP')+' UF']]
zn+=[['M2',38,50,0,-5.3,2.2,.65,'EO2 A1 UP US'],['A1',50,76,0,-3.6,2.2,.88,'M2 UP US'],['UF',-77,-32,0,2.2,9,.92,'UP US'],['UA',62,77.5,0,2.2,7,.92,'UP US']]
def dgfix(z,LV,w):
    v=[x for x in w];hull=interp(LV,w,3.5);return [max(x,min(hull,x+1.4)) if (y>-2 and x==0) else min(x,10) for y,x in zip(LV,v)]
O['ddg']=ship('ddg',dict(sl='ddg',lv=[-6.2,-5,-3.8,-2.5,-1.2,0,1.5,3.5,6],deck=lambda z:7.1+max(0,(-32-z)/45)*2.3,half=lambda z,w:max(.4,w[-1]+.1),keel=lambda z,l:max(l,-6.3) if z<-55 else l if z<60 else max(-5,l) if z<64 else l,fix=dgfix,zn=zn,mass=9200,end=(-77.7,78),
 d=dict(gm=1.3,half=78,zhit=74,roll=10.5,cuts=[-49,-32,-16,-2,12,25,38,50],segs=[['艏',-77.7,-32],['舯',-32,25],['艉',25,78]],tur=[],tp0=40,snap=6.01,small=.6,sr=1.25,mags=[['M1',-49,-32,'',150],['M2',38,50,'',140]],
 grid=[[-77.7,-49,9],[-49,-32,6],[-32,-16,6],[-16,-2,5],[-2,12,5],[12,25,5],[25,38,5],[38,50,5],[50,78,14]],wt=[[-16,38,1500],[-30,38,1100],[-49,-32,250],[38,50,250]],bb=[],nsub=dict(UP=4,US=4,VFP=2,VFS=2,VAP=2,VAS=2,UF=2),
 open={'*':[[4.2,.08],[6.6,.35]],'UF':[[5,.08],[8,.35]]},bridge=[0,16,-20],funnel=[0,18,8],bombY=5,hinge=5.4,cfp=1,upl=.25,sinkY=6,
 knob=dict(magTilt=999,torpA=5,torpY=-2.8,cfRate=3,kappa=6,cutk=.1,upA=.5,inner=1.4,upk=.05,leak=.0004,tcV=.5,Tf=8,bhFail=11,tear=30,hinge=.05,rollZ=.05),
 cases=dict(
  gkeel=dict(name='斷背',label='假設情境　舯部中雷（V 字斷背，看得到輪機艙）',o=dict(tc=16,v0=8,tMax=180,upk=.6,leak=.006,tear=42,Tf=9),hits=[T(2,-1,-3)]),
  gmag=dict(name='誘爆',label='假設情境　前部垂直發射區誘爆（艦艏炸斷）',o=dict(tc=26,v0=9,tMax=180,upk=1,leak=.012),hits=[T(1,8,-38,'agm'),['t',5,'mag',0,3,-40]]),
  gside=dict(name='單舷',label='假設情境　單舷進水（大傾斜）',o=dict(tc=60,v0=7,tMax=170,cf=0,torpA=2.5,inner=.5,tdmg=0,kappa=20,upA=3,ua=.22,uaGM=1.1,uaRoll=95,upk=.5,leak=.002),hits=[T(1,1,-8,'near'),T(2,1,-10),T(3,1,30,'near')]+[['t',4+i*2,'agm',9,2.82,z] for i,z in enumerate([-22,6,28,46])]),
  glight=dict(name='輕傷',label='假設情境　輕傷（1 枚飛彈、近失彈，不沉）',o=dict(tc=24,v0=10,tMax=60),hits=[T(2,-1,20,'near'),T(4,8,6,'agm'),T(7,-1,-20,'near')])))))
# ---- 運補船（虛構船）----
dh=lambda z:5.2+(2.6 if z<-51.2 else 2.2 if z>53.8 else 0)+(z/64)**2*.9
def cgw(z):
    t=z/64;return 8.7*(max(0,1-(-t)**4.5)**.7 if t<0 else max(.3,max(0,1-t**6)**.5))
zn=[['B1',-62,-52,0,-6.4,1.2,.9,'C1 UF'],['C1',-52,-36,0,-6.4,1.2,.65,'B1 C2 UP US'],['C2',-36,-17,0,-6.4,1.2,.65,'C1 BO1 UP US'],['BO1',-17,-3,0,-6.4,1.2,.8,'C2 EO1 UP US'],['EO1',-3,13,0,-6.4,1.2,.8,'BO1 C3 UP US'],['C3',13,34,0,-6.4,1.2,.65,'EO1 C4 UP US'],['C4',34,51,0,-6.4,1.2,.65,'C3 A1 UP US'],['A1',51,62.5,0,-6.4,1.2,.9,'C4 UA']]
for s,c in PS:zn.append(['U'+c,-52,51,s,1.2,5.2,.75,('US' if c=='P' else 'UP')+' UF UA'])
zn+=[['UF',-63.5,-52,0,1.2,8,.92,'UP US'],['UA',51,63.5,0,1.2,7.8,.92,'UP US']]
O['cg']=ship('cg',dict(sl='cargo',lv=[-6.4,-5,-3.8,-2.5,-1.2,0,1.5,3.2,4.9],deck=dh,half=lambda z,w:max(.2,w[-1]*1.01),keel=lambda z,l:-6.5,fix=lambda z,LV,w:[max(0,cgw(z)*(.75+.22*min(1,(y+6.5)/2.6) if y<-3.9 else .97+.03*min(1,(y+3.9)/3.8))) for y in LV],zn=zn,mass=8600,end=(-64,64),
 d=dict(gm=.9,half=64,zhit=61,roll=11,cuts=[-52,-36,-17,-3,13,34,51],segs=[['艏',-64,-17],['舯',-17,13],['艉',13,64]],tur=[],tp0=30,snap=5.2,small=.5,sr=1.1,mags=[['C2',-36,-17,'',160],['C3',13,34,'',140,'gas']],
 grid=[[-64,-52,6],[-52,-36,8],[-36,-17,9],[-17,-3,7],[-3,13,8],[13,34,9],[34,51,7],[51,64,6]],wt=[[-52,-17,2300],[13,51,2300],[-17,13,900],[-6,12,350]],bb=[],nsub=dict(UP=4,US=4),
 open={'*':[[3.4,.10],[5,.9]],'UF':[[4,.1],[7.4,.4]],'UA':[[4,.1],[7.2,.4]]},bridge=[0,14,-2],funnel=[0,18,6],bombY=3.4,hinge=4,cfp=1,upl=.5,sinkY=4.4,
 knob=dict(magTilt=999,torpA=5,torpY=-2.6,cfRate=0,cf=0,kappa=5,cutk=.12,upA=.6,inner=.4,upk=.05,leak=.0004,tcV=.5,Tf=8,bhFail=6,tear=30,hinge=.05,rollZ=.05),
 cases=dict(
  ckeel=dict(name='斷背',label='舯部中雷（從輪機艙斷成兩截）',o=dict(tc=16,v0=5,tMax=180,upk=.6,leak=.006,tear=42,Tf=9),hits=[T(2,-1,-2)]),
  cmag=dict(name='貨艙誘爆',label='貨艙彈藥誘爆（前段炸斷）',o=dict(tc=22,v0=5,tMax=180,upk=1,leak=.01),hits=[['t',1,'bomb',2,5.3,-27],['t',6,'mag',0,3,-27]]),
  cstern=dict(name='艉沉',label='艉部中雷（船艉先沉、船艏翹起）',o=dict(tc=40,v0=5,tMax=190,upk=1,leak=.02,tdmg=.2,kappa=12),hits=[T(1,1,44),T(4,-1,26)]),
  cside=dict(name='單舷',label='單舷進水（貨物移位、大傾斜）',o=dict(tc=50,v0=5,tMax=170,tdmg=0,kappa=20,upA=2,ua=.22,uaGM=.8,uaRoll=100,upk=.5,leak=.002,torpA=2),hits=[T(1,1,8)]+[['t',2+i*2,'agm',8,1.7,z] for i,z in enumerate([-30,24,4,42])]),
  clight=dict(name='輕傷',label='輕傷（近失彈與 1 彈，不沉）',o=dict(tc=7,v0=6,tMax=60),hits=[T(2,-1,22,'near'),['t',5,'bomb',2,5.3,43]])))))
# ---- 巡邏艇（虛構艇）----
zn=[['B1',-13,-7.5,0,-.9,1,.9,'C1 UF'],['C1',-7.5,-1.5,0,-.9,1,.85,'B1 EO1 UF'],['EO1',-1.5,5.5,0,-.9,1,.75,'C1 A1 UA'],['A1',5.5,12,0,-.9,1,.9,'EO1 UA'],['UF',-13.6,-1.5,0,1,3,.9,'UA'],['UA',-1.5,12,0,1,2.25,.85,'UF']]
def pbk(z,l):return max(l,-.9)
O['pb']=ship('pb',dict(sl='boat',lv=[-.85,-.6,-.35,-.1,.15,.5,1,1.6,2.1],deck=lambda z:2.25+max(0,(-4-z)/10)**1.6*.95,half=lambda z,w:max(.15,w[-1]),keel=pbk,zn=zn,end=(-14,12.1),
 d=dict(gm=1.1,half=12.1,zhit=11.4,roll=3.4,cuts=[-7.5,-1.5,5.5],segs=[['艏',-14,-1.5],['艉',-1.5,12.1]],tur=[],tp0=6,snap=1.2,small=.09,vent=1,sr=.22,wv=.12,mags=[['EO1',-1.5,5.5,'',.16]],
 grid=[[-14,-7.5,15],[-7.5,-1.5,14],[-1.5,5.5,16],[5.5,12.1,15]],wt=[[-1.5,5.5,14],[0,6,5]],bb=[],nsub={},open={'UA':[[1.05,3]],'UF':[[1.25,1.5]]},bridge=[0,4,3],funnel=[0,5,4],bombY=1.4,hinge=1.6,cfp=1,upl=.12,sinkY=1.8,
 knob=dict(magTilt=999,torpA=.5,torpY=-.35,cf=0,cfRate=0,kappa=9,cutk=.2,upA=.05,inner=.05,upk=.15,leak=.002,tcV=1.5,tcW=3,Tf=3,bhFail=3,tear=24,hinge=.05,rollZ=.06,endHold=2),
 cases=dict(
  pblast=dict(name='爆炸',label='油箱爆炸（斷成兩截）',o=dict(tc=5,v0=5,tMax=40,upk=1,leak=.05,upA=.4),hits=[['t',.6,'mag',0,1,2]]),
  pstern=dict(name='艉沉',label='艉部進水（艇艏翹起）',o=dict(tc=14,v0=4,tMax=40,torpA=.3,tdmg=0,upk=1,leak=.02,upA=2,te=.6),hits=[T(.6,1,9),T(1.4,-1,3),T(5,1,-4)])))))
json.dump(O,open(os.path.join(H,'ships.json'),'w'),ensure_ascii=False,separators=(',',':'))
