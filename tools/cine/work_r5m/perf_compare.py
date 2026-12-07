"""perf_before.json ↔ perf_after.json：每機位中位數繪製時間、三角形、draw call 的變化 → out/perf_compare.json"""
import json, sys
R = '/home/claude/sk_r5m/out/'; a = json.load(open(R + 'perf_before.json')); b = json.load(open(R + 'perf_after.json')); out = {}
for k in a:
    if k not in b: continue
    out[k] = {'med': [a[k]['med'], b[k]['med'], round(100 * (b[k]['med'] / a[k]['med'] - 1), 1)], 'tris': [a[k]['tris'], b[k]['tris'], round(100 * (b[k]['tris'] / a[k]['tris'] - 1), 1)], 'calls': [a[k]['calls'], b[k]['calls'], b[k]['calls'] - a[k]['calls']]}
for lod in ('cine', '0'):
    ks = [k for k in out if k.endswith('_' + lod)]; d = [out[k]['med'][2] for k in ks]
    out['avg_' + lod] = {'med_pct_mean': round(sum(d) / len(d), 1), 'min': min(d), 'max': max(d), 'tris_pct': [min(out[k]['tris'][2] for k in ks), max(out[k]['tris'][2] for k in ks)], 'calls': [min(out[k]['calls'][2] for k in ks), max(out[k]['calls'][2] for k in ks)]}
json.dump(out, open(R + 'perf_compare.json', 'w'), indent=1, ensure_ascii=False)
for k, v in out.items(): print(k, v)
