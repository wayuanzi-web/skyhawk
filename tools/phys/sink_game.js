/* ===== 大和沉沒物理：遊戲端（R1）=====
   1) 遊戲中：大和第一次被命中就建一個鎖 3 自由度（垂盪、橫搖、縱搖）的物理（YPH.create，lock3），魚雷／魚叉／炸彈／對地飛彈／近失彈的命中點成為破口；
      艦的橫傾、縱傾、下沉、HUD 左右舷進水%都由物理算；判定沉沒＝艏／艉甲板真的沒入且進水 ≥1.5 萬 t 持續 3 s，或船體正在裂、彈藥庫殉爆、翻過 35°。
   2) 沉沒：從當下狀態快照，交給 Web Worker 以 6 自由度＋時間壓縮錄製（同一份 YPHYS_INIT 字串；Worker 0.6 s 沒回就主執行緒分幀補做，每幀 ≤4 ms）；
      錄完 → 剪輯時間軸（慢段快轉／跳剪＋「約 N 分鐘後」、起裂／分段／撕離／殉爆前後 0.45 倍、翻覆 90°→120° ≥8 s）→ 導演鏡頭 → SINKCIN 播放（拖時間軸、換鏡頭、跳過照舊）。
   3) 畫面：未斷前用原本的大和（S.tilt：遊戲／近景模型）；斷開後改用殘骸 yamato_wreck.glb 各段（沒載好就用遊戲模型複本＋剖切平面＋焦黑斷面蓋板），砲塔脫落另成剛體。
   4) 海水與特效交給 R2：SINK_FX.ev／frame／reset（介面見 docs/sink_interface.md）；沒有 SINK_FX 時用簡易 boom／splash。停電 ymLamp(0)，往回拖時依錄製恢復。 */
// v0.67：物理換艦型：SPY＝目前正在錄製／播放的那型船（剖面、切面、情境）；YPH.sample 等只讀錄製資料的函式兩型共用
const YPC=YPHYS_INIT(SHOD),YPD=YPHYS_INIT(KGRD),YPN=YPHYS_INIT(SHPD.cvn),YPG=YPHYS_INIT(SHPD.ddg),YPF=YPHYS_INIT(SHPD.cg),YPB=YPHYS_INIT(SHPD.pb);let SPY=YPH;
// v0.68：陽炎型驅逐艦也走物理（運補船 S.cargo 仍是腳本）；各艦型的物理、船員、水線尺度、內部模組都查這張表
// v0.69：再加我方航母 cvn、護航艦 ddg、運補船 cg、巡邏艇 pb。cu＝斷口鏡頭 [判斷高, 最低高, 看點高, 看點內縮, 側距遠→近, 前距遠→近, 鏡頭最低, 看點最低, 抬高遠→近]；sz＝艦艉看點；lim＝片長 [任務, 精簡, 模型庫]
const sphK=S=>!S?'bb':S.kind==='dd'?(S.cargo?'cg':'dd'):S.kind==='boat'?'pb':S.kind,sphOwn=S=>!!S&&(S.kind==='bb'||SPH.on!==false&&!!SPHTY[sphK(S)]),sphS=S=>S.kind!=='bb'&&S.kind!=='cv',LIMD=[[26,46],[14,20],[40,84]],SPHTY={bb:{Y:YPH,sm:1,h:{L:263,B:38.9,T:10.4,D:18.915},fg:.42,kd:1,sz:118},cv:{Y:YPC,sm:1,h:{L:257.5,B:26,T:8.9,D:24.3},fg:.17,kd:.62,sz:118,cu:[12,2,8,6,34,15,46,30,4.5,3,5,1.5]},dd:{Y:YPD,sm:.45,h:{L:118.5,B:10.8,T:3.8,D:8.2},fg:.02,kd:.3,kc:.3,sz:54,cu:[4,.5,1.4,3,30,9,9,15,2.25,1.5,2.5,.75],lim:LIMD},
  cvn:{Y:YPN,sm:1,h:{L:334,B:76,T:11.3,D:31},fg:.14,kd:.95,kc:1,sz:150,cu:[14,2,10,8,62,30,66,46,5.5,3,6,2],lim:[[40,70],[16,24],[60,110]]},
  ddg:{Y:YPG,sm:.6,h:{L:155.4,B:20,T:6.3,D:13.4},fg:.03,kd:.4,kc:.4,sz:72,cu:[6,.8,2.5,4,36,13,14,22,2.6,1.8,3,1],lim:LIMD},
  cg:{Y:YPF,sm:.5,h:{L:128,B:17.5,T:6.5,D:11.7},fg:.03,kd:.34,kc:.34,sz:58,cu:[4.5,.6,1.5,4,33,12,13,20,2.5,1.6,3,1],lim:LIMD},
  pb:{Y:YPB,sm:.09,h:{L:25,B:6,T:.9,D:3.1},fg:.004,kd:.085,kc:.085,kf:.25,sz:10,cu:[2,.2,.6,1,9,4,4,6,1.9,.6,1,.5],lim:[[12,17],[9,12],[16,26]]}},sphT=S=>SPHTY[sphK(S)],sphFleet=()=>YM.ships.filter(S=>S.kind!=='bb');
const SPH={active:false,rec:null,t:0,NS:60,stZ:null,stDz:null,rings:[],live:null,pend:null,edit:null,
  hull:{L:263,B:38.9,T:10.4,D:18.915,hb:(z,y)=>SPY.hb(z,y),deck:z=>SPY.stp(z,[0,0,0,0,0,0,0])[3],keel:z=>SPY.stp(z,[0,0,0,0,0,0,0])[4]},q:[],
  tcGame:30,tcRec:60,ver:1};
{const M=YPH.model();SPH.stZ=new Float32Array(M.Z);SPH.stDz=new Float32Array(M.DZ)}
function sphUse(S){const T=sphT(S),Y=T.Y;SPH.S=S;if(SPY===Y&&SPH.uz)return;SPY=Y;SPH.uz=1;CREWS=CREWSX[sphK(S)];const M=Y.model();SPH.stZ=new Float32Array(M.Z);SPH.stDz=new Float32Array(M.DZ);Object.assign(SPH.hull,T.h);SPH.sm=T.sm;if(OCEAN.K)OCEAN.K.foamGain=T.fg}   // 航母船身小，同樣的白沫量會整片發白
const sphL=S=>S===YM.bb?SPH.live:S.phL,sphY=S=>sphT(S).Y;
const SPHN=['遠景全景','低角海面長焦','斷口特寫','艉段仰拍','殉爆遠景','甲板垂直','艦底翻起','海面油污'];
const _spq=new THREE.Quaternion(),_spv=V3(),_spv2=V3(),_spv3=V3(),_spm=new THREE.Matrix4(),_spm2=new THREE.Matrix4(),_spe=new THREE.Euler(),_spF=new Float32Array(16),_spK=new Float32Array(8),_spG=new Float32Array(6);
// ---------- 1) 遊戲中的即時物理 ----------
function sphLiveFor(S){if(VW.on)return null;
  if(S.us||S.u)return null;
  if(S.kind==='dd'){if(!S.phL){const L=S.phL=sphY(S).create({tc:SPH.tcGame,lock3:1,v0:0,name:'game',cf:S.cargo?0:1,torpA:.8,tdmg:0,inner:.1,upk:.01,leak:.0001,kappa:40,ua:.3},[]);L.acc=0;L.hold=0;S.sph=1;for(const h of (S.hits||[]).slice(0,-1)){const m=SPHWM[h.w];if(m)L.hit(m,h.lp.x,h.lp.y,h.lp.z)}}return S.phL}   // 驅逐艦：中彈後會下沉、傾斜；沉不沉仍由耐久決定
if(S.kind==='cv'){if(!S.phL){S.phL=YPC.create({tc:SPH.tcGame,lock3:1,v0:0,name:'game',torpA:3,torpY:-3,inner:.08,upk:.006,leak:.00005,upA:.3,ua:.25},[]);S.phL.acc=0;S.phL.hold=0;S.sph=1}return S.phL}if(S!==YM.bb)return null;if(!SPH.live){SPH.live=YPH.create({tc:SPH.tcGame,lock3:1,v0:0,name:'game',torpA:7,torpY:-3},[]);SPH.live.acc=0;SPH.live.hold=0;S.sph=1}return SPH.live}
// v0.54 遊戲規則（只在遊戲中的即時物理套用；史實情境與 yphys.js 不動）：
//   反向注水艙容量用完（2,000 m³）就不再扶正 → 同舷魚叉打得沉；炸彈火勢 ×0.5、每座彈藥庫旁總火勢 ≤1.8、燒久一點 → 殉爆最快約 100 秒
// 打法表驗證：test/cine/phys_play.js（直接讀下面這段，數字改了會跟著測）
/*==SPHG_BEGIN==*/
const SPHG={cf:2000,bomb:.5,sum:1.8,tf:1500};
function sphRuleHit(St,MAGS,w,n0,sum=SPHG.sum){for(let i=St.F.length-1;i>=n0;i--){const F=St.F[i];if(w==='bomb')F.s*=SPHG.bomb;F.tf+=SPHG.tf;
    for(const m of MAGS){const k=f=>{const d=f.z<m[1]?m[1]-f.z:f.z>m[2]?f.z-m[2]:0;return d<15?1/(1+d/6):0},wf=k(F);if(wf<=0)continue;let s=0;for(const q of St.F)if(q!==F)s+=q.s*k(q);F.s=Math.max(0,Math.min(F.s,(sum-s)/wf))}}}
function sphRuleStep(St,cf){if((St.cfV||0)>=(cf||SPHG.cf))St.o.cf=0}
/*==SPHG_END==*/
const SPHWM={hpn:'torp',bomb:'bomb',agm:'agm',near:'near',torp:'torp'};
function sphHitLive(S,w,lp){if(w==='gun'&&S.kind==='dd')return;const L=sphLiveFor(S);if(!L||w==='gun')return;const m=SPHWM[w];if(!m)return;const n0=L.S.F.length;L.hit(m,lp.x,lp.y,lp.z);if(S.kind==='dd'){L.S.F.length=n0;return}if(m==='bomb'||m==='agm')sphRuleHit(L.S,sphY(S).MAGS,w,n0,S.kind==='cv'?.9:undefined)}
// 距翻覆（0–1）：最低的甲板邊緣還剩多少乾舷、橫傾離 35° 多近，取較危險的；進水不到 1.5 萬 t 時最多 95%
let SPHPT=null;
function sphDanger(){const L=SPH.live;if(!L)return 0;const b=L.main();if(!b)return 1;if(!SPHPT){const M=YPH.model();SPHPT=[];for(let z=-120;z<=120;z+=40){let i=M.Z.findIndex((q,k)=>z<M.E[k+1]);if(i<0)i=M.Z.length-1;SPHPT.push([0,M.YD[i],z,.3]);if(Math.abs(z)>70)for(const s of [-1,1])SPHPT.push([s*M.RM[i],M.YD[i],z,.8])}}
  const R=b.R,c=b.gc;let m=1;for(const [x,y,z,o] of SPHPT)m=Math.min(m,(b.X[1]+R[3]*(x-c[0])+R[4]*(y-c[1])+R[5]*(z-c[2])+o)/(y+o));
  const q=Math.min(1,Math.max(1-Math.max(0,m),Math.abs(L.roll())/35,L.hold>0?.95:0));return L.flood()<15000?Math.min(.95,q):q}
