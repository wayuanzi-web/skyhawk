// ---------- 水花與水面的基本動作（位置皆世界座標；尺寸乘 K.splashScale、數量乘 K.sprayN×分級係數）----------
const TAU=6.2831853,G0=9.81;
const cnt=n=>{n*=K.sprayN*R.C.k;const i=n|0;return i+(rnd()<n-i?1:0)};
function spray(x,y,z,vx,vy,vz,life,s0,s1,k,kind,al,alb){const S=K.splashScale;R.spr.add(x,y,z,vx,vy,vz,life,s0*S,s1*S,k,1,kind,alb||.92,al,0,0)}
function mist(x,y,z,vx,vy,vz,life,s0,s1,al){const S=K.splashScale;R.spr.add(x,y,z,vx,vy,vz,life,s0*S,s1*S,1.5,.1,0,.9,al,0,0)}
// 物體入水的冠狀水花：半徑 r、入水速度 v。空腔（墨西哥帽位移）→ 閉合時間 2.5√(r/g) 後 Worthington 射流 → 阻尼振盪放出一圈圈環狀波
function crown(x,z,r,v,o){o=o||{};const V=clamp(.45*v+.8*Math.sqrt(G0*r),4,42),n=cnt(clamp(14+r*7,14,190)*(o.n||1));
  for(let i=0;i<n;i++){const a=rnd()*TAU,ca=Math.cos(a),sa=Math.sin(a),rad=r*rr(.75,1.1),vo=V*rr(.22,.7),vu=V*rr(.55,1.25),s=clamp(r*rr(.3,.7),.7,9);
    spray(x+ca*rad,rr(-.2,.6),z+sa*rad,ca*vo,vu,sa*vo,rr(.8,1.25)*(vu/G0*1.1+.9),s*.55,s*1.7,rr(.22,.4),rnd()<.6?2:1,rr(.55,.9))}
  for(let i=cnt(n*.3);i>0;i--){const a=rnd()*TAU,rad=r*rr(.3,1.2);mist(x+Math.cos(a)*rad,rr(.5,2+r*.4),z+Math.sin(a)*rad,Math.cos(a)*rr(1,5),rr(1,V*.35),Math.sin(a)*rr(1,5),rr(2.5,5),r*rr(.5,.9),r*rr(1.6,3),rr(.25,.5))}
  const T=2.5*Math.sqrt(r/G0);pulse(x,z,r*1.15,-clamp(.28*r+.02*v*Math.sqrt(r),.3,7),true);osc(x,z,r*1.3,clamp(.22*r*Math.min(1.5,.4+v/14),.15,6),T*1.7,T*2.6,T*.5);
  foamAdd(x,z,r*1.5,.9,.6);R.dec.add(0,x,z,r*.9,r*3.6,3+r*.35,.8,2);
  if(!o.noJet)later(T,()=>jet(x,z,r,clamp(r*(2+.14*v),3,90)))}
// Worthington 射流：空腔閉合後從中心往上噴的水柱
function jet(x,z,r,H){const V0=Math.sqrt(2*G0*H)*1.2,nT=cnt(clamp(10+r*5,10,120)),dur=clamp(.12+r*.03,.15,.6);let done=0;
  emitter(dur,(u,dt)=>{const want=Math.ceil(nT*Math.min(1,u+dt/dur)),m=want-done;done=want;
    for(let i=0;i<m;i++){const a=rnd()*TAU,rad=r*.3*Math.sqrt(rnd()),vu=V0*rr(.45,1.05),vo=V0*.07*rnd(),s=clamp(r*rr(.3,.6),.8,8);
      spray(x+Math.cos(a)*rad,rr(-.3,.5),z+Math.sin(a)*rad,Math.cos(a)*vo,vu,Math.sin(a)*vo,rr(.85,1.2)*(vu/G0*1.05+.8),s*.6,s*1.6,rr(.25,.4),rnd()<.75?2:1,rr(.6,.9))}});
  later(dur+.4,()=>{for(let i=cnt(clamp(4+r*1.5,4,30));i>0;i--)mist(x+rs()*r*.5,H*rr(.3,.9),z+rs()*r*.5,rs()*2,rr(-1,2),rs()*2,rr(3,6),r*rr(.5,.9),r*rr(1.5,2.6),rr(.2,.45))});
  pulse(x,z,r*.8,clamp(.3*r,.2,4));foamAdd(x,z,r,1,.5)}
