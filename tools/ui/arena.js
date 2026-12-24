/*==ARN_BEGIN==*/
// v0.61 狂暴 10 波＋軍階（tools/ui/arena.js；由 embed.py 放進來）
// ---------- 狂暴：10 波（第 5、10 波有王牌），每波清光後三選一強化；過 10 波可結束或繼續無盡 ----------
const ARN={S:null,
  // [鍵, 名稱, 上限, 說明(目前等級→選了以後)]
  U:[['wh','重型彈頭',3,l=>'飛彈傷害 +'+l*40+'%'],['salvo','多目標齊射',2,l=>'每次發射，另外 '+l+' 架敵機也各射一枚'],['quick','快速鎖定',2,l=>'鎖定時間減為 '+[100,55,30][l]+'%'],['gun','穿甲機砲',3,l=>'機砲傷害 +'+l*50+'%'],
    ['armor','裝甲強化',3,l=>'受到的傷害 −'+[0,20,35,48][l]+'%'],['shield','防護罩',2,l=>'每波開始時，擋掉前 '+l+' 次飛彈'],['fix','戰地維修',2,l=>'每波結束多修復 '+l*20+'%'],['leech','越戰越勇',3,l=>'每擊落一架修復 '+l*5+'%'],
    ['jam','自動干擾彈',2,l=>'飛彈逼近時自動施放（每 '+[0,7,4][l]+' 秒一次）'],['life','備用機體',1,()=>'血量歸零時救回一次，剩 50%']],
  lv(k){return this.S&&this.S.up[k]||0},
  init(o){const c=o&&o.v===1?o:null;this.S={w:c?c.w:0,up:c?Object.assign({},c.up):{},used:c?c.used|0:0,left:0,on:false,gap:3,sh:0,pick:c?c.pick:null,re:c?c.re|0:RNK.has('reroll')?1:0,clear:c?c.clear|0:0,jam:0,wt:0,end:0,first:c?1:0,E:[]};
    $('arnP').style.display='none';if(!c&&RNK.has('head')){this.S.pick=this.roll();this.S.head=1;this.S.gap=1.2}this.mark()},
  mark(){const s=this.S;this.ck={v:1,w:s.w,up:Object.assign({},s.up),used:s.used,pick:s.pick,re:s.re,clear:s.clear,hp:P.hp,t:M.t,C:JSON.parse(JSON.stringify({kills:CB.kills,kt:CB.kt||{},kb:CB.kb,dodged:CB.dodged,shot:CB.shot,hit:CB.hit,sb:CB.sb||0,best:CB.best||0}))}},
  load(o){Object.assign(CB,JSON.parse(JSON.stringify(o.C)));this.init(o);M.t=o.t;P.hp=clamp(o.hp,35,100);this.mark()},
  // 第 w 波（0 起）的名單：總數、Su-27 間隔、王牌
  list(w){const d=M.diff,n=w===0?[1,2,3][d]:Math.min(9,[2,3,3][d]+Math.floor(w*[.35,.42,.55][d])),L=[],ac=(w+1)%5===0?Math.min(3,(w+1)/5):0;for(let i=0;i<ac;i++)L.push('ace');for(let i=0;i<n-ac;i++)L.push(w>=(d===2?0:2)&&(i+w)%[4,3,2][d]===[3,2,1][d]?'su27':'mig29');return L},   // 前兩波只有 MiG-29（擬真除外）
  cap:()=>[3,4,5][M.diff],
  wave(){const s=this.S;s.q=this.list(s.w);s.tot=s.q.length;s.on=true;s.E=[];s.wt=0;s.sh=this.lv('shield')+(s.w<3&&M.diff<2?1:0);   /* 前三波送一層護罩（擬真除外），先讓人拿到幾項強化 */
    s.last=0;this.feed(true);
    say('第 '+(s.w+1)+' 波：敵機 '+s.tot+' 架'+((s.w+1)%5===0?'，王牌飛行員來了！':'')+(s.sh?'　防護罩 '+s.sh:''),3.5)},
  feed(){const s=this.S,k=Math.min(this.cap()-s.E.filter(e=>e.alive).length,s.q.length);if(k<=0)return;const T=s.q.splice(0,k),n0=CB.ene.length;spawnEne(k,T.map(t=>t==='ace'?'su27':t),true);CB.flankSay=0;
    CB.ene.slice(-k).forEach((e,i)=>{e.hp*=1+s.w*[.05,.08,.11][M.diff];if(T[i]==='ace'){e.ace=1;e.hp*=2.4;e.flN+=8;e.mslN+=1;e.mrN+=1;e.role='dog';e.st='att'}e.hp0=e.hp;s.E.push(e)})},
  upd(dt){const s=this.S;if(!s||M.over)return;if(s.end){s.end=0;showResult(true);return}
    if(this.lv('jam')){s.jam-=dt;if(s.jam<=0){const m=CB.msl.find(m=>m.alive&&m.orig===TP&&m.tgt===TP&&!m.lost&&m.pos.distanceToSquared(P.pos)<1900*1900);if(m){s.jam=[0,7,4][this.lv('jam')];countermeasure()}}}
    if(s.pick){s.gap-=dt;if(s.gap<=0)this.show();return}
    if(!s.on){s.gap-=dt;if(s.gap<=0)this.wave();return}
    s.wt+=dt;s.last-=dt;if(s.q.length&&s.last<=0){s.last=3;this.feed()}
    if(!s.q.length&&!s.E.some(e=>e.alive))this.done()},
  done(){const s=this.S;s.on=false;s.w++;const h=20+20*this.lv('fix');P.hp=Math.min(100,P.hp+h);for(const m of CB.msl)if(m.alive&&m.vsP)m.lost=true;const m=stM('arena');if(s.w>(m.wv||0))m.wv=s.w;stSave();
    if(s.w===10&&!s.clear){s.clear=1;s.pick='end';MUS.win(true)}else{const r=this.roll();if(r.length)s.pick=r;else s.pick=null}s.gap=s.pick?1.6:4;this.mark();say('第 '+s.w+' 波清空！修復 '+h+'%',3)},
  // 三個不同、還沒滿級的強化；血少時保證有一個保命的
  roll(){const A=this.U.filter(u=>this.lv(u[0])<u[2]&&!(u[0]==='life'&&this.S.used)),R=[];if(P.hp<55&&this.S&&this.S.w){const L=A.filter(u=>['armor','fix','leech','life','shield'].includes(u[0]));if(L.length)R.push(L[Math.random()*L.length|0])}
    while(R.length<3&&R.length<A.length){const u=A[Math.random()*A.length|0];if(!R.includes(u))R.push(u)}return R.map(u=>u[0])},
  show(){const s=this.S,p=$('arnP');M.paused=true;p.style.display='flex';$('arnR').style.display='none';
    if(s.pick==='end'){$('arnT').textContent='10 波全部擊退！';$('arnS').textContent='要就此凱旋，還是繼續無盡模式？再輸也算過關。';$('arnC').innerHTML='<button class="card hot" data-u="stop"><span class="t">凱旋返航</span><span class="d">結束這一局，領取過關獎勵</span></button><button class="card rage" data-u="more"><span class="t">繼續無盡</span><span class="d">敵機越來越多、越來越硬，看你能撐到第幾波</span></button>'}
    else{$('arnT').textContent=s.w?'第 '+s.w+' 波清空':'軍階獎勵：開局強化';$('arnS').textContent='選一項強化，這一局都有效';$('arnC').innerHTML=s.pick.map(k=>{const u=this.U.find(q=>q[0]===k),l=this.lv(k);return'<button class="card hot" data-u="'+k+'"><span class="k">'+(l?'等級 '+l+' → '+(l+1):'新強化')+'</span><span class="t">'+u[1]+'</span><span class="d">'+u[3](l+1)+'</span></button>'}).join('');if(s.re>0)$('arnR').style.display=''}
    $('arnU').textContent=this.txt()?'目前強化：'+this.txt():'';$('arnC').querySelectorAll('[data-u]').forEach(b=>b.onclick=()=>this.take(b.dataset.u))},
  take(k){const s=this.S;if(!s.pick)return;$('arnP').style.display='none';if(k==='stop'){s.pick=null;s.end=1;M.paused=false;this.upd(0);return}
    if(k==='more'){s.pick=this.roll();this.mark();this.show();return}if(!s.pick.includes(k))return;s.up[k]=this.lv(k)+1;s.pick=null;s.head=0;s.gap=s.w?3.5:3;this.mark();M.paused=false;last=performance.now();acc=0;beep(1500,.12);say(this.U.find(q=>q[0]===k)[1]+' 已裝上，下一波來襲',2.5)},
  reroll(){const s=this.S;if(s.re<1||!Array.isArray(s.pick))return;s.re--;s.pick=this.roll();this.mark();this.show()},
  txt(){return this.U.filter(u=>this.lv(u[0])).map(u=>u[1]+(u[2]>1?' '+this.lv(u[0]):'')).join('、')},
  // ---- 掛接點（index.html 呼叫）----
  dmg(x,msl){const s=this.S;if(!s)return x;if(msl&&s.sh>0){s.sh--;say('防護罩擋下飛彈！'+(s.sh?'還剩 '+s.sh:''),2);return 0}x*=1-[0,.2,.35,.48][this.lv('armor')];
    if(P.hp-x<=0&&this.lv('life')){s.up.life=0;s.used=1;P.hp=50;say('備用機體啟動！剩 50%',3);return 0}return x},
  wh(){return 1+.4*this.lv('wh')},gun(){return 1+.5*this.lv('gun')},lock(){return .7*[1,.55,.3][this.lv('quick')]},
  salvo(o){let n=this.lv('salvo');if(!n)return;const f=_a.copy(P.vel).normalize().clone(),L=CB.ene.filter(e=>e.alive&&e!==o.tgt&&e.pos.distanceTo(P.pos)<14000&&_b.copy(e.pos).sub(P.pos).normalize().dot(f)>.35).sort((a,b)=>a.pos.distanceToSquared(P.pos)-b.pos.distanceToSquared(P.pos));
    for(const e of L.slice(0,n)){launch(Object.assign({},o,{pos:o.pos.clone(),vel:o.vel.clone(),tgt:e,orig:e,seeker:'active',N:4.5,maxG:48,boost:336,burn:4.5,life:40,fuze:12}));CB.shot++}},
  kill(e){const l=this.lv('leech');if(l)P.hp=Math.min(100,P.hp+5*l);if(e.ace){CB.kb+=600;say('擊落王牌！',2.5)}},
  hud(c,k){const s=this.S;if(!s)return;const n=s.E.filter(e=>e.alive).length+(s.q?s.q.length:0),U=this.U.filter(u=>this.lv(u[0])),w=250*k,x=W/2-w/2,y=H-27*k,m=y+10.5*k;c.save();c.shadowBlur=0;c.fillStyle='rgba(0,0,0,.42)';c.fillRect(x,y,w,21*k);c.font=`bold ${12.5*k}px sans-serif`;c.textBaseline='middle';c.textAlign='left';c.fillStyle='#ffe08a';
    c.fillText('第 '+(s.w+(s.on||!s.w?1:0))+(s.clear?' 波（無盡）':'／10 波')+'　'+(s.on?'敵機 '+n:'準備中'),x+7*k,m);c.textAlign='right';c.fillStyle='#9ad8ff';c.fillText((s.sh?'護罩'+s.sh+'　':'')+'強化 '+U.reduce((a,u)=>a+this.lv(u[0]),0),x+w-7*k,m);c.restore()},
  result(rec,sm,sc,stk){const s=this.S,mm=(M.t/60|0)+' 分 '+(M.t%60|0)+' 秒';$('rBody').className='';$('rTitle').innerHTML=(s.clear?'10 波全部擊退！':'狂暴空戰　倒在第 '+(s.w+1)+' 波')+(rec?' <span class="rec">新紀錄！</span>':'');
    $('rBody').innerHTML=(M.why&&P.state==='dead'?M.why+'　':'')+'清空 '+s.w+' 波（最多 '+(sm.wv||0)+'）　時間 '+mm+'<br>擊落 '+killTxt()+'<br>分數 <b style="color:var(--amb2)">'+sc+'</b><span style="color:var(--dim);font-size:13px">（最高 '+sm.best+'）</span>'+stk+(this.txt()?'<br><span style="font-size:13px;color:var(--dim)">強化：'+this.txt()+'</span>':'');$('rRetry').textContent='再打一次'}};
