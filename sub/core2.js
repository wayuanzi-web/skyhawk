// 新操控版的潛艇戰規則（由 core.js 複製後改；舊檔凍結不動）。和舊版的差別：魚雷方向由玩家定（A.dir＝絕對方位）、一定照那條線走；船頭船尾分開發射；每一步對每艘船判定撞擊，撞上時才看角度與深度；瞄準度只影響「預測準不準」。
// 規則核心：不碰畫面。網頁（sub.js）與自動測試（test/sub_rules.js）共用同一份。
// 座標：x、y 為水平面（公尺），z 為潛艇深度（正＝往下）；每步 0.1 秒。規則說明見 docs/PLAN-submarine.md 與玩法定案稿。
export const DT=.1,VT=23.7,TV=11,SP={x:0,s:1.03,m:2.57,f:4.63},SF={x:0,s:2.06,m:5.14,f:8.75},ZS=4;   // SP＝潛航車速、SF＝浮航車速（公尺／秒）；深度小於 ZS 算浮在水面
export const C={start:[1500,1700],lat:[450,750],zig:.35,aimUp:10,aimDn:1,look1:3,look2:8,near:800,quiet:2.5,deepQ:3,fire:6,runQ:5,
  errK:.5,shallow:34,shEnd:26,deep:50,deepAim:80,deepR:1300,deepA:[45,135],minR:400,tubes:6,aft:4,reload:60,
  ddV:17,sonar:{x:200,s:200,m:600,f:1500},cut:150,err:22,loud:4.35,mid:2.2,rowsM:2,row:30,rows:4,mean:1,mj:2,rounds:3,nCh:5,gap:25,sink:4,dmg:[31,14],deepMul:2,lose:25,hp:100,
  acc:.2,brake:.34,turn:6,tMin:.5,gyro:90,gOK:45,
  // 深處：聽音瞄準（越安靜越快，最高只到 earMax）、爬升多花的時間、發射聲比較容易暴露
  earUp:{x:7,s:7,m:3.5,f:-4},earMax:78,earR:2600,earOK:72,rise:5,fireZ:14,fireT:8,
  // 尋聲魚雷：整局 homeN 枚；跑 hArm 公尺後開始聽，hR 公尺內、船速夠快的螺旋槳就追；敵艦可能停車放噪音器甩掉（hDec）；你開太快也會被追
  homeN:2,hV:13,hArm:180,hR:380,hW:14,hLife:105,hT:12,hDec:.4,hDmg:12,hSelf:45,swT:8,
  gEr:4,jn:160,estH:1.6,estV:1,estR:.5,bm:[14,5.5],zR:[3.5,11],zHi:720,zLo:430,vz:2,
  sfSee:16.5,sfR:2500,sfGun:2200,sfT:3.2,sfP:[.3,.75],sfD:9,sfRel:2,selfR:350,selfD:30,   // 浮航：多快被看見、砲擊距離／間隔／命中率／傷害、裝填加快
  tEnd:480,slow:.55,slowB:.38,half:128,ddHalf:59,decoys:2,decT:12,decCd:5,win:20,ddMax:2,cd:26,cdLone:10,errLone:22,ff:4,ffE:2.5,
  dc:1,fl:.2,flT:50,pumpT:16,pumpR:1500,rowsP:3,sealT:60,sealV:1.6,sealK:.5,dcMax:1,dcHp:50};
// 三種難度：只列和「普通」不同的
export const DIFF={easy:{hDec:.2,estH:1,estV:.7,estR:.3,sfSee:11.5,sfD:5,sm:.6,err:32,errLone:32,rounds:2,cd:34},normal:{},real:{hDec:.6,sm:1.3,err:14,errLone:14,cd:20}};
// 引導教學的一局：敵艦 1 艘、開得近、好瞄準、沉不了、甩不掉（學會急轉才結束）
export const TUTK={tut:1,start:[1250,1250],lat:[620,620],win:0,zig:.0001,sm:.35,earUp:{x:16,s:16,m:12,f:0},earMax:92,estH:.8,estV:.4,estR:.2,rounds:2,cd:18,cdLone:18,dc:0,decoys:0,tEnd:1500,sonar:{x:900,s:900,m:1100,f:1500},err:9,floor:20};
export function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const cl=(x,a,b)=>x<a?a:x>b?b:x,wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a};
// 射擊解：目標等速直航時，魚雷要跑多久、往哪裡、從什麼角度撞上
export function solve(S,T){const dx=T.x-S.x,dy=T.y-S.y,rg=Math.hypot(dx,dy),vx=T.v*Math.cos(T.h),vy=T.v*Math.sin(T.h),a=vx*vx+vy*vy-VT*VT,b=2*(dx*vx+dy*vy),q=rg*rg,tt=(-b-Math.sqrt(Math.max(0,b*b-4*a*q)))/(2*a),ix=dx+vx*tt,iy=dy+vy*tt,run=Math.hypot(ix,iy);
  return{rg,tt,ix,iy,run,ang:Math.acos(cl(-(ix*Math.cos(T.h)+iy*Math.sin(T.h))/run,-1,1))*180/Math.PI}}
// 這一局的命中 → 沉沒物理的輸入。物理的 z：艦艉為正，所以要反號；龍骨下的舷別固定 0
export const SINKO={tc:60,v0:8,tMax:260,cf:0,seed:7};
export function sinkHits(H){let T=2,p=null;return H.map(h=>{if(p!==null)T+=Math.min(4,Math.max(.6,h.t-p));p=h.t;const z=-Math.round(Math.max(-118,Math.min(118,h.at)));return h.deep?['t',+T.toFixed(1),'keel',0,0,z,{Q:300}]:['t',+T.toFixed(1),'torp',h.sd,0,z]})}
// 錄好的結果是什麼樣的沉法：斷成幾段、往哪側倒、哪端先沉
export function sinkKind(rec){const G=rec.G;let roll=0,trim=0;for(let f=0;f<rec.n;f++){const a=G[f*6],b=G[f*6+1];if(Math.abs(a)>Math.abs(roll))roll=a;if(Math.abs(b)>Math.abs(trim))trim=b}return{sunk:rec.ev.some(e=>e.type==='submerged'),split:rec.nb>1,nb:rec.nb,roll,trim}}
function nav(T,dt){const d=cl(wrap(T.crs-T.h),-.029*dt,.029*dt);T.h+=d}
// 開局檢查：照固定做法用 5 節攔截，能打「深」的時間有幾秒
export function windowOf(c,seed,S0){const R=rng(seed),T={x:0,y:0,h:0,crs:0,v:TV,next:30+60*R()},S={x:S0.x,y:S0.y,h:S0.y>0?-Math.PI/2:Math.PI/2},dt=.2;let w=0;
  for(let t=0;t<300;t+=dt){if(t>T.next){T.next=t+70+30*R();T.crs=-c.zig+2*c.zig*R()}nav(T,dt);T.x+=T.v*Math.cos(T.h)*dt;T.y+=T.v*Math.sin(T.h)*dt;
    const px=-Math.sin(T.h),py=Math.cos(T.h),off=(S.x-T.x)*px+(S.y-T.y)*py,g=off>=0?1:-1,m=Math.abs(off);
    if(m>750||m<450){const want=m>750?Math.atan2(-g*py,-g*px):Math.atan2(g*py,g*px),k=c.turn*Math.PI/180*dt;S.h+=cl(wrap(want-S.h),-k,k);S.x+=SP.m*Math.cos(S.h)*dt;S.y+=SP.m*Math.sin(S.h)*dt}
    const o=solve(S,T);if(o.run>c.minR&&o.run<c.deepR&&o.ang>c.deepA[0]&&o.ang<c.deepA[1])w+=dt}
  return w}
