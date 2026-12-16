# R1 進度（沉沒物理核心＋錄製＋剪輯＋導演）

分支 wip/sink-r1。中斷後從最後一個勾選項續做。

- [x] M0 介面文件 docs/sink_interface.md（給 R2）
- [ ] M1 物理核心 tools/phys/yphys.js（Node 可跑、效能）
- [ ] M2 離線情境 tools/phys/run_case.js＋out/phys/*.png 對上目標
- [ ] M3 接上遊戲（SINK_PHYS 區塊、命中→破口、sinkStart 相容、殉爆換殘骸、停電）
- [ ] M4 錄製 Worker＋剪輯時間軸＋導演鏡頭、模型庫選單
- [ ] M5 驗證 test/cine/phys.js、拼圖 out/film/、回歸
- [ ] M6 方法筆記 docs/method_sink_physics.md

## 決定
- 介面 v1：SPH（R1）／SINK_FX（R2），事件見介面文件。
