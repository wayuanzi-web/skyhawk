// 第 5 輪：perf3.js＋艦艉機位 S1／S5（近景網格繪製時間，swiftshader，CPU 光柵化：數值只用來比相對變化）
// 用法：node test/cine/perf3.js [輸出 json]；每個機位：強制 cine／LOD0，暖機 3 幀後量 N 幀 render＋gl.finish 的中位數；另記 renderer.info（三角形、draw call）
const {boot}=require('./boot');const fs=require('fs'),path=require('path');
const cfg=JSON.parse(fs.readFileSync(path.join(__dirname,'../../tools/cine/shots3.json'),'utf8'));const base=JSON.parse(fs.readFileSync(path.join(__dirname,'../../tools/cine/shots.json'),'utf8'));
const OUT=process.argv[2]||'out/perf3.json',N=+(process.env.N||12);
(async()=>{const {b,p,errs}=await boot();const res={};
const st=JSON.parse(fs.readFileSync(path.join(__dirname,"../../tools/cine/shots_stern.json"),"utf8"));const cams=[...base.shots.filter(s=>["H2","H3"].includes(s.id)),...cfg.shots,...st.shots.filter(s=>["S1","S5"].includes(s.id))];   // 第 5 輪：加艦艉機位 S1／S5
for(const s of cams)for(const lod of ['cine','0']){
  const r=await p.evaluate(([s,lod,N])=>{const C=__CINE,G=__G,R=G.renderer,gl=R.getContext();const S=G.YM.bb;C.setFrame(S);C.freeze({playerAt:C.toW(s.p).add(new G.THREE.Vector3(0,2500,0))});
    C.setCam(s);G.updWorld(1e-5);const d=C.setCam(s).d;C.setLod(lod,d);R.setPixelRatio(1);R.setSize(1280,720,false);G.cam.aspect=1280/720;G.cam.updateProjectionMatrix();
    const px=new Uint8Array(4);const one=()=>{const t=performance.now();R.render(G.scene,G.cam);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);return performance.now()-t};
    for(let i=0;i<3;i++)one();const ts=[];for(let i=0;i<N;i++)ts.push(one());ts.sort((a,b)=>a-b);
    R.info.autoReset=false;R.info.reset();R.render(G.scene,G.cam);const inf={calls:R.info.render.calls,tris:R.info.render.triangles};R.info.autoReset=true;
    C.restore();return {med:+ts[N>>1].toFixed(1),min:+ts[0].toFixed(1),...inf}},[s,lod,N]);
  res[s.id+'_'+lod]=r;console.log(s.id,lod,JSON.stringify(r))}
fs.writeFileSync(OUT,JSON.stringify(res,null,1));console.log(errs.length?'錯誤：'+errs.slice(0,5).join(' | '):'no errors');await b.close()})();
