/*==CAMP_BEGIN==*/
// v0.58 戰役任務執行器（tools/ui/camp.js；由 embed.py 放進來）。一關＝CAMP.D 的一筆資料：init／upd／wave／hud／wp／stars，沿用 combat 模式的空戰規則（M.ms＝目前這關）
const CAMP={re:0,S:null,
  D:{raid:{id:'raid',base:'combat',nm:'攔截來襲機群',en:'INTERCEPT',air:true,
    goal:'敵方攻擊機要打沉我們的航母，在它們發射反艦飛彈前擊落',
    // 每波 [攻擊機, 護航機, 護航機型, 方位角（0＝正南，正＝偏東）]
    W:d=>d===2?[[3,0,'',0],[4,1,'mig29',.7],[4,2,'su27',-.7]]:[[2,0,'',0],[3,1,'mig29',.7],[3,2,'su27',-.7]],
    dmg:[20,22,25],ciws:[3,4,6],   // 每枚反艦飛彈扣航母耐久；每第幾枚被近迫快砲攔下
    stars:s=>[['守住航母',s.hp>0],['航母沒有中彈',s.nHit===0],['敵機全部擊落',s.down>=s.tot]]}},
  CV:{pos:V3(),vel:V3(),alive:true},
  nav:S=>M.ms.nav(S),cin:S=>!M.ms.cin||M.ms.cin(S),
  init(){if(M.ms.init)return M.ms.init(this.re);const D=M.ms,W=D.W(M.diff),r=this.re;this.S={w:r?r.w:0,hp:r?Math.max(60,r.hp):100,gap:r?3:5,on:false,asm:[],nAsm:r?r.nAsm:0,nHit:r?r.nHit:0,down:r?r.down:0,esc:r?r.esc:0,tot:W.reduce((a,w)=>a+w[0]+w[1],0),end:0,fire:[],E:[],late:0,W};
    if(r){Object.assign(CB,JSON.parse(JSON.stringify(r.C)));M.t=r.t}this.mark();this.CV.pos.set(0,22,0);this.CV.alive=true;
    say(r?'從第 '+(r.w+1)+' 波重新開始':'敵方攻擊機從南方飛來，目標是我們的航母！跟著橘色標記去攔截',7)},
  mark(){const s=this.S;this.ck={w:s.w,hp:s.hp,nAsm:s.nAsm,nHit:s.nHit,down:s.down,esc:s.esc,t:M.t,C:JSON.parse(JSON.stringify({kills:CB.kills,kt:CB.kt,kb:CB.kb,dodged:CB.dodged,shot:CB.shot,hit:CB.hit,sb:CB.sb||0,best:CB.best||0}))}},
  wave(){const s=this.S,[n,k,ty,a]=s.W[s.w];s.on=true;s.late=0;let R=24000;const c=V3(Math.sin(a),0,Math.cos(a));while(R<34000&&Math.hypot(c.x*R-P.pos.x,c.z*R-P.pos.z)<9000)R+=1500;
    spawnEne(n,'mig29');if(k)spawnEne(k,ty);const L=CB.ene.slice(-(n+k));CB.flankSay=0;L.forEach((e,i)=>{const rd=i<n,j=rd?i-(n-1)/2:(i-n)-(k-1)/2;e.pos.set(c.x*R+c.z*j*(rd?420:1500),rd?3400:4300,c.z*R-c.x*j*(rd?420:1500));if(!rd)e.pos.addScaledVector(c,-1800);
      e.vel.copy(c).multiplyScalar(-245);if(rd){e.raid=1;e.role='bnz';e.st='att';e.flN=Math.min(e.flN,6)}e.mesh.position.copy(e.pos);s.E.push(e)});
    say('第 '+(s.w+1)+' 波：攻擊機 '+n+' 架'+(k?'、護航 '+ENE[ty].name+' '+k+' 架':'')+(a?'，從'+(a>0?'東南':'西南')+'方來':'')+'！先打橘色的攻擊機',5)},
  // 攻擊機操縱（updEne 呼叫）：直飛航母，7 km 射反艦飛彈，射完掉頭離開
  steer(e,d){if(e.raid===1){const r=Math.hypot(e.pos.x,e.pos.z);d.set(-e.pos.x,(r>14000?3400:1600)-e.pos.y,-e.pos.z).normalize();d.y=clamp(d.y,-.25,.25);d.normalize();return false}
    d.set(e.pos.x,0,Math.max(e.pos.z,2000)).normalize();d.y=.04;d.normalize();return true},
  act(e){if(e.raid!==1)return;const r=Math.hypot(e.pos.x,e.pos.z);if(r>7000||P.state==='dead'&&!M.failT)return;const f=V3().copy(e.vel).normalize();if(f.x*-e.pos.x+f.z*-e.pos.z<.7*r)return;
    e.raid=2;e.rT=0;const m=launch({pos:e.pos.clone().addScaledVector(f,6).add(V3(0,-2,0)),vel:e.vel.clone(),tgt:this.CV,orig:this.CV,owner:e,vsP:false,seeker:'radar',N:3,maxG:20,boost:110,burn:3,drag:1e-5,life:60,fuze:32});m.asm=1;const s=this.S;m.cw=++s.nAsm%M.ms.ciws[M.diff]===0;s.asm.push(m);
    say('攻擊機射出反艦飛彈！',2.6);beep(700,.2)},
  upd(dt){const s=this.S;if(!s||M.over)return;const D=M.ms;if(P.state==='fly'&&!s.end)M.t+=dt;this.burn(dt);if(D.upd){D.upd(s,dt);return}
    for(let i=s.asm.length-1;i>=0;i--){const m=s.asm[i],d=m.pos.distanceTo(this.CV.pos);
      if(m.alive&&m.cw&&d<1300){detonate(m,null);s.asm.splice(i,1);say('近迫快砲攔下一枚反艦飛彈！',2.4,1);continue}
      if(m.alive)continue;s.asm.splice(i,1);if(d<120)this.hit(m)}
    for(const e of s.E){if(e.gone)continue;if(!e.alive){e.gone=1;s.down++;continue}
      if(e.raid===2){e.rT+=dt;if(e.rT>70||Math.hypot(e.pos.x,e.pos.z)>30000){e.gone=1;e.alive=false;scene.remove(e.mesh);s.esc++}}
      else if(!e.raid&&s.late>90){e.gone=1;e.alive=false;scene.remove(e.mesh);s.esc++;say('護航機撤退了',2,1)}}
    if(s.end){s.end-=dt;if(s.end<=0&&P.state!=='dead'){s.end=0;s.over=1;showResult(s.hp>0)}return}
    if(s.over||P.state==='dead')return;
    if(!s.on){s.gap-=dt;if(s.gap<=0)this.wave();return}
    const inb=s.asm.length||s.E.some(e=>!e.gone&&e.raid===1);if(!inb)s.late+=dt;
    if(!inb&&s.E.every(e=>e.gone||e.raid===2)){   /* 射完逃走的不擋下一波 */s.on=false;s.w++;if(s.w>=s.W.length){for(const e of s.E)if(!e.gone){e.gone=1;s.esc++}s.end=3.5;say('來襲機群全部擊退，航母安全！',4);MUS.win(true);return}
      this.mark();s.gap=11;P.hp=Math.min(100,P.hp+25);applyLoadout();syncBtns();say('第 '+s.w+' 波擊退！飛彈補滿，下一波 11 秒後到',5)}},
  burn(dt){const s=this.S;
    for(const f of s.fire){f.k-=dt;if(f.k<=0){f.k=LOOK.q?.09:.2;puff(f.p,t1.set(6+Math.random()*4,13,(Math.random()-.5)*5),7,7,42*f.s,.6,0x1c1a18,PUFF.S);if(Math.random()<.5)puff(f.p,t1.set(0,5,0),.7,3,8*f.s,.95,0xff8a30,PUFF.S)}}},
  hit(m){const s=this.S,D=M.ms;if(s.end&&s.hp<=0)return;s.nHit++;s.hp=Math.max(0,s.hp-(m.dmg||D.dmg[M.diff]));const p=V3(m.pos.x*.25,24,clamp(m.pos.z,-110,110)*.8+(s.nHit%3-1)*45);boom(p,m.shell?14:34);if(!m.shell)debris(p,null,18,30);if(!m.shell||s.nHit%4===1)s.fire.push({p,k:0,s:Math.min(2,1+s.nHit*.12)});beep(150,.4);
    if(s.hp<=0){M.why='航母失去戰力';s.end=4;boom(V3(0,30,-40),60);boom(V3(4,28,60),50);say('航母失去戰力！任務失敗',4)}else if(!m.shell)say('航母中彈！剩餘耐久 '+s.hp+'%',3)},
  wp(){return M.ms.wp?M.ms.wp():null},   // 敵機本身就有橘色標記與畫面外箭頭，不再疊一個航點
  hud(c,k){const s=this.S;if(!s)return;if(M.ms.hud){M.ms.hud(c,k,s);return}const w=(M.ms.hudR?356:300)*k,x=W/2-w/2,y=H-27*k;c.save();c.shadowBlur=0;c.fillStyle='rgba(0,0,0,.42)';c.fillRect(x,y,w,21*k);c.font=`bold ${12.5*k}px sans-serif`;c.textBaseline='middle';const m=y+10.5*k,col=s.hp>60?'#8df0a0':s.hp>30?'#ffd060':'#ff6050';
    c.textAlign='left';c.fillStyle=col;c.fillText('航母 '+s.hp+'%',x+7*k,m);c.strokeStyle=col;c.lineWidth=1;c.strokeRect(x+76*k,m-4*k,64*k,8*k);c.fillRect(x+76*k,m-4*k,64*k*s.hp/100,8*k);
    const n=(s.E||[]).filter(e=>!e.gone&&e.raid===1).length;c.fillStyle='#ffe08a';c.textAlign='right';c.fillText((s.quiet?'練習　':'第 '+(M.ms.wn?M.ms.wn(s):Math.min(s.W.length,s.w+1)+'／'+s.W.length)+' 波　')+(M.ms.hudR?M.ms.hudR(s):s.on?(s.asm.length?'反艦飛彈 '+s.asm.length:'攻擊機 '+n):'準備中'),x+w-7*k,m);if(s.tip){c.font=`800 ${15*k}px sans-serif`;c.textAlign='center';const tw=c.measureText(s.tip).width+18*k,tx=Math.max(W/2,60+tw/2),ty=H*.3;c.fillStyle='rgba(0,0,0,.5)';c.fillRect(tx-tw/2,ty-12*k,tw,24*k);c.fillStyle='#ffe08a';c.fillText(s.tip,tx,ty)}c.restore()},
  result(win,rec,sm,sc,stk){const s=this.S,D=M.ms,L=D.stars(s),n=win?L.filter(q=>q[1]).length:0,mm=(M.t/60|0)+' 分 '+(M.t%60|0)+' 秒',nw=n>(sm.star||0);if(nw){sm.star=n;stSave()}
    this.re=win?0:JSON.parse(JSON.stringify(this.ck));
    $('rBody').className='';$('rTitle').innerHTML=D.nm+(win?'　<span style="color:var(--amb2)">'+'★'.repeat(n)+'<span style="opacity:.3">'+'★'.repeat(3-n)+'</span></span>':'　任務失敗')+(rec||nw?' <span class="rec">新紀錄！</span>':'');
    $('rBody').innerHTML=(win?L.map(q=>(q[1]?'<b style="color:var(--amb2)">★ ':'<span style="color:var(--dim)">☆ ')+q[0]+(q[1]?'</b>':'</span>')).join('　'):'<b>'+(M.why||'')+'</b>')+'<br>'+(D.nocv?'':'航母耐久 '+s.hp+'%　')+(D.info?D.info(s):'攔到 '+(Math.min(s.W.length,s.w+(win?0:1)))+'／'+s.W.length+' 波')+'　時間 '+mm+'<br>'+(D.info2?D.info2(s):'擊落 '+killTxt()+'　逃走 '+s.esc+' 架')+'<br>分數 <b style="color:var(--amb2)">'+sc+'</b><span style="color:var(--dim);font-size:13px">（最高 '+sm.best+'）</span>'+(D.info2?'':'　飛彈命中 '+CB.hit+' / '+CB.shot)+stk+(win?'':'<br><span style="font-size:13px;color:var(--dim)">提示：'+(D.hint||'先打雷達上橘色的攻擊機，在它離航母 7 公里前擊落')+'</span>');
    $('rRetry').textContent=win?'再打一次':this.re.w?D.cont?D.cont(this.re).slice(1):'從第 '+(D.wn?D.wn(this.re).split('／')[0]:this.re.w+1)+' 波重來':'重新開始'},
  // 戰役選單
  menu(){const st=k=>{const n=stM(k).star||0;return'★'.repeat(n)+'<span style="opacity:.3">'+'★'.repeat(3-n)+'</span>'},ok=k=>stM(k).clears?'已完成':'未完成';$('cpRaid').innerHTML=st('raid');$('cpDD').innerHTML=st('dd');$('cpSead').innerHTML=st('sead');$('cpMis').textContent=ok('mission');$('cpYam').textContent=ok('yamato');$('camp').style.display='flex'},
  sum(){return['raid','dd','sead'].reduce((a,k)=>a+(stM(k).star||0),0)}};
