// 共用：開遊戲（1280x720、精緻畫質）、注入 cinelib、開大和任務並暫停、等近景網格載入
const {open}=require('../lib');const path=require('path'),fs=require('fs');
exports.boot=async(o={})=>{const W=o.w||1280,H=o.h||720;const r=await open({viewport:{width:W,height:H},deviceScaleFactor:1});const {p}=r;
  await p.waitForFunction(()=>window.__G&&__G.PARTS&&__G.YM.bb.lods,null,{timeout:180000});
  await p.addScriptTag({path:path.join(__dirname,'cinelib.js')});
  await p.evaluate(()=>{const G=__G;G.setLook(2);G.start('yamato');G.M.paused=true});
  await p.waitForFunction(()=>__G.YM.bb.cineOK,null,{timeout:180000}).catch(()=>console.log('警告：近景網格沒有載入'));
  await p.evaluate(()=>{__G.M.paused=true});return r};
exports.save=(url,file)=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,Buffer.from(url.split(',')[1],'base64'))};
