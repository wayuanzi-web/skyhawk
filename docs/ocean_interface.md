# 海水互動＋沉沒特效 介面（R2）

版本 1（2026-12-16）。R2 擁有 index.html 的 `/*==OCEAN_SIM_BEGIN==*/ … /*==OCEAN_SIM_END==*/` 區塊（插在「主迴圈」註解之前）與主迴圈裡的一行 `OCEAN.frame(rdt);`。
區塊的原始碼在 `tools/ocean/p1_core.js`（OCW、GPU 資源、粒子、貼花、步進）、`p2_water.js`（水面動作、剛體與水線、開關）、`p3_drive.js`（事件、錄製播放、SINK_FX）、`p4_skfx.js`（沉沒特效）；
**修改方式：改這四個檔後跑 `python3 tools/ocean/inject.py`**（`--check` 檢查 index.html 是否同步；做法同 R1 的 tools/phys/embed.py）。
區塊只讀遊戲既有的全域（THREE、scene、renderer、cam、LOOK、SEAU、SEAW、CINE、SUND、SPL、SINKCIN、M、VW、ydk、`window.__SEA`），不改任何既有函式。
對 R1 的介面依 `docs/sink_interface.md` v2；本文件說明 R2 這一側提供什麼、R1 傳進來的資料怎麼被用。

## 全域物件
| 名稱 | 內容 |
|---|---|
| `OCW` | 決定性的解析波（純計算、無 three；`OCW_make.toString()` 可放進 Worker） |
| `OCEAN`（＝`window.__OCEAN`） | GPU 波動方程互動水面、水花／火煙粒子、貼花、錄製播放 |
| `SKFX`（＝`window.__SKFX`） | 沉沒特效：殉爆、命中、斷裂、水幕、蒸汽 |
| `window.SINK_FX` | 給 R1 的接口：`ev(e,ctx)`、`frame(ctx,t,dt)`、`reset()`、`waterH(x,z,t)` |

沒有沉沒時 `OCEAN.on===false`：`OCEAN.frame()` 第一行就返回，GPU 資源（貼圖、補片、粒子、著色器）要到第一次 `begin()` 才建立。

## OCW（解析波）
```js
OCW.add({t,x,z,amp,R[,lam,tau]})   // 登記一個環狀波（深水色散、群速＝相速一半、高斯波包、1/√r）
OCW.rings(x,z,t)                    // 所有環在 (x,z)、時刻 t 的高度和
OCW.swell(x,z,ts[,f])               // 遊戲海面四道湧浪（同著色器 SEAW）；ts＝SEAU.uT、f＝浪高倍率（預設 0.3＝過場）
OCW.waterH(x,z,t[,ts])              // rings＋（給 ts 時）swell
OCW.reset(); OCW.list; OCW.setHt(v)
```
R1 的物理錄製用自己內建的環（介面文件 §五），不需要呼叫 OCW；OCW 留給主執行緒的 `OCEAN.waterHeight` 與想在 Worker 裡用同一套波的人。

