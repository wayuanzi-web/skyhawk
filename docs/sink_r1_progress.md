# R1 進度（沉沒物理核心＋錄製＋剪輯＋導演）

分支 wip/sink-r1。中斷後從最後一個勾選項續做。

- [x] M0 介面文件 docs/sink_interface.md（給 R2）
- [x] M1 物理核心 tools/phys/yphys.js（Node 可跑；暖機後 11–28 µs/步，冷啟動首個情境 40–55 µs）
- [x] M2 離線情境 tools/phys/run_case.js＋out/phys/*.png（見下方結果）
- [x] M3 接上遊戲（tools/phys/sink_game.js＋embed.py → index.html SINK_PHYS 區塊；即時 3DOF、判定沉沒、sinkStart／ymMag／ymReset／updYM 包一層；updYM 唯一改動：大和 S.sph 時跳過舊進水公式）
- [x] M4 錄製 Worker（swiftshader 頁面約 3.4 s）＋分幀退回、剪輯（完整 63–100 s／精簡 25.5–34.7 s）、導演（8 種鏡頭）、模型庫 8 情境
- [x] M5 驗證 test/cine/phys.js（static／game／viewer 全過）、拼圖 out/film/<情境>_full|short.jpg（16 張）、回歸 golden／layout／home／ymtgt／mnx／yamato／sinkY ten 通過（mnx 先在 main 跑：通過）；viewer.js 修正後重跑中
- [x] M6 方法筆記 docs/method_sink_physics.md

## 決定
- 介面 v1：SPH（R1）／SINK_FX（R2），事件見介面文件。
- 物理核心決定（M1）：60 站（站界含預切面 −41.5、−31、−21、−11、+46）；43 艙＋UF／UA；箱形艙平面切解析體積與形心；滿艙且通海時傳遞海水壓力（深處隔艙壁 18 m 水頭破裂）；
  深水內爆（45 m）；反注水跳過有破口的艙；時間壓縮自適應 tc/(1+(ω/0.35°/s)²+(vy/0.6)²)，斷裂與鉸鏈期間 tc=1。
- 史實校正：cfRate 15、boilOut 0.5、inner 0.2、upA 0.3、leak 0.0005 → 12:51 傾 4.4°、反注水回 ~0、13:39 9.7°、13:44 1°、14:16 16.5°、14:17 22.5°、14:17 翻過 90°、131° 二番殉爆、斷於 −41.5／−11。
- 鐵達尼式（bow2）旋鈕：ua 1、bab 34、te 0.25、pitchQ 10、tearTrim 56、tear 40、magTilt 999 → 34° 起裂、38° 分段、56° 撕離、艉段落回約 10° 再翹到 ~90°。
- 遊戲端：tcGame 30；遊戲中魚叉＝水線下破口（torpA 7、y −3）；5–6 發單舷 → 約 100 s 內判定沉沒（甲板沒入＋≥15 kt 持續 3 s、或翻過 35°、或船體裂）。
- 修改 index.html 方式：只跑 python3 tools/phys/embed.py（把 yphys.js 原文與 sink_game.js 放進 SINK_PHYS 區塊）。
- 測試改動（寫明）：test/sinkY.js（物理路徑：P.mode='phys'、觸發上限 6000 步、拖曳比對 SPH.bodies、鏡頭名）、test/viewer.js（等錄製完成、鏡頭名、P.magF）。
- 效能（Node，暖機後）：hist 22、bow2 28、stern2 27、one 30、keel1 18、keel2 11、light 18、mag2 16 µs/步；8 情境平均約 26 µs（冷啟動第一個情境 50–60 µs）。

## 結果（2026-12-16）
| 情境 | 錄製 | 完整版 | 精簡版 | 重點 |
|---|---|---|---|---|
| hist 史實 | 199 s | 100 s | 34.5 s | 12:51 傾 4.4°→反注水回正、13:39 9.7°、13:44 1°、14:16 16°、14:17 22°、約 14:17–14:18 翻過 90°（史實 14:23）、131° 二番殉爆、斷於 −41.5／−11、艉段倒扣 |
| bow2 艏兩舷 | 196 s | 100 s | 34.5 s | 縱傾 34° 起裂、38° 分段、56° 撕離（z +12.75 自由切）、艉段落回約 10° 再翹到 ~90° |
| stern2 艉兩舷 | 173 s | 100 s | 34.5 s | 艉沉（縱傾 −25°）後側翻、二番殉爆 |
| one 單舷 9 雷 | 137 s | 100 s | 34.5 s | 64 s 翻過 90°（史實 140 s） |
| keel1 | 70 s | 63.7 s | 25.5 s | 起裂於 −11 → 4 s 後停止（只裂） |
| keel2 | 200 s | 100 s | 29.8 s | 第二發後分段 −11（B3\|C）、撕離、V 字 |
| light 輕傷 | 75 s | 64 s | 34.7 s | 最大 7°、進水 9.7 kt、不沉 |
| mag2 二番直擊 | 200 s | 100 s | 25.5 s | 1.5 s 殉爆，斷於 −41.5／−11，B 段碎成 3 塊，二番砲塔拋飛 |
