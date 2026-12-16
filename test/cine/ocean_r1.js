// 整合檢查（需要已合併 R1 的 SINK_PHYS 區塊；沒有就直接結束）：模型庫 → 大和 → R1 的物理沉沒情境 → 在剪輯時間軸上取樣截圖，看 R2 的海水與特效在 R1 的錄製與鏡頭下的樣子。
// 用法：node test/cine/ocean_r1.js [輸出=out/ocean/r1] [ten bow stern2 …]；之後 python3 tools/ocean/sheet.py <輸出> 4
const {open}=require('../lib');const fs=require('fs'),path=require('path');
const OUT=process.argv[2]||'out/ocean/r1',want=process.argv.slice(3);fs.mkdirSync(OUT,{recursive:true});
const raf=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
(async()=>{const {b,p,errs}=await open({viewport:{width:844,height:390}});await p.waitForFunction(()=>window.__G&&__G.PARTS&&__G.YM.bb.lods,null,{timeout:180000});
  if(!(await p.evaluate(()=>!!window.SINK_FX&&/SINK_PHYS_BEGIN/.test(document.documentElement.innerHTML)))){console.log('這個版本沒有 R1 的 SINK_PHYS 區塊，略過');await b.close();return}
  await p.evaluate(()=>{__G.vwOpen('menu','bb')});await p.waitForFunction(()=>__G.VW.rdy,null,{timeout:120000}).catch(()=>{});
  await p.evaluate(()=>new Promise(r=>{window.__YWK.load(()=>r());setTimeout(r,60000)}));
  for(const key of (want.length?want:['ten'])){
    await p.evaluate(k=>{__G.SINKCIN.mode='full';__G.vwSink(k)},key);await p.waitForFunction(()=>__G.SINKCIN.active&&__G.SINKCIN.P&&__G.SINKCIN.P.rec,null,{timeout:180000});
    const info=await p.evaluate(()=>{const C=__G.SINKCIN,P=C.P;C.playing=false;return {dur:P.dur,ev:P.rec.ev.filter(e=>/hit|crackStart|split|breakDone|mag|capsize|impact|submerged|turretOff/.test(e.type)).map(e=>({type:e.type,f:+P.edit.inv(e.t).toFixed(2)}))}});
    // 取樣：均勻 10 格＋每種關鍵事件第一次發生後 1.2 與 3.5 秒
    const T=new Set();for(let i=1;i<=10;i++)T.add(+(info.dur*i/10.5).toFixed(1));const seen={};for(const e of info.ev){if(seen[e.type])continue;seen[e.type]=1;for(const d of [1.2,3.5])if(e.f+d<info.dur)T.add(+(e.f+d).toFixed(1))}
    const ts=[...T].sort((a,b)=>a-b);let i=0;const st=[];
    for(const t of ts){i++;await p.evaluate(t=>__G.SINKCIN.seek(t),t);await raf(p);await p.evaluate(t=>__G.SINKCIN.seek(t),t);await raf(p);await raf(p);
      const s=await p.evaluate(()=>{const O=__OCEAN,R=O._.R;return {T:+O.T.toFixed(1),on:O.on,tier:O.tier,spr:R&&R.spr.hi,fxp:R&&R.fxp.hi}});st.push(Object.assign({t},s));
      await p.screenshot({path:path.join(OUT,`${key}_${String(i).padStart(2,'0')}_${t}_edit.png`),clip:{x:0,y:40,width:844,height:310}})}
    console.log(key,JSON.stringify(info.ev.slice(0,14)),JSON.stringify(st));await p.evaluate(()=>__G.SINKCIN.skip());await p.waitForTimeout(600);
    const after=await p.evaluate(()=>new Promise(r=>{let n=0;const f=()=>{if(++n>40)r({on:__OCEAN.on});else requestAnimationFrame(f)};f()}));console.log(key,'過場結束後 OCEAN.on =',after.on)}
  console.log(errs.length?'頁面錯誤 '+errs.length+'\n'+errs.slice(0,10).join('\n'):'頁面錯誤 0');await b.close();process.exit(errs.length?1:0)})().catch(e=>{console.error(e);process.exit(1)});
