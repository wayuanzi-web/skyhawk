// 正交剪影：從遊戲（暫停、開局姿態）渲染大和正側面（從右舷看，艦艏在右）與正上方（艦艏在右、左舷在上），固定 ppm（每公尺像素）
// 輸出 <out>/ortho_<lod>_side.png、ortho_<lod>_top.png（R＝船、G＝甲板，黑底）與 ortho_meta.json（比例與中心，給 tools/cine/ortho.py）
// 用法：node test/cine/ortho.js [輸出資料夾=out/ortho] [ppm=8]
const {boot,save}=require('./boot');const fs=require('fs');
const OUT=process.argv[2]||'out/ortho',PPM=+(process.argv[3]||8);fs.mkdirSync(OUT,{recursive:true});
(async()=>{const {b,p,errs}=await boot();const meta={ppm:PPM,views:{}};
  await p.evaluate(()=>{const C=__CINE,G=__G;C.setFrame(G.YM.bb);C.freeze({playerAt:C.toW([0,3000,0])})});
  for(const lod of [0,'cine']){for(const view of ['side','top']){
    const o=view==='side'?{view,ppm:PPM,w:Math.round(275*PPM),h:Math.round(75*PPM),cz:0,cy:22.5,lod,clip:false}:{view,ppm:PPM,w:Math.round(275*PPM),h:Math.round(50*PPM),cz:0,lod,clip:false};
    const r=await p.evaluate(o=>__CINE.ortho(o),o);const f=`ortho_${lod}_${view}.png`;save(r.url,`${OUT}/${f}`);
    meta.views[`${lod}_${view}`]={file:f,view,lod,ppm:r.ppm,w:r.w,h:r.h,cz:r.cz,cy:r.cy};console.log(f,r.w+'x'+r.h)}}
  fs.writeFileSync(`${OUT}/ortho_meta.json`,JSON.stringify(meta,null,1));console.log(errs.length?'錯誤：'+errs.slice(0,3).join(' | '):'no errors');await b.close()})();
