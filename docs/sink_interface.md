# 沉沒物理 ↔ 海水特效 介面（R1 → R2）

版本 2（2026-12-16，R1 實作後；與 v1 差異見文末）。R1 擁有 `/*==SINK_PHYS_BEGIN==*/…/*==SINK_PHYS_END==*/` 區塊與 `tools/phys/yphys.js`；
R2 擁有 `/*==OCEAN_SIM_BEGIN==*/…/*==OCEAN_SIM_END==*/` 區塊。雙方只透過本文件的物件溝通，合併時不必互改程式。
有變動只會「加欄位」，不改既有欄位意義；改版會在文末變更紀錄寫明。

## 座標與單位
- 世界：Three.js 世界座標（y 上，海面 y=0，公尺、秒、公噸、m³）。
- 船座標（ship coords）：x 右舷、y 離設計水線高、z 往艦艉為正，原點在艦舯水線（同 tools/yamato.json、yamato_wreck.glb 各段原點）。
- 矩陣：`M` 為 4×4、column-major（同 `THREE.Matrix4.elements`），把**船座標**直接映到世界；殘骸各段節點原點都在船座標原點，可直接 `node.matrix.fromArray(M)`。

## 一、R1 提供（遊戲端全域 `SPH`，SINK_PHYS 區塊）
```js
SPH.active        // bool：物理沉沒過場正在播（SINKCIN 播的是物理錄製）
SPH.rec           // 目前錄製（見「三、錄製格式」），沒有時 null
SPH.t             // 目前錄製時間（秒，物理真實時間；剪輯快轉／慢動作只改它前進的速度）
SPH.bodies()      // → Body[]（目前 t 的剛體；陣列與物件重用，不要保存參考到下一幀）
SPH.surf()        // → Float32Array(NS*8)：每站水線資料（下表）；= YPH.surf(rec,t,out)
SPH.NS            // 站數 60
SPH.stZ           // Float32Array(NS)：各站船座標 z（站中心）；SPH.stDz 各站寬（m）
SPH.waterH(x,z)   // 物理用的水面高（解析環狀波，決定性）；見「四、waterH 掛勾」
SPH.hull          // 艦體資料：{L:263,B:38.9,T:10.4,D:18.915, hb(z,y)→半寬, deck(z)→舷側甲板高, keel(z)}
```
### Body（剛體）
| 欄位 | 意義 |
|---|---|
| `id` | 整數，錄製內固定 |
| `name` | `'hull'`（未斷）、`'A'`、`'B1'`、`'B2'`、`'B3'`、`'C'`、`'D'`、`'BC'`…（多段合在一起時用段名串接，如 `'B1B2B3CD'`）、`'cut'`（非預切面斷開的兩截：`'fore'`／`'aft'`）、砲塔 `'T1'`…`'S2'` |
| `kind` | `'hull'`／`'seg'`／`'turret'` |
| `segs` | 屬於此剛體的殘骸段名陣列（例 `['C','D']`）；`'hull'` 時為全部 |
| `z0,z1` | 此剛體的船座標 z 範圍 |
| `M` | `THREE.Matrix4`：船座標→世界 |
| `cg` | `THREE.Vector3` 世界重心 |
| `v` | `THREE.Vector3` 重心速度（世界，m/s） |
| `w` | `THREE.Vector3` 角速度（世界，rad/s） |
| `V` | 排水體積（m³，水線下外殼體積） |
| `dVdt` | 排水體積變化率（m³/s；正＝更多船體沒入，推開水） |
| `sub` | 沒入比例 0–1 |
| `alive` | false＝已沉到海底／移出（之後不再更新） |

### 每站水線 `SPH.surf()`（stride 8，第 i 站在 `i*8`）
`[xa, ya, za, xb, yb, zb, A, dAdt]`
- a／b＝此站剖面與水面的兩個交點（世界座標；a 在船的左舷側、b 右舷側）。剖面整個在水上或水下時 `xa=NaN`。
- `A`＝此站剖面沒入面積（m²），`dAdt`＝其變化率（m²/s）。**波源強度 ≈ `dAdt*SPH.stDz[i]`（m³/s）**，作用在 a、b 連線上。
- 斷裂後每站屬於其所在剛體，資料照樣給。

