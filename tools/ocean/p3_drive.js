// ---------- 事件（R1 的 rec.ev／SINK_FX.ev；也可直接 OCEAN.onEvent({type,p:[x,y,z],…})）→ 水的反應 ----------
// O.old>0＝這個事件比重放視窗還早（往回拖後的補算）：只留下持續性的東西（油膜、甲板已沒入的旗標）
const _e1=V3(),_e2=V3(),_e3=V3();
function jetStep(pos,dir,pw,dt){let n=cnt(70*dt*pw+rnd()*.5);for(;n>0;n--){const V=rr(12,26)*Math.sqrt(Math.min(2,pw));
  if(rnd()<.55)spray(pos.x+rs()*.6,pos.y+rs()*.6,pos.z+rs()*.6,dir.x*V+rs()*3,dir.y*V+rs()*3,dir.z*V+rs()*3,rr(.8,1.6),rr(.6,1.2),rr(2.2,4.5),rr(.6,1),1,rr(.4,.75));
  else mist(pos.x,pos.y,pos.z,dir.x*V*.6+rs()*2,dir.y*V*.6+rs()*2,dir.z*V*.6+rs()*2,rr(2,4),rr(.8,1.5),rr(3,6.5),rr(.2,.42))}}
function drainStep(pos,dir,pw,dt){let n=cnt(40*dt*pw+rnd()*.5);for(;n>0;n--){const s=rr(1,2.2)*Math.sqrt(pw);spray(pos.x+rs()*1.2,pos.y+rs()*.5,pos.z+rs()*1.2,dir.x*rr(1.5,5),rr(-1,1),dir.z*rr(1.5,5),rr(.9,1.7),s*.7,s*1.7,.3,2,rr(.45,.8))}
  if(pos.y>0)foamAdd(pos.x+dir.x*(2+pos.y*.35),pos.z+dir.z*(2+pos.y*.35),4+pw*2,1.4*dt*pw,.8*dt*pw)}
