/*==OCEAN_SIM_BEGIN==*/
/* ===== 海水互動模擬＋沉沒特效（子代理 R2；介面 docs/ocean_interface.md、方法 docs/method_ocean.md）=====
   OCW   ：決定性的解析環狀波＋遊戲四道湧浪的 CPU 版（純計算、不依賴 three，可放進 Worker：OCW_make.toString()）。
   OCEAN ：跟著沉船的 GPU 波動方程網格（精緻 256²／1152 m、標準 128²／1024 m、省電＝關閉改貼花）。
           狀態貼圖 RGBA16F：R＝長波帶高度、G＝短波帶高度、B＝水下氣泡（乳青色）、A＝泡沫（正）／油（負）；三張輪替（Verlet：下一張＝f(現在, 上一張)）。
           波源貼圖 q（m/s）：每幀把所有波源畫成高斯／墨西哥帽（加法混合），步進時加「q 的變化量」（h_tt = c²∇²h + q_t）。
           畫面：一塊以艦為中心的補片網格（和原海面同一份著色＋模擬位移／斜率／泡沫／油），用模板緩衝把原海面在補片範圍內剔除（不改原海面著色器）。
           水花 SPR、火煙 FXP：instanced 粒子各一次繪製，軌跡在頂點著色器解析算（阻力、風、重力／浮力），預乘透明度（火＝加法、煙＝遮蔽，同一批）。
           貼花 DEC：跟著波面起伏的細分方片（泡沫圈、泡沫斑、油、衝擊波環、漩渦）；省電畫質的泡沫與油全靠它。
   SKFX  ：沉沒特效（殉爆分段、斷口水幕、鍋爐蒸汽、艙內水位、魚雷／炸彈命中），由事件觸發；window.SINK_FX＝R1 介面（ev／frame／reset／waterH）。
   沒有沉沒時 OCEAN.on＝false，OCEAN.frame() 第一行就返回；資源在第一次 begin() 才建立。 */
function OCW_make(){const G=9.81,L=[];let ht=.3;
  const KK=.00306796,D=[26,9,33,28,64,-12,60,88],W=[.910,1.141,1.400,1.790],PH=[0,1.7,4.1,2.3],A=[.52,.35,.21,.125];
  // 遊戲海面的四道湧浪（同 SEAW）；ts＝海面時間（SEAU.uT），f＝浪高倍率（過場 0.3）
  function swell(x,z,ts,f){let h=0;for(let i=0;i<4;i++)h+=A[i]*(Math.sin((x*D[i*2]+z*D[i*2+1])*KK-ts*W[i]+PH[i])-1);return h*(f==null?ht:f)}
  // 登記一個環狀波：{t,x,z,amp,R[,lam,tau]}；深水色散（群速＝相速一半）、高斯波包、1/√r 幾何衰減
  function add(o){const lam=o.lam||Math.max(14,3.4*o.R),k=6.2831853/lam,cp=Math.sqrt(G/k);L.push({t:o.t,x:o.x,z:o.z,a:o.amp,R:o.R,k,cp,cg:cp*.5,tau:o.tau||Math.max(8,lam*.3)});if(L.length>40)L.shift()}
  function rings(x,z,t){let h=0;for(let i=0;i<L.length;i++){const r=L[i],T=t-r.t;if(T<=0||T>r.tau*4)continue;const dx=x-r.x,dz=z-r.z,d=Math.sqrt(dx*dx+dz*dz),s=r.R+.35*r.cg*T,u=(d-r.cg*T)/s;if(u*u>9)continue;
    h+=r.a*Math.sqrt(r.R/(r.R+d))*Math.exp(-u*u)*Math.cos(r.k*(d-r.cp*T))*Math.exp(-T/r.tau)*Math.min(1,T*1.5)}return h}
  return {add,rings,swell,waterH(x,z,t,ts){return rings(x,z,t)+(ts==null?0:swell(x,z,ts))},reset(){L.length=0},list:L,setHt(v){ht=v}}}
const OCW=OCW_make();

