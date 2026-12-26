/*==SUB_BEGIN==*/
// 潛艇灰模掛勾（tools/ui/sub.js；由 embed.py 放進來）：網址有 ?sub=1 才載入 sub/sub.js；平常只多幾個判斷
{const V='__SUBV__',on=/[?&]sub=1/.test(location.search)&&!window.__SPLIT;let U=null;const is=()=>U&&M.mode==='sub';
{const f=simStep;simStep=function(d){if(!is())return f(d)}}{const f=updWorld;updWorld=function(d){return is()?U.tick(d):f(d)}}
{const f=updCam;updCam=function(d){return is()?U.cam(d):f(d)}}{const f=drawHUD;drawHUD=function(d){return is()?U.hud(d):f(d)}}
{const f=start;start=function(m){if(m!=='sub'){if(U)U.leave(1);return f(m)}if(U)U.open()}}   // 畫面中斷後重載會呼叫 start('sub')
{const f=openMenu;openMenu=function(p){if(U&&M.mode!=='sub')U.leave();return f(p)}}   // 載入中按返回：把潛艇介面收掉
if(on){const X={THREE,scene,cam,renderer,$,M,P,YM,MDL,HOM,SINKCIN,SPH,YPC,PUFF,LOOK,CINE,GU,MV,MCAM,ACC,plane,inp,VOL,YMH:0,puff,splash,boom,updBooms,ymXf,cvPark,sphRecord,sphPlay,sphPendTick,projP,audioOn,busInit,sfxOut,tone,nz,vOK,beepBoom,histArm,ymReset:()=>{ymReset();ymHide()},menu:p=>openMenu(p),hx,get AX(){return AX},get W(){return W},get H(){return H},get DPR(){return DPR},eng(){for(const g of [engG,AX&&AX.rum,AX&&AX.wind,AX&&AX.turG])if(g)g.gain.value=0}};
  const wrap=(id,k)=>{const b=$(id),f=b.onclick;b.onclick=e=>{if(is()&&U[k]()!==0)return;f.call(b,e)}};
  import(new URL('sub/sub.js?v='+V,location.href).href).then(m=>{U=X.U=m.default(X,V);wrap('mRetry','retry');wrap('rRetry','retry');wrap('mHome','leave');wrap('rMenu','leave');window.__SUB=U;U.open()}).catch(e=>{console.warn('sub',e);const d=document.createElement('div');d.style.cssText='position:fixed;left:0;right:0;top:0;z-index:99;padding:10px;background:#7a2a1c;color:#fff;text-align:center;font-size:14px';d.textContent='潛艇試玩版需要連網，請連線後重新整理';document.body.appendChild(d)})}}
/*==SUB_END==*/