// 爆炸水柱：高 H、根部半徑 r；頂端留霧、塌下來成基浪
function column(x,z,r,H,o){o=o||{};const V0=Math.sqrt(2*G0*H)*1.25,dur=clamp(.25+H*.006,.3,.9),alb=o.alb||.92,nT=cnt(clamp(60+H*2.2,60,340)*(o.n||1));let done=0;
  emitter(dur,(u,dt)=>{const want=Math.ceil(nT*Math.min(1,u+dt/dur)),m=want-done;done=want;
    for(let i=0;i<m;i++){const a=rnd()*TAU,q=Math.sqrt(rnd()),rad=r*.55*q,vu=V0*Math.pow(rnd(),.45)*rr(.75,1.05),vo=V0*.06*rnd()+q*2,core=rnd()<.6,s=clamp(r*rr(.45,.95),1.2,16);
      spray(x+Math.cos(a)*rad,rr(-.5,1),z+Math.sin(a)*rad,Math.cos(a)*vo,vu,Math.sin(a)*vo,rr(.85,1.2)*(vu/G0*1.05+1.2),s*.6,s*(core?1.5:2.1),core?.3:.5,core?2:1,rr(.6,.92),alb)}},o.delay||0);
  later((o.delay||0)+dur+.3,()=>{for(let i=cnt(clamp(10+H*.5,10,70));i>0;i--)mist(x+rs()*r,H*rr(.35,.95),z+rs()*r,rs()*3,rr(-1,3),rs()*3,rr(4,8),r*rr(.8,1.4),r*rr(2.2,4),rr(.25,.5))});
  later((o.delay||0)+clamp(Math.sqrt(2*H/G0)*.9,1.2,4),()=>{surge(x,z,r*1.2,r*5+H*.5,cnt(clamp(16+H*.6,16,90)));foamAdd(x,z,r*3,1,.8)})}
// 基浪：貼著海面往外擴的霧環
function surge(x,z,r0,r1,n){for(let i=0;i<n;i++){const a=rnd()*TAU,ca=Math.cos(a),sa=Math.sin(a),rad=r0*rr(.5,1.2),v=(r1-r0)*.9*rr(.55,1.15);
  R.spr.add(x+ca*rad,rr(.6,3.5),z+sa*rad,ca*v,rr(.5,3),sa*v,rr(4,7.5),r0*rr(.6,1)*K.splashScale,r0*rr(2.2,3.6)*K.splashScale,.9,.05,0,.9,rr(.1,.24),0,0)}}
// 水牆：沿線段 a→b 往法線方向（side：1／−1／0＝兩側）噴起的水幕（艉段落回、艦艏拍水）
function wall(ax,az,bx,bz,H,side,o){o=o||{};const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz)||1,nx=-dz/len,nz=dx/len,V=Math.sqrt(2*G0*H),n=cnt(clamp(len*1.5,12,360)*(o.n||1));
  for(let i=0;i<n;i++){const t=rnd(),sd=side||(rnd()<.5?1:-1),vo=V*rr(.3,.8),vu=V*rr(.55,1.15),s=clamp(H*rr(.12,.3),1.5,14),j=rs()*2;
    spray(ax+dx*t+nx*sd*rr(0,2),rr(-.3,1),az+dz*t+nz*sd*rr(0,2),nx*sd*vo+dx/len*j,vu,nz*sd*vo+dz/len*j,rr(.85,1.2)*(vu/G0*1.1+1),s*.6,s*1.8,rr(.25,.42),rnd()<.65?2:1,rr(.6,.92))}
  for(let i=cnt(n*.25);i>0;i--){const t=rnd(),sd=side||(rnd()<.5?1:-1);mist(ax+dx*t+nx*sd*rr(0,H*.3),rr(1,H*.6),az+dz*t+nz*sd*rr(0,H*.3),nx*sd*rr(2,8),rr(0,4),nz*sd*rr(2,8),rr(3,7),H*rr(.15,.3),H*rr(.4,.8),rr(.25,.5))}
  const m=Math.max(1,Math.round(len/26));for(let i=0;i<=m;i++){const t=i/m,x=ax+dx*t,z=az+dz*t,r=clamp(H*.5,7,22),T=2.5*Math.sqrt(r/G0);
    pulse(x,z,r,-clamp(H*.05,.3,2.5),true);osc(x,z,r*1.2,clamp(H*.06,.3,3),T*1.8,T*2.4,T*.4);foamAdd(x,z,r*1.6,1.1,.8)}}
