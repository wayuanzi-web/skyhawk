// v0.53：背景暫停、聲音恢復、返回鍵、WebGL 中斷後續玩、按需載入（LAZY）與失敗重試。PAGE=dist2/index.html 也要過
process.env.LAZY='1';const {open}=require('./lib');let bad=0;const ck=(n,ok,x)=>{if(!ok)bad++;console.log(ok?'通過':'失敗',n,x===undefined?'':JSON.stringify(x))};
const ready=p=>p.waitForFunction(()=>window.__G&&__G.PARTS&&__G.ENE.mig29.src,null,{timeout:90000});
const hide=(p,h)=>p.evaluate(h=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>h});document.dispatchEvent(new Event('visibilitychange'))},h);
(async()=>{const {b,p,errs}=await open({hasTouch:true,isMobile:true});
 const got=[];let block=null;await p.route(u=>/\.glb$|\/m\/.*\.js$/.test(u.pathname),r=>{if(block&&block.test(r.request().url()))return r.abort();return r.fallback()});p.on('request',r=>{if(/\.glb|\/m\//.test(r.url()))got.push(r.url().split('/').pop())});
 await p.reload();await ready(p);await p.waitForTimeout(1500);
 const mods=await p.evaluate(()=>performance.getEntriesByType('resource').map(e=>e.name).filter(n=>/\.glb|\/m\//.test(n)).map(n=>n.split('/').pop().split('?')[0]));
 ck('首頁只載四個模型',new Set(mods).size===4&&!mods.some(m=>/yamato|kaku|kagero|a6m5|su27/.test(m)),[...new Set(mods)]);
 // 暫停
 await p.evaluate(()=>{localStorage.setItem('skyhawk_tut','1');__G.start('arena');__G.audioOn()});await p.waitForTimeout(800);
 ck('音訊啟動',await p.evaluate(()=>__G.AX.state)==='running');ck('狂暴模式沒有目標航點',await p.evaluate(()=>__G.wpNow()===null));
 await hide(p,true);await p.waitForTimeout(400);ck('切背景→暫停、停聲',await p.evaluate(()=>__G.M.paused&&document.getElementById('resume').style.display==='block'&&__G.AX.state==='suspended'),await p.evaluate(()=>[__G.M.paused,__G.AX.state]));
 ck('按鈕文字',await p.evaluate(()=>document.querySelector('#mRetry .t').textContent)==='重新開始');
 await hide(p,false);await p.evaluate(()=>__G.AX.suspend());await p.waitForTimeout(200);await p.tap('#mResume');await p.waitForTimeout(500);ck('按繼續→恢復、有聲',await p.evaluate(()=>!__G.M.paused&&__G.AX.state==='running'));
 await p.evaluate(()=>__G.AX.suspend());await p.waitForTimeout(200);await p.touchscreen.tap(300,200);await p.waitForTimeout(300);ck('遊戲中被中斷→碰一下就有聲',await p.evaluate(()=>__G.AX.state)==='running');
 await p.goBack().catch(()=>{});await p.waitForTimeout(500);ck('返回鍵→暫停、沒離開',await p.evaluate(()=>__G.M.paused&&__G.M.mode==='combat'));
 // 大和：斷網→重試→進場
 await p.evaluate(()=>{__G.M.mode='menu';__G.openMenu(false)});block=/shokaku/;await p.evaluate(()=>__G.start('yamato'));await p.waitForTimeout(300);
 ck('載入畫面擋住、遊戲暫停',await p.evaluate(()=>document.getElementById('ldg').style.display==='flex'&&__G.M.paused));
 await p.waitForFunction(()=>document.getElementById('ldgR').style.display!=='none',null,{timeout:60000});await p.screenshot({path:'/tmp/ldg.png'});ck('載入失敗有重試鈕',true);
 block=null;await p.tap('#ldgR');await p.waitForFunction(()=>document.getElementById('ldg').style.display==='none',null,{timeout:90000});await p.waitForTimeout(700);
 ck('重試後進入大和任務',await p.evaluate(()=>!__G.M.paused&&__G.M.mode==='yamato'&&!!__G.YM.bb.lods&&!!__G.YM.cvs[1].lods&&!!__G.ENE.zero.src&&__G.YM.bb.aa.length>20),await p.evaluate(()=>[__G.YM.bb.aa.length,__G.YM.cvs.map(c=>!!c.lods)]));
 // WebGL 中斷：峽谷 cp2
 await p.evaluate(()=>{__G.M.mode='menu';__G.openMenu(false);__G.M.diff=1;__G.start('mission');__G.spawn(2);__G.renderer.getContext().getExtension('WEBGL_lose_context').loseContext()});await p.waitForTimeout(800);
 ck('畫面中斷→提示',await p.evaluate(()=>document.getElementById('glx').style.display==='flex'&&__G.M.paused),await p.evaluate(()=>document.getElementById('glxT').textContent));
 await Promise.all([p.waitForNavigation(),p.tap('#glxB')]);await ready(p);await p.waitForFunction(()=>__G.M.mode==='mission',null,{timeout:30000});
 ck('重載後回到檢查點 2、難度保留、停在暫停頁',await p.evaluate(()=>__G.M.cp===2&&__G.M.diff===1&&__G.M.paused&&document.getElementById('resume').style.display==='block'));
 await p.tap('#mResume');await p.waitForTimeout(600);ck('可繼續玩',await p.evaluate(()=>!__G.M.paused&&__G.P.state==='fly'));
 await p.evaluate(()=>__G.PRF.set(true));await p.waitForTimeout(9000);await p.screenshot({path:'/tmp/life.png'});
 const E=errs.filter(e=>!/ERR_FAILED|Failed to load resource|reading 'trim'/.test(e)) /* trim：context lost 當下 three.js 編譯著色器拿不到紀錄 */;ck('頁面錯誤 0',!E.length,E.slice(0,3));await b.close();process.exit(bad?1:0)})().catch(e=>{console.error(e);process.exit(1)});
