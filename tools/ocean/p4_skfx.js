
// ===== 沉沒特效 SKFX：火、煙、蒸汽、火星走 OCEAN 的 FXP 粒子（一次繪製）；斷口／破洞的水幕是一張合批的動態網格（噪聲流動著色）=====
const SKFX=(()=>{
const O=OCEAN,I=O._,FX=O.fx,rnd=I.rnd,rs=I.rs,rr=I.rr,later=I.later,emitter=I.emitter,TAU=6.2831853;
const _p=V3(),_q=V3(),_d=V3(),_u=V3(),_m=new THREE.Matrix4();
const F=()=>I.R.fxp,fc=n=>{n*=I.R.C.k;const i=n|0;return i+(rnd()<n-i?1:0)};
// 火（heat>0：依溫度發光，冷卻後變成反照率 alb 的煙）、煙、蒸汽、火星
function fire(x,y,z,vx,vy,vz,life,s0,s1,heat,cool,alb,k,g){F().add(x,y,z,vx,vy,vz,life,s0,s1,k||1,g==null?-.5:g,3,alb==null?.1:alb,.9,heat,cool)}
function smoke(x,y,z,vx,vy,vz,life,s0,s1,alb,al,k,g){F().add(x,y,z,vx,vy,vz,life,s0,s1,k||.8,g==null?-.3:g,3,alb,al,0,0)}
function steam(x,y,z,vx,vy,vz,life,s0,s1,al){F().add(x,y,z,vx,vy,vz,life,s0,s1,.9,-.22,3,.95,al,0,0)}
function spark(x,y,z,vx,vy,vz,life,s,heat,cool){F().add(x,y,z,vx,vy,vz,life,s,s*.6,.12,1,4,.5,.95,heat,cool)}
// 全螢幕閃光
const SCR=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,uniforms:{k:{value:0},c:{value:new THREE.Color(1,.9,.72)}},
  vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform float k;uniform vec3 c;varying vec2 vU;void main(){gl_FragColor=vec4(c*k*(1.-.4*length(vU-.5)),1.);}'}));
SCR.frustumCulled=false;SCR.visible=false;SCR.renderOrder=9;scene.add(SCR);
let flT=-1e9,flK=0,flD=.6;function flash(k,d){if(O.pre)return;flT=O.T;flK=k*(window.__ACCF??1);flD=d||.6}
// 一般爆炸：閃光 → 火球（多層、溫度帶噪聲）→ 黑煙 → 火星
function boomFx(x,y,z,r,o){o=o||{};const n=o.n||1;
  for(let i=fc(2);i>0;i--)fire(x,y,z,0,2,0,.3,r*1.1,r*2.4,1.9,6,.3,1,0);
  for(let i=fc(9*n);i>0;i--){_d.set(rs(),rs()*.8+.3,rs()).normalize();const v=r*rr(1.2,3.2);fire(x+_d.x*r*.2,y+_d.y*r*.2,z+_d.z*r*.2,_d.x*v,_d.y*v,_d.z*v,rr(1.3,2.4),r*.45,r*rr(1,1.5),rr(1.3,1.7),rr(1,1.8),.04,1.6,-.9)}
  for(let i=fc(8*n);i>0;i--){_d.set(rs(),rs()*.6+.4,rs()).normalize();const v=r*rr(.5,1.6);smoke(x+_d.x*r*.3,y+_d.y*r*.3,z+_d.z*r*.3,_d.x*v,_d.y*v+2,_d.z*v,rr(5,10),r*.5,r*rr(1.8,2.8),rr(.02,.08),rr(.55,.85),.9,-.28)}
  if(!o.noSpark)for(let i=fc(16*n);i>0;i--){_d.set(rs(),rs()*.7+.5,rs()).normalize();const v=r*rr(2,6);spark(x,y,z,_d.x*v,_d.y*v,_d.z*v,rr(1,2.6),rr(.25,.6)*Math.max(1,r*.08),rr(1,1.5),rr(.4,.9))}}
// 持續燃燒（釘在船座標 lp；沒入水中就熄滅冒白汽）
function fireAt(lp,size,dur){const L=lp.clone?lp.clone():V3(lp[0],lp[1],lp[2]);let out=false;
  emitter(dur,(u,dt)=>{if(out)return;const s=I.shipToWorld(L,_p);if(!s)return;if(_p.y<.6){out=true;for(let i=fc(6);i>0;i--)steam(_p.x+rs()*2,1,_p.z+rs()*2,rs()*2,rr(3,7),rs()*2,rr(3,6),size*2,size*rr(6,10),rr(.35,.6));return}
    const k=1-u*u*.6;let n=fc(13*dt*k*Math.min(2,size)+rnd()*.3);for(;n>0;n--)fire(_p.x+rs()*size*1.5,_p.y+rnd()*size,_p.z+rs()*size*1.5,rs()*1.5,rr(2,5),rs()*1.5,rr(.9,1.7),size*rr(1.4,2.4),size*rr(3,4.5),rr(1.05,1.45),1.5,.03,1.2,-.8);
    n=fc(5*dt*k+rnd()*.3);for(;n>0;n--)smoke(_p.x+rs()*size,_p.y+size*2,_p.z+rs()*size,rs(),rr(3,6),rs(),rr(7,12),size*2.5,size*rr(9,14),rr(.02,.06),rr(.45,.7),.7,-.3)})}
// 蒸汽噴出（鍋爐進水：煙囪與通風筒冒白色蒸汽）
function steamVent(lp,pw,dur){const L=lp.clone?lp.clone():V3(lp[0],lp[1],lp[2]);
  emitter(dur,(u,dt)=>{const s=I.shipToWorld(L,_p);if(!s)return;const e=s.M.elements;_u.set(e[4],e[5],e[6]).normalize();if(_p.y<-2){if(rnd()<dt*5)FX.bubbles(_p.x,_p.z,6,1.2);return}
    const k=pw*(1-u*.7);let n=fc(16*dt*k+rnd()*.4);for(;n>0;n--){const V=rr(10,24)*Math.sqrt(pw);steam(_p.x+rs(),_p.y+rs(),_p.z+rs(),_u.x*V+rs()*3,Math.abs(_u.y)*V*.8+4+rs()*2,_u.z*V+rs()*3,rr(5,9),rr(2,3.5),rr(13,22)*Math.sqrt(pw),rr(.3,.55))}})}

// ---------- 彈藥庫殉爆（分段）----------
// 裂縫閃光（0–0.45 s）→ 起爆閃白＋火球（白熱核心、橘色外焰、黑煙球）→ 蕈狀雲（柱＋帽，約 40 秒升到數百公尺）→ 海面衝擊波環 → 帶煙尾的碎片、二次爆炸 → 火雨落海（水花在 OCEAN 的 mag 事件）
const mags=[];
// 蕈狀雲雲頂高度（公尺；t＝錄製時間，預設現在）：給導演鏡頭跟拍用。沒有殉爆時回傳 0
function cloudTop(t){t=t==null?O.T:t;let top=0;for(const m of mags){const a=t-m.t;if(a<0)continue;const tau=a-.7;let h=m.y+m.Rf*Math.min(1,a/.5)*1.2;if(tau>0)h=m.y+m.Rf+(520*m.s-45)/.55*(1-Math.exp(-.55*tau))+45*tau+m.Rf*2.5;if(h>top){top=h;cloudTop.x=m.x;cloudTop.z=m.z}}return top}
function magFx(e){const lp=e.lp?V3(e.lp[0],e.lp[1],e.lp[2]):null,P0=V3(e.p[0],Math.max(4,e.p[1]),e.p[2]),s=Math.cbrt((e.yield||800)/600),Rf=52*s,t0=.45;mags.push({t:O.T+t0,x:P0.x,y:P0.y,z:P0.z,s,Rf});
  for(let i=0;i<9;i++)later(i*.05+rnd()*.03,()=>{const q=_q.copy(P0);if(lp&&I.shipToWorld(_d.set(lp.x+rs()*12,lp.y+rr(2,9),lp.z+rs()*26),_p))q.copy(_p);q.y=Math.max(q.y,1.5);
    fire(q.x,q.y,q.z,rs()*4,rr(6,16),rs()*4,rr(.25,.5),rr(4,8),rr(10,18),rr(1.5,2),5,.05,1.5,-1);for(let j=fc(5);j>0;j--)spark(q.x,q.y,q.z,rs()*18,rr(14,40),rs()*18,rr(.6,1.4),rr(.4,.8),1.4,.8);flash(.03+i*.008,.1)});
  later(t0,()=>{const x=P0.x,y=P0.y,z=P0.z;flash(.5,.28);
    for(let i=fc(3);i>0;i--)fire(x,y+Rf*.2,z,0,6,0,.45,Rf*1.6,Rf*3.4,2.2,4.5,.3,1,0);
    for(let i=fc(58);i>0;i--){_d.set(rs(),rs()*.7+.45,rs()).normalize();const v=rr(22,64)*s;fire(x+_d.x*Rf*.25,y+Math.abs(_d.y)*Rf*.25,z+_d.z*Rf*.25,_d.x*v,_d.y*v,_d.z*v,rr(10,15),Rf*.5,Rf*rr(1.1,1.6),rr(1.6,2.2),rr(.5,.9),.04,1.2,-1.3)}
    for(let i=fc(40);i>0;i--){_d.set(rs(),rs()*.6+.35,rs()).normalize();const v=rr(60,115)*s;fire(x,y,z,_d.x*v,_d.y*v,_d.z*v,rr(1.8,3),Rf*.3,Rf*rr(.7,1.1),rr(1.2,1.5),1.4,.03,2.2,-.6)}
    for(let i=fc(50);i>0;i--){_d.set(rs(),rs()*.5+.4,rs()).normalize();const v=rr(14,42)*s;smoke(x+_d.x*Rf*.4,y+Math.abs(_d.y)*Rf*.4,z+_d.z*Rf*.4,_d.x*v,_d.y*v,_d.z*v,rr(12,20),Rf*.55,Rf*rr(1.4,2),rr(.015,.05),rr(.7,.92),.7,-.5)}
    // 碎片：亮的火星拖線（火雨），其中幾塊大的拖黑煙尾；落點交給海水做水花
    for(let i=fc(70);i>0;i--){_d.set(rs(),rr(.25,1.4),rs()).normalize();const v=rr(45,125)*s;spark(x,y+5,z,_d.x*v,_d.y*v,_d.z*v,rr(4,9),rr(.7,1.8),rr(1.1,1.5),rr(.12,.3))}
    for(let i=fc(9);i>0;i--){const a=rnd()*TAU,el=rr(.5,1.25),v=rr(55,95)*s,vx=Math.cos(a)*Math.cos(el)*v,vy=Math.sin(el)*v,vz=Math.sin(a)*Math.cos(el)*v,T=2*vy/9.81,hot=rnd()<.6;
      emitter(Math.min(T,12),(u,dt,t)=>{const px=x+vx*t,py=y+vy*t-4.905*t*t,pz=z+vz*t;if(py<0)return;let n=fc(11*dt+rnd()*.5);for(;n>0;n--){if(hot&&t<T*.6)fire(px,py,pz,rs()*2,rs()*2,rs()*2,rr(2,3.6),rr(3,4.5),rr(8,12),rr(.9,1.3),1.2,.03,1.4,-.15);else smoke(px,py,pz,rs()*2,rs()*2,rs()*2,rr(3.5,6.5),rr(3,4.5),rr(9,14),rr(.02,.06),rr(.5,.8),1.2,-.1)}});
      later(Math.min(T,12),()=>FX.crown(x+vx*T,z+vz*T,rr(3,5.5),vy,{n:.8}))}
    I.R.dec.add(3,x,z,Rf*.8,680*s,1.9,.55,1);
    // 蕈狀雲：柱（30 秒內從底部往上送煙，20 秒約升到 1 km）＋帽（一批高速、浮力大的大煙團：3 秒約 0.8 km、12 秒約 1.4 km、40 秒約 2.6 km，寬約 700 m；雲頂高度見 cloudTop）
    emitter(30,(u,dt)=>{let n=fc(9*dt*(1-u*.6)+rnd()*.4);for(;n>0;n--){const hot=u<.12,vu=rr(120,200)*s;if(hot)fire(x+rs()*Rf*.3,rr(8,60),z+rs()*Rf*.3,rs()*8,vu,rs()*8,rr(26,40),Rf*.6,Rf*rr(2.2,3.2),rr(.9,1.4),.6,rr(.03,.07),.45,-1.6);
      else smoke(x+rs()*Rf*.3,rr(8,60),z+rs()*Rf*.3,rs()*8,vu,rs()*8,rr(30,50),Rf*.6,Rf*rr(2.2,3.4),rr(.04,.1),rr(.6,.85),.45,-1.6)}},.3);
    later(.7,()=>{for(let i=fc(64);i>0;i--){const a=rnd()*TAU,q=Math.sqrt(rnd()),vr=rr(15,48)*s*q;fire(x+Math.cos(a)*Rf*.5*q,y+Rf*rr(.3,1),z+Math.sin(a)*Rf*.5*q,Math.cos(a)*vr,rr(380,520)*s,Math.sin(a)*vr,rr(45,70),Rf*1.2,Rf*rr(5,8),rr(.8,1.4),.3,rr(.07,.17),.55,-2.5)}});
    // 二次爆炸：彈藥陸續誘爆
    for(let i=0;i<5;i++)later(rr(1,6.5),()=>{let q=null;if(lp&&I.shipToWorld(_d.set(lp.x+rs()*14,lp.y+rr(3,12),lp.z+rs()*42),_p)&&_p.y>1)q=_p;else q=_p.set(x+rs()*40,rr(20,90),z+rs()*40);boomFx(q.x,q.y,q.z,rr(9,17));flash(.06,.2)})})}
// ---------- 命中（魚雷／炸彈／飛彈；水的部分在 OCEAN）----------
function hitFx(e){const p=e.p,E=e.E||1,w=e.w,lp=e.lp;if(w==='near')return;
  if(w==='torp'){boomFx(p[0],Math.max(1.5,p[1]+3),p[2],5*Math.sqrt(E),{n:.4});for(let i=fc(3);i>0;i--)smoke(p[0]+rs()*3,rr(2,8),p[2]+rs()*3,rs()*3,rr(6,14),rs()*3,rr(4,7),4,rr(10,15),rr(.14,.3),rr(.3,.45),.8,-.2);flash(.05,.2);return}   // 魚雷：以白色水柱為主，只帶一點灰煙
  const r=(w==='bomb'?12:w==='hpn'?11:8)*Math.sqrt(E);boomFx(p[0],p[1]+1,p[2],r);flash(.07,.25);if(lp&&p[1]>1.5)fireAt(lp,clamp(r*.16,1,2.4),rr(18,34))}
// ---------- 斷裂 ----------
const faces=[],holes=[];
function crackFx(e,ctx){const z=e.z;emitter(2.6,(u,dt)=>{for(let k=0;k<2;k++){if(!I.shipToWorld(_d.set(rs()*17,rr(6,9.5),z+rs()*1.5),_p)||_p.y<.5)continue;let n=fc(30*dt+rnd()*.5);for(;n>0;n--)spark(_p.x,_p.y,_p.z,rs()*9,rr(3,16),rs()*9,rr(.5,1.3),rr(.25,.5),1.3,1);
      if(rnd()<dt*7)smoke(_p.x,_p.y,_p.z,rs()*3,rr(2,6),rs()*3,rr(3,6),2,rr(7,11),rr(.25,.45),rr(.3,.5),1,-.15)}})}
function splitFx(e,ctx){const z=e.z;if(!faces.find(f=>Math.abs(f.z-z)<1))faces.push({z,t:O.T});if(O.old>0)return;
  for(let i=0;i<4;i++)later(i*.18,()=>{if(!I.shipToWorld(_d.set(rs()*14,rr(1,9),z),_p)||_p.y<.5)return;boomFx(_p.x,_p.y,_p.z,rr(4,7),{n:.5});for(let j=fc(4);j>0;j--)steam(_p.x+rs()*4,_p.y,_p.z+rs()*4,rs()*4,rr(4,10),rs()*4,rr(4,7),4,rr(12,18),rr(.3,.5))});
  emitter(5,(u,dt)=>{if(!I.shipToWorld(_d.set(rs()*16,rr(0,9),z+rs()*2),_p)||_p.y<.5)return;let n=fc(26*dt*(1-u)+rnd()*.4);for(;n>0;n--)spark(_p.x,_p.y,_p.z,rs()*12,rr(-4,10),rs()*12,rr(.6,1.5),rr(.25,.55),1.3,.9);
    if(rnd()<dt*6)smoke(_p.x,_p.y,_p.z,rs()*3,rr(2,7),rs()*3,rr(5,9),3,rr(10,16),rr(.2,.4),rr(.35,.55),.9,-.2)})}
// ---------- 斷口／破洞的水幕（海水灌進敞開的斷面或破口）----------
// 一張合批的動態網格：每道水幕是一條 2×(NV) 的帶子，頂邊＝開口處的水線（世界座標），沿「往船內＋往下」的方向流 L 公尺；著色＝沿流向捲動的噪聲白水
const NQ=14,NV=6,FL=(()=>{const g=new THREE.BufferGeometry(),pos=new Float32Array(NQ*NV*2*3),uv=new Float32Array(NQ*NV*2*2),aa=new Float32Array(NQ*NV*2*2),idx=[];
  for(let q=0;q<NQ;q++)for(let j=0;j<NV;j++){const o=(q*NV+j)*2;uv.set([0,j/(NV-1),1,j/(NV-1)],o*2);if(j<NV-1)idx.push(o,o+1,o+2,o+1,o+3,o+2)}
  g.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setAttribute('aa',new THREE.BufferAttribute(aa,2).setUsage(THREE.DynamicDrawUsage));g.setIndex(idx);g.setDrawRange(0,0);
  const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,fog:true,uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{tSea:{value:null},uTime:{value:0},uAmb:{value:null},uSun:{value:null}}]),
    vertexShader:`attribute vec2 aa;varying vec2 vU,vA;
#include <fog_pars_vertex>
      void main(){vU=uv;vA=aa;vec4 mvPosition=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
      }`,
    fragmentShader:`uniform sampler2D tSea;uniform float uTime;uniform vec3 uAmb,uSun;varying vec2 vU,vA;
#include <fog_pars_fragment>
      void main(){float n=texture2D(tSea,vec2(vU.x*vA.y*.11+vA.y,vU.y*.35-uTime*.42)).a,n2=texture2D(tSea,vec2(vU.x*vA.y*.31-vA.y*3.,vU.y*.8-uTime*.9)).a;
        float s=smoothstep(.52,.74,n*.55+n2*.45+(1.-vU.y)*.16),a=(.35+.65*s)*smoothstep(0.,.08,vU.x)*smoothstep(1.,.92,vU.x)*smoothstep(0.,.06,vU.y)*(1.-vU.y*vU.y)*vA.x;if(a<.01)discard;
        gl_FragColor=vec4((uAmb*.9+uSun*.55)*(.62+.38*s),a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
      }`});
  mat.uniforms.tSea=SEAU.tSea;mat.uniforms.uTime=I.OU.uTime;mat.uniforms.uAmb=I.OU.uAmb;mat.uniforms.uSun=I.OU.uSun;
  const m=new THREE.Mesh(g,mat);m.frustumCulled=false;m.renderOrder=2;m.visible=false;scene.add(m);return {m,g,pos,aa,n:0}})();
