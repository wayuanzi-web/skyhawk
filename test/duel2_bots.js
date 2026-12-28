// 深海獵殺（新操控）的電腦打法：把原本「挪命中點」的打法換算成黃線方向；home＝先用尋聲、hfar＝只射尋聲
const D2=Math.PI/180,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),cl=(x,a,b)=>x<a?a:x>b?b:x;
const guess=G=>G.guess().lead;
// 真人：警告晚 2 秒反應、四次漏看一次、瞄偏、五次有一次沒跟藍色標記；perfect＝零失誤
const mk=(o={})=>{o={go:1000,fr:800,u:75,home:0,only:0,pred:1,perfect:0,thr:0,dodge:1,spam:0,...o};return(G,B)=>{const S=G.S,A={},t=G.t;B.q=B.q||((S.x*7+G.E.x*13+1e4)|0)||1;const r=()=>(B.q=B.q*16807%2147483647,Math.abs(B.q)/2147483647);
 const w=G.et.find(p=>!p.done&&p.hrd)||(G.threat()||{}).p;if(w&&B.w!==w.t0){B.w=w.t0;B.wt=t+(o.perfect?0:2);B.sk=!o.perfect&&r()<.25;B.wz=S.zt>50?30:60}if(w&&o.dodge&&!B.sk&&t>=B.wt)A.z=B.wz;const th=G.threat();if(th&&th.r<300&&!B.sk)A.decoy=1;
 const a=G.aim(),e=a.est,re=Math.hypot(e.x-S.x,e.y-S.y),dir=o.pred&&(o.perfect||B.gp)?guess(G):a.lead;A.thr=o.thr||(re>o.go?'m':'s');A.h=a.lead;
 const both=['bow','aft'];if((o.home||o.only)&&S.home>0)for(const k of both)if(S.kind[k]!=='home'&&S.sw[k]<=t&&!A.kind&&S.home>(S.kind[k==='bow'?'aft':'bow']==='home'?1:0)&&(k==='bow'||o.only))A.kind=k;
 if(o.only&&!(S.kind.bow==='home'||S.kind.aft==='home'))return A;const need=o.only?o.fr:o.fr;
 if(re<need&&G.U<o.u&&(e.z!==null||o.spam)&&t-G.lastF>(o.spam?1.3:6)&&!(w&&!o.spam&&t<B.wt+1)){if(B.f===undefined)B.f=t+(o.perfect?0:1+r()*1.5);else if(t>=B.f){B.f=undefined;B.gp=r()<.8;A.fire=true;A.dir=wrap(dir+(o.perfect?0:(r()*2-1)*.045));if(o.uns)A.unsafe=true}}else B.f=undefined;return A}};
module.exports={mk,guess,LIST:{h:['真人中距',{}],hs:['真人靜音',{thr:'s'}],hn:['真人貼近',{fr:520,u:60}],hh:['真人＋尋聲',{home:1}],p:['零失誤',{perfect:1}],ph:['零失誤＋尋聲',{perfect:1,home:1}],only:['只射尋聲、遠射',{perfect:1,only:1,fr:1300,u:120}],nod:['不躲',{perfect:1,dodge:0}],dir:['零失誤直射',{perfect:1,pred:0}],spam:['亂射',{perfect:1,spam:1,fr:3000,u:900,thr:'m'}],stay:['停著等',{perfect:1,thr:'x',fr:1200,u:90}],rush:['全速衝',{perfect:1,thr:'f',fr:900,u:400,spam:1}]}};