const OCEAN=(()=>{
const TIERS=[{n:0,size:0,dx:0,np:1200,nf:500,nd:160,k:.4},{n:128,size:1024,dx:8,np:2600,nf:1000,nd:110,k:.68},{n:256,size:1152,dx:4.5,np:4096,nf:1600,nd:110,k:1}];
// 旋鈕：sprayN 水花數量、splashScale 水花尺寸、srcGain 排水波源倍率（>1＝電影化加強）、farBoost 遠處（>300 m）波紋斜率加強、c1/c2 兩頻帶波速、d1/d2 阻尼（1/s）
const K={sprayN:.7,splashScale:1.2,srcGain:1.1,waveK:.5,foamGain:.42,fo1:1.6,fo2:.085,farBoost:.6,farBoostH:.25,c1:14,c2:6.5,d1:.012,d2:.045,visc:2.5,fdif:1.2,sideGain:4,preWin:45,preH:1/6};
const O={on:false,T:0,tier:-1,cx:0,cz:0,K,TIERS,pre:false,scrub:false,driven:false,sf:false,und:0,idle:0,force:-1,stat:{steps:0,splats:0,spr:0,fxp:0,dec:0,ms:0,js:0,frames:0},sync:false};
let R=null,_s=7,shiftX=0,shiftZ=0,subN=0,fT=1/60;
const rnd=()=>{_s=_s+0x6D2B79F5|0;let t=Math.imul(_s^_s>>>15,1|_s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296},rs=()=>rnd()*2-1,rr=(a,b)=>a+(b-a)*rnd();
const _m=new THREE.Matrix4(),_m2=new THREE.Matrix4(),_a=V3(),_b=V3(),_c=V3(),_d=V3(),_cc=new THREE.Color();
const dummy=new THREE.DataTexture(new Uint8Array([0,0,0,0]),1,1);dummy.needsUpdate=true;
const OU={tOcS:{value:dummy},tOcD:{value:dummy},uOcC:{value:new THREE.Vector4(0,0,1,0)},uOcB:{value:new THREE.Vector2(0,1)},uTime:{value:0},uWind:{value:V3(-2,0,1.2)},uSunW:{value:SUND},uAmb:{value:V3(.4,.44,.5)},uSun:{value:V3(.6,.6,.55)},uSunY:{value:SUND.y}};
CINE.hooks.push(L=>{const s=L.sunI/Math.PI;OU.uAmb.value.set(L.up[0]*.78+L.dn[0]*.22,L.up[1]*.78+L.dn[1]*.22,L.up[2]*.78+L.dn[2]*.22);OU.uSun.value.set(s*L.sun[0],s*L.sun[1],s*L.sun[2])});CINE.hooks[CINE.hooks.length-1](CINE.cur);
// NaN／Inf 用位元判斷（Metal 的快速數學會把 isnan、比較式最佳化掉）；壞值一律當 0，海面不會整片變黑
const GL_NB=`bool ocBad(vec4 v){uvec4 b=floatBitsToUint(v)&uvec4(0x7f800000u);return any(equal(b,uvec4(0x7f800000u)));}
`;
const GL_H=GL_NB+`uniform sampler2D tOcS;uniform vec4 uOcC;
float ocnH(vec2 wp){vec2 u=(wp-uOcC.xy)*uOcC.z+.5,b=min(u,1.-u);float f=smoothstep(0.,.09,min(b.x,b.y))*uOcC.w;if(f<=0.)return 0.;vec4 s=texture2D(tOcS,u);if(ocBad(s))return 0.;float h=s.r+s.g,a=abs(h),k=max(a-1.1,0.);return sign(h)*(min(a,1.1)+k/(1.+k*.8))*f;}
`;
const floatOK=()=>renderer.capabilities.isWebGL2&&(renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float'));
const tierNow=()=>O.force>=0?O.force:(floatOK()?clamp(LOOK.q|0,0,2):0);

// ---------- 粒子（水花／火煙共用）----------
// 每顆 16 個浮點：a0＝起點＋出生時刻、a1＝初速＋壽命、a2＝起始／最終大小、阻力 k、重力倍率（負＝浮升）、a3＝種類＋反照率（小數）、透明度（小數；整數部分×0.5＝降溫率）、亂數、溫度
// 種類：0 霧（柔邊、自轉）1 水花團（沿速度略拉長）2 水幕／水柱片（沿速度拉長、直紋）3 煙／火／蒸汽（溫度決定發光或遮蔽）4 火星（細長拖線）
function mkParts(N,ro,lf,ll){const NL=Math.floor(N*lf);   // 前 NL 格留給長壽粒子（壽命 ≥ ll 秒：霧、蕈狀雲），不會被大量短命粒子（水花、碎片煙尾）在環狀緩衝裡蓋掉
 const base=new THREE.PlaneGeometry(1,1),g=new THREE.InstancedBufferGeometry();g.index=base.index;g.setAttribute('position',base.attributes.position);
  const buf=new Float32Array(N*16),ib=new THREE.InstancedInterleavedBuffer(buf,16,1);ib.setUsage(THREE.DynamicDrawUsage);
  for(let i=0;i<4;i++)g.setAttribute('a'+i,new THREE.InterleavedBufferAttribute(ib,4,i*4));g.instanceCount=0;
  const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,fog:true,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
    uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{tSea:{value:null},uTime:{value:0},uWind:{value:null},uSunW:{value:null},uAmb:{value:null},uSun:{value:null}}]),
    vertexShader:`attribute vec4 a0,a1,a2,a3;uniform float uTime;uniform vec3 uWind,uSunW;varying vec2 vQ;varying vec4 vC,vD;varying vec3 vS;
#include <fog_pars_vertex>
      void main(){float tau=uTime-a0.w,life=a1.w;vQ=position.xy*2.;vC=vec4(0.);vD=vec4(0.);vS=vec3(0.);vec4 mvPosition=vec4(0.,0.,-1.,1.);
        if(tau<0.||tau>=life){gl_Position=vec4(0.,0.,-2.,1.);}else{
        float k=max(a2.z,.02),e=exp(-k*tau),kind=floor(a3.x+.001),alb=fract(a3.x+.001);
        vec3 vT=uWind*min(1.,k)+vec3(0.,-9.81*a2.w/k,0.),p=a0.xyz+vT*tau+(a1.xyz-vT)*((1.-e)/k),v=vT+(a1.xyz-vT)*e;
        float u=tau/life,sz=mix(a2.x,a2.y,1.-exp(-3.2*u)),al=fract(a3.y)*1.02,cool=floor(a3.y)*.5,se=a3.z;
        al*=smoothstep(0.,.05,u)*(1.-u*u*u);
        if(kind<2.5&&v.y<0.)al*=smoothstep(-.7*sz,.15*sz,p.y);
        mvPosition=viewMatrix*vec4(p,1.);al*=smoothstep(sz*.4,sz*2.2,-mvPosition.z);
        vec2 dv=(viewMatrix*vec4(v,0.)).xy;float dl=length(dv);vec2 dir=dl>.02?dv/dl:vec2(0.,1.);
        float st=1.,ang=se*40.+tau*(fract(se*7.7)-.5)*.9;vec2 ax=vec2(cos(ang),sin(ang));
        if((kind>.5&&kind<2.5)||kind>3.5){ax=vec2(dir.y,-dir.x);st=kind<1.5?1.+min(dl*.05,.8):kind<2.5?1.35+min(dl*.10,2.4):3.+min(dl*.3,9.);}
        vec2 ay=vec2(-ax.y,ax.x);mvPosition.xy+=(ax*position.x+ay*position.y*st)*sz;
        vec3 sv=normalize((viewMatrix*vec4(uSunW,0.)).xyz);vS=vec3(dot(sv.xy,ax),dot(sv.xy,ay),sv.z);
        vC=vec4(al,se,a3.w*exp(-cool*tau),alb);vD=vec4(kind,u,st,0.);
        gl_Position=al>.004?projectionMatrix*mvPosition:vec4(0.,0.,-2.,1.);}
#include <fog_vertex>
      }`,
    fragmentShader:`uniform sampler2D tSea;uniform vec3 uAmb,uSun;varying vec2 vQ;varying vec4 vC,vD;varying vec3 vS;
#include <fog_pars_fragment>
      void main(){float r=length(vQ);if(r>1.)discard;float kind=vD.x,se=vC.y;
        vec2 nq=vQ*vec2(1.,kind>1.5&&kind<2.5?.3:1.);
        float n=texture2D(tSea,nq*.21+vec2(se*7.3,se*3.1+vD.y*.22)).a*.62+texture2D(tSea,nq*.57+vec2(se*3.1,se*7.3-vD.y*.15)).a*.38;
        float er=kind<.5?.8:kind<2.5?1.55:1.2;
        float a=smoothstep(1.,.12,r+(.664-n)*er*1.9)*smoothstep(1.,.6,r)*vC.x;
        if(kind>3.5)a=smoothstep(1.,.15,abs(vQ.x))*smoothstep(1.,0.,abs(vQ.y))*vC.x;
        if(a<.004)discard;
        float l=.5+.5*dot(vec3(vQ,sqrt(max(0.,1.-r*r))),vS),T=vC.z*(.55+.9*clamp((n-.4)*1.9,0.,1.)),ek=smoothstep(.12,.45,T);
        vec3 col=vC.w*(kind>2.5?.5:.62)*(uAmb*(.75+.7*n)+uSun*(l*l*(.55+.6*n)));   // v0.52：水花、蒸汽反照率降到接近實際，並保留明暗層次，不再死白

        vec3 em=mix(vec3(.9,.10,.01),vec3(2.4,.75,.12),smoothstep(.2,.55,T));em=mix(em,vec3(5.,3.2,1.4),smoothstep(.55,.9,T));em=mix(em,vec3(9.,8.,6.5),smoothstep(.9,1.3,T));
        gl_FragColor=vec4(mix(col,em,ek),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
        gl_FragColor=vec4(gl_FragColor.rgb*a,a*(1.-.88*ek));}`});
  {const u=mat.uniforms;u.tSea=SEAU.tSea;u.uTime=OU.uTime;u.uWind=OU.uWind;u.uSunW=OU.uSunW;u.uAmb=OU.uAmb;u.uSun=OU.uSun}
  const mesh=new THREE.Mesh(g,mat);mesh.frustumCulled=false;mesh.renderOrder=ro;mesh.visible=false;mesh.layers.enableAll();scene.add(mesh);
  const P={mesh,N,NL,buf,ib,g,cL:0,cS:0,hi:0,lo:1e9,up:-1,tMax:-1e9,n:0,
    // 加一顆：位置、速度、壽命、大小 s0→s1、阻力、重力倍率、種類、反照率、透明度、溫度、降溫率（1/s，0.5 的倍數）
    add(x,y,z,vx,vy,vz,life,s0,s1,k,g,kind,alb,al,heat,cool){if(O.pre)return;let i;if(life>=ll){i=this.cL;this.cL=(i+1)%NL}else{i=NL+this.cS;this.cS=(this.cS+1)%(this.N-NL)}const o=i*16,b=this.buf;if(i+1>this.hi)this.hi=i+1;
      b[o]=x;b[o+1]=y;b[o+2]=z;b[o+3]=O.T;b[o+4]=vx;b[o+5]=vy;b[o+6]=vz;b[o+7]=life;b[o+8]=s0;b[o+9]=s1;b[o+10]=k;b[o+11]=g;b[o+12]=kind+Math.min(.98,Math.max(0,alb));b[o+13]=Math.min(.97,al)+Math.round((cool||0)*2);b[o+14]=rnd();b[o+15]=heat||0;
      if(i<this.lo)this.lo=i;if(i>this.up)this.up=i;if(O.T+life>this.tMax)this.tMax=O.T+life;this.n++},
    flush(){if(this.up>=this.lo){this.ib.addUpdateRange(this.lo*16,(this.up-this.lo+1)*16);this.ib.needsUpdate=true;this.lo=1e9;this.up=-1}this.g.instanceCount=this.hi;this.mesh.visible=this.hi>0&&O.T<this.tMax+.1},
    clear(){this.buf.fill(0);this.cL=this.cS=0;this.hi=0;this.lo=1e9;this.up=-1;this.tMax=-1e9;this.g.instanceCount=0;this.mesh.visible=false;this.ib.clearUpdateRanges();this.ib.needsUpdate=true},
    dispose(){scene.remove(mesh);g.dispose();mat.dispose()}};
  return P}

