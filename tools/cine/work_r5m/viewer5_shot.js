// 檢視頁自測：file:// 開 out/viewer/index.html，各模式截圖、檢查頁面錯誤（node tools/cine/work_r5m/viewer5_shot.js）
const {chromium}=require('playwright');const path=require('path');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--allow-file-access-from-files']});
  const p=await b.newPage({viewport:{width:1280,height:720}});const errs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  const t0=Date.now();await p.goto('file:///home/claude/sk_r5m/out/viewer/index.html');await p.waitForFunction(()=>window.__V&&window.__V.ready(),null,{timeout:300000});console.log('loaded',((Date.now()-t0)/1000).toFixed(0)+'s');
  const shots=[['new','0','side',0],['ghost','0','side',0],['new','c','ancF',0],['both','c','st3',0],['new','c','cat',0],['new','c','u1',0],['new','c','mast',0],['new','c','aa',0],['new','c','bag',45],['old','c','st3',0],['new','0','top',0]];
  for(const [m,d,v,e] of shots){await p.evaluate(([m,d,v,e])=>{__V.setMode(m,d);__V.view(v);__V.setEl(e);__V.setPl(v==='cat')},[m,d,v,e]);await p.waitForTimeout(2500);await p.screenshot({path:`out/viewer/shot_${m}_${d}_${v}${e?'_'+e:''}.png`})}
  console.log(errs.length?'錯誤：'+errs.slice(0,3).join(' | '):'viewer no errors');await b.close()})();
