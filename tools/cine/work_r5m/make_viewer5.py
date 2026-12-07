#!/usr/bin/env python3
"""大和量體 3D 檢視頁（第 5 輪「模型細節」版；單一 HTML，離線可開：three.js r160、四個 glb（v0.36／本輪 × 遊戲 LOD0／近景）、Alexpl 線圖全部內嵌，不連 CDN）。
glb 先 gzip 再 base64（meshopt 壓縮後的資料再 gzip 約小 60%），頁面用 DecompressionStream 解開。
用法：python3 tools/cine/work_r5m/make_viewer5.py [輸出=out/viewer/index.html]
與 sk_2b/tools/cine/make_viewer.py 的差別：遊戲 LOD0／近景切換、25 mm 機砲座三型（AA25／AA25s／AA25t）與露天高角砲（HA127o）實例、砲仰角滑桿（近景砲衣變形目標）、
水上機節點開關、艦首／錨／機砲座／砲衣／艦艉／彈射器／主桅視角、Alexpl 線圖署名（CC BY-SA 3.0）。第 5 輪由 make_viewer3.py（sk_bow3）改來。
功能：v0.36／新版／並排／重疊（舊版半透明）切換；Alexpl 1945 側面／平面線圖半透明面板（依 ortho.py 的同一套對位：全長 263 m、紅色船底上緣＝水線）；
     預設視角（右舷正側、俯視、艦艏 3/4、宿毛灣 1941 照片相機）；水線面；可旋轉縮放（OrbitControls）。
"""
import sys, os, json, base64, io, re
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
CINEDIR = os.path.join(ROOT, 'tools/cine')
GLBS = {'old0': '/home/claude/sk_2b/out/v036_assets/yamato.glb', 'oldc': '/home/claude/sk_2b/out/v036_assets/yamato_cine.glb',
        'new0': os.path.join(ROOT, 'out/build/yamato_final.glb'), 'newc': os.path.join(ROOT, 'out/build/yamato_cine_final.glb')}
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'out/viewer/index.html')
NM = os.path.join(ROOT, 'node_modules/three')
REF = json.load(open(os.path.join(CINEDIR, 'landmarks_ref.json')))
import gzip

def esm_to_classic(src, glob_name, extra_imports=None):
    """把 three 範例模組改成一般 script：import {...} from 'three' → const {...} = THREE；export → window。"""
    src = re.sub(r"import\s*\{([^}]*)\}\s*from\s*'three';", lambda m: 'const {' + m.group(1) + '} = THREE;', src)
    for spec, obj in (extra_imports or {}).items():
        src = re.sub(r"import\s*\{([^}]*)\}\s*from\s*'" + re.escape(spec) + r"';", lambda m, o=obj: 'const {' + m.group(1) + '} = ' + o + ';', src)
    src = re.sub(r'^export function ', 'function ', src, flags=re.M)
    src = re.sub(r'^export\s*\{', 'window.' + glob_name + ' = {', src, flags=re.M)
    assert 'import ' not in src.split('\n', 3)[0] and not re.search(r"^import .* from ", src, re.M), glob_name
    return '(function(){\n' + src + '\n})();'

def read(p): return open(os.path.join(NM, p), encoding='utf-8').read()
three = read('build/three.min.js')
bgu = esm_to_classic(read('examples/jsm/utils/BufferGeometryUtils.js'), 'BGU')
gltf = esm_to_classic(read('examples/jsm/loaders/GLTFLoader.js'), 'GLTFL', {'../utils/BufferGeometryUtils.js': 'window.BGU'})
orbit = esm_to_classic(read('examples/jsm/controls/OrbitControls.js'), 'ORB')
mesh = read('examples/jsm/libs/meshopt_decoder.module.js').replace('export { MeshoptDecoder };', 'window.MeshoptDecoder = MeshoptDecoder;')

def b64(p): return base64.b64encode(gzip.compress(open(p, 'rb').read(), 9)).decode()
def img_b64(path, W, crop=None, q=82):
    im = Image.open(path).convert('RGB')
    if crop: im = im.crop(crop)
    k = W / im.width; im2 = im.resize((W, round(im.height * k)), Image.LANCZOS); bio = io.BytesIO(); im2.save(bio, 'JPEG', quality=q)
    return base64.b64encode(bio.getvalue()).decode(), im.width, im.height

