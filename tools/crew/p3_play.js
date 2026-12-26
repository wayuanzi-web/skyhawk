// ---------- 船員播放：讀 rec.crew（tools/crew/crewsim.js 烘好的軌跡）逐幀擺放；同一時刻必定同一畫面（可拖時間軸）----------
let CREWS=CREWSIM_INIT(YPH,CREWH);const CREWSX={bb:CREWS,cv:CREWSIM_INIT(YPC,CREWHC),dd:CREWSIM_INIT(YPD,CREWHD),cvn:CREWSIM_INIT(YPN,CREWHS.cvn),ddg:CREWSIM_INIT(YPG,CREWHS.ddg),cg:CREWSIM_INIT(YPF,CREWHS.cg),pb:CREWSIM_INIT(YPB,CREWHS.pb)};   // sphUse(S) 切換
const CRN=['甲板集合','甲板滑落','攀上艦底','海面求生','生還者','主砲甩動'];
const CREW=(()=>{const cA=CREWS.A,O={on:true,ok:false,g:null,n:[0,0,0,0],ms:0,spl:0,rate:[.45,.8,1]},cv1=V3(),cv2=V3(),cv3=V3(),cq=new THREE.Quaternion(),cq2=new THREE.Quaternion(),cm=new THREE.Matrix4(),MF=new Float32Array(16),YP=V3(0,1,0);
  const CAP=[26,80,240,460];let L=[],FL=null,DS=null;
  const inst=(g,n,names)=>{const o={g,cap:n,n:0};for(const k of names){const a=new THREE.InstancedBufferAttribute(new Float32Array(n*4),4);a.setUsage(THREE.DynamicDrawUsage);g.setAttribute(k,a);o[k]=a.array;o['_'+k]=a}return o};
  const put=(o,m)=>{o.g.instanceCount=o.n;m.visible=o.n>0;if(!o.n)return;for(const k of ['iP','iQ','iA','iL']){const a=o['_'+k];if(a){a.clearUpdateRanges();a.addUpdateRange(0,o.n*4);a.needsUpdate=true}}};
  function build(){if(O.ok)return;O.ok=true;O.g=new THREE.Group();O.g.name='crew';scene.add(O.g);
    const mt=[0,1,2].map(l=>CRB.mat(l));for(let l=0;l<4;l++){const g=CRB.geo(l),o=inst(g,CAP[l],['iP','iQ','iA','iL']);o.m=new THREE.Mesh(g,mt[Math.min(l,2)]);o.m.frustumCulled=false;o.tri=g.index.count/3;O.g.add(o.m);L.push(o)}
    FL=inst(crFloatGeo(),160,['iP','iQ','iL']);FL.m=new THREE.Mesh(FL.g,crFloatMat());FL.m.frustumCulled=false;O.g.add(FL.m);
    const q=new THREE.InstancedBufferGeometry(),pg=new THREE.PlaneGeometry(2,2);pg.rotateX(-Math.PI/2);q.setAttribute('position',pg.attributes.position);q.setIndex(pg.index);DS=inst(q,420,['iP','iQ','iL']);DS.m=new THREE.Mesh(q,crDiscMat());DS.m.frustumCulled=false;DS.m.renderOrder=3;O.g.add(DS.m);O.L=L;O.FL=FL;O.DS=DS}
  // 某人在錄製時間 r 的世界位置與朝向；回傳旗標（0＝看不到）
  const BM=[];let bmR=-1,bmP=null;
  function bodies(P,r){if(bmR===r&&bmP===P)return;bmR=r;bmP=P;for(const b of BM)if(b)b.ok=0}
  function bodyM(P,id){let b=BM[id];if(!b)b=BM[id]={m:new THREE.Matrix4(),ok:0};if(!b.ok){YPH.sample(P.rec,id,bmR,MF);b.m.fromArray(MF).premultiply(P.base);b.ok=1}return b.m}
  // 段切換（斷裂）時以 z 找目前的剛體
  function bodyZ(rec,id,r,z){const B=rec.bodies[id];if(B&&YPH.alive(rec,id,r)&&z>=B.z0-.01&&z<=B.z1+.01)return id;for(let k=0;k<rec.nb;k++){const q=rec.bodies[k];if(q&&q.kind!=='turret'&&YPH.alive(rec,k,r)&&z>=q.z0-.01&&z<=q.z1+.01)return k}return -1}
  const S={p:V3(),q:new THREE.Quaternion(),a:0,b:0,k:0,ph:0,fl:0,body:-1,lx:0,ly:0,lz:0};
  function sample(P,i,r){const rec=P.rec,c=rec.crew,f=clamp(r/c.dt,0,c.nT-1.001),j=f|0,u=f-j,o1=j*c.n+i,o2=o1+c.n,f1=c.C[o1*4+2],f2=c.C[o2*4+2];S.fl=f1;if(!(f1&2))return 0;bodies(P,r);
    const get=(o,fl,out)=>{out.set(c.P[o*3],c.P[o*3+1],c.P[o*3+2]);if(fl&1){const id=bodyZ(rec,c.C[o*4+3],r,out.z);S.body=id;if(id<0)return false;S.lx=out.x;S.ly=out.y;S.lz=out.z;out.applyMatrix4(bodyM(P,id))}else out.applyMatrix4(P.base);return true};
    if(!(f2&2)){if(!get(o1,f1,S.p))return 0}
    else if((f1&1)&&(f2&1)){const id=bodyZ(rec,c.C[o1*4+3],r,c.P[o1*3+2]);if(id<0)return 0;S.body=id;S.lx=lerp(c.P[o1*3],c.P[o2*3],u);S.ly=lerp(c.P[o1*3+1],c.P[o2*3+1],u);S.lz=lerp(c.P[o1*3+2],c.P[o2*3+2],u);S.p.set(S.lx,S.ly,S.lz).applyMatrix4(bodyM(P,id))}
    else{if(!get(o1,f1,S.p)||!get(o2,f2,cv1))return 0;S.p.lerp(cv1,u)}
    const Q=c.Q;S.q.set(Q[o1*4]/32767,Q[o1*4+1]/32767,Q[o1*4+2]/32767,Q[o1*4+3]/32767);if(f2&2){cq.set(Q[o2*4]/32767,Q[o2*4+1]/32767,Q[o2*4+2]/32767,Q[o2*4+3]/32767);if(S.q.dot(cq)<0)cq.set(-cq.x,-cq.y,-cq.z,-cq.w);S.q.set(lerp(S.q.x,cq.x,u),lerp(S.q.y,cq.y,u),lerp(S.q.z,cq.z,u),lerp(S.q.w,cq.w,u)).normalize()}S.q.premultiply(P.crQ);
    S.a=c.C[o1*4];S.b=f2&2?c.C[o2*4]:S.a;S.k=S.a===S.b?0:u;const p1=c.C[o1*4+1],p2=f2&2?c.C[o2*4+1]:p1,d=(p2-p1+256)%256;S.ph=((p1+(d<140?d:0)*u)/255.9)%1;return f1}
  const frus=new THREE.Frustum(),fm=new THREE.Matrix4(),sph=new THREE.Sphere(V3(),1.6);
  function add(l,p,q,a,b,k,ph,fl,sd,wet,oil,sc=1){let o=L[l];while(o.n>=o.cap&&l<3)o=L[++l];if(o.n>=o.cap)return;const i=o.n++*4;o.iP[i]=p.x;o.iP[i+1]=p.y;o.iP[i+2]=p.z;o.iP[i+3]=sc;o.iQ[i]=q.x;o.iQ[i+1]=q.y;o.iQ[i+2]=q.z;o.iQ[i+3]=q.w;o.iA[i]=a;o.iA[i+1]=b;o.iA[i+2]=k;o.iA[i+3]=ph;o.iL[i]=fl;o.iL[i+1]=sd;o.iL[i+2]=wet;o.iL[i+3]=oil}
  function disc(x,y,z,q,r,kind,al,t,sd){if(DS.n>=DS.cap)return;const i=DS.n++*4;DS.iP[i]=x;DS.iP[i+1]=y;DS.iP[i+2]=z;DS.iP[i+3]=r;DS.iQ[i]=q.x;DS.iQ[i+1]=q.y;DS.iQ[i+2]=q.z;DS.iQ[i+3]=q.w;DS.iL[i]=kind;DS.iL[i+1]=al;DS.iL[i+2]=t;DS.iL[i+3]=sd}
  const _id=new THREE.Quaternion(),wh=(x,z)=>OCEAN.waterHeight(x,z);
  function draw(){const C=SINKCIN,P=C.P;if(!O.on||!C.active||!P||!P.rec||!P.rec.crew){if(O.g&&O.g.visible)O.g.visible=false;return}build();O.g.visible=true;CRB.us.value=SINKCIN.S.us?(SINKCIN.S.kind==='cvn'?2:1):0;const T0=performance.now(),rec=P.rec,c=rec.crew,r=SPH.t,tail=Math.max(0,C.t-(P.edit.d0??1e9));
    if(!P.crQ)P.crQ=new THREE.Quaternion().setFromRotationMatrix(P.base);for(const o of L)o.n=0;FL.n=DS.n=0;if(tail>0){if(P.epi)epilogue(P,tail);fin();return}if(EP.g)EP.g.visible=false;
    cam.updateMatrixWorld();fm.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);frus.setFromProjectionMatrix(fm);const kpx=renderer.domElement.clientHeight/(2*Math.tan(cam.fov*Math.PI/360))*1.7,n=Math.round(c.n*O.rate[LOOK.q]),q0=LOOK.q;
    for(let i=0;i<n;i++){const fl=sample(P,i,r);if(!fl)continue;const p=S.p;const sea=fl&4;
      if(p.y<-9)continue;sph.center.copy(p);sph.center.y+=.6;if(!frus.intersectsSphere(sph))continue;const d=p.distanceTo(cam.position),px=kpx/d;if(px<.9)continue;
      const lod=px>[1e9,130,95][q0]?0:px>(q0>1?52:80)?1:px>15?2:3,k4=i*4,lk=c.look,wet=fl&16?1:0;let oil=0;if(fl&8)oil=.25+.75*(lk[k4+3]/255);
      let sf=lk[k4+2]|(sea||S.a===10?8:0);if(wet&&lk[k4+3]<150)sf&=~1;   // 落水後多半丟掉鐵帽
      if(S.a===cA.tumble||S.b===cA.tumble){cv2.set(0,.95,0).applyQuaternion(S.q);p.sub(cv2);p.y+=.95}
      add(lod,p,S.q,S.a,S.b,S.k,S.ph,sf,lk[k4]+lk[k4+1]*.37,wet,oil);
      if(d<170&&q0>0){if(sea)disc(p.x,.05,p.z,_id,.85+.35*(lk[k4]/255),1,.62*clamp(2-d/90,0,1)*(1-.6*oil),r+lk[k4]*.1,lk[k4+1]/255);
        else if((fl&1)&&S.body>=0&&S.a!==cA.cling){cq2.setFromRotationMatrix(bodyM(P,S.body));cv3.set(0,.04,0).applyQuaternion(cq2);const ay=S.ly;if(ay>YPHD(S.lz)-1.2)disc(p.x+cv3.x,p.y+cv3.y,p.z+cv3.z,cq2,.52,0,.62*clamp(2-d/90,0,1),0,0)}}}
    flot(P,c,r,kpx);fin();function fin(){for(const o of L)put(o,o.m);put(FL,FL.m);put(DS,DS.m);O.n=L.map(o=>o.n);O.ms=O.ms*.9+(performance.now()-T0)*.1}}
  const YPHD=z=>SPY.stp(z,o7)[3],o7=[0,0,0,0,0,0,0];
  function putF(x,y,z,q,s,ty,sd,oil,sea=1){if(FL.n>=FL.cap)return;const i=FL.n++*4;FL.iP[i]=x;FL.iP[i+1]=y;FL.iP[i+2]=z;FL.iP[i+3]=s;FL.iQ[i]=q.x;FL.iQ[i+1]=q.y;FL.iQ[i+2]=q.z;FL.iQ[i+3]=q.w;FL.iL[i]=ty;FL.iL[i+1]=sd;FL.iL[i+2]=oil;FL.iL[i+3]=sea}
  const fe=new THREE.Euler();
  function flot(P,c,r,kpx,xt=0){const f=clamp(r/c.dt,0,c.nT-1.001),j=f|0,u=f-j;for(let k=0;k<c.nf;k++){const a=(j*c.nf+k)*3,b=a+c.nf*3;if(c.FP[a+1]<-50)continue;cv1.set(lerp(c.FP[a],c.FP[b],u),lerp(c.FP[a+1],c.FP[b+1],u),lerp(c.FP[a+2],c.FP[b+2],u)).applyMatrix4(P.base);const F=c.fl[k],air=cv1.y>.05,w=0,tt=r+xt;
      if(cv1.distanceToSquared(cam.position)>2.2e6)continue;cq.setFromEuler(fe.set((air?r*3:Math.sin(tt*1.1+k)*.07),F.ry+(air?r*1.5:Math.sin(tt*.13+k)*.12),Math.cos(tt*.9+k*2)*.06,'YXZ')).premultiply(P.crQ);
      putF(cv1.x,cv1.y+w+[-.02,.02,.03,.06,.03,.02,.02][F.ty],cv1.z,cq,F.s,F.ty,(k*.37)%1,r>c.tAb+60?.4:0,air?0:1);if(!air&&cv1.distanceTo(cam.position)<150)disc(cv1.x,.05,cv1.z,_id,F.ty===0||F.ty===6?1.7:1,1,.35,tt+k,.3)}}
  // 落水水花（事件：播放經過才觸發；太遠或重放時略過）
  function splash1(P,q){if(SINKCIN.rep||!O.on)return;cv1.set(q[1],0,q[2]).applyMatrix4(P.base);const d=cv1.distanceTo(cam.position);if(d>520)return;const v=q[3];O.spl++;
    try{const y=wh(cv1.x,cv1.z),n=Math.round((d<120?16:7)*[.5,.8,1][LOOK.q]);for(let k=0;k<n;k++){const a=Math.random()*6.283,s=.5+Math.random()*(.8+v*.09),up=1.4+Math.random()*(1+v*.36);OCEAN.fx.spray(cv1.x+Math.cos(a)*.3,y+.1,cv1.z+Math.sin(a)*.3,Math.cos(a)*s,up,Math.sin(a)*s,.7+Math.random()*.7,.1,.5+v*.035,0,0,.75)}OCEAN.fx.foamAdd(cv1.x,cv1.z,2.2,.12,0)}catch(e){O.err=e.message}
    if(typeof AX!=='undefined'&&AX&&d<260&&vOK('crs',5,AX.currentTime,.5)){const t=AX.currentTime+d/340,s=AX.createBufferSource(),f=AX.createBiquadFilter(),g=AX.createGain(),vv=.16*clamp(1-d/260,0,1)*Math.min(1,.4+v*.05);s.buffer=AX._buf;f.type='bandpass';f.frequency.setValueAtTime(1500,t);f.frequency.exponentialRampToValueAtTime(420,t+.4);f.Q.value=.6;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vv,t+.02);g.gain.exponentialRampToValueAtTime(.0008,t+.45);s.connect(f).connect(g).connect(AX.destination);s.start(t,Math.random());s.stop(t+.5)}}
  // ---- 挑鏡頭：每種情節找人最密的時刻與主角（錄製時間）----
  function windows(rec){const c=rec.crew;if(!c)return [];if(c.win)return c.win;const W=c.win=[],N=c.n,key=rec.ev.filter(e=>/^(crackStart|split|breakDone|mag)$/.test(e.type)).map(e=>e.t),mg=rec.ev.filter(e=>e.type==='mag').map(e=>e.t),bad=(a,b)=>key.some(t=>t>a-1.2&&t<b+.6)||mg.some(t=>t>a-5&&t<a);
    const cat=(f,i)=>{const o=(f*N+i)*4,fl=c.C[o+2],k=c.C[o];if(!(fl&2))return -1;if(fl&1){const y=c.P[(f*N+i)*3+1],z=c.P[(f*N+i)*3+2],hh=CREWS.hAt(c.P[(f*N+i)*3],z);if(y<(hh>-50?hh-1:YPHD(z)-.5))return 2;if(k===cA.slide||k===cA.cling)return 1;return 0}if(fl&4)return 3;return -1};
    const M=new Float32Array(16),big=rec.bodies.map((b,i)=>[b,i]).filter(q=>q[0]&&q[0].kind!=='turret'&&q[0].z1-q[0].z0>60*(SPH.sm||1)),shipP=t=>{let best=null;for(const [b,i] of big){if(!YPH.alive(rec,i,t))continue;YPH.sample(rec,i,t,M);const z=(b.z0+b.z1)/2;let top=-99;for(const [x,y,zz] of [[0,14,z],[SPH.hull.B/2,0,z],[-SPH.hull.B/2,0,z],[0,-10,z],[0,8,b.z0],[0,8,b.z1]])top=Math.max(top,M[1]*x+M[5]*y+M[9]*zz+M[13]);if(!best||top>best[3])best=[M[8]*z+M[12],0,M[10]*z+M[14],top]}return best};
    const calm=(a,b)=>!mg.some(t=>b>t-2&&a<t+(t<rec.dur-60?34:24))&&!rec.ev.some(e=>e.type==='impact'&&b>e.t-.5&&a<e.t+9);const shipLX=(t,X,Z)=>{let m=1e9;for(const [b,i] of big){if(!YPH.alive(rec,i,t))continue;YPH.sample(rec,i,t,M);const ax=M[8],az=M[10],l=Math.hypot(ax,az);if(l<.2){m=Math.min(m,Math.hypot(X-M[12],Z-M[14]));continue}const u=clamp(((X-M[12])*ax+(Z-M[14])*az)/(l*l),b.z0,b.z1);m=Math.min(m,Math.hypot(X-M[12]-ax*u,Z-M[14]-az*u))}return m};const find=(k,len,lo,hi,score)=>{let B=null;for(let t=Math.max(.6,lo);t<=Math.min(rec.dur-len-.2,hi);t+=rec.dur>90?1.5:1){if(bad(t,t+len))continue;if(W.some(w=>t<w.t1+1&&t+len>w.t0-1))continue;const f=Math.round((t+len*.4)/c.dt),f1=Math.min(c.nT-1,Math.round((t+len*.95)/c.dt)),I=[];for(let i=0;i<N;i++)if(cat(f,i)===k)I.push(i);if(I.length<3)continue;
        let bi=-1,bs=0;for(const i of I){const kk=cat(f1,i);if(kk!==k)continue;const o=(f*N+i)*3;let s=0;for(const j of I){const q=(f*N+j)*3,d=Math.hypot(c.P[o]-c.P[q],c.P[o+2]-c.P[q+2]);if(d<12)s+=1-d/12}if(s>bs){bs=s;bi=i}}if(bi<0)continue;
        const sc=score?score(t,bi,bs,I.length,f):Math.min(bs,9)+I.length*.05;if(sc>0&&(!B||sc>B.sc))B={k,i:bi,t0:t,t1:t+len,sc,nm:CRN[k]}}if(B)W.push(B);return B};
    // 主砲甩動：主砲塔角速度的高峰（還沒脫落、砲塔在水面上）
    if(rec.gun&&rec.gun.n){const g=rec.gun,H=5;let bw=.055,bf=-1,bq=0;for(let f=0;f<g.nT;f+=5){const t=f*g.dt;for(let q=0;q<3;q++){const w=Math.abs(g.W[f*H+q]);const wq=w+.04*Math.min(6,(rec.crew.swp||[]).filter(e=>e[1]===q&&Math.abs(e[0]-t)<3).length);if(w<.05||wq<=bw)continue;const z=[-49.8,-27.2,63][q],id=bodyZ(rec,0,t,z);if(id<0||rec.bodies.some(b=>b&&b.name===['T1','T2','T3'][q]&&t>b.t0-4))continue;YPH.sample(rec,id,t,M);if(Math.abs(M[1])*11+M[5]*8+M[9]*z+M[13]<8)continue;const a=Math.max(.3,t-3.2);if(bad(a,a+7))continue;bw=wq;bf=f;bq=q}}
      if(bf>=0){const a=Math.max(.3,bf*g.dt-3.2);W.push({k:5,i:bq,t0:a,t1:Math.min(rec.dur-.2,a+7),sc:bw*10,nm:CRN[5]})}}
    if(c.tAb<1e8){const a=c.tAb;find(1,5,a,rec.dur);find(2,5,a,rec.dur);find(0,4.5,a+4,Math.min(rec.dur,a+36));
      find(3,6,a+8,rec.dur-10,(t,i,bs,n,f)=>{if(!calm(t,t+6))return 0;const s=shipP(t+3);if(!s||s[3]<14)return 0;const o=(f*N+i)*3,d=Math.hypot(c.P[o]-s[0],c.P[o+2]-s[2]);const lx=shipLX(t+3,c.P[o],c.P[o+2]);return d>170||lx<38?0:Math.min(bs,6)+Math.min(s[3],70)*.08+(1-d/170)*2});
      const e=find(3,6,rec.dur-9,rec.dur);if(e){e.k=4;e.nm=CRN[4]}}
    else find(0,5,6,rec.dur);
    W.sort((a,b)=>a.t0-b.t0);return W}
  function shots(sh,rec,E,D){const W=windows(rec);if(!W.length||E.short)return sh;for(const w of W){const a=E.inv(w.t0),b=E.inv(w.t1);if(b-a<2||a>=D)continue;const prev=sh.filter(s=>s[0]<=b).pop();for(let i=sh.length-1;i>=0;i--)if(sh[i][0]>a-1.2&&sh[i][0]<b+.3)sh.splice(i,1);sh.push([a,w.nm]);if(b<D-1.5&&!sh.some(s=>s[0]>=b&&s[0]<b+1.6))sh.push([b,prev&&!CRN.includes(prev[1])?prev[1]:'低角海面長焦'])}
    if(E.d0<1e8){for(let i=sh.length-1;i>=0;i--)if(sh[i][0]>E.d0-1.5)sh.splice(i,1);sh.push([E.d0,'救援'])}sh.sort((x,y)=>x[0]-y[0]);if(sh[0][0]>0)sh.unshift([0,'遠景全景']);return sh}
  // 主角位置（前後平均，鏡頭才不抖）
  function aPos(P,i,r,out){out.set(0,0,0);let n=0;const c=P.rec.crew;for(let k=-3;k<=3;k++){const q=clamp(r+k*.25,0,P.rec.dur-.01);if(!sample(P,i,q))continue;out.add(S.p);n++}bmR=-1;return n?out.multiplyScalar(1/n):null}
  const iM=new THREE.Matrix4(),iv=V3();function inShip(P,r,X,Y,Z){const rec=P.rec;for(let j=0;j<rec.nb;j++){const B=rec.bodies[j];if(!B||B.kind==='turret'||!YPH.alive(rec,j,r))continue;iv.set(X,Y,Z).applyMatrix4(iM.copy(bodyM(P,j)).invert());if(iv.z<B.z0||iv.z>B.z1)continue;const d=SPY.stp(iv.z,o7);if(iv.y>d[4]-.3&&iv.y<=d[3]){if(Math.abs(iv.x)<SPY.hb(iv.z,iv.y)+.4)return true}else if(iv.y>d[3]&&CREWS.hAt(iv.x,iv.z)>iv.y-.2)return true}return false}
  const lC=V3(),lD=V3(),lU=V3(),aP=V3();
  function camFn(P,k){const o={p:V3(),l:V3(),fov:45};return t=>{const rec=P.rec,E=P.edit,W=windows(rec),r=E.map(t);let w=null,bd=1e9;for(const q of W)if(q.k===k){const d=r<q.t0?q.t0-r:r>q.t1?r-q.t1:0;if(d<bd){bd=d;w=q}}if(!P.crQ)P.crQ=new THREE.Quaternion().setFromRotationMatrix(P.base);if(!w)return null;
      const u=clamp((r-w.t0)/(w.t1-w.t0),0,1);if(!w.c)w.c={};
      if(k===5){// 鎖在前（後）甲板高舷側，低角度看整座砲塔往低舷轉
        bodies(P,r);const z=[-49.8,-27.2,63][w.i],id=bodyZ(rec,0,r,z);if(id<0)return null;let K=w.c.g;if(!K){YPH.sample(rec,bodyZ(rec,0,w.t0+3,z),w.t0+3,MF);const sd=MF[1]>=0?1:-1,fw=w.i<2;K=w.c.g=fw?[sd*11,YPHD(-86)+4.6,-88,-sd*3,9.6,-46]:[sd*11,YPHD(100)+4.6,101,-sd*3,10.5,62]}const m=bodyM(P,id);o.p.set(K[0],K[1],K[2]).applyMatrix4(m);o.l.set(K[3],K[4],K[5]).applyMatrix4(m);if(o.p.y<2.2)o.p.y=2.2;o.fov=46;return o}
      const a=aPos(P,w.i,r,aP);if(!a)return null;
      let K=w.c[P.edit.short?1:0];
      if(k===0||k===1){// 鏡頭鎖在艦上（跟著船傾斜），看著主角
        if(!K){if(!sample(P,w.i,w.t0+(w.t1-w.t0)*.4)||S.body<0)return null;const m=bodyM(P,S.body).elements,ux=m[1],uz=m[9],l=Math.hypot(ux,uz)||1,z=S.lz,x=S.lx,y0=S.ly;cv3.set(0,0,-1).applyQuaternion(S.q);const fL=[cv3.x*m[0]+cv3.y*m[1]+cv3.z*m[2],cv3.x*m[8]+cv3.y*m[9]+cv3.z*m[10]];let bs=-9,bp=null;   // 找看得到主角、不在建築裡的位置（上坡側）
            const A3=[.05,.35,.65,.98].map(q=>sample(P,w.i,w.t0+(w.t1-w.t0)*q)&&S.body>=0&&(S.fl&1)?[S.lx,S.ly,S.lz]:null).filter(Boolean);if(!A3.length)A3.push([x,y0,z]);
            for(let j=0;j<20;j++)for(const dist of k?[9,13]:[6,8.5,11]){const an=j/20*6.283,X=x+Math.cos(an)*dist,Z=z+Math.sin(an)*dist,h=CREWS.hAt(X,Z),yy=Math.max(h>-50?h:-99,y0-1)+(k?3.2:1.75);if(h>-50&&h>y0+3)continue;let ok=0;
              for(const [ax,ay,az] of A3){let cl=1;if(Math.hypot(X-ax,Z-az)<4)cl=0;for(let s=1;s<14&&cl;s++){const u=s/14,qx=lerp(X,ax,u),qz=lerp(Z,az,u),hh=CREWS.hAt(qx,qz);if(s<13&&hh>lerp(yy,ay+1.1,u)-.1||s<9&&(CREWS.ovAt(qx,qz)||CREWS.ovAt(qx+Math.sin(an)*u*1.5+.01,qz-Math.cos(an)*u*1.5)||CREWS.ovAt(qx-Math.sin(an)*u*1.5,qz+Math.cos(an)*u*1.5)))cl=0}ok+=cl}
              const upd=(Math.cos(an)*ux+Math.sin(an)*uz)/l,al=Math.abs(Math.sin(an)),sc=ok*3/A3.length+(k?upd*1.2+al*.5:al*.5+(h>-50?.3:-.6)+upd*.2+1.2*(Math.cos(an)*fL[0]+Math.sin(an)*fL[1])-dist*.04);if(sc>bs){bs=sc;bp=[X,yy,Z]}}
            K=w.c[P.edit.short?1:0]={p:bp||[x,y0+8,z+10]};bmR=-1}
        const q=sample(P,w.i,r)&&S.body>=0?S.body:-1;const id=q>=0?q:bodyZ(rec,0,r,K.p[2]);if(id<0)return null;bodies(P,r);o.p.set(K.p[0],K.p[1],K.p[2]).applyMatrix4(bodyM(P,id));if(o.p.y<2.2)o.p.y=2.2;o.l.copy(a);o.l.y+=.7;o.fov=k?52:42;o.l.y+=k?0:.35;return o}
      if(k===2){if(!K){let bs=-1,bp=[14,9,14];const A3=[.1,.5,.95].map(q=>{const rr=w.t0+(w.t1-w.t0)*q,v=aPos(P,w.i,rr,V3());return v&&[rr,v]}).filter(Boolean);
          for(let j=0;j<20;j++)for(const H of [2.5,5,9,15])for(const dist of [15,22]){const an=j/20*6.283,ox=Math.cos(an)*dist,oz=Math.sin(an)*dist;let ok=0;for(const [rr,v] of A3){bodies(P,rr);let cl=1;for(let s=0;s<9&&cl;s++){const q=1-s/9;if(inShip(P,rr,v.x+ox*q,v.y+.9+(H-.9)*q,v.z+oz*q))cl=0}if(v.y+H<2)cl=0;ok+=cl}const sc=ok*4+(H===5?.8:H===9?.6:H===2.5?.5:0)+Math.abs(Math.sin(an-P.hd0))*.4;if(sc>bs){bs=sc;bp=[ox,H,oz]}}
          bmR=-1;K=w.c[P.edit.short?1:0]=bp}
        o.p.set(a.x+K[0],Math.max(2.4,a.y+K[1]),a.z+K[2]);o.l.copy(a);o.l.y+=.6;o.fov=44;return o}
      // 海面：貼水面，主角在前、船在後
      if(!K){bodies(P,r);let bx=SINKCIN.ctr.x,bz=SINKCIN.ctr.z,bt=-99;for(let j=0;j<rec.nb;j++){const B=rec.bodies[j];if(!B||B.kind==='turret'||B.z1-B.z0<40||!YPH.alive(rec,j,w.t0+3))continue;YPH.sample(rec,j,w.t0+3,MF);cm.fromArray(MF).premultiply(P.base);lC.set(0,4,(B.z0+B.z1)/2).applyMatrix4(cm);if(lC.y>bt){bt=lC.y;bx=lC.x;bz=lC.z}}const dx=a.x-bx,dz=a.z-bz,l=Math.hypot(dx,dz)||1;K=w.c[P.edit.short?1:0]={dx:dx/l,dz:dz/l,bx,bz};if(k===4&&sample(P,w.i,w.t0+(w.t1-w.t0)*.6)){cv3.set(0,0,-1).applyQuaternion(S.q);const q=Math.hypot(cv3.x,cv3.z)||1;K.dx=cv3.x/q;K.dz=cv3.z/q;bmR=-1}}
      const e=u*u*(3-2*u),dd=k===4?lerp(7.5,5,e):6.2-.8*u,s=k===4?.42:.34;o.p.set(a.x+K.dx*dd-K.dz*dd*s,0,a.z+K.dz*dd+K.dx*dd*s);o.p.y=wh(o.p.x,o.p.z)+(k===4?lerp(2,1.55,e):1.05);
      if(k===4){o.l.copy(a);o.l.y=wh(a.x,a.z)+lerp(.1,.12,e);o.fov=lerp(44,17,e)}else{o.l.set(lerp(a.x,K.bx,.22),wh(a.x,a.z)+3.2,lerp(a.z,K.bz,.22));o.fov=50}return o}}
  // ---- 尾聲：驅逐艦救援 ----
  const EP={g:null,st:0,men:[],ddy:4.4};const usS=()=>SINKCIN.S&&SINKCIN.S.us||SPH.S&&SPH.S.us,dd=()=>usS()?USN.get('ddg'):YM.ships.find(s=>s.kind==='dd'&&!s.cargo&&s.lods&&s.lods[0]&&s!==SINKCIN.S&&!(SPH.pend&&SPH.pend.S===s))||YM.ships.find(s=>s.kind==='dd'&&!s.cargo&&s.lods&&s.lods[0]);
  function epiBuild(){const S0=dd();EP.g=new THREE.Group();scene.add(EP.g);const n=S0.lods[0].clone(true);n.visible=true;n.traverse(o=>{o.visible=true});EP.g.add(n);EP.ship=n;const bw=z=>{const D=S0.dk;for(let i=0;i<D.length-1;i++)if(z<=D[i+1][0]){const u=clamp((z-D[i][0])/(D[i+1][0]-D[i][0]),0,1);return [lerp(D[i][1],D[i+1][1],u),lerp(D[i][2],D[i+1][2],u),lerp(D[i][3],D[i+1][3],u)]}return D[D.length-1].slice(1)};EP.bw=bw;
    // 舷側攀爬網（繩格）與垂下的繩索
    const P=[];EP.nets=[-9,2.5,13];for(const z0 of EP.nets){const a=bw(z0),x0=a[1]+.12,x1=Math.max(a[2],a[1]-.4)+.2;for(let i=0;i<=8;i++){const z=z0-1.8+i*.45;P.push(x0,a[0]+.25,z,x1,-.8,z+Math.sin(i*2)*.12)}for(let j=0;j<=12;j++){const u=j/12;P.push(lerp(x0,x1,u),lerp(a[0]+.25,-.8,u)-.04,z0-1.8,lerp(x0,x1,u),lerp(a[0]+.25,-.8,u)-.04,z0+1.8)}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));EP.g.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0x2a241a})));
    const R=SKrng(77),cA=CREWS.A;EP.men.length=0;for(const z0 of EP.nets){const a=bw(z0);for(let j=0;j<3;j++)EP.men.push({k:'net',z:z0-1.1+j*1.1,h:R()*2.2-1.1,sp:.24+R()*.14,sd:R(),x0:a[1]+.12,x1:Math.max(a[2],a[1]-.4)+.2,top:a[0]});for(let j=0;j<4;j++)EP.men.push({k:'rail',z:z0-2.4+j*1.55+R()*.4,x:a[1]-.55,y:a[0],cl:j%3===1?cA.wave:cA.brace,sd:R(),fl:R()<.5?1:0});for(let j=0;j<6;j++)EP.men.push({k:'sea',z:z0-4+R()*8,x:a[2]+2.2+R()*9,sd:R(),cl:j<3?cA.breast:j===3?cA.wave2:cA.tread,fl:0})}
    for(let j=0;j<12;j++){const z=-26+R()*54,a=bw(z);EP.men.push({k:'rail',z,x:a[1]-.7-R()*.8,y:a[0],cl:cA.idle,sd:R(),fl:R()<.6?1:0})}EP.fl=[];for(let j=0;j<9;j++)EP.fl.push([8+R()*17,-18+R()*38,j%7,R()])}
  function epiPos(P){if(!P.epo){const c=P.rec.crew,f=(c.nT-1)*c.n;let x=0,z=0,n=0;for(let i=0;i<c.n;i++)if(c.C[(f+i)*4+2]&4){x+=c.P[(f+i)*3];z+=c.P[(f+i)*3+2];n++}cv1.set(n?x/n:0,0,n?z/n:0).applyMatrix4(P.base);P.epo=[cv1.x+260,cv1.z+180,P.hd0+.6]}return P.epo}
  function epilogue(P,t){const uk=usS()?1:0;if(EP.g&&EP.us!==uk){scene.remove(EP.g);EP.g=null}EP.us=uk;if(!EP.g)epiBuild();const e=epiPos(P);EP.g.visible=true;EP.g.position.set(e[0],Math.sin(t*.7)*.07,e[1]);EP.g.rotation.set(0,e[2],Math.sin(t*.55)*.013,'YXZ');EP.g.updateMatrixWorld(true);const m=EP.g.matrixWorld,cA=CREWS.A,q=cq,face=new THREE.Euler();
    EP.men.forEach((u,i)=>{let a=u.cl,ph=(t*.35+u.sd)%1,fl=u.fl|0,wet=1,oil=.45+.5*u.sd,yaw=Math.PI/2,sea=0;if(u.k==='net'){const h=u.h+u.sp*t;const k=clamp(1-(h+.0)/u.top,0,1.3);cv1.set(lerp(u.x0,u.x1,k)+.16,Math.min(h,u.top-.1),u.z);a=cA.cling;ph=(t*u.sp*1.3+u.sd)%1}
      else if(u.k==='rail'){cv1.set(u.x,u.y,u.z);yaw=-Math.PI/2;wet=oil=0}else{const s=a===cA.breast?Math.max(1.4,u.x-EP.bw(u.z)[2]-.5*t):u.x-EP.bw(u.z)[2];if(a===cA.breast&&s<1.6)a=cA.tread;cv1.set(EP.bw(u.z)[2]+s,0,u.z);sea=1;fl=u.sd<.35?2:0}
      cq.setFromEuler(face.set(0,yaw+(u.sd-.5)*.5,0));cq.premultiply(cq2.setFromRotationMatrix(m));cv1.applyMatrix4(m);if(sea)cv1.y=0;const d=cv1.distanceTo(cam.position);add(LOOK.q>0&&d<15?0:d<34?1:d<90?2:3,cv1,cq,a,a,0,ph,fl|(sea?8:0),u.sd*200,wet,oil);if(sea)disc(cv1.x,.05,cv1.z,_id,1,1,.45,t+i,u.sd)});
    EP.fl.forEach(([x,z,ty,sd],i)=>{cv1.set(x,0,z).applyMatrix4(m);cq.setFromEuler(face.set(.05*Math.sin(t+i),sd*6,.05*Math.cos(t*.8+i)));putF(cv1.x,.03,cv1.z,cq,1,ty,sd,.6)})}
  function epiCam(P,t){const e=epiPos(P),u=clamp((t-(P.edit.d0??0))/11.5,0,1),c=Math.cos(e[2]),s=Math.sin(e[2]),L=(x,y,z,o)=>o.set(e[0]+x*c+z*s,y,e[1]-x*s+z*c),k=u*u*(3-2*u);return {p:L(lerp(17,27,k),lerp(1.7,5.5,k),lerp(-10,-24,k),V3()),l:L(lerp(5,2,k),lerp(2.6,5,k),lerp(0,4,k),V3()),fov:lerp(44,48,k)}}
  // ---- 艦砲甩動：套到遊戲／近景模型、殘骸段、拋飛砲塔 ----
  const TN=['T1','T2','T3','S1','S2'],TB=[0,0,Math.PI,0,Math.PI];
  function gA(g,i,r){const f=clamp(r/g.dt,0,g.nT-1.001),j=f|0,u=f-j;return [lerp(g.A[j*g.n+i],g.A[(j+1)*g.n+i],u),lerp(g.E[j*g.n+i],g.E[(j+1)*g.n+i],u)]}
  function setTur(n,yaw,el){n.rotation.y=yaw;for(const g of n.children)if(/g\d$/.test(g.name)||g.userData.gun)g.rotation.x=el}
  function gunPrep(S,rec){if(!rec.gunA){const mt=[];for(const m of S.aa||[])mt.push({x:m.p.x,z:m.p.z,a:m.a,k:3,lim:2.7});for(const m of S.ha||[])mt.push({x:m.p.x,z:m.p.z,a:m.a,k:2,lim:1.5});rec.gunA=CREWS.guns(rec,mt)}}
  function guns(S,P,r,intact){const rec=P.rec;if(!rec.gun)return;const t0=rec.tr0||[];
    if(!P.gz){P.gz={};gunPrep(S,rec)}
    const roots=intact?[S.tilt]:SPHR.groups;for(let i=0;i<rec.gun.n;i++){const B=rec.bodies.find(b=>b&&b.name===TN[i]&&b.kind==='turret'),q=gA(rec.gun,i,B?Math.min(r,B.t0):r),y=(t0[i*2]||0)+q[0];
      if(intact){const z=S.zones.find(z=>z.id===TN[i]);if(z&&z.node){z.node.rotation.y=z.base+y;for(const g of z.guns)g.rotation.x=q[1]}}
      else for(const G of roots){let L=G.tn;if(!L){L=G.tn={};G.g.traverse(o=>{if(TN.includes(o.name))(L[o.name]||(L[o.name]=[])).push([o,o.rotation.y])})}for(const [o] of L[TN[i]]||[]){const bs=o.userData.base??0;if(o.matrixAutoUpdate===false){cv1.setFromMatrixPosition(o.matrix);cv2.setFromMatrixScale(o.matrix);o.matrix.compose(cv1,cq.setFromAxisAngle(YP,bs+y),cv2);o.matrixWorldNeedsUpdate=true}else o.rotation.y=bs+y;for(const g of o.children)if(g.userData.gun||/g\d$/.test(g.name))g.rotation.x=q[1];o.updateMatrixWorld(true)}}}
    if(intact&&rec.gunA){const g=rec.gunA,n=(S.aa||[]).length;P.gl=P.gl||new Float32Array(g.n).fill(0);for(let i=0;i<g.n;i++){const v=gA(g,i,r)[0];if(Math.abs(v-P.gl[i])<.012)continue;P.gl[i]=v;const key=i<n?'aa':'ha',j=i<n?i:i-n,m=S[key][j],a0=m.a;m.a=a0+v;ymMountSet(S,key,j);m.a=a0}}
    wreckMounts(S,P,r,!intact)}
  // 斷裂後：機砲、高角砲用同一批實例擺到各段上，方位沿用甩動結果（殘骸模型本身不含機砲）
  const WM={g:null,L:[],S:null};
  function wreckMounts(S,P,r,on){if(!on||!S.inst){if(WM.g)WM.g.visible=false;return}
    const key=(S.cineOn?1:0)+'|'+(S.inst.aa||[]).length;if(WM.S!==S||WM.key!==key){if(WM.g)scene.remove(WM.g);WM.g=new THREE.Group();scene.add(WM.g);WM.S=S;WM.key=key;WM.L.length=0;
      for(const k of ['aa','ha'])for(const im of S.inst[k]||[]){let v=im.visible;for(let q=im.parent;q&&q!==S.root;q=q.parent)v=v&&q.visible;if(!v)continue;const c=new THREE.InstancedMesh(im.geometry,im.material,im.count);c.frustumCulled=false;c.castShadow=false;c.renderOrder=im.renderOrder;WM.g.add(c);WM.L.push({c,k,im,idx:im.userData.idx,m0:im.userData.m0,o:im.userData.o})}}
    WM.g.visible=true;const rec=P.rec,g=rec.gunA,n=S.aa.length;bodies(P,r);const mz=new THREE.Matrix4().makeScale(0,0,0),mt={aa:[],ha:[]};
    for(const k of ['aa','ha'])for(let i=0;i<S[k].length;i++){const m=S[k][i],id=bodyZ(rec,-1,r,m.p.z);if(id<0){mt[k].push(null);continue}cq.setFromAxisAngle(YP,m.a+(g?gA(g,k==='aa'?i:n+i,r)[0]:0));mt[k].push(new THREE.Matrix4().compose(m.p,cq,cv2.set(1,m.alive?1:.55,1)).premultiply(bodyM(P,id)))}
    for(const q of WM.L){if(q.im.instanceColor&&!q.c.instanceColor){q.c.instanceColor=q.im.instanceColor.clone()}for(let i=0;i<S[q.k].length;i++){const j=q.idx?q.idx[i]:i;if(j==null||j<0)continue;const M=mt[q.k][i];q.c.setMatrixAt(j,!M||(q.k==='ha'&&!!q.o!==!!S.ha[i].o)?mz:cm.multiplyMatrices(M,q.m0))}q.c.instanceMatrix.needsUpdate=true}}
  function gunsReset(S,P){if(WM.g)WM.g.visible=false;if(P.gl){const n=S.aa.length;for(let i=0;i<P.gl.length;i++)if(P.gl[i])ymMountSet(S,i<n?'aa':'ha',i<n?i:i-n)}for(const z of S.zones||[])if(z.node&&z.guns){z.node.rotation.y=z.base+(z.yaw||0);for(const g of z.guns)g.rotation.x=z.el||0}if(EP.g)EP.g.visible=false}
  function clang(S,P,h){if(SINKCIN.rep)return;const z=[-49.8,-27.2,63][h[1]];cv1.set(0,9,z);const id=bodyZ(P.rec,0,SPH.t,z);if(id<0)return;YPH.sample(P.rec,id,SPH.t,MF);cv1.applyMatrix4(cm.fromArray(MF)).applyMatrix4(P.base);if(cv1.y>0)beepBoom(10+h[2]*40,cv1.distanceTo(cam.position))}
  return Object.assign(O,{draw,build,sample,S,windows,shots,camFn,splash1,EP,epiCam,dd,guns,gunPrep,gunsReset,clang,add,disc,putF})})();
window.__CREW=CREW;
{const _of=OCEAN.frame;OCEAN.frame=function(rdt){const r=_of.apply(this,arguments);try{CREW.draw()}catch(e){if(!CREW.bad){CREW.bad=1;console.warn('CREW',e)}}return r}}