// 船座標點 lp 的朝外方向（世界、水平為主）
function outDir(s,lp,out){const e=s.M.elements,sx=lp.x>=0?1:-1;return out.set(e[0]*sx,e[1]*sx*.5+.25,e[2]*sx).normalize()}
function nearSt(ctx,z){if(!ctx||!ctx.surf||!ctx.stZ)return -1;let b=-1,bd=1e9;for(let i=0;i<ctx.NS;i++){const d=Math.abs(ctx.stZ[i]-z);if(d<bd&&ctx.surf[i*8]===ctx.surf[i*8]){bd=d;b=i}}return bd<12?b:-1}
function debrisRain(x,z,r,n,t0,t1,sz){for(let i=0;i<n;i++){const a=rnd()*TAU,d=r*Math.sqrt(rnd()),px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d,s=sz*rr(.5,1.5);later(rr(t0,t1),()=>crown(px,pz,s,rr(25,60),{noJet:s<2.5,n:.7}))}}
const EVW={
  hit(e){if(O.old>0)return;const p=e.p,E=e.E||1,w=e.w;
    if(w==='torp'||(e.below&&w!=='bomb'&&w!=='agm'))blastWater(p[0],p[2],E*(w==='torp'?1:.55),{alb:.9});
    else if(w==='near')blastWater(p[0],p[2],.5*E,{});
    else if(p[1]<4)crown(p[0],p[2],3+2*E,14,{noJet:1})},
  keelBlast(e){if(O.old>0)return;const p=e.p,E=(e.Q||300)/300*1.5,s=bodyAtZ(e.lp?e.lp[2]:0);let ox=1,oz=0;if(s){const m=s.M.elements,l=Math.hypot(m[0],m[2])||1;ox=m[0]/l;oz=m[2]/l}
    for(const sd of [-1,1])blastWater(p[0]+ox*sd*21,p[2]+oz*sd*21,E*.6,{alb:.8});pulse(p[0],p[2],30,2.5);
    later(e.T||1.2,()=>{for(const sd of [-1,1]){const x=p[0]+ox*sd*22,z=p[2]+oz*sd*22;pulse(x,z,16,1.2);foamAdd(x,z,22,1.5,1.5);bubbles(x,z,14,2)}})},
  airJet(e){if(O.old>0)return;const dur=e.dur||2,pw=clamp((e.rate||200)/250,.4,3);
    if(e.lp){const L=V3(e.lp[0],e.lp[1],e.lp[2]);emitter(dur,(u,dt)=>{const s=shipToWorld(L,_e1);if(!s)return;const k=pw*(1-u*u);if(_e1.y<-1.5){if(rnd()<dt*8)bubbles(_e1.x,_e1.z,5,k)}else jetStep(_e1,outDir(s,L,_e2),k,dt)})}
    else if(e.p)airJet(V3(e.p[0],Math.max(.5,e.p[1]),e.p[2]),V3(0,1,0),pw,dur)},
  drain(e){if(O.old>0||!e.lp)return;const L=V3(e.lp[0],e.lp[1],e.lp[2]),pw=clamp((e.rate||100)/120,.4,3);emitter(e.dur||4,(u,dt)=>{const s=shipToWorld(L,_e1);if(!s||_e1.y<.5)return;drainStep(_e1,outDir(s,L,_e2),pw*(1-.6*u),dt)})},
  bulkhead(e){if(O.old>0||!e.p)return;bubbles(e.p[0],e.p[2],6,1)},
  crackStart(e,ctx){if(O.old>0)return;const i=nearSt(ctx,e.z);if(i<0)return;const s=ctx.surf,o=i*8;emitter(2.5,(u,dt)=>{for(const k of [0,3]){_e1.set(s[o+k],1,s[o+k+2]);if(_e1.x!==_e1.x)continue;jetStep(_e1,_e2.set(rs()*.4,1,rs()*.4).normalize(),.8*(1-u),dt);foamAdd(_e1.x,_e1.z,7,2*dt,1.5*dt)}})},
  split(e,ctx){const i=nearSt(ctx,e.z);if(O.old>0||i<0)return;const s=ctx.surf,o=i*8,x=(s[o]+s[o+3])/2,z=(s[o+2]+s[o+5])/2;foamAdd(x,z,18,2,1.5);pulse(x,z,16,-1.2,true);debrisRain(x,z,34,7,.2,2.5,1.6);
    for(const k of [0,3])column(s[o+k],s[o+k+2],3.5,rr(14,24),{n:.5})},
  breakDone(e,ctx){const i=nearSt(ctx,e.z);if(O.old>0||i<0)return;const s=ctx.surf,o=i*8,x=(s[o]+s[o+3])/2,z=(s[o+2]+s[o+5])/2;foamAdd(x,z,24,2.5,2);osc(x,z,34,1.8,5.5,10,0);debrisRain(x,z,40,6,.1,2,2);wall(s[o],s[o+2],s[o+3],s[o+5],rr(10,16),0,{n:.6})},
  mag(e){const p=e.p,Y=e.yield||800,E=clamp(6+Y/90,6,24);if(O.old>0){oilAdd(p[0],p[2],70,.6);return}
    blastWater(p[0],p[2],E,{noCol:p[1]>14,n:1.3,alb:.78});debrisRain(p[0],p[2],330,Math.round(26*K.sprayN*R.C.k+6),2.5,13,3.2);later(1.2,()=>foamAdd(p[0],p[2],90,1.2,.8));oilLeak(p[0],p[2],60,40,.05)},
  bridgeOff(e){if(O.old>0||!e.p)return;crown(e.p[0],e.p[2],7,10)},
  funnelOff(e){if(O.old>0||!e.p)return;crown(e.p[0],e.p[2],6,9)},
  splash(e){if(O.old>0||!e.p)return;crown(e.p[0],e.p[2],clamp(e.r||3,1,30),e.v||12)},
  // 大質量入水：有剛體就沿它的兩舷水線噴水牆（艉段落回、艦艏拍水），否則當成大號冠狀水花
  impact(e,ctx){if(O.old>0||!e.p)return;const r=e.r||15,v=e.v||10,H=clamp(v*v/(2*G0)*.9+r*.5,8,70),s=e.b!=null?BS.get(e.b):null;
    if(s&&ctx&&ctx.surf&&ctx.stZ){let i0=-1,i1=-1;for(let i=0;i<ctx.NS;i++){if(ctx.stZ[i]<s.z0||ctx.stZ[i]>s.z1||ctx.surf[i*8]!==ctx.surf[i*8])continue;if(i0<0)i0=i;i1=i}
      if(i0>=0&&i1>i0){const S=ctx.surf,a=i0*8,b=i1*8,cx=(S[a]+S[a+3]+S[b]+S[b+3])/4,cz=(S[a+2]+S[a+5]+S[b+2]+S[b+5])/4;
        for(const k of [0,3]){const ax=S[a+k],az=S[a+k+2],bx=S[b+k],bz=S[b+k+2],sd=((bx-ax)*(az-cz)-(bz-az)*(ax-cx))>0?1:-1;wall(ax,az,bx,bz,H,sd,{})}   // 往外側噴
        osc(cx,cz,clamp(r*2,24,66),clamp(H*.1,1,4.5),6.5,12,.2);return}}
    crown(e.p[0],e.p[2],r,v,{n:1.6});osc(e.p[0],e.p[2],clamp(r*1.5,14,50),clamp(H*.1,.8,5),5.5,10,.2)},
  deckEdge(e,ctx){const i=nearSt(ctx,e.z);if(i<0)return;const k=i*2+(e.side>0?1:0);for(let j=-1;j<=1;j++)if(k+j*2>=0)deckWet[k+j*2]=1;if(O.old>0)return;const o=i*8+(e.side>0?3:0),s=ctx.surf;if(s[o]===s[o])foamAdd(s[o],s[o+2],9,1.5,.8)},
  capsize(e,ctx){if(O.old>0||!ctx||!ctx.surf)return;for(let i=0;i<ctx.NS;i+=3){const o=i*8,s=ctx.surf;if(s[o]!==s[o])continue;later(rnd()*3,()=>bubbles((s[o]+s[o+3])/2+rs()*8,(s[o+2]+s[o+5])/2+rs()*8,9,1.5))}},
  // 完全沒入：吸入漩渦 → 回湧 → 斷續冒泡 → 油膜
  submerged(e){if(!e.p)return;const x=e.p[0],z=e.p[2],r=clamp(e.r||18,8,45);if(O.old>0){oilAdd(x,z,r*(1.5+Math.min(O.old,80)*.03),clamp(O.old*.02,.2,1.1));return}
    suction(x,z,r,3.2,clamp(r*.12,1.2,3.2));emitter(26,(u,dt)=>{if(rnd()<dt*(3.5-3*u))bubbles(x+rs()*r,z+rs()*r,r*rr(.25,.5),1.6*(1-.7*u))},3.2);oilLeak(x,z,r*1.2,70,.035)},
  bottom(e){if(O.old>0||!e.p)return;const x=e.p[0],z=e.p[2];later(9,()=>{foamAdd(x,z,26,1.2,2.2);pulse(x,z,24,.8);for(let i=0;i<8;i++)later(i*.5,()=>bubbles(x+rs()*16,z+rs()*16,9,1.8));oilLeak(x,z,34,40,.05)})}};
