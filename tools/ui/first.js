/*==FIRST_BEGIN==*/
// ===== v0.55 第一印象：無障礙、情境按鈕、混音匯流排、音樂、語音、互動教學（原始檔 tools/ui/first.js，改完跑 tools/crew/all.sh）=====
const LSG=(k,d)=>{try{const v=localStorage.getItem(k);return v===null?d:v}catch(e){return d}},LSS=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
// ---------- 無障礙：減少閃光／減少震動（預設跟系統「減少動態效果」）、色盲配色 ----------
const ACC={flash:0,shake:0,cb:0,
  load(){const rm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches?'1':'0';this.flash=+LSG('skyhawk_af',rm);this.shake=+LSG('skyhawk_as',rm);this.cb=+LSG('skyhawk_cb','0');this.apply()},
  set(k,v){this[k]=v;LSS({flash:'skyhawk_af',shake:'skyhawk_as',cb:'skyhawk_cb'}[k],v);this.apply()},
  apply(){window.__ACCF=this.flash?.12:1;document.body.classList.toggle('nofl',!!this.flash);ACMAP.clear()}};
const blinkOn=ms=>ACC.flash?1:((performance.now()/ms)|0)%2;
const ACMAP=new Map();
// 抬頭顯示器：字至少 11 px、每個字加深色描邊（亮天空前也讀得到）；色盲配色把綠→藍、紅→橙黃（藍／橙對紅綠色盲最好分）
function accCol(v){if(!ACC.cb||typeof v!=='string')return v;let o=ACMAP.get(v);if(o)return o;o=v;let m=/^#([0-9a-f]{6})$/i.exec(v),r,g,b,a=null;if(m){const n=parseInt(m[1],16);r=n>>16;g=n>>8&255;b=n&255}else if((m=/^rgba?\(([^)]+)\)/.exec(v))){const q=m[1].split(',').map(Number);[r,g,b]=q;a=q[3]}
  if(r!==undefined){const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;if(d>50){let h=mx===r?((g-b)/d+6)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;let c=null;if(h>85&&h<175)c=[110,200,255];else if(h<22||h>340)c=[255,150,30];if(c){const k=mx/255;o=a===null?`rgb(${c.map(x=>Math.round(x*k)).join(',')})`:`rgba(${c.map(x=>Math.round(x*k)).join(',')},${a})`}}}
  if(ACMAP.size>600)ACMAP.clear();ACMAP.set(v,o);return o}
{const PR=CanvasRenderingContext2D.prototype,ds=n=>Object.getOwnPropertyDescriptor(PR,n);for(const n of ['fillStyle','strokeStyle']){const d=ds(n);Object.defineProperty(hx,n,{configurable:true,get(){return d.get.call(this)},set(v){d.set.call(this,accCol(v))}})}
  {const d=ds('font'),C=new Map();Object.defineProperty(hx,'font',{configurable:true,get(){return d.get.call(this)},set(v){let o=C.get(v);if(!o){o=v.replace(/(\d+(?:\.\d+)?)px/,(m,n)=>Math.max(11,+n)+'px');if(C.size>400)C.clear();C.set(v,o)}d.set.call(this,o)}})}
  const sd=ds('strokeStyle'),ld=ds('lineWidth'),ft=PR.fillText,st=PR.strokeText;hx.fillText=function(t,x,y){const s=sd.get.call(this),l=ld.get.call(this);sd.set.call(this,'rgba(4,10,8,.72)');ld.set.call(this,3);this.lineJoin='round';st.call(this,t,x,y);sd.set.call(this,s);ld.set.call(this,l);ft.call(this,t,x,y)}}
ACC.load();
// ---------- 情境按鈕：起降鍵只在起降時出現，空戰最多 8 顆 ----------
const CTX={man:0,k:'',t:0,
  land(){return P.onDeck||P.state==='cat'||P.state==='trap'||P.gear||P.flaps||P.hook||M.mode==='land'||(M.mode==='mission'&&M.phase===4&&M.stage==='rtb')||!!this.man},
  upd(){if(M.mode==='menu')return;const L=this.land(),ar=M.arena||M.tut||(M.ms&&M.ms.air),o={ctxAir:!L,ctxNoLdg:!!ar||!!(M.ms&&M.ms.nl),ctxNoYLdg:M.mode==='yamato'&&!P.gear&&!P.flaps&&!P.hook&&!this.man,ctxNoBomb:!!ar||(P.bombs<=0&&!WPN.inf&&M.mode!=='yamato'),ctxNoMc:!MCAM.on&&!pickMsl(),ctxNoTk:L||M.mode==='yamato'||(M.mode==='mission'&&M.phase===2)||!!M.tut,ctxMnx:MNX.on,ctxTut:!!M.tut},k=JSON.stringify(o)+this.man;
    {const d=window.__CV&&__CV.userData.deck;if(d)d.upd()}if(k===this.k)return;this.k=k;for(const n in o)document.body.classList.toggle(n,o[n]);$('bLdg').classList.toggle('on',!!this.man)}};
