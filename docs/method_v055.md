# v0.55 第一印象（2026-12-24）
- 原始檔 `tools/ui/first.js`（index.html 的 FIRST 區塊），改完跑 `tools/crew/all.sh`。內容：ACC 無障礙、CTX 情境按鈕、VOL／busInit／duck 混音、VOX 語音、MUS 音樂、TR 教學、freshMenu 首頁。
- 新聲音一律接 `busInit()` 的 mus／sfx／wrn／engD，不可直接接 AX.destination（音量與壓低才會生效）。
- 語音用瀏覽器內建中文語音，規則在 VOX.R（比對 say() 的文字）；改提示文字時要一起檢查規則。
- 教學步驟格式 {t,s,v,f,init,ok,fail,dyn}；mode='combat'＋M.tut，戰績鍵 'train'。峽谷突襲尚未搬到執行器（原計劃 M2 項目，留到 M4 做關卡前）。
- HUD 字經 hx 包裝：最小 11 px、自動描邊、色盲換色。
- 起飛鏡頭：P.state==='cat' 時右後上方、看飛機前方，彈射後 2 秒內轉回一般追尾。
- 測試 `test/first.js`（W、H 改尺寸；PAGE=dist2/index.html）。音樂、語音的好不好聽只能真人判斷。
