// rep2_lib.js (18/12/2026) - PRODUTO NOVO EM CATEGORIA NOVA, N titulos por loja, a partir de um rascunho ou anuncio do dono no ML.
// Generaliza o robo/rep_lib.js (15/12): qualquer quantidade de titulos, embalagem / marca / numero de peca pelo cfg,
// categoria e atributos da Shopee informados no cfg (sem anuncio de referencia), sem TikTok (lojas cheias) e sem Magalu.
// So precisa do gerson_lib (__G) carregado numa aba PROPRIA do UpSeller. Estado em IndexedDB (RP2_<chave>), andamento no titulo da aba.
// cfg[k] = { sku, raw (data do /user-product/edit?dataType=2 do rascunho/anuncio do dono), titles[] (ML, ate 60), tSP[] (Shopee, 91-120, mesmo indice),
//   price, mlDeal (preco com desconto no ML, floor), spPromo (Shopee, ceil), desc, mlImgs[] (fotos do ML ja com 2HORAS + ENVIO),
//   brand?, pn? (PART_NUMBER), pk? [alt, comp, larg, pesoG], attrDrop? [ids], attrCopy? {id: obj},
//   spCat, spAttrs (JSON string), spBrand?, spPick [indices das fotos do produto no rascunho recolhido], w (kg), dims [comp, larg, alt],
//   spShops? ['SSS','JJ','MP'], spLogiRef {SSS: idDeUmAnuncioDaLoja, ...}, wh? (id do produto do armazem), mlShops? }
(() => {
  const R = window.RP2 = window.RP2 || {};
  R.v = '3112a';   // 31/12: R.END = ultimo dia do mes corrente e promocoes da Shopee pelo prefixo do mes (JAN SSS n, JAN JJ n, JAN GER n, JAN MULTI n); antes DEZ e 2026-12-31 fixos (README 237)
  const A38 = String.fromCharCode(38);
  const sl = s => new Promise(z => setTimeout(z, s * 1000));
  R.sl = sl;
  R.ML = { SSL: '1079313', ISA: '1104549', BEL: '1204662' };
  R.SP = { SSS: '1108318', JJ: '1099666', GER: '1188127', MP: '1223200' };
  // fim do "Preco com Desconto" do ML = ultimo dia do mes corrente (o ML recusa mais de 30 dias entre inicio e fim: OFFER_RANGE_INVALID, 31/12/2026)
  R.END = (() => { const d = new Date(Date.now() - 3 * 3600e3); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10); })();
  R.MES = () => ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'][new Date(Date.now() - 3 * 3600e3).getUTCMonth()];
  R.today = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  R.IMG = {
    A2H: 'https://image-product.upseller.cn/online-product/398423/common/2026-11-18/20261118151043417001.jpeg',
    ENV: 'https://image-product.upseller.cn/online-product/398423/common/2026-11-18/20261118151043420001.jpeg',
    NOTA: 'https://cf.shopee.com.br/file/sg-11134201-825ar-mw0h3z5qst1i5e',
    H2: 'https://cf.shopee.com.br/file/sg-11134201-8259y-mvozfil948av1c'
  };
  R.cfg = R.cfg || {}; R.st = R.st || {}; R.log = R.log || [];
  const L = (k, m) => { const s = new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 19) + ' ' + k + ' ' + m; R.log.push(s); if (R.log.length > 600) R.log.splice(0, 200); };
  R.L = L;
  const sess = r => { if (r && (r.code === 2001 || /validated\.failed/.test(String(r.msg)))) throw new Error('SESSAO DO UPSELLER CAIU (2001)'); if (r && r.code === 10001 && /verif/i.test(String(r.msg))) throw new Error('CODIGO DE VERIFICACAO (10001)'); return r; };
  R.sess = sess;
  R.save = async k => { try { await __G.idb.set('RP2_' + k, JSON.stringify(R.st[k] || {})); } catch (e) { } };
  R.load = async k => { try { const v = await __G.idb.get('RP2_' + k); if (v) R.st[k] = JSON.parse(v); } catch (e) { } return R.st[k]; };

  // ---------- protecao: nunca mexer nos rascunhos / anuncios do dono ----------
  R.PROT = R.PROT || [];
  R.guard = () => {
    if (window.__RP2G) return; window.__RP2G = 1;
    const pj0 = __G.pj, po0 = __G.post;
    const bad = (u, b) => { if (!/user-product\/(add|copy|delete|batch)|batch-publish|one-delete|delete|unlist|update|edit-online/.test(String(u))) return false; const s = typeof b === 'string' ? b : JSON.stringify(b || ''); return R.PROT.some(id => id && s.includes(id)); };
    __G.pj = async (u, b, ...r) => { if (bad(u, b)) { L('PROT', 'BLOQUEADO ' + u); return { code: -77, msg: 'protegido (do dono)' }; } return pj0(u, b, ...r); };
    __G.post = async (u, b, ...r) => { if (bad(u, b)) { L('PROT', 'BLOQUEADO ' + u); return { code: -77, msg: 'protegido (do dono)' }; } return po0(u, b, ...r); };
  };
  R.chk = async (uuid, max) => { let pm = null; for (let w = 0; w < (max || 60); w++) { await sl(5); let j = null; try { j = await __G.get('/api/check-process?uuid=' + encodeURIComponent(uuid)); } catch (e) { } pm = j && j.data && j.data.processMsg; if (pm && pm.totalNum && pm.num >= pm.totalNum) break; } return pm; };

  // ---------- ML: indice por SKU ----------
  R.mlIdx = async (sku) => {
    const out = [], seen = new Set();
    for (const [dt, states] of [[1, ['draft']], [2, ['draft', 'online', 'publishing', 'fail']]]) {
      for (const st of states) {
        for (let p = 1; p <= 12; p++) {
          const d = sess(await __G.post('/api/mercado/user-product/index', { dataType: dt, hasCatalogProduct: 0, state: st, sortName: 3, sortValue: 0, pageNum: p, pageSize: 100, searchType: 5, searchValue: sku, vagueSearchType: 0 }));
          const LL = ((d.data || {}).list) || [];
          for (const x of LL) { const id = String(x.idStr || x.id); if (seen.has(id)) continue; seen.add(id); if (String(x.itemSku || '').trim() !== sku) continue; out.push({ id, shop: String(x.shopId), st, t: String(x.familyName || x.title || ''), item: x.itemId || null, ps: x.productStatus || null, price: x.price, disc: x.discountPrice, fin: String(x.promotionFinishDate || '').slice(0, 10), fm: String(x.fmIdStr || x.fmId || ''), err: String(x.errMsg || x.reason || '').slice(0, 120) }); }
          if (LL.length < 100) break;
        }
      }
    }
    return out;
  };

  // ---------- ML: corpo do add a partir do rascunho / anuncio do dono ----------
  R.setAttr = (arr, id, name, val, struct) => {
    let a = arr.find(x => x && x.id === id);
    if (!a) { a = { id, name, value_id: null, value_name: null, value_struct: null, values: [] }; arr.push(a); }
    a.value_id = null; a.value_name = val; a.value_struct = struct || null; a.values = [{ id: null, name: val, struct: struct || null }];
  };
  R.fixAttrs = (arr0, C) => {
    let arr = JSON.parse(JSON.stringify(arr0 || []));
    if (C.brand) R.setAttr(arr, 'BRAND', 'Marca', C.brand);
    if (C.pn) R.setAttr(arr, 'PART_NUMBER', 'Número de peça', C.pn);
    if (arr.some(x => x && x.id === 'SELLER_SKU')) R.setAttr(arr, 'SELLER_SKU', 'SKU', C.sku);
    arr = arr.filter(x => !(x && (x.id === 'GTIN' || (C.attrDrop || []).includes(x.id))));
    for (const [id, obj] of Object.entries(C.attrCopy || {})) { const i = arr.findIndex(x => x && x.id === id); const cp = JSON.parse(JSON.stringify(obj)); if (i >= 0) arr[i] = cp; else arr.push(cp); }
    if (C.pk) {
      // formato do UpSeller para embalagem: value_name = numero em texto, value_struct = unidade (texto), values null
      const pk = { SELLER_PACKAGE_HEIGHT: ['Altura da embalagem do vendor', String(C.pk[0]), 'cm'], SELLER_PACKAGE_LENGTH: ['Comprimento da embalagem do vendor', String(C.pk[1]), 'cm'], SELLER_PACKAGE_WIDTH: ['Largura da embalagem do vendor', String(C.pk[2]), 'cm'], SELLER_PACKAGE_WEIGHT: ['Peso da embalagem do vendor', String(C.pk[3]), 'g'] };
      for (const [id, [nm, n, u]] of Object.entries(pk)) { let a = arr.find(x => x && x.id === id); if (!a) { a = { id, name: nm }; arr.push(a); } a.value_id = ''; a.value_name = n; a.value_struct = u; a.values = null; }
    }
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
        itemList: [{ id: null, channels: it0.channels, price: C.price, mshopPrice: it0.mshopPrice, listingTypeId: it0.listingTypeId, tags: C.keepTags ? it0.tags : null, conditionInfo: it0.conditionInfo, saleTerms: C.saleTerms || it0.saleTerms, preOrder: it0.preOrder || 0, description: C.desc, shipping: C.shipping || it0.shipping, mshopShipping: it0.mshopShipping, flexShipping: it0.flexShipping }],
        shippingList: up0.shippingList, flexShipping: up0.flexShipping
      }],
      op: 1
    };
  };
  const mlShops = C => C.mlShops || ['SSL', 'ISA', 'BEL'];

  // cria os rascunhos que faltam (pelo titulo) em cada loja do ML; n = quantos titulos usar (teste: 1)
  R.mlCreate = async (k, shops, n) => {
    const C = R.cfg[k]; const S = R.st[k] = R.st[k] || {};
    const T = C.titles.slice(0, n || C.titles.length);
    const ex = await R.mlIdx(C.sku);
    let made = 0, errs = 0;
    for (const sk of shops) {
      const have = new Set(ex.filter(x => x.shop === R.ML[sk]).map(x => x.t));
      for (const t of T) {
        if (have.has(t)) continue;
        let r = null;
        for (let a = 0; a < 3; a++) { try { r = sess(await __G.pj('/api/mercado/user-product/add', R.mlBody(C, sk, t))); } catch (e) { if (/SESSAO|VERIFICACAO/.test(String(e.message))) throw e; r = { code: -9, msg: String(e).slice(0, 80) }; } if (r.code === 0) break; await sl(3); }
        if (r.code !== 0) { errs++; L(k, 'ML add ERRO ' + sk + ' ' + r.code + ' ' + String(r.msg || '').slice(0, 100) + ' | ' + t); if (errs >= 3) throw new Error('ML add ' + sk + ' ' + r.code + ' ' + String(r.msg || '').slice(0, 120)); continue; }
        made++; S.mlAdd = (S.mlAdd || 0) + 1; if (made % 10 === 0) L(k, 'ML add ' + sk + ' ' + made); await sl(0.8);
      }
    }
    L(k, 'ML add fim: novos ' + made + ' erros ' + errs);
    return made;
  };

  // confere 1 rascunho/anuncio pelo edit
  R.mlRead = async id => {
    let e = await __G.get('/api/mercado/user-product/edit?id=' + id + A38 + 'dataType=2');
    if (!e || !e.data || !e.data.userProductList) e = await __G.get('/api/mercado/user-product/edit?id=' + id + A38 + 'dataType=1');
    const d = e.data || {}; const up = (d.userProductList || [])[0] || {}; const it = (up.itemList || [])[0] || {};
    let at = up.attributes; try { if (typeof at === 'string') at = JSON.parse(at); } catch (x) { at = []; }
    const pn = ((at || []).find(a => a && a.id === 'PART_NUMBER') || {}).value_name;
    const br = ((at || []).find(a => a && a.id === 'BRAND') || {}).value_name;
    return { d, fm: String(d.fmIdStr || d.fmId || ''), shop: String(d.shopId), t: d.familyName, sku: String(up.itemSku || '').trim(), price: Number(it.price), q: up.quantity, ds: String(it.description || ''), ni: String(up.mainImage || '').split('|').filter(Boolean).length, pn, br, st: d.state, off: d.officialStoreId, cat: d.categoryId };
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
      const drafts = ex.filter(x => x.shop === R.ML[sk] && TS.has(x.t) && x.st === 'draft' && !R.PROT.includes(x.id) && !R.PROT.includes(x.fm));
      const fms = []; let bad = 0;
      for (const x of drafts) {
        const v = await R.mlRead(x.id);
        const ok = v.sku === C.sku && Math.abs(v.price - C.price) < 0.005 && TS.has(v.t) && v.ds.slice(0, 60) === C.desc.slice(0, 60) && v.ni === C.mlImgs.length && (!C.pn || v.pn === C.pn) && v.shop === R.ML[sk] && Number(v.q) === 10 && !R.PROT.includes(v.fm);
        if (!ok) { bad++; L(k, 'ML conf ruim ' + sk + ' ' + x.id + ' ' + [v.sku, v.price, String(v.t).slice(0, 25), v.ni, v.pn, v.shop, v.q].join(',')); continue; }
        fms.push(v.fm); await sl(0.2);
      }
      const online = ex.filter(x => x.shop === R.ML[sk] && TS.has(x.t) && x.st !== 'draft').length;
      res[sk] = { drafts: drafts.length, ok: fms.length, bad, online };
      if (bad) { L(k, 'ML ' + sk + ' NAO publicado: ' + bad + ' ruins'); continue; }
      for (let i = 0; i < fms.length; i += 20) { const r = sess(await __G.post('/api/mercado/family-product/batch-publish', { ids: fms.slice(i, i + 20).join(',') })); L(k, 'ML pub ' + sk + ' ' + fms.slice(i, i + 20).length + ' code ' + r.code + ' ' + String(r.msg || '').slice(0, 60)); await sl(2); }
    }
    return res;
  };

  // ---------- ML: depois de publicar (espera ficar no ar + desconto) ----------
  R.mlRows = async (k) => { const C = R.cfg[k]; const TS = new Set(C.titles); const ex = await R.mlIdx(C.sku); return ex.filter(x => TS.has(x.t) && Object.values(R.ML).includes(x.shop) && x.st !== 'draft' && !R.PROT.includes(x.id)); };
  R.mlAfter = async (k, exp, maxWait) => {
    const C = R.cfg[k]; const S = R.st[k] = R.st[k] || {};
    let rows = []; exp = exp || C.titles.length * mlShops(C).length;
    for (let t = 0; t < (maxWait || 80); t++) {
      rows = await R.mlRows(k);
      const pub = rows.filter(x => x.item && x.st === 'online').length; const fail = rows.filter(x => x.st === 'fail').length;
      L(k, 'ML no ar ' + pub + '/' + exp + ' falhou ' + fail);
      if (fail) { S.mlFail = rows.filter(x => x.st === 'fail').map(x => x.id + ' ' + x.err); }
      if (pub + fail >= exp) break; await sl(15);
    }
    S.mlRows = rows.map(x => ({ id: x.id, shop: x.shop, item: x.item, st: x.st, t: x.t }));
    const act = S.mlRows.filter(x => x.item && x.st === 'online');
    S.promo = S.promo || {};
    const disc = act.filter(x => !S.promo[x.id]);
    const mlDeal = C.mlDeal;
    if (disc.length && mlDeal && !(mlDeal >= 79 && mlDeal <= 85.78)) {
      for (let i = 0; i < disc.length; i += 20) {
        const part = disc.slice(i, i + 20);
        const pr = sess(await __G.pj('/api/mercado/product/batch-create-promotion', part.map(x => ({ id: x.id, dealPrice: mlDeal, promotionStartDate: R.today(), promotionFinishDate: R.END }))));
        let pm = pr.code === 0 ? await R.chk(pr.data) : null; const d2 = (pm && pm.data) || {};
        const okL = (d2.successList || []).map(x => String(x.id || x.idStr || x)); okL.forEach(id => { S.promo[id] = 1; });
        const fl = (d2.failList || []);
        L(k, 'ML promo ' + part.length + ' ok ' + okL.length + ' falha ' + fl.length + ' ' + JSON.stringify(fl.map(x => String(x.msg || x.message || '').slice(0, 40))).slice(0, 160));
        await R.save(k); await sl(3);
      }
    }
    await R.save(k);
    return { rows: S.mlRows.length, act: act.length, promo: Object.keys(S.promo).length };
  };
  // confere por SYNC quantos estao no ar com o desconto (code 0 nao prova nada)
  R.mlVerify = async (k) => {
    const C = R.cfg[k]; const S = R.st[k] = R.st[k] || {}; const rows = await R.mlRows(k); const ids = rows.filter(x => x.item).map(x => x.id);
    for (let i = 0; i < ids.length; i += 100) { await __G.post('/api/mercado/product/sync', { ids: ids.slice(i, i + 100).join(',') }); await sl(2); }
    await sl(Math.min(120, 20 + ids.length / 3));
    const r2 = await R.mlRows(k); const res = {};
    for (const [sk, sh] of Object.entries(R.ML)) { const a = r2.filter(x => x.shop === sh); const on = a.filter(x => x.st === 'online' && x.item); res[sk] = { tot: a.length, online: on.length, ativos: on.filter(x => x.ps === 'active').length, comDesc: on.filter(x => x.disc && Math.abs(Number(x.disc) - C.mlDeal) < 0.011 && x.fin >= R.today()).length, precoOk: on.filter(x => Math.abs(Number(x.price) - C.price) < 0.005).length, fail: a.filter(x => x.st === 'fail').length }; }
    S.mlVer = res; S.mlNoDisc = r2.filter(x => x.st === 'online' && x.item && !(x.disc && Math.abs(Number(x.disc) - C.mlDeal) < 0.011 && x.fin >= R.today())).map(x => x.id); await R.save(k); L(k, 'ML conferido por sync ' + JSON.stringify(res));
    return res;
  };

  // ---------- Shopee ----------
  R.spLogi = R.spLogi || {};
  R.spIdx = async (state, shop, sku) => { const all = []; for (let p = 1; p <= 30; p++) { const body = { state, sortName: 3, sortValue: 0, pageNum: p, pageSize: 300, shopIds: String(shop) }; if (sku) Object.assign(body, { searchType: 4, searchValue: sku, vagueSearchType: 0 }); const d = sess(await __G.post('/api/shopee/product/index?pageNum=' + p, body)); const LL = ((d.data || {}).list) || []; for (const it of LL) if (String(it.shopId) === String(shop)) all.push(it); if (LL.length < 300) break; } return all; };
  R.spAttr = (id, name, valueId, valueName, mand) => ({ mandatory: !!mand, attribute_id: id, original_attribute_name: name, display_attribute_name: null, is_mandatory: !!mand, input_validation_type: null, format_type: null, date_format_type: null, input_type: null, attribute_unit: null, attribute_type: null, attribute_value_list: [{ value_id: valueId, original_value_name: valueName, display_value_name: null, value_unit: '', parent_attribute_list: null, parent_brand_list: null }] });
  const spShops = C => { const o = {}; for (const sk of (C.spShops || ['SSS', 'JJ', 'MP'])) o[sk] = R.SP[sk]; return o; };
  // 18/12: o batch-collect do ML para a Shopee ACRESCENTA valores da ficha no fim do nome do rascunho (ex.: "... Fonte 12v Rgb 127v 12v"):
  // casar pelo comeco (titulo do ML + espaco), o mais longo que servir
  R.mt = (titles, name) => { name = String(name || ''); let best = -1, bl = -1; titles.forEach((t, i) => { if ((name === t || name.startsWith(t + ' ')) && t.length > bl) { best = i; bl = t.length; } }); return best; };
  // 1) recolhe os anuncios da Isadora para as lojas da Shopee (rascunhos), em lotes
  R.spCollect = async (k, n) => {
    const C = R.cfg[k]; const S = R.st[k] = R.st[k] || {}; const SH = spShops(C);
    const rows = (S.mlRows && S.mlRows.length ? S.mlRows : (await R.mlRows(k)).map(x => ({ id: x.id, shop: x.shop, item: x.item, st: x.st, t: x.t })));
    const srcAll = rows.filter(r => r.shop === R.ML.ISA && r.item && r.st === 'online');
    const want = C.titles.slice(0, n || C.titles.length); const src = want.map(t => srcAll.find(r => r.t === t)).filter(Boolean);
    if (src.length !== want.length) throw new Error('fonte ISA ' + src.length + '/' + want.length);
    S.spD = S.spD || {}; S.spSent = S.spSent || {};
    const scan = async sk => { const m = {}; for (const x of await R.spIdx('draft', SH[sk])) { const id = String(x.idStr || x.id); if ((S.spPre[sk] || []).includes(id)) continue; const j = R.mt(C.titles, x.name); if (j >= 0) m[C.titles[j]] = id; } return m; };
    if (!S.spPre) { S.spPre = {}; for (const sk of Object.keys(SH)) S.spPre[sk] = (await R.spIdx('draft', SH[sk])).map(x => String(x.idStr || x.id)); await R.save(k); }
    for (let i = 0; i < src.length; i += 20) {
      const part = src.slice(i, i + 20).filter(r => !S.spSent[r.id]); if (!part.length) continue;
      const r1 = sess(await __G.pj('/api/move/batch-collect', { ids: part.map(r => r.id), shopIds: Object.values(SH).map(Number), platform: 'mercado' }));
      L(k, 'SP collect ' + part.length + ' x ' + Object.keys(SH).join(',') + ' code ' + r1.code + ' ' + String(r1.msg || '').slice(0, 60)); if (r1.code !== 0) throw new Error('collect ' + r1.code + ' ' + String(r1.msg || '').slice(0, 80));
      part.forEach(r => { S.spSent[r.id] = 1; }); await R.save(k);
      const need = Object.keys(S.spSent).length;
      // 18/12: SOMAR ao que ja havia (os ja publicados deixam de ser rascunho; trocar pelo scan fazia o laco esperar 5 min por lote)
      for (let t = 0; t < 40; t++) { await sl(8); let ok = true; for (const sk of Object.keys(SH)) { S.spD[sk] = Object.assign(S.spD[sk] || {}, await scan(sk)); if (Object.keys(S.spD[sk]).length < need) ok = false; } if (ok) break; }
      L(k, 'SP rascunhos ' + Object.keys(SH).map(sk => sk + ' ' + Object.keys(S.spD[sk] || {}).length).join(' ') + ' / ' + need); await R.save(k);
    }
    return Object.fromEntries(Object.keys(SH).map(sk => [sk, Object.keys(S.spD[sk] || {}).length]));
  };
  // 2) edita (categoria, atributos, titulo longo, preco, fotos) e publica, loja por loja, em lotes de 20
  R.spPublish = async (k, only) => {
    const C = R.cfg[k]; const S = R.st[k] = R.st[k] || {}; const SH = spShops(C); S.spPub = S.spPub || {};
    for (const [sk, sh] of Object.entries(SH)) {
      if (only && !only.includes(sk)) continue;
      const D = S.spD[sk] || {}; const ids = Object.values(D).filter(id => !S.spPub[id]); if (!ids.length) continue;
      if (!R.spLogi[sh]) { const rid = (C.spLogiRef || {})[sk]; if (!rid) throw new Error('sem referencia de frete ' + sk); const rr = sess(await __G.pj('/api/shopee/product/batch-edit-index', [String(rid)])); const ref = (rr.data || [])[0]; if (!ref || !ref.logistics) throw new Error('referencia de frete vazia ' + sk); R.spLogi[sh] = ref.logistics; }
      for (let i = 0; i < ids.length; i += 20) {
        const part = ids.slice(i, i + 20);
        const fr = sess(await __G.pj('/api/shopee/product/batch-edit-index', part)); const items = [];
        for (const p of (fr.data || [])) {
          if (p.hasVariation) throw new Error('variacao ' + p.idStr); const j = R.mt(C.titles, p.name); if (j < 0) continue;
          const title = ((C.tSPx && C.tSPx[sk]) || C.tSP)[j]; if (!title) throw new Error('sem titulo Shopee ' + j);
          const si = __G.buildSaveItem(p, { newSku: C.sku, newTitle: title, newDesc: C.spDesc || C.desc });
          si.categoryId = C.spCat; si.attributes = C.spAttrs; si.brandInfo = C.spBrand || JSON.stringify({ brand_id: 0, original_brand_name: 'NoBrand', display_brand_name: null }); si.logistics = R.spLogi[sh];
          si.price = C.price; si.stock = 10; si.weight = C.w; si.packageLength = C.dims[0]; si.packageWidth = C.dims[1]; si.packageHeight = C.dims[2];
          let im = String(p.mainImage || '').split('|').filter(Boolean); if (im.length < Math.max(...C.spPick) + 1) im = String(p.sourceImgUrl || '').split('|').filter(Boolean);
          const pick = C.spPick.map(x => im[x]).filter(Boolean); if (pick.length !== C.spPick.length) throw new Error('fotos shopee ' + p.idStr + ' ' + im.length);
          si.mainImage = pick.concat([R.IMG.NOTA, R.IMG.H2]).join('|'); items.push(si);
        }
        if (items.length !== part.length) throw new Error('itens ' + sk + ' ' + items.length + '/' + part.length);
        const blob = await __G.zipFn(__G.jsonStrFn(items), 'shopeeGlobalSave.txt'); const fd = new FormData(); fd.append('file', blob); fd.append('isPublish', 1); fd.append('anyway', false);
        const r = await fetch('/api/shopee/product/save-batch-edit', { method: 'POST', body: fd, credentials: 'include' }); const res = sess(JSON.parse(__G.fixIds(await r.text())));
        L(k, 'SP ' + sk + ' save ' + part.length + ' code ' + res.code + ' ' + String(res.msg || '').slice(0, 60)); if (res.code !== 0) throw new Error('save ' + sk + ' ' + String(res.msg || '').slice(0, 80));
        let w = null; try { w = await __G.waitTask(res.data, items.length); } catch (e) { w = { state: 'x' }; } L(k, 'SP ' + sk + ' tarefa ' + (w && w.state));
        part.forEach(id => { S.spPub[id] = 1; }); await R.save(k); await sl(4);
      }
    }
    return Object.keys(S.spPub).length;
  };
  // 3) estados (NORMAL / falhou), 1 republicacao dos que falharam, e ids da Shopee
  R.spStates = async (k, republish) => {
    const C = R.cfg[k]; const S = R.st[k] = R.st[k] || {}; const SH = spShops(C); S.spIds = S.spIds || {}; const st = {}; S.spFail = {};
    for (const [sk, sh] of Object.entries(SH)) {
      const set = new Set(Object.values(S.spD[sk] || {})); st[sk] = {}; S.spIds[sk] = S.spIds[sk] || {};
      for (const s of ['draft', 'publishing', 'fail', 'online']) { for (const it of await R.spIdx(s, sh, s === 'online' ? C.sku : null)) { const id = String(it.idStr || it.id); if (!set.has(id)) continue; const kk = s + (it.productStatus ? '/' + it.productStatus : ''); st[sk][kk] = (st[sk][kk] || 0) + 1; if (s === 'online' && it.productStatus === 'NORMAL') S.spIds[sk][id] = String(it.itemId); if (s === 'fail') { S.spFail[id] = sk + ' ' + String(it.errMsg || '').slice(0, 100); if (republish) { await __G.post('/api/shopee/product/batch-publish', { ids: id, anyway: 'false' }); await sl(1); } } } }
    }
    S.spSt = st; await R.save(k); L(k, 'SP estados ' + JSON.stringify(st) + (Object.keys(S.spFail).length ? ' FALHAS ' + JSON.stringify(Object.values(S.spFail).slice(0, 3)) : ''));
    return st;
  };
  // 4) promocao: entra nas promocoes DO MES da loja ("<MES> SSS n" etc., em andamento) que tiverem vaga, com o preco promocional do cfg
  R.spPromoRun = async (k) => {
    const C = R.cfg[k]; const S = R.st[k] = R.st[k] || {}; const SH = spShops(C); S.spPromo = S.spPromo || {};
    const M3 = R.MES(); const RX = { SSS: new RegExp('^' + M3 + ' SSS \\d+$'), JJ: new RegExp('^' + M3 + ' JJ \\d+$'), GER: new RegExp('^' + M3 + ' GER \\d+$'), MP: new RegExp('^' + M3 + ' MULTI \\d+$') };
    for (const [sk, sh] of Object.entries(SH)) {
      let todo = Object.entries(S.spIds[sk] || {}).filter(([id]) => !S.spPromo[id]);
      while (todo.length) {
        const pr = sess(await __G.post('/api/shopee/promotion/index', { pageNum: 1, pageSize: 100 })); const PL = (pr.data && pr.data.page && pr.data.page.list) || [];
        const cands = PL.filter(x => String(x.shopId) === sh && RX[sk].test(String(x.promotionName)) && /ongoing/i.test(String(x.status)) && Number(x.productCount || 0) < 1000).sort((a, b) => Number(a.productCount || 0) - Number(b.productCount || 0)); const p = cands[0];
        if (!p) { L(k, 'SP ' + sk + ' sem promocao com vaga (' + todo.length + ' ficaram sem)'); break; }
        const room = 1000 - Number(p.productCount || 0); const part = todo.slice(0, Math.min(50, room)); if (!part.length) break;
        const body = { shopId: String(p.shopId), promotionName: p.promotionName, startTime: String(p.startTime), endTime: String(p.endTime), enableAutoRenew: String(p.enableAutoRenew || 0), promotionProductStr: JSON.stringify(part.map(([id, item]) => ({ itemId: Number(item), promotionPrice: C.spPromo.toFixed(2), purchaseLimit: null, hasVariation: 0, editStatus: 'add', totalReservedStock: '' }))), deleteActivityProducts: '[]', promotionId: String(p.promotionId), id: String(p.idStr || p.id) };
        const r = sess(await __G.post('/api/shopee/promotion/add', body)); const okk = r.code === 0 && /success/.test(String((r.data || {}).state || ''));
        L(k, 'SP ' + sk + ' promo ' + p.promotionName + ' +' + part.length + ' a ' + C.spPromo + ' code ' + r.code + ' ' + String(JSON.stringify(r.data)).slice(-70));
        if (!okk) break; part.forEach(([id]) => { S.spPromo[id] = p.promotionName; }); await R.save(k); todo = todo.slice(part.length); await sl(3);
      }
    }
    return Object.keys(S.spPromo).length;
  };
  // 5) confere por SYNC: NORMAL, titulo, preco cheio e preco promocional
  R.spVerify = async (k) => {
    const C = R.cfg[k]; const S = R.st[k] = R.st[k] || {}; const SH = spShops(C); const res = {};
    for (const [sk, sh] of Object.entries(SH)) {
      const ids = Object.values(S.spD[sk] || {}); for (let i = 0; i < ids.length; i += 100) { const r = await __G.post('/api/shopee/product/sync', { ids: ids.slice(i, i + 100).join(',') }); if (r && typeof r.data === 'string') await R.chk(r.data, 40); }
      const set = new Set(ids); const on = (await R.spIdx('online', sh, C.sku)).filter(x => set.has(String(x.idStr || x.id))); const TS = new Set(((C.tSPx && C.tSPx[sk]) || C.tSP));
      res[sk] = { rasc: ids.length, online: on.length, normal: on.filter(x => x.productStatus === 'NORMAL').length, titulo: on.filter(x => TS.has(String(x.name))).length, preco: on.filter(x => Math.abs(Number(x.price) - C.price) < 0.005).length, promo: on.filter(x => Number(x.isPromotion) === 1 && Math.abs(Number(x.salePrice) - C.spPromo) < 0.011).length, outros: [...new Set(on.filter(x => x.productStatus !== 'NORMAL').map(x => x.productStatus))].join(',') };
    }
    S.spVer = res; await R.save(k); L(k, 'SP conferido por sync ' + JSON.stringify(res)); return res;
  };

  // ---------- Armazem: mapeamento ----------
  R.mapRun = async (k) => {
    const C = R.cfg[k]; const S = R.st[k] = R.st[k] || {}; if (!C.wh) return 'sem armazem';
    // 18/12: no ML o titulo do anuncio = familyName + atributos da ficha (ex.: "... 12v Rgb 127v 12v") -> casar so pelo SKU
    // (todo anuncio do mesmo SKU vai para o produto do armazem, inclusive o do dono)
    const SH = spShops(C); const res = {};
    for (const [pl, shops] of [['mercado', mlShops(C).map(s => Number(R.ML[s]))], ['shopee', Object.values(SH).map(Number)]]) {
      const r = sess(await __G.pj('/api/product-map-sku/map-detect', { platform: pl, shopList: shops })); if (r.code === 0 && r.data) { await R.chk(r.data, 40); }
      let tot = 0, ja = 0, ok = 0, er = 0;
      for (const sh of shops) {
        // 18/12: com exatamente 100 linhas a pagina 2 devolve as MESMAS 100 (o laco ia ate 8 e mapeava cada linha 8 vezes): parar pelo total e sem repetir id
        const lines = [], seenL = new Set(); for (let p = 1; p <= 8; p++) { const dd = sess(await __G.pj('/api/product-map-sku/index', { platform: pl, shopList: [sh], pageNum: p, pageSize: 100, sortName: '0', sortValue: '0', searchType: '2', searchValue: C.sku })); const LX = ((dd.data && dd.data.list) || []); let nw = 0; for (const x of LX) { const i = String(x.idStr || x.id); if (seenL.has(i)) continue; seenL.add(i); lines.push(x); nw++; } const tot = Number((dd.data && dd.data.total) || 0); if (LX.length < 100 || !nw || (tot && lines.length >= tot)) break; }
        const mine = lines.filter(x => String(x.itemSku || x.variantSku || '').trim() === C.sku);
        tot += mine.length;
        for (const x of mine) { if (Number(x.mapStatus) === 1) { ja++; continue; } const r2 = sess(await __G.pj('/api/product-map-sku/map-group-sku', { platform: pl, skuId: C.wh, id: String(x.idStr || x.id) })); if (r2.code === 0) ok++; else er++; await sl(0.3); }
      }
      res[pl] = tot + ' linhas, ja ' + ja + ', +' + ok + ', erro ' + er; L(k, 'mapa ' + pl + ' ' + res[pl]);
    }
    S.map = res; await R.save(k); return res;
  };

  // ---------- executor de etapas (uma chave por vez; para no 1o erro; andamento no titulo) ----------
  R.step = async (k, name, fn) => {
    const S = R.st[k] = R.st[k] || {}; if (R.busy) return 'ocupado ' + R.busy; R.busy = k + ':' + name; S.err = null; S.stage = name;
    const tt = () => { document.title = 'RP2 ' + k + ' ' + S.stage + ' | ' + (R.log.slice(-1)[0] || '').slice(9, 170); };
    const iv = setInterval(tt, 3000);
    try { R.guard(); const r = await fn(); S.last = { name, r, at: Date.now() }; S.stage = name + ' OK'; L(k, name + ' OK ' + JSON.stringify(r).slice(0, 300)); await R.save(k); }
    catch (e) { S.err = String(e && e.message || e).slice(0, 300); S.stage = name + ' ERRO'; L(k, name + ' ERRO ' + S.err); await R.save(k); }
    finally { clearInterval(iv); R.busy = null; tt(); }
    return S.stage;
  };
  R.tail = (n) => R.log.slice(-(n || 12)).join(' ## ');
})();
'rep2_lib ' + window.RP2.v;