// 氣泡湧出（沉沒點、吸入後）：水面小水花＋泡沫＋乳青色氣泡區
function bubbles(x,z,r,pw){for(let i=cnt(3+6*pw);i>0;i--){const a=rnd()*TAU,rad=r*Math.sqrt(rnd());spray(x+Math.cos(a)*rad,.1,z+Math.sin(a)*rad,rs()*1.5,rr(2,5.5)*(.6+.5*pw),rs()*1.5,rr(.7,1.4),rr(.6,1.2),rr(1.6,3.2),.5,1,rr(.45,.8))}
  foamAdd(x+rs()*r*.4,z+rs()*r*.4,r*rr(.5,.9),.3*pw,.8*pw);pulse(x+rs()*r*.5,z+rs()*r*.5,Math.max(5,r*.4),rr(.05,.3)*pw)}
// 局部吸入：水面往下陷 dur 秒、周圍泡沫往中心捲（漩渦貼花），結束後回彈湧起
function suction(x,z,r,dur,str){R.dec.add(4,x,z,r*1.6,r*.9,dur+4,.4,1.5);
  emitter(dur,(u,dt)=>{const k=Math.sin(Math.PI*Math.min(1,u));pulse(x,z,r,-str*dt/dur*1.6*k);for(let i=0;i<2;i++){const a=rnd()*TAU,rad=r*(1.7-u);foamAdd(x+Math.cos(a)*rad,z+Math.sin(a)*rad,r*.45,.5*dt*4,.3*dt*4)}});
  later(dur,()=>{const T=2.5*Math.sqrt(r/G0);osc(x,z,r*1.6,str*.6,T*1.7,T*2.4,0);foamAdd(x,z,r*1.2,1.6,1.4);for(let i=0;i<5;i++)later(i*.35,()=>bubbles(x,z,r,1.2))})}
// 噴氣：被困空氣從開口衝出，帶著水霧（dir＝方向，pw 約 0.5–3）
function airJet(p,dir,pw,dur){const P0=p.clone(),D=dir.clone().normalize();
  emitter(dur,(u,dt)=>{const k=(1-u*u)*pw;let n=cnt(70*dt*k+rnd());for(;n>0;n--){const V=rr(12,26)*Math.sqrt(Math.min(2,pw));
    if(rnd()<.55)spray(P0.x+rs()*.6,P0.y+rs()*.6,P0.z+rs()*.6,D.x*V+rs()*3,D.y*V+rs()*3,D.z*V+rs()*3,rr(.8,1.6),rr(.6,1.2),rr(2.2,4.5),rr(.6,1),1,rr(.4,.75));
    else mist(P0.x,P0.y,P0.z,D.x*V*.6+rs()*2,D.y*V*.6+rs()*2,D.z*V*.6+rs()*2,rr(2,4),rr(.8,1.5),rr(3,6.5),rr(.2,.42))}})}
// 爆炸的水面序列：閃白環（衝擊波掠過，水面瞬間泛白）→ 水丘 → 水柱 → 基浪 → 巨浪環。E＝相對能量（魚雷約 1、殉爆約 8–20）
function blastWater(x,z,E,o){o=o||{};const s=Math.pow(E,1/3),r=clamp(6.5*s,4,34),H=clamp(52*Math.pow(E,.3),14,190);
  R.dec.add(3,x,z,r*.8,clamp(70*s,40,420),.32+.1*s,.6,1);foamAdd(x,z,clamp(26*s,16,150),.16,0);
  pulse(x,z,r*1.6,clamp(1.6*s,.6,3.5));for(let i=cnt(12+10*s);i>0;i--){const a=rnd()*TAU,rad=r*1.3*Math.sqrt(rnd());spray(x+Math.cos(a)*rad,.2,z+Math.sin(a)*rad,Math.cos(a)*rr(1,5),rr(6,14)*s,Math.sin(a)*rr(1,5),rr(.9,1.6),r*.3,r*.9,.5,1,rr(.5,.8))}
  if(!o.noCol)column(x,z,r,H,{delay:.12,alb:o.alb,n:o.n});
  const T=clamp(3.2*Math.sqrt(s),2.6,7.5);osc(x,z,clamp(r*3.4,16,75),clamp(1.5*s,.8,3.8),T,T*2.2,.25);if(!R.s)R.dec.add(0,x,z,r*2,r*11,5+s*2,.5,1.4);later(.5,()=>foamAdd(x,z,r*2.5,1.3,1.2))}