export function create(o={}){const c=Object.assign({},C,o.K||{}),L=!!o.legacy,seed=o.seed||1;   // legacy＝只有規劃時的規則、單一亂數（用來和舊模擬逐局比對）
  const R0=rng(seed*7919+13),mk=i=>L?R0:rng(seed*7919+13+i*104729),Re=mk(1),Rd=mk(2),Rf=mk(3),Rb=mk(4),Rp=mk(5),U=(r,a,b)=>a+(b-a)*r();let Rn=R0,redraw=0;
  const T={x:0,y:0,h:0,crs:0,next:0,hp:100,v:TV,hits:[]},S={x:0,y:0,h:0,v:SP.m,w:0,thr:'m',z:18,zt:18,up:0,upT:0,aim:0,kind:{bow:'str',aft:'str'},sw:{bow:0,aft:0},home:c.homeN,susp:0,ammo:c.tubes,rel:0,aft:L?0:c.aft,relA:0,hp:c.hp,decoys:L?0:c.decoys,tgt:0,fl:0,flEnd:0,pump:0,lost:{}};
  if(L){T.next=U(R0,30,90);S.x=U(R0,...c.start);S.y=U(R0,...c.lat)*(R0()<.5?-1:1)}
  else for(let k=0;k<20;k++){S.x=U(Rp,...c.start);S.y=U(Rp,...c.lat)*(Rp()<.5?-1:1);const s=seed*15485863+k*32452843;Rn=rng(s);T.next=U(Rn,30,90);redraw=k;if(windowOf(c,s,S)>=c.win)break}
  S.h=S.y>0?-Math.PI/2:Math.PI/2;
  const D=[-1,1].map((s,i)=>({i,s,x:0,y:s*1300,h:0,mode:'esc',rounds:c.rounds,est:null,cd:0,vv:0,v:TV,alive:true}));
  const G={t:0,c,S,T,D,torps:[],drops:[],decs:[],ev:[],alarm:-1,shots:0,deepHits:0,preFound:false,dead:-1,contactT:0,over:'',re:0,cutN:0,redraw,wall:0,tFire:-1,escT:-1,lp:null,hitT:-1,dds:0,Rb,pops:[],pop:null,byFl:false};
  if(c.tut){S.h=Math.atan2(-S.y,420-S.x);D[1].alive=false;D[1].mode='sunk';D[1].rounds=0;D[1].y=9e4;G.dds=0}
  let lastF=-9,lastDec=-99,grp=0;const pv={},ev=(k,x)=>{if(!L)G.ev.push(Object.assign({k,t:G.t},x))};
  const tgtOf=()=>S.tgt&&D[S.tgt-1].alive&&G.dds<c.ddMax?D[S.tgt-1]:T;
  const ddHead=d=>({x:d.x,y:d.y,h:d.h,v:d.v});
  // 解除保險近射：爆炸太近會震傷自己
  const near0=(p,x,y)=>{const r=Math.hypot(x-S.x,y-S.y);const R_=p.home?120:c.selfR;if(L||r>=R_)return;const dm=c.selfD*(1-r/R_);S.hp-=dm;G.cause='self';ev('self',{r,dm})};
  const raise=(why,f)=>{G.alarm=G.t;D.forEach(d=>{if(!d.alive)return;d.mode='rush';d.est=f()});ev('alarm',{why})};
  // 快轉倍率：收鏡、沒警報、附近沒敵艦、有魚雷在跑＝4 倍；逃脫中沒有敵艦在攻擊、都在 700 公尺外、沒有炸彈在沉＝2.5 倍；其他＝1
  G.fast=()=>S.up||!G.t||G.pop||S.fl||S.pend?1:G.alarm<0?(G.near>c.near&&G.torps.some(p=>!p.done)?c.ff:1):S.z>40&&G.near>700&&!D.some(d=>d.mode==='attack')&&!G.drops.some(q=>!q.done)?c.ffE:1;
  // 你以為的目標：瞄準度越低，方位以外的都越不準（距離、航向、航速）。瞄準度夠就幾乎等於真的
  const er={};G.est=()=>{const X=tgtOf(),k=(1-S.aim/100)**1.6,i=X===T?0:X.i+1,e=er[i]||(er[i]=[U(Rf,.55,1)*(Rf()<.5?-1:1),U(Rf,.55,1)*(Rf()<.5?-1:1),U(Rf,-1,1)]),dx=X.x-S.x,dy=X.y-S.y,r=1+c.estR*k*e[2];return L?{x:X.x,y:X.y,h:X.h,v:X.v}:{x:S.x+dx*r,y:S.y+dy*r,h:X.h+c.estH*k*e[0],v:X.v*(1+c.estV*k*e[1])}};
  // 魚雷走的路：從管口出去，在 jn 公尺內彎到「從潛艇往 dir 方向」的那條直線上，之後沿線直走。sample(s)＝跑了 s 公尺時的位置與方向
  G.course=(dir,tube,o=S)=>{const a=tube==='aft'?-1:1,hx=Math.cos(o.h)*a,hy=Math.sin(o.h)*a,p0={x:o.x+hx*48,y:o.y+hy*48},dx=Math.cos(dir),dy=Math.sin(dir),p2={x:o.x+dx*c.jn,y:o.y+dy*c.jn},d=Math.hypot(p2.x-p0.x,p2.y-p0.y)*.5,p1={x:p0.x+hx*d*.8,y:p0.y+hy*d*.8},P=[[0,p0.x,p0.y]];let l=0;for(let i=1;i<=16;i++){const t=i/16,u=1-t,x=u*u*p0.x+2*u*t*p1.x+t*t*p2.x,y=u*u*p0.y+2*u*t*p1.y+t*t*p2.y,q=P[i-1];l+=Math.hypot(x-q[1],y-q[2]);P.push([l,x,y])}
    return{dir,x0:o.x,y0:o.y,len:l,P,sample(s){if(s>=l)return{x:p2.x+dx*(s-l),y:p2.y+dy*(s-l),h:dir};let i=1;while(P[i][0]<s)i++;const A=P[i-1],B=P[i],k=(s-A[0])/(B[0]-A[0]||1);return{x:A[1]+(B[1]-A[1])*k,y:A[2]+(B[2]-A[2])*k,h:Math.atan2(B[2]-A[2],B[1]-A[1])}}}};
  // 這個方向由哪一頭射、轉幾度：ok＝射得到、fair＝45 度內不會偏
  G.tube=(dir,k)=>{const b=wrap(dir-S.h-(k==='aft'?Math.PI:0)),m=Math.abs(b),n=k==='aft'?S.aft:S.ammo;return{k,b,deg:m/Math.PI*180,ok:m<=c.gyro*Math.PI/180,fair:m<=c.gOK*Math.PI/180,n,rel:k==='aft'?S.relA:S.rel,sw:Math.max(0,S.sw[k]-G.t),kind:S.kind[k],need:Math.max(0,m*180/Math.PI-c.gyro)}};
  G.pick=dir=>{const a=G.tube(dir,'bow'),b=G.tube(dir,'aft'),q=[a,b].filter(z=>z.ok&&z.n>0&&z.sw<=0).sort((x,y)=>x.deg-y.deg);return q[0]?q[0].k:''};
  // 現在往 dir 射會怎樣：先看路上最先撞到誰；再算目標和這條線交會時差多少。目標用「你以為的」（est），其他船用實際位置
  G.lag=()=>Math.max(0,(S.z-18)/c.rise);G.predict=(dir,tube)=>{const k=tube||G.pick(dir)||'bow',home=S.kind[k]==='home',V=home?c.hV:VT,C_=G.course(dir,k),dx=Math.cos(dir),dy=Math.sin(dir),X=tgtOf(),E=G.est(),run_=d=>d>c.jn?C_.len+d-c.jn:d,one=(o,h0)=>{const half=h0+(home?c.hR*.6:0);const ch=Math.cos(o.h),sh=Math.sin(o.h),D_=dx*sh-dy*ch;if(Math.abs(D_)<.05)return null;const rx=o.x-S.x,ry=o.y-S.y,d=(rx*sh-ry*ch)/D_,u=(rx*dy-ry*dx)/D_;if(d<=20)return null;const v=o.v||0,tt=(d>c.jn?C_.len+d-c.jn:d*C_.len/c.jn)/V+G.lag()*.5,lx=u-v*tt;const ag=Math.abs(wrap(dir-o.h))*180/Math.PI;return{d,tt,lx,half,far:home&&run_(d)>c.hLife*c.hV*.95,ang:ag,deepA:ag>=c.deepA[0]&&ag<=c.deepA[1],hit:Math.abs(lx)<half&&!(home&&run_(d)>c.hLife*c.hV*.95),from:v>.3?(u-half)/v-tt:Math.abs(u)<half?0:1e9,to:v>.3?(u+half)/v-tt:1e9,run:d>c.jn?C_.len+d-c.jn:d}};
    const main=one(E,X===T?c.half:c.ddHalf);let way=null;for(const [i,o,h] of [[0,T,c.half],...D.map((d,j)=>[j+1,d,c.ddHalf])]){if(o===X||i&&!o.alive)continue;const q=one(i?ddHead(o):o,h);if(q&&q.hit&&(!main||!main.hit||q.tt<main.tt)&&(!way||q.tt<way.tt))way={...q,i}}return{main,way,k,C:C_,home}};
  // 命中機會（0–1）：把「聽／看得不夠準」「船路上會轉彎」「這一射會不會被發現而轉向」都算進去，只用玩家也知道的事。test/ctl_odds.js 用上萬次射擊對過
  G.odds=(dir,tube,o={})=>{const kb=tube||G.pick(dir)||'bow',T_=G.tube(dir,kb);if(!T_.ok)return 0;const home=T_.kind==='home',V=home?c.hV:VT,X=tgtOf(),dd=X!==T,half=(dd?c.ddHalf:c.half)*(o.half||1),E=G.est(),C_=G.course(dir,kb),k=(1-S.aim/100)**1.6,lag=G.lag(),rx=E.x-S.x,ry=E.y-S.y,tn=T.turning&&!T.stern,al=G.alarm<0&&S.susp+(S.z>=20?c.fireZ*(home?.4:1):c.fire)*1.1>=100,er=T_.fair?0:c.gEr*Math.PI/180*.5,
    tt0=Math.min(90,Math.hypot(rx,ry)/V),pT=T.stern?0:Math.min(.9,tt0/85),W=[];   // W：[幾秒後轉, 轉多少, 可能性]
    if(al)W.push([0,1,.5],[0,-1,.5]);else if(tn)for(const a of [-.3,-.15,0,.15,.3])W.push([0,a,.2]);else{W.push([1e9,0,1-pT]);for(const f of [.2,.6])for(const a of [-.3,-.1,.1,.3])W.push([tt0*f,a,pT/8])}
    const fo=dd&&X.mode==='esc'?X.s*1300:0;   // 護航艦守在翔鶴側面，翔鶴一轉它就跟著甩
    let sum=0;for(const s0 of [-1,1])for(const s1 of [-1,1])for(const e2 of [-.6,0,.6]){const h0=E.h+c.estH*k*s0*.78,v=E.v*(1+c.estV*k*s1*.78),r=1+c.estR*k*e2;for(const [t0,da,w] of W){let h=h0,x=S.x+rx*r,y=S.y+ry*r,bx=x+Math.sin(h)*fo,by=y-Math.cos(h)*fo,q=null,hit=0,px=0,py=0,ph=0,on=0;const h1=h0+da,sg=er?((s0+s1*.5)/1.5)*er:0;for(let t=0;t<(home?c.hLife:110);t+=.5){if(t>t0)h+=cl(h1-h,-.0145,.0145);{bx+=v*Math.cos(h)*.5;by+=v*Math.sin(h)*.5;x=bx-Math.sin(h)*fo;y=by+Math.cos(h)*fo}const d=V*Math.max(t*.5,t-lag*.5);if(!on){const z=C_.sample(d);px=z.x;py=z.y;ph=z.h;if(sg){px-=Math.sin(dir)*d*sg;py+=Math.cos(dir)*d*sg}}
        if(home&&d>c.hArm){const m=Math.hypot(x-px,y-py);if(on||m<c.hR*cl(v/11,0,1.2)*.95&&Math.abs(wrap(Math.atan2(y-py,x-px)-ph))<1.3){on=1;ph=wrap(ph+cl(wrap(Math.atan2(y-py,x-px)-ph),-.105,.105));px+=V*Math.cos(ph)*.5;py+=V*Math.sin(ph)*.5}if(m<half*.6){hit=1;break}}
        const ch=Math.cos(h),sh=Math.sin(h),ax=(px-x)*ch+(py-y)*sh,ay=(py-y)*ch-(px-x)*sh;if(q&&q[1]*ay<=0&&Math.abs(q[1]-ay)>1e-6){const u=q[0]+(ax-q[0])*(q[1]/(q[1]-ay));if(Math.abs(u)<half){hit=d>c.minR||home||S.unsafe?1:0;if(o.deep&&hit){const g=Math.abs(wrap(ph-h))*180/Math.PI;if(dd||d>c.deepR)hit=0;else hit=cl((g-c.deepA[0]+6)/12,0,1)*cl((c.deepA[1]+6-g)/12,0,1)}break}}if(q&&!on&&(px-x)*Math.cos(dir)+(py-y)*Math.sin(dir)>half+60)break;q=[ax,ay]}sum+=hit*w}}
    return sum/12*(home?.75*(1-c.hDec*.8):dd?.74:.93)};
  G.info=()=>{const X=tgtOf(),Q=G.est(),s=solve(S,Q);s.lead=Math.atan2(s.iy,s.ix);s.dd=X!==T;s.deepOK=!s.dd&&S.aim>=c.deepAim&&s.run<=c.deepR&&(s.run>=c.minR||S.unsafe)&&s.ang>=c.deepA[0]&&s.ang<=c.deepA[1];s.close=c.minR>=s.run;s.near=s.close&&!S.unsafe;s.bow=wrap(Math.atan2(s.iy,s.ix)-S.h);s.bowOK=L||Math.abs(s.bow)<=c.gyro*Math.PI/180;
    // 船頭、船尾各有一組魚雷管，各能射左右 gyro 度。tube＝現在能用哪一組；fix＝都對不上時，船要往哪轉幾度（選轉得少、而且有魚雷的那組）
    {const g=c.gyro*Math.PI/180,m=Math.abs(s.bow),sg=s.bow<0?-1:1;s.aftOK=!L&&m>=Math.PI-g;s.tube=s.bowOK&&S.ammo>0?'bow':s.aftOK&&S.aft>0?'aft':'';s.arc=s.bowOK||s.aftOK&&c.aft>0;const F=m-g,B=Math.PI-g-m,ub=S.ammo>0||S.aft<=0,ua=S.aft>0;s.fix=s.tube||s.arc&&!(ub&&ua)&&(s.bowOK?!ua:!ub)?null:ua&&(!ub||B<F)?{tube:'aft',dir:-sg,deg:Math.max(0,B)/Math.PI*180}:{tube:'bow',dir:sg,deg:Math.max(0,F)/Math.PI*180}}return s};   // bow＝船頭離射擊方向還差多少；魚雷出管後能轉的角度有限
  // 建議航向：h＝弧度；hold＝位置已經好，不用轉
  G.advise=()=>{if(G.alarm<0){const px=-Math.sin(T.h),py=Math.cos(T.h),off=(S.x-T.x)*px+(S.y-T.y)*py,al=(S.x-T.x)*Math.cos(T.h)+(S.y-T.y)*Math.sin(T.h),g=off>=0?1:-1,m=Math.abs(off);
      if(al<-250)return{k:'past',h:Math.atan2(T.y+T.v*Math.sin(T.h)*60-S.y,T.x+T.v*Math.cos(T.h)*60-S.x)};if(m>c.zHi)return{k:'in',h:Math.atan2(-g*py,-g*px)};if(m<c.zLo)return{k:'out',h:Math.atan2(g*py,g*px)};const q=G.info(),l0=Math.atan2(q.iy,q.ix),lead=Math.abs(q.bow)>1.9&&S.aft>0?wrap(l0+Math.PI):l0;return{k:'aim',h:lead,hold:Math.abs(wrap(lead-S.h))<.35}}   // 位置好了：船頭對準魚雷要去的方向
    let d=null,b=1e9;for(const q of D)if(q.alive){const r=Math.hypot(q.x-S.x,q.y-S.y);if(r<b){b=r;d=q}}return{k:'flee',h:d?Math.atan2(S.y-d.y,S.x-d.x):S.h,r:b}};
  G.step=inp=>{if(G.over)return;G.t+=DT;const t=G.t;
    // ---- 目標 ----
    if(t>T.next){T.next=t+U(Rn,70,100);T.crs=U(Rn,-c.zig,c.zig);if(T.stern)T.crs=T.h}
    if(G.alarm>=0&&!T.al){T.al=1;T.crs=T.h+(U(Re,0,1)<.5?-1:1)*1.0;T.next=t+60;if(T.stern)T.crs=T.h}
    nav(T,DT);if(T.hp<=0)T.v*=Math.exp(-.05*DT);else T.v+=(TV*(T.hp>85?1:T.bow?c.slowB:c.slow)-T.v)*.05*DT;T.x+=T.v*Math.cos(T.h)*DT;T.y+=T.v*Math.sin(T.h)*DT;T.turning=Math.abs(wrap(T.crs-T.h))>.02;
    const I=G.info(),near=G.near=Math.min(...D.map(d=>d.alive?Math.hypot(d.x-S.x,d.y-S.y):1e9));
    const A=(typeof inp==='function'?inp({t,S,T,D,rg:I.rg,run:I.run,ang:I.ang,deepOK:I.deepOK,bowOK:L||!!I.tube,near,alarm:G.alarm,shots:G.shots,torps:G.torps,c,drops:G.drops,G},Rb):inp)||{};
    // ---- 潛艇 ----
    if(!L&&A.tgt!==undefined&&A.tgt!==S.tgt&&(A.tgt===0||D[A.tgt-1].alive&&G.dds<c.ddMax)){const m=S.aims||(S.aims={});m[S.tgt]=[S.aim,t];S.tgt=A.tgt;const q=m[S.tgt];S.aim=q?Math.max(0,q[0]-(t-q[1])*c.aimDn):0}
    if(S.tgt&&tgtOf()===T){S.tgt=0;S.aim=0}
    if(A.kind){const k=A.kind;if(S.sw[k]<=t){const h_=S.kind[k]==='home';if(!h_&&S.home<=(S.kind[k==='bow'?'aft':'bow']==='home'?1:0))ev('nohome');else{S.kind[k]=h_?'str':'home';S.sw[k]=t+c.swT;ev('swap',{tube:k,kind:S.kind[k]})}}}
    if(A.unsafe!==undefined)S.unsafe=!!A.unsafe;S.thr=A.thr||S.thr;S.zt=A.z??S.zt;const sf0=S.z<ZS;const up=!!A.up&&S.z<20&&S.zt<20;if(up&&!S.up){S.upT=0;ev('up')}else if(!up&&S.up)ev('down');S.up=up?1:0;
    {const V=(sf0?SF:SP)[S.thr],v=S.lost.mid>t?Math.min(c.sealV,V):V;S.v+=(v-S.v)*(S.thr==='x'?c.brake:c.acc)*DT;if(S.thr==='x'&&S.v<.05)S.v=0}const h0=S.h,k=c.turn*(S.lost.stern>t?c.sealK:1)*Math.PI/180*DT*Math.max(c.tMin,Math.min(1,S.v/2.2));   // 停車也能慢慢原地轉（左右車葉一進一退）
    G.turnK=k/DT;
    if(A.rud!==undefined)S.h+=A.rud*k;else S.h+=cl(wrap((A.h??S.h)-S.h),-k,k);
    S.w=wrap(S.h-h0)/DT;{const f=DT/9;S.ax=(S.ax||0)+(S.v*Math.cos(S.h)-(S.ax||0))*f;S.ay=(S.ay||0)+(S.v*Math.sin(S.h)-(S.ay||0))*f}S.x+=S.v*Math.cos(S.h)*DT;S.y+=S.v*Math.sin(S.h)*DT;S.z+=cl(S.zt-S.z,-c.vz*DT,c.vz*DT);S.sf=S.z<ZS;if(S.sf!==sf0)ev(S.sf?'surf':'sub');
    const seen=S.up&&A.on!==false,tn=I.dd?false:T.turning;if(S.up)S.upT+=DT;
    if(seen){S.aim=Math.min(100,S.aim+(c.aimUp+(tn?-14:0))*DT);S.aim=Math.max(0,S.aim)}else if(!L&&S.sf)S.aim=Math.min(100,S.aim+(c.aimUp*.6+(tn?-9:0))*DT*(I.rg<4500?1:0));else if(!L){const r=I.rg<c.earR?1:0,g=r?c.earUp[S.thr]*(1.25-I.rg/c.earR*.7):-c.aimDn;S.aim=g>0?S.aim<c.earMax?Math.min(c.earMax,S.aim+(g+(tn?-9:0))*DT):S.aim-c.aimDn*DT:Math.max(0,S.aim+g*DT);S.aim=Math.max(0,S.aim)}else S.aim=Math.max(0,S.aim-(c.aimDn+(tn?2:0))*DT);
    if(G.alarm<0){const sm=c.sm||1;let q=S.up?(S.upT<c.look1?3:c.look2)*(near<c.near?2:1):S.z>=59?-c.deepQ:S.thr==='s'||S.thr==='x'?-c.quiet*1.3:S.thr==='m'?-c.quiet:0;if(S.thr==='f'&&near<2000)q=Math.max(q,0)+c.runQ;if(S.sf&&near<c.sfR)q=Math.max(q,c.sfSee*(1-near/c.sfR)*(S.thr==='x'?.7:S.thr==='f'?1.3:1));if(!D.some(d=>d.alive))q=-c.quiet;if(q>0)q*=sm;if(S.z>20&&t-lastF<c.fireT)q=Math.max(q,0);G.sq=q;S.susp=cl(S.susp+q*DT,0,100)}
    const rk=S.sf?c.sfRel:1;if(S.relA>0){S.relA-=DT*rk;if(S.relA<=0){S.aft=c.aft;ev('loaded',{aft:1})}}
    if(S.rel>0){S.rel-=DT*rk;if(S.rel<=0){S.ammo=c.tubes;ev('loaded')}}
    if(A.fire&&(S.up||!L)&&t-lastF>1.2){const dir=A.dir??I.lead,k=A.fire==='bow'||A.fire==='aft'?A.fire:G.pick(dir),q=k&&G.tube(dir,k);if(q&&q.ok&&q.n>0&&q.sw<=0){lastF=t;const home=S.kind[k]==='home';const af=k==='aft';if(af){S.aft--;if(S.aft===0)S.relA=c.reload}else{S.ammo--;if(S.ammo===0)S.rel=c.reload}G.shots++;if(G.tFire<0)G.tFire=t;
      const ov=Math.max(0,q.deg-c.gOK)/(c.gyro-c.gOK),e=ov*c.gEr*Math.PI/180*U(Rf,-1,1),C_=G.course(wrap(dir+e),k),pr=G.predict(dir,k),m=pr.main;
      const p={x:C_.P[0][1],y:C_.P[0][2],x0:C_.P[0][1],y0:C_.P[0][2],h:S.h+(af?Math.PI:0),dir:C_.dir,aimed:dir,C:C_,s:0,t0:t,tt:m?m.tt:60,deep:!!A.deep,unsafe:S.unsafe,dd:S.tgt,z:S.z,k,l:{},v:home?c.hV:VT,home,lag:G.lag()};if(home){p.deep=false;S.home--;S.kind[k]='str'}G.torps.push(p);ev('fire',{deep:p.deep,dd:!!S.tgt,aft:af,p});if(G.alarm<0)S.susp=cl(S.susp+(S.z>=20?c.fireZ*(home?.4:1):c.fire),0,100)}}
    if(!L&&A.decoy&&S.decoys>0&&t-lastDec>c.decCd){let d=null,m=1e9;for(const q of D)if(q.alive){const r=Math.hypot(q.x-S.x,q.y-S.y);if(r<m){m=r;d=q}}if(d){lastDec=t;S.decoys--;const e={x:S.x,y:S.y,z:S.z,t0:t,end:t+c.decT,d:d.i};G.decs.push(e);if(!d.cutP)d.dec=e;ev('decoy',{late:!!d.cutP||S.v>c.loud})}}
    if(G.alarm<0&&S.susp>=100){if(!G.shots)G.preFound=true;raise('seen',()=>[S.x+U(Re,-60,60),S.y+U(Re,-60,60)])}
    // ---- 損管：重擊後 1 秒跳出；另一艘已經回音停就等那輪投下。進水從跳出那一刻算 ----
    if(S.pend&&t>=S.pend.t&&!D.some(d=>d.alive&&d.cutP&&!d.dec)){const b=G.pop={z:S.pend.z,t,near,rl:D.reduce((a,d)=>a+(d.alive?Math.max(0,d.rounds):0),0),dead:G.dead>=0,hp:S.hp,ch:''};S.pend=null;G.pops.push(b);S.fl=c.fl;S.flEnd=t+c.flT;ev('flood',{z:b.z})}
    if(G.pop&&A.dc){const b=G.pop;b.ch=A.dc;G.pop=null;S.pump=0;if(A.dc==='pump')S.pump=t+c.pumpT;if(A.dc==='seal'){S.fl=0;S.pump=0;S.lost[b.z]=t+c.sealT}ev('dc',{ch:A.dc,z:b.z})}
    if(S.fl){S.hp-=S.fl*DT;G.cause='fl';if(t>=S.flEnd){S.fl=0;ev('dry',{})}}if(S.pump&&t>=S.pump){S.pump=0;if(S.fl){S.fl=0;ev('dry',{pump:1})}}
    for(const z in S.lost)if(S.lost[z]<=t){delete S.lost[z];ev('open',{z})}
    if(S.hp<=0){G.over='潛艇沉沒';G.byFl=G.cause==='fl';return}
    // ---- 魚雷 ----
    for(const p of G.torps){if(p.done)continue;p.s+=p.v*DT*(t-p.t0<p.lag?.5:1);
      if(p.home&&p.s>c.hArm){let b=null,m=1e9;const cand=[T,...D.filter(d=>d.alive),...(S.v>4&&p.s>300?[S]:[])];for(const o of cand){if(o===p.lost)continue;const q=Math.hypot(o.x-p.x,o.y-p.y),v=o.v||0,R_=c.hR*cl(v/11,0,1.2)*(o===S?.6:1);if(v<3||q>R_||Math.abs(wrap(Math.atan2(o.y-p.y,o.x-p.x)-p.h))>1.3)continue;if(q<m){m=q;b=o}}
        if(b&&!p.on){p.on=b;p.free=1;ev('home',{me:b===S,i:b===T?0:b===S?-1:b.i+1})}else if(b)p.on=b;
        if(p.on&&p.on!==S&&!p.dc&&m<230){p.dc=1;if(Rf()<c.hDec){p.lost=p.on;p.on=null;ev('foxer')}}
        if(p.free){if(b){const k=c.hT*Math.PI/180*DT;p.h=wrap(p.h+cl(wrap(Math.atan2(b.y-p.y,b.x-p.x)-p.h),-k,k))}p.x+=p.v*Math.cos(p.h)*DT;p.y+=p.v*Math.sin(p.h)*DT}else{const w=p.C.sample(p.s);p.x=w.x;p.y=w.y;p.h=w.h}
        if(p.on===S&&Math.hypot(p.x-S.x,p.y-S.y)<c.hW){p.done=1;S.hp-=c.hSelf;G.cause='self';ev('self',{r:0,dm:c.hSelf});continue}if(t-p.t0>c.hLife){p.done=1;ev('miss',{far:1});continue}}
      else{const w=p.C.sample(p.s);p.x=w.x;p.y=w.y;p.h=w.h}
      for(let i=0;i<=D.length&&!p.done;i++){const o=i?D[i-1]:T;if(i&&!o.alive)continue;const ch=Math.cos(o.h),sh=Math.sin(o.h),ax=(p.x-o.x)*ch+(p.y-o.y)*sh,ay=(p.y-o.y)*ch-(p.x-o.x)*sh,q=p.l[i];p.l[i]=[ax,ay];if(!q)continue;const half=i?c.ddHalf:c.half,B=c.bm[i?1:0];
        // 這一步的線段有沒有穿過船身（長條框）
        let hit=q[1]*ay<=0&&Math.abs(q[1]-ay)>1e-6?Math.abs(q[0]+(ax-q[0])*(q[1]/(q[1]-ay)))<half:Math.abs(ay)<B&&Math.abs(ax)<half&&Math.abs(Math.sin(p.h-o.h))<.2;if(!hit&&p.home&&p.on===o&&Math.hypot(Math.max(0,Math.abs(ax)-half),ay)<c.hW)hit=true;if(!hit){if(!p.home&&i===(p.dd||0)&&!p.miss&&q[1]*ay<=0){p.miss=1;ev('miss',{at:ax,dd:!!i})}continue}
        const at=cl(q[1]*ay<=0?q[0]+(ax-q[0])*(q[1]/((q[1]-ay)||1)):ax,-half,half),sd=q[1]>0?1:-1;if(p.s<(p.home?c.hArm:c.minR)&&!p.unsafe){p.done=1;ev('dud',{i});break}
        if(p.deep){const g=Math.abs(wrap(p.h-o.h)),an=Math.min(g,Math.PI)*180/Math.PI;if(i||p.s>c.deepR||an<c.deepA[0]||an>c.deepA[1]){if(!p.un||!p.un[i]){(p.un=p.un||{})[i]=1;p.miss=1;ev('under',{at,i,far:p.s>c.deepR})}continue}}
        p.done=p.hit=1;p.by=i;
        if(i){o.alive=false;o.mode='sunk';o.cutP=null;G.dds++;const z=D.find(d=>d.alive);if(z)z.rounds+=o.rounds>>1;o.rounds=0;ev('ddsunk',{i:o.i,at,sd,way:i!==p.dd,home:p.home})}
        else{if(p.deep){T.hp-=c.deep;G.deepHits++}else T.hp-=p.home?c.hDmg:Math.abs(at)<55?c.shallow:c.shEnd;T.hits.push({deep:p.deep?1:0,at,sd,t});if(!p.deep){if(at>=55)T.bow=1;if(at<=-55){T.stern=1;T.crs=T.h}}ev('hit',{deep:p.deep?1:0,at,sd,p,way:p.dd!==0})}
        near0(p,p.x,p.y);if(G.hitT<0)G.hitT=t;if(G.alarm<0)raise('hit',()=>[p.x0+U(Re,-120,120),p.y0+U(Re,-120,120)]);if(T.hp<=0&&G.dead<0){G.dead=t;ev('doomed')}}
      if(!p.done&&(!p.home&&t-p.t0>150||p.miss&&t-p.t0>p.tt+25))p.done=1}
    // ---- 驅逐艦 ----
    if(G.alarm>=0){let contact=false;const rounds=()=>D.every(d=>d.rounds<=0);
      for(const d of D){if(!d.alive){d.v*=.98;continue}
        if(d.dec&&(t>d.dec.end||S.v>c.loud)){d.dec=null;if(d.mode==='attack'&&!d.cutP){d.mode='search';d.sa=d.h;d.cd=8}}
        const E=d.dec,qx=E?E.x:S.x,qy=E?E.y:S.y,ex=qx-d.x,ey=qy-d.y,dr=Math.hypot(ex,ey),hear=E?1500:S.sf?4500:Math.max(S.pump?c.pumpR:0,c.sonar[S.thr]*(S.z>75?.8:1));
        // 浮在水面：看得到你，邊靠近邊開砲
        if(S.sf&&!E){if(d.mode==='rush')d.est=[S.x,S.y];if(dr<5000){contact=true;G.lp=[S.x,S.y]}if(dr<c.sfGun&&!c.tut){d.gun=(d.gun||0)+DT;if(d.gun>=c.sfT){d.gun=0;const hit=Rd()<c.sfP[1]-(c.sfP[1]-c.sfP[0])*dr/c.sfGun;if(hit){S.hp-=c.sfD;G.cause='gun'}ev('gun',{i:d.i,hit})}}}
        if(d.mode==='rush'){const gx=d.est[0]-d.x,gy=d.est[1]-d.y;if(Math.hypot(gx,gy)<200){d.mode='search';d.sa=U(Re,0,6.28);ev('search',{i:d.i})}d.h=Math.atan2(gy,gx);d.vv=c.ddV}
        if(d.mode==='search'){d.vv=8;d.sa+=.02*DT*3;d.h=d.sa;if(d.rounds>0&&dr<hear){if(!E){contact=true;G.lp=[S.x,S.y]}if(d.cd<=0&&!D.some(q=>q!==d&&q.mode==='attack')){d.mode='attack';d.vv=c.ddV;ev('attack',{i:d.i})}}
          else if(dr>300&&d.rounds>0){const Q=G.lp||d.est,g=Math.atan2(Q[1]-d.y+U(Re,-300,300),Q[0]-d.x+U(Re,-300,300));d.sa+=cl(wrap(g-d.sa),-.05*DT,.05*DT)}}
        if(d.mode==='attack'){if(!E||d.cutP)contact=true;if(!d.cutP&&!E)G.lp=[S.x,S.y];d.vv=c.ddV;
          if(!d.cutP){d.h=Math.atan2(ey,ex);if(dr>hear*1.4+100){d.mode='search';d.sa=d.h;d.cd=8;ev('lost',{i:d.i})}
            else if(dr<c.cut){const tL=dr/c.ddV,z=E?E.z:S.z,sv=E?0:S.v,sw=E?0:S.w,TT=tL+z/c.sink,pr=sv*TT,r=(G.dds?c.errLone:c.err)*Math.sqrt(Rd()),q=U(Rd,0,6.28);let ax=Math.cos(S.h)*pr,ay=Math.sin(S.h)*pr;if(Math.abs(sw)>.002){ax=sv/sw*(Math.sin(S.h+sw*TT)-Math.sin(S.h));ay=-sv/sw*(Math.cos(S.h+sw*TT)-Math.cos(S.h))}
              d.cutP=[qx+ax+r*Math.cos(q),qy+ay+r*Math.sin(q),Math.max(8,z+U(Rd,-6,6))];d.avg=[qx+(S.ax||0)*TT+r*Math.sin(q),qy+(S.ay||0)*TT-r*Math.cos(q)];d.cutT=t;d.tL=tL;d.two=!E&&S.v>c.loud;d.nr=d.two?c.rows:!L&&!E&&S.pump?c.rowsP:!L&&!E&&S.v>c.mid?c.rowsM:1;G.cutN++;ev('cut',{i:d.i,decoy:!!E,two:d.two})}}
          else if(t-d.cutT>=d.tL){const w=U(Rd,0,6.28),n=++grp;const mean=!L&&c.mean&&d.two;for(let j=0;j<d.nr;j++)for(let i=0;i<c.nCh;i++)G.drops.push({x:(mean&&j>=c.mj?d.avg[0]:d.cutP[0])+(i-2)*c.gap*Math.cos(w)-(d.nr===4?j%2-.5:d.nr===2&&!L?j-.5:j-(d.nr>2?1:0))*c.row*Math.sin(w),y:(mean&&j>=c.mj?d.avg[1]:d.cutP[1])+(i-2)*c.gap*Math.sin(w)+(d.nr===4?j%2-.5:d.nr===2&&!L?j-.5:j-(d.nr>2?1:0))*c.row*Math.cos(w),z:d.cutP[2],t0:t+(i-2)*1.2,t:t+d.cutP[2]/c.sink+(i-2)*1.2,g:n});
            d.rounds--;d.cutP=null;d.dec=null;d.mode='search';d.sa=d.h;d.cd=G.dds?c.cdLone:c.cd;ev('drop',{i:d.i,n:c.nCh*d.nr})}}
        d.cd-=DT;const v=d.vv||T.v;d.x+=(d.vv?v*Math.cos(d.h):v)*DT;d.y+=d.vv?v*Math.sin(d.h)*DT:0;d.v=v}
      if(contact||D.some(d=>d.mode==='rush'&&d.rounds))G.contactT=t;G.contact=contact;
      for(const q of G.drops){if(q.done||t<q.t)continue;q.done=1;const r=Math.hypot(q.x-S.x,q.y-S.y,q.z-S.z);let k=r<15?c.dmg[0]:r<30?c.dmg[1]:0;if(k&&S.z>75)k*=c.deepMul;const g=q.g,p0=pv[g]||0;let dm=0;if(k>p0){dm=k-p0;S.hp-=dm;G.cause='dc';pv[g]=k}if(c.dc&&!L&&k>=c.dmg[0]&&dm>0&&!S.pend&&!G.pop&&G.pops.length<c.dcMax&&S.hp<c.dcHp){const an=Math.abs(wrap(Math.atan2(q.y-S.y,q.x-S.x)-S.h));S.pend={t:t+1,z:an<1.047?'bow':an>2.094?'stern':'mid'}}ev('boom',{x:q.x,y:q.y,z:q.z,r,dm})}
      if(S.hp<=0&&!c.tut){G.over='潛艇沉沒';return}
      const spent=rounds(),cold=!c.tut&&t-G.contactT>c.lose;
      if(!G.drops.some(q=>!q.done)&&!D.some(d=>d.mode==='attack')&&(cold||spent&&!c.tut)&&!G.torps.some(p=>!p.done)){if(G.dead>=0){G.over='勝';G.escT=t;return}
        G.alarm=-1;G.re++;S.susp=40;T.al=0;G.lp=null;D.forEach(d=>{if(!d.alive)return;d.mode='esc';d.vv=0;d.dec=null;if(L)d.h=0;d.rounds=Math.max(d.rounds,1)});ev('clear')}}
    else if(!L)for(const d of D){if(!d.alive){d.v*=.98;continue}   // 護航：守在目標左右 1,300 公尺
      const gx=T.x-Math.sin(T.h)*d.s*1300-d.x,gy=T.y+Math.cos(T.h)*d.s*1300-d.y,vx=T.v*Math.cos(T.h)+gx*.05,vy=T.v*Math.sin(T.h)+gy*.05,v=Math.hypot(vx,vy),w=Math.min(v,c.ddV);d.h+=cl(wrap(Math.atan2(vy,vx)-d.h),-.05*DT,.05*DT);d.v=w;d.x+=w*Math.cos(d.h)*DT;d.y+=w*Math.sin(d.h)*DT}
    G.wall+=DT/G.fast();
    if(c.tut){if(S.hp<c.floor)S.hp=c.floor;if(t>=c.tEnd)G.over='教學逾時'}else if(T.x>4200&&G.dead<0)G.over='目標駛離';else if(t>=c.tEnd)G.over=G.dead>=0?'逾時':'目標駛離'};
  G.raise=raise;
  G.result=()=>({win:G.over==='勝',msg:G.over,t:G.t,wall:G.wall,shots:G.shots,deepHits:G.deepHits,preFound:G.preFound,tFire:G.tFire,hp:S.hp,rw:!!G.re,dds:G.dds,redraw,escT:G.escT,pops:G.pops,byFl:G.byFl,cause:G.cause,
    star:G.over==='勝'?[true,!G.preFound,G.shots<=3]:[false,false,false],stars:G.over==='勝'?1+(!G.preFound)+(G.shots<=3):0});
  return G}
