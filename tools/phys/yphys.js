/*==YPHYS_BEGIN==*/
/* 大和沉沒物理核心（R1）：Node 與遊戲（主執行緒／Web Worker）共用同一份程式字串。不依賴 Three.js、不讀檔、熱迴圈不配置記憶體。
   座標：船座標 x 右舷、y 離設計水線高、z 往艦艉；物理世界＝開始時的船座標（海面 y=0）。單位：m、s、t、kN（t·m/s²）。
   模型：沿艦長 60 站條帶法靜水力（任意姿態裁切剖面）＋6 自由度剛體（附加質量、阻尼）＋約 43 艙進水（箱形艙、平面切箱的解析體積與形心、
   自由液面隨姿態延遲流動、孔口流、被困空氣、反注水、隔艙壁破裂）＋船體梁彎矩（達朗貝爾）漸進斷裂與鉸鏈＋彈藥庫狀態機＋電影旋鈕。 */
/* v0.67：YPHYS_INIT(D) 可換艦型；D 省略＝大和（結果與舊版逐位元相同）。D 的格式見 tools/phys/shokaku.js 與 docs/method_v067.md */
function YPHYS_INIT(D){
'use strict';D=D||{};
var G=9.81,RHO=1.025,D2R=Math.PI/180,R2D=180/Math.PI,SEA=-340,DT=1/60,MASS=D.mass||69100,GM0=D.gm||2.8,TRL=D.roll||18.7,ZE=D.half||131.5,ZHT=D.zhit||128,TP0=D.tp0||60,HLT=D.half?D.half-TP0:71.5,SNAP=D.snap||6.01,SM=D.small||0,SW=D.wv||(SM?.4:1),SR=D.sr||1;   // SR：小艦影響半徑的比例（驅逐艦＝1）
   // SM：小艦（驅逐艦）的尺度係數；0＝大艦
var HST=D.st||[[-131.5,1.2,0.0,10.45,9.3,0.0,2.0],[-130.6,3.62,0.0,10.33,8.1,0.0,2.0],[-129.6,4.96,0.0,10.24,7.4,0.0,2.0],[-128.5,5.58,0.0,10.16,6.4,0.0,2.0],[-127.4,5.96,0.0,10.1,5.1,0.0,2.0],[-126.5,6.16,0.0,10.05,3.9,0.0,2.0],[-125.8,6.3,0.0,10.02,2.8,0.0,2.0],[-125.3,6.35,0.0,10.0,1.5,0.0,2.0],[-124.9,6.4,0.05,9.97,-0.6,0.0,2.0],[-124.2,6.47,0.35,9.92,-3.4,0.0,2.0],[-123.0,6.58,0.9,9.83,-6.6,0.0,2.0],[-120.0,6.95,2.0,9.55,-9.2,0.0,2.1],[-115.0,7.62,3.6,9.2,-10.1,0.2,2.2],[-108.0,8.8,5.4,8.56,-10.4,0.6,2.3],[-100.0,9.62,7.3,7.92,-10.4,1.2,2.5],[-92.0,11.0,9.1,7.42,-10.4,2.0,2.8],[-84.0,12.5,10.9,7.08,-10.4,3.0,3.1],[-74.0,14.1,12.7,6.84,-10.4,4.2,3.5],[-67.0,15.25,14.1,6.74,-10.4,5.2,3.9],[-61.0,15.9,15.2,6.7,-10.4,6.2,4.3],[-52.0,17.2,16.7,6.7,-10.4,8.0,5.0],[-40.0,18.6,18.05,6.93,-10.4,10.0,5.8],[-24.0,19.25,18.6,7.8,-10.4,11.5,6.3],[-8.0,19.45,18.7,8.62,-10.4,12.0,6.5],[12.0,19.45,18.72,8.667,-10.4,12.0,6.5],[34.0,19.45,18.72,8.667,-10.4,11.0,6.2],[54.0,19.3,18.3,8.667,-10.4,9.0,5.4],[66.0,19.2,17.7,8.667,-10.3,7.0,4.8],[75.0,19.1,17.1,8.667,-10.22,6.0,4.5],[81.0,18.4,16.3,8.667,-10.05,5.1,4.2],[88.0,17.8,15.2,8.667,-9.7,4.04,3.8],[96.0,17.3,13.8,8.667,-9.2,3.0,3.4],[102.0,16.6,12.4,8.667,-8.4,2.4,3.2],[108.0,14.6,10.6,8.667,-7.6,2.0,3.0],[112.4,12.5,8.86,8.667,-6.2,1.65,2.91],[112.6,12.4,8.78,6.5,-6.15,1.64,2.9],[114.0,11.75,8.2,6.5,-5.8,1.54,2.88],[118.0,10.0,6.6,6.5,-5.0,1.3,2.8],[123.0,7.6,4.0,6.5,-2.6,0.8,2.6],[127.5,4.8,1.6,6.52,-0.8,0.3,2.4],[130.6,2.4,0.2,6.55,0.8,0.0,2.2],[131.5,0.8,0.0,6.55,1.6,0.0,2.2]];
var ZN=D.zn||[["B1",-131.5,-108,0,-10.5,3.85,1225,0.95,0,1193,"B2"],["B2",-108,-84,0,-10.5,3.85,4964,0.6,0,3053,"B1 B3P B3S"],["B3P",-84,-58,-1,-10.5,3.85,4564,0.8,-6.6,3742,"B2 B3S M1 VFP UP"],["B3S",-84,-58,1,-10.5,3.85,4564,0.8,6.6,3742,"B2 B3P M1 VFS US"],["M1",-58,-38,0,-9.2,3.85,6080,0.6,0,3739,"B3P B3S M2 VFP VFS"],["M2",-38,-11.4,0,-9.2,3.85,8702,0.6,0,5352,"M1 VFP VFS BIP BIS BOP BOS"],["VFP",-58,-11.4,-1,-10.0,3.85,3184,0.95,-15.5,1300,"B3P M1 M2 VAP UP"],["VFS",-58,-11.4,1,-10.0,3.85,3184,0.95,15.5,1300,"B3S M1 M2 VAS US"],["BOP",-11.4,17.1,-1,-8.9,1.2,1713,0.85,-10.2,1492,"VAP BIP EOP M2"],["BIP",-11.4,17.1,-1,-8.9,1.2,1930,0.85,-3.5,1682,"BOP BIS EIP M2"],["BIS",-11.4,17.1,1,-8.9,1.2,1930,0.85,3.5,1682,"BIP BOS EIS M2"],["BOS",-11.4,17.1,1,-8.9,1.2,1713,0.85,10.2,1492,"VAS BIS EOS M2"],["EOP",17.1,48.3,-1,-8.9,1.2,1859,0.85,-10.2,1620,"VAP EIP BOP M3"],["EIP",17.1,48.3,-1,-8.9,1.2,2096,0.85,-3.5,1826,"EOP EIS BIP M3"],["EIS",17.1,48.3,1,-8.9,1.2,2096,0.85,3.5,1826,"EIP EOS BIS M3"],["EOS",17.1,48.3,1,-8.9,1.2,1859,0.85,10.2,1620,"VAS EIS BOS M3"],["VAP",-11.4,78,-1,-10.0,3.85,6255,0.95,-15.9,2600,"VFP BOP EOP M3 A1P UP"],["VAS",-11.4,78,1,-10.0,3.85,6255,0.95,15.9,2600,"VFS BOS EOS M3 A1S US"],["M3",48.3,78,0,-9.2,3.85,9310,0.6,0,5726,"EOP EIP EIS EOS VAP VAS A1P A1S"],["A1P",78,104,-1,-10.5,3.85,4632,0.8,-7.2,3798,"M3 VAP A1S A2 UP"],["A1S",78,104,1,-10.5,3.85,4632,0.8,7.2,3798,"M3 VAS A1P A2 US"],["A2",104,131.5,0,-10.5,3.85,3159,0.8,0,2590,"A1P A1S"],["UP",-84,112.5,-1,3.85,8.6,14108,0.95,-9.0,13738,"US B3P VFP VAP A1P"],["US",-84,112.5,1,3.85,8.6,14108,0.95,9.0,13738,"UP B3S VFS VAS A1S"],["UF",-131.5,-84,0,3.85,9.6,4300,0.95,0,4187,"B1 B2 UP US"],["UA",112.5,131.5,0,3.85,6.5,2100,0.95,0,2045,"A2 UP US"]];
var CUTS=D.cuts||[-41.5,-31,-21,-11,46];
var SEGS=D.segs||[['A',-131.5,-41.5],['B1',-41.5,-31],['B2',-31,-21],['B3',-21,-11],['C',-11,46],['D',46,131.5]];
// 砲塔（旋轉部）：[名, x, y(中心), z, 質量 t, 半徑 m]
var TUR=D.tur||[['T1',0,9.2,-49.8,2510,7.5],['T2',0,12.2,-27.2,2510,7.5],['T3',0,11.3,63,2510,7.5],['S1',0,16.2,-12.7,300,4],['S2',0,15.6,49,300,4]];
// 彈藥庫：[名, z0, z1, 上方砲塔, 彈藥 t]
var MAGS=D.mags||[['M1',-58,-38,'T1',650],['M2',-38,-11.4,'T2',700],['M3',48.3,78,'T3',650]];
var KNOB={tc:60,tcW:.35,tcV:.6,ua:0,uaGM:5,uaRoll:0,bab:0,babR:.2,te:0,kappa:3.5,damp:1,rollZ:.06,Tf:16,rA:.62,cSplit:.22,tear:24,hinge:.04,
  cf:1,cfRate:15,pBurst:2,magTilt:120,magDelay:2,turDrop:135,lock3:0,tMax:260,endHold:8,leak:.0005,upA:.3,boilOut:.5,implode:45,tearTrim:0,bhFail:18,rollQ:12,pitchQ:4,torpA:9,torpY:-4.5,inner:.2,seed:1,v0:0};
if(D.knob)for(var kk in D.knob)KNOB[kk]=D.knob[kk];
function rnd(s){s=s+0x6D2B79F5|0;var t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
function stp(z,o){var n=HST.length,k=0,j;if(z<=HST[0][0]){for(j=0;j<7;j++)o[j]=HST[0][j];return o}if(z>=HST[n-1][0]){for(j=0;j<7;j++)o[j]=HST[n-1][j];return o}
  while(HST[k+1][0]<z)k++;var a=HST[k],b=HST[k+1],t=(z-a[0])/(b[0]-a[0]);for(j=0;j<7;j++)o[j]=a[j]+(b[j]-a[j])*t;return o}
// 剖面半寬（簡化自 tools/build_ship.py 的 hb0：水線上外飄指數曲線、水線下方正度 n 的超橢圓、艏柱以前的外飄曲面）
var HL=D.lv;   // D.lv：剖面改用查表（各站在這些高度的半寬，接在站位第 8 欄起）
function hbT(z,y){var n=HST.length,k=0,a,b,t,m=HL.length,j=0,u,w0,w1;if(z<=HST[0][0])z=HST[0][0]+1e-6;if(z>=HST[n-1][0])z=HST[n-1][0]-1e-6;while(HST[k+1][0]<z)k++;a=HST[k];b=HST[k+1];t=(z-a[0])/(b[0]-a[0]);var Yd=a[3]+(b[3]-a[3])*t,K=a[4]+(b[4]-a[4])*t;if(y>Yd+1e-9||y<K-1e-9)return 0;
  if(y>=HL[m-1]){w0=a[6+m]+(b[6+m]-a[6+m])*t;w1=a[1]+(b[1]-a[1])*t;u=(y-(Yd-2.4))/2.4;return u<=0?w0:w0+(w1-w0)*u}if(y<=HL[0])j=0;else while(HL[j+1]<y)j++;u=Math.max(0,(y-HL[j])/(HL[j+1]-HL[j]));w0=a[7+j]+(b[7+j]-a[7+j])*t;w1=a[8+j]+(b[8+j]-a[8+j])*t;return w0+(w1-w0)*u}
function hb(p,y){if(HL)return hbT(p[0],y);var D=p[1],W=p[2],Yd=p[3],K=p[4],F=p[5],n=p[6],t,e;if(y>Yd+1e-9)return 0;
  if(K>=0){if(y<K)return 0;t=(y-K)/Math.max(.1,Yd-K);return D*Math.pow(t,1.9)}
  if(y>=0){t=Math.min(1,y/Math.max(Yd,.1));e=1+.9*Math.max(0,(D-W)/Math.max(D,.5)-.06);return W+(D-W)*Math.pow(t,e)}
  if(y<K)return 0;t=Math.min(1,-y/(-K));return F+(W-F)*Math.pow(Math.max(0,1-Math.pow(t,n)),1/n)}
function erf(x){var s=x<0?-1:1;x=Math.abs(x);var t=1/(1+.3275911*x);return s*(1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x))}
var NV=16,NY=8,CL=[0,0,0,0,0,0];
var MD=null;
// 剖面裁切：h(x,y)=a·x+b·y+c<0 為水下。回傳面積，CL[0..1]＝形心，CL[2..5]＝兩個水線交點（無則 NaN）
function clip(i,a,b,c){var PX=MD.PX,PY=MD.PY,o=i*NV,px=PX[o+NV-1],py=PY[o+NV-1],ph=a*px+b*py+c,first=1,fx=0,fy=0,lx=0,ly=0,A2=0,Mx=0,My=0,ni=0,k,qx,qy,qh,t,vx,vy,cr;
  CL[2]=NaN;
  for(k=0;k<NV;k++){qx=PX[o+k];qy=PY[o+k];qh=a*qx+b*qy+c;
    if((ph<0)!==(qh<0)){t=ph/(ph-qh);vx=px+(qx-px)*t;vy=py+(qy-py)*t;if(ni<2){CL[2+ni*2]=vx;CL[3+ni*2]=vy}ni++;
      if(first){fx=vx;fy=vy;first=0}else{cr=lx*vy-vx*ly;A2+=cr;Mx+=(lx+vx)*cr;My+=(ly+vy)*cr}lx=vx;ly=vy}
    if(qh<0){if(first){fx=qx;fy=qy;first=0}else{cr=lx*qy-qx*ly;A2+=cr;Mx+=(lx+qx)*cr;My+=(ly+qy)*cr}lx=qx;ly=qy}
    px=qx;py=qy;ph=qh}
  if(first||A2<=1e-9){CL[0]=0;CL[1]=0;return 0}
  cr=lx*fy-fx*ly;A2+=cr;Mx+=(lx+fx)*cr;My+=(ly+fy)*cr;if(A2<=1e-9){CL[0]=0;CL[1]=0;return 0}
  CL[0]=Mx/(3*A2);CL[1]=My/(3*A2);if(ni<2)CL[2]=NaN;return A2/2}
// ---------- 靜態模型 ----------
function build(){if(MD)return MD;var NS=60,E=[],sg=D.grid||[[-131.5,-41.5,20],[-41.5,-31,3],[-31,-21,3],[-21,-11,3],[-11,46,12],[46,131.5,19]],i,j,k,P=[0,0,0,0,0,0,0];
  for(i=0;i<sg.length;i++)for(j=0;j<sg[i][2];j++)E.push(sg[i][0]+(sg[i][1]-sg[i][0])*j/sg[i][2]);E.push(ZE);
  var F64=function(n){return new Float64Array(n)},M={NS:NS,E:E,PX:F64(NS*NV),PY:F64(NS*NV),Z:F64(NS),DZ:F64(NS),DZE:F64(NS),AF:F64(NS),YF:F64(NS),RM:F64(NS),YK:F64(NS),YD:F64(NS),RW:F64(NS),W:F64(NS),KR:F64(NS),KP:F64(NS),KY:F64(NS),TP:F64(NS+1)};MD=M;
  var LV=[0,.15,.3,.45,.6,.75,.9,1],ys=[0,0,0,0,0,0,0,0];
  for(i=0;i<NS;i++){var z=(E[i]+E[i+1])/2;M.Z[i]=z;M.DZ[i]=E[i+1]-E[i];stp(z,P);var K=P[4],Yd=P[3];
    if(K<0){ys[0]=K;ys[1]=.75*K;ys[2]=.45*K;ys[3]=.2*K;ys[4]=0;ys[5]=.4*Yd;ys[6]=.75*Yd;ys[7]=Yd}else for(j=0;j<NY;j++)ys[j]=K+(Yd-K)*LV[j];
    var rm=0;for(j=0;j<NY;j++){var r=Math.max(0,hb(P,HL&&j===7?ys[j]-2.5:ys[j]));if(r>rm)rm=r;M.PX[i*NV+j]=r;M.PY[i*NV+j]=ys[j];M.PX[i*NV+NV-1-j]=-r;M.PY[i*NV+NV-1-j]=ys[j]}
    M.RM[i]=Math.max(rm,.05);M.YK[i]=ys[0];M.YD[i]=Yd;M.RW[i]=K<0?hb(P,0):0;M.AF[i]=clip(i,0,1,-1e6);M.YF[i]=CL[1]}
  // 靜水力（正浮於 y=0）＋容積修正（條帶厚度乘 fc，讓排水量＝公試 69,100 t、BM 不變）
  var V=0,Mz=0,My=0,IT=0,Aw=0;for(i=0;i<NS;i++){var a=clip(i,0,1,0);V+=a*M.DZ[i];Mz+=a*M.DZ[i]*M.Z[i];My+=a*M.DZ[i]*CL[1];IT+=2/3*Math.pow(M.RW[i],3)*M.DZ[i];Aw+=2*M.RW[i]*M.DZ[i]}
  var fc=MASS/RHO/V;for(i=0;i<NS;i++)M.DZE[i]=M.DZ[i]*fc;
  M.Vgeo=V;M.fc=fc;M.LCB=Mz/V;M.KB=My/V;M.BM=IT/V;M.Gy=M.KB+M.BM-GM0;M.Awp=Aw*fc;M.V0=MASS/RHO;
  // 重量分布（t）：裝甲盒、砲塔座、機關、上層結構、彈藥、燃料、艦體（其餘∝剖面積）；艦體加線性坡度使 LCG＝LCB
  var W=M.W,add=function(z0,z1,tot){var L=z1-z0;for(var q=0;q<NS;q++){var o=Math.min(E[q+1],z1)-Math.max(E[q],z0);if(o>0)W[q]+=tot*o/L}};
  var WT=D.wt||[[-58,78,20000],[-11.4,17.4,2000],[17.4,47.4,3000],[-12,45,2500],[-84,104,6300]];for(i=0;i<WT.length;i++)add(WT[i][0],WT[i][1],WT[i][2]);for(i=0;i<MAGS.length;i++)add(MAGS[i][1],MAGS[i][2],MAGS[i][4]);
  var BB=D.bb||[[-49.8,700],[-27.2,800],[63,700],[-12.7,120],[49,120]];for(k=0;k<BB.length;k++)for(i=0;i<NS;i++)W[i]+=BB[k][1]*.5*(erf((E[i+1]-BB[k][0])/(5*Math.SQRT2))-erf((E[i]-BB[k][0])/(5*Math.SQRT2)));
  var Wt=0,sw=0,swz=0;for(k=0;k<TUR.length;k++)Wt+=TUR[k][4];for(i=0;i<NS;i++)sw+=W[i];var Wh=MASS-Wt-sw,sa=0;for(i=0;i<NS;i++)sa+=M.AF[i]*M.DZ[i];
  var H=F64(NS);for(i=0;i<NS;i++)H[i]=Wh*M.AF[i]*M.DZ[i]/sa;
  for(var it=0;it<6;it++){var tz=0;for(i=0;i<NS;i++)tz+=(W[i]+H[i])*M.Z[i];for(k=0;k<TUR.length;k++)tz+=TUR[k][4]*TUR[k][3];var hz=0,hm=0;for(i=0;i<NS;i++){hz+=H[i]*M.Z[i];hm+=H[i]}hz/=hm;var den=0;for(i=0;i<NS;i++)den+=H[i]*(M.Z[i]-hz)*M.Z[i];
    var al=(M.LCB*MASS-tz)/den;for(i=0;i<NS;i++)H[i]=Math.max(H[i]*(1+al*(M.Z[i]-hz)),.15*Wh*M.AF[i]*M.DZ[i]/sa);var hs=0;for(i=0;i<NS;i++)hs+=H[i];for(i=0;i<NS;i++)H[i]*=Wh/hs}
  for(i=0;i<NS;i++)W[i]+=H[i];
  var ty=0;for(k=0;k<TUR.length;k++)ty+=TUR[k][4]*TUR[k][2];M.ym=(M.Gy*MASS-ty)/(MASS-Wt);
  // 迴轉半徑：橫搖（含附加質量 25%）校正到週期 18.7 s
  var raw=0;for(i=0;i<NS;i++){M.KR[i]=Math.pow(.36*2*M.RM[i],2);M.KP[i]=Math.pow(.29*(M.YD[i]-M.YK[i]),2);M.KY[i]=Math.pow(.29*2*M.RM[i],2);raw+=W[i]*M.KR[i]}
  var kt=Math.pow(TRL*Math.sqrt(G*GM0)/(2*Math.PI),2)/1.25;
  var rs=0;for(i=0;i<NS;i++)rs+=W[i]*M.KR[i];var rt=0;for(k=0;k<TUR.length;k++)rt+=TUR[k][4]*Math.pow(TUR[k][2]-M.Gy,2);var f2=(kt*MASS-rt)/rs;for(i=0;i<NS;i++)M.KR[i]*=f2;M.kRoll=Math.sqrt(kt);
  // 靜水彎矩（正浮）
  var q=F64(NS),bw=F64(NS);for(i=0;i<NS;i++){bw[i]=RHO*clip(i,0,1,0)*M.DZE[i];q[i]=(bw[i]-W[i])*G}for(k=0;k<TUR.length;k++){var ti=tStrip(TUR[k][3]);q[ti]-=TUR[k][4]*G}
  var Ms=0,sq=0,sqz=0;for(j=1;j<NS;j++){sq+=q[j-1];sqz+=q[j-1]*M.Z[j-1];var mo=E[j]*sq-sqz;if(Math.abs(mo)>Math.abs(Ms))Ms=mo}M.Msw=Math.abs(Ms);M.MswSign=Ms>0?1:-1;
  for(j=0;j<=NS;j++)M.TP[j]=1-.35*Math.max(0,(Math.abs(E[j])-TP0)/HLT);
  M.preset=[];for(j=0;j<=NS;j++)for(k=0;k<CUTS.length;k++)if(Math.abs(E[j]-CUTS[k])<1e-6)M.preset[j]=CUTS[k];
  // 艙室範本
  var NSUB=D.nsub||{UP:5,US:5,VAP:4,VAS:4,VFP:2,VFS:2,B3P:2,B3S:2,B2:2},C=[],zi={};
  for(k=0;k<ZN.length;k++){var r=ZN[k],id=r[0],n=NSUB[id]||1,wd=r[6]/((r[5]-r[4])*(r[2]-r[1])),x0=r[8]-wd/2,x1=r[8]+wd/2,kind=id[0]==='V'?'void':(id[0]==='U')?'up':id[0]==='M'?'mag':(id.slice(0,2)==='BO'||id.slice(0,2)==='BI')?'boil':id[0]==='E'?'eng':'end';
    zi[id]=[];for(j=0;j<n;j++){var z0=r[1]+(r[2]-r[1])*j/n,z1=r[1]+(r[2]-r[1])*(j+1)/n,vb=(x1-x0)*(r[5]-r[4])*(z1-z0);
      zi[id].push(C.length);C.push({id:n>1?id+(j+1):id,zn:id,x0:x0,x1:x1,y0:r[4],y1:r[5],z0:z0,z1:z1,cap:r[9]/RHO/n,vb:vb,side:r[3],kind:kind})}}
  var L=[],seen={},lk=function(a,b,A,pf){var key=a<b?a+'_'+b:b+'_'+a;if(seen[key]||a===b)return;seen[key]=1;var p=lpt(C[a],C[b]);L.push({a:a,b:b,A:A,pf:pf,p:p,f:0})};
  for(k=0;k<ZN.length;k++){var id2=ZN[k][0],adj=ZN[k][10].split(' '),sa2=zi[id2];
    for(j=1;j<sa2.length;j++){var c0=C[sa2[j]];lk(sa2[j-1],sa2[j],c0.kind==='up'?1.5:c0.kind==='void'?.05:.1,c0.kind==='up'?1e9:1)}
    for(var u=0;u<adj.length;u++){var sb=zi[adj[u]];if(!sb)continue;for(var x=0;x<sa2.length;x++)for(var y=0;y<sb.length;y++){var A_=C[sa2[x]],B_=C[sb[y]];if(Math.min(A_.z1,B_.z1)-Math.max(A_.z0,B_.z0)>-.6)lk(sa2[x],sb[y],(A_.kind==='up')!==(B_.kind==='up')?.25:(A_.kind==='up'&&B_.kind==='up'?(D.upl||1.5):0),(A_.kind==='up'&&B_.kind==='up')?1e9:1)}}}
  M.C=C;M.L=L;M.zi=zi;return M}
function tStrip(z){var E=MD.E,lo=0,hi=MD.NS-1;if(z<E[1])return 0;if(z>=E[hi])return hi;while(hi-lo>1){var m=(lo+hi)>>1;if(z<E[m])hi=m;else lo=m}return lo}
function lpt(a,b){var cl=function(v,l,h){return v<l?l:v>h?h:v};var x=cl((a.x0+a.x1+b.x0+b.x1)/4,Math.max(a.x0,b.x0)-1,Math.min(a.x1,b.x1)+1),z=cl((a.z0+a.z1+b.z0+b.z1)/4,Math.max(a.z0,b.z0)-.3,Math.min(a.z1,b.z1)+.3);return [x,Math.max(a.y0,b.y0)+.3,z]}
// 固定形狀的物件（熱迴圈單態：所有欄位一開始就給齊）
function Comp(o){this.id=o.id;this.zn=o.zn;this.kind=o.kind;this.side=+o.side;this.x0=+o.x0;this.x1=+o.x1;this.y0=+o.y0;this.y1=+o.y1;this.z0=+o.z0;this.z1=+o.z1;this.cap=+o.cap;this.vb=+o.vb;this.b=o.b|0;
  this.Vw=+(o.Vw||0);this.s=+(o.s||0);this.d=o.d==null?-99:+o.d;this.us=o.us?[+o.us[0],+o.us[1],+o.us[2]]:[0,1,0];this.pa=+(o.pa||0);this.Va0=o.Va0==null?+o.cap:+o.Va0;this.sealed=o.sealed?1:0;
  this.cw=o.cw?[+o.cw[0],+o.cw[1],+o.cw[2]]:[(+o.x0+ +o.x1)/2,+o.y0,(+o.z0+ +o.z1)/2];this.fa=+(o.fa||0);this.qo=+(o.qo||0);this.dr=+(o.dr||0);this.op=o.op?1:0;this.holed=o.holed?1:0;this.imp=o.imp?1:0;this.lv=+(o.lv==null?-1:o.lv);this.lu=+(o.lu||0)}
function Link(o){this.a=o.a|0;this.b=o.b|0;this.A=+o.A;this.pf=+o.pf;this.p=[+o.p[0],+o.p[1],+o.p[2]];this.f=o.f?1:0;this.x=o.x?1:0}
function Hole(o){this.c=o.c|0;this.x=+o.x;this.y=+o.y;this.z=+o.z;this.A=+o.A;this.k=o.k||'';this.q=+(o.q||0)}
// ---------- 狀態 ----------
function segsOf(z0,z1){var o=[];for(var k=0;k<SEGS.length;k++)if(Math.min(z1,SEGS[k][2])-Math.max(z0,SEGS[k][1])>.5)o.push(SEGS[k][0]);return o}
function mkBody(S,name,kind){var b={id:S.nb++,name:name,kind:kind,segs:[],i0:0,i1:0,z0:0,z1:0,m:0,gc:[0,0,0],I:[1,1,1],X:[0,0,0],q:[0,0,0,1],V:[0,0,0],W:[0,0,0],R:[1,0,0,0,1,0,0,0,1],
  alive:1,t0:S.t,t1:-1,sub:0,Vd:0,Vf:0,dVdt:0,mw:0,f:{capsize:0,vertical:0,dem:0,dep:0,sub:0,bridge:0,funnel:0,imp:-9,bottom:0,spl:0,lights:0},fr:[0,0,0],tq:[0,0,0],cut0:0,cut1:0,p0:null,r:0,vol:0,bt:0,ie:0};S.B.push(b);return b}
function props(S,b){var M=MD,i,m=0,mz=0,my=0,Ix=0,Iy=0,Iz=0,k;for(i=b.i0;i<b.i1;i++){m+=M.W[i];mz+=M.W[i]*M.Z[i]}my=m*M.ym;
  for(k=0;k<TUR.length;k++){var T=S.tur[k];if(T.b===b.id){m+=TUR[k][4];mz+=TUR[k][4]*TUR[k][3];my+=TUR[k][4]*TUR[k][2]}}
  var gz=mz/m,gy=my/m;for(i=b.i0;i<b.i1;i++){var w=M.W[i],dz=M.Z[i]-gz,dy=M.ym-gy;Ix+=w*(dz*dz+M.KP[i]+dy*dy);Iy+=w*(dz*dz+M.KY[i]);Iz+=w*(M.KR[i]+dy*dy)}
  for(k=0;k<TUR.length;k++){var T2=S.tur[k];if(T2.b===b.id){var w2=TUR[k][4],dz2=TUR[k][3]-gz,dy2=TUR[k][2]-gy;Ix+=w2*(dz2*dz2+dy2*dy2);Iy+=w2*dz2*dz2;Iz+=w2*dy2*dy2}}
  var Vf=0;for(i=b.i0;i<b.i1;i++)Vf+=M.AF[i]*M.DZE[i];
  b.m=m;b.gc[0]=0;b.gc[1]=gy;b.gc[2]=gz;b.I[0]=Ix;b.I[1]=Iy;b.I[2]=Iz;b.Vf=Vf;b.z0=M.E[b.i0];b.z1=M.E[b.i1];b.segs=segsOf(b.z0,b.z1);
  b.name=b.segs.join('')+((b.cut0===2||b.cut1===2)?'*':'');if(b.i0===0&&b.i1===M.NS)b.name='hull'}
function rot(b){var q=b.q,x=q[0],y=q[1],z=q[2],w=q[3],R=b.R;R[0]=1-2*(y*y+z*z);R[1]=2*(x*y-z*w);R[2]=2*(x*z+y*w);R[3]=2*(x*y+z*w);R[4]=1-2*(x*x+z*z);R[5]=2*(y*z-x*w);R[6]=2*(x*z-y*w);R[7]=2*(y*z+x*w);R[8]=1-2*(x*x+y*y)}
// 船座標點 p → 世界
function wpt(b,px,py,pz,o){var R=b.R,g=b.gc,x=px-g[0],y=py-g[1],z=pz-g[2];o[0]=b.X[0]+R[0]*x+R[1]*y+R[2]*z;o[1]=b.X[1]+R[3]*x+R[4]*y+R[5]*z;o[2]=b.X[2]+R[6]*x+R[7]*y+R[8]*z;return o}
function init(o,hits){build();var K={},k;for(k in KNOB)K[k]=KNOB[k];if(o)for(k in o)K[k]=o[k];
  var S={ver:1,t:0,tf:0,n:0,nb:0,o:K,B:[],C:[],H:[],L:[],MG:[],F:[],cr:null,crCool:0,J:[],ev:[],rings:[],pw:1,sched:[],dmg:[],tur:[],cfOn:0,tce:K.tc,flags:{},hitN:{},end:0,kick:[]};
  for(k=0;k<=MD.NS;k++)S.dmg.push(1);
  var b=mkBody(S,'hull','hull');b.i0=0;b.i1=MD.NS;for(k=0;k<TUR.length;k++)S.tur.push({b:b.id,on:1});props(S,b);b.X=[0,b.gc[1],b.gc[2]];b.V=[0,0,-(K.v0||0)];rot(b);
  for(k=0;k<MD.C.length;k++){var c=MD.C[k];S.C.push(new Comp({id:c.id,zn:c.zn,kind:c.kind,side:c.side,x0:c.x0,x1:c.x1,y0:c.y0,y1:c.y1,z0:c.z0,z1:c.z1,cap:c.cap,vb:c.vb,b:b.id,sealed:c.kind==='up'||D.vent?0:1}))}
  // 上層艙（居住區）的非水密開口：舷窗、通風口、艙口（沒入水中才進水）
  for(k=0;k<S.C.length;k++){var u=S.C[k];if(u.kind!=='up')continue;var zm=(u.z0+u.z1)/2,P0=stp(zm,[0,0,0,0,0,0,0]),Ln=(u.z1-u.z0)/40;if(D.open){var oq=D.open[u.zn]||D.open['*'];for(var oi=0;oi<oq.length;oi++){var sx=u.side||(oi%2?1:-1);S.H.push(new Hole({c:k,x:sx*Math.max(1,hb(P0,oq[oi][0])-.2),y:Math.min(oq[oi][0],P0[3]-.3),z:zm,A:oq[oi][1]*Ln*K.upA,k:'open'}))}continue}S.H.push(new Hole({c:k,x:u.side*Math.max(1,hb(P0,6.2)-.2),y:6.2,z:zm,A:.35*Ln*K.upA,k:'open'}));S.H.push(new Hole({c:k,x:u.side*Math.max(1,P0[1]-1.2),y:P0[3]-.3,z:zm,A:1.2*Ln*K.upA,k:'open'}))}
  for(k=0;k<MD.L.length;k++){var l=MD.L[k];S.L.push(new Link({a:l.a,b:l.b,A:l.A>0?(D.half&&l.A===.25?.25*(K.upk==null?1:K.upk):l.A):K.leak,pf:l.pf*K.bhFail,p:l.p,f:0}))}
  for(k=0;k<MAGS.length;k++)S.MG.push({id:MAGS[k][0],c:MD.zi[MAGS[k][0]][0],st:0,heat:0,tT:-1,cause:''});
  if(hits)for(k=0;k<hits.length;k++)S.sched.push(hits[k].slice());S.sched.sort(function(a,b){return (a[0]==='t'?a[1]*1e3:a[1])-(b[0]==='t'?b[1]*1e3:b[1])});
  return S}
// ---------- 海面（解析環狀波，決定性）----------
function waterH(S,x,z){var R=S.rings,h=0;for(var i=0;i<R.length;i++){var r=R[i],tau=S.t-r[2];if(tau<=0)continue;var dx=x-r[0],dz=z-r[1],d2=dx*dx+dz*dz,f=r[5]*tau;if(d2>f*f)continue;var d=Math.sqrt(d2);
  h+=r[3]*Math.exp(-tau/7-d/500)*Math.cos(6.283185307*(d-f)/r[4])}return h}
function ring(S,x,z,amp,lam){S.rings.push([x,z,S.t,amp,lam,Math.sqrt(G*lam/(2*Math.PI))]);if(S.rings.length>8)S.rings.shift()}
// ---------- 事件 ----------
function ev(S,type,b,p,ex){var e={t:+S.t.toFixed(3),tf:Math.round(S.tf),type:type};if(b)e.b=b.id;if(p)e.p=[+p[0].toFixed(2),+p[1].toFixed(2),+p[2].toFixed(2)];if(ex)for(var k in ex)e[k]=ex[k];S.ev.push(e);return e}
// ---------- 箱形艙被水平面切（解析）：盒 [0,L0]×[0,L1]×[0,L2]，u>0，u·p≤s；OUT＝[V, dV/ds, 一次矩 x,y,z] ----------
var BO=[0,0,0,0,0];
function bcut(L0,L1,L2,u0,u1,u2,s){var V=0,A=0,m0=0,m1=0,m2=0,k,c0,c1,c2,t,sg,t3,q;
  for(k=0;k<8;k++){c0=(k&1)?L0:0;c1=(k&2)?L1:0;c2=(k&4)?L2:0;t=s-(u0*c0+u1*c1+u2*c2);if(t<=0)continue;sg=(((k&1)+((k>>1)&1)+((k>>2)&1))&1)?-1:1;t3=t*t*t;V+=sg*t3;A+=sg*t*t;q=t/4;m0+=sg*t3*(c0+q/u0);m1+=sg*t3*(c1+q/u1);m2+=sg*t3*(c2+q/u2)}
  var p=u0*u1*u2;BO[0]=V/(6*p);BO[1]=A/(2*p);BO[2]=m0/(6*p);BO[3]=m1/(6*p);BO[4]=m2/(6*p);return BO[0]}
var CW=[0,0,0];
// 解艙內自由液面：us（船座標的「上」，已延遲）；設定 c.s、c.d、c.cw、c.fa
function level(c){var du=c.us[0]+c.us[1]*3+c.us[2]*7;if(Math.abs(c.Vw-c.lv)<1e-4*c.cap+1e-6&&Math.abs(du-c.lu)<2e-5)return;c.lv=c.Vw;c.lu=du;var u0=c.us[0],u1=c.us[1],u2=c.us[2],f0=u0<0,f1=u1<0,f2=u2<0,a0=Math.max(Math.abs(u0),1e-3),a1=Math.max(Math.abs(u1),1e-3),a2=Math.max(Math.abs(u2),1e-3);
  var L0=c.x1-c.x0,L1=c.y1-c.y0,L2=c.z1-c.z0,lo0=f0?-c.x1:c.x0,lo1=f1?-c.y1:c.y0,lo2=f2?-c.z1:c.z0,smax=a0*L0+a1*L1+a2*L2,r=c.cap/c.vb,Vt=Math.min(c.Vw/r,c.vb),s=c.s,k,v;
  if(Vt<=1e-6){c.s=0;c.fa=0;c.d=a0*lo0+a1*lo1+a2*lo2;c.cw[0]=(c.x0+c.x1)/2;c.cw[1]=c.y0;c.cw[2]=(c.z0+c.z1)/2;return}
  if(Vt>=c.vb*.9999){s=smax;bcut(L0,L1,L2,a0,a1,a2,s)}
  else{if(!(s>0&&s<smax))s=smax*Vt/c.vb;var lo=0,hi=smax,ok=0;
    for(k=0;k<5;k++){v=bcut(L0,L1,L2,a0,a1,a2,s)-Vt;if(Math.abs(v)<Vt*2e-3+.05){ok=1;break}if(v>0)hi=Math.min(hi,s);else lo=Math.max(lo,s);var ds=BO[1]>1e-6?-v/BO[1]:0,ns=s+ds;if(!(ns>lo&&ns<hi))ns=(lo+hi)/2;s=ns}
    if(!ok){for(k=0;k<30;k++){s=(lo+hi)/2;v=bcut(L0,L1,L2,a0,a1,a2,s)-Vt;if(v>0)hi=s;else lo=s;if(hi-lo<1e-4)break}}}
  var V=BO[0]>1e-9?BO[0]:1e-9,x=BO[2]/V+lo0,y=BO[3]/V+lo1,z=BO[4]/V+lo2;c.cw[0]=f0?-x:x;c.cw[1]=f1?-y:y;c.cw[2]=f2?-z:z;c.s=s;c.fa=BO[1];c.d=s+a0*lo0+a1*lo1+a2*lo2}
// 艙內水面相對某點的高差（沿延遲的「上」方向；>0＝該點在水面下）
function eIn(c,x,y,z){if(c.Vw<=1e-6)return -1e9;var u=c.us,f0=u[0]<0?-1:1,f1=u[1]<0?-1:1,f2=u[2]<0?-1:1;return c.d-(Math.max(Math.abs(u[0]),1e-3)*f0*x+Math.max(Math.abs(u[1]),1e-3)*f1*y+Math.max(Math.abs(u[2]),1e-3)*f2*z)}
// ---------- 命中 → 破口 ----------
function findComp(S,x,y,z,bid){var best=-1,bd=1e9;for(var k=0;k<S.C.length;k++){var c=S.C[k];if(bid!=null&&c.b!==bid)continue;if(z<c.z0-.01||z>c.z1+.01||y<c.y0-.6||y>c.y1+.6)continue;var dx=x<c.x0?c.x0-x:x>c.x1?x-c.x1:0;if(dx<bd){bd=dx;best=k}}return best}
function bodyAtZ(S,z){for(var k=0;k<S.B.length;k++){var b=S.B[k];if(b.kind!=='turret'&&b.alive&&z>=b.z0-1e-6&&z<=b.z1+1e-6)return b}return null}
function addHole(S,c,x,y,z,A,kind){for(var k=0;k<S.H.length;k++){var h=S.H[k];if(h.c===c&&Math.abs(h.x-x)<2&&Math.abs(h.y-y)<2&&Math.abs(h.z-z)<4){h.A+=A;return h}}if(kind!=='open')S.C[c].holed=1;var o=new Hole({c:c,x:x,y:y,z:z,A:A,k:kind});S.H.push(o);return o}
var WP=[0,0,0];
function hit(S,w,x,y,z,ex){var o=S.o,M=MD,P=[0,0,0,0,0,0,0];z=Math.max(-ZHT,Math.min(ZHT,z));var b=bodyAtZ(S,z);if(!b)return;var sd=x>0?1:x<0?-1:0;stp(z,P);
  var key=(sd<0?'P':'S')+Math.round(z/12),nh=S.hitN[key]=(S.hitN[key]||0)+1,e;
  if(w==='torp'||w==='hpn'||w==='near'){if(!sd)sd=-1;var yy=w==='torp'?o.torpY:w==='near'?-3:Math.min(y,1)-1.8,xx=sd*Math.max(.5,hb(P,yy)-.3),A=w==='torp'?o.torpA:w==='near'?.8:4.5;
    var c=findComp(S,xx,yy,z,b.id);if(c>=0){addHole(S,c,xx,yy,z,A,w);var C=S.C[c];
      // 內側隔壁：同一處再中彈破口變大（魚雷 0.5、1.6、3.0 m²）
      var inn=-1,id=-1;for(var k=0;k<S.L.length;k++){var l=S.L[k];if(l.a!==c&&l.b!==c)continue;var n=l.a===c?l.b:l.a,N=S.C[n];if(N.b!==b.id||N.kind==='up')continue;if(z<N.z0-1||z>N.z1+1)continue;var dx=Math.abs((N.x0+N.x1)/2)-Math.abs((C.x0+C.x1)/2);if(dx<0&&(inn<0||Math.abs(dx)<id)){inn=k;id=Math.abs(dx)}}
      if(inn>=0&&w!=='near')S.L[inn].A+=(w==='torp'?o.inner:o.inner*.5)*(nh===1?1:nh===2?3.2:6)}
    if(y>1.5&&w==='hpn')S.F.push({x:xx,y:3,z:z,s:1,tf:S.tf+2400,b:b.id});
    wpt(b,xx,yy,z,WP);e=ev(S,'hit',b,WP,{w:w,side:sd,below:1,r:+Math.sqrt(A/Math.PI).toFixed(2),E:w==='torp'?1.5:w==='near'?.4:1,lp:[+xx.toFixed(2),+yy.toFixed(2),+z.toFixed(2)]});if(w!=='hpn')ring(S,WP[0],WP[2],(w==='torp'?1.2:.5)*SW,50);
    if(SM&&w==='torp')for(var e3=0;e3<=M.NS;e3++){var d3=Math.abs(M.E[e3]-z);if(d3<11*SR)S.dmg[e3]*=1-(o.tdmg==null?.86:o.tdmg)*(1-d3/(11*SR))}}   // 小艦：一枚魚雷就會炸斷龍骨與舷側的縱向強度
  else if(w==='bomb'||w==='agm'){var dk=M.YD[tStrip(z)];if(w==='bomb'&&y>dk-1.5){var c2=findComp(S,x,D.bombY||6,z,b.id);if(c2>=0)addHole(S,c2,x,dk-.2,z,3,'deck')}else{var xx2=sd*Math.max(.5,hb(P,y)-.3),c3=findComp(S,xx2,y,z,b.id);if(c3>=0)addHole(S,c3,xx2,y,z,w==='agm'?2:3,w)}
    S.F.push({x:x,y:y,z:z,s:w==='bomb'?1.2:.8,tf:S.tf+3000,b:b.id});wpt(b,x,y,z,WP);ev(S,'hit',b,WP,{w:w,side:sd,below:0,r:w==='bomb'?2:1.2,E:w==='bomb'?1:.7,lp:[x,y,z]})}
  else if(w==='keel'){var Q=ex&&ex.Q||300,dep=ex&&ex.depth||7,y0=M.YK[tStrip(z)]-dep,Tb=2.11*Math.pow(Q,1/3)/Math.pow(-y0+10,5/6);
    for(var s2=-1;s2<=1;s2+=2){var c4=findComp(S,s2*3,D.half?M.YK[tStrip(z)]+1.9:-8.5,z,b.id);if(c4>=0)addHole(S,c4,s2*2,D.half?M.YK[tStrip(z)]+.6:-9.8,z,12,'keel')}
    S.kick.push([b.id,0,y0+2,z,1.6e5*Q/300,S.t,.15],[b.id,0,y0+2,z,-.45e5*Q/300,S.t+Tb*.5,.3],[b.id,0,y0+2,z,.8e5*Q/300,S.t+Tb,.15]);
    for(var e2=0;e2<=M.NS;e2++){var dd=Math.abs(M.E[e2]-z);if(dd<14)S.dmg[e2]*=1-.5*Math.max(0,1-dd/14)}
    wpt(b,0,y0,z,WP);ev(S,'keelBlast',b,WP,{Q:Q,T:+Tb.toFixed(2),depth:dep,lp:[0,y0,z]});ring(S,WP[0],WP[2],2.2,60)}
  else if(w==='mag'){var mi=-1;for(var m=0;m<S.MG.length;m++)if(z>=MAGS[m][1]-8&&z<=MAGS[m][2]+8&&(mi<0||!D.half))mi=m;if(mi<0)mi=1;magBoom(S,mi,'direct')}}
// ---------- 剛體 ----------
var TB=[0,0,0];
function hydro(S,b,SF,dtn){var M=MD,o=S.o,R=b.R,X=b.X,g=b.gc,ra=R[3],rb=R[4],rc=R[5],e0x=R[0],e0y=R[3],e0z=R[6],e1x=R[1],e1y=R[4],e1z=R[7],e2x=R[2],e2y=R[5],e2z=R[8];
  var fx=0,fy=0,fz=0,tx=0,ty=0,tz=0,Vd=0,i,dm=o.damp,useW=S.rings.length>0,W0=b.V[0],W1=b.V[1],W2=b.V[2],w0=b.W[0],w1=b.W[1],w2=b.W[2],sub=0;
  for(i=b.i0;i<b.i1;i++){var zr=M.Z[i]-g[2],ox=-R[0]*g[0]-R[1]*g[1]+R[2]*zr,oy=-R[3]*g[0]-R[4]*g[1]+R[5]*zr,oz=-R[6]*g[0]-R[7]*g[1]+R[8]*zr;
    var wl=useW?waterH(S,X[0]+ox,X[2]+oz):0,c=X[1]+oy-wl,rm=M.RM[i],yk=M.YK[i],yd=M.YD[i];
    var hmin=c+(rb>0?rb*yk:rb*yd)-Math.abs(ra)*rm,hmax=c+(rb>0?rb*yd:rb*yk)+Math.abs(ra)*rm,A,cx,cy,o8=i*8;
    if(hmax<=0){A=M.AF[i];cx=0;cy=M.YF[i];SF[o8]=NaN}else if(hmin>=0){SF[o8]=NaN;SF[o8+7]=-SF[o8+6]/dtn;SF[o8+6]=0;continue}
    else{A=clip(i,ra,rb,c);cx=CL[0];cy=CL[1];if(CL[2]===CL[2]){var ax=CL[2],ay=CL[3]-g[1],bx=CL[4],by=CL[5]-g[1],gx=-g[0];
        // a＝左舷側（x 較小）
        if(ax>bx){var t1=ax;ax=bx;bx=t1;t1=ay;ay=by;by=t1}
        SF[o8]=X[0]+R[0]*(ax+gx)+R[1]*ay+R[2]*zr;SF[o8+1]=X[1]+R[3]*(ax+gx)+R[4]*ay+R[5]*zr;SF[o8+2]=X[2]+R[6]*(ax+gx)+R[7]*ay+R[8]*zr;
        SF[o8+3]=X[0]+R[0]*(bx+gx)+R[1]*by+R[2]*zr;SF[o8+4]=X[1]+R[3]*(bx+gx)+R[4]*by+R[5]*zr;SF[o8+5]=X[2]+R[6]*(bx+gx)+R[7]*by+R[8]*zr}else SF[o8]=NaN}
    SF[o8+7]=(A-SF[o8+6])/dtn;SF[o8+6]=A;
    if(A<=0)continue;var dV=A*M.DZE[i],f=RHO*G*dV;Vd+=dV;
    var lx=cx-g[0],ly=cy-g[1],rx=R[0]*lx+R[1]*ly+R[2]*zr,ry=R[3]*lx+R[4]*ly+R[5]*zr,rz=R[6]*lx+R[7]*ly+R[8]*zr;
    fy+=f;tx-=rz*f;tz+=rx*f;
    // 阻尼：點速度分解到船軸（橫向、垂向二次阻力＋線性；軸向摩擦）
    var vx=W0+w1*rz-w2*ry,vy=W1+w2*rx-w0*rz,vz=W2+w0*ry-w1*rx,va=vx*e0x+vy*e0y+vz*e0z,vb=vx*e1x+vy*e1y+vz*e1z,vc=vx*e2x+vy*e2y+vz*e2z;
    var rmw=2*rm,dz=M.DZ[i],lxp=A/rmw,lyp=rmw*Math.min(1,A/(.35*M.AF[i]+1e-6)),q=.5*RHO*dm*dz;
    var Fa=-(q*lxp*Math.abs(va)+.05*RHO*A*dz*dm)*va,Fb=-(q*lyp*Math.abs(vb)+.05*RHO*A*dz*dm)*vb,Fc=-.5*RHO*.006*(2*lxp+lyp)*dz*Math.abs(vc)*vc*dm;
    if((i===b.i0&&b.cut0)||(i===b.i1-1&&b.cut1)||i===0||i===M.NS-1)Fc-=.5*RHO*.9*A*Math.abs(vc)*vc*dm;
    var Dx=e0x*Fa+e1x*Fb+e2x*Fc,Dy=e0y*Fa+e1y*Fb+e2y*Fc,Dz=e0z*Fa+e1z*Fb+e2z*Fc;
    // 興波阻尼（垂盪、縱搖）：跨水面的站，依水線弦長
    if(A<M.AF[i]*.999){var ch=SF[o8]===SF[o8]?Math.hypot(SF[o8+3]-SF[o8],SF[o8+5]-SF[o8+2]):rmw;Dy-=7*dm*ch*dz*vy}
    fx+=Dx;fy+=Dy;fz+=Dz;tx+=ry*Dz-rz*Dy;ty+=rz*Dx-rx*Dz;tz+=rx*Dy-ry*Dx}
  b.fr[0]+=fx;b.fr[1]+=fy;b.fr[2]+=fz;b.tq[0]+=tx;b.tq[1]+=ty;b.tq[2]+=tz;
  b.dVdt=(Vd-b.Vd)/dtn;b.Vd=Vd;b.sub=b.Vf>0?Math.min(1,Vd/b.Vf):0}
function forces(S,b){var o=S.o,R=b.R,g=b.gc,i,k;b.fr[1]-=b.m*G;
  // 艙內水重（形心由 level() 給）；縱傾誇張旋鈕：放大水重的縱向力臂
  var mw=0,te=o.te||0;for(k=0;k<S.C.length;k++){var c=S.C[k];if(c.b!==b.id||c.Vw<=1e-6)continue;var m=RHO*c.Vw*G,lx=c.cw[0]-g[0],ly=c.cw[1]-g[1],lz=(c.cw[2]-g[2])*(1+te);mw+=RHO*c.Vw;
    var rx=R[0]*lx+R[1]*ly+R[2]*lz,rz=R[6]*lx+R[7]*ly+R[8]*lz;b.fr[1]-=m;b.tq[0]+=rz*m;b.tq[2]-=rx*m}b.mw=mw;
  // 橫搖阻尼（線性，ζ）＋扶正旋鈕
  var wz=b.W[0]*R[2]+b.W[1]*R[5]+b.W[2]*R[8],Iz=b.I[2]*1.25,om=2*Math.PI/TRL,cr=2*o.rollZ*Iz*om*Math.min(1,Math.max(.15,b.sub*1.9))*o.damp,tr=-cr*wz;
  if(o.ua>0&&b.kind!=='turret'){var ph=Math.atan2(-R[3],R[4]),cp=Math.sqrt(Math.max(0,1-R[5]*R[5])),Kr=b.m*G*o.uaGM;tr+=o.ua*cp*(Kr*Math.sin(ph-(o.uaRoll||0)*D2R)-2*.8*Math.sqrt(Kr*Iz)*wz)}
  var sfq=Math.min(1,b.sub*1.9);tr-=o.rollQ*Iz*Math.abs(wz)*wz*sfq;
  b.tq[0]+=R[2]*tr;b.tq[1]+=R[5]*tr;b.tq[2]+=R[8]*tr;var wx=b.W[0]*R[0]+b.W[1]*R[3]+b.W[2]*R[6],tp=-o.pitchQ*b.I[0]*1.9*Math.abs(wx)*wx*sfq;b.tq[0]+=R[0]*tp;b.tq[1]+=R[3]*tp;b.tq[2]+=R[6]*tp;
  // 外力脈衝（龍骨下爆炸的衝擊波與氣泡脈動）
  for(k=0;k<S.kick.length;k++){var K=S.kick[k];if(K[0]!==b.id||S.t<K[5]||S.t>K[5]+K[6])continue;var F=K[4]/K[6];wpt(b,K[1],K[2],K[3],WP);var px=WP[0]-b.X[0],pz=WP[2]-b.X[2];b.fr[1]+=F;b.tq[0]-=pz*F;b.tq[2]+=px*F}
  // 海底
  if(b.X[1]<SEA+60){var lo=0;for(k=0;k<8;k++){var zz=k&1?b.z1-2:b.z0+2,ii=tStrip(zz),yy=k&2?MD.YD[ii]:MD.YK[ii],xx=(k&4?1:-1)*MD.RM[ii];wpt(b,xx,yy,zz,WP);var pen=SEA-WP[1];if(pen>0){lo=1;var rx2=WP[0]-b.X[0],ry2=WP[1]-b.X[1],rz2=WP[2]-b.X[2],vy2=b.V[1]+b.W[2]*rx2-b.W[0]*rz2,vx2=b.V[0]+b.W[1]*rz2-b.W[2]*ry2,vz2=b.V[2]+b.W[0]*ry2-b.W[1]*rx2,
      Fy=b.m*(1.2*pen)-b.m*.35*Math.min(0,vy2)*1.5,Fx=-b.m*.12*vx2,Fz=-b.m*.12*vz2;b.fr[0]+=Fx;b.fr[1]+=Fy;b.fr[2]+=Fz;b.tq[0]+=ry2*Fz-rz2*Fy;b.tq[1]+=rz2*Fx-rx2*Fz;b.tq[2]+=rx2*Fy-ry2*Fx}}
    if(lo){if(!b.f.bottom){b.f.bottom=1;ev(S,'bottom',b,b.X,{v:+(-b.V[1]).toFixed(2)})}b.bt+=DT}}}
function integ(S,b){var o=S.o,R=b.R,sub=b.sub,m=b.m+b.mw,fr=b.fr,tq=b.tq,ax,ay,az;
  // 線加速度：船軸方向的附加質量
  sub=Math.min(1,sub*1.9);var f0=R[0]*fr[0]+R[3]*fr[1]+R[6]*fr[2],f1=R[1]*fr[0]+R[4]*fr[1]+R[7]*fr[2],f2=R[2]*fr[0]+R[5]*fr[1]+R[8]*fr[2],a0=f0/(m+b.m*.6*sub),a1=f1/(m+b.m*.9*sub),a2=f2/(m+b.m*.05*sub);
  ax=R[0]*a0+R[1]*a1+R[2]*a2;ay=R[3]*a0+R[4]*a1+R[5]*a2;az=R[6]*a0+R[7]*a1+R[8]*a2;
  var V=b.V,X=b.X,W=b.W;V[0]+=ax*DT;V[1]+=ay*DT;V[2]+=az*DT;
  var w0=R[0]*W[0]+R[3]*W[1]+R[6]*W[2],w1=R[1]*W[0]+R[4]*W[1]+R[7]*W[2],w2=R[2]*W[0]+R[5]*W[1]+R[8]*W[2],t0=R[0]*tq[0]+R[3]*tq[1]+R[6]*tq[2],t1=R[1]*tq[0]+R[4]*tq[1]+R[7]*tq[2],t2=R[2]*tq[0]+R[5]*tq[1]+R[8]*tq[2];
  var I0=b.I[0]*(1+.9*sub)+b.mw*600,I1=b.I[1]*(1+.9*sub)+b.mw*600,I2=b.I[2]*(1+.25*sub)+b.mw*30;
  var h0=I0*w0,h1=I1*w1,h2=I2*w2;w0+=(t0-(w1*h2-w2*h1))/I0*DT;w1+=(t1-(w2*h0-w0*h2))/I1*DT;w2+=(t2-(w0*h1-w1*h0))/I2*DT;
  W[0]=R[0]*w0+R[1]*w1+R[2]*w2;W[1]=R[3]*w0+R[4]*w1+R[5]*w2;W[2]=R[6]*w0+R[7]*w1+R[8]*w2;
  if(o.lock3){V[0]=0;V[2]=0;W[1]=0}
  X[0]+=V[0]*DT;X[1]+=V[1]*DT;X[2]+=V[2]*DT;
  var q=b.q,qx=q[0],qy=q[1],qz=q[2],qw=q[3],h=.5*DT;q[0]+=h*(qw*W[0]+W[1]*qz-W[2]*qy);q[1]+=h*(qw*W[1]+W[2]*qx-W[0]*qz);q[2]+=h*(qw*W[2]+W[0]*qy-W[1]*qx);q[3]-=h*(W[0]*qx+W[1]*qy+W[2]*qz);
  var n=Math.sqrt(q[0]*q[0]+q[1]*q[1]+q[2]*q[2]+q[3]*q[3]);q[0]/=n;q[1]/=n;q[2]/=n;q[3]/=n;
  fr[0]=fr[1]=fr[2]=tq[0]=tq[1]=tq[2]=0;rot(b)}
// 砲塔（脫落後）：球形近似
function turStep(S,b){var X=b.X,V=b.V,r=b.r,h=X[1]-waterH(S,X[0],X[2]),s=h>r?0:h<-r?1:(r-h)/(2*r),Fb=RHO*b.vol*s*G,sp=Math.sqrt(V[0]*V[0]+V[1]*V[1]+V[2]*V[2]),cd=.5*RHO*(s>0?1:.0015)*Math.PI*r*r*sp;
  if(!b.f.spl&&h<r*.5&&V[1]<-2){b.f.spl=1;ev(S,'splash',b,X,{r:+(r*3+Math.min(40,-V[1])).toFixed(1),v:+(-V[1]).toFixed(1),m:b.m,id:b.name});ring(S,X[0],X[2],.8,40)}
  V[0]+=(-cd*V[0])/b.m*DT;V[1]+=(Fb/b.m-G-cd*V[1]/b.m)*DT;V[2]+=(-cd*V[2])/b.m*DT;if(X[1]<SEA+r){V[1]=Math.max(V[1],0);V[0]*=.9;V[2]*=.9;if(!b.f.bottom){b.f.bottom=1;ev(S,'bottom',b,X,{v:0})}b.bt+=DT}
  X[0]+=V[0]*DT;X[1]+=V[1]*DT;X[2]+=V[2]*DT;var W=b.W,k=s>0?.4:.02;W[0]*=1-k*DT;W[1]*=1-k*DT;W[2]*=1-k*DT;
  var q=b.q,qx=q[0],qy=q[1],qz=q[2],qw=q[3],hh=.5*DT;q[0]+=hh*(qw*W[0]+W[1]*qz-W[2]*qy);q[1]+=hh*(qw*W[1]+W[2]*qx-W[0]*qz);q[2]+=hh*(qw*W[2]+W[0]*qy-W[1]*qx);q[3]-=hh*(W[0]*qx+W[1]*qy+W[2]*qz);
  var n=Math.sqrt(q[0]*q[0]+q[1]*q[1]+q[2]*q[2]+q[3]*q[3]);q[0]/=n;q[1]/=n;q[2]/=n;q[3]/=n;rot(b);b.sub=s;b.Vd=b.vol*s}
// 鉸鏈（分段後、撕離前）：錨點罰函數＋相對轉角彈簧（鉸鏈軸 x 軟、其他兩軸硬）
var JA=[0,0,0],JB=[0,0,0];
function joint(S,J){var a=S.B[J.a],b=S.B[J.b],o=S.o;wpt(a,J.p[0],J.p[1],J.p[2],JA);wpt(b,J.p[0],J.p[1],J.p[2],JB);
  var ra0=JA[0]-a.X[0],ra1=JA[1]-a.X[1],ra2=JA[2]-a.X[2],rb0=JB[0]-b.X[0],rb1=JB[1]-b.X[1],rb2=JB[2]-b.X[2];
  var va0=a.V[0]+a.W[1]*ra2-a.W[2]*ra1,va1=a.V[1]+a.W[2]*ra0-a.W[0]*ra2,va2=a.V[2]+a.W[0]*ra1-a.W[1]*ra0,vb0=b.V[0]+b.W[1]*rb2-b.W[2]*rb1,vb1=b.V[1]+b.W[2]*rb0-b.W[0]*rb2,vb2=b.V[2]+b.W[0]*rb1-b.W[1]*rb0;
  var mr=1.6*a.m*b.m/(a.m+b.m),om=5,k=mr*om*om,cc=2*.8*mr*om,F0=k*(JB[0]-JA[0])+cc*(vb0-va0),F1=k*(JB[1]-JA[1])+cc*(vb1-va1),F2=k*(JB[2]-JA[2])+cc*(vb2-va2);
  a.fr[0]+=F0;a.fr[1]+=F1;a.fr[2]+=F2;b.fr[0]-=F0;b.fr[1]-=F1;b.fr[2]-=F2;
  a.tq[0]+=ra1*F2-ra2*F1;a.tq[1]+=ra2*F0-ra0*F2;a.tq[2]+=ra0*F1-ra1*F0;b.tq[0]-=rb1*F2-rb2*F1;b.tq[1]-=rb2*F0-rb0*F2;b.tq[2]-=rb0*F1-rb1*F0;
  // 相對轉動（a 座標）：q_rel＝a⁻¹·b
  var p=a.q,q=b.q,x=p[3]*q[0]-p[0]*q[3]-p[1]*q[2]+p[2]*q[1],y=p[3]*q[1]-p[1]*q[3]-p[2]*q[0]+p[0]*q[2],z=p[3]*q[2]-p[2]*q[3]-p[0]*q[1]+p[1]*q[0],w=p[3]*q[3]+p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
  if(w<0){x=-x;y=-y;z=-z;w=-w}var s=Math.sqrt(x*x+y*y+z*z),an=2*Math.atan2(s,w),f=s>1e-9?an/s:2;var th0=x*f,th1=y*f,th2=z*f;J.th=th0;
  var R=a.R,dw0=b.W[0]-a.W[0],dw1=b.W[1]-a.W[1],dw2=b.W[2]-a.W[2],o0=R[0]*dw0+R[3]*dw1+R[6]*dw2,o1=R[1]*dw0+R[4]*dw1+R[7]*dw2,o2=R[2]*dw0+R[5]*dw1+R[8]*dw2;
  var Ir=Math.min(a.I[0],b.I[0])*1.5,Ka=Ir*4*4,Ca=2*.8*Ir*4,kh=Ka*o.hinge*Math.pow(Math.max(0,1-J.c),2),ch=Ca*.15;
  var T0=kh*th0+ch*o0,T1=Ka*th1+Ca*o1,T2=D.half?Math.min(a.I[2],b.I[2])*(20*th2+7*o2):Ka*th2+Ca*o2,W0=R[0]*T0+R[1]*T1+R[2]*T2,W1=R[3]*T0+R[4]*T1+R[5]*T2,W2=R[6]*T0+R[7]*T1+R[8]*T2;
  a.tq[0]+=W0;a.tq[1]+=W1;a.tq[2]+=W2;b.tq[0]-=W0;b.tq[1]-=W1;b.tq[2]-=W2}
// ---------- 進水（每 2 步）----------
function water(S,dt2){var o=S.o,tc=S.tce,k,c,b,C=S.C,i;
  for(k=0;k<C.length;k++){c=C[k];b=S.B[c.b];if(!b.alive)continue;var R=b.R,u0=R[3],u1=R[4],u2=R[5],L=Math.max(c.x1-c.x0,c.z1-c.z0),tau=.8+.04*L,a=Math.min(1,dt2/tau),us=c.us;
    us[0]+=(u0-us[0])*a;us[1]+=(u1-us[1])*a;us[2]+=(u2-us[2])*a;var n=Math.sqrt(us[0]*us[0]+us[1]*us[1]+us[2]*us[2]);us[0]/=n;us[1]/=n;us[2]/=n;level(c);c.qo=0;c.op=0}
  // 破口：海水↔艙
  for(k=0;k<S.H.length;k++){var h=S.H[k];c=C[h.c];b=S.B[c.b];if(!b.alive)continue;wpt(b,h.x,h.y,h.z,WP);var eo=(S.rings.length?waterH(S,WP[0],WP[2]):0)-WP[1],ei=eIn(c,h.x,h.y,h.z),Po=Math.max(0,eo),full=c.Vw>=c.cap*.995,Pi=full&&c.op?Po:Math.max(0,ei)+c.pa,Q=0;if(eo>0&&h.A>.5)c.op=1;
    if(ei<0&&c.sealed&&(eo<0||h.A>=2)){c.sealed=0;if(c.pa>.3)jet(S,c,b,h,eo)}
    if(Po>Pi&&eo>0&&c.Vw<c.cap)Q=.62*h.A*Math.sqrt(2*G*(Po-Pi));else if(Pi>Po&&ei>0&&c.Vw>0)Q=-.62*h.A*Math.sqrt(2*G*(Pi-Po));
    var dV=Q*dt2*tc;if(dV>0)dV=Math.min(dV,c.cap-c.Vw);else dV=Math.max(dV,-c.Vw);c.Vw+=dV;h.q=Q;if(Q<0)c.qo-=Q;
    if(Q<-4&&eo<0&&S.t-c.dr>5){c.dr=S.t;ev(S,'drain',b,WP,{rate:+(-Q).toFixed(1),comp:c.id,lp:[h.x,h.y,h.z]})}}
  // 艙↔艙（隔艙壁滲漏、破裂）
  for(k=0;k<S.L.length;k++){var l=S.L[k],A_=C[l.a],B_=C[l.b];if(A_.b!==B_.b&&!l.x)continue;if(A_.Vw<=0&&B_.Vw<=0&&!A_.op&&!B_.op&&A_.pa<=0&&B_.pa<=0)continue;var p=l.p,ea=eIn(A_,p[0],p[1],p[2]),eb=eIn(B_,p[0],p[1],p[2]),fa=A_.op&&A_.Vw>=A_.cap*.995,fb=B_.op&&B_.Vw>=B_.cap*.995,sh=0;
    if(fa||fb){wpt(S.B[A_.b],p[0],p[1],p[2],WP);sh=Math.max(0,-WP[1])}if(fa)ea=Math.max(ea,.01);if(fb)eb=Math.max(eb,.01);
    var Pa=fa?sh:Math.max(0,ea)+A_.pa,Pb=fb?sh:Math.max(0,eb)+B_.pa,dP=Pa-Pb;
    if(Math.abs(dP)>l.pf&&!l.f){l.f=1;l.A=Math.max(l.A,2.5);b=S.B[A_.b];wpt(b,p[0],p[1],p[2],WP);ev(S,'bulkhead',b,WP,{a:A_.id,b:B_.id,z:+p[2].toFixed(1)})}
    var src=dP>0?A_:B_,dst=dP>0?B_:A_,es=dP>0?ea:eb;if(es<=0||dst.Vw>=dst.cap||src.Vw<=0)continue;var q=.62*l.A*Math.sqrt(2*G*Math.abs(dP)),dv=Math.min(q*dt2*tc,src.Vw,dst.cap-dst.Vw);if(src.op&&src.Vw>=src.cap*.995){dst.Vw+=dv;if(dst.Vw>=dst.cap*.995)dst.op=1}else{src.Vw-=dv;dst.Vw+=dv}}
  // 深水內爆：完全沒入的剛體，未滿的艙在 o.implode m 以下破裂（氣泡湧出）
  for(k=0;k<C.length;k++){c=C[k];if(c.imp||c.Vw>=c.cap*.98)continue;b=S.B[c.b];if(!b.alive||b.sub<.99)continue;var cx=(c.x0+c.x1)/2,cy=(c.y0+c.y1)/2,cz=(c.z0+c.z1)/2;wpt(b,cx,cy,cz,WP);if(-WP[1]>o.implode){c.imp=1;c.sealed=0;addHole(S,k,cx,cy,cz,3,'imp');ev(S,'airJet',b,WP,{rate:+((c.cap-c.Vw)/2).toFixed(0),comp:c.id,dur:2,under:1,imp:1,lp:[cx,cy,cz]})}}
  // 被困空氣
  for(k=0;k<C.length;k++){c=C[k];if(!c.sealed){c.pa=0;c.Va0=c.cap-c.Vw;continue}var Va=Math.max(c.cap-c.Vw,c.cap*.02);c.pa=Math.max(0,10.33*(c.Va0/Va-1));
    if(c.pa>o.pBurst){b=S.B[c.b];c.sealed=0;wpt(b,(c.x0+c.x1)/2,c.y1,(c.z0+c.z1)/2,WP);ev(S,'airJet',b,WP,{rate:+(Va/3).toFixed(0),comp:c.id,dur:3,lp:[(c.x0+c.x1)/2,c.y1,(c.z0+c.z1)/2]});c.pa=0}}
  // 反注水 AI（傾斜 >2.5° 啟動、<0.8° 停；16° 後效率降到 1/4；停電停止）
  var mb=mainBody(S);if(mb&&mb.kind==='hull'){var R2=mb.R,ls0=Math.atan2(-R2[3],R2[4])*R2D;S.lsF=(S.lsF||0)+(ls0-(S.lsF||0))*Math.min(1,dt2/8)}
  if(o.cf&&S.pw&&mb&&mb.kind==='hull'){var ls=S.lsF;if(!S.cfOn&&Math.abs(ls)>2.5)S.cfOn=1;if(S.cfOn&&Math.abs(ls)<1)S.cfOn=0;
    if(S.cfOn&&Math.abs(ls)<60){var hs=ls>0?-1:1,eff=Math.abs(ls)>16?.25:1,want=o.cfRate*eff*Math.max(.15,Math.min(1,(Math.abs(ls)-1)/6))*dt2*tc,lv=0;
      for(var pass=0;pass<(D.cfp||3)&&want>0;pass++){var best=-1,bf=2;for(k=0;k<C.length;k++){c=C[k];if(c.side!==hs||c.b!==mb.id)continue;if(pass===0?c.kind!=='void':pass===1?(c.kind!=='boil'&&c.kind!=='eng'||c.zn[1]!=='O'||Math.abs(ls)<8):(c.kind!=='boil'&&c.kind!=='eng'&&c.kind!=='end'||Math.abs(ls)<10))continue;if(c.holed)continue;var fr=c.Vw/c.cap;if(fr<.98&&fr<bf){bf=fr;best=k}}
        if(best>=0){c=C[best];var dv2=Math.min(want,c.cap-c.Vw);c.Vw+=dv2;want-=dv2;S.cfV=(S.cfV||0)+dv2}}}}}
function jet(S,c,b,h,eo){var Va=c.cap-c.Vw;wpt(b,h.x,h.y,h.z,WP);ev(S,'airJet',b,WP,{rate:+(Va/2).toFixed(0),comp:c.id,dur:2,under:eo>0?1:0,lp:[h.x,h.y,h.z]})}
function mainBody(S){var best=null;for(var k=0;k<S.B.length;k++){var b=S.B[k];if(b.alive&&b.kind!=='turret'&&(!best||b.m>best.m))best=b}return best}
// ---------- 船體梁：彎矩、起裂、分段、撕離 ----------
var QX=null,QY=null,QM=null;
function bend(S,b,out){var M=MD,R=b.R,i,k,n=b.i1-b.i0;if(!QX){QX=new Float64Array(M.NS);QY=new Float64Array(M.NS);QM=new Float64Array(M.NS)}
  var ex=R[3],ey=R[4],g=b.gc;for(i=b.i0;i<b.i1;i++){var f=RHO*G*M.DZE[i]*SFA[i]-M.W[i]*G;QX[i]=f*ex;QY[i]=f*ey;QM[i]=M.W[i]}
  for(k=0;k<TUR.length;k++)if(S.tur[k].b===b.id){i=tStrip(TUR[k][3]);QX[i]-=TUR[k][4]*G*ex;QY[i]-=TUR[k][4]*G*ey;QM[i]+=TUR[k][4]}
  for(k=0;k<S.C.length;k++){var c=S.C[k];if(c.b!==b.id||c.Vw<=1e-6)continue;var w=RHO*c.Vw,L=c.z1-c.z0,j0=Math.max(b.i0,tStrip(c.z0+1e-3)),j1=Math.min(b.i1-1,tStrip(c.z1-1e-3));for(i=j0;i<=j1;i++){var ov=Math.min(M.E[i+1],c.z1)-Math.max(M.E[i],c.z0);if(ov<=0)continue;var ww=w*ov/L;QX[i]-=ww*G*ex;QY[i]-=ww*G*ey;QM[i]+=ww}}
  for(i=b.i0;i<b.i1;i++){var K=S.kick;for(k=0;k<K.length;k++){var kk=K[k];if(kk[0]!==b.id||S.t<kk[5]||S.t>kk[5]+kk[6]||tStrip(kk[3])!==i)continue;var F=kk[4]/kk[6];QX[i]+=F*ex;QY[i]+=F*ey}}
  var sm=0,smz=0,sz2=0,fxs=0,fys=0,mxs=0,mys=0;for(i=b.i0;i<b.i1;i++){sm+=QM[i];smz+=QM[i]*M.Z[i]}var gz=smz/sm;for(i=b.i0;i<b.i1;i++){var d=M.Z[i]-gz;sz2+=QM[i]*d*d;fxs+=QX[i];fys+=QY[i];mxs+=QX[i]*d;mys+=QY[i]*d}
  var ax=fxs/sm,ay=fys/sm,bx=mxs/sz2,by=mys/sz2,Sx=0,Sy=0,Sxz=0,Syz=0,best=0,be=-1,kap=S.o.kappa*M.Msw*((SM||D.kseg)&&b.kind!=='hull'?S.o.kseg||3:1);
  for(i=b.i0;i<b.i1-1;i++){var dd=M.Z[i]-gz,qx=QX[i]-QM[i]*(ax+bx*dd),qy=QY[i]-QM[i]*(ay+by*dd);Sx+=qx;Sy+=qy;Sxz+=qx*M.Z[i];Syz+=qy*M.Z[i];var e=i+1,Ez=M.E[e],mx=Ez*Sx-Sxz,my=Ez*Sy-Syz,mm=Math.sqrt(mx*mx+my*my),r=mm/(kap*M.TP[e]*S.dmg[e]);
    out[e]=r;if(e-b.i0>=3&&b.i1-e>=3&&r>best){best=r;be=e}}
  out.best=best;out.be=be;return best}
var SFA=null,RAT=[];
function trimOf(b){return Math.asin(Math.max(-1,Math.min(1,b.R[5])))*R2D}
function rollOf(b){return Math.atan2(-b.R[3],b.R[4])*R2D}
function crack(S,dt2){var o=S.o,M=MD,k;if(S.crCool>0)S.crCool-=dt2;
  if(!S.cr){if(S.crCool>0)return;for(k=0;k<S.B.length;k++){var b=S.B[k];if(!b.alive||b.kind==='turret'||b.i1-b.i0<8)continue;var r=bend(S,b,RAT),tr=Math.abs(trimOf(b)),bias=o.bab>0&&tr>=o.bab&&r>=o.babR&&!(D.half&&S.B.length>1);
      if(r>=1||bias){var e=RAT.be;for(var j=b.i0+2;j<=b.i1-2;j++)if(M.preset[j]!=null&&Math.abs(M.E[j]-M.E[RAT.be])<=SNAP&&(e===RAT.be||Math.abs(M.E[j]-M.E[RAT.be])<Math.abs(M.E[e]-M.E[RAT.be])))e=j;
        S.cr={b:b.id,e:e,z:M.E[e],c:0,st:'grow',low:0,t0:S.t,free:M.preset[e]==null?1:0,bias:bias?1:0};wpt(b,0,M.YK[tStrip(M.E[e])],M.E[e],WP);ev(S,'crackStart',b,WP,{z:M.E[e],ratio:+r.toFixed(2),trim:+tr.toFixed(1)});return}}return}
  var cr=S.cr,b2=S.B[cr.b];
  if(cr.st==='grow'){if(!b2.alive){S.cr=null;return}bend(S,b2,RAT);var rr=RAT[cr.e]||0,gg=Math.max(0,Math.min(1.5,(rr-o.rA)/(1-o.rA)));if(cr.bias&&Math.abs(trimOf(b2))>=o.bab)gg=Math.max(gg,2);cr.c+=dt2*gg/o.Tf;
    if(gg<=0){cr.low+=dt2;if(cr.low>3&&cr.c<o.cSplit){S.dmg[cr.e]*=1-.6*cr.c-.1;wpt(b2,0,0,cr.z,WP);ev(S,'crackArrest',b2,WP,{z:cr.z,c:+cr.c.toFixed(2)});S.cr=null;S.crCool=4;return}}else cr.low=0;
    if(cr.c>=o.cSplit){var nb=split(S,b2,cr.e,cr.free?2:1),J={a:nb[0].id,b:nb[1].id,p:[0,D.hinge||M.YD[tStrip(cr.z)]-.6,cr.z],c:cr.c,th:0};S.J.push(J);cr.st='hinge';cr.J=J;
      for(k=0;k<S.L.length;k++){var l=S.L[k];if(S.C[l.a].b!==S.C[l.b].b)l.x=1}
      cutHoles(S,cr.z,4,0);wpt(nb[0],0,J.p[1],cr.z,WP);ev(S,'split',nb[0],WP,{z:cr.z,cut:cr.free?'free':cutName(cr.z),a:nb[0].id,b:nb[1].id})}}
  else if(cr.st==='hinge'){var J2=cr.J,th=Math.abs(J2.th)*R2D,tt=o.tearTrim>0?Math.max(Math.abs(trimOf(S.B[J2.a])),Math.abs(trimOf(S.B[J2.b]))):0;cr.c+=dt2*(.5+1.5*th/o.tear)/o.Tf;J2.c=cr.c;if((cr.c>=1&&!o.tearTrim)||th>=o.tear||(o.tearTrim>0&&tt>=o.tearTrim)){tear(S,cr);S.cr=null;S.crCool=6}}}
function cutName(z){for(var k=0;k<SEGS.length-1;k++)if(Math.abs(SEGS[k][2]-z)<.01)return SEGS[k][0]+'|'+SEGS[k+1][0];return 'free'}
function tear(S,cr){var J=cr.J,a=S.B[J.a],b=S.B[J.b];S.J.splice(S.J.indexOf(J),1);for(var k=S.L.length-1;k>=0;k--){var l=S.L[k];if(S.C[l.a].b!==S.C[l.b].b)S.L.splice(k,1);else if(Math.abs(l.p[2]-cr.z)<(SM?6*SR:25)){l.A+=SM?.25:.6;l.f=1}}cutHoles(S,cr.z,25,1);
  wpt(a,0,0,cr.z,WP);ev(S,'breakDone',a,WP,{z:cr.z,a:a.id,b:b.id})}
// 斷口：碰到切面的艙開大洞
function cutHoles(S,z,A,hi){if(S.o.cutk)A*=S.o.cutk;for(var k=0;k<S.C.length;k++){var c=S.C[k];if(Math.abs(c.z0-z)>.7&&Math.abs(c.z1-z)>.7)continue;var zz=Math.abs(c.z0-z)<.7?c.z0+.2:c.z1-.2;addHole(S,k,(c.x0+c.x1)/2,hi?(c.y0+c.y1)/2:c.y0+.4,zz,A*(c.x1-c.x0)/20+A*.3,'cut');c.sealed=0}}
// 分段：剛體 b 在站界 e 切成兩個（舊的結束），艙跨切面就拆
function split(S,b,e,free){var M=MD,z=M.E[e],k,a=mkBody(S,'','seg'),c=mkBody(S,'','seg');a.i0=b.i0;a.i1=e;c.i0=e;c.i1=b.i1;a.cut0=b.cut0;a.cut1=free||1;c.cut0=free||1;c.cut1=b.cut1;
  for(k=0;k<TUR.length;k++)if(S.tur[k].b===b.id)S.tur[k].b=TUR[k][3]<z?a.id:c.id;
  var n=S.C.length;for(k=0;k<n;k++){var C=S.C[k];if(C.b!==b.id)continue;if(C.z1<=z+.01){C.b=a.id;continue}if(C.z0>=z-.01){C.b=c.id;continue}
    var f=(z-C.z0)/(C.z1-C.z0),D=new Comp(C);D.id=C.id+'b';D.z0=z;D.cap=C.cap*(1-f);D.vb=C.vb*(1-f);D.Vw=C.Vw*(1-f);D.Va0=C.Va0*(1-f);D.b=c.id;D.s=0;
    C.z1=z;C.cap*=f;C.vb*=f;C.Vw*=f;C.Va0*=f;C.b=a.id;C.s=0;S.C.push(D);var ni=S.C.length-1;for(var h=0;h<S.H.length;h++)if(S.H[h].c===k&&S.H[h].z>z)S.H[h].c=ni;
    var nl=S.L.length;for(var l=0;l<nl;l++){var L=S.L[l];if(L.a!==k&&L.b!==k)continue;if(L.p[2]>z)L.a===k?L.a=ni:L.b=ni}S.L.push(new Link({a:k,b:ni,A:3,pf:1e9,p:[(C.x0+C.x1)/2,C.y0+.3,z],f:1}))}
  for(k=0;k<S.F.length;k++)if(S.F[k].b===b.id)S.F[k].b=S.F[k].z<z?a.id:c.id;
  for(k=0;k<S.kick.length;k++)if(S.kick[k][0]===b.id)S.kick[k][0]=S.kick[k][3]<z?a.id:c.id;
  var nb=[a,c];for(k=0;k<2;k++){var B=nb[k];props(S,B);B.q=b.q.slice();rot(B);var dx=B.gc[0]-b.gc[0],dy=B.gc[1]-b.gc[1],dz=B.gc[2]-b.gc[2],R=b.R,ox=R[0]*dx+R[1]*dy+R[2]*dz,oy=R[3]*dx+R[4]*dy+R[5]*dz,oz=R[6]*dx+R[7]*dy+R[8]*dz;
    B.X=[b.X[0]+ox,b.X[1]+oy,b.X[2]+oz];B.V=[b.V[0]+b.W[1]*oz-b.W[2]*oy,b.V[1]+b.W[2]*ox-b.W[0]*oz,b.V[2]+b.W[0]*oy-b.W[1]*ox];B.W=b.W.slice();B.Vd=b.Vd*(B.Vf/b.Vf);B.f.capsize=b.f.capsize;B.f.lights=b.f.lights}
  b.alive=0;b.t1=S.t;for(k=0;k<S.J.length;k++){var J=S.J[k];if(J.a===b.id)J.a=(J.p[2]<z?a:c).id;if(J.b===b.id)J.b=(J.p[2]<z?a:c).id}return nb}
// ---------- 砲塔脫落 ----------
function turOff(S,k,vk,spin){var T=S.tur[k];if(!T.on)return;var b=S.B[T.b];T.on=0;var t=mkBody(S,TUR[k][0],'turret');T.b=-1;
  t.p0=[TUR[k][1],TUR[k][2],TUR[k][3]];t.m=TUR[k][4];t.r=TUR[k][5];t.vol=t.m/3.2;t.gc=t.p0.slice();t.i0=t.i1=0;t.z0=t.z1=TUR[k][3];t.segs=[];t.q=b.q.slice();rot(t);wpt(b,t.p0[0],t.p0[1],t.p0[2],t.X);t.X=t.X.slice();
  var rx=t.X[0]-b.X[0],ry=t.X[1]-b.X[1],rz=t.X[2]-b.X[2];t.V=[b.V[0]+b.W[1]*rz-b.W[2]*ry+vk[0],b.V[1]+b.W[2]*rx-b.W[0]*rz+vk[1],b.V[2]+b.W[0]*ry-b.W[1]*rx+vk[2]];t.W=[b.W[0]+spin[0],b.W[1]+spin[1],b.W[2]+spin[2]];
  // 母體重新算質心（位置、速度連續）
  var g0=b.gc.slice();props(S,b);var dx=b.gc[0]-g0[0],dy=b.gc[1]-g0[1],dz=b.gc[2]-g0[2],R=b.R,ox=R[0]*dx+R[1]*dy+R[2]*dz,oy=R[3]*dx+R[4]*dy+R[5]*dz,oz=R[6]*dx+R[7]*dy+R[8]*dz;b.X[0]+=ox;b.X[1]+=oy;b.X[2]+=oz;b.V[0]+=b.W[1]*oz-b.W[2]*oy;b.V[1]+=b.W[2]*ox-b.W[0]*oz;b.V[2]+=b.W[0]*oy-b.W[1]*ox;
  ev(S,'turretOff',t,t.X,{id:TUR[k][0],v:[+vk[0].toFixed(1),+vk[1].toFixed(1),+vk[2].toFixed(1)],from:b.id});return t}
// ---------- 彈藥庫 ----------
function nearCut(zz,chain){var M=MD,best=-1,bd=1e9,j,d;for(j=1;j<M.NS;j++){d=Math.abs(M.E[j]-zz);if(M.preset[j]!=null&&d<=SNAP&&d<bd){best=j;bd=d}}if(best>0||chain)return best;
  for(j=1;j<M.NS;j++){d=Math.abs(M.E[j]-zz);if(d<bd){best=j;bd=d}}return best}
function magBoom(S,mi,cause){var G2=S.MG[mi];if(G2.st)return;G2.st=1;G2.cause=cause;var M=MD,o=S.o,z0=MAGS[mi][1],z1=MAGS[mi][2],zc=(z0+z1)/2,b=bodyAtZ(S,zc);if(!b)return;
  var chain=cause==='chain'||S.magN>0;if(!S.magN)S.tMag0=S.t;S.magN=(S.magN||0)+1;if(chain)G2.cause=cause='chain';wpt(b,0,-3,zc,WP);var P0=WP.slice();ev(S,'mag',b,P0,{id:MAGS[mi][0],yield:MAGS[mi][4]*.35|0,cause:cause,lp:[0,-3,zc]});ring(S,P0[0],P0[2],4*SW,90);
  if(S.pw){S.pw=0;ev(S,'lightsOut',b,P0,{cause:'mag'})}
  if(MAGS[mi][5]==='gas'){gasBoom(S,mi,b,zc);return}
  // 切斷：彈藥庫兩端（吸附預切面 ±6 m；連鎖時不另外自由切）
  var cuts=[];if(!chain)for(var s=0;s<2;s++){var e=nearCut(s?z1:z0,false);if(e>0)cuts.push(e)}
  if(SM&&cuts.length>1)cuts=[Math.abs(M.E[cuts[0]])<Math.abs(M.E[cuts[1]])?cuts[0]:cuts[1]];   // 小艦：只在靠船舯那端炸斷
  // 中段碎裂（二番：B1–B3）
  if(mi===1&&!chain){for(var j2=1;j2<M.NS;j2++)if(D.half?false:(M.preset[j2]===-31||M.preset[j2]===-21))cuts.push(j2)}
  cuts.sort(function(a,b){return a-b});for(var c=0;c<cuts.length;c++){var e=cuts[c],bb=null;for(var k=0;k<S.B.length;k++){var B=S.B[k];if(B.alive&&B.kind!=='turret'&&B.i0<e&&B.i1>e)bb=B}if(bb){split(S,bb,e,M.preset[e]==null?2:1);cutHoles(S,M.E[e],30,1);cutHoles(S,M.E[e],30,0)}}
  for(var k2=S.L.length-1;k2>=0;k2--){var l=S.L[k2];if(S.C[l.a].b!==S.C[l.b].b)S.L.splice(k2,1);else if(Math.abs(l.p[2]-zc)<(SM?18*SR:45)){l.A+=chain?.8:2.5;l.f=1}}
  for(var k5=0;k5<S.C.length;k5++){var cc=S.C[k5];if(Math.abs((cc.z0+cc.z1)/2-zc)<(SM?18*SR:45))cc.sealed=0}
  // 衝量：碎片拋飛，大段被推開＋轉動
  var Jb=6e4*MAGS[mi][4]/650;for(var k4=0;k4<S.B.length;k4++){var B3=S.B[k4];if(!B3.alive||B3.kind==='turret')continue;var mid=(B3.z0+B3.z1)/2,small=B3.z1-B3.z0<25*SR,inside=mid>z0-6&&mid<z1+6,R=B3.R;
    if(small&&inside){var r1=rnd(o.seed*977+k4*31+mi),r2=rnd(o.seed*577+k4*17+mi),dir=(mid-zc)/12,vx=(r1-.5)*14,vy=8+r2*10,vz=dir*10;B3.V[0]+=R[0]*vx+R[1]*vy+R[2]*vz;B3.V[1]+=R[3]*vx+R[4]*vy+R[5]*vz+8+r1*10;B3.V[2]+=R[6]*vx+R[7]*vy+R[8]*vz;B3.W[0]+=(r2-.5)*.5;B3.W[2]+=(r1-.5)*.6;B3.W[1]+=(r1-r2)*.3}
    else if(Math.abs(mid-zc)<160){var sgn=mid<zc?-1:1,dist=Math.max(10,Math.min(Math.abs(B3.z0-zc),Math.abs(B3.z1-zc))),J=Jb*Math.min(1,25/dist);wpt(B3,0,-2,sgn<0?B3.z1:B3.z0,WP);
      var lx=WP[0]-B3.X[0],ly=WP[1]-B3.X[1],lz=WP[2]-B3.X[2],jx=R[2]*sgn*J*.7,jy=R[5]*sgn*J*.7+J*.5,jz=R[8]*sgn*J*.7;B3.V[0]+=jx/B3.m;B3.V[1]+=jy/B3.m;B3.V[2]+=jz/B3.m;
      var I=B3.I,tqx=ly*jz-lz*jy,tqy=lz*jx-lx*jz,tqz=lx*jy-ly*jx,t0=(R[0]*tqx+R[3]*tqy+R[6]*tqz)/(I[0]*1.9),t1=(R[1]*tqx+R[4]*tqy+R[7]*tqz)/(I[1]*1.9),t2=(R[2]*tqx+R[5]*tqy+R[8]*tqz)/(I[2]*1.25);
      B3.W[0]+=R[0]*t0+R[1]*t1+R[2]*t2;B3.W[1]+=R[3]*t0+R[4]*t1+R[5]*t2;B3.W[2]+=R[6]*t0+R[7]*t1+R[8]*t2}}
  // 上方砲塔拋飛
  for(var t=0;t<TUR.length;t++)if(!chain&&S.tur[t].on&&(TUR[t][0]===MAGS[mi][3]||(mi===1&&TUR[t][0]==='S1'))){var Bp=S.B[S.tur[t].b],R4=Bp.R,up=TUR[t][0]==='T2'?46:TUR[t][0]==='T1'?34:38,lat=(rnd(o.seed*31+t)-.5)*18;
    turOff(S,t,[R4[0]*lat+R4[1]*up*.6,R4[3]*lat+R4[4]*up*.6+up*.6,R4[6]*lat+R4[7]*up*.6],[(rnd(o.seed+t)-.5)*.8,(rnd(o.seed+t*3)-.5)*.8,(rnd(o.seed+t*7)-.5)*.8])}
  // 連鎖：相鄰彈藥庫 1–3 s 內（乾的才會）
  for(var m=0;m<S.MG.length;m++){var Q=S.MG[m];if(Q.st||Q.tT>=0||m+mi!==1)continue;var cm=S.C[Q.c];if(cm&&cm.Vw/cm.cap>.5)continue;if(D.half)continue;Q.tT=S.t+1+2*rnd(o.seed*13+m);Q.cause='chain'}}
function gasBoom(S,mi,b,zc){var M=MD,k,R=34;for(k=0;k<S.L.length;k++){var l=S.L[k];if(S.C[l.a].b===b.id&&Math.abs(l.p[2]-zc)<R){l.A+=2.2*(1-Math.abs(l.p[2]-zc)/R)+.3;l.f=1}}
  for(k=0;k<S.C.length;k++){var c=S.C[k],cz=(c.z0+c.z1)/2;if(c.b!==b.id||Math.abs(cz-zc)>R)continue;c.sealed=0;if(c.kind==='up')addHole(S,k,(c.x0+c.x1)/2+(c.side||1)*2,c.y1-.3,cz,6,'gas');else if(Math.abs(cz-zc)<14)addHole(S,k,(c.x0+c.x1)/2,c.y0+.4,cz,1.6,'gas')}
  for(k=0;k<=M.NS;k++){var d=Math.abs(M.E[k]-zc);if(d<18)S.dmg[k]*=1-.62*(1-d/18)}
  S.kick.push([b.id,0,4,zc,-.5e5,S.t,.2],[b.id,0,4,zc,.3e5,S.t+.4,.3])}
function mags(S,dt2){var o=S.o,k,tc=S.tce;
  for(k=0;k<S.MG.length;k++){var G2=S.MG[k];if(G2.st)continue;var c=S.C[G2.c],b=c?S.B[c.b]:null;if(!b||!b.alive)continue;var wet=c.Vw/c.cap;
    if(G2.tT>=0&&S.t>=G2.tT){if(wet<.9)magBoom(S,k,G2.cause||'tilt');else G2.tT=-1;continue}
    // 火災加熱（艙浸水過半就安全）
    var heat=0;for(var f=0;f<S.F.length;f++){var F=S.F[f];if(F.b!==b.id||S.tf>F.tf)continue;var dz=F.z<MAGS[k][1]?MAGS[k][1]-F.z:F.z>MAGS[k][2]?F.z-MAGS[k][2]:0;if(dz<15)heat+=F.s/(1+dz/6)}
    if(wet>.4)G2.heat=0;else G2.heat+=heat*dt2*tc;if(G2.heat>5400){magBoom(S,k,'fire');continue}
    // 翻覆過大（約 120°）：彈藥滑出、落下 → 殉爆（先後由各庫的延遲決定：二番最快）
    var rl=Math.acos(Math.max(-1,Math.min(1,b.R[4])))*R2D;if(G2.tT<0&&rl>=o.magTilt&&wet<.9&&(!S.magN||S.t-S.tMag0<2))G2.tT=S.t+o.magDelay*(k===1?1:k===0?1.8:2.6)}
  // 熄火：沒入水中的火場
  for(k=S.F.length-1;k>=0;k--){var F2=S.F[k],b2=S.B[F2.b];if(!b2||!b2.alive){S.F.splice(k,1);continue}wpt(b2,F2.x,F2.y,F2.z,WP);if(WP[1]<-1)S.F.splice(k,1)}}
// ---------- 事件偵測 ----------
var PB=D.bridge||[0,40,2],PF=D.funnel||[0,31,22],DK=SM?[-40,-20,0,20,42]:[-90,-40,0,40,90],TDO=[0,5,9,3,12];
function detect(S){var M=MD,k,i;
  for(k=0;k<S.B.length;k++){var b=S.B[k];if(!b.alive)continue;var f=b.f;
    if(b.kind==='turret'){if(b.bt>6){b.alive=0;b.t1=S.t}continue}
    var rl=rollOf(b),tr=trimOf(b);
    var tl=Math.acos(Math.max(-1,Math.min(1,b.R[4])))*R2D;if(!f.capsize&&tl>90&&Math.abs(tr)<60){f.capsize=1;ev(S,'capsize',b,b.X,{roll:+rl.toFixed(1)})}
    if(!f.vertical&&Math.abs(tr)>70){f.vertical=1;ev(S,'vertical',b,b.X,{pitch:+tr.toFixed(1)})}
    if(b.kind==='hull')for(var s=-1;s<=1;s+=2){var key=s<0?'dem':'dep';if(f[key])continue;for(i=0;i<DK.length;i++){var ii=tStrip(DK[i]);wpt(b,s*M.RM[ii],M.YD[ii],DK[i],WP);if(WP[1]<0){f[key]=1;ev(S,'deckEdge',b,WP,{side:s,z:DK[i]});break}}}
    var hiY=-1e9;for(i=0;i<5;i++){var zz=b.z0+(b.z1-b.z0)*(i+.5)/5,ij=tStrip(zz);wpt(b,0,M.YD[ij],zz,WP);if(WP[1]>hiY)hiY=WP[1]}
    if(!f.sub&&b.sub>.995&&hiY<0){f.sub=1;ev(S,'submerged',b,b.X,{r:+(Math.sqrt(b.Vf)*(D.half?.34:.9)).toFixed(0)})}
    // 艦橋、煙囪入水
    if(b.z0<PB[2]&&b.z1>PB[2]&&!f.bridge){wpt(b,PB[0],PB[1],PB[2],WP);if(WP[1]<0){f.bridge=1;ev(S,'bridgeOff',b,WP,{v:[+b.V[0].toFixed(1),+b.V[1].toFixed(1),+b.V[2].toFixed(1)]})}}
    if(b.z0<PF[2]&&b.z1>PF[2]&&!f.funnel){wpt(b,PF[0],PF[1],PF[2],WP);if(WP[1]<0){f.funnel=1;ev(S,'funnelOff',b,WP,{v:[+b.V[0].toFixed(1),+b.V[1].toFixed(1),+b.V[2].toFixed(1)]})}}
    // 大質量入水（艉段落回、艦艏段拍水）
    var wb=Math.sqrt(b.W[0]*b.W[0]+b.W[1]*b.W[1]+b.W[2]*b.W[2])*R2D;if(b.dVdt>Math.max(SM?200:2500,b.Vf*.04)&&!(D.half&&Math.abs(tr)>38)&&(Math.abs(b.V[1])>1.5||wb>2.5)&&S.t-f.imp>3&&S.t-b.t0>1){f.imp=S.t;var big=b.dVdt>b.Vf*.08?1:0;ev(S,big?'impact':'splash',b,b.X,{r:+(Math.sqrt(b.dVdt)*1.2).toFixed(0),v:+(-b.V[1]).toFixed(1),m:b.m|0,big:big})}
    // 翻覆中砲塔脫落
    if(tl>S.o.turDrop)for(var t=0;t<TUR.length;t++)if(S.tur[t].on&&S.tur[t].b===b.id&&tl>S.o.turDrop+TDO[t]){var R=b.R;turOff(S,t,[-R[1]*2,-R[4]*2,-R[7]*2],[0,0,0]);break}
    if(b.bt>8&&b.kind!=='turret'){b.alive=0;b.t1=S.t}}
  // 停電：缶室進水過半、或大傾斜
  if(S.pw){var bw=0,bc=0;for(k=0;k<S.C.length;k++){var c=S.C[k];if(c.kind==='boil'){bw+=c.Vw;bc+=c.cap}}var mb=mainBody(S),rl2=mb?Math.abs(rollOf(mb)):0;
    if(bw>bc*S.o.boilOut||rl2>55){S.pw=0;ev(S,'lightsOut',mb,mb?mb.X:null,{cause:bw>bc*S.o.boilOut?'boiler':'list'})}}}
// ---------- 一步 ----------
var SFB=null;
function stepS(S,SF){var o=S.o,k,b;if(!SFA)SFA=new Float64Array(MD.NS);
  var mb=mainBody(S),wm=mb?Math.sqrt(mb.W[0]*mb.W[0]+mb.W[1]*mb.W[1]+mb.W[2]*mb.W[2]):0,vy=mb?Math.abs(mb.V[1]):0,x=wm/(o.tcW*D2R),y=vy/o.tcV;
  var tc=o.tc/(1+x*x+y*y);if(S.cr||S.J.length)tc=1;S.tce=tc<1?1:tc;S.t+=DT;S.tf+=DT*S.tce;S.n++;
  while(S.sched.length){var h=S.sched[0],due=h[0]==='t'?S.t>=h[1]:S.tf>=h[1];if(!due)break;S.sched.shift();hit(S,h[2],h[3],h[4],h[5],h[6])}
  for(var i=0;i<MD.NS;i++)SFA[i]=-1;
  for(k=0;k<S.B.length;k++){b=S.B[k];if(!b.alive||b.kind==='turret')continue;hydro(S,b,SF,DT);for(i=b.i0;i<b.i1;i++)SFA[i]=SF[i*8+6];forces(S,b)}
  for(i=0;i<MD.NS;i++)if(SFA[i]<0){SF[i*8]=NaN;SF[i*8+6]=0;SF[i*8+7]=0;SFA[i]=0}
  for(k=0;k<S.J.length;k++)joint(S,S.J[k]);
  for(k=0;k<S.B.length;k++){b=S.B[k];if(!b.alive)continue;if(b.kind==='turret')turStep(S,b);else integ(S,b)}
  if(S.n%3===0)water(S,3*DT);if(S.n%2===0){mags(S,2*DT);crack(S,2*DT);detect(S)}
  for(k=S.kick.length-1;k>=0;k--)if(S.t>S.kick[k][5]+S.kick[k][6]+1)S.kick.splice(k,1);
  while(S.rings.length&&S.t-S.rings[0][2]>30)S.rings.shift()}
// ---------- 對外：模擬物件 ----------
function create(o,hits,snap){build();var S=snap?JSON.parse(JSON.stringify(snap)):init(o,hits);if(snap){var k2;for(k2=0;k2<S.C.length;k2++)S.C[k2]=new Comp(S.C[k2]);for(k2=0;k2<S.L.length;k2++)S.L[k2]=new Link(S.L[k2]);for(k2=0;k2<S.H.length;k2++)S.H[k2]=new Hole(S.H[k2]);
    for(k2=0;k2<S.B.length;k2++){var B0=S.B[k2],Bn=mkBody({nb:0,B:[],t:0},B0.name,B0.kind);for(var q in Bn)if(q!=='f'&&B0[q]!==undefined)Bn[q]=B0[q];for(var q2 in Bn.f)if(B0.f&&B0.f[q2]!==undefined)Bn.f[q2]=B0.f[q2];Bn.id=B0.id;S.B[k2]=Bn}}if(!S.kick)S.kick=[];if(snap&&o)for(var k in o)S.o[k]=o[k];if(snap&&hits)for(var h=0;h<hits.length;h++)S.sched.push(hits[h].slice());var SF=new Float64Array(MD.NS*8);for(var i=0;i<MD.NS;i++){SF[i*8]=NaN;SF[i*8+6]=0}
  var sim={S:S,SF:SF,M:MD,step:function(n){n=n||1;for(var j=0;j<n;j++)stepS(S,SF)},hit:function(w,x,y,z,ex){hit(S,w,x,y,z,ex)},mag:function(id,cause){for(var m=0;m<MAGS.length;m++)if(MAGS[m][0]===id)magBoom(S,m,cause||'direct')},
    snap:function(){return JSON.parse(JSON.stringify(S))},waterH:function(x,z){return waterH(S,x,z)},main:function(){return mainBody(S)},roll:function(b){return rollOf(b||mainBody(S))},trim:function(b){return trimOf(b||mainBody(S))},
    flood:function(){var t=0;for(var k=0;k<S.C.length;k++)t+=S.C[k].Vw;return t*RHO},side:function(sd){var t=0;for(var k=0;k<S.C.length;k++){var c=S.C[k];if(c.side===sd)t+=c.Vw}return t*RHO},
    deckUnder:function(){var b=mainBody(S);if(!b)return 1;for(var z0=-120;z0<=120;z0+=40){var z=SM?z0*SM:z0;var i=tStrip(z);var dy=D.sinkY?Math.min(D.sinkY,MD.YD[i]):MD.YD[i];wpt(b,0,dy,z,WP);if(WP[1]<-.3)return 1;for(var s=-1;s<=1;s+=2){wpt(b,s*MD.RM[i],dy,z,WP);if(WP[1]<-.8&&Math.abs(z0)>70)return 1}}return 0},
    bend:function(b){b=b||mainBody(S);var o=[];bend(S,b,o);return o},wpt:function(b,x,y,z){return wpt(b,x,y,z,[0,0,0])}};
  for(var j=0;j<S.B.length;j++)rot(S.B[j]);return sim}
// ---------- 錄製（每 0.1 s 一筆；可分段執行）----------
var REC_DT=.1,KS=8;
function recorder(o,hits,snap,maxB){var sim=create(o,hits,snap),S=sim.S,NS=MD.NS,nmax=Math.ceil((S.o.tMax||260)/REC_DT)+2,nb=maxB||20;
  var rec={ver:1,seed:S.o.seed,dt:REC_DT,n:0,dur:0,NS:NS,nb:0,bodies:[],P:new Float32Array(nmax*nb*7),K:new Float32Array(nmax*nb*KS),W:new Float32Array(nmax*NS*8),G:new Float32Array(nmax*6),ev:S.ev,stZ:Array.prototype.slice.call(MD.Z),stDz:Array.prototype.slice.call(MD.DZ),comp:[],fl:null,t0:S.t,tf0:S.tf,nbMax:nb,ev0:S.ev.length};
  var NC=0,FL=[],hold=0,per=Math.round(REC_DT/DT),R={rec:rec,sim:sim,done:false,steps:0};
  function frame(){var f=rec.n,k;if(f>=nmax-1){R.done=true;return}
    for(k=0;k<S.B.length;k++){var b=S.B[k];if(k>=nb)break;if(!rec.bodies[k])rec.bodies[k]={id:b.id,name:b.name,kind:b.kind,segs:b.segs.slice(),z0:b.z0,z1:b.z1,gc:b.gc.slice(),p0:b.p0?b.p0.slice():null,t0:+(b.t0-rec.t0).toFixed(3),t1:-1};var bd=rec.bodies[k];if(b.t1>=0&&bd.t1<0)bd.t1=+(b.t1-rec.t0).toFixed(3);
      var o7=(f*nb+k)*7,o8=(f*nb+k)*KS;rec.P[o7]=b.X[0];rec.P[o7+1]=b.X[1];rec.P[o7+2]=b.X[2];rec.P[o7+3]=b.q[0];rec.P[o7+4]=b.q[1];rec.P[o7+5]=b.q[2];rec.P[o7+6]=b.q[3];
      rec.K[o8]=b.V[0];rec.K[o8+1]=b.V[1];rec.K[o8+2]=b.V[2];rec.K[o8+3]=b.W[0];rec.K[o8+4]=b.W[1];rec.K[o8+5]=b.W[2];rec.K[o8+6]=b.Vd;rec.K[o8+7]=b.dVdt}
    rec.nb=Math.max(rec.nb,Math.min(S.B.length,nb));for(k=0;k<NS*8;k++)rec.W[f*NS*8+k]=sim.SF[k];
    var mb=mainBody(S),fl=sim.flood();rec.G[f*6]=mb?rollOf(mb):0;rec.G[f*6+1]=mb?trimOf(mb):0;rec.G[f*6+2]=mb?-(mb.X[1]-mb.gc[1]):0;rec.G[f*6+3]=fl;rec.G[f*6+4]=S.tf-rec.tf0;rec.G[f*6+5]=S.pw;
    var row=new Float32Array(S.C.length);for(k=0;k<S.C.length;k++)row[k]=S.C[k].Vw*RHO;FL.push(row);rec.n=f+1;rec.dur=Math.round(f*REC_DT*100)/100}
  frame();
  R.run=function(nsteps){for(var j=0;j<nsteps&&!R.done;j++){sim.step(1);R.steps++;if(R.steps%per===0){frame();
      var all=true,any=false;for(var k=0;k<S.B.length;k++){var b=S.B[k];if(!b.alive||b.kind==='turret')continue;any=true;if(!(b.sub>.995&&b.X[1]<-45))all=false}
      if(any&&all)hold+=REC_DT;else hold=0;if(hold>=S.o.endHold||S.t-rec.t0>=S.o.tMax-1e-6||(!any&&S.t-rec.t0>5))R.done=true}}
    if(R.done)fin();return R.done};
  function fin(){if(rec.fl)return;NC=S.C.length;rec.comp=S.C.map(function(c){return c.id});rec.fl=new Float32Array(rec.n*NC);for(var f=0;f<rec.n;f++)for(var k=0;k<FL[f].length;k++)rec.fl[f*NC+k]=FL[f][k];
    rec.P=rec.P.slice(0,rec.n*nb*7);rec.K=rec.K.slice(0,rec.n*nb*KS);rec.W=rec.W.slice(0,rec.n*NS*8);rec.G=rec.G.slice(0,rec.n*6);rec.nbMax=nb;
    rec.ev=rec.ev.slice(rec.ev0);for(var k=0;k<rec.ev.length;k++)rec.ev[k].t=+(rec.ev[k].t-rec.t0).toFixed(3);rec.case=S.o.name||'';rec.knobs=S.o;rec.final=sim.snap?{t:S.t,tf:S.tf}:null}
  return R}
function record(o,hits,snap,maxB){var R=recorder(o,hits,snap,maxB);while(!R.run(6000));return R.rec}
// 取樣：剛體 id 在時刻 t 的矩陣（船座標→物理世界，column-major 16）
function sample(rec,id,t,out){var n=rec.n,f=Math.max(0,Math.min(n-1.0001,t/rec.dt)),i=f|0,a=f-i,nb=rec.nbMax,P=rec.P,o1=(i*nb+id)*7,o2=((i+1<n?i+1:i)*nb+id)*7;
  var x=P[o1]+(P[o2]-P[o1])*a,y=P[o1+1]+(P[o2+1]-P[o1+1])*a,z=P[o1+2]+(P[o2+2]-P[o1+2])*a,qx=P[o1+3],qy=P[o1+4],qz=P[o1+5],qw=P[o1+6],rx=P[o2+3],ry=P[o2+4],rz=P[o2+5],rw=P[o2+6];
  var d=qx*rx+qy*ry+qz*rz+qw*rw;if(d<0){rx=-rx;ry=-ry;rz=-rz;rw=-rw}qx+=(rx-qx)*a;qy+=(ry-qy)*a;qz+=(rz-qz)*a;qw+=(rw-qw)*a;var l=Math.sqrt(qx*qx+qy*qy+qz*qz+qw*qw)||1;qx/=l;qy/=l;qz/=l;qw/=l;
  var g=rec.bodies[id].gc,R0=1-2*(qy*qy+qz*qz),R1=2*(qx*qy-qz*qw),R2=2*(qx*qz+qy*qw),R3=2*(qx*qy+qz*qw),R4=1-2*(qx*qx+qz*qz),R5=2*(qy*qz-qx*qw),R6=2*(qx*qz-qy*qw),R7=2*(qy*qz+qx*qw),R8=1-2*(qx*qx+qy*qy);
  out[0]=R0;out[1]=R3;out[2]=R6;out[3]=0;out[4]=R1;out[5]=R4;out[6]=R7;out[7]=0;out[8]=R2;out[9]=R5;out[10]=R8;out[11]=0;
  out[12]=x-(R0*g[0]+R1*g[1]+R2*g[2]);out[13]=y-(R3*g[0]+R4*g[1]+R5*g[2]);out[14]=z-(R6*g[0]+R7*g[1]+R8*g[2]);out[15]=1;return out}
function kin(rec,id,t,out){var n=rec.n,f=Math.max(0,Math.min(n-1.0001,t/rec.dt)),i=f|0,a=f-i,nb=rec.nbMax,o1=(i*nb+id)*KS,o2=((i+1<n?i+1:i)*nb+id)*KS;for(var k=0;k<KS;k++)out[k]=rec.K[o1+k]+(rec.K[o2+k]-rec.K[o1+k])*a;return out}
function surf(rec,t,out){var n=rec.n,NS=rec.NS,f=Math.max(0,Math.min(n-1.0001,t/rec.dt)),i=f|0,a=f-i,W=rec.W,o1=i*NS*8,o2=(i+1<n?i+1:i)*NS*8;
  for(var k=0;k<NS*8;k++){var u=W[o1+k],v=W[o2+k];out[k]=u!==u||v!==v?(a<.5?u:v):u+(v-u)*a}return out}
function glob(rec,t,out){var n=rec.n,f=Math.max(0,Math.min(n-1.0001,t/rec.dt)),i=f|0,a=f-i,o1=i*6,o2=(i+1<n?i+1:i)*6;for(var k=0;k<6;k++)out[k]=rec.G[o1+k]+(rec.G[o2+k]-rec.G[o1+k])*a;return out}
function alive(rec,id,t){var b=rec.bodies[id];return !!b&&t>=b.t0-1e-6&&(b.t1<0||t<b.t1)}
// ---------- 情境（離線、模型庫共用）：命中 [時鐘('tf' 進水時鐘秒 或 't' 物理秒), 值, 武器, x, y, z, 額外] ----------
var CASES={
 hist:{name:'史實',label:'史實　坊之岬 1945/4/7（左舷魚雷為主）',o:{tc:120,v0:9,tMax:200},clock:[12,32],
   hits:[['tf',540,'bomb',5,9,40],['tf',545,'bomb',-6,9,52],['tf',780,'torp',-1,0,-62],['tf',3900,'torp',-1,0,-20],['tf',3905,'torp',-1,0,2],['tf',3912,'torp',-1,0,26],['tf',4320,'torp',-1,0,40],['tf',4330,'torp',1,0,74],
     ['tf',5280,'torp',-1,0,-40],['tf',5700,'torp',-1,0,10],['tf',6000,'torp',-1,0,-6],['tf',6006,'torp',-1,0,55],['tf',6300,'torp',-1,0,30]]},
 bow2:{name:'艏兩舷',label:'艦艏兩舷魚雷（鐵達尼式：艦艏先沉、斷裂、艉段翹起）',o:{tc:80,v0:6,ua:1,bab:34,te:.25,tMax:240,pitchQ:10,tearTrim:56,tear:40,magTilt:999},
   hits:[['tf',0,'torp',-1,0,-104],['tf',5,'torp',1,0,-98],['tf',60,'torp',-1,0,-88],['tf',65,'torp',1,0,-80],['tf',120,'torp',-1,0,-70],['tf',125,'torp',1,0,-64]]},
 stern2:{name:'艉兩舷',label:'艦艉兩舷魚雷（艉沉後側翻）',o:{tc:80,v0:6,tMax:240},
   hits:[['tf',0,'torp',-1,0,104],['tf',5,'torp',1,0,98],['tf',60,'torp',-1,0,90],['tf',65,'torp',1,0,84],['tf',120,'torp',-1,0,70],['tf',125,'torp',1,0,62]]},
 one:{name:'單舷',label:'單舷 9 雷（快速翻覆）',o:{tc:60,v0:8,tMax:200},
   hits:[['tf',0,'torp',-1,0,-90],['tf',20,'torp',-1,0,-62],['tf',40,'torp',-1,0,-38],['tf',60,'torp',-1,0,-15],['tf',80,'torp',-1,0,5],['tf',100,'torp',-1,0,25],['tf',120,'torp',-1,0,45],['tf',140,'torp',-1,0,68],['tf',160,'torp',-1,0,90]]},
 keel1:{name:'龍骨下 1 發',label:'龍骨下水中爆炸 1 發（只裂）',o:{tc:20,v0:6,tMax:70},hits:[['t',2,'keel',0,0,-7,{Q:300}]]},
 keel2:{name:'龍骨下 2 發',label:'龍骨下水中爆炸 2 發（V 字斷背）',o:{tc:20,v0:6,tMax:200},hits:[['t',2,'keel',0,0,-7,{Q:300}],['t',9,'keel',0,0,-9,{Q:300}]]},
 light:{name:'輕傷',label:'輕傷（2 雷 2 彈，反注水扶正、不沉）',o:{tc:30,v0:9,tMax:75,torpA:7},hits:[['tf',0,'torp',-1,0,-20],['tf',40,'torp',-1,0,30],['tf',80,'bomb',4,9,-60],['tf',90,'bomb',-5,9,40]]},
 mag2:{name:'二番直擊',label:'二番主砲彈藥庫直擊（瞬間斷成兩段）',o:{tc:20,v0:8,tMax:200},hits:[['t',1.5,'mag',0,10,-27]]}};
if(D.cases)CASES=D.cases;
return {build:build,create:create,recorder:recorder,record:record,sample:sample,kin:kin,surf:surf,glob:glob,alive:alive,cases:CASES,KNOB:KNOB,SEGS:SEGS,CUTS:CUTS,TUR:TUR,MAGS:MAGS,hb:function(z,y){return hb(stp(z,[0,0,0,0,0,0,0]),y)},stp:stp,
  model:function(){return build()},ver:'1.0'}}
var YPH=YPHYS_INIT();
if(typeof module!=='undefined'&&module.exports){module.exports=YPH;module.exports.INIT=YPHYS_INIT}
/*==YPHYS_END==*/
