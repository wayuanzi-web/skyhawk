// 海水效能量測：node test/cine/ocean_perf.js → out/ocean/perf.json
// 1 一般遊戲（沒沉沒）：OCEAN.frame 每幀耗時、繪製呼叫數（有沒有這個區塊都一樣：OCEAN.on＝false 時第一行就返回）
// 2 沉沒中（titanic 假軌跡 36–44 s：斷裂＋艉段落回，最重的一段）：每步 JS 耗時、GPU 模擬耗時（gl.finish 後計時；swiftshader 軟體繪製，僅供三級相對比較）、整幀繪製耗時（有／無補片）
const {open}=require('../lib');const fs=require('fs'),path=require('path');
(async()=>{const {b,p,errs}=await open({viewport:{width:960,height:540},deviceScaleFactor:1});
  await p.waitForFunction(()=>window.__G&&__G.PARTS&&__G.YM.bb.lods,null,{timeout:240000});
  await p.addScriptTag({path:path.join(__dirname,'cinelib.js')});await p.addScriptTag({path:path.join(__dirname,'oceanlib.js')});
  const out={};
  out.idle=await p.evaluate(()=>{const G=__G,OC=__OCEAN;G.setLook(2);G.start('free');G.M.paused=false;G.run(2);let t=performance.now();for(let i=0;i<200000;i++)OC.frame(1/60);const per=(performance.now()-t)/200000;
    G.renderer.render(G.scene,G.cam);const I=G.renderer.info.render;return {frameCallMs:+per.toFixed(6),on:OC.on,resourcesBuilt:!!OC._.R,calls:I.calls,tris:I.triangles}});
  await p.evaluate(()=>__OCT.init(2));
  for(const q of [2,1,0]){out['q'+q]=await p.evaluate(q=>{const G=__G,OC=__OCEAN,L=__OCT,gl=G.renderer.getContext(),C=__CINE;G.setLook(q);OC.reset();L.mkRec(L.SC.titanic());L.runTo(36);
      OC.sync=new Uint16Array(4);OC.stat.ms=0;OC.stat.js=0;OC.stat.steps=0;let n=0;const t0=performance.now();while(OC.T<44-1e-6){OC.drive(L.rec,OC.T+1/60,1/60,{S:L.S});n++}const px=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const wall=performance.now()-t0;OC.sync=false;
      const R=OC._.R,st={frames:n,jsMsPerFrame:+(OC.stat.js/n).toFixed(3),gpuSimMsPerFrame:+(OC.stat.ms/n).toFixed(3),wallMsPerFrame:+(wall/n).toFixed(3),tier:OC.tier,grid:R.C.n,spr:R.spr.hi,sprCap:R.spr.N,fxp:R.fxp.hi,fxpCap:R.fxp.N,dec:R.dec.hi,flows:__SKFX.FL.n,faces:__SKFX.faces.length};
      // 整幀繪製（同一機位）：有海水模擬 vs 關掉（OCEAN.end）
      const cam={p:[330,48,-110],l:[0,6,0],fov:34};L.place(44);C.setCam(cam);OC.frame(0);const rd=()=>{const a=performance.now();for(let i=0;i<3;i++){G.renderer.render(G.scene,G.cam);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)}return (performance.now()-a)/3};rd();const on=rd(),I=G.renderer.info.render,calls=I.calls,tris=I.triangles;
      OC.end();rd();const off=rd(),calls0=G.renderer.info.render.calls,tris0=G.renderer.info.render.triangles;OC.begin();
      return Object.assign(st,{renderOnMs:+on.toFixed(1),renderOffMs:+off.toFixed(1),calls,calls0,tris,tris0})},q);console.log('q'+q,JSON.stringify(out['q'+q]))}
  out.errors=errs;fs.mkdirSync('out/ocean',{recursive:true});fs.writeFileSync('out/ocean/perf.json',JSON.stringify(out,null,1));console.log('idle',JSON.stringify(out.idle));console.log(errs.length?errs.join('\n'):'頁面錯誤 0');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