$('bLdg').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();audioOn();CTX.man=CTX.man?0:1;CTX.upd()});
// ---------- 混音：音樂／音效／警告 三條匯流排＋語音；警告或語音響起時壓低引擎與音樂 ----------
const VOL={mus:2,sfx:3,wrn:3,vox:3,LV:[0,.4,.7,1],load(){for(const k of ['mus','sfx','wrn','vox'])this[k]=clamp(+LSG('skyhawk_v_'+k,this[k])||0,0,3)},g(k){return this.LV[this[k]]},
  set(k,v){this[k]=v;LSS('skyhawk_v_'+k,v);if(AX&&AX.bus){const t=AX.currentTime;for(const n of ['mus','sfx','wrn'])AX.bus[n].gain.setTargetAtTime(this.g(n)*(n==='mus'?.55:1),t,.05)}if(k==='vox'){if(v)VOX.speak('語音測試',9);else VOX.stop()}}};VOL.load();
function busInit(){if(AX.bus)return AX.bus;const c=AX.createDynamicsCompressor();c.threshold.value=-10;c.knee.value=8;c.ratio.value=6;c.attack.value=.004;c.release.value=.2;c.connect(AX.destination);const B={out:c};
  for(const n of ['mus','sfx','wrn']){B[n]=AX.createGain();B[n].gain.value=VOL.g(n)*(n==='mus'?.55:1);B[n].connect(c)}
  for(const [n,to] of [['musD','mus'],['engD','sfx']]){B[n]=AX.createGain();B[n].connect(B[to])}return AX.bus=B}
const duckT={v:0};function duck(sec,k=.38){if(!AX)return;const B=busInit(),t=AX.currentTime,e=t+sec;if(e<duckT.v)return;duckT.v=e;for(const n of ['musD','engD']){const g=B[n].gain;g.cancelScheduledValues(t);g.setTargetAtTime(k,t,.04);g.setTargetAtTime(1,e,.25)}}
// ---------- 語音：瀏覽器內建中文語音（不用下載）；同時都有畫面文字 ----------
const VOX={v:null,cur:0,last:{},ok:'speechSynthesis' in window,
  pick(){if(!this.ok)return null;if(this.v)return this.v;const L=speechSynthesis.getVoices(),f=r=>L.find(x=>r.test(x.lang.replace('_','-')));return this.v=f(/^zh-TW/i)||f(/^zh-HK/i)||f(/^zh/i)||null},
  prime(){if(!this.ok||this.pr)return;this.pr=1;try{const u=new SpeechSynthesisUtterance(' ');u.volume=0;speechSynthesis.speak(u);speechSynthesis.onvoiceschanged=()=>{this.v=null}}catch(e){}},
  stop(){try{this.ok&&speechSynthesis.cancel()}catch(e){}this.cur=0},
  speak(s,pr=1,key,cool=0){if(!this.ok||!VOL.vox||document.hidden)return false;const n=performance.now();if(key&&n-(this.last[key]||-1e9)<cool*1000)return false;const v=this.pick();if(!v)return false;if(speechSynthesis.speaking&&n<this.end){if(pr<=this.cur)return false;speechSynthesis.cancel()}
    if(key)this.last[key]=n;this.cur=pr;this.end=n+4000;const u=new SpeechSynthesisUtterance(s);u.voice=v;u.lang=v.lang;u.rate=pr>=3?1.25:1.1;u.pitch=.95;u.volume=VOL.g('vox');u.onend=()=>{this.cur=0;this.end=0};duck(.5+s.length*.2);try{speechSynthesis.speak(u)}catch(e){return false}this.n=(this.n||0)+1;return true},
  R:[[/就要放飛了/,'零戰即將放飛',3,6],[/飛行甲板炸毀，/,'甲板摧毀',3,6],[/逃進港口/,'運補船進港了',3,4],[/王牌飛行員來/,'王牌來襲',3,6],[/^第 \d+ 波清空/,'本波清空',2,4],[/陣地雷達照到你/,'雷達照射',3,6],[/開始砲擊航母/,'敵艦砲擊航母',3,8],[/^第 .波：驅逐艦/,'驅逐艦接近',2,3],[/射出反艦飛彈/,'反艦飛彈發射',3,6],[/航母中彈/,'航母中彈',3,3],[/波：攻擊機/,'攻擊機接近',2,3],[/自動拉起/,'拉起！',4,4],[/飛彈來襲|發射.*飛彈！|三式彈發射/,s=>/三式彈/.test(s)?'三式彈，急轉！':'飛彈來襲！',4,5],[/重飛！/,'重飛，重飛',4,8],[/鎖定你/,'敵機鎖定',3,7],[/雷達鎖定中/,'高度太高',3,7],[/彈藥庫起火/,'彈藥庫起火，拉開距離',3,5],[/殉爆！大和爆沉/,'目標殉爆',3,9],[/大和翻覆了/,'目標翻覆',3,9],[/命中目標！/,'命中目標',2,6],[/干擾成功/,'甩掉了',2,5],[/被擊沉！/,'目標沉沒',2,5],[/舵機失靈/,'目標失去舵',2,5],[/擊落 |被擊落了|起火墜/,'擊落一架',1,9],[/魚叉發射/,'魚叉，發射',1,5],[/^彈射！/,'彈射',2,3],[/鉤住第/,'鉤住了',2,3],[/補給完成/,'補給完成',1,20],[/機體受損|打中！/,'我機中彈',2,8]],
  from(s){if(typeof M==='undefined'||M.mode==='menu')return;for(const [r,t,p,c] of this.R)if(r.test(s)){this.speak(typeof t==='function'?t(s):t,p,String(r),c);return}}};
