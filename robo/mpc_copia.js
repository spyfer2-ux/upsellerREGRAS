// robo/mpc_copia.js - COPIA DOS ANUNCIOS DE UMA LOJA SHOPEE (MULTIPARTS) PARA AS OUTRAS LOJAS (README secao 181, 04/12/2026)
// Uso (aba PROPRIA do UpSeller, depois do boot):
//   (0,eval)(await (await fetch('https://raw.githubusercontent.com/spyfer2-ux/upsellerREGRAS/main/gerson/gerson_lib.js')).text()); await __G.boot();
//   window.__get=k=>__G.idb.get(k); (0,eval)(await __get('G3_DAYLIB')); await __dayBoot(); await G3.pullAll();
//   (0,eval)(await __get('MP35_CODE'))   // __MPD.desc (descricao padrao 35W / 3 meses) e __G35
//   (0,eval)(<este arquivo>); MPC.SPEC = { <SKU>: {sku, price, ml, sp, mg, stores:['SSL','ISA','SSS','JJ','TKS','MG'], src?} }; MPC.arts();
// SHOPEE (por loja): it = await MPC.spPlan('SSS'); await MPC.spCopy('SSS', it); sis = await MPC.spBuild('SSS', it); await MPC.spSend(it, sis); MPC.spCheck; MPC.promoSP
//   ARMADILHA: save-batch-edit devolve 10001 "product_price" e recusa o LOTE quando um item baixa o preco > ~50% do rascunho -> mandar preco
//   intermediario, publicar e acertar com POST JSON /api/shopee/product/edit-online-price {productId, price}.
// TIKTOK: MPC.TK = [{sku,title,price,html,imgs}] ; MPC.tkRun(lote, publish) (G3.xItem copiando 1 anuncio simples da loja; template do lote 1 reaproveitado)
// ML: MPC.MLC = {sku:{sku,title,price,desc,imgs,pn}} ; MPC.mlHook(); MPC.mlOne('SSL', sku, true) (G3.mlItem + gancho pelo familyName)
// MAGALU: MPC.MGC = {sku:{sku,title,price,html,imgs,ncm}} ; MPC.MGDON = edit de um anuncio ativo ; MPC.mgOne(sku) (add op 1 + op 2; conferir com 2 syncs)
// MAPA: MPC.mapItems(platform, shopId, itens, campoDoItem) - SSS414FD -> SSS405FD; sufixo Led/Xenon e -P caem no SKU base.
(function () {
  const G = window.__G, D = window.__MPD; const M = window.MPC = window.MPC || {};
  M.SHOP = { SSS: '1108318', JJ: '1099666', GER: '1188127', MP: '1223200' };
  M.NOTA = 'https://cf.shopee.com.br/file/sg-11134201-825ar-mw0h3z5qst1i5e';   // arte NOTA FISCAL (penultima na Shopee)
  M.H2 = 'https://cf.shopee.com.br/file/sg-11134201-8259y-mvozfil948av1c';     // arte 2HORAS (ultima na Shopee)
  M.ML_H2 = 'https://image-product.upseller.cn/online-product/398423/common/2026-11-18/20261118151043417001.jpeg';
  M.ML_ENVIO = 'https://image-product.upseller.cn/online-product/398423/common/2026-11-18/20261118151043420001.jpeg';
  const sl = s => new Promise(r => setTimeout(r, s * 1000)); M.sl = sl;
  const norm = s => String(s).toLowerCase().normalize('NFD').split('').filter(c => { const k = c.charCodeAt(0); return k < 768 || k > 879; }).join('');
  const toks = s => new Set(norm(s).split(/[^a-z0-9]+/).filter(Boolean));
  const delta = (a, b) => { let d = 0; a.forEach(x => { if (!b.has(x)) d++; }); b.forEach(x => { if (!a.has(x)) d++; }); return d; };
  const sess = r => { if (r && (r.code === 2001 || /validated\.failed/.test(String(r.msg)))) throw new Error('SESSAO CAIU 2001'); return r; };
  const retry = async fn => { let last; for (let t = 0; t < 4; t++) { try { return sess(await fn()); } catch (e) { if (/SESSAO/.test(e.message)) throw e; last = e; await sl(5 * (t + 1)); } } throw last; };
  M.post = (u, b) => retry(() => G.post(u, b)); M.pj = (u, b) => retry(() => G3.pj(u, b));
  M.idx = async (state, shop) => { const all = []; for (let p = 1; p <= 30; p++) { const d = await M.post('/api/shopee/product/index?pageNum=' + p, { state, sortName: 3, sortValue: 0, pageNum: p, pageSize: 300, shopIds: String(shop) }); if (d.code !== 0) throw new Error('idx ' + d.code); const L = (d.data || {}).list || []; for (const it of L) if (String(it.shopId) === String(shop)) all.push(it); if (L.length < 300) break; } return all; };
  M.pn = sku => String(sku).replace(/-P$/, '').replace(/-(L|M|X)(H1|H3|H4|H7|H8|H11|H16|H27|HB3|HB4)$/, '');
  M.whTarget = sku => sku === 'SSS414FD' ? 'SSS405FD' : M.pn(sku);
  M.arts = () => { const f = {}; for (const x of G3.rows.filter(x => x.pl === 'SP')) for (const u of x.img || []) { const h = u.split('/').pop(); (f[h] = f[h] || new Set()).add(String(x.sku).replace(/-.*/, '')); } M.ART = new Set(Object.keys(f).filter(h => f[h].size >= 10)); return M.ART.size; };
  M.prodImgs = p => { const o = []; for (const u of String(p.mainImage || '').split('|').filter(Boolean)) { if (M.ART.has(u.split('/').pop())) continue; if (!o.includes(u)) o.push(u); } return o; };
  M.descOk = (sku, t) => { const e = []; if (/\bH11\b/i.test(t)) e.push('H11'); if (/55\s?W/i.test(t)) e.push('55W'); if (!/35W/.test(t)) e.push('sem35W'); if (!/3 meses/.test(t)) e.push('garantia'); if (/-MH/.test(sku) && !/led/i.test(t)) e.push('semLed'); if (/-XH/.test(sku) && !/xenon/i.test(t)) e.push('semXenon'); if (/multiparts|shopee|mercado livre|gerson|jhonjhon|isadora|bellip/i.test(t)) e.push('loja'); if (t.length < 300 || t.length > 3000) e.push('tam' + t.length); return e; };
  // ---------- SHOPEE ----------
  M.spPlan = async (code) => {
    const dst = M.SHOP[code]; const rowsDst = G3.rows.filter(x => x.shopId === dst); const dr = await M.idx('draft', dst);
    const taken = rowsDst.map(x => ({ t: toks(x.t), s: x.t })).concat(dr.map(x => ({ t: toks(x.name), s: x.name })));
    const want = Object.values(M.SPEC).filter(s => s.stores.includes(code) && s.sp); const cand = {};
    for (const s of want) cand[s.sku] = G3.rows.filter(x => x.shopId === M.SHOP.MP && x.st === 'NORMAL' && x.sku === s.sku).slice(0, 6).map(x => x.id);
    const ids = [...new Set(Object.values(cand).flat())]; const P = {};
    for (let i = 0; i < ids.length; i += 100) { const fr = await M.pj('/api/shopee/product/batch-edit-index', ids.slice(i, i + 100)); (fr.data || []).forEach(p => P[String(p.idStr)] = p); }
    const items = [];
    for (const s of want) {
      if (rowsDst.some(x => x.sku === s.sku && (x.st === 'NORMAL' || x.st === 'REVIEWING'))) { items.push({ sku: s.sku, skip: 'ja tem' }); continue; }
      let L = cand[s.sku]; if (s.src) L = [s.src].concat(L.filter(i => i !== s.src));
      const ps = L.map(i => P[i]).filter(p => p && !p.hasVariation); let src = s.src ? ps.find(p => String(p.idStr) === s.src) : null; if (!src) src = ps.sort((a, b) => M.prodImgs(b).length - M.prodImgs(a).length)[0];
      if (!src) { items.push({ sku: s.sku, skip: 'sem origem sem variacao' }); continue; }
      const tt = toks(s.sp); let minD = 99, near = ''; for (const t of taken) { const d = delta(tt, t.t); if (d < minD) { minD = d; near = t.s; } }
      items.push({ sku: s.sku, src: String(src.idStr), srcName: src.name, title: s.sp, price: s.price, minD, near: minD < 3 ? near : '' }); taken.push({ t: tt, s: s.sp });
    }
    return items;
  };
  // origem de outro SKU (ex.: kit base) -> it.srcSku; fotos de outro anuncio -> it.imgSrc
  M.spCopy = async (code, items) => {
    const dst = M.SHOP[code]; const pre = new Set((await M.idx('draft', dst)).map(x => String(x.idStr || x.id)));
    for (const it of items) { if (it.draft || it.copied) continue; const j = await M.pj('/api/shopee/product/copy-shopee-product', { id: it.src, shopCountVoList: [{ count: '1', shopId: dst }] }); it.copied = j.code === 0 ? 1 : 'code ' + j.code; await sl(1); }
    for (let t = 0; t < 12; t++) { await sl(8); const dr = (await M.idx('draft', dst)).filter(x => !pre.has(String(x.idStr || x.id))); const used = new Set(items.filter(x => x.draft).map(x => x.draft));
      for (const it of items) { if (it.draft || it.copied !== 1) continue; const c = dr.find(x => !used.has(String(x.idStr || x.id)) && String(x.itemSku || '').trim() === (it.srcSku || it.sku) && x.name === it.srcName); if (c) { it.draft = String(c.idStr || c.id); used.add(it.draft); } }
      if (items.every(x => x.draft || x.copied !== 1)) break; }
    return items.filter(x => !x.draft).map(x => x.sku + ' ' + x.copied);
  };
  M.spBuild = async (code, items) => {
    const dst = M.SHOP[code]; const act = G3.rows.filter(x => x.shopId === dst && x.st === 'NORMAL').slice(0, 6).map(x => x.id);
    const LOG = ((await M.pj('/api/shopee/product/batch-edit-index', act)).data || []).map(p => p.logistics).find(Boolean); if (!LOG) throw new Error('sem logistica');
    const need = items.filter(x => x.imgSrc && !x.imgs && !x.sent); if (need.length) { const fr = await M.pj('/api/shopee/product/batch-edit-index', need.map(x => x.imgSrc)); const Q = {}; (fr.data || []).forEach(p => Q[String(p.idStr)] = p); need.forEach(x => { if (Q[x.imgSrc]) x.imgs = M.prodImgs(Q[x.imgSrc]); }); }
    const ids = items.filter(x => x.draft && !x.sent).map(x => x.draft); const P = {};
    for (let i = 0; i < ids.length; i += 100) { const fr = await M.pj('/api/shopee/product/batch-edit-index', ids.slice(i, i + 100)); (fr.data || []).forEach(p => P[String(p.idStr)] = p); }
    const out = [];
    for (const it of items) {
      if (!it.draft || it.sent) continue; const p = P[it.draft]; if (!p) { it.err = 'rascunho nao lido'; continue; } if (p.hasVariation) { it.err = 'variacao'; continue; }
      p.logistics = LOG; const d = D.desc(p, it.dsku || it.sku, it.title).text; const de = M.descOk(it.dsku || it.sku, d); if (de.length) { it.err = 'desc ' + de; continue; }
      const si = G.buildSaveItem(p, { newSku: it.sku, newTitle: it.title, newDesc: d });
      si.price = it.price; si.stock = 10; si.weight = 0.85; si.packageLength = 35; si.packageWidth = 25; si.packageHeight = 25;
      const dp = Number(p.price || 0); if (dp && (dp - it.price) / dp > 0.45) { si.price = Math.ceil(dp * 0.56); it.fixPrice = si.price; }
      const prod = it.imgs && it.imgs.length >= 2 ? it.imgs : M.prodImgs(p); if (prod.length < 2) { it.err = 'poucas fotos'; continue; }
      si.mainImage = prod.slice(0, 7).concat([M.NOTA, M.H2]).join('|');
      try { const a = JSON.parse(si.attributes || '[]'); const pn = a.find(x => x.attribute_id === 102293); if (pn && pn.attribute_value_list && pn.attribute_value_list[0]) { pn.attribute_value_list[0].original_value_name = M.pn(it.sku); pn.attribute_value_list[0].value_id = 0; si.attributes = JSON.stringify(a); } } catch (e) { }
      out.push(si);
    }
    return out;
  };
  M.spSend = async (items, sis, isPublish) => {
    const blob = await G.zipFn(G.jsonStrFn(sis), 'shopeeGlobalSave.txt'); const fd = new FormData(); fd.append('file', blob); fd.append('isPublish', isPublish || 1); fd.append('anyway', false);
    const r = await fetch('/api/shopee/product/save-batch-edit', { method: 'POST', body: fd, credentials: 'include' }); const res = JSON.parse(G.fixIds(await r.text())); sess(res);
    if (res.code === 0) { const set = new Set(sis.map(s => String(s.id))); items.forEach(x => { if (set.has(x.draft)) { x.sent = 1; x.task = res.data; } }); }
    return { code: res.code, msg: String(res.msg || '').slice(0, 120), task: res.data };
  };
  M.spCheck = async (code, items) => {
    const dst = M.SHOP[code]; const by = {}; items.forEach(x => { if (x.draft) by[x.draft] = x; }); const st = {};
    for (const state of ['draft', 'publishing', 'fail', 'online']) for (const it of await M.idx(state, dst)) { const x = by[String(it.idStr || it.id)]; if (!x) continue; x.state = state; x.pst = it.productStatus || ''; x.newItem = it.itemId ? String(it.itemId) : null; x.okT = it.name === x.title; x.okS = String(it.itemSku || '').trim() === x.sku; x.pr = it.price; x.errMsg = state === 'fail' ? String(it.errMsg || '').slice(0, 160) : ''; const k = state + (x.pst ? '/' + x.pst : ''); st[k] = (st[k] || 0) + 1; }
    return st;   // fail com Image_API_error -> POST /api/shopee/product/batch-publish {ids, anyway:false}; depois edit-online-price nos it.fixPrice
  };
  M.promoSP = async (code, items) => {   // 8% (nunca acima): promocao ongoing da loja com vaga (< 990)
    const dst = M.SHOP[code]; const pr = await M.post('/api/shopee/promotion/index', { pageNum: 1, pageSize: 100 });
    const promos = ((pr.data && pr.data.page && pr.data.page.list) || []).filter(p => /ongoing/i.test(String(p.status)) && String(p.shopId) === dst && Number(p.productCount) < 990).sort((a, b) => Number(a.productCount) - Number(b.productCount));
    const todo = items.filter(x => x.newItem && x.state === 'online' && x.pst === 'NORMAL' && !x.promo); const res = [];
    for (const p of promos) { const room = 990 - Number(p.productCount); const part = todo.filter(x => !x.promo).slice(0, Math.min(room, 50)); if (!part.length) break;
      const body = { shopId: String(p.shopId), promotionName: p.promotionName, startTime: String(p.startTime), endTime: String(p.endTime), enableAutoRenew: String(p.enableAutoRenew || 0), promotionProductStr: JSON.stringify(part.map(x => ({ itemId: Number(x.newItem), promotionPrice: (Math.ceil(x.price * 92 - 1e-6) / 100).toFixed(2), purchaseLimit: null, hasVariation: 0, editStatus: 'add', totalReservedStock: '' }))), deleteActivityProducts: '[]', promotionId: String(p.promotionId), id: String(p.idStr || p.id) };
      const r = await G3.post('/api/shopee/promotion/add', body); if (r.code === 0 && /success/.test(String(r.data && r.data.state))) part.forEach(x => x.promo = p.promotionName); res.push(p.promotionName + ' ' + part.length + ' ' + r.code); await sl(2); }
    return res;
  };
  // ---------- TIKTOK ----------
  M.tkFix = (batch, key) => (ps, id) => { const S = G3.xs[key]; const it = batch[S.drafts.indexOf(id)]; if (!it) throw new Error('item ' + id);
    ps.set('itemSku', it.sku); ps.set('price', String(it.price)); ps.set('description', it.html); ps.set('imgUrl', it.imgs.join('|')); if (ps.has('mainImage')) ps.set('mainImage', it.imgs.join('|'));
    for (const k of ['externalProductId', 'barcode']) if (ps.has(k)) ps.set(k, ''); for (const [k, v] of [['packageWeight', '0.85'], ['packageLength', '35'], ['packageWidth', '25'], ['packageHeight', '25']]) if (ps.has(k)) ps.set(k, v); it.draft = id; it.key = key; };
  M.tkRun = async (bi, publish, origin) => {   // origin: anuncio SIMPLES ativo da loja, ex. {id:'27379422487699938', sku:'SSS405FD'}
    origin = origin || M.TK_ORIGIN || { id: '27379422487699938', sku: 'SSS405FD' };
    const all = M.TK.filter(x => !x.skip); const batch = all.slice(bi * 10, bi * 10 + 10); const key = 'STK|MPC' + (bi + 1); if (!batch.length) return 'vazio';
    if (bi > 0 && !(G3.xs[key] && G3.xs[key].tpl) && G3.xs['STK|MPC1'] && G3.xs['STK|MPC1'].tpl) { G3.xs[key] = G3.xs[key] || { key, n: batch.length, drafts: [], done: [], fail: [] }; G3.xs[key].tpl = G3.xs['STK|MPC1'].tpl; }
    const S = await G3.xItem({ pl: 'TK', shop: 'STK', shopId: '1111840', type: 'MPC' + (bi + 1), n: batch.length, origin, titles: batch.map(x => x.title) }, { publish: !!publish, fix: M.tkFix(batch, key) });
    return { key, drafts: S.drafts.length, done: S.done.length, fail: S.fail, err: S.err, pub: S.pub };
  };
  // ---------- MERCADO LIVRE ----------
  M.mlHook = () => { if (!window.__pjOrigM) window.__pjOrigM = G3.pj; M.MLX = {}; for (const c of Object.values(M.MLC)) M.MLX[c.title] = c;
    G3.pj = async (path, body) => { try { if (M.MLON && path === '/api/mercado/user-product/add' && body && body.familyName && M.MLX[body.familyName]) { const c = M.MLX[body.familyName]; const up = body.userProductList[0]; const it = up.itemList[0];
      up.itemSku = c.sku; up.mainImage = c.imgs.join('|'); it.price = c.price; it.description = c.desc;
      const a = JSON.parse(up.attributes || '[]'); for (const x of a) if (x.id === 'PART_NUMBER' || x.id === 'SELLER_SKU') { const v = x.id === 'PART_NUMBER' ? c.pn : c.sku; if ('value_name' in x) x.value_name = v; if ('valueName' in x) x.valueName = v; if ('value_id' in x) x.value_id = null; if ('valueId' in x) x.valueId = null; if (Array.isArray(x.values)) x.values = [{ name: v }]; } up.attributes = JSON.stringify(a); } } catch (e) { M.MLHERR = e.message; }
      return window.__pjOrigM(path, body); }; };
  const base = s => M.pn(s);
  M.FALLBACK = M.FALLBACK || { 'SSS603MS': 'SSS623MS-MH8', 'FUN108-109-MDM387-388': 'FUN102-103', 'SSS011VW': 'SSS013VW' };
  M.mlOrigin = (shopId, sku) => { const b = base(sku); let c = G3.rows.filter(x => x.pl === 'ML' && x.shopId === shopId && x.st === 'active' && base(x.sku) === b); if (!c.length && M.FALLBACK[b]) c = G3.rows.filter(x => x.pl === 'ML' && x.shopId === shopId && x.st === 'active' && x.sku === M.FALLBACK[b]); return c[0] || null; };
  M.mlCheck = async (key, c) => { const S = G3.st[key]; const r = []; for (const id of S.done) { const e = await G3.get('/api/mercado/user-product/edit?id=' + id + '&dataType=2'); const up = e.data.userProductList[0]; const it = up.itemList[0]; let pn = '?'; try { const p = JSON.parse(up.attributes).find(a => a.id === 'PART_NUMBER'); pn = p ? (p.value_name || p.valueName) : 'sem'; } catch (x) { } r.push({ ok: up.itemSku === c.sku && Number(it.price) === c.price && it.description === c.desc && String(up.mainImage).split('|').length === c.imgs.length && e.data.familyName === c.title && pn === c.pn }); } return r; };
  M.mlOne = async (shopCode, sku, publish) => {
    const sh = { SSL: '1079313', ISA: '1104549' }[shopCode]; const c = M.MLC[sku]; const o = M.mlOrigin(sh, sku); if (!o) return sku + ' sem origem';
    const it = { shop: shopCode, shopId: sh, pl: 'ML', sku: o.sku, type: 'MPC|' + sku, n: 1, origin: { id: o.id, item: o.item, sku: o.sku }, titles: [c.title] };
    M.MLON = 1; let S; try { S = await G3.mlItem(it, { publish: false }); } finally { M.MLON = 0; }
    if (S.err) return sku + ' ERR ' + S.err; if (!S.done.length) return sku + ' incompleto';
    const ch = await M.mlCheck(S.key, c); if (!ch.every(x => x.ok)) return sku + ' conferencia ' + JSON.stringify(ch);
    if (!publish) return sku + ' rascunho ok';
    S = await G3.mlItem(it, { publish: true }); return sku + ' pub ' + !!S.published;
  };
  // depois: compatibilidade (G3.vehiclesOf da origem ou G3.catVeh(marca, modelo, ano0, ano1) pelo carro do titulo) -> G3.setVehicles 1 por vez e conferir ao vivo;
  // desconto: POST JSON /api/mercado/product/batch-create-promotion [{id, dealPrice: floor(p*0,92), promotionStartDate, promotionFinishDate}] (pular final 79,00-85,78; BELLIPARTS com desconto desde 15/12);
  // BELLIPARTS: __B.plan(5000) filtrado pelos ids novos da SS LIGHT -> __B.run(Q, lote) -> __B.map()
  // ---------- MAGALU ----------
  M.mgBody = (c) => { const don = M.MGDON; const at = JSON.parse(don.attributes).map(a => a.name === 'Modelo' ? { name: 'Modelo', value: c.sku } : a.name === 'Número de peça' ? { name: 'Número de peça', value: M.pn(c.sku) } : a);
    return { shopId: '1134187', site: 'BR', title: c.title, sku: c.sku, description: c.html, sourceUrl: '', brand: 'SSS LIGHT', warrantyTime: 3, nbmOrigin: '0', condition: 'NEW', ncm: c.ncm, taxReplacement: 0, attributes: JSON.stringify(at), hasVariation: 0, price: c.price, salePrice: Math.ceil(c.price * 92 - 1e-6) / 100, quantity: 10, hasEan: 0, dimensions: don.dimensions, mainImage: c.imgs.join('|'), variationList: null }; };
  M.MGS = M.MGS || {};
  M.mgOne = async (sku) => { const c = M.MGC[sku]; const S = M.MGS[sku] = M.MGS[sku] || {}; if (S.pub) return sku + ' ja'; const b = M.mgBody(c);
    if (!S.id) { const r1 = await M.pj('/api/magalu/product/add', Object.assign({}, b, { op: 1 })); if (r1.code !== 0) return sku + ' op1 ' + r1.code + ' ' + r1.msg; S.id = String(r1.data && (r1.data.idStr || r1.data.id || r1.data)); }
    const r2 = await M.pj('/api/magalu/product/add', Object.assign({}, b, { id: S.id, op: 2 })); if (r2.code === 0) S.pub = 1; return sku + ' id ' + S.id + ' op2 ' + r2.code; };
  // depois: POST form /api/magalu/product/sync {shopIds:'1134187'} 2x; o registro bom e o NOVO (active + itemId); o original vira deleted.
  // ---------- MAPA ----------
  M.WH = M.WH || {};
  M.whId = async (sku, pl) => { const k = pl + '|' + sku; if (M.WH[k] !== undefined) return M.WH[k]; const s = await M.pj('/api/sku/search-sku', { pageNum: 1, pageSize: 50, searchType: '1', searchValue: sku, saleStatus: 0, searchGroup: null, platform: pl }); const L = (s.data && (s.data.list || s.data)) || []; const hit = (Array.isArray(L) ? L : []).filter(x => String(x.sku || '').trim() === sku); return (M.WH[k] = hit.length === 1 ? String(hit[0].idStr || hit[0].id) : null); };
  M.mapItems = async (pl, shopId, items, key) => {   // pl: shopee | tiktok | mercado (key = MLBU do user product) | magalu
    const res = []; let detected = false;
    for (const it of items) { const item = String(it[key] || ''); if (!item || it.mapOk) continue; const target = M.whTarget(it.sku); const wid = await M.whId(target, pl); if (!wid) { it.map = 'sem produto ' + target; res.push(it.sku + ' sem produto ' + target); continue; }
      let line = null; for (let t = 0; t < 2 && !line; t++) { const d = await M.pj('/api/product-map-sku/index', { platform: pl, shopList: [shopId], pageNum: 1, pageSize: 100, sortName: '0', sortValue: '0', searchType: '2', searchValue: it.sku }); line = ((d.data && d.data.list) || []).find(x => String(x.itemId) === item);
        if (!line && !detected) { const r = await M.pj('/api/product-map-sku/map-detect', { platform: pl, shopList: [shopId] }); detected = true; if (r.code === 0 && r.data) for (let w = 0; w < 30; w++) { await sl(6); let j = null; try { j = await G3.get('/api/check-process?uuid=' + r.data); } catch (e) { } const pm = j && j.data && j.data.processMsg; if (!pm || (pm.totalNum && pm.num >= pm.totalNum)) break; } } }
      if (!line) { it.map = 'linha nao achada'; res.push(it.sku + ' linha nao achada'); continue; }
      if (line.mapStatus && line.sku === target) { it.map = target; it.mapOk = 1; continue; }
      const r2 = await M.pj('/api/product-map-sku/map-group-sku', { platform: pl, skuId: wid, id: String(line.idStr || line.id) }); if (r2.code === 0) { it.map = target; it.mapOk = 1; } else res.push(it.sku + ' erro ' + r2.code); await sl(0.4); }
    return res;   // rodar 2x (a 2a passada confere e regrava o que nao pegou)
  };
  return 'mpc ok';
})();
