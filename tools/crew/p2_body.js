// ---------- 水兵：程式產生的人形（15 根骨、三級細節）＋動作貼圖（17 種動作 × 32 格）----------
const CRB={};
// 跟著畫面上的海面起伏：和海水補片讀同一張 GPU 高度圖（OCEAN 的 ocnH）＋同一組湧浪
const CRSEA=`uniform float uT,uAmp,uHt;\n${SEAW}\n${OCEAN.GLH}\nuniform vec2 uOcB;\nfloat crO(vec2 p){vec2 u=(p-uOcC.xy)*uOcC.z+.5,b=min(u,1.-u);float f=smoothstep(0.,.09,min(b.x,b.y))*uOcC.w;if(f<=0.)return 0.;vec4 s=texture2D(tOcS,u);if(ocBad(s))return 0.;float h=(s.r+s.g)*(1.+uOcB.x*smoothstep(70.,360.,length(u-.5)*uOcB.y)),a=abs(h),k=max(a-1.1,0.);return sign(h)*(min(a,1.1)+k/(1.+k*.8))*f;}\nfloat crSea(vec2 p){float sr=length(p-cameraPosition.xz)/max(uAmp,.001);return crO(p)+(uAmp>0.?seaWave(p,uT,uHt*(1.-smoothstep(vec4(.55),vec4(1.),sr/vec4(74.4,47.3,31.5,19.2)))).x:0.);}`;
const CRUS=CRB.us={value:0};
const crSeaU=sh=>{const u=sh.uniforms;u.uUS=CRUS;u.uT=SEAU.uT;u.uAmp=SEAU.uAmp;u.uHt=SEAU.uHt;u.tOcS=OCEAN.GLU.tOcS;u.uOcC=OCEAN.GLU.uOcC;u.uOcB=OCEAN.GLU.uOcB};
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
const leg=q=>{const S=q?1:-1,t=q?9:7,k=q?10:8,ft=q?12:11,X=S*.095;return [[.93,X*.8,0,.07,.09,0,t,.3,2,2],[.86,X*.95,0,.084,.096,0,t,.7,2,0],[.74,X*1.02,0,.086,.09,t,t,0,2,1],[.6,X*1.04,.004,.076,.08,t,t,0,2,2],[.52,X*1.05,-.002,.069,.073,t,k,.25,2,1],[.47,X*1.05,-.004,.068,.072,t,k,.7,2,0],[.41,X*1.05,.004,.07,.076,k,k,0,2,2],[.385,X*1.05,.008,.056,.062,k,k,0,5,1],[.3,X*1.05,.014,.055,.062,k,k,0,5,2],[.17,X*1.05,.006,.042,.046,k,k,0,5,1],[.12,X*1.05,0,.046,.052,k,ft,.6,3,2],[.085,X*1.06,-.03,.047,.088,ft,ft,0,3,1],[.045,X*1.08,-.055,.05,.125,ft,ft,0,3,2],[0,X*1.08,-.055,.05,.13,ft,ft,0,3,0]]};
const arm=q=>{const S=q?1:-1,u=q?5:3,f=q?6:4,h=q?14:13;return [[1.405,S*.128,.002,.034,.05,1,u,.15,1,2],[1.388,S*.152,.001,.05,.062,1,u,.4,1,1],[1.33,S*.176,0,.056,.064,1,u,.8,1,0],[1.22,S*.189,0,.051,.056,u,u,0,1,2],[1.14,S*.198,0,.052,.055,u,f,.2,1,1],[1.09,S*.2,.002,.05,.053,u,f,.65,1,0],[1.0,S*.203,0,.048,.05,f,f,0,1,2],[.9,S*.208,0,.04,.043,f,f,0,1,1],[.885,S*.208,0,.028,.031,f,h,.4,0,2],[.84,S*.21,-.004,.022,.042,h,h,0,0,1],[.79,S*.21,-.008,.019,.042,h,h,0,0,2],[.735,S*.208,-.01,.012,.024,h,h,0,0,0]]};
const TR=[[.82,0,.004,.12,.095,0,0,0,2,0],[.88,0,.004,.172,.118,0,0,0,2,0],[.97,0,0,.156,.112,0,1,.3,2,1],[.985,0,0,.154,.114,0,1,.4,9,2],[1.02,0,0,.152,.112,0,1,.55,9,2],[1.03,0,0,.149,.109,0,1,.6,1,1],[1.12,0,0,.153,.113,1,1,0,1,2],[1.24,0,-.004,.17,.122,1,1,0,1,0],[1.33,0,0,.178,.114,1,1,0,1,2],[1.375,0,.003,.168,.094,1,1,0,1,1],[1.402,0,.005,.122,.08,1,1,0,1,2],[1.43,0,.006,.07,.066,1,1,0,1,0]];
const HD=[[1.4,0,.004,.054,.056,1,2,.3,0,0],[1.455,0,-.002,.053,.058,1,2,.8,0,0],[1.475,0,-.02,.058,.075,2,2,0,0,2],[1.505,0,-.014,.068,.088,2,2,0,0,1],[1.54,0,-.006,.073,.094,2,2,0,0,0],[1.575,0,-.002,.075,.096,2,2,0,0,2],[1.6,0,.002,.077,.098,2,2,0,8,1],[1.64,0,.006,.07,.088,2,2,0,8,2],[1.668,0,.008,.046,.058,2,2,0,8,1],[1.68,0,.008,.012,.016,2,2,0,8,0]];
const HM=[[1.572,0,0,.128,.152,2,2,0,4,0],[1.585,0,0,.12,.142,2,2,0,4,2],[1.64,0,.002,.11,.131,2,2,0,4,0],[1.675,0,.003,.09,.108,2,2,0,4,2],[1.704,0,.004,.05,.062,2,2,0,4,1],[1.713,0,.004,.012,.015,2,2,0,4,0]];
const CP=[[1.586,0,.002,.083,.104,2,2,0,7,0],[1.63,0,.004,.086,.106,2,2,0,7,1],[1.672,0,.006,.082,.1,2,2,0,7,0],[1.684,0,.006,.04,.05,2,2,0,7,2]];
const VS=[[1.0,0,0,.158,.122,0,1,.5,6,0],[1.02,0,0,.182,.15,1,1,0,6,2],[1.1,0,0,.186,.158,1,1,0,6,1],[1.115,0,0,.172,.142,1,1,0,6,2],[1.13,0,0,.188,.16,1,1,0,6,2],[1.24,0,0,.192,.162,1,1,0,6,0],[1.255,0,0,.178,.146,1,1,0,6,2],[1.27,0,0,.19,.156,1,1,0,6,2],[1.36,0,0,.172,.138,1,1,0,6,1],[1.415,0,.01,.105,.1,1,1,0,6,0]];
// 特寫級：立領、手指、耳朵、有五官起伏的頭（沿 y 密集環；正面角度加密）
const NK=[[1.385,0,.004,.098,.08,1,1,0,1,0],[1.412,0,.004,.08,.072,1,1,0,1,0],[1.436,0,-.002,.069,.07,1,2,.25,1,0],[1.434,0,-.002,.06,.062,1,2,.25,1,0],[1.405,0,.002,.055,.058,1,2,.2,1,0]];
const HP=[[1.4,.054,.056,.004],[1.44,.053,.057,.002],[1.462,.055,.07,-.014],[1.49,.063,.083,-.016],[1.52,.07,.09,-.01],[1.55,.074,.094,-.005],[1.58,.076,.097,-.001],[1.61,.0765,.098,.002],[1.638,.071,.09,.005],[1.66,.055,.069,.007],[1.674,.033,.042,.008],[1.681,.01,.013,.008]],HY=[1.4,1.425,1.445,1.455,1.464,1.473,1.482,1.488,1.493,1.4965,1.501,1.507,1.513,1.518,1.523,1.531,1.54,1.549,1.556,1.563,1.57,1.577,1.586,1.6,1.62,1.64,1.66,1.673,1.681];
function hero(P,B,WT,PT,I){const ns=30,b0=P.length/3,g=(a,m,w)=>Math.exp(-((a-m)/w)*((a-m)/w));for(const y of HY){let i=0;while(i<HP.length-2&&HP[i+1][0]<y)i++;const u=Math.min(1,Math.max(0,(y-HP[i][0])/(HP[i+1][0]-HP[i][0]))),L=k=>HP[i][k]+(HP[i+1][k]-HP[i][k])*u,rx=L(1),rz=L(2),cz=L(3);
   for(let a=0;a<ns;a++){const q=a/ns*T2,t=q-.55*s(q);let x=s(t)*rx,z=-c(t)*rz;const f=Math.max(0,c(t)),ax=Math.abs(x);if(f>0){const no=y>1.517?Math.min(1,Math.max(0,(1.576-y)/.052)):Math.max(0,1-(1.517-y)/.007),wd=.008+.005*g(y,1.52,.01);z-=.023*no*g(x,0,wd)*f;z+=.0085*g(ax,.031,.014)*g(y,1.556,.011);z-=.0045*g(y,1.574,.007)*g(x,0,.05);z-=.0045*g(x,0,.02)*(g(y,1.5005,.0045)+1.1*g(y,1.4905,.0048));z+=.0035*g(x,0,.025)*g(y,1.4815,.005);z-=.007*g(y,1.465,.011)*g(x,0,.022);x*=1+.05*g(y,1.533,.012)*f;x*=1-.07*g(y,1.505,.012)*f}
     P.push(x,y,z+cz);B.push(y<1.43?1:2,2);WT.push(y<1.43?.4:y<1.45?.5:0);PT.push(0)}}
  const nr=HY.length;for(let k=0;k<nr-1;k++)for(let a=0;a<ns;a++){const i=b0+k*ns+a,j=b0+k*ns+(a+1)%ns;I.push(i,i+ns,j,j,i+ns,j+ns)}}
