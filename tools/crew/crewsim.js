/*==CREWSIM_BEGIN==*/
/* 船員行為模擬（純計算；Node、主執行緒、Web Worker 共用同一份）。輸入＝沉沒物理錄製 rec，輸出＝rec.crew（每 0.2 s 一筆，可拖時間軸、同種子必同結果）。
   甲板上：以船座標計算（跟著艦體走）；離艦後：物理世界座標。甲板地形用 0.5 m 高度圖 CREWH（tools/crew/bake_height.js）。
   流程：戰位／奔走 → 棄艦令（丟圓木、吊床、柔道墊）→ 往高處集合 → 坡度超過鞋底摩擦就抓欄杆或滑落（撞上砲塔、艦橋會停住）→ 翻覆時翻過欄杆爬上舷側、艦底 →
   跳海／墜海／被水沖走 → 沒入再浮起（或被捲走）→ 游離沉沒處 → 抓漂浮物、聚成一群。殉爆：近處的人直接消失在火光裡（不做血腥表現），較遠的被震飛。 */
function CREWSIM_INIT(YPH,CREWH){
'use strict';
var DDS=!!CREWH.dd,DT=.1,SDT=.2,N0=CREWH.n||(DDS?170:460),NF=CREWH.nf||(DDS?56:110),NTH=CREWH.nt||(DDS?18:46),TAIL=0,G=9.81,PI=Math.PI,abs=Math.abs,sqrt=Math.sqrt,min=Math.min,max=Math.max,sin=Math.sin,cos=Math.cos,hyp=Math.hypot;
// 動作編號（與 crew_body.js 的 CLIPS 同序）
var A={idle:0,walk:1,run:2,brace:3,sneak:4,crawl:5,slide:6,cling:7,tumble:8,jump:9,under:10,breast:11,tread:12,hold:13,heave:14,wave:15,wave2:16};
// 狀態
var S_DECK=0,S_SLIDE=1,S_WEDGE=2,S_CLING=3,S_HULL=4,S_HSLIDE=5,S_AIR=6,S_UNDER=7,S_SWIM=8,S_FLOAT=9,S_GONE=10,S_WAIT=11,S_DOWN=12;
var H=null,HZ=CREWH.NZ,HX=CREWH.NX,Z0=CREWH.z0,X0=CREWH.x0,CS=CREWH.cs,YD=null,o7=[0,0,0,0,0,0,0];
var CV=!!CREWH.cv||DDS,HLN=CREWH.hl||DDS&&58.6||(CV?128.4:130.5);   // v0.67：航母（飛行甲板；沒有主砲；CREWH.rle 壓縮格式）
function dec(){if(H)return;var i;if(CV){var rb=typeof atob==='function'?atob(CREWH.rle):Buffer.from(CREWH.rle,'base64').toString('latin1'),q=0,w=0,v,m;H=new Float32Array(HZ*HX);YD=new Float32Array(HZ);for(i=0;i<HZ;i++)YD[i]=YPH.stp(Z0+(i+.5)*CS,o7)[3];for(q=0;q<rb.length;q+=2){m=rb.charCodeAt(q);v=rb.charCodeAt(q+1);while(m--){var yd=DDS?YD[(w/HX)|0]:Z0+(((w/HX)|0)+.5)*CS<-112?12.4:15.4;H[w++]=v===0?-99:v<=120?yd-6+(v-1)*.1:yd+6+(v-121)*.3}}return}var b=typeof atob==='function'?atob(CREWH.b64):Buffer.from(CREWH.b64,'base64').toString('latin1'),n=HZ*HX,i,k,c;H=new Float32Array(n);YD=new Float32Array(HZ);
  for(i=0;i<HZ;i++){YD[i]=YPH.stp(Z0+(i+.5)*CS,o7)[3];for(k=0;k<HX;k++){c=b.charCodeAt(i*HX+k);H[i*HX+k]=c===0?-99:c<=120?YD[i]-1+(c-1)*.05:YD[i]+5+(c-121)*.3}}}
function hAt(x,z){var i=Math.floor((z-Z0)/CS),k=Math.floor((x-X0)/CS);return i<0||k<0||i>=HZ||k>=HX?-99:H[i*HX+k]}
var OV=null;function ovAt(x,z){if(!OV)OV=typeof atob==='function'?atob(CREWH.ov||''):Buffer.from(CREWH.ov||'','base64').toString('latin1');var i=Math.floor((z-Z0)/CS),k=Math.floor((x-X0)/CS);if(i<0||k<0||i>=HZ||k>=HX)return 0;var n=i*HX+k;return OV.charCodeAt(n>>3)>>(n&7)&1}
function rng(s){return function(){s=s+0x6D2B79F5|0;var t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
// 舷側剖面折線：u=7 舷側甲板邊 → 0 龍骨平底外緣 → −1 中線
function sect(z,sg,u,o){var MD=YPH.model(),NV=16,i=0,NS=MD.NS;while(i<NS-1&&MD.E[i+1]<z)i++;var b=i*NV;if(u<0){o[0]=sg*MD.PX[b]*(1+u);o[1]=MD.PY[b];o[2]=0;o[3]=-1;o[4]=max(.5,MD.PX[b]);return o}
  var k=min(6,Math.floor(u)),f=u-k,xa=MD.PX[b+k],xb=MD.PX[b+k+1],ya=MD.PY[b+k],yb=MD.PY[b+k+1],dx=(CV&&k===6?max(xb,YPH.stp(z,o7)[1]):xb)-xa,dy=yb-ya,l=sqrt(dx*dx+dy*dy)||.1;o[0]=sg*(xa+dx*f);o[1]=ya+dy*f;o[2]=sg*dy/l;o[3]=-dx/l;o[4]=l;return o}
/* 艦砲甩動：傾斜後旋回／俯仰機構失力，砲塔重心在砲管側 → 往低舷轉、撞止檔回彈；砲管過了摩擦門檻後順著重力垂下或（翻覆後）揚到最大仰角。
   mt＝[{x,z,a(初始方位，0＝朝艦艏),e(初始仰角),k:0 主砲 1 副砲 2 高角砲 3 機砲,lim}]；回傳 {n,dt,nT,A(方位增量),E(仰角),hit:[[t,i,強度]]} */
var GK=[[.34,.10,.36,.55],[.62,.15,.33,.8],[1.15,.3,.29,1.1],[2.1,.45,.23,0]];
function guns(rec,mt){var n=mt.length,nT=Math.floor(rec.dur/DT)+1,o={n:n,dt:DT,nT:nT,A:new Float32Array(nT*n),E:new Float32Array(nT*n),W:new Float32Array(nT*n),hit:[]},m=new Float64Array(16),R=rng(rec.seed*31+5),i,f,q,a=[],w=[],e=[],we=[],mv=[],fs=[],re=[];
  for(i=0;i<n;i++){a.push(0);w.push(0);e.push(mt[i].e||0);we.push(0);mv.push(0);fs.push(GK[mt[i].k][2]*(.85+.3*R()));re.push(.4+.2*R())}
  var B=[];for(i=0;i<rec.nb;i++)if(rec.bodies[i]&&rec.bodies[i].kind!=='turret')B.push(rec.bodies[i]);
  for(f=0;f<nT;f++){var t=f*DT;for(q=0;q<B.length;q++){var b=B[q];if(!(t>=b.t0-1e-6&&(b.t1<0||t<b.t1)))continue;YPH.sample(rec,b.id,t,m);var Ux=m[1],Uy=m[5],Uz=m[9];
      for(i=0;i<n;i++){var M=mt[i];if(M.z<b.z0||M.z>b.z1)continue;var k=GK[M.k],aa=M.a+a[i],sa=sin(aa),ca=cos(aa),tq=Ux*ca-Uz*sa;
        for(var ss=0;ss<2;ss++){if(!mv[i]){if(abs(tq)>fs[i])mv[i]=1;else break}var ac=k[0]*tq-(w[i]>0?1:w[i]<0?-1:(tq>0?1:-1))*k[0]*fs[i]*.32-k[1]*w[i];w[i]+=ac*DT/2;a[i]+=w[i]*DT/2;
          if(abs(a[i])>M.lim){a[i]=M.lim*(a[i]>0?1:-1);if(abs(w[i])>.06)o.hit.push([+t.toFixed(2),i,abs(w[i])]);w[i]*=-.22}
          if(abs(w[i])<.004&&abs(tq)<fs[i]*.6){w[i]=0;mv[i]=0}}
        if(k[3]>0){if(Uy<cos(re[i])){var gh=-Ux*-sa-Uz*-ca,te=-gh*sin(e[i])-Uy*cos(e[i]);we[i]+=(k[3]*te-.5*we[i])*DT;if(abs(te)<.1)we[i]*=.8;e[i]+=we[i]*DT}else we[i]=0;if(e[i]<-.087){e[i]=max(-.087,min(e[i],-.087));we[i]*=-.2}if(e[i]>.78){e[i]=.78;we[i]*=-.2}}
        o.A[f*n+i]=a[i];o.E[f*n+i]=e[i];o.W[f*n+i]=w[i]}}
    if(f)for(i=0;i<n;i++)if(o.A[f*n+i]===0&&a[i]!==0){o.A[f*n+i]=a[i];o.E[f*n+i]=e[i]}}
  return o}
var MAIN5=[{x:0,y:6.85,z:-49.8,a:0,k:0,lim:2.6},{x:0,y:9.8,z:-27.2,a:0,k:0,lim:2.35},{x:0,y:8.9,z:63,a:PI,k:0,lim:2.6},{x:0,y:14,z:-12.7,a:0,k:1,lim:2.1},{x:0,y:13.4,z:49,a:PI,k:1,lim:2.1}];
function main5(rec){return CV?[]:MAIN5.map(function(q,i){var t0=rec.tr0||[];return {x:q.x,y:q.y,z:q.z,a:q.a+(t0[i*2]||0),e:t0[i*2+1]||0,k:q.k,lim:q.lim}})}
function begin(rec,opt){dec();opt=opt||{};var N=opt.n||N0,R=rng((rec.seed|0)*7919+13),nT=Math.floor(rec.dur/SDT)+1,i,j,k,g6=new Float32Array(6);
  var c={ver:1,n:N,nf:NF,dt:SDT,nT:nT,P:new Float32Array(nT*N*3),Q:new Int16Array(nT*N*4),C:new Uint8Array(nT*N*4),FP:new Float32Array(nT*NF*3),fl:[],sp:[],swp:[],tAb:1e9,look:new Uint8Array(N*4),stat:{}};
  // 棄艦令：最後一次「傾斜不再恢復」之前幾秒
  var nq=Math.floor(rec.dur*2),bad=-1;for(i=nq;i>=0;i--){YPH.glob(rec,i*.5,g6);if(max(abs(g6[0])/13,abs(g6[1])/7,g6[2]/9)<1){bad=i;break}}
  var tAb=bad>=nq-2?1e9:max(0,(bad+1)*.5-14);for(i=0;i<rec.ev.length;i++){var e0=rec.ev[i];if(tAb<1e8&&(e0.type==='split'||e0.type==='mag'))tAb=min(tAb,max(0,e0.t-10))}c.tAb=tAb;
  var tBatt=0;
  // 剛體
  var BO=[];for(i=0;i<rec.nb;i++){var B=rec.bodies[i];if(B&&B.kind!=='turret')BO.push({id:i,z0:B.z0,z1:B.z1,t0:B.t0,t1:B.t1,m:new Float64Array(16),p:new Float64Array(16),on:false})}
  // 沉沒點
  var SK=[];for(i=0;i<rec.ev.length;i++){var e=rec.ev[i];if(e.type==='submerged'&&e.p)SK.push({t:e.t,x:e.p[0],z:e.p[2],r:min(60,max(18,e.r||30))})}
  var EV=rec.ev.filter(function(e){return /^(mag|hit|keelBlast|crackStart|split|breakDone|impact)$/.test(e.type)}),ei=0;
  // ---- 人 ----
  var F=function(){return new Float32Array(N)},x=F(),y=F(),z=F(),vx=F(),vy=F(),vz=F(),fx=F(),fz=F(),ux=F(),uy=F(),uz=F(),hx=F(),hz=F(),tS=F(),tm=F(),mu=F(),nerve=F(),holdA=F(),holdT=F(),gx=F(),gz=F(),ph=F(),uu=F(),gunr=F(),sd=F(),wrk=F(),wx=F(),wz=F(),spN=F(),bk=F(),dl=F();
  var st=new Uint8Array(N),cl=new Uint8Array(N),fate=new Uint8Array(N),fi=new Int16Array(N).fill(-1),stuck=new Uint8Array(N),bq=new Float32Array(N*4);
  function flat(X,Z,r){var h=hAt(X,Z);if(h<-50)return false;var q;for(q=0;q<8;q++){var a=q*PI/4,h2=hAt(X+cos(a)*r,Z+sin(a)*r);if(h2<-50||abs(h2-h)>.35)return false}return true}
  function deckish(X,Z){var h=hAt(X,Z),d=YD[max(0,min(HZ-1,Math.floor((Z-Z0)/CS)))];return h-d<1}
  function roof(X,Z){var T=YPH.TUR;if(CREWH.av)for(var a=0;a<CREWH.av.length;a++)if(hyp(X-CREWH.av[a][0],Z-CREWH.av[a][1])<5.5)return true;for(var q=0;q<T.length;q++)if(hyp(X-T[q][2-1],Z-T[q][3])<T[q][5]+5&&!deckish(X,Z))return true;return false}
  for(i=0;i<N;i++){var kind=i%10,ok=0,t=0,X=0,Z=0;   // 0–5 主甲板、6–8 上層結構、9 稍後從艙口出來
    for(t=0;t<400&&!ok;t++){Z=kind<6||kind===9?-112+R()*234:-6+R()*46;X=(R()-.5)*(kind<6||kind===9?38:26);if(CV){if(DDS){Z=(CREWH.zr?CREWH.zr[0]:-57)+R()*(CREWH.zr?CREWH.zr[1]:114);X=(R()-.5)*(CREWH.xw||11)}else{Z=kind>5&&kind<9?-108+R()*225:-126+R()*250;X=(R()-.5)*(kind>5&&kind<9?37:29)}if(!flat(X,Z,DDS?.45:.6)||roof(X,Z))continue;if(kind>5&&kind<9&&t<250&&hAt(X,Z)>YD[Math.floor((Z-Z0)/CS)]-1.2)continue;ok=1;break}if(!flat(X,Z,.8)||roof(X,Z))continue;var dk=deckish(X,Z);if((kind<6||kind===9)!==dk)continue;
      if(kind===9&&!(abs(Z)<62))continue;ok=1}
    if(i%14===3&&!CV){for(t=0;t<200;t++){var q1=i%28===3?0:2,ra=9+R()*13,an=(q1?0:PI)+(R()-.5)*2.6,X1=sin(an)*ra,Z1=[-49.8,0,63][q1]+cos(an)*ra;if(!flat(X1,Z1,.6)||!deckish(X1,Z1))continue;X=X1;Z=Z1;gunr[i]=1;break}}
    x[i]=X;z[i]=Z;y[i]=hAt(X,Z);var a=R()*6.283;fx[i]=sin(a);fz[i]=cos(a);uy[i]=1;hx[i]=X;hz[i]=Z;gx[i]=X;gz[i]=Z;ph[i]=R();mu[i]=(25+R()*15)*PI/180;nerve[i]=R();holdA[i]=(52+R()*42)*PI/180;holdT[i]=6+R()*R()*60;spN[i]=.85+R()*.4;dl[i]=R();
    st[i]=S_DECK;wrk[i]=R()*6;c.look[i*4]=R()*256;c.look[i*4+1]=R()*256;c.look[i*4+2]=(R()<.62?1:0)|(R()<.38?2:0)|(R()<.3?4:0);c.look[i*4+3]=R()*256;   // 旗標：1 鐵帽、2 救生衣、4 白色作業服
    if(kind===9){st[i]=S_WAIT;tm[i]=tAb>1e8?R()*rec.dur*.6:max(0,tAb-6+R()*34)}bq[i*4+3]=1}
  // ---- 漂浮物：0 圓木 1 吊床捲 2 柔道墊 3 木箱 4 救生圈 5 油桶 6 木板 ----
  var FL=[],fy=[];for(j=0;j<NF;j++){var thr=j<NTH,ty=thr?[0,1,2,1,0,2,4][Math.floor(R()*7)]:[6,3,5,6,0,1,6][Math.floor(R()*7)],f={ty:ty,s:.8+R()*.5,ry:R()*6.28,t0:1e9,src:thr?0:1,cap:ty===0?4:ty===4?2:ty===1?1:ty===6?3:2,n:0,vx:0,vy:0,vz:0,x:0,y:-99,z:0,st:0,L:ty===0?4.2:ty===6?3:ty===2?1.9:ty===1?1.6:1,who:-1};
    if(!thr&&SK.length){var s0=SK[Math.floor(R()*SK.length)];f.t0=s0.t+1+R()*9;var a0=R()*6.283,d0=sqrt(R())*max(26,s0.r*1.2);f.x=s0.x+cos(a0)*d0;f.z=s0.z+sin(a0)*d0}FL.push(f);c.fl.push({ty:ty,s:f.s,ry:f.ry})}
  var nThr=0;
  var sc=[0,0,0,0,0],sc2=[0,0,0,0,0],T3=[0,0,0],wd={x:-1.2,z:.5};
  function bodyAt(Z){for(var q=0;q<BO.length;q++){var b=BO[q];if(b.on&&Z>=b.z0-.01&&Z<=b.z1+.01)return b}return null}
  function L2W(m,X,Y,Z){T3[0]=m[0]*X+m[4]*Y+m[8]*Z+m[12];T3[1]=m[1]*X+m[5]*Y+m[9]*Z+m[13];T3[2]=m[2]*X+m[6]*Y+m[10]*Z+m[14]}
  function W2L(m,X,Y,Z){X-=m[12];Y-=m[13];Z-=m[14];T3[0]=m[0]*X+m[1]*Y+m[2]*Z;T3[1]=m[4]*X+m[5]*Y+m[6]*Z;T3[2]=m[8]*X+m[9]*Y+m[10]*Z}
  function vPt(b,X,Y,Z){L2W(b.p,X,Y,Z);var a=T3[0],e=T3[1],f=T3[2];L2W(b.m,X,Y,Z);wx0=(T3[0]-a)/DT;wy0=(T3[1]-e)/DT;wz0=(T3[2]-f)/DT}var wx0=0,wy0=0,wz0=0;
  function setS(i,s){st[i]=s;tS[i]=0;stuck[i]=0}
  function detach(i,b,ax,ay,az,clip){vPt(b,x[i],y[i],z[i]);var X=T3[0],Y=T3[1],Zz=T3[2];x[i]=X;y[i]=Y;z[i]=Zz;vx[i]=wx0+ax;vy[i]=wy0+ay;vz[i]=wz0+az;cl[i]=clip;bk[i]=(R()-.5)*(clip===A.tumble?5:.5);setS(i,S_AIR)}
  function toWater(i,b,X,Y,Zz,v){x[i]=X;y[i]=-.2;z[i]=Zz;vx[i]=vy[i]=vz[i]=0;c.sp.push([+tt.toFixed(2),X,Zz,v,i]);
    var lost=v>17?min(.92,(v-17)/11):v>10?.12:.05;if(fate[i]===2)lost=0;fate[i]=R()<lost?1:0;vy[i]=-min(9,v*.55);setS(i,S_UNDER);cl[i]=A.under;tm[i]=0}
  function washOff(i,b){L2W(b.m,x[i],y[i],z[i]);var X=T3[0],Zz=T3[2];vPt(b,x[i],y[i],z[i]);var dn=-wy0;x[i]=X;z[i]=Zz;fate[i]=dn>2.5&&R()<.3?1:0;if(dn>2.2||R()<.35){y[i]=-.4;vy[i]=-min(3,dn*.6+.6);setS(i,S_UNDER);cl[i]=A.under}else{y[i]=0;setS(i,S_SWIM);cl[i]=A.tread}
    c.sp.push([+tt.toFixed(2),X,Zz,min(5,2+dn),i]);swimInit(i)}
  function swimInit(i){var bx=0,bz=0,bd=1e9,q;for(q=0;q<BO.length;q++){var b=BO[q];if(!b.on)continue;var m=b.m,cz=(b.z0+b.z1)/2,X=m[8]*cz+m[12],Zz=m[10]*cz+m[14],d=hyp(x[i]-X,z[i]-Zz);if(d<bd){bd=d;bx=X;bz=Zz}}
    var dx=x[i]-bx,dz=z[i]-bz,l=hyp(dx,dz)||1,a=Math.atan2(dx,dz)+(R()-.5)*1.1;wx[i]=sin(a);wz[i]=cos(a);tm[i]=55+R()*70}
  function face(i,X,Z,r){var l=hyp(X,Z);if(l<1e-5)return;X/=l;Z/=l;fx[i]+=(X-fx[i])*r;fz[i]+=(Z-fz[i])*r;l=hyp(fx[i],fz[i])||1;fx[i]/=l;fz[i]/=l}
  // 走一步（避障）：回傳 0＝走動、1＝卡住、2＝前面是落差
  function walk(i,dx,dz,sp){var l=hyp(dx,dz);if(l<.05)return 1;dx/=l;dz/=l;var s=sp*DT,h0=y[i],q,drop=0;for(q=0;q<7;q++){var a=[0,.5,-.5,1,-1,1.7,-1.7][q]*(dl[i]<.5?1:-1),X=dx*cos(a)-dz*sin(a),Z=dx*sin(a)+dz*cos(a),nx=x[i]+X*s,nz=z[i]+Z*s,h=hAt(nx+X*.35,nz+Z*.35),hh=hAt(nx,nz);
      if(h<-50||hh<-50){drop=2;continue}if(h-h0>.6||hh-h0>.6)continue;if(h-h0<-.9){drop=2;if(q===0&&deckish(nx,nz)===false)continue;continue}x[i]=nx;z[i]=nz;y[i]+=(hh-y[i])*.6;face(i,X,Z,.35);return 0}return drop||1}
  var tt=0,step=0,nS=Math.floor(rec.dur/DT)+1,nearHull=[0,0];
  function poses(){for(var q=0;q<BO.length;q++){var b=BO[q],was=b.on;b.on=tt>=b.t0-1e-6&&(b.t1<0||tt<b.t1);if(!b.on)continue;if(was){for(var w=0;w<16;w++)b.p[w]=b.m[w]}YPH.sample(rec,b.id,tt,b.m);if(!was){YPH.sample(rec,b.id,max(0,tt-DT),b.p)}}}
  function out(f){var o,i,k,X,Y,Zq,b;for(i=0;i<N;i++){o=f*N+i;c.P[o*3]=x[i];c.P[o*3+1]=y[i];c.P[o*3+2]=z[i];var s=st[i],att=s<=S_HSLIDE||s===S_DOWN,vis=s!==S_GONE&&s!==S_WAIT;
      // 朝向：直立軸 u、面向 f（世界）；翻滾用四元數
      var qx,qy,qz,qw;if(s===S_AIR&&cl[i]===A.tumble||s===S_UNDER&&bq[i*4+3]!==1){qx=bq[i*4];qy=bq[i*4+1];qz=bq[i*4+2];qw=bq[i*4+3]}
      else{var Ux=ux[i],Uy=uy[i],Uz=uz[i],l=sqrt(Ux*Ux+Uy*Uy+Uz*Uz)||1;Ux/=l;Uy/=l;Uz/=l;var fX=fx[i],fY=bk[i]*0,fZ=fz[i];if(att&&(s===S_CLING||s===S_SLIDE)){fX=hx[i];fY=dY[i];fZ=hz[i]}
        // z 軸＝−面向（去掉沿 u 的分量）
        var zx=-fX,zy=-fY,zz=-fZ,d=zx*Ux+zy*Uy+zz*Uz;zx-=d*Ux;zy-=d*Uy;zz-=d*Uz;l=sqrt(zx*zx+zy*zy+zz*zz);if(l<1e-3){zx=1;zy=0;zz=0;d=Ux;zx-=d*Ux;zy-=d*Uy;zz-=d*Uz;l=sqrt(zx*zx+zy*zy+zz*zz)||1}zx/=l;zy/=l;zz/=l;
        var xx=Uy*zz-Uz*zy,xy=Uz*zx-Ux*zz,xz=Ux*zy-Uy*zx,tr=xx+Uy+zz,q4;
        if(tr>0){q4=sqrt(tr+1)*2;qw=q4/4;qx=(Uz-zy)/q4;qy=(zx-xz)/q4;qz=(xy-Ux)/q4}else if(xx>Uy&&xx>zz){q4=sqrt(1+xx-Uy-zz)*2;qw=(Uz-zy)/q4;qx=q4/4;qy=(Ux+xy)/q4;qz=(zx+xz)/q4}
        else if(Uy>zz){q4=sqrt(1+Uy-xx-zz)*2;qw=(zx-xz)/q4;qx=(Ux+xy)/q4;qy=q4/4;qz=(zy+Uz)/q4}else{q4=sqrt(1+zz-xx-Uy)*2;qw=(xy-Ux)/q4;qx=(zx+xz)/q4;qy=(zy+Uz)/q4;qz=q4/4}
        bq[i*4]=qx;bq[i*4+1]=qy;bq[i*4+2]=qz;if(s!==S_UNDER)bq[i*4+3]=qw}
      c.Q[o*4]=qx*32767;c.Q[o*4+1]=qy*32767;c.Q[o*4+2]=qz*32767;c.Q[o*4+3]=qw*32767;
      b=att?bodyAt(z[i]):null;c.C[o*4]=cl[i];c.C[o*4+1]=(ph[i]-Math.floor(ph[i]))*255.9;c.C[o*4+2]=(att?1:0)|(vis?2:0)|(s===S_SWIM||s===S_FLOAT?4:0)|(oil[i]>.5?8:0)|(wet[i]?16:0)|(s===S_UNDER&&y[i]<0?32:0);c.C[o*4+3]=b?b.id:255}
    for(k=0;k<NF;k++){o=(f*NF+k)*3;var fl=FL[k];c.FP[o]=fl.x;c.FP[o+1]=fl.st?fl.y:-99;c.FP[o+2]=fl.z}}
  var dY=F(),oil=F(),wet=new Uint8Array(N);
  // 主砲甩動時砲管（離甲板 1–2 m）掃過甲板：來不及趴下的人被掃飛
  var M5=main5(rec);rec.gun=guns(rec,M5);
  function sweep(){if(CV)return;var g=rec.gun,f=min(g.nT-1,step),q,i;for(q=0;q<3;q++){var w=g.W[f*5+q];if(abs(w)<.09)continue;var a=M5[q].a+g.A[f*5+q],dx=-sin(a),dz=-cos(a),by=M5[q].y+2;for(i=0;i<N;i++){var s=st[i];if(s>S_CLING)continue;var X=x[i]-M5[q].x,Z=z[i]-M5[q].z,al=X*dx+Z*dz,la=X*dz-Z*dx;var rear=al<-6&&al>-11&&abs(la)<6.4;if(!rear&&(al<8||al>23.5||abs(la)>4.4))continue;var bh=rear?M5[q].y+.3:by+sin(g.E[f*5+q])*(al-2);if(y[i]+1.62<bh-(rear?0:.3)||y[i]>bh+(rear?3:.3))continue;
        if(!duck[i]){duck[i]=R()<.35?1:2}if(duck[i]===1){if(s===S_DECK){cl[i]=A.brace;wrk[i]=-.6}continue}var v=max(2.2,abs(w)*abs(al)*1.1),sg=w>0?1:-1,b=bodyAt(z[i]);if(!b)continue;var tx=-cos(a)*sg*v,tz=sin(a)*sg*v,m=b.m;c.stat.sweep=(c.stat.sweep||0)+1;c.swp.push([+tt.toFixed(2),q]);if(rear)sg=-sg;detach(i,b,m[0]*tx+m[8]*tz+m[4]*2,m[1]*tx+m[9]*tz+2,m[2]*tx+m[10]*tz+m[6]*2,A.tumble);duck[i]=0}}}
  var duck=new Uint8Array(N);
  function hitEv(e){var i,p=e.p||[0,0,0],rk=e.type==='mag'?1:0,b,d;for(i=0;i<N;i++){var s=st[i];if(s===S_GONE||s===S_WAIT&&!rk)continue;var att=s<=S_HSLIDE||s===S_DOWN,X=x[i],Y=y[i],Zz=z[i];if(att){b=bodyAt(z[i]);if(!b)continue;L2W(b.m,x[i],y[i],z[i]);X=T3[0];Y=T3[1];Zz=T3[2]}
      d=hyp(X-p[0],Y-p[1],Zz-p[2]);
      if(rk&&CV)d*=Math.cbrt(245/(e.yield||60));
      if(rk){if(d<(att?62:75)||s===S_WAIT&&d<90){setS(i,S_GONE);continue}if(d<210&&s!==S_WAIT){if(att&&R()<1.25-d/210){b=bodyAt(z[i]);var kx=(X-p[0])/d,kz=(Zz-p[2])/d,v=(8+R()*12)*(1.15-d/230);detach(i,b,kx*v,5+R()*v*.7,kz*v,A.tumble)}else if(!att){if(R()<.35*(1-d/210)){fate[i]=1;setS(i,S_UNDER);cl[i]=A.under;vy[i]=-1.5}else if(s===S_UNDER){fate[i]=2;vy[i]=4}}}}   // 水下的人被爆炸推回水面（吉田滿證言）
      else if(e.type==='hit'||e.type==='keelBlast'){var up=e.type==='keelBlast'||/bomb|agm/.test(e.w||'');if(att&&s===S_DECK){if(d<(up?14:6)&&R()<.5){b=bodyAt(z[i]);var l=hyp(X-p[0],Zz-p[2])||1;detach(i,b,(X-p[0])/l*(4+R()*5),4+R()*5,(Zz-p[2])/l*(4+R()*5),A.tumble)}else if(d<70){cl[i]=A.brace;wrk[i]=-(1.5+R()*3)}}}
      else if(att&&e.z!=null&&abs(z[i]-e.z)<7&&(e.type==='split')){b=bodyAt(z[i]);if(b)detach(i,b,(R()-.5)*3,1.5+R()*2,(R()-.5)*3,A.tumble)}
      else if(att&&s===S_DECK&&e.type==='crackStart'){cl[i]=A.brace;wrk[i]=-(1+R()*2)}}}
  // 高舷方向與集合方向（船座標）
  function stepOne(){tt=step*DT;poses();while(ei<EV.length&&EV[ei].t<=tt)hitEv(EV[ei++]);var ab=tt>=tAb,i,b,m,s;
    for(i=0;i<N;i++){s=st[i];if(s===S_GONE)continue;tS[i]+=DT;
      if(s===S_WAIT){if(tt>=tm[i]){b=bodyAt(z[i]);if(!b){setS(i,S_GONE);continue}L2W(b.m,x[i],y[i],z[i]);if(T3[1]<1.5||b.m[5]<.8){setS(i,S_GONE);continue}setS(i,S_DECK)}else continue;s=S_DECK}
      if(s<=S_HSLIDE||s===S_DOWN){b=bodyAt(z[i]);if(!b){setS(i,S_GONE);continue}m=b.m;var Ux=m[1],Uy=m[5],Uz=m[9],wyy=Ux*x[i]+Uy*y[i]+Uz*z[i]+m[13],th=Math.acos(max(-1,min(1,Uy))),dxn=-Ux,dzn=-Uz,dl0=hyp(dxn,dzn)||1e-6;   // 下坡方向（船座標，甲板面內）
        if(wyy<-.35){wet[i]=1;washOff(i,b);continue}
        if(s===S_DECK){ux[i]=0;uy[i]=1;uz[i]=0;deck(i,b,m,Ux,Uy,Uz,th,dxn/dl0,dzn/dl0,wyy,ab)}
        else if(s===S_DOWN){y[i]-=1.4*DT;ph[i]+=.12;cl[i]=A.crawl;var hd=hAt(x[i],z[i]);if(y[i]<=hd+.05){y[i]=hd;setS(i,S_DECK)}}
        else if(s===S_SLIDE){slide(i,b,m,Ux,Uy,Uz,th,dxn/dl0,dzn/dl0)}
        else if(s===S_WEDGE){cl[i]=A.brace;ux[i]=0;uy[i]=1;uz[i]=0;var hq=hAt(x[i]+dxn/dl0*.9,z[i]+dzn/dl0*.9);if(th<mu[i]-.05)setS(i,S_DECK);else if(!(hq-y[i]>.6)){vx[i]=vz[i]=0;setS(i,S_SLIDE)}else if(th>1.75)detach(i,b,0,0,0,A.tumble)}
        else if(s===S_CLING){cling(i,b,m,Ux,Uy,Uz,th,dxn/dl0,dzn/dl0)}
        else hull(i,b,m,Ux,Uy,Uz,wyy,s)}
      else if(s===S_AIR)air(i);else if(s===S_UNDER)under(i);else swim(i,s)}
    if(step%2===0)spread();sweep();floats(ab)}
  // 人與人保持間隔（空間雜湊；艦上用船座標、水裡用世界座標）
  var HB=4096,hd0=new Int32Array(HB),hn=new Int32Array(N);
  function spread(){hd0.fill(-1);var i,j,a,b2,k;for(i=0;i<N;i++){var s=st[i];if(s===S_GONE||s===S_WAIT||s===S_AIR||s===S_UNDER||s===S_DOWN)continue;var w=s>=S_SWIM?1:0,cx=Math.floor(x[i]/1.5),cz=Math.floor(z[i]/1.5);
      for(a=-1;a<=1;a++)for(b2=-1;b2<=1;b2++){k=((cx+a)*73856093^(cz+b2)*19349663^w*83492791)&(HB-1);for(j=hd0[k];j>=0;j=hn[j]){var sj=st[j];if((sj>=S_SWIM?1:0)!==w)continue;if(sj===S_FLOAT&&s===S_FLOAT)continue;var dx=x[i]-x[j],dz=z[i]-z[j],d=hyp(dx,dz),R0=w?1.25:.82;if(d>R0||abs(y[i]-y[j])>1.6)continue;if(d<.02){dx=(i%2?1:-1)*.02;dz=.02*(i%3-1);d=.03}
          var p=(R0-d)*.3/d;nudge(i,dx*p,dz*p);nudge(j,-dx*p,-dz*p)}}
      k=(cx*73856093^cz*19349663^w*83492791)&(HB-1);hn[i]=hd0[k];hd0[k]=i}}
  function nudge(i,dx,dz){var s=st[i];if(s===S_FLOAT)return;if(s>=S_SWIM){x[i]+=dx;z[i]+=dz;return}if(s===S_HULL||s===S_HSLIDE){z[i]+=(dz||.02)*1.4;return}if(s===S_CLING&&edgeNear(i,1.5))dx=0;var h=hAt(x[i]+dx,z[i]+dz);if(h<-50||abs(h-y[i])>.5)return;x[i]+=dx;z[i]+=dz}
  function clingPose(i,m,dx,dz,th){// 身體沿上坡方向掛著、面朝甲板
    var ex=-dx,ez=-dz,k=max(0,min(1,(th-.45)/.5));var tx=m[0]*ex+m[8]*ez,ty=m[1]*ex+m[9]*ez,tz=m[2]*ex+m[10]*ez;ux[i]=tx*k;uy[i]=ty*k+(1-k);uz[i]=tz*k;hx[i]=-m[4];dY[i]=-m[5];hz[i]=-m[6]}
  function edgeNear(i,r){return abs(x[i])>max(1,YPHhw(z[i]))-r}
  function YPHhw(Z){return YPH.stp(Z,o7)[1]}
  function deck(i,b,m,Ux,Uy,Uz,th,dx,dz,wyy,ab){
    if(th>mu[i]){// 站不住：抓欄杆或滑下去
      if((edgeNear(i,1.3)||nerve[i]<.22)&&R()<.75){cl[i]=A.cling;hold0(i);setS(i,S_CLING);clingPose(i,m,dx,dz,th);return}
      vx[i]=dx*.6;vz[i]=dz*.6;setS(i,S_SLIDE);cl[i]=A.slide;return}
    if(wrk[i]<0){wrk[i]+=DT;cl[i]=A.brace;ph[i]+=.03;return}
    var steep=th>.2,sp=1.35*spN[i],W=YPHhw(z[i]),clip=A.walk;
    if(!ab){wrk[i]-=DT;if(wrk[i]<=0){wrk[i]=R()<.55?2+R()*7:.01;if(wrk[i]<1){var a=R()*6.283,d=5+R()*22;gx[i]=x[i]+cos(a)*d*.35;gz[i]=z[i]+sin(a)*d;wrk[i]=d/2.2;stuck[i]=0;tm[i]=R()<.6?2.7:1.4}else{gx[i]=x[i];gz[i]=z[i]}}
      var ddx=gx[i]-x[i],ddz=gz[i]-z[i];if(hyp(ddx,ddz)>.6&&!stuck[i]){sp=tm[i]*spN[i]*(steep?.6:1);if(walk(i,ddx,ddz,sp))stuck[i]=1;else{cl[i]=steep?A.sneak:sp>2?A.run:A.walk;ph[i]+=sp*DT/(sp>2?2.3:1.45);return}}
      cl[i]=th>.3?A.brace:A.idle;ph[i]+=DT/4;return}
    // 棄艦：高處＝上坡；縱傾大就往翹起的那端跑，橫傾大就上高舷
    var up=Uz,ur=Ux,side=ur>=0?1:-1,h=wyy;
    if(wrk[i]>50)wrk[i]=0;
    // 丟漂浮物
    if(wrk[i]===0&&nThr<NTH&&edgeNear(i,1.6)&&th<.42&&tt<tAb+34&&nerve[i]>.45){wrk[i]=0}
    var pitchy=abs(Uz)>abs(Ux)*1.25&&abs(Uz)>.07,tx,tz;
    if(pitchy){tz=z[i]+(Uz>0?1:-1)*40;tx=x[i]+(W*.75*(dl[i]<.5?-1:1)*(.55+.4*nerve[i])-x[i])*.6;sp=(steep?1.5:3)*spN[i]}
    else{tx=side*(W-.75);tz=z[i]+(dl[i]-.5)*3;sp=(steep?1.25:2.8)*spN[i]}
    if(gunr[i]?th<.3&&tt-tAb<60:dl[i]*20>tt-tAb){cl[i]=th>.3?A.brace:A.idle;ph[i]+=DT/4;return}   // 反應時間不同
    var atRail=abs(x[i])>W-1.35&&deckish(x[i],z[i]);
    // 跳海：離水面夠近、或膽子大、或水快淹到
    var lowSide=x[i]*Ux<0,jh=5+nerve[i]*11;if(atRail&&h<jh&&h>.4&&(lowSide?h<4.5:true)&&tS[i]>1.2&&R()<(h<4?.05:.018)&&(pitchy||abs(Ux)<.5)){jump(i,b,m);return}
    if(pitchy&&!atRail&&h<7&&R()<.04){tx=(x[i]>=0?1:-1)*(W+2);tz=z[i];sp=2.6}
    if(atRail&&!pitchy){// 到高舷欄杆：丟漂浮物、抓著、等；大傾斜就翻出去
      if(nThr<NTH&&th<.5&&nerve[i]>.35&&tS[i]>2&&R()<.02){throwIt(i,b,m);return}
      if(!lowSide&&th>.52&&(!CV||abs(Ux)>.5)&&R()<.06){uu[i]=6.9;sd[i]=side;setS(i,S_HULL);return}
      face(i,m[0]*side,m[2]*side,.2);cl[i]=wrk[i]>0&&wrk[i]<2?A.heave:th>.28?A.brace:(nerve[i]>.8?A.wave:A.idle);if(wrk[i]>0&&wrk[i]<2){wrk[i]=max(0,wrk[i]-DT);ph[i]+=DT/1.6}else ph[i]+=DT/3;return}
    var ddx=tx-x[i],ddz=tz-z[i];if(stuck[i]>12&&!deckish(x[i],z[i])){// 上層結構：找得到落差就爬下去
      for(var q=0;q<8;q++){var a=q*PI/4,X=x[i]+cos(a)*1.2,Z=z[i]+sin(a)*1.2,hh=hAt(X,Z);if(hh>-50&&hh<y[i]-.9&&hh>y[i]-4.6){x[i]=X;z[i]=Z;face(i,m[0]*-cos(a)+m[8]*-sin(a),m[2]*-cos(a)+m[10]*-sin(a),1);setS(i,S_DOWN);return}}
      dl[i]=R();stuck[i]=0}
    var fX=fx[i],r=walkW(i,m,ddx,ddz,sp);if(r){if(stuck[i]<250)stuck[i]++;cl[i]=th>.3?A.brace:A.idle;ph[i]+=DT/4;if(stuck[i]>40&&deckish(x[i],z[i])){dl[i]=1-dl[i];stuck[i]=0}}
    else{cl[i]=steep?A.sneak:sp>2?A.run:A.walk;ph[i]+=sp*DT/(sp>2?2.3:steep?1:1.45)}}
  // 走路的面向存世界方向
  function walkW(i,m,dx,dz,sp){var ax=fx[i],az=fz[i],X=x[i],Z=z[i];var r=walk(i,dx,dz,sp),mx=x[i]-X,mz=z[i]-Z;fx[i]=ax;fz[i]=az;if(!r)face(i,m[0]*mx+m[8]*mz,m[2]*mx+m[10]*mz,.35);return r}
  function hold0(i){tm[i]=holdT[i]}
  function throwIt(i,b,m){var f=null,q;for(q=0;q<NTH;q++)if(!FL[q].st&&FL[q].t0>1e8){f=FL[q];break}wrk[i]=1.6;ph[i]=0;if(!f)return;nThr++;var side=x[i]>=0?1:-1;f.who=i;f.t0=tt+.9;f.sx=side}
  function jump(i,b,m){var side=x[i]>=0?1:-1,v=2.2+R()*1.6,ox=side*v,oy=1.8+R();face(i,m[0]*side,m[2]*side,1);x[i]+=side*.9;detach(i,b,m[0]*ox+m[4]*oy,m[1]*ox+oy,m[2]*ox+m[6]*oy,A.jump);ph[i]=0}
  function slide(i,b,m,Ux,Uy,Uz,th,dx,dz){ux[i]=-(m[0]*dx+m[8]*dz);uy[i]=-(m[1]*dx+m[9]*dz);uz[i]=-(m[2]*dx+m[10]*dz);hx[i]=m[4];dY[i]=m[5];hz[i]=m[6];cl[i]=A.slide;ph[i]+=DT*.9;   // 仰躺、腳朝下坡
    if(Uy<.08){detach(i,b,m[0]*vx[i]+m[8]*vz[i],m[1]*vx[i]+m[9]*vz[i],m[2]*vx[i]+m[10]*vz[i],A.tumble);return}
    var a=G*(sin(th)-.33*cos(th)),v=hyp(vx[i],vz[i]);if(th<mu[i]-.12&&v<1.2){setS(i,S_DECK);return}
    vx[i]+=dx*a*DT;vz[i]+=dz*a*DT;vx[i]*=.995;vz[i]*=.995;var nx=x[i]+vx[i]*DT,nz=z[i]+vz[i]*DT,l=hyp(vx[i],vz[i])||1,h=hAt(nx+vx[i]/l*.4,nz+vz[i]/l*.4);
    var W=YPHhw(z[i]);if(abs(nx)>W-.5||h<-50||abs(nz)>HLN){// 到舷邊：慢的有機會抓住欄杆
      if(v<4.5&&R()<.4&&th<holdA[i]){vx[i]=vz[i]=0;holdT[i]*=.5;hold0(i);setS(i,S_CLING);clingPose(i,m,dx,dz,th);return}
      x[i]+=vx[i]*DT+(vx[i]>0?.5:-.5);detach(i,b,m[0]*vx[i]+m[8]*vz[i]+m[4]*1.2,m[1]*vx[i]+m[9]*vz[i]+1.2,m[2]*vx[i]+m[10]*vz[i]+m[6]*1.2,A.tumble);return}
    if(h-y[i]>.55){if(v>6&&R()<.5){detach(i,b,m[0]*-vx[i]*.2+m[4]*2.5,m[1]*-vx[i]*.2+2.2,m[2]*-vz[i]*.2+m[6]*2.5,A.tumble);return}vx[i]=vz[i]=0;setS(i,S_WEDGE);return}
    if(h-y[i]<-1.1){x[i]=nx+vx[i]/l*.6;z[i]=nz+vz[i]/l*.6;detach(i,b,m[0]*vx[i]+m[8]*vz[i],m[1]*vx[i]+m[9]*vz[i],m[2]*vx[i]+m[10]*vz[i],A.tumble);return}
    x[i]=nx;z[i]=nz;var hh=hAt(nx,nz);if(hh>-50)y[i]+=(hh-y[i])*.7}
  function cling(i,b,m,Ux,Uy,Uz,th,dx,dz){cl[i]=A.cling;ph[i]+=DT*(th>.9?.55:.3);clingPose(i,m,dx,dz,th);
    var highSide=x[i]*Ux>0&&abs(Ux)>abs(Uz)*.9;if(highSide&&edgeNear(i,1.5)&&th>.5&&(!CV||abs(Ux)>.5)&&R()<.1){uu[i]=6.9;sd[i]=x[i]>=0?1:-1;setS(i,S_HULL);return}
    if(th<mu[i]-.08){setS(i,S_DECK);return}
    if(th>.8)tm[i]-=DT;if(th>holdA[i]||tm[i]<0||Uy<-.1){if(Uy>.25){vx[i]=dx*.5;vz[i]=dz*.5;setS(i,S_SLIDE)}else detach(i,b,m[4]*.8,m[5]*.8,m[6]*.8,R()<.5?A.jump:A.tumble)}}
  // 翻過欄杆站在舷側／艦底
  function hull(i,b,m,Ux,Uy,Uz,wyy,s){sect(z[i],sd[i],uu[i],sc);var nw=sc[2]*Ux+sc[3]*Uy;x[i]=sc[0];y[i]=sc[1];
    var e=uu[i]>.1?-.12:.12;sect(z[i],sd[i],uu[i]+e,sc2);var up=(sc2[0]-sc[0])*Ux+(sc2[1]-sc[1])*Uy,seg=max(.4,sc[4]),dir=up>0?(e<0?-1:1):(e<0?1:-1);   // 往高處的 u 方向
    if(s===S_HSLIDE){cl[i]=A.slide;ph[i]+=DT*.9;var a=G*(sqrt(max(0,1-nw*nw))-.3*max(0,nw));vz[i]=min(14,vz[i]+a*DT);uu[i]-=dir*vz[i]*DT/seg;var sl=sc[3]*sd[i]*dir,tx=-(sc2[0]-sc[0])*(up>0?1:-1),ty=-(sc2[1]-sc[1])*(up>0?1:-1),l=hyp(tx,ty)||1;tx/=l;ty/=l;
      ux[i]=-(m[0]*tx+m[4]*ty);uy[i]=-(m[1]*tx+m[5]*ty);uz[i]=-(m[2]*tx+m[6]*ty);hx[i]=m[0]*sc[2]+m[4]*sc[3];dY[i]=m[1]*sc[2]+m[5]*sc[3];hz[i]=m[2]*sc[2]+m[6]*sc[3];
      if(nw<.12||uu[i]>6.98||uu[i]<-1){x[i]+=sc[2]*.5;y[i]+=sc[3]*.5;detach(i,b,(m[0]*tx+m[4]*ty)*vz[i]+hx[i],(m[1]*tx+m[5]*ty)*vz[i]+.5,(m[2]*tx+m[6]*ty)*vz[i]+hz[i],A.tumble)}return}
    var sl=Math.acos(max(-1,min(1,nw)));
    if(sl>1.02){// 舷側還太陡：掛在舷欄外緣
      if(uu[i]>6.4){cl[i]=A.cling;ph[i]+=DT*.4;ux[i]=0;uy[i]=1;uz[i]=0;hx[i]=-(m[0]*sc[2]+m[4]*sc[3]);dY[i]=0;hz[i]=-(m[2]*sc[2]+m[6]*sc[3]);fx[i]=hx[i];fz[i]=hz[i];if(tS[i]>9+holdT[i]*.4&&R()<.03)detach(i,b,-hx[i]*2,1,-hz[i]*2,A.jump);return}
      vz[i]=.5;setS(i,S_HSLIDE);return}
    if(sl>mu[i]+.22&&uu[i]<6.4){vz[i]=.4;setS(i,S_HSLIDE);return}
    ux[i]=0;uy[i]=1;uz[i]=0;
    if(wyy<2.2+nerve[i]*3.5&&tS[i]>3&&R()<.05){var o=sd[i]*(dir<0?-1:1);x[i]+=sc[2]*.4;y[i]+=sc[3]*.4;var gX=-(sc2[0]-sc[0])*(up>0?1:-1),l=abs(gX)||1;gX/=l;face(i,m[0]*gX,m[2]*gX,1);detach(i,b,m[0]*gX*2.4,2,m[2]*gX*2.4,A.jump);ph[i]=0;return}
    var sp=(sl>.45?.45:.95)*spN[i];if(up*(up>0?1:-1)>.012+dl[i]*.02){var ou=uu[i];uu[i]=max(-.98,min(6.85,uu[i]+dir*sp*DT/seg));z[i]+=(dl[i]-.5)*.5*DT;var gX2=(sc2[0]-sc[0])*(up>0?1:-1),gY2=(sc2[1]-sc[1])*(up>0?1:-1);face(i,m[0]*gX2+m[4]*gY2,m[2]*gX2+m[6]*gY2,.25);cl[i]=sl>.4?A.crawl:A.sneak;ph[i]+=sp*DT/.9}
    else{cl[i]=sl>.35?A.brace:nerve[i]>.7?A.wave:A.idle;ph[i]+=DT/3}}
  function tumbleQ(i){// 繞橫軸翻滾
    var w=bk[i]*DT*.5,o=i*4,qx=bq[o],qy=bq[o+1],qz=bq[o+2],qw=bq[o+3],a=w*.9,b2=w*.25;var nx=qx+qw*a+qy*0-qz*b2,ny=qy+qw*b2+qz*a,nz=qz+qx*b2-qy*a,nw=qw-qx*a-qy*b2,l=sqrt(nx*nx+ny*ny+nz*nz+nw*nw)||1;bq[o]=nx/l;bq[o+1]=ny/l;bq[o+2]=nz/l;bq[o+3]=nw/l}
  function air(i){vy[i]-=G*DT;var v=sqrt(vx[i]*vx[i]+vy[i]*vy[i]+vz[i]*vz[i]),dr=1-min(.05,.0011*v);vx[i]*=dr;vy[i]*=dr;vz[i]*=dr;x[i]+=vx[i]*DT;y[i]+=vy[i]*DT;z[i]+=vz[i]*DT;ph[i]+=DT*.8;if(cl[i]===A.tumble)tumbleQ(i);else{ph[i]=min(.98,tS[i]*.6);ux[i]=0;uy[i]=1;uz[i]=0}
    if(y[i]<=0){wet[i]=1;toWater(i,null,x[i],0,z[i],-vy[i]);return}
    if(tS[i]<.35)return;for(var q=0;q<BO.length;q++){var b=BO[q];if(!b.on)continue;W2L(b.m,x[i],y[i],z[i]);var X=T3[0],Y=T3[1],Z=T3[2];if(Z<b.z0||Z>b.z1)continue;YPH.stp(Z,o7);if(abs(X)>o7[1]+.1)continue;var h=hAt(X,Z),m=b.m;
      if(Y<h&&Y>h-2.6&&h>-50){vPt(b,X,h,Z);var rx=vx[i]-wx0,ry=vy[i]-wy0,rz=vz[i]-wz0,vn=rx*m[4]+ry*m[5]+rz*m[6];if(vn>0)continue;var th=Math.acos(max(-1,min(1,m[5])));
        var tx=rx-vn*m[4],ty=ry-vn*m[5],tz=rz-vn*m[6];if(vn>-5.5&&m[5]>.15){x[i]=X;y[i]=h;z[i]=Z;vx[i]=m[0]*tx+m[1]*ty+m[2]*tz;vz[i]=m[8]*tx+m[9]*ty+m[10]*tz;setS(i,S_SLIDE);cl[i]=A.slide;return}
        x[i]=T3[0]+m[4]*.15;y[i]=T3[1]+m[5]*.15;z[i]=T3[2]+m[6]*.15;vx[i]=wx0+tx*.6-m[4]*vn*.22;vy[i]=wy0+ty*.6-m[5]*vn*.22;vz[i]=wz0+tz*.6-m[6]*vn*.22;bk[i]=(R()-.5)*7;cl[i]=A.tumble;return}
      else if(Y<=o7[3]-.3&&Y>o7[4]){var hw=YPH.hb(Z,Y);if(abs(X)<hw&&hw-abs(X)<3){// 撞到舷側：沿法線推出
          var sg=X>=0?1:-1;vPt(b,sg*(hw+.15),Y,Z);x[i]=T3[0];y[i]=T3[1];z[i]=T3[2];var nx=m[0]*sg,ny=m[1]*sg,nz=m[2]*sg,vq=(vx[i]-wx0)*nx+(vy[i]-wy0)*ny+(vz[i]-wz0)*nz;if(vq<0){vx[i]-=1.2*vq*nx;vy[i]-=1.2*vq*ny;vz[i]-=1.2*vq*nz}return}}}}
  function pushOut(i,mode){// 游泳的人不能穿進船體；被船壓到就沒入
    for(var q=0;q<BO.length;q++){var b=BO[q];if(!b.on)continue;var m=b.m;if(hyp(x[i]-m[12]-m[8]*(b.z0+b.z1)/2,z[i]-m[14]-m[10]*(b.z0+b.z1)/2)>(b.z1-b.z0)/2+60)continue;W2L(m,x[i],0,z[i]);var X=T3[0],Y=T3[1],Z=T3[2];if(Z<b.z0-1||Z>b.z1+1)continue;YPH.stp(Z,o7);var hw,top=hAt(X,Z);if(Y>o7[4]-.5&&Y<=o7[3]){hw=YPH.hb(Z,Y)+.8;if(abs(X)>=hw)continue}else if(Y>o7[3]&&top>-50&&Y<top-.3)hw=99;else continue;
      // 往最近的水面外側推：用船體橫軸在水平面的方向
      var sg=X>=0?1:-1,px=m[0]*sg,pz=m[2]*sg,l=hyp(px,pz);if(l<.25||hw===99){px=x[i]-m[12]-m[8]*Z;pz=z[i]-m[14]-m[10]*Z;l=hyp(px,pz)}if(l<.05){px=wx[i];pz=wz[i];l=1}px/=l;pz/=l;var dp=hw===99?1.2:min(2.2,hw-abs(X)+.1);if(dp>1.6&&mode&&R()<.12){fate[i]=R()<.5?1:0;setS(i,S_UNDER);vy[i]=-2;cl[i]=A.under;return true}
      x[i]+=px*min(dp,.45);z[i]+=pz*min(dp,.45);wx[i]=px;wz[i]=pz}return false}
  function under(i){tm[i]+=DT;ph[i]+=DT*.7;var a=(fate[i]===1?-1.1:2.6)-1.1*vy[i]*abs(vy[i])*(vy[i]>0?1:1);vy[i]+=a*DT;vx[i]*=.9;vz[i]*=.9;y[i]+=vy[i]*DT;bq[i*4+3]=bq[i*4+3];
    if(fate[i]===1&&y[i]<-7){setS(i,S_GONE);return}if(y[i]>=0&&fate[i]!==1){y[i]=0;setS(i,S_SWIM);cl[i]=A.tread;ux[i]=0;uy[i]=1;uz[i]=0;swimInit(i);bq[i*4+3]=1}}
  function suck(i){for(var q=0;q<SK.length;q++){var s=SK[q],t=tt-s.t;if(t<-7||t>5)continue;var dx=s.x-x[i],dz=s.z-z[i],d=hyp(dx,dz),r=s.r*1.7;if(d>r)continue;var k=(1-d/r)*(t<0?1+t/7:1-t/5)*2.6;x[i]+=dx/(d+1)*k*DT*2;z[i]+=dz/(d+1)*k*DT*2;if(d<s.r*.45&&R()<.035*k){fate[i]=R()<.5?1:0;setS(i,S_UNDER);cl[i]=A.under;vy[i]=-3-R()*3;tm[i]=0;return true}}return false}
  function swim(i,s){y[i]=0;wet[i]=1;if(oil[i]<1){var k0=0;for(var w=0;w<SK.length;w++)if(tt>SK[w].t-6&&hyp(x[i]-SK[w].x,z[i]-SK[w].z)<90)k0=1;if(k0||tt>tAb+45)oil[i]+=DT*.09}
    if(s===S_FLOAT){var f=FL[fi[i]];var a=f.ry+uu[i]*0,sl=sd[i],ox,oz;ox=cos(f.ry)*sl*(f.L*.5)+sin(f.ry)*uz2[i];oz=-sin(f.ry)*sl*(f.L*.5)+cos(f.ry)*uz2[i];x[i]+=(f.x+ox-x[i])*.25;z[i]+=(f.z+oz-z[i])*.25;face(i,f.x+cos(f.ry)*sl*(f.L*.5)-x[i],f.z-sin(f.ry)*sl*(f.L*.5)-z[i],.2);ph[i]+=DT*.25;cl[i]=dl[i]<.16?A.wave2:A.hold;if(pushOut(i,1))leave(i);return}
    if(suck(i))return;if(pushOut(i,1))return;
    // 找漂浮物
    if((step+i)%8===0&&fi[i]<0){var bd=34,bj=-1;for(var j=0;j<NF;j++){var g=FL[j];if(g.st<2||g.n>=g.cap)continue;var d=hyp(g.x-x[i],g.z-z[i]);if(d<bd){bd=d;bj=j}}if(bj>=0&&tm[i]<58){gx[i]=bj+1}else gx[i]=0}
    var sp=.75*spN[i],dx=wx[i],dz=wz[i];if(gx[i]>0&&fi[i]<0){var g=FL[gx[i]-1];if(g&&g.n<g.cap){dx=g.x-x[i];dz=g.z-z[i];var d2=hyp(dx,dz);if(d2<1.1+g.L*.5){fi[i]=gx[i]-1;sd[i]=g.L>1.5?((g.n%2?1:-1)*(.35+.5*R())):0;uz2[i]=(g.n%4<2?1:-1)*(g.ty===2?.75:.42);g.n++;setS(i,S_FLOAT);return}}else gx[i]=0}
    tm[i]-=DT;if(tm[i]>0||gx[i]>0){var l=hyp(dx,dz)||1;x[i]+=dx/l*sp*DT+wd.x*.06*DT;z[i]+=dz/l*sp*DT+wd.z*.06*DT;face(i,dx,dz,.1);cl[i]=A.breast;ph[i]+=DT/1.7}
    else{x[i]+=wd.x*.09*DT;z[i]+=wd.z*.09*DT;cl[i]=dl[i]<.1?A.wave2:A.tread;ph[i]+=DT/2.2}}
  var uz2=F();
  function leave(i){if(fi[i]>=0){FL[fi[i]].n--;fi[i]=-1}}
  function floats(ab){for(var j=0;j<NF;j++){var f=FL[j];if(f.st===0){if(tt<f.t0)continue;
        if(f.src===0){var i=f.who,b=st[i]<=S_HSLIDE?bodyAt(z[i]):null;if(!b){f.t0=1e9+1;continue}vPt(b,x[i],y[i]+1.1,z[i]);var m=b.m;f.x=T3[0];f.y=T3[1];f.z=T3[2];f.vx=wx0+m[0]*f.sx*4;f.vy=wy0+2.4;f.vz=wz0+m[2]*f.sx*4;f.st=1}else{f.y=-3;f.vy=2.2;f.st=3}}
      if(f.st===1){f.vy-=G*DT;f.x+=f.vx*DT;f.y+=f.vy*DT;f.z+=f.vz*DT;
        for(var q=0;q<BO.length;q++){var bb=BO[q];if(!bb.on)continue;W2L(bb.m,f.x,f.y,f.z);if(T3[2]<bb.z0||T3[2]>bb.z1)continue;var hw=YPH.hb(T3[2],T3[1]);if(hw>0&&abs(T3[0])<hw+.3){L2W(bb.m,(T3[0]>=0?1:-1)*(hw+.4),T3[1],T3[2]);f.x=T3[0];f.y=T3[1];f.z=T3[2]}}
        if(f.y<=0){c.sp.push([+tt.toFixed(2),f.x,f.z,min(8,-f.vy*.5),-1]);f.y=0;f.st=2}}
      else if(f.st===3){f.y+=f.vy*DT;if(f.y>=0){f.y=0;f.st=2}}
      else if(f.st===2){f.x+=wd.x*.09*DT;f.z+=wd.z*.09*DT;for(var q2=0;q2<SK.length;q2++){var s=SK[q2],t=tt-s.t;if(t>1&&t<12){var dx=f.x-s.x,dz=f.z-s.z,d=hyp(dx,dz)||1;if(d<s.r*2){f.x+=dx/d*.8*DT;f.z+=dz/d*.8*DT}}}
        // 不穿進船體
        for(q=0;q<BO.length;q++){bb=BO[q];if(!bb.on)continue;W2L(bb.m,f.x,0,f.z);if(T3[2]<bb.z0||T3[2]>bb.z1||T3[1]>o7[3]+12)continue;hw=YPH.hb(T3[2],T3[1]);if(hw>0&&abs(T3[0])<hw+1){var sg=T3[0]>=0?1:-1,pl=hyp(bb.m[0],bb.m[2])||1;f.x+=bb.m[0]*sg/pl*.5;f.z+=bb.m[2]*sg/pl*.5}}}}}
  return {crew:c,steps:nS,get at(){return step},run:function(nst){for(var q=0;q<nst&&step<nS;q++){stepOne();if(step%2===0&&step/2<nT)out(step/2);step++}if(step>=nS){var s={jump:0,left:0,sw:0,gone:0,on:0};for(i=0;i<N;i++){if(st[i]===S_GONE)s.gone++;else if(st[i]===S_SWIM||st[i]===S_FLOAT)s.sw++;else if(st[i]<=S_HSLIDE)s.on++;else s.left++}s.thr=nThr;s.sweep=c.stat.sweep||0;s.sp=c.sp.length;c.stat=s;return true}return false}}}
return {begin:begin,ovAt:ovAt,A:A,NF:NF,guns:guns,main5:main5,hAt:function(X,Z){dec();return hAt(X,Z)}}}
/*==CREWSIM_END==*/
