# 合理性稽核＋旗幟＋艦橋（wip/audit）進度

## 環境（2026-12-18）
- bpy 4.2.23 在 uv venv /home/claude/bpyenv，另裝 pillow、scipy、numpy；gltf-transform 裝在 ../skyhawk/node_modules。bpy 結束時會 segfault，發生在離開時，不影響輸出。
- 基準重建：用目前 yamato.json 建 yamato.glb，LOD0 97,480 面，與 repo 相同，各節點面數也相同。LOD1 是 21,994 面，repo 是 21,451，差在 Blender 版本的減面，LOD1 只在 1.6 km 外用。
- Alexpl 線圖原本的拼圖不在本機，改從 /mnt/user-data/uploads 的 3840 px Yamato1945.png 重切側面與平面，存到 /home/claude/sk_s0/refs/drawings/，只拿來量測，不放進交出物。
- tools/yamato_base.json 不在 repo，所以 make_yamato_json.py 在這個環境不能重跑。本輪 yamato.json 只加了一個顏色 winFr，直接改 json，並在 make_yamato_json.py 補了同一行。

## 里程碑
1. 稽核工具：build_ship.py 加 AUDIT=1（每個面記來源行），加 tools/cine/audit_parts.py（懸空、桿端、線纜端點檢查）。
2. 第一批與第二批修正：共 26 項，見 docs/audit_yamato.md §3。遊戲懸空零件 209→1，兩端懸空的桿 18→3，端點懸空的線纜 22→0；近景懸空零件 160→30。
3. 旗幟：獨立節點 flags，掛軍艦旗、中將旗、Z 旗；index.html FLAG 區塊用頂點著色器讓旗飄；殘骸的旗掛在 C 段。查證寫在 bow_refs §9。
4. 艦橋：窗框改淺色 winFr；白天室內燈 0.35→0.75；玻璃透明度 0.4→0.3；模型庫「近看艦橋」改成近景模型、窗帶左前方 21 m。
5. 面數：遊戲 99,584、近景 445,048、殘骸 599,776，都在預算內（15 萬／50 萬／60 萬）。
6. 正交比對：側面地標平均 0.38 m，新舊相同。
7. 3D 檢視頁：out/viewer/index.html（tools/cine/work_audit/make_viewer_audit.py）。

## 決定
- 「一端懸空」的桿（頂桅、斜桁、旗桿、砲管、天線桿）與「兩端懸空」的信號桁、橫桁都是正常的懸臂件，保留，並在稽核表寫明用途。
- 艦艉旗桿與艦首旗桿航行中不掛旗（史實），保留。它們同時是空中線引線端，頂端有線。
- 為了守住殘骸 60 萬面預算：射手座支臂併進座椅（不另加面）；砲塔鉚釘頭改三角錐、間距 0.4 m；殘骸旗格子 12×7。

## 回歸（2026-12-18）
- 通過、頁面錯誤 0：golden、yamato、cine/phys、layout、home。
- sinkY ten「自動播放推進」失敗：v0.47 原始版本同樣失敗（swiftshader 太慢）。
- viewer.js「拖曳時間軸 47%」失敗：v0.47 原始版本行為完全相同（時間軸列在 844×390 畫面外，y 414）。
- 3D 檢視頁頁面錯誤 0。