const ear=S=>[[1.572,S*.079,.008,.004,.008,2,2,0,0,0],[1.566,S*.083,.01,.007,.017,2,2,0,0,0],[1.548,S*.083,.008,.007,.018,2,2,0,0,0],[1.53,S*.08,.002,.006,.01,2,2,0,0,0],[1.522,S*.077,0,.003,.005,2,2,0,0,0]];
const palm=S=>[[.9,S*.208,0,.027,.03,S>0?6:4,S>0?14:13,.4,0,0],[.865,S*.209,-.002,.02,.034,S>0?14:13,S>0?14:13,0,0,0],[.83,S*.21,-.004,.017,.042,S>0?14:13,S>0?14:13,0,0,0],[.8,S*.209,-.004,.014,.041,S>0?14:13,S>0?14:13,0,0,0]];
const finger=(S,k)=>{const h=S>0?14:13,z=k<4?-.034+k*.0205:0,L=[.066,.078,.074,.056][k]||0;return k<4?[[.806,S*.209,z,.009,.0095,h,h,0,0,0],[.806-L*.5,S*.206,z*1.05,.0085,.0088,h,h,0,0,0],[.806-L*.88,S*.196,z*1.05,.0075,.0078,h,h,0,0,0],[.806-L,S*.191,z*1.05,.003,.003,h,h,0,0,0]]:[[.858,S*.205,-.03,.011,.012,h,h,0,0,0],[.83,S*.199,-.05,.0095,.011,h,h,0,0,0],[.8,S*.195,-.058,.008,.009,h,h,0,0,0],[.788,S*.194,-.06,.003,.004,h,h,0,0,0]]};
const delt=S=>{const u=S>0?5:3;return [[1.412,S*.172,0,.022,.026,u,u,0,1,1],[1.392,S*.175,0,.046,.052,u,u,0,1,1],[1.356,S*.178,0,.056,.062,u,u,0,1,1],[1.32,S*.18,0,.05,.056,u,u,0,1,1],[1.296,S*.182,0,.024,.03,u,u,0,1,1]]};   // 三角肌：全跟上臂，手高舉時肩膀不塌
function mesh(lv){const hr=lv===0,lod=Math.max(0,lv-1);let sg=hr?18:[12,7,4][lod];const P=[],B=[],WT=[],PT=[],I=[],AO=[];const tube=(L,cap0,cap1)=>{const r=L.filter(q=>q[9]<=2-lod),b0=P.length/3;for(let k=0;k<r.length;k++){const q=r[k];for(let a=0;a<sg;a++){const t=(a+.5)/sg*T2;let x=s(t)*q[3],z=-c(t)*q[4];
        if(q[8]===3&&q[0]<.1){z=-c(t)*q[4];x=s(t)*q[3]*(z<0?1:.9)}if((q[8]===0||q[8]===8)&&q[5]===2&&lv===1){if(Math.abs(q[0]-1.54)<.001&&Math.abs(s(t))<.3&&c(t)>0)z-=.02;if(Math.abs(q[0]-1.575)<.001&&c(t)>.3)z+=.008}
        if(q[8]===7&&q[0]<1.6&&c(t)>.55)z-=.05;P.push(q[1]+x,q[0],q[2]+z);B.push(q[5],q[6]);WT.push(q[7]);PT.push(q[8]);AO.push(1)}}
      for(let k=0;k<r.length-1;k++)for(let a=0;a<sg;a++){const i=b0+k*sg+a,j=b0+k*sg+(a+1)%sg,up=r[k+1][0]>r[k][0];up?I.push(i,i+sg,j,j,i+sg,j+sg):I.push(i,j,i+sg,j,j+sg,i+sg)}
      const fan=(k,fl)=>{const q=r[k],n=P.length/3;P.push(q[1],q[0],q[2]);B.push(q[5],q[6]);WT.push(q[7]);PT.push(q[8]);AO.push(1);for(let a=0;a<sg;a++){const i=b0+k*sg+a,j=b0+k*sg+(a+1)%sg;fl?I.push(n,i,j):I.push(n,j,i)}};const up=r[1][0]>r[0][0];if(cap0)fan(0,up);if(cap1)fan(r.length-1,!up)};
   tube(TR,1,0);if(lod<2){tube(delt(1),1,1);tube(delt(-1),1,1)}tube(leg(0),0,1);tube(leg(1),0,1);if(hr){for(const q of [0,1]){tube(arm(q).filter(v=>v[8]===1),1,1);sg=12;tube(palm(q?1:-1),0,1);sg=6;for(let k=0;k<5;k++)tube(finger(q?1:-1,k),0,1);sg=9;tube(ear(q?1:-1),1,1);sg=18}tube(NK,0,0);hero(P,B,WT,PT,I);sg=24;tube(HM,1,1)}
   else{tube(arm(0),1,1);tube(arm(1),1,1);tube(HD,0,1);tube(HM,1,1)}if(lod<2)tube(CP,0,1);tube(VS,0,0);
   const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();
   g.setAttribute('aB',new THREE.Float32BufferAttribute(B,2));g.setAttribute('aW',new THREE.Float32BufferAttribute(WT,1));g.setAttribute('aP',new THREE.Float32BufferAttribute(PT,1));return g}
