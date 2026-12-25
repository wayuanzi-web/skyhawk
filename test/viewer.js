// 模型庫：主選單「模型庫」與擊沉大和簡報「看模型」進入；逐一切換全部模型截圖（test/view_*.png）、精細度、畫質、爆炸、擊落、大和／驅逐艦沉沒（拖時間軸、跳過）、
// R1（物理沉沒）改寫：大和沉沒改由物理錄製（點按後等錄製完成才進過場，等待上限 120 s）；機位名改用物理導演（殉爆遠景）；殉爆時刻改用 P.magF；
//   任務中沉沒：6 發魚叉、迴圈上限 600→6000、P.mode＝'phys'（不再用 S.flL=80 的舊進水捷徑）。
// 手勢（單指旋轉、雙指縮放）、版面（844×390、667×375：按鈕 ≥40 px、在畫面內、點得到、不重疊）、時段切換（重新載入後回到模型庫）；
// 離開後開「擊沉大和」與「實戰演練」確認狀態乾淨；全程不得有頁面錯誤。用法：node test/viewer.js [notod]
const {open}=require('./lib');let fail=0;const ok=(n,c,o)=>{if(!c)fail++;console.log((c?'通過':'失敗')+'  '+n+(o!==undefined?'  '+JSON.stringify(o):''))};
const NOTOD=process.argv.includes('notod');
const ALL=['fa18','mig29','su27','zero','bb','shokaku','zuikaku','dd','cvn','ddg'];
const loaded=()=>{const G=window.__G;return !!(G&&G.PARTS&&G.YM.bb.lods&&G.YM.cvs.every(s=>s.lods)&&G.YM.ships.filter(s=>s.kind==='dd'&&!s.cargo).every(s=>s.lods)&&G.ENE.zero.lod2&&G.ENE.mig29.near&&G.ENE.su27.near&&window.__CV.userData.glb)};
const fr=async(p,n=3)=>{for(let i=0;i<n;i++)await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>r())))};
// 版面：可見的按鈕都 ≥40 px 高、在畫面內、中心點得到、彼此不重疊
const layout=p=>p.evaluate(()=>{const q=[...document.querySelectorAll('#vw .vwB')].filter(b=>b.offsetParent&&getComputedStyle(b).visibility!=='hidden'&&b.closest('#vwList')===null);
  const R=q.map(b=>{const r=b.getBoundingClientRect();return {id:b.id||b.dataset.v||b.dataset.l||b.dataset.vq||b.dataset.vt||b.dataset.sk||b.textContent,x:r.x,y:r.y,w:r.width,h:r.height,b}});
  const bad=[];for(const r of R){if(r.h<40)bad.push('矮:'+r.id+' '+r.h);if(r.x<0||r.y<0||r.x+r.w>innerWidth+.5||r.y+r.h>innerHeight+.5)bad.push('出界:'+r.id);
    const e=document.elementFromPoint(r.x+r.w/2,r.y+r.h/2);if(!e||(e!==r.b&&!r.b.contains(e)))bad.push('擋住:'+r.id+'→'+(e&&(e.id||e.className)))}
  for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const a=R[i],c=R[j];if(a.x<c.x+c.w-.5&&c.x<a.x+a.w-.5&&a.y<c.y+c.h-.5&&c.y<a.y+a.h-.5)bad.push('重疊:'+a.id+'/'+c.id)}
  const P=document.getElementById('vwPanel');return {n:R.length,bad,scroll:P.scrollHeight>P.clientHeight+1,panelW:P.offsetWidth}});