// ---------- 貼花（跟著波面起伏的細分方片；一次繪製）----------
// 種類：0 泡沫圈 1 泡沫斑 2 油 3 衝擊波白環 4 漩渦
function mkDecals(N){const base=new THREE.PlaneGeometry(2,2,10,10);base.rotateX(-Math.PI/2);const g=new THREE.InstancedBufferGeometry();g.index=base.index;g.setAttribute('position',base.attributes.position);
  const buf=new Float32Array(N*12),ib=new THREE.InstancedInterleavedBuffer(buf,12,1);ib.setUsage(THREE.DynamicDrawUsage);
  for(let i=0;i<3;i++)g.setAttribute('d'+i,new THREE.InterleavedBufferAttribute(ib,4,i*4));g.instanceCount=0;
  const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,fog:true,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
    uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{tSea:{value:null},uTime:{value:0},uAmb:{value:null},uSun:{value:null},uSunY:{value:null},tOcS:{value:null},uOcC:{value:null},uT:{value:0},uAmp:{value:0},uHt:{value:1}}]),
    vertexShader:`attribute vec4 d0,d1,d2;uniform float uTime,uT,uAmp,uHt;varying vec2 vQ,vW;varying vec4 vP;
`+GL_H+SEAW+`
#include <fog_pars_vertex>
      void main(){float tau=uTime-d1.x,life=d1.y;vQ=position.xz;vW=vec2(0.);vP=vec4(0.);vec4 mvPosition=vec4(0.,0.,-1.,1.);
        if(tau<0.||tau>=life){gl_Position=vec4(0.,0.,-2.,1.);}else{
        float u=tau/life,r=mix(d0.z,d0.w,1.-pow(1.-u,d2.z)),cs=cos(d1.w),sn=sin(d1.w);vec2 l=position.xz*r,wp=d0.xy+vec2(cs*l.x-sn*l.y,sn*l.x+cs*l.y);
        float sr=length(wp-cameraPosition.xz)/max(uAmp,.001);
        float y=ocnH(wp)+(uAmp>0.?seaWave(wp,uT,uHt*(1.-smoothstep(vec4(.55),vec4(1.),sr/vec4(74.4,47.3,31.5,19.2)))).x:0.)+.07+d2.w;
        mvPosition=viewMatrix*vec4(wp.x,y,wp.y,1.);gl_Position=projectionMatrix*mvPosition;
        vW=wp;vP=vec4(d2.x*smoothstep(0.,.07,u)*pow(1.-u,1.4),d1.z,d2.y,u);}
#include <fog_vertex>
      }`,
    fragmentShader:`uniform sampler2D tSea;uniform vec3 uAmb,uSun;uniform float uSunY;varying vec2 vQ,vW;varying vec4 vP;
#include <fog_pars_fragment>
      void main(){float r=length(vQ);if(r>1.)discard;float ty=vP.y,u=vP.w,a;
        float n=texture2D(tSea,vW*(1./17.)+vP.z*9.).a*.6+texture2D(tSea,vec2(vW.y,-vW.x)*(1./5.3)-vP.z*5.).a*.4;
        vec3 c=(uAmb*.85+uSun*(uSunY*.95))*.62;
        if(ty<.5)a=smoothstep(.45,.76,r)*smoothstep(1.,.86,r)*smoothstep(.56,.76,n+.2*(1.-u));
        else if(ty<1.5)a=smoothstep(1.,.3,r+(.664-n)*1.6)*smoothstep(.5,.74,n+.25*(1.-u));
        else if(ty<2.5){a=smoothstep(1.,.25,r+(.664-n)*1.5)*.92;c*=.035;}
        else if(ty<3.5){float d=(r-.9)/.07;a=exp(-d*d)*(.6+.4*n);}
        else{float an=atan(vQ.y,vQ.x),s=sin(an*3.+log(max(r,.02))*7.-u*10.);a=smoothstep(.1,.9,s)*smoothstep(1.,.55,r)*smoothstep(.03,.2,r)*(.35+.65*n);}
        a*=vP.x;if(a<.004)discard;gl_FragColor=vec4(c,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
      }`});
  {const u=mat.uniforms;u.tSea=SEAU.tSea;u.uTime=OU.uTime;u.uAmb=OU.uAmb;u.uSun=OU.uSun;u.uSunY=OU.uSunY;u.tOcS=OU.tOcS;u.uOcC=OU.uOcC;u.uT=SEAU.uT;u.uAmp=SEAU.uAmp;u.uHt=SEAU.uHt}
  const mesh=new THREE.Mesh(g,mat);mesh.frustumCulled=false;mesh.renderOrder=1;mesh.visible=false;scene.add(mesh);
  return {mesh,N,buf,ib,g,cur:0,hi:0,dirty:false,tMax:-1e9,n:0,
    add(ty,x,z,r0,r1,life,al,pw,dy){if(O.pre&&ty!==2)return;const i=this.cur,o=i*12,b=this.buf;this.cur=(i+1)%this.N;if(i+1>this.hi)this.hi=i+1;
      b[o]=x;b[o+1]=z;b[o+2]=r0;b[o+3]=r1;b[o+4]=O.T;b[o+5]=life;b[o+6]=ty;b[o+7]=rnd()*6.283;b[o+8]=al;b[o+9]=rnd();b[o+10]=pw||2;b[o+11]=dy||0;this.dirty=true;if(O.T+life>this.tMax)this.tMax=O.T+life;this.n++},
    flush(){if(this.dirty){this.ib.needsUpdate=true;this.dirty=false}this.g.instanceCount=this.hi;this.mesh.visible=this.hi>0&&O.T<this.tMax+.1},
    clear(){this.buf.fill(0);this.cur=0;this.hi=0;this.tMax=-1e9;this.g.instanceCount=0;this.mesh.visible=false;this.ib.needsUpdate=true},
    dispose(){scene.remove(mesh);g.dispose();mat.dispose()}}}

