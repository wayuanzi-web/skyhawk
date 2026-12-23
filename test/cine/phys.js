// 沉沒物理（R1）驗證：node test/cine/phys.js [static] [game] [viewer]
// static：index.html 的 YPHYS 區塊與 tools/phys/yphys.js 一字不差、同 seed 決定性、各情境結果對上目標
// game：遊戲中各命中組合（單舷魚叉、艦艏兩舷、混合、二番直擊）→ 判定沉沒 → 錄製 → 播放：模式、片長、鏡頭、停電、拖時間軸一致、跳過、結算
// viewer：模型庫情境（完整／精簡片長）
const fs=require('fs'),path=require('path');const R=path.join(__dirname,'../..');
const want=process.argv.slice(2);const on=k=>!want.length||want.includes(k);let fail=0;const ok=(c,m,x)=>{console.log((c?'通過 ':'失敗 ')+m+(x!==undefined?' '+JSON.stringify(x):''));if(!c)fail++};
(async()=>{
if(on('static')){const Y=require(path.join(R,'tools/phys/yphys.js'));const ex=t=>t.slice(t.indexOf('/*==YPHYS_BEGIN==*/'),t.indexOf('/*==YPHYS_END==*/'));
  const a=ex(fs.readFileSync(path.join(R,'index.html'),'utf8')),b=ex(fs.readFileSync(path.join(R,'tools/phys/yphys.js'),'utf8'));ok(a.length>1000&&a===b,'index.html 與 tools/phys/yphys.js 物理程式一字不差',{len:a.length});
  const C=Y.cases.keel2,r1=Y.record(Object.assign({},C.o,{seed:3}),C.hits),r2=Y.record(Object.assign({},C.o,{seed:3}),C.hits);ok(Buffer.compare(Buffer.from(r1.P.buffer),Buffer.from(r2.P.buffer))===0&&r1.ev.length===r2.ev.length,'同 seed 錄製逐位元相同',{n:r1.n,ev:r1.ev.length});
  const S=JSON.parse(fs.readFileSync(path.join(R,'out/phys/summary.json'),'utf8')||'{}');const has=(k,t)=>S[k]&&S[k].ev&&S[k].ev[t]>0;
  if(Object.keys(S).length>=8){ok(S.hist.r90>0&&has('hist','mag'),'史實：翻覆＋殉爆',{r90:S.hist.r90});ok(has('bow2','crackStart')&&has('bow2','split')&&has('bow2','breakDone'),'艏兩舷：起裂→分段→撕離');ok(S.stern2.r90>0,'艉兩舷：側翻');ok(S.one.r90>0&&S.one.r90<S.hist.r90,'單舷：比史實更快翻覆',{one:S.one.r90});
    ok(has('keel1','crackStart')&&has('keel1','crackArrest')&&!has('keel1','split'),'龍骨下 1 發：只裂');ok(has('keel2','split')&&has('keel2','breakDone'),'龍骨下 2 發：斷背');ok(Math.abs(S.light.mr)<9&&S.light.flood<15000,'輕傷：不沉',{mr:S.light.mr});ok(has('mag2','mag')&&S.mag2.nb>=5,'二番直擊：瞬間斷段',{nb:S.mag2.nb})}
  else ok(false,'summary.json 缺情境（先跑 node tools/phys/run_case.js）',Object.keys(S))}
if(on('game')||on('viewer')){const {open}=require('../lib');const boot=async()=>{const o=await open({viewport:{width:844,height:390},hasTouch:true,isMobile:true});await o.p.waitForFunction(()=>window.__G&&__G.PARTS&&__G.YM.bb.lods,null,{timeout:120000});return o};
  const SET={
    port6:`for(const z of [-60,-30,0,30,60,-45])G.ymHit(S,'hpn',new T(-18.5,1.6,z))`,
    bow:`for(const z of [-108,-96,-84,-72])for(const x of [-9,9])G.ymHit(S,'hpn',new T(x,1.4,z))`,
    mixed:`for(const z of [-40,0,40])G.ymHit(S,'hpn',new T(-18.5,1.6,z));G.ymHit(S,'bomb',new T(4,9,-60));G.ymHit(S,'agm',new T(-12,6,20));for(const z of [-20,20,60])G.ymHit(S,'near',new T(-20,0,z));for(const z of [-10,50])G.ymHit(S,'hpn',new T(-18.5,1.6,z))`,
    mag:`G.ymMag(S)`};
  if(on('game'))for(const k of Object.keys(SET)){const {b,p,errs}=await boot();
    const r=await p.evaluate(async src=>{const G=__G,C=G.SINKCIN,S=G.YM.bb,T=G.THREE.Vector3;G.start('yamato');G.M.paused=true;G.run(1);eval(src);let i=0;for(;i<6000&&!C.active;i++)G.run(.1);
      if(!C.active)return {err:'沒進過場',roll:S.roll*57.3,fl:window.SPH.live&&window.SPH.live.flood(),pend:!!window.SPH.pend};const P=C.P,rec=P.rec;C.playing=false;
      const o={i,prep:+(P.prepMs||0).toFixed(1),start:+(P.startMs||0).toFixed(1),mode:P.mode,dur:+P.dur.toFixed(1),bodies:rec.nb,ev:{},cams:C.cams.length,shots:P.shots.length,cuts:P.edit.segs.filter(s=>s.cut).length,how:G.YM.st.how};for(const e of rec.ev)o.ev[e.type]=(o.ev[e.type]||0)+1;
      // 停電：過了 lightsOut 燈要滅；往回拖到之前要恢復
      const lo=rec.ev.find(e=>e.type==='lightsOut');if(lo){const f=P.edit.inv(lo.t);C.seek(Math.min(P.dur,f+1));const off=G.YLAMP.k;C.seek(Math.max(0,f-1.5));const back=G.YLAMP.k;C.seek(Math.min(P.dur,f+1));o.lamp=[off,back,G.YLAMP.k,P.lamp0,f]}
      // 拖時間軸一致（往前跳、往回跳、播放後）
      const sig=()=>{const B=window.SPH.bodies();return B.map(b=>b.name+':'+Array.from(b.M.elements).map(v=>v.toFixed(2)).join(',')).join('|')+'#'+G.YLAMP.k+'#'+S.root.visible};
      const tm=P.dur*.62;C.seek(tm);const a=sig();C.seek(P.dur-1);C.seek(2);C.seek(tm);const b2=sig();C.seek(tm-3);for(let t=0;t<3;t+=1/30)C.step(1/30);C.seek(tm);const c=sig();o.scrub=a===b2&&a===c;
      // 導演鏡頭全程有效
      const bad=[];for(let t=0;t<=P.dur;t+=.5){for(const cm of C.cams){const q=cm.fn(S,P,t);if(![q.p.x,q.p.y,q.p.z,q.l.x,q.l.y,q.fov].every(Number.isFinite)||q.p.y<1.89)bad.push(cm.name+'@'+t)}}o.camBad=bad.slice(0,4);
      // 跳過 → 結算
      C.skip();G.M.paused=true;G.run(4);o.vis=S.root.visible;o.result=document.getElementById('result').style.display==='flex';return o},SET[k]);
    console.log(k,JSON.stringify(r));ok(!r.err&&r.mode==='phys','遊戲 '+k+'：判定沉沒並播放物理過場',r.err?r:{i:r.i,how:r.how});if(r.err){await b.close();continue}
    ok(r.dur>=60&&r.dur<=146,'遊戲 '+k+'：完整版片長 60–146 s（含船員鏡頭與尾聲）',r.dur);ok(r.start<500,'遊戲 '+k+'：過場開場同步時間 <0.5 s（剪輯＋導演＋第一幀姿態）',{prep:r.prep,start:r.start});ok(r.cams>=9&&r.shots>=4,'遊戲 '+k+'：導演＋8 種鏡頭',{cams:r.cams,shots:r.shots});ok(!r.camBad.length,'遊戲 '+k+'：鏡頭全程有效',r.camBad);
    ok(r.scrub,'遊戲 '+k+'：拖時間軸前跳／回跳／播放一致');if(r.lamp)ok(r.lamp[0]===0&&(r.lamp[1]===r.lamp[3]||r.lamp[4]<1.6)&&r.lamp[2]===0,'遊戲 '+k+'：停電 ymLamp(0)、往回拖恢復',r.lamp);
    ok(!r.vis&&r.result,'遊戲 '+k+'：跳過後結算');ok(!errs.length,'遊戲 '+k+'：頁面錯誤 0',errs.slice(0,3));await b.close()}
  if(on('viewer')){const {b,p,errs}=await boot();await p.evaluate(()=>__G.vwOpen('menu','bb'));await p.waitForFunction(()=>__G.VW.rdy,null,{timeout:120000});
    for(const [k,m] of [['keel1','full'],['keel1','short'],['ten','short']]){await p.evaluate(m=>{__G.SINKCIN.mode=m},m);const t0=Date.now();await p.evaluate(k=>__G.vwSink(k),k);await p.waitForFunction(()=>__G.SINKCIN.active,null,{timeout:120000});
      const r=await p.evaluate(()=>{const C=__G.SINKCIN;return {dur:C.P.dur,mode:C.P.mode,vw:getComputedStyle(document.getElementById('vw')).display}});const lo=m==='short'?25:60,hi=m==='short'?35:146;
      ok(r.dur>=lo-.01&&r.dur<=hi+.01&&r.vw==='none','模型庫 '+k+' '+m+'：片長 '+lo+'–'+hi+' s',Object.assign(r,{ms:Date.now()-t0}));await p.evaluate(()=>__G.SINKCIN.skip());await p.waitForTimeout(500)}
    const back=await p.evaluate(()=>({vw:getComputedStyle(document.getElementById('vw')).display,vis:__G.YM.bb.root.visible,alive:__G.YM.bb.alive}));ok(back.vw==='block'&&back.vis&&back.alive,'模型庫：跳過後復原',back);ok(!errs.length,'模型庫：頁面錯誤 0',errs.slice(0,3));await b.close()}}
console.log(fail?`失敗 ${fail} 項`:'全部通過');process.exit(fail?1:0)})().catch(e=>{console.error(e);process.exit(1)});
