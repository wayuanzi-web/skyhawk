// v0.54 打法表（離線，直接用 tools/phys/yphys.js ＋ sink_game.js 裡 SPHG 區塊的規則）：說明怎麼寫，結果就要怎樣
const fs=require('fs'),path=require('path'),R=path.join(__dirname,'../..'),Y=require(R+'/tools/phys/yphys.js');
const g=fs.readFileSync(R+'/tools/phys/sink_game.js','utf8'),src=g.slice(g.indexOf('/*==SPHG_BEGIN==*/'),g.indexOf('/*==SPHG_END==*/'));const {SPHG,sphRuleHit,sphRuleStep}=new Function(src+';return {SPHG,sphRuleHit,sphRuleStep}')();
const ix=fs.readFileSync(R+'/index.html','utf8');const OFF=eval(ix.match(/off:\{bb:(\[\[.*?\]\]),dd/)[1]);
let fail=0;const ok=(c,m,x)=>{console.log(c?'通過':'失敗',m,x||'');if(!c)fail++};
let sd=1;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
function run(hits,T=420){const L=Y.create({tc:30,lock3:1,v0:0,name:'game',torpA:7,torpY:-3},[]),S=L.S;let hold=0,t=0,i=0;const last=hits[hits.length-1][0];
  for(let n=0;n<T*60;n++){while(i<hits.length&&t>=hits[i][0]-1e-9){const h=hits[i++],n0=S.F.length;L.hit(h[1],h[2],h[3],h[4]);if(h[1]==='bomb'||h[1]==='agm')sphRuleHit(S,Y.MAGS,h[1],n0)}L.step(1);sphRuleStep(S);t+=1/60;
    const rl=Math.abs(L.roll()),deep=L.deckUnder()&&L.flood()>=15000;if(deep||rl>35)hold+=1/60;else hold=Math.max(0,hold-.5/60);
    if(S.cr||S.J.length||S.magN||hold>3||S.B.length>1){const R=Y.recorder({tc:60,lock3:0,tMax:200,name:'game',seed:5},[],L.snap(),20);while(!R.run(6000));return{t:Math.round(t),after:Math.round(t-last),mag:!!S.magN,cap:R.rec.ev.some(e=>e.type==='capsize')}}}
  return{t:null,roll:+L.roll().toFixed(1)}}
const hp=(z,n,dt,sg=-1)=>Array.from({length:n},(_,i)=>[i*dt,'torp',sg*18.5,1.6,OFF[z+1][i%6]+(rnd()-.5)*12]),bm=(w,zs,dt=2)=>zs.map((z,i)=>[i*dt,w,0,11.6,z]);
for(const [z,nm] of [[0,'舯'],[1,'艉']])for(const dt of [2,8,20]){const r=[];for(let k=0;k<4;k++)r.push(run(hp(z,6,dt,k%2?1:-1)));ok(r.every(q=>q.t!==null&&q.after<=180&&q.cap),`${nm}部同舷 6 發（隔 ${dt} 秒）：末發後 180 秒內翻覆`,r.map(q=>q.after).join('/'))}
{const r=[];for(let k=0;k<4;k++)r.push(run(hp(0,3,8)));ok(r.every(q=>q.t!==null),'舯部同舷 3 發：會沉',r.map(q=>q.after).join('/'))}
{const r=run(hp(-1,6,4));ok(r.t===null,'艏部 6 發：不翻覆',r.roll+'°')}
{const r=run(hp(0,2,4));ok(r.t===null,'舯部 2 發：不沉',r.roll+'°')}
{const r=run([...hp(0,3,4,-1),...hp(0,3,4,1)].sort((a,b)=>a[0]-b[0]));ok(r.t===null&&Math.abs(r.roll)<3,'兩舷各 3 發：不翻覆',r.roll+'°')}
for(const [n,h] of [['二號砲塔炸彈 3',bm('bomb',[-27.2,-27.2,-27.2])],['二號砲塔炸彈 6',bm('bomb',Array(6).fill(-27.2))],['一號砲塔炸彈 3',bm('bomb',Array(3).fill(-49.8))],['三號砲塔炸彈 3',bm('bomb',Array(3).fill(62.5))],['一二號交界炸彈 3+3',bm('bomb',[-39,-37,-39,-37,-39,-37])],['二號＋艦橋前炸彈 3+3',bm('bomb',[-27,-8,-27,-8,-27,-8])],['對地飛彈 3',bm('agm',[-27.2,-27.2,-27.2])],['對地飛彈 6',bm('agm',Array(6).fill(-27.2))]]){const r=run(h);ok(r.t!==null&&r.mag&&r.t>=90,n+'：殉爆，首彈起 ≥90 秒',r.t+' 秒')}
console.log(fail?`失敗 ${fail} 項`:'全部通過');process.exit(fail?1:0);