$('arnR').onclick=()=>ARN.reroll();
const ARNd=(x,msl)=>M.arena?ARN.dmg(x,msl):x;
// ---------- 軍階：每局結算給經驗；升階只解鎖外觀與狂暴的小便利，關卡全部開放 ----------
const RNK={R:[['飛行學員',0],['少尉',150,'塗裝「深海藍」','navy'],['中尉',400,'彩煙「白」','white'],['上尉',800,'塗裝「沙漠」','sand'],['少校',1350,'狂暴：開局先選一項強化','head'],['中校',2000,'彩煙「紅」','red'],['上校',3200,'塗裝「夜襲黑」','black'],['少將',5000,'狂暴：每局可重抽一次','reroll'],['中將',8000,'彩煙「藍」','blue'],['上將',12000,'塗裝「金鷹」','gold']],
  LIV:{std:['原廠灰',[1,1,1]],navy:['深海藍',[.42,.62,1]],sand:['沙漠',[1.25,1,.66]],black:['夜襲黑',[.24,.25,.29]],gold:['金鷹',[1.9,1.35,.42]]},SMK:{off:['關',0],white:['白',0xf2f4f6],red:['紅',0xff4a3a],blue:['藍',0x4a9aff]},
  i(){let i=0;while(i<this.R.length-1&&ST.xp>=this.R[i+1][1])i++;return i},has(k){return this.R.findIndex(r=>r[3]===k)<=this.i()&&this.R.some(r=>r[3]===k)},
  // 舊玩家：依既有戰績折算一次
  seed(){if(ST.xp!==undefined&&isFinite(ST.xp))return;let x=0;for(const k in ST.m){const m=ST.m[k];x+=Math.min(m.plays||0,60)*20+Math.min(m.clears||0,20)*80+Math.min(400,(m.best||0)/20)+(m.star||0)*40}ST.xp=Math.round(Math.min(x,3000));stSave()},
  stars:()=>Object.values(ST.m).reduce((a,m)=>a+(m.star||0),0),
  gain(k,win,sc,st){const d=M.diff;if(k==='train')return 0;let x=Math.min(250,sc/20);if(k==='arena')x+=ARN.S.w*12+(ARN.S.clear?100:0);else if(win)x+=[60,100,160][d];x+=Math.max(0,st)*40;return Math.round(x)},
  add(x){const a=this.i(),x0=ST.xp;ST.xp+=x;stSave();return{x,x0,a,b:this.i()}},
  bar(){const i=this.i(),n=this.R[i+1];return n?clamp((ST.xp-this.R[i][1])/(n[1]-this.R[i][1]),0,1):1},
  html(g){const i=this.i(),n=this.R[i+1];return'<div class="rkL">'+(g.b>g.a?'<b class="rec">升階！'+this.R[g.b][0]+'</b>　解鎖 '+this.R.slice(g.a+1,g.b+1).map(r=>r[2]).join('、'):'<b>'+this.R[i][0]+'</b>')+'　<span>+'+g.x+' 經驗'+(n?'　離'+n[0]+'還差 '+(n[1]-ST.xp):'')+'</span></div><div class="rkB"><i style="width:'+Math.round(this.bar()*100)+'%"></i></div>'},
  get liv(){const v=LSG('skyhawk_liv','std');return this.LIV[v]&&(v==='std'||this.has(v))?v:'std'},get smk(){const v=LSG('skyhawk_smk','off');return this.SMK[v]&&(v==='off'||this.has(v))?v:'off'},
  paint(){const c=this.LIV[this.liv][1];if(!this.mat||!this.mat.length){this.mat=[];if(typeof MODEL!=='undefined'&&MODEL)plane.traverse(o=>{if(o.isMesh&&o.material&&o.material.name==='skin'&&!this.mat.includes(o.material))this.mat.push(o.material)})}for(const m of this.mat)m.color.setRGB(c[0],c[1],c[2])},
  draw(){const i=this.i();$('mRank').innerHTML='<b>'+this.R[i][0]+'</b><i><u style="width:'+Math.round(this.bar()*100)+'%"></u></i>'},
  open(){const i=this.i(),n=this.R[i+1],L=this.liv,S=this.smk;$('rkT').textContent=this.R[i][0];$('rkX').textContent='經驗 '+ST.xp+(n?'　離'+n[0]+'還差 '+(n[1]-ST.xp):'　已是最高階');$('rkW').style.width=Math.round(this.bar()*100)+'%';
    const seg=(D,cur,at)=>Object.keys(D).map(k=>{const r=this.R.find(q=>q[3]===k),ok=!r||this.has(k);return'<button class="mb'+(k===cur?' sel':'')+'" '+at+'="'+k+'"'+(ok?'':' disabled style="opacity:.45"')+'>'+D[k][0]+(ok?'':'<small>　'+r[0]+'</small>')+'</button>'}).join('');
    $('rkL').innerHTML=seg(this.LIV,L,'data-liv');$('rkS').innerHTML=seg(this.SMK,S,'data-smk');$('rkR').innerHTML=this.R.slice(1).map((r,j)=>'<div class="'+(j+1<=i?'ok':'')+'">'+(j+1<=i?'✓':'○')+' <b>'+r[0]+'</b>　'+r[2]+'<span>'+r[1]+'</span></div>').join('');
    document.querySelectorAll('[data-liv]').forEach(b=>b.onclick=()=>{LSS('skyhawk_liv',b.dataset.liv);this.paint();this.open()});document.querySelectorAll('[data-smk]').forEach(b=>b.onclick=()=>{LSS('skyhawk_smk',b.dataset.smk);this.open()});$('rank').style.display='flex'},
  // 彩煙：兩側翼尖各一條朝向鏡頭的煙帶（26 節、約 0.9 秒），愈後面愈寬愈淡；一次繪製
  rib:null,mk(){const n=26,g=new THREE.BufferGeometry(),ix=[];for(let s=0;s<2;s++)for(let i=0;i<n-1;i++){const a=(s*n+i)*2;ix.push(a,a+1,a+2,a+1,a+3,a+2)}g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*12),3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(n*16),4).setUsage(THREE.DynamicDrawUsage));g.setIndex(ix);
    const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide}));m.frustumCulled=false;m.renderOrder=3;scene.add(m);this.rib={n,m,H:[[],[]],t:0,key:''}},
  puffs(dt){const c=this.smk,on=c!=='off'&&P.state==='fly'&&!P.onDeck&&P.V>90&&plane.visible;if(!on){if(this.rib&&this.rib.m.visible){this.rib.m.visible=false;this.rib.H=[[],[]]}return}
    if(!this.rib)this.mk();const R=this.rib,n=R.n,pa=R.m.geometry.attributes.position,ca=R.m.geometry.attributes.color,co=new THREE.Color(this.SMK[c][1]);R.m.visible=true;R.t+=dt;
    for(let s=0;s<2;s++){const H=R.H[s],h=V3(s?6.75:-6.75,.3,4).applyQuaternion(P.q).add(P.pos);if(H.length&&H[0].p.distanceTo(h)>400)H.length=0;if(!H.length||R.t-H[0].t>.034)H.unshift({p:h,t:R.t});if(H.length>n-1)H.length=n-1;
      for(let i=0;i<n;i++){const q=i?H[Math.min(i-1,H.length-1)]:{p:h,t:R.t},q2=H[Math.min(i,H.length-1)],age=R.t-q.t,w=.16+age*1.5,al=i>=H.length?0:Math.max(0,.78*(1-age/.95))*Math.min(1,.35+age*8);
        _a.copy(q.p).sub(q2.p);if(_a.lengthSq()<1e-4)_a.copy(P.vel).negate();_b.copy(cam.position).sub(q.p).cross(_a).normalize().multiplyScalar(w);const k=(s*n+i)*2;pa.setXYZ(k,q.p.x+_b.x,q.p.y+_b.y,q.p.z+_b.z);pa.setXYZ(k+1,q.p.x-_b.x,q.p.y-_b.y,q.p.z-_b.z);ca.setXYZW(k,co.r,co.g,co.b,al);ca.setXYZW(k+1,co.r,co.g,co.b,al)}}
    pa.needsUpdate=ca.needsUpdate=true}};
