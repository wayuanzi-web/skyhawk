// 怒海雄鷹 離線快取（v0.57）。頁面＝先連網、4 秒沒回就用存檔；模型與程式庫＝先用存檔（網址帶內容雜湊，換版會抓新的、刪舊的）
// 出問題時：網址加 ?nosw=1 會移除這支程式與快取
const C='skyhawk-1',BASE=['./','manifest.webmanifest','icons/icon-192.png','vendor/fonts/black-ops-one.woff2','vendor/three-r160/three.module.min.js','vendor/three-r160/jsm/loaders/GLTFLoader.js','vendor/three-r160/jsm/libs/meshopt_decoder.module.js','vendor/three-r160/jsm/utils/BufferGeometryUtils.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(BASE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('skyhawk-')&&n!==C).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
const put=async(k,r)=>{try{const c=await caches.open(C);await c.put(k,r)}catch(e){}};
async function page(req){const net=fetch(req,{cache:'no-cache'}).then(async r=>{if(r.ok)await put('./',r.clone());return r}),old=()=>caches.open(C).then(c=>c.match('./'));
  try{const r=await Promise.race([net,new Promise((_,no)=>setTimeout(()=>no(new Error('slow')),4000))]);if(r.ok)return r;return(await old())||r}
  catch(e){const h=await old();if(h){net.catch(()=>{});return h}return net}}
async function file(req,u,e){const c=await caches.open(C),h=await c.match(req);if(h)return h;const r=await fetch(req);
  if(r.status===200){const k=r.clone();e.waitUntil((async()=>{await put(req,k);for(const q of await c.keys()){const v=new URL(q.url);if(v.pathname===u.pathname&&v.search!==u.search)await c.delete(q)}})())}return r}
self.addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url),root=new URL('./',self.location).pathname;if(q.method!=='GET'||u.origin!==self.location.origin||!u.pathname.startsWith(root))return;const p=u.pathname.slice(root.length);
  if(q.mode==='navigate'){if(p===''||p==='index.html')e.respondWith(page(q));return}
  if(/^(vendor|icons)\//.test(p)||p==='manifest.webmanifest'||(/^(assets|sub)\//.test(p)&&u.searchParams.has('v')))e.respondWith(file(q,u,e))});
