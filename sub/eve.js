// 大和前夜「跟蹤段」規則核心：不碰畫面，每步 0.1 秒。計劃見 docs/PLAN-eve.md。
// 座標同 core.js：x、y 水平面（公尺），角度 0＝+x、順時針為正。實際移動是畫面航速的 3 倍（SCALE），跳過慢慢跟的時間。
function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}   // 和 core.js 的 rng 相同；不用 import，因為沒帶版本的網址不會進離線快取
export const DT=.1,SCALE=3;
const D2=Math.PI/180,X=SCALE;
export const C={vF:11.3*X,vS:11.3*X*1.3,vSl:3*X,vU:4*X,turn:12,dive:4,leg:[22,28],zig:[.9,1.3],warn:12,x0:2300,lose:4500,T:170,need:3,
  far:2600,near:1800,rep:7,repN:4,asp:90*D2,seeBase:12,seeR:3400,seeP:1.1,sm:1,quiet:15,slowK:.55,repK:1.8,beam:.2,beamK:5,beamR:2300,beamW:.5,
  ddV:18*X,chase:26,see0:55,gunR:1300,gun:3,gunP:.7,gunD:26,sonar:900,cut:420,fuse:6.5,dcR:[26,60],dcD:[45,22],cap:4};
export const EVE={easy:{leg:[17,22],vS:48,asp:95*D2,rep:5,sm:.6,gun:4.5},normal:{},real:{sm:1.25,gun:2.5}};
const cl=(x,a,b)=>x<a?a:x>b?b:x,wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a};
export function createEve(o={}){const c=Object.assign({},C,EVE[o.diff||'normal'],o.K||{}),R=rng((o.seed||1)*7919+3),Rb=rng((o.seed||1)*104729+7),U=(a,b)=>a+(b-a)*R();
  const nx=()=>wrap(F.crs+(R()<.5?-1:1)*U(...c.zig)),F={x:0,y:0,h:0,crs:(R()<.5?-1:1)*.7,next:U(10,13),nc:0,leg:0};F.nc=nx();
  const S={x:-c.x0,y:(R()<.5?-1:1)*U(300,1000),h:0,v:c.vS,w:0,z:0,down:false,slow:false,hp:100},D=[-1,1].map((s,i)=>({i,s,x:-300,y:s*700,h:0,v:c.vF,mode:'esc',beam:U(0,6.28),t:0}));
  const G={t:0,c,F,S,D,see:0,sq:0,lit:false,rep:0,reps:[],done:0,runs:0,hurt:0,cutN:0,ev:[],over:'',booms:[],turnK:0,Rb};const ev=(k,x)=>G.ev.push(Object.assign({k,t:G.t},x));
  // 現在能不能發報：why＝不能的原因
  G.info=()=>{const r=Math.hypot(F.x-S.x,F.y-S.y),asp=Math.abs(wrap(Math.atan2(S.y-F.y,S.x-F.x)-F.h)),inA=asp<c.asp,fresh=F.leg>G.done,near=r<c.near,why=S.z>=.05?'under':!fresh?'old':!inA?'behind':r>=c.far?'far':'';return{r,asp,inA,fresh,near,ok:!why,why,need:near?c.repN:c.rep,left:F.next-G.t,hint:F.next-G.t<c.warn}};
  // 艦隊 tau 秒後在哪（只用已經提示的轉向）
  G.pred=tau=>{const hint=F.next-G.t<c.warn,t1=hint?Math.max(0,F.next-G.t):1e9,a=Math.min(tau,t1),b=Math.max(0,tau-t1),h2=hint?F.nc:F.crs;return{x:F.x+c.vF*(a*Math.cos(F.crs)+b*Math.cos(h2)),y:F.y+c.vF*(a*Math.sin(F.crs)+b*Math.sin(h2)),h:b>0?h2:F.crs}};
  // 建議航向：驅逐艦衝來就避開；否則搶到艦隊前方扇形的邊緣
  G.advise=(st=2100,an=.3)=>{const run=D.find(d=>d.mode==='run');if(run&&Math.hypot(run.x-S.x,run.y-S.y)<2200)return{k:'flee',h:Math.atan2(S.y-run.y,S.x-run.x)+1.2};let best=1e9,h=S.h,at=null;for(let tau=0;tau<=60;tau+=4){const p=G.pred(tau),sd=Math.sign(wrap(Math.atan2(S.y-p.y,S.x-p.x)-p.h))||1;{const x=p.x+st*Math.cos(p.h+sd*an),y=p.y+st*Math.sin(p.h+sd*an),d=Math.hypot(x-S.x,y-S.y),need=d/c.vS,w=(Math.abs(need-tau)<4||need<=tau?tau:1e6+d);if(w<best){best=w;h=Math.atan2(y-S.y,x-S.x);at={x,y}}}}return{k:'front',h,at}};
  const start=()=>{const d=D.reduce((a,b)=>Math.hypot(a.x-S.x,a.y-S.y)<Math.hypot(b.x-S.x,b.y-S.y)?a:b);Object.assign(d,{mode:'run',t:c.chase+Math.hypot(d.x-S.x,d.y-S.y)/c.ddV,lx:S.x,ly:S.y,gun:0,cut:null,dc:false});G.runs++;G.see=c.see0;G.rep=0;ev('seen',{i:d.i})};
  const hurt=(n,w)=>{S.hp-=n;G.hurt+=n;ev('hurt',{n,w})};
  G.step=inp=>{if(G.over)return;const dt=DT,t=G.t+=dt;
    if(t>F.next){F.leg++;F.next=t+U(...c.leg);F.crs=F.nc;F.nc=nx();F.said=0;ev('turn',{})}else if(!F.said&&F.next-t<c.warn){F.said=1;ev('warn',{d:wrap(F.nc-F.crs)})}
    F.h+=cl(wrap(F.crs-F.h),-.09*dt,.09*dt);F.x+=c.vF*Math.cos(F.h)*dt;F.y+=c.vF*Math.sin(F.h)*dt;
    const A=(typeof inp==='function'?inp(G,Rb):inp)||{};
    // ---- 潛艇 ----
    if(A.down!==undefined&&!!A.down!==S.down){S.down=!!A.down;ev(S.down?'dive':'rise')}S.stop=!!A.stop;S.slow=S.stop||!!A.slow||!!A.rep&&G.rep>0;const z0=S.z;S.z=cl(S.z+(S.down?1:-1)*dt/c.dive,0,1);if(z0>0&&S.z===0)ev('surf');
    const vt=S.stop?0:S.z<.3?(S.slow?c.vSl:c.vS):c.vU;S.v+=(vt-S.v)*.9*dt;if(S.stop&&S.v<.2)S.v=0;const k=c.turn*D2*dt*cl(.4+S.v/c.vSl*.6,.4,1),h0=S.h;G.turnK=k/dt;S.h+=A.rud!==undefined?cl(A.rud,-1,1)*k:cl(wrap((A.h??S.h)-S.h),-k,k);S.w=wrap(S.h-h0)/dt;S.x+=S.v*Math.cos(S.h)*dt;S.y+=S.v*Math.sin(S.h)*dt;
    // ---- 驅逐艦 ----
    let lit=false;for(const d of D){d.beam=wrap(d.beam+c.beamW*dt*d.s);const q=Math.hypot(d.x-S.x,d.y-S.y);
      if(d.mode!=='run'){const gx=F.x-Math.cos(F.h)*300-Math.sin(F.h)*d.s*700-d.x,gy=F.y-Math.sin(F.h)*300+Math.cos(F.h)*d.s*700-d.y,g=Math.hypot(gx,gy),v=Math.min(c.ddV,d.mode==='back'?c.ddV:c.vF+g*.15);if(g>5){const m=Math.min(g,v*dt);d.x+=gx/g*m;d.y+=gy/g*m;const hd=g<60?F.h:Math.atan2(gy,gx);d.h+=cl(wrap(hd-d.h),-1.2*dt,1.2*dt);d.v=v}if(g<150&&d.mode==='back'){d.mode='esc';ev('gone',{i:d.i})}
        if(q<c.beamR&&Math.abs(wrap(Math.atan2(S.y-d.y,S.x-d.x)-d.beam))<c.beam)lit=true}
      else{d.t-=dt;d.v=c.ddV;const heard=S.z<.5||q<c.sonar;if(heard){d.lx=S.x;d.ly=S.y}d.heard=heard;d.beam=Math.atan2(d.ly-d.y,d.lx-d.x);if(S.z<.3&&q<c.beamR)lit=true;const gx=d.lx-d.x,gy=d.ly-d.y,g=Math.hypot(gx,gy)||1;if(!d.dc){d.h=Math.atan2(gy,gx)}d.x+=c.ddV*Math.cos(d.h)*dt;d.y+=c.ddV*Math.sin(d.h)*dt;
        if(S.z<.3&&q<c.gunR&&!d.dc){d.gun+=dt;if(d.gun>c.gun){d.gun=0;const hit=R()<c.gunP;ev('gun',{i:d.i,hit});if(hit)hurt(c.gunD,'gun')}}
        if(!d.dc&&g<c.cut){d.dc=true;const TT=c.fuse,w=S.w,v=S.v;let ax=v*TT*Math.cos(S.h),ay=v*TT*Math.sin(S.h);if(Math.abs(w)>.002){ax=v/w*(Math.sin(S.h+w*TT)-Math.sin(S.h));ay=-v/w*(Math.cos(S.h+w*TT)-Math.cos(S.h))}const a=U(0,6.28),e=12*Math.sqrt(R());G.booms.push({x:(heard?S.x:d.lx)+ax*(heard?1:0)+e*Math.cos(a),y:(heard?S.y:d.ly)+ay*(heard?1:0)+e*Math.sin(a),t0:t,t:t+TT,i:d.i});G.cutN++;ev('cut',{i:d.i,heard});d.t=Math.min(d.t,5)}
        if(d.t<=0){d.mode='back';ev('leave',{i:d.i})}}}
    for(const b of G.booms)if(!b.done&&t>=b.t){b.done=1;const q=Math.hypot(b.x-S.x,b.y-S.y)*(S.z<.3?1.6:1);ev('boom',{x:b.x,y:b.y,r:q});if(q<c.dcR[0])hurt(c.dcD[0],'dc');else if(q<c.dcR[1])hurt(c.dcD[1],'dc')}
    // ---- 被發現 ----
    const I=G.info(),run=D.some(d=>d.mode==='run');G.lit=lit;let q=-c.quiet;if(S.z<.3){q=c.seeBase*Math.pow(cl(1-I.r/c.seeR,0,1),c.seeP)*(S.slow?c.slowK:1)*(lit?c.beamK:1)*(G.rep>0?c.repK:1)*c.sm;if(q<.8)q-=2}G.sq=q;if(!run)G.see=cl(G.see+q*dt,0,100);if(G.see>=100&&!run)start();
    // ---- 發報 ----
    if(A.rep&&I.ok){if(!G.rep){G.repLeg=F.leg;ev('key',{near:I.near})}G.rep+=dt;if(G.rep>=I.need){G.reps.push(I.near?2:1);G.rep=0;G.done=G.repLeg;ev('sent',{near:I.near,n:G.reps.length});if(G.reps.length>=c.need)G.over='完成'}}else if(G.rep){G.rep=0;ev('stop',{why:I.why})}
    if(S.hp<=0)G.over='被擊沉';else if(I.r>c.lose&&!G.over)G.over='跟丟';else if(t>=c.T&&!G.over)G.over='天亮'};
  G.picks=()=>Math.min(c.cap,G.reps.reduce((a,b)=>a+b,0));
  G.result=()=>({over:G.over,n:G.reps.length,picks:G.picks(),t:G.t,hp:S.hp,hurt:G.hurt,runs:G.runs});
  return G}