// ---------- GPU 資源 ----------
function dispose(){if(!R)return;for(const k of ['spr','fxp','dec'])if(R[k])R[k].dispose();if(R.s){for(const t of [...R.s,...R.q,R.d,R.v])t.dispose();scene.remove(R.patch);R.patch.geometry.dispose();R.pm.dispose();for(const m of [R.stepM,R.dispM,R.splM,R.viewM])m.dispose();R.splG.dispose()}
  const sm=window.__SEA;if(sm)sm.stencilWrite=false;R=null}
function build(tier){dispose();const C=TIERS[tier];R={tier,C};O.tier=tier;
  R.spr=mkParts(C.np,3,.22,3.8);R.fxp=mkParts(C.nf,4,.48,10);R.dec=mkDecals(C.nd);
  if(!C.n){OU.tOcS.value=dummy;OU.tOcD.value=dummy;OU.uOcC.value.set(0,0,1,0);return}
  const mk=()=>new THREE.WebGLRenderTarget(C.n,C.n,{type:THREE.HalfFloatType,format:THREE.RGBAFormat,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false,stencilBuffer:false,generateMipmaps:false});
  R.s=[mk(),mk(),mk()];R.q=[mk(),mk()];R.d=mk();R.v=mk();
  R.cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);R.sc=new THREE.Scene();R.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),null);R.quad.frustumCulled=false;R.sc.add(R.quad);
  const VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',NB={depthTest:false,depthWrite:false,blending:THREE.NoBlending,toneMapped:false};
  R.stepM=new THREE.ShaderMaterial(Object.assign({uniforms:{tC:{value:null},tP:{value:null},tQ:{value:null},tQp:{value:null},uPx:{value:new THREE.Vector2(1/C.n,1/C.n)},uShC:{value:new THREE.Vector2()},uShP:{value:new THREE.Vector2()},uShQ:{value:new THREE.Vector2()},uK:{value:new THREE.Vector4()},uD:{value:new THREE.Vector4()},uF:{value:new THREE.Vector4()},uB:{value:V3(1/(2*C.dx),.2,.5)},uV:{value:new THREE.Vector2()}},vertexShader:VS,
    fragmentShader:GL_NB+`uniform sampler2D tC,tP,tQ,tQp;uniform vec2 uPx,uShC,uShP,uShQ;uniform vec4 uK,uD,uF;uniform vec3 uB;uniform vec2 uV;varying vec2 vUv;
      vec4 S(sampler2D t,vec2 u){vec2 m=step(vec2(0.),u)*step(u,vec2(1.));vec4 r=texture2D(t,u);return ocBad(r)?vec4(0.):r*(m.x*m.y);}
      void main(){vec2 u=vUv+uShC,up=vUv+uShP;vec4 c=S(tC,u),p=S(tP,up),e=S(tC,u+vec2(uPx.x,0.)),w=S(tC,u-vec2(uPx.x,0.)),n=S(tC,u+vec2(0.,uPx.y)),s=S(tC,u-vec2(0.,uPx.y));
        vec2 lap=e.rg+w.rg+n.rg+s.rg-4.*c.rg,lapP=S(tP,up+vec2(uPx.x,0.)).rg+S(tP,up-vec2(uPx.x,0.)).rg+S(tP,up+vec2(0.,uPx.y)).rg+S(tP,up-vec2(0.,uPx.y)).rg-4.*p.rg;vec4 q=S(tQ,vUv),qp=S(tQp,vUv+uShQ);
        vec2 h=c.rg+(c.rg-p.rg)*uK.z*uD.xy+uK.xy*lap+uV.x*(lap-lapP*uK.z)+(q.rg-qp.rg)*uD.z;   // Verlet（可變步長）＋速度擴散（抹掉格點尺度的雜波）＋波源變化量
        vec2 b=min(vUv,1.-vUv);h*=mix(.86,1.,smoothstep(0.,.07,min(b.x,b.y)));   // 邊界吸收層
        vec2 g=vec2(e.r+e.g-w.r-w.g,n.r+n.g-s.r-s.g);vec4 a=S(tC,u+g*uD.w);   // 泡沫／氣泡被波面斜率平流（半拉格朗日）
        {float sl=length(g)*uB.x,br=smoothstep(.14,.36,sl);h=mix(h,.25*(e.rg+w.rg+n.rg+s.rg),.3*br);h*=1.-.03*smoothstep(1.2,3.,abs(h.x+h.y));}   // 碎波：坡度過陡就崩塌消能
        float f=a.a+uV.y*(e.a+w.a+n.a+s.a-4.*c.a),ae=a.b,dt=uK.w,st=length(g)*uB.x;
        f+=dt*(q.a+uB.z*max(0.,st-uB.y)*step(lap.r+lap.g,0.)+ae*.02*step(0.,f));   // 波源泡沫、陡波峰碎浪、氣泡浮上來變泡沫
        f-=dt*(f>0.?uF.y*f+uF.x*max(0.,f-.25):uF.z*f);   // 兩段衰減：厚泡沫快、薄泡沫慢；油（負）更慢
        ae=max(0.,ae+dt*(q.b-uF.w*ae));
        vec4 o=vec4(clamp(h,-5.,5.),clamp(ae,0.,3.),clamp(f,-2.,2.6));gl_FragColor=ocBad(o)?vec4(0.):o;}`},NB));
  R.viewM=new THREE.ShaderMaterial(Object.assign({uniforms:{tC:{value:null},tP:{value:null},uShC:{value:new THREE.Vector2()},uShP:{value:new THREE.Vector2()},uA:{value:1}},vertexShader:VS,
    fragmentShader:GL_NB+`uniform sampler2D tC,tP;uniform vec2 uShC,uShP;uniform float uA;varying vec2 vUv;vec4 S(sampler2D t,vec2 u){vec2 m=step(vec2(0.),u)*step(u,vec2(1.));vec4 r=texture2D(t,u);return ocBad(r)?vec4(0.):r*(m.x*m.y);}
      void main(){gl_FragColor=mix(S(tP,vUv+uShP),S(tC,vUv+uShC),uA);}`},NB));
  R.dispM=new THREE.ShaderMaterial(Object.assign({uniforms:{tC:{value:null},uPx:{value:new THREE.Vector2(1/C.n,1/C.n)},uP:{value:new THREE.Vector4(1/(2*C.dx),K.farBoost,C.size,0)}},vertexShader:VS,
    fragmentShader:GL_NB+`uniform sampler2D tC;uniform vec2 uPx;uniform vec4 uP;varying vec2 vUv;
      vec2 fa=vec2(0.);float H(vec2 o,float k){vec4 t=texture2D(tC,vUv+o*uPx);fa+=t.ba*k;return t.r+t.g;}
      void main(){vec4 c=texture2D(tC,vUv);float e=H(vec2(1.,0.),.125),w=H(vec2(-1.,0.),.125),n=H(vec2(0.,1.),.125),s=H(vec2(0.,-1.),.125),ne=H(vec2(1.,1.),.0625),nw=H(vec2(-1.,1.),.0625),se=H(vec2(1.,-1.),.0625),sw=H(vec2(-1.,-1.),.0625);
        c.ba=c.ba*.25+fa;   // 泡沫／氣泡取 3×3 平滑（去掉格點花紋）
        vec2 g=vec2(2.*(e-w)+ne-nw+se-sw,2.*(n-s)+ne+nw-se-sw)*(uP.x*.25),b=min(vUv,1.-vUv);float fd=smoothstep(0.,.09,min(b.x,b.y)),r=length(vUv-.5)*uP.z,lk=max(abs(c.r+c.g)-1.1,0.);g/=(1.+lk*.8)*(1.+lk*.8);
        vec4 o=vec4(clamp(g*fd*(1.+uP.y*smoothstep(70.,360.,r)),-8.,8.),c.b*fd,c.a*fd);gl_FragColor=ocBad(o)?vec4(0.):o;}`},NB));
  // 波源：instanced 方片畫進 q 貼圖（加法）。iA＝中心 xz、半徑 ru rv；iB＝角度、形狀（0 高斯 1 墨西哥帽：淨體積 0）；iC＝這一幀的量（長波位移、短波位移、氣泡、泡沫／油），畫的時候乘 1/dt 變成速率
  {const NS=720,base=new THREE.PlaneGeometry(2,2),g=new THREE.InstancedBufferGeometry();g.index=base.index;g.setAttribute('position',base.attributes.position);
    const buf=new Float32Array(NS*12),ib=new THREE.InstancedInterleavedBuffer(buf,12,1);ib.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA',new THREE.InterleavedBufferAttribute(ib,4,0));g.setAttribute('iB',new THREE.InterleavedBufferAttribute(ib,4,4));g.setAttribute('iC',new THREE.InterleavedBufferAttribute(ib,4,8));g.instanceCount=0;
    R.splG=g;R.splB=buf;R.splI=ib;R.splN=NS;
    R.splM=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,transparent:true,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneFactor,uniforms:{uOcC:OU.uOcC,uQs:{value:60}},
      vertexShader:`attribute vec4 iA,iB,iC;uniform vec4 uOcC;varying vec2 vQ;varying vec4 vA;varying float vS;
        void main(){float cs=cos(iB.x),sn=sin(iB.x);vec2 l=position.xy*2.7*iA.zw,wp=iA.xy+vec2(cs*l.x-sn*l.y,sn*l.x+cs*l.y);vQ=position.xy*2.7;vA=iC;vS=iB.y;gl_Position=vec4((wp-uOcC.xy)*uOcC.z*2.,0.,1.);}`,
      fragmentShader:`uniform float uQs;varying vec2 vQ;varying vec4 vA;varying float vS;void main(){float r2=dot(vQ,vQ),g=exp(-r2),p=vS<.5?g:(1.-r2)*g;gl_FragColor=vec4(vA.rg*p,vA.ba*g)*uQs;}`});
    R.splMesh=new THREE.Mesh(g,R.splM);R.splMesh.frustumCulled=false;R.splSc=new THREE.Scene();R.splSc.add(R.splMesh)}
  // 補片：和原海面同一份著色（呼叫原本的 onBeforeCompile 再插入模擬的位移／斜率／泡沫／油／氣泡）
  const sm=window.__SEA,pm=new THREE.MeshStandardMaterial({roughness:sm.roughness,metalness:0,envMapIntensity:sm.envMapIntensity});pm.color=sm.color;
  pm.defines={SEAQ:Math.max(1,LOOK.q),OCN:tier};pm.customProgramCacheKey=()=>'ocn'+pm.defines.SEAQ+'_'+pm.defines.OCN;
  pm.onBeforeCompile=sh=>{sm.onBeforeCompile(sh);sh.uniforms.tOcS=OU.tOcS;sh.uniforms.tOcD=OU.tOcD;sh.uniforms.uOcC=OU.uOcC;sh.uniforms.uOcB=OU.uOcB;
    const v0=sh.vertexShader,f0=sh.fragmentShader;
    sh.vertexShader=GL_NB+'uniform sampler2D tOcS;uniform vec4 uOcC;uniform vec2 uOcB;varying vec2 vOu;\n'+v0.replace('#include <project_vertex>',`{vec2 owp=(modelMatrix*vec4(position,1.)).xz;vOu=(owp-uOcC.xy)*uOcC.z+.5;vec2 ob=min(vOu,1.-vOu);vec4 os=texture2D(tOcS,vOu);if(ocBad(os))os=vec4(0.);float oh=(os.r+os.g)*(1.+uOcB.x*smoothstep(70.,360.,length(vOu-.5)*uOcB.y)),oa=abs(oh),ok=max(oa-1.1,0.);   // 柔性限幅：超過 1.1 m 的部分壓縮，極限約 2.3 m（事件疊加時不出現尖塔）
      transformed.y+=sign(oh)*(min(oa,1.1)+ok/(1.+ok*.8))*smoothstep(0.,.09,min(ob.x,ob.y));}
#include <project_vertex>`);
    sh.fragmentShader=GL_NB+'uniform sampler2D tOcD;varying vec2 vOu;\n'+f0.replace('vec3 nW=normalize(vec3(gw.x,1.,gw.y))',`{vec4 od=texture2D(tOcD,vOu);if(ocBad(od))od=vec4(0.);gw-=od.xy;float fo=max(od.a,0.),oi=clamp(-od.a,0.,1.),ae=od.b;
      if(fo+oi+ae>.004){vec2 wq=w+(tp.xy-.5)*34.;   // 泡沫花紋：三層不同尺度、不同旋轉角的噪聲（互不整除），取樣位置再用大尺度貼圖與上一層扭曲 → 俯視看不出重複的小捲圈
        vec4 s1=texture2D(tSea,vec2(.829*wq.x-.559*wq.y,.559*wq.x+.829*wq.y)*(1./71.)+uT*vec2(.0031,-.0022));vec2 w1=s1.xy-.5;float n1=s1.a;
        vec4 s2=texture2D(tSea,vec2(-.4226*wq.x-.9063*wq.y,.9063*wq.x-.4226*wq.y)*(1./27.3)+w1*.42+uT*vec2(-.004,.006));vec2 w2=s2.xy-.5;float n2=s2.a;
        vec4 s3=texture2D(tSea,vec2(.9744*w.x+.225*w.y,-.225*w.x+.9744*w.y)*vec2(1./11.3,1./7.9)+w2*.55-w1.yx*.3);float n3=s3.a;
        // 蕾絲狀泡沫＝噪聲的等高線（除以斜率 → 線寬一致），兩個尺度；量少時只有細線、量多時線間補滿
        float l2=1.-smoothstep(0.,.16,abs(n2-.664)/(length(w2)*2.+.03)),l3=1.-smoothstep(0.,.2,abs(n3-.664)/(length(s3.xy-.5)*2.+.03)),lace=max(l2,l3*.85)*smoothstep(40.,190.,sd);   // 近看時等高線會像描邊 → 只在中遠距離用
        float pm=smoothstep(-1.3,1.3,(n1*.3+n2*.38+n3*.32-.664)*14.5);   // 柔邊的濃淡斑（噪聲 A 通道平均 0.664、標準差 0.119 → 三層加權後標準化）
        float cv=clamp(fo*(.06+.95*pm),0.,1.);cv=min(clamp(cv+fo*.4*lace*(1.-cv)+max(0.,fo-1.7)*.6,0.,1.),.82);
        float aq=clamp(ae*.55*clamp((n1-.47)*2.6,0.,1.4),0.,.62);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.135,.13),aq);
        float ok=clamp(oi*(.35+(n2-.47)*3.2)*1.7,0.,1.);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.0035,.003,.0026),ok*.9);
        diffuseColor.rgb+=(.5+.5*cos(6.2832*(ok*2.3+n3*1.5+vec3(0.,.33,.67))))*(.05*ok*(1.-ok));
        roughnessFactor=mix(roughnessFactor,.07,ok*.8);gw*=1.-.55*ok;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.40,.42,.43)*(.8+.34*n3),cv);roughnessFactor=mix(roughnessFactor,1.,cv);fm=max(fm,max(cv,aq*.55));}}
      vec3 nW=normalize(vec3(gw.x,1.,gw.y))`);
    if(sh.vertexShader.indexOf('tOcS,vOu')<0||sh.fragmentShader.indexOf('tOcD,vOu')<0)console.warn('OCEAN: 海面著色器插入點沒找到')};
  pm.stencilWrite=true;pm.stencilRef=1;pm.stencilFunc=THREE.AlwaysStencilFunc;pm.stencilZPass=THREE.ReplaceStencilOp;R.pm=pm;
  const pg=new THREE.PlaneGeometry(C.size,C.size,C.n,C.n);pg.rotateX(-Math.PI/2);R.patch=new THREE.Mesh(pg,pm);R.patch.frustumCulled=false;R.patch.receiveShadow=true;R.patch.renderOrder=-1;R.patch.matrixAutoUpdate=false;R.patch.visible=false;scene.add(R.patch);
  OU.uOcC.value.set(O.cx,O.cz,1/C.size,1);clearSim()}