// ---------- 音樂：程式即時演奏（原創；三首：選單、作戰、沉沒＋勝利短句）----------
const MUS=(()=>{const F=n=>440*Math.pow(2,(n-69)/12),D=50;let cue='',bar=0,nx=0,lvl=0,nodes=0;   // D＝MIDI 50（D3）
  const out=()=>busInit().musD;
  function nt(type,n,t,d,g,lp,att=.02,rel=.2,det=0){const o=AX.createOscillator(),a=AX.createGain(),f=AX.createBiquadFilter();o.type=type;o.frequency.value=F(n);o.detune.value=det;f.type='lowpass';f.frequency.value=lp;a.gain.setValueAtTime(.0001,t);a.gain.linearRampToValueAtTime(g,t+att);a.gain.setValueAtTime(g,Math.max(t+att,t+d-.01));a.gain.exponentialRampToValueAtTime(.0004,t+d+rel);o.connect(f).connect(a).connect(out());o.start(t);o.stop(t+d+rel+.02);nodes++;return o}
  const pad=(ns,t,d,g,lp)=>{for(const n of ns)for(const c of [-7,7])nt('sawtooth',n,t,d,g,lp,.35,.6,c)};
  function drum(t,g,lo=48,hi=130){const o=AX.createOscillator(),a=AX.createGain();o.frequency.setValueAtTime(hi,t);o.frequency.exponentialRampToValueAtTime(lo,t+.14);a.gain.setValueAtTime(g,t);a.gain.exponentialRampToValueAtTime(.0004,t+.5);o.connect(a).connect(out());o.start(t);o.stop(t+.55);hiss(t,.05,g*.35,900)}
  function hiss(t,d,g,f){const s=AX.createBufferSource(),b=AX.createBiquadFilter(),a=AX.createGain();s.buffer=AX._buf;b.type='bandpass';b.frequency.value=f;b.Q.value=.7;a.gain.setValueAtTime(g,t);a.gain.exponentialRampToValueAtTime(.0004,t+d);s.connect(b).connect(a).connect(out());s.start(t,Math.random());s.stop(t+d+.02)}
  // 和弦：根音偏移＋音程（D 小調）
  const CH={i:[0,[0,3,7]],VI:[-4,[0,4,7]],III:[3,[0,4,7]],VII:[-2,[0,4,7]],iv:[5,[0,3,7]],V:[7,[0,4,7]]};
  const WAR=['i','i','VI','VII','i','iv','VI','V'],MEL=[[0,2],[7,1],[5,1],[3,2],[2,2],[3,1.5],[5,.5],[7,2],[10,2],[7,2],[12,3],[10,1],[8,2],[7,2],[2,3],[-1,1]];   // [半音, 拍]；八小節一句
  const MENU=['i','VI','iv','V'],SINK=['i','VI','iv','i','VI','iv','V','V'];
  const G={
    war(t,b){const q=60/126,c=CH[WAR[b%8]],r=D-12+c[0];for(let i=0;i<8;i++){const a=i%8===0||i===3||i===6;nt('sawtooth',r+(i===7&&b%2?7:0),t+i*q/2,q*.32,a?.085:.05,lvl?520:300,.006,.05)}
      pad(c[1].map(x=>D+c[0]+x),t,q*4-.1,lvl?.017:.013,lvl?1250:700);drum(t,.34);drum(t+q*2.5,.22);
      if(lvl>=1){drum(t+q*1.5,.26);for(let i=0;i<8;i++)hiss(t+i*q/2,.045,i%2?.05:.028,6500);hiss(t+q,.16,.12,1800);hiss(t+q*3,.16,.13,1800)}
      if(lvl>=2){let p=0;const s0=(b%8)*4;for(const [n,l] of MEL){if(p>=s0&&p<s0+4){for(const cc of [-6,6])nt('sawtooth',D+12+n,t+(p-s0)*q,l*q*.86,.03,1700,.04,.12,cc);nt('square',D+n,t+(p-s0)*q,l*q*.86,.012,900,.04,.12)}p+=l}}
      return q*4},
    menu(t,b){const q=60/76,c=CH[MENU[b%4]];pad(c[1].map(x=>D+c[0]+x),t,q*4-.05,.02,620);nt('sine',D-12+c[0],t,q*3.8,.12,300,.08,.4);drum(t,.26,42,90);if(b%2)drum(t+q*3,.14,42,90);
      if(b%8>=4){const m=[[0,2],[3,1],[2,1]],m2=[[7,3],[5,1]];let p=0;for(const [n,l] of b%2?m2:m){for(const cc of [-5,5])nt('sawtooth',D+n,t+p*q,l*q*.9,.022,850,.12,.3,cc);p+=l}}return q*4},
    sink(t,b){const q=60/58,c=CH[SINK[b%8]];pad([D-12+c[0],...c[1].map(x=>D-12+c[0]+x+12)],t,q*4,.019,480);nt('sine',D-24+c[0],t,q*4,.13,200,.3,.8);
      const L=[[12,3],[10,1]],L2=[[8,2],[7,2]],L3=[[7,3],[5,1]],L4=[[3,4]];let p=0;for(const [n,l] of [L,L2,L3,L4][b%4]){const o=nt('triangle',D+n,t+p*q,l*q*.95,.075,1100,.25,.5);const v=AX.createOscillator(),vg=AX.createGain();v.frequency.value=5;vg.gain.value=9;v.connect(vg).connect(o.detune);v.start(t+p*q+.3);v.stop(t+p*q+l*q+.6);p+=l}if(b%4===0)drum(t,.2,36,70);return q*4}};
  function want(){if(!VOL.mus||document.hidden)return'';if(VW.on&&!SINKCIN.active)return'menu';if(M.mode==='menu')return'menu';if(M.over||GLX.lost)return'';if(M.paused)return'';if(SINKCIN.active)return'sink';return P.state==='dead'?'':'war'}
  function tick(){if(!AX||AX.state!=='running'||!AX._buf)return;const w=want(),t=AX.currentTime;
    if(w==='war'){const nr=CB.ene.some(e=>e.alive&&e.pos.distanceTo(P.pos)<9000),mi=CB.msl.some(m=>m.alive&&m.vsP),sh=M.mode==='yamato'&&YM.bb.pos.distanceTo(P.pos)<9000;lvl=nr||mi||sh||(M.mode==='mission'&&M.phase===2)?2:M.mode==='combat'&&!M.tut?1:0}
    if(w!==cue){cue=w;bar=0;const g=out().gain;if(w){nx=t+.15}else nx=0}
    if(!cue)return;if(nx<t-.5)nx=t+.05;while(nx<t+.35){nx+=G[cue](nx,bar);bar++}}
  function win(ok){if(!AX||AX.state!=='running'||!VOL.mus)return;const t=AX.currentTime+.25;if(ok){[[0,0],[.18,0],[.36,0],[.54,7],[1,5],[1.3,7],[1.6,12]].forEach(([d,n],i)=>{const l=i===6?1.6:.22;for(const c of [-6,6])nt('sawtooth',D+12+n,t+d,l,.04,2100,.02,.3,c);nt('sawtooth',D+n,t+d,l,.03,900,.02,.3)});pad([D,D+4,D+7,D+12],t+1.6,1.7,.024,1500);drum(t,.35);drum(t+1.6,.45)}else{pad([D-12,D-9,D-5],t,2.2,.03,500);drum(t,.3,36,70)}}
  return{tick,win,get cue(){return cue},get lvl(){return lvl},get nodes(){return nodes},G,reset(){cue='';nx=0}}})();
