// 審核輪：模型庫「近看艦橋」預設視角截圖（白天／黃昏由 TOD 環境變數 0／1）；輸出 out/audit/vw_close_<tod>.png。用法：node test/cine/vwclose.js [輸出資料夾]
const {open}=require('../lib');const fs=require('fs');
const OUT=process.argv[2]||'out/audit';fs.mkdirSync(OUT,{recursive:true});
(async()=>{const tod=process.env.TOD||'0';const {b,p,errs}=await open({viewport:{width:1280,height:720}});
  await p.evaluate(t=>{try{localStorage.setItem('skyhawk_tod',t)}catch(e){}},tod);await p.reload();
  await p.waitForFunction(()=>window.__G&&__G.YM&&__G.YM.bb&&__G.YM.bb.lods,null,{timeout:180000});
  await p.evaluate(()=>{__G.vwOpen('home','bb');__G.vwView('close',true)});
  await p.waitForFunction(()=>__G.YM.bb.cineOK,null,{timeout:240000}).catch(()=>{});
  await p.evaluate(()=>{__G.vwView('close',true);__G.VW.fold=true});
  for(let i=0;i<40;i++)await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>r())));
  await p.screenshot({path:`${OUT}/vw_close_${tod==='1'?'dusk':'day'}.png`});
  const st=await p.evaluate(()=>({cine:__G.YM.bb.cineOK,lod:__G.VW.lod,v:__G.VW.v,o:{yw:__G.VW.o.yw,pt:__G.VW.o.pt,d:__G.VW.o.d}}));console.log(JSON.stringify(st));
  console.log(errs.length?'錯誤：'+errs.join('\n'):'no errors');await b.close();process.exit(errs.length?1:0)})();
