// v0.53：機砲、敵彈、高砲每秒傷害與幀率無關（20–120 fps，差 ≤5%）。目標橫擺、砲口散布都用固定亂數；NOW=1 只印不判定
const {open}=require('./lib');(async()=>{const {b,p,errs}=await open();await p.waitForFunction(()=>window.__G&&__G.PARTS&&__G.ENE.mig29.src,{timeout:90000});
const FP=[20,30,40,60,120];let bad=0;
const R=await p.evaluate(FP=>{const G=__G,P=G.P,out={};let sd=1;Math.random=()=>(sd=(sd*16807)%2147483647)/2147483647;window.requestAnimationFrame=()=>0;
 const gun=(amp,fps,T)=>{sd=7;G.start('combat');G.M.paused=true;G.CB.ene.length=0;G.spawnEne(1,'mig29');const e=G.CB.ene[0],dt=1/fps;let dmg=0,m0=P.mzN||0;G.bullets&&(G.bullets.items.length=0);P.fireCd=0;
  for(let i=1;i<=T*fps;i++){const t=i*dt,t0=t-dt,E=t=>[amp*Math.sin(1.7*t),4998.2,-250*t-600];
   const a=E(t0),c=E(t);e.pos.set(...a);e.vel.set((c[0]-a[0])/dt,0,-250);e.hp=1e6;e.alive=true;P.pos.set(0,5000,-250*t);P.vel.set(0,0,-250);P.q.set(0,0,0,1);P.hp=1e6;P.state='fly';P.onDeck=false;P.ammo=578;G.inp.fire=true;G.M.waveT=1e9;G.M.samT=1e9;
   const h=G.CB.clk;G.updWorld(dt);dmg+=1e6-e.hp;G.M.msgT=0}
  G.inp.fire=false;return[dmg/T,((P.mzN||0)-m0)/T,dmg/12]};
 const aaa=(fps,T)=>{sd=11;const R0=Math.random;Math.random=()=>.5+(R0()-.5)*.12;/* 縮小砲手誤差，讓命中夠多、量的是彈道而不是運氣 */G.start('combat');G.M.paused=true;G.CB.ene.length=0;const a=G.AAA[0],dt=1/fps;let dmg=0,n=0;G.shells.items.length=0;const er=0;
  for(const q of G.AAA)if(q!==a)q.hp=0;a.hp=3;a.t=0;a.cd=0;
  for(let i=1;i<=T*fps;i++){const t=i*dt,w=.6,r=260,x=a.pos.x+r*Math.sin(w*t),z=a.pos.z+r*Math.cos(w*t);P.pos.set(x,a.pos.y+150,z);P.vel.set(r*w*Math.cos(w*t),0,-r*w*Math.sin(w*t));P.hp=1e6;P.state='fly';P.onDeck=false;G.M.waveT=1e9;G.M.samT=1e9;for(const u of G.GU)if(u.type!=='aaa')u.alive=false;G.CB.ene.length=0;G.updWorld(dt);const d=1e6-P.hp;if(d>0){dmg+=d;n++}}
  Math.random=R0;return[dmg/T,n]};
 const ene=(fps,T)=>{sd=13;G.start('arena');G.M.paused=true;G.CB.ene.length=0;const dt=1/fps;let dmg=0,n=0;G.shells.items.length=0;
  // 只測彈道與命中：等間隔射向玩家（與敵機機砲同一種子彈），玩家等速橫飛
  let cd=0;for(let i=1;i<=T*fps;i++){const t=i*dt;P.pos.set(230*t%1e5,5000,0);P.vel.set(230,0,0);P.hp=1e6;P.state='fly';P.onDeck=false;G.M.waveT=1e9;G.CB.ene.length=0;
   const pre=P.hp;G.updWorld(dt);const d=pre-P.hp;if(d>0){dmg+=d;n++}
   cd-=dt;while(cd<=0){cd+=.1;const s=P.pos.clone();s.z+=700;s.x+=0;const v=P.pos.clone().addScaledVector(P.vel,.7).sub(s).normalize();v.x+=(Math.random()-.5)*.03;v.y+=(Math.random()-.5)*.03;v.normalize();G.shells.items.push({p:s,v:v.multiplyScalar(1000),t:2,src:null,sn:'敵機'})}}
  return[dmg/T,n]};
 for(const f of FP){out[f]={g60:gun(6,f,150),g200:gun(25,f,400),aaa:aaa(f,1200),ene:ene(f,450)}}return out},FP);
for(const k of ['g60','g200','aaa','ene']){const v=FP.map(f=>R[f][k][0]),lo=Math.min(...v),hi=Math.max(...v),d=(hi-lo)/((hi+lo)/2)*100,ok=d<=5;if(!ok&&!process.env.NOW)bad++;console.log(ok?'通過':'失敗',{g60:'機砲（目標小幅橫擺）',g200:'機砲（目標大幅橫擺）',aaa:'高砲',ene:'敵彈'}[k],FP.map((f,i)=>f+'fps '+v[i].toFixed(1)+'（'+Math.round(R[f][k][k[0]==='g'?2:1])+' 中）').join('  '),'差 '+d.toFixed(1)+'%')}
console.log('射速',FP.map(f=>R[f].g60[1].toFixed(1)).join(' '));console.log('頁面錯誤',errs.length,errs.slice(0,2).join('|'));await b.close();process.exit(bad||errs.length?1:0)})().catch(e=>{console.error(e);process.exit(1)});