$('mCamp').onclick=()=>{audioOn();CAMP.menu()};$('campX').onclick=()=>{$('camp').style.display='none'};
$('mRaid').onclick=()=>{$('camp').style.display='none';audioOn();start('raid')};$('mDD').onclick=()=>{$('camp').style.display='none';audioOn();start('dd')};$('mSead').onclick=()=>{$('camp').style.display='none';audioOn();start('sead')};$('mYam2').onclick=()=>{$('camp').style.display='none';$('mYamato').onclick()};
{const h=$('mMission').onclick;$('mMission').onclick=e=>{$('camp').style.display='none';h(e)}}
// ---------- 任務 2：驅逐艦隊（三步練習 → 兩波衝向航母的驅逐艦；獵艦規則與大和任務相同，大和與日軍航母不出場） ----------
CAMP.D.dd={id:'dd',base:'yamato',mdl:'dd',nm:'驅逐艦隊',alt:1500,hint:'驅逐艦太近時先打船頭減速、或打船尾讓它繞圈，再慢慢擊沉',
  R:10200,shell:[2,2.5,3],esc:[[0,0],[1,1],[2,2]],
  stars:s=>[['守住航母',s.hp>0],['航母沒有中彈',s.nHit===0],['兩波只用 9 枚魚叉以內',YM.st.hpnF-s.h0<=9]],
  wn:s=>s.w<1?'1／2':Math.min(2,s.w)+'／2',info:s=>'擊沉驅逐艦 '+s.sunk+' 艘',info2:s=>'魚叉命中 '+YM.st.hpnH+' / '+YM.st.hpnF+(YM.st.hpnSD?'（被攔下 '+YM.st.hpnSD+'）':'')+(CB.kills?'　擊落 '+killTxt():''),
  dds:()=>YM.ships.filter(S=>S.kind==='dd'),
  L:[['選「船頭」射一枚：讓它減速',-1],['選「船尾」射一枚：打壞它的舵',1],['選「船身」射一枚：一發斷成兩截',0]],
  init(r){const w=r?r.w:stM('dd').clears?1:0,s=CAMP.S={w,hp:r?Math.max(60,r.hp):100,nHit:r?r.nHit:0,fire:[],asm:[],E:[],W:[0,0,0],sunk:r?r.sunk:0,h0:0,k:0,gap:0,quiet:w===0,end:0,tip:'',nx:0};
    if(r){Object.assign(CB,JSON.parse(JSON.stringify(r.C)));M.t=r.t}CAMP.CV.pos.set(0,22,0);ymReset();if(r&&r.st)Object.assign(YM.st,r.st);s.h0=r?r.h0:0;this.mark();YM.sup=90;
    if(w===0){this.place(9000,0,true);this.step()}else this.wave()},
  mark(){const s=CAMP.S;CAMP.mark();Object.assign(CAMP.ck,{nAsm:0,down:0,esc:0,sunk:s.sunk,h0:s.h0,st:JSON.parse(JSON.stringify(YM.st))})},
  // 三艘橫排：離航母 R、方位 a（0＝正南）；cruise＝橫向慢速（練習）
  place(R,a,cruise){const st=YM.st,t=YM.t,sup=YM.sup;ymReset();YM.st=st;YM.t=t;YM.sup=sup;const c=[Math.sin(a),Math.cos(a)];let i=0;
    for(const S of YM.ships){if(S.kind!=='dd'){S.alive=false;S.cap=3;S.capT=999;S.root.visible=false;if(S.wake)S.wake.visible=false;for(const u of S.gu)u.alive=false;continue}
      const j=i++-1;S.pos.set(c[0]*R+c[1]*j*1700,0,c[1]*R-c[0]*j*1700+(j?0:-500));S.hd=cruise?Math.PI/2+a:Math.atan2(S.pos.x,S.pos.z);S.spd=cruise?8:17;S.cru=cruise;S.gT=1+i;S.cnt=0;ymXf(S)}},
  nav(S){if(S.cru)return[S.hd,8];const r=Math.hypot(S.pos.x,S.pos.z),c=Math.atan2(S.pos.x,S.pos.z);return r>9000?[c,18]:[c+1.45,12]},
  cin(S){return !this.dds().some(q=>q!==S&&q.alive)&&!CAMP.S.quiet},   // 沉沒過場只播每一波最後一艘
  step(){const s=CAMP.S,L=this.L[s.k];s.tip=(s.k+1)+'／3　'+L[0];s.ok=0;TR.foc('');const b=document.querySelectorAll('#hz .btn')[L[1]+1];b.classList.add('foc');P.hpn=Math.max(P.hpn||0,WPN.mode===0?2:4)},
  wave(){const s=CAMP.S,[n]=this.esc[M.diff],a=s.w===1?0:.75;s.quiet=false;s.tip='';TR.foc('');this.place(14500,a,false);P.hpn=Math.max(P.hpn||0,WPN.mode===0?2:6);
    if(s.w===2&&n){spawnEne(n,'mig29');CB.flankSay=0}s.warn=0;syncBtns();
    say('第 '+s.w+' 波：驅逐艦 3 艘從'+(a?'東南':'南')+'方衝向航母！在它們進到 10 公里前擊沉'+(s.w===2&&n?'，有敵機掩護':''),6)},
  onHit(S,w,lp){const s=CAMP.S;if(!s||S.kind!=='dd')return;if(!S.alive&&!S.cnt){S.cnt=1;s.sunk++}
    if(s.quiet&&w==='hpn'&&!s.ok){if(HZ.of(S,lp.z)===this.L[s.k][1]){s.ok=2.6;s.tip=['減速了！它跑不快，航母就多一點時間','舵壞了！它只能原地繞圈','斷成兩截！船身最脆弱'][s.k];TR.foc('');beep(1500,.15)}else say('打到'+HZ.nm[HZ.of(S,lp.z)+1]+'了，這一步請選「'+HZ.nm[this.L[s.k][1]+1]+'」',3)}},
  upd(s,dt){if(s.over)return;const D=this.dds(),al=D.filter(S=>S.alive);for(const S of D)if(!S.alive&&!S.cnt){S.cnt=1;s.sunk++}
    if(s.end){s.end-=dt;if(s.end<=0&&P.state!=='dead'){if(ymCinBusy()){s.end=.3;return}s.end=0;s.over=1;showResult(s.hp>0)}return}
    if(P.state==='dead')return;
    if(s.quiet){if(s.ok>0){s.ok-=dt;if(s.ok<=0){s.k++;if(s.k<3)this.step();else{s.quiet=false;s.tip='';s.w=1;s.gap=7;say('練習完成！接下來是真的：驅逐艦會衝向航母',5)}}}
      else if(!al.length||!al.some(S=>S.pos.distanceTo(P.pos)<16000)){s.nx+=dt;if(s.nx>2.5){s.nx=0;const f=P.vel,h=Math.atan2(P.pos.x+f.x*30,Math.max(4000,P.pos.z+f.z*30));this.place(clamp(Math.hypot(P.pos.x+f.x*30,P.pos.z+f.z*30),7000,16000),clamp(h,-1.2,1.2),true)}}else s.nx=0;
      if((P.hpn||0)===0&&!GA.msl.some(m=>m.hq)&&s.ok<=0){P.hpn=2;syncBtns();say('補上兩枚魚叉，再試一次',2)}return}
    if(s.gap>0){if(ymCinBusy())return;s.gap-=dt;if(s.gap<=0){if(s.w===1&&!s.h0){s.h0=YM.st.hpnF}this.mark();this.wave()}return}
    for(const S of al){if(Math.hypot(S.pos.x,S.pos.z)>this.R)continue;if(!s.warn){s.warn=1;say('驅逐艦開始砲擊航母！',3)}S.gT-=dt;if(S.gT>0)continue;S.gT=4;ymW(S,_y1.set(0,7,-30),_y2);puff(_y2,_y3.set(-S.pos.x*.002,4,-S.pos.z*.002),1.4,4,22,.9,0xffc070,PUFF.S);
      splash(V3((Math.random()-.5)*160,0,(Math.random()-.5)*380),16);CAMP.hit({pos:V3((Math.random()-.5)*60,20,(Math.random()-.5)*220),shell:1,dmg:this.shell[M.diff]});if(s.hp<=0)return}
    if(!al.length){if(ymCinBusy())return;s.w++;if(s.w>2){s.win=1;s.end=3;say('驅逐艦隊全數擊沉，航母安全！',4);return}s.gap=9;P.hp=Math.min(100,P.hp+25);applyLoadout();P.bombs=WPN.mode===0?4:8;syncBtns();say('第 1 波擊沉！彈藥補滿，第 2 波 9 秒後到',5)}},
  hudR(s){const a=this.dds().filter(S=>S.alive);if(s.quiet)return'步驟 '+(s.k+1)+'／3';if(s.gap>0||!a.length)return'準備中';const d=Math.min(...a.map(S=>Math.hypot(S.pos.x,S.pos.z)));return'敵艦 '+a.length+'　'+(d<this.R?'砲擊中！':'還有 '+((d-this.R)/1000).toFixed(1)+'km')}};
