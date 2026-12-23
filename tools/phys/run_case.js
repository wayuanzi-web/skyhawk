// 離線情境：node tools/phys/run_case.js [hist bow2 stern2 one keel1 keel2 light mag2 ...] [--png] [--v] [--set k=v,...]
// 輸出：每情境摘要（橫傾、縱傾、進水、事件、效能）、out/phys/<情境>.json（曲線資料）、--png 時呼叫 tools/phys/plot.py 畫 out/phys/<情境>.png
const Y=require('./yphys.js'),fs=require('fs'),path=require('path'),cp=require('child_process');
const OUT=path.join(__dirname,'../../out/phys');fs.mkdirSync(OUT,{recursive:true});
const argv=process.argv.slice(2),png=argv.includes('--png'),verbose=argv.includes('--v');let set={};
const si=argv.indexOf('--set');if(si>=0)for(const kv of argv[si+1].split(',')){const [k,v]=kv.split('=');set[k]=isNaN(+v)?v:+v}
const names=argv.filter((a,i)=>!a.startsWith('--')&&argv[i-1]!=='--set');const list=names.length?names:Object.keys(Y.cases);
const clk=(C,tf)=>{if(!C.clock)return '';const m=C.clock[0]*60+C.clock[1]+tf/60;return ` ${Math.floor(m/60)}:${String(Math.floor(m%60)).padStart(2,'0')}`};
const res={};
for(const name of list){const C=Y.cases[name];if(!C){console.log('沒有情境',name);continue}
  const o=Object.assign({name},C.o,set);const t0=process.hrtime.bigint();const R=Y.recorder(o,C.hits);let steps=0;while(!R.run(600));steps=R.steps;const t1=process.hrtime.bigint();const rec=R.rec;
  const us=Number(t1-t0)/1e3/steps;const G=rec.G,n=rec.n;let mr=0,mt=0,mf=0,tCap=null,r90=null;
  for(let f=0;f<n;f++){const r=G[f*6],t=G[f*6+1],fl=G[f*6+3];if(Math.abs(r)>Math.abs(mr))mr=r;if(Math.abs(t)>Math.abs(mt))mt=t;if(fl>mf)mf=fl;if(r90===null&&Math.abs(r)>90)r90=f*rec.dt}
  const evs=rec.ev.filter(e=>!['drain','airJet','hit'].includes(e.type)||verbose);
  console.log(`\n== ${name}：${C.label}\n   錄製 ${rec.dur.toFixed(1)} s（${steps} 步，${us.toFixed(1)} µs/步），剛體 ${rec.nb}，最大橫傾 ${mr.toFixed(1)}°，最大縱傾 ${mt.toFixed(1)}°，最大進水 ${(mf/1000).toFixed(1)} kt` +(r90!==null?`，翻過 90° 於 t=${r90.toFixed(1)}${clk(C,G[Math.round(r90/rec.dt)*6+4])}`:''));
  if(verbose){for(let f=0;f<n;f+=Math.round(5/rec.dt))console.log(`   t=${(f*rec.dt).toFixed(0).padStart(4)} tf=${G[f*6+4].toFixed(0).padStart(5)}${clk(C,G[f*6+4])} 橫傾 ${G[f*6].toFixed(1).padStart(6)} 縱傾 ${G[f*6+1].toFixed(1).padStart(6)} 沉 ${G[f*6+2].toFixed(1).padStart(6)} 進水 ${(G[f*6+3]/1000).toFixed(1).padStart(5)} kt 電 ${G[f*6+5]}`)}
  const cnt={};for(const e of rec.ev)cnt[e.type]=(cnt[e.type]||0)+1;
  console.log('   事件數 '+Object.entries(cnt).map(([k,v])=>k+':'+v).join(' '));
  for(const e of evs){const ex=Object.entries(e).filter(([k])=>!['t','tf','type','p','lp','b'].includes(k)).map(([k,v])=>k+'='+(Array.isArray(v)?v.join('/'):v)).join(' ');
    const f=Math.min(n-1,Math.round(e.t/rec.dt));console.log(`   ${e.t.toFixed(2).padStart(7)}s${clk(C,e.tf)} ${e.type.padEnd(11)} b${e.b??'-'} 橫傾 ${G[f*6].toFixed(0).padStart(4)}° 縱傾 ${G[f*6+1].toFixed(0).padStart(4)}° ${ex}`)}
  console.log('   剛體：'+rec.bodies.map(b=>`${b.id}:${b.name}(${b.kind}) ${b.t0.toFixed(1)}–${b.t1<0?'end':b.t1.toFixed(1)}`).join('、'));
  // 各剛體縱傾、橫傾（畫圖用）
  const bs=[];for(let id=0;id<rec.nb;id++){const B=rec.bodies[id];if(!B||B.kind==='turret')continue;const tr=[],rl=[],y=[],m=new Float64Array(16);for(let f=0;f<n;f++){const t=f*rec.dt;if(!Y.alive(rec,id,t)){tr.push(null);rl.push(null);y.push(null);continue}Y.sample(rec,id,t,m);tr.push(+(Math.asin(Math.max(-1,Math.min(1,m[9])))*57.296).toFixed(2));rl.push(+(Math.atan2(-m[1],m[5])*57.296).toFixed(2));y.push(+(m[13]+m[5]*B.gc[1]+m[9]*B.gc[2]).toFixed(2))}bs.push({id,name:B.name,tr,rl,y})}
  const J={name,label:C.label,dt:rec.dt,n,clock:C.clock||null,G:Array.from(G).map(v=>+v.toFixed(3)),ev:rec.ev.map(e=>({t:e.t,type:e.type,b:e.b})),bodies:bs,us,o};
  fs.writeFileSync(path.join(OUT,name+'.json'),JSON.stringify(J));res[name]={dur:rec.dur,us:+us.toFixed(1),mr:+mr.toFixed(1),mt:+mt.toFixed(1),flood:Math.round(mf),r90,ev:cnt,nb:rec.nb};
  if(png)cp.execFileSync('python3',[path.join(__dirname,'plot.py'),path.join(OUT,name+'.json'),path.join(OUT,name+'.png')],{stdio:'inherit'})}
{let old={};try{old=JSON.parse(fs.readFileSync(path.join(OUT,'summary.json'),'utf8'))}catch(e){}fs.writeFileSync(path.join(OUT,'summary.json'),JSON.stringify(Object.assign(old,res),null,1))}   // 只跑部分情境時保留其他情境的結果
