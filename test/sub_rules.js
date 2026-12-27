// 潛艇灰模規則測試（不開瀏覽器）：各種打法的勝率、一局長度、開局可打、同種子結果相同。用法 node test/sub_rules.js [局數]
const {play,create,windowOf,C,DIFF}=require('../sub/core.js'),{mk,LIST}=require('./sub_bots.js');const N=+process.argv[2]||400;let bad=0;const ck=(n,ok,x)=>{if(!ok)bad++;console.log(ok?'通過':'失敗',n,x===undefined?'':JSON.stringify(x))};
const R={},med=a=>a.sort((x,y)=>x-y)[a.length>>1]||0;for(const k in LIST){const g=[];for(let i=1;i<=N;i++)g.push(play(i,mk(LIST[k][1])));const p=f=>+(100*g.filter(f).length/N).toFixed(1);R[k]={w:p(x=>x.win),s3:p(x=>x.stars===3),t:med(g.map(x=>x.wall))};console.log(LIST[k][0],'勝',R[k].w+'%','三星',R[k].s3+'%','實際',R[k].t.toFixed(0)+'秒')}
const g=R.good.w;ck('好打法 60–85%',g>=60&&g<=85,g);ck('聽不出回音停低 20 點以上',R.deaf.w<=g-20,R.deaf.w);const w=['w6','w8','w12','w18','w22'].map(k=>R[k].w);ck('全速蛇行低 15 點以上',Math.max(...w)<=g-15,w);
for(const k of ['cf','cm','stare','rnd'])ck(LIST[k][0]+' ≤10%',R[k].w<=10,R[k].w);ck('會開船有用：接敵不轉舵低 12 點以上',R.nosteer.w<=g-12,R.nosteer.w);ck('穩打法低於好打法、拿不到三顆星',R.steady.w<g&&R.steady.s3===0,R.steady);ck('亂放誘餌不高於好打法',R.decbad.w<=g,R.decbad.w);
for(const k of ['ddfirst','ddlate'])ck(LIST[k][0]+'：最多高 5 點、三星不更多',R[k].w<=g+5&&R[k].s3<=R.good.s3,R[k]);ck('一局實際中位 4–6 分鐘',R.good.t>=240&&R.good.t<=360,R.good.t);
let lo=0,rd=0;for(let i=1;i<=1000;i++){const G=create({seed:i});rd+=G.redraw>0;if(G.redraw>=19)lo++}ck('開局都打得到（1,000 局）',lo===0,{重抽比例:(rd/10).toFixed(1)+'%'});
let df=0;for(let i=1;i<=20;i++)if(JSON.stringify(play(i,mk({})))!==JSON.stringify(play(i,mk({}))))df++;ck('同種子結果相同',df===0);
// v0.80 停車與浮航：停得住、浮得起來、不會變成必勝
for(const k of ['stop','surf','surfesc'])ck(LIST[k][0]+'：不是好方法',R[k].w<=g-30,R[k].w);ck('停車等、回音停才急轉：和好打法差不多',Math.abs(R.stopcut.w-g)<=8,R.stopcut.w);
{const G=create({seed:1});for(let i=0;i<140;i++)G.step({thr:'x',z:18});const v=G.S.v,x=G.S.x,h=G.S.h;for(let i=0;i<100;i++)G.step({thr:'x',rud:1});ck('停車會停住、能原地轉',v<.05&&Math.abs(G.S.x-x)<.1&&G.S.h-h>.15,[v,G.S.h-h]);const g=create({seed:1});for(let i=0;i<220;i++){g.S.susp=0;g.step({thr:'f',z:0})}ck('浮航比潛航全速快 1.5 倍以上',g.S.z===0&&g.S.v>4.63*1.5,[g.S.z,g.S.v])}
// 三種難度與損管三選一
for(const [d,lo2,hi] of [['easy',85,99],['normal',60,85],['real',45,65]]){let w=0;const P=[];for(let i=1;i<=N;i++){w+=play(90000+i,mk({}),DIFF[d]).win;const h=play(i,mk({dc:'hold'}),DIFF[d]);if(h.pops.length)P.push({b:h.pops[0],hold:h.win,pump:play(i,mk({dc:'pump'}),DIFF[d]).win,seal:play(i,mk({dc:'seal'}),DIFF[d]).win})}
 const e=f=>{const a=P.filter(o=>f(o.b)),q={n:a.length};for(const k of ['pump','seal','hold'])q[k]=+(100*a.filter(o=>o[k]).length/(a.length||1)).toFixed(1);return q};w=+(100*w/N).toFixed(1);ck(d+' 好打法 '+lo2+'–'+hi+'%',w>=lo2&&w<=hi,w);
 ck(d+' 損管：一局最多跳一次、普通約一半的局會遇到',P.every(o=>o.b)&&(d!=='normal'||P.length>N*.4&&P.length<N*.65),+(100*P.length/N).toFixed(0)+'%');
 if(d==='normal'){const h=e(()=>true),x=e(b=>b.z==='bow'),y=e(b=>b.z==='stern');ck('損管：放著不管最差，三種差距在 8 點內（沒有必勝也沒有必死的選項）',h.hold<=Math.min(h.pump,h.seal)+(N<1000?4:1)&&Math.max(h.pump,h.seal)-h.hold<8,{全部:h,艏:x,艉:y})}}
console.log(bad?'有 '+bad+' 項失敗':'全部通過');process.exit(bad?1:0);