# 線圖面板的船座標（與 ortho.py 相同對位：x_ext＝艏艉、全長 263 m、wl_px＝紅色船底上緣）
D = {d['id']: d for d in REF['drawings']}
reg = json.load(open(os.path.join(ROOT, os.environ.get('ORTHO', 'out/after/ortho') + '/ortho_result.json')))
regs = {r['drawing']: r['registration'] for r in reg['results'] if r['lod'] == 0}
def panel(did, W):
    d = D[did]; R = regs[did]; s = R['px_per_m']; xa, xb = R['x_ext']; xm = (xa + xb) / 2
    data, w, h = img_b64(d['file'], W)
    z_left = 0 - (0 - xm) / s; z_right = 0 - (w - xm) / s   # 艦艏在右：z = −(x − xm)/s（zmid≈0）
    if d['view'] == 'side':
        y_top = R['wl_px'] / s; y_bot = (R['wl_px'] - h) / s
        return {'img': data, 'z0': z_left, 'z1': z_right, 'a0': y_top, 'a1': y_bot}
    c = R['center_px']; return {'img': data, 'z0': z_left, 'z1': z_right, 'a0': -c / s, 'a1': (h - c) / s}   # 平面：左舷在上（x 負）
side = panel('alexpl_side', 2400); plan = panel('alexpl_plan', 2400)
cam = {}
try:
    c = json.load(open(os.path.join(ROOT, 'out/overlay/cam.json')))['shots'][0]; cam = {'p': c['p'], 'l': c['l'], 'up': c['up'], 'fov': c['fov']}
except Exception: pass
info = {}
try:
    rr = json.load(open(os.path.join(ROOT, os.environ.get('ORTHO', 'out/after/ortho') + '/ortho_result.json')))['results']
    old = json.load(open('/home/claude/sk_2b/out_v036/ortho/ortho_result.json'))['results']
    pick = lambda L, dr: next(r for r in L if r['lod'] == 0 and r['drawing'] == dr)
    info = {'iou_old': pick(old, 'alexpl_side')['iou'], 'iou_new': pick(rr, 'alexpl_side')['iou'], 'top_old': pick(old, 'alexpl_plan')['iou'], 'top_new': pick(rr, 'alexpl_plan')['iou']}
