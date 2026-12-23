# -*- coding: utf-8 -*-
# Junta os pedacos "XP<id> k/n <base64url> FIMXP" lidos pelo titulo da aba (registro da sessao), decodifica e descompacta.
import sys, re, glob, os, base64, gzip
tag = sys.argv[1]; out = sys.argv[2]
files = sorted(glob.glob('/root/.claude/projects/-home-claude/*.jsonl'), key=os.path.getmtime)
src = files[-1]
rx = re.compile(re.escape(tag) + r' (\d+)/(\d+) ([A-Za-z0-9_\-]+) FIMXP')
ch = {}; n = None
with open(src, encoding='utf-8', errors='replace') as f:
    for line in f:
        if tag not in line: continue
        for m in rx.finditer(line):
            k, nn, b = int(m.group(1)), int(m.group(2)), m.group(3)
            n = nn
            if k in ch and ch[k] != b: print('AVISO: pedaco', k, 'veio diferente em leituras diferentes')
            ch[k] = b
if n is None: sys.exit('nenhum pedaco de ' + tag + ' em ' + src)
falta = [k for k in range(n) if k not in ch]
print('arquivo', os.path.basename(src), 'pedacos', len(ch), 'de', n, 'faltam', falta)
if falta: sys.exit(1)
b64 = ''.join(ch[k] for k in range(n))
raw = base64.urlsafe_b64decode(b64 + '=' * (-len(b64) % 4))
txt = gzip.decompress(raw).decode('utf-8')
open(out, 'w', encoding='utf-8').write(txt)
print('ok', len(b64), 'b64', len(raw), 'gz', len(txt), 'caracteres', txt.count('\n') + 1, 'linhas')
