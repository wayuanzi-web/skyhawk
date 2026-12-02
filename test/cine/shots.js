// 英雄鏡頭 H1–H5：固定相機（tools/cine/shots.json，船座標）、世界暫停，輸出 <id>.png（1280x720，無 HUD）、<id>_mask.png（R 船、G 甲板、B 法線·太陽）、<id>_meta.json
// 用法：node test/cine/shots.js [輸出資料夾=out/shots] [H1 H3 ...]；環境變數 SHOTS=其他 json
const {boot,save}=require('./boot');const fs=require('fs'),path=require('path');
const cfg=JSON.parse(fs.readFileSync(process.env.SHOTS||path.join(__dirname,'../../tools/cine/shots.json'),'utf8'));
const OUT=process.argv[2]||'out/shots',want=process.argv.slice(3);fs.mkdirSync(OUT,{recursive:true});
(async()=>{const t0=Date.now();const {b,p,errs}=await boot();const L=cfg.landmarks3d||{bow:[0,10.6,-131.5],stern:[0,7,131.5]};
const lm=Object.fromEntries(Object.entries(L).filter(([k])=>k!=='comment'));
const shoot=async(s)=>{const [W,H]=s.size||cfg.size;
  const st=await p.evaluate(([s,lm,W,H,seaT])=>{const C=__CINE,G=__G;C.seaT=seaT||100;const S=G.YM.bb;if(!s.sink)C.setFrame(S);else C.setFrame(S);
    const cp=C.toW(s.p);C.freeze({playerAt:cp.clone().add(new G.THREE.Vector3(0,2500,0))});const ci=C.setCam(s);G.updWorld(1e-5);C.setCam(s);const lod=C.setLod(s.lod,ci.d);
    return {cam:ci,lod,hd:S.root.rotation.y,pos:S.root.position.toArray(),roll:S.roll,pitch:S.pitch,sinkY:S.sinkY}},[s,lm,W,H,cfg.seaT]);
  await p.evaluate(()=>__CINE.raf());
  // 依使用者照片：noSea＝隱藏海面與航跡／水線白沫（模型館那樣看水線下的艏柱與球鼻；只在測試端，不改遊戲）
  const r=await p.evaluate(([s,lm,W,H])=>{const C=__CINE,S=__G.YM.bb;const hid=[];if(s.noSea)for(const o of [window.__SEA&&__SEA.userData.mesh,S.wake])if(o){hid.push([o,o.visible]);o.visible=false}
    C.setCam(s);const d=C.setCam(s).d;C.setLod(s.lod,d);const img=C.beauty(W,H);for(const [o,v] of hid)o.visible=v;const mask=C.mask(W,H);
    const pr=C.project(Object.values(lm),W,H);const P={};Object.keys(lm).forEach((k,i)=>P[k]=pr[i].map(v=>+v.toFixed(2)));C.restore();return {img,mask,proj:P}},[s,lm,W,H]);
  save(r.img,`${OUT}/${s.id}.png`);save(r.mask,`${OUT}/${s.id}_mask.png`);
  const meta=Object.assign({id:s.id,name:s.name,shot:s,size:[W,H],proj:r.proj},st);fs.writeFileSync(`${OUT}/${s.id}_meta.json`,JSON.stringify(meta,null,1));
  console.log(s.id,s.name,'lod',st.lod,'d',st.cam.d.toFixed(0),'m',((Date.now()-t0)/1000).toFixed(0)+'s')};
const list=cfg.shots.filter(s=>!want.length||want.includes(s.id));
for(const s of list.filter(s=>!s.sink))await shoot(s);
// 沉沒過場：用指定沉法觸發（固定亂數種子），跳到時刻 t，以當時船位置／航向為座標系
for(const s of list.filter(s=>s.sink)){
  const r=await p.evaluate(([m,seed])=>{const G=__G,C=__SINK.SINKCIN,S=G.YM.bb,T=G.THREE.Vector3;const un=__CINE.seed(seed);try{G.start('yamato');G.M.paused=true;G.run(1);C.playing=false;
    if(m==='ten'){for(const z of [-40,-5,30,60,10])G.ymHit(S,'hpn',new T(-18.5,1.6,z));G.ymHit(S,'hpn',new T(18.5,1.6,0));S.flL=80}
    else if(m==='bow'){for(const z of [-100,-108,-95,-112])G.ymHit(S,'hpn',new T(z%2?-9:9,1.4,z));S.flL=48;S.flR=50}
    else if(m==='mag'){for(let i=0;i<6&&!S.magd;i++)G.ymHit(S,'bomb',new T(0,16,-33.5))}
    let i=0;for(;i<600&&!C.active;i++)G.run(.1);return C.active?{mode:C.P.mode,dur:C.P.dur}:{err:'沒有進入過場'}}finally{un()}},[s.sink,cfg.seed]);
  if(r.err){console.log(s.id,r.err);continue}
  await p.evaluate(t=>{const C=__SINK.SINKCIN;C.playing=false;C.seek(t)},s.t);await p.evaluate(()=>__CINE.raf());await p.evaluate(t=>__SINK.SINKCIN.seek(t),s.t);
  await shoot(s);}
console.log(errs.length?'錯誤：'+errs.slice(0,5).join(' | '):'no errors');await b.close()})();
