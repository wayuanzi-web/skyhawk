// 階段 3：試套 out/index_ha_open.diff（露天型 12.7 cm 高角砲）的頁面 index_haopen.html：檢查實例數、擊毀、近景切換，拍 C3 對照。用法：node test/cine/haopen3.js out/haopen
const {open}=require('../lib');const path=require('path'),fs=require('fs');const {save}=require('./boot');
const OUT=process.argv[2]||'out/haopen';fs.mkdirSync(OUT,{recursive:true});
(async()=>{const {b,p,errs}=await open({viewport:{width:1280,height:720},deviceScaleFactor:1},'index_haopen.html');
await p.waitForFunction(()=>window.__G&&__G.PARTS&&__G.YM.bb.lods,null,{timeout:180000});await p.addScriptTag({path:path.join(__dirname,'cinelib.js')});
await p.evaluate(()=>{const G=__G;G.setLook(2);G.start('yamato');G.M.paused=true});await p.waitForFunction(()=>__G.YM.bb.cineOK,null,{timeout:180000}).catch(()=>console.log('近景沒載入'));
const r=await p.evaluate(()=>{const S=__G.YM.bb;return {ha:S.ha.length,open:S.ha.filter(h=>h.o).length,ims:S.inst.ha.length,imsO:S.inst.ha.filter(i=>i.userData.o).length,cineO:S.inst.ha.filter(i=>i.userData.o&&i.userData.cine).length}});console.log('實例',JSON.stringify(r));
const cfg=JSON.parse(fs.readFileSync('tools/cine/shots3.json','utf8'));const s=cfg.shots.find(x=>x.id==='C3');
const img=await p.evaluate(s=>{const C=__CINE,G=__G,S=G.YM.bb;C.setFrame(S);C.freeze({playerAt:C.toW(s.p).add(new G.THREE.Vector3(0,2500,0))});C.setCam(s);G.updWorld(1e-5);C.setLod('cine',60);return C.beauty(1280,720)},s);save(img,OUT+'/C3_haopen.png');
const k=await p.evaluate(()=>{const S=__G.YM.bb,i=S.ha.findIndex(h=>h.o);__G.ymKillMount?__G.ymKillMount(S,'ha',i):(S.ha[i].alive=false);return {i,alive:S.ha[i].alive}});console.log('擊毀一座露天型',JSON.stringify(k));
console.log(errs.length?'錯誤：'+errs.slice(0,5).join(' | '):'no errors');await b.close()})();
