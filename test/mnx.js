// 換飛彈：兩架敵機各射一枚，子畫面／全畫面／按住 三種飛彈視角都能切到另一枚；按鈕可見、不重疊
const {open}=require('./lib');(async()=>{const {b,p,errs}=await open({viewport:{width:844,height:390},hasTouch:true,isMobile:true});await p.waitForFunction(()=>window.__G&&__G.PARTS,{timeout:30000});await p.waitForTimeout(1200);
await p.tap('#mArena');await p.waitForTimeout(1200);
const fire2=async()=>{await p.evaluate(()=>{const G=__G,P=G.P;G.CB.ene.forEach(e=>e.alive=false);G.spawnEne(2,'mig29');const f=P.vel.clone().normalize(),r=new P.pos.constructor(f.z,0,-f.x);G.CB.ene.filter(e=>e.alive).forEach((e,i)=>{e.pos.copy(P.pos).addScaledVector(f,7000+i*1500).addScaledVector(r,(i?1:-1)*400);e.pos.y+=150;e.vel.copy(P.vel).multiplyScalar(.9);e.flN=0})});
  let n=0;for(let k=0;k<40&&n<2;k++){await p.waitForTimeout(200);if(await p.evaluate(()=>__G.LOCK.ok)){await p.tap('#bMsl');n++;if(n<2){await p.tap('#bTgt')}}}return n};
const R={};
for(const mode of [1,2,'hold']){await p.evaluate(m=>__G.MV.set(m==='hold'?0:m),mode);const n=await fire2();await p.waitForTimeout(500);
  const cdp=mode==='hold'?await p.context().newCDPSession(p):null;
  if(cdp){const c=await p.evaluate(()=>{const e=document.getElementById('bMcam').getBoundingClientRect();return [e.x+e.width/2,e.y+e.height/2]});await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:c[0],y:c[1],id:1}]});await p.waitForTimeout(500)}
  const ui=await p.evaluate(()=>{const ids=['bMnx','bMcam','bMsl','bBomb','bFlr','bBrake','bFire','bView','bTgt'];const Rr=ids.map(i=>{const b=document.getElementById(i).getBoundingClientRect();return [i,b.x,b.y,b.width,b.height]}).filter(r=>r[3]>0&&getComputedStyle(document.getElementById(r[0])).display!=='none');const ov=[];for(let i=0;i<Rr.length;i++)for(let j=i+1;j<Rr.length;j++){const a=Rr[i],c=Rr[j];if(a[1]<c[1]+c[3]&&c[1]<a[1]+a[3]&&a[2]<c[2]+c[4]&&c[2]<a[2]+a[4])ov.push(a[0]+'/'+c[0])}
    const col=document.getElementById('col').getBoundingClientRect(),t=document.getElementById('bMnx').getBoundingClientRect();if(t.x<col.right&&col.x<t.right&&t.y<col.bottom&&col.y<t.bottom)ov.push('bMnx/col');return {vis:getComputedStyle(document.getElementById('bMnx')).display,ov}});
  const cur=()=>p.evaluate(()=>{const G=__G,L=G.myMsl(),c=G.MCAM.on?G.MCAM.m:G.MV.mode===1?G.MV.m:G.ACAM.m;return L.indexOf(c)+'/'+L.length});
  const a=await cur();if(cdp){const c=await p.evaluate(()=>{const e=document.getElementById('bMnx').getBoundingClientRect();return [e.x+e.width/2,e.y+e.height/2]});await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:(await p.evaluate(()=>{const e=document.getElementById('bMcam').getBoundingClientRect();return e.x+e.width/2})),y:(await p.evaluate(()=>{const e=document.getElementById('bMcam').getBoundingClientRect();return e.y+e.height/2})),id:1},{x:c[0],y:c[1],id:2}]})}else await p.tap('#bMnx');
  await p.waitForTimeout(300);const bb=await cur();await p.screenshot({path:`test/mnx_${mode}.png`});
  if(cdp){await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(300)}
  R[mode]={fired:n,ui,before:a,after:bb,ok:n>=2&&ui.vis==='flex'&&!ui.ov.length&&a!==bb&&!bb.startsWith('-1')};console.log(mode,JSON.stringify(R[mode]));await p.waitForTimeout(3000)}
const ok=Object.values(R).every(r=>r.ok);console.log(ok?'通過':'失敗');console.log(errs.join('|')||'no errors');await b.close();process.exit(ok&&!errs.length?0:1)})();
