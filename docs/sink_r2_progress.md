# R2 進度（海水反應＋沉沒特效）— 分支 wip/sink-r2

## 里程碑
- [x] M1 海水核心：OCW 解析波、GPU 波動方程網格（256²／128²）、補片＋模板剔除、排水波源（每站 dA/dt＋舷側偶極）、instanced 水花粒子、泡沫／油／氣泡通道、跟波面的貼花、R1 rec v1 播放（drive／SINK_FX）、往回拖補算。測試 test/cine/ocean.js（titanic、capsize 假軌跡）。
- [ ] M2 沉沒特效 SKFX：殉爆分段、斷口水幕、鍋爐蒸汽、艙內水位、魚雷／炸彈命中升級
- [ ] M3 效能分級量測、回歸測試、與 R1 介面對齊（docs/sink_interface.md v1）
- [ ] M4 文件：docs/ocean_interface.md、docs/method_ocean.md

## 開發方式（暫時）
- 區塊原始碼在 tools/ocean/p*.js，`python3 tools/ocean/inject.py` 注入 index.html 的 `/*==OCEAN_SIM_BEGIN==*/…END`（插在「主迴圈」註解之前）＋主迴圈一行 `OCEAN.frame(rdt);`。交付時以 index.html 為正本。
- 測試：`node test/cine/ocean.js out/ocean [titanic capsize]` → `python3 tools/ocean/sheet.py out/ocean 3` 拼圖。

## 筆記
- 目標式振盪波源（讓水面跟著 A·cos 走）會把大面積的水硬抽硬灌，中心漂到 −7 m；改成「墨西哥帽位移脈衝」每半週期一發（淨體積 0）。
- 波源一律用「這一幀的量」，畫進 q 貼圖時才除以 dt（事件在步進之外呼叫也不會吃到舊的 dt）。
- 泡沫花紋：硬門檻＝迷彩方塊；改成依噪聲統計（平均 0.664、標準差 0.119）標準化的柔邊濃淡斑＋等高線蕾絲。
- 每站波源半徑取約半個船寬（原本 1.3 格太窄，能量都在被黏滯抹掉的短波，300 m 外幾乎沒有波）。
