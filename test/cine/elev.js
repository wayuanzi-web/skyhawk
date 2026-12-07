// 艦首細節第三輪：主砲／副砲仰角近景（砲衣根部、砲管與砲塔頂是否穿模）。機位 tools/cine/shots_elev.json（船座標），每個仰角一張 <id>_<deg>.png
// 用法：node test/cine/elev.js [輸出資料夾=out/elev] [E1 E3 ...]；環境變數 SHOTS=其他 json
const {boot,save}=require('./boot');const fs=require('fs'),path=require('path');
const cfg=JSON.parse(fs.readFileSync(process.env.SHOTS||path.join(__dirname,'../../tools/cine/shots_elev.json'),'utf8'));
const OUT=process.argv[2]||'out/elev',want=process.argv.slice(3);fs.mkdirSync(OUT,{recursive:true});
(async()=>{const t0=Date.now();const {b,p,errs}=await boot();
  for(const s of cfg.shots.filter(s=>!want.length||want.includes(s.id)))for(const deg of (s.els||cfg.els)){const [W,H]=s.size||cfg.size;
    const st=await p.evaluate(([s,deg,seaT])=>{const C=__CINE,G=__G,S=G.YM.bb;C.seaT=seaT||100;C.setFrame(S);const cp=C.toW(s.p);C.freeze({playerAt:cp.clone().add(new G.THREE.Vector3(0,2500,0))});
      const el=deg*Math.PI/180;let n=0;for(const z of S.zones)if((z.kind==='main'||z.kind==='sec')&&z.guns){z.el=el;for(const g of z.guns){g.rotation.x=el;n++}}
      const ci=C.setCam(s);G.updWorld(1e-5);C.setCam(s);const lod=C.setLod(s.lod,ci.d);return {lod,n}},[s,deg,cfg.seaT]);
    await p.evaluate(()=>__CINE.raf());
    const r=await p.evaluate(([s,W,H])=>{const C=__CINE;const d=C.setCam(s).d;C.setLod(s.lod,d);const img=C.beauty(W,H);C.restore();return {img}},[s,W,H]);
    save(r.img,`${OUT}/${s.id}_${deg}.png`);console.log(s.id,deg+'°','lod',st.lod,'guns',st.n,((Date.now()-t0)/1000).toFixed(0)+'s')}
  await p.evaluate(()=>{for(const z of __G.YM.bb.zones)if(z.guns){z.el=0;for(const g of z.guns)g.rotation.x=0}});
  console.log(errs.length?'錯誤：'+errs.slice(0,5).join(' | '):'no errors');await b.close()})();
