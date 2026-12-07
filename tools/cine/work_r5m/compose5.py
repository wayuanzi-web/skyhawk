"""第 5 輪「模型細節」：前後對比圖（只放遊戲畫面；使用者照片不放）。python3 tools/cine/work_r5m/compose5.py
前＝v0.44 資產＋v0.44 index.html（既有機位＝上一輪 out/after，同資產同測試程式）；後＝本輪資產＋套了 out/index_suggest.diff 的 index_p.html。
另：錨 std↔ext 並列（ANC_*）、艦艉 S2／S5 加「未套 diff（水上機節點顯示）」第三欄。"""
import os, json
from PIL import Image, ImageDraw, ImageFont
R = '/home/claude/sk_r5m'; OUT = R + '/out/compare'; os.makedirs(OUT, exist_ok=True)
try: FT = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 22)
except Exception: FT = ImageFont.load_default()
def names(f): return {s['id']: s['name'] for s in json.load(open(R + '/tools/cine/' + f))['shots']}
LB = ('前（v0.44）', '後（第 5 輪）')
sets = [('shots_bow.json', 'shots_bow', None), ('shots3.json', 'shots3', None), ('shots.json', 'shots3', ('H1', 'H2', 'H3', 'H4')), ('shots_u.json', 'u', None), ('shots_aa.json', 'aa', None), ('shots_stern.json', 'stern', None), ('shots_anc.json', 'anc', None)]
def lab(im, t):
    d = ImageDraw.Draw(im); d.rectangle([0, 0, im.width, 34], fill=(0, 0, 0)); d.text((8, 4), t, fill=(255, 255, 255), font=FT); return im
def pair(fs, title, out, labels=LB):
    ims = [lab(Image.open(f).convert('RGB'), t) for f, t in zip(fs, labels)]
    W, H = ims[0].size; c = Image.new('RGB', (W * len(ims), H + 40), (20, 20, 20))
    for i, im in enumerate(ims): c.paste(im, (i * W, 40))
    ImageDraw.Draw(c).text((8, 6), title, fill=(255, 220, 120), font=FT); c.save(out); print('→', os.path.basename(out))
for cfg, d_, only in sets:
    for sid, nm in names(cfg).items():
        if only and sid not in only: continue
        fs = [R + '/out/before/%s/%s.png' % (d_, sid), R + '/out/after/%s/%s.png' % (d_, sid)]
        lb = LB
        nd = R + '/out/after_nodiff/%s/%s.png' % (d_, sid)
        if d_ == 'stern' and os.path.exists(nd): fs.append(nd); lb = LB + ('後（未套 diff：水上機節點顯示）',)
        if all(os.path.exists(f) for f in fs): pair(fs, '%s %s' % (sid, nm), OUT + '/%s.png' % sid, lb)
# 錨：標準收錨 std ↔ 外伸 ext（採用）
AN = {**names('shots_u.json'), **names('shots_anc.json')}
for sid, d_ in (('U3', 'u'), ('U5', 'u'), ('U6', 'u'), ('N1', 'anc'), ('N2', 'anc')):
    fs = [R + '/out/before/%s/%s.png' % (d_, sid), R + '/out/after_std/%s/%s.png' % (d_, sid), R + '/out/after/%s/%s.png' % (d_, sid)]
    if all(os.path.exists(f) for f in fs): pair(fs, '錨姿態 %s %s' % (sid, AN[sid]), OUT + '/ANC_%s.png' % sid, ('前（v0.44）', '標準收錨 std', '外伸 ext（採用）'))
# 仰角：每個機位一張，上排前（0/20/45）、下排後
E = json.load(open(R + '/tools/cine/shots_elev.json'))
for s in E['shots']:
    els = s.get('els', E['els']); rows = []
    for tag, lb in (('before', '前（v0.44）'), ('after', '後（第 5 輪）')):
        fs = [R + '/out/%s/elev/%s_%d.png' % (tag, s['id'], e) for e in els]
        if not all(os.path.exists(f) for f in fs): break
        rows.append([lab(Image.open(f).convert('RGB').resize((640, 360)), '%s  仰角 %d°' % (lb, e)) for f, e in zip(fs, els)])
    if len(rows) < 2: continue
    c = Image.new('RGB', (640 * len(els), 720 + 40), (20, 20, 20))
    for r_, row in enumerate(rows):
        for i, im in enumerate(row): c.paste(im, (i * 640, 40 + r_ * 360))
    ImageDraw.Draw(c).text((8, 6), '%s %s' % (s['id'], s['name']), fill=(255, 220, 120), font=FT); c.save(OUT + '/%s_elev.png' % s['id']); print('→', s['id'] + '_elev')
