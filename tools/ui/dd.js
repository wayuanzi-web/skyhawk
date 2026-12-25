/*==DDK_BEGIN==*/
// v0.65 驅逐艦外觀（tools/ui/dd.js；由 embed.py 放進來）：kagero.glb 只有頂點色、沒有貼圖座標，所以表面細節用「艦體座標（公尺）」在著色器裡畫；甲板接觸陰影在載入時由高度圖算出；小零件自動找甲板空位擺放。不增加下載量
const DDK=(()=>{const GW=768,GH=96,Z0=-60,ZL=120,XL=15,U={tN:{value:null},tA:{value:null},uD:{value:[]},uQ:{value:2}};let made=0;
  // 雜訊（可無縫重複）：R 大塊、G 細、B 直向條紋種子、A 斑點
  const noise=()=>{const S=256,d=new Uint8Array(S*S*4);let sd=77;const R=()=>(sd=(sd*16807)%2147483647)/2147483647,vn=(c)=>{const g=[];for(let i=0;i<c*c;i++)g.push(R());return(x,y)=>{const u=x/S*c,v=y/S*c,i=u|0,j=v|0,a=u-i,b=v-j,s=a*a*(3-2*a),t=b*b*(3-2*b),q=(m,n)=>g[(n%c)*c+m%c];return(q(i,j)*(1-s)+q(i+1,j)*s)*(1-t)+(q(i,j+1)*(1-s)+q(i+1,j+1)*s)*t}};
    const A=[4,8,16,32,64,128].map(vn);for(let y=0;y<S;y++)for(let x=0;x<S;x++){const o=(y*S+x)*4,v=A.map(f=>f(x,y));d[o]=255*(v[0]*.4+v[1]*.3+v[2]*.2+v[3]*.1);d[o+1]=255*(v[2]*.2+v[3]*.3+v[4]*.3+v[5]*.2);d[o+2]=255*(v[3]*.5+v[4]*.5);d[o+3]=255*Math.max(0,Math.min(1,(v[1]*.35+v[3]*.35+v[5]*.3-.5)*5))}
    const t=new THREE.DataTexture(d,S,S);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t};
  const VH='uniform mat4 uM;varying vec3 vMP,vMN;\n',FH=`uniform sampler2D tN,tA;uniform vec2 uD[31];uniform float uQ;uniform mat3 normalMatrix;varying vec3 vMP,vMN;
    float dPx;vec3 dG;float dR;float ln(float d,float w){return(1.-smoothstep(w*.5,w*.5+dPx,abs(d)))*clamp(w/dPx,0.,1.);}
    float rp(float x,float p){return(fract(x/p+.5)-.5)*p;}
`,FC=`dG=vec3(0.);dR=0.;if(uQ<.5){if(vMN.y>.7&&diffuseColor.r-diffuseColor.b>.04&&vMP.y<7.7&&abs(vMP.x)<5.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.060,.038),.85)*texture2D(tA,vec2((vMP.z+60.)/120.,(vMP.x+7.5)/15.)).r;}else{vec3 p=vMP,n=normalize(vMN),c=diffuseColor.rgb;dPx=max(length(dFdx(p)),length(dFdy(p)))+1e-4;dG=vec3(0.);dR=0.;
      float f=clamp((p.z+60.)*.25,0.,29.99);int i=int(f);vec2 D=mix(uD[i],uD[i+1],fract(f));if(i==9)D=(n.y>.7?abs(p.y-uD[10].x)<abs(p.y-uD[9].x):fract(f)>.55)?uD[10]:uD[9];float dy=p.y-D.x,ax=abs(p.x);
      vec4 n1=texture2D(tN,vec2(p.z,p.y+p.x)*.045),n2=texture2D(tN,vec2(p.z*.31,p.y*.31+p.x*.31));float near=1.-smoothstep(.15,.9,dPx);
      float gry=1.-smoothstep(.02,.05,c.r-c.b),lum=dot(c,vec3(.333));float red=smoothstep(.03,.08,c.r-c.g)*step(p.y,1.),pnt=gry*step(.05,lum);
      vec4 ao=texture2D(tA,vec2((p.z+60.)/120.,(p.x+7.5)/15.));
      vec3 RU=vec3(.135,.058,.024);
      bool ph=p.z>-49.2&&p.z<-23.6&&abs(p.y-4.6)<.34;if(ph&&lum<.03&&dy<-.8)discard;
      if(dy<-.03&&abs(n.y)<.85){                                   // 船殼
        float st=1.45,yy=p.y-.35,k=floor(yy/st),zz=p.z+mod(k,2.)*3.05,sy=rp(yy,st),sz=rp(zz,6.1);
        float a=ln(sy,.035),b=ln(sz,.028);c*=1.-.42*max(a,b*.8)*near;dG.y+=(smoothstep(.10,.0,sy)*step(0.,sy))*.16*near;
        float rb=sin(p.z*5.2)*.5+.5;dG.z+=cos(p.z*5.2)*.018*near*(.5+n1.r);                  // 肋骨間微凹（擦光時才看得到）
        c*=.80+.42*n1.r;c=mix(c,c*vec3(1.06,1.02,.95),n2.g);
        if(uQ>.5&&pnt+red>.5){float s1=texture2D(tN,vec2(p.z*.16,p.y*.016+k*.13)).b,s2=texture2D(tN,vec2(p.z*.42,p.y*.03)).g;
          float sk=smoothstep(.54,.70,s1*.65+s2*.38);float fr=(yy-k*st)/st;                                   // 接縫往下流
          float sc=rp(p.z+1.3,7.3),sw=.13+.07*(-dy);float sp=(1.-smoothstep(0.,sw,abs(sc+(s2-.5)*.25)))*exp(dy*.30)*(.35+1.1*s2);   // 排水孔
          float wl=smoothstep(1.7,.5,p.y)*step(.0,p.y);
          float ru=clamp(sk*(.35+.65*fr)*.75+sp*.9+wl*smoothstep(.45,.8,n2.r+n1.g*.35)*.55+n2.a*n1.a*.5,0.,1.);c=mix(c,RU*(.7+.7*n2.g),ru*.72*(red>.5?.3:1.));dR+=ru*.2;
          c=mix(c,vec3(.30,.32,.31),wl*smoothstep(.4,.75,s1)*.30);}
        float hz=ln(p.z+22.6,.05)*step(0.,p.y);c*=1.-.3*hz;
        // 外舷消磁電纜（沿甲板邊往下約 0.8 m，每 1.2 m 一個夾）
        float dc=dy+.82,cb=1.-smoothstep(.06,.06+dPx,abs(dc)),cl=ln(rp(p.z,1.2),.10)*(1.-smoothstep(.11,.11+dPx,abs(dc)));c=mix(c,c*.72,max(cb,cl)*near);c*=1.-.45*ln(dc+.10,.06)*near;dG.y+=-dc/.06*.9*cb*near;
        // 舷窗（下排；1945 已封板：只剩框與蓋）
        float inr=step(-48.,p.z)*step(p.z,-24.)+step(31.,p.z)*step(p.z,50.);vec2 q=vec2(rp(p.z,2.4),p.y-(p.z<0.?3.05:2.35));float r=length(q),rim=1.-smoothstep(.035,.035+dPx,abs(r-.2));
        if(inr>.5&&p.y>1.5){c*=1.-.5*rim*near;c=mix(c,c*.86,(1.-smoothstep(.17,.17+dPx,r))*near);c=mix(c,RU,(1.-smoothstep(.02,.16,abs(q.x)))*step(q.y,-.18)*exp((q.y+.18)*1.6)*.5*n2.r);dG.zy+=q/max(r,.01)*rim*.5*near;}
        if(ph){vec2 q=vec2(rp(p.z+48.3,1.7),p.y-4.6);float r=length(q),gs=1.-smoothstep(.165,.165+dPx,r),rm=1.-smoothstep(.03,.03+dPx,abs(r-.195)),eb=(1.-smoothstep(.022,.022+dPx,abs(r-.27)))*step(.06,q.y);c=mix(c,vec3(.008,.010,.012),gs);dR-=.5*gs;c=mix(c,c*1.18,rm*near);c*=1.-.5*eb*near;dG.zy+=q/max(r,.01)*(rm-eb*.6)*.55*near;c=mix(c,RU,(1.-smoothstep(.02,.13,abs(q.x)))*step(q.y,-.19)*exp((q.y+.19)*1.5)*.5*n2.r);}
      }else if(n.y>.7&&abs(dy)<.22){                               // 露天甲板
        float ed=D.y-ax,stl=max(smoothstep(-43.6,-44.2,p.z),smoothstep(47.,47.6,p.z));stl=max(stl,1.-smoothstep(.42,.46,ed));
        vec3 li=vec3(.098,.050,.030)*(.70+.62*n1.r);li=mix(li,vec3(.125,.092,.070),smoothstep(.42,.75,n2.r*.6+n1.g*.5)*.55);           // 亞麻油地氈：磨白、褪色
        float bz=rp(p.z,1.83),bs=ln(bz,.045);li*=1.-.35*ln(bz-.05,.05)*near;li=mix(li,vec3(.20,.145,.068)*(.6+.7*n2.g),bs*.75);li*=1.-.25*ln(rp(p.x+.91*mod(floor(p.z/1.83+.5),2.),1.82),.025)*near;
        vec3 sd=vec3(.095,.105,.108)*(.75+.5*n1.r);vec2 g=vec2(rp(p.z+p.x,.28),rp(p.z-p.x,.28));float dm=max(ln(g.x,.03),ln(g.y,.03));sd*=1.+.22*dm*(1.-smoothstep(.02,.08,dPx));sd=mix(sd,RU,n2.a*n1.g*.7);
        c=mix(li,sd,stl);float wet=smoothstep(.58,.8,n1.r*.6+n2.r*.4);c*=1.-.22*wet;dR-=.22*wet;dR+=.12*(1.-stl);
        c=mix(c,RU,(1.-smoothstep(.0,.35,ed))*n2.r*.5);c*=ao.r;
      }else if(pnt>.4||gry<.5){                                    // 上層結構
        float wall=1.-smoothstep(.5,.75,abs(n.y));float u=abs(n.x)>abs(n.z)?p.z:p.x;
        c*=.84+.32*n1.r;
        if(uQ>.5){float s1=texture2D(tN,vec2(u*.22,p.y*.035)).b,s3=texture2D(tN,vec2(u*.5+.3,p.y*.02)).g;float cv=step(.5,gry);c*=1.-.16*smoothstep(.45,.75,s1)*wall*cv;c=mix(c,RU*1.2,smoothstep(.60,.78,s3*.7+s1*.35)*.38*wall*cv);
          c=mix(c,RU,wall*smoothstep(.34,.0,dy)*smoothstep(.35,.7,n2.r)*.55);c=mix(c,RU,n2.a*n1.a*.35*cv);}
        if(pnt>.4){float sm=max(ln(rp(u,2.1),.026),ln(rp(p.y-.4,1.95),.026)*.8);c*=1.-.34*sm*near*wall;c*=1.-.18*(1.-wall)*step(0.,n.y);}
        float so=smoothstep(3.6,.0,abs(p.y-13.6))*step(ax,2.6)*step(-14.,p.z)*step(p.z,12.)*step(9.5,p.y);c*=1.-.45*so*(.5+n2.r);        // 煙囪頂的煤灰
        c*=mix(1.,.62+.38*smoothstep(-.1,1.1,dy),wall*step(-.1,dy))*mix(1.,ao.g,step(-.1,dy));
      }
      if(p.z>-30.&&p.z<-25.2&&p.y>9.88&&p.y<10.72&&lum<.03&&abs(n.y)<.4){float u=dot(p.xz,normalize(vec2(-n.z,n.x)+1e-4)),fx=.28-abs(rp(u,.56)),e=min(fx-.045,min(p.y-9.98,10.62-p.y)),gl=smoothstep(-dPx,dPx,e);c=mix(vec3(.10,.115,.12),vec3(.010,.014,.017),gl);dR=mix(dR,-9.,gl);dG=vec3(0.);}   // 駕駛台窗：窗框＋玻璃
      if(uQ>.5&&c.r-c.b>.03&&lum>.1&&abs(n.y)<.6&&p.y>7.){float u=dot(p.xz,normalize(vec2(-n.z,n.x)+1e-4)),fd=sin(u*9.+sin(p.y*3.+u)*.8),ed=ln(rp(u,.92),.03);c*=.80+.20*smoothstep(-1.,.6,fd);c*=1.-.45*ed*near;c*=1.-.3*ln(rp(p.y+.12,1.02),.04)*near;dG.y+=.0;dG.xz+=vec2(-n.z,n.x)*cos(u*9.)*.16*near;}   // 帆布：皺褶、繫繩
      diffuseColor.rgb=c;}
`;
  function mat(src,m4){const m=src.clone(),uM={value:m4.clone()};m.name='dd';m.userData={ddk:1};
    m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,U,{uM});sh.vertexShader=VH+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvMP=(uM*vec4(position,1.)).xyz;vMN=mat3(uM)*normal;');
      sh.fragmentShader=FH+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+FC).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=dR<-5.?.07:clamp(roughnessFactor+dR,.25,1.);').replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n{float gl=length(dG);if(gl>1e-4)normal=normalize(normal+normalize(normalMatrix*dG)*gl*(gl_FrontFacing?1.:-1.));}')};
    m.customProgramCacheKey=()=>'ddk';return m}
  {const h=THREE.MeshStandardMaterial.prototype.clone;THREE.MeshStandardMaterial.prototype.clone=function(){const c=h.call(this);if(this.userData&&this.userData.ddk){c.onBeforeCompile=this.onBeforeCompile;c.customProgramCacheKey=this.customProgramCacheKey}return c}}   // 沉沒切割會複製材質
  // 甲板上方高度圖（每格 0.156 m；只看甲板上 0–4 m，避開天線）→ R 甲板接觸陰影、G 較寬的環境遮蔽
  function hmap(ms,dk){const G=new Float32Array(GW*GH).fill(-9),v=[V3(),V3(),V3()],DY=new Float32Array(GW),HB=new Float32Array(GW);for(let i=0;i<GW;i++){const z=Z0+(i+.5)/GW*ZL,f=Math.min(29.99,(z+60)/4),k=f|0,t=f-k,n=k===9?(t>.55?1:0):t;DY[i]=dk[k][1]+(dk[k+1][1]-dk[k][1])*n;HB[i]=dk[k][2]+(dk[k+1][2]-dk[k][2])*t}
    for(const m of ms){const P=m.geometry.attributes.position,I=m.geometry.index,n=I?I.count:P.count;for(let t=0;t<n;t+=3){for(let j=0;j<3;j++)v[j].fromBufferAttribute(P,I?I.getX(t+j):t+j).applyMatrix4(m.matrix);const X=v.map(q=>(q.x+XL/2)/XL*GH-.5),Z=v.map(q=>(q.z-Z0)/ZL*GW-.5),Y=v.map(q=>q.y);
      const x0=Math.max(0,Math.ceil(Math.min(...X)-.5)),x1=Math.min(GH-1,Math.floor(Math.max(...X)+.5)),z0=Math.max(0,Math.ceil(Math.min(...Z)-.5)),z1=Math.min(GW-1,Math.floor(Math.max(...Z)+.5)),ar=(X[1]-X[0])*(Z[2]-Z[0])-(X[2]-X[0])*(Z[1]-Z[0]);if(Math.abs(ar)<.02)continue;
      for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){const a=((X[1]-x)*(Z[2]-z)-(X[2]-x)*(Z[1]-z))/ar,b=((X[2]-x)*(Z[0]-z)-(X[0]-x)*(Z[2]-z))/ar,c=1-a-b;if(a<-.02||b<-.02||c<-.02)continue;const h=a*Y[0]+b*Y[1]+c*Y[2]-DY[z];if(h>.12&&h<4&&h>G[x*GW+z])G[x*GW+z]=h}}}
    return{G,DY,HB}}
  function aoTex(H){const{G}=H,d=new Uint8Array(GW*GH*4),DR=[[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,.7],[.7,-.7],[-.7,-.7]],c=ZL/GW;for(let x=0;x<GH;x++)for(let z=0;z<GW;z++){let o=0,w=0;const h0=Math.max(0,G[x*GW+z]);for(const[a,b]of DR){let m=0,mw=0;for(const s of [1,2,4,7,12]){const X=x+a*s|0,Z=z+b*s|0;if(X<0||Z<0||X>=GH||Z>=GW)break;const h=G[X*GW+Z],q=s*c;if(h>0){m=Math.max(m,h/Math.hypot(h,q)*Math.max(0,1-q/2.2));mw=Math.max(mw,Math.max(0,h-h0)/Math.hypot(Math.max(.01,h-h0),q))}}o+=m;w+=mw}
      const i=(x*GW+z)*4;d[i]=255*Math.max(.3,1-o/8*1.6);d[i+1]=255*Math.max(.55,1-w/8*.55);d[i+2]=0;d[i+3]=255}
    const t=new THREE.DataTexture(d,GW,GH);t.magFilter=t.minFilter=THREE.LinearFilter;t.needsUpdate=true;return t}
  // 小零件：艙口、儲物箱、通風筒、纜繩捲與盤繩、絞盤、錨鍊與錨、水密門、扶梯
  function parts(L0,H){const Q=VCB(),X=new THREE.BoxGeometry(1,1,1),Y=(n=10)=>new THREE.CylinderGeometry(1,1,1,n),TR=new THREE.TorusGeometry(1,.16,5,14),GR=0x5d666c,DK=0x3c4347,BK=0x1c1e20,RP=0x8f8468;let sd=41;const R=()=>(sd=(sd*16807)%2147483647)/2147483647,ix=z=>Math.max(0,Math.min(GW-1,((z-Z0)/ZL*GW)|0)),iy=x=>Math.max(0,Math.min(GH-1,((x+XL/2)/XL*GH)|0));
    const free=(x,z,rx,rz)=>{if(Math.abs(x)+rx>H.HB[ix(z)]-.38||Math.abs(z+22.2)<rz+.7)return false;for(let a=iy(x-rx);a<=iy(x+rx);a++)for(let b=ix(z-rz);b<=ix(z+rz);b++)if(H.G[a*GW+b]>0)return false;return true},take=(x,z,rx,rz)=>{for(let a=iy(x-rx);a<=iy(x+rx);a++)for(let b=ix(z-rz);b<=ix(z+rz);b++)H.G[a*GW+b]=.5};let n=0;
    const put=(cnt,rx,rz,edge,f)=>{for(let t=0,k=0;t<cnt*60&&k<cnt;t++){const z=-50+R()*104,hb=H.HB[ix(z)],x=edge?(R()<.5?-1:1)*(hb-.45-rx-R()*.25):(R()-.5)*hb*1.3;if(!free(x,z,rx+.12,rz+.12))continue;take(x,z,rx,rz);f(x,H.DY[ix(z)],z);k++;n++}};
    put(9,.55,.55,0,(x,y,z)=>{Q.add(X,GR,x,y+.17,z,0,0,0,1.05,.34,1.05).add(X,DK,x,y+.38,z,0,0,0,1.14,.08,1.14).add(Y(8),BK,x,y+.45,z,0,0,0,.14,.06,.14);for(const s of [-1,1])Q.add(X,BK,x+s*.4,y+.44,z-.5,0,0,0,.1,.08,.22)});
    put(12,.32,.85,1,(x,y,z)=>{Q.add(X,GR,x,y+.42,z,0,0,0,.62,.66,1.65).add(X,DK,x,y+.78,z,0,0,0,.68,.06,1.72);for(const s of [-.5,.5])Q.add(X,BK,x,y+.05,z+s,0,0,0,.5,.1,.1).add(X,BK,x-Math.sign(x)*.33,y+.6,z+s,0,0,0,.04,.14,.08)});
    put(12,.28,.28,0,(x,y,z)=>{const h=.55+R()*.5;Q.add(Y(9),GR,x,y+h/2,z,0,0,0,.14,h,.14).add(new THREE.SphereGeometry(1,9,4,0,6.283,0,1.57),GR,x,y+h,z,0,0,0,.3,.2,.3).add(Y(9),DK,x,y+h-.02,z,0,0,0,.29,.04,.29)});
    put(6,.45,.65,1,(x,y,z)=>{Q.add(Y(10),RP,x,y+.5,z,1.571,0,0,.3,1,.3);for(const s of [-1,1])Q.add(Y(12),GR,x,y+.5,z+s*.53,1.571,0,0,.45,.05,.45).add(X,DK,x,y+.24,z+s*.6,0,0,0,.5,.48,.06)});
    put(8,.42,.42,0,(x,y,z)=>{for(let i=0;i<3;i++)Q.add(TR,RP,x,y+.06+i*.09,z,1.571,0,0,.36-i*.03,.36-i*.03,.4)});
    const mw=new THREE.Matrix4();
    // 主砲：原本的方砲管在載入時拿掉（見 cutBarrel），換成有錐度的圓管、砲口、護套箍
    const TB=(a,b)=>new THREE.CylinderGeometry(a,b,1,14,1,true);for(const[z,y,s]of[[-40.5,7.97,-1],[38.5,5.57,1]])for(const x of[-.5,.5]){const r=s*1.571;Q.add(TB(.135,.19),GR,x,y,z+s*4.6,r,0,0,1,4.6,1).add(TB(.115,.135),GR,x,y,z+s*7.55,r,0,0,1,1.7,1).add(TB(.155,.155),GR,x,y,z+s*8.32,r,0,0,1,.3,1).add(new THREE.RingGeometry(.07,.155,14),DK,x,y,z+s*8.471,0,s<0?Math.PI:0,0).add(new THREE.CircleGeometry(.07,12),0x050506,x,y,z+s*8.466,0,s<0?Math.PI:0,0);for(const k of[3.2,5.2,6.7])Q.add(Y(14),DK,x,y,z+s*k,1.571,0,0,.2-(k-3)*.014,.05,.2-(k-3)*.014)}
    // 小艇：座板、舷緣繩環、縱樑
    for(const s of[-1,1]){for(let i=0;i<4;i++)Q.add(X,RP,s*3.8,6.6,6.9+i*1.05,0,0,0,1.1,.05,.22);Q.add(X,DK,s*3.8,6.63,8.4,0,0,0,.12,.06,4);for(const e of[-1,1])for(const q of[-.3,.3])Q.add(Y(6),RP,s*3.8+q,6.72,8.4+e*.1,1.571,0,0,.035,3.8,.035)}
    // 絞盤、錨鍊、錨
    {const z=-47.2,y=H.DY[ix(z)];if(free(0,z,.6,.6)){Q.add(Y(12),DK,0,y+.2,z,0,0,0,.62,.4,.62).add(Y(12),GR,0,y+.62,z,0,0,0,.34,.5,.34).add(Y(12),DK,0,y+.92,z,0,0,0,.5,.14,.5)}for(const s of [-1,1])for(let i=0;i<13;i++){const u=i/12,x=s*(.5+u*.55),zz=z-.6-u*4.2;Q.add(X,BK,x,H.DY[ix(zz)]+.07,zz,0,s*.13,i&1?1.571:0,.16,.07,.4)}
      for(const s of [-1,1]){{const x=s*2.28;Q.add(Y(12),BK,x,5.35,-51.6,0,0,1.571,.36,.1,.36).add(X,DK,x+s*.12,4.7,-51.6,0,0,0,.18,1.5,.2).add(X,DK,x+s*.12,4.02,-51.6,0,0,0,.26,.26,1.25);for(const q of [-1,1])Q.add(X,DK,x+s*.13,4.3,-51.6+q*.55,q*.35,0,0,.16,.62,.26)}}}
    // 水密門、扶梯：牆的位置（z、x）事先用光線掃過模型得到，不在手機上算
    for(const [z,wx,ty] of [[-5,3.3,0],[26.9,2.49,1],[31.3,2.49,0]])for(const s of [-1,1]){const y=H.DY[ix(z)],x=s*(wx+.03);n++;
      if(ty)for(let i=0;i<6;i++){Q.add(X,DK,x+s*.1,y+.25+i*.3,z,0,0,0,.05,.05,.44);if(!i)for(const q of [-.22,.22])Q.add(X,DK,x+s*.1,y+.95,z+q,0,0,0,.05,1.9,.05)}
      else{Q.add(X,GR,x,y+1.02,z,0,0,0,.07,1.68,.74).add(X,DK,x+s*.035,y+1.02,z,0,0,0,.05,1.5,.58);for(const h of [.45,1.02,1.6])Q.add(X,BK,x+s*.08,y+h,z+.3,0,0,0,.05,.06,.2);Q.add(X,GR,x+s*.1,y+1.95,z,0,0,s*-.3,.28,.05,.9)}}
    const g=Q.geo();g.applyMatrix4(mw.copy(L0.matrix).invert());g.computeBoundingSphere();return{g,n}}
  // 去掉原模型的方砲管（只動最近一層的索引；四根各自的範圍）
  function cutBarrel(m){const g=m.geometry,I=g.index;if(!I||g.userData.cut)return;g.userData.cut=1;const P=g.attributes.position,v=V3(),k=new Uint8Array(P.count);for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i).applyMatrix4(m.matrix);const a=Math.abs(Math.abs(v.x)-.5)<.16;if(a&&(v.z<-42.7&&v.z>-49.1&&Math.abs(v.y-7.97)<.17||v.z>40.7&&v.z<47.1&&Math.abs(v.y-5.57)<.17))k[i]=1}
    const o=[];for(let t=0;t<I.count;t+=3){const a=I.getX(t),b=I.getX(t+1),c=I.getX(t+2);if(!(k[a]&&k[b]&&k[c]))o.push(a,b,c)}api.cut=(I.count-o.length)/3;g.setIndex(o)}
  // 掛到所有驅逐艦：三層精細度各自的材質（共用同一支著色器）；零件是 LOD0 的子物件，沉沒切割、過場會跟著複製
  function apply(){const SS=YM.ships.filter(S=>S.kind==='dd'&&!S.cargo&&S.lods);if(!SS.length||made)return;made=1;const S0=SS[0],L0=S0.lods[0],mL=L0.isMesh?L0:L0.children.find(o=>o.isMesh);L0.updateMatrix();if(mL!==L0){mL.updateMatrix()}
    cutBarrel(mL);api.noise();U.uD.value=S0.dk.map(q=>new THREE.Vector2(q[1],q[2]));const H=hmap([mL],S0.dk),pt=parts(mL,H);const pm=new THREE.Mesh(pt.g);pm.matrix.copy(mL.matrix);U.tA.value=aoTex(hmap([mL,pm],S0.dk));
    const ms=S0.lods.map(o=>{const q=o.isMesh?o:o.children.find(c=>c.isMesh);q.updateMatrix();return mat(q.material,q.matrix)});
    for(const S of SS)S.lods.forEach((o,i)=>{o.traverse(m=>{if(m.isMesh)m.material=ms[i]});if(!i){const q=o.isMesh?o:o.children.find(c=>c.isMesh),d=new THREE.Mesh(pt.g,ms[0]);d.name='ddk';d.castShadow=d.receiveShadow=true;q.add(d)}});for(const m of ms)SHIPLK.add(m);
    api.n=pt.n;api.tri=pt.g.attributes.position.count/3}
  const api={apply,U,n:0,tri:0,q(){U.uQ.value=LOOK.q},noise(){if(!U.tN.value)U.tN.value=noise()}};return api})();
{const f=MDL.G.yam.find(f=>f.n==='kagero'),h=f.use;f.use=function(buf){return h(buf).then(r=>{const t=performance.now();try{DDK.q();DDK.apply()}catch(e){console.warn('DDK',e)}DDK.ms=performance.now()-t;return r})}}
CINE.hooks.push(()=>DDK.q());
Object.assign(window.__G,{DDK,skSplit,skSplitOn});
/*==DDK_END==*/
