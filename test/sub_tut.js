// 潛艇引導教學（不開瀏覽器）：照提示操作走得完；不急轉走不完；慢半拍也學得會。node test/sub_tut.js
const {create,tutor,TUTK}=require('../sub/core.js');let bad=0;const ck=(n,ok,x)=>{if(!ok)bad++;console.log(ok?'通過':'失敗',n,x===undefined?'':JSON.stringify(x))};
// 只看教學給的段落 T.k 與亮著的鍵
const run=(seed,o={})=>{const G=create({seed,K:TUTK}),T=tutor(G),seq=[];let th=0,since=0,k='';T.update();while(!G.over){if(T.k!==k){k=T.k;since=G.t;seq.push(k);if(k==='cut')th=G.S.h+1.9}const S=G.S,ready=G.t-since>(o.react||1),A={up:S.up,z:S.zt};A.h=G.alarm<0?G.advise().h:S.h;
   if(ready){if(k==='look')A.up=1;if(k==='down')A.up=0;if(k==='near'){A.thr='s';if(S.susp<55||S.up)A.up=G.info().run<1250}if(k==='shoot'||k==='again'){A.deep=true;A.fire=G.info().deepOK}if(k==='wait')A.up=0;if(k==='dive'){A.up=0;A.z=60}if(k==='slow')A.thr='s';if((k==='cut'||k==='hold')&&!o.noturn){A.thr=o.nofull?'m':'f';A.h=th}}
   G.step(A);T.update()}return{over:G.over,t:Math.round(G.t),tries:T.tries,seq:seq.join(),hits:G.deepHits}};
const N=200,g=[...Array(N)].map((_,i)=>run(i+1)),ok=g.filter(r=>r.over==='學會');ck('照提示：都走得完',ok.length===N,g[0]);const t=ok.map(r=>r.t).sort((a,b)=>a-b);ck('照提示：中位 ≤240 秒、多數一次學會',t[N>>1]<=240&&ok.filter(r=>r.tries===0).length>=N*.7,{中位:t[N>>1],最長:t[N-1],一次:ok.filter(r=>r.tries===0).length});ck('照提示：會學到發射',ok.filter(r=>/shoot/.test(r.seq)&&r.hits>0).length>=N*.95,ok.filter(r=>r.hits>0).length);
const b=[...Array(40)].map((_,i)=>run(i+1,{noturn:1}));ck('完全不急轉：走不完',b.every(r=>r.over!=='學會'),b[0].over+b[0].tries);const f=[...Array(40)].map((_,i)=>run(i+1,{nofull:1}));ck('轉了但沒開全速：走不完',f.every(r=>r.over!=='學會'),f[0].tries);
const s=[...Array(N)].map((_,i)=>run(i+1,{react:4}));ck('反應 4 秒：也學得會',s.every(r=>r.over==='學會'),s.map(r=>r.tries).reduce((a,c)=>Math.max(a,c)));console.log(bad?'有 '+bad+' 項失敗':'全部通過');process.exit(bad?1:0);
