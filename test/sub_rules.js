// 潛艇灰模規則測試（不開瀏覽器）：各種打法的勝率、一局長度、開局可打、同種子結果相同。用法 node test/sub_rules.js [局數]
const {play,create,windowOf,C,DIFF}=require('../sub/core.js'),{mk,LIST}=require('./sub_bots.js');const N=+process.argv[2]||400;let bad=0;const ck=(n,ok,x)=>{if(!ok)bad++;console.log(ok?'通過':'失敗',n,x===undefined?'':JSON.stringify(x))};
const R={},med=a=>a.sort((x,y)=>x-y)[a.length>>1]||0;for(const k in LIST){const g=[];for(let i=1;i<=N;i++)g.push(play(i,mk(LIST[k][1])));const p=f=>+(100*g.filter(f).length/N).toFixed(1);R[k]={w:p(x=>x.win),s3:p(x=>x.stars===3),t:med(g.map(x=>x.wall))};console.log(LIST[k][0],'勝',R[k].w+'%','三星',R[k].s3+'%','實際',R[k].t.toFixed(0)+'秒')}
const g=R.good.w;ck('好打法 60–85%',g>=60&&g<=85,g);ck('聽不出回音停低 20 點以上',R.deaf.w<=g-20,R.deaf.w);const w=['w6','w8','w12','w18','w22'].map(k=>R[k].w);ck('全速蛇行低 15 點以上',Math.max(...w)<=g-15,w);
for(const k of ['cf','cm','stare','rnd'])ck(LIST[k][0]+' ≤10%',R[k].w<=10,R[k].w);ck('會開船有用：接敵不轉舵低 12 點以上',R.nosteer.w<=g-12,R.nosteer.w);ck('穩打法低於好打法、拿不到三顆星',R.steady.w<g&&R.steady.s3===0,R.steady);ck('亂放誘餌不高於好打法',R.decbad.w<=g,R.decbad.w);
for(const k of ['ddfirst','ddlate'])ck(LIST[k][0]+'：最多高 5 點、三星不更多',R[k].w<=g+5&&R[k].s3<=R.good.s3,R[k]);ck('一局實際中位 4–6 分鐘',R.good.t>=240&&R.good.t<=360,R.good.t);
let lo=0,rd=0;for(let i=1;i<=1000;i++){const G=create({seed:i});rd+=G.redraw>0;if(G.redraw>=19)lo++}ck('開局都打得到（1,000 局）',lo===0,{重抽比例:(rd/10).toFixed(1)+'%'});
let df=0;for(let i=1;i<=20;i++)if(JSON.stringify(play(i,mk({})))!==JSON.stringify(play(i,mk({}))))df++;ck('同種子結果相同',df===0);
// 三種難度與損管三選一
for(const [d,lo2,hi] of [['easy',85,97],['normal',60,85],['real',45,65]]){let w=0;const P=[];for(let i=1;i<=N;i++){w+=play(i,mk({}),DIFF[d]).win;const h=play(i,mk({dc:'hold'}),DIFF[d]);if(h.pops.length)P.push({b:h.pops[0],hold:h.win,pump:play(i,mk({dc:'pump'}),DIFF[d]).win,seal:play(i,mk({dc:'seal'}),DIFF[d]).win})}
 const e=f=>{const a=P.filter(o=>f(o.b)),q={n:a.length};for(const k of ['pump','seal','hold'])q[k]=+(100*a.filter(o=>o[k]).length/(a.length||1)).toFixed(1);return q};w=+(100*w/N).toFixed(1);ck(d+' 好打法 '+lo2+'–'+hi+'%',w>=lo2&&w<=hi,w);
 if(d==='normal'){const a=e(b=>b.rl<=1),m=e(b=>b.rl>=2),x=e(b=>b.z==='bow'),y=e(b=>b.z==='stern');ck('損管：剩 0–1 輪撐著不吃虧、還有 2 輪以上抽水比撐著好、艉艙別封',a.hold>=Math.max(a.pump,a.seal)-3&&m.pump>m.hold&&y.seal<y.pump,{剩一輪內:a,兩輪以上:m,艏:x,艉:y});ck('損管：艏艙封艙不輸抽水',x.seal>=x.pump-1.5,x)}}
console.log(bad?'有 '+bad+' 項失敗':'全部通過');process.exit(bad?1:0);
