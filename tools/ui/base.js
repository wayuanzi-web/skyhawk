/*==BASE_BEGIN==*/
// v0.57 底座（tools/ui/base.js，由 tools/ui/embed.py 放進來；不要直接改 index.html 這一段）：接著玩、離線、備份、致謝
// ---------- 接著玩：每 5 秒、切到背景、回主選單時記下這一局（localStorage skyhawk_run，只存在這支手機） ----------
const SAV={K:'skyhawk_run',last:0,N:{raid:'攔截來襲機群',dd:'驅逐艦隊',sead:'防空壓制',cv:'擊沉翔鶴',sup:'黃昏補給線',mission:'峽谷突襲',yamato:'擊沉大和',eve:'大和前夜',arena:'狂暴空戰',combat:'實戰演練'},D:['簡單','普通','擬真'],
  R:(x,k=1000)=>Math.round(x*k)/k,A(v){return[this.R(v.x),this.R(v.y),this.R(v.z)]},V:a=>V3(a[0],a[1],a[2]),
  SF:['hd','spd','alive','cap','roll','pitch','sinkY','sinkZ','flL','flR','frL','frR','hp','hp0','mag','magd','magT','magI','eng','rud','engSay','sternN','hzN','rollDir','lT','why','deckSay'],
  PF:['hp','bombs','ammo','m9','m120','agm','cm','hpn'],MF:['t','waveT','supT','samT','reviveT','wN'],CF:['kills','kt','kb','dodged','shot','hit','sb','best','crash'],
  can(){if(M.mode==='menu'||M.over||M.tut||SINKCIN.active||SPH.pend||VW.on)return false;if(M.mode==='mission')return M.cp>0;
    if(P.state!=='fly'||P.hp<=0)return false;if(M.ms)return !!CAMP.S&&!CAMP.S.end&&!CAMP.S.over;return M.mode==='combat'||(M.mode==='yamato'&&YM.on&&MDL.done('yam')&&YM.bb.alive&&!YM.res)},
  pick:(o,F)=>{const r={};for(const k of F)if(o[k]!==undefined)r[k]=o[k];return r},
  ship(S){const o=this.pick(S,this.SF);if(o.cap===1||o.cap===2)o.cap=3;o.p=this.A(S.pos);
    o.f=S.fires.map(f=>[...this.A(f.p),this.R(f.t,10),this.R(f.T,10),f.s]);o.h=(S.hits||[]).map(h=>Object.assign({},h,{lp:this.A(h.lp)}));
    for(const k of ['aa','ha'])o[k]=S[k].map((m,i)=>m.alive?-1:i).filter(i=>i>=0);
    o.z=S.zones.map(z=>[z.hp,z.dead?1:0,z.t0??null,z.mg||0]);
    if(S.kind==='cv'){o.pk=S.park.map(k=>(k.alive?1:0)+(k.burnt?2:0));o.sc=S.scor.map(m=>[...this.A(m.position),this.R(m.rotation.y),this.R(m.scale.x)])}return o},
  take(){try{if(!this.can())return false;const o={v:1,at:Date.now(),m:stKey(),d:M.diff,w:WPN.mode,cp:M.cp,M:this.pick(M,this.MF),C:this.pick(CB,this.CF),ga:GA.kills,P:this.pick(P,this.PF),p:this.A(P.pos),psi:Math.atan2(-P.vel.x,-P.vel.z)};if(M.eve)o.ev=M.eve;
      if(M.ms){if(CAMP.S.end||CAMP.S.over)return false;o.ms=CAMP.ck;o.C=CAMP.ck.C}
      else if(M.arena){if(ARN.S.end)return false;o.A=ARN.ck;o.C=ARN.ck.C;o.P.hp=ARN.ck.hp}
      else if(M.mode==='combat'){o.ene=CB.ene.filter(e=>e.alive&&e.ty!=='zero').map(e=>e.ty);if(!M.arena)o.gu=GU.map((u,i)=>u.type!=='ship'&&!guAlive(u)?i:-1).filter(i=>i>=0)}
      if(M.mode==='yamato'&&!M.ms){o.Y={t:YM.t,sup:YM.sup,crs:YM.crs,crsT:YM.crsT,st:YM.st,S:YM.ships.map(S=>this.ship(S))};if(SPH.live)o.Y.L={s:SPH.live.snap(),h:SPH.live.hold};o.Y.Lc=YM.cvs.map(S=>S.phL&&S.alive?{s:S.phL.snap(),h:S.phL.hold}:0)}
      localStorage.setItem(this.K,JSON.stringify(o));this.last=performance.now();return true}catch(e){console.warn('save',e);return false}},
  get(){try{const o=JSON.parse(localStorage.getItem(this.K)||'null');return o&&o.v===1&&this.N[o.m]&&Date.now()-o.at<14*864e5&&[0,1,2].includes(o.d)?o:null}catch(e){return null}},
  clear(){try{localStorage.removeItem(this.K)}catch(e){}this.draw()},
  draw(){const o=this.get(),b=$('mCont');b.style.display=o?'':'none';$('menu').classList.toggle('cont',!!o);if(!o)return;const s=Math.round(o.M.t||0),a=(Date.now()-o.at)/6e4;
    b.querySelector('.d').textContent=this.N[o.m]+'・'+this.D[o.d]+(o.A?'・第 '+(o.A.w+1)+' 波':o.m==='mission'?'・從檢查點':o.ms?(CAMP.D[o.m].cont?CAMP.D[o.m].cont(o.ms):CAMP.D[o.m].wn?(o.ms.w?'・從第 '+CAMP.D[o.m].wn(o.ms)[0]+' 波':'・從練習開始'):'・從第 '+(o.ms.w+1)+' 波'):'・已飛 '+(s/60|0)+' 分 '+s%60+' 秒')+'・'+(a<2?'剛才':a<60?Math.round(a)+' 分鐘前':a<1440?Math.round(a/60)+' 小時前':Math.round(a/1440)+' 天前')},
  // 接回：同一關重新開場，再把數值蓋回去。飛機改平、離地，敵機換成同數量的新編隊從遠處接近，空中的飛彈不接回
  go(pause){const o=this.get();if(!o){this.draw();return false}
    const mg=o.m==='yamato'||o.m==='eve'?'yam':CAMP.D[o.m]&&CAMP.D[o.m].mdl;if(mg&&!MDL.done(mg)){M.mode='yamato';M.over=M.tut=M.arena=false;$('menu').style.display='none';MDL.gate(mg,()=>{this.go(pause);if(pause)setTimeout(()=>openMenu(true),0)});return true}
    try{M.diff=o.d;document.querySelectorAll('[data-d]').forEach(x=>x.classList.toggle('sel',+x.dataset.d===M.diff));WPN.mode=[0,1,2,3].includes(o.w)?o.w:1;document.querySelectorAll('[data-w]').forEach(x=>x.classList.toggle('sel',+x.dataset.w===WPN.mode));
      if(o.m==='eve')EVE.pre=EVE.ok(o.ev);start(o.m);const m=stM(stKey());m.plays=Math.max(0,m.plays-1);
      if(o.m==='mission'){spawn(o.cp);Object.assign(M,{t:o.M.t||0});Object.assign(CB,o.C)}else this.put(o);
      stSave();if(pause)openMenu(true);else{audioOn();say('已接回上次的進度：'+this.N[o.m],4)}return true}
    catch(e){console.warn('resume',e);this.clear();M.mode='menu';openMenu(false);return false}},
  put(o){P.pos.copy(this.V(o.p));P.pos.y=clamp(P.pos.y,Math.max(0,groundH(P.pos.x,P.pos.z))+900,9000);setAtt(o.psi,0);P.vel.set(0,0,-1).applyQuaternion(P.q).multiplyScalar(235);P.thr=P.thrAct=.8;P.w.set(0,0,0);P.aim.copy(P.vel).normalize();camDir.copy(P.aim);
    if(M.ms&&M.ms.at){const a=M.ms.at();P.pos.set(a[0],a[1],a[2]);setAtt(a[3],0);P.vel.set(0,0,-1).applyQuaternion(P.q).multiplyScalar(a[4]);P.aim.copy(P.vel).normalize();camDir.copy(P.aim)}
    Object.assign(P,o.P);P.hp=Math.max(35,P.hp);Object.assign(M,o.M);Object.assign(CB,o.C);CB.stk={n:0,t:-99};if(M.arena&&o.A)ARN.load(o.A);if(o.ms){CAMP.re=o.ms;CAMP.init();CAMP.re=0;M.waveT=M.supT=M.samT=1e9;M.reviveT=-1e9}
    if(o.gu){for(const i of o.gu){const u=GU[i];if(u&&u.type!=='ship'&&u.type!=='heli'&&u.type!=='boat')guDead(u)}FIRES.length=0;GA.kills=o.ga||0}   /* 直升機、巡邏艇會重新出現 */
    if(o.ene&&o.ene.length&&!M.arena){spawnEne(o.ene.length,o.ene,M.arena)}
    if(o.Y)this.putY(o.Y);M.msgT=0;syncBtns()},
  putY(y){YM.t=y.t;YM.sup=y.sup;YM.crs=y.crs;YM.crsT=y.crsT;
    YM.ships.forEach((S,i)=>{const o=y.S[i];if(!o)return;for(const k of this.SF)if(o[k]!==undefined)S[k]=o[k];S.pos.copy(this.V(o.p));
      S.hits=o.h.map(h=>Object.assign({},h,{lp:this.V(h.lp)}));S.fires.length=0;for(const f of o.f)S.fires.push({p:V3(f[0],f[1],f[2]),t:f[3],T:f[4],s:f[5]});
      for(const k of ['aa','ha'])for(const j of o[k])if(S[k][j]){S[k][j].alive=false;ymMountSet(S,k,j)}
      S.zones.forEach((z,j)=>{const q=o.z[j];if(!q)return;z.hp=q[0];z.t0=q[2];z.mg=q[3]||0;if(q[1]){z.dead=true;if(z.mats)for(const m of z.mats){if(!m.userData.mat0)m.userData.mat0=m.material;m.material=m.material.clone();m.material.color.multiplyScalar(.22)}if(z.guns)for(const g of z.guns)g.rotation.x=-.08}});
      if(o.pk){o.pk.forEach((k,j)=>{if(S.park[j]){S.park[j].alive=!!(k&1);S.park[j].burnt=!!(k&2)}});cvPark(S);for(const q of o.sc){const m=new THREE.Mesh(CVSC.g,CVSC.m);m.position.set(q[0],q[1],q[2]);m.rotation.y=q[3];m.scale.setScalar(q[4]);m.renderOrder=1;S.tilt.add(m);S.scor.push(m)}}
      if(!S.alive){S.cap=3;S.capT=999;S.root.visible=false;if(S.wake)S.wake.visible=false;for(const u of S.gu)u.alive=false}ymXf(S)});
    YM.st=y.st;if(y.L){const S=YM.bb,L=YPH.create(null,[],y.L.s);L.acc=0;L.hold=Math.min(1,y.L.h||0);SPH.live=L;S.sph=1;sphPoseLive(S);ymXf(S)}(y.Lc||[]).forEach((q,i)=>{const S=YM.cvs[i];if(!q||!S||!S.alive)return;const L=YPC.create(null,[],q.s);L.acc=0;L.hold=Math.min(1,q.h||0);S.phL=L;S.sph=1;sphPoseLive(S);ymXf(S)})}};
