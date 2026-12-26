/*==SHI_BEGIN==*/
// v0.69 其餘艦船的沉沒畫面（tools/ui/shin.js；由 embed.py 放進來）：我方航母、護航艦、運補船、巡邏艇的船艙內部（程式產生、不增加下載）、誘爆與火場
// 內部為示意：依一般商船、軍艦的常見佈置推定，不對應任何實艦
const SHI=(()=>{const st={},C={},v1=V3(),v2=V3(),m1=new THREE.Matrix4(),q1=new THREE.Quaternion();
  // 共用骨架：內側船殼、肋骨、甲板、橫隔壁、管線、床鋪雜物；o＝{Y 物理, z0, z1, dz, yl 高度折線, top(z), dk[[y,z0,z1,橫樑高]], bh[[z,y0,y1,門]], in 內縮, col(z,y), rib, pipe, junk, extra(工具)}
  function shell(k,o){const t0=performance.now(),R=SKrng(o.sd||91),Q=VCB(),BX=new THREE.BoxGeometry(1,1,1),CY=new THREE.CylinderGeometry(1,1,1,10),pos=[],col=[],K=new THREE.Color(),HB=(z,y)=>o.Y.hb(z,y),A=o.in,
    CO={hold:0x5a5048,mach:0x7d7f78,crew:0xa09a88,hang:0xa3a69f,dk:0x55524c,fr:0x5a5c57,pipe:0x8c8a80,br:0x6e5a38,dark:0x2a2b2c,red:0x5a2f22,wood:0x6b5232};
    const quad=(a,b,c,d,h,e0=1)=>{K.set(h);const e=e0*(.86+R()*.28);for(const p of[a,b,c,a,c,d]){pos.push(...p);col.push(K.r*e,K.g*e,K.b*e)}},Zs=[];for(let z=o.z0;z<=o.z1+.01;z+=o.dz)Zs.push(z);
    const w=(z,y)=>Math.max(0,HB(z,Math.min(y,o.top(z)-.03))-A);
    for(let i=0;i<Zs.length-1;i++){const a=Zs[i],b=Zs[i+1],tp=Math.min(o.top(a),o.top(b));for(let j=0;j<o.yl.length-1;j++){const y0=o.yl[j],y1=Math.min(o.yl[j+1],tp);if(y1<=y0+.02)continue;const p=w(a,y0),q=w(b,y0),r=w(b,y1),s=w(a,y1);if(p+q+r+s<A*4||Math.min(s,r)<.05)continue;for(const g of[-1,1]){quad([g*p,y0,a],[g*q,y0,b],[g*r,y1,b],[g*s,y1,a],CO[o.col(a,(y0+y1)/2)]);
        for(let f=0;f<o.rib;f++){const z=a+(b-a)*f/o.rib,e=w(z,y0),h=w(z,y1),d=A*1.6;if(h>d)quad([g*e,y0,z],[g*Math.max(0,e-d),y0,z],[g*(h-d),y1,z],[g*h,y1,z],CO.fr)}}}}
    for(const[y,z0,z1,bm,hole]of o.dk)for(let i=0;i<Zs.length-1;i++){const a=Zs[i],b=Zs[i+1],c=(a+b)/2;if(a<z0-.01||b>z1+.01||y>Math.min(o.top(a),o.top(b)))continue;const p=w(a,y),q=w(b,y);if(p+q<A*3)continue;const el=hole&&hole.find(e=>c>e[0]&&c<e[1]);
      for(const d of bm?[0,-bm*.35]:[0])if(el){for(const g of[-1,1]){const x=Math.min(el[2],p,q);quad([g*p,y+d,a],[g*q,y+d,b],[g*x,y+d,b],[g*x,y+d,a],CO.dk)}}else quad([-p,y+d,a],[-q,y+d,b],[q,y+d,b],[p,y+d,a],CO.dk);
      if(bm&&!el)Q.add(BX,CO.fr,0,y-bm,a,0,0,0,Math.max(.1,p*2-A),bm,bm*.4)}
    for(const[z,y0,y1,door]of o.bh){const n=5,D=o.door||1;for(let j=0;j<n;j++){const a=y0+(y1-y0)*j/n,b=y0+(y1-y0)*(j+1)/n,p=w(z,a),q=w(z,b),h=CO[o.col(z,(y0+y1)/2)];if(p+q<.1)continue;if(door&&j<4)for(const g of[-1,1]){const x0=Math.min(D,p),x1=Math.min(D*1.8,p);quad([g*p,a,z],[g*x1,a,z],[g*Math.min(D*1.8,q),b,z],[g*q,b,z],h);quad([g*x0,a,z],[0,a,z],[0,b,z],[g*Math.min(D,q),b,z],h)}else quad([-p,a,z],[p,a,z],[q,b,z],[-q,b,z],h)}}
    for(const[y,n,a,b,r]of o.pipe)for(let k=0;k<n;k++)for(let z=a;z<b-.1;z+=o.dz*3){const L=Math.min(o.dz*3,b-z),W=Math.min(w(z,y),w(z+L,y))-r*3;if(W<r*4)continue;Q.add(CY,k%2?CO.pipe:CO.br,(n>1?k/(n-1)-.5:0)*2*W,y-R()*r*2,z+L/2,1.571,0,0,r*(.6+R()*.7),L,r*(.6+R()*.7))}
    for(const[y,a,b,n]of o.junk)for(let i=0;i<n;i++){const z=a+R()*(b-a),W=w(z,y+1)-.8;if(W<.6)continue;const x=(R()-.5)*2*W,t=R();if(t<.45)for(const h of[.5,1.25])Q.add(BX,0x8d7f62,x,y+h,z,0,0,0,.7,.1,1.8);else if(t<.75)Q.add(BX,0x6a6f66,x,y+.9,z,0,R()*3,0,.5,1.8,.5);else Q.add(BX,0x5b4a33,x,y+.35,z,0,R()*3,0,1.2,.7,.7)}
    o.extra({Q,BX,CY,CO,R,w});
    const g0=new THREE.BufferGeometry();g0.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g0.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g0.computeVertexNormals();const geo=mergeGeometries([g0,Q.geo()],false);geo.computeBoundingSphere();
    const L=VCB();for(const[y,x,a,b,d,s]of o.lamp)for(let z=a;z<b;z+=d)L.add(BX,0xffffff,x,y,z,0,0,0,s,s*.2,s*1.7);st[k]={tri:geo.attributes.position.count/3|0,ms:Math.round(performance.now()-t0)};
    return{geo,lmp:L.geo(),dk:o.dk.map(d=>[d[0],'d']).filter((d,i,a)=>a.findIndex(q=>q[0]===d[0])===i).sort((a,b)=>a[0]-b[0]),top:99,s:o.s,wire:o.wire,pl:0}}
  const DEF={
    // 我方航母：底艙、輪機、三層住艙、挑高機庫（兩側開口處照樣有壁）、天花板樑
    cvn:()=>{const EL=[[-62,-40,11],[36,56,11],[84,104,11]],K=shell('cvn',{Y:YPN,sd:91,z0:-160,z1:160,dz:5,in:.5,rib:2,s:1.15,wire:80,door:1,yl:[-10.9,-8.8,-6,-3,.5,3.6,6.4,9.4,12.5,15.6,18.4],top:()=>19.6,col:(z,y)=>y>9.4?'hang':y<-3.2?'hold':y<3.6&&z>-46&&z<70?'mach':'crew',
        dk:[[-10.7,-140,130,0],[-3.4,-150,-46,.4],[-3.4,68,140,.4],[.4,-155,-46,.4],[.4,68,150,.4],[3.6,-156,158,.45],[6.5,-158,160,.4],[9.4,-160,160,.6],[18.3,-160,160,1.1,EL]],
        bh:[-125,-105,-90,-75,-60,-45,-30,-15,-1,12,26,40,54,68,86,105,125,145].map(z=>[z+.8,-10.7,z<128?3.5:3.4,0]).concat([-140,-120,-100,-80,-60,-40,-20,0,20,40,60,80,100,120,140].flatMap(z=>[[z+1.5,3.6,6.4,1],[z+2,6.5,9.2,1]])),
        pipe:[[3.2,6,-45,68,.25],[6.1,5,-150,150,.14],[9,5,-150,150,.14],[17,6,-140,140,.18]],junk:[[3.65,-150,150,170],[6.55,-150,150,190],[9.45,-140,140,60]],
        lamp:[[17.2,-9,-145,145,10,.9],[17.2,9,-145,145,10,.9],[9,0,-150,150,12,.6],[6.1,0,-150,150,12,.6],[2.8,5,-40,66,9,.6],[2.8,-5,-40,66,9,.6]],
        extra({Q,BX,CY,CO,R}){for(const z of[-30,26])for(const g of[-1,1])Q.add(CY,CO.pipe,g*6.5,-4.4,z,0,0,0,3.6,9.6,3.6).add(CY,CO.dark,g*6.5,-4.4,z,0,0,0,3.8,1,3.8).add(BX,CO.mach,g*6.5,-9.4,z,0,0,0,8.5,1.6,9);   // 大型圓筒機組（示意）
          for(const z of[-2,54])for(const g of[-1,1]){const x=g*6;Q.add(CY,CO.pipe,x,-4.5,z-4,1.571,0,0,2.3,9,2.3).add(BX,CO.mach,x,-5.2,z+4.5,0,0,0,6.5,5.4,5.5).add(CY,CO.dark,x,-5.2,z+7.6,1.571,0,0,2.3,.8,2.3)}for(const x of[-13,-5.5,5.5,13])Q.add(CY,0x9a968a,x,-8,106,1.571,0,0,.45,96,.45);
          for(const[a,b]of[[-122,-78],[71,102]])for(let z=a;z<b;z+=3)for(const g of[-1,1])for(let k=0;k<3;k++)for(const y of[-9.5,-7.6,-2.6,1.2])Q.add(CY,k%2?0x6c6f66:CO.br,g*(1.8+k*2.6),y,z,1.571,0,0,.35,2.4,.35);
          for(const z of[-68,-56,112,120])for(const g of[-1,1])Q.add(CY,0x7a7c76,g*4,-5,z,0,0,0,2.4,9,2.4);
          for(let i=0;i<46;i++){const z=-130+R()*260,g=R()<.5?-1:1;Q.add(BX,[0xb59a2a,0x66583f,0x5c6358][i%3],g*(15+R()*2),10.1,z,0,R()*.4,0,1.5,1.3,2.6)}}});
      K.ac=(g,G,B,dim)=>{const L=MODEL&&(MODEL.getObjectByName('LOD2')||MODEL.getObjectByName('LOD1'));if(!L)return;const T=[];for(let z=-128;z<130;z+=17)for(const x of[-9.5,8.5]){if(z<B.z0+10||z>B.z1-10||EL.some(e=>z>e[0]-6&&z<e[1]+6)||YPN.hb(z,12)<17)continue;T.push([x,11.6,z,x>0?.55:-.55])}if(!T.length)return;
        L.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(L.matrixWorld).invert();let n=0;L.traverse(m=>{if(!m.isMesh||Array.isArray(m.material)||m.material.transparent||n>5)return;n++;const lm=new THREE.Matrix4().multiplyMatrices(inv,m.matrixWorld),im=new THREE.InstancedMesh(m.geometry,dim(m.material.clone(),G),T.length);im.frustumCulled=false;T.forEach((t,i)=>im.setMatrixAt(i,m1.compose(v1.set(t[0],t[1],t[2]),q1.setFromAxisAngle(_Y,t[3]),v2.set(.62,.9,.9)).multiply(lm)));im.userData.sphOwn=1;g.add(im)})};return K},
    ddg:()=>shell('ddg',{Y:YPG,sd:47,z0:-74,z1:76,dz:2.5,in:.18,rib:2,s:.55,wire:50,door:.9,yl:[-6,-5,-3.6,-1.8,0,2.2,4.6,7.05,8.6],top:z=>z<-32?7+(-32-z)/45*2.2:7.05,col:(z,y)=>z>-17&&z<39&&y<2.2?'mach':y<-1.8?'hold':'crew',
      dk:[[-5.8,-66,46,0],[-1.6,-70,-16,.22],[-1.6,38,66,.22],[2.2,-72,74,.24],[4.6,-72,74,.22],[7,-73,75,.24]],bh:[-60,-49,-41,-32,-24,-16,-9,-2,5,12,19,25,32,38,44,50,60].map(z=>[z+.45,-5.8,2.2,0]).concat([-62,-52,-42,-32,-22,-12,-2,8,18,28,38,48,58,68].flatMap(z=>[[z+.6,2.2,4.5,1],[z+.8,4.6,6.95,1]])),
      pipe:[[2,5,-16,38,.12],[4.3,5,-68,70,.07],[6.7,5,-68,70,.08]],junk:[[2.25,-68,70,110],[4.65,-68,70,110]],lamp:[[4.3,0,-68,70,5,.4],[6.7,0,-68,70,5,.4],[1.9,2.5,-14,36,5,.4],[1.9,-2.5,-14,36,5,.4]],
      extra({Q,BX,CY,CO}){for(const z of[-9,19])for(const g of[-1,1])Q.add(BX,CO.dark,g*2.6,-2.2,z,0,0,0,2.6,2.8,7).add(CY,CO.pipe,g*2.6,.6,z+1.8,0,0,0,.8,3,.8).add(CY,CO.pipe,g*2.6,-2.2,z+4.6,1.571,0,0,1,2.6,1);for(const z of[5,31])for(const g of[-1,1])Q.add(BX,CO.mach,g*2.7,-3,z,0,0,0,3.2,3.4,4.6).add(CY,CO.dark,g*2.7,-3,z+3,1.571,0,0,1.2,1.4,1.2);for(const g of[-1,1])Q.add(CY,0x9a968a,g*3,-4,54,1.571,0,0,.25,44,.25);
        for(const[a,b]of[[-47,-33],[39,49]])for(let z=a;z<b;z+=1.7)for(const x of[-2.55,-.85,.85,2.55])Q.add(BX,(z+x|0)%2?0x767b72:0x5d625b,x,1.2,z,0,0,0,.95,8,.95)}}),
    // 運補船：前後四個貨艙（木箱、油桶、車輛形狀）、中段鍋爐與主機
    cg:()=>shell('cg',{Y:YPF,sd:23,z0:-61,z1:61,dz:2,in:.14,rib:2,s:.5,wire:40,door:.9,yl:[-6.3,-5.2,-4,-2.4,-.8,1.2,3.2,5.1,7],top:z=>5.12+(z<-52?2.5:z>54.5?2.1:0)+(z/64)**2*.8,col:(z,y)=>z>-17&&z<13?'mach':'hold',
      dk:[[-6.1,-58,58,0],[1.2,-60,-17,.22,[[-50,-41,4],[-33,-20,4]]],[1.2,13,58,.22,[[18,31,4],[37,49,4]]],[5.05,-52,53,.26]],bh:[-52,-36,-17,-3,13,34,51].map(z=>[z+.35,-6.1,5,0]),pipe:[[4.7,4,-50,50,.09],[.9,4,-16,12,.13]],junk:[[1.25,-58,-50,8],[1.25,52,58,8]],lamp:[[4.7,0,-50,50,6,.4],[.8,2.4,-15,12,5,.4],[.8,-2.4,-15,12,5,.4]],
      extra({Q,BX,CY,CO,R}){for(const g of[-1,1])Q.add(CY,CO.dark,g*2.9,-3.6,-10,1.571,0,0,2.3,8,2.3).add(CY,CO.pipe,g*2.9,-.2,-10,1.571,0,0,.6,8.4,.6);Q.add(BX,CO.mach,0,-3.4,4,0,0,0,3,5,9).add(CY,0x9a968a,0,-5,36,1.571,0,0,.28,48,.28);for(let i=0;i<4;i++)Q.add(CY,CO.pipe,0,-.4,.8+i*2.2,0,0,0,.8,1.6,.8);
        for(const[a,b]of[[-50,-38],[-34,-19],[15,32],[36,49]])for(let z=a;z<b;z+=1.9)for(let x=-5;x<=5;x+=1.75)for(const y of[-5.4,-4.05,-2.7,1.9]){const t=R();if(t<.25)continue;if(t<.8)Q.add(BX,[0x6b5232,0x73603c,0x5d5140,0x4f5a48][t*40&3],x+R()*.2,y,z,0,(R()-.5)*.1,0,1.55,1.25,1.7);else for(const q of[-.4,.4])Q.add(CY,[0x5a2f22,0x3e4b3a][t*50&1],x+q,y,z,0,0,0,.34,1.1,.34)}}}),
    pb:()=>shell('pb',{Y:YPB,sd:11,z0:-13.4,z1:11.9,dz:.55,in:.06,rib:1,s:.16,wire:22,door:.4,yl:[-.82,-.5,-.1,.4,1,1.6,2.15,2.9],top:z=>2.2+Math.max(0,(-4-z)/10)**1.6*.9,col:(z,y)=>z>-1.6?'mach':'crew',dk:[[-.6,-12,11.6,0],[2.15,-7,11.8,.1]],bh:[[-7.4,-.7,2.1,0],[-1.4,-.7,2.1,0],[5.6,-.7,2.1,0]],pipe:[[1.9,3,-1,11,.04]],junk:[],lamp:[[1.95,0,-6,11,3,.14]],
      extra({Q,BX,CY,CO}){for(const g of[-1,1])Q.add(BX,CO.dark,g*1.1,0,2,0,0,0,.9,1,2.6).add(CY,CO.pipe,g*1.1,.65,2,1.571,0,0,.16,2.6,.16).add(BX,0x7a3b2a,g*1.5,.1,7.4,0,0,0,.9,1.1,1.9).add(BX,0x8d7f62,g*1.2,.1,-4.5,0,0,0,.7,.15,1.8)}})};
  const cfg=k=>C[k]||(C[k]=DEF[k]());
  // 規模：甲板高、橫向範圍、火勢、鋼板（數量、大小、速度）、火球（主、副、舷側水柱）、煙柱
  const X={cvn:{y:20.4,rx:30,rz:46,fs:1.6,n:26,sz:3.4,v:30,b:[92,58,38],sm:15,k:7},ddg:{y:7.6,rx:8,rz:14,fs:.7,n:16,sz:1.2,v:28,b:[52,32,24],sm:8,k:3},cg:{y:5.8,rx:8,rz:14,fs:.75,n:18,sz:1.3,v:24,b:[50,32,22],sm:8.5,k:4},pb:{y:2.4,rx:2,rz:3,fs:.22,n:9,sz:.5,v:13,b:[15,9,8],sm:2.6,k:1}};
  function plan(S,P){const k=sphK(S),x=X[k];cfg(k);const rec=P.rec,R=SKrng((rec.seed|0)+9);P.pkS=[];P.wnd=[];P.wM=[];P.fireR=[];if(!VW.on)for(const f of(S.fires||[]).slice(-3))P.fireR.push([f.p.x,Math.max(x.y,f.p.y),f.p.z,0,x.fs*.8]);
    for(const e of rec.ev){if(e.type==='hit'&&/bomb|agm/.test(e.w)&&P.fireR.length<7)P.fireR.push([clamp(e.lp[0],-x.rx*.7,x.rx*.7),x.y,e.lp[2],e.t,x.fs*.8]);
      if(e.type==='mag'){const z=e.lp[2];for(let i=0;i<x.n;i++)skFly(S,P,{te:e.t+.08+i*.05,p:[(R()-.5)*x.rx*1.6,x.y,z+(R()-.5)*x.rz],v:[(R()-.5)*x.v,x.v*(.55+R()*.8),(R()-.5)*x.v*.8],ax:[R()-.5,R()-.5,R()-.5],w:2+R()*6,sz:[x.sz*(.5+R()*1.6),x.sz*.12,x.sz*(.5+R()*1.4)],mat:k==='cg'&&i%2?SKFM.wood:SKFM.steel});for(let i=0;i<4;i++)P.fireR.push([(R()-.5)*x.rx,x.y,z+(R()-.5)*x.rz*1.2,e.t+i*.35,x.fs])}
      if(e.type==='split')for(const d of[-1,1])P.fireR.push([(R()-.5)*x.rx,x.y-1,e.z+d*x.rz*.2,e.t+.5,x.fs*.5])}}
  function events(S,P,E){const x=X[sphK(S)],add=(t,fn)=>E.push({t:Math.max(0,P.edit.inv(t)),fn}),R=SKrng((P.seed|0)+3);
    for(const e of P.rec.ev)if(e.type==='mag')for(let i=0;i<x.k;i++){const z=e.lp[2]+(R()-.5)*x.rz*2,t=e.t+.35+i*.45,r=x.b[2]*(.5+R()*.35),xx=(R()-.5)*x.rx*1.3;add(t,()=>{const w=CVI.toW(P,t,xx,x.y-1,z,v1);if(w&&w.y>.3&&!SINKCIN.rep)boom(w.clone(),r,1)})}
    for(const o of P.fly||[])add(o.te+o.th,()=>{if(SINKCIN.rep||S.u)return;S.root.localToWorld(v1.set(o.p[0]+o.v[0]*o.th,0,o.p[2]+o.v[2]*o.th));v1.y=0;splash(v1,3+x.sz*2.5)})}
  function mag(S,P,e){if(SINKCIN.rep)return;const x=X[sphK(S)],q=SKrk(),w=CVI.toW(P,e.t,0,x.y-1,e.lp[2],v1);if(!w)return;const p=w.clone();boom(p,x.b[0],1);boom(v2.copy(p).setY(p.y+x.b[0]*.28).clone(),x.b[1],1);skSmokeCol(p,x.sm,Math.round(16*q));debris(p,null,Math.round((S.u?10:28)*q),x.b[0]);
    for(const g of[-1,1]){const u=CVI.toW(P,e.t,g*x.rx,0,e.lp[2],v2);if(u){u.y=0;splash(u,x.b[2])}}beepBoom(S.u?180:250,cam.position.distanceTo(p))}
  return{cfg,plan,events,mag,st}})();
Object.assign(window.__G,{SHI});
/*==SHI_END==*/