function gpu(fn){const rt=renderer.getRenderTarget(),ac=renderer.autoClear,ca=renderer.getClearAlpha();renderer.getClearColor(_cc);renderer.autoClear=false;renderer.setClearColor(0,0);try{fn()}finally{renderer.setRenderTarget(rt);renderer.autoClear=ac;renderer.setClearColor(_cc,ca)}}
function clearSim(){if(!R||!R.s)return;gpu(()=>{for(const t of [...R.s,...R.q,R.d,R.v]){renderer.setRenderTarget(t);renderer.clear(true,false,false)}});acc=lastX=lastZ=0;shiftX=shiftZ=0;SPn=0;OU.tOcS.value=R.v.texture;OU.tOcD.value=R.d.texture}

// ---------- 波源 ----------
let SPn=0;
// 都是「這一幀的量」：h1／h2＝長／短波帶的水面位移（m）、ae＝氣泡、fo＝泡沫（負＝油）；sh 0 高斯 1 墨西哥帽。可在任何時候呼叫，下一步一起生效
function splat(x,z,ru,rv,ang,sh,h1,h2,ae,fo){if(!R||!R.s){return}if(SPn>=R.splN)return;const o=SPn++*12,b=R.splB,m=R.C.dx*1.15;
  b[o]=x;b[o+1]=z;b[o+2]=Math.max(ru,m);b[o+3]=Math.max(rv,m);b[o+4]=ang;b[o+5]=sh;b[o+8]=h1;b[o+9]=h2;b[o+10]=ae;b[o+11]=fo}
