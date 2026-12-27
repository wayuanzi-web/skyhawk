// 深海獵殺的電腦打法：只用玩家看得到的資訊（G.est／G.aim／G.threat）
const D2=Math.PI/180,wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a},cl=(x,a,b)=>x<a?a:x>b?b:x;
const mk=(o={})=>{o={go:1100,fr:520,u:60,n:1,gap:9,...o};return(G,B)=>{const S=G.S,A={},th=o.dodge===0?null:G.threat();
 if(th){const p=th.p;A.thr='f';A.h=p.d+(wrap(S.h-p.d)>0?1:-1)*.1;if(B.th!==p){B.th=p;B.z=S.z>50?30:90}A.z=B.z;if(th.r<330)A.decoy=1;return A}
 const e=G.est(),a=G.aim(),re=Math.hypot(e.x-S.x,e.y-S.y);A.thr=o.thr||(re>o.go?'m':'s');if(o.stay)A.thr='x';A.h=S.ammo||!S.aft?a.dir:wrap(a.dir+Math.PI);if(e.z)A.z=o.level===0?S.zt:S.zt;
 if(o.uns)A.unsafe=true;const fly=G.torps.some(p=>!p.done);if(o.ping&&re<o.fr*1.4&&!fly&&G.U>40)A.ping=1;
 const turn=e.nextIn!==null&&e.nextIn<a.tt-1;if(o.time&&turn&&!B.n)return A;if(o.after&&!G.et.length)return A;
 if(o.pred&&turn){   // 看出規律：它會在 nextIn 秒後往另一邊轉
   let x=e.x-S.x,y=e.y-S.y,h=e.h,h2=wrap(e.h-e.sd*2*G.c.zig),T=a.tt;for(let i=0;i<4;i++){x=e.x-S.x;y=e.y-S.y;h=e.h;for(let q=0;q<T;q+=.25){if(q>e.nextIn)h=wrap(h+cl(wrap(h2-h),-G.c.eturn*D2*.25,G.c.eturn*D2*.25));x+=e.v*Math.cos(h)*.25;y+=e.v*Math.sin(h)*.25}T=Math.hypot(x,y)/44}
   const dx=x-a.ix,dy=y-a.iy;A.off=dx*Math.cos(e.h)+dy*Math.sin(e.h);A.side=-dx*Math.sin(e.h)+dy*Math.cos(e.h);A.h=S.ammo?Math.atan2(y,x):wrap(Math.atan2(y,x)+Math.PI)}
 if(B.n>0){A.fire=1;if(o.sp)A.off=(A.off||0)+[0,o.sp,-o.sp][(o.n-B.n)%3];if(G.shots>B.s){B.s=G.shots;if(!--B.n)B.w=G.t+o.gap}else if(G.t>B.end)B.n=0}
 else if(re<o.fr&&G.U<o.u&&(e.z!==null||o.blind)&&!(G.t<B.w)&&(a.bowOK&&S.ammo||a.aftOK&&S.aft)){B.n=o.n;B.s=G.shots;B.end=G.t+6}return A}};
const LIST={near:['貼近直射',{}],pred:['貼近猜轉向',{pred:1}],time:['貼近等它轉完再射',{time:1}],near2:['貼近連射兩枚',{n:2,gap:14}],mid:['中距直射',{fr:850,u:75}],midp:['中距猜轉向',{fr:850,u:75,pred:1}],midsp:['中距散開三枚',{fr:850,u:75,n:3,sp:70,gap:20}],far:['遠射',{fr:1500,go:1700,u:120}],
 uns:['貼身解除保險',{fr:240,go:900,uns:1}],uns2:['貼身連射',{fr:260,go:900,uns:1,n:2}],pingn:['聲納後近射',{fr:420,go:900,u:35,ping:1}],ping:['一直按聲納',{fr:1000,u:35,ping:1}],
 spam:['亂射',{thr:'m',fr:3000,u:900,gap:0,blind:1}],spams:['靜音連射',{thr:'s',fr:3000,u:900,gap:0,blind:1}],rush:['全速衝',{thr:'f',fr:900,u:400}],stay:['停著等',{stay:1,fr:1200,u:90}],stayn:['停著等它靠近',{stay:1,fr:450,u:60}],after:['被射才還手',{after:1,thr:'s',fr:1500,u:120}],afterp:['被射後猜轉向還手',{after:1,thr:'s',fr:1500,u:120,pred:1}],nodm:['中距猜轉向不躲',{fr:850,u:75,pred:1,dodge:0}],aftern:['被射後還手但不躲',{after:1,thr:'s',fr:1500,u:120,pred:1,dodge:0}],nod:['貼近不躲',{dodge:0}],nodp:['猜轉向不躲',{dodge:0,pred:1}],idle:['停著不射',{stay:1,fr:0}],idles:['靜音不射',{thr:'s',fr:0}]};
module.exports={mk,LIST};