// 一段時間的漏油（負的泡沫通道，俯視是深色油膜）
function oilLeak(x,z,r,dur,rate){emitter(dur,(u,dt)=>{oilAdd(x+rs()*r*.4,z+rs()*r*.4,r*(.5+.9*u),rate*dt*(1-.6*u))})}

// ---------- 剛體與水線 ----------
const BS=new Map(),deckWet=new Uint8Array(512);let frameNo=0,stB=[];
function bodySync(bodies){frameNo++;for(const b of bodies){let s=BS.get(b.id);if(!s){s={M:new THREE.Matrix4(),Mp:new THREE.Matrix4(),inv:new THREE.Matrix4(),has:false};BS.set(b.id,s)}
    if(s.has)s.Mp.copy(s.M);s.M.copy(b.M);if(!s.has){s.Mp.copy(s.M);s.has=true}s.inv.copy(s.M).invert();s.z0=b.z0;s.z1=b.z1;s.kind=b.kind;s.name=b.name;s.alive=b.alive!==false;s.seen=frameNo}
  for(const s of BS.values())if(s.seen!==frameNo)s.alive=false}
// 船座標 z 所在的剛體（斷裂後自動換到那一截）
function bodyAtZ(z){let best=null,bw=1e9;for(const s of BS.values()){if(!s.alive||s.kind==='turret'||z<s.z0-.01||z>s.z1+.01)continue;const w=s.z1-s.z0;if(w<bw){bw=w;best=s}}return best}
function shipToWorld(lp,out){const s=bodyAtZ(lp.z!==undefined?lp.z:lp[2]);if(!s)return null;if(lp.isVector3)out.copy(lp);else out.set(lp[0],lp[1],lp[2]);out.applyMatrix4(s.M);return s}
function velAt(s,p,dt,out){_d.copy(p).applyMatrix4(s.inv).applyMatrix4(s.Mp);return out.copy(p).sub(_d).multiplyScalar(1/Math.max(dt,1e-4))}
// 水線上一點（px,pz）、朝外單位向量（ox,oz）、船殼在該點的速度：泡沫、舷側噴霧（船殼壓進水裡）、出水瀉水（船殼往上離水）
function wlSide(px,pz,ox,oz,v,dz,dt,wet){const sp=v.length(),vo=v.x*ox+v.z*oz,vin=Math.max(-v.y,0)*.8+Math.max(vo,0);
  if(!R.s){if(sp>.2&&!O.pre&&rnd()<dt*clamp(sp*.45,.05,1.2))R.dec.add(1,px+ox*2,pz+oz*2,dz*.9,dz*2.4,rr(6,11),clamp(.35+sp*.15,.35,.85),2)}else   // 省電：沒有模擬網格，水線泡沫用貼花
  if(sp>.06){const e=Math.max(0,sp-.25),Rq=Math.max(11,R.C.dx*1.15),q=clamp((vo-.8*v.y)*dz*K.sideGain*K.srcGain*.5/(Math.PI*Rq*Rq),-1,1)*dt,Rf=Math.max(dz*.9,R.C.dx*1.15);   // 船殼側向／上下運動推開或吸回的水（橫搖時兩舷一正一負）
    splat(px+ox*Rq*.6,pz+oz*Rq*.6,Rq,Rq,0,0,q*.65,q*.35,0,0);splat(px+ox*2,pz+oz*2,Rf,Rf,0,0,0,0,.12*Math.min(1,sp*.3)*dt,K.foamGain*clamp(.03+.22*e*e,0,1.6)*(wet?1.8:1)*dt)}
  if(O.pre)return;
  if(vin>1){let n=cnt(clamp((vin-1)*7,0,36)*dz/4.4*dt*(wet?1.5:1)+0);for(;n>0;n--){const j=rs()*dz*.5,V=vin*rr(.9,1.8)+2,s=clamp(rr(.9,1.9)+vin*.18,.8,5);
      if(wet)spray(px-oz*j,rr(0,.5),pz+ox*j,-ox*V*rr(.2,.7)+v.x*.3,V*rr(.35,.75),-oz*V*rr(.2,.7)+v.z*.3,rr(.9,1.6),s*.7,s*2.2,rr(.45,.8),1,rr(.45,.8));
      else spray(px-oz*j+ox*rr(0,1.5),rr(0,.8),pz+ox*j+oz*rr(0,1.5),ox*V*rr(.35,.8)+v.x*.3,V*rr(.7,1.25),oz*V*rr(.35,.8)+v.z*.3,rr(.8,1.2)*(V/G0*1.4+.7),s*.6,s*1.9,rr(.28,.5),rnd()<.5?2:1,rr(.5,.85))}
    if(vin>2.5&&rnd()<dt*3*K.sprayN)mist(px+ox*2,rr(1,4),pz+oz*2,ox*rr(1,4),rr(1,3),oz*rr(1,4),rr(2.5,5),rr(2,4),rr(6,11),rr(.2,.4))}
  if(v.y>.8){let n=cnt(clamp((v.y-.8)*9,0,30)*dz/4.4*dt);for(;n>0;n--){const j=rs()*dz*.5,s=rr(1.2,2.8);
      spray(px-oz*j-ox*rr(0,1.5),rr(.6,1.5+v.y*1.3),pz+ox*j-oz*rr(0,1.5),ox*rr(0,1.3),-rr(.3,2),oz*rr(0,1.3),rr(.7,1.3),s*.7,s*1.5,.3,2,rr(.4,.75))}}}
