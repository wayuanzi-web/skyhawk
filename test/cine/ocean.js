// 海水互動＋沉沒特效：不依賴 R1 的事件播放器。用腳本餵假剛體軌跡與假事件（test/cine/oceanlib.js 的 L.SC），組成 rec v1 交給 OCEAN.drive。
// 用法：node test/cine/ocean.js [輸出資料夾=out/ocean] [titanic capsize …]   環境變數：Q＝畫質 0/1/2（預設 2）、W/H＝每格大小、ONLY＝只拍某些格（逗號分隔的序號）
// 輸出：<情境>_<序號>_<t>_<機位>.jpg、<情境>.json（統計、頁面錯誤）；之後 python3 tools/ocean/sheet.py out/ocean 做拼圖
const {open}=require('../lib');const fs=require('fs'),path=require('path');
const OUT=process.argv[2]||'out/ocean',want=process.argv.slice(3),Q=process.env.Q==null?2:+process.env.Q,W=+(process.env.W||768),H=+(process.env.H||432);fs.mkdirSync(OUT,{recursive:true});
// 機位（船座標：x 右舷、y 上、z 往艦艉）
const CAM={wide:{p:[330,48,-110],l:[0,6,0],fov:34},wideP:{p:[-330,48,110],l:[0,6,0],fov:34},low:{p:[250,5,190],l:[0,14,40],fov:26},lowP:{p:[-270,5,-60],l:[0,12,0],fov:30},
  top:{p:[0,640,1],l:[0,0,0],fov:56},top2:{p:[0,330,1],l:[0,0,-20],fov:50},aerial:{p:[260,230,-260],l:[0,0,0],fov:40},far:{p:[520,120,420],l:[0,0,0],fov:36},ring:{p:[640,26,300],l:[0,0,0],fov:30},
  stern:{p:[80,22,290],l:[0,26,100],fov:36},sternLow:{p:[120,7,240],l:[0,30,95],fov:34},bow:{p:[60,14,-210],l:[0,4,-90],fov:40},close:{p:[75,8,-50],l:[14,2,-70],fov:42},
  brk:{p:[110,16,70],l:[0,8,46],fov:36},port:{p:[-190,12,-40],l:[0,10,-20],fov:38},portHi:{p:[-240,90,-90],l:[0,8,-20],fov:38},mag:{p:[-480,70,-260],l:[0,60,-33],fov:44},magFar:{p:[-1500,160,-700],l:[0,260,-33],fov:40},
  tur:{p:[-200,22,-150],l:[-110,10,-50],fov:36},cut:{p:[52,11,-8],l:[0,4,50],fov:40}};
const SHOTS={
 titanic:[[1.8,'bow'],[4.2,'wide'],[12,'close'],[22,'wide'],[30,'low'],[34.5,'brk'],[36.6,'brk'],[38.6,'sternLow'],[40.1,'sternLow'],[41.2,'stern'],[42.3,'cut'],[43.5,'aerial'],[47,'top2'],[52,'low'],[58,'stern'],[62,'ring'],[68,'sternLow'],[76,'aerial'],[83,'top']],
 capsize:[[1.6,'port'],[5.8,'portHi'],[14,'wideP'],[24,'lowP'],[32,'lowP'],[37,'port'],[41,'wide'],[45.6,'port'],[46.25,'mag'],[46.8,'mag'],[48,'mag'],[49.5,'tur'],[51.5,'mag'],[53.5,'tur'],[57,'magFar'],[62,'aerial'],[68,'top2'],[73,'top']]};