const bandW=r=>clamp((r-9)/22,.12,.9);   // 波源越大越多分到長波帶
// 一次性的水面位移 dh（公尺；半徑 r）：以一幀的速率脈衝表示
function pulse(x,z,r,dh,hat){dh*=K.waveK;const w=bandW(r);splat(x,z,r,r,0,hat?1:0,dh*w,dh*(1-w),0,0)}
let decT=0;
function foamAdd(x,z,r,amt,ae){if(R&&R.s){if(r>14){for(let i=0;i<4;i++){const a=rnd()*6.283,d=r*.45*Math.sqrt(rnd()),rb=r*rr(.5,.75);splat(x+Math.cos(a)*d,z+Math.sin(a)*d,rb,rb*rr(.6,1),rnd()*3.14,0,0,0,(ae||0)*.5,amt*K.foamGain*.55)}}else splat(x,z,r,r,0,0,0,0,ae||0,amt*K.foamGain)}else if(amt>.2&&O.T>=decT){decT=O.T+.03;R.dec.add(1,x,z,r*.8,r*1.7,12+amt*9,Math.min(.9,.4+amt*.4),2)}}   // 省電：泡沫斑貼花（限速）
function oilAdd(x,z,r,amt){if(R&&R.s)splat(x,z,r,r*rr(.6,1),rnd()*3.14,0,0,0,0,-amt);else if(R)R.dec.add(2,x,z,r*.6,r*1.6,60,Math.min(.85,amt),1.2)}
// 排程：jobs＝延後的一次性動作；emit＝一段時間內每步呼叫；osc＝阻尼振盪的波源（空腔閉合後水面上下振盪 → 一圈圈環狀波）
const jobs=[],emits=[];
function later(dt,fn){jobs.push({t:O.T+dt,fn})}
function emitter(dur,fn,delay){emits.push({t0:O.T+(delay||0),t1:O.T+(delay||0)+dur,fn})}
// 環狀波列：空腔閉合後水面上下振盪 → 每半個週期一個正負交替、逐次衰減的墨西哥帽位移（淨體積 0，不會讓整片水位漂移）
function osc(x,z,r,amp,per,tau,delay){const d0=delay||0,n=Math.min(6,Math.max(2,Math.round(tau*2/per)));for(let k=0;k<n;k++){const a=amp*(k&1?-1:1)*Math.exp(-k*per*.5/tau);later(d0+k*per*.5,()=>pulse(x,z,r,a,true))}OCW.add({t:O.T+d0,x,z,amp:amp*.5*K.waveK,R:r})}
function runSched(dt){const T=O.T;for(let i=jobs.length-1;i>=0;i--)if(jobs[i].t<=T){const j=jobs[i];jobs.splice(i,1);try{j.fn()}catch(e){console.warn('OCEAN job',e)}}
  for(let i=emits.length-1;i>=0;i--){const e=emits[i];if(T<e.t0)continue;if(T>e.t1+dt){emits.splice(i,1);continue}try{e.fn((T-e.t0)/(e.t1-e.t0),dt,T-e.t0)}catch(er){console.warn('OCEAN emit',er);emits.splice(i,1)}}
}

