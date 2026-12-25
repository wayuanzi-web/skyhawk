// 擊沉大和：開局、艦隊與模型、魚叉鎖定與命中進水、炸彈／對地飛彈打上層、機砲打裝甲、防空射擊、翻覆擊沉與結算、戰績；截圖與效能
const {open}=require('./lib');(async()=>{
{const {b,p,errs}=await open({viewport:{width:667,height:375},hasTouch:true,isMobile:true});await p.waitForFunction(()=>window.__G&&__G.PARTS,{timeout:30000});await p.waitForTimeout(800);await p.tap('#mYamato');await p.waitForTimeout(300);
  console.log('brief 667',JSON.stringify(await p.evaluate(()=>['ybGo','ybBack'].map(id=>{const e=document.getElementById(id).getBoundingClientRect();const el=document.elementFromPoint(e.x+e.width/2,e.y+e.height/2);return [id,Math.round(e.bottom),innerHeight,el&&el.id===id?'ok':'BLOCK']}))));
  await p.screenshot({path:'test/yam_brief_667.png'});await p.tap('#ybGo');await p.waitForTimeout(1500);
  console.log('hud 667',JSON.stringify(await p.evaluate(()=>{const ids=['bTgt','bHpn','bMsl','bBomb','bFlr','bBrake','bFire','bView','bMcam','bGear','bFlap','bHook','bAT','bPause'];const R=ids.map(i=>{const b=document.getElementById(i).getBoundingClientRect();return [i,b.x,b.y,b.width,b.height]}).filter(r=>r[3]>0);const ov=[];for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const a=R[i],c=R[j];if(a[1]<c[1]+c[3]&&c[1]<a[1]+a[3]&&a[2]<c[2]+c[4]&&c[2]<a[2]+a[4])ov.push(a[0]+'/'+c[0])}return {overlaps:ov,tgt:getComputedStyle(document.getElementById('bTgt')).display,hpn:getComputedStyle(document.getElementById('bHpn')).display}})));
  await p.waitForTimeout(500);await p.screenshot({path:'test/yam_hud_667.png'});console.log(errs.join('|')||'no errors');await b.close()}
const {b,p,errs}=await open({viewport:{width:844,height:390},hasTouch:true,isMobile:true});await p.waitForFunction(()=>window.__G&&__G.PARTS,null,{timeout:120000});
await p.waitForFunction(()=>__G.YM.bb.lods,null,{timeout:120000});await p.waitForTimeout(800);
await p.tap('#mYamato');await p.waitForTimeout(300);await p.screenshot({path:'test/yam_brief.png'});await p.tap('#ybGo');await p.waitForTimeout(1200);
const st=await p.evaluate(()=>{const G=__G,Y=G.YM;return {mode:G.M.mode,on:Y.on,ships:Y.ships.length,hpn:G.P.hpn,bb:Y.bb.pos.toArray().map(v=>v|0),aa:Y.bb.aa.length,ha:Y.bb.ha.length,btn:getComputedStyle(document.getElementById('bHpn')).display,dist:(Y.bb.pos.distanceTo(G.P.pos)/1000).toFixed(1)}});console.log('start',JSON.stringify(st));
await p.screenshot({path:'test/yam_game_start.png'});
// 1) 魚叉：對準大和、等鎖定、發射，看命中與進水
const r1=await p.evaluate(()=>{const G=__G,P=G.P,Y=G.YM,S=Y.bb,T=P.pos.constructor;G.M.paused=true;
  P.pos.copy(S.pos).add(new T(-9000,600,0));P.vel.set(220,0,0);P.q.setFromUnitVectors(new T(0,0,-1),S.pos.clone().sub(P.pos).normalize());P.aim.copy(S.pos).sub(P.pos).normalize();
  const o=[];let f=0;for(let i=0;i<900;i++){P.aim.copy(S.pos).sub(P.pos).normalize();if(P.pos.distanceTo(S.pos)<5000){P.aim.set(0,.3,1).normalize()}G.run(.1);if(Y.lockOk&&f<2){G.fireHpn();f++;o.push('發射 t='+(i/10).toFixed(1)+' 鎖定 '+(Y.lockS&&Y.lockS.sh))}
    if(f>=2&&!G.GA.msl.some(m=>m.hq))break}
  const ms=[];return{o,hit:Y.st.hpnH,fired:Y.st.hpnF,sd:Y.st.hpnSD,flL:S.flL.toFixed(1),flR:S.flR.toFixed(1),roll:(S.roll*57.3).toFixed(1),hp:P.hp|0}});
console.log('harpoon',JSON.stringify(r1));
// 2) 炸彈：在大和正上方（跟艦同速）投彈到 T2、右舷高角砲、前部機砲群上方，看分區損傷、機砲座、起火
const r2=await p.evaluate(()=>{const G=__G,P=G.P,Y=G.YM,S=Y.bb,T=P.pos.constructor;const aa0=S.aa.filter(a=>a.alive).length,ha0=S.ha.filter(a=>a.alive).length;P.bombs=8;const o=[];
  for(const lp of [new T(0,0,-33.5),new T(0,0,-33),new T(13.5,0,12),new T(9,0,-20)]){const w=lp.clone().applyMatrix4(S.tilt.matrixWorld);P.pos.copy(w).setY(420);P.vel.copy(S.vel);P.q.setFromUnitVectors(new T(0,0,-1),new T(-Math.sin(S.hd),0,-Math.cos(S.hd)));P.bt=0;P.simT=1;G.dropBomb();
    P.pos.y=2500;P.vel.copy(S.vel).normalize().multiplyScalar(200);for(let i=0;i<200;i++){G.run(.05);if(!G.M.paused)G.M.paused=true}o.push(G.CB.res.slice(-1).map(r=>r.s).join())}
  return{res:o,bombH:Y.st.bombH,bombF:Y.st.bombF,aaKilled:aa0-S.aa.filter(a=>a.alive).length,haKilled:ha0-S.ha.filter(a=>a.alive).length,zones:S.zones.filter(z=>z.r).map(z=>z.id+':'+z.hp.toFixed(1)).join(' '),fires:S.fires.length}});
console.log('bomb',JSON.stringify(r2));
// 3) 對地飛彈鎖定大和分區
const r3=await p.evaluate(()=>{const G=__G,P=G.P,Y=G.YM,S=Y.bb,T=P.pos.constructor;P.agm=4;const z=S.zones.find(z=>z.id==='BR');
  P.pos.copy(z.u.pos).add(new T(0,2500,5200));P.vel.set(0,-60,-210);P.q.setFromUnitVectors(new T(0,0,-1),z.u.pos.clone().sub(P.pos).normalize());
  let fired=0,lk='';for(let i=0;i<400;i++){P.aim.copy(z.u.pos).sub(P.pos).normalize();P.q.setFromUnitVectors(new T(0,0,-1),P.aim);G.run(.05);if(G.GA.lock.ok&&!fired){lk=G.GA.lock.u.nm;G.fireMsl();fired=1}if(fired&&!G.GA.msl.length)break}
  return{lock:lk,agmH:Y.st.agmH,bridge:z.hp.toFixed(1)}});
console.log('agm',JSON.stringify(r3));
// 4) 機砲打舷側：沒效果；防空射擊統計（從右舷 1.5 km 平飛通過 20 秒）
const r4=await p.evaluate(()=>{const G=__G,P=G.P,Y=G.YM,S=Y.bb,T=P.pos.constructor;P.hp=100;const h0=P.hp;const side=new T(Math.cos(S.hd),0,-Math.sin(S.hd));
  P.pos.copy(S.pos).addScaledVector(side,1500).add(new T(0,300,0)).addScaledVector(S.vel.clone().normalize(),-2500);P.vel.copy(S.vel).normalize().multiplyScalar(230);P.q.setFromUnitVectors(new T(0,0,-1),P.vel.clone().normalize());
  let sh=0;for(let i=0;i<200;i++){P.aim.copy(P.vel).normalize();G.run(.1);sh=Math.max(sh,G.CB&&0)}
  return{dmg:(h0-P.hp).toFixed(1),hp:P.hp|0,state:P.state}});
console.log('flak pass (diff 0, 300 m, 1.5 km abeam, 20 s)',JSON.stringify(r4));
// 5) 擊沉：無限魚叉一路打左舷直到翻覆、結算
const r5=await p.evaluate(()=>{const G=__G,P=G.P,Y=G.YM,S=Y.bb,T=P.pos.constructor;G.WPN.mode=2;P.hp=100;P.state='fly';
  let t=0;for(let k=0;k<12&&S.alive;k++){const side=new T(-Math.cos(S.hd),0,Math.sin(S.hd));P.pos.copy(S.pos).addScaledVector(side,7000).setY(400);P.vel.copy(side).multiplyScalar(-220);P.q.setFromUnitVectors(new T(0,0,-1),side.clone().negate());P.hp=100;
    for(let i=0;i<40&&!Y.lockOk;i++){P.aim.copy(S.pos).sub(P.pos).normalize();G.run(.1)}G.fireHpn();P.vel.copy(side).multiplyScalar(220);P.q.setFromUnitVectors(new T(0,0,-1),side);
    for(let i=0;i<400&&G.GA.msl.some(m=>m.hq);i++){P.aim.copy(side);G.run(.1)}t++}
  const o={shots:t,hits:Y.st.hpnH,sd:Y.st.hpnSD,flL:S.flL|0,flR:S.flR|0,alive:S.alive,cap:S.cap,how:Y.st.how};for(let i=0;i<700&&!G.M.over;i++){P.hp=100;const C=(window.__SINK&&__SINK.SINKCIN)||G.SINKCIN;if(C&&C.active&&C.skip){o.cin=(o.cin||0)+1;C.skip()}G.run(.1)}/* 沉沒過場：跳過後才結算 */o.over=G.M.over;o.magd=S.magd;o.score=G.ST.m.yamato&&G.ST.m.yamato.best;o.clears=G.ST.m.yamato&&G.ST.m.yamato.clears;G.WPN.mode=1;return o});
console.log('sink',JSON.stringify(r5));
await p.evaluate(()=>{__G.M.paused=true});await p.waitForTimeout(500);await p.screenshot({path:'test/yam_result.png'});
console.log(errs.join('|')||'no errors');await b.close()})();
