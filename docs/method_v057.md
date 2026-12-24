# v0.57 底座（2026-12-24）
程式在 `tools/ui/base.js`（BASE 區塊，`tools/ui/embed.py` 注入）；不要直接改 index.html 的這一段。
- **接著玩 SAV**：localStorage `skyhawk_run`。遊戲中每 5 秒、切背景、回主選單、畫面中斷時存；結算後清（峽谷失敗保留檢查點）；14 天過期。狂暴／演練／大和存數值，峽谷只存檢查點；訓練、自由、著艦不存。大和的進水狀態用 `SPH.live.snap()` 整份存（約 40 KB、2 ms），接回後的物理與沒中斷時逐位相同。空中的飛彈、零戰、直升機與巡邏艇的損傷不接回。新增會影響勝負的狀態時，要加進 `SF／PF／MF／CF`。
- **離線 OFF＋sw.js**：頁面先連網，4 秒沒回用存檔；`vendor/`、`assets/*.glb?v=雜湊` 先用存檔。雜湊由 embed.py 填進 `AV`，**換模型後一定要跑 `tools/crew/all.sh`**。讀模型一律用 `AU(名稱)`。改 `vendor/` 內容要換資料夾名稱。救急：`?nosw=1` 移除離線程式。
- **程式庫自帶**：three r160、Black Ops One 字型放 `vendor/`（附授權檔）。Artifact 版由 `tools/ui/portable.py` 改回 CDN。
- **備份碼 BAK**：`SKY1.<base64>.<檢查碼>`。還原時只收認得的欄位並轉成數字。
- **存檔整理**：head 內的小程式。修正舊錯：沉法圖鑑與「沉沒過場」設定共用 `skyhawk_sink`，改過設定圖鑑就會消失 → 圖鑑改用 `skyhawk_skb`。戰績多留一份 `skyhawk_stats_bak`，壞掉時自動用回。
- 測試：`test/base.js`（W,H 可調）、`test/offline.js`（本機伺服器真的跑 sw.js）。
- 未驗證：iPhone 實機的離線、加入主畫面、系統多久清掉快取。