// 每站水線資料（R1 的 surf 布局：[xa,ya,za,xb,yb,zb,A,dAdt]×NS）→ 排水波源＋水線特效
function surfSources(surf,NS,stZ,stDz,dt){for(let i=0;i<NS;i++){const o=i*8,xa=surf[o];if(xa!==xa)continue;const za=surf[o+2],xb=surf[o+3],zb=surf[o+5],dz=stDz?stDz[i]:4.4,s=bodyAtZ(stZ[i]);
    let ox=xa-xb,oz=za-zb;const w=Math.hypot(ox,oz);if(w<.05)continue;ox/=w;oz/=w;
    const Q=surf[o+7]*dz*K.srcGain;if(Q>.5||Q<-.5){const Rq=clamp(w*.36,Math.max(dz*1.3,R.C.dx*1.15),15),q=clamp(Q*.5/(Math.PI*Rq*Rq),-1.5,1.5)*dt;splat(xa+ox*Rq*.5,za+oz*Rq*.5,Rq,Rq,0,0,q*.65,q*.35,0,0);splat(xb-ox*Rq*.5,zb-oz*Rq*.5,Rq,Rq,0,0,q*.65,q*.35,0,0)}   // 半徑取約半個船寬：能量落在傳得遠的長波
    if(s&&dt>0){velAt(s,_a.set(xa,surf[o+1],za),dt,_b);wlSide(xa,za,ox,oz,_b,dz,dt,deckWet[i*2]);velAt(s,_a.set(xb,surf[o+4],zb),dt,_b);wlSide(xb,zb,-ox,-oz,_b,dz,dt,deckWet[i*2+1])}}}
// 通用剛體（非 R1 路徑：其他艦、測試）：addBody(id,{dk,T,z0,z1[,n]}) 以甲板表建剖面多邊形，setBody(id,Matrix4) 後由這裡自己算每站水線
const GB=new Map();
function addBody(id,o){const n=o.n||Math.max(2,Math.round((o.z1-o.z0)/4.4)),dz=(o.z1-o.z0)/n,st=[];for(let i=0;i<n;i++){const z=o.z0+(i+.5)*dz,d=o.dk?ydk({dk:o.dk},z):[o.D||6,o.B/2,o.B/2],T=o.T||6,bw=Math.max(.4,d[2]),bd=Math.max(.4,d[1]);
    st.push({z,A:-1,p:[-bd,d[0],-bw,0,-bw*.93,-T*.72,-bw*.5,-T,bw*.5,-T,bw*.93,-T*.72,bw,0,bd,d[0]]})}
  GB.set(id,{id,kind:o.kind||'hull',name:o.name||String(id),z0:o.z0,z1:o.z1,dz,st,M:new THREE.Matrix4(),alive:true,surf:new Float32Array(n*8),stZ:Float32Array.from(st,s=>s.z),stDz:new Float32Array(n).fill(dz)});begin();return id}
