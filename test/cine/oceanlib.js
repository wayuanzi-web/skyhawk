// 海水＋沉沒特效測試：頁面端函式庫（由 test/cine/ocean.js 注入；需先注入 cinelib.js）
// 不依賴 R1：用腳本造「假剛體軌跡」與「假事件」，組成 R1 rec v1 格式（docs/sink_interface.md），交給 OCEAN.drive 播放；畫面上用殘骸模型 yamato_wreck 各段套同一份矩陣。
(function(){
const G=window.__G,T=G.THREE,C=window.__CINE,OC=window.__OCEAN,scene=G.scene;
const L=window.__OCT={rec:null,nodes:{},ready:false};
const D2R=Math.PI/180,ss=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)},lerp=(a,b,t)=>a+(b-a)*t;
const NS=60,stZ=new Float32Array(NS),stDz=new Float32Array(NS).fill(263/NS);for(let i=0;i<NS;i++)stZ[i]=-131.5+(i+.5)*263/NS;
// 開場：隱藏艦隊、載入殘骸、建立船座標系
L.init=async function(q){G.setLook(q);G.start('yamato');G.M.paused=true;const S=G.YM.bb;L.S=S;C.setFrame(S);C.freeze({playerAt:C.toW([0,3000,0])});
  for(const s of G.YM.ships){s.root.visible=false;if(s.wake)s.wake.visible=false}
  const root=await new Promise(r=>window.__YWK.load(r));L.root=root;scene.add(root);root.matrixAutoUpdate=false;root.matrix.identity();root.updateMatrixWorld(true);
  // 各段原點都在船座標原點；D 掛在 C 的鉸鏈下、砲塔掛在段下 → 記下它們在船座標的原始矩陣 L0，之後 世界＝M（剛體）×L0
  const reg=(name)=>{const o=root.getObjectByName(name);if(!o)return;o.updateWorldMatrix(true,false);const L0=o.matrixWorld.clone();root.add(o);o.matrixAutoUpdate=false;o.matrix.copy(L0);o.updateMatrixWorld(true);L.nodes[name]={o,L0}};
  for(const n of ['wreck_D','T1','T2','T3','S1','S2','wreck_A','wreck_B1','wreck_B2','wreck_B3','wreck_C'])reg(n);
  // 站位剖面多邊形（同 OCEAN.addBody）
  const dkS={dk:S.dk},Tt=S.T||10.4;L.poly=[];for(let i=0;i<NS;i++){const z=stZ[i],j=Math.min(S.dk.length-2,Math.max(0,Math.floor((z-S.dk[0][0])/4))),f=Math.min(1,Math.max(0,(z-S.dk[j][0])/4)),a=S.dk[j],b=S.dk[j+1],dh=lerp(a[1],b[1],f),bd=Math.max(.4,lerp(a[2],b[2],f)),bw=Math.max(.4,lerp(a[3],b[3],f));
    L.poly.push([-bd,dh,-bw,0,-bw*.93,-Tt*.72,-bw*.5,-Tt,bw*.5,-Tt,bw*.93,-Tt*.72,bw,0,bd,dh])}
  L.ready=true;return {frame:C.frame.elements.slice(12,15),dk:S.dk.length,T:Tt,nodes:Object.keys(L.nodes)}};
