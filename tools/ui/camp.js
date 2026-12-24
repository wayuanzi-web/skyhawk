/*==CAMP_BEGIN==*/
// v0.58 戰役任務執行器（tools/ui/camp.js；由 embed.py 放進來）。一關＝CAMP.D 的一筆資料：init／upd／wave／hud／wp／stars，沿用 combat 模式的空戰規則（M.ms＝目前這關）
const CAMP={re:0,S:null,
  D:{raid:{id:'raid',nm:'攔截來襲機群',en:'INTERCEPT',air:true,
    goal:'敵方攻擊機要打沉我們的航母，在它們發射反艦飛彈前擊落',
    // 每波 [攻擊機, 護航機, 護航機型, 方位角（0＝正南，正＝偏東）]
    W:d=>d===2?[[3,0,'',0],[4,1,'mig29',.7],[4,2,'su27',-.7]]:[[2,0,'',0],[3,1,'mig29',.7],[3,2,'su27',-.7]],
    dmg:[20,22,25],ciws:[3,4,6],   // 每枚反艦飛彈扣航母耐久；每第幾枚被近迫快砲攔下
    stars:s=>[['守住航母',s.hp>0],['航母沒有中彈',s.nHit===0],['敵機全部擊落',s.down>=s.tot]]}},
  CV:{pos:V3(),vel:V3(),alive:true},
  init(){const D=M.ms,W=D.W(M.diff),r=this.re;this.S={w:r?r.w:0,hp:r?Math.max(60,r.hp):100,gap:r?3:5,on:false,asm:[],nAsm:r?r.nAsm:0,nHit:r?r.nHit:0,down:r?r.down:0,esc:r?r.esc:0,tot:W.reduce((a,w)=>a+w[0]+w[1],0),end:0,fire:[],E:[],late:0,W};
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
  upd(dt){const s=this.S;if(!s||M.over)return;const D=M.ms;if(P.state==='fly'&&!s.end)M.t+=dt;
    for(const f of s.fire){f.k-=dt;if(f.k<=0){f.k=LOOK.q?.09:.2;puff(f.p,t1.set(6+Math.random()*4,13,(Math.random()-.5)*5),7,7,42*f.s,.6,0x1c1a18,PUFF.S);if(Math.random()<.5)puff(f.p,t1.set(0,5,0),.7,3,8*f.s,.95,0xff8a30,PUFF.S)}}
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
  hit(m){const s=this.S,D=M.ms;if(s.end&&s.hp<=0)return;s.nHit++;s.hp=Math.max(0,s.hp-D.dmg[M.diff]);const p=V3(m.pos.x*.25,24,clamp(m.pos.z,-110,110)*.8+(s.nHit%3-1)*45);boom(p,34);debris(p,null,18,30);s.fire.push({p,k:0,s:1+s.nHit*.12});beep(150,.4);
    if(s.hp<=0){M.why='航母失去戰力';s.end=4;boom(V3(0,30,-40),60);boom(V3(4,28,60),50);say('航母失去戰力！任務失敗',4)}else say('航母中彈！剩餘耐久 '+s.hp+'%',3)},
  wp(){return null},   // 敵機本身就有橘色標記與畫面外箭頭，不再疊一個航點
  hud(c,k){const s=this.S;if(!s)return;const w=300*k,x=W/2-w/2,y=H-27*k;c.save();c.shadowBlur=0;c.fillStyle='rgba(0,0,0,.42)';c.fillRect(x,y,w,21*k);c.font=`bold ${12.5*k}px sans-serif`;c.textBaseline='middle';const m=y+10.5*k,col=s.hp>60?'#8df0a0':s.hp>30?'#ffd060':'#ff6050';
    c.textAlign='left';c.fillStyle=col;c.fillText('航母 '+s.hp+'%',x+7*k,m);c.strokeStyle=col;c.lineWidth=1;c.strokeRect(x+76*k,m-4*k,64*k,8*k);c.fillRect(x+76*k,m-4*k,64*k*s.hp/100,8*k);
    const n=s.E.filter(e=>!e.gone&&e.raid===1).length;c.fillStyle='#ffe08a';c.textAlign='right';c.fillText('第 '+Math.min(s.W.length,s.w+1)+'／'+s.W.length+' 波　'+(s.on?(s.asm.length?'反艦飛彈 '+s.asm.length:'攻擊機 '+n):'準備中'),x+w-7*k,m);c.restore()},
  result(win,rec,sm,sc,stk){const s=this.S,D=M.ms,L=D.stars(s),n=win?L.filter(q=>q[1]).length:0,mm=(M.t/60|0)+' 分 '+(M.t%60|0)+' 秒',nw=n>(sm.star||0);if(nw){sm.star=n;stSave()}
    this.re=win?0:JSON.parse(JSON.stringify(this.ck));
    $('rBody').className='';$('rTitle').innerHTML=D.nm+(win?'　<span style="color:var(--amb2)">'+'★'.repeat(n)+'<span style="opacity:.3">'+'★'.repeat(3-n)+'</span></span>':'　任務失敗')+(rec||nw?' <span class="rec">新紀錄！</span>':'');
    $('rBody').innerHTML=(win?L.map(q=>(q[1]?'<b style="color:var(--amb2)">★ ':'<span style="color:var(--dim)">☆ ')+q[0]+(q[1]?'</b>':'</span>')).join('　'):'<b>'+(M.why||'')+'</b>')+'<br>航母耐久 '+s.hp+'%　攔到 '+(Math.min(s.W.length,s.w+(win?0:1)))+'／'+s.W.length+' 波　時間 '+mm+'<br>擊落 '+killTxt()+'　逃走 '+s.esc+' 架<br>分數 <b style="color:var(--amb2)">'+sc+'</b><span style="color:var(--dim);font-size:13px">（最高 '+sm.best+'）</span>　飛彈命中 '+CB.hit+' / '+CB.shot+stk+(win?'':'<br><span style="font-size:13px;color:var(--dim)">提示：先打雷達上橘色的攻擊機，在它離航母 7 公里前擊落</span>');
    $('rRetry').textContent=win?'再打一次':this.re.w?'從第 '+(this.re.w+1)+' 波重來':'重新開始'},
  // 戰役選單
  menu(){const st=k=>{const n=stM(k).star||0;return'★'.repeat(n)+'<span style="opacity:.3">'+'★'.repeat(3-n)+'</span>'},ok=k=>stM(k).clears?'已完成':'未完成';$('cpRaid').innerHTML=st('raid');$('cpMis').textContent=ok('mission');$('cpYam').textContent=ok('yamato');$('camp').style.display='flex'},
  sum(){return['raid'].reduce((a,k)=>a+(stM(k).star||0),0)}};
$('mCamp').onclick=()=>{audioOn();CAMP.menu()};$('campX').onclick=()=>{$('camp').style.display='none'};
$('mRaid').onclick=()=>{$('camp').style.display='none';audioOn();start('raid')};$('mYam2').onclick=()=>{$('camp').style.display='none';$('mYamato').onclick()};
{const h=$('mMission').onclick;$('mMission').onclick=e=>{$('camp').style.display='none';h(e)}}
Object.assign(window.__G,{CAMP});
/*==CAMP_END==*/
