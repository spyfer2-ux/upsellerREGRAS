// robo/jjml_lib.js (23/12/2026) - COPIA 1 PARA 1 DOS ANUNCIOS CLASSICOS ATIVOS DA SS LIGHT (ML 1079313) PARA A LOJA NOVA DO ML
// "JohnJohn Parts ML" (shopId 1277594, ligada ao UpSeller em 23/12/2026). README 228; REGRAS 1, 2 e 10.
// Dono 23/12: "agora temos uma loja nova a JOHNJOHN Parts no ML / vamos comecar a copia de anuncios pra ela, sem bloqueio de conta no ML,
// vamos fazer 100 anuncios por dia, comecando pelos itens mais baratos como XH4, e PFR22, nessa loja nao pode fazer promocoes ate alcancar
// as 10 vendas. entao anuncie no valor cheio mesmo. apos as 10 vendas comecamos a dar 8% de desconto".
// Baseada na belliparts/belli.js (README 96 a 100), SEM o G3: usa o PM (robo/prem_lib.js, carregar antes) para as chamadas e a compatibilidade
// e o __G.idb (gerson_lib) so para guardar o andamento (JJML_STATE). O que ja foi copiado e lido AO VIVO na loja nova (nome da familia + SKU),
// entao a lib roda em qualquer Chrome logado, mesmo sem o estado.
// Uso (aba PROPRIA do UpSeller, depois do gerson_lib + __G.boot() e do prem_lib): eval do arquivo; await JJ.load();
//   const P = await JJ.plan(100)   -> fila do dia (mais barato primeiro), P.q = itens, P.fora = motivos, P.hoje = ja criados hoje na loja nova
//   JJ.runBg(P.q)                  -> copia -> casa o rascunho -> confere o rascunho -> publica -> espera -> codigo de barras (se a categoria exigir) -> compatibilidade -> mapa; andamento em JJ.S
//   await JJ.verify()              -> sync + releitura da loja nova: ativos, preco cheio, SEM desconto, compatibilidade
// NUNCA cria promocao: so depois de 10 vendas na loja (JJ.vendas()) e com o dono avisado.
(() => {
  const J = window.JJ = window.JJ || {};
  J.v = '2312d';   // 23/12 noite: TRAVA ENTRE ABAS no J.runBg (navigator.locks 'JJ_RUN') + J.busy (README 229: aba que sai do grupo pode continuar rodando)
  J.SH = '1277594'; J.FROM = '1079313';
  J.DIA_MAX = 100;      // dono: 100 anuncios por dia
  J.HORA_MAX = 60;      // devagar: conta nova ("sem bloqueio de conta no ML")
  // pausados pelo dono (REGRAS 8): nunca copiar. Usa as listas do prem_lib (PAUSED + PAUSAR)
  J.PAUSED = () => (PM.PAUSED || []).concat(PM.PAUSAR || []);
  // fora ate o dono decidir: FL852 (o ML ja excluiu 10 desse SKU na SS LIGHT em 29/10 - conta nova nao arrisca)
  J.FORA = [/^FL852$/];
  const sl = s => new Promise(z => setTimeout(z, s * 1000));
  const day = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const hour = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 13);
  const A38 = String.fromCharCode(38);
  J.log = J.log || [];
  const L = m => { J.log.push(new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 19) + ' ' + m); if (J.log.length > 400) J.log.splice(0, 100); };
  const post = (u, b) => PM.post(u, b), pj = (u, b) => PM.pj(u, b), get = u => PM.get(u);
  const fatal = e => /SESSAO|VERIFICACAO/.test(String(e && e.message));
  const chk = async (uuid, max) => { let pm = null; for (let w = 0; w < (max || 30); w++) { await sl(4); try { const j = await get('/api/check-process?uuid=' + encodeURIComponent(uuid)); pm = j && j.data && j.data.processMsg; if (pm && pm.totalNum && pm.num >= pm.totalNum) break; } catch (e) { if (fatal(e)) throw e; } } return pm; };
  const kf = (fam, sku) => String(fam || '').trim().toLowerCase() + '|' + String(sku || '').trim();
  J.st = J.st || { items: {}, days: {}, hours: {} };
  J.load = async () => { try { const v = await __G.idb.get('JJML_STATE'); if (v) J.st = JSON.parse(v); } catch (e) { } J.st.items = J.st.items || {}; J.st.days = J.st.days || {}; J.st.hours = J.st.hours || {}; return Object.keys(J.st.items).length; };
  J.save = async () => { try { await __G.idb.set('JJML_STATE', JSON.stringify(J.st)); } catch (e) { L('save ' + e.message); } };
  // 23/12/2026 (2312d): so 1 aba roda o lote (mesmo motivo do prem_lib 2312d). await J.busy() -> true se ha lote rodando em QUALQUER aba.
  const LK = (typeof navigator !== 'undefined' && navigator.locks) ? navigator.locks : null;
  J.busy = async () => { if (!LK) return false; const q = await LK.query(); return (q.held || []).some(l => l.name === 'JJ_RUN'); };

  // ---------- leitura (indice do ML, so os campos usados) ----------
  J.list = async (shop, state, ps) => {
    const out = new Map();
    for (const sv of [0, 1]) {
      let total = 0;
      for (let p = 1; p <= 40; p++) {
        const b = { dataType: 2, hasCatalogProduct: 0, state, sortName: 3, sortValue: sv, pageNum: p, pageSize: 300, shopIds: String(shop) };
        if (ps != null) b.productState = ps;
        const d = await post('/api/mercado/user-product/index', b);
        if (d.code !== 0) throw new Error('indice ' + d.code + ' ' + String(d.msg).slice(0, 60));
        const l = (d.data && d.data.list) || []; total = Number((d.data && d.data.total) || 0);
        for (const x of l) if (String(x.shopId) === String(shop)) out.set(String(x.idStr || x.id), {
          id: String(x.idStr || x.id), item: x.itemId, sku: String(x.itemSku || '').trim(), lt: x.listingTypeId, price: Number(x.price), disc: Number(x.discountPrice || 0),
          fin: String(x.promotionFinishDate || '').slice(0, 10), st: x.productStatus, fam: String(x.familyName || x.title || '').trim(), sold: Number(x.soldQuantity || 0),
          up: x.userProductId, cri: String(x.platformCreateTime || x.createTime || '').slice(0, 10), criUp: String(x.createTime || '').slice(0, 10), hv: String(x.hasVariation), fm: String(x.fmIdStr || x.fmId || ''), err: String(x.errMsg || x.reason || '').slice(0, 160), state
        });
        if (l.length < 300) break;
      }
      if (sv === 0 && out.size >= total) break;
    }
    return [...out.values()];
  };
  J.vendas = async () => (await J.list(J.SH, 'online', '')).reduce((a, x) => a + x.sold, 0);

  // ---------- fila do dia: Classicos ativos da SS LIGHT que a loja nova ainda nao tem, do SKU mais barato para o mais caro ----------
  J.plan = async (n) => {
    const src = (await J.list(J.FROM, 'online', 'active')).filter(x => x.st === 'active' && x.lt === 'gold_special');
    const dstOn = await J.list(J.SH, 'online', ''); let dstDr = [], dstFl = [];
    try { dstDr = await J.list(J.SH, 'draft'); } catch (e) { if (fatal(e)) throw e; }
    try { dstFl = await J.list(J.SH, 'fail'); } catch (e) { if (fatal(e)) throw e; }
    const tem = new Set(dstOn.concat(dstDr, dstFl).map(x => kf(x.fam, x.sku)));
    const hoje = dstOn.filter(x => (x.cri || x.criUp) === day()).length + dstDr.filter(x => x.criUp === day()).length + dstFl.filter(x => x.criUp === day()).length;
    const fora = {}; const f = k => { fora[k] = (fora[k] || 0) + 1; };
    const ok = [];
    for (const x of src) {
      if (tem.has(kf(x.fam, x.sku))) { f('ja esta na loja nova'); continue; }
      if (!x.sku) { f('sem SKU'); continue; }
      if (x.hv === '1') { f('com variacao'); continue; }
      if (J.PAUSED().some(r => r.test(x.sku))) { f('SKU pausado pelo dono'); continue; }
      if (J.FORA.some(r => r.test(x.sku))) { f('fora ate o dono decidir (' + x.sku + ')'); continue; }
      if (x.price >= 79 && x.price <= 85.78) { f('preco cheio na faixa 79,00-85,78 (sem desconto ficaria na faixa)'); continue; }
      ok.push(x);
    }
    const by = {}; for (const x of ok) (by[x.sku] = by[x.sku] || []).push(x);
    const skus = Object.keys(by).map(k => ({ k, min: Math.min(...by[k].map(x => x.price)) })).sort((a, b) => a.min - b.min || a.k.localeCompare(b.k));
    for (const s of skus) by[s.k].sort((a, b) => a.price - b.price || b.sold - a.sold || String(a.item).localeCompare(String(b.item)));
    const cabe = Math.max(0, Math.min(n == null ? J.DIA_MAX : n, J.DIA_MAX - hoje));
    const q = []; for (const s of skus) for (const x of by[s.k]) { if (q.length >= cabe) break; q.push({ oid: x.id, item: x.item, sku: x.sku, fam: x.fam, price: x.price, up: x.up, sold: x.sold }); }
    J.P = { dia: day(), origem: src.length, lojaNova: dstOn.length, rascunhos: dstDr.length, falhou: dstFl.length, hoje, falta: ok.length, fora, q, skus: skus.map(s => s.k + ' ' + s.min + ' x' + by[s.k].length) };
    return J.P;
  };

  // ---------- A: copia (1 rascunho por anuncio de origem), 1 por vez ----------
  J.copy = async (items, lot) => {
    let n = 0;
    for (const q of items) {
      if (J.st.items[q.oid] && J.st.items[q.oid].copied) continue;
      let r = null;
      for (let t = 0; t < 3; t++) { try { r = await pj('/api/mercado/user-product/copy', { id: q.oid, shopCountVoList: [{ count: '1', shopId: Number(J.SH) }] }); } catch (e) { if (fatal(e)) throw e; r = { code: -9, msg: String(e.message).slice(0, 60) }; } if (r.code === 0) break; await sl(4); }
      if (!r || r.code !== 0) { L('copia ' + q.item + ' ' + JSON.stringify(r).slice(0, 120)); J.st.items[q.oid] = Object.assign({}, q, { lot, day: day(), step: 'ERRO copia', err: 1 }); continue; }
      if (r.data) await chk(r.data, 20);
      J.st.items[q.oid] = Object.assign({}, q, { lot, day: day(), copied: 1, step: 'copiado' }); n++;
      if (n % 10 === 0) await J.save();
      await sl(1.2);
    }
    await J.save(); return n;
  };
  // ---------- B: casa cada rascunho da loja nova com a origem (nome da familia + SKU) ----------
  J.match = async (lot) => {
    const dr = await J.list(J.SH, 'draft'); const used = new Set(Object.values(J.st.items).map(s => s.draft).filter(Boolean)); let n = 0;
    for (const s of Object.values(J.st.items)) {
      if (s.draft || !s.copied || (lot != null && s.lot !== lot)) continue;
      const d = dr.find(x => !used.has(x.id) && kf(x.fam, x.sku) === kf(s.fam, s.sku)); if (!d) continue;
      s.draft = d.id; s.fm = d.fm; s.dPrice = d.price; s.dLt = d.lt; used.add(d.id); s.step = 'rascunho'; n++;
    }
    await J.save(); return { rascunhos: dr.length, casados: n, sem: Object.values(J.st.items).filter(s => s.copied && !s.draft && (lot == null || s.lot === lot)).length };
  };
  // ---------- C: confere o rascunho antes de publicar: Classico, preco cheio igual ao da origem, mesmo SKU ----------
  J.checkDraft = async (lot) => {
    let ok = 0, bad = 0;
    for (const s of Object.values(J.st.items)) {
      if (!s.draft || s.newItem || s.dOk != null || (lot != null && s.lot !== lot)) continue;
      try {
        const e = await get('/api/mercado/user-product/edit?id=' + s.draft + A38 + 'dataType=2'); const d = e && e.data;
        let u = null, i = null; for (const uu of (d && d.userProductList) || []) for (const ii of uu.itemList || []) { u = u || uu; i = i || ii; }
        const prob = [];
        if (!d || !u || !i) prob.push('sem dados');
        else {
          if (String(d.shopId) !== J.SH) prob.push('loja ' + d.shopId);
          if (i.listingTypeId !== 'gold_special') prob.push('tipo ' + i.listingTypeId);
          if (Math.abs(Number(i.price) - s.price) > 0.005) prob.push('preco ' + i.price + ' x ' + s.price);
          if (String(u.itemSku || '').trim() !== s.sku) prob.push('sku ' + u.itemSku);
          s.dOff = d.officialStoreId || null; s.fm = s.fm || String(d.fmIdStr || d.fmId || ''); s.upc = String(u.upc || '');
        }
        s.dOk = prob.length ? 0 : 1; if (prob.length) { s.step = 'RASCUNHO DIFERENTE: ' + prob.join(', '); s.err = 1; bad++; L('rascunho ' + s.item + ' ' + prob.join(', ')); } else ok++;
      } catch (e) { if (fatal(e)) throw e; L('rascunho ' + s.item + ' ' + e.message); }
      await sl(0.3);
    }
    await J.save(); return { ok, bad };
  };
  // ---------- D: publica (10 por vez) e espera ficar no ar ----------
  J.publish = async (lot) => {
    const todo = Object.values(J.st.items).filter(s => s.draft && s.dOk === 1 && !s.newItem && !s.pub && !s.err && (lot == null || s.lot === lot));
    for (let k = 0; k < todo.length; k += 10) {
      const part = todo.slice(k, k + 10);
      const r = await post('/api/mercado/family-product/batch-publish', { ids: part.map(s => s.fm).join(',') });
      if (r.code !== 0) L('publicar ' + JSON.stringify(r).slice(0, 140));
      part.forEach(s => { s.pub = Date.now(); s.step = 'publicando'; });
      J.st.days[day()] = (J.st.days[day()] || 0) + part.length; J.st.hours[hour()] = (J.st.hours[hour()] || 0) + part.length;
      await J.save(); await sl(4);
    }
    return todo.length;
  };
  J.check = async (lot) => {
    const on = await J.list(J.SH, 'online', ''); const byId = Object.fromEntries(on.map(x => [x.id, x]));
    let fl = []; try { fl = await J.list(J.SH, 'fail'); } catch (e) { if (fatal(e)) throw e; }
    const fById = Object.fromEntries(fl.map(x => [x.id, x]));
    let ok = 0, fail = 0, wait = 0;
    for (const s of Object.values(J.st.items)) {
      if (!s.draft || !s.pub || (lot != null && s.lot !== lot)) continue;
      const x = byId[s.draft];
      if (x && x.item) { s.newItem = x.item; s.newUp = x.up; s.pst = x.st; s.nPrice = x.price; s.nDisc = x.disc; s.pubErr = null; if (!/^ok/.test(s.step || '')) s.step = 'no ar'; ok++; continue; }
      const f = fById[s.draft]; if (f && s.rePub && Date.now() - s.rePub < 90000) { wait++; continue; }
      if (f) { s.pubErr = f.err || 'falhou'; s.step = 'FALHOU: ' + s.pubErr; s.err = 1; fail++; continue; }
      wait++;
    }
    await J.save(); return { ok, fail, wait };
  };
  // ---------- D2: categoria que EXIGE codigo de barras (Mercado.Listings.No_fill_barcode_error; visto em 23/12 na Fita de LED MLB189908): o anuncio de origem
  // nao tem codigo universal e a conta nova nao publica sem ele -> grava no rascunho o CODIGO DE BARRAS DO PRODUTO DO ARMAZEM (o produto em que o
  // anuncio de origem esta mapeado; padrao da casa "6825..." - os anuncios do PFR22 ja usam o do armazem) e publica de novo. Sem codigo no armazem: fica em Falhou e vai para o dono.
  J.BAR = J.BAR || {};
  J.barcodeOf = async (sku) => {
    if (J.BAR[sku] !== undefined) return J.BAR[sku];
    let code = '';
    try {
      const src = await J.mlines(J.FROM, sku); const ids = [...new Set(src.filter(x => Number(x.mapStatus) === 1 && x.skuId).map(x => String(x.skuId)))];
      if (ids.length === 1) { const d = await pj('/api/sku/detail-single', { id: ids[0] }); code = String((d.data && d.data.barcode) || '').trim(); }
    } catch (e) { if (fatal(e)) throw e; }
    if (!/^\d{12,14}$/.test(code)) code = '';
    return (J.BAR[sku] = code);
  };
  J.setUpc = async (s, code) => {
    const e = await get('/api/mercado/user-product/edit?id=' + s.draft + A38 + 'dataType=2'); const d = e.data; const u = d.userProductList[0], i = u.itemList[0];
    const body = {
      fmId: String(d.fmIdStr || d.fmId), familyCode: d.familyCode, state: 'draft', shopId: Number(d.shopId), siteId: d.siteId, categoryId: d.categoryId, familyName: d.familyName,
      sourceUrl: '', sourceVideoUrl: '', officialStoreId: d.officialStoreId || null, flexShipping: d.flexShipping,
      userProductList: [{
        id: String(u.idStr || u.id), attributes: u.attributes, hasVariation: 0, availableQuantity: u.quantity, itemSku: u.itemSku, sourceVideoUrl: '', upc: String(code), noUpcReasonTxt: '', quantity: u.quantity, mainImage: u.mainImage,
        itemList: [{ id: String(i.idStr || i.id), channels: i.channels, price: i.price, mshopPrice: i.mshopPrice, listingTypeId: i.listingTypeId, tags: null, conditionInfo: i.conditionInfo, saleTerms: i.saleTerms, preOrder: i.preOrder || 0, description: i.description, shipping: i.shipping, mshopShipping: i.mshopShipping, flexShipping: i.flexShipping }],
        shippingList: u.shippingList, flexShipping: u.flexShipping
      }], op: 1
    };
    return pj('/api/mercado/user-product/add', body);
  };
  J.fixBarcode = async (lot) => {
    const bad = Object.values(J.st.items).filter(s => s.draft && !s.newItem && /No_fill_barcode/.test(String(s.pubErr || '') + String(s.step || '')) && !s.upcFix && (lot == null || s.lot === lot));
    let ok = 0, sem = 0; const pub = [];
    for (const s of bad) {
      const code = await J.barcodeOf(s.sku);
      if (!code) { s.step = 'FALHOU: a categoria exige codigo de barras e o produto do armazem nao tem'; sem++; continue; }
      try { const r = await J.setUpc(s, code); if (r.code === 0) { s.upcFix = code; s.err = 0; s.pubErr = null; s.step = 'publicando'; pub.push(s); ok++; } else { s.step = 'FALHOU: codigo de barras nao gravou: ' + String(r.msg || '').slice(0, 60); L('upc ' + s.item + ' ' + String(r.msg).slice(0, 80)); } } catch (e) { if (fatal(e)) throw e; L('upc ' + s.item + ' ' + e.message); }
      await sl(0.5);
    }
    for (let k = 0; k < pub.length; k += 10) { const part = pub.slice(k, k + 10); const r = await post('/api/mercado/family-product/batch-publish', { ids: part.map(s => s.fm).join(',') }); if (r.code !== 0) L('republicar ' + JSON.stringify(r).slice(0, 140)); part.forEach(s => { s.rePub = Date.now(); }); await sl(4); }
    await J.save(); return { n: bad.length, ok, sem };
  };
  // ---------- E: compatibilidade igual a da origem (fila do PM, 1 por vez) e conferencia AO VIVO ----------
  J.compat = async (lot) => {
    const todo = Object.values(J.st.items).filter(s => s.newItem && s.vehN == null && (lot == null || s.lot === lot)); let com = 0, sem = 0;
    for (const s of todo) {
      try {
        const v = await PM.vehOf(s.item, J.FROM);
        if (v && v.ids && v.ids.length) { s.vehN = v.ids.length; const r = await PM.setVeh(s.draft, v.ids, J.SH); s.vset = r && r.code === 0 ? 1 : 0; com++; }
        else if (v && v.err && !/without_autoparts/.test(v.err)) { L('compat origem ' + s.item + ' ' + v.err); }
        else { s.vehN = 0; sem++; }
      } catch (e) { if (fatal(e)) throw e; L('compat ' + s.item + ' ' + e.message); }
      await sl(0.6);
    }
    await J.save(); return { com, sem };
  };
  J.vcheck = async (lot, tries) => {
    const todo = Object.values(J.st.items).filter(s => s.newItem && s.vehN > 0 && !(s.vehLive >= s.vehN) && (lot == null || s.lot === lot)); let ok = 0, re = 0, bad = 0;
    for (const s of todo) {
      try {
        let v = await PM.vehOf(s.newItem, J.SH); let n = v.ids ? v.ids.length : 0;
        for (let t = 0; t < (tries || 2) && n < s.vehN; t++) { const c = await PM.vehOf(s.item, J.FROM); if (!c.ids || !c.ids.length) break; await PM.setVeh(s.draft, c.ids, J.SH); await sl(5 + t * 5); v = await PM.vehOf(s.newItem, J.SH); n = v.ids ? v.ids.length : 0; if (n >= s.vehN) re++; }
        s.vehLive = n; if (n >= s.vehN) ok++; else bad++;
      } catch (e) { if (fatal(e)) throw e; bad++; }
      await sl(0.4);
    }
    await J.save(); return { conferidos: todo.length, ok, regravados: re, falta: bad };
  };
  // ---------- F: mapa do armazem igual ao do anuncio de origem (mesmo produto) ----------
  J.mlines = async (shop, sku) => {
    const lines = [], seen = new Set();
    for (let p = 1; p <= 10; p++) {
      const dd = await pj('/api/product-map-sku/index', { platform: 'mercado', shopList: [Number(shop)], pageNum: p, pageSize: 100, sortName: '0', sortValue: '0', searchType: '2', searchValue: sku });
      const LX = (dd.data && dd.data.list) || []; let nw = 0; for (const x of LX) { if (seen.has(String(x.id))) continue; seen.add(String(x.id)); lines.push(x); nw++; }
      const tot = Number((dd.data && dd.data.total) || 0); if (LX.length < 100 || !nw || (tot && lines.length >= tot)) break;
    }
    return lines;
  };
  J.map = async (lot) => {
    const on = Object.values(J.st.items).filter(s => s.newItem && s.map !== 'ok' && s.map !== 'ja' && (lot == null || s.lot === lot)); if (!on.length) return { n: 0, ok: 0 };
    // loja nova: a linha do mapa so aparece depois do sync dos anuncios + map-detect (23/12: 0 linhas sem o sync)
    for (let k = 0; k < on.length; k += 40) { await post('/api/mercado/product/sync', { ids: on.slice(k, k + 40).map(s => s.draft).join(',') }); await sl(1.5); }
    await sl(20);
    // o map-detect e UM por conta: enquanto outro roda (ex.: o do lote Premium) ele volta "Products.SKU_error.The_task_is_processing" no failList
    // e NAO cria as linhas -> tentar de novo ate a loja nova ter linha para os anuncios do lote
    for (let t = 0; t < 20; t++) {
      let busy = false;
      try { const md = await pj('/api/product-map-sku/map-detect', { platform: 'mercado', shopList: [Number(J.SH)] }); if (md.code === 0 && md.data) { const pm = await chk(md.data, 40); busy = /The_task_is_processing/.test(JSON.stringify((pm && pm.data && pm.data.failList) || '')); } } catch (e) { if (fatal(e)) throw e; }
      let tot = 0; try { const dd = await pj('/api/product-map-sku/index', { platform: 'mercado', shopList: [Number(J.SH)], pageNum: 1, pageSize: 1, sortName: '0', sortValue: '0' }); tot = Number((dd.data && dd.data.total) || 0); } catch (e) { if (fatal(e)) throw e; }
      J.S.mapTent = (t + 1) + (busy ? ' ocupado' : '') + ' linhas ' + tot;
      if (!busy && tot > 0) break;
      await sl(15);
    }
    let ok = 0; const bySku = {}; for (const s of on) (bySku[s.sku] = bySku[s.sku] || []).push(s);
    for (const [sku, arr] of Object.entries(bySku)) {
      const src = await J.mlines(J.FROM, sku), dst = await J.mlines(J.SH, sku);
      const sUp = {}; for (const x of src) sUp[String(x.itemId)] = x; const dUp = {}; for (const x of dst) dUp[String(x.itemId)] = x;
      const prods = [...new Set(src.filter(x => Number(x.mapStatus) === 1 && x.skuId).map(x => String(x.skuId)))];
      for (const s of arr) {
        const o = sUp[String(s.up)], n = dUp[String(s.newUp)];
        let skuId = o && Number(o.mapStatus) === 1 && o.skuId ? String(o.skuId) : (prods.length === 1 ? prods[0] : null);
        if (!skuId) { s.map = 'origem sem mapa'; continue; }
        if (!n) { s.map = 'linha nova nao achada'; continue; }
        if (Number(n.mapStatus) === 1) { s.map = 'ja'; ok++; continue; }
        const r = await pj('/api/product-map-sku/map-group-sku', { platform: 'mercado', skuId, id: String(n.id) });
        s.map = r.code === 0 ? 'ok' : 'erro ' + String(r.msg || '').slice(0, 40); if (r.code === 0) ok++;
        await sl(0.3);
      }
    }
    await J.save(); return { n: on.length, ok, falta: on.filter(s => s.map !== 'ok' && s.map !== 'ja').map(s => s.sku + ' ' + s.map).slice(0, 8) };
  };

  // ---------- lote em segundo plano ----------
  J.S = J.S || { st: 'parado' };
  J.runBg = (items, opt = {}) => {
    if (/^(copia|casar|rascunho|publicar|esperar|codigo|compat|mapa)/.test(J.S.st)) return 'ja rodando';
    const lot = opt.lot || (day() + '-' + String(Object.keys(J.st.days).length + 1));
    J.S = { st: 'copia', lot, n: items.length, t0: Date.now() };
    const tt = () => { document.title = 'JJML ' + J.S.st + ' ' + JSON.stringify(J.S.c || J.S.m || '').slice(0, 80); };
    const iv = setInterval(tt, 4000);
    const corpo = async () => {
      const S = J.S;
      try {
        const hAgora = J.st.hours[hour()] || 0, dHoje = J.st.days[day()] || 0;
        const cabe = Math.max(0, Math.min(items.length, J.HORA_MAX - hAgora, J.DIA_MAX - dHoje));
        const lote = items.slice(0, cabe); S.n = lote.length; S.adiados = items.length - lote.length;
        if (!lote.length) { S.st = 'fim (teto da hora ou do dia)'; return; }
        S.copiados = await J.copy(lote, lot);
        S.st = 'casar'; for (let t = 0; t < 8; t++) { S.m = await J.match(lot); if (!S.m.sem) break; await sl(5); }
        S.st = 'rascunho'; S.d = await J.checkDraft(lot);
        if (opt.semPublicar) { S.st = 'fim (rascunhos conferidos, nada publicado)'; return; }
        S.st = 'publicar'; S.pub = await J.publish(lot);
        S.st = 'esperar'; for (let t = 0; t < 30; t++) { await sl(8); S.c = await J.check(lot); if (!S.c.wait) break; }
        S.st = 'codigo de barras'; S.bar = await J.fixBarcode(lot);
        if (S.bar.ok) { S.st = 'esperar 2'; for (let t = 0; t < 30; t++) { await sl(8); S.c = await J.check(lot); if (!S.c.wait) break; } }
        S.st = 'compat'; S.v = await J.compat(lot); await sl(8); S.vc = await J.vcheck(lot);
        S.st = 'mapa'; S.mp = await J.map(lot);
        for (const s of Object.values(J.st.items)) if (s.lot === lot && s.newItem && !s.err) s.step = 'ok';
        await J.save(); S.st = 'fim';
      } catch (e) { S.st = 'PAROU: ' + String(e.message).slice(0, 120); L(S.st); }
      S.t1 = Date.now(); clearInterval(iv); tt(); await J.save();
    };
    (async () => {
      if (!LK) return corpo();
      await LK.request('JJ_RUN', { ifAvailable: true }, async lock => {
        if (!lock) { J.S.st = 'OUTRA ABA RODANDO (nada iniciado aqui)'; L(J.S.st); J.S.t1 = Date.now(); clearInterval(iv); tt(); return; }
        await corpo();
      });
    })();
    return 'iniciado lote ' + lot + ' (' + items.length + ')';
  };
  // ---------- conferencia por sync: no ar, Classico, preco cheio da origem, SEM desconto ----------
  J.verify = async (dia) => {
    dia = dia || day(); const its = Object.values(J.st.items).filter(s => s.day === dia && s.draft);
    for (let k = 0; k < its.length; k += 40) { await post('/api/mercado/product/sync', { ids: its.slice(k, k + 40).map(s => s.draft).join(',') }); await sl(1.5); }
    await sl(30);
    const on = await J.list(J.SH, 'online', ''); const by = Object.fromEntries(on.map(x => [x.id, x]));
    const r = { dia, n: its.length, noAr: 0, ativos: 0, classico: 0, precoOk: 0, semDesconto: 0, comDesconto: [], outros: {}, vendasLoja: on.reduce((a, x) => a + x.sold, 0), lojaTotal: on.length };
    for (const s of its) {
      const x = by[s.draft]; if (!x) { r.outros[s.step || '?'] = (r.outros[s.step || '?'] || 0) + 1; continue; }
      r.noAr++; s.pst = x.st; s.nPrice = x.price; s.nDisc = x.disc; if (x.st === 'active') r.ativos++; else r.outros[x.st] = (r.outros[x.st] || 0) + 1;
      if (x.lt === 'gold_special') r.classico++; if (Math.abs(x.price - s.price) < 0.005) r.precoOk++;
      if (x.disc > 0 && x.disc < x.price) r.comDesconto.push(x.item); else r.semDesconto++;
    }
    await J.save(); return r;
  };
  J.txt = (lot) => { const g = {}; for (const s of Object.values(J.st.items)) { if (lot != null && s.lot !== lot) continue; const k = s.sku + ' | ' + String(s.step || '').slice(0, 60) + ' | compat ' + (s.vehN == null ? '?' : s.vehN ? (s.vehLive >= s.vehN ? 'ok' : 'parcial') : 'origem sem') + ' | mapa ' + (s.map || '-'); g[k] = (g[k] || 0) + 1; } return Object.entries(g).sort().map(([k, v]) => v + 'x ' + k).join('\n'); };
})();
'jjml ok';