setInterval(()=>{if(!M.paused&&performance.now()-SAV.last>5000)SAV.take()},1000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)SAV.take()});addEventListener('pagehide',()=>SAV.take());
$('mCont').onclick=()=>{audioOn();SAV.go(false)};
{const h=$('mHome').onclick;$('mHome').onclick=()=>{SAV.take();h()}}
// ---------- 離線：sw.js 負責攔截，這裡負責把模型先存好 ----------
const OFF={C:'skyhawk-1',BOOT:['fa18e','cvn','ddg','mig29','su27','kagero'],busy:false,
  ok:!window.__SPLIT&&!window.__GLB&&'serviceWorker'in navigator&&'caches'in window&&window.isSecureContext,
  async has(n){const c=await caches.open(this.C);return!!(await c.match(AU(n)))},
  async list(){const K=new Set((await(await caches.open(this.C)).keys()).map(q=>q.url));return Object.keys(AV).filter(n=>!K.has(new URL(AU(n),location.href).href))},   // 一次查完整份目錄（逐檔查在畫面很慢時要等很久）
  mb:L=>(L.reduce((a,n)=>a+AV[n][1],0)/1024).toFixed(0),
  async put(n){const r=await fetch(AU(n));if(!r.ok)throw new Error(n+' '+r.status);const b=await r.blob();if(b.size<1000)throw new Error('empty '+n);await(await caches.open(this.C)).put(AU(n),new Response(b,{headers:{'Content-Type':'model/gltf-binary'}}))},
  async draw(t){const tx=$('offT'),b=$('offB');if(!this.ok){tx.textContent='這個版本不支援離線，請改用正式網址遊玩。';b.style.display='none';return}
    if(this.busy&&!t)return;if(t){tx.textContent=t;return}
    const L=await this.list();b.style.display=L.length?'':'none';if(L.length)b.textContent='下載全部（'+this.mb(L)+' MB）';
    const shell=!!navigator.serviceWorker.controller||!!(await(await caches.open(this.C)).match('./')),boot=!L.some(n=>this.BOOT.includes(n));
    tx.textContent=!shell?'第一次開啟，重新整理一次就能離線。':!L.length?'全部關卡都可以離線玩。':boot?'空戰、峽谷、驅逐艦隊、補給線可以離線玩；翔鶴、大和還沒下載完。':'還不能離線玩。'},
  async all(){if(this.busy)return;this.busy=true;const b=$('offB');b.style.display='none';try{const L=await this.list();if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
      const T=L.reduce((a,n)=>a+AV[n][1],0);let k=0;for(const n of L){await this.draw('下載中 '+Math.round(100*k/T)+'%');await this.put(n);k+=AV[n][1]}this.busy=false;await this.draw()}
    catch(e){console.warn('offline',e);this.busy=false;await this.draw(/quota/i.test(e.name+e.message)?'手機空間不足，沒有存完。':'網路中斷，已存的會保留，可再按一次。');b.style.display='';b.textContent='繼續下載'}},
  async init(){if(!this.ok)return;if(/[?&]nosw=1/.test(location.search)){for(const r of await navigator.serviceWorker.getRegistrations())await r.unregister();const d=()=>caches.delete(this.C);await d();setTimeout(d,3000);setTimeout(d,7000);return}   // 已啟動的 sw 可能又寫回，多刪兩次
    try{await navigator.serviceWorker.register('sw.js');await navigator.serviceWorker.ready}catch(e){console.warn('sw',e);return}
    if(navigator.connection&&navigator.connection.saveData)return;setTimeout(async()=>{try{for(const n of this.BOOT)if(!(await this.has(n)))await this.put(n)}catch(e){}},window.__OFFT||9000)}};
