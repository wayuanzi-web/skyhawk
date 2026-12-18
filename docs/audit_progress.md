# 合理性稽核＋旗幟＋艦橋（wip/audit）進度

## 環境（2026-12-18）
- bpy 4.2.23（uv venv /home/claude/bpyenv，另裝 pillow scipy numpy）；gltf-transform 裝在 ../skyhawk/node_modules。
- 基準重建：目前 yamato.json → yamato.glb，LOD0 97,480 面（與 repo 相同）、各節點面數相同；LOD1 21,994 vs 21,451（Blender 版本減面差，LOD1 只在 1.6 km 外）。結束時 bpy segfault（離開時，不影響輸出）。
- Alexpl 線圖原始拼圖不在本機，改由 /mnt/user-data/uploads 的 3840 px Yamato1945.png 重切側面／平面（只做量測，不放進交出物）。

## 旗幟查證（進行中）
- ja.wikipedia〈軍艦旗〉：航海中常時於艦尾旗竿或斜桁掲揚；戰鬥旗＝戰鬥目的出動時掲於後部マスト的軍艦旗；一幅 36 cm、縱橫 2:3、日章中心偏旗竿側 1/6。
- Alexpl 1945-04-07 側面：主桅斜桁軍艦旗、主桅頂一面旭日旗（戰鬥旗）、艦橋信號桁右端 Z 旗。
- RMG（rmgc-object-540）少將旗 1897–1945：白底、上下紅邊、八條旭日置中。中將旗：同型、單邊紅帶（推定上邊，中可信度）。
