// 大和前夜跟蹤段的電腦打法（規則測試、瀏覽器測試共用）
const wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a};
// cut：看提示切內線到前方；chase：對著艦隊現在位置開。near：靠到詳細回報的距離
const mk=o=>{o=Object.assign({cut:1,near:0,hi:75,lo:30,s0:40,turn:1,dive:1,R:2500},o);const E={};return(G,R)=>{const{F,S,D,c}=G,I=G.info(),run=D.find(d=>d.mode==='run'),st=o.near?c.near*.8:2125;
  const boom=G.booms.find(b=>!b.done);if(boom&&o.turn){if(E.b!==boom){E.b=boom;E.h=S.h+(R()<.5?-1:1)*1.9;E.t=G.t+1}if(G.t>E.t)return{down:true,h:E.h};return{down:true,h:S.h}}
  if(run&&o.dive)return{down:true,h:Math.atan2(S.y-run.y,S.x-run.x)+1.2};
  const h=o.cut?G.advise(st,o.near?.5:.3).h:I.r<o.R*.8?F.crs:Math.atan2(F.y-S.y,F.x-S.x);
  if(!G.rep){if(G.see>o.hi)E.d=1;if(G.see<o.lo)E.d=0}else if(G.see>92)E.d=1;const R0=o.near?c.near-20:o.R,okR=I.r<R0||o.near&&(I.hint&&I.r<c.far||G.rep>0);
  if(!I.fresh&&I.r<R0*.85&&G.see>10)E.d=1;const want=I.fresh&&okR&&I.inA&&(G.see<o.s0||G.rep>0);if(I.fresh&&okR&&I.inA&&G.see<o.s0)E.d=0;
  return{down:!!E.d,h,rep:want,slow:G.rep>0}}};
exports.mk=mk;exports.LIST={cut:['切內線、遠報',()=>mk({})],cutS:['切內線、謹慎',()=>mk({hi:65,lo:25,s0:30})],chase:['一直追船尾',()=>mk({cut:0})],chaseS:['追船尾、謹慎',()=>mk({cut:0,hi:65,lo:25,s0:30})],near:['切內線、近報',()=>mk({near:1})],nearS:['近報、謹慎',()=>mk({near:1,hi:65,lo:25,s0:30})],noturn:['回音停不轉',()=>mk({turn:0})],nodive:['被追不下潛',()=>mk({dive:0,turn:0})],
  surf:['一直浮著追著報',()=>G=>({h:Math.atan2(G.F.y-G.S.y,G.F.x-G.S.x),rep:1,down:false})],under:['一直潛著',()=>()=>({down:true,h:0})],rnd:['亂開',()=>{let n=0,a={};return(G,R)=>{if(G.t>n){n=G.t+6+8*R();a={down:R()<.4,h:(R()-.5)*3,rep:R()<.5}}return a}}]};
// 照遊戲提示操作的人：看到提示 1 秒後照做，一直開著自動轉向
exports.follow=()=>{let k='',t0=0,down=false,rep=false,h=null,b=null;return(G,R)=>{const c=exports.coach(G);if(c.k+c.t!==k){k=c.k+c.t;t0=G.t}if(G.t-t0>1){if(c.k==='dive'&&/浮起來/.test(c.t))down=false;else if(c.k==='dive')down=true;rep=c.k==='rep'}else if(c.k!=='rep')rep=false;const bm=G.booms.find(q=>!q.done);if(bm&&G.t-t0>1){if(b!==bm){b=bm;h=G.S.h+(R()<.5?-1:1)*1.9}return{down:true,h}}return{down,rep,h:G.advise().h}}};
