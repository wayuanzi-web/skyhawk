// 聲影：把聽到的敵艇畫成水裡的光影。聽不清楚＝一團會飄的光；越清楚輪廓越實，並用光尾和箭頭表示往哪走。
// 遠處看起來會放大（像指示物，不是實際大小），不受霧和能見度影響。
export default function mkEcho(THREE,src){
const cl=(x,a,b)=>x<a?a:x>b?b:x,g=new THREE.Group();g.visible=false;const COL=new THREE.Color(1,.62,.22);
const base=o=>Object.assign({transparent:true,depthTest:false,depthWrite:false,fog:false,blending:THREE.AdditiveBlending},o);
// 1. 光團：永遠面向鏡頭
const HU={t:{value:0},k:{value:0},c:{value:COL}};
const halo=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial(base({uniforms:HU,vertexShader:'varying vec2 u;void main(){u=position.xy;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));gl_Position=projectionMatrix*p;}',
 fragmentShader:'uniform float t,k;uniform vec3 c;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}void main(){float r=length(u);if(r>1.)discard;float w=n(u*3.+vec2(t*.35,-t*.2))*.6+n(u*7.-t*.3)*.4;float b=pow(1.-r,1.6)*(.45+.9*w);float g=fract(r*2.2-t*.35);float ring=smoothstep(.0,.08,g)*smoothstep(.3,.1,g)*(1.-r)*.55;float a=(b*(1.-.72*k)+ring*(1.-.35*k))*.85;gl_FragColor=vec4(c*a,a);}'})));halo.frustumCulled=false;g.add(halo);
// 2. 輪廓：潛艇外形，邊緣最亮
const SU={k:{value:0},c:{value:COL}},SM=new THREE.ShaderMaterial(base({uniforms:SU,side:THREE.FrontSide,vertexShader:'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',fragmentShader:'uniform float k;uniform vec3 c;varying vec3 n,v;void main(){float f=1.-abs(dot(normalize(n),normalize(v)));float a=(.34+.9*f*f)*k;gl_FragColor=vec4(mix(c,vec3(1.,.9,.7),f*.6)*a,a);}'}));
const hull=new THREE.Group();src.updateMatrixWorld(true);{const inv=src.matrixWorld.clone().invert();src.traverse(o=>{if(o.isMesh&&o.geometry&&o.geometry.attributes.normal){const m=new THREE.Mesh(o.geometry,SM);m.matrixAutoUpdate=false;m.matrix.multiplyMatrices(inv,o.matrixWorld);m.frustumCulled=false;hull.add(m)}})}g.add(hull);
// 3. 航跡：後面的光尾＋前面流動的箭頭
const TU={t:{value:0},k:{value:0},c:{value:COL}},trail=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2).rotateZ(Math.PI/2),new THREE.ShaderMaterial(base({side:THREE.DoubleSide,uniforms:TU,vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float t,k;uniform vec3 c;varying vec2 u;void main(){float x=abs(u.x-.5)*2.,y=u.y;float a=0.;if(y<.37){float q=y/.37;a=q*q*smoothstep(.55,.1,x)*(.35+.65*step(.5,fract(q*9.-t*1.6)));}else if(y>.66){float q=(y-.66)/.34,z=fract(q*3.+x*.42-t*1.1);a=smoothstep(.0,.1,z)*smoothstep(.5,.38,z)*step(x,.92)*(1.-q*.4)*smoothstep(0.,.1,q)*smoothstep(1.,.72,q)*1.15;}a*=k;gl_FragColor=vec4(c*a,a);}'})));trail.frustumCulled=false;g.add(trail);
g.traverse(o=>o.renderOrder=6);
// 回傳清楚程度 0～1。cam＝目前鏡頭
// p＝世界座標、yaw＝模型轉角、u＝不確定圈（公尺）、r＝距離、t＝時間
const F=new THREE.Vector3(),V=new THREE.Vector3(),X=new THREE.Vector3(),Y=new THREE.Vector3(),B=new THREE.Matrix4();
g.userData.set=(p,yaw,u,r,t,cam)=>{const k=cl((190-u)/150,0,1),s=Math.max(1,r/235);g.position.copy(p);halo.scale.set(cl(u*1.15,60,420)*Math.max(1,r/900),cl(u*.75,46,260)*Math.max(1,r/900),1);HU.t.value=TU.t.value=t;HU.k.value=k;SU.k.value=k*(.6+.4*k);hull.visible=k>.05;hull.scale.setScalar(s);hull.rotation.y=yaw;trail.visible=k>.2;F.set(-Math.sin(yaw),0,-Math.cos(yaw));let L=300;if(cam){V.copy(cam.position).sub(p).normalize();const d=F.dot(V);
 // 正對著來或離開時，水平箭頭會縮成一點：改成畫面上往下（朝你來）或往上（離開）
 if(Math.abs(d)>.88){F.set(0,d>0?-1:1,0);L=130;SU.k.value*=.4}X.copy(V).addScaledVector(F,-V.dot(F)).normalize();F.negate();Y.crossVectors(F,X);B.makeBasis(X,Y,F);trail.quaternion.setFromRotationMatrix(B)}trail.scale.set(1,(L<200?14:11)*s,L*s);TU.k.value=k;g.visible=true;return k};
return g}
