# v0.53 止血版（2026-12-24）
- **機砲／敵彈／高砲**：updWorld 內 1/60 s 子步、每秒 30 發累加、相對運動線段掃掠。命中半徑換算成舊版 60 fps 的平均命中面積（敵機 √90、車輛 √12.7、直升機 √23.4、巡邏艇 √36；敵彈打玩家 5.3 m），60 fps 難度不變。冷卻一律 `cd=max(cd-dt,-dt)`＋`cd+=間隔`。`test/gunfps.js`：20–120 fps 差 ≤5%。
- **生命週期**：hidden → openMenu(true)＋AX.suspend；碰畫面 audioWake；返回鍵 popstate 暫停。新的長時間聲音節點不需另外處理。
- **context lost**：GLX；進度存 sessionStorage `skyhawk_resume`，重載後停在暫停頁。
- **模型**：`MDL.add(組,全域名,檔名,use)`；首頁只載 boot＋F/A-18E／CVN／DDG。新增模型請掛到組，不要在頂層直接 load。分檔版旗標 `window.__SPLIT`。測試預設 `__PRELOAD`（全載），`LAZY=1` 才測真實流程。
- **效能報告**：設定→效能報告，或網址 `?perf=1`。
- 測試：`gunfps.js`、`life.js`（另以 PAGE=dist2/index.html 跑一次）。viewer.js 在雲端軟體繪圖會逾時（v0.52 也是），看模型項目通過即可。
