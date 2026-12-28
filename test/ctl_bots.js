// 新操控的電腦打法。human＝像真人：反應慢、瞄偏、不會零失誤。mode：peri 升鏡直航、deep 留在 60 公尺聽音射、home 只射尋聲、mix 升鏡直航＋尋聲打驅逐艦
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),{mk}=require('./sub_bots.js');
exports.human=(mode='peri',o={})=>{const esc=mk({react:2.2});o={jit:.035,go:1250,n:4,...o};return(s,E,R)=>{const{t,S,T,D,G,alarm,run}=s,c=G.c,A={};
 if(alarm>=0||G.dead>=0||T.x-S.x>1400&&S.ammo+S.aft<2){if(mode==='mix'&&S.home>0&&alarm>=0&&S.z>=20){const d=D.filter(d=>d.alive).sort((a,b)=>Math.hypot(a.x-S.x,a.y-S.y)-Math.hypot(b.x-S.x,b.y-S.y))[0],r=d&&Math.hypot(d.x-S.x,d.y-S.y);const B=esc(s,E,R);if(d&&r<900&&r>350){const dir=Math.atan2(d.y-S.y,d.x-S.x),k=G.pick(dir);if(k){if(S.kind[k]!=='home'){if(G.tube(dir,k).sw<=0&&S.home>0&&!(E.sk>t)){B.kind=k;E.sk=t+9}}else if(G.tube(dir,k).sw<=0){B.fire=k;B.dir=dir}}}return B}return esc(s,E,R)}
 const ad=G.advise(),deep=mode==='deep'||mode==='home',ok=S.aim>=(deep?c.earOK:80);A.z=deep?60:18;A.thr=ad.k==='aim'||deep&&run<1500?'s':'m';A.h=ad.h;
 if(mode==='home'){for(const k of ['bow','aft'])if(S.kind[k]!=='home'&&S.sw[k]<=t&&S.home>(S.kind[k==='bow'?'aft':'bow']==='home'?1:0)&&!A.kind)A.kind=k}
 if(!deep){if(E.up){A.up=1;E.ut+=.1;if(E.ut>(S.susp>65?3:13)){E.up=0;E.dn=0}}else{E.dn=(E.dn||0)+.1;if(t>6&&run<o.go+250&&E.dn>4&&S.susp<55){E.up=1;E.ut=0}}}
 const n=s.shots;if(ok&&run<o.go&&!T.turning&&(deep||S.up)&&n<(mode==='home'?2:o.n+(T.hp>0&&n>=o.n&&!s.torps.some(p=>!p.done)?9:0))){if(E.w===undefined)E.w=t+1.2+R()*1.5;else if(t>=E.w){E.w=undefined;const X=G.info();A.fire=true;A.dir=wrap(X.lead+(R()*2-1)*o.jit);A.deep=false}}else E.w=undefined;return A}};