## 二、R2 提供（OCEAN_SIM 區塊，全域 `SINK_FX`，可缺）
```js
window.SINK_FX={
  ev(e,ctx){},            // 一次性事件（播放經過 e.t 時呼叫一次；往回拖時先 reset() 再以 ctx.scrub=true 依序重放到目標時刻）
  frame(ctx,t,dt){},      // 每幀（剛體已擺好之後）；dt＝這幀錄製時間前進量（慢動作時小、快轉時大；跳剪時 ctx.cut=true）
  reset(){},              // 清空所有海水／特效狀態（往回拖、跳過、結束、重播）
  waterH:null,            // 可選：(x,z,t)=>海面高；給了就在主執行緒播放時讓相機／漂浮物用；物理錄製不用它（見四）
};
```
ctx（每次呼叫同一個物件，欄位每幀更新）：
```js
{S, rec, t, dt, speed /*錄製秒／畫面秒*/, cut /*本幀是跳剪*/, scrub /*重放中（不要畫、可省略昂貴粒子）*/,
 bodies /*Body[]*/, surf /*Float32Array*/, NS, stZ, stDz, tf /*進水時鐘（秒，史實換算用）*/, q /*畫質 0/1/2*/,
 ctr /*THREE.Vector3：鏡頭關注中心（艦在海面的投影）*/, lights /*1 有電、0 停電*/}
```
- R1 呼叫順序：`reset()`（開始時、往回拖時）→ 每幀：擺剛體 → 依序 `ev()` → `frame()`。
- **物理世界 → 遊戲世界**：錄製存的是物理世界（開始時的船座標）；R1 給 R2 的 `e.p`、`e.v`、`SPH.bodies()`、`SPH.surf()` **都已換成遊戲世界座標**（base＝T(開始位置)·Ry(開始航向)）。
- `ctx.t`＝錄製時間（物理秒），`ctx.dt`＝這幀錄製時間前進量（快轉時大、慢動作時小、跳剪那幀為 0 且 `ctx.cut=true`）。
- R1 不呼叫 boom／splash／puff 等舊特效（除非 `SINK_FX` 不存在，才退回簡易版）。

## 三、錄製格式（rec）
```js
rec={ver:1, seed, case /*情境名*/, dt:0.1, n /*影格數*/, dur, NS, nb /*剛體數（含砲塔）*/, nbMax /*陣列跨距*/,
  bodies:[{id,name,kind,segs,z0,z1,gc /*重心（船座標）*/,t0 /*出現時刻*/,t1 /*消失時刻，-1＝到最後*/}],
  P:Float32Array(n*nbMax*7)  /*每影格每剛體 [重心 x,y,z, 四元數 x,y,z,w]（物理世界）；用 YPH.sample 取矩陣*/,
  K:Float32Array(n*nbMax*8)  /*[vx,vy,vz,wx,wy,wz,V,dVdt]（物理世界）*/,
  W:Float32Array(n*NS*8)   /*每站水線（同 surf 布局）*/,
  G:Float32Array(n*6)      /*[roll°,pitch°,draft(m),floodT(t),tf(s),lights]（主體／艦艏段）*/,
  ev:[{t,type,...}]        /*事件（時間排序）*/,
  fl:Float32Array(n*NC)    /*各艙進水量（t），NC＝艙數；NCnames 在 rec.comp*/ }
YPH.sample(rec,id,t,outMatrix16)   // 內插矩陣（位置線性＋四元數 nlerp），船座標→物理世界
YPH.kin(rec,id,t,out8)             // 內插 [v,w,V,dVdt]
YPH.glob(rec,t,out6)               // 內插 [橫傾°,縱傾°,下沉,進水 t,進水時鐘 s,電力 0/1]
YPH.alive(rec,id,t)                // 剛體 id 在 t 是否存在
YPH.surf(rec,t,out)                // 內插每站水線
```
同 seed、同命中＝逐位元相同（決定性）；Worker 與主執行緒用同一份程式字串（tools/phys/yphys.js）。

