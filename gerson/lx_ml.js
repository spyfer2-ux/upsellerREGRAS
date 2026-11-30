// gerson/lx_ml.js - VERSAO LED / XENON NO MERCADO LIVRE A PARTIR DO ANUNCIO BASE (secao 165 do README, 30/11/2026)
// Para o "Shopee -> ML" dos SKUs -M / -X que so existiam na Shopee e cujo SKU BASE ja esta ativo na SS LIGHT.
// Uso (aba PROPRIA, depois do gerson_lib.js + __G.boot() e do G3: window.__get = k => __G.idb.get(k); (0,eval)(await __get('G3_DAYLIB')); await __dayBoot()):
//   (0,eval)(src deste arquivo)
//   __LXC.M = { base:'SSS1103CT', sku:'SSS1103CT-MH8', price:177.56, desc, imgs:[capa Led, fotos do produto..., foto da lampada, 2HORAS, ENVIO],
//               origin:{id,item,sku,t} (anuncio BASE ativo da SS LIGHT com descricao no padrao), titles:[10 titulos de 50 a 60] }
//   await __lxSeq([['M','SSL','1079313'],['M','ISA','1104549']])   // rascunhos -> confere os 10 -> publica; __lxLog mostra
//   depois: G3.pullML(['active']) -> __lxCompat(novos, (await G3.vehiclesOf(origin.item,'1079313')).ids, 'tag') -> mapear (map-detect + map-group-sku) -> BELLIPARTS (__B.plan + __B.run)
// COMO FUNCIONA: G3.mlItem copia o anuncio base N vezes (user-product/copy), captura o corpo do Salvar no 1o rascunho e grava os rascunhos por
//   /api/mercado/user-product/add; o GANCHO abaixo troca, nesse corpo, SKU, fotos, preco e descricao (e atributos, se c.attrs) quando o SKU do corpo e o c.base.
// ORIGEM DE OUTRA LOJA (ex.: Isadora -> SS LIGHT) ou rascunho sem o atributo ORIGIN: o Salvar da tela nao dispara ("captura sem resposta").
//   Saida: c.tplFrom = SKU de um estado LX do mesmo dia e da mesma loja que ja tem modelo (S.tpl) + c.tplSku = SKU desse modelo + c.attrs =
//   atributos do modelo com PART_NUMBER e embalagem (SELLER_PACKAGE_*) do produto novo. O gancho casa pelo c.tplSku.
// Part Number do anuncio Led/Xenon = SKU BASE. Preco = base + 20 (Led) / + 40 (Xenon). Sem promocao (dono nao mandou).
(function () {
  const G3 = window.G3; const DAY = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  window.__LXC = window.__LXC || {}; window.__lxLog = window.__lxLog || [];
  if (!window.__pjOrig) window.__pjOrig = G3.pj;
  G3.pj = async (path, body) => {
    try {
      const c = window.__LXA;
      if (c && path === '/api/mercado/user-product/add' && body && body.userProductList && body.userProductList[0].itemSku === (c.tplSku || c.base)) {
        const up = body.userProductList[0];
        up.itemSku = c.sku; up.mainImage = c.imgs.join('|'); up.itemList[0].price = c.price; up.itemList[0].description = c.desc;
        if (c.attrs) up.attributes = c.attrs;
        window.__LXN = (window.__LXN || 0) + 1;
      }
    } catch (e) { window.__LXE = e.message; }
    return window.__pjOrig(path, body);
  };
  const keyOf = (shop, c) => shop + '|LX|' + (c.day || (c.day = DAY())) + '|' + c.sku;
  // confere os rascunhos gravados contra a configuracao (SKU, preco, descricao, numero de fotos, titulo)
  window.__lxCheck = async (key, c) => {
    const S = G3.st[key]; const g = {}; let pn = '';
    for (const id of S.done) {
      const e = await G3.get('/api/mercado/user-product/edit?id=' + id + '&dataType=2'); const up = e.data.userProductList[0]; const it = up.itemList[0];
      const nf = String(up.mainImage).split('|').length;
      const ok = up.itemSku === c.sku && Number(it.price) === c.price && it.description === c.desc && nf === c.imgs.length && c.titles.includes(e.data.familyName);
      const k = ok ? 'ok' : ('BAD ' + up.itemSku + ' ' + it.price + ' f' + nf + ' ' + (it.description === c.desc ? 'd=' : 'd!') + ' ' + e.data.familyName);
      g[k] = (g[k] || 0) + 1;
      try { const p = JSON.parse(up.attributes).find(a => a.id === 'PART_NUMBER'); pn = p ? (p.valueName || p.value_name) : 'sem'; } catch (x) { pn = 'attr?'; }
    }
    return { g, pn };
  };
  window.__lxOne = async (k, shop, shopId, n) => {
    n = n || 10; const c = window.__LXC[k]; const key = keyOf(shop, c);
    if (c.tplFrom) {
      const src = G3.st[shop + '|LX|' + c.day + '|' + c.tplFrom]; if (!src || !src.tpl) return key + ' sem tpl';
      const S0 = G3.st[key] = G3.st[key] || { key, n, drafts: [], done: [], fail: [] }; if (!S0.tpl) { S0.tpl = src.tpl; S0.err = ''; await G3.saveSt(); }
    }
    window.__LXA = c;
    const it = { shop, shopId, pl: 'ML', sku: c.base, car: 'lx', type: 'LX|' + c.day + '|' + c.sku, n, have: 0, origin: c.origin, titles: c.titles.slice(0, n) };
    let S = await G3.mlItem(it, { publish: false });
    if (S.err) { const e = S.err; S.err = ''; await G3.saveSt(); S = await G3.mlItem(it, { publish: false }); if (S.err) { window.__LXA = null; return key + ' ERR ' + e + ' / ' + S.err; } }
    if (S.done.length < n) { window.__LXA = null; return key + ' incompleto ' + S.done.length + ' ' + JSON.stringify(S.fail).slice(0, 200); }
    const ch = await window.__lxCheck(key, c);
    if (ch.g.ok !== S.done.length) { window.__LXA = null; return key + ' conferencia ' + JSON.stringify(ch.g).slice(0, 200); }
    S = await G3.mlItem(it, { publish: true }); window.__LXA = null;
    return key + ' pub ' + !!S.published + ' ' + String(S.pub || '').slice(0, 60);
  };
  window.__lxSeq = async (list) => {
    window.__lxS = 'seq';
    for (const a of list) { let r; try { r = await window.__lxOne(a[0], a[1], a[2], a[3]); } catch (e) { r = a.join(' ') + ' EXC ' + e.message; } window.__lxLog.push(r); if (!/pub true/.test(r)) { window.__lxS = 'parou'; return; } }
    window.__lxS = 'seq fim';
  };
  // compatibilidade: 1 chamada por vez e leitura AO VIVO depois (regra 100.1); N = linhas do G3.pullML dos anuncios novos
  window.__lxCompat = async (N, ids, tag) => {
    const st = window.__cpS = { tag, n: N.length, set: 0, ok: 0, bad: [], run: 1 };
    for (const x of N) { if (x.vok) continue; let r = null; for (let t = 0; t < 3; t++) { try { r = await G3.setVehicles(x.id, ids); if (r.code === 0) break; } catch (e) { r = { code: -9 }; } await G3.sleep(3000); } st.set++; await G3.sleep(1200); }
    await G3.sleep(8000);
    for (let round = 0; round < 3; round++) {
      for (const x of N) { if (x.vok) continue; let v = {}; try { v = await G3.vehiclesOf(x.item, x.shopId); } catch (e) { } x.vn = (v.ids || []).length; if (x.vn === ids.length) x.vok = 1; else { try { await G3.setVehicles(x.id, ids); } catch (e) { } await G3.sleep(1500); } await G3.sleep(500); }
      st.ok = N.filter(x => x.vok).length; if (st.ok === N.length) break; await G3.sleep(8000);
    }
    st.bad = N.filter(x => !x.vok).map(x => x.item + ' ' + x.vn); st.run = 0;
    await __G.idb.set('FX_LX_' + tag, { at: new Date().toISOString(), L: N.map(x => ({ id: x.id, item: x.item, shop: x.shop, shopId: x.shopId, sku: x.sku, t: x.t, price: x.price, vok: x.vok || 0, vn: x.vn })) });
    return st;
  };
})();
