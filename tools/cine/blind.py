#!/usr/bin/env python3
"""盲評圖組：CG 鏡頭與真實照片混在一起，統一成 16:9、同解析度、去黑白邊框（可再內縮去角落浮水印）、可選黑白＋顆粒，隨機命名打亂。
用法：
  python3 tools/cine/blind.py --cg out/shots/H?.png --photo /home/claude/sk_s0/refs/photos/c_*.png --out out/blind --seed 7
  python3 tools/cine/blind.py --cg out/shots/H?.png --photo-csv /home/claude/sk_s0/refs/blind_pool.csv --out out/blind_bw --bw --grain 0.04
輸出：
  <out>/set/img_XX.png         給評審（只有這個資料夾＋contact_sheet.png＋blind_prompt.md 給評審）
  <out>/contact_sheet.png      縮圖總表（只有編號）
  <out>/blind_prompt.md        評審指令（由 tools/cine/blind_prompt.md 複製，填入張數）
  <out>_key/answer_key.json    答案（另存在不同資料夾，不給評審看）
  <out>_key/score.py 用法：python3 tools/cine/blind.py --score <out>_key/answer_key.json 評審回覆.json
評審回覆 JSON：[{"id":"img_01","verdict":"photo"|"cg","realism":0-10,"flaws":"..."}...]
"""
import os, sys, json, glob, random, argparse, csv, shutil
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))

def trim_borders(a, tol=10, frac=0.97):
    """去掉幾乎單色（黑／白／灰）的外框列與欄"""
    g = a.mean(-1) if a.ndim == 3 else a
    def keep(lines):
        s = lines.std(1); m = lines.mean(1)
        flat = (s < tol) & ((m < 40) | (m > 215))
        return ~flat
    r = keep(g); c = keep(g.T)
    rs = np.where(r)[0]; cs = np.where(c)[0]
    if len(rs) < g.shape[0] * (1 - frac) or len(cs) < g.shape[1] * (1 - frac):
        return a
    return a[rs.min():rs.max() + 1, cs.min():cs.max() + 1]

def to169(im, W, H, inset=0.0):
    w, h = im.size
    if inset > 0:
        dx, dy = int(w * inset), int(h * inset); im = im.crop((dx, dy, w - dx, h - dy)); w, h = im.size
    t = W / H
    if w / h > t:
        nw = int(h * t); x0 = (w - nw) // 2; im = im.crop((x0, 0, x0 + nw, h))
    else:
        nh = int(w / t); y0 = (h - nh) // 2; im = im.crop((0, y0, w, y0 + nh))
    return im.resize((W, H), Image.LANCZOS)

def grain(im, amt, rng):
    """單色顆粒（三通道同一雜訊），輕微模糊成 ~1.5 px 顆粒，中間調較強；amt＝標準差（0–1 尺度）"""
    a = np.asarray(im).astype(np.float32) / 255
    n = rng.normal(0, 1, a.shape[:2]).astype(np.float32)
    import cv2; n = cv2.GaussianBlur(n, (0, 0), 0.7)
    n = n / max(1e-6, n.std()) * amt
    lum = a.mean(-1, keepdims=True); k = 0.4 + 2.4 * lum * (1 - lum)
    return Image.fromarray(((a + n[..., None] * k).clip(0, 1) * 255).astype(np.uint8))

