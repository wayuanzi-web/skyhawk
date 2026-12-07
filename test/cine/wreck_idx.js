// out/index_suggest.diff 試套（index_p.html）：載入殘骸、設水位、無頁面錯誤
const {open}=require('../lib');
(async()=>{const {b,p,errs}=await open({},'index_p.html');await p.waitForFunction(()=>window.__YWK,null,{timeout:90000});
  const r=await p.evaluate(()=>new Promise(ok=>window.__YWK.load(root=>{const lv=new Array(24).fill(-1);window.__YWK.water(root,lv);let n=0,h=0,w=0;root.traverse(o=>{if(o.isMesh)n++;if(o.userData.wkHide)h++;if(/^waterSeg_/.test(o.name))w++});ok({meshes:n,hidden:h,waterSeg:w,segs:['A','B1','B2','B3','C','D'].map(s=>!!root.getObjectByName('wreck_'+s)),hinge:!!root.getObjectByName('wreck_hingeCD')})})));
  await p.waitForTimeout(1500);console.log(JSON.stringify(r));console.log(errs.length?errs.join('\n'):'no errors');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
