const {open}=require('./lib');(async()=>{for(const [w,h] of [[667,375],[844,390],[932,430]]){const {b,p,errs}=await open({viewport:{width:w,height:h},hasTouch:true,isMobile:true});await p.waitForFunction(()=>window.__G&&__G.PARTS,{timeout:30000});await p.waitForTimeout(1500);
await p.screenshot({path:`test/home_${w}.png`});
// 每個卡片都在畫面內且可點
const r=await p.evaluate(()=>['mArena','mYamato','mMission','mCombat','mFree','mLand','mSet','mHelp','mStat','mView'].map(id=>{const e=document.getElementById(id).getBoundingClientRect();const el=document.elementFromPoint(e.x+e.width/2,e.y+e.height/2);return [id,Math.round(e.bottom),innerHeight,el&&(el.id===id||el.closest('#'+id))?'ok':'BLOCK:'+(el&&el.id)]}));console.log(w,JSON.stringify(r));
await p.tap('#mSet');await p.waitForTimeout(400);await p.screenshot({path:`test/home_set_${w}.png`});
await p.tap('#setBack');await p.waitForTimeout(200);
await p.tap('#mCombat');await p.waitForTimeout(1500);console.log('mode',await p.evaluate(()=>__G.M.mode));
await p.screenshot({path:`test/home_game_${w}.png`});
console.log(errs.join('|')||'no errors');await b.close()}})();