def build(a):
    rng = random.Random(a.seed); nrng = np.random.default_rng(a.seed)
    items = [(p, 'cg') for p in a.cg] + [(p, 'photo') for p in a.photo]
    if a.photo_csv:
        base = os.path.dirname(a.photo_csv)
        for row in csv.DictReader(open(a.photo_csv, encoding='utf-8-sig')):
            p = row.get('檔名') or list(row.values())[0]
            if a.photo_color and row.get('色彩') and row['色彩'] != a.photo_color: continue
            items.append((os.path.join(base, p), 'photo'))
    items = [(p, k) for p, k in items if os.path.exists(p) and not p.endswith('_mask.png')]
    if not items: sys.exit('沒有圖')
    rng.shuffle(items)
    sd = os.path.join(a.out, 'set'); kd = a.out.rstrip('/') + '_key'
    for d in (sd, kd): os.makedirs(d, exist_ok=True)
    for f in glob.glob(os.path.join(sd, '*.png')): os.remove(f)
    key = {'seed': a.seed, 'options': {'size': [a.w, a.h], 'bw': a.bw, 'grain': a.grain, 'inset': a.inset}, 'items': []}
    thumbs = []
    for i, (p, k) in enumerate(items, 1):
        im = Image.open(p).convert('RGB'); arr = trim_borders(np.asarray(im)); im = Image.fromarray(arr)
        im = to169(im, a.w, a.h, a.inset)
        if a.bw: im = im.convert('L').convert('RGB')
        if a.grain > 0: im = grain(im, a.grain, nrng)
        name = f'img_{i:02d}'; im.save(os.path.join(sd, name + '.png'))
        key['items'].append({'id': name, 'truth': k, 'source': os.path.abspath(p)}); thumbs.append((name, im))
    json.dump(key, open(os.path.join(kd, 'answer_key.json'), 'w'), ensure_ascii=False, indent=1)
    # 總表
    cols = 4; tw, th = 320, 180; rows = (len(thumbs) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * tw, rows * (th + 18)), (30, 30, 30)); d = ImageDraw.Draw(sheet)
    for j, (n, im) in enumerate(thumbs):
        x, y = (j % cols) * tw, (j // cols) * (th + 18); sheet.paste(im.resize((tw, th)), (x, y + 18)); d.text((x + 4, y + 3), n, fill=(255, 255, 255))
    sheet.save(os.path.join(a.out, 'contact_sheet.png'))
    tp = open(os.path.join(HERE, 'blind_prompt.md'), encoding='utf-8').read()
    tp = tp.replace('{{N}}', str(len(thumbs))).replace('{{DIR}}', os.path.abspath(sd)).replace('{{BW}}', '黑白＋顆粒' if a.bw else ('彩色＋顆粒' if a.grain > 0 else '彩色'))
    open(os.path.join(a.out, 'blind_prompt.md'), 'w', encoding='utf-8').write(tp)
    n_cg = sum(1 for _, k in items if k == 'cg')
    print(f'{len(items)} 張（CG {n_cg}、照片 {len(items) - n_cg}）→ {sd}；總表 {a.out}/contact_sheet.png；答案另存 {kd}/answer_key.json（勿給評審）')

def score(keyf, ansf):
    key = {x['id']: x for x in json.load(open(keyf))['items']}; ans = json.load(open(ansf))
    cg = [x for x in ans if key.get(x['id'], {}).get('truth') == 'cg']; ph = [x for x in ans if key.get(x['id'], {}).get('truth') == 'photo']
    r = {'n': len(ans), 'cg_n': len(cg), 'photo_n': len(ph),
         'cg_mean_realism': float(np.mean([x['realism'] for x in cg])) if cg else None,
         'photo_mean_realism': float(np.mean([x['realism'] for x in ph])) if ph else None,
         'cg_mistaken_as_photo_rate': float(np.mean([x['verdict'] == 'photo' for x in cg])) if cg else None,
         'photo_accuracy': float(np.mean([x['verdict'] == 'photo' for x in ph])) if ph else None,
         'per_cg': [{'id': x['id'], 'source': os.path.basename(key[x['id']]['source']), 'verdict': x['verdict'], 'realism': x['realism'], 'flaws': x.get('flaws', '')} for x in cg]}
    print(json.dumps(r, ensure_ascii=False, indent=1)); return r

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--cg', nargs='*', default=[]); ap.add_argument('--photo', nargs='*', default=[]); ap.add_argument('--photo-csv'); ap.add_argument('--photo-color', help='只取 csv 色彩欄＝此值（彩／黑白）')
    ap.add_argument('--out', default='out/blind'); ap.add_argument('--w', type=int, default=960); ap.add_argument('--h', type=int, default=540)
    ap.add_argument('--bw', action='store_true'); ap.add_argument('--grain', type=float, default=0.0); ap.add_argument('--inset', type=float, default=0.02, help='四邊再內縮比例（去角落浮水印）')
    ap.add_argument('--seed', type=int, default=1); ap.add_argument('--score', nargs=2, metavar=('KEY', 'ANSWERS'))
    a = ap.parse_args()
    if a.score: score(*a.score)
    else: build(a)
