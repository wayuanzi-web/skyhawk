// v0.57：接著玩（四種關卡）、沉沒物理接回一致、備份碼、鍵衝突搬移、戰績損壞復原
process.env.LAZY='1';const {open}=require('./lib');let bad=0;const ck=(n,ok,x)=>{if(!ok)bad++;console.log(ok?'通過':'失敗',n,x===undefined?'':JSON.stringify(x))};
const ready=p=>p.waitForFunction(()=>window.__G&&__G.SAV&&__G.PARTS&&__G.ENE.mig29.src,null,{timeout:120000});
(async()=>{const W=+process.env.W||844,H=+process.env.H||390;const {b,p,errs}=await open({viewport:{width:W,height:H},hasTouch:true,isMobile:true});await ready(p);
 ck('沒有進度時不顯示接著玩',await p.evaluate(()=>getComputedStyle(document.getElementById('mCont')).display==='none'));
 // 狂暴
 await p.evaluate(()=>{const G=__G;G.M.diff=1;G.start('arena');G.M.t=130;G.CB.kills=7;G.CB.kt={mig29:5,su27:2};G.CB.kb=400;G.P.hp=62;G.P.m9=3;G.ARN.S.w=4;G.ARN.S.up={wh:2,armor:1};G.ARN.mark()});
 const a=await p.evaluate(()=>{const G=__G;const ok=G.SAV.take();return{ok,pl:G.ST.m.arena.plays,x:G.P.pos.x,z:G.P.pos.z,n:G.CB.ene.filter(e=>e.alive).length}});ck('狂暴存檔',a.ok,a);
 await p.reload();await ready(p);await p.waitForTimeout(500);await p.screenshot({path:'/tmp/b_home_'+W+'.png'});
 ck('首頁出現接著玩',await p.evaluate(()=>{const r=document.getElementById('mCont').getBoundingClientRect();return r.height>=44&&r.top>=0&&r.bottom<=innerHeight}),await p.evaluate(()=>document.getElementById('mCont').innerText));
 const ov=await p.evaluate(()=>[...document.querySelectorAll('.cards .card,.hLinks .mb')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect()).filter(r=>r.bottom>innerHeight+1||r.top<-1).length);ck('首頁卡片沒有超出畫面',ov===0,ov);
 await p.tap('#mCont');await p.waitForTimeout(300);
 const c=await p.evaluate(()=>{const G=__G;return{pa:G.M.paused,k:G.CB.kills,kt:G.CB.kt,kb:G.CB.kb,hp:G.P.hp,m9:G.P.m9,wN:G.ARN.S.w,up:G.ARN.S.up,t:Math.round(G.M.t),d:G.M.diff,ar:G.M.arena,pl:G.ST.m.arena.plays,n:G.CB.ene.filter(e=>e.alive).length,x:G.P.pos.x,z:G.P.pos.z}});
 ck('狂暴接回數值',!c.pa&&c.k===7&&c.kt.su27===2&&c.kb===400&&Math.abs(c.hp-62)<2&&c.wN===4&&c.up.wh===2&&c.t>=130&&c.t<145&&c.d===1&&c.ar&&c.pl===a.pl&&Math.hypot(c.x-a.x,c.z-a.z)<3000,c);
 // 切背景會存；結算會清
 await p.evaluate(()=>{localStorage.removeItem('skyhawk_run');Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))});ck('切背景就存',await p.evaluate(()=>!!__G.SAV.get()));
 await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});__G.showResult(false)});ck('結算後清掉',await p.evaluate(()=>!__G.SAV.get()));
 // 演練：地面目標
 await p.evaluate(()=>{const G=__G;document.getElementById('result').style.display='none';G.start('combat');const q=G.GU.filter(u=>u.type==='tank'||u.type==='sam'||u.type==='aaa').slice(0,5);q.forEach(u=>G.guKill(u));G.SAV.take();window.__dead=q.map(u=>G.GU.indexOf(u))});
 const g=await p.evaluate(()=>{const G=__G,D=window.__dead,k=G.GA.kills,gk=G.ST.gk;G.M.mode='menu';G.SAV.go(true);return{k:G.GA.kills===k,gk:G.ST.gk===gk,dead:D.every(i=>{const u=G.GU[i];return u.type==='aaa'?u.hp<=0:!u.alive}),live:G.GU.filter(u=>u.type!=='ship'&&(u.type==='aaa'?u.hp>0:u.alive)).length,pa:G.M.paused}});ck('演練接回地面目標',g.k&&g.gk&&g.dead&&g.live>0&&g.pa,g);
 // 峽谷檢查點
 const m=await p.evaluate(()=>{const G=__G;G.start('mission');const n0=G.SAV.can();G.spawn(3);G.M.t=88;G.SAV.take();G.M.mode='menu';G.SAV.go(true);return{n0,cp:G.M.cp,t:G.M.t,st:G.M.stage}});ck('峽谷：甲板上不存、檢查點接回',!m.n0&&m.cp===3&&m.t===88&&m.st==='sam',m);
 // 大和：打一輪 → 重載 → 比對；物理往後跑 20 秒要跟沒中斷一樣
 await p.evaluate(()=>{__G.M.mode='menu';__G.openMenu(false);__G.start('yamato')});await p.waitForFunction(()=>__G.MDL.done('yam')&&!__G.M.paused,null,{timeout:180000});
 const y=await p.evaluate(()=>{const G=__G,Y=G.YM,V=(x,y,z)=>new G.THREE.Vector3(x,y,z),B=Y.bb;for(const u of [-20,5])G.ymHit(B,'hpn',V(17,-3,u));G.ymHit(B,'hpn',V(3,-3,-110));const t=B.zones.find(z=>z.id==='T1');G.ymHit(B,'bomb',t.p.clone());G.ymHit(B,'bomb',t.p.clone());const cv=Y.cvs[0];G.ymHit(cv,'bomb',V(0,cv.fdY,-30));const dd=Y.ships.find(s=>s.kind==='dd');const sm=G.SINKCIN.mode;G.SINKCIN.mode='off';dd.hp=.1;G.ymHit(dd,'agm',V(0,3,0));G.SINKCIN.mode=sm;
   const L=G.SPH.live;L.step(600);Y.t=77;const t0=performance.now(),ok=G.SAV.take(),ms=performance.now()-t0,raw=localStorage.getItem('skyhawk_run');G.M.paused=true;const q={fl:L.flood(),r:L.roll()};L.step(1200);
   return{ok,ms:+ms.toFixed(1),kb:raw.length/1024|0,q,z:{fl:L.flood(),r:L.roll()},hits:B.hits.length,aa:B.aa.filter(a=>!a.alive).length,ha:B.ha.filter(a=>!a.alive).length,zd:B.zones.filter(z=>z.dead).length,eng:B.eng,cvhp:cv.hp,cvz:cv.zones.filter(z=>z.dead).length,sc:cv.scor.length,st:JSON.parse(raw).Y.st,dd:Y.ships.filter(s=>!s.alive).length,raw}});
 ck('大和存檔',y.ok&&y.kb<900,{ms:y.ms,kb:y.kb,q:y.q});
 await p.evaluate(r=>{const o=JSON.parse(r);__G.SAV.take=()=>false;localStorage.setItem('skyhawk_run',r)},y.raw);await p.reload();await ready(p);await p.waitForTimeout(300);await p.evaluate(()=>{__G.SAV.go(true)});await p.waitForFunction(()=>__G.M.mode==='yamato'&&__G.MDL.done('yam')&&__G.SPH.live,null,{timeout:180000});
 const z=await p.evaluate(()=>{const G=__G,Y=G.YM,B=Y.bb,cv=Y.cvs[0],L=G.SPH.live;G.M.paused=true;const q={fl:L.flood(),r:L.roll()};const h=L.S.o.cf;L.step(1200);return{q,z:{fl:L.flood(),r:L.roll()},hits:B.hits.length,aa:B.aa.filter(a=>!a.alive).length,ha:B.ha.filter(a=>!a.alive).length,zd:B.zones.filter(z=>z.dead).length,eng:B.eng,cvhp:cv.hp,cvz:cv.zones.filter(z=>z.dead).length,sc:cv.scor.length,dd:Y.ships.filter(s=>!s.alive).length,t:Y.t,st:Y.st,pl:G.ST.m.yamato.plays,vis:Y.ships.filter(s=>!s.alive).every(s=>!s.root.visible)}});
 ck('大和接回：損傷一致',['hits','aa','ha','zd','eng','cvhp','cvz','sc','dd'].every(k=>Math.abs(z[k]-y[k])<.02)&&Math.abs(z.t-77)<1&&z.vis&&z.pl===1,z);
 ck('大和接回：進水與橫傾一致',Math.abs(z.q.fl-y.q.fl)<y.q.fl*.01+1&&Math.abs(z.q.r-y.q.r)<.05,[y.q,z.q]);ck('再跑 20 秒仍一致',Math.abs(z.z.fl-y.z.fl)<y.z.fl*.02&&Math.abs(z.z.r-y.z.r)<.2,[y.z,z.z]);
 await p.evaluate(()=>{document.getElementById('mResume').click()});await p.waitForTimeout(4000);ck('大和接回後能繼續跑',await p.evaluate(()=>!__G.M.paused&&__G.YM.t>77&&isFinite(__G.YM.bb.roll)));
 // 壞存檔
 await p.evaluate(()=>{__G.M.mode='menu';__G.openMenu(false);localStorage.setItem('skyhawk_run','{"v":1,"m":"yamato","at":'+Date.now()+',"d":0,"M":{},"Y":{}}');__G.SAV.go(false)});ck('存檔壞掉→回首頁、清掉',await p.evaluate(()=>__G.M.mode==='menu'&&!__G.SAV.get()));
 // 備份碼
 const k=await p.evaluate(()=>{const G=__G;G.ST.m.arena.best=4321;G.SKB.add('capR');const t=G.BAK.make(),o=G.BAK.read(' 備份：\n'+t+'\n');const evil=G.BAK.stats({v:1,m:{arena:{best:'<img src=x>',plays:3},x:{}},kt:{mig29:'9'},gk:-5});return{t:t.length,ok:!!o,best:o.s.m.arena.best,sk:o.b.capR,bad:G.BAK.read(t.slice(0,60)+'A'+t.slice(61)),evil}});
 ck('備份碼來回、改壞會拒收、髒資料變數字',k.ok&&k.best===4321&&k.sk>=1&&k.bad===null&&k.evil.m.arena.best===0&&!k.evil.m.x&&k.evil.gk===0,k);
 const t=await p.evaluate(()=>{const t=__G.BAK.make();localStorage.clear();return t});await p.reload();await ready(p);await p.evaluate(()=>document.getElementById('mSet').click());await p.waitForTimeout(300);await p.evaluate(()=>document.getElementById('bakI').click());await p.fill('#bakA',t);await p.screenshot({path:'/tmp/b_set_'+W+'.png'});await Promise.all([p.waitForNavigation({timeout:60000}),p.evaluate(()=>document.getElementById('bakI').click())]);await ready(p);
 ck('還原後戰績回來',await p.evaluate(()=>__G.ST.m.arena.best===4321&&__G.SKB.n()>=1));
 // 舊鍵衝突、壞戰績
 await p.evaluate(()=>{localStorage.removeItem('skyhawk_skb');localStorage.setItem('skyhawk_sink','{"mag1":2}')});await p.reload();await ready(p);ck('圖鑑搬到新鍵、過場設定不受影響',await p.evaluate(()=>{const a=__G.SKB.get().mag1===2,b=__G.SINKCIN.mode==='full';document.querySelector('[data-sk=short]').click();return a&&b&&__G.SKB.get().mag1===2}));
 await p.evaluate(()=>{localStorage.setItem('skyhawk_stats','{"v":1,"m":{"are');window.addEventListener('pagehide',e=>e.stopImmediatePropagation(),true);__G.ST.m={}});await p.addInitScript(()=>{if(!sessionStorage.x){sessionStorage.x=1;localStorage.setItem('skyhawk_stats','{"v":1,"m":{"are')}});await p.reload();await ready(p);ck('戰績壞掉→用上一份',await p.evaluate(()=>__G.ST.m.arena&&__G.ST.m.arena.best===4321),await p.evaluate(()=>localStorage.getItem('skyhawk_stats_bad')));
 await p.evaluate(()=>document.getElementById('mCred').click());await p.waitForTimeout(200);await p.screenshot({path:'/tmp/b_cred_'+W+'.png'});
 ck('頁面錯誤 0',!errs.length,errs.slice(0,4));await b.close();process.exit(bad?1:0)})().catch(e=>{console.error(e);process.exit(1)});
