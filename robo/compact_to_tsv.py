# -*- coding: utf-8 -*-
"""Converte o dump compacto da aba do UpSeller (campos separados por ¦, lojas em sigla)
no TSV que o robo/build_report.py le. Uso: python compact_to_tsv.py compact.txt px4.txt saida.tsv"""
import json, sys

src, px4_path, out = sys.argv[1], sys.argv[2], sys.argv[3]
SHOP = {'SSL': 'SS LIGHT', 'ISA': 'Isadora ML', 'BEL': 'BELLIPARTS', 'SSS': 'SSS Shopee', 'JJ': 'JhonJhon Parts',
        'GER': 'GERSON', 'MP': 'MULTIPARTS', 'STK': 'SSS LIGHT TIKTOK', 'ITK': 'ISA TIK TOK'}
PL = {'SSL': 'ML', 'ISA': 'ML', 'BEL': 'ML', 'SSS': 'SP', 'JJ': 'SP', 'GER': 'SP', 'MP': 'SP', 'STK': 'TK', 'ITK': 'TK'}
ENC = {'t': 'tabela', 'v': 'variacao desta loja', 'o': 'de outra loja', 'p': 'encaixe nao conhecido: pesquisar antes de criar'}
WHY = {'pf': 'prefixo fora do padrao de kit'}


def money(x):
    v = round(float(x), 2)
    return ('%.2f' % v).rstrip('0').rstrip('.') if v != int(v) else str(int(v))


rows = {k: [] for k in 'GMTVBCNFWSP'}
meta = None
for line in open(src, encoding='utf-8').read().split('\n'):
    line = line.rstrip()
    if not line:
        continue
    if line.startswith('#META¦'):
        meta = line.split('¦', 1)[1]
        continue
    f = line.split('¦')
    rows[f[0]].append(f[1:])

titles = {b: t for b, t in rows['T']}
L = ['#META\t' + meta]
L.append('#DIVERG_G\tshop\tpl\tsku\tbase\tline\tbasePrice\tbaseN\tbaseTotal\texpected\tn\tfixable\tcurrents\treason\titems')
for s, sku, base, line, bp, bn, bt, exp, n, fix, cur, reason, items in rows['G']:
    L.append('\t'.join(['G', SHOP[s], PL[s], sku, base, line, bp, bn, bt, exp, n, fix, cur, reason, items]))
L.append('#MISSING\tshop\tpl\tbase\tbasePrice\tnBase\thas\tmissing\tenc\tsuggestM\tsuggestX\ttitle\tencNote\tskuM\tskuX')
for s, base, bp, nb, has, miss, enc, note in rows['M']:
    sku_m = f'{base}-M{enc}' if ('M' in miss and enc) else ''
    sku_x = f'{base}-X{enc}' if ('X' in miss and enc) else ''
    L.append('\t'.join(['M', SHOP[s], PL[s], base, bp, nb, has, miss, enc, money(float(bp) + 20), money(float(bp) + 40),
                        titles.get(base, ''), ENC.get(note, note), sku_m, sku_x]))
L.append('#VARNOBASE\tshop\tpl\tbase\tskus\tn\tprices')
for s, base, skus, n, prices in rows['V']:
    L.append('\t'.join(['V', SHOP[s], PL[s], base, skus, n, prices]))
L.append('#MULTIBLOCK\tshop\tpl\tbase\tblocks\tnVar\tlisted')
for s, base, blocks, nvar, listed in rows['B']:
    L.append('\t'.join(['B', SHOP[s], PL[s], base, blocks, nvar, 'detectado' if listed == 'd' else listed]))
L.append('#CROSS\tbase\tprices')
for base, prices in rows['C']:
    L.append('\t'.join(['C', base, json.dumps({SHOP[k]: v for k, v in json.loads(prices).items()}, ensure_ascii=False)]))
L.append('#NOTKIT\tbase\ttitle\twhy')
for base, title, why in rows['N']:
    L.append('\t'.join(['N', base, title, WHY.get(why, why)]))
L.append('#FIXLOG\tshop\tpl\tsku\tfrom\tto\tcode\tts\tnow\tok\tid\treverted\tnote')
for s, sku, frm, to, code, ts, now, ok, _id in rows['F']:
    L.append('\t'.join(['F', SHOP[s], PL[s], sku, frm, to, code, ts, now, ok, _id, '0', 'conferido por sync + releitura']))
L.append('#NEW24G\tshop\tpl\tsku\tprice\tstatus\tn\tfirst\tlast\ttitle')
for s, pl, sku, price, st, n, c0, c1, title in rows['W']:
    L.append('\t'.join(['W', SHOP.get(s, s), pl, sku, price, st, n, c0, c1, title]))
L.append('#PROMO_SUM\tshop\tpl\tpromo\tover\tupto\tsemPreco\tmaxPct')
for s, pl, promo, over, upto, sem in rows['S']:
    L.append('\t'.join(['S', SHOP[s], pl, promo, over, upto, sem, '8']))
L.append('#PROMO_OVER\tshop\tpl\tsku\tprice\tsale\tpct\tpname\tpend\tn\titems\ttitle')
for s, sku, price, sale, pct, pname, pend, n, items, title in rows['P']:
    L.append('\t'.join(['P', SHOP[s], PL[s], sku, price, sale, pct, pname, pend, n, items, title]))
L.append('#PX4\ttexto')
for line in open(px4_path, encoding='utf-8').read().split('\n'):
    if line.strip():
        L.append('X\t' + line.rstrip())
open(out, 'w', encoding='utf-8').write('\n'.join(L) + '\n')
print('ok', out, {k: len(v) for k, v in rows.items()})
