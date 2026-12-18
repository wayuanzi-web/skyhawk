#!/usr/bin/env python3
"""稽核截圖標註：依 tools/cine/shots_audit.json 的機位把船座標點投影到 1280×720 畫面，在「修正前／後」並排圖上圈出問題處。
用法：python3 tools/cine/work_audit/annotate.py out/audit/before out/audit/after out/audit
"""
import sys, os, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
cfg = json.load(open(os.path.join(ROOT, 'tools/cine/shots_audit.json'))); SH = {s['id']: s for s in cfg['shots']}
W, H = cfg['size']
def proj(s, q):
    p, l = np.array(s['p'], float), np.array(s['l'], float); f = l - p; f /= np.linalg.norm(f)
    r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f)
    d = np.array(q, float) - p; x, y, z = d @ r, d @ u, d @ f
    t = math.tan(math.radians(s['fov']) / 2)
    return (W / 2 + x / z / t * H / 2, H / 2 - y / z / t * H / 2)
# [機位, 標註點（船座標）, 半徑 px, 說明]
MARK = [
 ("A04", [(3.3, 31.4, 22.0), (5.0, 31.4, 22.0)], 70, "#6 煙囪頂格柵：7 支縱條有 3 支落在煙囪外的空中 → 間距改正、接到頂罩緣"),
 ("A02", [(4.2, 36.9, 1.3), (-3.6, 36.9, 9.2)], 40, "#3 防空指揮所：柱頂懸空、沿切線橫擺的圓柱（看不出是望遠鏡）→ 8 具 20 cm 雙眼望遠鏡＋中央羅針儀"),
 ("A03", [(-2.6, 30.7, -3.4)], 45, "#4 第一艦橋前甲板：柱頂上方 0.2 m 懸空的兩支細管 → 12 cm 雙眼望遠鏡（台座、鏡筒、接眼）"),
 ("A01", [(-3.4, 14.6, -24.4), (-1.6, 14.6, -24.4)], 30, "#1 25 mm 機砲射手座懸在砲架外 0.1 m；#2 無依據的小防盾"),
 ("A09", [(0.0, 42.4, 6.4)], 40, "#13 測距儀罩頂桿立在罩後 0.4 m 的空中 → 移到罩頂"),
 ("A05", [(0.0, 10.5, 122.2), (0.0, 11.0, 127.6)], 45, "#7 #8 起重機吊臂根懸在迴轉室前；斜撐架頂只靠鋼索 → 吊臂進迴轉室、加尾段上弦"),
 ("A07", [(-4.4, 15.5, -10.4)], 45, "#17 #18 副砲塔側面觀測口、補強條離開內傾側壁"),
 ("A08", [(0.0, 33.0, 42.2), (0.0, 41.3, 38.3)], 45, "#24 旗：原本烤死在網格不會飄 → 獨立旗節點，依視風飄動（斜桁軍艦旗、主桅頂中將旗）"),
 ("A12", [(4.15, 36.0, 9.9)], 40, "#24 Z 旗（艦橋信號桁右舷端，Alexpl 1945-04-07）"),
 ("A10", [(-4.4, 33.6, 1.6)], 40, "#5 見張所（兩翼）原本沒有瞭望設備 → 每舷 12 cm 雙眼望遠鏡 2 具"),
]
def main(bd, ad, od):
    os.makedirs(od, exist_ok=True)
    try: font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 22)
    except Exception: font = ImageFont.load_default()
    for sid, pts, rad, note in MARK:
        s = SH[sid]; a = Image.open(os.path.join(bd, sid + '_day.png')).convert('RGB'); b = Image.open(os.path.join(ad, sid + '_day.png')).convert('RGB')
        out = Image.new('RGB', (W * 2 + 10, H + 50), 'white'); out.paste(a, (0, 50)); out.paste(b, (W + 10, 50)); d = ImageDraw.Draw(out)
        for q in pts:
            x, y = proj(s, q)
            for ox in (0, W + 10): d.ellipse([ox + x - rad, 50 + y - rad, ox + x + rad, 50 + y + rad], outline=(255, 40, 40) if ox == 0 else (40, 200, 60), width=4)
        d.text((10, 12), "修正前（紅圈）　｜　修正後（綠圈）　" + note, fill='black', font=font)
        out.resize((out.width * 2 // 3, out.height * 2 // 3)).save(os.path.join(od, 'audit_%s.jpg' % sid), quality=85)
        print('audit_%s.jpg' % sid)
if __name__ == '__main__': main(*sys.argv[1:4])
