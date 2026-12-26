"""tools/crew/{crewsim.js,height.json,p2_body.js,p3_play.js} → index.html 的 /*==CREW_BEGIN==*/…/*==CREW_END==*/ 區塊（OCEAN_SIM 之後）。改了這些檔就跑一次；不要直接改 index.html 的區塊。"""
import os,json
D=os.path.dirname(os.path.abspath(__file__));R=lambda f:open(os.path.join(D,f),encoding='utf-8').read().rstrip()+'\n'
src='/*==CREW_BEGIN==*/\n'+R('crewsim.js')+'const CREWH='+json.dumps(json.loads(R('height.json')),separators=(',',':'))+';\nconst CREWHC='+json.dumps(json.loads(R('height_cv.json')),separators=(',',':'))+';\nconst CREWHD='+json.dumps(json.loads(R('height_dd.json')),separators=(',',':'))+';\n'+'const CREWHS='+json.dumps({k:json.loads(R('height_'+k+'.json')) for k in ('cvn','ddg','cg','pb')},separators=(',',':'))+';\n'+R('p2_body.js')+R('p3_play.js')+'/*==CREW_END==*/\n'
f=os.path.join(D,'..','..','index.html');s=open(f,encoding='utf-8').read();B,E='/*==CREW_BEGIN==*/','/*==CREW_END==*/\n'
if B in s:a=s.index(B);b=s.index(E)+len(E);s=s[:a]+src+s[b:]
else:
  t='/*==OCEAN_SIM_END==*/\n';assert s.count(t)==1;s=s.replace(t,t+src)
open(f,'w',encoding='utf-8').write(s);print('crew',len(src),'bytes')
