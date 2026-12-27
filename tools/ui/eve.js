/*==EVE_BEGIN==*/
// 大和前夜的空襲段（tools/ui/eve.js；由 embed.py 放進來）。內部就是「擊沉大和」，M.eve＝{d 難度,p [優勢],n 發報次數,hurt 艇身受損}；M.eve 是空的＝一般的大和關，一切照舊
// 跟蹤段的結果存在 skyhawk_eve（14 天過期，擊沉大和後清掉）；成績另記在 ST.m.eve，不寫 yamato 的任何欄位（沉法圖鑑照記）
const EVE={K:'skyhawk_eve',P:{aa:['火網弱點','大和這一舷的防空失靈'],dd:['護航缺口','少一艘驅逐艦'],zero:['奇襲','零戰晚 60 秒起飛'],hpn:['加掛','多帶 2 枚魚叉']},pre:null,brief:false,hp:false,
  ok(o){if(!o||typeof o!=='object')return null;const p=[...new Set(Array.isArray(o.p)?o.p:[])].filter(k=>Object.hasOwn(this.P,k)),n=Math.max(0,Math.min(3,o.n|0));return{d:[0,1,2].includes(o.d)?o.d:0,p:p.slice(0,4),n,hurt:!!o.hurt,...(o.side===1||o.side===-1?{side:o.side}:{})}},
  raw(){let o=null;try{o=JSON.parse(localStorage.getItem(this.K)||'null')}catch(e){}o=o||this.mem;return o&&o.v===1&&Date.now()-o.at<14*864e5&&this.ok(o)?o:null},get(){const o=this.raw();return o?this.ok(o):null},inf:()=>!!WPN.inf,mem:null,
  // 同一局（rid 相同）邊玩邊存；重新跟蹤時，比上次差就保留上次的。回傳 false＝保留了舊的
  put(o){const q=this.ok(o),w=this.raw(),sc=e=>e.p.length*2+(e.n>=3?3:0)+(e.hurt||!e.n?0:2)+e.n*.1;if(w&&w.rid!==o.rid&&!(q.d>w.d&&q.n)&&sc(this.ok(w))+(w.d>q.d?.01:0)>sc(q))return false;const r=Object.assign({v:1,at:Date.now(),rid:o.rid||0},q);this.mem=r;try{localStorage.setItem(this.K,JSON.stringify(r))}catch(e){}return true},clear(){this.mem=null;try{localStorage.removeItem(this.K)}catch(e){}},
  side(){const k=ORD.cur();return k==='capL'?-1:k==='capR'?1:(this._s||1)},
  // 難度鎖在跟蹤那一晚的（暫停時改難度再重來也一樣）
  lock(d){if(M.diff!==d){M.diff=d;document.querySelectorAll('[data-d]').forEach(x=>x.classList.toggle('sel',+x.dataset.d===d))}},
  // 開場佈置之後套用：ymReset 每次都會重來，所以按「重來」也還在
  apply(){const e=M.eve,B=YM.bb;this.lock(e.d);this.hp=e.p.includes('hpn');if(e.p.includes('aa')){const s=e.side=e.side||this.side();for(const k of ['aa','ha'])B[k].forEach((m,i)=>{if(m.p.x*s>.5){m.alive=false;ymMountSet(B,k,i)}})}
    if(e.p.includes('dd')){const S=YM.ships.find(q=>q.kind==='dd'&&!q.cargo);if(S)msOff(S)}if(e.p.includes('zero'))for(const S of YM.cvs)S.lT+=60},
  // 三顆星：擊沉、昨晚發滿三次、潛艇沒受損
  result(win){const e=M.eve,sm=stM('eve'),A=[['擊沉大和',!!win],['前一晚三次回報全部送出',!!win&&e.n>=3],['潛艇艇身沒有受損',!!win&&!e.hurt&&e.n>0]],n=A.filter(q=>q[1]).length;let nw=false;if(win){if(n>(sm.star||0)){sm.star=n;nw=true}this.clear();stSave()}return{n,nw,ok:false,k:'',goals:A,btn:win?'再打一次':'重新出擊',tail:''}},
  open(){this.brief=true;ORD.open();const b=$('ybrief').querySelector('.sl');if(!this.t0)this.t0=b.innerHTML;const e=this.get()||{p:[]};b.innerHTML='大和前夜 ◆ 隔天的空襲　<span style="color:#8df0a0">'+(e.p.length?e.p.map(k=>this.P[k][0]).join('、'):'沒有額外優勢')+'</span>';$('ybDD').textContent=e.p.includes('dd')?2:3;$('ybOrdS').textContent='（自己選；火網弱點會落在你要打的那一舷）';$('ybrief').style.display='flex'}};
{const h=ymReset;ymReset=function(){const r=h.apply(this,arguments);if(M.eve&&M.mode==='yamato'&&!M.ms)EVE.apply();return r}}
{const h=applyLoadout;applyLoadout=function(){const b=P.hpn||0,r=h.apply(this,arguments);if(M.eve&&M.mode==='yamato'){if(EVE.hp){EVE.hp=false;if(!WPN.inf)P.hpn+=2}else if(b>P.hpn&&M.t>1)P.hpn=b}return r}}
{const h=start;start=function(m){if(m!=='eve'){M.eve=null;EVE.pre=null;return h.apply(this,arguments)}const e=EVE.pre||EVE.get()||{d:M.diff,p:[],n:0,hurt:false};EVE.pre=null;EVE.lock(e.d);M.eve=e;return h.call(this,'yamato')}}
{const h=ymHud;ymHud=function(c,k){const r=h.apply(this,arguments);if(M.eve&&M.eve.p.length&&M.t<14&&YM.bb.alive&&P.state!=='dead'){const y=132*k,x0=thrR();c.save();c.font=`700 ${11.5*k}px system-ui,sans-serif`;c.textAlign='left';c.textBaseline='middle';const t=M.eve.p.map(q=>q==='aa'?(M.eve.side<0?'左':'右')+'舷失靈':EVE.P[q][0]).join('・'),w=c.measureText(t).width+14*k;c.shadowBlur=0;c.fillStyle='rgba(8,20,14,.62)';c.fillRect(x0,y-9*k,w,18*k);c.fillStyle='#8df0a0';c.fillText(t,x0+7*k,y);c.restore()}return r}}
{const g=$('ybGo').onclick;$('ybGo').onclick=e=>{if(!EVE.brief)return g.call($('ybGo'),e);EVE.brief=false;$('ybrief').style.display='none';start('eve')};const b=$('ybBack').onclick;$('ybBack').onclick=e=>{const v=EVE.brief;EVE.brief=false;b.call($('ybBack'),e);if(v){start('sub');if(window.__SUB)__SUB.eve()}};
 const y=$('mYamato').onclick;$('mYamato').onclick=function(e){EVE.brief=false;$('ybDD').textContent=3;$('ybOrdS').textContent='（照做才有第三顆星）';if(EVE.t0)$('ybrief').querySelector('.sl').innerHTML=EVE.t0;return y.call(this,e)}}
{const f=BAK.stats;BAK.stats=function(s){const o=f.call(this,s),q=s&&s.v===1&&s.m&&s.m.eve;if(q&&typeof q==='object'){const r={};for(const d of ['easy','normal','real'])if(q[d]){r[d]=this.num(q[d],['best','plays','clears','kills','stk','bestT','star']);r[d].star=Math.min(3,r[d].star|0)}o.m.eve=r}return o}}
{const f=$('mStat').onclick;$('mStat').onclick=e=>{f(e);const q=document.querySelector('#statB .stc'),m=ST.m.eve;if(q&&m&&Object.values(m).some(v=>v&&v.plays))q.insertAdjacentHTML('beforeend','<div class="card hot" id="stEve"><span class="k">EVE OF YAMATO</span><span class="t">大和前夜</span><div class="stv">'+['easy','normal','real'].map((d,i)=>{const v=m[d]||{};return SAV.D[i]+' '+(v.plays?'★'.repeat(v.star||0)+'☆'.repeat(3-(v.star||0))+'　最高 <b>'+(v.best||0)+'</b>　擊沉 '+(v.clears||0)+'／'+v.plays:'還沒打過')}).join('<br>')+'</div></div>')}}
Object.assign(window.__G,{EVE,start,openMenu});
/*==EVE_END==*/
