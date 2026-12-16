# R2 進度（海水反應＋沉沒特效）— 分支 wip/sink-r2

## 里程碑
- [x] M1 海水核心：OCW 解析波、GPU 波動方程網格（256²／128²）、補片＋模板剔除、排水波源（每站 dA/dt＋舷側偶極）、instanced 水花粒子、泡沫／油／氣泡通道、跟波面的貼花、rec 播放（drive／SINK_FX）、往回拖補算
- [x] M2 沉沒特效 SKFX：殉爆分段、命中火煙、斷口／破洞水幕、鍋爐蒸汽、砲塔煙尾、持續火災
- [x] M3 分級（精緻／標準／省電）與量測 out/ocean/perf.json；回歸（golden、layout、home、yamato、sinkY ten、sinkY flow）全過、頁面錯誤 0
- [x] M4 與 R1 對齊：介面 v2（rec.P、物理座標 → 用 ctx.bodies 反推 base、事件副本以內容去重）；合併 R1 分支後實跑史實情境（test/cine/ocean_r1.js）頁面錯誤 0
- [x] M5 文件：docs/ocean_interface.md、docs/method_ocean.md

## 開發方式
- 區塊原始碼 tools/ocean/p1–p4*.js → `python3 tools/ocean/inject.py` 注入 index.html（`--check` 檢查同步）。
- 測試：`node test/cine/ocean.js out/ocean`、`python3 tools/ocean/sheet.py out/ocean 3`、`node test/cine/ocean_perf.js`、`bash tools/ocean/regress.sh`。

## 已知／待辦
- R1 分支 19fa385 的 test/cine/film.js bow2 在 R1 自己的樹上就會丟例外（sphClone → Object3D.clone → userData.par 循環參照；和 R2 無關），已回報。
- 波不會被船體擋住；CPU 的 waterHeight 不含 GPU 近場波；省電沒有波面位移；斷口水幕偏簡單。
- 艙內水位由 R1 的 pose 呼叫 ymWreckWater，R2 沒有重複做。
