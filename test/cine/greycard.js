// 灰卡校色：遊戲暫停，在大和左舷舯部外 5 m 放 18% 灰（線性 .18＝sRGB 118）、白（sRGB 243）、黑（sRGB 52）三張霧面板（金屬 0、粗糙 1），
// 一組直立（法線同左舷艦體 -x）、一組正對太陽；同一光照（太陽＋半球光＋環境貼圖＋霧＋ACES）下拍照，讀各板實際 sRGB，
// 並在幾個曝光值重拍、內插出「讓直立 18% 灰＝sRGB 118」的 toneMappingExposure；同時用遮罩取樣大和灰漆（左舷受光直立面）與甲板。
// 用法：node test/cine/greycard.js [輸出資料夾=out/greycard]
const {boot,save}=require('./boot');const fs=require('fs');const OUT=process.argv[2]||'out/greycard';fs.mkdirSync(OUT,{recursive:true});
const CAM={p:[-75,26,-6],l:[-22,13,4],fov:40,lod:'auto'};
(async()=>{const {b,p,errs}=await boot();
const r=await p.evaluate(async(CAM)=>{const C=__CINE,G=__G,T=G.THREE,R=G.renderer;C.setFrame(G.YM.bb);C.freeze({playerAt:C.toW([0,3000,0])});
  const sunD=G.sun.position.clone().sub(G.sun.target.position).normalize();
  const cards=[],grp=new T.Group();G.scene.add(grp);
  const mk=(name,lin,pos,normalW)=>{const m=new T.Mesh(new T.PlaneGeometry(5,5),new T.MeshStandardMaterial({color:new T.Color().setScalar(lin),roughness:1,metalness:0,side:T.DoubleSide}));
    m.position.copy(C.toW(pos));m.lookAt(m.position.clone().add(normalW));grp.add(m);cards.push({name,lin,pos,mesh:m})};
  const nx=C.toW([-1,0,0]).sub(C.toW([0,0,0]));const ref={grey:.18,white:.896,black:.0343};
  // 直立組（y 11，貼近艦體但不重疊：x -25.5）；朝陽組在上方（y 18）
  mk('grey_v',ref.grey,[-25.5,11.5,-6],nx);mk('white_v',ref.white,[-25.5,11.5,0],nx);mk('black_v',ref.black,[-25.5,11.5,6],nx);
  mk('grey_sun',ref.grey,[-25.5,18.5,-6],sunD);mk('white_sun',ref.white,[-25.5,18.5,0],sunD);mk('black_sun',ref.black,[-25.5,18.5,6],sunD);
  const ci=C.setCam(CAM);G.updWorld(1e-5);C.setCam(CAM);C.setLod(CAM.lod,ci.d);
  const W=1280,H=720;const proj=cards.map(c=>{const v=c.mesh.position.clone().project(G.cam);return [(v.x+1)/2*W,(1-v.y)/2*H]});
  // 卡的像素半徑（5 m 板 → 取中間 40%）
  const d=cards.map(c=>c.mesh.position.distanceTo(G.cam.position));const rad=d.map(x=>Math.max(2,.2*5/(2*x*Math.tan(G.cam.fov*Math.PI/360))*H));
  const e0=R.toneMappingExposure,shots={};
  for(const e of [0.5,0.7,0.85,1.0,1.2,1.5,2.0]){R.toneMappingExposure=e;C.setCam(CAM);shots[e]=C.beauty(W,H)}
  R.toneMappingExposure=e0;C.setCam(CAM);const img=C.beauty(W,H);grp.visible=false;const img0=C.beauty(W,H);const mask=C.mask(W,H);grp.visible=true;
  // 卡片也要排除在船遮罩外：遮罩是在卡片隱藏時畫的
  G.scene.remove(grp);C.restore();
  return {cards:cards.map((c,i)=>({name:c.name,lin:c.lin,px:proj[i],r:rad[i]})),shots,img,img0,mask,exposure:e0,tm:'ACESFilmic',sun:sunD.toArray()}},CAM);
save(r.img,`${OUT}/greycard.png`);save(r.img0,`${OUT}/greycard_nocards.png`);save(r.mask,`${OUT}/greycard_mask.png`);
for(const [e,u] of Object.entries(r.shots))save(u,`${OUT}/exp_${(+e).toFixed(2)}.png`);
fs.writeFileSync(`${OUT}/greycard_meta.json`,JSON.stringify({cards:r.cards,exposure:r.exposure,tm:r.tm,sun:r.sun,exposures:Object.keys(r.shots).map(Number),cam:CAM},null,1));
console.log(errs.length?'錯誤：'+errs.slice(0,3).join(' | '):'no errors');await b.close();
require('child_process').execFileSync('python3',[require('path').join(__dirname,'../../tools/cine/greycard.py'),OUT],{stdio:'inherit'})})();
