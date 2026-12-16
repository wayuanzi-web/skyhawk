// 沉沒物理：各情境關鍵影格拼圖 out/film/<情境>_full.jpg（＋精簡版 _short）。用法：node test/cine/film.js [hist bow2 ...] [--short]
// 模型庫 → 大和 → 沉沒情境（物理錄製）→ 導演鏡頭，在剪輯時間軸上取 8 格（含起裂／分段／撕離／殉爆／翻覆等關鍵事件）
const {open}=require('../lib');const fs=require('fs'),path=require('path'),cp=require('child_process');
const OUT=path.join(__dirname,'../../out/film');fs.mkdirSync(OUT,{recursive:true});
const argv=process.argv.slice(2),short=argv.includes('--short'),want=argv.filter(a=>!a.startsWith('--'));
const KEYS={hist:'ten',bow2:'bow',mag2:'mag'};const ALL=['hist','bow2','stern2','one','keel1','keel2','light','mag2'];
const raf=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
(async()=>{const {b,p,errs}=await open({viewport:{width:844,height:390}});await p.waitForFunction(()=>window.__G&&__G.PARTS&&__G.YM.bb.lods,null,{timeout:120000});
  await p.evaluate(()=>{__G.vwOpen('menu','bb')});await p.waitForFunction(()=>__G.VW.rdy,null,{timeout:120000}).catch(()=>{});
  // 等殘骸載好（斷開後用殘骸分段）
  await p.evaluate(()=>new Promise(r=>{window.__YWK.load(()=>r());setTimeout(r,60000)}));
  const res={};
  for(const k of (want.length?want:ALL)){const key=KEYS[k]||k;
    await p.evaluate(s=>{__G.SINKCIN.mode=s?'short':'full'},short);
    await p.evaluate(k=>__G.vwSink(k),key);
    await p.waitForFunction(()=>__G.SINKCIN.active,null,{timeout:120000});
    const info=await p.evaluate(()=>{const C=__G.SINKCIN,P=C.P;C.playing=false;const ev=P.rec.ev.filter(e=>/crackStart|split|breakDone|mag|capsize|vertical|keelBlast|lightsOut|submerged/.test(e.type)).map(e=>({type:e.type,f:+P.edit.inv(e.t).toFixed(2)}));
      return {dur:P.dur,label:P.label,ev,shots:P.shots.length,cams:C.cams.length,segs:P.edit.segs.length,cuts:P.edit.segs.filter(s=>s.cut).length}});
    // 取格：開場、均勻、關鍵事件（去重、≥2 s 間隔），共 8 格
    const D=info.dur,ts=[1.5];const kev=[];for(const e of info.ev){if(!kev.some(x=>Math.abs(x.f-e.f)<3))kev.push(e)}for(const e of kev.slice(0,5))ts.push(Math.min(D-.5,e.f+(e.type==='mag'?1.2:.8)));
    for(let i=1;ts.length<8&&i<9;i++){const t=D*i/9;if(!ts.some(x=>Math.abs(x-t)<2.5))ts.push(t)}for(let i=1;ts.length<8&&i<17;i+=2){const t=D*i/17;if(!ts.some(x=>Math.abs(x-t)<1))ts.push(t)}ts.sort((a,b)=>a-b);const sel=ts.filter(t=>t<D-.2).slice(0,8);
    const files=[];for(let i=0;i<sel.length;i++){const t=sel[i];await p.evaluate(t=>{const C=__G.SINKCIN;C.cam=0;C.free=null;C.seek(t)},t);await raf(p);await p.evaluate(t=>__G.SINKCIN.seek(t),t);await raf(p);await raf(p);
      const f=path.join(OUT,`_${k}_${i}.png`);await p.screenshot({path:f,clip:{x:0,y:40,width:844,height:258}});const lab=await p.evaluate(t=>{const C=__G.SINKCIN,P=C.P;if(!P)return t.toFixed(1)+"s (ended "+C.t+")";let n=P.shots[0][1];for(const s of P.shots)if(t>=s[0])n=s[1];const r=P.edit.map(t);return `${t.toFixed(1)}s（錄製 ${r.toFixed(1)}s）${n}`},t);files.push([f,lab])}
    const out=path.join(OUT,`${k}_${short?'short':'full'}.jpg`);cp.execFileSync('python3',[path.join(__dirname,'../../tools/phys/sheet.py'),out,`${info.label}　${short?'精簡':'完整'}版 ${D.toFixed(1)} s`,...files.flat()]);for(const [f] of files)fs.unlinkSync(f);
    res[k]=info;console.log(k,JSON.stringify(info));
    await p.evaluate(()=>__G.SINKCIN.skip());await p.waitForTimeout(400)}
  fs.writeFileSync(path.join(OUT,`film_${short?'short':'full'}.json`),JSON.stringify(res,null,1));
  console.log(errs.length?'頁面錯誤 '+errs.slice(0,5).join(' | '):'頁面錯誤 0');await b.close();process.exit(errs.length?1:0)})().catch(e=>{console.error(e);process.exit(1)});