export const playEve=(seed,bot,diff,K)=>{const G=createEve({seed,diff,K});while(!G.over)G.step(bot);return G.result()};
// 提示：現在該按哪個鍵（k＝介面鍵名）、一句話。畫面和測試共用；只看規則狀態
const F1=G=>G.F.leg===0;
export function coach(G){const S=G.S,f=G.info(),up=S.z<.3,run=G.D.some(d=>d.mode==='run');if(G.booms.some(b=>!b.done))return{k:'helm',t:'回音停了：舵打到底，離開現在的航線'};
  if(run)return up?{k:'dive',t:'被發現了，快下潛！'}:{k:'auto',t:'潛著避開。注意聽：回音一停就急轉'};if(up&&G.see>(G.rep>0?90:70))return{k:'dive',t:'快被發現了，先下潛躲一下'};
  const wait=!f.fresh&&f.r<2100;
  if(S.down)return G.see>=30?{k:'auto',t:'等「被發現」降下來再上浮'}:wait&&G.see>0?{k:'auto',t:'夠近了，潛著等艦隊轉向'}:{k:'dive',t:f.fresh&&f.inA?'位置對了，浮起來發報':'安全了，浮起來追'};if(up&&wait&&G.see>12)return{k:'dive',t:'還沒有新情報，先潛著等'};if(!up)return{k:'auto',t:'上浮中'};
  if(f.ok)return G.rep>0?{k:'rep',t:'按住別放'}:G.see>45?{k:'dive',t:'位置對了，但太顯眼：先潛一下再報'}:{k:'rep',t:'按住「發報」'+(f.near?'（詳細回報：換兩項）':'')};
  return{k:'auto',t:f.why==='old'?(F1(G)?'等艦隊第一次轉向，先搶好位置':'等艦隊轉向，先搶好位置'):f.why==='behind'?'在艦隊後方看不清楚，搶到它的前半邊':'太遠了，靠近一點'}}
