#!/usr/bin/env python3
"""零件總表：由 AUDIT=1 的輸出（out/audit/parts_game.json、parts_cine.json）產生 docs/audit_parts_list.md。
每列＝一個來源行（build_ship.py 的一個零件呼叫）：名稱（取該行或上一行的註解／所在函式）、島數、位置範圍、典型尺寸、材質、懸空數、桿端懸空數。
用法：python3 tools/cine/work_audit/parts_list.py（節點表另由 gltf-transform 讀 glb 產生後插入）
"""
import json, os, re
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
SRC = open(os.path.join(ROOT, 'tools/build_ship.py'), encoding='utf8').read().split('\n')
def fname(ln):
    for i in range(ln - 1, -1, -1):
        m = re.match(r'^(\s*)def (\w+)\(', SRC[i])
        if m: return m.group(2)
        if re.match(r'^# -{6,}', SRC[i]): return SRC[i].strip('# -')[:40]
    return ''
def label(ln):
    if not ln: return '旗幟（make_flags，直接建網格）'
    t = SRC[ln - 1]
    m = re.search(r'#\s*(.+)$', t)
    if m and not m.group(1).startswith('稽核'): return m.group(1).strip()[:48]
    p = SRC[ln - 2] if ln > 1 else ''
    m = re.search(r'^\s*#\s*(.+)$', p)
    if m: return m.group(1).strip()[:48]
    return fname(ln) + '：' + re.sub(r'\s+', ' ', t.strip())[:44]
out = ['# 大和零件總表（自動產生，tools/cine/work_audit/parts_list.py）', '',
       '來源：`AUDIT=1 python tools/build_ship.py tools/yamato.json x.glb`（遊戲）與 `AUDIT=1 CINE=1 …`（近景）。每個面記下建立它的程式行；「島」＝合併重複點後面連通的一塊（＝一個零件或零件的一段）。',
       '座標：x 右舷、y 上（0＝水線）、z 往艦艉，公尺。懸空＝整塊離其他零件 >6 cm 且不相交、不在別的零件裡；桿端懸空＝細長件（長 >1.2 m、細長比 >7）端點 15% 內沒碰到別人。機砲座／高角砲座原型依 mounts 擺到 54＋12 個位置後一起檢查。', '']
for mode in ('game', 'cine'):
    f = os.path.join(ROOT, 'out/audit/parts_%s.json' % mode)
    if not os.path.exists(f): continue
    D = json.load(open(f)); G = {}
    for r in D['islands']:
        g = G.setdefault(r['src1'], {'n': 0, 'fl': 0, 'f2': 0, 'f1': 0, 'lo': [1e9] * 3, 'hi': [-1e9] * 3, 'L': [], 'mats': set(), 'objs': set()})
        g['n'] += 1; g['fl'] += r['floating']; g['f2'] += r.get('free') == 2; g['f1'] += r.get('free') == 1; g['L'].append(r['L']); g['mats'].add(r['mat']); g['objs'].add(r['obj'].split('@')[0])
        for k in range(3): g['lo'][k] = min(g['lo'][k], r['bb'][0][k]); g['hi'][k] = max(g['hi'][k], r['bb'][1][k])
    out += ['## %s（%d 島、%d 個來源行）' % ('遊戲 yamato.glb LOD0' if mode == 'game' else '近景 yamato_cine.glb（殘骸 yamato_wreck.glb 由同一批網格切段）', len(D['islands']), len(G)), '',
            '| 行 | 零件 | 節點 | 島數 | x 範圍 | y 範圍 | z 範圍 | 典型長 m | 懸空 | 桿兩端懸空 | 桿一端懸空 |', '|---|---|---|---|---|---|---|---|---|---|---|']
    for ln in sorted(G):
        g = G[ln]; L = sorted(g['L'])[len(g['L']) // 2]
        rg = lambda k: '%.1f…%.1f' % (g['lo'][k], g['hi'][k])
        out.append('| %d | %s | %s | %d | %s | %s | %s | %.2f | %s | %s | %s |' % (ln, label(ln).replace('|', '／'), ','.join(sorted(g['objs']))[:30], g['n'], rg(0), rg(1), rg(2), L,
                   g['fl'] or '', g['f2'] or '', g['f1'] or ''))
    out.append('')
open(os.path.join(ROOT, 'docs/audit_parts_list.md'), 'w', encoding='utf8').write('\n'.join(out))
print('docs/audit_parts_list.md', len(out))