## OCEAN
```js
OCEAN.begin({x,z})        // 啟用（第一次會建資源）；x,z＝補片中心（可省，之後自動跟隨）
OCEAN.end()               // 關閉並隱藏（資源保留）
OCEAN.reset(seed)         // 清空所有狀態（模擬貼圖、粒子、貼花、排程、事件去重、亂數種子）
OCEAN.frame(rdt)          // 主迴圈每幀一次。這一幀沒有人 drive 時自己用畫面時間推進（沉沒過場用 SINKCIN.cdt）；90 秒沒事且沒有剛體就自動 end()
OCEAN.drive(rec,t,dt,opt) // 自己播 R1 格式的錄製：t＝錄製時間。時間倒退或跳超過 2.5 秒＝自動清空＋補算重放（往前 30 秒內＝從現況快轉）；回傳當下的 ctx
OCEAN.onEvent(e[,ctx])    // 一次性事件（格式同 R1 的 rec.ev；p 為世界座標）。只做「水」的反應；連火煙一起要用 OCEAN.dispatch(e,ctx)
OCEAN.dispatch(e,ctx)     // 水＋SKFX；同一事件（type、t、b、id、z、lp 相同）只會生效一次
OCEAN.addBody(id,{dk,T,z0,z1[,n,kind,name]})   // 通用剛體（不靠 R1）：dk＝甲板表（同 S.dk）、T 吃水、z 範圍；每約 4.4 m 一站
OCEAN.setBody(id,Matrix4) // 船座標→世界；之後每步自己算各站沒入面積、水線交點、速度 → 波源與水線特效
OCEAN.removeBody(id)
OCEAN.waterHeight(x,z[,t]) // CPU 端水面高＝OCW 環狀波＋湧浪（不讀回 GPU；和畫面上的模擬波差在近場細節）
OCEAN.waterNormal(x,z,out)
OCEAN.follow(mesh[,seg])   // 把既有的 2×2 水平方片貼花（MeshBasicMaterial）改成跟著波面起伏（begin 時已自動套到舊水花的泡沫圈 SPL[i].fo）
OCEAN.T / on / tier / stat / K / TIERS / force
```
- `OCEAN.K` 旋鈕：`sprayN`（水花數量 0.7）、`splashScale`（水花尺寸 1.4）、`srcGain`（排水波源倍率 3.4；1＝物理量）、`sideGain`（舷側偶極 14）、`farBoost／farBoostH`（遠處斜率／高度顯示加強 3／1.5；加強後超過 2.5 m 的部分柔性限幅、極限約 5 m）、`c1/c2`（兩頻帶波速 14／6.5 m/s）、`d1/d2`（阻尼）、`visc`（速度擴散 2.5 m²/s）、`fdif`（泡沫擴散）、`foamGain`、`preWin`（補算視窗 45 s）、`preH`（補算步長 1/6 s）。
- `OCEAN.force=0/1/2` 強制分級（測試用；−1＝跟 LOOK.q）。
- `OCEAN.stat`：`steps`、`splats`、`spr`、`fxp`、`dec`、`js`（JS 毫秒累計）、`ms`（模擬繪製呼叫毫秒累計；`OCEAN.sync=new Uint16Array(4)` 時每步讀回 1 像素等 GPU 做完）。

### 直接呼叫的水面動作 `OCEAN.fx`（世界座標；可在任何時候呼叫，下一步生效）
| 函式 | 用途 |
|---|---|
| `crown(x,z,r,v,{noJet,n})` | 物體入水：冠狀水花＋空腔（墨西哥帽位移）＋ 2.5√(r/g) 後 Worthington 射流＋環狀波列＋泡沫圈 |
| `jet(x,z,r,H)` | Worthington 射流 |
| `column(x,z,r,H,{alb,n,delay})` | 爆炸水柱（頂端留霧、塌下成基浪） |
| `surge(x,z,r0,r1,n)` | 基浪霧環 |
| `wall(ax,az,bx,bz,H,side,{n})` | 沿線段的水牆（side 1／−1／0 兩側） |
| `blastWater(x,z,E,{noCol,alb,n})` | 爆炸水面序列：閃白環→水丘→水柱→基浪→巨浪環；E 魚雷≈1、殉爆 8–24 |
| `suction(x,z,r,dur,str)`、`bubbles(x,z,r,pw)` | 局部吸入漩渦與回湧、冒泡 |
| `airJet(pos,dir,pw,dur)`、`jetStep`、`drainStep` | 噴氣、瀉水 |
| `oilLeak(x,z,r,dur,rate)`、`oilAdd`、`foamAdd(x,z,r,amt,ae)` | 油膜、泡沫／氣泡 |
| `pulse(x,z,r,dh,hat)`、`osc(x,z,r,amp,per,tau,delay)` | 水面位移脈衝、環狀波列（交替的墨西哥帽） |
| `spray(...)`、`mist(...)`、`debrisRain(x,z,r,n,t0,t1,sz)` | 單顆水花／霧、碎片落海 |

