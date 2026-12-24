// v0.59 戰役「驅逐艦隊」：只載驅逐艦模型、三步練習、兩波、放著不管會輸、重來、接著玩、換回大和任務正常
if(!process.env.EAGER)process.env.LAZY='1';const {open}=require('./lib');let bad=0;const ck=(n,ok,x)=>{if(!ok)bad++;console.log(ok?'通過':'失敗',n,x===undefined?'':JSON.stringify(x))};const N=+(process.env.N||2);
(async()=>{const {b,p,errs}=await open({viewport:{width:+process.env.W||844,height:+process.env.H||390},hasTouch:true,isMobile:true});await p.waitForFunction(()=>window.__G&&__G.CAMP&&__G.PARTS&&__G.ENE.mig29.src,null,{timeout:90000});
 await p.tap('#mCamp');await p.waitForTimeout(200);await p.screenshot({path:'/tmp/d_menu.png'});await p.tap('#mDD');await p.waitForFunction(()=>__G.MDL.done('dd')&&!__G.M.paused,null,{timeout:60000});
 ck('只下載驅逐艦模型',await p.evaluate(()=>!__G.MDL.done('yam')&&__G.YM.ships.filter(s=>s.root.visible).length===3&&__G.YM.ships.filter(s=>s.kind==='dd'&&!s.cargo).every(s=>!!s.lods)));
 await p.waitForTimeout(1500);await p.screenshot({path:'/tmp/d_l1.png'});
 await p.evaluate(()=>{const G=__G,P=G.P,M=G.M,V=P.pos.constructor;G.SINKCIN.mode='off';const aim=v=>P.aim.copy(v).normalize();
  // 電腦：skill 1＝會選區、對準最近的艦；一次對一艘射 n 枚
  window.__tick=(o)=>{const S=G.CAMP.S,Y=G.YM;if(P.state!=='fly')return;const T=Y.ships.filter(s=>s.alive&&(s.eng===1||S.quiet===false)).sort((a,b)=>a.pos.distanceTo(P.pos)-b.pos.distanceTo(P.pos))[0]||Y.ships.find(s=>s.alive);
    if(S.quiet)G.HZ.z=[-1,1,0][S.k]??0;else G.HZ.z=0;
    const inc=G.CB.msl.filter(m=>m.alive&&m.vsP);if(inc.length&&(P._f=(P._f||0)-.1)<0){G.countermeasure();P._f=1.5}
    if(T){const d=T.pos.distanceTo(P.pos),far=Math.hypot(P.pos.x,P.pos.z);if(d>5500&&!o.turn)aim(T.pos.clone().sub(P.pos).setY(Math.max(-900,1200-P.pos.y)));else{o.turn=d<9000;aim(new V(P.pos.x-T.pos.x,(1500-P.pos.y),P.pos.z-T.pos.z-1))}P.thr=.8;const fl=G.GA.msl.filter(m=>m.hq&&m.tgt===Y.lockS).length;
      if(Y.lockOk&&Y.lockS&&fl<(S.quiet?1:o.n)){const h=P.hpn;act()}}
    else{aim(new V(-P.pos.x,1500-P.pos.y,4000-P.pos.z));P.thr=.6}if(P.pos.y<300){P.aim.y=.3;P.aim.normalize()}};
  const act=()=>G.fireHpn();
  window.__play=(d,smart,n)=>{M.diff=d;G.start('dd');M.paused=true;let t=0;const o={n};while(t<800&&!M.over){if(smart)__tick(o);else{P.aim.set(-P.pos.z+3000,(3500-P.pos.y),P.pos.x).normalize();P.hp=100}G.run(.1);t+=.1}const S=G.CAMP.S;return{win:!!S.win&&M.over&&P.state!=='dead',hp:S.hp,w:S.w,k:S.k,sunk:S.sunk,f:G.YM.st.hpnF,h:G.YM.st.hpnH,sd:G.YM.st.hpnSD,t:Math.round(M.t),why:M.why||'',star:G.ST.m.dd.star||0,php:P.hp|0}}});
 const L=await p.evaluate(()=>__play(1,true,2));ck('首次：三步練習＋兩波打完',L.win&&L.k===3&&L.sunk>=6,L);await p.waitForTimeout(300);await p.screenshot({path:'/tmp/d_res.png'});
 for(const d of [0,1,2]){const r=await p.evaluate(d=>__play(d,false),d);ck('難度'+d+' 放著不管→航母失守',!r.win&&r.hp===0,r)}
 for(const d of [0,1,2]){const R=[];for(let i=0;i<N;i++)R.push(await p.evaluate(d=>__play(d,true,d?2:1),d));const w=R.filter(r=>r.win).length;console.log('  難度'+d+' 勝 '+w+'/'+N,JSON.stringify(R));if(d<2)ck('難度'+d+' 打得贏',w>=Math.ceil(N*.6))}
 // 分區後果：減速、繞圈真的拖住
 const z=await p.evaluate(()=>{const G=__G,V=G.THREE.Vector3;G.M.diff=0;G.start('dd');G.M.paused=true;G.run(1);const D=G.YM.ships.filter(s=>s.kind==='dd'&&!s.cargo),r=()=>D.map(s=>Math.hypot(s.pos.x,s.pos.z)),a=r();G.ymHit(D[0],'hpn',new V(4,-2,-38));G.ymHit(D[1],'hpn',new V(4,-2,38));for(let i=0;i<90;i++){G.P.pos.set(0,3000,-3000);G.run(1)}const b=r();return a.map((q,i)=>Math.round(q-b[i]))});ck('打船頭明顯變慢、打船尾到不了',z[0]<z[2]*.65&&z[1]<z[2]*.3,z);
 // 重來、接著玩
 const q=await p.evaluate(()=>{const G=__G,M=G.M,S=()=>G.CAMP.S;M.diff=1;G.start('dd');M.paused=true;G.run(2);for(const s of G.YM.ships)if(s.alive)G.ymHit(s,'hpn',new G.THREE.Vector3(4,-2,0));G.run(12);const w=S().w,sv=G.SAV.take(),raw=localStorage.getItem('skyhawk_run');S().hp=1;G.CAMP.hit({pos:G.P.pos.clone().set(0,20,0),dmg:30});G.run(6);const o={w,sv,over:M.over,b:document.getElementById('rRetry').textContent,t:document.getElementById('rBody').innerText.slice(0,90)};document.getElementById('rRetry').click();M.paused=true;G.run(1);o.re=[S().w,S().sunk,G.YM.ships.filter(s=>s.alive).length];localStorage.setItem('skyhawk_run',raw);G.SAV.draw();o.c=document.getElementById('mCont').innerText;M.mode='menu';G.SAV.go(true);o.go=[S().w,S().sunk,G.YM.ships.filter(s=>s.alive).length,M.mode];return o});
 ck('第 2 波失守→從第 2 波重來；接著玩也回第 2 波',q.w===2&&q.sv&&q.over&&/第 2 波/.test(q.b)&&q.re.join()==='2,3,3'&&q.go.join()==='2,3,3,yamato',q);
 await p.evaluate(()=>{const G=__G;G.M.diff=1;G.start('dd');G.M.paused=true;G.run(15);const T=G.YM.ships.find(s=>s.alive),P=G.P;P.pos.copy(T.pos).add({x:500,y:230,z:-1500});P.vel.set(-60,-15,200);P.q.setFromUnitVectors(new G.THREE.Vector3(0,0,-1),P.vel.clone().normalize());P.aim.copy(P.vel).normalize();G.M.paused=false});await p.waitForTimeout(1500);await p.screenshot({path:'/tmp/d_w.png'});
 // 沉沒過場只在最後一艘播，播完才結算
 {const c=await p.evaluate(()=>{const G=__G;G.SINKCIN.mode='full';const S=G.CAMP.S;S.w=2;const L=G.YM.ships.filter(s=>s.alive),A=[];for(const s of L){G.ymHit(s,'hpn',new G.THREE.Vector3(4,-2,0));A.push(G.SINKCIN.active)}return A});await p.waitForTimeout(2500);await p.screenshot({path:'/tmp/d_cin.png'});ck('過場只播最後一艘',c.join()==='false,false,true',c);
  await p.evaluate(()=>{const b=[...document.querySelectorAll('button,.btn')].find(e=>/跳過/.test(e.textContent)&&e.offsetParent&&!/訓練/.test(e.textContent));b?b.click():__G.SINKCIN.skip&&__G.SINKCIN.skip()});await p.waitForFunction(()=>__G.M.over,null,{timeout:90000}).catch(()=>{});ck('過場後結算過關',await p.evaluate(()=>__G.M.over&&!__G.SINKCIN.active&&/驅逐艦隊/.test(document.getElementById('rTitle').textContent)&&!/失敗/.test(document.getElementById('rTitle').textContent)),await p.evaluate(()=>[__G.M.over,__G.SINKCIN.active,__G.CAMP.S.w,__G.CAMP.S.end]))}
 // 換回大和任務
 await p.evaluate(()=>{__G.M.mode='menu';__G.openMenu(false);__G.start('yamato')});await p.waitForFunction(()=>__G.MDL.done('yam')&&!__G.M.paused,null,{timeout:180000});ck('之後進大和任務正常',await p.evaluate(()=>!__G.M.ms&&__G.YM.bb.alive&&__G.YM.bb.root.visible&&__G.YM.ships.filter(s=>s.alive).length===6&&__G.wpNow()==='大和'));
 ck('頁面錯誤 0',!errs.length,errs.slice(0,4));await b.close();process.exit(bad?1:0)})().catch(e=>{console.error(e);process.exit(1)});