// 沉沒的主因（結算、圖鑑）：彈藥庫（哪一座）或進水（哪一舷、是不是艦艉）
function sphCause(S,why){const L=SPH.live,mi=L?L.S.MG.findIndex(q=>q.st):-1;if(why==='mag'||mi>=0){let i=mi;if(i<0&&S.magI)i=S.magI-1;if(i<0){const h=(S.hits||[]).slice().reverse().find(h=>h.zone==='turret'||h.zone==='mag'),z=h?h.lp.z:-27;i=z<-38?0:z<20?1:2}return 'mag'+(i+1)}
  const H=(S.hits||[]).filter(h=>h.w==='hpn'||h.w==='near'),st=H.filter(h=>h.w==='hpn'&&h.lp.z>52).length,n=H.filter(h=>h.w==='hpn').length;if(n&&st>n/2)return 'stern';return S.roll>=0?'capR':'capL'}
function sphPoseLive(S){const L=sphL(S);if(!L)return;const b=L.main();if(!b)return;const R=b.R,g=b.gc;
  S.roll=L.roll(b)*Math.PI/180;S.pitch=-L.trim(b)*Math.PI/180;const ty=b.X[1]-(R[3]*g[0]+R[4]*g[1]+R[5]*g[2]),tz=b.X[2]-(R[6]*g[0]+R[7]*g[1]+R[8]*g[2])-g[2]*0;S.sinkY=-ty;S.sinkZ=0;
  const p=L.side(-1),s=L.side(1),c=L.side(0);const k=S.kind==='cv'?95:150;S.flL=Math.min(100,(p+c*.5)/k);S.flR=Math.min(100,(s+c*.5)/k)}
function sphLive(dt){sphLive1(YM.bb,dt);for(const S of YM.ships)if(S.phL)sphLive1(S,dt);if(SPH.q.length&&!SPH.pend&&!SINKCIN.active){const q=SPH.q.shift();sphStart(q[0],q[1])}}
function sphLive1(S,dt){const L=S&&sphL(S),pd=!!SPH.pend&&SPH.pend.S===S;if(!L||S.cap===3&&!pd)return;
  L.acc+=dt;let n=0;while(L.acc>=1/60&&n<6){L.step(1);sphRuleStep(L.S,S.kind==='cv'?1000:0);L.acc-=1/60;n++}if(n===6)L.acc=0;
  if(pd){sphPoseLive(S);ymXf(S);sphPendTick();return}
  if(S.kind==='dd'){if(S.alive||S.phS){sphPoseLive(S);ymXf(S)}return}
  if(!S.alive)return;sphPoseLive(S);ymXf(S);
  // 判定沉沒
  const fl=L.flood(),Sx=L.S,crk=!!(Sx.cr||Sx.J.length||Sx.magN),rl=Math.abs(L.roll()),deep=L.deckUnder()&&fl>=(S.kind==='cv'?9000:15000);
  if(deep||rl>35)L.hold+=dt;else L.hold=Math.max(0,L.hold-dt*.5);
  if(crk&&S.kind==='cv'&&Sx.cr&&Sx.cr.c<.12)return;
  if(crk||L.hold>3||Sx.B.length>1){if(S.kind==='cv'){S.rollDir=Math.sign(S.roll)||1;ymSink(S,Sx.magN?'gas':crk?'crack':'phys');return}YM.st.cause=sphCause(S,crk&&Sx.magN?'mag':'');S.rollDir=Math.sign(S.roll)||1;ymSink(S,crk?'crack':'phys')}}
// ---------- 2) 錄製（Worker＋分幀）----------
let SPHW=null;
function sphWorker(){if(SPHW!==null)return SPHW;try{const src=YPHYS_INIT.toString()+'\nvar DX='+JSON.stringify(Object.assign({cv:SHOD,dd:KGRD},SHPD))+',YPX={},CRX={},gY=function(k){return YPX[k]||(YPX[k]=YPHYS_INIT(DX[k]))};\n'+CREWSIM_INIT.toString()+'\nvar HX='+JSON.stringify(Object.assign({bb:CREWH,cv:CREWHC,dd:CREWHD},CREWHS))+',gC=function(k){return CRX[k]||(CRX[k]=CREWSIM_INIT(gY(k),HX[k]))};\nonmessage=function(e){var d=e.data,CRS=gC(d.k),R=gY(d.k).recorder(d.o,d.hits,d.snap,20),n=0;while(!R.run(1200)){n++;postMessage({prog:R.steps})}var r=R.rec,T=[r.P.buffer,r.K.buffer,r.W.buffer,r.G.buffer,r.fl.buffer];r.tr0=d.tr0;try{var C=CRS.begin(r);while(!C.run(500));var c=r.crew=C.crew;T.push(c.P.buffer,c.Q.buffer,c.C.buffer,c.FP.buffer,c.look.buffer)}catch(e){r.crew=null;r.crewErr=String(e)}postMessage({id:d.id,rec:r},T)};';
  SPHW=new Worker(URL.createObjectURL(new Blob([src],{type:'application/javascript'})));SPHW.onmessage=e=>{const d=e.data,P=SPH.pend;if(d.rec&&P&&P.id===d.id&&!P.rec){P.rec=d.rec;P.via='worker';sphPendTick()}};SPHW.onerror=e=>{console.warn('sph worker',e.message);SPHW=false}}catch(e){console.warn('sph worker',e);SPHW=false}return SPHW}
let SPHID=0;
// 開始錄製：o＝旋鈕、hits＝排程命中、snap＝即時物理快照（可缺）；done(rec) 錄好時呼叫
function sphRecord(o,hits,snap,done,S=YM.bb){sphUse(S);const tr0=[],k=sphK(S);if(k==='bb')for(const n of ['T1','T2','T3','S1','S2']){const z=(YM.bb.zones||[]).find(q=>q.id===n);tr0.push(z&&z.yaw||0,z&&z.el||0)}const id=++SPHID,P={id,S,k,o,hits,snap,done,tr0,t0:performance.now(),rec:null,R:null,via:''};SPH.pend=P;const W=sphWorker();
  if(W)try{W.postMessage({id,k,o,hits,snap,tr0})}catch(e){console.warn(e)}
  if(!W)P.R=SPY.recorder(o,hits,snap,20);return P}
// 每幀：Worker 0.6 s 沒回 → 主執行緒分幀（≤4 ms）
function sphPendTick(){const P=SPH.pend;if(!P)return;sphUse(P.S);if(!P.rec){if(!P.R&&performance.now()-P.t0>600)P.R=sphY(P.S).recorder(P.o,P.hits,P.snap,20);
    if(P.R){const t=performance.now();while(performance.now()-t<4){if(P.C){let ok=true;try{ok=P.C.run(4)}catch(e){console.warn('crew',e);P.C.crew=null}if(ok){P.R.rec.crew=P.C.crew;P.rec=P.R.rec;P.via=P.via||'main';break}}else if(P.R.run(60)){P.R.rec.tr0=P.tr0;try{P.C=CREWS.begin(P.R.rec)}catch(e){console.warn('crew',e);P.rec=P.R.rec;P.via=P.via||'main';break}}}}}
  if(P.rec&&!P.fired&&P.rec.crew&&(P.wn|0)<2){P.wn=(P.wn|0)+1;try{P.wn===1?CREW.windows(P.rec):CREW.gunPrep(P.S,P.rec)}catch(e){console.warn('crew win',e)}return}   // 開場前分兩幀先算好鏡頭與機砲甩動，過場第一幀不卡
  if(P.rec&&!P.fired){P.fired=1;SPH.pend=null;try{P.done(P.rec)}catch(e){console.warn('sph done',e)}}}
