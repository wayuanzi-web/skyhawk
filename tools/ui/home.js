/*==HOM_BEGIN==*/
// v0.70 首頁與結算（tools/ui/home.js；由 embed.py 放進來）
// 首頁：背景是真的 3D 鏡頭；主按鈕只有一個「下一關」（依進度自動挑）。結算：上方留畫面、下方分區；贏了主按鈕是下一關，輸了是重來
const HOM=(()=>{const K=[['raid','mRaid'],['dd','mDD'],['mission','mMission'],['sead','mSead'],['cv','mCv'],['sup','mSup'],['yamato','mYam2']],
    star=k=>k==='mission'?(stM(k).clears?3:0):(stM(k).star||0),done=k=>k==='mission'?!!stM(k).clears:star(k)>0,ST3=n=>'<span class="st3" aria-label="'+n+' 顆星">'+'★'.repeat(n)+'<i>'+'★'.repeat(3-n)+'</i></span>',
    card=k=>{const b=$(K.find(q=>q[0]===k)[1]);return{t:b.querySelector('.t').textContent.replace(/^二戰：/,''),d:b.querySelector('.d').textContent,go:()=>b.click()}};
  // 下一關：從 k 之後找第一個沒過的；都過了就找星數最少的；全部三星＝null
  function next(k){const i=K.findIndex(q=>q[0]===k),o=[...K.slice(i+1),...K.slice(0,i+1)].map(q=>q[0]),u=o.find(q=>!done(q));if(u)return{k:u,why:'new'};const m=o.filter(q=>q!==k&&star(q)<3).sort((a,b)=>star(a)-star(b))[0];return m?{k:m,why:'star'}:null}
  function draw(){const n=next(),t=K.filter(q=>q[0]!=='mission').reduce((a,q)=>a+star(q[0]),0),c=K.filter(q=>done(q[0])).length;
    if(n){const q=card(n.k);$('nxK').textContent=n.why==='new'?(c?'下一關　已過 '+c+' / 7':'第一關'):'補滿三顆星　目前 '+star(n.k)+' 顆';$('nxT').textContent=q.t;$('nxD').textContent=q.d;$('mNext').onclick=()=>{audioOn();q.go()}}
    else{$('nxK').textContent='全部三星';$('nxT').textContent='無盡挑戰';$('nxD').textContent='狂暴空戰 10 波之後繼續，看你撐到第幾波';$('mNext').onclick=()=>$('mArena').click()}
    $('cpSum').innerHTML=c?'過 '+c+' / 7 關<br>★ '+t+' / 18':'七關';const y=stM('yamato'),a=stM('arena');$('hmYam').innerHTML=y.clears?ST3(star('yamato'))+'　沉法 '+ORD.n()+' / 6':'你打哪裡，它就怎麼沉';$('hmArn').textContent=a.wv?'最多清到第 '+a.wv+' 波':'10 波敵機，每波選一項強化'}
  // ---- 首頁鏡頭：起點、終點 [相機, 看點]、視角、往左擺幾成（右半邊是選單） ----
  const Q=[[[31,25,-128,34,22,-70],[27,23.4,-121,34,22,-72],40,.16],[[60,8,-250,8,16,-70],[96,11,-236,4,16,-60],42,.2],[[-6,22.6,-74,24,30,30],[-1,22.8,-60,25,31,34],46,.2],[[190,34,40,10,20,-30],[176,30,84,8,20,-20],40,.2]],T=15;
  let sw=0,on=false,f0=0;const ease=u=>u*u*(3-2*u);
  function cam_(now){if(!on){on=true;f0=cam.fov;sw=now}const cont=calm(),i=Math.floor((now-sw)/1000/T)%Q.length,u=cont?.5:((now-sw)/1000%T)/T,[a,b,fov,off]=Q[cont?0:i],e=ease(u),L=j=>a[j]+(b[j]-a[j])*e;
    cam.position.set(L(0),L(1),L(2));cam.up.set(0,1,0);cam.lookAt(L(3),L(4),L(5));cam.fov=fov;cam.updateProjectionMatrix();cam.rotateOnWorldAxis(_Y,-off*2*Math.atan(Math.tan(fov*Math.PI/360)*cam.aspect));plane.visible=false;
    const k=cont?0:clamp(1-Math.min(u,1-u)*T/.7,0,1);if(fd!==k){fd=k;$('hFade').style.opacity=k}}
  let fd=-1;const calm=()=>ACC.shake||matchMedia('(prefers-reduced-motion:reduce)').matches;
  function off(){if(!on)return;on=false;cam.fov=f0||60;cam.updateProjectionMatrix()}
  // ---- 結算鏡頭：飛機還在就慢慢繞著它，擺在畫面右上 ----
  let o0=0,oP=null;function over(now){if(P.state==='dead'||view!==0||P.onDeck||!plane.visible){oP=null;return}if(!oP){oP=now;o0=Math.atan2(cam.position.x-P.pos.x,cam.position.z-P.pos.z)}
    const a=o0+(calm()?0:(now-oP)/14000),y=P.pos.y+3.2;cam.position.set(P.pos.x+Math.sin(a)*27,Math.max(y,groundH(P.pos.x,P.pos.z)+4),P.pos.z+Math.cos(a)*27);cam.up.set(0,1,0);cam.lookAt(P.pos.x,P.pos.y-8.6,P.pos.z);cam.rotateOnWorldAxis(_Y,.3)}
  // ---- 結算版面 ----
  // o＝{win:1|0|-1（-1＝沒有輸贏）,t 標題,rec,star 星數,goals [[文字,達成]],map,why 原因,hint,st '鍵 值（附註）　鍵 值…',sc,best,btn,k 戰役代號}
  function show(o){const R=$('result');R.className='panel '+(o.win>0?'win':o.win<0?'end':'lose');$('rTitle').innerHTML=o.t+(o.rec?' <span class="rec">新紀錄</span>':'');$('rStar').innerHTML=o.star>=0&&o.win>0?[0,1,2].map(i=>'<b class="'+(i<o.star?'on':'')+'" style="animation-delay:'+(.25+i*.28)+'s">★</b>').join(''):'';
    const tl=[['分數',o.sc,o.best!==undefined?'最高 '+o.best:'']].concat(o.st.split('　').filter(Boolean).map(s=>{const m=s.match(/^(\S+)[ ：](.*?)(?:（(.*)）)?$/);return m?[m[1],m[2],m[3]||'']:[s,'','']}));
    $('rBody').className=o.map?'ymr':'';$('rBody').innerHTML='<div class="rL">'+(o.why?'<p class="why">'+o.why+'</p>':'')+(o.map||'')+(o.goals&&o.win>0?'<ul class="gl">'+o.goals.map(q=>'<li class="'+(q[1]?'on':'')+'"><b>'+(q[1]?'★':'☆')+'</b> '+q[0]+'</li>').join('')+'</ul>':'')+(o.hint?'<p class="hint">'+o.hint+'</p>':'')+'</div><dl class="rS">'+tl.map(q=>'<div><dt>'+q[0]+'</dt><dd>'+q[1]+(q[2]?'<small>'+q[2]+'</small>':'')+'</dd></div>').join('')+'</dl>';
    $('rRk').innerHTML='';$('rRetry').textContent=o.btn;const n=o.win>0&&o.k?next(o.k):null,b=$('rNext');b.style.display=n?'':'none';$('rRetry').classList.toggle('pri',!n);if(n){const q=card(n.k);b.textContent=(n.why==='new'?'下一關：':'補星：')+q.t;b.onclick=()=>{$('rMenu').click();q.go()}}oP=null;R.querySelector('.rSheet').scrollTop=0}
  $('campX').addEventListener('click',()=>draw());return{next,draw,cam:cam_,off,over,show,star,done,Q}})();
{const h=openMenu;openMenu=function(){const r=h.apply(this,arguments);$('menu').classList.toggle('pz',$('resume').style.display!=='none');HOM.draw();return r}}HOM.draw();
Object.assign(window.__G,{HOM});
/*==HOM_END==*/
