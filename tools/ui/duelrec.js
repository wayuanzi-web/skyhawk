/*==DUR_BEGIN==*/
// 深海獵殺的戰績（tools/ui/duelrec.js；由 embed.py 放進來）：ST.m.duel＝{easy,normal,real}，不動原有欄位；含備份碼與戰績頁。sub/duelview2.js 透過 window.__DUELREC 使用
{const DS=['easy','normal','real'],DN=['簡單','普通','擬真'],F=['star','best','plays','clears'],int=(v,h)=>Math.max(0,Math.min(h,Math.round(+v)||0)),fix=m=>{const o={};for(const k of F)o[k]=int(m&&m[k],k==='star'?3:1e9);return o},all=()=>ST.m.duel&&typeof ST.m.duel==='object'?ST.m.duel:{},get=d=>fix(all()[d]);
const rec=(d,win,star,sc)=>{try{if(!localStorage.getItem('skyhawk_stats_pre'))localStorage.setItem('skyhawk_stats_pre',JSON.stringify(ST))}catch(e){}star=win?star:0;const a=all(),m=get(d),up=Math.max(0,star-m.star),old=m.best;m.plays++;if(win)m.clears++;m.star=Math.max(m.star,star);m.best=Math.max(old,sc);ST.m.duel=Object.assign(Object.fromEntries(DS.filter(k=>a[k]).map(k=>[k,get(k)])),{[d]:m});stSave();
  const g=RNK.add(Math.round(Math.min(150,sc/30)+(win?[30,50,80][DS.indexOf(d)]:0)+up*25));if(g.b>g.a)MUS.win(true);return{best:old,rec:sc>old&&sc>0,rk:g.x?'<div class="rk">'+RNK.html(g)+'</div>':''}};
{const f=BAK.stats;BAK.stats=function(s){const o=f.call(this,s),q=s&&s.v===1&&s.m&&s.m.duel;if(q&&typeof q==='object'){const r={};for(const d of DS)if(q[d])r[d]=fix(q[d]);if(Object.keys(r).length)o.m.duel=r}return o}}
{const f=$('mStat').onclick;$('mStat').onclick=e=>{f(e);const q=document.querySelector('#statB .stc');if(q&&DS.some(d=>get(d).plays))q.insertAdjacentHTML('beforeend','<div class="card hot" id="stDuel"><span class="k">DEEP HUNT</span><span class="t">深海獵殺</span><div class="stv">'+DS.map((d,i)=>{const m=get(d);return DN[i]+' '+(m.plays?'★'.repeat(m.star)+'☆'.repeat(3-m.star)+'　最高 <b>'+m.best+'</b>　擊沉 '+m.clears+'／'+m.plays:'還沒打過')}).join('<br>')+'</div></div>')}}
window.__DUELREC={get,rec}}
/*==DUR_END==*/
