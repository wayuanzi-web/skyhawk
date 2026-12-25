// 擊沉大和：換目標按鈕可見、不重疊；依序切換前方的艦（魚叉鎖定跟著換）與敵機
const {open}=require('./lib');(async()=>{
const {b,p,errs}=await open({viewport:{width:844,height:390},hasTouch:true,isMobile:true});await p.waitForFunction(()=>window.__G&&__G.PARTS,{timeout:30000});
await p.waitForFunction(()=>__G.YM.bb.lods,{timeout:30000});await p.waitForTimeout(800);await p.tap('#mYamato');await p.waitForTimeout(300);await p.tap('#ybGo');{const t0=Date.now();while(Date.now()-t0<30000&&!await p.evaluate(()=>document.getElementById('bTgt').getBoundingClientRect().width>0))await p.waitForTimeout(250);console.log('按鈕出現 '+(Date.now()-t0)+' ms')}await p.waitForTimeout(300);
const ui=await p.evaluate(()=>{const ids=['bTgt','bHpn','bMsl','bBomb','bFlr','bBrake','bFire','bView','bMcam','bGear','bFlap','bHook','bAT','bPause'];const R=ids.map(i=>{const b=document.getElementById(i).getBoundingClientRect();return [i,b.x,b.y,b.width,b.height]}).filter(r=>r[3]>0);const ov=[];for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const a=R[i],c=R[j];if(a[1]<c[1]+c[3]&&c[1]<a[1]+a[3]&&a[2]<c[2]+c[4]&&c[2]<a[2]+a[4])ov.push(a[0]+'/'+c[0])}
  const t=document.getElementById('bTgt').getBoundingClientRect(),el=document.elementFromPoint(t.x+t.width/2,t.y+t.height/2);return {ov,vis:t.width>0,top:el&&el.id==='bTgt',y:Math.round(t.y)}});
console.log('ui',JSON.stringify(ui));
const r=await p.evaluate(()=>{const G=__G,P=G.P,Y=G.YM,T=P.pos.constructor;G.M.paused=true;
  // 艦隊中心後方 9 km、對準大和
  const S=Y.bb;P.pos.copy(S.pos).add(new T(0,800,9000));P.vel.set(0,0,-220);P.q.setFromUnitVectors(new T(0,0,-1),S.pos.clone().sub(P.pos).normalize());P.aim.copy(S.pos).sub(P.pos).normalize();
  for(let i=0;i<15;i++){P.aim.copy(S.pos).sub(P.pos).normalize();G.run(.1);if(!G.M.paused)G.M.paused=true}
  const seq=[];for(let k=0;k<6;k++){G.nextTarget();for(let i=0;i<12;i++){P.aim.copy(S.pos).sub(P.pos).normalize();G.run(.1);if(!G.M.paused)G.M.paused=true}seq.push({pin:Y.pin&&Y.pin.sh,lock:Y.lockS&&Y.lockS.sh,ok:Y.lockOk,air:G.LOCK.pin?'air':null})}
  return {seq,ships:Y.ships.filter(s=>s.alive).length}});
console.log('cycle',JSON.stringify(r));
const sh=r.seq.filter(s=>s.pin).map(s=>s.pin);const ok=ui.vis&&ui.top&&!ui.ov.length&&new Set(sh).size>=2&&r.seq.every(s=>!s.pin||s.pin===s.lock);
console.log(ok?'通過':'失敗');console.log(errs.join('|')||'no errors');await b.close();process.exit(ok&&!errs.length?0:1)})();
