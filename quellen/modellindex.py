"""Baut lib/modelle.js (Verzeichnis freier 3D-Modelle) aus den metadata.jsonl der Sammlungen von CodePawl bei Hugging Face.
Aufruf: python3 -I modellindex.py ORDNER ZIEL"""
import html, json, re, sys, zlib, base64, collections
D, Z = sys.argv[1:3]
SHA = {'q': ('quaternius-glb', '4f4ad38960aafc5918fd039e32b081953d956dcd'), 'k': ('kenney-glb', '2a5fa8db7313241caa845261ff70cea6b9e5b724'), 'a': ('abo-glb', '46f9e7acd0d07f0d032ba6e976185fc7512d116d'), 'o': ('objaverse-clean-glb', 'd0c085665b6b3357389953a15ae05236f9ccfe87'), 's': ('simready-glb', 'c8164c030c555b1fac02f4c4eebecb28e028d4d4')}
rows = []; cl = lambda s: re.sub(r'[\t\n\r]+', ' ', html.unescape(str(s or ''))).strip()
def add(k, id, title, cat, tris, author='', link='', lod=0): rows.append([k, id, cl(title)[:80], cl(cat), str(tris), cl(author)[:40], link, str(lod)])
for k in SHA:
    A = [json.loads(l) for l in open(f'{D}/{SHA[k][0]}.jsonl')]
    if k == 'o': A.sort(key=lambda x: -(x.get('quality_score') or 0))   # die beliebtesten zuerst
    for x in A:
        if k in 'qk':
            id = x['id'].replace('/', '__')
            if x['files']['web'] != f'objects/{id}/{id}.glb': continue
            t = re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', x['title'].replace('_', ' ')); add(k, id, t, x['kit'].replace(' Pack', '').replace(' Kit', ''), x['triangles'], '', x['source_url'])
        elif k == 'o':
            if x['triangles'] > 1e5: continue
            lod = int(x['triangles'] > 6e4); id = x['id']; add(k, id, x['title'], (x['category'] or '').replace('None', ''), x['triangles'], x['authors'], x['uid'], lod)
        elif k == 's':
            if x['triangles'] > 1e5 or x['size_mb'] > 4: continue
            t = re.sub(r'_[a-z]?\d+$', '', x['asset']); t = re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', t.replace('_', ' ')); add(k, x['asset'], t, x['category'], x['triangles'])
        else:
            t = re.sub(r'^(Amazon Brand|AmazonBasics|Amazon Basics)\s*[–-]?\s*', '', cl(x['name'])); lod = int(x['triangles'] > 6e4)
            if x['triangles'] > 1.2e5 or not t or not t.isascii() and len(re.findall(r'[^\x00-\u024f\u2010-\u203a]', t)) > 0: continue
            add(k, x['id'], t, (x['product_type'] or '').replace('_', ' '), x['triangles'], '', '', lod)
# Bei Amazon höchstens 70 deutlich verschiedene je Art
seen = set(); n = collections.Counter(); out = []
for r in rows:
    if r[0] == 'a':
        s = r[3] + ' '.join(re.findall(r'[A-Za-z]{4,}', r[2])[:4]).lower()
        if s in seen or n[r[3]] >= 70: continue
        seen.add(s); n[r[3]] += 1
    out.append(r)
c = collections.Counter(r[0] for r in out); print(len(out), dict(c))
# Autoren und Arten stehen je einmal vorn
txt = json.dumps({k: list(v) for k, v in SHA.items()}) + '\n' + '\n'.join('\t'.join(r) for r in out)
b = base64.b64encode(zlib.compress(txt.encode(), 9)).decode(); open(Z, 'w').write("'use strict';\n/* Verzeichnis freier 3D-Modelle, gebaut mit quellen/modellindex.py */\nconst MODIDX = '" + b + "', MODN = " + str(len(out)) + ";\n"); print(len(b) // 1000, 'KB')
