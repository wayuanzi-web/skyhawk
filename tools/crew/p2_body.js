// ---------- 水兵：程式產生的人形（15 根骨、三級細節）＋動作貼圖（17 種動作 × 32 格）----------
const CRB={};
// 跟著畫面上的海面起伏：和海水補片讀同一張 GPU 高度圖（OCEAN 的 ocnH）＋同一組湧浪
const CRSEA=`uniform float uT,uAmp,uHt;\n${SEAW}\n${OCEAN.GLH}\nuniform vec2 uOcB;\nfloat crO(vec2 p){vec2 u=(p-uOcC.xy)*uOcC.z+.5,b=min(u,1.-u);float f=smoothstep(0.,.09,min(b.x,b.y))*uOcC.w;if(f<=0.)return 0.;vec4 s=texture2D(tOcS,u);float h=(s.r+s.g)*(1.+uOcB.x*smoothstep(70.,360.,length(u-.5)*uOcB.y)),a=abs(h),k=max(a-2.5,0.);return sign(h)*(min(a,2.5)+k/(1.+k*.4))*f;}\nfloat crSea(vec2 p){float sr=length(p-cameraPosition.xz)/max(uAmp,.001);return crO(p)+(uAmp>0.?seaWave(p,uT,uHt*(1.-smoothstep(vec4(.55),vec4(1.),sr/vec4(74.4,47.3,31.5,19.2)))).x:0.);}`;
const crSeaU=sh=>{const u=sh.uniforms;u.uT=SEAU.uT;u.uAmp=SEAU.uAmp;u.uHt=SEAU.uHt;u.tOcS=OCEAN.GLU.tOcS;u.uOcC=OCEAN.GLU.uOcC;u.uOcB=OCEAN.GLU.uOcB};
{const NB=15,NFm=32,D=Math.PI/180,s=Math.sin,c=Math.cos,T2=Math.PI*2;
// 骨：0 骨盆 1 胸 2 頭 3 左上臂 4 左前臂 5 右上臂 6 右前臂 7 左大腿 8 左小腿 9 右大腿 10 右小腿 11 左腳 12 右腳 13 左手 14 右手
const PAR=[-1,0,1,1,3,1,5,0,7,0,9,8,10,4,6],J=[[0,.9,0],[0,1.02,0],[0,1.42,0],[-.18,1.355,0],[-.2,1.1,0],[.18,1.355,0],[.2,1.1,0],[-.095,.88,0],[-.1,.48,0],[.095,.88,0],[.1,.48,0],[-.1,.09,0],[.1,.09,0],[-.21,.87,0],[.21,.87,0]];
const pose=(o)=>o,sm=x=>x*x*(3-2*x);
// 每個動作：p＝相位 0–1；回傳 {o:根位移, R:根旋轉, b:{骨:[x,y,z] 度}}；x＋＝往前抬、膝蓋用負值、手肘用正值；軀幹負＝前傾
const CL=[
 p=>({o:[0,0,0],b:{1:[-2+1.5*s(p*T2),4*s(p*T2),0],2:[2,14*s(p*T2+1),0],3:[4,0,-7],4:[12,0,0],5:[4,0,7],6:[12,0,0],7:[1,0,-3],9:[1,0,3]}}),
 p=>{const a=s(p*T2),b=c(p*T2);return {o:[0,-.015-.02*Math.abs(a),0],b:{0:[-3,5*a,0],1:[-3,-9*a,0],3:[-24*a,0,-6],4:[14-8*a,0,0],5:[24*a,0,6],6:[14+8*a,0,0],7:[25*a,0,0],8:[-8-28*Math.max(0,b),0,0],9:[-25*a,0,0],10:[-8-28*Math.max(0,-b),0,0],11:[4*a,0,0],12:[-4*a,0,0]}}},
 p=>{const a=s(p*T2),b=c(p*T2);return {o:[0,.0+.05*Math.abs(b)-.06,0],b:{0:[-10,8*a,0],1:[-9,-16*a,0],2:[12,0,0],3:[-52*a,0,-10],4:[82,0,0],5:[52*a,0,10],6:[82,0,0],7:[14+46*a,0,0],8:[-28-62*Math.max(0,b),0,0],9:[14-46*a,0,0],10:[-28-62*Math.max(0,-b),0,0],11:[-8,0,0],12:[-8,0,0]}}},
 p=>({o:[0,-.36,.04],b:{0:[-14,0,0],1:[-24+3*s(p*T2),0,3*s(p*T2)],2:[26,10*s(p*T2),0],3:[38,0,-34],4:[34,0,0],5:[44,0,30],6:[30,0,0],7:[84,0,-14],8:[-108,0,0],9:[58,0,16],10:[-96,0,0],11:[26,0,0],12:[34,0,0]}}),
 p=>{const a=s(p*T2),b=c(p*T2);return {o:[0,-.17,0],b:{0:[-16,4*a,0],1:[-22,-6*a,5*b],2:[24,0,0],3:[18-18*a,0,-52],4:[26,0,0],5:[18+18*a,0,52],6:[26,0,0],7:[48+20*a,0,-9],8:[-62-20*Math.max(0,b),0,0],9:[48-20*a,0,9],10:[-62-20*Math.max(0,-b),0,0],11:[14,0,0],12:[14,0,0]}}},
 p=>{const a=s(p*T2),b=c(p*T2);return {o:[0,-.44,.12],b:{0:[-66,0,3*a],1:[-6,0,-4*a],2:[52,0,0],3:[82+26*a,0,-8],4:[24-12*a,0,0],5:[82-26*a,0,8],6:[24+12*a,0,0],7:[86-30*a,0,-8],8:[-98+16*a,0,0],9:[86+30*a,0,8],10:[-98-16*a,0,0],11:[-30,0,0],12:[-30,0,0]}}},
 p=>{const a=s(p*T2),b=s(p*T2*2+1);return {o:[0,-.3,-.16],b:{0:[-16,0,4*a],1:[-26+4*b,0,6*a],2:[16,12*a,0],3:[-34+14*a,0,-58],4:[22,0,0],5:[-34-14*a,0,58],6:[22,0,0],7:[34+14*a,0,-12],8:[-50-20*b,0,0],9:[26-12*a,0,14],10:[-40+18*a,0,0],11:[10,0,0],12:[10,0,0]}}},
 p=>{const a=s(p*T2),b=s(p*T2*2);return {o:[0,0,.2],b:{0:[2,5*a,2*a],1:[4,0,0],2:[14+6*a,18*a,0],3:[164,0,12],4:[12+5*b,0,0],5:[168,0,-12],6:[8-5*b,0,0],7:[16+22*Math.max(0,a),0,-6],8:[-22-34*Math.max(0,a),0,0],9:[8+24*Math.max(0,-a),0,7],10:[-14-36*Math.max(0,-a),0,0],11:[-18,0,0],12:[-18,0,0],13:[20,0,0],14:[20,0,0]}}},
 p=>{const a=s(p*T2),b=c(p*T2),e=s(p*T2*2+.6);return {o:[0,0,0],b:{0:[0,0,0],1:[-12+10*a,8*b,0],2:[8,0,0],3:[70+55*a,0,-62+20*b],4:[34+16*e,0,0],5:[60-60*a,0,66+18*a],6:[30-18*e,0,0],7:[34+34*b,0,-14],8:[-56-26*a,0,0],9:[24-36*b,0,16],10:[-48+30*a,0,0]}}},
 p=>{const k=sm(Math.min(1,p*1.6)),a=s(p*T2*3);return {o:[0,0,0],b:{0:[-4+6*k,0,0],1:[-6+8*k,0,0],2:[-14,0,0],3:[60*(1-k)+20*a*(1-k)+20*k,0,-95+62*k+12*a],4:[24+40*k,0,0],5:[60*(1-k)-20*a*(1-k)+30*k,0,95-62*k+12*a],6:[24+46*k,0,0],7:[34*(1-k)+9*a*(1-k)+5*k,0,-3],8:[-46*(1-k)-10*k,0,0],9:[12*(1-k)-9*a*(1-k)+8*k,0,3],10:[-26*(1-k)-14*k,0,0],11:[-26*k,0,0],12:[-26*k,0,0]}}},
 p=>{const a=s(p*T2),b=c(p*T2);return {o:[0,-1.5,0],b:{0:[-6,0,5*a],1:[-6,0,0],2:[-12,0,0],3:[96+34*a,0,-50-26*b],4:[24,0,0],5:[96+34*a,0,50+26*b],6:[24,0,0],7:[20+24*a,0,-7],8:[-34+22*a,0,0],9:[20-24*a,0,7],10:[-34-22*a,0,0],11:[-34,0,0],12:[-34,0,0]}}},
 p=>{// 蛙式：抬頭換氣
   const pull=sm(Math.min(1,Math.max(0,p/.45))),rec=sm(Math.min(1,Math.max(0,(p-.45)/.35))),k=pull*(1-rec),kick=Math.exp(-Math.pow((p-.62)/.16,2));return {o:[0,-1.02+.05*k,.1],b:{0:[-66+10*k,0,0],1:[8+8*k,0,0],2:[50-4*k,0,0],3:[158-86*k,0,-8-52*k],4:[10+66*k,0,0],5:[158-86*k,0,8+52*k],6:[10+66*k,0,0],7:[8+52*kick,0,-6-30*kick],8:[-10-78*kick,0,0],9:[8+52*kick,0,6+30*kick],10:[-10-78*kick,0,0],11:[-40,0,0],12:[-40,0,0]}}},
 p=>{const a=s(p*T2),b=c(p*T2);return {o:[0,-1.33+.035*s(p*T2*2),0],b:{0:[-8,0,2*a],1:[-6,0,0],2:[4,16*s(p*T2+.7),0],3:[58+12*b,0,-52-26*a],4:[30,0,0],5:[58-12*b,0,52+26*a],6:[30,0,0],7:[32+22*a,0,-12],8:[-48+24*b,0,0],9:[32-22*a,0,12],10:[-48-24*b,0,0],11:[-30,0,0],12:[-30,0,0]}}},
 p=>{const a=s(p*T2);return {o:[0,-1.27+.02*a,.12],b:{0:[-20,0,0],1:[-16,0,3*a],2:[24,16*a,0],3:[88,0,-16],4:[30,0,0],5:[92,0,20],6:[24,0,0],7:[22+10*a,0,-6],8:[-24,0,0],9:[18-10*a,0,6],10:[-24,0,0],11:[-34,0,0],12:[-34,0,0]}}},
 p=>{const k=p<.45?sm(p/.45):p<.6?1:1-sm((p-.6)/.4),t=p>.45&&p<.8?sm((p-.45)/.35):p>=.8?1-sm((p-.8)/.2):0;return {o:[0,-.16*k*(1-t),0],b:{0:[-18*k*(1-t)-6*t,0,0],1:[-26*k*(1-t)-8*t,0,0],2:[14*k,0,0],3:[44*k+66*t,0,-14],4:[58*k*(1-t)+8,0,0],5:[44*k+66*t,0,14],6:[58*k*(1-t)+8,0,0],7:[34*k*(1-t)+18*t,0,-8],8:[-46*k*(1-t)-10*t,0,0],9:[22*k*(1-t)-14*t,0,9],10:[-42*k*(1-t)-6*t,0,0]}}},
 p=>{const a=s(p*T2*2);return {o:[0,0,0],b:{0:[0,0,0],1:[-3,6*a,-3],2:[-4,8*a,0],3:[6,0,-10],4:[26,0,0],5:[172,0,18+22*a],6:[14,0,0],7:[2,0,-6],9:[2,0,7]}}},
 p=>{const a=s(p*T2*2),b=s(p*T2);return {o:[0,-1.29+.03*a,0],b:{0:[-6,0,-4],1:[0,0,-6],2:[-2,10*b,0],3:[60,0,-60-20*a],4:[30,0,0],5:[170,0,14+24*a],6:[12,0,0],7:[32+22*b,0,-12],8:[-48,0,0],9:[32-22*b,0,12],10:[-48,0,0],11:[-30,0,0],12:[-30,0,0]}}}];
CRB.nClip=CL.length;
const data=new Float32Array(NB*3*4*NFm*CL.length),W=[],M=new THREE.Matrix4(),E=new THREE.Euler(),Q=new THREE.Quaternion(),R0=[];for(let i=0;i<NB;i++)W.push(new THREE.Matrix4());
for(let k=0;k<CL.length;k++)for(let f=0;f<NFm;f++){const P=CL[k](f/NFm);for(let i=0;i<NB;i++){const r=P.b[i]||[0,0,0],pa=PAR[i],o=pa<0?[J[0][0]+P.o[0],J[0][1]+P.o[1],J[0][2]+P.o[2]]:[J[i][0]-J[pa][0],J[i][1]-J[pa][1],J[i][2]-J[pa][2]];
   M.makeRotationFromEuler(E.set(r[0]*D,r[1]*D,r[2]*D,'YZX')).setPosition(o[0],o[1],o[2]);if(pa<0)W[i].copy(M);else W[i].multiplyMatrices(W[pa],M)}
  for(let i=0;i<NB;i++){const e=W[i].elements,j=J[i],q=((k*NFm+f)*NB*3+i*3)*4;for(let a=0;a<3;a++){data[q+a*4]=e[a];data[q+a*4+1]=e[4+a];data[q+a*4+2]=e[8+a];data[q+a*4+3]=e[12+a]-(e[a]*j[0]+e[4+a]*j[1]+e[8+a]*j[2])}}}
CRB.tex=new THREE.DataTexture(data,NB*3,NFm*CL.length,THREE.RGBAFormat,THREE.FloatType);CRB.tex.needsUpdate=true;
// ---- 外形：水平橢圓環疊成管（靜止姿勢雙臂下垂）；part：0 皮膚 1 上衣 2 長褲 3 皮靴 4 鐵帽 5 綁腿 6 救生衣 7 略帽 8 頭髮 9 腰帶 ----
// 環：[y, 中心x, 中心z, 半徑x, 半徑z, 骨a, 骨b, b 權重, part, 細節級（0＝三級都有、1＝近中、2＝只有近）]
const leg=q=>{const S=q?1:-1,t=q?9:7,k=q?10:8,ft=q?12:11,X=S*.095;return [[.93,X*.9,0,.088,.095,0,t,.3,2,2],[.86,X,0,.092,.098,0,t,.7,2,0],[.74,X*1.02,0,.086,.09,t,t,0,2,1],[.6,X*1.04,.004,.076,.08,t,t,0,2,2],[.52,X*1.05,-.002,.069,.073,t,k,.25,2,1],[.47,X*1.05,-.004,.068,.072,t,k,.7,2,0],[.41,X*1.05,.004,.07,.076,k,k,0,2,2],[.385,X*1.05,.008,.056,.062,k,k,0,5,1],[.3,X*1.05,.014,.055,.062,k,k,0,5,2],[.17,X*1.05,.006,.042,.046,k,k,0,5,1],[.12,X*1.05,0,.046,.052,k,ft,.6,3,2],[.085,X*1.06,-.03,.047,.088,ft,ft,0,3,1],[.045,X*1.08,-.055,.05,.125,ft,ft,0,3,2],[0,X*1.08,-.055,.05,.13,ft,ft,0,3,0]]};
const arm=q=>{const S=q?1:-1,u=q?5:3,f=q?6:4,h=q?14:13;return [[1.405,S*.15,0,.03,.045,1,u,.3,1,2],[1.385,S*.172,0,.058,.066,1,u,.55,1,1],[1.33,S*.186,0,.064,.07,1,u,.85,1,0],[1.22,S*.193,0,.056,.06,u,u,0,1,2],[1.14,S*.198,0,.052,.055,u,f,.2,1,1],[1.09,S*.2,.002,.05,.053,u,f,.65,1,0],[1.0,S*.203,0,.048,.05,f,f,0,1,2],[.9,S*.208,0,.04,.043,f,f,0,1,1],[.885,S*.208,0,.028,.031,f,h,.4,0,2],[.84,S*.21,-.004,.022,.042,h,h,0,0,1],[.79,S*.21,-.008,.019,.042,h,h,0,0,2],[.735,S*.208,-.01,.012,.024,h,h,0,0,0]]};
const TR=[[.83,0,.004,.11,.095,0,0,0,2,1],[.88,0,.004,.152,.115,0,0,0,2,0],[.97,0,0,.146,.108,0,1,.3,2,1],[.985,0,0,.15,.112,0,1,.4,9,2],[1.02,0,0,.149,.111,0,1,.55,9,2],[1.03,0,0,.146,.108,0,1,.6,1,1],[1.12,0,0,.15,.112,1,1,0,1,2],[1.24,0,-.004,.168,.122,1,1,0,1,0],[1.33,0,0,.172,.114,1,1,0,1,2],[1.385,0,.004,.142,.092,1,1,0,1,1],[1.42,0,.006,.078,.07,1,1,0,1,0]];
const HD=[[1.4,0,.004,.054,.056,1,2,.3,0,1],[1.455,0,-.002,.053,.058,1,2,.8,0,0],[1.475,0,-.02,.058,.075,2,2,0,0,2],[1.505,0,-.014,.068,.088,2,2,0,0,1],[1.54,0,-.006,.073,.094,2,2,0,0,0],[1.575,0,-.002,.075,.096,2,2,0,0,2],[1.6,0,.002,.077,.098,2,2,0,8,1],[1.64,0,.006,.07,.088,2,2,0,8,2],[1.668,0,.008,.046,.058,2,2,0,8,1],[1.68,0,.008,.012,.016,2,2,0,8,0]];
const HM=[[1.572,0,0,.128,.152,2,2,0,4,0],[1.585,0,0,.12,.142,2,2,0,4,2],[1.63,0,.002,.113,.134,2,2,0,4,1],[1.675,0,.003,.09,.108,2,2,0,4,2],[1.704,0,.004,.05,.062,2,2,0,4,1],[1.713,0,.004,.012,.015,2,2,0,4,0]];
const CP=[[1.586,0,.002,.083,.104,2,2,0,7,0],[1.63,0,.004,.086,.106,2,2,0,7,1],[1.672,0,.006,.082,.1,2,2,0,7,0],[1.684,0,.006,.04,.05,2,2,0,7,2]];
const VS=[[1.0,0,0,.158,.122,0,1,.5,6,0],[1.02,0,0,.182,.15,1,1,0,6,2],[1.1,0,0,.186,.158,1,1,0,6,1],[1.115,0,0,.172,.142,1,1,0,6,2],[1.13,0,0,.188,.16,1,1,0,6,2],[1.24,0,0,.192,.162,1,1,0,6,0],[1.255,0,0,.178,.146,1,1,0,6,2],[1.27,0,0,.19,.156,1,1,0,6,2],[1.36,0,0,.172,.138,1,1,0,6,1],[1.415,0,.01,.105,.1,1,1,0,6,0]];
function mesh(lod){const sg=[12,7,4][lod],P=[],B=[],WT=[],PT=[],I=[],AO=[];const tube=(L,cap0,cap1)=>{const r=L.filter(q=>q[9]<=2-lod),b0=P.length/3;for(let k=0;k<r.length;k++){const q=r[k];for(let a=0;a<sg;a++){const t=(a+.5)/sg*T2;let x=s(t)*q[3],z=-c(t)*q[4];
        if(q[8]===3&&q[0]<.1){z=-c(t)*q[4];x=s(t)*q[3]*(z<0?1:.9)}if((q[8]===0||q[8]===8)&&q[5]===2&&lod===0){if(Math.abs(q[0]-1.54)<.001&&Math.abs(s(t))<.3&&c(t)>0)z-=.02;if(Math.abs(q[0]-1.575)<.001&&c(t)>.3)z+=.008}
        if(q[8]===7&&q[0]<1.6&&c(t)>.55)z-=.05;P.push(q[1]+x,q[0],q[2]+z);B.push(q[5],q[6]);WT.push(q[7]);PT.push(q[8]);AO.push(1)}}
      for(let k=0;k<r.length-1;k++)for(let a=0;a<sg;a++){const i=b0+k*sg+a,j=b0+k*sg+(a+1)%sg,up=r[k+1][0]>r[k][0];up?I.push(i,i+sg,j,j,i+sg,j+sg):I.push(i,j,i+sg,j,j+sg,i+sg)}
      const fan=(k,fl)=>{const q=r[k],n=P.length/3;P.push(q[1],q[0],q[2]);B.push(q[5],q[6]);WT.push(q[7]);PT.push(q[8]);AO.push(1);for(let a=0;a<sg;a++){const i=b0+k*sg+a,j=b0+k*sg+(a+1)%sg;fl?I.push(n,i,j):I.push(n,j,i)}};const up=r[1][0]>r[0][0];if(cap0)fan(0,up);if(cap1)fan(r.length-1,!up)};
   tube(TR,1,0);tube(leg(0),0,1);tube(leg(1),0,1);tube(arm(0),1,1);tube(arm(1),1,1);tube(HD,0,1);tube(HM,1,1);if(lod<2)tube(CP,0,1);tube(VS,0,0);
   const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();
   {// 法線朝外檢查：離部件軸心
    }
   g.setAttribute('aB',new THREE.Float32BufferAttribute(B,2));g.setAttribute('aW',new THREE.Float32BufferAttribute(WT,1));g.setAttribute('aP',new THREE.Float32BufferAttribute(PT,1));return g}
CRB.geo=mesh;CRB.CL=CL;
const HEAD=`uniform sampler2D uBn;attribute vec2 aB;attribute float aW,aP;attribute vec4 iP,iQ,iA,iL;varying vec3 vCC;varying vec2 vCW;varying vec3 vCP;
mat4 crM(float cl,float ph,float b){float f=ph*32.;float f0=floor(f),k=f-f0;int r0=int(cl)*32+int(mod(f0,32.)),r1=int(cl)*32+int(mod(f0+1.,32.)),x=int(b)*3;
 vec4 a=mix(texelFetch(uBn,ivec2(x,r0),0),texelFetch(uBn,ivec2(x,r1),0),k),c=mix(texelFetch(uBn,ivec2(x+1,r0),0),texelFetch(uBn,ivec2(x+1,r1),0),k),d=mix(texelFetch(uBn,ivec2(x+2,r0),0),texelFetch(uBn,ivec2(x+2,r1),0),k);return mat4(a,c,d,vec4(0.,0.,0.,1.));}
vec3 crQ(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
float crH(float n){return fract(sin(n*12.9898)*43758.5453);}
${CRSEA}`;
const NRM=`
 float cA=floor(iA.x),cB=floor(iA.y);mat4 bm=crM(cA,iA.w,aB.x);if(aW>0.)bm=bm*(1.-aW)+crM(cA,iA.w,aB.y)*aW;
 if(cA!=cB&&iA.z>.01){mat4 b2=crM(cB,iA.w,aB.x);if(aW>0.)b2=b2*(1.-aW)+crM(cB,iA.w,aB.y)*aW;bm=bm*(1.-iA.z)+b2*iA.z;}
 vec3 objectNormal=crQ(iQ,normalize((vec4(normal,0.)*bm).xyz));
 #ifdef USE_TANGENT
 vec3 objectTangent=vec3(tangent.xyz);
 #endif`;
const POS=`
 float fl=iL.x;bool hm=mod(fl,2.)>=1.,vs=mod(floor(fl/2.),2.)>=1.,wh=mod(floor(fl/4.),2.)>=1.;float sd=iL.y,wet=iL.z,oil=iL.w;
 vec3 pL=position;bool hide=(aP>3.5&&aP<4.5&&!hm)||(aP>5.5&&aP<6.5&&!vs)||(aP>6.5&&aP<7.5&&(hm||crH(sd+3.)>.6));
 vec3 transformed=(vec4(pL,1.)*bm).xyz;float sc=.955+.1*crH(sd+1.);vec3 pI=iP.xyz;if(mod(floor(fl/8.),2.)>=1.)pI.y+=crSea(pI.xz);transformed=hide?pI:pI+crQ(iQ,transformed*sc)*iP.w;vCP=position*(1.+crH(sd));
 vec3 k1=wh?vec3(.36,.35,.31):mix(vec3(.075,.08,.045),vec3(.12,.105,.062),crH(sd+2.)),cc=k1;
 if(aP<.5)cc=mix(vec3(.36,.2,.125),vec3(.25,.13,.078),crH(sd+5.));else if(aP<1.5)cc=k1;else if(aP<2.5)cc=k1*.88;else if(aP<3.5)cc=vec3(.045,.032,.024);else if(aP<4.5)cc=vec3(.05,.058,.04);else if(aP<5.5)cc=vec3(.14,.12,.08);else if(aP<6.5)cc=vec3(.16,.145,.095);else if(aP<7.5)cc=k1*.8;else if(aP<8.5)cc=vec3(.018,.015,.013);else cc=vec3(.07,.042,.022);
 cc*=mix(1.,.5,wet*step(.5,aP));cc=mix(cc,vec3(.02,.017,.014),oil*.82);vCC=cc;vCW=vec2(max(wet,oil),aP);`;
CRB.mat=()=>{const m=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9,metalness:0,envMapIntensity:.7});m.onBeforeCompile=sh=>{sh.uniforms.uBn={value:CRB.tex};crSeaU(sh);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\n'+HEAD).replace('#include <beginnormal_vertex>',NRM).replace('#include <begin_vertex>',POS);
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vCC;varying vec2 vCW;varying vec3 vCP;').replace('#include <color_fragment>',`#include <color_fragment>
   {float fo=sin(vCP.y*70.+sin(vCP.x*40.)*2.)*sin(vCP.x*52.+vCP.z*47.+vCP.y*18.);diffuseColor.rgb=vCC*(vCW.y>.5?1.+.055*fo:1.);
    if(vCW.y<.5&&vCP.y>0.){}}`).replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(roughness,.32,vCW.x);if(vCW.y<.5)roughnessFactor*=.75;')};m.customProgramCacheKey=()=>'crew1';return m};
}
// ---------- 漂浮物幾何：0 圓木 1 吊床捲 2 柔道墊 3 木箱 4 救生圈 5 油桶 6 木板（一個幾何，依型別收合）----------
function crFloatGeo(){const G=new THREE.InstancedBufferGeometry(),P=[],N=[],C=[],K=[],I=[];const add=(g,ty,col,m)=>{g=g.index?g:g;const b=P.length/3,p=g.attributes.position,n=g.attributes.normal,v=V3();for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);if(m)v.applyMatrix4(m);P.push(v.x,v.y,v.z);v.fromBufferAttribute(n,i);if(m)v.transformDirection(m);N.push(v.x,v.y,v.z);const c=typeof col==='function'?col(i,p):col;C.push(...c);K.push(ty)}const ix=g.index;for(let i=0;i<ix.count;i++)I.push(b+ix.getX(i))};
  const X=new THREE.Matrix4().makeRotationZ(Math.PI/2),T=(x,y,z)=>new THREE.Matrix4().makeTranslation(x,y,z);
  add(new THREE.CylinderGeometry(.17,.19,4.2,9),0,[.2,.13,.075],X);
  add(new THREE.CapsuleGeometry(.2,1.2,3,9),1,[.46,.42,.33],X);for(const q of [-.5,-.25,0,.25,.5])add(new THREE.TorusGeometry(.205,.014,4,9),1,[.12,.09,.05],new THREE.Matrix4().makeRotationY(Math.PI/2).setPosition(q,0,0));
  add(new THREE.BoxGeometry(1.85,.07,.92),2,[.36,.4,.24]);add(new THREE.BoxGeometry(1.86,.074,.05),2,[.04,.05,.05],T(0,0,.44));add(new THREE.BoxGeometry(1.86,.074,.05),2,[.04,.05,.05],T(0,0,-.44));
  add(new THREE.BoxGeometry(.8,.5,.55),3,[.27,.19,.11]);for(const q of [-.3,.3])add(new THREE.BoxGeometry(.08,.52,.57),3,[.18,.12,.07],T(q,0,0));
  add(new THREE.TorusGeometry(.32,.075,7,16),4,(i,p)=>{const a=Math.atan2(p.getY(i),p.getX(i));return Math.abs(((a/(Math.PI/2))%1+1)%1-.5)<.16?[.5,.07,.05]:[.7,.68,.62]},new THREE.Matrix4().makeRotationX(Math.PI/2));
  add(new THREE.CylinderGeometry(.29,.29,.88,12),5,[.09,.1,.085],X);for(const q of [-.28,0,.28])add(new THREE.TorusGeometry(.292,.016,4,12),5,[.12,.09,.07],new THREE.Matrix4().makeRotationY(Math.PI/2).setPosition(q,0,0));
  add(new THREE.BoxGeometry(3,.06,.28),6,[.3,.22,.14]);add(new THREE.BoxGeometry(2.4,.05,.24),6,[.24,.17,.1],new THREE.Matrix4().makeRotationY(.18).setPosition(.2,.05,.2));
  G.setAttribute('position',new THREE.Float32BufferAttribute(P,3));G.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));G.setAttribute('aC',new THREE.Float32BufferAttribute(C,3));G.setAttribute('aK',new THREE.Float32BufferAttribute(K,1));G.setIndex(I);return G}
function crFloatMat(){const m=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.55,metalness:0});m.onBeforeCompile=sh=>{crSeaU(sh);sh.vertexShader=sh.vertexShader.replace('#include <common>',`#include <common>\nattribute vec3 aC;attribute float aK;attribute vec4 iP,iQ,iL;varying vec3 vCC;\n${CRSEA}\nvec3 crQ(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}`)
   .replace('#include <beginnormal_vertex>','vec3 objectNormal=crQ(iQ,normal);').replace('#include <begin_vertex>','vec3 pI=iP.xyz;if(iL.w>.5)pI.y+=crSea(pI.xz);vec3 transformed=abs(aK-iL.x)<.5?pI+crQ(iQ,position*iP.w):pI;vCC=.5*aC*(.8+.4*iL.y)*(1.-.6*iL.z);');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vCC;').replace('#include <color_fragment>','diffuseColor.rgb=vCC;')};m.customProgramCacheKey=()=>'crewF1';return m}
// 貼地暗影（甲板）／水面泡沫圈（海上）：一次繪製的方片
function crDiscMat(){return new THREE.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,uniforms:Object.assign({uS:{value:.8}},{uT:SEAU.uT,uAmp:SEAU.uAmp,uHt:SEAU.uHt,tOcS:OCEAN.GLU.tOcS,uOcC:OCEAN.GLU.uOcC,uOcB:OCEAN.GLU.uOcB}),vertexShader:`attribute vec4 iP,iQ,iL;\n${CRSEA}\nvarying vec2 vU;varying vec4 vL;vec3 crQ(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
  void main(){vU=position.xz;vL=iL;vec3 p=iP.xyz+crQ(iQ,position*iP.w);if(iL.x>.5)p.y+=crSea(p.xz);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
  fragmentShader:`varying vec2 vU;varying vec4 vL;uniform float uS;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  void main(){float r=length(vU);if(r>1.)discard;if(vL.x<.5){gl_FragColor=vec4(0.,0.,0.,vL.y*(1.-r)*(1.-r));}else{float t=vL.z,w=n(vU*7.+vL.w*9.+t*.7)*.6+n(vU*17.-t)*.4,q=fract(t*.33+vL.w),rg=smoothstep(.13,.0,abs(r-q))*(1.-q)*.8,core=smoothstep(.62,.12,r)*smoothstep(.4,.75,w);gl_FragColor=vec4(vec3(.78,.84,.87)*uS,clamp(core*.75+rg*smoothstep(.3,.7,w),0.,1.)*vL.y);}
  #include <colorspace_fragment>
  }`})}