(async()=>{const t00=Date.now(),{b,p,errs}=await open({viewport:{width:480,height:270},deviceScaleFactor:1});
  await p.waitForFunction(()=>window.__G&&__G.PARTS&&__G.YM.bb.lods,null,{timeout:240000});
  await p.addScriptTag({path:path.join(__dirname,'cinelib.js')});await p.addScriptTag({path:path.join(__dirname,'oceanlib.js')});
  const init=await p.evaluate(q=>__OCT.init(q),Q);console.log('init',JSON.stringify(init),((Date.now()-t00)/1000).toFixed(0)+'s');
  const only=process.env.ONLY?process.env.ONLY.split(',').map(Number):null;let fail=0;
  for(const name of Object.keys(SHOTS)){if(want.length&&!want.includes(name))continue;const res={name,q:Q,shots:[]};
    res.rec=await p.evaluate(n=>{__OCEAN.reset();return __OCT.mkRec(__OCT.SC[n]())},name);
    let i=0;for(const [t,cn] of SHOTS[name]){i++;if(only&&!only.includes(i))continue;const r=await p.evaluate(t=>__OCT.runTo(t),t);
      const u=await p.evaluate(([t,c,w,h])=>__OCT.shot(t,c,w,h),[t,CAM[cn],W,H]);const st=await p.evaluate(()=>Object.assign(__OCT.stat(),{probe:__OCT.probe()}));
      const f=`${name}_${String(i).padStart(2,'0')}_${t}_${cn}.png`;fs.writeFileSync(path.join(OUT,f),Buffer.from(u.split(',')[1],'base64'));res.shots.push(Object.assign({f,t,cam:cn,runMs:Math.round(r.ms),steps:r.steps},st));
      console.log(name,i,t,cn,'run',Math.round(r.ms)+'ms/'+r.steps,JSON.stringify(st))}
    // 往回拖一致性：回到中段某一刻，和連續播放到同一刻的量測比較
    if(!only){const tb=SHOTS[name][Math.floor(SHOTS[name].length*.6)][0],a=res.shots.find(s=>s.t===tb),k=await p.evaluate(t=>{const r=__OCT.seek(t);return Object.assign(r,{probe:__OCT.probe(),stat:__OCT.stat()})},tb);
      res.seek={t:tb,ms:Math.round(k.ms),fwd:a&&a.probe,back:k.probe};console.log(name,'seek back',tb,Math.round(k.ms)+'ms',JSON.stringify(k.probe),'vs',JSON.stringify(a&&a.probe))
      if(a&&a.probe&&k.probe){const rel=(x,y)=>Math.abs(x-y)/Math.max(1e-3,Math.abs(x),Math.abs(y));if(rel(a.probe.foam,k.probe.foam)>.5||rel(a.probe.oil+1,k.probe.oil+1)>.5){console.log('失敗 往回拖後泡沫／油量差太多');fail++}else console.log('通過 往回拖後泡沫／油量與連續播放相近')}}
    res.errors=errs.slice();fs.writeFileSync(path.join(OUT,name+'.json'),JSON.stringify(res,null,1))}
  // 通用路徑（不靠錄製）：addBody／setBody、onEvent、舊水花泡沫圈跟波面（follow）、執行中切換畫質、end 後自動隱藏
  if(!want.length||want.includes('generic')){const g=await p.evaluate(async()=>{const G=__G,OC=__OCEAN,L=__OCT,T=G.THREE,C=__CINE,S=L.S,out={};OC.reset();OC.end();G.setLook(2);
    const id=OC.addBody('g',{dk:S.dk,T:S.T||10.4,z0:-131.5,z1:131.5}),m=new T.Matrix4(),e=new T.Euler();
    const step=(n,q)=>{for(let i=0;i<n;i++){const t=OC.T;e.set(-.05*Math.sin(t*.7),0,.25*Math.sin(t*.9),'YXZ');m.makeRotationFromEuler(e);m.setPosition(0,-1.5-1.5*Math.sin(t*.6),0);m.premultiply(C.frame);OC.setBody(id,m);OC._adv(1/30)}OC.frame(0);G.renderer.render(G.scene,G.cam);return Object.assign({q,tier:OC.tier},L.probe()||{})};
    C.setCam({p:[260,60,-160],l:[0,4,0],fov:36});out.a=step(150,2);
    const w=C.toW([60,0,-40]);OC.onEvent({type:'splash',p:[w.x,0,w.z],r:6,v:22});OC.dispatch({type:'hit',t:OC.T,w:'bomb',p:[w.x,12,w.z+30],E:1},null);G.boom(new T.Vector3(w.x+40,1,w.z),18);out.b=step(60,2);out.sprB=OC._.R.spr.n;out.fxpB=OC._.R.fxp.n;
    G.setLook(1);out.c=step(40,1);G.setLook(0);out.d=step(40,0);G.setLook(2);out.e=step(40,2);OC.removeBody(id);
    out.wh=[OC.waterHeight(w.x,w.z),OC.waterNormal(w.x,w.z).y].map(v=>+v.toFixed(3));OC.end();G.renderer.render(G.scene,G.cam);out.off={on:OC.on,patch:OC._.R.patch.visible,stencil:window.__SEA.stencilWrite};return out});
    console.log('generic',JSON.stringify(g));const ok=g.a.foam>1&&g.a.hmax>.05&&g.sprB>20&&g.fxpB>10&&g.c.tier===1&&g.d.tier===0&&g.e.tier===2&&!g.off.on&&!g.off.patch&&!g.off.stencil;console.log(ok?'通過 通用剛體／事件／切換畫質／關閉':'失敗 通用路徑');if(!ok)fail++}
  console.log(errs.length?'頁面錯誤 '+errs.length+'\n'+errs.slice(0,12).join('\n'):'頁面錯誤 0',((Date.now()-t00)/1000).toFixed(0)+'s');await b.close();process.exit(errs.length||fail?1:0)})().catch(e=>{console.error(e);process.exit(1)});
