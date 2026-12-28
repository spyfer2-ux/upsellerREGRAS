// robo/px4_lib.js - PRECO DAS 4 LOJAS SECUNDARIAS: MULTIPARTS, GERSON, BELLIPARTS e Magalu (REGRAS.md secao 4; README secoes 158 e 182)
// Regra do dono (05/12/2026): "nesses muito caro de o preco do desconto ao inves de mexer no preco" -> o preco CHEIO fica; o preco PROMOCIONAL vai
//   para o preco final da SSS Shopee. Preco cheio so muda com ordem do dono.
// Referencia: ref = preco mais comum do SKU na SSS Shopee (ativos sem variacao; vale com 60% ou mais dos anuncios nesse preco);
//   fin = preco promocional mais comum desses anuncios (sem promocao: ref x 0,92). Alvos do dono: FUN100-101 78,88 (-LH8 78,88, -MH8 88,88,
//   -XH8 118,88), SSS905RN 139,99 (-MH8 159,99, -XH8 179,99) e Strada SSS130FT 178,88 (-MH8 198,88, -XH8 218,88; dono 05/12).
// MULTIPARTS e GERSON (Shopee): ativo, sem variacao, preco cheio acima do ref ATE 25% e promocao acima do fin -> preco promocional = fin em todas as
//   promocoes (em andamento ou futuras) em que ele esta (editStatus 'update', purchaseLimit 0); sem promocao -> entra na promocao da loja com vaga
//   ('add'). A Shopee aceita no maximo 50% de desconto (product_activity_discount): o lote que falha e refeito item a item, com teto de 50%.
// Magalu: preco acima do ref ATE 25% e salePrice acima do fin -> salePrice = fin (GET edit + POST add op 2). Confere so no sync do dia seguinte.
// BELLIPARTS: preco cheio acima da SS LIGHT = so relatorio (preco cheio so com ordem do dono); desconto de 8% liberado desde 15/12 (README 211). Acima de 25% do ref: so relatorio (quase sempre SKU/tipo errado - "139,99 e kit").
// Fora sempre: variacao, SKU em espera (SSS408FD) ou pausado pelo dono, FUN977-978 (teto proprio do dono: 35% ou R$ 380),
// SSS604MS (35%, dono 12/12: "nao esta vendendo muito") e SSS055VW (25%, dono 12/12) - README 205.
// 18/12/2026: lista SEG (replicas no preco do rascunho + 8% ficam fora ate o dono decidir) e Magalu so em relatorio (grava so com {magalu:true}).
// Rodar SEMPRE primeiro com {apply:false} e ler os candidatos antes do {apply:true} (README 218).
// Uso (aba PROPRIA do UpSeller, depois do gerson_lib.js + await __G.boot() e do G3 com __dayBoot):
//   (0,eval)(await (await fetch('https://raw.githubusercontent.com/spyfer2-ux/upsellerREGRAS/main/robo/px4_lib.js')).text());
//   await PX4.run({apply:true})   // ou {apply:false} para so relatorio;  PX4.txt() = resumo para o e-mail
(function () {
  const PX4 = window.PX4 = { st: 'ini', log: [] };
  const sl = ms => new Promise(r => setTimeout(r, ms)); const c2 = x => Math.round(Number(x) * 100) / 100;
  const L = s => PX4.log.push(new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 19) + ' ' + s);
  const sess = r => { if (r && (r.code === 2001 || /validated\.failed/.test(String(r.msg)))) throw new Error('SESSAO DO UPSELLER CAIU (2001)'); return r; };
  const post = async (u, b) => sess(await __G.post(u, b)); const pj = async (u, b) => sess(await G3.pj(u, b)); const get = u => G3.get(u);
  const TGT = { 'FUN100-101': 78.88, 'FUN100-101-LH8': 78.88, 'FUN100-101-MH8': 88.88, 'FUN100-101-XH8': 118.88, 'SSS905RN': 139.99, 'SSS905RN-MH8': 159.99, 'SSS905RN-XH8': 179.99, 'SSS130FT': 178.88, 'SSS130FT-MH8': 198.88, 'SSS130FT-XH8': 218.88 };
  const FORA = [/^SSS510TA/, /^SSS218HD/, /^SSS101FT/, /^SSS044VW/, /^SSS014VW/, /^SSS714CV/, /^SSS1305HY/, /-XHB4$/, /^FUN205-206/, /^SSS013VW/, /^SSS011VW/, /^SSS036VW/, /^SSS037VW/, /^SSS1306HY/, /^SSS405FD/, /^SSS414FD/, /^SSS408FD/, /^FUN977-978/, /^SSS604MS$/, /^SSS055VW$/, /^PFR22/];   // PFR22: pausado pelo dono em 28/12 (README 233)
  // 18/12/2026 (README 218): SEGURADOS ate o dono decidir - replicas de 15/12 publicadas no preco do rascunho dele + 8% (REGRAS 12 item 14); chave 'SKU|preco cheio'
  const SEG = { 'SSS901RN|151.09': 1, 'SSS905RN-MH8|181.04': 1, 'SSS905RN|158.65': 1, 'FUN102-103|113.29': 1, 'FUN240-2-LH1|125.8': 1 };
  const SH = { SSS: '1108318', MP: '1223200', GER: '1188127', BEL: '1204662', SSL: '1079313', MG: '1134187' };
  const mode = arr => { const m = {}; arr.forEach(v => m[v] = (m[v] || 0) + 1); const e = Object.entries(m).sort((a, b) => b[1] - a[1])[0]; return e ? { v: Number(e[0]), n: e[1], share: e[1] / arr.length } : null; };
  const idxSP = async (shop) => { const all = []; for (let p = 1; p <= 30; p++) { const d = await post('/api/shopee/product/index?pageNum=' + p, { state: 'online', productState: 'NORMAL', sortName: 3, sortValue: 0, pageNum: p, pageSize: 300, shopIds: shop }); if (d.code !== 0) throw new Error('index shopee ' + d.code); const Lx = (d.data && d.data.list) || []; for (const it of Lx) if (String(it.shopId) === shop) all.push(it); if (Lx.length < 300) break; } return all; };
  const PF = 0.88 / 0.83; // Premium = Classico x 0,88/0,83 (comissao 12% x 17%; dono 19/12/2026, README 220)
  const pullMLlt = async () => { const o = []; for (let p = 1; p <= 60; p++) { const d = await post('/api/mercado/user-product/index', { dataType: 2, hasCatalogProduct: 0, state: 'online', productState: 'active', sortName: 3, sortValue: 0, pageNum: p, pageSize: 300 }); const Lx = (d.data && d.data.list) || []; for (const it of Lx) o.push({ shopId: String(it.shopId), sku: String(it.itemSku || '').trim(), price: it.price, item: it.itemId, lt: it.listingTypeId || '' }); if (Lx.length < 300) break; } return o; };
  PX4.refs = (sss) => {
    const by = {}; for (const x of sss) { if (x.hasVariation) continue; const s = String(x.itemSku || '').trim(); if (s) (by[s] = by[s] || []).push(x); }
    const REF = {};
    for (const [s, Lx] of Object.entries(by)) { const m = mode(Lx.map(x => c2(x.price))); if (!m || m.share < 0.6) continue; const at = Lx.filter(x => c2(x.price) === m.v && Number(x.isPromotion) && Number(x.salePrice) > 0 && Number(x.salePrice) < m.v); const f = at.length ? mode(at.map(x => c2(x.salePrice))) : null; REF[s] = { ref: m.v, fin: f && f.share >= 0.6 ? f.v : Math.ceil(m.v * 92 - 1e-6) / 100 }; }
    for (const [s, v] of Object.entries(TGT)) REF[s] = { ref: v, fin: Math.ceil(v * 92 - 1e-6) / 100 };
    return REF;
  };
  const classify = (sku, price, sale, REF, hasVar) => {
    if (hasVar) return 'variacao'; if (!sku) return 'sem SKU'; if (FORA.some(r => r.test(sku))) return 'fora (espera/pausado/teto proprio)'; const r = REF[sku]; if (!r) return 'sem referencia';
    if (price <= r.ref + 0.01) return price < r.ref - 0.01 ? 'abaixo do ref (so relatorio)' : 'no preco';
    if (sale > 0 && sale <= r.fin + 0.01) return 'acima, promocao ja no final';
    if (SEG[sku + '|' + price]) return 'segurado - preco do rascunho + 8% (dono decide)';
    return (price - r.ref) / r.ref > 0.25 ? 'acima de 25% (conferir SKU/tipo)' : 'ACIMA - DESCONTO';
  };
  const promoBody = (p, rows, stt) => ({ shopId: p.shop, promotionName: p.name, startTime: String(p.start), endTime: String(p.end), enableAutoRenew: 0, promotionId: p.pid, id: p.id,
    promotionProductStr: JSON.stringify(rows.map(x => ({ itemId: Number(x.item), promotionPrice: Number(x.target).toFixed(2), purchaseLimit: stt === 'update' ? 0 : null, hasVariation: 0, editStatus: stt, totalReservedStock: '' }))), deleteActivityProducts: '[]' });
  const promoCall = async (p, rows, stt) => { const r = await post('/api/shopee/promotion/add', promoBody(p, rows, stt)); const d = r.data || {}; return { ok: r.code === 0 && /success/.test(String(d.state || '')), msg: r.code + ' ' + String(d.state || r.msg || '').replace('Error.', '') }; };
  async function applyShopee(T) {
    const li = await post('/api/shopee/promotion/index', { pageNum: 1, pageSize: 100 });
    const PR = ((((li.data || {}).page || {}).list) || []).filter(x => [SH.MP, SH.GER].includes(String(x.shopId)) && /ongoing|upcoming/i.test(String(x.status))).map(r => ({ id: String(r.idStr || r.id), pid: String(r.promotionId), name: r.promotionName, shop: String(r.shopId), start: r.startTime, end: r.endTime, n: Number(r.productCount) }));
    const inP = {}; for (const p of PR) { const d = await post('/api/shopee/promotion/detail', { id: p.id }); const Lx = (d.data && d.data.shopeeProductList) || []; p.n = Lx.length; for (const it of Lx) (inP[String(it.itemId)] = inP[String(it.itemId)] || []).push(p); }
    for (const x of T) x.target = Math.max(x.fin, Math.ceil(x.price * 50 - 1e-6) / 100);   // teto da Shopee: 50%
    const upd = {}, add = {};
    for (const x of T) { const ps = inP[x.item] || []; x.promos = ps.map(p => p.name); if (ps.length) ps.forEach(p => (upd[p.id] = upd[p.id] || { p, rows: [] }).rows.push(x)); else (add[x.shop] = add[x.shop] || []).push(x); }
    for (const { p, rows } of Object.values(upd)) for (let i = 0; i < rows.length; i += 50) {
      const part = rows.slice(i, i + 50); let r = await promoCall(p, part, 'update');
      if (r.ok) { part.forEach(x => x['ok_' + p.name] = 1); L('update ' + p.name + ' ' + part.length + ' ok'); }
      else { L('update ' + p.name + ' ' + part.length + ' ' + r.msg + ' -> item a item'); for (const x of part) { r = await promoCall(p, [x], 'update'); x['ok_' + p.name] = r.ok ? 1 : 0; if (!r.ok) L('  falhou ' + x.sku + ' ' + x.item + ' ' + r.msg); await sl(1200); } }
      await sl(1500);
    }
    for (const [shop, rows] of Object.entries(add)) { const p = PR.filter(q => q.shop === shop).sort((a, b) => a.n - b.n)[0]; if (!p || p.n + rows.length > 990) { rows.forEach(x => x.semPromo = 1); L('sem promocao com vaga na loja ' + shop + ' (' + rows.length + ')'); continue; }
      for (let i = 0; i < rows.length; i += 50) { const part = rows.slice(i, i + 50); const r = await promoCall(p, part, 'add'); part.forEach(x => x['ok_' + p.name] = r.ok ? 1 : 0); L('add ' + p.name + ' ' + part.length + ' ' + r.msg); await sl(1500); } }
    T.forEach(x => { const ks = Object.keys(x).filter(k => k.startsWith('ok_')); x.feito = ks.length && ks.every(k => x[k]) ? 1 : 0; });
  }
  async function applyMagalu(T) {
    for (const x of T) {
      try { const e = await get('/api/magalu/product/edit?id=' + x.id); const b = e.data || {}; if (c2(b.price) !== x.price || String(b.sku || '').trim() !== x.sku) { x.feito = 0; x.obs = 'mudou antes de gravar'; continue; }
        const body = { id: x.id, shopId: SH.MG, site: 'BR', title: b.title, sku: b.sku, description: b.description, sourceUrl: '', brand: b.brand || 'SSS LIGHT', warrantyTime: Number(b.warrantyTime || 3), nbmOrigin: b.nbmOrigin || '0', condition: b.condition || 'NEW', ncm: b.ncm || '85122011', taxReplacement: Number(b.taxReplacement || 0), attributes: b.attributes, hasVariation: 0, price: Number(b.price), salePrice: x.fin, quantity: Number(b.quantity), hasEan: Number(b.hasEan || 0), dimensions: b.dimensions, mainImage: b.mainImage, variationList: null, op: 2 };
        const r = await pj('/api/magalu/product/add', body); x.feito = r.code === 0 ? 1 : 0; if (r.code !== 0) x.obs = r.code + ' ' + String(r.msg).slice(0, 60);
      } catch (err) { x.feito = 0; x.obs = 'exc ' + err.message; }
      await sl(2000);
    }
  }
  PX4.run = async (opt = {}) => {
    PX4.st = 'lendo'; PX4.log = []; const R = PX4.R = {};
    try {
      const sss = await idxSP(SH.SSS); const REF = PX4.REF = PX4.refs(sss);
      const mp = await idxSP(SH.MP), ger = await idxSP(SH.GER);
      const out = { sum: {}, apply: [], conferir: [], bel: [] };
      const add = (shop, k) => { const kk = shop + ' | ' + k; out.sum[kk] = (out.sum[kk] || 0) + 1; };
      for (const [shop, rows] of [['MULTIPARTS', mp], ['GERSON', ger]]) for (const x of rows) {
        const sku = String(x.itemSku || '').trim(), price = c2(x.price), sale = Number(x.isPromotion) ? c2(x.salePrice) : 0; const k = classify(sku, price, sale, REF, x.hasVariation); add(shop, k);
        const row = { pl: 'SP', shopName: shop, shop: shop === 'MULTIPARTS' ? SH.MP : SH.GER, id: String(x.idStr), item: String(x.itemId), sku, t: x.name, price, sale, ref: REF[sku] && REF[sku].ref, fin: REF[sku] && REF[sku].fin };
        if (k === 'ACIMA - DESCONTO') out.apply.push(row); else if (/conferir/.test(k)) out.conferir.push(row);
      }
      // 22/12/2026: MAGALU DESATIVADA PELO DONO ("magalo eu desativei ja , pode tirar das rotinas") - nem le a loja; so com opt.magalu === true
      const mg = []; if (opt.magalu === true) for (let p = 1; p <= 5; p++) { const d = await post('/api/magalu/product/index', { state: 'online', sortName: 3, sortValue: 0, pageNum: p, pageSize: 300 }); const Lx = (d.data && d.data.list) || []; mg.push(...Lx); if (Lx.length < 300) break; }
      for (const x of mg.filter(x => x.productStatus === 'active')) {
        const sku = String(x.sku || '').trim(), price = c2(x.price), sale = c2(x.salePrice || 0); let k = classify(sku, price, sale, REF, 0);
        if (k === 'ACIMA - DESCONTO' && (price - REF[sku].ref) / REF[sku].ref < 0.01) k = 'no preco (diferenca < 1%)'; add('Magalu', k);
        const row = { pl: 'MG', shopName: 'Magalu', id: String(x.idStr || x.id), sku, t: x.title, price, sale, ref: REF[sku] && REF[sku].ref, fin: REF[sku] && REF[sku].fin };
        if (k === 'ACIMA - DESCONTO') out.apply.push(row); else if (/conferir/.test(k)) out.conferir.push(row);
      }
      // 19/12/2026 (Premium no ML, README 220): a referencia da SS LIGHT sai SO dos Classicos (gold_special); o Premium (gold_pro) da BELLIPARTS
      // compara com o Classico x 0,88/0,83. Premium antigo no preco do Classico fica numa linha propria (REGRAS 12 item 23).
      const ml = await pullMLlt(); const ssl = {}; for (const x of ml.filter(x => x.shopId === SH.SSL && x.lt !== 'gold_pro')) (ssl[x.sku] = ssl[x.sku] || []).push(c2(x.price));
      for (const x of ml.filter(x => x.shopId === SH.BEL)) { const m = ssl[x.sku] ? mode(ssl[x.sku]) : null; const p = c2(x.price); const prem = x.lt === 'gold_pro'; const ref = m ? (prem ? c2(m.v * PF) : m.v) : 0; let k;
        if (!m || m.share < 0.6) k = 'sem referencia'; else if (Math.abs(p - ref) <= 0.01) k = prem ? 'Premium igual a SS LIGHT x 1,0602' : 'igual a SS LIGHT'; else if (prem && Math.abs(p - m.v) <= 0.01) k = 'Premium antigo no preco do Classico (dono decide)';
        else if (p > ref) { k = 'acima da SS LIGHT (so relatorio)'; out.bel.push({ sku: x.sku + (prem ? ' Premium' : ''), price: p, ref, item: x.item }); } else k = 'abaixo da SS LIGHT (so relatorio)'; add('BELLIPARTS', k); }
      PX4.out = out;
      if (opt.apply) {
        PX4.st = 'aplicando';
        const sp = out.apply.filter(x => x.pl === 'SP'); if (sp.length) await applyShopee(sp);
        // Magalu: so relatorio desde 07/12 (dono: "esquece por enquanto"); so grava com opt.magalu === true
        const mgA = opt.magalu === true ? out.apply.filter(x => x.pl === 'MG') : []; if (mgA.length) await applyMagalu(mgA);
        // conferencia da Shopee: sync dos ids + releitura do indice
        if (sp.length) { for (let i = 0; i < sp.length; i += 100) { const r = await post('/api/shopee/product/sync', { ids: sp.slice(i, i + 100).map(x => x.id).join(',') }); const key = typeof r.data === 'string' ? r.data : ''; for (let t = 0; t < 60 && key; t++) { await sl(5000); let pm = null; try { const c = await get('/api/check-process?uuid=' + encodeURIComponent(key)); pm = c.data && c.data.processMsg; } catch (e) { } if (!pm || (pm.totalNum && pm.num >= pm.totalNum)) break; } }
          const by = {}; for (const x of (await idxSP(SH.MP)).concat(await idxSP(SH.GER))) by[String(x.idStr)] = x;
          for (const x of sp) { const y = by[x.id]; x.conf = y && Number(y.isPromotion) && Math.abs(c2(y.salePrice) - x.target) <= 0.01 && Math.abs(c2(y.price) - x.price) <= 0.01 ? 1 : 0; } }
      }
      PX4.st = 'fim';
    } catch (e) { PX4.st = 'erro ' + e.message; }
    await __G.idb.set('FX_PX4_' + new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), { at: new Date().toISOString(), out: PX4.out, log: PX4.log });
    return PX4.txt();
  };
  PX4.txt = () => {
    const o = PX4.out; if (!o) return 'PX4: ' + PX4.st;
    const temMG = Object.keys(o.sum).some(k => /^Magalu/.test(k)) || o.apply.some(x => x.pl === 'MG'); // 22/12/2026: a Magalu saiu das rotinas - so aparece no texto quando foi lida (opt.magalu === true)
    const lines = ['PRECOS DAS LOJAS SECUNDARIAS (MULTIPARTS, GERSON, BELLIPARTS' + (temMG ? ', Magalu' : '') + ') - ' + PX4.st];
    for (const [k, v] of Object.entries(o.sum).sort()) lines.push('  ' + k + ': ' + v);
    const sp = o.apply.filter(x => x.pl === 'SP'), mg = o.apply.filter(x => x.pl === 'MG');
    lines.push('DESCONTO APLICADO (preco cheio mantido): Shopee ' + sp.filter(x => x.feito).length + ' de ' + sp.length + ' (conferidos por sync: ' + sp.filter(x => x.conf).length + ')' + (temMG ? '; Magalu ' + mg.filter(x => x.feito).length + ' de ' + mg.length + ' (conferir no sync de amanha)' : ''));
    const g = {}; o.conferir.forEach(x => { const k = x.shopName + ' ' + x.sku + ' (ref ' + x.ref + ')'; g[k] = g[k] || []; g[k].push(x.price); });
    if (o.conferir.length) { lines.push('ACIMA DE 25% - CONFERIR SKU/TIPO (nao mexido): ' + o.conferir.length); for (const [k, v] of Object.entries(g).sort((a, b) => b[1].length - a[1].length).slice(0, 25)) lines.push('  ' + k + ' x' + v.length + ' a ' + Math.min(...v) + '-' + Math.max(...v)); }
    if (o.bel.length) { const b = {}; o.bel.forEach(x => { const k = x.sku + ' ' + x.price + ' x ' + x.ref; b[k] = (b[k] || 0) + 1; }); lines.push('BELLIPARTS ACIMA DA SS LIGHT (so relatorio - preco cheio so com ordem do dono): ' + o.bel.length); for (const [k, v] of Object.entries(b).sort((a, c) => c[1] - a[1]).slice(0, 15)) lines.push('  ' + k + ' (' + v + ')'); }
    return lines.join('\n');
  };
  return 'px4 ok';
})();