export const play=(seed,bot,K,legacy)=>{const G=create({seed,K,legacy}),E={};while(!G.over)G.step((s,R)=>bot(s,E,R));return G.result()};

// 引導教學：每段一行字、只亮要用的鍵（key＝介面上的鍵名）。只看規則狀態，不碰畫面。回音停後急轉＋全速、沒被近距離炸到，才算學會
// 新操控的引導教學。U：畫面提供的狀態（I＝輸入、end()＝黃線歸哪一頭、ok()＝字是不是綠的、tv()＝在看魚雷嗎）
const TS={aft:['按「後方」，看黃線轉到船尾',['va']],bow:['再按「前方」。黃線＝魚雷會走的路',['vf']],look:['船在動，要瞄它前面：拖到藍色菱形，按「瞄這裡」',['aim','vt']],adj:['還沒變綠，重新對準菱形再瞄',['aim','vt','ts']],fire:['變綠了！按亮著的發射鍵',['fb','aim']],
  run:['射出去了！按「看魚雷」跟著看',['tv']],tv:['等它命中。「回潛艇」隨時能回來',['tv','gun']],
  dive:['被發現了！按「60」下潛',['dn','z60']],slow:['選「靜音」，聽回音：越密越近',['ts','tm','helm','auto']],cut:['回音停了！舵打到底，按「全速」',['helm','tf']],hold:['很好，繼續轉，炸彈正往下沉',['helm','tf']],done:['學會了！回音一停就急轉、開全速',[]]};
