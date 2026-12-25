// 離線檢查：node tools/crew/run.js [情境…] → 每 8 秒各狀態人數
const fs=require('fs'),path=require('path');const Y0=require('../phys/yphys.js'),cv=!!process.env.CV,Y=cv?Y0.INIT(JSON.parse(fs.readFileSync(path.join(__dirname,'../phys/shokaku.json')))):Y0;const CREWH=JSON.parse(fs.readFileSync(path.join(__dirname,cv?'height_cv.json':'height.json')));   // CV=1 → 翔鶴級
const S=eval('('+fs.readFileSync(path.join(__dirname,'crewsim.js'),'utf8').replace(/\/\*[\s\S]*?\*\//g,'').trim()+')')(Y,CREWH);
const nm=Object.keys(S.A);module.exports={S,Y};
if(require.main===module)for(const k of (process.argv.slice(2).length?process.argv.slice(2):Object.keys(Y.cases))){const C=Y.cases[k],R=Y.recorder(Object.assign({name:k},C.o,{seed:7}),C.hits,null,20);while(!R.run(5000));
 const t0=process.hrtime.bigint(),r=S.begin(R.rec);while(!r.run(200));const ms=Number(process.hrtime.bigint()-t0)/1e6,c=r.crew;console.log(`\n## ${k} ${ms.toFixed(0)} ms 棄艦 ${c.tAb.toFixed(1)} s`,JSON.stringify(c.stat));
 let bad=0;for(const v of c.P)if(!isFinite(v))bad++;if(bad)console.log('NaN',bad);const g=new Float32Array(6);
 for(let f=0;f<c.nT;f+=40){const h={};let vis=0;for(let i=0;i<c.n;i++){const o=(f*c.n+i)*4;if(!(c.C[o+2]&2))continue;vis++;const q=nm[c.C[o]];h[q]=(h[q]||0)+1}Y.glob(R.rec,f*c.dt,g);console.log((f*c.dt).toFixed(0).padStart(4),`${g[0].toFixed(0)}/${g[1].toFixed(0)}`.padEnd(8),vis,Object.entries(h).map(([a,b])=>a+':'+b).join(' '))}}
