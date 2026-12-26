# 潛艇灰模（隱藏連結 ?sub=1）

計劃見 `docs/PLAN-submarine.md`。

## 檔案
- `sub/core.js`：規則，固定每 0.1 秒一步，不碰畫面。`create({seed})`、`G.step(操作)`、`G.info()`（射擊解）、`G.fast()`（快轉倍率）、`G.ev`（事件）、`G.result()`。
- `sub/sub.js`：畫面、按鍵、聲音、過場、結算。
- `tools/ui/sub.js`：index.html 裡的掛勾。只換掉 `simStep`、`updWorld`、`updCam`、`drawHUD` 四個函式在 `M.mode==='sub'` 時的行為；網址沒有 `?sub=1` 就不下載上面兩檔。
- 改了 `sub/` 之後一定要跑 `bash tools/crew/all.sh`，版本參數 `?v=` 才會更新。

## 座標
規則的 (x, y) ＝世界的 (x, z−22000)；規則角度 0＝+x、順時針為正；深度往下為正。

## 測試
- `node test/sub_rules.js`：23 種打法各 400 局、1,000 個開局（約 1.5 分鐘）。
- `node test/sub_shell.js`：按鍵、暫停、離開、存檔不變。
- `node test/sub_play.js`：整局與規則逐局相同、兩種沉沒過場。

## 陷阱
- 不可呼叫 `start`／`retry`／`showResult`：會寫戰績，還會刪掉「接著玩」的存檔。
- 沉沒過場用 `sphRecord(YPC.cases.…)`，每幀要推 `sphPendTick`；`sphCase` 只支援大和。
- 離開水下畫面要還原：海面、天空、雲、背景色、霧（`under(false)`）。
- 提交訊息不放對話網址。

## 灰模的簡化
潛艇外形是基本形狀；目標傾斜與沉沒過場是示意，不反映實際中彈位置；沒有損管與難度。