function onEvent(e,ctx){if(!e||!e.type)return;begin();const h=EVW[e.type];if(h)h(e,ctx||RCc)}
O.onEv=[];let RCc=null;const fired=new Set(),evKey=e=>e.type+'|'+e.t+'|'+(e.b==null?'':e.b)+'|'+(e.id==null?'':e.id)+'|'+(e.z==null?'':e.z)+'|'+(e.lp?e.lp.join(','):'');   // R1 每次傳進來的是事件的副本 → 用內容當鍵去重
function dispatch(e,ctx){const k=evKey(e);if(fired.has(k))return;fired.add(k);RCc=ctx;try{onEvent(e,ctx)}catch(er){console.warn('OCEAN ev',e.type,er)}for(const f of O.onEv)try{f(e,ctx)}catch(er){console.warn('SKFX ev',e.type,er)}}

// ---------- R1 錄製（rec v1）取樣與重放 ----------
const RC={bodies:[],pool:[],surf:null,NS:0,stZ:null,stDz:null,ctr:V3(),rec:null,t:0,dt:0,S:null};let _stz=null,cur=null,evI=0,needPre=false;
function stzDef(NS){if(!_stz||_stz.length!==NS){_stz=new Float32Array(NS);for(let i=0;i<NS;i++)_stz[i]=-131.5+(i+.5)*263/NS}return _stz}
// 錄製裡第 j 個剛體在時刻 t 的矩陣（船座標→錄製的座標系）。R1 v2：rec.P＝[重心 xyz＋四元數]（跨距 nbMax×7）→ 有 YPH.sample 就用它，否則自己組（位置線性＋四元數 nlerp）；舊格式／測試：rec.M 逐元素線性內插
const _f16=new Float32Array(16),_rq=new THREE.Quaternion(),_rq2=new THREE.Quaternion(),_rv=V3();
function recM(rec,j,t,out){const f=clamp(t/rec.dt,0,rec.n-1.001),i=f|0,u=f-i;
  if(rec.P){if(typeof YPH!=='undefined'&&YPH.sample){YPH.sample(rec,j,t,_f16);return out.fromArray(_f16)}
    const st=rec.nbMax||rec.nb,P=rec.P,a=(i*st+j)*7,b=a+st*7,gc=rec.bodies[j].gc||[0,0,0];_rq.set(P[a+3],P[a+4],P[a+5],P[a+6]);_rq2.set(P[b+3],P[b+4],P[b+5],P[b+6]);if(_rq.dot(_rq2)<0)_rq2.set(-_rq2.x,-_rq2.y,-_rq2.z,-_rq2.w);
    _rq.set(_rq.x+(_rq2.x-_rq.x)*u,_rq.y+(_rq2.y-_rq.y)*u,_rq.z+(_rq2.z-_rq.z)*u,_rq.w+(_rq2.w-_rq.w)*u).normalize();out.makeRotationFromQuaternion(_rq);_rv.set(gc[0],gc[1],gc[2]).applyQuaternion(_rq);
    return out.setPosition(P[a]+(P[b]-P[a])*u-_rv.x,P[a+1]+(P[b+1]-P[a+1])*u-_rv.y,P[a+2]+(P[b+2]-P[a+2])*u-_rv.z)}
  const nb=rec.nb,M=rec.M,a=(i*nb+j)*16,b=a+nb*16,e=out.elements;for(let k=0;k<16;k++)e[k]=M[a+k]+(M[b+k]-M[a+k])*u;return out}
