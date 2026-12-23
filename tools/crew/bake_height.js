// 大和甲板高度圖：把遊戲模型 LOD0 朝上的三角形由上往下投影到 0.5 m 格，取最高面 → tools/crew/height.json（base64 Uint8）
// 編碼：0＝沒有甲板；1–120＝舷側甲板高−1 m 起每 0.05 m；121–255＝+5 m 起每 0.3 m
const {open}=require('../../test/lib');const fs=require('fs'),path=require('path');
(async()=>{const {b,p}=await open();await p.waitForFunction(()=>window.__G&&__G.PARTS&&__G.YM.bb.lods,null,{timeout:120000});
 await p.evaluate(()=>{__G.vwOpen('menu','bb')});await p.waitForFunction(()=>__G.VW.rdy,null,{timeout:120000});
 const Yj=JSON.parse(fs.readFileSync(path.join(__dirname,'../yamato.json'))),MT=[];for(const m of Yj.aa25.mirror)for(const sg of [1,-1])MT.push([m[0]*sg,m[1],m[2],1.6,1.7]);for(const m of Yj.ha.pos)for(const sg of [1,-1])MT.push([m[0]*sg,m[1],m[2],2.6,2.2]);for(const m of Yj.single25)for(const sg of [1,-1])MT.push([m[0]*sg,8,m[1],.7,1.4]);
 const r=await p.evaluate(MT=>{const S=__G.YM.bb,T=__G.THREE,L=S.lods[0],YPH=__SPH.YPH;S.tilt.updateMatrixWorld(true);const inv=S.tilt.matrixWorld.clone().invert();
  const NZ=526,NX=80,z0=-131.5,x0=-20,cs=.5,H=new Float32Array(NZ*NX).fill(-99);const names={};
  L.traverse(o=>{if(!o.isMesh||!o.geometry.attributes.position)return;for(let q=o;q&&q!==L;q=q.parent)if(!q.visible)return;if(o.parent&&/flag/i.test(o.name))return;const g=o.geometry,P=g.attributes.position,I=g.index,m=new T.Matrix4().multiplyMatrices(inv,o.matrixWorld),n=I?I.count:P.count;names[o.name]=n/3;
   const V=[new T.Vector3(),new T.Vector3(),new T.Vector3()],e1=new T.Vector3(),e2=new T.Vector3();
   for(let i=0;i<n;i+=3){for(let k=0;k<3;k++)V[k].fromBufferAttribute(P,I?I.getX(i+k):i+k).applyMatrix4(m);e1.subVectors(V[1],V[0]);e2.subVectors(V[2],V[0]);e1.cross(e2);const l=e1.length();if(l<1e-9||Math.abs(e1.y)/l<.6)continue;
    const [a,b,c]=V,xa=Math.min(a.x,b.x,c.x),xb=Math.max(a.x,b.x,c.x),za=Math.min(a.z,b.z,c.z),zb=Math.max(a.z,b.z,c.z);const d=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);if(Math.abs(d)<1e-9)continue;
    for(let iz=Math.max(0,Math.floor((za-z0)/cs));iz<=Math.min(NZ-1,Math.floor((zb-z0)/cs));iz++)for(let ix=Math.max(0,Math.floor((xa-x0)/cs));ix<=Math.min(NX-1,Math.floor((xb-x0)/cs));ix++){const x=x0+(ix+.5)*cs,z=z0+(iz+.5)*cs,u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/d,v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/d,w=1-u-v;if(u<-1e-4||v<-1e-4||w<-1e-4)continue;const y=u*a.y+v*b.y+w*c.y;if(y>H[iz*NX+ix])H[iz*NX+ix]=y}}});
  // 3×3 中位數去掉砲管、天線、欄杆等細件（甲板邊緣用有效格）
  const M=new Float32Array(NZ*NX).fill(-99);for(let iz=0;iz<NZ;iz++)for(let ix=0;ix<NX;ix++){const h=H[iz*NX+ix];if(h<-50)continue;const a=[];for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){const z=iz+dz,x=ix+dx;if(z<0||x<0||z>=NZ||x>=NX)continue;const q=H[z*NX+x];if(q>-50)a.push(q)}a.sort((x,y)=>x-y);M[iz*NX+ix]=h>a[a.length>>1]+.6?a[a.length>>1]:h}
  for(const [x,y,z,r,hh] of MT)for(let iz=0;iz<NZ;iz++)for(let ix=0;ix<NX;ix++){const X=x0+(ix+.5)*cs,Z=z0+(iz+.5)*cs,k=iz*NX+ix;if(Math.hypot(X-x,Z-z)<r&&M[k]>-50&&M[k]<y+1.5)M[k]=Math.max(M[k],M[k]+hh)}
  const o=new Uint8Array(NZ*NX),d7=[0,0,0,0,0,0,0];for(let iz=0;iz<NZ;iz++){const Y=YPH.stp(z0+(iz+.5)*cs,d7)[3];for(let ix=0;ix<NX;ix++){const h=M[iz*NX+ix];if(h<-50)continue;const r=h-Y;if(r<-1)continue;o[iz*NX+ix]=r<4.95?1+Math.round((r+1)/.05):Math.min(255,121+Math.round((r-5)/.3))}}
  let s='';for(const v of o)s+=String.fromCharCode(v);return {NZ,NX,z0,x0,cs,b64:btoa(s),names}},MT);
 delete r.names;fs.writeFileSync(path.join(__dirname,'height.json'),JSON.stringify(r));fs.writeFileSync('/tmp/h.bin',Buffer.from(r.b64,'base64'));await b.close()})();
