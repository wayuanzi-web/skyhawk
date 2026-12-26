/*==DDI_BEGIN==*/
// v0.68 陽炎型沉沒畫面（tools/ui/ddin.js；由 embed.py 放進來）：船艙內部（程式產生）、彈藥庫與艦上魚雷誘爆；斷口撕裂、艙內水面、火場沿用 CVI
// 內部配置（3 座鍋爐艙、2 座輪機艙、前後彈藥庫、住艙）依公開的艦型概要推定，不是原始圖面；不增加下載量
const DDI=(()=>{const st={ms:0,tri:0},DK=[[-3.35,'t',-56,54],[-1.1,'p',-56,-24],[-1.1,'p',28,50],[1.6,'l',-57,-24],[1.6,'l',28,58],[4.28,'m',-57,58.6],[6.5,'f',-58,-22]],BH=[-47,-34,-24,-14,-4,6,17,28,36,44,51];let C=null;const v1=V3(),v2=V3();
  function cfg(){if(C)return C;const t0=performance.now(),R=SKrng(53),Q=VCB(),BX=new THREE.BoxGeometry(1,1,1),CY=new THREE.CylinderGeometry(1,1,1,12),pos=[],col=[],K=new THREE.Color(),HB=(z,y)=>YPD.hb(z,y);
    const quad=(a,b,c,d,h,k=1)=>{K.set(h);const e=k*(.86+R()*.28);for(const p of[a,b,c,a,c,d]){pos.push(...p);col.push(K.r*e,K.g*e,K.b*e)}};
    const CO={hold:0x5a4e45,mach:0x7d7f78,crew:0xa09a86,dk:0x4d4a45,fr:0x565852,pipe:0x8c8a80,br:0x6e5a38,dark:0x2a2b2c,red:0x5a2f22,cv:0x8d7f62},Zs=[];for(let z=-57;z<=58;z+=1.6)Zs.push(z);
    const w=(z,y,i=.1)=>z>52&&y<0?0:Math.max(0,HB(z,y)-i-(Math.abs(z)>49?.08:0)),top=z=>z<-22?6.5:4.28,cw=(z,y)=>z>-24&&z<28?CO.mach:y<-1.1?CO.hold:CO.crew;
    // 內側船殼與肋骨
    const YL=[-3.6,-3.1,-2.4,-1.4,0,1.6,3,4.28,5.4,6.5];for(let i=0;i<Zs.length-1;i++){const a=Zs[i],b=Zs[i+1];if(a<-22&&b>-22)continue;for(let j=0;j<YL.length-1;j++){const y0=YL[j],y1=YL[j+1];if(y1>top(a)+.01||y1>top(b)+.01)continue;const p=w(a,y0),q=w(b,y0),r=w(b,y1),s=w(a,y1);if(p+q+r+s<.4)continue;for(const g of[-1,1]){quad([g*p,y0,a],[g*q,y0,b],[g*r,y1,b],[g*s,y1,a],cw(a,(y0+y1)/2));if(s>.6)for(const d of[0,.8]){const e=w(a+d,y0),f=w(a+d,y1);quad([g*e,y0,a+d],[g*Math.max(0,e-.17),y0,a+d],[g*Math.max(0,f-.17),y1,a+d],[g*f,y1,a+d],CO.fr)}}}}
    // 甲板（雙面）、橫樑；輪機、鍋爐艙上方留天窗
    for(const[y,k,z0,z1]of DK)for(let i=0;i<Zs.length-1;i++){const a=Zs[i],b=Zs[i+1];if(a<z0||b>z1)continue;const p=w(a,Math.min(y,top(a)-.02)),q=w(b,Math.min(y,top(b)-.02));if(p+q<.5)continue;const h=k==='t'?CO.hold:CO.dk;for(const d of k==='t'?[0]:[0,-.06])quad([-p,y+d,a],[-q,y+d,b],[q,y+d,b],[p,y+d,a],h);if(k!=='t'){Q.add(BX,CO.fr,0,y-.16,a,0,0,0,p*2-.1,.18,.07);for(const x of[-1.7,1.7])if(p>2.2)Q.add(BX,CO.fr,x,y-.14,(a+b)/2,0,0,0,.08,.16,1.6)}}
    // 橫隔壁（住艙區開門洞）
    const bh=(z,y0,y1,h,door)=>{const n=5;for(let j=0;j<n;j++){const a=y0+(y1-y0)*j/n,b=y0+(y1-y0)*(j+1)/n,p=w(z,a),q=w(z,b);if(p+q<.2)continue;if(door&&j<4)for(const g of[-1,1]){const x0=Math.min(.9,p),x1=Math.min(1.6,p);quad([g*p,a,z],[g*x1,a,z],[g*Math.min(1.6,q),b,z],[g*q,b,z],h);quad([g*x0,a,z],[0,a,z],[0,b,z],[g*Math.min(.9,q),b,z],h)}else quad([-p,a,z],[p,a,z],[q,b,z],[-q,b,z],h)}};
    for(const z of BH)bh(z+.35,-3.5,z>-25&&z<29?4.25:1.6,z>-25&&z<29?CO.mach:CO.hold);for(const z of[-52,-47,-42,-37,-32,-28,-24.4])bh(z+.4,1.6,4.25,CO.crew,1),bh(z+.6,4.3,6.45,CO.crew,1);for(const z of[33,38,43,48,53])bh(z+.4,1.6,4.25,CO.crew,1);
    for(const g of[-1,1])for(let z=-24;z<28;z+=1.6){const x=q=>g*Math.max(1,w(q,-1)-1.15);quad([x(z),-3.4,z],[x(z+1.6),-3.4,z+1.6],[x(z+1.6),1.6,z+1.6],[x(z),1.6,z],CO.mach,.9)}
    // 鍋爐（每艙一座：三個汽鼓＋爐體＋煙道）、輪機、減速箱、軸
    for(const z of[-19,-9,1]){Q.add(BX,CO.dark,0,-1.4,z,0,0,0,5,3.1,6.2).add(CY,CO.pipe,0,.9,z,1.571,0,0,.72,6.4,.72);for(const g of[-1,1]){Q.add(CY,CO.pipe,g*2.1,-2.5,z,1.571,0,0,.5,6.4,.5).add(BX,0x3f4040,g*1.2,-.5,z,0,0,g*.72,.5,3.7,6);for(const d of[-2,0,2])Q.add(CY,CO.br,g*2.1,-2.5,z+d,1.571,0,0,.55,.1,.55).add(CY,CO.br,0,.9,z+d,1.571,0,0,.77,.1,.77)}Q.add(BX,0x3b3c3c,0,2.9,z+(z<-10?2:z>0?-2:0),0,0,0,2.1,2.8,2.6);for(let i=0;i<4;i++)Q.add(BX,CO.br,-1.5+i,-1.9,z+3.2,0,0,0,.5,.5,.25)}
    for(const[z,g]of[[11.5,-1],[11.5,1],[22.5,-1],[22.5,1]]){const x=g*2;Q.add(CY,CO.pipe,x,-1.5,z-2,1.571,0,0,.85,3.6,.85).add(CY,CO.pipe,x+g*.9,-2,z-1.6,1.571,0,0,.5,2.8,.5).add(BX,CO.mach,x,-1.8,z+2,0,0,0,2.2,2.1,2).add(CY,CO.dark,x,-1.8,z+3.1,1.571,0,0,.85,.3,.85).add(CY,0x7a7c76,x,.6,z,1.571,0,0,.45,4.4,.45)}
    for(const g of[-1,1])Q.add(CY,0x9a968a,g*2,-2.35,38,1.571,0,0,.17,29,.17);
    // 彈藥架、住艙吊床與鐵櫃、管線
    for(const[a,b]of[[-45,-35],[30,42]])for(let z=a;z<b;z+=1.1)for(const g of[-1,1])for(let k=0;k<3;k++){const x=g*(.6+k*.75);if(Math.abs(x)>w(z,-2.4)-.4)continue;for(const y of[-2.9,-2.45,-2,-.8,-.35])Q.add(CY,k%2?CO.br:0x6c6a5c,x,y,z,1.571,0,0,.12,.85,.12);Q.add(BX,CO.fr,x+g*.37,-1.6,z,0,0,0,.05,2.8,.05)}
    for(let i=0;i<150;i++){const f=R()<.6,z=f?-54+R()*30:29+R()*25,y=f&&R()<.5?4.3:1.62,W=w(z,y+.8)-.6;if(W<.7)continue;const x=(R()-.5)*2*W,k=R();if(k<.5)for(const h of[.5,1.25])Q.add(BX,CO.cv,x,y+h,z,0,0,0,.6,.09,1.7);else if(k<.8)Q.add(BX,0x6a6f66,x,y+.85,z,0,R()*3,0,.45,1.7,.45);else Q.add(BX,0x5b4a33,x,y+.3,z,0,R()*3,0,1.1,.55,.6)}
    for(const[y,n,a,b]of[[4,5,-22,57],[6.2,4,-54,-22],[1.35,4,-54,-24],[1.35,4,28,54]])for(let k=0;k<n;k++)for(let z=a;z<b-1;z+=8){const W=Math.min(w(z,y-.3),w(Math.min(z+8,b),y-.3))-.4,L=Math.min(8,b-z);if(W<.5)continue;Q.add(CY,k%2?CO.pipe:CO.br,(k/(n-1)-.5)*2*W,y-.1-R()*.15,z+L/2,1.571,0,0,.05+R()*.05,L,.05+R()*.05)}
    const g0=new THREE.BufferGeometry();g0.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g0.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g0.computeVertexNormals();const geo=mergeGeometries([g0,Q.geo()],false);geo.computeBoundingSphere();
    const L=VCB();for(let z=-52;z<56;z+=4)for(const y of z<-24?[3.9,6.1]:[3.9])L.add(BX,0xffffff,z>-24&&z<28?2.6:0,y,z+R(),0,0,0,.3,.07,.5);const lmp=L.geo();
    st.tri=geo.attributes.position.count/3;st.ms=performance.now()-t0;return C={geo,lmp,dk:DK.map(d=>[d[0],d[1]]).filter((d,i,a)=>a.findIndex(q=>q[0]===d[0])===i),top:6.45,s:.42,wire:46,pl:0}}
  // 開演前：火場、飛出的鋼板
  function plan(S,P){cfg();const rec=P.rec,R=SKrng((rec.seed|0)+9);P.pkS=[];P.wnd=[];P.wM=[];P.fireR=[];if(!VW.on)for(const f of S.fires.slice(-3))P.fireR.push([f.p.x,Math.max(5,f.p.y),f.p.z,0,.5]);
    for(const e of rec.ev){if(e.type==='hit'&&/bomb|agm/.test(e.w)&&P.fireR.length<7)P.fireR.push([e.lp[0]*.6,5.2,e.lp[2],e.t,.42]);if(e.type==='mag'){const z=e.lp[2],D=S.dk?1:1;
        for(let i=0;i<14;i++)skFly(S,P,{te:e.t+.1+i*.05,p:[(R()-.5)*7,5,z+(R()-.5)*11],v:[(R()-.5)*26,16+R()*26*D,(R()-.5)*20],ax:[R()-.5,R()-.5,R()-.5],w:3+R()*6,sz:[.8+R()*2.4,.14,.8+R()*2],mat:SKFM.steel});
        for(let i=0;i<4;i++)P.fireR.push([(R()-.5)*5,4.6,z+(R()-.5)*16,e.t+i*.3,.6])}
      if(e.type==='split')for(let i=0;i<2;i++)P.fireR.push([(R()-.5)*4,3.6,e.z+(i?3:-3),e.t+.5,.34])}}
  function events(S,P,E){const add=(t,fn)=>E.push({t:Math.max(0,P.edit.inv(t)),fn});const R=SKrng((P.seed|0)+3);
    for(const e of P.rec.ev)if(e.type==='mag')for(let i=0;i<3;i++){const z=e.lp[2]+(R()-.5)*14,t=e.t+.35+i*.5,r=11+R()*8;add(t,()=>{const w=CVI.toW(P,t,(R()-.5)*5,4,z,v1);if(w&&w.y>.5&&!SINKCIN.rep)boom(w.clone(),r,1)})}
    for(const o of P.fly||[])add(o.te+o.th,()=>{if(SINKCIN.rep||!S.root.visible&&!SPHR.g)return;S.root.localToWorld(v1.set(o.p[0]+o.v[0]*o.th,0,o.p[2]+o.v[2]*o.th));v1.y=0;splash(v1,5)})}
  // 殉爆：火球、濃黑煙柱、舷側水柱（規模依驅逐艦的彈藥量，不用大和的蕈狀雲）
  function mag(S,P,e){if(SINKCIN.rep)return;const z=e.lp[2],q=SKrk(),w=CVI.toW(P,e.t,0,3,z,v1);if(!w)return;const p=w.clone();boom(p,e.id==='BO2'?38:46,1);boom(v2.copy(p).setY(p.y+13).clone(),30,1);skSmokeCol(p,7.5,Math.round(16*q));debris(p,null,Math.round(26*q),46);for(const g of[-1,1]){const u=CVI.toW(P,e.t,g*6,0,z,v2);if(u){u.y=0;splash(u,24)}}beepBoom(240,cam.position.distanceTo(p));SPH.imp&&SPH.imp()}
  return{cfg,plan,events,mag,st}})();
Object.assign(window.__G,{DDI});
/*==DDI_END==*/
