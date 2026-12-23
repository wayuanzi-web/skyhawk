# v0.54 獵艦規則（2026-12-24）
- 大和的遊戲規則在 `tools/phys/sink_game.js` 的 SPHG 區塊（反向注水上限 2,000 m³、炸彈火勢 ×0.5、每座彈藥庫總火勢 ≤1.8、燃燒 +1,500）；`yphys.js` 與史實情境不動。改數字後跑 `node test/cine/phys_play.js`（直接讀這段程式）。
- 魚叉選區 `HZ`（index.html）：每枚自動換落點；打同一點會因同幾艙灌滿而永遠不沉，不要改成固定點。分區後果 `hpnZone`：艏減速 `S.eng`、艉失舵 `S.rud`。
- 砲塔毀後再重創：`S.magT` 引信（首彈起 ≥95 秒）。
- 「翻覆危險」＝`sphDanger()`，和判定沉沒同一組量。結算原因 `sphCause`／`sinkWhy`；圖鑑 `SKB`（localStorage `skyhawk_sink`）。
- 舷別取第一次翻過 60° 的方向（原本取最大橫傾，翻過 180° 會寫反）。
- phys.js 缺情境資料現在算失敗；先跑 `node tools/phys/run_case.js`（只跑部分情境會保留其他結果）。
- 測試：`test/hpnzone.js`（QUICK=1 略過 180 發實射；W、H 改畫面尺寸）。
