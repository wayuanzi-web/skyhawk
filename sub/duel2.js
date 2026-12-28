// 新操控版的深海獵殺規則（由 duel.js 複製後改；舊檔凍結）。魚雷照玩家定的黃線走、頭尾分開發射、有 2 枚尋聲魚雷。
// 規則：純規則，不碰畫面。每步 0.1 秒；同種子＋同操作＝同結果。
// 座標公尺、航向弧度（0＝+x）、深度公尺。船速約為真實 2.5–2.9 倍、魚雷 1.9 倍，畫面顯示真實節數。
export const DT=.1,D2=Math.PI/180,cl=(x,a,b)=>x<a?a:x>b?b:x,wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a};
export const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
export const VT=44,SP={x:0,s:3,m:6.5,f:12},KN={x:0,s:2,m:5,f:9},LAY=[30,60,90];
export const C={T:240,r0:[1150,1550],turn:9,tMin:.5,vz:4,gyro:90,gOK:45,gEr:4,jn:120,homeN:2,hV:26,hArm:150,mR:200,hLife:34,hT:16,hDec:.55,swT:5,cd:1.2,bow:6,aft:4,minR:300,dec:2,decT:9,decP:{x:.6,s:.6,m:.35,f:.05},lnch:{x:2400,s:2000,m:1700,f:300},app:1500,cdK:{x:2.6,s:1,m:1.1,f:3.5},
  // 你聽它：不確定圈（公尺）會趨近 uMin＋距離×uK×自己的噪音÷它的噪音
  nz:{x:.45,s:.65,m:1.5,f:4},uMin:8,uK:.05,uT:7,uZ:170,pingT:6,pingCd:15,pingA:40,hint:90,
  // 它聽你：警覺每秒增加；很近時加倍；發射、被發現都會加
  heard:{x:0,s:1.8,m:7,f:26},hR:2400,near:600,nearK:6,calm:1.5,shotA:26,
  // 敵艇主動聲納、搜索、開火
  eP:[16,26],eP2:[9,14],ePk:40,hunt:45,fire:100,eCd:21,eErr:.045,errK:{x:1.1,s:.8,m:.6,f:.2},eMin:120,scoot:.25,scT:14,scA:1.3,   // scoot：開火後轉向、換深度、放慢躲一下的機率
  seek:50,
  // 敵艇航行：左右交替的之字，間隔固定（每艘不同），看兩次就抓得到
  // 誘餌成功率、聽得到敵艇發射的距離、自己越吵敵艇射得越勤
  leg:[15,19],zig:1,eturn:18,calmH:.5,hear:{x:432,s:378,m:300,f:108},v:6,vH:7.5,vE:12,pLay:.3,evR:280,evP:.3,evT:6,
  hitH:47,hitW:16,hitZ:16,dmg:50,selfR:300,self:[25,45]};