function setBody(id,M){const b=GB.get(id);if(b)b.M.copy(M)}
function removeBody(id){GB.delete(id);const s=BS.get(id);if(s)s.alive=false}
// 剖面多邊形（局部 x,y）被世界水平面 y=0 截斷：沒入面積與兩個交點（a＝左舷側）
const _px=new Float64Array(24),_py=new Float64Array(24);
function sectClip(p,z,e,out,o){let n=0,A=0,ax=NaN,ay=0,bx=NaN,by=0;const N=p.length/2,c=e[9]*z+e[13];
  let x0=p[N*2-2],y0=p[N*2-1],w0=e[1]*x0+e[5]*y0+c;
  for(let i=0;i<N;i++){const x1=p[i*2],y1=p[i*2+1],w1=e[1]*x1+e[5]*y1+c;
    if((w0<=0)!==(w1<=0)){const t=w0/(w0-w1),xi=x0+(x1-x0)*t,yi=y0+(y1-y0)*t;_px[n]=xi;_py[n++]=yi;if(ax!==ax||xi<ax){ax=xi;ay=yi}if(bx!==bx||xi>bx){bx=xi;by=yi}}
    if(w1<=0){_px[n]=x1;_py[n++]=y1}x0=x1;y0=y1;w0=w1}
  for(let i=0;i<n;i++){const j=(i+1)%n;A+=_px[i]*_py[j]-_px[j]*_py[i]}A=Math.abs(A)*.5;
  if(ax===ax&&bx-ax>1e-3){out[o]=e[0]*ax+e[4]*ay+e[8]*z+e[12];out[o+1]=0;out[o+2]=e[2]*ax+e[6]*ay+e[10]*z+e[14];out[o+3]=e[0]*bx+e[4]*by+e[8]*z+e[12];out[o+4]=0;out[o+5]=e[2]*bx+e[6]*by+e[10]*z+e[14]}else out[o]=out[o+1]=out[o+2]=out[o+3]=out[o+4]=out[o+5]=NaN;
  return A}
function bodySurf(b,dt){const e=b.M.elements,S=b.surf;for(let i=0;i<b.st.length;i++){const s=b.st[i],A=sectClip(s.p,s.z,e,S,i*8);S[i*8+6]=A;S[i*8+7]=s.A<0||dt<=0?0:(A-s.A)/dt;s.A=A}}

// ---------- 推進 ----------
// ctx＝R1 的每幀資料（bodies、surf、NS、stZ、stDz、ctr）；沒有時只跑通用剛體與排程
function stepOnce(dt,ctx){const tj=performance.now();fT=dt;O.T+=dt;OU.uTime.value=O.T;
  if(ctx&&ctx.ctr)recenter(ctx.ctr.x,ctx.ctr.z);else if(GB.size){let x=0,z=0,n=0;for(const b of GB.values()){const e=b.M.elements,zc=(b.z0+b.z1)/2;x+=e[8]*zc+e[12];z+=e[10]*zc+e[14];n++}recenter(x/n,z/n)}
  runSched(dt);
  if(ctx&&ctx.bodies){bodySync(ctx.bodies);if(ctx.surf)surfSources(ctx.surf,ctx.NS,ctx.stZ,ctx.stDz,dt)}
  else if(GB.size){bodySync(GB.values());for(const b of GB.values()){bodySurf(b,dt);surfSources(b.surf,b.st.length,b.stZ,b.stDz,dt)}}
  O.stat.js+=performance.now()-tj;gpuStep(dt);O.idle=emits.length||jobs.length?0:O.idle+dt}
function advance(dt,ctx){if(!O.on||dt<=0)return;const n=Math.max(1,Math.ceil(dt/.1001));for(let i=0;i<n;i++)stepOnce(dt/n,ctx)}