// 放一道水幕：頂邊 a→b（世界）、流向 d（單位向量）、長度 L、強度 k
function flow(a,b,d,L,k,sag){if(FL.n>=NQ||k<.03)return;const q=FL.n++,P=FL.pos,A=FL.aa,w=a.distanceTo(b);for(let j=0;j<NV;j++){const v=j/(NV-1),o=(q*NV+j)*2,dy=-(sag||0)*v*v*L;
    P[o*3]=a.x+d.x*L*v;P[o*3+1]=a.y+d.y*L*v+dy;P[o*3+2]=a.z+d.z*L*v;P[o*3+3]=b.x+d.x*L*v;P[o*3+4]=b.y+d.y*L*v+dy;P[o*3+5]=b.z+d.z*L*v;A[o*2]=A[o*2+2]=k;A[o*2+1]=A[o*2+3]=w}}
const _fa=V3(),_fb=V3(),_fd=V3(),_fv=V3();
function flowsUpdate(ctx,dt){FL.n=0;if(!ctx||!ctx.surf){FL.m.visible=false;return}const S=ctx.surf;
  // 斷面：頂邊＝斷面那一站的水線弦，往該截船身的內側＋往下流；強度隨斷面往下沉的速度
  for(const f of faces)for(const sd of [-1,1]){const s=I.bodyAtZ(f.z+sd*1.5);if(!s)continue;let bi=-1,bd=9;for(let i=0;i<ctx.NS;i++){const d=Math.abs(ctx.stZ[i]-(f.z+sd*2.5));if(d<bd&&S[i*8]===S[i*8]){bd=d;bi=i}}if(bi<0)continue;const o=bi*8;
      _fa.set(S[o],0,S[o+2]);_fb.set(S[o+3],0,S[o+5]);const e=s.M.elements;_fd.set(e[8]*sd,e[9]*sd,e[10]*sd);   // 船座標 ±z → 世界：往這一截的內側
      const off=(f.z-ctx.stZ[bi]);_fa.addScaledVector(_fd,off*sd);_fb.addScaledVector(_fd,off*sd);_fd.multiplyScalar(.5);_fd.y-=.85;_fd.normalize();
      I.velAt(s,_fv.copy(_fa).add(_fb).multiplyScalar(.5),Math.max(dt,1e-3),_d);const k=clamp(.25+Math.max(0,-_d.y)*.35+(O.T-f.t<6?.5:0),0,1);
      flow(_fa,_fb,_fd,rr(7,7.6),k,.12);if(dt>0&&!O.pre&&rnd()<dt*9*k){const t=rnd();FX.mist(_fa.x+(_fb.x-_fa.x)*t+_fd.x*4,rr(.5,2),_fa.z+(_fb.z-_fa.z)*t+_fd.z*4,rs()*2,rr(1,4),rs()*2,rr(2,4),rr(2,3.5),rr(6,10),rr(.2,.4));FX.foamAdd(_fa.x+(_fb.x-_fa.x)*t,_fa.z+(_fb.z-_fa.z)*t,7,.12,.1)}}
  // 破口：洞在水線附近時，海水從洞的上緣往裡灌
  for(const h of holes){const s=I.shipToWorld(h.lp,_p);if(!s||_p.y>h.r+.5||_p.y<-h.r-2.5)continue;const e=s.M.elements,sx=h.lp.x>=0?1:-1;_d.set(e[8],e[9],e[10]).normalize();   // 沿艦長方向
    _u.set(e[0]*sx,e[1]*sx,e[2]*sx).normalize();const hw=Math.sqrt(Math.max(.5,h.r*h.r-_p.y*_p.y));_fa.copy(_p).addScaledVector(_d,-hw);_fb.copy(_p).addScaledVector(_d,hw);_fa.y=_fb.y=.05;
    _fd.copy(_u).multiplyScalar(-.55);_fd.y-=.8;_fd.normalize();flow(_fa,_fb,_fd,Math.min(5,h.r+2),clamp(.5+(h.r-Math.abs(_p.y))*.2,.2,1),.1);
    if(dt>0&&!O.pre&&rnd()<dt*5)FX.foamAdd(_p.x+_u.x*2,_p.z+_u.z*2,4,.1,.1)}
  FL.g.setDrawRange(0,FL.n*(NV-1)*6);FL.m.visible=FL.n>0;if(FL.n){FL.g.attributes.position.needsUpdate=true;FL.g.attributes.aa.needsUpdate=true}}