const recOK=rec=>!!(rec&&(rec.M||rec.P)&&rec.bodies);
// R1 的錄製在「物理座標」（開始沉沒時的船座標系）；世界＝base×錄製。base 由 ctx.bodies（世界）與錄製的同一剛體反推
function recBase(rec,ctx){rec._ocB=null;if(!ctx||!ctx.bodies||!ctx.bodies.length)return;const b=ctx.bodies[0];recM(rec,b.id,ctx.t,_m2);const B=new THREE.Matrix4().copy(_m2).invert().premultiply(b.M),e=B.elements;
  let d=0;for(let k=0;k<16;k++)d+=Math.abs(e[k]-(k%5===0?1:0));if(d>1e-4)rec._ocB=B}
function recCtx(rec,t){const C=RC,nb=rec.nb,f=clamp(t/rec.dt,0,rec.n-1.001),i=f|0,u=f-i,B0=rec._ocB;C.rec=rec;C.t=t;C.bodies.length=0;let cx=0,cz=0,cn=0;
  for(let j=0;j<nb;j++){const B=rec.bodies[j];if(t<(B.t0||0)||(B.t1!=null&&B.t1>=0&&t>=B.t1))continue;const o=C.pool[j]||(C.pool[j]={M:new THREE.Matrix4()});o.id=B.id==null?j:B.id;o.name=B.name;o.kind=B.kind;o.z0=B.z0;o.z1=B.z1;o.segs=B.segs;o.alive=true;
    recM(rec,j,t,o.M);if(B0)o.M.premultiply(B0);const e=o.M.elements;C.bodies.push(o);
    if(B.kind!=='turret'){const zc=(B.z0+B.z1)/2,y=e[9]*zc+e[13];if(y>-80){cx+=e[8]*zc+e[12];cz+=e[10]*zc+e[14];cn++}}}
  const NS=rec.NS,W=rec.W;if(W){const s=C.surf&&C.surf.length===NS*8?C.surf:(C.surf=new Float32Array(NS*8)),a=i*NS*8,b=a+NS*8;for(let k=0;k<NS*8;k++){const x=W[a+k],y=W[b+k];s[k]=x!==x?y:y!==y?x:x+(y-x)*u}
    if(B0){const m=B0.elements;for(let q=0;q<NS;q++)for(const k of [q*8,q*8+3]){const x=s[k];if(x!==x)continue;const y=s[k+1],z=s[k+2];s[k]=m[0]*x+m[4]*y+m[8]*z+m[12];s[k+1]=m[1]*x+m[5]*y+m[9]*z+m[13];s[k+2]=m[2]*x+m[6]*y+m[10]*z+m[14]}}}else C.surf=null;
  C.NS=NS;C.stZ=rec.stZ||(typeof SPH!=='undefined'&&SPH.stZ)||stzDef(NS);C.stDz=rec.stDz||(typeof SPH!=='undefined'&&SPH.stDz)||null;if(cn)C.ctr.set(cx/cn,0,cz/cn);return C}