## 四、事件（`rec.ev`，播放時傳給 `SINK_FX.ev`）
共同欄位：`{t /*錄製秒*/, type, b /*剛體 id，可缺*/, p:[x,y,z] /*世界*/, lp:[x,y,z] /*船座標，可缺*/}`
| type | 額外欄位 | 何時 |
|---|---|---|
| `hit` | `w`（`'torp'`魚雷、`'bomb'`、`'hpn'`魚叉、`'agm'`對地飛彈、`'near'`近失彈）, `side`(-1 左/1 右/0), `below`(水線下), `r`(破口半徑 m), `E`(相對能量 0.2–3) | 武器命中成為破口 |
| `keelBlast` | `Q`(TNT kg), `T`(氣泡週期 s), `depth` | 龍骨下水中爆炸（含氣泡脈動，第二次脈動 t+T） |
| `airJet` | `rate`(m³/s), `comp`(艙名), `dur` | 被困空氣從破口／通風口噴出 |
| `drain` | `rate`(m³/s), `comp` | 破口高於海面時艙內水往外瀉 |
| `bulkhead` | `a`,`b`(艙名), `z` | 隔艙壁破裂 |
| `crackStart` | `z`, `ratio`(彎矩/極限) | 船體梁起裂（底部先破） |
| `crackArrest` | `z` | 裂縫停止擴展 |
| `split` | `z`, `cut`(`'A|B1'`/`'B3|C'`/`'C|D'`/`'free'`), `a`,`b`(剛體 id) | 分段（仍以鉸鏈相連） |
| `breakDone` | `z`, `a`,`b` | 撕離（鉸鏈斷開） |
| `mag` | `id`(`'M1'`/`'M2'`/`'M3'`), `yield`(TNT t), `cause`(`'fire'`/`'flood'`/`'tilt'`/`'direct'`) | 彈藥庫殉爆 |
| `turretOff` | `id`(`'T1'`…`'S2'`), `v`(拋出初速 [x,y,z]) | 砲塔脫落／拋飛（之後是一個 kind='turret' 的剛體） |
| `bridgeOff` / `funnelOff` | `v` | 艦橋／煙囪入水折斷 |
| `splash` | `r`(m), `v`(入水速度 m/s), `m`(t) | 物體落水（碎片、砲塔、艉段落回） |
| `impact` | 同 splash，`big:1` | 大質量入水（艉段落回水牆、艦艏段拍水） |
| `deckEdge` | `side`, `z` | 甲板邊緣首次沒入 |
| `capsize` | `roll` | 橫傾越過 90° |
| `vertical` | `pitch` | 縱傾越過 70°（近垂直） |
| `submerged` | `r`(吸入半徑估計) | 剛體完全沒入（吸入、漩渦、氣泡） |
| `bottom` | `v` | 剛體觸及海底（-340 m） |
| `lightsOut` | `cause` | 停電（R1 會呼叫 `ymLamp(0)`；往回拖時 R1 負責恢復） |

## 五、waterH 掛勾（物理浮力用）
物理核心內建決定性的解析環狀波：`hit`、`keelBlast`、`mag`、`impact` 事件會登記一個環（`{x,z,t0,amp,k}`），
`waterH(x,z)=Σ amp·e^{-r/λ}·sin(k r − ω τ)·包絡`。R2 若要讓視覺海面與物理一致，可在 `frame()` 讀 `SPH.rings`（同一份環）疊到 GPU 網格上，或自行加更細的波；
物理錄製（Worker）只用內建的環，不呼叫 R2 函式。

## 六、播放流程（R1 SINKCIN 包一層）
開始 → 錄製（Worker，失敗退回主執行緒分幀）→ 剪輯（時間軸：慢段快轉／跳剪、關鍵事件 0.4–0.5 倍）→ 播放。
拖時間軸：R1 呼叫 `SINK_FX.reset()`，再從目標時刻前 8 秒（或上一個跳剪點）以 `scrub=true` 重放 `ev`／`frame`。

## 變更紀錄
- v1（2026-12-16）：初版。
- v2（2026-12-16）：rec.M 改為 rec.P（位置＋四元數 7 個 float，YPH.sample 組矩陣）；加 YPH.kin／glob／alive；
  事件與 bodies／surf 交給 R2 時已是遊戲世界座標；字幕由 R1 畫（#sphCap）；遊戲中 SPH.live＝即時 3DOF 物理（R2 可讀 SPH.live.SF 做非過場時的水線波源，可缺）。
