/*==SUB_BEGIN==*/
// 潛艇戰掛勾（tools/ui/sub.js；由 embed.py 放進來）：點了首頁卡片才載入 sub/sub.js。PUB＝對一般玩家公開的開關；改回 false 就只有 ?sub=1 看得到卡片。Claude 試飛版、單檔版沒有潛艇檔案，不顯示
{const PUB=true,V='__SUBV__',on=(PUB||/[?&]sub=/.test(location.search))&&!window.__SPLIT&&!window.__GLB;let U=null,go=null;const is=()=>U&&M.mode==='sub';
{const f=simStep;simStep=function(d){if(!is())return f(d)}}{const f=updWorld;updWorld=function(d){return is()?U.tick(d):f(d)}}
{const f=updCam;updCam=function(d){return is()?U.cam(d):f(d)}}{const f=drawHUD;drawHUD=function(d){return is()?U.hud(d):f(d)}}
{const f=start;start=function(m){if(m!=='sub'){if(U)U.leave(1);return f(m)}if(U)U.open();else if(go)go()}}   // 畫面中斷後重載會呼叫 start('sub')：直接載入潛艇開始頁
{const f=openMenu;openMenu=function(p){if(U&&M.mode!=='sub')U.leave();return f(p)}}   // 載入中按返回：把潛艇介面收掉
// 戰績：ST.m.sub＝{easy,normal,real}，每個難度各一組；不動原有欄位。第一次寫入前先把舊戰績另存一份，之後不覆寫
const DS=['easy','normal','real'],DN=['簡單','普通','擬真'],F=['star','best','plays','clears'],int=(v,h)=>Math.max(0,Math.min(h,Math.round(+v)||0)),fix=m=>{const o={};for(const k of F)o[k]=int(m&&m[k],k==='star'?3:1e9);return o},get=d=>fix((ST.m.sub||{})[d]),sum=()=>DS.reduce((a,d)=>a+get(d).star,0);
function rec(d,win,star,sc){try{if(!localStorage.getItem('skyhawk_stats_pre'))localStorage.setItem('skyhawk_stats_pre',JSON.stringify(ST))}catch(e){}const m=get(d),up=Math.max(0,star-m.star),nb=sc>m.best;m.plays++;if(win)m.clears++;m.star=Math.max(m.star,star);const best=m.best;m.best=Math.max(best,sc);ST.m.sub=Object.assign({},Object.fromEntries(DS.filter(k=>(ST.m.sub||{})[k]).map(k=>[k,get(k)])),{[d]:m});stSave();
  const g=RNK.add(Math.round(Math.min(250,sc/20)+(win?[60,100,160][DS.indexOf(d)]:0)+up*40));if(g.b>g.a)MUS.win(true);return{best,rec:nb&&sc>0,rk:g.x?'<div class="rk">'+RNK.html(g)+'</div>':''}}
{const f=BAK.stats;BAK.stats=function(s){const o=f.call(this,s),q=s&&s.v===1&&s.m&&s.m.sub;if(q){const r={};for(const d of DS)if(q[d])r[d]=fix(q[d]);o.m.sub=r}return o};BAK.K.push('skyhawk_subt')}
{const f=RNK.open;RNK.open=function(){f.call(this);if(on)$('rkX').textContent+='　潛艇戰 ★'+sum()+' / 9'}}
if(on){const c=document.createElement('button');c.id='mSub';c.className='card sm sea';const fr=$('mFree'),par=fr.parentNode;par.insertBefore(c,fr);fr.className='mb ghost';$('mStat').before(fr);const lab=()=>{c.innerHTML='<span class="t">潛艇戰'+(sum()?'<small> ★'+sum()+'/9</small>':'')+'</span>'};lab();{const f=HOM.draw;HOM.draw=function(){lab();return f.call(this)}}
  {const f=$('mStat').onclick;$('mStat').onclick=e=>{f(e);const q=document.querySelector('#statB .stc');if(q)q.insertAdjacentHTML('beforeend','<div class="card hot" id="stSub"><span class="k">SUBMARINE</span><span class="t">潛艇戰</span><div class="stv">'+DS.map((d,i)=>{const m=get(d);return DN[i]+' '+(m.plays?'★'.repeat(m.star)+'☆'.repeat(3-m.star)+'　最高 <b>'+m.best+'</b>　擊沉 '+m.clears+'／'+m.plays:'還沒打過')}).join('<br>')+'</div></div>')}}
  // 離線：「下載全部」也會存潛艇的程式
  const FS=['sub.js','core.js','scene.js','eve.js','eveview.js'].map(f=>new URL('sub/'+f+'?v='+V,location.href).href);{const f=OFF.all;OFF.all=async function(){if(this.ok&&!this.busy)try{const h=await caches.open(this.C);for(const u of FS)if(!await h.match(u)){const r=await fetch(u);if(r.ok)await h.put(u,r)}}catch(e){}return f.call(this)}}
  const X={PLT,THREE,scene,cam,renderer,$,M,P,YM,MDL,HOM,SINKCIN,SPH,YPC,PUFF,LOOK,CINE,GU,MV,MCAM,ACC,plane,inp,VOL,YMH:0,puff,splash,boom,updBooms,ymXf,cvPark,sphRecord,sphPlay,sphPendTick,projP,audioOn,busInit,sfxOut,tone,nz,vOK,beepBoom,RNK,stat:(...a)=>rec(...a),sub:()=>ST.m.sub||{},histArm,ymReset:()=>{ymReset();ymHide()},menu:p=>openMenu(p),hx,get AX(){return AX},get W(){return W},get H(){return H},get DPR(){return DPR},eng(){for(const g of [engG,AX&&AX.rum,AX&&AX.wind,AX&&AX.turG])if(g)g.gain.value=0}};
  const wrap=(id,k)=>{const b=$(id),f=b.onclick;b.onclick=e=>{if(is()&&U[k]()!==0)return;f.call(b,e)}};let ld=null;
  go=()=>{if(U){U.open();return}if(ld)return;c.classList.add('ld');ld=import(FS[0]).then(m=>{U=X.U=m.default(X,V);wrap('mRetry','retry');wrap('rRetry','retry');wrap('mHome','leave');wrap('rMenu','leave');window.__SUB=U;U.open()}).catch(e=>{console.warn('sub',e);const t=c.querySelector('.t');t.textContent='請連網再點一次';setTimeout(lab,3500)}).finally(()=>{ld=null;c.classList.remove('ld')})};
  c.onclick=()=>{audioOn();go()};if(/[?&](sub=go|eve=)/.test(location.search))go()}}
/*==SUB_END==*/