### SKFX（火、煙、蒸汽；世界座標）
`boomFx(x,y,z,r,{n,noSpark})` 一般爆炸、`magFx(e)` 彈藥庫殉爆、`hitFx(e)` 命中、`fireAt(lp,size,dur)` 釘在船座標的持續火災（沒入水中熄滅冒汽）、
`steamVent(lp,pw,dur)` 蒸汽、`flash(k,dur)` 全螢幕閃光、`fire／smoke／steam／spark(...)` 單顆粒子、`flow(a,b,dir,L,k)` 一道水幕。
`cloudTop([t])` 蕈狀雲雲頂高度（公尺；沒有殉爆回傳 0；`cloudTop.x／z`＝該雲的位置）——**給導演鏡頭跟拍**：雲在錄製時間 3 秒約 0.8 km、12 秒約 1.4 km、40 秒約 2.6 km，
慢動作時上升得更慢；鏡頭若照固定時間表往上搖（例如 6 秒內看向 1400 m）會只拍到天空，建議視線高度取 `cloudTop()*0.55`、視角涵蓋海面到雲頂。

## window.SINK_FX（R1 呼叫）
```js
SINK_FX.reset()            // 清空；下一次 ev()／frame() 會先「補算」（見下）
SINK_FX.ev(e,ctx)          // 一次性事件（R1 已把 e.p／e.v 換成世界座標）
SINK_FX.frame(ctx,t,dt)    // 每幀；用的是 t（錄製時間）與自己上一次的時間差，不依賴 dt 的正確性
SINK_FX.waterH(x,z,t)      // ＝OCEAN.waterHeight
```
R2 從 ctx 讀：`rec`、`t`、`dt`、`scrub`、`bodies[]`（`id`、`kind`、`z0`、`z1`、`M`、`alive`）、`surf`（NS×8）、`NS`、`stZ`、`stDz`、`ctr`。
剛體速度由連續兩幀的 `M` 差分取得（不用 `v／w／cg`）。

**補算（往回拖一致性）**：R1 只重放目標前 8 秒，但泡沫、氣泡、油膜的壽命是幾十秒到幾分鐘。`reset()` 之後的第一次呼叫，R2 會用 `ctx.rec` 自己從 `t−45 s` 以 1/6 s 的步長把模擬跑到 `ctx.t−ctx.dt`
（只跑波源與持續性狀態，不產生粒子；更早的事件只留下油膜、已沒入旗標、斷面與破口登記），再接 R1 的重放。跳剪（一幀前進超過 2.5 秒）同樣用錄製快轉過去。
- 錄製在物理座標：R2 用 `ctx.bodies[0].M × inverse(YPH.sample(rec,id,t))` 反推 base，補算時自己把剛體、水線點、事件換到世界座標。
- R1 傳進來的事件是副本：R2 以內容（type、t、b、id、z、lp）去重，補算與 R1 重放重疊的事件不會做兩次。
- `rec.P`（v2）沒有 `YPH.sample` 時 R2 也能自己組矩陣（需要 `rec.bodies[j].gc`）；`rec.M`（16 個 float、逐元素內插）仍支援（測試用）。

