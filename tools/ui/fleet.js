/*==FLT_BEGIN==*/
// v0.66 全艦隊表面（tools/ui/fleet.js；由 embed.py 放進來）：把驅逐艦那套「艦體座標」表面細節推到翔鶴、瑞鶴、我方航母、我方驅逐艦、運補船
// 船殼與甲板：用原有貼圖的明暗當凹凸（接縫、木板縫有立體感）＋鏽痕、鹽漬、髒污；上層結構（只有頂點色）：艙壁焊縫、水痕、鏽、頂面髒污。看向 DDK 共用雜訊貼圖與畫質開關
const FLT=(()=>{const done=new Set(),st={n:0,ships:0};
  const VH='uniform mat4 uM;varying vec3 vMP,vMN;\n',FH=`uniform sampler2D tN;uniform float uQ;uniform vec4 uF,uW[4];uniform mat3 normalMatrix;varying vec3 vMP,vMN;
    float dPx;vec3 dG;float dR;float ln(float d,float w){return(1.-smoothstep(w*.5,w*.5+dPx,abs(d)))*clamp(w/dPx,0.,1.);}
    float rp(float x,float p){return(fract(x/p+.5)-.5)*p;}
`,PRE=`dG=vec3(0.);dR=0.;if(uQ>.5){vec3 p=vMP,n=normalize(vMN),c=diffuseColor.rgb;dPx=max(length(dFdx(p)),length(dFdy(p)))+1e-4;float near=1.-smoothstep(.12,.8,dPx),lum=dot(c,vec3(.333)),gry=1.-smoothstep(.03,.07,c.r-c.b);
      vec4 n1=texture2D(tN,vec2(p.z,p.y+p.x)*.031),n2=texture2D(tN,vec2(p.z*.27,p.y*.27+p.x*.27));vec3 RU=vec3(.135,.058,.024);
`,K={
    // uF＝(鏽的份量, 甲板高, 甲板種類 0 木 1 防滑, 艙壁焊縫)
    hull:`float wall=1.-smoothstep(.75,.95,abs(n.y)),pn=wall*step(.012,lum);c*=.86+.28*n1.r;
      float s1=texture2D(tN,vec2(p.z*.11,p.y*.011)).b,s2=texture2D(tN,vec2(p.z*.34,p.y*.024)).g,sk=smoothstep(.55,.72,s1*.65+s2*.38);
      float sc=rp(p.z+2.1,9.7),up=max(0.,uF.y-p.y),sp=(1.-smoothstep(0.,.16+.05*up,abs(sc+(s2-.5)*.4)))*exp(-up*.22)*(.3+1.1*s2);
      float wl=smoothstep(3.,.6,p.y)*step(0.,p.y),ru=clamp(sk*.6+sp*.8+wl*smoothstep(.45,.8,n2.r+n1.g*.35)*.6+n2.a*n1.a*.35,0.,1.)*pn*uF.x*smoothstep(.01,.06,lum);
      c=mix(c,RU*(.7+.7*n2.g),ru*.72);dR+=ru*.2;c=mix(c,vec3(.32,.34,.33),wl*smoothstep(.4,.75,s1)*.32*pn*smoothstep(.03,.08,lum));
      float ww=smoothstep(.45,.72,texture2D(tN,vec2(p.z*.07+.4,p.y*.008)).b);c*=1.-.14*ww*wall;dG.z+=cos(p.z*4.6)*.012*near*wall*(.5+n1.r);`,
    deck:`c*=.84+.32*n1.r;if(uF.z<.5){float gr=texture2D(tN,vec2(p.x*2.2,p.z*.05)).g;c*=.90+.20*gr;float sx=ln(rp(p.x,.152),.012),k=floor(p.x/.152+.5),bt=ln(rp(p.z+fract(sin(k*12.9)*437.5)*7.3,7.3),.014);float fn=1.-smoothstep(.012,.06,dPx);
        c*=1.-.45*max(sx,bt)*fn;c*=.93+.14*fract(sin(k*78.2)*43758.5);dG.x+=sin((p.x/.152)*6.2832)*.05*fn;c=mix(c,c*vec3(.72,.66,.60),smoothstep(.6,.85,n2.r*.6+n1.g*.45)*.6);}
      else{float sg=texture2D(tN,p.xz*1.7).g;c*=.86+.28*sg;dG.xz+=(vec2(texture2D(tN,p.xz*1.7+vec2(.004,0.)).g,texture2D(tN,p.xz*1.7+vec2(0.,.004)).g)-sg)*2.2*(1.-smoothstep(.01,.05,dPx));
        float ol=smoothstep(.58,.8,texture2D(tN,vec2(p.x*.09,p.z*.011)).b);c*=1.-.28*ol;dR-=.18*ol;c=mix(c,RU,n2.a*n1.a*.22);}
      float wet=smoothstep(.60,.82,n1.r*.6+n2.r*.4);c*=1.-.16*wet;dR-=.18*wet;`,
    vc:`float wall=1.-smoothstep(.5,.8,abs(n.y)),u=abs(n.x)>abs(n.z)?p.z:p.x,pt=gry*step(.035,lum);c*=.86+.28*n1.r;
      float s1=texture2D(tN,vec2(u*.19,p.y*.03)).b,s3=texture2D(tN,vec2(u*.45+.3,p.y*.018)).g;c*=1.-.17*smoothstep(.45,.75,s1)*wall*pt;
      float ru=clamp(smoothstep(.60,.78,s3*.7+s1*.35)*.42*wall+n2.a*n1.a*.35,0.,1.)*pt*uF.x;c=mix(c,RU*1.1,ru);dR+=ru*.2;
      float sm=max(ln(rp(u,2.4),.028),ln(rp(p.y-.4,2.15),.028)*.85)*uF.w*pt*wall*near;c*=1.-.36*sm;dG.y+=smoothstep(.09,.0,rp(p.y-.4,2.15))*step(0.,rp(p.y-.4,2.15))*.12*near*wall*pt*uF.w;
      float tp=(1.-wall)*step(0.,n.y)*pt;c*=1.-tp*(.10+.22*smoothstep(.4,.75,n2.r));dR+=.1*tp;if(lum<.014)dR-=.22;
      // 駕駛台等處的窗：原本一整條黑帶 → 窗框、玻璃（低粗糙度，會映天光）
      if(wall>.5&&lum<.035)for(int i=0;i<4;i++){vec4 w=uW[i];if(p.y<w.x||p.y>w.y||p.z<w.z||p.z>w.w)continue;float fy=min(p.y-w.x,w.y-p.y),fx=.45-abs(rp(u,.9)),e=min(fx-.07,fy-.12),gl=smoothstep(-dPx,dPx,e);c=mix(vec3(.13,.145,.15)*(.8+.4*n1.r),vec3(.010,.015,.019)+.012*step(.5,fract(sin(floor(u/.9+.5)*37.7)*91.7)),gl);dR=mix(dR,-9.,gl);dG+=vec3(0.,(1.-gl)*.1,0.);break;}`};
  const POST='diffuseColor.rgb=c;}\n';
  function mk(src,kind,m4,F,W){const m=src.clone(),uM={value:m4.clone()},uF={value:new THREE.Vector4(...F)},uW={value:[0,1,2,3].map(i=>new THREE.Vector4(...(W&&W[i]||[1e3,1e3,0,0])))};m.name=src.name;m.userData=Object.assign({},m.userData,{ddk:1,flt:kind});if(src.map&&kind!=='vc'){m.bumpMap=src.map;m.bumpScale=kind==='deck'?.7:1.1}
    m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,{tN:DDK.U.tN,uQ:DDK.U.uQ,uM,uF,uW});sh.vertexShader=VH+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
#ifdef USE_INSTANCING
mat4 fM=uM*instanceMatrix;
#else
mat4 fM=uM;
#endif
vMP=(fM*vec4(position,1.)).xyz;vMN=mat3(fM)*normal;`);
      sh.fragmentShader=FH+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+PRE+K[kind]+POST).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=dR<-5.?.07:clamp(roughnessFactor+dR,.25,1.);').replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n{float gl=length(dG);if(gl>1e-4)normal=normalize(normal+normalize(normalMatrix*dG)*gl);}')};
    m.customProgramCacheKey=()=>'flt-'+kind;SHIPLK.add(m);return m}
  const PM={};function mat(F){const k=F.vc.join();if(!PM[k]){const s=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:.1});s.name='vc';PM[k]=mk(s,'vc',new THREE.Matrix4(),F.vc)}return PM[k]}   // 零件共用材質（座標已是艦體公尺）
  // root＝船的座標系；F＝各材質種類的參數
  function skin(root,F){if(done.has(root))return;done.add(root);DDK.noise();root.updateWorldMatrix(true,true);const inv=new THREE.Matrix4().copy(root.matrixWorld).invert(),R=new THREE.Matrix4(),C=new Map();
    root.traverse(m=>{if(!m.isMesh||Array.isArray(m.material))return;const s=m.material;if(!s.isMeshStandardMaterial||s.isMeshPhysicalMaterial||s.userData.ddk||String(s.onBeforeCompile).length>40)return;const k=F.all||(F[s.name]?s.name:null);if(!k)return;R.multiplyMatrices(inv,m.matrixWorld);const e=s.uuid+'|'+R.elements.map(v=>v.toFixed(3)).join();let q=C.get(e);if(!q)C.set(e,q=mk(s,k,R,F[k],F.win));m.material=q;st.n++});st.ships++}
  const JP=(y,win)=>({hull:[1,y,0,1],deck:[1,y,0,1],vc:[1,y,0,1],win}),US=(y,win)=>({hull:[.5,y,1,1],deck:[.5,y,1,1],vc:[.45,y,1,1],win}),
    F={cv:JP(10,[[20.4,22.2,-47.4,-39.8],[23.8,26.6,-43,-42]]),cargo:{all:'vc',vc:[1.5,5,0,1]},cvn:US(17,[[39.9,42.6,17,56],[36.9,38.6,17,56],[19.9,22.1,17,56]]),ddg:US(8,[[14.4,16.1,-25.2,-8.8]])};
  // 零件設定：n＝[門, 梯, 牆箱, 管線, 儲物箱, 通風筒, 艙口, 救生筏]；no＝不擺的範圍（飛行甲板、砲塔迴旋、垂直發射、直升機甲板）
  const KC={cv:{F:F.cv,y0:4,y1:30,no:[[-14.9,9.6,-130,130],[-15,15,-130,-49,99],[-15,15,-29,130,99]],zones:[[9,18,-60,-10,3],[-18,-12.5,-110,110,2],[12.5,18,-110,110,2]],n:[9,5,16,14,22,14,4,14],flags:[[3.6,12.2,27.2,-34]]},
    cargo:{F:F.cargo,y0:2,y1:14,n:[4,3,6,4,8,8,3,4]},
    cvn:{F:F.cvn,us:1,y0:9,y1:52,no:[[-60,23.2,-170,170,22,17.5],[23,60,-170,8,22,17.5],[23,60,62,170,22,17.5]],zones:[[23,38,10,60,4],[-42,-28,-120,150,1],[30,44,-120,150,1]],n:[12,7,22,18,18,12,3,22],flags:[[5.5,29,58,33.5]]},
    ddg:{F:F.ddg,us:1,boats:1,y0:4,y1:19,no:[[-10,10,-66,-49.5],[-5.6,5.6,-47,-32.5],[-10,10,47,78],[-3.2,3.2,40,47]],n:[10,6,18,12,20,18,5,12],flags:[[3,0,27.5,-5.2]]}};
  // 一次只處理一艘，避免卡頓
  function sweep(){for(const S of YM.cvs)if(S.lods)skin(S.tilt,F.cv);for(const S of YM.ships)if(S.cargo)skin(S.tilt,F.cargo);
    const cv=window.__CV;if(cv&&cv.userData.glb)skin(cv,F.cvn);for(const o of scene.children)if(o.userData&&o.userData.glb&&o.userData.no)skin(o,F.ddg)}
  function kits(){for(const S of YM.cvs)if(S.lods)KIT.fit(S.tilt,S.lods[0],KC.cv,'cv'+YM.cvs.indexOf(S));for(const S of YM.ships)if(S.kind==='dd'&&!S.cargo&&S.lods&&!S.kflag){S.kflag=1;const h=S.lods[0],g=new THREE.Group();g.name='kit';S.tilt.updateWorldMatrix(true,true);h.updateWorldMatrix(true,false);new THREE.Matrix4().copy(h.matrixWorld).invert().multiply(S.tilt.matrixWorld).decompose(g.position,g.quaternion,g.scale);g.add(KIT.flag(0,2.4,0,11.6,23.5));h.add(g)}
    const cv=window.__CV;if(cv&&cv.userData.glb)KIT.fit(cv,cv.userData.glb.levels[0].object,KC.cvn,'cvn');
    for(const o of scene.children)if(o.userData&&o.userData.glb&&o.userData.no)KIT.fit(o,o.userData.glb.levels[0].object,KC.ddg,'ddg')}
  for(const n of ['shokaku','zuikaku','kagero']){const f=MDL.G.yam.find(f=>f.n===n),h=f.use;f.use=b=>h(b).then(r=>{try{sweep();kits()}catch(e){console.warn('FLT',e)}return r})}
  let k=0;const iv=setInterval(()=>{try{sweep();if(k>1)kits()}catch(e){console.warn('FLT',e)}const cv=window.__CV;if(++k>240||cv&&cv.userData.glb&&scene.children.some(o=>o.userData&&o.userData.no&&o.userData.glb)&&k>4)clearInterval(iv)},500);
  return{skin,sweep,kits,mat,st,KC}})();
Object.assign(window.__G,{FLT});
/*==FLT_END==*/