// 錄製裡的事件（物理座標）→ 世界座標的副本
function evW(rec,e){const B0=rec._ocB;if(!B0)return e;const w=Object.assign({},e),m=B0.elements;if(e.p){const x=e.p[0],y=e.p[1],z=e.p[2];w.p=[m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]]}
  if(e.v&&e.v.length===3){const x=e.v[0],y=e.v[1],z=e.v[2];w.v=[m[0]*x+m[4]*y+m[8]*z,m[1]*x+m[5]*y+m[9]*z,m[2]*x+m[6]*y+m[10]*z]}return w}
function fireTo(rec,t,ctx){const E=rec.ev||[];while(evI<E.length&&E[evI].t<=t)dispatch(evW(rec,E[evI++]),ctx)}
// 補算：從 t−preWin 起用粗步長（preH）只跑模擬與持續性狀態（不產生粒子），讓往回拖／跳剪之後的泡沫、油膜、波浪和連續播放到這裡時大致相同
function preroll(rec,t,from){const t0=from!=null?from:Math.max(0,t-K.preWin),E=rec.ev||[];O.pre=true;if(from==null){O.T=t0;OU.uTime.value=t0;evI=0;
    const c0=recCtx(rec,t0);while(evI<E.length&&E[evI].t<=t0){O.old=t0-E[evI].t+.01;dispatch(evW(rec,E[evI++]),c0)}O.old=0}
  let T=O.T;while(T<t-1e-6){const h=Math.min(K.preH,t-T);T+=h;const c=recCtx(rec,T);fireTo(rec,T,c);stepOnce(h,c)}O.pre=false;O.T=t;OU.uTime.value=t}
