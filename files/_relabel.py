# -*- coding: utf-8 -*-
"""按 eval.html 的 labelLog 接口，把 eval_v2 / eval_v3 的逐题判定补交到课程服务器。
接口：POST {LAB}/api/hw3/label  body={project, log_id, label, note}
标签来源：两个 CSV 的 label 列（v3 为 GBK 编码，已按 GBK 读取）
用法：python relabel.py [--dry] [--only v2|v3] [--id K01]
"""
import csv, json, sys, urllib.request

LAB = 'https://attention-lab-production.up.railway.app'
PROJECT = 'U5ADWR'
FILES = {'v2': r'D:/downloads/eval_v2.csv', 'v3': r'D:/downloads/eval_v3.csv'}


def rows(ver):
    # 两份导出都是 GBK（Excel 另存所致）
    return list(csv.DictReader(open(FILES[ver], encoding='gbk', errors='replace')))


def post(label, log_id, note):
    body = json.dumps({'project': PROJECT, 'log_id': str(log_id), 'label': label, 'note': note}).encode('utf-8')
    req = urllib.request.Request(LAB + '/api/hw3/label', data=body,
                                 headers={'Content-Type': 'application/json'}, method='POST')
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read().decode('utf-8', 'replace')
    try:
        return r.status, json.loads(raw)
    except Exception:
        return r.status, raw


def main():
    dry = '--dry' in sys.argv
    only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
    pick = sys.argv[sys.argv.index('--id') + 1] if '--id' in sys.argv else None

    ok = fail = skip = 0
    for ver in (['v2', 'v3'] if not only else [only]):
        for r in rows(ver):
            qid, label, log_id = r['id'], (r['label'] or '').strip(), (r['log_id'] or '').strip()
            if pick and qid != pick:
                continue
            if not label or not log_id:
                print(f'[跳过] {ver} {qid}  label={label!r} log_id={log_id!r}')
                skip += 1
                continue
            if dry:
                print(f'[dry] {ver} {qid} -> {{"project":"{PROJECT}","log_id":"{log_id}","label":"{label}","note":"{qid}"}}')
                ok += 1
                continue
            try:
                status, resp = post(label, log_id, qid)
                print(f'[OK] {ver} {qid} label={label} log={log_id} HTTP {status} -> {resp}')
                ok += 1
            except Exception as e:
                print(f'[FAIL] {ver} {qid} label={label} log={log_id} -> {type(e).__name__}: {e}')
                fail += 1
    print(f'\n合计：成功 {ok}，失败 {fail}，跳过 {skip}')


if __name__ == '__main__':
    main()
