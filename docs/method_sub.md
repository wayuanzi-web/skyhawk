# 潛艇戰（完整版）

計劃見 `docs/PLAN-submarine-full.md`（灰模見 `docs/PLAN-submarine.md`）。

## 進入方式
- `tools/ui/sub.js` 最上面的 `PUB`：v0.78 起是 true＝對所有人公開（卡片在首頁、自由飛行在下方連結列）；改回 false＝只有網址帶 `?sub=1` 才看得到。
- `?sub=go`：不經首頁直接進開始頁（測試用）。
- Claude 試飛版、單檔版（`__SPLIT`、`__GLB`）沒有潛艇檔案，一律不顯示。

## 檔案
- `sub/core.js`：規則，每 0.1 秒一步，不碰畫面。`create({seed,K})`、`G.step(操作)`、`DIFF`（三難度和普通的差異）、`TUTK`＋`tutor(G)`（引導教學）、`sinkHits`／`sinkKind`（實際命中 → 沉沒物理）。
- `sub/sub.js`：畫面、按鍵、聲音、過場、結算。
- `sub/scene.js`：精細潛艇、水下光影、氣泡、海床。全部程式產生，不下載模型。低畫質不用它，用 sub.js 裡的簡單外形。
- `tools/ui/sub.js`：首頁卡、戰績 `ST.m.sub={easy,normal,real}`、軍階經驗、備份碼、離線、四個主迴圈函式的掛勾。
- 改了 `sub/` 之後一定要跑 `bash tools/crew/all.sh`，三檔合算的 `?v=` 才會更新。

## 座標
規則的 (x, y) ＝世界的 (x, z−22000)；規則角度 0＝+x、順時針為正；深度往下為正。
規則的命中位置艦艏為正，沉沒物理艦艉為正，`sinkHits` 會反號；龍骨下引爆固定舷別 0、`{Q:300}`。

## 測試
| 指令 | 內容 |
|---|---|
| `node test/sub_rules.js [局數]` | 23 種打法、三難度、損管三選一、1,000 個開局 |
| `node test/sub_sink.js [勝局數]` | 7 種命中組合與電腦勝局，離線跑沉沒物理 |
| `node test/sub_tut.js` | 教學走得完；不急轉走不完 |
| `node test/sub_shell.js` | 按鍵、損管視窗、暫停、離開、存檔不變 |
| `node test/sub_play.js` | 整局與規則逐局相同、兩種沉沒過場 |
| `node test/sub_tutui.js` | 教學只按亮著的鍵走得完 |
| `node test/sub_view.js` | 三檔畫質、航跡看得到、舵有反應、繪製次數 |
| `node test/sub_home.js` | 首頁卡、戰績、備份碼、離線 |

## 陷阱
- 不可呼叫 `start`／`retry`／`showResult`：會寫戰績，還會刪掉「接著玩」的存檔。
- 沉沒要等全部魚雷跑完才錄；`sphCase` 只支援大和，這裡用 `sphRecord`＋每幀 `sphPendTick`。
- 離開水下畫面要還原：海面、天空、雲、背景色、霧（`under(false)`），以及水下時暫時藏起來的遠處物件（`unhide()`）。
- 損管的數值會互相牽動：第二次重擊（31）後艇身剩 38% 以下才進水，一局最多一次；抽水 16 秒共漏 3.2%，放著 50 秒共漏 10%。再挨一次重擊時，前者剩一點、後者撐不住。改任何一個都要重跑 `sub_rules.js`。
- 記分在判定勝負的當下做一次（`score()`），結算頁只負責顯示；玩家在過場中離開也算數。
- 提交訊息不放對話網址。

## 魚雷可射範圍（v0.79）
船頭 6 枚、船尾 4 枚（各自裝填），各能射左右 50 度（`gyro`）。`G.info()` 的 `tube`＝現在能用哪一組（空字串＝射不到），`fix`＝船要往哪轉幾度。畫面三處一起顯示：左側小圖 `dial`、潛望鏡上緣 `strip`、逐項條件；潛望鏡裡的「自動轉船」走 `steer()`。教學局沒有船尾魚雷。

## 大和前夜（`docs/PLAN-eve.md`）
- `sub/eve.js` 規則與提示 `coach`；`sub/eveview.js` 畫面；`tools/ui/eve.js` 空襲段。`M.eve` 有值＝前夜的空襲，要同時看 `M.mode==='yamato'`。
- 結果存 `skyhawk_eve`（同一局用 `rid` 辨認，重來較差不覆蓋）；成績在 `ST.m.eve`，不寫 `yamato`。
- 測試：`eve_rules.js`、`eve_view.js`、`eve_air.js`。
