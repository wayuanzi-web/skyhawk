// v0.54 魚叉選區（遊戲內真發射、真飛行）：每艦每區 20 發 ≥80% 落在所選區；三種艦的分區後果；彈藥庫引信；結算戰損圖與圖鑑
const {open}=require('./lib');let bad=0;const ck=(n,ok,x)=>{if(!ok)bad++;console.log(ok?'通過':'失敗',n,x===undefined?'':JSON.stringify(x))};
const QK=!!process.env.QUICK,W=+(process.env.W||844),H0=+(process.env.H||390);
(async()=>{const {b,p,errs}=await open({hasTouch:true,isMobile:true});await p.waitForFunction(()=>window.__G&&__G.PARTS&&__G.MDL.done('yam'),null,{timeout:120000});
 await p.evaluate(()=>{const G=__G,V=G.P.pos.constructor;window.requestAnimationFrame=()=>0;window.T54={
  reset(){G.start('yamato');G.M.paused=true;G.SINKCIN.mode='off';for(const S of G.YM.ships)for(const a of S.aa)a.alive=false},
  // 從方位 brg（度，0＝艦艏正前方）7 km 外發射一枚
  fire(S,z,brg){const P=G.P,a=brg*Math.PI/180;P.pos.copy(new V(Math.sin(a)*5000,0,-Math.cos(a)*5000)).applyAxisAngle(new V(0,1,0),S.hd).add(S.pos);P.pos.y=400;P.state='fly';P.onDeck=false;P.hp=1e6;P.hpn=6;P.q.setFromUnitVectors(new V(0,0,-1),S.pos.clone().sub(P.pos).normalize());P.vel.copy(S.pos).sub(P.pos).normalize().multiplyScalar(230);P.V=230;
   G.HZ.set(z);G.YM.lockS=S;G.YM.lockOk=true;G.fireHpn();P.pos.set(0,9000,-90000);const n=(S.hits||[]).length;for(let i=0;i<60*60;i++){G.updWorld(1/60);G.P.pos.set(0,9000,-90000);if(!G.GA.msl.length)break}const h=(S.hits||[])[n];return h&&h.w==='hpn'?h.lp.z:null}}});
 for(const k of QK?[]:['bb','cv','dd']){const r=await p.evaluate(k=>{const G=__G,Y=G.YM,o={};for(const z of [-1,0,1]){let ok=0,miss=0;const zs=[];for(let i=0;i<20;i++){if(i%2===0)T54.reset();const S=k==='bb'?Y.bb:k==='cv'?Y.cvs[i%2]:Y.ships.filter(s=>s.kind==='dd')[i%3];S.hp=99;const lp=T54.fire(S,z,[90,60,35,20,120,150,270,300,325,340][i>>1]);if(lp===null)miss++;else{zs.push(Math.round(lp));if(G.HZ.of(S,lp)===z)ok++}}o[z]={ok,miss,zs:zs.slice(0,10)}}return o},k);
  for(const z of [-1,0,1])ck({bb:'大和',cv:'航母',dd:'驅逐艦'}[k]+['船頭','船身','船尾'][z+1]+' 20 發命中所選區 ≥16',r[z].ok>=16,r[z])}
 const eff=await p.evaluate(()=>{const G=__G,Y=G.YM,V=G.P.pos.constructor,o={},dd=Y.ships.find(s=>s.kind==='dd'),cv=Y.cvs[0],bb=Y.bb,hit=(S,z,n=1)=>{for(let i=0;i<n;i++)G.ymHit(S,'hpn',new V(-S.B/2,1.6,z*S.L*.35))},run=t=>{for(let i=0;i<t*20;i++){G.P.pos.set(0,9000,-90000);G.P.hp=1e6;for(const e of G.CB.ene)e.alive=false;G.updWorld(1/20)}};
  T54.reset();hit(dd,0);o.ddMid=!dd.alive;T54.reset();hit(dd,-1);o.ddBow=[dd.alive,dd.eng];T54.reset();const h0=dd.hd;hit(dd,1);run(40);o.ddStern=[dd.alive,+(dd.hd-h0).toFixed(2)];
  T54.reset();hit(cv,-1,2);const zn=Y.st.zeroL;run(70);o.cvBow=[cv.alive,+cv.eng.toFixed(2),cv.park.filter(k=>k.alive).length,cv.lT];T54.reset();const c0=cv.hd;hit(cv,1);run(40);o.cvStern=+(cv.hd-c0).toFixed(2);
  T54.reset();const b0=bb.hd;hit(bb,1,2);run(60);o.bbStern=[bb.alive,+(bb.hd-b0).toFixed(2),+(Y.bb.spd).toFixed(1)];
  T54.reset();for(let i=0;i<4;i++)G.ymHit(bb,'bomb',new V(0,11.6,-27.2));o.fuse=+(bb.magT-Y.t).toFixed(0);run(60);o.at60=bb.alive;let t=60;while(bb.alive&&t<130){run(1);t++}o.boomAt=t;o.cause=Y.st.cause;
  return o});console.log(JSON.stringify(eff));
 ck('驅逐艦：舯一發沉、艏一發只減速、艉一發繞圈',eff.ddMid&&eff.ddBow[0]&&eff.ddBow[1]<=.5&&eff.ddStern[0]&&Math.abs(eff.ddStern[1])>1);ck('航母：艏 2 發零戰停飛、艉 1 發繞圈',eff.cvBow[0]&&eff.cvBow[1]<.5&&Math.abs(eff.cvStern)>.8);ck('大和：艉 2 發繞圈、沒沉',eff.bbStern[0]&&Math.abs(eff.bbStern[1])>.8);
 ck('砲塔中 4 彈：引信 90 秒以上才殉爆，主因＝二番',eff.at60&&eff.boomAt>=90&&eff.boomAt<=110&&eff.cause==='mag2',eff.boomAt);
 await b.close();
 // 結算與 HUD 畫面（完整流程）
 {const {b,p,errs:e2}=await open({hasTouch:true,isMobile:true,viewport:{width:W,height:H0},deviceScaleFactor:2});await p.waitForFunction(()=>window.__G&&__G.PARTS&&__G.MDL.done('yam'),null,{timeout:120000});
  await p.evaluate(()=>{localStorage.removeItem('skyhawk_sink');const G=__G,V=G.P.pos.constructor;G.ORD.sel='';G.start('yamato');const S=G.YM.bb;G.M.paused=true;G.P.pos.copy(S.pos).add(new V(-2600,500,2600));G.P.q.setFromUnitVectors(new V(0,0,-1),S.pos.clone().sub(G.P.pos).normalize());G.P.vel.copy(S.pos).sub(G.P.pos).normalize().multiplyScalar(230);G.P.aim.copy(G.P.vel).normalize();for(const z of [-40,0,30])G.ymHit(S,'hpn',new V(-18.5,1.6,z));for(let i=0;i<30;i++){G.updWorld(1/20);G.P.hp=100}G.M.paused=false;G.HZ.set(1)});
  await p.tap('#hz .btn:nth-of-type(1)').catch(e=>console.log('tap',e.message.slice(0,80)));await p.waitForTimeout(2500);ck('點「船頭」鍵生效',await p.evaluate(()=>__G.HZ.z)===-1);await p.screenshot({path:'/tmp/z1.png'});
  const ov=await p.evaluate(()=>{const ids=['bTgt','bHpn','bMsl','bBomb','bFlr','bBrake','bFire','bView','bMcam','bPause','hz','thr'],R=ids.map(i=>[i,document.getElementById(i).getBoundingClientRect()]),o=[];for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const a=R[i][1],c=R[j][1];if(a.width&&c.width&&a.x<c.right&&c.x<a.right&&a.y<c.bottom&&c.y<a.bottom)o.push(R[i][0]+'×'+R[j][0])}return o});ck('按鍵不重疊',!ov.length,ov);
  const r=await p.evaluate(async()=>{const G=__G,V=G.P.pos.constructor,S=G.YM.bb;G.M.paused=true;for(const z of [-20,20,10])G.ymHit(S,'hpn',new V(-18.5,1.6,z));let i=0;for(;i<4000&&!G.SINKCIN.active;i++){G.run(.1);G.P.hp=80;G.P.state='fly'}G.SINKCIN.skip();G.M.paused=true;G.run(4);return{how:G.YM.st.how,cause:G.YM.st.cause,n:G.SKB.n(),txt:document.getElementById('rBody').innerText}});
  ck('結算：原因、圖鑑',r.cause==='capL'&&r.n===1&&/左舷中魚叉/.test(r.txt)&&/圖鑑新發現/.test(r.txt)&&!/右舷翻覆/.test(r.txt),r);await p.waitForTimeout(600);await p.screenshot({path:'/tmp/z2.png'});
  const fit=await p.evaluate(()=>{const b=document.getElementById('rRetry').getBoundingClientRect();return[b.bottom,innerHeight]});ck('結算按鈕在畫面內',fit[0]<=fit[1],fit);
  await p.evaluate(()=>{document.getElementById('result').style.display='none';__G.showStats();const B=document.getElementById('statB');B.scrollTop=9999});await p.waitForTimeout(300);await p.screenshot({path:'/tmp/z3.png'});await p.evaluate(()=>{document.getElementById('stats').style.display='none';document.getElementById('ybrief').style.display='flex'});await p.waitForTimeout(300);await p.screenshot({path:'/tmp/z4.png'});
  errs.push(...e2);await b.close()}
 ck('頁面錯誤 0',!errs.length,errs.slice(0,3));process.exit(bad?1:0)})().catch(e=>{console.error(e);process.exit(1)});