$('offB').onclick=()=>OFF.all();OFF.init().catch(()=>{});
// ---------- 備份碼：戰績、圖鑑、設定（換手機、換瀏覽器、加入主畫面時用） ----------
const BAK={K:['skyhawk_tut','skyhawk_wpn','skyhawk_sens','skyhawk_turn','skyhawk_la','skyhawk_slo','skyhawk_sink','skyhawk_mview','skyhawk_ctrl','skyhawk_inv','skyhawk_fix','skyhawk_radn','skyhawk_q','skyhawk_tod','skyhawk_liv','skyhawk_smk'],
  sum(s){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return(h>>>0).toString(36)},
  num(o,F){const r={};for(const k of F)r[k]=Math.max(0,Math.min(1e9,+(o&&o[k])||0));return r},
  // 只留認得的欄位，全部轉成數字（備份碼可能來自別人）
  stats(s){const o={v:1,m:{},kt:{},gk:0,fly:0};if(!s||s.v!==1)return o;for(const k of ['train','raid','dd','sead','cv','sup','mission','combat','arena','yamato','free','land'])if(s.m&&s.m[k])o.m[k]=this.num(s.m[k],['best','plays','clears','kills','stk','bestT','star','wv','od']);o.kt=this.num(s.kt,Object.keys(ENE));return Object.assign(o,this.num(s,s.xp===undefined?['gk','fly']:['gk','fly','xp']))},
  skb(s){const o={};for(const q of SKB.L){const n=+(s&&s[q[0]])||0;if(n>0)o[q[0]]=Math.min(1e6,n|0)}return o},
  make(){stSave();const c={};for(const k of this.K){const v=LSG(k,null);if(v!==null)c[k]=v}const j=JSON.stringify({v:1,s:this.stats(ST),b:this.skb(SKB.get()),c});return'SKY1.'+btoa(unescape(encodeURIComponent(j)))+'.'+this.sum(j)},
  read(t){const m=/SKY1\.([A-Za-z0-9+/=\s]+)\.([a-z0-9]+)/.exec(t||'');if(!m)return null;try{const j=decodeURIComponent(escape(atob(m[1].replace(/\s/g,''))));if(this.sum(j)!==m[2])return null;const o=JSON.parse(j);return o&&o.v===1?o:null}catch(e){return null}},
  apply(o){const s=this.stats(o.s),b=this.skb(o.b);try{localStorage.setItem('skyhawk_stats_old',JSON.stringify(ST));localStorage.setItem('skyhawk_skb',JSON.stringify(b));for(const k of this.K){const v=o.c&&o.c[k];if(typeof v==='string'&&/^[\w.-]{1,12}$/.test(v))localStorage.setItem(k,v)}}catch(e){return false}
    for(const k of Object.keys(ST))delete ST[k];Object.assign(ST,s);stSave();return true}};