export function tutor(G,U){const S=G.S,T={k:'aft',tries:0,ok:false,text:'',keys:[],t0:0,cut:null,sec:0,re:0};const go=k=>{if(T.k!==k){T.k=k;T.t0=G.t;T.sec=0}};
  // 前兩步時間停住，瞄準時放慢，不催人
  T.rate=()=>G.alarm>=0?(T.k==='slow'&&S.z>50&&Math.hypot(G.D[0].x-S.x,G.D[0].y-S.y)>650?2.5:1):T.k==='aft'||T.k==='bow'?0:G.torps.some(p=>!p.done)?1.6:.4;
  T.update=()=>{const d=G.D[0];if(d.rounds<2&&!T.ok)d.rounds=2;const I=U.I;
    if(G.alarm<0){const fl=G.torps.some(p=>!p.done),am=I.set||I.lead;
      if(T.k==='aft'){if(am&&U.end()==='aft')go('bow')}else if(T.k==='bow'){if(am&&U.end()==='bow'){I.set=false;go('look');T.face=1}}
      else if(fl)go(U.tv()?'tv':'run');else{if((T.k==='run'||T.k==='tv')){I.set=I.lead=false;T.why='沒中';T.face=1}go(!am?'look':U.ok()?'fire':'adj');if(G.shots>=6)G.raise('seen',()=>[S.x,S.y]);else if(G.advise().k==='past'){const s=S.y>G.T.y?1:-1;G.T.x=S.x-1250;G.T.y=S.y-620*s;G.T.h=G.T.crs=0;S.h=Math.atan2(-620*s,420-1250);S.aim=0;I.set=I.lead=false;T.re++;T.why='翔鶴開走了，再來一次';T.face=1;go('look')}}}
    else{if(d.cutP&&T.cut===null&&T.last!==d.cutT){T.last=d.cutT;T.cut=d.cutT;T.turn=0;T.f=0;T.hp=S.hp;T.end=d.cutT+d.tL+S.z/G.c.sink+8;T.ph=S.h}
      if(['run','tv','look','adj','fire'].includes(T.k))T.why='';
      if(T.cut!==null&&G.t<T.end){T.turn+=wrap(S.h-T.ph);T.ph=S.h;if(S.thr==='f')T.f+=DT;go(Math.abs(T.turn)>.35&&S.thr==='f'?'hold':'cut')}
      else if(T.cut!==null){if(S.z>=40&&Math.abs(T.turn)>.6&&T.f>4&&T.hp-S.hp<G.c.dmg[0]-1){T.ok=true;go('done');G.over='學會'}else{T.tries++;T.why=S.z<40?'要先下潛到 60 公尺':Math.abs(T.turn)<=.6?'剛才轉得不夠':T.f<=4?'剛才沒開全速':'還是被炸到，早一點轉';go('slow')}T.cut=null}
      else if(T.cut===null&&!T.ok)go(S.z<40||S.up?'dive':'slow')}
    const q=TS[T.k];T.text=((T.k==='slow'||T.k==='look')&&T.why?T.why+'。':'')+q[0];T.keys=T.k==='fire'?[U.end()==='aft'?'fa':'fb','aim']:q[1];if(T.k==='adj'&&S.aim<70){T.text=S.thr==='s'?'還聽不清楚，等一下就會變綠':'還聽不清楚，按「靜音」等一下';T.keys=['ts','aim']}else if(T.k==='dive'&&S.zt>=40&&!S.up){T.text='下潛中…';T.keys=[]}else if(T.k==='slow'&&S.thr==='s'){T.text=(T.why?T.why+'。':'')+'聽著，等回音停…';T.keys=['helm']}T.stuck=T.tries>=3||T.re>=2||T.sec>60;return T};return T}