except Exception: pass
html = r'''<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>大和 量體檢視（v0.36 ↔ 第 5 輪模型細節）</title>
<style>html,body{margin:0;height:100%;background:#20262b;color:#e8ecef;font:14px/1.45 system-ui,"Noto Sans TC",sans-serif;overflow:hidden}
#ui{position:absolute;left:10px;top:10px;background:rgba(18,22,26,.86);padding:10px 12px;border-radius:8px;max-width:360px;z-index:2;max-height:calc(100% - 40px);overflow:auto}
#ui h1{font-size:15px;margin:0 0 6px}#ui .row{margin:6px 0;display:flex;flex-wrap:wrap;gap:5px;align-items:center}
button{background:#36414a;color:#e8ecef;border:1px solid #4d5a64;border-radius:5px;padding:4px 8px;font-size:13px;cursor:pointer}button.on{background:#c7543f;border-color:#e07a63}
label{font-size:13px;white-space:nowrap}input[type=range]{width:120px}#note{font-size:12px;color:#b9c3ca;margin-top:6px}
#lab{position:absolute;right:10px;bottom:10px;font-size:12px;color:#b9c3ca;background:rgba(18,22,26,.7);padding:6px 9px;border-radius:6px;z-index:2;max-width:520px}
#load{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:18px}</style></head><body>
<div id="load">載入中…</div>
<div id="ui"><h1>大和 1945：v0.36 ↔ 本輪（第 5 輪 模型細節）</h1>
<div class="row"><button data-m="old">v0.36</button><button data-m="new" class="on">本輪</button><button data-m="both">並排</button><button data-m="ghost">重疊</button></div>
<div class="row">精細度 <button data-d="0" class="on">遊戲 LOD0</button><button data-d="c">近景</button></div>
<div class="row">主砲／副砲仰角 <input type="range" id="el" min="-6" max="54" value="0"><span id="elv">0°</span></div>
<div class="row"><label><input type="checkbox" id="cPl"> 水上機（出擊前；戰鬥時已發進）</label></div>
<div class="row"><label><input type="checkbox" id="cSide"> Alexpl 側面線圖</label><label><input type="checkbox" id="cPlan"> 平面線圖</label></div>
<div class="row">線圖透明度 <input type="range" id="op" min="0" max="100" value="45"><label><input type="checkbox" id="cWL" checked> 水線面</label></div>
<div class="row"><button data-v="side">右舷正側</button><button data-v="top">俯視</button><button data-v="bowF">艦首正面</button><button data-v="bow3">艦首 3/4</button><button data-v="bowD">艦首（水線下）</button><button data-v="anc">錨</button><button data-v="aa">25 mm 機砲座</button><button data-v="bag">主砲砲衣</button><button data-v="bridge">艦橋近看</button><button data-v="st3">艦艉 3/4 低</button><button data-v="cat">彈射器</button><button data-v="u1">由艦艉往前</button><button data-v="mast">主桅斜桿</button><button data-v="ancF">錨正面</button></div>
<div id="note"></div></div>
<div id="lab">拖曳旋轉・滾輪／雙指縮放・右鍵平移｜紅色船底上緣＝水線（公試吃水 10.4 m）<br>線圖：Alexpl〈Yamato1945.png〉（Wikimedia Commons），CC BY-SA 3.0。模型為遊戲自製，非照片。</div>
<script>__THREE__</script><script>__BGU__</script><script>__GLTF__</script><script>__ORB__</script><script>__MESH__</script>
<script>
const SIDE=__SIDE__,PLAN=__PLAN__,CAM=__CAM__,INFO=__INFO__;
const GLB={old0:"__OLD0__",oldc:"__OLDC__",new0:"__NEW0__",newc:"__NEWC__"};
const R=new THREE.WebGLRenderer({antialias:true});R.setPixelRatio(Math.min(2,devicePixelRatio));R.setSize(innerWidth,innerHeight);R.outputColorSpace=THREE.SRGBColorSpace;R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.05;document.body.appendChild(R.domElement);
const S=new THREE.Scene();S.background=new THREE.Color(0x9fb3c2);S.fog=new THREE.Fog(0x9fb3c2,900,2600);
const C=new THREE.PerspectiveCamera(30,innerWidth/innerHeight,.3,6000);C.position.set(420,40,-60);
const O=new window.ORB.OrbitControls(C,R.domElement);O.target.set(0,14,0);O.enableDamping=true;O.update();
S.add(new THREE.HemisphereLight(0xdfe8ef,0x3a3a34,1.1));const sun=new THREE.DirectionalLight(0xfff2dd,2.2);sun.position.set(300,400,-200);S.add(sun);const fill=new THREE.DirectionalLight(0xcfdbe6,.6);fill.position.set(-300,150,250);S.add(fill);
const wl=new THREE.Mesh(new THREE.PlaneGeometry(420,320),new THREE.MeshBasicMaterial({color:0x2d5f80,transparent:true,opacity:.35,side:THREE.DoubleSide,depthWrite:false}));wl.rotation.x=-Math.PI/2;S.add(wl);
const grid=new THREE.GridHelper(300,30,0x557080,0x3d4d58);grid.position.y=-10.5;S.add(grid);
function panelMesh(P,kind){const tex=new THREE.TextureLoader().load('data:image/jpeg;base64,'+P.img);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
  const w=Math.abs(P.z1-P.z0),h=Math.abs(P.a1-P.a0),m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:.45,side:THREE.DoubleSide,depthWrite:false}));
  if(kind==='side'){m.rotation.y=Math.PI/2;m.position.set(26,(P.a0+P.a1)/2,(P.z0+P.z1)/2)}
  else{m.rotation.x=-Math.PI/2;m.rotation.z=Math.PI/2;m.position.set((P.a0+P.a1)/2,-11,(P.z0+P.z1)/2)}
  m.renderOrder=5;return m}
const pSide=panelMesh(SIDE,'side'),pPlan=panelMesh(PLAN,'plan');S.add(pSide,pPlan);pSide.visible=pPlan.visible=false;
const ships={};let mode='new',det='0',EL=0,PL=false;
async function unz(s){const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);const st=new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'));return await new Response(st).arrayBuffer()}
// 砲衣變形目標權重（與 out/index_suggest.diff 的 ymBagMorph 相同）
function bagW(m,e){const d=m.morphTargetDictionary,f=m.morphTargetInfluences;if(!d||!f||d.el15==null)return;const K=[0,15,30,45,60];
  for(let i=1;i<5;i++){const j=d['el'+K[i]];if(j==null)continue;let w;if(e<=K[i])w=(i===1||e>=K[i-1])?(e-(i===1?0:K[i-1]))/15:0;else w=(i===4||e<=K[i+1])?(i===4?(e-K[i-1])/15:(K[i+1]-e)/15):0;f[j]=w}}
async function load(key){const buf=await unz(GLB[key]);return new Promise((res,rej)=>{const L=new window.GLTFL.GLTFLoader();L.setMeshoptDecoder(window.MeshoptDecoder);L.parse(buf,'',g=>{
  const sc=g.scene;sc.updateMatrixWorld(true);const L0=sc.getObjectByName('LOD0')||sc.getObjectByName('CINE');for(const n of ['LOD1','LOD2']){const o=sc.getObjectByName(n);if(o)o.visible=false}
  const mo=JSON.parse(L0.userData.mounts||'{"aa":[],"ha":[]}');
  for(const [pn,k,ty] of [['AA25','aa',r=>r[5]!=='s'&&(r[5]!=='t'||!sc.getObjectByName('AA25t'))],['AA25s','aa',r=>r[5]==='s'],['AA25t','aa',r=>r[5]==='t'],['HA127','ha',r=>r[5]!=='o'||!sc.getObjectByName('HA127o')],['HA127o','ha',r=>r[5]==='o']]){const pr=sc.getObjectByName(pn);if(!pr)continue;pr.updateWorldMatrix(true,true);const list=mo[k].filter(ty);
    if(list.length)pr.traverse(m=>{if(!m.isMesh)return;const im=new THREE.InstancedMesh(m.geometry,m.material,list.length),m0=m.matrixWorld.clone(),q=new THREE.Quaternion(),M=new THREE.Matrix4();
      list.forEach((a,i)=>{q.setFromAxisAngle(new THREE.Vector3(0,1,0),a[3]);M.compose(new THREE.Vector3(a[0],a[1],a[2]),q,new THREE.Vector3(1,1,1)).multiply(m0);im.setMatrixAt(i,M)});L0.add(im)});pr.visible=false}
  const pl=sc.getObjectByName('planes');if(pl)pl.visible=PL;const grp=new THREE.Group();grp.add(sc);grp.userData.pl=pl;grp.userData.mats=[];grp.userData.guns=[];grp.userData.bags=[];sc.traverse(m=>{if(m.userData&&m.userData.gun)grp.userData.guns.push(m);if(m.isMesh){if(m.morphTargetDictionary&&m.morphTargetDictionary.el15!=null)grp.userData.bags.push(m);const ms=Array.isArray(m.material)?m.material:[m.material];ms.forEach(x=>{if(!grp.userData.mats.includes(x))grp.userData.mats.push(x)})}});
  grp.visible=false;S.add(grp);ships[key]=grp;res(grp)},rej)})}
function ghost(g,on){for(const m of g.userData.mats){m.transparent=on;m.opacity=on?.28:1;m.depthWrite=!on;m.needsUpdate=true}}
function setEl(e){EL=e;document.getElementById('elv').textContent=e+'°';for(const k in ships){const g=ships[k];for(const p of g.userData.guns)p.rotation.x=e*Math.PI/180;for(const b of g.userData.bags)bagW(b,e)}}
function setMode(m,d){if(m)mode=m;if(d!=null)det=d;document.querySelectorAll('[data-m]').forEach(b=>b.classList.toggle('on',b.dataset.m===mode));document.querySelectorAll('[data-d]').forEach(b=>b.classList.toggle('on',b.dataset.d===det));
  const o=ships['old'+det],n=ships['new'+det];for(const k in ships){ships[k].visible=false;ships[k].position.x=0;ghost(ships[k],false)}if(!o||!n)return;
  o.visible=mode!=='new';n.visible=mode!=='old';o.position.x=mode==='both'?-60:0;ghost(o,mode==='ghost');
  document.getElementById('note').innerHTML=(mode==='both'?'左（x −60 m）＝v0.36、右＝本輪。':mode==='ghost'?'實體＝本輪，半透明＝v0.36。':'')+(det==='c'?'（近景模型：遊戲 340 m 內與過場用）':'（遊戲 LOD0）')+
   (INFO.iou_new?'<br>側面 IoU（對 Alexpl 1945，遊戲 LOD0）：v0.36 '+INFO.iou_old.toFixed(3)+' → 本輪 '+INFO.iou_new.toFixed(3)+'；俯視 '+INFO.top_old.toFixed(3)+' → '+INFO.top_new.toFixed(3):'')+
   '<br>本輪：砲耳前移＋砲衣框頂回到砲管上緣上 0.4 m（高仰角由砲衣上段變形蓋住）、錨外伸姿態＋喇叭狀錨鏈孔外唇、艦艉（彈射器桁架與旋轉台、起重機格子吊臂、搬運軌道／轉車台／紅褐長條、繫纜樁、舵機室艙口、艦艉旗桿）、水上機另成節點、25 mm 防盾分竣工／舷側型與遮蔽甲板型（背高）、主桅兩支黑色斜桿（支柱）、探照燈防風圍、煙囪頂後部格柵。'}
document.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>setMode(b.dataset.m));document.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>setMode(null,b.dataset.d));
const V={side:[[420,22,-8],[0,14,-8],30],top:[[0.01,620,0],[0,0,0],30],bowF:[[0,12,-172],[0,3,-126],38],bow3:[[-21,3,-150],[-2,5.5,-121],50],bowD:[[-24,-6,-150],[-1,-2,-122],48],
  anc:[[-14,5.5,-133],[-5.6,8.2,-124.6],30],ancF:[[-2,7,-142],[-5.8,7.6,-125],16],st3:[[34,3,168],[0,8.5,112],32],cat:[[18.5,13,131],[8.5,8.8,114],44],u1:[[0,12.5,136],[0,18,60],28],mast:[[0,31,78],[0,33,33],30],aa:[[34,15.5,4],[16,10,17],44],bag:[[10.5,11.5,-66.5],[0,9.6,-55.5],42],bridge:[[-60,48,-75],[0,28,5],32]};
function view(v){const a=V[v];C.position.fromArray(a[0]);O.target.fromArray(a[1]);C.up.set(0,1,0);C.fov=a[2];C.updateProjectionMatrix();O.update();if(v==='bowD'){wl.visible=false;document.getElementById('cWL').checked=false}}
document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>view(b.dataset.v));
const op=document.getElementById('op');op.oninput=()=>{pSide.material.opacity=pPlan.material.opacity=op.value/100};
document.getElementById('el').oninput=e=>setEl(+e.target.value);
document.getElementById('cPl').onchange=e=>{PL=e.target.checked;for(const k in ships)if(ships[k].userData.pl)ships[k].userData.pl.visible=PL};document.getElementById('cSide').onchange=e=>pSide.visible=e.target.checked;document.getElementById('cPlan').onchange=e=>pPlan.visible=e.target.checked;document.getElementById('cWL').onchange=e=>wl.visible=e.target.checked;
addEventListener('resize',()=>{C.aspect=innerWidth/innerHeight;C.updateProjectionMatrix();R.setSize(innerWidth,innerHeight)});
Promise.all(['old0','new0','oldc','newc'].map(load)).then(()=>{document.getElementById('load').remove();setMode('new','0');view('side')}).catch(e=>{document.getElementById('load').textContent='載入失敗：'+e});
(function loop(){requestAnimationFrame(loop);O.update();R.render(S,C)})();
window.__V={ships,setMode,view,setEl,setPl:v=>{PL=v;for(const k in ships)if(ships[k].userData.pl)ships[k].userData.pl.visible=v},C,O,R,S,ready:()=>Object.keys(ships).length===4&&!document.getElementById('load')};
</script></body></html>'''
rep = {'__THREE__': three, '__BGU__': bgu, '__GLTF__': gltf, '__ORB__': orbit, '__MESH__': mesh, '__SIDE__': json.dumps(side), '__PLAN__': json.dumps(plan),
       '__CAM__': json.dumps(cam), '__INFO__': json.dumps(info), '__OLD0__': b64(GLBS['old0']), '__OLDC__': b64(GLBS['oldc']), '__NEW0__': b64(GLBS['new0']), '__NEWC__': b64(GLBS['newc'])}
for k, v in rep.items(): html = html.replace(k, v.replace('</script', '<\\/script'))
os.makedirs(os.path.dirname(OUT), exist_ok=True); open(OUT, 'w', encoding='utf-8').write(html)
print(OUT, round(os.path.getsize(OUT) / 1e6, 2), 'MB')