// ---------- 互動教學：資料驅動的步驟執行器（之後的關卡沿用同一種格式）----------
//   每步：t 標題、s(做什麼)、f 要亮起來的按鍵、init()、ok()→true 進下一步、fail()→字串＝重來原因
const TR={i:-1,t:0,T:0,on:false,h:0,ok1:0,
  steps:[
    {t:'轉彎',s:'按住<b>右邊搖桿</b>，往右推',v:'按住右邊搖桿，往右推',f:'stickBase',init(){TR.h=Math.atan2(P.vel.x,-P.vel.z)},ok(){return Math.abs(wrapPi(Math.atan2(P.vel.x,-P.vel.z)-TR.h))>.6}},
    {t:'加速',s:'<b>最左邊的油門</b>滑到最上面，開後燃器',v:'最左邊的油門，推到頂',f:'thr',init(){if(P.thr>.85)P.thr=.7},ok(){return P.thr>=.93}},
    {t:'鎖定',s:'機頭對準<b>紅框的敵機</b>，等高音響起',v:'機頭對準敵機，等它鎖定',f:'',init(){TR.drone()},ok(){return LOCK.ok&&LOCK.e===TR.e},fail(){return TR.e.alive&&TR.e.pos.distanceTo(P.pos)<9000?'':'敵機飛遠了，換一架'}},
    {t:'發射',s:'鎖定了！按<b>「飛彈」</b>',v:'鎖定，發射飛彈',f:'bMsl',init(){if(!TR.e||!TR.e.alive)TR.drone()},ok(){return !TR.e.alive},fail(){return TR.e.pos.distanceTo(P.pos)>9000?'敵機飛遠了，換一架':''}},
    {t:'躲飛彈',s:'飛彈從後面來了！等它進到 3 公里',v:'飛彈來襲，準備干擾彈',f:'bFlr',init(){TR.miss()},dyn(){const m=TR.m,d=m&&m.alive?m.pos.distanceTo(P.pos):0;return d>3000?'飛彈在後方 '+(d/1000).toFixed(1)+' 公里。<b>先等一下</b>':'<b>現在！</b>按<b>「干擾彈」</b>，同時急轉彎'},
      ok(){return !(TR.m.alive&&!TR.m.lost)&&P.hp>=TR.hp&&P.cm<TR.cm},fail(){if(P.hp<TR.hp)return'被打中了，沒關係，再來一次';return TR.m.alive&&!TR.m.lost?'':'躲掉了！這次試試按干擾彈'}}],
  drone(){for(const e of CB.ene)if(e.mesh)scene.remove(e.mesh);CB.ene.length=0;spawnEne(1,'mig29');const e=this.e=CB.ene[0],h=Math.atan2(P.vel.x,-P.vel.z)+.42;e.drone=1;e.hp=30;e.flN=0;e.pos.copy(P.pos).add(V3(Math.sin(h)*3800,120,-Math.cos(h)*3800));e.pos.y=clamp(e.pos.y,1500,6000);const h2=h-.25;e.vel.set(Math.sin(h2)*205,0,-Math.cos(h2)*205)},
  miss(){this.hp=P.hp=100;P.cm=Math.max(P.cm,20);this.cm=P.cm;const f=_y1.copy(P.vel).setY(0).normalize(),p=P.pos.clone().addScaledVector(f,-5200).add(_y2.set(f.z*900,150,-f.x*900));p.y=Math.max(p.y,300);
    launch({pos:p,vel:_y3.copy(P.pos).sub(p).normalize().multiplyScalar(300).clone(),tgt:TP,orig:TP,owner:'train',vsP:true,seeker:'ir',N:2.6,maxG:13,boost:260,burn:4,drag:2e-5,life:24,fuze:9});this.m=CB.msl[CB.msl.length-1]},
  start(){this.on=true;this.T=0;this.i=-1;this.next()},
  next(){this.i++;this.t=0;this.ok1=0;const s=this.steps[this.i];if(!s){this.done();return}s.init();this.draw();VOX.speak(s.v,5)},
  foc(id){document.querySelectorAll('.foc').forEach(e=>e.classList.remove('foc'));if(id&&$(id))$(id).classList.add('foc')},
  draw(x){const s=this.steps[this.i];const alt=this.i===0&&(GY.on?'手機往右<b>傾斜</b>，像轉方向盤':CT.ez?'':'右半邊畫面按住，<b>往右拖曳</b>');$('trS').innerHTML='<small>基礎訓練 '+(this.i+1)+' / '+this.steps.length+'　'+s.t+'</small><div>'+(x||alt||(s.dyn?s.dyn():s.s))+'</div>';this.foc(this.t<0?'':s.f)},
  upd(dt){if(!this.on)return;this.T+=dt;this.t+=dt;P.hp=Math.max(P.hp,40);P.ammo=578;M.msgT=0;if(P.m9<2)P.m9=2;
    if(P.state==='dead'||P.pos.y<120){const h=Math.atan2(P.vel.x,-P.vel.z);P.state='fly';plane.visible=true;P.pos.y=2500;P.vel.set(Math.sin(h)*230,0,-Math.cos(h)*230);P.q.setFromUnitVectors(V3(0,0,-1),_y1.copy(P.vel).normalize());P.w.set(0,0,0);P.aim.copy(P.vel).normalize();P.hp=100;M.failT=0;if(this.i>=0)this.steps[this.i].init();$('trS').lastChild.innerHTML='太低了！已幫你拉回高空，再試一次';this.t=0;return}
    const s=this.steps[this.i];if(!s)return;if(this.ok1>0){this.ok1-=dt;if(this.ok1<=0)this.next();return}
    if(this.t<.6)return;if(s.ok()){this.ok1=1.1;killSnd(1);this.foc('');$('trS').innerHTML='<small>基礎訓練 '+(this.i+1)+' / '+this.steps.length+'　'+s.t+'</small><div style="color:#bff0a0"><b>做得好！</b></div>';return}
    const f=s.fail&&s.fail();if(f){s.init();this.t=0;this.draw(f);this.hold=2;return}
    if(this.hold>0){this.hold-=dt;return}if(s.dyn||this.hold<0||this.rd!==this.i){this.rd=this.i;this.draw()}else if(this.hold!==undefined&&this.hold<=0){this.hold=undefined;this.draw()}},
  stop(){this.on=false;this.foc('');$('trP').style.display='none'},
  done(){this.stop();LSS('skyhawk_tut','1');M.over=true;M.paused=true;document.body.classList.add('inmenu');$('trE').style.display='flex';$('trT').textContent='用時 '+Math.round(this.T)+' 秒';MUS.win(true);freshMenu()}};