export const DIFF={easy:{hDec:.4,cdK:{x:2,s:1,m:1,f:3},dmg:34,eErr:.05,eCd:30,evP:.25,uK:.045,scoot:0,hear:{x:460,s:410,m:320,f:120}},normal:{},real:{hDec:.76,eErr:.04,eCd:21,evP:.35,scoot:.6,bow:4,aft:2}};
export function create({seed=1,K={}}={}){
  const c={...C,...K},Re=rng(seed*7919+5),Ru=rng(seed*31+7),Rf=rng(seed*131+3),U=(R,a,b)=>a+(b-a)*R(),r0=U(Re,...c.r0),b0=U(Re,0,6.2832),leg=U(Re,...c.leg);
  const S={x:0,y:0,h:wrap(b0+U(Re,-1.4,1.4)),v:3,z:60,zt:60,thr:'s',hp:100,ammo:c.bow,aft:c.aft,dec:c.dec,w:0,unsafe:false,kind:{bow:'str',aft:'str'},sw:{bow:0,aft:0},home:c.homeN};
  const E={x:r0*Math.cos(b0),y:r0*Math.sin(b0),z:60,zt:60,v:c.v,leg,base:U(Re,0,6.2832),sd:Re()<.5?1:-1,nx:U(Re,.3,1)*leg,np:U(Re,...c.eP),al:0,cd:8,sc:0,ev:0,mode:'patrol',ex:0,ey:0,eu:900,alive:true};E.h=E.crs=wrap(E.base+E.sd*c.zig);
  const G={t:0,S,E,c,U:320,torps:[],et:[],shots:0,pings:0,hits:0,taken:0,ping:-99,eping:-99,decoy:null,over:'',win:false,evs:[],turns:[],seen:false,lastF:-9,hintT:0};let ux=U(Ru,-1,1),uy=U(Ru,-1,1);
  const ev=(k,o)=>G.evs.push({k,...o}),R=()=>Math.hypot(E.x-S.x,E.y-S.y);
  // 你以為的敵艇：位置、航向、航速都帶誤差；聽得夠清楚才知道深度；看過兩次轉向就知道規律
  const zm=()=>Math.abs(E.zt-E.z)>.5?Math.sign(E.zt-E.z):0,zg=()=>{const m=zm();return m?m>0?LAY.find(z=>z>E.z+.5)||90:[...LAY].reverse().find(z=>z<E.z-.5)||30:Math.round(E.z)};   // zm：正在上浮(-1)/下潛(1)；zg：順著方向的下一層
  G.est=()=>{const q=cl(G.U/160,0,1.2),n=G.turns.length,per=n>1?(G.turns[n-1].t-G.turns[0].t)/(n-1):0;return{x:E.x+ux*G.U,y:E.y+uy*G.U,h:wrap(E.h+ux*q*.5),v:E.v*(1+uy*cl(q,0,1)*.35),z:G.U<c.uZ?Math.round(E.z):null,zg:G.U<c.uZ?zg():null,zm:G.U<c.uZ?zm():0,slow:G.U<c.uZ&&E.v<4.6,rem:G.U<c.uZ&&!(E.ev>0)?(q=>Math.abs(q)<.06?0:n?q:Math.sign(q)*Math.min(Math.abs(q),.6))(wrap(E.crs-E.h)):0,u:G.U,clear:G.U<c.uZ,per,nextIn:per?Math.max(0,G.turns[n-1].t+per-G.t):null,sd:n?G.turns[n-1].sd:0}};
  // 提前量：照你聽到的（est）算，假設它直走
  G.aim=()=>{const e=G.est(),dx=e.x-S.x,dy=e.y-S.y,vx=e.v*Math.cos(e.h),vy=e.v*Math.sin(e.h),a=vx*vx+vy*vy-VT*VT,b=2*(dx*vx+dy*vy),q=dx*dx+dy*dy,t0=(-b-Math.sqrt(Math.max(0,b*b-4*a*q)))/(2*a),ix=dx+vx*t0,iy=dy+vy*t0,run=Math.hypot(ix,iy);return{ix,iy,lead:Math.atan2(iy,ix),run,tt:run/VT,est:e}};
  // 魚雷走的路：出管後彎到「從潛艇往 dir」的直線上，之後沿線走
  G.course=(dir,tube,o=S)=>{const a=tube==='aft'?-1:1,hx=Math.cos(o.h)*a,hy=Math.sin(o.h)*a,p0={x:o.x+hx*48,y:o.y+hy*48},dx=Math.cos(dir),dy=Math.sin(dir),p2={x:o.x+dx*c.jn,y:o.y+dy*c.jn},d=Math.hypot(p2.x-p0.x,p2.y-p0.y)*.5,p1={x:p0.x+hx*d*.8,y:p0.y+hy*d*.8},P=[[0,p0.x,p0.y]];let l=0;for(let i=1;i<=16;i++){const t=i/16,u=1-t,x=u*u*p0.x+2*u*t*p1.x+t*t*p2.x,y=u*u*p0.y+2*u*t*p1.y+t*t*p2.y,q=P[i-1];l+=Math.hypot(x-q[1],y-q[2]);P.push([l,x,y])}
    return{dir,x0:o.x,y0:o.y,len:l,P,sample(s){if(s>=l)return{x:p2.x+dx*(s-l),y:p2.y+dy*(s-l),h:dir};let i=1;while(P[i][0]<s)i++;const A=P[i-1],B=P[i],k=(s-A[0])/(B[0]-A[0]||1);return{x:A[1]+(B[1]-A[1])*k,y:A[2]+(B[2]-A[2])*k,h:Math.atan2(B[2]-A[2],B[1]-A[1])}}}};
  G.tube=(dir,k)=>{const b=wrap(dir-S.h-(k==='aft'?Math.PI:0)),m=Math.abs(b);return{k,b,deg:m/D2,ok:m<=c.gyro*D2,fair:m<=c.gOK*D2,n:k==='aft'?S.aft:S.ammo,sw:Math.max(0,S.sw[k]-G.t),kind:S.kind[k],need:Math.max(0,m/D2-c.gyro)}};
  G.pick=dir=>{const q=[G.tube(dir,'bow'),G.tube(dir,'aft')].filter(z=>z.ok&&z.n>0&&z.sw<=0).sort((x,y)=>x.deg-y.deg);return q[0]?q[0].k:''};
  // 現在往 dir 射會怎樣（照你聽到的位置與航向）。o＝指定目標狀態（例：照規律轉彎後的位置）
  G.predict=(dir,tube)=>{const k=tube||G.pick(dir)||'bow',home=S.kind[k]==='home',V=home?c.hV:VT,C_=G.course(dir,k),E_=G.est(),dx=Math.cos(dir),dy=Math.sin(dir),ch=Math.cos(E_.h),sh=Math.sin(E_.h),D_=dx*sh-dy*ch,half=(home?c.mR*.6:0)+c.hitH;let m=null;const rx=E_.x-S.x,ry=E_.y-S.y;if(Math.abs(D_)>.05){const d=(rx*sh-ry*ch)/D_,u=(rx*dy-ry*dx)/D_;if(d>20){const run=d>c.jn?C_.len+d-c.jn:d,tt=run/V,lx=u-E_.v*tt,far=home&&run>c.hLife*V*.95;m={d,tt,lx,half,run,far,hit:!far&&Math.abs(lx)<half,from:(u-half)/E_.v-tt,to:(u+half)/E_.v-tt}}}
    if(!m||!m.hit){const al=rx*dx+ry*dy,cr=Math.abs(rx*dy-ry*dx);if(al>60&&cr<(home?c.mR*.5:c.hitW)&&Math.abs(D_)<.35)m={d:al,tt:al/V,lx:0,half,run:al,far:home&&al>c.hLife*V,hit:!(home&&al>c.hLife*V),from:0,to:6}}return{main:m,k,C:C_,home}};
  // 照聽到的推算它接下來怎麼走：正在轉的彎會轉完、tn 秒後再轉一次、搜索時會慢慢朝你偏。每叫一次前進 .25 秒
  G.fly=(e,x,y,h,v,tn,sg=1)=>{let sd=e.sd||-sg,t=0;const o={x,y,h},per=e.per||17,hb=wrap(h+e.rem),ek=c.eturn*D2*.25,hu=(E.mode==='hunt'||E.al+c.shotA>=c.hunt)&&!e.slow&&!(E.ev>0);let base=wrap(hb-sd*c.zig);return()=>{t+=.25;if(t>=tn){sd=-sd;tn+=per}if(hu&&Math.hypot(S.x-o.x,S.y-o.y)>140)base=wrap(base+cl(wrap(Math.atan2(S.y-o.y,S.x-o.x)-base),-1.5*D2,1.5*D2));if(hu)v+=(c.vH-v)*.075;o.h=wrap(o.h+cl(wrap(base+sd*c.zig-o.h),-ek,ek));o.x+=v*Math.cos(o.h)*.25;o.y+=v*Math.sin(o.h)*.25;return o}};
  // 魚雷到的時候它會在哪（相對自己）；kn＝摸清轉彎規律了，bend＝不是直走
  G.guess=(V=VT)=>{const e=G.est(),kn=e.nextIn!==null,f=G.fly(e,e.x-0,e.y-0,e.h,e.v,kn?e.nextIn:1e9);let o={x:e.x,y:e.y,h:e.h},t=0;while(t<60&&V*t<Math.hypot(o.x-S.x,o.y-S.y)){o=f();t+=.25}const x=o.x-S.x,y=o.y-S.y;return{x,y,h:o.h,tt:t,run:Math.hypot(x,y),lead:Math.atan2(y,x),kn,bend:Math.abs(wrap(o.h-e.h))>.12}};
  // 命中機會（0–1）：只用玩家聽得到的（不偷看真位置）。把聽音誤差、它何時轉彎、換深度、聽到魚雷會躲都算進去
  const DISC=[];for(let i=0;i<20;i++){const r=Math.sqrt((i+.5)/20),q=i*2.39996;DISC.push([r*Math.cos(q),r*Math.sin(q)])}
  G.odds=(dir,tube,o={})=>{const k=tube||G.pick(dir)||'bow',T_=G.tube(dir,k),home=S.kind[k]==='home',V=home?c.hV:VT,e=G.est(),n=G.turns.length;if(!e.clear||!T_.ok)return 0;
    const C_=G.course(dir,k),q=cl(G.U/160,0,1.2),dx=Math.cos(dir),dy=Math.sin(dir),wd=home?c.mR*.6:c.hitH,far=(home?c.hLife*V*.9:4000),er=T_.fair?0:c.gEr*D2,ls=n?G.turns[n-1].t:-1;let sum=0,cnt=0;
    // 下一次轉彎：摸清規律就用規律（±1 秒），看過一次就用 15–19 秒，沒看過就都有可能；躲避或搜索中也當作不知道
    const N=c.zig<.01?[[1e9,1,1]]:e.slow?[[5,1,.15],[5,-1,.15],[12,1,.15],[12,-1,.15],[1e9,1,.4]]:e.nextIn!==null?[-1,0,1].map(j=>[Math.max(0,e.nextIn+j),-e.sd,1/3]):n?[15,17,19].map(j=>[Math.max(0,ls+j-G.t),-e.sd,1/3]):[1,5,9,13,17].flatMap(j=>[[j,1,.1],[j,-1,.1]]);
    for(const [ax,ay] of DISC){const h0=wrap(e.h-ax*q*.5),v=e.v/(1+ay*cl(q,0,1)*.35);for(const [tn,sg,w] of N){const fl=G.fly(e,e.x-ax*G.U,e.y-ay*G.U,h0,v,tn,sg);let hit=0,p0=null;for(let t=.25;t<70;t+=.25){const{x,y,h}=fl();const s=V*t;if(s>far)break;const tx=C_.sample(s),ox=x-tx.x,oy=y-tx.y,al=ox*dx+oy*dy;
        if(home?Math.hypot(ox,oy)<wd:0){hit=1;break}if(al<=0){if(!home){const cr=ox*dy-oy*dx,sn=Math.abs(Math.sin(h-dir)),W=c.hitW+(wd-c.hitW)*sn,sp=er*s;hit=sp?cl((W+sp-Math.abs(cr))/(2*sp),0,1):Math.abs(cr)<W?1:0;if(s<c.minR&&!S.unsafe)hit=0;p0=t}break}}
        // 路上轉了彎就有機率一起換深度
        if(tn<(p0??20)&&!home)hit*=1-c.pLay*.67;sum+=hit*w;cnt+=w}}
    let P=sum/cnt;if(!home&&o.z&&Math.abs(o.z-e.zg)>c.hitZ)P*=.15;else if(!home&&e.zm)P*=K_.z;P*=home?1-c.hDec*K_.h:(1-c.evP*K_.s)*(1-c.scoot*K_.c)*.96;return P};const K_=G.KO={h:.8,s:.5,z:.75,c:.4};
  const over=(why,win=false)=>{if(!G.over){G.over=why;G.win=win;G.wall=G.t}};
  const known=(eu)=>{E.eu=Math.min(E.eu,eu);const q=U(Rf,0,6.2832);E.ex=S.x+Math.cos(q)*eu*.7;E.ey=S.y+Math.sin(q)*eu*.7};
  G.step=(A={})=>{if(G.over)return;const t=G.t+=DT,r=R();S.unsafe=!!A.unsafe;S.thr=A.thr||S.thr;S.zt=A.z??S.zt;
    S.v+=(SP[S.thr]-S.v)*(S.thr==='x'?.34:.2)*DT;if(S.thr==='x'&&S.v<.05)S.v=0;const k=c.turn*D2*DT*Math.max(c.tMin,Math.min(1,S.v/4)),h0=S.h;S.h=wrap(S.h+(A.rud!==undefined?cl(A.rud,-1,1)*k:cl(wrap((A.h??S.h)-S.h),-k,k)));S.w=wrap(S.h-h0)/DT;S.x+=S.v*Math.cos(S.h)*DT;S.y+=S.v*Math.sin(S.h)*DT;S.z+=cl(S.zt-S.z,-c.vz*DT,c.vz*DT);
    // 你聽它
    const loud=E.v>9?2:E.v>4?1:.5,pg=t-G.ping<c.pingT;G.U+=((pg?12:c.uMin+r*c.uK*c.nz[S.thr]/loud)-G.U)*DT/(pg?.5:c.uT);ux+=U(Ru,-1,1)*.09;uy+=U(Ru,-1,1)*.09;{const l=Math.hypot(ux,uy);if(l>1){ux/=l;uy/=l}}
    if(G.U<c.uZ){if(!G.seen){G.seen=true;ev('contact')}G.hintT=t}else if(t-G.hintT>c.hint){G.hintT=t;G.U=120;ev('hint')}
    if(A.ping&&t-G.ping>c.pingCd){G.ping=t;G.pings++;E.al+=c.pingA;known(60);ev('ping')}
    if(A.decoy&&S.dec>0&&!(G.decoy&&t<G.decoy.end)){S.dec--;const m=G.threat(),w=m?m.p.d+Math.PI/2:S.h+Math.PI/2,k=Math.cos(S.h-w)>0?-1:1;G.decoy={x:S.x+Math.cos(w)*k*110,y:S.y+Math.sin(w)*k*110,z:S.z,end:t+c.decT};ev('decoy')}
    if(A.kind){const k=A.kind;if(S.sw[k]<=t){const h_=S.kind[k]==='home';if(!h_&&S.home<=(S.kind[k==='bow'?'aft':'bow']==='home'?1:0))ev('nohome');else{S.kind[k]=h_?'str':'home';S.sw[k]=t+c.swT;ev('swap',{tube:k,kind:S.kind[k]})}}}
    if(A.fire&&t-G.lastF>c.cd){const dir=A.dir??G.aim().lead,k=A.fire==='bow'||A.fire==='aft'?A.fire:G.pick(dir),q=k&&G.tube(dir,k);if(q&&q.ok&&q.n>0&&q.sw<=0){const home=S.kind[k]==='home',pr=G.predict(dir,k),near=pr.main&&pr.main.hit&&pr.main.run<c.minR;if(!near||S.unsafe||home){G.lastF=t;k==='bow'?S.ammo--:S.aft--;G.shots++;E.al+=c.shotA*(home?.4:1);known(home?300:160);const ov=Math.max(0,q.deg-c.gOK)/(c.gyro-c.gOK),C_=G.course(wrap(dir+ov*c.gEr*D2*U(Rf,-1,1)),k),e=G.est();const p={x:C_.P[0][1],y:C_.P[0][2],x0:C_.P[0][1],y0:C_.P[0][2],h:S.h+(k==='aft'?Math.PI:0),d:C_.dir,aimed:dir,C:C_,s:0,v:home?c.hV:VT,home,z:A.tz||e.zg||S.z,sz:S.z,t0:t,tt:pr.main?pr.main.tt:40,tube:k,unsafe:S.unsafe};if(home){S.home--;S.kind[k]='str'}G.torps.push(p);ev('fire',{p})}}}
    // 敵艇：警覺與主動聲納
    const nk=1+c.nearK*cl(1-r/c.near,0,1);E.al=cl(E.al+(c.heard[S.thr]*cl(1-r/c.hR,0,1)*nk-(E.al>=c.hunt?c.calmH:c.calm))*DT,Math.min(c.hunt+5,t*(c.hunt+5)/c.seek),130);if(c.heard[S.thr]*nk>4)known(cl(500-c.heard[S.thr]*nk*14,70,400));E.eu=Math.min(900,E.eu+6*DT);E.cd-=DT*c.cdK[S.thr];
    if(t>E.np&&!E.ev){const hu=E.al>=c.hunt;E.np=t+U(Re,...(hu?c.eP2:c.eP));const as=Math.abs(Math.sin(Math.atan2(E.y-S.y,E.x-S.x)-S.h)),g=cl(1.15-r/2400,0,1)*(.35+.65*as)*(Math.abs(S.z-E.z)>25?.6:1);E.al+=c.ePk*g;known(420-330*g);G.U=Math.min(G.U,70);G.eping=t;ev('eping',{g})}
    const md=E.ev>0?'evade':E.al>=c.hunt?'hunt':'patrol';if(md!==E.mode){E.mode=md;ev('mode',{m:md})}
    if(E.ev>0){E.ev-=DT;if(E.ev<=0){E.nx=t+E.leg*.5;G.turns.length=0}}
    else{if(t<E.sc){}else if(md==='hunt'){const b=Math.atan2(E.ey-E.y,E.ex-E.x),far=Math.hypot(E.ex-E.x,E.ey-E.y)>140;if(far)E.base=wrap(E.base+cl(wrap(b-E.base),-6*D2*DT,6*D2*DT));else known(500)}else if(r>c.app)E.base=wrap(E.base+cl(wrap(Math.atan2(S.y-E.y,S.x-E.x)-E.base),-3*D2*DT,3*D2*DT));
      if(t>=E.nx){E.nx=t+E.leg+U(Re,-1,1);E.sd=-E.sd;if(G.U<220){G.turns.push({t,sd:E.sd});if(G.turns.length>4)G.turns.shift()}else G.turns.length=0;ev('zig');if(Re()<c.pLay)E.zt=LAY[Re()*3|0]}E.crs=wrap(E.base+E.sd*c.zig)}
    if(E.al>=c.fire&&E.cd<=0&&r<2200&&r>c.eMin&&!E.ev){E.cd=c.eCd;E.al-=25;const f=r/VT,px=S.x+S.v*Math.cos(S.h)*f,py=S.y+S.v*Math.sin(S.h)*f,d=Math.atan2(py-E.y,px-E.x)+U(Rf,-1,1)*c.eErr*c.errK[S.thr];const n=r<c.minR?1:2;for(let i=0;i<n;i++)G.et.push({cl:n<2,x:E.x,y:E.y,x0:E.x,y0:E.y,d:n<2?d:d+(i-.5)*.045,z:S.z,t0:t,hrd:r<c.lnch[S.thr]});G.fired=(G.fired||0)+1;ev('efire',{heard:r<c.lnch[S.thr]});if(Rf()<c.scoot){E.sc=t+c.scT;E.base=wrap(E.base+(Rf()<.5?-1:1)*c.scA);const o=LAY.filter(z=>z!==E.zt);E.zt=o[Rf()*o.length|0];G.turns.length=0}}
    E.v+=((E.ev>0?c.vE:t<E.sc?3.6:md==='hunt'?c.vH:c.v)-E.v)*.3*DT;const ek=c.eturn*D2*DT;E.h=wrap(E.h+cl(wrap(E.crs-E.h),-ek,ek));E.x+=E.v*Math.cos(E.h)*DT;E.y+=E.v*Math.sin(E.h)*DT;E.z+=cl(E.zt-E.z,-c.vz*DT,c.vz*DT);
    // 魚雷
    if(G.decoy&&t<G.decoy.end)for(const p of G.et)if(!p.done&&!p.dc&&Math.hypot(p.x-G.decoy.x,p.y-G.decoy.y)<260){p.dc=1;if(Rf()<c.decP[S.thr]){p.d=Math.atan2(G.decoy.y-p.y,G.decoy.x-p.x);p.fool=1;ev('fooled')}}
    const run=(L,X,mine)=>{for(const p of L){if(p.done)continue;if(mine){p.s+=p.v*DT;if(p.home&&p.s>c.hArm){const R_=c.mR*cl(X.v/7,.2,1.3),q=Math.hypot(X.x-p.x,X.y-p.y),see=!p.lost&&X.v>2&&q<R_&&Math.abs(wrap(Math.atan2(X.y-p.y,X.x-p.x)-p.h))<1.3;if(see&&!p.on){p.on=p.free=1;ev('home',{p})}if(p.on&&!p.dc&&q<200){p.dc=1;if(Rf()<c.hDec){p.lost=1;p.on=0;E.ev=c.evT;E.crs=wrap(p.h+1.4);ev('foxer')}}if(p.free&&!p.lost){const k=c.hT*D2*DT;p.h=wrap(p.h+cl(wrap(Math.atan2(X.y-p.y,X.x-p.x)-p.h),-k,k));p.z+=cl(X.z-p.z,-5*DT,5*DT)}if(t-p.t0>c.hLife){p.done=1;ev('miss',{p});continue}}if(p.free){p.x+=p.v*Math.cos(p.h)*DT;p.y+=p.v*Math.sin(p.h)*DT}else{const w=p.C.sample(p.s);p.x=w.x;p.y=w.y;p.h=w.h}}if(p.fool&&!p.fz&&Math.hypot(p.x-G.decoy.x,p.y-G.decoy.y)<24){p.done=1;ev('fboom',{p});continue}if(!mine){p.x+=VT*Math.cos(p.d)*DT;p.y+=VT*Math.sin(p.d)*DT}const ch=Math.cos(X.h),sh=Math.sin(X.h),dx=p.x-X.x,dy=p.y-X.y,lx=dx*ch+dy*sh,ly=dy*ch-dx*sh,q=Math.hypot(dx,dy);
      if(mine&&!p.heard&&q<c.evR){p.heard=1;if(Rf()<c.evP&&!(E.ev>0)){E.ev=c.evT;E.crs=wrap(p.d+(wrap(E.h-p.d)>0?1:-1)*.2);if(Rf()<.4)E.zt=LAY[Rf()*3|0];ev('evade')}}
      const near=p.fool?false:p.ly!==undefined&&p.ly*ly<=0&&Math.abs(ly)<40&&Math.abs(lx)<c.hitH||q<c.hitW;if(near&&mine&&p.s<(p.home?c.hArm:c.minR)&&!p.unsafe){p.done=1;ev('dud',{p});continue}if(near&&Math.abs(p.z-X.z)<c.hitZ){p.done=p.hit=1;p.at=lx;if(mine){G.hits++;E.alive=false;ev('hit',{p});const d=R();if(d<c.selfR&&!p.home){S.hp-=c.self[0]+c.self[1]*(1-d/c.selfR);G.self=1;ev('self')}over(S.hp>0?'擊沉敵艇':'同歸於盡',S.hp>0)}else{S.hp-=c.dmg;G.taken++;ev('dmg',{p});if(S.hp<=0)over('潛艇沉沒')}return}
      if(near&&!p.miss){p.miss=1;ev(mine?'under':'epass',{p})}p.ly=ly;const o=q-(p.lq??q);p.lq=q;if(q>150&&o>0){p.op=(p.op||0)+DT;if(p.op>(mine?p.home?20:3:4)){p.done=1;if(mine)ev('miss',{p})}}else p.op=0;if(t-p.t0>90)p.done=1}};
    run(G.torps,E,true);if(!G.over)run(G.et,S,false);
    if(!G.over&&t>=c.T)over('敵艇脫逃');if(!G.over&&S.ammo+S.aft===0&&G.torps.every(p=>p.done))over('魚雷用完')};
  // 最近的來襲魚雷；自己越吵越晚聽到
  G.threat=()=>{let m=null;const h=c.hear[S.thr];for(const p of G.et){if(p.done||p.fool)continue;const dx=S.x-p.x,dy=S.y-p.y,q=Math.hypot(dx,dy);if(dx*Math.cos(p.d)+dy*Math.sin(p.d)>-30&&(q<h||p.known)&&(!m||q<m.r)){p.known=1;m={p,r:q}}}return m};
  G.result=()=>({win:G.win,why:G.over,t:G.t,shots:G.shots,pings:G.pings,taken:G.taken,hp:Math.max(0,S.hp),stars:G.win?1+(G.taken||G.self?0:1)+(G.shots<=6?1:0):0});return G}
export function play(seed,bot,K){const G=create({seed,K}),B={};while(!G.over)G.step(bot(G,B)||{});return G}