CRB.geo=mesh;CRB.CL=CL;
const HEAD=`uniform sampler2D uBn;attribute vec2 aB;attribute float aW,aP;attribute vec4 iP,iQ,iA,iL;varying vec3 vCC;varying vec2 vCW;varying vec3 vCP;flat varying vec4 vCF;
mat4 crM(float cl,float ph,float b){float f=ph*32.;float f0=floor(f),k=f-f0;int r0=int(cl)*32+int(mod(f0,32.)),r1=int(cl)*32+int(mod(f0+1.,32.)),x=int(b)*3;
 vec4 a=mix(texelFetch(uBn,ivec2(x,r0),0),texelFetch(uBn,ivec2(x,r1),0),k),c=mix(texelFetch(uBn,ivec2(x+1,r0),0),texelFetch(uBn,ivec2(x+1,r1),0),k),d=mix(texelFetch(uBn,ivec2(x+2,r0),0),texelFetch(uBn,ivec2(x+2,r1),0),k);return mat4(a,c,d,vec4(0.,0.,0.,1.));}
vec3 crQ(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
uniform float uUS;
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
 vec3 transformed=(vec4(pL,1.)*bm).xyz;float sc=.955+.1*crH(sd+1.);vec3 pI=iP.xyz;if(mod(floor(fl/8.),2.)>=1.)pI.y+=crSea(pI.xz);transformed=hide?pI:pI+crQ(iQ,transformed*sc)*iP.w;vCP=position;
 vec3 k1=wh?vec3(.36,.35,.31):mix(vec3(.075,.08,.045),vec3(.12,.105,.062),crH(sd+2.)),cc=k1;
 if(uUS>.5){float jr=floor(crH(sd+9.)*7.);k1=mix(vec3(.030,.040,.070),vec3(.050,.062,.095),crH(sd+2.));if(uUS>1.5&&aP<2.5)k1=jr<1.?vec3(.42,.30,.02):jr<2.?vec3(.04,.20,.06):jr<3.?vec3(.16,.05,.28):jr<4.?vec3(.34,.03,.02):jr<5.?vec3(.03,.09,.36):jr<6.?vec3(.40,.40,.38):vec3(.12,.07,.035);cc=k1;}
 if(aP<.5)cc=mix(vec3(.42,.25,.163),vec3(.3,.163,.1),crH(sd+5.));else if(aP<1.5)cc=k1;else if(aP<2.5)cc=k1*.88;else if(aP<3.5)cc=vec3(.045,.032,.024);else if(aP<4.5)cc=vec3(.05,.058,.04);else if(aP<5.5)cc=vec3(.14,.12,.08);else if(aP<6.5)cc=vec3(.16,.145,.095);else if(aP<7.5)cc=k1*.8;else if(aP<8.5)cc=vec3(.018,.015,.013);else cc=vec3(.07,.042,.022);
 cc*=mix(1.,.5,wet*step(.5,aP));vCC=cc;vCW=vec2(wet,oil);float ck=iA.z>.5?cB:cA;vCF=vec4(aP,sd,(ck==2.||ck==6.||ck==7.||ck==8.||ck==9.||ck==15.||ck==16.)?1.:0.,(hm?1.:0.)+(vs?2.:0.));`;