// ---------- 首頁：第一次來只給一個入口 ----------
function freshMenu(){$('menu').classList.toggle('fresh',LSG('skyhawk_tut','')!=='1')}
freshMenu();
const goTrain=()=>{audioOn();$('trE').style.display='none';start('train')};
$('mTrain').onclick=goTrain;$('mTrain2').onclick=goTrain;$('mSkip').onclick=()=>{LSS('skyhawk_tut','1');freshMenu()};$('trX').onclick=()=>{TR.stop();LSS('skyhawk_tut','1');freshMenu();M.mode='menu';M.tut=false;openMenu(false)};
$('trY').onclick=()=>{$('trE').style.display='none';M.mode='menu';M.tut=false;openMenu(false);$('mYamato').onclick()};$('trC').onclick=()=>{$('trE').style.display='none';start('mission')};$('trH').onclick=()=>{$('trE').style.display='none';M.mode='menu';M.tut=false;openMenu(false)};
{const seg=(a,get,set)=>{const S=()=>document.querySelectorAll('['+a+']').forEach(x=>{const [k,v]=x.getAttribute(a).split(':');x.classList.toggle('sel',get(k)===+v)});S();document.querySelectorAll('['+a+']').forEach(b=>b.onclick=()=>{const [k,v]=b.getAttribute(a).split(':');audioOn();set(k,+v);S()})};seg('data-vol',k=>VOL[k],(k,v)=>VOL.set(k,v));seg('data-acc',k=>ACC[k],(k,v)=>ACC.set(k,v))}
// ---------- 甲板人員：沿用水兵的人形（tools/crew 的骨架與外形），六種工作姿勢，每種一次繪製；彈射官在你按「彈射」時單膝跪地往前指 ----------
{const im=window.__CV&&__CV.userData.crew;if(im&&im.userData.CR&&CRB.geo)try{
  const PO={stand:CRB.CL[0](0),walk:CRB.CL[1](.13),
    wait:{o:[0,0,0],b:{1:[-3,0,0],2:[-6,12,0],3:[-22,0,-14],4:[48,0,0],5:[-22,0,14],6:[48,0,0],7:[2,0,-8],9:[2,0,8]}},
    signal:{o:[0,0,0],b:{1:[2,0,0],3:[158,0,-22],4:[14,0,0],5:[158,0,22],6:[14,0,0],7:[4,0,-9],9:[-4,0,9]}},
    shoot:{o:[0,-.42,0],b:{0:[-8,0,0],1:[-16,0,0],2:[14,0,0],3:[42,0,-8],4:[48,0,0],5:[104,0,4],6:[2,0,0],7:[92,0,-6],8:[-92,0,0],9:[6,0,8],10:[-104,0,0],12:[-40,0,0]}},
    crouch:{o:[0,-.46,.06],b:{0:[-16,0,0],1:[-26,0,0],2:[24,0,0],3:[56,0,-12],4:[34,0,0],5:[62,0,12],6:[28,0,0],7:[104,0,-14],8:[-124,0,0],9:[92,0,14],10:[-118,0,0],11:[22,0,0],12:[24,0,0]}},
    lso:{o:[0,0,0],b:{1:[-6,-10,0],2:[4,0,0],3:[34,0,-10],4:[112,0,0],5:[150,0,14],6:[12,0,0],7:[10,0,-9],8:[-8,0,0],9:[-6,0,10]}}},
   PAR=[-1,0,1,1,3,1,5,0,7,0,9,8,10,4,6],J=[[0,.9,0],[0,1.02,0],[0,1.42,0],[-.18,1.355,0],[-.2,1.1,0],[.18,1.355,0],[.2,1.1,0],[-.095,.88,0],[-.1,.48,0],[.095,.88,0],[.1,.48,0],[-.1,.09,0],[.1,.09,0],[-.21,.87,0],[.21,.87,0]],D=Math.PI/180,
   // 部位顏色與「染背心色」比例：0 皮膚 1 上衣（職務色）2 長褲 3 靴 4 頭盔 5 綁腿 6 背心 9 腰帶
   PC={0:[.50,.31,.21,0],1:[.92,.92,.92,1],2:[.055,.065,.09,0],3:[.02,.018,.016,0],4:[.95,.95,.95,1],5:[.055,.065,.09,0],6:[1,1,1,1],9:[.04,.04,.035,0]};
  const src=CRB.geo(2),bp=src.attributes.position,bb=src.attributes.aB,bw=src.attributes.aW,pt=src.attributes.aP,ix=src.index.array;
  const bake=P=>{const W=[],E=new THREE.Euler();for(let i=0;i<15;i++){const a=P.b[i]||[0,0,0],pa=PAR[i],o=pa<0?[0,.9+P.o[1],P.o[2]]:J[i].map((v,k)=>v-J[pa][k]),m=new THREE.Matrix4().makeRotationFromEuler(E.set(a[0]*D,a[1]*D,a[2]*D,'YZX')).setPosition(...o);W.push(pa<0?m:W[pa].clone().multiply(m))}
    const S=W.map((m,i)=>m.clone().multiply(new THREE.Matrix4().makeTranslation(-J[i][0],-J[i][1],-J[i][2]))),n=bp.count,p=new Float32Array(n*3),c=new Float32Array(n*3),t=new Float32Array(n),v=V3(),a=V3(),b=V3();
    for(let i=0;i<n;i++){v.fromBufferAttribute(bp,i);a.copy(v).applyMatrix4(S[bb.getX(i)]);b.copy(v).applyMatrix4(S[bb.getY(i)]);a.lerp(b,bw.getX(i)).toArray(p,i*3);const q=PC[pt.getX(i)]||PC[1];c.set(q.slice(0,3),i*3);t[i]=q[3]}
    const I=[];for(let i=0;i<ix.length;i+=3){const k=pt.getX(ix[i]);if(k!==7&&k!==8)I.push(ix[i],ix[i+1],ix[i+2])}
    const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.BufferAttribute(p,3));G.setAttribute('color',new THREE.BufferAttribute(c,3));G.setAttribute('aT',new THREE.BufferAttribute(t,1));G.setIndex(I);G.computeVertexNormals();G.computeBoundingBox();G.translate(0,-G.boundingBox.min.y,0);return G};
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85});mat.onBeforeCompile=sh=>{sh.vertexShader='attribute float aT;\n'+sh.vertexShader.replace('#include <color_vertex>','#ifdef USE_INSTANCING_COLOR\nvColor=color*mix(vec3(1.),instanceColor,aT);\n#else\nvColor=color;\n#endif')};
  const G={},put=(k,q)=>(G[k]=G[k]||[]).push(q);im.userData.CR.forEach((q,i)=>{const [,x,,,,cr,job]=q;if(i===0){put('signal',q);put('shoot',q);return}put(cr<1?'crouch':job==='W'&&x<-45?'lso':['wait','stand','walk'][i%3],q)});
  const grp=new THREE.Group(),m4=new THREE.Matrix4(),qt=new THREE.Quaternion(),col=new THREE.Color();let tri=0;
  for(const k in G){const g=bake(PO[k]),L=G[k],n=new THREE.InstancedMesh(g,mat,L.length);L.forEach(([c,x,y,z,ry],i)=>{const s=.97+((i*37)%7)*.012;m4.compose(_y1.set(x,y,z),qt.setFromAxisAngle(_Y,ry+(k==='shoot'?0:0)),_y2.set(s,s,s));n.setMatrixAt(i,m4);n.setColorAt(i,col.setHex(c))});n.castShadow=n.receiveShadow=true;n.computeBoundingSphere();n.name='dc_'+k;grp.add(n);tri+=g.index.count/3*L.length}
  const lod=im.parent;lod.levels[0].object=grp;lod.remove(im);lod.add(grp);__CV.userData.deck={grp,tri,upd(){const a=grp.getObjectByName('dc_signal'),b=grp.getObjectByName('dc_shoot'),go=P.catT>0||(P.state==='cat'&&P.thrAct>.8);a.visible=!go;b.visible=go}};
}catch(e){console.warn('deck crew',e)}}
// ---------- 試玩紀錄：只存在這支手機，不會送出；?t=1 的連結＝全新開始＋首頁出現「試玩結果」 ----------
const PLT={o:null,on:/[?&]t=1/.test(location.search),
  load(){try{this.o=JSON.parse(localStorage.getItem('skyhawk_plt')||'null')}catch(e){}if(this.on&&!this.o){try{localStorage.removeItem('skyhawk_tut')}catch(e){}/* 只重置訓練，不動戰績與圖鑑 */this.o={v:1,t0:Date.now(),fk:null,fd:null,runs:[],dn:0}}if(this.on){$('mPlt').style.display='';freshMenu()}},
  T(){return Math.round(((this.o.play||0)+(this.s0?performance.now()-this.s0:0))/1000)},
  save(){if(this.o)LSS('skyhawk_plt',JSON.stringify(this.o))},
  go(re){if(!this.o)return;if(!this.s0)this.s0=performance.now();this.o.runs.push({m:stKey(),re:re?1:0,at:this.T(),k:0,r:''});this.save()},
  ev(k){const o=this.o;if(!o||!o.runs.length)return;const r=o.runs[o.runs.length-1],t=this.T();if(k==='kill'){r.k++;if(o.fk===null)o.fk=t}else if(k==='dodge'){if(o.fd===null)o.fd=t}else if(k==='die')o.dn++;this.save()},
  end(w){if(!this.o||!this.o.runs.length)return;this.o.runs[this.o.runs.length-1].r=w?'過關':'失敗';this.save()},
  pause(){if(this.s0){this.o.play=(this.o.play||0)+performance.now()-this.s0;this.s0=0;this.save()}},
  text(){const o=this.o,f=t=>t===null?'沒有':(t/60|0)+' 分 '+t%60+' 秒',N={train:'訓練',yamato:'大和',raid:'攔截',dd:'驅逐艦',sead:'防空',cv:'翔鶴',sup:'補給線',mission:'峽谷',arena:'狂暴',combat:'演練',free:'自由',land:'著艦',sub:'潛艇',eve:'前夜'},tr=o.runs.filter(r=>r.m!=='train');return '【怒海雄鷹 試玩結果】v0.78\n第一次擊落：'+f(o.fk)+'\n第一次躲過飛彈：'+f(o.fd)+'\n3 分鐘內兩件都做到：'+(o.fk!==null&&o.fd!==null&&Math.max(o.fk,o.fd)<=180?'是':'否')+'\n訓練後自己又玩了幾局：'+tr.length+'\n總遊玩：'+f(this.T())+'　墜毀 '+o.dn+' 次\n順序：'+o.runs.map(r=>N[r.m]+(r.r?'（'+r.r+'）':'')).join(' → ')},
  show(){const t=this.text();$('pltT').textContent=t;$('pltP').style.display='flex'}};
PLT.load();if(/[?&]t=0/.test(location.search))try{localStorage.removeItem('skyhawk_plt')}catch(e){}   // ?t=0 清掉試玩紀錄
document.addEventListener('visibilitychange',()=>{if(PLT.o){if(document.hidden)PLT.pause();else if(M.mode!=='menu')PLT.s0=performance.now()}});
$('mPlt').onclick=()=>PLT.show();$('pltX').onclick=()=>{$('pltP').style.display='none'};$('pltC').onclick=async()=>{const T=PLT.text();let ok=false;if(navigator.share&&/Mobi|iPhone|Android/.test(navigator.userAgent))try{await navigator.share({text:T});ok=true}catch(e){if(e&&e.name==='AbortError')return}if(!ok)try{await navigator.clipboard.writeText(T);ok=true}catch(e){const q=document.createElement('textarea');q.value=T;document.body.appendChild(q);q.select();ok=document.execCommand('copy');q.remove()}$('pltC').textContent=ok?'已複製，貼回給朋友':'請長按上面的字複製'};
Object.assign(window.__G,{PLT,beep,duck,ACC,CTX,VOL,VOX,MUS,TR,busInit});
/*==FIRST_END==*/