// ---------- 開關 ----------
function ensure(){const t=tierNow();if(!R||R.tier!==t){build(t);return true}if(R.pm&&R.pm.defines.SEAQ!==Math.max(1,LOOK.q)){R.pm.defines.SEAQ=Math.max(1,LOOK.q);R.pm.needsUpdate=true}return false}
function begin(o){ensure();if(!O.on){O.on=true;O.idle=0;if(o&&o.x!==undefined){O.cx=o.x;O.cz=o.z}if(R.s){OU.uOcC.value.set(O.cx,O.cz,1/R.C.size,1);clearSim()}if(!O.fol){O.fol=1;for(const q of SPL)follow(q.fo)}}return O}
function end(){O.on=false;O.sf=false;O.und=0;OU.uOcC.value.w=0;if(!R)return;R.spr.mesh.visible=R.fxp.mesh.visible=R.dec.mesh.visible=false;if(R.patch)R.patch.visible=false;const sm=window.__SEA;if(sm)sm.stencilWrite=false;for(const f of O.onEnd)try{f()}catch(e){}}
// 清空全部狀態（往回拖、重播、結束）；keepOn＝保留啟用
function reset(seed){_s=seed||7;O.T=0;OU.uTime.value=0;jobs.length=emits.length=0;BS.clear();deckWet.fill(0);for(const b of GB.values())for(const s of b.st)s.A=-1;OCW.reset();O.idle=0;O.pre=false;O.scrub=0;
  if(R){R.spr.clear();R.fxp.clear();R.dec.clear();clearSim()}fired.clear();evI=0;for(const f of O.onReset)try{f()}catch(e){console.warn(e)}}
O.onReset=[];O.onFrame=[];O.onEnd=[];
// 主迴圈每幀呼叫一次：沒被 drive／SINK_FX.frame 推進的那一幀自己依畫面時間推進（通用剛體、一般爆炸）
function frame(rdt){if(!O.on)return;if(ensure()){O.on=false;begin()}
  if(!O.driven){const dt=SINKCIN.active?SINKCIN.cdt:(M.paused&&!VW.on?0:Math.min(rdt,.1));if(dt>0)advance(dt,null);if((O.idle>90&&!GB.size)||(O.sf&&!SINKCIN.active&&++O.und>20)){end();return}}else O.und=0;O.driven=false;   // 由 SINK_FX 驅動的過場結束（或被跳過／重設）後自動關閉
  for(const f of O.onFrame)f(rdt);
  R.spr.flush();R.fxp.flush();R.dec.flush();O.stat.spr=R.spr.hi;O.stat.fxp=R.fxp.hi;O.stat.dec=R.dec.hi;O.stat.frames++;
  const sm=window.__SEA;if(R.patch){R.patch.visible=true;R.patch.position.set(O.cx,0,O.cz);R.patch.updateMatrix();R.patch.updateMatrixWorld(true);
    if(sm&&!sm.stencilWrite){sm.stencilWrite=true;sm.stencilWriteMask=0;sm.stencilFunc=THREE.NotEqualStencilFunc;sm.stencilRef=1}}}
const waterHeight=(x,z,t)=>OCW.rings(x,z,t==null?O.T:t)+(LOOK.q>0?OCW.swell(x,z,SEAU.uT.value,SEAU.uHt.value):0);
function waterNormal(x,z,out){const e=2,hx=waterHeight(x+e,z)-waterHeight(x-e,z),hz=waterHeight(x,z+e)-waterHeight(x,z-e);return (out||V3()).set(-hx/(2*e),1,-hz/(2*e)).normalize()}
// 讓既有的平貼貼花（2×2 的水平方片：舊水花泡沫圈、油污、漩渦）跟著波面起伏
function follow(mesh,seg){const m=mesh.material;if(!m||m.userData.ocnF)return;m.userData.ocnF=1;const g=new THREE.PlaneGeometry(2,2,seg||10,seg||10);g.rotateX(-Math.PI/2);mesh.geometry=g;
  m.onBeforeCompile=sh=>{sh.uniforms.tOcS=OU.tOcS;sh.uniforms.uOcC=OU.uOcC;sh.uniforms.uT=SEAU.uT;sh.uniforms.uAmp=SEAU.uAmp;sh.uniforms.uHt=SEAU.uHt;
    sh.vertexShader='uniform float uT,uAmp,uHt;\n'+GL_H+SEAW+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      {vec2 wp=(modelMatrix*vec4(position,1.)).xz;float sr=length(wp-cameraPosition.xz)/max(uAmp,.001);transformed.y+=ocnH(wp)+(uAmp>0.?seaWave(wp,uT,uHt*(1.-smoothstep(vec4(.55),vec4(1.),sr/vec4(74.4,47.3,31.5,19.2)))).x:0.);}`)};m.needsUpdate=true}
/*P2_END*/