// 片段：靜止姿勢座標 vCP 上直接畫五官、縫線、口袋、皺褶（l：0 特寫＝全部＋凹凸、1 近＝五官＋縫線、2 以上＝只有底色）
const FR=`varying vec3 vCC;varying vec2 vCW;varying vec3 vCP;flat varying vec4 vCF;uniform float uT;
float crh(float n){return fract(sin(n*12.9898)*43758.5453);}
float crn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float n=dot(i,vec3(1.,57.,113.));return mix(mix(mix(crh(n),crh(n+1.),f.x),mix(crh(n+57.),crh(n+58.),f.x),f.y),mix(mix(crh(n+113.),crh(n+114.),f.x),mix(crh(n+170.),crh(n+171.),f.x),f.y),f.z);}
float crg(float a,float m,float w){float q=(a-m)/w;return exp(-q*q);}
float crb(float a,float lo,float hi,float w){return smoothstep(lo-w,lo+w,a)*(1.-smoothstep(hi-w,hi+w,a));}
vec3 crPaint(vec3 col,out float H,out float rg,float px){vec3 p=vCP;float pt=vCF.x,sd=vCF.y,ax=abs(p.x),w=max(px,.0006);H=0.;rg=1.;
 bool head=(pt<.5||(pt>7.5&&pt<8.5))&&p.y>1.43&&ax<.1;
 if(head){vec3 sk=mix(vec3(.44,.262,.172),vec3(.31,.17,.105),crh(sd+5.));float fr=smoothstep(.0,-.03,p.z),nz=crn(p*vec3(260.));
  sk*=.93+.14*crn(p*60.+sd);sk=mix(sk,sk*vec3(1.16,.86,.8),.55*fr*(crg(ax,.042,.017)*crg(p.y,1.528,.014)+crg(p.x,0.,.012)*crg(p.y,1.522,.01)));
  float hl=mix(1.612+.012*crg(ax,.0,.03),1.565,smoothstep(.045,.07,ax));hl=mix(hl,1.5,smoothstep(.015,.05,p.z));float hr=smoothstep(hl-.004,hl+.006,p.y+.006*(nz-.5));
  sk*=1.-.42*fr*crb(p.y,1.45,1.512,.006)*(.35+.65*crh(sd+9.))*(.75+.5*nz)*.6;   // 鬍渣
  if(fr>0.){float ex=ax-.031,ey=p.y-1.556,bl=step(.965,fract(uT*.27+crh(sd+11.))),op=mix(.0056-.0013*crh(sd+4.)+.0012*vCF.z,.0008,bl);float lid=ey-op*(1.-pow(abs(ex)/.0145,2.)),low=ey+op*.8*(1.-pow(abs(ex)/.0145,2.));
   sk*=1.-.38*crg(ax,.031,.017)*crg(ey,.001,.011);sk*=1.-.3*crg(ex,0.,.013)*crg(ey,-.0125,.003)*crh(sd+13.);
   float in1=step(abs(ex),.0145)*(1.-smoothstep(-w,w,lid))*smoothstep(-w,w,low);float gz=.0025*sin(floor(uT*.6+sd)*7.);float ir=length(vec2(p.x-sign(p.x)*.031-gz,ey-.0004));vec3 eye=mix(vec3(.42,.38,.34),vec3(.022,.012,.008),1.-smoothstep(.0052-w,.0052+w,ir));eye=mix(eye,vec3(.75),1.-smoothstep(.0009,.0009+w,length(vec2(p.x-sign(p.x)*.031-gz-.0016,ey-.0022))));eye*=1.-.45*smoothstep(-.004,.0,lid);sk=mix(sk,eye,in1);
   sk=mix(sk,vec3(.02,.013,.01),.85*step(abs(ex),.0155)*crg(lid,.0006,.0011+w*.6));sk=mix(sk,sk*.62,.6*step(abs(ex),.016)*crg(lid,.0052,.0011+w*.5));
   float bw=p.y-(1.5735+.0035*(1.-pow((ax-.032)/.02,2.))-.0025*vCF.z*step(ax,.026));sk=mix(sk,vec3(.02,.014,.01),.86*crb(ax,.012,.051,.004)*crg(bw,0.,.0034+w*.4)*(.65+.5*nz));
   sk*=1.-.55*crg(ax,.0068,.0035)*crg(p.y,1.5135,.0025);sk*=1.-.16*crg(ax,.0135,.004)*crg(p.y,1.52,.008);
   float mo=vCF.z*.0085*(.5+.5*crh(sd+7.)),my=p.y-1.4955+.0016*pow(ax/.022,2.);float lm=step(ax,.0235);sk=mix(sk,vec3(.24,.085,.066),.6*lm*crg(my,-.001-mo*.4,.0058+mo*.7)*smoothstep(.0235,.017,ax));sk=mix(sk,vec3(.012,.004,.004),.92*lm*crg(my,-mo*.35,.0011+mo*.62+w*.4)*smoothstep(.0235,.019-mo,ax));sk=mix(sk,vec3(.42,.39,.33),step(.004,mo)*.75*step(ax,.0135)*crg(my,mo*.32,.0016));
   sk*=1.-.22*crg(p.y-1.507+(ax-.02)*1.3,0.,.003)*crb(ax,.017,.034,.004)*crh(sd+17.);}
  sk=mix(sk,vec3(.02,.016,.014)*(.7+.7*nz),hr*.93);H=.00007*nz*(1.+7.*hr);
  if(mod(vCF.w,2.)>=1.){float st=crg(ax-(.0665-.0014/.03*0.),0.,.0045)*0.;float sy=crb(p.y,1.455,1.585,.004)*crg(p.z+.012+(1.585-p.y)*.16,0.,.0052)+crb(p.y,1.452,1.462,.002)*step(p.z,-.02)*.9;sk=mix(sk,vec3(.12,.1,.065),clamp(sy,0.,1.)*step(p.y,1.6));}
  sk*=mix(1.,.55,smoothstep(1.462,1.44,p.y));rg=mix(.62,.95,hr);return sk;}
 if(pt<.5){float nz=crn(p*180.);col*=.9+.2*nz;if(p.y<.81&&p.y>.7){float k=abs(fract((p.z+.0445)/.0205)-.5);col*=.75+.25*smoothstep(.5,.36,k);}rg=.7;return col;}
 float n1=crn(p*vec3(26.,15.,26.)+sd),n2=crn(p*vec3(9.,30.,9.)+sd*1.7),wv=crn(p*vec3(900.,900.,900.));
 if(pt<2.5||(pt>8.5)){float arm=smoothstep(.155,.175,ax)*step(.86,p.y),y=p.y;
  float jt=arm>.5?crg(y,1.1,.07)+.6*crg(y,1.32,.05)+.7*crg(y,.93,.04):pt<1.5?crg(y,1.07,.05)+.5*crg(y,1.33,.04)*smoothstep(.07,.14,ax):crg(y,.48,.07)+.8*crg(y,.84,.05)+.9*crg(y,.41,.035);
  float cr=sin(y*150.+n1*9.+p.x*38.+p.z*30.);H=.0052*n1+.0034*n2+.0030*jt*cr;col*=.9+.16*n1+.06*jt*cr;col*=.96+.08*wv;
  if(pt<1.5&&arm<.5&&p.z<-.02){float pl=crg(p.x-.006,0.,.0014+w*.5);col*=1.-.45*pl;H-=.0012*pl;   // 門襟、鈕扣、兩個有蓋口袋、名札
   float by=abs(fract((y-1.06)/.082)-.5)*.082,bt=1.-smoothstep(.0055,.0055+w+.001,length(vec2(p.x+.004,by)));col=mix(col,vec3(.05,.035,.02),bt*.85);H+=.0015*bt;
   vec2 q=vec2(ax-.082,y-1.232);float ed=max(abs(q.x)-.043,abs(q.y)-.052),fl=crg(q.y-.026+.012*(1.-abs(q.x)/.043),0.,.0016+w*.5)*step(abs(q.x),.043);float ln=crg(ed,0.,.0016+w*.5);col*=1.-.38*max(ln,fl);H+=.0014*smoothstep(.004,-.004,ed);
   if(crh(sd+21.)>.25){float tg=step(abs(p.x+.082),.03)*step(abs(y-1.312),.0095);col=mix(col,vec3(.42,.4,.35),tg);col=mix(col,vec3(.03),tg*step(.52,crn(vec3(p.x*330.,y*420.,sd)))*step(abs(p.x+.082),.024)*step(abs(y-1.312),.006));}}
  if(arm>.5){col*=1.-.35*crg(y,.905,.0025+w);}
  if(pt>1.5&&pt<2.5){float sm=crg(p.z,.0,.0018+w*.5)*step(.13,ax)*step(.55,y);col*=1.-.3*sm;}
  if(pt>8.5){H=.0008*n1;if(ax<.024&&p.z<0.){col=mix(col,vec3(.3,.27,.2),step(ax,.022)*step(abs(y-1.),.015));rg=.45;}}
  col*=mix(.72,1.,smoothstep(.8,.9,y)+step(y,.8));}
 else if(pt<3.5){col*=.7+.6*n1;H=.0025*n1;if(p.y<.02)col*=.5;if(p.z<-.02&&p.y>.05){float lc=step(abs(p.x)-.1,.016)*step(.084,abs(p.x));col=mix(col,vec3(.09,.075,.05),lc*step(.6,fract(p.z*70.)));}rg=.6;}
 else if(pt<4.5){col*=.82+.36*crn(p*40.+sd);H=.0006*n1;float ds=length(vec2(p.x,p.y-1.625));if(p.z<-.05&&ds<.02){float an=max(max(crg(p.x,0.,.002)*step(abs(p.y-1.624),.012),crg(p.y,1.631,.0016)*step(ax,.006)),crg(length(vec2(p.x,p.y-1.623)),.0095,.0018)*step(p.y,1.622));col=mix(col,vec3(.36,.27,.09),an);}col*=1.-.4*step(p.y,1.578);rg=.62;}
 else if(pt<5.5){float a=atan(p.z,ax-.1),bd=abs(fract((p.y+a*.006)/.038)-.5);col*=(.78+.22*smoothstep(.5,.4,bd))*(.85+.3*n1);H=.0028*smoothstep(.5,.3,bd)+.001*n1;}
 else if(pt<6.5){float a=atan(p.x,-p.z),q=abs(fract(a*1.6+.5)-.5),pad=smoothstep(.5,.34,q);col*=(.62+.38*pad)*(.82+.32*n1);H=.012*pad+.003*n1;float ty=(crg(p.y,1.115,.006)+crg(p.y,1.26,.006));col=mix(col,vec3(.075,.065,.045),clamp(ty,0.,1.)*.85);if(p.z<0.)col*=1.-.6*crg(p.x,0.,.003+w);}
 else if(pt<7.5){col*=.85+.25*n1;H=.001*n1;col*=1.-.35*crg(p.y,1.6,.0025+w);if(p.z<-.08&&length(vec2(p.x,p.y-1.63))<.009)col=mix(col,vec3(.36,.27,.09),.8);}
 return col;}`;
