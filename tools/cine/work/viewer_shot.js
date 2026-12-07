// 檢視頁自測：file:// 開 out/viewer/index.html，各模式截圖、檢查頁面錯誤
const {chromium}=require('playwright');const path=require('path');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const p=await b.newPage({viewport:{width:1280,height:720}});const errs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await p.goto('file://'+path.resolve('out/viewer/index.html'));await p.waitForFunction(()=>window.__V&&window.__V.ships.new&&window.__V.ships.old&&!document.getElementById('load'),null,{timeout:120000});
  const shots=[['new','side'],['ghost','side'],['both','bow'],['new','photo'],['ghost','bridge'],['new','top']];
  for(const [m,v] of shots){await p.evaluate(([m,v])=>{__V.setMode(m);__V.view(v)},[m,v]);await p.waitForTimeout(1500);await p.screenshot({path:`out/viewer/shot_${m}_${v}.png`})}
  console.log(errs.length?'錯誤：'+errs.slice(0,3).join(' | '):'viewer no errors');await b.close()})();
