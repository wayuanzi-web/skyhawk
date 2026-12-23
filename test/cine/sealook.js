// 海面外觀：以 60 fps 真播放到指定秒數截圖（黃昏）；node test/cine/sealook.js <情境> t1,t2,… → out/ocean/look_*.jpg
const {open}=require('../lib');const fs=require('fs'),path=require('path');const cs=process.argv[2]||'one',TS=(process.argv[3]||'6,16,24,45,55').split(',').map(Number);(async()=>{const {b,p,errs}=await open({viewport:{width:844,height:390}});await p.waitForFunction(()=>window.__G&&__G.PARTS&&__G.YM.bb.lods&&window.__OCEAN,null,{timeout:120000});
 const rdy=async()=>{await p.waitForFunction(()=>window.__G&&__G.PARTS&&__G.YM.bb.lods&&window.__OCEAN,null,{timeout:120000});await p.evaluate(()=>{if(!__G.VW.on)__G.vwOpen('menu','bb')});await p.waitForFunction(()=>__G.VW.rdy,null,{timeout:120000})};await rdy();
 if(process.env.DAY!=='1'){await Promise.all([p.waitForNavigation({timeout:60000}).catch(()=>0),p.evaluate(()=>{const e=document.querySelector('[data-vt="1"]');e&&e.click()})]);await p.waitForTimeout(1500);await rdy()}
 await p.evaluate(()=>new Promise(r=>{window.__YWK.load(()=>r());setTimeout(r,60000)}));
 await p.evaluate(c=>{if(__OCEAN)__OCEAN.force=+('2');__G.vwSink(c)},cs);await p.waitForFunction(()=>__G.SINKCIN.active,null,{timeout:120000});
 await p.evaluate(()=>{const C=__G.SINKCIN;C.playing=false;window.__raf=window.requestAnimationFrame.bind(window)});let t=0;
 for(const T of TS){t=await p.evaluate(({t,T})=>{const C=__G.SINKCIN,P=C.P,S=P.S||__G.YM.bb;if(t===0)C.seek(0);while(t<T){t+=1/60;P.def.pose(S,P,t);P.def.fx(S,P,t,1/60,false);C.t=t}return t},{t,T});
  for(const [nm,az,el,d,fov] of [['near',1.25,.11,200,40],['wide',1.7,.24,430,42]]){
   await p.evaluate(({az,el,d,fov})=>new Promise(r=>{const C=__G.SINKCIN,S=C.P.S||__G.YM.bb,q=S.root.position,x=q.x,z=q.z,h=C.P.hd0||0,F={p:new __G.THREE.Vector3(x+Math.sin(h+az)*Math.cos(el)*d,Math.sin(el)*d,z+Math.cos(h+az)*Math.cos(el)*d),l:new __G.THREE.Vector3(x,6,z),fov};C.cams.forEach(c=>{for(const k in c)if(typeof c[k]==='function')c[k]=()=>F});C.cam=0;let n=3;const f=()=>--n<0?r():requestAnimationFrame(f);f()}),{az,el,d,fov});
   await p.screenshot({path:path.join(__dirname,`../../out/ocean/look_${cs}_${T}_${nm}.jpg`),type:'jpeg',quality:88})}
  console.log(T,JSON.stringify(await p.evaluate(()=>__OCEAN.probe())))}
 console.log('頁面錯誤',errs.length,errs[0]||'');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
