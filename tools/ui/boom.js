/*==BOM_BEGIN==*/
// v0.64 爆炸（tools/ui/boom.js；由 embed.py 放進來）：火球→翻滾黑煙、拖煙碎塊、落地土柱、落海水柱。全部粒子一次繪製（實例化看板，立體團塊貼圖打光）
const BOM=(()=>{const N=380,TS=256,W0=1024,H0=512,D=new Uint8Array(W0*H0*4);let sd=20260;const R=()=>(sd=(sd*16807)%2147483647)/2147483647;
  // 貼圖（4×2 格）：0–3 花椰菜狀團塊（堆小球得到高度→法線、凹處）、4–5 噴濺條、6 光暈。R 濃度 GB 法線 A 凸起程度
  const tile=(k,ht,nz)=>{const bl=(w)=>{const b=new Float32Array(TS*TS);for(const d of [1,TS]){for(let i=0;i<TS;i++){const o=d===1?i*TS:i;let a=0;for(let j=-w;j<TS;j++){if(j+w<TS)a+=ht[o+(j+w)*d];if(j-w-1>=0)a-=ht[o+(j-w-1)*d];if(j>=0)b[o+j*d]=a/(2*w+1)}}ht.set(b)}};const H0=Float32Array.from(ht);bl(k<4?2:3);bl(k<4?2:3);const X=(k%4)*TS,Y=(k>>2)*TS,g=(x,y)=>x<0||y<0||x>=TS||y>=TS?0:ht[y*TS+x];let mx=0;for(const v of ht)if(v>mx)mx=v;
    for(let y=0;y<TS;y++)for(let x=0;x<TS;x++){const h=g(x,y),dx=(g(x-2,y)-g(x+2,y))*nz,dy=(g(x,y-2)-g(x,y+2))*nz,l=Math.hypot(dx,dy,1),o=((Y+y)*W0+X+x)*4;const av=(g(x-14,y)+g(x+14,y)+g(x,y-14)+g(x,y+14))/4;
      D[o]=255*Math.min(1,Math.pow(h/mx,k<4?1:.8)*1.2);D[o+1]=127.5+127*dx/l;D[o+2]=127.5+127*dy/l;D[o+3]=255*Math.max(0,Math.min(1,.55+(h-av)*.05))}};
  const ball=(h,cx,cy,cz,r)=>{const x0=Math.max(2,cx-r|0),x1=Math.min(TS-3,cx+r|0),y0=Math.max(2,cy-r|0),y1=Math.min(TS-3,cy+r|0);for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const q=r*r-(x-cx)**2-(y-cy)**2;if(q>0){const z=cz+Math.sqrt(q);if(z>h[y*TS+x])h[y*TS+x]=z}}};
  for(let k=0;k<4;k++){const h=new Float32Array(TS*TS),c=TS/2,P=[];ball(h,c,c,0,52);for(let i=0;i<11;i++){const a=i/11*6.283+R()*.5,d=34+R()*22,r=26+R()*14;P.push([c+Math.cos(a)*d,c+Math.sin(a)*d,8+R()*14,r])}for(let i=0;i<5;i++)P.push([c+(R()-.5)*60,c+(R()-.5)*60,26+R()*8,24+R()*10]);
    for(const q of P){q[0]=c+(q[0]-c)*.98;q[1]=c+(q[1]-c)*.98;q[2]*=1.12;q[3]*=1.12}for(const q of P)ball(h,...q);for(const q of P)for(let i=0;i<9;i++){const a=R()*6.283,e=Math.pow(R(),.5),r=q[3]*(.26+R()*.24);ball(h,q[0]+Math.cos(a)*e*q[3]*.88,q[1]+Math.sin(a)*e*q[3]*.88,q[2]+Math.sqrt(1-e*e*.77)*q[3]*.86,r)}tile(k,h,.17)}
  for(let k=4;k<6;k++){const h=new Float32Array(TS*TS),c0=TS/2;for(let i=0;i<54;i++){const x0=TS/2+(R()-.5)*76,sp=(R()-.5)*1.3,l=60+R()*130;for(let j=0;j<l;j+=3){const u=j/l,y=16+j+((x0-c0)/38)**2*26;ball(h,x0+sp*j*.45+Math.sin(j*.06+i)*3,y,R()*8,(4+9*(1-u)*(.5+R()*.8))*Math.min(1,.35+u*4))}}for(let i=0;i<150;i++)ball(h,TS/2+(R()-.5)*190,20+R()*195,0,1.5+R()*2.6);tile(k,h,.12)}
  {const X=2*TS,Y=TS;for(let y=0;y<TS;y++)for(let x=0;x<TS;x++){const d=Math.hypot(x-127.5,y-127.5)/127.5,o=((Y+y)*W0+X+x)*4;D[o]=255*Math.pow(Math.max(0,1-d),2.2);D[o+1]=D[o+2]=128;D[o+3]=128}}
  const tx=new THREE.DataTexture(D,W0,H0);tx.magFilter=THREE.LinearFilter;tx.minFilter=THREE.LinearMipmapLinearFilter;tx.generateMipmaps=true;tx.needsUpdate=true;
  const base=new THREE.PlaneGeometry(1,1),g=new THREE.InstancedBufferGeometry();g.index=base.index;g.setAttribute('position',base.attributes.position);const B=new Float32Array(N*16),ib=new THREE.InstancedInterleavedBuffer(B,16,1);ib.setUsage(THREE.DynamicDrawUsage);for(let i=0;i<4;i++)g.setAttribute('a'+i,new THREE.InterleavedBufferAttribute(ib,4,i*4));g.instanceCount=0;
  const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,fog:true,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{map:{value:null},uS:{value:V3()},uA:{value:V3()},uL:{value:V3()}}]),
    // a0 位置＋大小；a1 旋轉、透明、溫度、格號＋侵蝕；a2 拉長軸＋倍率；a3 反照率＋地面高
    vertexShader:`attribute vec4 a0,a1,a2,a3;uniform vec3 uS;varying vec2 vU,vQ;varying vec4 vC;varying vec3 vA,vN;varying float vE,vK;
#include <fog_pars_vertex>
      void main(){float k=floor(a1.w);vE=fract(a1.w);vK=k;vec4 mvPosition=viewMatrix*vec4(a0.xyz,1.);vec2 ay=vec2(sin(a1.x),cos(a1.x));float st=a2.w;
        if(st>1.001){vec2 d=(viewMatrix*vec4(a2.xyz,0.)).xy;float l=length(d);ay=l>.05?d/l:vec2(0.,1.);st=mix(1.,st,clamp(l*1.6,0.,1.));}
        vec2 ax=vec2(ay.y,-ay.x);mvPosition.xy+=(ax*position.x+ay*position.y*st)*a0.w;
        vec3 s=normalize((viewMatrix*vec4(uS,0.)).xyz);vN=vec3(dot(s.xy,ax),dot(s.xy,ay),s.z);
        vQ=position.xy+.5;vU=(vec2(mod(k,4.),floor(k/4.))+clamp(vQ,.008,.992))*vec2(.25,.5);vA=a3.rgb;
        float wy=a0.y+dot(viewMatrix[1].xyz,mvPosition.xyz-(viewMatrix*vec4(a0.xyz,1.)).xyz)-a3.w,nr=k>5.5?1.:smoothstep(a0.w*.35,a0.w*1.3,-mvPosition.z);
        vC=vec4(a1.y*nr,a1.z,k>5.5?1e4:wy/a0.w,0.);gl_Position=vC.x>.004?projectionMatrix*mvPosition:vec4(0.,0.,-2.,1.);
#include <fog_vertex>
      }`,
    fragmentShader:`uniform sampler2D map;uniform vec3 uA,uL;varying vec2 vU,vQ;varying vec4 vC;varying vec3 vA,vN;varying float vE,vK;
#include <fog_pars_fragment>
      void main(){vec4 t=texture2D(map,vU);float a=vK>5.5?t.r*vC.x:smoothstep(vE,min(1.,vE+(vK>3.5?.6:.5)),t.r)*vC.x;a*=smoothstep(-.02,.16,vC.z);if(a<.004)discard;
        vec2 n=t.gb*2.-1.;vec3 nn=vec3(n,sqrt(max(0.,1.-dot(n,n))));float df=max(0.,dot(nn,vN)*.72+.28);
        vec3 c=vA*(uA*(.75+.25*nn.y)+uL*df)*(.6+.7*t.a);float h=vC.y*(vK>5.5?1.:1.42-.8*t.a);
        float h2=h*h;vec3 em=vK>5.5?vec3(1.,.62,.3)*h2*2.2:mix(vec3(1.,.10,-.02),vec3(1.,.33,-.035),smoothstep(.3,1.15,h))*min(h2*1.15,1.35)+vec3(1.,.66,.12)*pow(max(0.,h-1.05),2.)*2.6;if(vK>5.5)c=vec3(0.);
        gl_FragColor=vec4(max(c+em,vec3(0.)),a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
        gl_FragColor.rgb*=a;gl_FragColor.a=vK>5.5?0.:a*(1.-.45*clamp(h-.55,0.,1.));}`});
  mat.uniforms.map.value=tx;const o=new THREE.Mesh(g,mat);o.frustumCulled=false;o.renderOrder=1;o.layers.enableAll();o.visible=false;scene.add(o);
  CINE.hooks.push(L=>{const s=L.sunI/Math.PI;mat.uniforms.uA.value.set(L.up[0]*.75+L.dn[0]*.25,L.up[1]*.75+L.dn[1]*.25,L.up[2]*.75+L.dn[2]*.25);mat.uniforms.uL.value.set(s*L.sun[0],s*L.sun[1],s*L.sun[2]);mat.uniforms.uS.value.copy(SUND)});CINE.hooks[CINE.hooks.length-1](CINE.cur);
  // 海面映光：低空爆炸時照亮附近海面
  const gl=[];for(let i=0;i<4;i++){const m=new THREE.Mesh(new THREE.CircleGeometry(1,24).rotateX(-Math.PI/2),new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{k:{value:0}},vertexShader:'varying vec2 q;void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float k;varying vec2 q;void main(){float d=1.-min(1.,length(q));gl_FragColor=vec4(vec3(1.,.45,.13)*d*d*k,1.);}'}));m.visible=false;m.renderOrder=0;m.layers.enableAll();scene.add(m);gl.push({m,t:9,r:1})}
  const L=[],EM=[],free=[];for(let i=0;i<N;i++)free.push({p:V3(),v:V3(),al:[0,0,0]});
  const cap=()=>LOOK.q===0?170:LOOK.q===1?270:N;
  // 加一顆：t<0＝延後出現
  function add(x,y,z,vx,vy,vz,o){let q;if(L.length>=cap()){let m=9,j=0;for(let i=0;i<L.length;i++){const w=L[i].t<0?1:L[i].a*(1-L[i].t/L[i].life)*(L[i].big?2:1);if(w<m){m=w;j=i}}q=L[j];L[j]=L[L.length-1];L.pop()}else q=free.pop();if(!q)return;
    q.p.set(x,y,z);q.v.set(vx,vy,vz);q.t=-(o.dl||0);q.fr=o.dl?3.5:14;q.life=o.life;q.s0=o.s0;q.s1=o.s1;q.a=o.a;q.k=o.k||0;q.g=o.g||0;q.h=o.h||0;q.c=o.c||1;q.al=o.al||SOOT;q.tl=o.tl===undefined?Math.random()*4|0:o.tl;q.st=o.st||1;q.gh=o.gh===undefined?-1e4:o.gh;q.rt=Math.random()*6.283;q.rv=(Math.random()-.5)*(o.rv||.5);q.big=o.big||0;q.w=o.w||0;L.push(q)}
  const SOOT=[.022,.02,.019],SMOK=[.042,.039,.037],DIRT=[.17,.125,.08],DUST=[.3,.24,.17],WAT=[.35,.38,.40],MIST=[.5,.52,.54];
  const rr=(a,b)=>a+Math.random()*(b-a),rs=()=>Math.random()*2-1,_a=V3(),qk=d=>(LOOK.q===0?.55:LOOK.q===1?.8:1)*(d>5000?.5:d>2500?.75:1);
  const ic=n=>{const i=n|0;return i+(Math.random()<n-i?1:0)};
  // 火球：rs＝半徑；gh＝地面高（空中 -1e4）；up＝往上偏的程度
  function fire(p,r,gh,up,k){const x=p.x,y=p.y,z=p.z,ac=window.__ACCF??1,lt=Math.min(1.6,.75+r/70);
    add(x,y,z,0,0,0,{life:.13,s0:r*5,s1:r*7,a:.9*ac,h:1.25,c:0,tl:6});add(x,y,z,0,r*.2,0,{life:.5*lt,s0:r*3,s1:r*3.4,a:.42*ac,h:.8,c:1,tl:6});
    for(let i=ic(Math.min(15,7+r/5)*k);i>0;i--){_a.set(rs(),rs()+up,rs()).normalize();const v=r*rr(.7,2.3);add(x+_a.x*r*.12,y+_a.y*r*.12,z+_a.z*r*.12,_a.x*v,_a.y*v,_a.z*v,{life:rr(1.3,2.5)*lt,s0:r*.6,s1:r*rr(1.25,1.8),a:.95,k:3.2,g:-r*.4,h:rr(1.3,1.8),c:rr(.75,1.35)/lt,al:SOOT,gh,rv:1.6})}
    for(let i=ic(Math.min(8,2.5+r/9)*k);i>0;i--){_a.set(rs(),rs()*.6+up,rs()).normalize();const v=r*rr(.4,1.3);add(x+_a.x*r*.3,y+_a.y*r*.3,z+_a.z*r*.3,_a.x*v,_a.y*v,_a.z*v,{dl:rr(.12,.5),life:rr(4.5,8)*lt,s0:r*.9,s1:r*rr(2,2.9),a:.62,k:1.5,g:-r*.12,h:.5,c:2.6,al:SMOK,gh,rv:.4,big:1,w:1})}
    if(r>=11)for(let i=ic(Math.min(8,2+r/9)*k);i>0;i--){_a.set(rs(),rs()*.7+up*.8+.1,rs()).normalize();const v=r*rr(2,3.6);EM.push({p:V3(x,y,z),v:V3(_a.x*v,_a.y*v,_a.z*v),t:0,T:rr(.9,1.9),r:Math.min(4.5,r*.085),n:0,gh})}
    if(gh<=.5&&gh>-9e3&&r>=8){const q=gl.reduce((a,b)=>b.t>a.t?b:a);q.t=0;q.r=r*7;q.m.position.set(x,.7,z)}}
  function dirt(p,r,gh,k){for(let i=ic(Math.min(15,6+r/4)*k);i>0;i--){const a=Math.random()*6.283,e=Math.pow(Math.random(),.7)*.55,v=r*rr(.75,1.7);add(p.x+Math.cos(a)*r*.1,gh+r*.05,p.z+Math.sin(a)*r*.1,Math.cos(a)*v*e,v,Math.sin(a)*v*e,{life:rr(1.8,3.2),s0:r*.4,s1:r*rr(.8,1.3),a:.95,k:.6,g:11,al:DIRT,tl:4+(Math.random()*2|0),st:1.9,gh})}
    for(let i=ic(Math.min(9,4+r/8)*k);i>0;i--){const a=Math.random()*6.283,v=r*rr(.7,1.5);add(p.x,gh+r*.12,p.z,Math.cos(a)*v,r*.12,Math.sin(a)*v,{life:rr(3.5,6.5),s0:r*.3,s1:r*rr(.9,1.4),a:.55,k:1.9,g:-.4,al:DUST,gh,rv:.3,big:1,w:1})}}
  // 水柱：中央幾股往上噴、照重力落下，外圍水冠，留下一層薄霧；顏色偏灰、有明暗，不用純白
  let lw={x:0,z:0,t:-9};
  function water(p,r){if(Math.abs(lw.x-p.x)+Math.abs(lw.z-p.z)<r*.5&&T-lw.t<.12&&r<=lw.r*1.1)return;lw={x:p.x,z:p.z,t:T,r};const k=qk(p.distanceTo(cam.position)),h=r*1.9;
    // 柱身：一串拉長的水霧團，底寬上窄；外層噴濺條只當點綴
    for(let i=0,n=ic(Math.min(18,8+r/4)*k);i<n;i++){const f=(i+.4)/n,v=Math.sqrt(19.6*h*Math.pow(f,1.15))*rr(.93,1.07),a=Math.random()*6.283,o=r*.3*(1.15-f)*Math.sqrt(Math.random()),e=.07*v*(1.3-f);add(p.x+Math.cos(a)*o,r*.05,p.z+Math.sin(a)*o,Math.cos(a)*e*Math.random(),v,Math.sin(a)*e*Math.random(),{dl:f<.55?Math.random()*1.7*(1-f):0,life:v/9.8*1.75+1.1,s0:r*rr(.26,.36),s1:r*rr(.6,.95)*(1.15-.4*f),a:.8,g:9.4,k:.06,al:WAT,gh:0,rv:.3,st:1.7,big:f>.5})}
    for(let i=0,n=ic(Math.min(7,3+r/9)*k);i<n;i++){const f=(i+.8)/n,v=Math.sqrt(19.6*h*f)*1.06,a=Math.random()*6.283,e=v*rr(.04,.16);add(p.x,r*.3,p.z,Math.cos(a)*e,v,Math.sin(a)*e,{life:v/9.8*1.5,s0:r*.3,s1:r*rr(.8,1.1),a:.5,g:9.8,k:.05,al:WAT,tl:4+(i&1),st:1.6,gh:0})}
    for(let i=0,n=ic(Math.min(12,6+r/6)*k);i<n;i++){const a=i/n*6.283+Math.random()*.4,v=Math.sqrt(19.6*h*rr(.05,.16));add(p.x+Math.cos(a)*r*.25,r*.04,p.z+Math.sin(a)*r*.25,Math.cos(a)*v*.75,v,Math.sin(a)*v*.75,{life:v/9.8*1.9+.8,s0:r*.24,s1:r*rr(.6,.85),a:.6,g:8.5,k:.2,al:WAT,gh:0,rv:.3})}
    for(let i=ic(Math.min(9,4+r/8)*k);i>0;i--)add(p.x+rs()*r*.3,h*rr(.04,.6),p.z+rs()*r*.3,rs()*r*.12,r*.08,rs()*r*.12,{dl:rr(.3,1.2),life:rr(3,5.5),s0:r*.7,s1:r*rr(1.5,2.2),a:.3,k:.6,g:.9,al:MIST,gh:0,rv:.2,w:1})}
  let T=0;const _w=V3(1.6,0,.7);
  function upd(dt){if(!(dt>0))return;dt=Math.min(dt,.1);T+=dt;
    for(let i=EM.length-1;i>=0;i--){const e=EM[i];e.t+=dt;e.v.multiplyScalar(Math.exp(-dt*.55));e.v.y-=9.8*dt;e.p.addScaledVector(e.v,dt);if(e.t>e.T||e.p.y<Math.max(e.gh,-1)){EM[i]=EM[EM.length-1];EM.pop();continue}
      e.n-=dt;if(e.n<=0){e.n=LOOK.q===2?.045:.075;const u=e.t/e.T;add(e.p.x,e.p.y,e.p.z,e.v.x*.12,e.v.y*.12,e.v.z*.12,{life:rr(1.1,2),s0:e.r*(1.1-.6*u),s1:e.r*rr(2.6,3.8),a:.8*(1-u*.6),k:1.5,g:-.8,h:1.35*(1-u),c:4,al:SMOK,gh:e.gh,w:1})}}
    for(let i=L.length-1;i>=0;i--){const q=L[i];q.t+=dt;if(q.t<0)continue;if(q.t>=q.life){free.push(q);L[i]=L[L.length-1];L.pop();continue}const e=Math.exp(-q.k*dt);q.v.multiplyScalar(e);q.v.y-=q.g*dt;q.p.addScaledVector(q.v,dt);if(q.w)q.p.addScaledVector(_w,dt*Math.min(1,q.t));q.rt+=q.rv*dt*e;q.rv*=1-.5*dt}
    for(const q of gl)if(q.t<9){q.t+=dt;const u=q.t/.9;q.m.visible=u<1;if(u<1){q.m.scale.setScalar(q.r);q.m.material.uniforms.k.value=.55*(window.__ACCF??1)*(1-u)*(1-u)*(.85+.15*Math.sin(q.t*50))}else q.t=9}
    flush()}
  const V=[];function flush(){V.length=0;const c=cam.position;for(const q of L)if(q.t>=0){q.d=q.tl===6?-1:q.p.distanceToSquared(c);V.push(q)}o.visible=V.length>0;if(!V.length){g.instanceCount=0;return}V.sort((a,b)=>b.d-a.d);let j=0,A=0,cut=0;
    // 填充預算：近距離多個爆炸疊滿畫面時，先不畫最遠（被前面擋住）的那些，手機才不會掉格
    const tn=2*Math.tan(cam.fov*Math.PI/360),bud=LOOK.q===0?4:LOOK.q===1?8:16;for(const q of V)if(q.tl!==6){const f=q.s0+(q.s1-q.s0)*Math.min(1,1.6*q.t/q.life);q.ar=Math.min(1,f*f*q.st/(Math.max(q.d,1)*tn*tn*cam.aspect));A+=q.ar}else q.ar=0;for(const q of V){if(A<=bud)break;A-=q.ar;cut++}api.area=A;api.cut=cut;
    for(let i=cut;i<V.length;i++){const q=V[i],u=q.t/q.life,wat=q.tl===4||q.tl===5,s=q.s0+(q.s1-q.s0)*(1-Math.exp(-(wat?1.6:4)*u))/(1-Math.exp(-(wat?1.6:4))),fi=Math.min(1,q.t*q.fr),al=q.a*fi*(q.tl===6?1-u:1-Math.pow(u,3)),er=q.tl===6?0:Math.min(.95,wat?.05+.75*u*u:.06+.68*Math.pow(u,1.35));
      B[j]=q.p.x;B[j+1]=q.p.y;B[j+2]=q.p.z;B[j+3]=s;B[j+4]=q.rt;B[j+5]=al;B[j+6]=q.h*Math.exp(-q.c*q.t);B[j+7]=q.tl+er;const vl=q.st>1?Math.max(1e-3,q.v.length()):1;B[j+8]=q.v.x/vl;B[j+9]=q.v.y/vl;B[j+10]=q.v.z/vl;if(q.st>1&&q.v.y<0&&wat){B[j+8]*=-1;B[j+9]*=-1;B[j+10]*=-1}B[j+11]=q.st;B[j+12]=q.al[0];B[j+13]=q.al[1];B[j+14]=q.al[2];B[j+15]=q.gh;j+=16}
    ib.clearUpdateRanges();ib.addUpdateRange(0,j);ib.needsUpdate=true;g.instanceCount=V.length-cut}
  function clear(){lw={x:0,z:0,t:-9};while(L.length)free.push(L.pop());EM.length=0;for(const q of gl){q.t=9;q.m.visible=false}flush()}
  // 依位置決定樣子：hit＝打在船上（海面高度也用完整火球）
  function at(p,r,hit){const g0=groundH(p.x,p.z),gh=Math.max(0,g0),k=qk(p.distanceTo(cam.position)),low=p.y-gh<r*.6,sea=!hit&&g0<0&&p.y<Math.max(6,r*.6)&&!overDeck(p);
    if(sea){fire(p.y<1?_a2.set(p.x,1,p.z):p,r*.42,0,.9,k*.6);return}
    fire(low&&gh>3?_a2.set(p.x,gh+r*.2,p.z):p,r,g0<0?(p.y<r*3?0:-1e4):p.y-gh<r*3?gh:-1e4,low?.85:.15,k);if(gh>3&&low)dirt(p,r,gh,k)}
  const _a2=V3();
  const api={};return Object.assign(api,{at,water,upd,clear,L,EM,o,cap,tx,num:()=>g.instanceCount});})();
{const h=start;start=function(){BOM.clear();return h.apply(this,arguments)}}   // 換任務不留上一局的煙
Object.assign(window.__G,{BOM,boom,splash,debris,start});
/*==BOM_END==*/