// ---------- 步進 ----------
// v0.52：固定步長 STEP（與畫面幀率無關），餘數留到下一幀；畫面用 view 貼圖在「上一步」與「這一步」之間內插。
//   舊版每幀一個可變步長的 Verlet：步長忽長忽短會一直灌進能量；而且補片跟船移動時，上上步的貼圖少平移一次（lastSh），每搬一次就多一筆假速度 → 手機 60 fps 必然發散（浪高 30 m、全是泡沫、溢位變黑）
const STEP=1/60;let acc=0,lastX=0,lastZ=0;
function gpuStep(dt){if(!R||!R.s)return;const C=R.C,h=STEP,U=R.stepM.uniforms,t0=performance.now();acc+=dt;let n=Math.floor(acc/h+1e-3);if(n>10){n=10;acc=10*h}acc=Math.max(0,acc-n*h);
  gpu(()=>{const sx=shiftX/C.n,sz=shiftZ/C.n;
    if(n>0){if(SPn){R.splI.addUpdateRange(0,SPn*12);R.splI.needsUpdate=true}R.splG.instanceCount=SPn;O.stat.splats=SPn;R.splM.uniforms.uQs.value=1/(n*h);renderer.setRenderTarget(R.q[0]);renderer.clear(true,false,false);if(SPn)renderer.render(R.splSc,R.cam);
      R.quad.material=R.stepM;U.uShQ.value.set(sx,sz);const lx=lastX/C.n,lz=lastZ/C.n,k=h*h/(C.dx*C.dx);
      U.uK.value.set(K.c1*K.c1*k,K.c2*K.c2*k,1,h);U.uD.value.set(Math.exp(-K.d1*h),Math.exp(-K.d2*h),h/n,5.5*h/(2*C.dx*C.size));U.uF.value.set(K.fo1,K.fo2,.0035,.06);U.uV.value.set(K.visc*h/(C.dx*C.dx),K.fdif*h/(C.dx*C.dx));
      for(let i=0;i<n;i++){U.tC.value=R.s[1].texture;U.tP.value=R.s[0].texture;U.tQ.value=R.q[0].texture;U.tQp.value=R.q[1].texture;
        if(i===0){U.uShC.value.set(sx,sz);U.uShP.value.set(sx+lx,sz+lz)}else{U.uShC.value.set(0,0);U.uShP.value.set(i===1?sx:0,i===1?sz:0)}
        renderer.setRenderTarget(R.s[2]);renderer.render(R.sc,R.cam);const a=R.s[0];R.s[0]=R.s[1];R.s[1]=R.s[2];R.s[2]=a}
      const q=R.q[0];R.q[0]=R.q[1];R.q[1]=q;lastX=n===1?shiftX:0;lastZ=n===1?shiftZ:0;shiftX=shiftZ=0;SPn=0;O.stat.steps+=n}
    const V=R.viewM.uniforms,px=shiftX/C.n,pz=shiftZ/C.n;V.tC.value=R.s[1].texture;V.tP.value=R.s[0].texture;V.uShC.value.set(px,pz);V.uShP.value.set(px+lastX/C.n,pz+lastZ/C.n);V.uA.value=clamp(acc/h,0,1);
    R.quad.material=R.viewM;renderer.setRenderTarget(R.v);renderer.render(R.sc,R.cam);
    R.quad.material=R.dispM;R.dispM.uniforms.tC.value=R.v.texture;R.dispM.uniforms.uP.value.y=K.farBoost;OU.uOcB.value.set(K.farBoostH,C.size);renderer.setRenderTarget(R.d);renderer.render(R.sc,R.cam)});
  OU.tOcS.value=R.v.texture;if(O.sync)renderer.readRenderTargetPixels(R.d,0,0,1,1,O.sync);O.stat.ms+=performance.now()-t0}   // O.sync＝量測用：等 GPU 做完再計時
// 補片中心跟著關注點（以格為單位吸附；移動時狀態貼圖在下一步取樣時平移）
function recenter(x,z){if(!R||!R.s)return;const dx=R.C.dx,ix=Math.round((x-O.cx)/dx),iz=Math.round((z-O.cz)/dx);if(Math.abs(ix)<6&&Math.abs(iz)<6)return;
  O.cx+=ix*dx;O.cz+=iz*dx;shiftX+=ix;shiftZ+=iz;OU.uOcC.value.set(O.cx,O.cz,1/R.C.size,1)}

/*P1_END*/
