// 潛艇灰模的電腦艇長（各種打法）。規則測試與瀏覽器測試共用。
const mk=o=>{o=Object.assign({look:3,rest:5,deep:1,man:1,listen:1,react:1,dec:1,dd:0,n:0,dc:'smart',aim:80,amin:45,rmax:1300,finish:0,esc:null,rnd:0,blind:0},o);const need=o.n||(o.deep?2:4);
  return(s,E,R)=>{const{t,S,T,D,run,ang,deepOK,alarm,G}=s,A={};
    if(G.pop){const b=G.pop;A.dc=o.dc==='smart'?(b.rl<=1?'hold':b.z==='bow'?'seal':'pump'):o.dc}
    if(o.rnd){A.thr='f';A.z=18;A.up=t>10;A.h=Math.atan2(T.y-S.y,T.x-S.x);A.deep=R()<.5;A.fire=S.aim>10&&R()<.02;return A}
    const px=-Math.sin(T.h),py=Math.cos(T.h),off=(S.x-T.x)*px+(S.y-T.y)*py,g=off>=0?1:-1,alive=D.filter(d=>d.alive),ds=alive.map(d=>[Math.hypot(d.x-S.x,d.y-S.y),d]).sort((a,b)=>a[0]-b[0]),dn=ds[0]?ds[0][0]:1e9;
    const flying=s.torps.some(p=>!p.done);if(o.dd===1&&!G.dds&&alarm<0)A.tgt=E.tg||(E.tg=ds[0][1].i+1);else A.tgt=0;
    const quota=E.quota||need;
    if(alarm<0||(T.hp>0&&s.shots>(E.s0||0)&&s.shots<(E.s0||0)+quota&&S.z<20&&E.up&&(dn>600||o.finish))){A.z=18;A.thr='m';if(E.re!==G.re){E.re=G.re;E.s0=s.shots;E.quota=0;E.up=0;E.dn=0}
      const ad=G.advise();A.h=ad.h;if(ad.k==='aim')A.thr='s';if(o.nosteer)A.h=S.h;
      const n=s.shots-(E.s0||0),done=n>=quota;
      if(o.blind&&!E.go&&!(run<o.blind&&ang>40&&ang<140)){A.up=0;return A}E.go=1;
      if(E.up){A.up=1;E.ut+=.1;const ddT=A.tgt>0,ok=ddT?S.aim>=70&&run<1100&&ang>30&&ang<150:o.deep?deepOK:S.aim>=o.aim-(E.fz?40:0)&&ang>o.amin&&ang<180-o.amin&&run<o.rmax;
        if(!s.bowOK){}else if(ddT){if(ok&&!flying){A.fire=1;E.s0=s.shots+1;E.ut=o.look}}
        else if(ok&&!done){A.fire=1;A.deep=!!o.deep;if(!o.deep)E.fz=1;E.ut=Math.min(E.ut,o.look-1.5)}
        else if(o.deep&&run<1300&&S.aim>=70&&T.x-S.x>250&&n<4){A.fire=1;A.deep=false;E.quota=4;E.ut=Math.min(E.ut,o.look-1.5)}
        if(E.ut>=o.look&&!A.fire){E.up=0;E.dn=0}}
      else{E.dn=(E.dn||0)+.1;if(o.look<6&&S.susp>62)E.dn=0;if(t>8&&run<1500&&E.dn>=(run<1250&&S.aim>60?2:o.rest)&&!(done&&flying)){if(done&&T.hp>0){E.s0=s.shots;E.quota=2;E.fz=0}E.up=1;E.ut=0}}
      if(done&&flying){A.up=0;A.z=o.dd===2?18:60}
      if(o.sf){A.z=0;A.thr='f'}
      return A}
    // 打完航母、敵艦衝來時，先射一枚再潛
    if(o.dd===2&&T.hp<=0&&!G.dds&&S.z<20&&s.shots<(E.q2||(E.q2=s.shots+3))&&dn>450&&dn<1400){A.z=18;A.thr='m';A.h=S.h;A.up=1;A.tgt=ds[0][1].i+1;if(S.aim>=50&&run<1100){A.fire=1}return A}
    // 逃脫
    A.z=60;A.thr='m';E.up=0;if(!o.man){A.h=S.h;return A}
    const at=alive.find(d=>d.mode==='attack');
    if(o.listen&&!(S.lost.bow>t)&&at&&at.cutP&&t-at.cutT>o.react){A.thr='f';if(E.tc!==at.cutT){E.tc=at.cutT;E.th=S.h+1.6*(R()<.5?-1:1)}A.h=E.th;E.hold=t+13}
    else if(o.listen&&E.hold>t){A.thr='f';A.h=E.th}
    else{A.thr='s';const d=ds[0]&&ds[0][1];A.h=d?Math.atan2(S.y-d.y,S.x-d.x):S.h}
    if(o.dec===1&&at&&!at.cutP&&!at.dec&&dn<420)A.decoy=1;if(o.dec===2&&t-alarm>1)A.decoy=1;
    if(o.esc)Object.assign(A,o.esc(s,E,A));return A}};
const W=P=>({esc:s=>({thr:'f',h:s.S.h+(Math.floor(s.t/P)%2?1:-1)})}),turn=thr=>({esc:s=>({thr,h:s.S.h+1})});
exports.mk=mk;
exports.LIST={good:['好打法（2 深）',{}],steady:['穩打法（齊射 5 淺）',{deep:0,n:5,amin:40,finish:1,rmax:1000}],slow:['平常用慢速',{esc:(s,E,A)=>({thr:A.thr==='s'?'m':A.thr})}],full:['全程全速＋急轉',{esc:()=>({thr:'f'})}],
  deaf:['聽不出回音停',{listen:0}],w6:['全速蛇行 6 秒',W(6)],w8:['全速蛇行 8 秒',W(8)],w12:['全速蛇行 12 秒',W(12)],w18:['全速蛇行 18 秒',W(18)],w22:['全速蛇行 22 秒',W(22)],
  still:['靜音直走',{esc:s=>({thr:'s',h:s.S.h})}],cf:['全速繞圈',turn('f')],cm:['慢速繞圈',turn('m')],cs:['靜音繞圈',turn('s')],deep90:['90 公尺＋急轉',{esc:()=>({z:90})}],
  blind:['升鏡就連射 6 淺',{deep:0,n:6,aim:0,amin:40,finish:1,blind:1000}],stare:['一直看',{look:12,rest:1}],rnd:['亂打',{rnd:1}],
  nosteer:['接敵不轉舵',{nosteer:1}],nodec:['好打法、不用誘餌',{dec:0}],decbad:['好打法、亂放誘餌',{dec:2}],ddfirst:['先打一艘驅逐艦',{dd:1}],ddlate:['打完再打驅逐艦',{dd:2}],r4:['反應 4 秒',{react:4}],r7:['反應 7 秒',{react:7}]};
// 新操作（v0.80）的極端打法：不能變成必勝
Object.assign(exports.LIST,{stop:['逃脫時停車不動',{esc:s=>({thr:'x',h:s.S.h})}],stopcut:['停車、回音停才急轉全速',{esc:(s,E,A)=>({thr:A.thr==='s'?'x':A.thr})}],surf:['全程浮在水面',{esc:()=>({z:0,thr:'f'}),sf:1}],surfesc:['逃脫時浮起來跑',{esc:()=>({z:0,thr:'f'})}]});