// ---------- 任務 4：防空壓制（SAMS 三座陣地在峽谷兩側 1,300–1,400 m 的山上；躲在山谷裡照不到，探頭才會被鎖定；時限內全毀） ----------
CAMP.D.sead={id:'sead',base:'combat',nm:'防空壓制',nl:true,nocv:true,agmR:7000,hint:'貼著山谷或山頭低飛，別高過山頂太多；7 公里內鎖定、射對地飛彈，被射就躲到山後（干擾彈對陣地飛彈效果很差）',
  at:()=>[xc(4500),420,-4500,0,235],T:[360,300,270],esc:[0,0,0],alt:[170,130,90],see:13000,gap:[14,12,11],
  stars:s=>[['摧毀三座陣地',s.n>=3],['沒有被飛彈打中',s.mh===0],['剩下 2 分半以上',s.left>=150]],
  info:s=>'摧毀陣地 '+s.n+'／3　高砲 '+s.aaa,info2:s=>'躲過飛彈 '+CB.dodged+' 枚　地面目標 '+GA.kills+(CB.kills?'　擊落 '+killTxt():''),cont:c=>'・從剩 '+(3-c.w)+' 座陣地'+'繼續',
  init(r){resetGU();for(const a of AAA){a.hp=3;aaaSet(a,true)}const s=CAMP.S={w:0,n:0,hp:100,nHit:0,left:r?Math.max(140,r.left):this.T[M.diff],lk:0,mh:r?r.mh:0,fire:[],asm:[],E:[],W:[0,0,0],aaa:0,end:0,cd:new Map(),sup:60,hp0:100,d:[],see:null,say1:0};
    if(r){Object.assign(CB,JSON.parse(JSON.stringify(r.C)));M.t=r.t;for(const i of r.d)guDead(SAMS[i]);FIRES.length=0;s.d=r.d.slice();s.n=s.w=r.d.length;GA.kills=r.ga||0}P.agm=6;this.mark();
    say(r?'還剩 '+(3-s.n)+' 座陣地，再來一次':'我方攻擊機群 '+(s.left/60|0)+' 分鐘後通過這裡。貼著山谷或山頭低飛，摧毀三座防空飛彈陣地！',7)},
  mark(){const s=CAMP.S;CAMP.mark();Object.assign(CAMP.ck,{w:s.n,d:s.d.slice(),left:s.left,mh:s.mh,ga:GA.kills})},
  live:()=>SAMS.filter(q=>q.alive),
  // 看得到你的陣地：13 km 內、沒被山擋住；離地很低且在 3 km 外也不算
  seen(q){const d=q.pos.distanceTo(P.pos);if(d>this.see)return false;if(P.pos.y-Math.max(0,groundH(P.pos.x,P.pos.z))<this.alt[M.diff]&&d>3000)return false;return losClear(_b.copy(q.pos).setY(q.pos.y+3),P.pos)},
  upd(s,dt){if(s.over)return;
    if(s.end){s.end-=dt;if(s.end<=0&&P.state!=='dead'){s.end=0;s.over=1;showResult(!!s.win)}return}
    if(P.state!=='fly')return;const L=this.live(),D=M.diff;
    SAMS.forEach((q,i)=>{if(!q.alive&&!s.d.includes(i)){s.d.push(i);s.n++;s.w=s.n;if(s.n>=3)return;P.agm=Math.max(P.agm,8);P.cm=Math.max(P.cm,60);P.hp=Math.min(100,P.hp+20);syncBtns();this.mark();say('陣地摧毀！還剩 '+(3-s.n)+' 座，補上飛彈與干擾彈',4);
      if(s.n===2&&this.esc[D]){spawnEne(this.esc[D],'mig29');CB.flankSay=0}}});
    s.aaa=AAA.filter(a=>a.hp<=0).length;
    if(s.n>=3){s.win=1;s.lk=0;s.end=3.2;for(const m of CB.msl)if(m.alive&&m.owner==='sam')m.lost=true;MUS.win(true);say('三座陣地全毀，攻擊機群安全通過！',4);return}
    s.left-=dt;if(s.left<=0){s.left=0;M.why='時間到，攻擊機群被迫折返';s.end=2;say(M.why,3);return}
    if(s.left<60&&!s.say1){s.say1=1;say('剩下 1 分鐘！',3)}
    // 雷達鎖定條：被照到就累積，躲好就退；高度 1,950 m 以上（比陣地高 600 m）快 2.2 倍，貼著山頭只有一半——低飛探頭才划算；滿了之後看得到你的陣地輪流發射
    s.ck=(s.ck||0)-dt;if(s.ck<=0){s.ck=.15;s.vis=L.filter(q=>this.seen(q))}const V=(s.vis||[]).filter(q=>q.alive),was=s.lk;
    s.lk=clamp(s.lk+(V.length?dt/[9,6,5][D]*(V.length>1?1.25:1)*(P.pos.y>1950?2.2:.5):-dt/2.2),0,1);if(was<.12&&s.lk>=.12&&V.length&&(s.wt||0)<M.t){s.wt=M.t+7;say(P.pos.y>1950?'飛太高，陣地雷達照到你！壓低到山頭以下':'陣地雷達照到你！射完就躲回山後',2.4)}
    for(const q of L)s.cd.set(q,(s.cd.get(q)||0)-dt);
    if(s.lk>=1)for(const q of V){const hi=P.pos.y>1950;if(s.cd.get(q)>0||CB.msl.some(m=>m.alive&&m.site===q))continue;s.cd.set(q,this.gap[D]*(hi?.6:1));s.lk=hi?.6:.1;
      const m=launch({pos:q.pos.clone(),vel:V3(0,70,0).addScaledVector(_d.copy(P.pos).sub(q.pos).normalize(),80),tgt:TP,orig:TP,owner:'sam',site:q,vsP:true,seeker:'radar',N:3,maxG:[17,18,19][D],boost:190,burn:5,drag:2.4e-5,life:24,fuze:14});m.eccm=.3;m.mdm=[45,60,70][D];say('飛彈來襲！躲到山後才甩得掉',3);break}   // 陣地飛彈抗干擾：干擾彈只剩三成效果，主要靠地形
    const h=CB.mh&&CB.mh.sam||0;if(s.m0===undefined)s.m0=h;else if(h>s.m0){s.mh+=h-s.m0;s.m0=h}
    s.sup-=dt;if(s.sup<=0){s.sup=60;if(P.agm<3){P.agm=4;syncBtns();say('補給：對地飛彈 4 枚',2,1)}}},
  wp(){const L=this.live();if(!L.length)return null;const q=L.sort((a,b)=>a.pos.distanceTo(P.pos)-b.pos.distanceTo(P.pos))[0];if(q.pos.distanceTo(P.pos)<7500)return null;return(wpP.copy(q.pos),'飛彈陣地')},
  hud(c,k,s){const w=346*k,x=W/2-w/2,y=H-27*k,m=y+10.5*k,v=(s.vis||[]).length>0,col=s.lk>.7?'#ff6050':s.lk>.25||v?'#ffd060':'#8df0a0';c.save();c.shadowBlur=0;c.fillStyle='rgba(0,0,0,.42)';c.fillRect(x,y,w,21*k);c.font=`bold ${12.5*k}px sans-serif`;c.textBaseline='middle';c.textAlign='left';c.fillStyle=col;
    c.fillText(v?'雷達照到':'雷達死角',x+7*k,m);c.strokeStyle=col;c.lineWidth=1;c.strokeRect(x+66*k,m-4*k,74*k,8*k);c.fillRect(x+66*k,m-4*k,74*k*s.lk,8*k);
    c.fillStyle=s.left<60?'#ff9a60':'#ffe08a';c.textAlign='right';c.fillText('陣地剩 '+(3-s.n)+'　時間 '+(s.left/60|0)+':'+String(s.left%60|0).padStart(2,'0'),x+w-7*k,m);c.restore()}};
{const h=ymHit;ymHit=function(S,w,lp){const q=M.ms&&M.ms.onHit?V3(lp.x,lp.y,lp.z):null,r=h.apply(this,arguments);if(q)M.ms.onHit(S,w,q);return r}}
{const h=openMenu;openMenu=function(){if(M.mode==='menu')TR.foc('');return h.apply(this,arguments)}}
Object.assign(window.__G,{CAMP,HZ});
/*==CAMP_END==*/
