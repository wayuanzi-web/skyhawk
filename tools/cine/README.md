# 電影級量測工具（怒海雄鷹・大和）

全部在 repo 根目錄執行；Playwright＋Chrome（swiftshader），2 CPU 每支腳本約 30–60 秒。不改 index.html（頁面端函式庫 test/cine/cinelib.js 由腳本注入，提供 window.__CINE）。
船座標：x 右舷、y 上（0＝水線）、z 往艦艉（艦艏 -z），公尺，與 tools/yamato.json 相同。

## 1 英雄鏡頭 H1–H5（tools/cine/shots.json 定機位）
    node test/cine/shots.js out/shots                 # 全部；輸出 H?.png（1280x720 無 HUD）、H?_mask.png、H?_meta.json
    node test/cine/shots.js out/shots H2 H3           # 只拍部分
    SHOTS=其他.json node test/cine/shots.js out/x     # 其他機位檔（同格式；shot 可有 size、up）
遮罩：R＝船、G＝甲板材質、B＝(N·L)*.5+.5（只畫水線以上）。世界暫停、海浪時間固定（seaT），H5 用固定亂數種子觸發 ten 沉法後跳到 t。

## 2 自動指標
    python3 tools/cine/metrics.py out/shots           # 整個資料夾 → out/shots/metrics.json＋metrics.txt
    python3 tools/cine/metrics.py X.png --mask X_mask.png --meta X_meta.json --json r.json
過曝（任一通道 ≥250）、壓死（全通道 ≤6）、受光/背光線性亮度比（N·L>0.3 vs <−0.1，排除甲板）、甲板 sRGB、艏艉前/後 1/3 的 L*／對比差、飽和度分布、L* 標準差。

## 3 線圖正交比對
    node test/cine/ortho.js out/ortho 8               # 遊戲內正交剪影（每公尺 8 px；LOD0 與近景網格，側面＋俯視）
    python3 tools/cine/ortho.py out/ortho             # 對 landmarks_ref.json 所列線圖：IoU、41 個地標誤差、overlay_*.png
    python3 tools/cine/ortho.py out/ortho --lod 0 --draw alexpl_side alexpl_plan --scale bar   # 指定；--scale bar 需在線圖設 bar_px_per_m
地標定義、線圖檔與授權、手標覆蓋（ref_px）都在 tools/cine/landmarks_ref.json；同一規則套在模型與線圖剪影上。

## 4 照片疊圖（解相機）
    python3 tools/cine/overlay.py solve tools/cine/overlay_points_sukumo.json out/overlay    # → cam.json、reproj.png
    SHOTS=out/overlay/cam.json node test/cine/shots.js out/overlay                          # 遊戲同相機重拍 OV.png
    python3 tools/cine/overlay.py compose tools/cine/overlay_points_sukumo.json out/overlay  # → side_by_side.png、blend.png、outline.png
點檔：照片像素↔船座標 4–8 點；遠景側面照務必加 "horizon"（地平線像素），否則近共面點會解出錯的俯仰／滾轉。

## 5 灰卡
    node test/cine/greycard.js out/greycard           # 拍照＋自動跑 tools/cine/greycard.py → greycard_result.json
18% 灰／白 243／黑 52 霧面板，直立（同左舷法線）與正對太陽各一組；掃 toneMappingExposure 0.5–2.0 內插「灰卡＝sRGB 118」的曝光；同時取樣大和受光灰漆與甲板。

## 6 盲評
    python3 tools/cine/blind.py --cg out/shots/H?.png --photo-csv /home/claude/sk_s0/refs/blind_pool.csv --photo-color 彩 --out out/blind --grain 0.03 --seed 7
    python3 tools/cine/blind.py --cg out/shots/H?.png --photo-csv /home/claude/sk_s0/refs/blind_pool.csv --out out/blind_bw --bw --grain 0.04 --seed 8
    python3 tools/cine/blind.py --score out/blind_key/answer_key.json answers.json
評審只給 out/blind/set/、contact_sheet.png、blind_prompt.md（範本 tools/cine/blind_prompt.md）；答案在 *_key/，不要給評審。

## 一次跑完（基準）
    node test/cine/shots.js out/shots && python3 tools/cine/metrics.py out/shots && node test/cine/ortho.js out/ortho && python3 tools/cine/ortho.py out/ortho && node test/cine/greycard.js out/greycard