// 姿態：以船座標 (0,0,zp) 為支點，橫傾 roll（右舷向下為正）、縱傾 bow（艦艏向下為正）、偏航 yaw、支點位移 (dx,dy,dz)
const _m=new T.Matrix4(),_r=new T.Matrix4(),_e=new T.Euler();
function pose(o,out){out.copy(C.frame);_m.makeTranslation(o.dx||0,o.dy||0,(o.dz||0)+(o.zp||0));out.multiply(_m);_e.set(-(o.bow||0)*D2R,(o.yaw||0)*D2R,-(o.roll||0)*D2R,'YXZ');_r.makeRotationFromEuler(_e);out.multiply(_r);_m.makeTranslation(0,0,-(o.zp||0));out.multiply(_m);return out}
// 腳本 → rec v1。sc＝{dur, bodies:[{id,name,kind,segs,z0,z1,t0,t1,nodes:[節點名], pose:t=>({roll,bow,yaw,zp,dx,dy,dz})}], ev:[…]}
L.mkRec=function(sc){const dt=.1,n=Math.ceil(sc.dur/dt)+2,nb=sc.bodies.length,M=new Float32Array(n*nb*16),W=new Float32Array(n*NS*8).fill(NaN),K=new Float32Array(n*nb*8),Gs=new Float32Array(n*6),m=new T.Matrix4();
  const Ap=new Float32Array(NS).fill(-1);
  for(let i=0;i<n;i++){const t=i*dt;for(let j=0;j<nb;j++){const B=sc.bodies[j];pose(B.pose(Math.min(t,sc.dur)),m);M.set(m.elements,(i*nb+j)*16)}
    for(let s=0;s<NS;s++){let bj=-1,bw=1e9;for(let j=0;j<nb;j++){const B=sc.bodies[j];if(B.kind==='turret'||t<(B.t0||0)||(B.t1!=null&&t>=B.t1)||stZ[s]<B.z0||stZ[s]>B.z1)continue;if(B.z1-B.z0<bw){bw=B.z1-B.z0;bj=j}}
      const o=(i*NS+s)*8;if(bj<0){W[o+6]=0;W[o+7]=0;continue}const e=M.subarray((i*nb+bj)*16,(i*nb+bj)*16+16),A=OC._.sectClip(L.poly[s],stZ[s],e,W,o);W[o+6]=A;W[o+7]=Ap[s]<0?0:(A-Ap[s])/dt;Ap[s]=A}}
  const rec={ver:1,seed:sc.seed||11,case:sc.name,dt,n,dur:sc.dur,NS,nb,bodies:sc.bodies.map(B=>({id:B.id,name:B.name,kind:B.kind,segs:B.segs,z0:B.z0,z1:B.z1,t0:B.t0||0,t1:B.t1})),M,K,W,G:Gs,ev:sc.ev.slice().sort((a,b)=>a.t-b.t),stZ,stDz,_sc:sc};
  // 事件的世界座標：有 lp 與 b 的由該剛體當下的矩陣換算
  for(const e of rec.ev){if(e.lp&&!e.p){const j=sc.bodies.findIndex(B=>B.id===e.b),B=sc.bodies[j<0?0:j];pose(B.pose(e.t),m);const v=new T.Vector3(e.lp[0],e.lp[1],e.lp[2]).applyMatrix4(m);e.p=[v.x,v.y,v.z]}}
  L.rec=rec;return {n,nb,ev:rec.ev.length}};
// 把時刻 t 的剛體矩陣套到殘骸節點
L.place=function(t){const rec=L.rec,sc=rec._sc,m=new T.Matrix4();for(const B of sc.bodies){const on=t>=(B.t0||0)&&(B.t1==null||t<B.t1);if(!on)continue;pose(B.pose(t),m);for(const nm of B.nodes||[]){const N=L.nodes[nm];if(!N)continue;N.o.matrix.multiplyMatrices(m,N.L0);N.o.matrixWorldNeedsUpdate=true;N.o.visible=!(B.hideAfter!=null&&t>B.hideAfter)}}L.root.updateMatrixWorld(true)};
// 推進到 t（固定步長、不繪製），回傳統計
L.runTo=function(t,h){h=h||1/30;const t0=performance.now();let k=0;while(OC.T<t-1e-6){const tn=Math.min(t,OC.T+h);OC.drive(L.rec,tn,tn-OC.T,{S:L.S});k++}return {T:OC.T,steps:k,ms:performance.now()-t0}};
L.seek=function(t){const t0=performance.now();OC.drive(L.rec,t,0,{S:L.S});return {T:OC.T,ms:performance.now()-t0}};
// 拍一張：cam＝{p,l,fov,up}（船座標）
L.shot=function(t,cam,w,h){L.place(t);C.seaT=100+t;C.setCam(cam);OC.frame(0);const u=C.beauty(w,h);C.restore();return u};
L.stat=function(){const R=OC._.R,s=OC.stat;return {tier:OC.tier,T:+OC.T.toFixed(2),on:OC.on,spr:R.spr.hi,fxp:R.fxp.hi,dec:R.dec.hi,sprN:R.spr.n,fxpN:R.fxp.n,steps:s.steps,simMs:+s.ms.toFixed(1)}};
// 讀回模擬貼圖（測試量測用）：回傳高度的最大值、泡沫總量、油總量、中心外 300–450 m 環帶的高度均方根
L.probe=function(){const R=OC._.R;if(!R.s)return null;const n=R.C.n,buf=new Float32Array(n*n*4),rd=G.renderer;
  const rt=new T.WebGLRenderTarget(n,n,{type:T.FloatType,format:T.RGBAFormat,depthBuffer:false}),sc=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,0,1);
  sc.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:{t:{value:R.s[1].texture}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D t;varying vec2 v;void main(){gl_FragColor=texture2D(t,v);}',depthTest:false,toneMapped:false})));
  const prev=rd.getRenderTarget();rd.setRenderTarget(rt);rd.render(sc,cam);rd.readRenderTargetPixels(rt,0,0,n,n,buf);rd.setRenderTarget(prev);rt.dispose();
  let hmax=0,foam=0,oil=0,aer=0,ring=0,rn=0,nan=0;const dx=R.C.dx;for(let j=0;j<n;j++)for(let i=0;i<n;i++){const o=(j*n+i)*4,h=buf[o]+buf[o+1],f=buf[o+3];if(h!==h){nan++;continue}if(Math.abs(h)>hmax)hmax=Math.abs(h);if(f>0)foam+=f;else oil-=f;aer+=buf[o+2];
    const r=Math.hypot(i-n/2,j-n/2)*dx;if(r>300&&r<450){ring+=h*h;rn++}}
  return {hmax:+hmax.toFixed(3),foam:+foam.toFixed(1),oil:+oil.toFixed(1),aer:+aer.toFixed(1),ring:+Math.sqrt(ring/Math.max(1,rn)).toFixed(4),nan}};

