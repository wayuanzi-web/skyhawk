// 潛望鏡伏擊（新操控）勝率：像真人的打法（看到命中機會變綠才射、反應慢、瞄偏）。用法 node test/ctl_win.js [局數]
const {play,DIFF}=require('../sub/core2.js'),{human}=require('./ctl_bots.js'),N=+process.argv[2]||600,tol=N<1000?3:0;let bad=0;const ck=(n,ok,x)=>{if(!ok)bad++;console.log(ok?'通過':'失敗',n,JSON.stringify(x))};
const W=(df,m)=>{let w=0;for(let i=1;i<=N;i++)w+=play(i,human(m),DIFF[df]).win?1:0;return +(w/N*100).toFixed(1)};
for(const [df,lo,hi] of [['easy',70,96],['normal',50,82],['real',38,62]]){const R={peri:W(df,'peri'),mix:W(df,'mix'),deep:W(df,'deep'),home:W(df,'home')};console.log(df,JSON.stringify(R));ck(df+' 升鏡 '+lo+'–'+hi+'%',R.peri>=lo-tol&&R.peri<=hi+tol,R.peri);ck(df+' 深處比升鏡低 5–30 點',R.peri-R.deep>=5-tol&&R.peri-R.deep<=30+tol,[R.peri,R.deep]);ck(df+' 只用尋聲不會贏',R.home<=10,R.home);ck(df+' 帶尋聲打驅逐艦有幫助',R.mix>=R.peri-1&&R.mix-R.peri<=16+tol,[R.peri,R.mix])}
console.log(bad?'有 '+bad+' 項失敗':'全部通過');process.exit(bad?1:0)