// 自己播 R1 的錄製：t＝錄製時間。時間倒退或大幅跳躍＝清空後補算重放（決定性：同 rec、同 t → 同亂數種子）
function drive(rec,t,dt,opt){begin();O.driven=true;O.scrub=opt&&opt.scrub?1:0;
  if(rec!==cur||needPre||t<O.T-1e-4||t>O.T+2.5){const jumpF=rec===cur&&!needPre&&t>O.T&&t<O.T+30;
    if(jumpF)preroll(rec,t,O.T);else{reset(rec.seed);cur=rec;needPre=false;if(t>.3)preroll(rec,t);else{evI=0;O.T=0}}}
  const h=t-O.T;if(h>1e-6){const c=recCtx(rec,t);if(opt&&opt.S)c.S=opt.S;c.dt=h;fireTo(rec,t,c);advance(h,c);for(const f of O.onSf)f(c,t,h)}return RC}
// R1 介面：window.SINK_FX（R1 每幀：擺剛體 → ev() → frame()；往回拖：reset() 後從目標前 8 秒以 scrub 重放。8 秒之前由這裡用 ctx.rec 自己補算）
function sfPre(ctx){if(!needPre)return;needPre=false;const rec=ctx&&ctx.rec,tp=Math.max(0,(ctx.t||0)-(ctx.dt||0));cur=rec||null;evI=0;if(recOK(rec))recBase(rec,ctx);
  if(recOK(rec)&&tp>.3){preroll(rec,tp);const E=rec.ev||[];while(evI<E.length&&E[evI].t<=tp)evI++}else{O.T=tp;OU.uTime.value=tp}}
const SFX={ev(e,ctx){begin();sfPre(ctx);dispatch(e,ctx)},
  frame(ctx,t,dt){begin();O.driven=true;O.sf=true;O.und=0;O.scrub=ctx.scrub?1:0;sfPre(ctx);let h=t-O.T;const rec=ctx.rec;
    if(h<-.02){reset(rec&&rec.seed);needPre=false;cur=rec||null;if(recOK(rec))recBase(rec,ctx);if(recOK(rec)&&t>.3)preroll(rec,t);else{O.T=t;OU.uTime.value=t}h=0}
    if(h>2.5&&recOK(rec))preroll(rec,t,O.T);else if(h>1e-6)advance(h,ctx);
    for(const f of O.onSf)f(ctx,t,dt)},
  reset(){reset();needPre=true;evI=0},waterH:(x,z,t)=>waterHeight(x,z,t)};
O.onSf=[];window.SINK_FX=SFX;
// 檢查用：讀回模擬貼圖，回傳 {bad：NaN／Inf 的個數, max：最大絕對波高}
function probe(){if(!R||!R.s)return null;const n=R.C.n,b=new Uint16Array(n*n*4),h=v=>{const e=v>>10&31,m=v&1023;return e===31?NaN:(v&32768?-1:1)*(e?Math.pow(2,e-15)*(1+m/1024):m*5.9604645e-8)};const o={bad:0,max:0,foam:0,oil:0};for(const t of [R.s[1],R.d]){renderer.readRenderTargetPixels(t,0,0,n,n,b);for(let i=0;i<b.length;i++){if((b[i]&31744)===31744){o.bad++;continue}if(t===R.d&&i%4===3){const f=h(b[i]);if(f>.25)o.foam+=100/(n*n);if(f<-.2)o.oil+=100/(n*n)}if(t===R.s[1]&&i%4<2)o.max=Math.max(o.max,Math.abs(h(b[i])))}}return o}
return Object.assign(O,{probe,advance,GLH:GL_H,GLU:OU,_adv:dt=>advance(dt,null),begin,end,reset,frame,drive,onEvent,dispatch,addBody,setBody,removeBody,waterHeight,waterNormal,follow,recCtx,
  K,fx:{crown,jet,column,surge,wall,bubbles,suction,airJet,blastWater,oilLeak,foamAdd,oilAdd,pulse,osc,spray,mist,jetStep,drainStep,debrisRain},
  _:{get R(){return R},rnd,rs,rr,cnt,later,emitter,shipToWorld,bodyAtZ,outDir,nearSt,BS,GB,OU,splat,velAt,sectClip,get needPre(){return needPre}}})})();
window.__OCEAN=OCEAN;window.__OCW=OCW;
/*P3_END*/