### 事件 → 反應
| type | 水（OCEAN） | 火煙（SKFX） |
|---|---|---|
| `hit` torp／水線下 | 爆炸水面序列（水柱、基浪、環狀波） | 小火球、黑煙；登記破口（之後在水線附近畫灌水水幕） |
| `hit` bomb／hpn／agm | 水線附近才有小冠狀水花 | 爆炸、火星、持續火災 `fireAt`（沒入即熄） |
| `hit` near | 近失彈水柱 | — |
| `keelBlast` | 兩舷水柱＋水丘，t+T 氣泡脈動再湧一次 | 微閃光 |
| `airJet` | 破口在水上：噴氣水霧（跟著船走）；在水下：水面冒泡 | — |
| `drain` | 破口高於海面時往外瀉水＋落點泡沫 | — |
| `bulkhead` | 冒泡 | — |
| `crackStart` | 起裂站兩舷水線噴水、泡沫 | 甲板裂縫火星、灰煙（2.6 s） |
| `split` | 斷口泡沫、位移脈衝、兩舷水柱、小碎片落海 | 斷口爆燃、蒸汽、火星；登記斷面（之後畫斷口水幕） |
| `breakDone` | 斷口水牆、環狀波、碎片落海 | 小爆炸 |
| `mag` | 大號爆炸水面序列、巨浪環、碎片落海（火雨水花）、油 | 裂縫閃光→閃白＋火球→黑煙球→蕈狀雲（柱＋帽）→衝擊波環→帶煙尾碎片→二次爆炸 |
| `turretOff` | —（落水時靠 `splash`） | 爆炸＋跟著砲塔剛體的火／煙尾 9 s |
| `bridgeOff`／`funnelOff` | 冠狀水花 | 煙／蒸汽 |
| `splash` | 冠狀水花＋射流（r、v） | — |
| `impact` | 有剛體 b：沿它兩舷水線的水牆＋大環狀波；否則大號冠狀水花 | — |
| `deckEdge` | 該站該舷之後算「甲板浪」（泡沫加倍、水花往艦內捲） | — |
| `capsize` | 沿艦長冒泡 | — |
| `submerged` | 吸入漩渦→回湧→26 s 斷續冒泡→油膜 70 s | — |
| `bottom` | 9 s 後水面湧起一團氣泡與油 | — |
| `steam`（R2 擴充，可缺）`{lp,pw,dur}` | — | 蒸汽 |
| `vertical`、`lightsOut`、`crackArrest` | — | — |

不靠事件、由剛體運動自己產生的：每站排水波源（`dAdt×stDz`，分在兩舷水線外側）、舷側偶極（船殼側向／上下速度）、水線泡沫與氣泡、舷側噴霧（船殼壓進水）、出水瀉水（船殼離水）、
斷面與破口的水幕、鍋爐艙進水蒸汽（`rec.fl`＋`rec.comp` 名稱以 BOP／BIP／BIS／BOS 開頭的艙：合計 >250 t 第一次、>2500 t 第二次）。

### 給 R1 的備註
- 艙內水面（`ymWreckWater`）由 R1 的 pose 處理，R2 不重複做。
- 假如之後想在非過場的即時物理（`SPH.live`）也有水線波源：`OCEAN.addBody／setBody` 或直接 `OCEAN.begin()` 後每幀餵 `SINK_FX.frame` 同格式的 ctx 即可（目前沒接，維持一般遊戲零成本）。
- R2 的測試播放器 `test/cine/oceanlib.js` 的 `L.mkRec` 會產生 rec v1（`rec.M`）格式的假錄製，可當介面範例。

## 分級
| 畫質 | 模擬網格 | 補片 | 水花／火煙／貼花容量 | 備註 |
|---|---|---|---|---|
| 精緻（LOOK.q=2） | 256²、格距 4.5 m、1152 m | 256×256 格 | 4096／1600／110 | |
| 標準（1） | 128²、格距 8 m、1024 m | 128×128 格 | 2600／1000／110 | |
| 省電（0） | 無 | 無（原海面不變） | 1200／500／160 | 泡沫、油、漩渦、衝擊波環用貼花；沒有波面位移 |
不支援浮點繪製目標（`EXT_color_buffer_float／half_float`）時自動當成省電。畫質中途改變會重建資源（狀態清空）。

## 測試
```
node test/cine/ocean.js out/ocean [titanic capsize]   # Q=0/1/2、ONLY=格序號；假軌跡＋假事件，不需要 R1
python3 tools/ocean/sheet.py out/ocean 3              # 拼圖 out/ocean/<情境>_sheet.jpg
node test/cine/ocean_perf.js                          # out/ocean/perf.json
node test/cine/ocean_r1.js out/ocean/r1 ten           # 合併 R1 之後：在 R1 的物理錄製與導演鏡頭下取樣截圖（沒有 SINK_PHYS 區塊會自動略過）
bash tools/ocean/regress.sh                           # golden、layout、home、yamato、sinkY ten、sinkY flow
```
