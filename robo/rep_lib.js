// rep_lib.js (15/12/2026) - replica dos rascunhos do dono SEM o G3: so precisa do gerson_lib (__G) carregado.
// ML: cria rascunho NOVO por POST /api/mercado/user-product/add com ids null (README 314 / 6620), publica por family-product/batch-publish,
// compatibilidade por product/add-vehicle (catalogo product-vehicle), desconto por batch-create-promotion.
// Shopee: batch-collect dos 10 da Isadora -> Editar em Massa (buildSaveItem) com isPublish 1 -> promocao DEZ.
// TikTok: batch-collect dos 10 da SS LIGHT -> product/add (form montado do edit) -> batch-publish.
(() => {
  const R = window.REP = window.REP || {};
  R.v = '1512c';
  const A38 = String.fromCharCode(38);
  const sl = s => new Promise(z => setTimeout(z, s * 1000));
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  R.norm = norm; R.sl = sl;
  R.ML = { SSL: '1079313', ISA: '1104549', BEL: '1204662' };
  R.SP = { SSS: '1108318', JJ: '1099666', GER: '1188127', MP: '1223200' };
  R.TK = '1111840';
  R.TODAY = '2026-12-15';
  R.IMG = {
    A2H: 'https://image-product.upseller.cn/online-product/398423/common/2026-11-18/20261118151043417001.jpeg',
    ENV: 'https://image-product.upseller.cn/online-product/398423/common/2026-11-18/20261118151043420001.jpeg',
    MED: 'https://image-product.upseller.cn/online-product/398423/common/2026-11-13/20261113193503545001.png',
    NOTA: 'https://cf.shopee.com.br/file/sg-11134201-825ar-mw0h3z5qst1i5e',
    H2: 'https://cf.shopee.com.br/file/sg-11134201-8259y-mvozfil948av1c'
  };
  R.cfg = R.cfg || {}; R.st = R.st || {}; R.log = R.log || [];
  const L = (k, m) => { const s = new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 19) + ' ' + k + ' ' + m; R.log.push(s); if (R.log.length > 500) R.log.splice(0, 200); };
  R.L = L;
  const sess = r => { if (r && (r.code === 2001 || /validated\.failed/.test(String(r.msg)))) throw new Error('SESSAO DO UPSELLER CAIU (2001)'); return r; };
  R.sess = sess;
  R.save = async k => { try { await __G.idb.set('REP1512_' + k, JSON.stringify(R.st[k] || {})); } catch (e) { } };
  R.load = async k => { try { const v = await __G.idb.get('REP1512_' + k); if (v) R.st[k] = JSON.parse(v); } catch (e) { } return R.st[k]; };

  // ---------- protecao: nunca mexer nos rascunhos do dono ----------
  R.PROT = R.PROT || [];
  R.guard = () => {
    if (window.__REPG) return; window.__REPG = 1;
    const pj0 = __G.pj, po0 = __G.post;
    const bad = (u, b) => { if (!/user-product\/(add|copy|delete|batch)|batch-publish|one-delete|delete|unlist|update/.test(String(u))) return false; const s = typeof b === 'string' ? b : JSON.stringify(b || ''); return R.PROT.some(id => id && s.includes(id)); };
    __G.pj = async (u, b, ...r) => { if (bad(u, b)) { L('PROT', 'BLOQUEADO ' + u); return { code: -77, msg: 'protegido (rascunho do dono)' }; } return pj0(u, b, ...r); };
    __G.post = async (u, b, ...r) => { if (bad(u, b)) { L('PROT', 'BLOQUEADO ' + u); return { code: -77, msg: 'protegido (rascunho do dono)' }; } return po0(u, b, ...r); };
  };

  R.chk = async uuid => { let pm = null; for (let w = 0; w < 40; w++) { await sl(5); let j = null; try { j = await __G.get('/api/check-process?uuid=' + encodeURIComponent(uuid)); } catch (e) { } pm = j && j.data && j.data.processMsg; if (pm && pm.totalNum && pm.num >= pm.totalNum) break; } return pm; };

  // ---------- ML: indices ----------
  R.mlIdx = async (sku) => {
    const out = [], seen = new Set();
    for (const [dt, states] of [[1, ['draft']], [2, ['draft', 'online', 'publishing', 'fail']]]) {
      for (const st of states) {
        for (let p = 1; p <= 8; p++) {
          const d = sess(await __G.post('/api/mercado/user-product/index', { dataType: dt, hasCatalogProduct: 0, state: st, sortName: 3, sortValue: 0, pageNum: p, pageSize: 100, searchType: 5, searchValue: sku, vagueSearchType: 0 }));
          const LL = ((d.data || {}).list) || [];
          for (const x of LL) { const id = String(x.idStr || x.id); if (seen.has(id)) continue; seen.add(id); if (String(x.itemSku || '').trim() !== sku) continue; out.push({ id, shop: String(x.shopId), st, t: String(x.familyName || ''), item: x.itemId || null, ps: x.productStatus || null, price: x.price, disc: x.discountPrice, fm: String(x.fmIdStr || x.fmId || '') }); }
          if (LL.length < 100) break;
        }
      }
    }
    return out;
  };

  // ---------- ML: corpo do add a partir do rascunho do dono ----------
  R.setAttr = (arr, id, name, val, struct) => {
    let a = arr.find(x => x && x.id === id);
    if (!a) { a = { id, name, value_id: null, value_name: null, value_struct: null, values: [] }; arr.push(a); }
    a.value_id = null; a.value_name = val; a.value_struct = struct || null; a.values = [{ id: null, name: val, struct: struct || null }];
  };
  R.fixAttrs = (arr0, C) => {
    let arr = JSON.parse(JSON.stringify(arr0 || []));
    R.setAttr(arr, 'BRAND', 'Marca', 'SSS');
    R.setAttr(arr, 'PART_NUMBER', 'Número de peça', C.sku);
    if (arr.some(x => x && x.id === 'SELLER_SKU')) R.setAttr(arr, 'SELLER_SKU', 'SKU', C.sku);
    arr = arr.filter(x => !(x && x.id === 'GTIN'));
    for (const a of arr) { if (a && a.id === 'MODEL' && a.value_name) { const v = String(a.value_name).replace(/\b(farolete|cibie|h11|55w|original)\b/ig, '').replace(/\s+/g, ' ').trim(); a.value_name = v; a.value_id = null; a.value_struct = null; a.values = [{ id: null, name: v, struct: null }]; } }
    for (const [id, obj] of Object.entries(C.attrCopy || {})) { const i = arr.findIndex(x => x && x.id === id); const cp = JSON.parse(JSON.stringify(obj)); if (i >= 0) arr[i] = cp; else arr.push(cp); }
    // formato do UpSeller para embalagem: value_name = numero em texto, value_struct = unidade (texto), values null
    const pk = { SELLER_PACKAGE_HEIGHT: ['Altura da embalagem do vendor', '25', 'cm'], SELLER_PACKAGE_LENGTH: ['Comprimento da embalagem do vendor', '35', 'cm'], SELLER_PACKAGE_WIDTH: ['Largura da embalagem do vendor', '25', 'cm'], SELLER_PACKAGE_WEIGHT: ['Peso da embalagem do vendor', '850', 'g'] };
    for (const [id, [nm, n, u]] of Object.entries(pk)) { let a = arr.find(x => x && x.id === id); if (!a) { a = { id, name: nm }; arr.push(a); } a.value_id = ''; a.value_name = n; a.value_struct = u; a.values = null; }
    return arr;
  };
  R.mlBody = (C, sk, title) => {
    const d = C.raw; const up0 = d.userProductList[0]; const it0 = up0.itemList[0];
    let at = up0.attributes; const arr = R.fixAttrs(typeof at === 'string' ? JSON.parse(at) : at, C);
    return {
      fmId: null, familyCode: null, state: 'draft', shopId: Number(R.ML[sk]), siteId: d.siteId, categoryId: d.categoryId,
      familyName: title, sourceUrl: '', sourceVideoUrl: '', officialStoreId: sk === 'SSL' ? 407504 : null, flexShipping: d.flexShipping,
      userProductList: [{
        id: null, attributes: JSON.stringify(arr), hasVariation: 0, availableQuantity: 10, itemSku: C.sku, sourceVideoUrl: '',
        upc: null, noUpcReasonType: up0.noUpcReasonType || '17055160', noUpcReasonTxt: up0.noUpcReasonTxt || '', upcNot: up0.upcNot == null ? undefined : up0.upcNot,
        quantity: 10, mainImage: C.mlImgs.join('|'),
        itemList: [{ id: null, channels: it0.channels, price: C.price, mshopPrice: it0.mshopPrice, listingTypeId: it0.listingTypeId, tags: it0.tags, conditionInfo: it0.conditionInfo, saleTerms: C.saleTerms || it0.saleTerms, preOrder: it0.preOrder || 0, description: C.desc, shipping: it0.shipping, mshopShipping: it0.mshopShipping, flexShipping: it0.flexShipping }],
        shippingList: up0.shippingList, flexShipping: up0.flexShipping
      }],
      op: 1
    };
  };

  // cria os rascunhos que faltam (pelo titulo) em cada loja do ML; n = quantos titulos usar (teste: 1)
  R.mlCreate = async (k, shops, n) => {
    const C = R.cfg[k]; const S = R.st[k] = R.st[k] || {};
    const T = C.titles.slice(0, n || C.titles.length);
    const ex = await R.mlIdx(C.sku);
    let made = 0;
    for (const sk of shops) {
      const have = new Set(ex.filter(x => x.shop === R.ML[sk]).map(x => x.t));
      for (const t of T) {
        if (have.has(t)) continue;
        const r = sess(await __G.pj('/api/mercado/user-product/add', R.mlBody(C, sk, t)));
        L(k, 'ML add ' + sk + ' code ' + r.code + ' ' + String(r.msg || '').slice(0, 80) + ' ' + JSON.stringify(r.data || '').slice(0, 50));
        if (r.code !== 0) throw new Error('ML add ' + sk + ' ' + r.code + ' ' + String(r.msg || '').slice(0, 120));
        made++; await sl(1);
      }
    }
    return made;
  };

  // confere 1 rascunho/anuncio pelo edit
  R.mlRead = async id => {
    let e = await __G.get('/api/mercado/user-product/edit?id=' + id + A38 + 'dataType=2');
    if (!e || !e.data || !e.data.userProductList) e = await __G.get('/api/mercado/user-product/edit?id=' + id + A38 + 'dataType=1');
    const d = e.data || {}; const up = (d.userProductList || [])[0] || {}; const it = (up.itemList || [])[0] || {};
    let at = up.attributes; try { if (typeof at === 'string') at = JSON.parse(at); } catch (x) { at = []; }
    const pn = ((at || []).find(a => a && a.id === 'PART_NUMBER') || {}).value_name;
    return { d, fm: String(d.fmIdStr || d.fmId || ''), shop: String(d.shopId), t: d.familyName, sku: String(up.itemSku || '').trim(), price: Number(it.price), q: up.quantity, ds: String(it.description || ''), ni: String(up.mainImage || '').split('|').filter(Boolean).length, pn, st: d.state, off: d.officialStoreId };
  };

  // regrava um rascunho meu (falhou ou errado) com o corpo certo, mantendo os ids dele
  R.mlResave = async (id, k) => {
    const C = R.cfg[k]; const v = await R.mlRead(id); const d = v.d; const up = d.userProductList[0]; const it = up.itemList[0];
    const sk = Object.keys(R.ML).find(s => R.ML[s] === String(d.shopId)); const b = R.mlBody(C, sk, d.familyName);
    b.fmId = String(d.fmIdStr || d.fmId); b.familyCode = d.familyCode; b.userProductList[0].id = String(up.idStr || up.id); b.userProductList[0].itemList[0].id = String(it.idStr || it.id);
    if ([b.fmId, b.userProductList[0].id, b.userProductList[0].itemList[0].id].some(x => R.PROT.includes(x))) throw new Error('protegido');
    if (!C.titles.includes(d.familyName)) throw new Error('nao e meu ' + id);
    return sess(await __G.pj('/api/mercado/user-product/add', b));
  };
  // acha os rascunhos novos (titulos do cfg), confere e publica por loja
  R.mlPublish = async (k, shops) => {
    const C = R.cfg[k]; const TS = new Set(C.titles); const ex = await R.mlIdx(C.sku); const res = {};
    for (const sk of shops) {
      const drafts = ex.filter(x => x.shop === R.ML[sk] && TS.has(x.t) && x.st === 'draft' && !R.PROT.includes(x.id));
      const fms = []; let bad = 0;
      for (const x of drafts) {
        const v = await R.mlRead(x.id);
        const ok = v.sku === C.sku && Math.abs(v.price - C.price) < 0.005 && TS.has(v.t) && v.ds.slice(0, 60) === C.desc.slice(0, 60) && v.ni === C.mlImgs.length && v.pn === C.sku && v.shop === R.ML[sk] && !R.PROT.includes(v.fm);
        if (!ok) { bad++; L(k, 'ML conf ruim ' + sk + ' ' + x.id + ' ' + [v.sku, v.price, String(v.t).slice(0, 25), v.ni, v.pn, v.shop].join(',')); continue; }
        fms.push(v.fm); await sl(0.3);
      }
      const online = ex.filter(x => x.shop === R.ML[sk] && TS.has(x.t) && x.st !== 'draft').length;
      res[sk] = { drafts: drafts.length, ok: fms.length, bad, online };
      if (bad) { L(k, 'ML ' + sk + ' NAO publicado: ' + bad + ' ruins'); continue; }
      for (let i = 0; i < fms.length; i += 20) { const r = sess(await __G.post('/api/mercado/family-product/batch-publish', { ids: fms.slice(i, i + 20).join(',') })); L(k, 'ML pub ' + sk + ' ' + fms.slice(i, i + 20).length + ' code ' + r.code + ' ' + String(r.msg || '').slice(0, 60)); await sl(2); }
    }
    return res;
  };

  // ---------- ML: compatibilidade ----------
  R.vb = R.vb || null;
  R.catVeh = async (brand, modelRe, y0, y1, verRe) => {
    if (!R.vb) { const b = sess(await __G.pj('/api/mercado/product-vehicle/vehicle', { site: 'BR', type: 1, paramMap: {} })); R.vb = b.data || []; }
    const br = R.vb.find(x => norm(x.name).trim() === norm(brand)); if (!br) throw new Error('marca ' + brand);
    const m = sess(await __G.pj('/api/mercado/product-vehicle/vehicle', { site: 'BR', type: 2, paramMap: { BRAND: [String(br.id)] } }));
    const mods = (m.data || []).filter(x => modelRe.test(norm(String(x.name).split('-')[0]).trim()));
    const out = [], info = [];
    for (const md of mods) {
      const y = sess(await __G.pj('/api/mercado/product-vehicle/vehicle', { site: 'BR', type: 3, paramMap: { BRAND: [String(br.id)], MODEL: [String(md.id)] } }));
      const ys = (y.data || []).filter(z => +z.name >= y0 && +z.name <= y1); if (!ys.length) { info.push(md.name + ':0a'); continue; }
      const l = sess(await __G.pj('/api/mercado/product-vehicle/list', { site: 'BR', paramMap: { BRAND: [String(br.id)], MODEL: [String(md.id)], VEHICLE_YEAR: ys.map(z => String(z.id)), SHORT_VERSION: [], ENGINE: [] } }));
      let n = 0; for (const g of (l.data || [])) for (const v of (g.vehicleList || [])) { if (verRe && !verRe.test(norm(v.versionName || ''))) continue; out.push(String(v.vehicleId)); n++; }
      info.push(md.name + ':' + ys.length + 'a/' + n + 'v'); await sl(0.3);
    }
    return { ids: [...new Set(out)], info };
  };
  R.vehOf = async C => { const all = [], info = []; for (const q of C.veh) { const r = await R.catVeh(q[0], q[1], q[2], q[3], q[4]); all.push(...r.ids); info.push(q[0] + ' ' + r.info.join(',')); } return { ids: [...new Set(all)], info }; };
  R.setVeh = async (id, ids) => sess(await __G.pj('/api/mercado/product/add-vehicle', { compatibilities: JSON.stringify(ids.map(v => ({ vehicleId: v, position: '[]', note: '' }))), id: String(id) }));
  R.liveVeh = async (item, shop) => { try { const r = await __G.get('/api/mercado/product-vehicle/copy?itemId=' + item + A38 + 'shopId=' + shop + A38 + 'type=1'); let n = 0; const d = r.data; const arr = Array.isArray(d) ? d : (d && (d.list || d.compatibilities)) || []; for (const g of arr) n += ((g.versionList || g.vehicleList || []).length) || (g.vehicleId ? 1 : 0); return n; } catch (e) { return -1; } };

  // ---------- ML: depois de publicar (compat + desconto) ----------
  R.mlAfter = async (k) => {
    const C = R.cfg[k]; const S = R.st[k] = R.st[k] || {}; const TS = new Set(C.titles);
    let rows = []; const exp = C.titles.length * 3;
    for (let t = 0; t < 30; t++) {
      const ex = await R.mlIdx(C.sku);
      rows = ex.filter(x => TS.has(x.t) && Object.values(R.ML).includes(x.shop) && x.st !== 'draft');
      const pub = rows.filter(x => x.item && x.st === 'online').length; const fail = rows.filter(x => x.st === 'fail').length;
      L(k, 'ML no ar ' + pub + '/' + exp + ' falhou ' + fail);
      if (fail) { S.mlFail = rows.filter(x => x.st === 'fail').map(x => x.id); }
      if (pub + fail >= exp) break; await sl(15);
    }
    S.mlRows = rows.map(x => ({ id: x.id, shop: x.shop, item: x.item, st: x.st, t: x.t }));
    if (!S.veh) { const v = await R.vehOf(C); S.veh = v.ids; S.vehInfo = v.info; L(k, 'compat catalogo ' + v.ids.length + ' ' + v.info.join(' | ').slice(0, 200)); }
    S.vok = S.vok || {};
    const act = S.mlRows.filter(x => x.item && x.st === 'online');
    if (S.veh.length) {
      for (const x of act) { if (S.vok[x.id]) continue; let r = null; for (let t = 0; t < 3; t++) { try { r = await R.setVeh(x.id, S.veh); if (r && r.code === 0) break; } catch (e) { r = { code: -9, msg: String(e) }; } await sl(3); } if (r && r.code === 0) S.vok[x.id] = 1; else L(k, 'compat erro ' + x.id + ' ' + JSON.stringify(r).slice(0, 100)); await sl(1); }
      await sl(20); let miss = 0;
      for (const x of act) { const n = await R.liveVeh(x.item, x.shop); if (n < S.veh.length) { miss++; try { await R.setVeh(x.id, S.veh); } catch (e) { } await sl(2); } await sl(0.5); }
      L(k, 'compat gravada ' + Object.keys(S.vok).length + '/' + act.length + ' (ao vivo faltando ' + miss + ', regravados)');
    }
    S.promo = S.promo || {};
    const disc = act.filter(x => !S.promo[x.id] && (x.shop !== R.ML.BEL || C.belDisc !== false));
    const mlDeal = C.mlDeal;
    if (disc.length && mlDeal && !(mlDeal >= 79 && mlDeal <= 85.78)) {
      for (let i = 0; i < disc.length; i += 20) {
        const part = disc.slice(i, i + 20);
        const pr = sess(await __G.pj('/api/mercado/product/batch-create-promotion', part.map(x => ({ id: x.id, dealPrice: mlDeal, promotionStartDate: R.TODAY, promotionFinishDate: '2026-12-31' }))));
        let pm = pr.code === 0 ? await R.chk(pr.data) : null; const d2 = (pm && pm.data) || {};
        const okL = (d2.successList || []).map(x => String(x.id || x.idStr || x)); okL.forEach(id => { S.promo[id] = 1; });
        const fl = (d2.failList || []);
        L(k, 'ML promo ' + part.length + ' ok ' + okL.length + ' falha ' + fl.length + ' ' + JSON.stringify(fl.map(x => String(x.msg || x.message || '').slice(0, 40))).slice(0, 160));
        await sl(3);
      }
    }
    await R.save(k);
    return { rows: S.mlRows.length, act: act.length, veh: (S.veh || []).length, promo: Object.keys(S.promo).length };
  };

  // ---------- Shopee ----------
  // Shopee: searchType 4 = SKU (vagueSearchType 0 = exato). Rascunho sem filtro (o recolhido pode vir sem SKU); publicado filtra pelo SKU do produto em andamento.
  // logistica por loja: na SSS Shopee o canal 90022 (Entrega Rapida/Direta) saiu da loja em dez/2026 e anuncio velho ainda tem ele ligado
  // -> "The channel cannot be found in the shop ... Entrega Direta". Usar a logistica de um anuncio recente que publicou (R.spLogi[shopId]).
  R.spLogi = R.spLogi || {};
  R.spIdx = async (state, shop, sku) => { const k = R.busy; const s = sku || (state !== 'draft' && k && R.cfg[k] ? R.cfg[k].sku : null); const all = []; for (let p = 1; p <= 30; p++) { const body = { state, sortName: 3, sortValue: 0, pageNum: p, pageSize: 300, shopIds: String(shop) }; if (s) Object.assign(body, { searchType: 4, searchValue: s, vagueSearchType: 0 }); const d = sess(await __G.post('/api/shopee/product/index?pageNum=' + p, body)); const LL = ((d.data || {}).list) || []; for (const it of LL) if (String(it.shopId) === String(shop)) all.push(it); if (LL.length < 300) break; } return all; };
  R.spRun = async (k) => {
    const C = R.cfg[k]; const S = R.st[k] = R.st[k] || {}; const SH = Object.assign({}, R.SP); if (C.spSkip) for (const s of C.spSkip) delete SH[s];
    const src = (S.mlRows || []).filter(r => r.shop === R.ML.ISA && r.item && r.st === 'online').map(r => r.id).slice(0, 10);
    if (src.length !== 10) throw new Error('fonte ISA ' + src.length);
    const tset = new Set(C.titles); S.spD = S.spD || {};
    const need = Object.keys(SH).filter(sk => !(S.spD[sk] && S.spD[sk].length === 10));
    if (need.length) {
      const pre = {}; for (const sk of need) pre[sk] = new Set((await R.spIdx('draft', SH[sk])).map(x => String(x.idStr || x.id)));
      const r1 = sess(await __G.pj('/api/move/batch-collect', { ids: src, shopIds: need.map(sk => Number(SH[sk])), platform: 'mercado' }));
      L(k, 'SP collect ' + need.join(',') + ' code ' + r1.code + ' ' + String(r1.msg || '').slice(0, 60)); if (r1.code !== 0) throw new Error('collect');
      for (let t = 0; t < 36; t++) { await sl(10); let ok = true; for (const sk of need) { S.spD[sk] = (await R.spIdx('draft', SH[sk])).filter(x => !pre[sk].has(String(x.idStr || x.id)) && tset.has(String(x.name))).map(x => String(x.idStr || x.id)); if (S.spD[sk].length < 10) ok = false; } if (ok) break; }
      L(k, 'SP rascunhos ' + need.map(sk => sk + ' ' + S.spD[sk].length).join(' ')); await R.save(k);
    }
    S.spPub = S.spPub || {};
    for (const [sk, sh] of Object.entries(SH)) {
      if (S.spPub[sk]) continue; const D = S.spD[sk] || []; if (D.length !== 10) { L(k, 'SP ' + sk + ' pulada: rascunhos ' + D.length); continue; }
      const rr = sess(await __G.pj('/api/shopee/product/batch-edit-index', [C.spRef[sk]])); const ref = (rr.data || [])[0]; if (!ref) throw new Error('sem ref ' + sk);
      let attrs = ref.attributes; const rs = (C.spRefSku && C.spRefSku[sk]) || C.spRefSkuAll; if (rs && rs !== C.sku && attrs) attrs = String(attrs).split(rs).join(C.sku);
      const fr = sess(await __G.pj('/api/shopee/product/batch-edit-index', D)); const items = [];
      for (const p of (fr.data || [])) {
        if (p.hasVariation) throw new Error('variacao ' + p.idStr); const i = C.titles.indexOf(String(p.name)); if (i < 0) continue;
        const title = (sk === 'GER' ? C.tGER : C.tSP)[i];
        const si = __G.buildSaveItem(p, { newSku: C.sku, newTitle: title, newDesc: C.desc });
        si.categoryId = ref.categoryId; si.attributes = attrs; si.brandInfo = ref.brandInfo; si.logistics = (R.spLogi && R.spLogi[sh]) || ref.logistics; si.price = C.price; si.stock = 10; si.weight = 0.85; si.packageLength = 35; si.packageWidth = 25; si.packageHeight = 25;
        let im = String(p.mainImage || '').split('|').filter(Boolean); if (im.length < C.mlImgs.length - 2) im = String(p.sourceImgUrl || '').split('|').filter(Boolean);
        const pick = C.spIdx.map(j => im[j]).filter(Boolean); if (pick.length !== C.spIdx.length) throw new Error('fotos shopee ' + p.idStr + ' ' + im.length);
        si.mainImage = pick.concat([R.IMG.NOTA, R.IMG.H2]).join('|'); items.push(si);
      }
      if (items.length !== 10) throw new Error('itens ' + sk + ' ' + items.length);
      const blob = await __G.zipFn(__G.jsonStrFn(items), 'shopeeGlobalSave.txt'); const fd = new FormData(); fd.append('file', blob); fd.append('isPublish', 1); fd.append('anyway', false);
      const r = await fetch('/api/shopee/product/save-batch-edit', { method: 'POST', body: fd, credentials: 'include' }); const res = sess(JSON.parse(__G.fixIds(await r.text())));
      L(k, 'SP ' + sk + ' save ' + res.code + ' cat ' + ref.categoryId); if (res.code !== 0) throw new Error('save ' + sk + ' ' + String(res.msg || '').slice(0, 80));
      let w = null; try { w = await __G.waitTask(res.data, items.length); } catch (e) { w = { state: 'x' }; } L(k, 'SP ' + sk + ' tarefa ' + (w && w.state)); S.spPub[sk] = 1; await R.save(k); await sl(5);
    }
    await sl(30); S.spIds = S.spIds || {};
    for (let t = 0; t < 12; t++) {
      let all = true; const st = {};
      for (const [sk, sh] of Object.entries(SH)) {
        const D = S.spD[sk] || []; if (D.length !== 10) continue; const set = new Set(D); st[sk] = {}; S.spIds[sk] = S.spIds[sk] || {};
        for (const s of ['publishing', 'fail', 'online']) { for (const it of await R.spIdx(s, sh)) { const id = String(it.idStr || it.id); if (!set.has(id)) continue; const kk = s + (it.productStatus ? '/' + it.productStatus : ''); st[sk][kk] = (st[sk][kk] || 0) + 1; if (s === 'online' && it.productStatus === 'NORMAL') S.spIds[sk][id] = String(it.itemId); if (s === 'fail' && t < 2) { await __G.post('/api/shopee/product/batch-publish', { ids: id, anyway: 'false' }); L(k, 'SP ' + sk + ' republ ' + id + ' ' + String(it.errMsg || '').slice(0, 80)); } } }
        if (Object.keys(S.spIds[sk]).length < 10) all = false;
      }
      if (all || t === 11) { L(k, 'SP estados ' + JSON.stringify(st)); break; } await sl(20);
    }
    await R.save(k);
    // promocoes DEZ
    const pr = sess(await __G.post('/api/shopee/promotion/index', { pageNum: 1, pageSize: 100 })); const PL = (pr.data && pr.data.page && pr.data.page.list) || [];
    const RX = { SSS: /^DEZ SSS \d+$/, JJ: /^DEZ JJ \d+$/, GER: /^DEZ GER \d+$/, MP: /^DEZ MULTI \d+$/ }; S.spPromo = S.spPromo || {};
    for (const [sk, sh] of Object.entries(SH)) {
      if (S.spPromo[sk]) continue; const part = Object.values(S.spIds[sk] || {}); if (!part.length) continue;
      const cands = PL.filter(x => String(x.shopId) === sh && RX[sk].test(String(x.promotionName)) && Number(x.productCount || 0) + part.length <= 1000).sort((a, b) => String(b.promotionName).localeCompare(String(a.promotionName))); const p = cands[0];
      if (!p) { L(k, 'SP ' + sk + ' sem promocao com vaga'); continue; }
      const body = { shopId: String(p.shopId), promotionName: p.promotionName, startTime: String(p.startTime), endTime: String(p.endTime), enableAutoRenew: String(p.enableAutoRenew || 0), promotionProductStr: JSON.stringify(part.map(x => ({ itemId: Number(x), promotionPrice: C.spPromo.toFixed(2), purchaseLimit: null, hasVariation: 0, editStatus: 'add', totalReservedStock: '' }))), deleteActivityProducts: '[]', promotionId: String(p.promotionId), id: String(p.idStr || p.id) };
      const r = sess(await __G.post('/api/shopee/promotion/add', body)); L(k, 'SP ' + sk + ' promo ' + p.promotionName + ' +' + part.length + ' a ' + C.spPromo + ' code ' + r.code + ' ' + String(JSON.stringify(r.data)).slice(-60)); if (r.code === 0) S.spPromo[sk] = p.promotionName; await sl(2);
    }
    await R.save(k);
    return Object.fromEntries(Object.entries(S.spIds).map(([sk, o]) => [sk, Object.keys(o).length]));
  };

  // ---------- TikTok ----------
  R.tkIdx = async (state) => { const all = []; for (let p = 1; p <= 30; p++) { const d = sess(await __G.post('/api/tiktok/product/index?pageNum=' + p, { state, sortName: 3, sortValue: 0, pageNum: p, pageSize: 300, shopIds: R.TK })); const LL = ((d.data || {}).list) || []; for (const x of LL) if (String(x.shopId) === R.TK) all.push(x); if (LL.length < 300) break; } return all; };
  R.toHtml = t => String(t).split(/\n\s*\n/).map(b => '<p>' + b.split('\n').map(x => x.replace(/[<>]/g, '')).join('<br>') + '</p>').join('');
  R.tkForm = (d, C, title) => {
    const im = String(d.sourceImgUrl || d.imgUrl || '').split('|').filter(Boolean).map(u => u.replace(/^http:/, 'https:'));
    const bi = d.brandInfo ? (typeof d.brandInfo === 'string' ? d.brandInfo : JSON.stringify(d.brandInfo)) : JSON.stringify({ id: '0', name: 'Sem Marca' });
    const at = d.attributes ? (typeof d.attributes === 'string' ? d.attributes : JSON.stringify(d.attributes)) : '[]';
    return {
      id: String(d.idStr || d.id), shopId: R.TK, site: d.site || 'BR', itemTitle: title, categoryId: String(C.tkCat || d.categoryId || '942344'), description: R.toHtml(C.desc),
      externalProductId: d.externalProductId || '', sourceUrl: d.sourceUrl || '', categoryVersion: d.categoryVersion || '', brandInfo: bi, attributes: at,
      hasVariation: 0, auction: d.auction == null ? 0 : d.auction, stock: 10, inventoryItem: '', startingBidPrice: '', itemSku: C.sku, price: String(C.price),
      barcodeType: d.barcodeType || 'gtin', barcode: '', imgUrl: C.tkIdx.map(j => im[j]).filter(Boolean).join('|'), packageWeight: '0.85', weightUnit: 'kg', packageLength: '35', packageWidth: '25', packageHeight: '25', packageUnit: 'cm',
      certifications: JSON.stringify([{ id: '7216311839301306117', fileList: [] }]), op: 1, anyway: false
    };
  };
  R.tkRun = async (k) => {
    const C = R.cfg[k]; const S = R.st[k] = R.st[k] || {};
    const src = (S.mlRows || []).filter(r => r.shop === R.ML.SSL && r.item && r.st === 'online').map(r => r.id).slice(0, 10);
    if (src.length !== 10) throw new Error('fonte SSL ' + src.length);
    const tset = new Set(C.titles);
    if (!S.tkD || S.tkD.length < 10) {
      const pre = new Set((await R.tkIdx('draft')).map(x => String(x.idStr || x.id)));
      const r1 = sess(await __G.pj('/api/move/batch-collect', { ids: src, shopIds: [Number(R.TK)], platform: 'mercado' })); L(k, 'TK collect code ' + r1.code); if (r1.code !== 0) throw new Error('collect tk');
      for (let t = 0; t < 36; t++) { await sl(10); S.tkD = (await R.tkIdx('draft')).filter(x => !pre.has(String(x.idStr || x.id)) && tset.has(String(x.itemTitle || x.name || ''))).map(x => String(x.idStr || x.id)); if (S.tkD.length >= 10) break; }
      L(k, 'TK rascunhos ' + S.tkD.length); await R.save(k); if (S.tkD.length !== 10) throw new Error('rascunhos tk ' + S.tkD.length);
    }
    S.tkDone = S.tkDone || {};
    for (const id of S.tkD) {
      if (S.tkDone[id]) continue; const e = sess(await __G.get('/api/tiktok/product/edit?id=' + id)); const d = e.data || {}; const i = C.titles.indexOf(String(d.itemTitle)); const title = i >= 0 ? C.tSP[i] : null;
      if (!title) { L(k, 'TK sem titulo ' + id + ' ' + String(d.itemTitle).slice(0, 30)); continue; }
      const f = R.tkForm(d, C, title); const r = sess(await __G.post('/api/tiktok/product/add', f));
      if (r.code === 0) S.tkDone[id] = i; else L(k, 'TK add erro ' + id + ' ' + r.code + ' ' + String(r.msg).slice(0, 100)); await sl(1.5);
    }
    let bad = 0; for (const id of Object.keys(S.tkDone)) { const e = await __G.get('/api/tiktok/product/edit?id=' + id); const d = e.data || {}; const v = (d.variationList || [])[0] || {}; const s = String(d.itemSku != null ? d.itemSku : (v.variationSku || '')).trim(); const pr = Number(d.price != null ? d.price : v.price); const ni = String(d.imgUrl || '').split('|').filter(Boolean).length; const ok = s === C.sku && Math.abs(pr - C.price) < 0.005 && d.itemTitle === C.tSP[S.tkDone[id]] && ni === C.tkIdx.length; if (!ok) { bad++; L(k, 'TK ruim ' + id + ' ' + [s, pr, String(d.itemTitle).slice(0, 25), ni].join(',')); } }
    L(k, 'TK add ' + Object.keys(S.tkDone).length + ' ruins ' + bad); await R.save(k);
    if (!bad && Object.keys(S.tkDone).length === 10 && !S.tkPub) { const r = sess(await __G.post('/api/tiktok/product/batch-publish', { ids: Object.keys(S.tkDone).join(','), anyway: 'false' })); L(k, 'TK pub code ' + r.code + ' ' + String(r.msg || '').slice(0, 60)); if (r.code === 0) S.tkPub = 1; await R.save(k); }
    return { done: Object.keys(S.tkDone).length, bad, pub: !!S.tkPub };
  };
  R.tkPromo = async (k) => {
    const S = R.st[k] = R.st[k] || {}; S.tkp = S.tkp || {}; const ids = Object.keys(S.tkDone || {}); if (!ids.length) return 0;
    await __G.post('/api/tiktok/product/sync', { ids: ids.join(',') }); await sl(20);
    const on = (await R.tkIdx('online')).filter(x => ids.includes(String(x.idStr || x.id))); const act = on.filter(x => String(x.productStatus) === 'active' && !S.tkp[String(x.idStr || x.id)]);
    if (act.length) { const r = sess(await __G.pj('/api/tiktok/promotion-activity/add-product', { products: act.map(x => ({ productId: String(x.idStr || x.id), quantityLimit: -1, quantityPerUser: -1, discount: 8 })), id: '27379420405867439', operateType: 1 })); L(k, 'TK promo +' + act.length + ' code ' + r.code); if (r.code === 0) act.forEach(x => { S.tkp[String(x.idStr || x.id)] = 1; }); }
    const c = {}; on.forEach(x => { c[x.productStatus] = (c[x.productStatus] || 0) + 1; }); L(k, 'TK estados ' + JSON.stringify(c) + ' promo ' + Object.keys(S.tkp).length); await R.save(k);
    return Object.keys(S.tkp).length;
  };

  // ---------- Armazem: mapeamento ----------
  R.mapRun = async (k) => {
    const C = R.cfg[k]; const S = R.st[k] = R.st[k] || {}; if (!C.wh) return 'sem armazem';
    const TS = { mercado: new Set(C.titles), shopee: new Set(C.tSP.concat(C.tGER)), tiktok: new Set(C.tSP) }; const res = {};
    for (const [pl, shops] of [['mercado', [1079313, 1104549, 1204662]], ['shopee', [1108318, 1099666, 1188127, 1223200]], ['tiktok', [1111840]]]) {
      const r = sess(await __G.pj('/api/product-map-sku/map-detect', { platform: pl, shopList: shops })); if (r.code === 0 && r.data) { await R.chk(r.data); }
      let tot = 0, ja = 0, ok = 0, er = 0;
      for (const sh of shops) {
        const lines = []; for (let p = 1; p <= 5; p++) { const dd = sess(await __G.pj('/api/product-map-sku/index', { platform: pl, shopList: [sh], pageNum: p, pageSize: 100, sortName: '0', sortValue: '0', searchType: '2', searchValue: C.sku })); const LX = ((dd.data && dd.data.list) || []); lines.push(...LX); if (LX.length < 100) break; }
        const mine = lines.filter(x => String(x.itemSku || x.variantSku || '').trim() === C.sku && TS[pl].has(String(x.itemTitle || '')));
        tot += mine.length;
        for (const x of mine) { if (Number(x.mapStatus) === 1) { ja++; continue; } const r2 = sess(await __G.pj('/api/product-map-sku/map-group-sku', { platform: pl, skuId: C.wh, id: String(x.idStr || x.id) })); if (r2.code === 0) ok++; else er++; await sl(0.4); }
      }
      res[pl] = tot + ' linhas, ja ' + ja + ', +' + ok + ', erro ' + er; L(k, 'mapa ' + pl + ' ' + res[pl]);
    }
    S.map = res; await R.save(k); return res;
  };

  // ---------- orquestrador (um produto por vez; para no 1o erro) ----------
  R.run = async (k, opt) => {
    opt = opt || {}; const S = R.st[k] = R.st[k] || {}; if (R.busy) return 'ocupado ' + R.busy; R.busy = k; S.err = null;
    const tt = () => { document.title = 'REP ' + k + ' ' + (S.stage || '') + ' | ' + (R.log.slice(-1)[0] || '').slice(9, 140); };
    const iv = setInterval(tt, 4000);
    try {
      R.guard();
      if (!S.mlMade) { S.stage = 'ML criar'; await R.mlCreate(k, ['SSL', 'ISA', 'BEL']); S.mlMade = 1; await R.save(k); }
      if (!S.mlPub) { S.stage = 'ML publicar'; const r = await R.mlPublish(k, ['SSL', 'ISA', 'BEL']); S.mlPubRes = r; L(k, 'ML publicar ' + JSON.stringify(r)); if (Object.values(r).some(x => x.bad || (x.ok + x.online) !== R.cfg[k].titles.length)) throw new Error('ML publicar ' + JSON.stringify(r)); S.mlPub = 1; await R.save(k); await sl(45); }
      if (!S.mlDone) { S.stage = 'ML compat+promo'; const r = await R.mlAfter(k); L(k, 'ML depois ' + JSON.stringify(r)); if (r.act < 30) throw new Error('ML no ar ' + r.act + '/30'); S.mlDone = 1; await R.save(k); }
      if (!S.spDone && !opt.noSP) { S.stage = 'Shopee'; const r = await R.spRun(k); L(k, 'SP ' + JSON.stringify(r)); S.spDone = 1; await R.save(k); }
      if (!S.tkDoneAll && !opt.noTK && !R.cfg[k].noTK) { S.stage = 'TikTok'; const r = await R.tkRun(k); L(k, 'TK ' + JSON.stringify(r)); if (r.pub) S.tkDoneAll = 1; await R.save(k); }
      if (!S.mapDone) { S.stage = 'mapa'; await R.mapRun(k); S.mapDone = 1; await R.save(k); }
      S.stage = 'fim'; S.fim = Date.now(); L(k, 'FIM');
    } catch (e) { S.err = String(e && e.message || e).slice(0, 300); S.stage = 'ERRO'; L(k, 'ERRO ' + S.err); await R.save(k); }
    finally { clearInterval(iv); R.busy = null; tt(); }
    return S.stage;
  };
  R.queue = async (keys, opt) => { R.q = keys.slice(); for (const k of keys) { const st = await R.run(k, opt); if (st !== 'fim') { document.title = 'REP FILA PAROU em ' + k + ' ' + st; return; } } document.title = 'REP FILA FIM ' + keys.join(','); };
})();
'rep_lib ' + window.REP.v;
