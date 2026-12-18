// B1 艦橋玻璃窗：近景／遊戲機位 × 光照預設（白天 day／黃昏 dusk／電影 cine），輸出 <id>_<look>.png；WRECK=1 另拍殘骸（yamato_wreck.glb）同機位 <id>_<look>_wk.png
// 用法：node test/cine/glass.js [輸出資料夾] [G1 G9 ...]；SHOTS＝其他 json；LOOKS＝day,dusk；PAGE＝index_p.html（套 out/index_suggest.diff）
const {boot,save}=require('./boot');const fs=require('fs'),path=require('path');
const cfg=JSON.parse(fs.readFileSync(process.env.SHOTS||path.join(__dirname,'../../tools/cine/shots_glass.json'),'utf8'));
const OUT=process.argv[2]||'out/glass',want=process.argv.slice(3);fs.mkdirSync(OUT,{recursive:true});
const LOOKS=(process.env.LOOKS||cfg.looks.join(',')).split(',');
(async()=>{const t0=Date.now();const {b,p,errs}=await boot();if(process.env.FLAGW)await p.evaluate(w=>{const v=w.split(',').map(Number);if(__G.FLAG)__G.FLAG.fixL=new __G.THREE.Vector3(v[0],v[1],v[2])},process.env.FLAGW);   // 審核輪：旗幟截圖用固定艦體局部視風（例 2,0,13＝順艦速往艦艉、略偏右舷）
const [W,H]=cfg.size;const info={};
  const shoot=async(s,lk,suf='')=>{
    await p.evaluate(([s,lk,seaT])=>{const C=__CINE,G=__G,S=G.YM.bb;C.seaT=seaT;C.setFrame(S);G.CINE.pin={name:lk};const cp=C.toW(s.p);C.freeze({playerAt:cp.clone().add(new G.THREE.Vector3(0,2500,0))});const ci=C.setCam(s);G.updWorld(1e-5);C.setCam(s);C.setLod(s.lod,ci.d)},[s,lk,cfg.seaT]);
    await p.evaluate(()=>__CINE.raf());
    const r=await p.evaluate(([s,W,H,wk])=>{const C=__CINE,G=__G,S=G.YM.bb;const d=C.setCam(s).d;C.setLod(s.lod,d);
      if(wk&&window.__WKR){for(const o of S.lods)if(o)o.visible=false;__WKR.visible=true}
      G.renderer.info.autoReset=false;G.renderer.info.reset();const img=C.beauty(W,H);const inf={calls:G.renderer.info.render.calls,tris:G.renderer.info.render.triangles};G.renderer.info.autoReset=true;
      if(wk&&window.__WKR)__WKR.visible=false;C.restore();return {img,inf}},[s,W,H,!!suf]);
    save(r.img,`${OUT}/${s.id}_${lk}${suf}.png`);info[`${s.id}_${lk}${suf}`]=r.inf;console.log(s.id,lk+suf,JSON.stringify(r.inf),((Date.now()-t0)/1000).toFixed(0)+'s')};
  const list=cfg.shots.filter(s=>!want.length||want.includes(s.id));
  for(const lk of LOOKS)for(const s of list)await shoot(s,lk);
  if(process.env.WRECK){
    const ok=await p.evaluate(()=>new Promise(res=>{const S=__G.YM.bb;__YWK.load(r=>{const g=r.clone(true);g.visible=false;S.tilt.add(g);window.__WKR=g;res(true)});setTimeout(()=>res(false),120000)}));
    console.log('wreck loaded',ok);
    if(ok)for(const lk of LOOKS)for(const s of list.filter(s=>s.lod==='cine'))await shoot(s,lk,'_wk');}
  // 燈：停電（ymLamp(0)）一張，只在有 diff 的頁面
  const hasLamp=await p.evaluate(()=>!!__G.ymLamp);
  if(hasLamp&&list.some(s=>s.id==='G9')){await p.evaluate(()=>__G.ymLamp(0));await shoot(list.find(s=>s.id==='G9'),'dusk','_off');await p.evaluate(()=>__G.ymLamp(1))}
  const gl=await p.evaluate(()=>{const o={glassW:0,glassLamp:0,transparent:null,q:__G.LOOK?__G.LOOK.q:null};__G.YM.bb.tilt.traverse(m=>{if(m.isMesh&&m.material){if(m.material.name==='glassW'){o.glassW++;o.transparent=m.material.transparent;o.opacity=m.material.opacity}if(m.material.name==='glassLamp'){o.glassLamp++;o.emi=m.material.emissiveIntensity}}});return o});
  info.glass=gl;fs.writeFileSync(`${OUT}/info.json`,JSON.stringify(info,null,1));console.log('glass',JSON.stringify(gl));
  console.log(errs.length?'錯誤：'+errs.slice(0,5).join(' | '):'no errors');await b.close()})();