// ---------- 鍋爐艙進水 → 白色蒸汽（由錄製的各艙進水量判斷；沒有進水資料時可用事件 {type:'steam',lp,pw,dur}）----------
let stm=0,stmIdx=null,stmRec=null;
function boilerCheck(ctx){const rec=ctx.rec;if(!rec||!rec.fl||!rec.comp)return;if(stmRec!==rec){stmRec=rec;stmIdx=[];rec.comp.forEach((c,i)=>{if(/^B[OI][PS]/.test(c))stmIdx.push(i)})}if(!stmIdx.length)return;
  const NC=rec.comp.length,f=Math.min(rec.n-1,Math.max(0,Math.round(ctx.t/rec.dt)));let w=0;for(const i of stmIdx)w+=rec.fl[f*NC+i];
  if(stm<1&&w>250){stm=1;steamVent(V3(0,33,27),1,14);steamVent(V3(rs()*6,13,rr(-6,14)),.6,10)}
  if(stm<2&&w>2500){stm=2;steamVent(V3(0,33,27),1.8,18);for(let i=0;i<3;i++)steamVent(V3(rs()*9,rr(11,14),rr(-9,16)),.8,rr(8,14))}}
// ---------- 事件與每幀 ----------
const EV={hit(e){if(e.lp&&e.w!=='near'&&e.w!=='agm'){const L=V3(e.lp[0],e.lp[1],e.lp[2]);if(!holes.find(h=>h.lp.distanceTo(L)<3)&&holes.length<8)holes.push({lp:L,r:e.r||4})}if(O.old>0)return;hitFx(e)},
  keelBlast(e){if(O.old>0)return;flash(.08,.3)},
  crackStart(e,ctx){if(O.old>0)return;crackFx(e,ctx)},split:splitFx,
  breakDone(e,ctx){if(O.old>0)return;for(let i=0;i<3;i++)if(I.shipToWorld(_d.set(rs()*14,rr(2,9),e.z),_p)&&_p.y>.5)boomFx(_p.x,_p.y,_p.z,rr(3,5),{n:.4})},
  mag(e){if(O.old>0){mags.push({t:O.T-O.old+.45,x:e.p[0],y:Math.max(4,e.p[1]),z:e.p[2],s:Math.cbrt((e.yield||800)/600),Rf:52*Math.cbrt((e.yield||800)/600)});return}magFx(e)},
  turretOff(e){if(O.old>0||!e.p)return;const p=e.p;boomFx(p[0],p[1],p[2],9);const id=e.b;if(id==null)return;
    emitter(9,(u,dt)=>{const s=I.BS.get(id);if(!s||!s.alive)return;const L=e.lp||[0,8,(s.z0+s.z1)/2];_p.set(L[0],L[1],L[2]).applyMatrix4(s.M);if(_p.y<1)return;let n=fc(24*dt+rnd()*.5);for(;n>0;n--){if(u<.5&&rnd()<.5)fire(_p.x+rs()*2,_p.y+rs()*2,_p.z+rs()*2,rs()*2,rs()*2,rs()*2,rr(1.2,2.2),3,rr(7,10),rr(1,1.4),1.3,.03,1.3,-.2);else smoke(_p.x+rs()*2,_p.y+rs()*2,_p.z+rs()*2,rs()*2,rs()*2+1,rs()*2,rr(4,8),3.5,rr(10,16),rr(.02,.06),rr(.55,.8),1.1,-.12)}})},
  bridgeOff(e){if(O.old>0||!e.p)return;for(let i=fc(6);i>0;i--)smoke(e.p[0]+rs()*5,rr(2,8),e.p[2]+rs()*5,rs()*3,rr(2,6),rs()*3,rr(5,9),4,rr(12,18),rr(.3,.5),rr(.3,.5),.9,-.15)},
  funnelOff(e){if(O.old>0||!e.p)return;for(let i=fc(10);i>0;i--)steam(e.p[0]+rs()*4,rr(1,5),e.p[2]+rs()*4,rs()*3,rr(4,10),rs()*3,rr(5,9),4,rr(14,22),rr(.35,.6))},
  steam(e){if(O.old>0||!e.lp)return;steamVent(V3(e.lp[0],e.lp[1],e.lp[2]),e.pw||1,e.dur||12)}};
O.onEv.push((e,ctx)=>{const h=EV[e.type];if(h)h(e,ctx)});
O.onSf.push((ctx,t,dt)=>{boilerCheck(ctx);flowsUpdate(ctx,dt)});
O.onReset.push(()=>{faces.length=0;holes.length=0;mags.length=0;stm=0;flT=-1e9;FL.n=0;FL.g.setDrawRange(0,0);FL.m.visible=false;SCR.visible=false});
O.onEnd.push(()=>{SCR.visible=false;FL.m.visible=false});
O.onFrame.push(()=>{const u=(O.T-flT)/flD,k=u>=0&&u<1?flK*(1-u)*(1-u):0;SCR.visible=k>.004&&O.on;SCR.material.uniforms.k.value=k;if(!O.on)FL.m.visible=false});
return {fire,smoke,steam,spark,flash,boomFx,fireAt,steamVent,magFx,hitFx,flow,flowsUpdate,cloudTop,mags,faces,holes,FL,SCR}})();
window.__SKFX=SKFX;
/*P4_END*/
