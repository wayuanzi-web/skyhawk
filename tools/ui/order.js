/*==ORD_BEGIN==*/
// v0.63 大和「指定沉法」（tools/ui/order.js；由 embed.py 放進來）。這一局的指定記在 YM.st.ord（跟著接著玩存檔）；完成過的記在 stM('yamato').od（位元，順序同 SKB.L）。開場在大和的右舷側，所以第一個指定右舷，左舷要飛過艦隊、排最後
const ORD={sel:null,
  D:{capL:['左舷翻覆','從大和的左舷側接近，魚叉打「船身」3–6 發'],capR:['右舷翻覆','從大和的右舷側接近，魚叉打「船身」3–6 發'],stern:['船尾進水','魚叉改瞄「船尾」，同一舷約 6 發，船尾命中要過半'],mag1:['一番殉爆','炸彈集中一號主砲塔（最前面那座）約 4 顆'],mag2:['二番殉爆','炸彈集中二號主砲塔（前面第二座）約 4 顆'],mag3:['三番殉爆','炸彈集中三號主砲塔（後面那座）約 4 顆']},
  i:k=>SKB.L.findIndex(q=>q[0]===k),has(k){return !!((stM('yamato').od|0)>>this.i(k)&1)},n(){return SKB.L.filter(q=>this.has(q[0])).length},
  next(){const O=['capR','stern','mag2','mag1','mag3','capL'];return O.find(k=>!this.has(k))||O[Math.random()*6|0]},
  get on(){return M.mode==='yamato'&&!M.ms&&YM.on&&!!YM.st},
  cur(){const s=YM.st;if(s.ord===undefined)s.ord=this.sel===null?(this.sel=this.next()):this.sel;else this.sel=s.ord;return s.ord},
  z(){const k=this.on&&this.cur();return k&&k[0]==='m'?YM.bb.zones.find(z=>z.id==='T'+k[3]):null},
  // 對地飛彈鎖定：指定殉爆時優先鎖那座砲塔
  pri(u){return this.on&&u.zone&&u.ship===YM.bb&&u.zone===this.z()?.45:1},
  open(){if(this.sel===null)this.sel=this.next();const b=$('ybOrd');b.innerHTML=SKB.L.map(([k])=>'<button class="chip'+(this.sel===k?' sel':'')+'" data-o="'+k+'">'+(this.has(k)?'★ ':'')+this.D[k][0]+'</button>').join('')+'<button class="chip'+(this.sel===''?' sel':'')+'" data-o="">不指定</button>';
    $('ybOrdT').textContent=this.sel?this.D[this.sel][1]:'隨你怎麼打，最多兩顆星';b.querySelectorAll('[data-o]').forEach(x=>x.onclick=()=>{this.sel=x.dataset.o;this.open()})},
  // 現在該做什麼：t 文字、c 顏色（g 對了、y 要調整、r 走偏了）、p 標記位置（局部座標）、m 標記字
  track(){const S=YM.bb,k=this.cur(),H=(S.hits||[]).filter(h=>h.w==='hpn'),n=H.length,sg=h=>h.lp.x>=0?1:-1,N=s=>s>0?'右舷':'左舷';if(!k)return null;
    const mt=S.magT&&S.alive?Math.max(0,Math.ceil(S.magT-YM.t)):-1;
    if(k[0]==='m'){const z=this.z(),i=+k[3],o={p:z.p,m:z.nm};if(mt>=0)return S.magI===i?{t:z.nm+'起火，'+mt+' 秒後殉爆，離遠一點',c:'g'}:{t:'起火的是別座砲塔，沉法會不對',c:'r'};
      if(sphDanger()>.6)return Object.assign(o,{t:'快翻覆了，別再用魚叉！改投炸彈',c:'r'});
      return Object.assign(o,{t:z.dead?z.nm+'已毀，再炸同一座 '+Math.max(1,Math.ceil(2-(z.mg||0)))+' 顆':z.hp<z.hp0?'命中 '+z.nm+'，繼續炸同一座':'炸彈瞄準 '+z.nm,c:z.dead||z.hp<z.hp0?'g':'y'})}
    if(mt>=0)return{t:'彈藥庫起火，'+mt+' 秒內要翻覆才算數',c:'r'};
    const me=ymL(S,P.pos,_y3).x>=0?1:-1,st=H.filter(h=>h.lp.z>52);
    if(k==='stern'){const sd=st.length?sg(st[st.length-1]):me,x=S.B/2,o={p:_y4.set(sd*x,4,S.L*.35).clone(),m:'船尾'};if(HZ.z!==1)return Object.assign(o,{t:'左下「魚叉瞄準」改按「船尾」',c:'y'});if(n&&st.length<=n/2)return Object.assign(o,{t:'船尾只中 '+st.length+'／'+n+' 發，要過半',c:'r'});
      return me===sd?Object.assign(o,{t:'船尾已中 '+st.length+' 發'+(st.length?'，繼續打'+N(sd):''),c:'g'}):Object.assign(o,{t:'繞回'+N(sd)+'再射（船尾已中 '+st.length+' 發）',c:'y'})}
    const sd=k==='capL'?-1:1,g=H.filter(h=>sg(h)===sd).length,o={p:_y4.set(sd*S.B/2,4,0).clone(),m:N(sd)};
    if(n&&st.length>n/2)return Object.assign(o,{t:'船尾中太多，改打「船身」',c:'r'});if(S.roll*sd<-.07)return Object.assign(o,{t:'正往'+N(-sd)+'傾斜！多打'+N(sd)+'扶過來',c:'r'});if(HZ.z===1)return Object.assign(o,{t:'左下「魚叉瞄準」改按「船身」',c:'y'});
    return me===sd?Object.assign(o,{t:'你在'+N(sd)+'側，可以射（已中 '+g+' 發）',c:'g'}):Object.assign(o,{t:'你在'+N(me)+'側，繞到'+N(sd)+'再射',c:'y'})},
  hud(c,k){const S=YM.bb;if(!this.on||!S.alive||P.state==='dead')return;const q=this.track(),k0=this.cur();if(!q)return;const C={g:'#8df0a0',y:'#ffd060',r:'#ff7a60'}[q.c],hz=$('hz').getBoundingClientRect(),y=(hz.height?hz.top:H-90*k)-28*k,x=54;c.save();c.shadowBlur=0;c.textBaseline='middle';c.textAlign='left';
    c.font=`700 ${11.5*k}px system-ui,sans-serif`;const a='指定 '+this.D[this.cur()][0],w1=c.measureText(a).width,w=Math.max(w1,c.measureText(q.t).width)+12*k;c.fillStyle='rgba(8,12,14,.62)';c.fillRect(x,y-9*k,w,32*k);c.fillStyle=C;c.fillRect(x,y-9*k,2.5*k,32*k);c.fillStyle='#ffe08a';c.fillText(a,x+7*k,y);c.fillStyle=C;c.fillText(q.t,x+7*k,y+14*k);
    if(q.p&&P.state==='fly'){ymW(S,q.p,_y2);const d=_y2.distanceTo(P.pos);projP(_y2,s2);if(d<9000&&s2.ok&&s2.x>70&&s2.x<W-10&&s2.y>20&&s2.y<H-50*k){c.strokeStyle=C;c.lineWidth=2*k;c.beginPath();c.arc(s2.x,s2.y,8*k,0,7);c.moveTo(s2.x+2*k,s2.y);c.arc(s2.x,s2.y,2*k,0,7);c.stroke();c.fillStyle=C;if(k0[0]==='m')c.fillText(q.m,s2.x+12*k,s2.y)}}c.restore()},
  // 結算：三顆星（擊沉、機體剩一半、照指定）
  result(win){const k=this.cur(),sm=stM('yamato'),ok=!!(win&&k&&YM.st.cause===k),A=[['擊沉大和',win],['機體剩 50% 以上',win&&P.hp>=50],[k?'指定沉法：'+this.D[k][0]:'指定沉法（這次沒指定）',ok]],n=A.filter(q=>q[1]).length;let nw=false;
    if(win){if(ok&&!this.has(k)){sm.od=(sm.od|0)|1<<this.i(k);nw=true}if(n>(sm.star||0)){sm.star=n;nw=true}stSave();if(ok)this.sel=this.next()}
    return{n,nw,ok,k,html:win?A.map(q=>(q[1]?'<b style="color:var(--amb2)">★ ':'<span style="color:var(--dim)">☆ ')+q[0]+(q[1]?'</b>':'</span>')).join('　')+'<br>':'',btn:win?ok&&this.n()<6?'下一個：'+this.D[this.sel][0]:'再打一次':'重新出擊',tail:'　指定沉法 '+this.n()+'／6'}}};
{const h=ymReset;ymReset=function(){const r=h.apply(this,arguments);if(M.mode==='yamato'&&!M.ms)ORD.cur();return r}}
{const h=ymHud;ymHud=function(c,k){const r=h.apply(this,arguments);ORD.hud(c,k);return r}}
Object.assign(window.__G,{ORD});
/*==ORD_END==*/