// ---------- 3) 剪輯時間軸 ----------
const SPHKEY={crackStart:1,split:1,breakDone:1,mag:1};
function sphEdit(rec,short,lim){const n=rec.n,dt=rec.dt,K=rec.K,nb=rec.nbMax,G=rec.G,sp=new Float32Array(n),act=new Float32Array(n);
  for(let f=0;f<n;f++){let w=0,v=0;for(let id=0;id<rec.nb;id++){const B=rec.bodies[id];if(!B||B.kind==='turret'||!YPH.alive(rec,id,f*dt))continue;const o=(f*nb+id)*8;w=Math.max(w,Math.hypot(K[o+3],K[o+4],K[o+5])*57.3);v=Math.max(v,Math.abs(K[o+1]))}act[f]=Math.max(w/1.5,v/.8)}
  const evs=rec.ev,near=(f,types,a,b)=>evs.some(e=>types[e.type]&&f*dt>=e.t-a&&f*dt<=e.t+b);
  const KEY=SPHKEY,DYN={impact:1,splash:1,capsize:1,vertical:1,turretOff:1,keelBlast:1,hit:1,bridgeOff:1,funnelOff:1,submerged:1,lightsOut:1,airJet:0};
  let r90=-1,r120=-1;for(let f=0;f<n;f++){const r=Math.abs(G[f*6]);if(r90<0&&r>=90)r90=f;if(r120<0&&r>=120)r120=f}
  const CW=short?[]:CREW.windows(rec);   // 船員近景片段（1 倍速，不快轉）
  const slow=r90>=0&&r120>r90?Math.max(.35,Math.min(1,(r120-r90)*dt/9)):1;   // 翻覆 90°→120° 至少約 9 s 畫面
  for(let f=0;f<n;f++){let s=8;if(act[f]>1||near(f,DYN,1.5,2.5))s=1;if(r90>=0&&f>=r90&&f<=r120)s=Math.min(s,slow);if(CW.some(w=>f*dt>=w.t0-.2&&f*dt<=w.t1+.2))s=Math.min(s,1);if(near(f,KEY,.7,2.2))s=.45;sp[f]=s}
  // 合併成段（最短 1 s）
  let segs=[];for(let f=0;f<n-1;){let g=f+1;while(g<n-1&&sp[g]===sp[f])g++;segs.push({r0:f*dt,r1:g*dt,sp:sp[f],cut:0,cap:''});f=g}
  for(let i=1;i<segs.length;i++){const s=segs[i];if(s.r1-s.r0<1&&s.sp>segs[i-1].sp){segs[i-1].r1=s.r1;segs.splice(i,1);i--}}
  // 停電片段保證保留（1 倍）
  const lo=evs.find(e=>e.type==='lightsOut');
  const dur=()=>segs.reduce((a,s)=>a+(s.r1-s.r0)/s.sp,0);
  let lo2=short?25:60,hi2=short?35:CW.length?122:100;if(lim){lo2=lim[0];hi2=lim[1]}
  if(short){// 精簡版：以最重要事件為中心的窗口＋開場 2 s
    const pri=['mag','breakDone','split','crackStart','capsize','vertical','submerged'];let ke=null;for(const p of pri){ke=evs.find(e=>e.type===p);if(ke)break}const kt=ke?ke.t:rec.dur*.6;
    let a=Math.max(2.5,kt-9),b=Math.min(rec.dur,kt+16);const keep=[[0,2],[a,b]];if(lo&&lo.t>2&&(lo.t<a||lo.t>b))keep.push([lo.t-.8,lo.t+1.2]);keep.sort((x,y)=>x[0]-y[0]);
    const nseg=[];for(const s of segs)for(const k of keep){const r0=Math.max(s.r0,k[0]),r1=Math.min(s.r1,k[1]);if(r1-r0>.05)nseg.push({r0,r1,sp:k[0]===0?Math.min(s.sp,1):Math.min(s.sp,2.5),cut:0,cap:''})}segs=nseg;
    for(let i=1;i<segs.length;i++)if(segs[i].r0>segs[i-1].r1+.2)segs[i].cut=1;
    for(let g=0;g<12&&dur()>hi2;g++){const last=segs[segs.length-1];last.r1=Math.max(last.r0+.5,last.r1-(dur()-hi2+.5)*last.sp)}
    for(let g=0;g<8&&dur()<lo2;g++){const last=segs[segs.length-1];last.r1=Math.min(rec.dur,last.r1+(lo2-dur()+.5)*last.sp);if(last.r1>=rec.dur)break}
    for(const s of segs)if(dur()<lo2&&s.sp>1)s.sp=1;
    for(let g=0;g<8&&dur()<lo2;g++){const s1=segs[1]||segs[0];const prev=segs[0]===s1?0:segs[0].r1+.5;const nr=Math.max(prev,s1.r0-(lo2-dur()+.5)*s1.sp);if(nr>=s1.r0-1e-3)break;s1.r0=nr;if(segs[0]!==s1&&s1.r0<=segs[0].r1+.6){segs[0].r1=s1.r0;s1.cut=0}}
    for(let g=0;g<12&&dur()>hi2;g++){const last=segs[segs.length-1];last.r1=Math.max(last.r0+.5,last.r1-(dur()-hi2+.3)*last.sp)}}
  else{// 完整版：太長 → 最長的快轉段改跳剪（頭尾各留 0.8 s）；太短 → 快轉變慢
    for(let g=0;g<40&&dur()>hi2-4;g++){let bi=-1,bl=0;for(let i=0;i<segs.length;i++){const s=segs[i];if(s.sp>=8&&!s.skip&&s.r1-s.r0>4&&!(lo&&lo.t>=s.r0&&lo.t<=s.r1)&&s.r1-s.r0>bl){bl=s.r1-s.r0;bi=i}}if(bi<0)break;
      const s=segs[bi],a={r0:s.r0,r1:s.r0+.8,sp:s.sp,cut:s.cut,cap:s.cap},c={r0:s.r1-.8,r1:s.r1,sp:s.sp,cut:1,cap:'',skip:1};segs.splice(bi,1,a,c)}
    for(const s of segs)if(s.sp>=8&&dur()<lo2)s.sp=4;for(const s of segs)if(s.sp>=4&&dur()<lo2)s.sp=2;for(const s of segs)if(s.sp>=2&&dur()<lo2)s.sp=1.2;for(const s of segs)if(s.sp>1&&dur()<lo2)s.sp=1;
    if(CW.length)for(let g=0;g<24&&dur()>hi2;g++){// 還太長：沒有關鍵事件、也不是船員鏡頭的長段改跳剪
      let bi=-1,bl=4.5;for(let i=0;i<segs.length;i++){const s=segs[i],L=(s.r1-s.r0)/s.sp;if(L<=bl||s.sp<1||CW.some(w=>w.t1>s.r0+1&&w.t0<s.r1-1)||near((s.r0+s.r1)/2/dt,KEY,(s.r1-s.r0)/2+1,(s.r1-s.r0)/2+1)||(lo&&lo.t>=s.r0&&lo.t<=s.r1))continue;bl=L;bi=i}if(bi<0)break;
      const s=segs[bi],h=Math.max(1,Math.min(bl/2-.4,(bl-(dur()-hi2))/2))*s.sp;segs.splice(bi,1,{r0:s.r0,r1:s.r0+h,sp:s.sp,cut:s.cut,cap:s.cap},{r0:s.r1-h,r1:s.r1,sp:s.sp,cut:1,cap:''})}
    for(let g=0;g<20&&dur()>hi2;g++){const last=segs[segs.length-1];if(last.r1-last.r0>1.5)last.r1-=Math.min(last.r1-last.r0-1,(dur()-hi2)*last.sp);else segs.pop()}}
  // 跳剪字幕「約 N 分鐘後」（進水時鐘）
  const tfAt=r=>{YPH.glob(rec,r,_spG);return _spG[4]};for(let i=1;i<segs.length;i++){const s=segs[i];if(!s.cut)continue;const m=(tfAt(s.r0)-tfAt(segs[i-1].r1))/60;s.cap=m>=1.5?'約 '+Math.round(m)+' 分鐘後':m>=.25?'片刻之後':'';}
  let t=0;for(const s of segs){s.f0=t;t+=(s.r1-s.r0)/s.sp;s.f1=t}
  const E={segs,dur:t,short:!!short,
    map(f){const S=segs;if(f<=0)return S[0].r0;for(const s of S)if(f<=s.f1)return s.r0+(f-s.f0)*s.sp;return S[S.length-1].r1},
    inv(r){for(const s of segs)if(r<=s.r1+1e-6)return r<s.r0?s.f0:s.f0+(r-s.r0)/s.sp;return t},
    speed(f){for(const s of segs)if(f<=s.f1)return s.sp;return 1},
    cutAt(f0,f1){for(const s of segs)if(s.cut&&s.f0>f0&&s.f0<=f1)return s;return null}};
  return E}
// ---------- 4) 畫面：剛體 → 模型 ----------
const SPHR={g:null,wr:null,segN:{},groups:[],turN:{},capM:null,mode:''},SPHM=new WeakMap();   // 殘骸段的原父節點／原矩陣／船座標矩陣（不放 userData：clone 會 JSON 化）
function sphCapMat(){if(SPHR.capM)return SPHR.capM;const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle='#16110d';x.fillRect(0,0,128,128);
  for(let i=0;i<500;i++){x.fillStyle=`rgba(${50+Math.random()*60|0},${30+Math.random()*30|0},${20+Math.random()*16|0},${.2+Math.random()*.5})`;x.fillRect(Math.random()*128,Math.random()*128,1+Math.random()*7,1+Math.random()*4)}
  x.strokeStyle='rgba(140,128,112,.7)';for(let y=10;y<128;y+=14+Math.random()*6){x.beginPath();x.moveTo(0,y);x.lineTo(128,y+(Math.random()-.5)*4);x.stroke()}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;SPHR.capM=new THREE.MeshStandardMaterial({map:t,roughness:.95,metalness:.25,side:THREE.DoubleSide,emissive:0xff4a10,emissiveIntensity:0});return SPHR.capM}