// ---------- 腳本（假軌跡＋假事件）----------
const FORE=['wreck_A','wreck_B1','wreck_B2','wreck_B3','wreck_C','T1','T2','S1'],AFT=['wreck_D','T3','S2'],ALL=FORE.concat(AFT);
const ei=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t};
L.SC={
 // 鐵達尼式：艏沉 → 縱傾約 28° 在 z=46 斷裂 → 艉段落回拍水 → 艉段翹到近垂直 → 垂直沉沒
 titanic(){const fore=t=>({zp:20,bow:12*ss(0,22,t)+16.5*ss(20,35,t)+24*ss(36,54,t),dy:-3*ss(0,22,t)-6*ss(20,35,t)-175*Math.pow(ss(37,66,t),1.4),dz:-45*ss(40,66,t),roll:-4*ss(0,20,t)-5*ss(36,50,t)});
   const f36=fore(36),th=f36.bow*D2R,dy0=f36.dy+30*Math.sin(th),dz0=20+30*Math.cos(th)+f36.dz-50;
   const aft=t=>t<36?fore(t):{zp:50,bow:f36.bow*(1-ei(36,39.5,t))+2.5*ss(36,39.5,t)+79*ss(41.5,59,t),dy:dy0-(dy0+4)*ei(36,39.5,t)+1.5*Math.sin(Math.min(1,Math.max(0,(t-39.5)/5))*6.28)*Math.exp(-(t-39.5)*.5)*(t>39.5?1:0)-14*ss(42,59,t)-175*Math.pow(ss(58,82,t),1.3),dz:dz0,roll:f36.roll*(1-ss(36,44,t))+8*ss(44,60,t),yaw:14*ss(46,70,t)};
   return {name:'titanic',dur:84,seed:21,bodies:[{id:0,name:'ABC',kind:'seg',segs:['A','B1','B2','B3','C'],z0:-131.5,z1:46,nodes:FORE,pose:fore},{id:1,name:'D',kind:'seg',segs:['D'],z0:46,z1:131.5,nodes:AFT,pose:aft}],
    ev:[{t:1,type:'hit',w:'torp',b:0,lp:[-17,-4,-100],side:-1,below:1,r:6,E:1},{t:3.2,type:'hit',w:'torp',b:0,lp:[-16,-4,-78],side:-1,below:1,r:6,E:1},{t:5,type:'hit',w:'bomb',b:0,lp:[3,9,-60],side:0,below:0,r:3,E:.8},
     {t:9,type:'deckEdge',b:0,side:-1,z:-120},{t:10,type:'deckEdge',b:0,side:1,z:-120},{t:16,type:'deckEdge',b:0,side:-1,z:-95},{t:17,type:'deckEdge',b:0,side:1,z:-95},{t:24,type:'deckEdge',b:0,side:-1,z:-70},{t:25,type:'deckEdge',b:0,side:1,z:-70},
     {t:20,type:'airJet',b:0,lp:[14,9,-70],rate:300,comp:'B3S',dur:3},{t:27,type:'airJet',b:0,lp:[-15,9,-40],rate:400,comp:'VFP',dur:3.5},{t:30,type:'lightsOut',cause:'flood'},{t:26,type:'steam',b:0,lp:[0,33,27],pw:1.2,dur:9},
     {t:33.5,type:'crackStart',z:46,ratio:1.02},{t:36,type:'split',z:46,cut:'C|D',a:0,b:1},{t:37.4,type:'breakDone',z:46,a:0,b:1},
     {t:39.45,type:'impact',b:1,lp:[0,0,90],r:30,v:15,m:9000,big:1},{t:44,type:'drain',b:1,lp:[17,2,100],rate:200,comp:'A1S'},
     {t:60,type:'submerged',b:0,lp:[0,10,30],r:32},{t:60.5,type:'vertical',b:1,pitch:78},{t:74,type:'submerged',b:1,lp:[0,8,125],r:24}]}},
 // 側傾翻覆：左舷連中魚雷 → 傾斜加速 → 翻過 90° → 約 120° 前部彈藥庫殉爆、二番砲塔拋飛落海 → 倒扣下沉
 capsize(){const roll=t=>-(6*ss(0,10,t)+17*ss(10,28,t)+70*ss(28,43,t)+50*ss(43,56,t));
   const hull=t=>({zp:0,roll:roll(t),bow:1.5*ss(0,30,t)+7*ss(48,66,t),dy:-2.5*ss(0,28,t)-3.5*ss(28,46,t)-60*Math.pow(ss(50,72,t),1.5),dx:-6*ss(28,46,t)});
   const h46=hull(46.2),tur=t=>{const u=Math.max(0,t-46.2);return {zp:-33,roll:h46.roll+u*95,bow:h46.bow+u*60,dy:h46.dy+34*u-4.905*u*u,dx:h46.dx-26*u,dz:-9*u,yaw:u*40}};
   const tl=46.2+(34+Math.sqrt(34*34+4*4.905*(h46.dy+6)))/9.81;
   return {name:'capsize',dur:74,seed:33,bodies:[{id:0,name:'hull',kind:'hull',segs:['A','B1','B2','B3','C','D'],z0:-131.5,z1:131.5,nodes:ALL.filter(n=>n!=='T2'),pose:hull},{id:1,name:'T2',kind:'turret',segs:[],z0:-40,z1:-26,t0:0,nodes:['T2'],pose:t=>t<46.2?hull(t):tur(t),hideAfter:tl+.3}],
    ev:[{t:1,type:'hit',w:'torp',b:0,lp:[-19,-4,-40],side:-1,below:1,r:6,E:1},{t:3,type:'hit',w:'torp',b:0,lp:[-19,-4,10],side:-1,below:1,r:6,E:1},{t:5,type:'hit',w:'torp',b:0,lp:[-19,-4,55],side:-1,below:1,r:6,E:1.2},{t:7,type:'hit',w:'near',b:0,lp:[-34,0,-10],side:-1,below:1,r:2,E:.8},{t:8.5,type:'hit',w:'hpn',b:0,lp:[19,3,30],side:1,below:0,r:3,E:1},
     {t:21,type:'deckEdge',b:0,side:-1,z:0},{t:21,type:'deckEdge',b:0,side:-1,z:40},{t:21,type:'deckEdge',b:0,side:-1,z:-40},{t:21.5,type:'deckEdge',b:0,side:-1,z:80},{t:21.5,type:'deckEdge',b:0,side:-1,z:-80},
     {t:30,type:'airJet',b:0,lp:[-16,9,20],rate:500,comp:'UP',dur:4},{t:33,type:'lightsOut',cause:'tilt'},{t:24,type:'steam',b:0,lp:[0,33,27],pw:1.3,dur:10},{t:34,type:'funnelOff',b:0,lp:[-8,30,27],v:[-6,0,0]},{t:36.5,type:'bridgeOff',b:0,lp:[-10,36,-12],v:[-6,0,0]},
     {t:38.3,type:'capsize',b:0,roll:-90},{t:40,type:'drain',b:0,lp:[19,-6,10],rate:300,comp:'VAS',dur:6},{t:42,type:'drain',b:0,lp:[19,-6,-40],rate:300,comp:'VFS',dur:6},
     {t:46,type:'mag',b:0,lp:[0,2,-33],id:'M2',yield:900,cause:'tilt'},{t:46.2,type:'turretOff',b:1,id:'T2',lp:[0,8,-33],v:[-26,34,-9]},{t:tl,type:'splash',b:1,lp:[0,0,-33],r:8,v:32,m:2500},
     {t:47.5,type:'mag',b:0,lp:[0,2,-52],id:'M1',yield:500,cause:'tilt'},{t:66,type:'submerged',b:0,lp:[0,-8,0],r:40}]}}};
})();
