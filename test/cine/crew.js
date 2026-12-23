// 船員落水：node test/cine/crew.js <情境> [--all]　每個船員鏡頭取 3 格 → out/crew/<情境>_*.jpg；檢查鏡頭、拖曳一致、頁面錯誤
const {open}=require('../lib');const fs=require('fs'),path=require('path');const OUT=path.join(__dirname,'../../out/crew');fs.mkdirSync(OUT,{recursive:true});
const argv=process.argv.slice(2),KEYS={hist:'ten',bow2:'bow',mag2:'mag'},Q=process.env.Q;const T=process.env.T?process.env.T.split(',').map(Number):null;
const raf=(p,n=2)=>p.evaluate(n=>new Promise(r=>{const f=()=>--n<0?r():requestAnimationFrame(f);f()}),n);
(async()=>{const {b,p,errs}=await open({viewport:{width:844,height:390}});p.on('console',m=>{if(/warn/.test(m.type())&&!/GPU stall|GL Driver/.test(m.text()))console.log('WARN',m.text().slice(0,300))});await p.waitForFunction(()=>window.__G&&__G.PARTS&&__G.YM.bb.lods,null,{timeout:120000});
 if(Q!=null)await p.evaluate(q=>__G.setLook({q:+q}),Q).catch(e=>console.log('setLook',e.message));
 await p.evaluate(()=>{__G.vwOpen('menu','bb')});await p.waitForFunction(()=>__G.VW.rdy,null,{timeout:120000});await p.evaluate(()=>new Promise(r=>{window.__YWK.load(()=>r());setTimeout(r,60000)}));
 for(const k of argv.length?argv:['hist']){await p.evaluate(k=>__G.vwSink(k),KEYS[k]||k);await p.waitForFunction(()=>__G.SINKCIN.active,null,{timeout:120000});
  const I=await p.evaluate(()=>{const C=__G.SINKCIN,P=C.P;C.playing=false;const c=P.rec.crew;return {err:P.rec.crewErr,dur:P.dur,tAb:c&&c.tAb,stat:c&&c.stat,win:c&&c.win.map(w=>({nm:w.nm,i:w.i,t0:w.t0,t1:w.t1,f0:P.edit.inv(w.t0),f1:P.edit.inv(w.t1),sc:+w.sc.toFixed(1)})),shots:P.shots.map(s=>[+s[0].toFixed(1),s[1]]),cams:C.cams.map(c=>c.name)}});console.log(k,JSON.stringify(I));
  const L=T?T.map(t=>['t',t]):I.win.concat(I.shots.some(s=>s[1]==="救援")?[{nm:"救援",f0:I.dur-11.5,f1:I.dur-.3}]:[]).flatMap(w=>(process.env.U||".15,.5,.9").split(",").map(Number).map(u=>[w.nm,w.f0+(w.f1-w.f0)*u]));let n=0;
  for(const [nm,t] of L){await p.evaluate(t=>{const C=__G.SINKCIN;C.cam=0;C.free=null;C.seek(t)},t);await raf(p,3);const s=await p.evaluate(()=>({n:__CREW.n,ms:+__CREW.ms.toFixed(2),e:__CREW.err,cp:__G.cam.position.toArray().map(v=>+v.toFixed(1))}));const f=path.join(OUT,`${k}_${String(n++).padStart(2,'0')}.jpg`);await p.screenshot({path:f,type:'jpeg',quality:88});console.log(' ',nm,t.toFixed(1),JSON.stringify(s))}
  await p.evaluate(()=>__G.SINKCIN.skip());await p.waitForTimeout(300)}
 console.log(errs.length?'頁面錯誤 '+errs.slice(0,4).join(' | '):'頁面錯誤 0');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