$('bakO').onclick=async()=>{const t=BAK.make(),a=$('bakA');a.style.display='';a.value=t;let ok=false;try{await navigator.clipboard.writeText(t);ok=true}catch(e){a.focus();a.select();try{ok=document.execCommand('copy')}catch(_){}}$('bakM').textContent=ok?'備份碼已複製，貼到備忘錄存好。':'請長按下面的備份碼複製。'};
$('bakI').onclick=()=>{const a=$('bakA');if(a.style.display==='none'||!a.value.trim()||a.value===a.dataset.out){a.style.display='';a.value='';a.placeholder='把備份碼貼在這裡，再按一次「還原」';$('bakM').textContent='還原會蓋掉現在的戰績與設定。';a.focus();return}
  const o=BAK.read(a.value);if(!o){$('bakM').textContent='備份碼不完整或有誤，沒有更動任何資料。';return}$('bakM').textContent=BAK.apply(o)?'已還原，重新載入中…':'手機空間不足，沒有還原。';setTimeout(()=>location.reload(),900)};
$('mCred').onclick=()=>{$('cred').style.display='flex'};$('credX').onclick=()=>{$('cred').style.display='none'};
{const h=$('mSet').onclick;$('mSet').onclick=e=>{if(h)h(e);OFF.draw().catch(()=>{})}}
SAV.draw();
Object.assign(window.__G,{SAV,OFF,BAK,AU,AV,SPH});
/*==BASE_END==*/
