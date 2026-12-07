// 電影級量測：頁面端函式庫（由 test/cine/*.js 用 addScriptTag 注入；不改 index.html）
// window.__CINE：固定世界、相對大和的相機、自己呼叫 renderer.render 後立即 toDataURL（不含 HUD）、遮罩與正交剪影
(function(){
const G=window.__G,T=G.THREE,R=G.renderer,scene=G.scene,cam=G.cam;
const C=window.__CINE={};
const V=(a)=>new T.Vector3(a[0],a[1],a[2]);
// 船的參考座標系（只含航向與位置，不含橫傾縱傾）：x 右舷、y 上（0＝水線）、z 往艦艉（艦艏 -z），與 tools/yamato.json 相同
C.frame=null;
C.setFrame=function(S){S=S||G.YM.bb;S.root.updateMatrixWorld(true);const m=new T.Matrix4().makeRotationY(S.root.rotation.y);m.setPosition(S.root.position.x,0,S.root.position.z);C.frame=m;return {pos:[S.root.position.x,S.root.position.z],hd:S.root.rotation.y}};
C.toW=function(a){return V(a).applyMatrix4(C.frame)};
// 世界凍結：暫停、玩家移到相機上空（避免入鏡），海浪時間固定
C.freeze=function(o={}){G.M.paused=true;const P=G.P;if(o.playerAt)P.pos.copy(o.playerAt);G.plane.visible=false;G.plane.position.copy(P.pos);if(G.ACAM)G.ACAM.m=0;if(G.MCAM)G.MCAM.on=false;window.__CAMO=null};
C.ships=function(){const S=G.YM.bb,out=[S.root];if(window.__YSK&&__YSK.O&&__YSK.O.aft)out.push(__YSK.O.aft);if(S.ysk&&S.ysk.aft)out.push(S.ysk.aft);return out.filter((o,i,a)=>o&&a.indexOf(o)===i)};
const cineSet=(root,on)=>{root.traverse(o=>{if(o.userData.cine)o.visible=on;else if(o.userData.cineB)o.visible=!on})};
// LOD：'auto'＝與遊戲相同門檻（LOD0 1.6 km、LOD1 6 km、近景網格 340 m）；0/1/2/'cine' 強制
C.setLod=function(lod,d){const S=G.YM.bb;if(!S.lods)return 'nolods';let l,cn;if(lod==='auto'||lod==null){l=d<1600?0:d<6000?1:2;cn=l===0&&d<340}else if(lod==='cine'){l=0;cn=true}else{l=+lod;cn=false}
  S.lods.forEach((o,i)=>{if(o)o.visible=i===l});if(S.det)S.det.visible=l===0&&d<800;if(S.cineOK){S.cineOn=cn;cineSet(S.tilt,cn);for(const r of C.ships())if(r!==S.root)cineSet(r,cn)}S.near=l===0;return l+(cn?'+cine':'')};
// 相機：p/l 為船座標（公尺），fov＝垂直視角（度）
C.setCam=function(c){const p=C.toW(c.p),l=C.toW(c.l);cam.position.copy(p);if(c.up){cam.up.copy(C.toW(c.up).sub(C.toW([0,0,0])).normalize())}else cam.up.set(0,1,0);cam.lookAt(l);cam.fov=c.fov;cam.near=c.near||Math.max(.5,Math.min(3,p.distanceTo(l)*.004));cam.far=90000;cam.updateProjectionMatrix();cam.updateMatrixWorld(true);if(window.__SKY)__SKY.position.copy(cam.position);if(G.TERRAIN.upd)G.TERRAIN.upd(cam.position);return {p:p.toArray(),l:l.toArray(),d:p.distanceTo(G.YM.bb.root.position)}};
C.seaT=100;
function sizeTo(w,h){R.setPixelRatio(1);R.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()}
function restore(){window.dispatchEvent(new Event('resize'))}
// 正常畫面（含天空、海、霧、所有艦），不含 HUD
C.beauty=function(w=1280,h=720){sizeTo(w,h);if(window.__SEA&&__SEA.userData.sh)__SEA.userData.sh.uniforms.uT.value=C.seaT;cam.layers.enableAll();R.shadowMap.needsUpdate=true;R.render(scene,cam);const u=R.domElement.toDataURL('image/png');return u};
// 遮罩材質：R＝船、G＝甲板材質、B＝(N·L)*0.5+0.5（N 為世界法線、L 為太陽方向，背光面 B<128）
let MM=null;function maskMats(){if(MM)return MM;const sd={value:new T.Vector3()},cp=[new T.Plane(new T.Vector3(0,1,0),0)];
  const mk=deck=>new T.ShaderMaterial({uniforms:{uL:sd},side:T.DoubleSide,clipping:true,clippingPlanes:cp,
    vertexShader:`#include <common>
#include <clipping_planes_pars_vertex>
varying vec3 vN;void main(){
#include <beginnormal_vertex>
#include <defaultnormal_vertex>
#include <begin_vertex>
#include <project_vertex>
#include <clipping_planes_vertex>
vN=normalize((vec4(transformedNormal,0.)*viewMatrix).xyz);}`,
    fragmentShader:`#include <clipping_planes_pars_fragment>
uniform vec3 uL;varying vec3 vN;void main(){
#include <clipping_planes_fragment>
vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;gl_FragColor=vec4(1.,${deck?'1.':'0.'},dot(n,uL)*.5+.5,1.);}`});
  MM={a:mk(0),d:mk(1),sd,cp};return MM}
// 以遮罩材質畫船（其他物件隱藏、背景黑、無霧）；clip＝只畫水線以上
C.maskRender=function(w,h,camera,clip=true){const M=maskMats();M.sd.value.copy(G.sun.position).sub(G.sun.target.position).normalize();M.a.clippingPlanes=M.d.clippingPlanes=clip?M.cp:[];M.a.needsUpdate=M.d.needsUpdate=true;
  const roots=C.ships(),keep=new Set(),hid=[],sw=[];for(const r of roots){let o=r;while(o){keep.add(o);o=o.parent}}
  const S=G.YM.bb,skip=new Set([S.wake,S.wl].filter(Boolean));
  scene.traverse(o=>{if(o===scene)return;if(keep.has(o))return;const inShip=roots.some(r=>{let q=o;while(q){if(q===r)return true;q=q.parent}return false});
    if(!inShip){if(o.parent===scene||keep.has(o.parent)){hid.push([o,o.visible]);o.visible=false}return}
    if(skip.has(o)||o.isLine||o.isPoints||o.isSprite){hid.push([o,o.visible]);o.visible=false;return}
    if(o.isMesh){const mt=Array.isArray(o.material)?o.material[0]:o.material;if(mt&&mt.transparent&&mt.name!=='glass'&&!(mt.opacity>.95)){hid.push([o,o.visible]);o.visible=false;return}sw.push([o,o.material]);o.material=(mt&&mt.name==='deck')?M.d:M.a}});
  const bg=scene.background,fg=scene.fog,lc=R.localClippingEnabled,tm=R.toneMapping;scene.background=new T.Color(0);scene.fog=null;R.localClippingEnabled=true;
  sizeTo(w,h);if(camera.isOrthographicCamera){camera.updateProjectionMatrix();camera.updateMatrixWorld(true)}
  // 艦首細節第三輪：遊戲的 scene.onBeforeRender 會在繪製前呼叫 SMK.upd() 把煙囪煙重新設成可見（上一輪正交遮罩被煙蓋住艦舯一塊）→ 遮罩繪製時暫停它
  const obr=scene.onBeforeRender;scene.onBeforeRender=()=>{};R.render(scene,camera);scene.onBeforeRender=obr;const u=R.domElement.toDataURL('image/png');
  for(const [o,m] of sw)o.material=m;for(const [o,v] of hid)o.visible=v;scene.background=bg;scene.fog=fg;R.localClippingEnabled=lc;R.toneMapping=tm;return u};
C.mask=function(w=1280,h=720){return C.maskRender(w,h,cam,true)};
// 正交剪影：view 'side'（從右舷看，艦艏在畫面右）或 'top'（從上看，艦艏在畫面右、右舷在下）；ppm＝每公尺像素；c＝畫面中心（船座標 z, y 或 z, x）
C.ortho=function(o){const S=G.YM.bb,ppm=o.ppm||8,w=o.w||2200,h=o.h||(o.view==='top'?440:600),hw=w/ppm/2,hh=h/ppm/2;
  const oc=new T.OrthographicCamera(-hw,hw,hh,-hh,1,4000);const cz=o.cz||0;
  if(o.view==='side'){const cy=o.cy==null?15:o.cy;oc.position.copy(C.toW([1000,cy,cz]));oc.up.copy(C.toW([0,1,0]).sub(C.toW([0,0,0])));oc.lookAt(C.toW([0,cy,cz]))}
  else{oc.position.copy(C.toW([0,1000,cz]));const up=C.toW([-1,0,0]).sub(C.toW([0,0,0]));oc.up.copy(up);oc.lookAt(C.toW([0,0,cz]))}
  C.setLod(o.lod==null?0:o.lod,100);const u=C.maskRender(w,h,oc,!!o.clip);restore();return {url:u,ppm,w,h,cz,cy:o.view==='side'?(o.cy==null?15:o.cy):0}};
// 3D 點（船座標）→ 目前相機的像素座標
C.project=function(pts,w=1280,h=720){return pts.map(a=>{const v=C.toW(a).project(cam);return [(v.x+1)/2*w,(1-v.y)/2*h,v.z]})};
C.restore=restore;
// 等待兩幀（讓遊戲迴圈更新一次）
C.raf=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
// 可重現的亂數（沉沒過場的種子、碎片）
C.seed=function(s){let x=s>>>0||1;const r0=Math.random;Math.random=()=>{x^=x<<13;x>>>=0;x^=x>>17;x^=x<<5;x>>>=0;return x/4294967296};return ()=>{Math.random=r0}};
})();