// 斷面蓋板：該站剖面（鋸齒外緣）＋外緣撕裂翻捲的鋼板條
function sphCapGeo(z,dir,seed,open){const P=SPY.stp(z,[0,0,0,0,0,0,0]),K=P[4],Yd=P[3],N=18,pts=[];let s=seed*9301+49297;const R=()=>(s=(s*16807)%2147483647)/2147483647;
  for(let i=0;i<=N;i++){const y=K+(Yd-K)*i/N;pts.push([Math.max(.3,SPY.hb(z,y))*(1+(R()-.5)*.05),y])}
  const pos=[],uv=[],idx=[];const add=(x,y,zz)=>{pos.push(x,y,zz);uv.push(x/12,y/12);return pos.length/3-1};const c0=add(0,(K+Yd)/2,z);const rim=[];
  for(let i=0;i<=N;i++)rim.push(add(pts[i][0],pts[i][1]+(R()-.5)*.4,z+(R()-.5)*1.2*dir));for(let i=N;i>=0;i--)rim.push(add(-pts[i][0],pts[i][1]+(R()-.5)*.4,z+(R()-.5)*1.2*dir));
  if(!open)for(let i=0;i<rim.length;i++){const a=rim[i],b=rim[(i+1)%rim.length];idx.push(c0,a,b)}
  // 翻捲鋼板條（往外、往斷口方向彎）
  for(let k=0;k<(open?34:14);k++){const i=R()*(rim.length-1)|0,a=rim[i],ax=pos[a*3],ay=pos[a*3+1],out=Math.sign(ax)||1,L=(1.5+R()*3)*(open?.45:1),w=(.6+R()*1.2)*(open?.6:1),bend=.4+R()*.8;
    const p0=add(ax,ay,z),p1=add(ax,ay+w,z),p2=add(ax+out*L*.5,ay+w*.6,z+dir*L*bend),p3=add(ax+out*L*.5,ay-w*.2,z+dir*L*bend*.8);idx.push(p0,p1,p2,p0,p2,p3)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g}
// 遊戲模型複本＋剖切（殘骸沒載好時用；也用在非預切面的段）
function sphClone(src,planes){const g=src.clone(true);g.traverse(m=>{if(m.isMesh||m.isLine){if(!m.userData.spm){m.material=Array.isArray(m.material)?m.material.map(x=>sphClipMat(x,planes)):sphClipMat(m.material,planes)}m.castShadow=false}});return g}
function sphClipMat(m,planes){const c=m.clone();c.clippingPlanes=planes;c.clipShadows=false;if(m.onBeforeCompile&&m.userData&&m.userData.glassW){c.onBeforeCompile=m.onBeforeCompile;c.customProgramCacheKey=m.customProgramCacheKey}return c}
function sphRenderReset(){const R=SPHR;R.lvF=-99;R.lvK='';if(R.g){scene.remove(R.g);R.g.traverse(o=>{if(o.userData.sphOwn&&o.material){const ms=Array.isArray(o.material)?o.material:[o.material];for(const m of ms)if(m!==SPHR.capM)m.dispose()}})}
  if(R.wr){for(const k in R.segN){const n=R.segN[k],mm=SPHM.get(n);if(mm){mm.par.add(n);n.matrix.copy(mm.m0);mm.used=0}n.matrixAutoUpdate=true;n.matrix.decompose(n.position,n.quaternion,n.scale);n.visible=true}
    R.wr.traverse(o=>{if(o.userData.wkHide)o.visible=false;if(o.userData.breach)o.visible=true;if(/^(T[123]|S[12])$/.test(o.name))o.visible=true})}
  R.g=null;R.groups=[];R.segN={};R.mode='';R.key=''}
// 依錄製中的剛體建畫面群組（剛體組成改變時重建）
function sphRenderBuild(S,rec,ids){const R=SPHR;sphRenderReset();R.g=new THREE.Group();R.g.name='sphBodies';scene.add(R.g);renderer.localClippingEnabled=true;
  const cv=S.kind!=='bb',HL=SPH.hull.L/2-.6,wr=cv?null:YWK.sc;R.wr=wr;R.mode=wr?'wreck':'clip';const src=S.lods&&S.lods[0]?S.lods[0]:S.mesh||S.tilt;
  if(wr){wr.updateMatrixWorld(true);const inv=_spm.copy(wr.matrixWorld).invert();for(const s of ['A','B1','B2','B3','C','D']){const n=wr.getObjectByName('wreck_'+s);if(!n)continue;let m=SPHM.get(n);if(!m){m={m0:n.matrix.clone(),par:n.parent,ship:null,used:0};SPHM.set(n,m)}m.ship=new THREE.Matrix4().multiplyMatrices(inv,n.matrixWorld);R.segN[s]=n}}
  for(const id of ids){const B=rec.bodies[id],G={id,B,g:new THREE.Group(),planes:[],lp:[],caps:[]};G.g.matrixAutoUpdate=false;R.g.add(G.g);R.groups.push(G);
    if(B.kind==='turret'){const tn=sphTurNode(S,B.name);if(tn){const c=tn.clone(true);c.userData.sphOwn=1;tn.updateWorldMatrix(true,false);_spm.copy(S.tilt.matrixWorld).invert().multiply(tn.matrixWorld);c.matrixAutoUpdate=false;c.matrix.copy(_spm);G.g.add(c)}continue}
    const free0=!SPY.CUTS.some(c=>Math.abs(c-B.z0)<.01)&&B.z0>-HL,free1=!SPY.CUTS.some(c=>Math.abs(c-B.z1)<.01)&&B.z1<HL;
    // 剖切面（船座標）：保留 z0<z<z1
    if(B.z0>-HL){const p=new THREE.Plane(V3(0,0,1),-B.z0);G.lp.push(p);G.planes.push(new THREE.Plane())}
    if(B.z1<HL){const p=new THREE.Plane(V3(0,0,-1),B.z1);G.lp.push(p);G.planes.push(new THREE.Plane())}
    if(wr){for(const s of B.segs){const n=R.segN[s];if(!n)continue;const segZ=SPY.SEGS.find(x=>x[0]===s),full=segZ[1]>=B.z0-.01&&segZ[2]<=B.z1+.01;
        const mm=SPHM.get(n);if(full&&!mm.used){mm.used=1;G.g.add(n);n.matrixAutoUpdate=false;n.matrix.copy(mm.ship);n.traverse(o=>{if(/_tear$/.test(o.name))o.visible=true})}
        else{const c=sphClone(n,G.planes);c.userData.sphOwn=1;c.matrixAutoUpdate=false;c.matrix.copy(mm.ship);G.g.add(c)}}}
    else{const c=sphClone(src,G.planes);c.userData.sphOwn=1;c.matrixAutoUpdate=false;if(S.kind!=='cv'){src.updateMatrix();c.matrix.copy(src.matrix)}else c.matrix.identity();if(cv){const L=[];c.traverse(o=>{if(o.isInstancedMesh)L.push(o);else if(o.isMesh&&o.material&&!Array.isArray(o.material))CVI.jag(o.material,G)});for(const o of L)o.parent.remove(o);c.visible=true;G.g.add(CVI.make(G,S.kind==='dd'&&!S.cargo?DDI.cfg():S.kind==='cv'?null:SHI.cfg(sphK(S))))}G.g.add(c)}
    for(const [z,dir,on] of [[B.z0,1,B.z0>-HL&&(free0||!wr)],[B.z1,-1,B.z1<HL&&(free1||!wr)]])if(on){const m=new THREE.Mesh(sphCapGeo(z,dir,id*7+(dir>0?1:2),cv),sphCapMat());m.userData.sphOwn=1;G.g.add(m);G.caps.push(m)}}
  for(const k in R.segN){const mm=SPHM.get(R.segN[k]);if(mm)mm.used=0}
  // 已脫落的砲塔：在各段上隱藏
  R.key=ids.join(',')}
function sphTurNode(S,id){const z=S.zones&&S.zones.find(q=>q.id===id);if(z&&z.node)return z.node;let f=null;S.tilt.traverse(o=>{if(!f&&o.name===id)f=o});return f}
function sphHideTur(root,ids){root.traverse(o=>{if(/^(T[123]|S[12])$/.test(o.name))o.visible=!ids.includes(o.name)})}
// ---------- 5) 播放用的 SINKS.bb ----------
const SPHDEF={
  plan(S,why){return S.sphPlan},   // 由 sphPlay 組好
  pose(S,P,t){sphUse(S);const rec=P.rec,r=P.edit.map(t);SPH.t=r;SPH.active=true;const base=P.base,ids=[];for(let id=0;id<rec.nb;id++)if(YPH.alive(rec,id,r))ids.push(id);
    const intact=ids.length===1&&rec.bodies[ids[0]].name==='hull',off=[];for(let id=0;id<rec.nb;id++){const B=rec.bodies[id];if(B.kind==='turret'&&r>=B.t0)off.push(B.name)}
    // 主體焦點
    let best=-1,bm=-1;for(const id of ids){const B=rec.bodies[id];if(B.kind==='turret')continue;const w=B.z1-B.z0;if(w>bm){bm=w;best=id}}
    const offK=off.join(',');if(intact){SPHR.key&&sphRenderReset();YPH.sample(rec,ids[0],r,_spF);_spm.fromArray(_spF).premultiply(base);sphApplyShip(S,_spm);S.root.visible=true;if(P.offK!==offK){P.offK=offK;sphHideTur(S.tilt,off)}}
    else{const key=ids.join(',');if(SPHR.key!==key||(SPHR.mode==='clip'&&YWK.sc&&S===YM.bb))sphRenderBuild(S,rec,ids);S.root.visible=false;
      for(const G of SPHR.groups){YPH.sample(rec,G.id,r,_spF);G.g.matrix.fromArray(_spF).premultiply(base);G.g.matrixWorldNeedsUpdate=true;G.g.updateMatrixWorld(true);for(let i=0;i<G.lp.length;i++)G.planes[i].copy(G.lp[i]).applyMatrix4(G.g.matrixWorld);
        if(G.B.kind!=='turret'){if(G.offK!==offK){G.offK=offK;G.g.traverse(o=>{if(/^(T[123]|S[12])$/.test(o.name))o.visible=!off.includes(o.name)})}const e=(S.kind!=='bb'?.012:1.6)*Math.exp(-(r-G.B.t0)/14);for(const c of G.caps)c.material.emissiveIntensity=e}}
      if(best>=0){YPH.sample(rec,best,r,_spF);_spm.fromArray(_spF).premultiply(base);_spv.setFromMatrixPosition(_spm);S.root.position.set(_spv.x,0,_spv.z)}}
    if(S.kind!=='bb')CVI.frame(S,P,r,intact);
    CREW.guns(S,P,r,intact);
    SPH.main=best;YPH.glob(rec,r,_spG);const lt=_spG[5]>.5?1:0;if(P.lamp!==lt){P.lamp=lt;if(S===YM.bb&&typeof ymLamp==='function')ymLamp(lt?P.lamp0:0)}
    if(SPHR.wr&&rec.fl&&SPHR.groups.length){const f=Math.min(rec.n-1,Math.round(r/rec.dt));if(Math.abs(f-(SPHR.lvF??-99))>=3||SPHR.lvK!==SPHR.key){SPHR.lvF=f;SPHR.lvK=SPHR.key;const lv=SPHR.lv||(SPHR.lv=new Array(24));lv.fill(-99);sphZoneLv(rec,f,lv);ymWreckWater(SPHR.wr,lv)}}},
  events(S,P){const rec=P.rec,E=[];for(const e of rec.ev){const t=Math.max(0,P.edit.inv(e.t));E.push({t,fn:()=>sphEv(S,P,e)})}if(rec.crew)for(const q of rec.crew.sp)E.push({t:Math.max(0,P.edit.inv(q[0])),fn:()=>CREW.splash1(P,q)});if(rec.gun&&rec.gun.n)for(const h of rec.gun.hit)if(h[1]<3)E.push({t:Math.max(0,P.edit.inv(h[0])),fn:()=>CREW.clang(S,P,h)});if(S.kind!=='bb')sphMod(S).events(S,P,E);return E},
  fx(S,P,t,dt,scrub){const ctx=sphCtx(S,P,t,dt,scrub);if(dt===0&&scrub){if(window.SINK_FX&&SINK_FX.reset)try{SINK_FX.reset()}catch(e){console.warn(e)}P.lamp=-1;P.lastR=ctx.t}
    if(window.SINK_FX&&SINK_FX.frame)try{SINK_FX.frame(ctx,ctx.t,ctx.dt)}catch(e){console.warn('SINK_FX.frame',e)}if(S.kind!=='bb')CVI.fx(S,P,t,dt);sphCaption(P,t)},
  cams(S,P){return sphCams(S,P)},
  end(S,P){if(S===YM.bb&&YM.st&&!VW.on&&P.how)YM.st.how=P.how;SPH.active=false;CREW.gunsReset(S,P);sphRenderReset();sphCaption(null);if(S.kind!=='bb')CVI.end(S,P);else if(typeof ymLamp==='function')ymLamp(P.lamp0);if(window.SINK_FX&&SINK_FX.reset)try{SINK_FX.reset()}catch(e){}S.root.visible=false}};
// 船（未斷）：把矩陣拆成 ymXf 用的 hd／pitch／roll／sinkY（Euler YXZ），skXf 重建出同一個矩陣
function sphApplyShip(S,M){_spv.setFromMatrixPosition(M);_spq.setFromRotationMatrix(M);_spe.setFromQuaternion(_spq,'YXZ');S.hd=_spe.y;S.pitch=_spe.x;S.roll=-_spe.z;S.sinkY=-_spv.y;S.sinkZ=0;S.root.position.set(_spv.x,0,_spv.z);if(S.u){S.bx=_spv.x;S.bz=_spv.z}}
const SPHZN=['B1','B2','B3P','B3S','M1','M2','VFP','VFS','BOP','BIP','BIS','BOS','EOP','EIP','EIS','EOS','VAP','VAS','M3','A1P','A1S','A2','UP','US'];
// 艙水量 → 殘骸 24 區內部水面（船座標 y；依填充比例，近似）
function sphZoneLv(rec,f,lv){if(!rec.zmap){const C=SPY.model().C;rec.zmap=rec.comp.map(id=>{const base=id.replace(/b$/,''),c=C.find(q=>q.id===base);if(!c)return null;const zi=SPHZN.indexOf(c.zn);return zi<0?null:[zi,c.cap*1.025,c.y0,c.y1]})}
  const NC=rec.comp.length,w=new Float32Array(24),cp=new Float32Array(24),y0=new Float32Array(24),y1=new Float32Array(24);
  for(let j=0;j<NC;j++){const m=rec.zmap[j];if(!m)continue;w[m[0]]+=rec.fl[f*NC+j];cp[m[0]]+=m[1];y0[m[0]]=m[2];y1[m[0]]=m[3]}
  for(let i=0;i<24;i++)if(cp[i]>0&&w[i]>1)lv[i]=y0[i]+(y1[i]-y0[i])*Math.min(1,w[i]/cp[i]);return true}
function sphCtx(S,P,t,dt,scrub){const C=P.ctx||(P.ctx={S,rec:P.rec,t:0,dt:0,speed:1,cut:false,scrub:false,bodies:[],surf:new Float32Array(P.rec.NS*8),NS:P.rec.NS,stZ:SPH.stZ,stDz:SPH.stDz,tf:0,q:LOOK.q,ctr:V3(),lights:1});
  const r=P.edit.map(t),pr=P.lastR??r;C.t=r;C.dt=Math.max(0,r-pr);C.speed=P.edit.speed(t);C.cut=!!P.edit.cutAt(t-Math.max(dt,1e-3),t);if(C.cut)C.dt=0;C.scrub=!!SINKCIN.rep||!!scrub;P.lastR=r;
  C.bodies=SPH.bodies();SPH.surf(C.surf);YPH.glob(P.rec,r,_spG);C.tf=_spG[4];C.lights=_spG[5];C.ctr.copy(SINKCIN.ctr);C.q=LOOK.q;return C}
// 物理座標 → 世界
function sphW(P,p,o){return o.set(p[0],p[1],p[2]).applyMatrix4(P.base)}
SPH.bodies=function(){const C=SINKCIN,P=C.P;if(!P||!P.rec)return [];const rec=P.rec,r=SPH.t,out=P.bodyOut||(P.bodyOut=[]);let n=0;
  for(let id=0;id<rec.nb;id++){if(!YPH.alive(rec,id,r))continue;const B=rec.bodies[id],o=out[n]||(out[n]={id:0,name:'',kind:'',segs:[],z0:0,z1:0,M:new THREE.Matrix4(),cg:V3(),v:V3(),w:V3(),V:0,dVdt:0,sub:0,alive:true});
    o.id=id;o.name=B.name;o.kind=B.kind;o.segs=B.segs;o.z0=B.z0;o.z1=B.z1;YPH.sample(rec,id,r,_spF);o.M.fromArray(_spF).premultiply(P.base);o.cg.set(B.gc[0],B.gc[1],B.gc[2]).applyMatrix4(o.M);YPH.kin(rec,id,r,_spK);
    o.v.set(_spK[0],_spK[1],_spK[2]).applyMatrix3(P.base3);o.w.set(_spK[3],_spK[4],_spK[5]).applyMatrix3(P.base3);o.V=_spK[6];o.dVdt=_spK[7];o.sub=B.kind==='turret'?1:Math.min(1,_spK[6]/Math.max(1,(B.z1-B.z0)*500));o.alive=true;n++}out.length=n;return out};
SPH.surf=function(out){const P=SINKCIN.P;out=out||new Float32Array(SPH.NS*8);if(!P||!P.rec)return out;YPH.surf(P.rec,SPH.t,out);const M=P.base.elements;
  for(let i=0;i<SPH.NS;i++){const o=i*8;for(const k of [0,3]){const x=out[o+k];if(x!==x)continue;const y=out[o+k+1],z=out[o+k+2];out[o+k]=M[0]*x+M[4]*y+M[8]*z+M[12];out[o+k+1]=M[1]*x+M[5]*y+M[9]*z+M[13];out[o+k+2]=M[2]*x+M[6]*y+M[10]*z+M[14]}}return out};
SPH.waterH=function(x,z){return 0};
// 事件：轉成世界座標交給 R2；沒有 R2 時簡易特效
const sphMod=S=>S.kind==='cv'?CVI:S.kind==='dd'&&!S.cargo?DDI:SHI;
function sphEv(S,P,e){const w=Object.assign({},e);if(sphS(S)&&S.kind!=='cvn'){const k=S.kind==='boat'?.3:1;if(w.r&&(e.type!=='hit'||k<1))w.r*=.55*k;if(w.rate)w.rate*=.4*k;if(k<1){if(/^(bridgeOff|funnelOff|airJet|impact|splash|drain|bottom)$/.test(e.type))return;if(w.E)w.E*=.12;if(e.type==='submerged')w.r=3}}if(e.p)w.p=sphW(P,e.p,V3()).toArray();if(S.kind!=='bb'&&e.type==='mag'){S.kind==='cv'?CVI.gas(S,P,e):sphMod(S).mag(S,P,e);return}if(e.v&&Array.isArray(e.v))w.v=_spv.set(e.v[0],e.v[1],e.v[2]).applyMatrix3(P.base3).toArray();
  if(window.SINK_FX&&SINK_FX.ev){try{SINK_FX.ev(w,P.ctx||sphCtx(S,P,SINKCIN.t,0,false))}catch(er){console.warn('SINK_FX.ev',er)}return}
  if(SINKCIN.rep)return;const p=w.p?V3(w.p[0],w.p[1],w.p[2]):null;if(!p)return;
  if(e.type==='mag'){boom(p.clone().setY(Math.max(5,p.y)),160);debris(p,null,40,90);splash(p.clone().setY(0),140);beepBoom(400,cam.position.distanceTo(p))}
  else if(e.type==='hit'||e.type==='keelBlast'){boom(p.clone().setY(Math.max(2,p.y)),e.type==='keelBlast'?60:26);if(p.y<2)splash(p.clone().setY(0),e.type==='keelBlast'?90:40)}
  else if(e.type==='impact'||e.type==='splash'){splash(p.clone().setY(0),Math.min(140,e.r||30))}
  else if(e.type==='turretOff'||e.type==='bridgeOff'||e.type==='funnelOff'){if(p.y>-2)splash(p.clone().setY(0),30)}
  else if(e.type==='airJet'&&e.under&&p.y>-40){for(let i=0;i<6;i++)puff(_spv2.set(p.x+gauss()*4,.6,p.z+gauss()*4),_spv3.set(gauss(),3+Math.random()*3,gauss()),2.5,3,12,.7,0xeef4f6,PUFF.K)}}
// 字幕（跳剪「約 N 分鐘後」、事件、史實時鐘）
let SPHCAP=null;
function sphCaption(P,t){if(!SPHCAP){SPHCAP=document.createElement('div');SPHCAP.id='sphCap';SPHCAP.style.cssText='position:fixed;left:50%;bottom:22%;transform:translateX(-50%);color:#f4efe2;font:600 15px/1.4 system-ui,sans-serif;text-shadow:0 1px 3px #000,0 0 8px #000;pointer-events:none;z-index:40;text-align:center;white-space:nowrap;transition:opacity .4s;opacity:0';document.body.appendChild(SPHCAP)}
  if(!P){SPHCAP.style.opacity=0;return}let s='';for(const c of P.caps)if(t>=c[0]&&t<c[0]+c[2])s=c[1];if(SPHCAP.textContent!==s)SPHCAP.textContent=s;SPHCAP.style.opacity=s?1:0}
const sphMagN=id=>({AV:'',AG:'',M1:'',M2:''}[id]!==undefined&&SPY!==YPH||id[0]!=='M'?'':'（'+id.replace('M','')+'番）');
const SPHMN={cvn:{R1:'航空燃料誘爆',A1:'航空燃料誘爆'},ddg:{M1:'前部垂直發射區誘爆',M2:'後部垂直發射區誘爆'},cg:{C2:'貨艙彈藥誘爆',C3:'貨艙誘爆'},pb:{EO1:'油箱爆炸'},cv:{AV:'航空燃料誘爆',AG:'航空燃料誘爆'},dd:{BO2:'艦上魚雷誘爆'}},sphMN=id=>(SPHMN[sphK(SPH.S)]||{})[id]||'彈藥庫殉爆';
const SPHCAPN={crackStart:'船體開始斷裂',split:'艦體分段',breakDone:'艦體撕裂分離',mag:'彈藥庫殉爆',capsize:'翻覆',lightsOut:'全艦停電',vertical:'艦體直立',submerged:'沒入海中',keelBlast:'龍骨下水中爆炸'};
function sphCaps(rec,E,clock){const caps=[];const fmt=tf=>{if(!clock)return '';const m=clock[0]*60+clock[1]+tf/60;return Math.floor(m/60)+':'+String(Math.floor(m%60)).padStart(2,'0')+'　'};
  for(const s of E.segs)if(s.cap)caps.push([s.f0,s.cap,2.6]);const seen={};
  for(const e of rec.ev){const n=SPHCAPN[e.type];if(!n||seen[e.type]&&e.type!=='mag')continue;const B=rec.bodies[e.b];if(B&&B.z1-B.z0<40*SPH.sm&&/capsize|vertical|submerged/.test(e.type))continue;seen[e.type]=1;const t=E.inv(e.t);if(caps.some(c=>Math.abs(c[0]-t)<2.4))continue;caps.push([t+.2,fmt(e.tf)+(e.type==='mag'?sphMN(e.id):n)+(e.type==='mag'?sphMagN(e.id):''),3])}
  return caps.sort((a,b)=>a[0]-b[0])}
// ---------- 6) 導演鏡頭 ----------
function sphCams(S,P){const rec=P.rec,E=P.edit,o={p:V3(),l:V3(),fov:40},D=P.dur;
  const st=(t)=>{const r=E.map(t),id=SPH.main>=0?SPH.main:0;YPH.sample(rec,Math.min(id,rec.nb-1),r,_spF);_spm2.fromArray(_spF).premultiply(P.base);const B=rec.bodies[id]||rec.bodies[0];_spv.set(B.gc[0],B.gc[1],B.gc[2]).applyMatrix4(_spm2);return _spv};
  const F=V3(-Math.sin(P.hd0),0,-Math.cos(P.hd0)),Sd=V3(Math.cos(P.hd0),0,-Math.sin(P.hd0)),side=P.camSide;
  const kf=sphT(S).kf||1,foc=t=>{const c=st(t);o.l.set(c.x,Math.max(4*kf,c.y*.5+6*kf),c.z);return o.l};
  const pt=(t,lp,aft)=>{const r=E.map(t);let best=-1;for(let id=0;id<rec.nb;id++){const B=rec.bodies[id];if(B.kind!=='turret'&&YPH.alive(rec,id,r)&&lp[2]>=B.z0-1&&lp[2]<=B.z1+1){best=id;break}}if(best<0)return null;YPH.sample(rec,best,r,_spF);_spm2.fromArray(_spF).premultiply(P.base);return _spv2.set(lp[0],lp[1],lp[2]).applyMatrix4(_spm2)};
  // 航母：斷開後對準露在水面上的那個斷口（看進機庫）
  const cu=sphT(S).cu,cvCut=t=>{const r=E.map(t),z=P.cutZ;if(z==null)return null;let b=-1,by=-99;for(let id=1;id<rec.nb;id++){const B=rec.bodies[id];if(B.kind==='turret'||!YPH.alive(rec,id,r)||Math.abs(B.z0-z)>.1&&Math.abs(B.z1-z)>.1)continue;YPH.sample(rec,id,r,_spF);const y=_spF[5]*cu[0]+_spF[9]*z+_spF[13];if(y>by){by=y;b=id}}if(b<0||by<cu[1])return null;
    const B=rec.bodies[b],d=Math.abs(B.z0-z)<.1?-1:1;YPH.sample(rec,b,r,_spF);_spm2.fromArray(_spF).premultiply(P.base);const u=clamp((r-B.t0)/40,0,1);o.l.set(0,cu[2],z-d*cu[3]).applyMatrix4(_spm2);_spv3.set(side*lerp(cu[4],cu[5],u),0,z+d*lerp(cu[6],cu[7],u)).applyMatrix4(_spm2);o.p.set(_spv3.x,Math.max(cu[8],o.l.y+lerp(cu[10],cu[11],u)),_spv3.z);o.l.y=Math.max(o.l.y,cu[9]);o.fov=lerp(48,44,u);return o};
  const kd=sphT(S).kd,kc=sphT(S).kc||1,T={
    '遠景全景':t=>{const l=foc(t);o.p.copy(l).addScaledVector(F,-220*kd).addScaledVector(Sd,side*700*kd);o.p.y=120*kd;o.fov=38;return o},
    '低角海面長焦':t=>{const l=foc(t);o.p.copy(l).addScaledVector(Sd,side*1500*kd).addScaledVector(F,-300*kd);o.p.y=3.2;l.y=Math.max(l.y*(kc<1?.5:1),12*kc);o.fov=15;return o},
    '斷口特寫':t=>{if(S.kind!=='bb'){const q=cvCut(t);if(q)return q}const z=P.cutZ??-11,q=pt(t,[0,2,z]);const l=q?o.l.copy(q):foc(t);l.y=Math.max(l.y,2);o.p.copy(l).addScaledVector(Sd,side*190).addScaledVector(F,-60);o.p.y=Math.max(6,l.y+22);o.fov=38;return o},
    '艉段仰拍':t=>{const q=pt(t,[0,-4*kc,sphT(S).sz])||foc(t);o.l.copy(q);o.l.y=Math.max(o.l.y,2);o.p.copy(o.l).addScaledVector(Sd,side*260*kc).addScaledVector(F,-180*kc);o.p.y=kc<1?2.4:4;o.l.y+=10*kc;o.fov=42;return o},
    '殉爆遠景':t=>{const X=P.magW||foc(t),k=clamp((t-(P.magF??0)+.6)/6,0,1),D=2600,FX=window.__SKFX||window.SKFX;let ct=0,cx=X.x,cz=X.z;   // R2 SKFX.cloudTop()：跟拍蕈狀雲雲頂（錄製時間），沒有時用固定時間表
      if(FX&&FX.cloudTop){try{ct=FX.cloudTop(E.map(t))||0;if(ct>0&&isFinite(FX.cloudTop.x)){cx=FX.cloudTop.x;cz=FX.cloudTop.z}}catch(e){ct=0}}
      o.p.set(cx+Math.sin(P.farA)*D,110,cz+Math.cos(P.farA)*D);if(ct>0){o.l.set(cx,Math.max(40,ct*.55),cz);o.fov=clamp(2*Math.atan2(ct*.6+80,D)*57.3,12,55)}else{o.l.set(X.x,lerp(30,520,k),X.z);o.fov=lerp(12,36,k)}return o},
    '甲板垂直':t=>{const l=foc(t);o.p.copy(l).addScaledVector(Sd,-side*90*kc).addScaledVector(F,-150*kc);o.p.y=Math.max(60*kc,l.y+150*kc);o.fov=46;return o},
    '艦底翻起':t=>{const l=foc(t);o.p.copy(l).addScaledVector(Sd,side*420*kc).addScaledVector(F,-90*kc);o.p.y=kc<1?3:7;l.y=Math.max(l.y,10*kc);o.fov=36;return o},
    '海面油污':t=>{const l=foc(t);l.y=0;o.p.copy(l).addScaledVector(F,-180*kc).addScaledVector(Sd,side*120*kc);o.p.y=520*kc;o.fov=44;return o}};
  T['甲板零戰']=t=>CVI.cam(S,P,t)||T['遠景全景'](t);T['救援']=t=>CREW.epiCam(P,t);for(let k=0;k<CRN.length;k++){const f=CREW.camFn(P,k);T[CRN[k]]=t=>f(t)||T['遠景全景'](t)}
  const SH=P.shots;const dir={name:'導演',fn:(S,P,t)=>{let n=SH[0][1];for(const s of SH)if(t>=s[0])n=s[1];const r=T[n](t);if(!isFinite(r.p.x+r.p.y+r.p.z))r.p.set(o.l.x+400,80,o.l.z);if(r.p.y<1.9)r.p.y=1.9;return r}};
  return [dir].concat(SPHN.concat(P.pkT!=null?['甲板零戰']:[],CREW.windows(rec).length?CRN.filter((n,k)=>CREW.windows(rec).some(w=>w.k===k)).concat(E.d0<1e8?['救援']:[]):[]).map(n=>({name:n,fn:(S,P,t)=>{const r=T[n](t);if(r.p.y<1.9)r.p.y=1.9;return r}})))}
function sphShots(rec,E){const D=E.dur,sh=[],add=(t,n,force)=>{t=clamp(t,0,D);const L=sh[sh.length-1];if(L&&L[1]===n)return;if(L&&t-L[0]<2.2){if(force)L[1]=n;return}sh.push([t,n])};
  const ev=t=>rec.ev.filter(e=>e.type===t).map(e=>E.inv(e.t));add(0,'遠景全景');
  const big=e=>{const B=rec.bodies[e.b];return !B||B.z1-B.z0>=40*SPH.sm};const keys=[];for(const e of rec.ev){if((e.type==='capsize'||e.type==='vertical'||e.type==='submerged')&&!big(e))continue;const f=E.inv(e.t);if(e.type==='crackStart'&&SPY!==YPH&&!rec.ev.some(q=>q.type==='split'&&q.t>=e.t&&q.t<e.t+20))continue;if(e.type==='crackStart'||e.type==='split')keys.push([f-.4,'斷口特寫',1]);else if(e.type==='breakDone')keys.push([f+.6,'艉段仰拍',1]),SPY!==YPH&&keys.push([f+5,'斷口特寫',1],[f+15,'艉段仰拍',0],[f+20,'斷口特寫',0]);else if(e.type==='mag'&&SPY!==YPH)keys.push([f-1.2,'遠景全景',1],[f+4.5,'低角海面長焦',0]);else if(e.type==='mag'&&!keys.some(k=>k[1]==='殉爆遠景'))keys.push([f-.6,'殉爆遠景',1],[f+4.5,'低角海面長焦',0]);
    else if(e.type==='capsize')keys.push([f-3.5,'艦底翻起',0],[f+.3,'甲板垂直',0]);else if(e.type==='vertical')keys.push([f+.3,'艉段仰拍',0]);else if(e.type==='keelBlast')keys.push([f-.3,'低角海面長焦',1])}
  // 翻覆開始（橫傾過 45°）
  for(let f=0;f<rec.n;f++)if(Math.abs(rec.G[f*6])>45){keys.push([E.inv(f*rec.dt),'艦底翻起',0]);break}
  const sub=rec.ev.filter(e=>e.type==='submerged'&&big(e)).map(e=>E.inv(e.t));if(sub.length)keys.push([Math.max(...sub)+1.5,SPH.sm<.2?'低角海面長焦':'海面油污',0]);
  keys.sort((a,b)=>a[0]-b[0]);let alt=0;const fill=['低角海面長焦','遠景全景'];
  for(const k of keys){while(sh.length&&k[0]-sh[sh.length-1][0]>12)add(sh[sh.length-1][0]+9,fill[alt++%2]);add(k[0],k[1],k[2])}
  while(D-sh[sh.length-1][0]>12)add(sh[sh.length-1][0]+9,fill[alt++%2]);return CREW.shots(sh,rec,E,D)}
// ---------- 7) 開始播放 ----------
function sphPlay(S,rec,meta){const tp0=performance.now();meta=meta||{};const short=SINKCIN.mode==='short';const LM=sphT(S).lim,ddG=!!LM&&!VW.on;sphUse(S);const E=sphEdit(rec,short,LM?(short?LM[1]:ddG?LM[0]:LM[2]):null);E.d0=1e9;if(!short&&!ddG&&S.kind!=='boat'&&rec.crew&&rec.crew.tAb<1e8&&rec.ev.some(e=>e.type==='submerged')&&CREW.dd()&&CREW.dd().lods){E.d0=E.dur;E.dur+=11.5}   // 尾聲：驅逐艦救援
 const p0=meta.p0||S.root.position.clone(),hd0=meta.hd0??S.hd;
  sphUse(S);const base=new THREE.Matrix4().makeRotationY(hd0).setPosition(p0.x,0,p0.z),base3=new THREE.Matrix3().setFromMatrix4(base);
  let mr=0;for(let f=0;f<rec.n;f++)if(Math.abs(rec.G[f*6])>Math.abs(mr))mr=rec.G[f*6];
  const mag=rec.ev.find(e=>e.type==='mag'),cut=rec.ev.find(e=>e.type==='split'||e.type==='breakDone');
  const P={def:SPHDEF,rec,edit:E,epi:E.d0<1e8,dur:E.dur,base,base3,hd0,p0:p0.clone(),v0:0,r0:0,y0:0,short:false,samp:[],fires:[],fp:V3(0,2,0),oilT:9e9,oilR:1,oilTau:1,subT:E.dur,kit:null,
    label:meta.label||'物理模擬沉沒',note:(meta.note||'')+(short?'（精簡版）':''),mode:meta.mode||'phys',case:meta.case||'',seed:rec.seed,camSide:mr<0?1:-1,cutZ:cut?cut.z:null,lamp0:YLAMP?YLAMP.k??1:1,lamp:-1,
    magF:mag?E.inv(mag.t):null,magW:mag?sphW({base},mag.p,V3()):null,farA:hd0+Math.PI*.75,hi:E.dur*.5,why:meta.why||'phys',caps:null,shots:null};
  P.caps=sphCaps(rec,E,meta.clock);if(E.d0<1e8){P.caps=P.caps.filter(c=>c[0]<E.d0-1);P.caps.push([E.d0+.4,meta.tail||(meta.clock&&S.kind==='bb'?'沉沒後　冬月、雪風、初霜救起 269 名生還者':'沉沒後　'+(S.us?'護航艦':'驅逐艦')+'救起生還者'),6],[E.d0+7,meta.clock&&S.kind==='bb'?'大和乘員約 3,300 人':'',4])}P.shots=sphShots(rec,E);
  if(S.kind==='cv'){CVI.plan(S,P);CVI.shots(P)}else if(sphS(S))sphMod(S).plan(S,P);
  if(meta.title)P.caps.unshift([0,meta.title,3.2]);
  S.sphPlan=P;S.sinkP=P;S.sinkPlan=P;S.cap=3;S.capT=0;S.alive=false;if(S.wake)S.wake.visible=false;
  {let sg=mr;for(let f=0;f<rec.n;f++)if(Math.abs(rec.G[f*6])>=60){sg=rec.G[f*6];break}P.how=sphHow(rec,sg)}/* 舷別看第一次翻過 60° 的方向；翻過 180° 後正負號會跳 */if(S===YM.bb&&YM.st&&!VW.on)YM.st.how=P.how;P.prepMs=performance.now()-tp0;SINKCIN.play(S,P);P.startMs=performance.now()-tp0;return P}
// 擊沉方式（結算頁）：依錄製結果
function sphHow(rec,mr){const has=t=>rec.ev.some(e=>e.type===t),parts=rec.bodies.filter(b=>b&&b.kind!=='turret'&&b.t1<0).length,mr0=rec.ev.filter(e=>e.type==='mag').map(e=>e.id),mg=mr0.map(q=>q.replace('M',''));const o=[];
  if(has('keelBlast'))o.push('龍骨下爆炸');if(has('capsize'))o.push((mr<0?'左':'右')+'舷翻覆');else if(!mg.length&&!has('split'))o.push('進水沉沒');if(mg.length)o.push(SPY!==YPH?sphMN(mr0[0]):mg[0]+'番彈藥庫殉爆');if(parts>1)o.push('艦體斷成 '+parts+' 段');if(!o.length)o.push('艦體斷裂沉沒');return o.join('・')+'（物理）'}
// 遊戲中沉沒：快照 → 錄製 → 播放（sinkStart 的大和分支）
function sphStart(S,why){if(SPH.pend||SINKCIN.active&&S.kind!=='bb'){if(!SPH.q.some(q=>q[0]===S))SPH.q.push([S,why]);S.cap=3;S.alive=false;return true}if(S.kind==='cv')return sphStartCv(S,why);if(S.kind==='dd')return sphStartDd(S,why);if(S.us||S.u)return sphStartX(S,why);let L=SPH.live;if(!L){L=sphLiveFor(S)||YPH.create({tc:SPH.tcGame,lock3:1,v0:0},[]);SPH.live=L;L.acc=0;L.hold=0;for(const h of S.hits||[])sphHitLive(S,h.w,h.lp)}
  let hits=[];if(why==='mag'){const h=(S.hits||[]).slice().reverse().find(h=>h.zone==='turret'||h.zone==='mag');const z=S.magI?[-50,-27,63][S.magI-1]:h?h.lp.z:-27;hits=[['t',L.S.t+.4,'mag',0,10,z<-38?-48:z<20?-27:63]]}
  const snap=L.snap();for(const b of snap.B)if(b.kind!=='turret')b.V[2]-=(S.spd||0);
  const o={tc:SPH.tcRec,lock3:0,tMax:200,name:'game',seed:(Math.random()*1e6)|0};const meta={p0:S.root.position.clone(),hd0:S.hd,label:why==='mag'?'彈藥庫殉爆・艦體斷裂（物理）':'進水沉沒（物理模擬）',note:'依命中位置以物理計算',why};
  sphLoadWreck();sphRecord(o,hits,snap,rec=>{if(SINKCIN.active&&SINKCIN.S===S)return;if(!YM.on&&!VW.on)return;S.root.visible=true;sphPlay(S,rec,meta)});S.cap=3;S.alive=false;return true}
// 航母：耐久歸零＝航空燃料誘爆（最靠近中彈區的油槽艙）；其餘依即時物理的進水狀態直接續算
function sphStartCv(S,why){let L=S.phL;if(!L){L=sphLiveFor(S)||YPC.create({tc:SPH.tcGame,lock3:1,v0:0},[]);S.phL=L;L.acc=0;L.hold=0;for(const h of S.hits||[])sphHitLive(S,h.w,h.lp)}
  const hits=[];if(why==='avgas'||why==='gas'){let z=0,n=0;for(const h of S.hits||[]){const w=h.w==='gun'?0:h.w==='near'?.4:1;z+=h.lp.z*w;n+=w}z=n?z/n:-1;if(!L.S.magN)hits.push(['t',L.S.t+.8,'mag',0,8,z<8?-74:74]);hits.push(['t',L.S.t+7,'mag',0,8,z<8?74:-74])}
  const snap=L.snap();for(const b of snap.B)if(b.kind!=='turret')b.V[2]-=(S.spd||0);
  const o={tc:SPH.tcRec,lock3:0,tMax:200,name:'game',seed:(Math.random()*1e6)|0,upk:1,leak:.002,bab:28,cf:0,ua:0,upA:.6},meta={p0:S.root.position.clone(),hd0:S.hd,label:S.sh+(hits.length?'　航空燃料誘爆（物理）':'　進水沉沒（物理模擬）'),note:'依命中位置以物理計算',why};
  for(const e of CB.ene)if(e.cv===S&&e.st==='to'&&e.alive){e.alive=false;scene.remove(e.mesh)}
  sphRecord(o,hits,snap,rec=>{if(SINKCIN.active&&SINKCIN.S===S)return;if(!YM.on&&!VW.on)return;S.root.visible=true;sphPlay(S,rec,meta)},S);S.cap=3;S.alive=false;return true}
// 驅逐艦：耐久歸零時，依最後一發與中彈位置決定（舯部魚叉＝炸斷龍骨；艏艉彈藥庫旁＝殉爆；甲板炸彈＝引爆艦上魚雷；其餘＝單舷進水翻覆）
// 快照的隔艙滲漏與舷窗開口是遊戲中的小值（不會自己沉）；要沉時放大到指定值
function sphLoose(St,o){for(const l of St.L)if(Math.abs(l.A-.0025)<1e-6)l.A=.25*o.upk;else if(Math.abs(l.A-.0001)<1e-8)l.A=o.leak;for(const h of St.H)if(h.k==='open')h.A*=o.upA/.5}
const SPHDS=(t,g)=>[['t',t+.2,'near',g,0,-10],['t',t+.7,'torp',g,0,-9],['t',t+1.2,'near',g,0,20],['t',t+1.8,'agm',g*5,2.21,-14],['t',t+3,'agm',g*5,2.21,6],['t',t+4.4,'agm',g*5,2.21,24],['t',t+6,'agm',g*5,2.21,36]];
function sphDdEnd(S){const H=(S.hits||[]).filter(h=>h.w!=='gun'),l=H[H.length-1];let sd=0;for(const h of S.hits||[])sd+=h.side*(h.w==='gun'?.05:1);const g=Math.abs(sd)>.3?Math.sign(sd):(S.rollDir||1),z=l?l.lp.z:0,mz=z<-28?-40:z>24?36:0;
  if(S.cargo){const h=l&&l.w==='hpn',b=l&&l.w==='bomb';if((h||b)&&z<-17)return{k:'mag',g,z:-27,nm:'貨艙彈藥誘爆'};if(b&&z>13)return{k:'mag',g,z:24,nm:'貨艙誘爆'};if(h&&z>13)return{k:'stern',g:Math.sign(l.lp.x)||g,z,nm:'艉部中彈、船艉先沉'};if(h||b)return{k:'keel',g:l&&Math.sign(l.lp.x)||g,z:clamp(z,-8,6),nm:'舯部中彈、斷成兩截'};return{k:'side',g,z:0,nm:'進水翻覆'}}
 
  if(l&&(l.w==='hpn'||l.w==='bomb')&&mz)return{k:'mag',g,z:mz,nm:'彈藥庫殉爆'};if(l&&l.w==='hpn')return{k:'keel',g:Math.sign(l.lp.x)||g,z,nm:'舯部中彈、斷成兩截'};if(l&&l.w==='bomb')return{k:'tt',g,z:-9,nm:'引爆艦上魚雷'};return{k:'side',g,z:0,nm:'進水翻覆'}}
function sphStartDd(S,why){const L=S.phL||(sphLiveFor(S),S.phL);if(!L)return false;const w=sphDdEnd(S),t=L.S.t,hits=w.k==='mag'||w.k==='tt'?[['t',t+(w.k==='tt'?1.6:.6),'mag',0,3,w.z]]:w.k==='keel'?[['t',t+.4,'torp',w.g,0,w.z]]:w.k==='stern'?[['t',t+.4,'torp',w.g,0,clamp(w.z,36,48)],['t',t+2.5,'torp',-w.g,0,26]]:SPHDS(t,w.g);
  const snap=L.snap();for(const b of snap.B)b.V[2]-=(S.spd||0);const o=Object.assign({tc:16,lock3:0,tMax:130,name:'game',seed:(Math.random()*1e6)|0,torpA:4,tdmg:.86,inner:1.2,upk:1,leak:.01,kappa:6,cf:0,ua:0,upA:.6},w.k==='side'?{tc:50,torpA:2,inner:.4,kappa:20,tdmg:0,upA:3,ua:.22,uaGM:.9,uaRoll:w.g*95,upk:.5,leak:.002}:w.k==='stern'?{tc:40,tdmg:.2,kappa:12,leak:.02}:{});
  sphLoose(snap,o);const meta={p0:S.root.position.clone(),hd0:S.hd,label:S.sh+'　'+w.nm+'（物理模擬）',note:'依命中位置以物理計算',why};
  sphRecord(o,hits,snap,rec=>{if(SINKCIN.active&&SINKCIN.S===S)return;if(!YM.on&&!VW.on)return;S.root.visible=true;sphPlay(S,rec,meta)},S);S.cap=3;S.alive=false;return true}
// 不播過場的驅逐艦（任務中不是最後一艘、或設定關閉過場）：即時物理接著算，照樣進水、傾斜、沉下去
function sphFastDd(S){const L=S.phL||(sphLiveFor(S),S.phL);if(!L)return;const w=sphDdEnd(S);S.phS=1;Object.assign(L.S.o,{tc:60,kappa:999,tdmg:0,upk:1,leak:.02,upA:4,cf:0,ua:.22,uaGM:.9,uaRoll:w.g*95});sphLoose(L.S,L.S.o);if(w.z)for(const g of[-1,1])L.hit('torp',g,0,w.z);for(const h of SPHDS(0,w.g))L.hit(h[2],h[3],h[4],h[5]);L.S.o.torpA=4;L.hit('torp',w.g,0,w.z||4);if(w.z)L.hit('torp',-w.g,0,w.z)}
{const _y=ymSink;ymSink=function(S,why){const a=S.alive,r=_y.apply(this,arguments);if(a&&!S.alive&&S.kind==='dd'&&S.cap===1&&SPH.on!==false&&!VW.on)sphFastDd(S);return r}}
// 我方航母、護航艦（S.us）與巡邏艇（S.u）：沒有即時物理，沉沒時依情境從頭錄製
function sphStartX(S,why){const Y=sphY(S),H=(S.hits||[]).filter(h=>h.w!=='gun');let key,hits,o,nm;
  if(S.u){const l=H[H.length-1],b=/bomb|agm/.test(why)||l&&/bomb|agm|hpn/.test(l.w),c=Y.cases[b?'pblast':'pstern'];o=c.o;nm=c.label;hits=c.hits.map(h=>h.slice());if(!b){let sd=0;for(const h of S.hits||[])sd+=h.side||0;if(sd<0)for(const h of hits)h[3]*=-1}}
  else{// 航母失守：把實際中彈位置放進開頭，接著機庫、燃油誘爆與進水
    const c=Y.cases.ngas,L=H.slice(-4);o=c.o;nm='航母沉沒';hits=c.hits.filter(h=>h[2]!=='agm').map(h=>h.slice());L.forEach((h,i)=>hits.push(['t',.6+i*1.4,'agm',(Math.sign(h.lp.x)||1)*36,8,h.lp.z]))}
  sphRecord(Object.assign({},o,{name:'game',seed:(Math.random()*1e6)|0}),hits,null,rec=>{if(SINKCIN.active&&SINKCIN.S===S)return;if(S.us)USN.show(S,1);S.root.visible=true;sphPlay(S,rec,{p0:S.root.position.clone(),hd0:S.hd,label:S.sh+'　'+nm+'（物理模擬）',note:'分艙與強度為遊戲推定',why})},S);S.cap=3;S.alive=false;return true}
{const _g=updGA;updGA=function(dt){const p=SPH.pend;if(p&&(p.S.us||p.S.u)&&!VW.on)sphPendTick();else if(!p&&SPH.q.length&&!YM.on&&!VW.on&&!SINKCIN.active){const q=SPH.q.shift();sphStart(q[0],q[1])}return _g.apply(this,arguments)}}
// 我方艦船的沉沒替身：平常隱藏；開演時換下原本那艘，結束後原船保持隱藏，下一局或離開時還原
const USN=(()=>{const M={},HID=[];const orig=k=>k==='cvn'?window.__CV:scene.children.find(o=>o.userData&&o.userData.no==='1105');
  function get(k){if(M[k])return M[k];const o=orig(k),g=o&&o.userData.glb;if(!g)return null;const h=sphTY(k),dk=SHPD[k].st.map(r=>[r[0],r[3],r[1],Math.max(.2,r[2])]),S=mkShip({kind:k,us:1,nm:k==='cvn'?'我方航母':'我方護航艦',sh:k==='cvn'?'我方航母':'護航艦',L:h.h.L,B:k==='cvn'?41:h.h.B,T:h.h.T,hp0:1,dk,off0:[0,0]}),c=g.levels[0].object.clone(true);
    c.visible=true;c.traverse(m=>{if(m.isMesh){m.castShadow=false;m.receiveShadow=true}});for(const n of['noA','noB']){const q=g.levels[0].object.getObjectByName(n),r=c.getObjectByName(n);if(q&&r)r.visible=q.visible}S.tilt.add(c);S.lods=[c];S.orig=o;S.hits=[];return M[k]=S}
  function show(S,on){if(!on){for(const o of HID)o.visible=true;HID.length=0;for(const k in M)M[k].root.visible=false;return}
    const hide=o=>{if(o&&o.visible){o.visible=false;HID.push(o)}};if(VW.on){hide(S.orig);S.root.position.copy(VWP);S.hd=0}else{hide(S.orig);S.root.position.copy(S.orig.position);S.hd=S.orig.rotation.y;if(S.kind==='cvn')for(const o of scene.children)if(o.isMesh&&o.material===(window.__WAKE&&__WAKE.mat))hide(o)}
    S.roll=S.pitch=S.sinkY=S.sinkZ=0;S.spd=0;S.alive=true;S.cap=0;if(S.wake)S.wake.visible=false;ymXf(S)}
  const hit=(k,p)=>{const S=get(k);if(!S)return;S.orig.updateWorldMatrix(true,false);sinkHit(S,'agm',S.orig.worldToLocal(p.clone()))};
  function sink(k){const S=get(k);if(!S||P.state!=='fly'||P.onDeck||SPH.on===false||!SINKCIN.will(S))return false;return sinkStart(S,'')}
  return{get,show,hit,sink,M}})();
function sphTY(k){return SPHTY[k]}
{const _r2=ymReset;ymReset=function(){const r=_r2.apply(this,arguments);USN.show(null,0);for(const k in USN.M)USN.M[k].hits=[];return r}}
{const _s=start;start=function(){sphReset();USN.show(null,0);for(const k in USN.M)USN.M[k].hits=[];return _s.apply(this,arguments)}}
{const _o=openMenu;openMenu=function(){if(M.mode==='menu')USN.show(null,0);return _o.apply(this,arguments)}}
function sphLoadWreck(){if(typeof ymWreckLoad==='function'&&!YWK.st)ymWreckLoad(r=>{try{r.traverse(o=>{if(o.isMesh&&!o.userData.wkHide)o.frustumCulled=true});renderer.compileAsync?renderer.compileAsync(r,cam,scene).catch(()=>{}):0}catch(e){}})}   // 載好就先編譯殘骸材質（非同步），避免第一次斷開時卡頓
// 模型庫：情境（由物理錄製）
function sphCase(S,key,done){const C=YPH.cases[key];if(!C)return false;sphLoadWreck();const o=Object.assign({name:key},C.o,{seed:7});
  sphRecord(o,C.hits,null,rec=>{const P=sphPlay(S,rec,{label:C.label,note:'物理模擬錄製',mode:{hist:'ten',bow2:'bow',mag2:'mag'}[key]||key,case:key,clock:C.clock,title:C.clock?'1945 年 4 月 7 日　坊之岬沖':''});if(done)done(P)});return true}
function sphReset(){SPH.live=null;SPH.q.length=0;for(const S of sphFleet()){S.phL=null;S.sph=0;S.sphPlan=null;S.phS=0}SPH.pend=null;SPH.active=false;SPH.t=0;if(YM.bb){YM.bb.sph=0;YM.bb.sphPlan=null}sphRenderReset();sphCaption(null)}
// ---------- 8) 接上既有流程（包一層）----------
{const _sh=sinkHit;sinkHit=function(S,w,lp,t){const r=_sh.apply(this,arguments);if(sphOwn(S)&&YM.on&&!VW.on&&S.alive)sphHitLive(S,w,lp);return r}}
{const _ss=sinkStart;sinkStart=function(S,why){if(sphOwn(S)&&SPH.on!==false&&!VW.on&&!(typeof why==='string'&&/^(ten|bow|mag)$/.test(why)&&window.__YSK_LEGACY)){if(!SINKCIN.will(S))return false;return sphStart(S,why)}return _ss.apply(this,arguments)}}
{const _cb=ymCinBusy;ymCinBusy=function(){return !!SPH.pend||SPH.q.length>0||_cb()}}
{const _r=ymReset;ymReset=function(){sphReset();return _r.apply(this,arguments)}}
{const _u=updYM;updYM=function(dt){_u.apply(this,arguments);if(YM.on)sphLive(dt)}}
{const _m=ymMag;ymMag=function(S){if(S===YM.bb&&!S.magd&&YM.st&&!VW.on)YM.st.cause=sphCause(S,'mag');if(S===YM.bb&&SPH.live&&!S.magd&&!S.sinkP&&!VW.on){S.magd=1;S.alive=false;YM.st.how=YM.st.how?YM.st.how+'後彈藥庫殉爆':'彈藥庫殉爆';for(const u of S.gu)u.alive=false;if(sinkStart(S,'mag')){say('彈藥庫殉爆！大和爆沉！',6);return}}return _m.apply(this,arguments)}}
// 錄製進行中：每幀推進（遊戲暫停或模型庫時也要）
{const _f=SINKCIN.upd.bind(SINKCIN);SINKCIN.upd=function(dt){if(SPH.pend)sphPendTick();return _f(dt)}}
queueMicrotask(()=>{if(typeof SINKS!=='undefined')SINKS.bb=SINKS.cv=SINKS.cvn=SINKS.ddg=SPHDEF});
window.SPH=SPH;queueMicrotask(()=>Object.assign(window.__G,{USN}));window.__SPH={YPX:{cvn:YPN,ddg:YPG,cg:YPF,pb:YPB},SPH,YPH,YPC,YPD,sphDdEnd,sphFleet,sphUse,sphL,get Y(){return SPY},sphEdit,sphCase,sphPlay,sphRecord,sphStart,SPHR,sphPendTick,sphShots};
// 模型庫：大和「沉沒」選單＝物理情境（舊鍵 ten／bow／mag 對應史實／艏兩舷／二番直擊）
SPH.cache={};
queueMicrotask(()=>{if(typeof VWSK==='undefined')return;VWSK.bb=[['ten','史實','史實：坊之岬 1945/4/7，左舷魚雷為主 → 翻覆、131° 二番殉爆、斷於 −41／−11'],['bow','艏兩舷','艦艏兩舷魚雷：鐵達尼式艦艏先沉、34° 起裂、斷裂、艉段落回再翹起'],
  ['stern2','艉兩舷','艦艉兩舷魚雷：艉沉後側翻'],['one','單舷','單舷 9 雷：快速翻覆'],['keel1','龍骨1','龍骨下水中爆炸 1 發：只裂'],['keel2','龍骨2','龍骨下水中爆炸 2 發：V 字斷背'],['light','輕傷','輕傷：反注水扶正、不沉'],['mag','直擊','二番主砲彈藥庫直擊：瞬間斷成兩段']];
  VWSK.cv=[['cvh','史實','依史料：翔鶴＝右舷 3 雷、汽油誘爆、艦艏先沉；瑞鶴＝左傾半翻、艦艉先沉'],['cvkeel','斷背','龍骨下爆炸 2 發：V 字斷背，斷口看得到兩層機庫'],['cvbow','艏沉','艦艏兩舷魚雷：艦艏先沉、斷裂、艉段翹起'],['cvside','單舷','單舷 7 雷：大傾斜、甲板零戰滑落'],['cvgas','誘爆','航空燃料誘爆：升降機炸飛、機庫連環爆炸'],['cvlight','輕傷','1 雷 1 彈：注水扶正、不沉']];
  VWSK.dd=[['ddh','依史料','濱風 1945/4/7 坊之岬：舯部中魚雷、斷成兩截（中雷舷別與時刻為推定）'],['ddkeel','斷背','舯部中魚雷：V 字斷背，斷口看得到鍋爐艙'],['ddmag','殉爆','後部彈藥庫殉爆：艦艉炸斷'],['ddtt','魚雷誘爆','甲板中彈起火，引爆自己的魚雷'],['ddbow','艏斷','艦艏兩舷中雷：艦艏炸斷，後段前傾沉沒'],['ddside','單舷','單舷進水：大傾斜、翻覆'],['ddlight','輕傷','近失彈與 1 彈：注水扶正、不沉']];
  VWSK.cvn=[['nkeel','斷背','假設情境：龍骨下爆炸，V 字斷背，看得到機庫'],['ngas','誘爆','假設情境：飛彈命中後機庫與燃油誘爆'],['nbow','艏沉','假設情境：艦艏兩舷中雷，艦艏先沉'],['nside','單舷','假設情境：單舷 8 雷，大傾斜'],['nlight','輕傷','假設情境：注水扶正、不沉']];
  VWSK.ddg=[['gkeel','斷背','假設情境：舯部中雷，V 字斷背'],['gmag','誘爆','假設情境：前部垂直發射區誘爆'],['gside','單舷','假設情境：單舷進水、翻覆'],['glight','輕傷','假設情境：不沉']];
  VWSK.cg=[['ckeel','斷背','舯部中雷：從輪機艙斷成兩截'],['cmag','貨艙誘爆','貨艙彈藥誘爆：前段炸斷'],['cstern','艉沉','艉部中雷：船艉先沉、船艏翹起'],['cside','單舷','單舷進水：翻覆'],['clight','輕傷','不沉']];
  VWSK.pb=[['pblast','爆炸','油箱爆炸：斷成兩截'],['pstern','艉沉','艉部進水：艇艏翹起']]});
{const _vs=vwSink;vwSink=function(mode){const S=VW.S||VW.m&&USN.get(VW.m.id);if(!sphOwn(S)||SPH.on===false)return _vs.apply(this,arguments);if(SINKCIN.active||!VW.rdy||SPH.pend)return;audioOn();SINKCIN.reset();ymReset();ymHide();SINKCIN.clearFx();if(S.us)USN.show(S,1);else vwShip(S);
  const cv=S.kind!=='bb',key=(sphS(S)&&(S.kind!=='dd'||S.cargo)?{}:S.kind==='dd'?{break:'ddkeel',mag:'ddmag',roll:'ddside'}:cv?{cvh:S.id==='zuikaku'?'cvz':'cvs'}:{ten:'hist',bow:'bow2',mag:'mag2'})[mode]||mode;const go=P=>{VW.sink=true;cam.clearViewOffset();VW.el.style.display='none'};
  const C=sphY(S).cases[key];if(!C)return;const meta={label:C.label,note:'物理模擬錄製',mode:{hist:'ten',bow2:'bow',mag2:'mag'}[key]||key,case:key,clock:C.clock,tail:C.tail,title:C.date||(C.clock?'1945 年 4 月 7 日　坊之岬沖':'')};
  if(SPH.cache[key]){go(sphPlay(S,SPH.cache[key],meta));return}vwNote('物理錄製中…',4);if(!cv)sphLoadWreck();sphRecord(Object.assign({name:key},C.o,{seed:7}),C.hits,null,rec=>{SPH.cache[key]=rec;if(!VW.on||(VW.S?VW.S!==S:!VW.m||VW.m.id!==S.kind)||SINKCIN.active)return;go(sphPlay(S,rec,meta))},S)}}
{const _vu=vwUpd;vwUpd=function(dt){if(SPH.pend)sphPendTick();return _vu.apply(this,arguments)}}