$('mRank').onclick=()=>RNK.open();$('rkC').onclick=()=>{$('rank').style.display='none'};
RNK.seed();
{const h=showResult;showResult=function(win){const k=stKey(),st=RNK.stars();if(M.arena&&ARN.S)win=!!ARN.S.clear;const r=h.call(this,win);$('arnP').style.display='none';const g=RNK.add(RNK.gain(k,!!win,cbScore(),RNK.stars()-st));if(g.x)$('rBody').insertAdjacentHTML('beforeend','<div class="rk">'+RNK.html(g)+'</div>');if(g.b>g.a)MUS.win(true);return r}}
{const h=openMenu;openMenu=function(){const r=h.apply(this,arguments);RNK.draw();return r}}
{const h=start;start=function(){$('arnP').style.display='none';const r=h.apply(this,arguments);RNK.paint();return r}}
{const n=setInterval(()=>{RNK.paint();if(RNK.mat.length)clearInterval(n)},700)}
RNK.draw();
{const h=TR.done;TR.done=function(){const r=h.apply(this,arguments),m=stM('train');if(!m.clears){m.clears=1;const g=RNK.add(150);$('trT').insertAdjacentHTML('beforeend','<div class="rk">'+RNK.html(g)+'</div>')}return r}}   // 第一次完成訓練＝升少尉
Object.assign(window.__G,{ARN,RNK,start,openMenu,showResult});
/*==ARN_END==*/
