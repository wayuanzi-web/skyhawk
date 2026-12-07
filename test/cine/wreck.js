// 大和殘骸 yamato_wreck.glb 驗證：node test/cine/wreck.js [outdir]
// 拍：爆炸圖、各切面正面、艙室特寫（居住區、缶室、砲彈庫）、破洞模板、水面盒子；組合狀態與 yamato_cine.glb 同機位對比（cmp_*_cine／_wreck）；記錄 draw call 與頁面錯誤。
const {open}=require('../lib');const fs=require('fs'),path=require('path');
const out=process.argv[2]||'out/wreck';fs.mkdirSync(out,{recursive:true});
const SH=[
 ['EX1','explode',{},[150,70,-150],[0,0,-5],38],
 ['EX2','explode',{},[-130,-10,95],[0,0,5],40],
 ['EX3','explode',{},[60,25,-95],[0,2,-30],40],
 ['CUT_A','cut',{hide:['wreck_B','wreck_C','wreck_D','T2','S1','T3','S2','wreck_hingeCD']},[9,3,-17],[0,-1,-41],58],
 ['CUT_B1f','cut',{hide:['wreck_A','wreck_C','wreck_D','wreck_hingeCD','T1','T3','S2']},[9,3,-66],[0,-1,-41],58],
 ['CUT_B3r','cut',{hide:['wreck_A','wreck_B1','wreck_B2','wreck_C','wreck_D','wreck_hingeCD','T1','T2','T3','S2']},[9,3,13],[0,-1,-11],58],
 ['CUT_C','cut',{hide:['wreck_A','wreck_B','T1','T2','S1']},[9,0,-35],[0,-2,-11],58],
 ['CUT_CD_C','cut',{hide:['wreck_hingeCD','T3','S2']},[9,0,70],[0,-2,46],58],
 ['CUT_CD_D','cut',{hide:['wreck_A','wreck_B','wreck_C_','T1','T2','S1']},[9,0,22],[0,-2,46],58],
 ['BOT_CD','cut',{fill:2.5,fillP:[0,-4,46]},[14,-34,46],[0,-6,46],55],
 ['STBD_A','cut',{},[42,0,-52],[0,-2,-50],50],
 ['ROOM_crew','cut',{hide:['wreck_A','wreck_B','wreck_C_','T1','T2','S1'],fill:1.2,fillP:[-6,5.5,47]},[-5.5,5.6,40.5],[-7,5,52],62],
 ['ROOM_boiler','cut',{hide:['wreck_A','wreck_B','T1','T2','S1'],fill:1.4,fillP:[-5,-4,-13]},[-6,-4.5,-19],[-5,-5.5,-6],62],
 ['ROOM_shell','cut',{hide:['wreck_B','wreck_C','wreck_D','T2','S1','wreck_hingeCD'],fill:1.4,fillP:[2,1.5,-40]},[3.5,1.4,-36.5],[0,0.4,-45],64],
 ['ROOM_officer','cut',{hide:['wreck_B','wreck_C','wreck_D','T2','S1','wreck_hingeCD'],fill:1.2,fillP:[-6,5.5,-41]},[-7,5.4,-37],[-6,5,-46],62],
 ['ROOM_engine','cut',{hide:['wreck_hingeCD','T3','S2'],fill:1.4,fillP:[4,-3,47]},[5,-3,53],[4,-5,40],62],
 ['TPL','assembled',{tpl:1,only:['tpl_']},[0,56,62],[0,56,0],50],
 ['WATER1','cut',{water:-1.0,hide:['wreck_A','wreck_B','T1','T2','S1']},[9,0,-35],[0,-2,-11],58],
 ['WATER2','assembled',{water:9.5,only:['waterSeg_']},[110,90,-90],[0,-2,0],42],
 ['WATER4','cut',{water:1.0,hide:['wreck_hingeCD','T3','S2']},[9,0,70],[0,-2,46],58],
 ['WATER3','explode',{water:-2.0},[150,70,-150],[0,0,-5],38],
];
const CMP=[['K1',[150,18,0],[0,6,0],42],['K2',[70,20,-110],[0,4,-45],36],['K3',[24,14,-30],[0,6,-41],40],['K4',[30,4,58],[0,0,46],40],['K5',[-26,16,-2],[0,6,-11],40],['K6',[0,60,-26],[0,0,-26],50]];
(async()=>{const {b,p,errs}=await open({viewport:{width:1280,height:720}},'test/cine/wreck.html');
  await p.waitForFunction(()=>window.__W&&window.__W.ready,null,{timeout:60000});
  const init=await p.evaluate(()=>window.__W.init(true));const st=await p.evaluate(()=>window.__W.stats());
  const res={init,stats:st,shots:{},cmp:{}};
  const shot=async(name,mode,opt,P,Lk,fov)=>{const r=await p.evaluate(([m,o,P,Lk,f])=>{const W=window.__W;W.show(m,o);W.cam(P,Lk,f);return W.render()},[mode,opt,P,Lk,fov]);await p.screenshot({path:path.join(out,name+'.png')});return r};
  for(const s of SH)res.shots[s[0]]=await shot(...s);
  await p.evaluate(()=>{const lv=[];for(let i=0;i<24;i++)lv.push([-2,-4,0,-6,-1,-3][i%6]);window.__W.waterLv(lv)});
  res.shots.WATER5=await shot('WATER5','cut',{water:99,hide:['wreck_A','wreck_B','T1','T2','S1']},[9,0,-35],[0,-2,-11],58);
  res.shots.WATER6=await shot('WATER6','cut',{water:99,hide:['wreck_hingeCD','T3','S2']},[9,0,70],[0,-2,46],58);
  for(const [k,P,Lk,f] of CMP){res.cmp[k+'_cine']=await shot('cmp_'+k+'_cine','cine',{},P,Lk,f);res.cmp[k+'_wreck']=await shot('cmp_'+k+'_wreck','assembled',{},P,Lk,f)}
  res.errors=errs;fs.writeFileSync(path.join(out,'wreck_test.json'),JSON.stringify(res,null,1));
  console.log(JSON.stringify({stats:st,maxCalls:Math.max(...Object.values(res.shots).map(r=>r.calls)),errors:errs.length}));console.log(errs.length?errs.join('\n'):'no errors');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