CRB.mat=l=>{const m=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9,metalness:0,envMapIntensity:.7});m.onBeforeCompile=sh=>{sh.uniforms.uBn={value:CRB.tex};crSeaU(sh);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\n'+HEAD).replace('#include <beginnormal_vertex>',NRM).replace('#include <begin_vertex>',POS);
  const D1=l<2;sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+(D1?FR:'varying vec3 vCC;varying vec2 vCW;varying vec3 vCP;flat varying vec4 vCF;'))
   .replace('#include <color_fragment>',`#include <color_fragment>
   float crH1=0.,crR=1.;vec3 crC=${D1?'crPaint(vCC,crH1,crR,length(fwidth(vCP))*.5)':'vCC'};
   {float cl=step(.5,vCF.x)*step(vCF.x,7.5);crC*=mix(1.,.5,vCW.x*cl);${D1?'float sm=smoothstep(.75-.75*vCW.y,1.05-.75*vCW.y,crn(vCP*vec3(16.,11.,16.)+vCF.y)+.25*crn(vCP*70.));crC=mix(crC,vec3(.017,.0145,.012),step(.01,vCW.y)*sm*(vCF.x<.5&&vCP.y>1.45?.68:.9));':'crC=mix(crC,vec3(.02,.017,.014),vCW.y*.75);'}}diffuseColor.rgb=crC;`)
   .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(roughness*crR,.3,max(vCW.x*.8,vCW.y));');
  if(l===0)sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   {vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),R1=cross(sy,normal),R2=cross(normal,sx);float dt=dot(sx,R1);vec2 dh=vec2(dFdx(crH1),dFdy(crH1));float fd=1.-smoothstep(.0018,.007,length(fwidth(vCP)));vec3 gr=sign(dt)*(dh.x*R1+dh.y*R2);normal=normalize(abs(dt)*normal-clamp(gr/max(abs(dt),1e-12),vec3(-1.1),vec3(1.1))*abs(dt)*fd);}`)};m.customProgramCacheKey=()=>'crew2_'+Math.min(l,2);return m};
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