const pick=async(p,id)=>{await p.tap('#vwPick');await p.tap(`#vwList [data-m="${id}"]`);await fr(p,2)};
const stat=p=>p.evaluate(()=>({txt:document.getElementById('vwStat').innerText,tris:__G.VW.tris,mesh:__G.VW.mesh,lod:__G.VW.lodS,calls:__G.VW.rc}));
(async()=>{
const {b,p,errs}=await open({viewport:{width:844,height:390},hasTouch:true,isMobile:true});const cdp=await p.context().newCDPSession(p);
const t0=Date.now();await p.waitForFunction(loaded,null,{timeout:150000});console.log('模型載入',((Date.now()-t0)/1000).toFixed(1)+' s');await p.waitForTimeout(500);
// ---- 主選單按鈕 ----
{const r=await p.evaluate(()=>{const e=document.getElementById('mView').getBoundingClientRect(),el=document.elementFromPoint(e.x+e.width/2,e.y+e.height/2);return {h:e.height,bottom:e.bottom,ih:innerHeight,hit:!!(el&&el.closest('#mView'))}});ok('主選單「模型庫」可點、≥40 px',r.hit&&r.h>=40&&r.bottom<=r.ih,r)}
await p.tap('#mView');await p.waitForTimeout(400);await fr(p,6);
ok('進入模型庫',await p.evaluate(()=>__G.VW.on&&getComputedStyle(document.getElementById('vw')).display==='block'&&document.getElementById('menu').style.display==='none'&&__G.M.mode==='menu'));
// ---- 逐一切換全部模型（由選單點選）＋截圖 ----
const tris={};
for(const id of ALL){await pick(p,id);await p.waitForTimeout(300);await fr(p,2);const s=await stat(p);tris[id]=s.tris;
  const v=await p.evaluate(()=>{const V=__G.VW;return {id:V.m.id,rdy:V.rdy,vis:V.S?V.S.root.visible:V.ene?V.ene.visible:V.m.id==='fa18'?(__G.plane.visible||!!V.l12):true}});
  ok('模型 '+id,v.id===id&&v.rdy&&v.vis&&s.tris>500&&s.calls>0,{tris:s.tris,mesh:s.mesh,lod:s.lod,calls:s.calls});await p.screenshot({path:`test/view_${id}.png`})}
// 清單版面
await p.tap('#vwPick');await p.waitForTimeout(200);
{const r=await p.evaluate(()=>[...document.querySelectorAll('#vwList [data-m]')].map(b=>{const e=b.getBoundingClientRect(),el=document.elementFromPoint(e.x+e.width/2,e.y+e.height/2);return [b.dataset.m,e.height>=40,e.bottom<=innerHeight&&e.right<=innerWidth,!!(el&&el.closest('[data-m]')===b)]}).filter(x=>!(x[1]&&x[2]&&x[3])));ok('模型清單 10 項都點得到',!r.length,r)}
await p.screenshot({path:'test/view_list.png'});await p.tap('#vwPick');await p.waitForTimeout(150);
// ---- 精細度（大和：自動、近景、LOD0–2）----
await pick(p,'bb');await p.evaluate(()=>__G.vwView('q34',true));
await p.waitForFunction(()=>__G.YM.bb.cineOK,null,{timeout:90000}).catch(()=>{});
const L={};for(const l of ['auto','cine','0','1','2']){await p.tap(`#vwLod [data-l="${l}"]`);await p.waitForTimeout(500);await fr(p,3);const s=await stat(p);
  L[l]=await p.evaluate(()=>{const S=__G.YM.bb;return {lv:S.lods.map(o=>o.visible),cine:!!S.cineOn}});L[l].tris=s.tris;L[l].lod=s.lod;if(l==='cine'||l==='2')await p.screenshot({path:`test/view_bb_${l==='cine'?'cine':'lod2'}.png`})}
ok('精細度切換：近景＞LOD0＞LOD1＞LOD2，各層可見正確',L.cine.cine&&!L['0'].cine&&L.cine.tris>L['0'].tris&&L['0'].tris>L['1'].tris&&L['1'].tris>L['2'].tris&&L['1'].lv[1]&&!L['1'].lv[0]&&L['2'].lv[2],Object.fromEntries(Object.entries(L).map(([k,v])=>[k,v.tris+' '+v.lod])));
await p.tap('#vwLod [data-l="auto"]');
// 近看艦橋
await p.tap('#vwV [data-v="close"]');await p.waitForTimeout(1200);await fr(p,3);await p.screenshot({path:'test/view_bb_close.png'});
ok('近看艦橋：鏡頭在 150 m 內',await p.evaluate(()=>__G.cam.position.distanceTo(__G.VW.cpW)<150));
await p.tap('#vwV [data-v="q34"]');await p.waitForTimeout(800);
// ---- 畫質（省電→精緻，即時生效）----
{const q0=await p.evaluate(()=>__G.LOOK.q);await p.tap('#vwQ [data-vq="0"]');await fr(p,4);const a=await p.evaluate(()=>({q:__G.LOOK.q,sh:__G.sun.castShadow,sel:document.querySelector('#vwQ .sel').dataset.vq,set:document.querySelector('#set [data-q].sel').dataset.q}));
  await p.screenshot({path:'test/view_bb_q0.png'});await p.tap(`#vwQ [data-vq="${q0}"]`);await fr(p,4);const c=await p.evaluate(()=>__G.LOOK.q);
  ok('畫質切換即時生效（與設定頁同步）',a.q===0&&!a.sh&&a.sel==='0'&&a.set==='0'&&c===q0,{a,c})}
// ---- 手勢：單指旋轉、雙指縮放 ----
{const o0=await p.evaluate(()=>({yw:__G.VW.o.yw,d:__G.VW.o.d}));const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
  await T('touchStart',[{x:300,y:200,id:1}]);for(let i=1;i<=8;i++)await T('touchMove',[{x:300+i*15,y:200+i*3,id:1}]);await T('touchEnd',[]);await fr(p,2);
  const o1=await p.evaluate(()=>({yw:__G.VW.o.yw,pt:__G.VW.o.pt}));
  await T('touchStart',[{x:250,y:200,id:1},{x:350,y:200,id:2}]);for(let i=1;i<=8;i++)await T('touchMove',[{x:250-i*12,y:200,id:1},{x:350+i*12,y:200,id:2}]);await T('touchEnd',[]);await fr(p,2);
  const o2=await p.evaluate(()=>({d:__G.VW.o.d}));ok('單指拖曳旋轉、雙指張開拉近',Math.abs(o1.yw-o0.yw)>.3&&o2.d<o0.d*.75,{o0,o1,o2})}
await p.tap('#vwV [data-v="q34"]');await p.waitForTimeout(900);
// ---- 爆炸（大和）----
await p.tap('#vwBoom');await p.waitForFunction(()=>__G.YM.bb.fires.length>=3,null,{timeout:30000}).catch(()=>{});await fr(p,2);
{const r=await p.evaluate(()=>({fires:__G.YM.bb.fires.length,puffs:__G.PUFF.all.filter(q=>q.sp.visible).length}));await p.screenshot({path:'test/view_bb_boom.png'});ok('爆炸：起火、冒煙',r.fires>=3&&r.puffs>20,r)}
// ---- 收合面板 ----
await p.tap('#vwFold');await fr(p,3);ok('收合面板',await p.evaluate(()=>document.getElementById('vwPanel').style.display==='none'&&!(__G.cam.view&&__G.cam.view.enabled)));await p.screenshot({path:'test/view_bb_fold.png'});await p.tap('#vwFold');await fr(p,2);
// ---- 大和沉沒：天一號、拖時間軸、換鏡頭、跳過、完全復原 ----
await p.tap('#vwSk [data-sk="ten"]');await p.waitForFunction(()=>__G.SINKCIN.active,null,{timeout:120000}).catch(()=>{});await p.waitForTimeout(300);
{const r=await p.evaluate(()=>{const C=__G.SINKCIN;return {act:C.active,mode:C.P&&C.P.mode,dur:C.P&&C.P.dur,vw:getComputedStyle(document.getElementById('vw')).display,sk:document.getElementById('sk').classList.contains('on')}});ok('大和沉沒過場開始（模型庫介面隱藏）',r.act&&r.mode==='ten'&&r.vw==='none'&&r.sk,r)}
await p.waitForTimeout(1500);
{const bx=await p.evaluate(()=>{const r=document.getElementById('skTLb').getBoundingClientRect();return {x:r.x,w:r.width,y:r.y+r.height/2}});const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
  await T('touchStart',[{x:bx.x+bx.w*.2,y:bx.y,id:1}]);for(let i=1;i<=6;i++)await T('touchMove',[{x:bx.x+bx.w*(.2+i*.045),y:bx.y,id:1}]);await T('touchEnd',[]);await p.waitForTimeout(800);await fr(p,3);
  const r=await p.evaluate(()=>{const C=__G.SINKCIN;return {t:C.t,dur:C.P.dur}});ok('拖曳時間軸到約 47%',Math.abs(r.t/r.dur-.47)<.06,r)}
await p.evaluate(()=>{const C=__G.SINKCIN;C.seek(36);C.cam=Math.max(0,C.cams.findIndex(c=>c.name==='遠景全景'));C.free=null});await fr(p,4);await p.screenshot({path:'test/view_bb_sink.png'});
await p.evaluate(()=>{const C=__G.SINKCIN;C.seek((C.P.magF??C.P.dur*.6)+1.5);C.cam=Math.max(0,C.cams.findIndex(c=>c.name==='殉爆遠景'))});await fr(p,4);await p.screenshot({path:'test/view_bb_sink2.png'});
await p.tap('#skSkip');await p.waitForTimeout(400);await fr(p,4);
{const r=await p.evaluate(()=>{const G=__G,S=G.YM.bb,C=G.SINKCIN;return {act:C.active,left:C.left.length,vw:getComputedStyle(document.getElementById('vw')).display,vis:S.root.visible,alive:S.alive,cap:S.cap,sinkP:!!S.sinkP,pcs:!!S.pcs,aft:!!(S.ysk&&S.ysk.aft),roll:S.roll,sinkY:S.sinkY,tq:S.tilt.quaternion.w,others:G.YM.ships.filter(x=>x!==S&&x.root.visible).length,pos:[S.pos.x,S.pos.z]}});
  ok('跳過後大和完全復原、回到模型庫',!r.act&&!r.left&&r.vw==='block'&&r.vis&&r.alive&&!r.cap&&!r.sinkP&&!r.pcs&&!r.aft&&r.roll===0&&r.sinkY===0&&Math.abs(r.tq-1)<1e-6&&!r.others&&r.pos[0]===1800&&r.pos[1]===16000,r)}
await p.screenshot({path:'test/view_bb_after.png'});
// 再看一次（可重複）：彈藥庫直擊，播到結束
await p.tap('#vwSk [data-sk="mag"]');await p.waitForFunction(()=>__G.SINKCIN.active,null,{timeout:120000}).catch(()=>{});await p.waitForTimeout(200);
{const d=await p.evaluate(()=>{const C=__G.SINKCIN;C.spd=2;return C.active&&C.P.mode==='mag'?C.P.dur:0});ok('可重複播放（彈藥庫直擊）',d>0,{dur:d});await p.evaluate(()=>{const C=__G.SINKCIN;C.seek(C.P.dur-1)});await p.waitForFunction(()=>!__G.SINKCIN.active,null,{timeout:20000}).catch(()=>{});await fr(p,4);
  const r=await p.evaluate(()=>({vw:getComputedStyle(document.getElementById('vw')).display,vis:__G.YM.bb.root.visible,alive:__G.YM.bb.alive}));ok('播完自動回到模型庫並復原',r.vw==='block'&&r.vis&&r.alive,r)}
// ---- 驅逐艦沉沒（斷背）----
await pick(p,'dd');await p.waitForTimeout(500);await p.tap('#vwSk [data-sk="break"]');await p.waitForTimeout(300);
{const r=await p.evaluate(()=>({act:__G.SINKCIN.active,mode:__G.SINKCIN.P&&__G.SINKCIN.P.mode}));ok('驅逐艦斷背沉沒過場',r.act&&r.mode==='break',r)}
await p.evaluate(()=>{const C=__G.SINKCIN;C.seek(9);C.cam=1});await fr(p,4);await p.screenshot({path:'test/view_dd_sink.png'});await p.tap('#skSkip');await p.waitForTimeout(300);await fr(p,3);
ok('驅逐艦復原',await p.evaluate(()=>{const S=__G.VW.S;return S.kind==='dd'&&S.root.visible&&S.alive&&!S.pcs&&getComputedStyle(document.getElementById('vw')).display==='block'}));
// ---- 航母沉沒（艦艉先沉）＋跳過 ----
await pick(p,'zuikaku');await p.tap('#vwSk [data-sk="stern"]');await p.waitForTimeout(300);
ok('瑞鶴艦艉先沉過場',await p.evaluate(()=>__G.SINKCIN.active&&__G.SINKCIN.P.mode==='stern'));await p.evaluate(()=>{__G.SINKCIN.seek(46);__G.SINKCIN.cam=4});await fr(p,4);await p.screenshot({path:'test/view_zuikaku_sink.png'});await p.tap('#skSkip');await p.waitForTimeout(300);await fr(p,3);
// ---- 擊落（MiG-29）----
await pick(p,'mig29');await p.waitForTimeout(600);await p.tap('#vwShoot');await p.waitForTimeout(1600);await fr(p,2);await p.screenshot({path:'test/view_mig29_shot.png'});
{const r=await p.evaluate(()=>({wr:!!__G.VW.wr,y:__G.VW.ap.y}));ok('擊落：殘骸下墜',r.wr&&r.y<235,r)}
await p.evaluate(()=>{for(let i=0;i<400&&__G.VW.wr;i++)__G.vwUpd(.05)});await fr(p,3);
ok('擊落後復原',await p.evaluate(()=>!__G.VW.wr&&__G.VW.ene.visible&&__G.VW.ap.y===240));
// F/A-18 爆炸、擊落
await pick(p,'fa18');await p.tap('#vwBoom');await p.waitForTimeout(700);await p.screenshot({path:'test/view_fa18_boom.png'});await p.tap('#vwShoot');await p.waitForTimeout(1200);await fr(p,2);
ok('F/A-18 擊落中',await p.evaluate(()=>!!__G.VW.wr&&__G.plane.position.y<239));await p.evaluate(()=>{for(let i=0;i<400&&__G.VW.wr;i++)__G.vwUpd(.05)});
// F/A-18 LOD1／LOD2
{const t=[];for(const l of ['0','1','2']){await p.tap(`#vwLod [data-l="${l}"]`);await fr(p,4);await p.waitForTimeout(350);t.push((await stat(p)).tris)}await p.tap('#vwLod [data-l="auto"]');ok('F/A-18 LOD0＞LOD1＞LOD2',t[0]>t[1]&&t[1]>t[2],t)}
// ---- 版面 844 ----
for(const id of ['fa18','zuikaku','cvn']){await pick(p,id);await fr(p,3);const r=await layout(p);ok('版面 844×390 '+id,!r.bad.length&&r.n>=15,r)}
// ---- 返回主選單 ----
await p.tap('#vwBack');await p.waitForTimeout(300);await fr(p,3);
{const r=await p.evaluate(()=>{const G=__G;return {on:G.VW.on,menu:document.getElementById('menu').style.display,vis:G.YM.ships.filter(s=>s.root.visible).length,pl:G.plane.visible,view:!!(G.cam.view&&G.cam.view.enabled),near:G.cam.near,paused:G.M.paused}});ok('返回主選單、場景乾淨',!r.on&&r.menu==='flex'&&!r.vis&&!r.pl&&!r.view&&r.near===3&&r.paused,r)}
// ---- 擊沉大和簡報 → 看模型（預設大和）→ 返回說明頁 → 出擊 ----
await p.tap('#mYamato');await p.waitForTimeout(300);
{const r=await p.evaluate(()=>['ybGo','ybView','ybBack'].map(id=>{const e=document.getElementById(id).getBoundingClientRect(),el=document.elementFromPoint(e.x+e.width/2,e.y+e.height/2);return [id,e.height>=40&&e.bottom<=innerHeight&&!!el&&el.id===id]}));ok('簡報頁三顆按鈕可點',r.every(x=>x[1]),r)}
await p.screenshot({path:'test/view_brief.png'});
await p.tap('#ybView');await p.waitForTimeout(500);await fr(p,4);ok('簡報「看模型」預設大和',await p.evaluate(()=>__G.VW.on&&__G.VW.m.id==='bb'&&__G.YM.bb.root.visible));
await p.tap('#vwBack');await p.waitForTimeout(300);ok('返回說明頁',await p.evaluate(()=>document.getElementById('ybrief').style.display==='flex'&&!__G.VW.on));
await p.tap('#ybGo');await p.waitForTimeout(2500);
{const r=await p.evaluate(()=>{const G=__G,S=G.YM.bb,P=G.P;return {mode:G.M.mode,paused:G.M.paused,vis:G.YM.ships.filter(s=>s.root.visible).length,alive:G.YM.ships.every(s=>s.alive),cap:G.YM.ships.some(s=>s.cap),sinkP:G.YM.ships.some(s=>s.sinkP||s.pcs),fires:G.YM.ships.reduce((a,s)=>a+s.fires.length,0),bbz:Math.round(S.pos.z),cin:G.SINKCIN.active,view:!!(G.cam.view&&G.cam.view.enabled),camD:Math.round(G.cam.position.distanceTo(P.pos)),near:G.cam.near,state:P.state,gu:G.GU.filter(u=>u.type==='ship'&&u.alive).length,ui:getComputedStyle(document.getElementById('vw')).display}});
  ok('之後開「擊沉大和」：艦隊、損傷、沉沒、鏡頭、暫停都正常',r.mode==='yamato'&&!r.paused&&r.vis===6&&r.alive&&!r.cap&&!r.sinkP&&!r.fires&&r.bbz>20000&&!r.cin&&!r.view&&r.camD<80&&r.near===3&&r.state==='fly'&&r.gu>5&&r.ui==='none',r)}
await p.screenshot({path:'test/view_after_yamato.png'});
// 魚叉打到翻覆→正常沉沒過場（確認沉沒流程沒被模型庫影響）
{const r=await p.evaluate(()=>{const G=__G,S=G.YM.bb,T=G.THREE.Vector3;G.M.paused=true;for(const z of [-40,-5,30,60,10,-60])G.ymHit(S,'hpn',new T(-18.5,1.6,z));for(let i=0;i<6000&&!G.SINKCIN.active;i++)G.run(.1);const C=G.SINKCIN,o={act:C.active,mode:C.P&&C.P.mode};C.skip();G.M.paused=false;return o});ok('任務中大和沉沒過場正常',r.act&&r.mode==='phys',r)}
// 一般空戰
await fr(p,3);if(await p.evaluate(()=>document.getElementById('result').style.display==='flex'))await p.tap('#rMenu');else{await p.tap('#bPause');await p.waitForTimeout(200);await p.tap('#mHome')}await p.waitForTimeout(300);
await p.tap('#mCombat');await p.waitForTimeout(2000);
await p.evaluate(()=>{const G=__G;G.M.paused=true;G.P.hp=1e9;G.run(7.5);G.M.paused=false});await fr(p,4);
{const r=await p.evaluate(()=>{const G=__G;return {mode:G.M.mode,paused:G.M.paused,ships:G.YM.ships.filter(s=>s.root.visible).length,ene:G.CB.ene.length,pl:G.plane.visible,camD:Math.round(G.cam.position.distanceTo(G.P.pos)),view:!!(G.cam.view&&G.cam.view.enabled)}});ok('之後開「實戰演練」正常',r.mode==='combat'&&!r.paused&&!r.ships&&r.ene>0&&r.pl&&r.camD<80&&!r.view,r)}
await p.screenshot({path:'test/view_after_combat.png'});
// ---- 時段切換（重新載入後回到模型庫，再切回白天）----
if(!NOTOD){await p.tap('#bPause');await p.waitForTimeout(200);await p.tap('#mHome');await p.waitForTimeout(300);await p.tap('#mView');await p.waitForTimeout(300);await pick(p,'bb');
  await Promise.all([p.waitForNavigation({timeout:60000}),p.tap('#vwTod [data-vt="1"]')]);await p.waitForFunction(()=>window.__G&&__G.VW&&__G.VW.on&&__G.YM.bb.lods,null,{timeout:120000});await p.waitForTimeout(1500);await fr(p,4);
  const r=await p.evaluate(()=>({id:__G.VW.m.id,tod:localStorage.getItem('skyhawk_tod'),sel:document.querySelector('#vwTod .sel').dataset.vt}));await p.screenshot({path:'test/view_bb_dusk.png'});ok('黃昏：重新載入後回到模型庫（大和）',r.id==='bb'&&r.tod==='1'&&r.sel==='1',r);
  await Promise.all([p.waitForNavigation({timeout:60000}),p.tap('#vwTod [data-vt="0"]')]);await p.waitForFunction(()=>window.__G&&__G.VW&&__G.VW.on,null,{timeout:120000});ok('切回白天',await p.evaluate(()=>localStorage.getItem('skyhawk_tod')==='0'&&__G.VW.m.id==='bb'))}
ok('844：無頁面錯誤',!errs.length,errs.slice(0,5));await b.close();
// ---- 667×375 ----
{const {b,p,errs}=await open({viewport:{width:667,height:375},hasTouch:true,isMobile:true});await p.waitForFunction(loaded,null,{timeout:150000});await p.waitForTimeout(400);
  {const r=await p.evaluate(()=>['mArena','mYamato','mCamp','mCombat','mFree','mLand','mSet','mHelp','mStat','mView'].map(id=>{const e=document.getElementById(id).getBoundingClientRect(),el=document.elementFromPoint(e.x+e.width/2,e.y+e.height/2);return [id,e.bottom<=innerHeight&&!!el&&!!el.closest('#'+id)]}).filter(x=>!x[1]));ok('667 主選單全部點得到',!r.length,r)}
  await p.tap('#mView');await p.waitForTimeout(400);
  for(const id of ['fa18','bb','shokaku','ddg']){await pick(p,id);await p.waitForTimeout(500);await fr(p,3);const r=await layout(p);ok('版面 667×375 '+id,!r.bad.length&&!r.scroll,r);if(id==='bb'||id==='fa18')await p.screenshot({path:`test/view_667_${id}.png`})}
  await p.tap('#vwPick');await p.waitForTimeout(200);{const r=await p.evaluate(()=>[...document.querySelectorAll('#vwList [data-m]')].filter(b=>{const e=b.getBoundingClientRect(),el=document.elementFromPoint(e.x+e.width/2,e.y+e.height/2);return !(e.height>=40&&e.bottom<=innerHeight&&el&&el.closest('[data-m]')===b)}).map(b=>b.dataset.m));ok('667 模型清單點得到',!r.length,r)}
  await p.screenshot({path:'test/view_667_list.png'});await p.tap('#vwPick');
  await p.tap('#vwBack');await p.waitForTimeout(200);ok('667：無頁面錯誤',!errs.length,errs.slice(0,5));await b.close()}
console.log(fail?'失敗 '+fail+' 項':'全部通過');process.exit(fail?1:0)})();
