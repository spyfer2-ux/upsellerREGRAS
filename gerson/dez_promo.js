// gerson/dez_promo.js - PROMOCOES DE DEZEMBRO (secao 156 do README, 28/11/2026)
// Uso (aba PROPRIA do app.upseller.com, logada, depois do gerson_lib.js: await __G.boot()):
//   1) carregar window.__PR  = promocoes em andamento da Shopee  [{shop, name, id, pid, start, end, items:[{item, price, sale, hv, sku}]}]
//      e       window.__ON  = anuncios NORMAL por loja            {shopId: {itemId: {price, hv, sku}}}
//   2) await __DZ.init(); await __DZ.run();          // cria as sucessoras e inclui de 50 em 50 (estado em IndexedDB FX_DEZ_PROMO)
//   3) variacoes: __DZ.hvBody(plano, lista)          // corpo certo para anuncio COM variacao
// REGRAS: GERSON 12% sobre o preco cheio (dono, 28/11) mantendo quem ja tinha >= 17% (precos especiais: FUN977-978 = 380,00 etc.);
// outras lojas = MESMO preco promocional que ja tinham (8% para quem nao tinha). Inicio = fim da promocao atual + 5 min; fim 31/12 23h59 (BRT).
// ACHADOS: (a) a Shopee aceita promocao FUTURA para anuncio que ainda esta em promocao EM ANDAMENTO, desde que os periodos nao se cruzem;
// (b) anuncio PAUSADO e recusado ("Error.product_status_changed") - so entra anuncio NORMAL; o resto do bloco entra;
// (c) anuncio COM variacao: hasVariation 1 + variationInfo como TEXTO JSON (string dentro do JSON): [{variantId, variantPromotionPrice,
//     totalReservedStock:'', status:'ADD', operaStatus:true}]. Mandando variationInfo como lista a API responde sucesso e NAO inclui nada.
// (d) a resposta de inclusao em promocao que ja existe nao traz successNum: conferir sempre pelo /promotion/detail.
window.__DZ = (function () {
  const KEY = 'FX_DEZ_PROMO', END = 1798772340 /* 31/12/2026 23:59 BRT */, sl = ms => new Promise(r => setTimeout(r, ms));
  // [loja, promocao atual, promocao nova, % da regra]
  const DEF = [['1188127', 'OITO GER', 'DEZ GER 1', 12], ['1188127', 'TORRES SSS', 'DEZ GER 2', 12], ['1188127', 'VECTRA', 'DEZ GER 3', 12],
    ['1099666', 'OUTUBRO', 'DEZ JJ 1', 8], ['1099666', 'VECTRA', 'DEZ JJ 2', 8], ['1108318', 'TORRES', 'DEZ SSS 1', 8], ['1108318', 'VECTRA', 'DEZ SSS 2', 8],
    ['1223200', 'OITO MULTI', 'DEZ MULTI 1', 8], ['1223200', 'OITO MULTI 2', 'DEZ MULTI 2', 8], ['1223200', 'OITO MULTI 3', 'DEZ MULTI 3', 8]];
  const price = (pct, pr, sale) => {
    const cur = sale > 0 && pr > 0 ? 1 - sale / pr : 0;
    if (pct === 12) return cur >= 0.17 ? sale : Math.round(pr * 88) / 100;
    return sale > 0 ? sale : Math.floor(pr * 92) / 100;
  };
  function build() {
    const PR = window.__PR, ON = window.__ON, plans = [];
    for (const [shop, src, name, pct] of DEF) {
      const P = PR.find(p => p.shop === shop && p.name === src);
      if (!P) { plans.push({ shop, src, name, err: 'sem origem' }); continue; }
      const a = [];
      for (const x of P.items) {
        const o = ON[shop][x.item];
        if (!o || x.hv || o.hv) continue; // so NORMAL sem variacao (pausado a Shopee recusa; variacao vai pelo hvBody)
        a.push({ i: String(x.item), pp: Number(price(pct, o.price, x.sale)).toFixed(2), pr: o.price, s: 0 });
      }
      plans.push({ shop, src, name, pct, start: P.end + 300, end: END, id: null, pid: null, items: a, pos: 0, okN: 0, failN: 0, log: [] });
    }
    return plans;
  }
  const save = async () => { await __G.idb.set(KEY, window.__DZS); };
  async function init() { let S = await __G.idb.get(KEY); if (!S) S = { plans: build(), at: new Date().toISOString() }; window.__DZS = S; await save(); return sum(); }
  function sum() { const S = window.__DZS; return { run: S.run, err: S.err || '', fim: S.fim || '', p: S.plans.map(p => p.name + ' ' + p.pos + '/' + (p.items || []).length + (p.id ? ' id' : '')) }; }
  const row = e => ({ itemId: Number(e.i), promotionPrice: e.pp, purchaseLimit: null, hasVariation: 0, editStatus: 'add', totalReservedStock: '' });
  async function run(maxPlans) {
    const S = window.__DZS; S.run = 1; S.stop = 0; S.err = ''; let done = 0;
    for (const pl of S.plans) {
      if (pl.err) continue; if (maxPlans && done >= maxPlans) break; done++;
      while (pl.pos < pl.items.length) {
        if (S.stop) { S.run = 0; await save(); return 'stop'; }
        const ch = pl.items.slice(pl.pos, pl.pos + 50);
        const body = { shopId: pl.shop, promotionName: pl.name, startTime: pl.start, endTime: pl.end, enableAutoRenew: 0, promotionProductStr: JSON.stringify(ch.map(row)), deleteActivityProducts: '[]' };
        if (pl.id) { body.promotionId = pl.pid; body.id = pl.id; } // sem promotionId/id = CRIA a promocao (ja com os 50 primeiros)
        const r = await __G.post('/api/shopee/promotion/add', body); const d = r.data || {};
        if (r.code !== 0) { S.err = pl.name + ' code ' + r.code + ' ' + String(r.msg || '').slice(0, 100); S.run = 0; await save(); return 'err'; }
        if (!pl.id) {
          pl.id = String(d.id || ''); if (!pl.id || !d.successNum) { S.err = pl.name + ' criacao sem id'; S.run = 0; await save(); return 'err'; }
          await sl(3000); const dt = (await __G.post('/api/shopee/promotion/detail', { id: pl.id })).data || {}; pl.pid = String(dt.promotionId || '');
          if (!/^\d+$/.test(pl.pid)) { S.err = pl.name + ' sem promotionId'; S.run = 0; await save(); return 'err'; }
        }
        const fl = (d.bar || {}).failList || [];
        pl.log.push({ pos: pl.pos, fail: d.failedNum, st: String(d.state || '').replace('Error.', ''), fl: fl.length ? JSON.stringify(fl).slice(0, 500) : '' });
        ch.forEach(e => e.s = 1); pl.pos += ch.length; pl.failN += (d.failedNum || 0); await save(); await sl(1200);
      }
    }
    S.run = 0; if (!maxPlans) S.fim = new Date().toISOString(); await save(); return 'fim';
  }
  // anuncio COM variacao: qs = [{item, vars:[{vid (variationId), pp ('x.xx')}]}]; 20 anuncios por chamada
  const hvBody = (pl, qs, novo) => {
    const b = { shopId: pl.shop, promotionName: pl.name, startTime: pl.start, endTime: pl.end, enableAutoRenew: 0, deleteActivityProducts: '[]',
      promotionProductStr: JSON.stringify(qs.map(q => ({ itemId: Number(q.item), promotionPrice: q.vars[0].pp, purchaseLimit: null, hasVariation: 1, editStatus: 'add',
        variationInfo: JSON.stringify(q.vars.map(v => ({ variantId: v.vid, variantPromotionPrice: v.pp, totalReservedStock: '', status: 'ADD', operaStatus: true }))), totalReservedStock: '' }))) };
    if (!novo) { b.promotionId = pl.pid; b.id = pl.id; }
    return b;
  };
  return { build, init, run, sum, save, hvBody, price, stop: () => { window.__DZS.stop = 1; } };
})();

// TIKTOK - atividade nova de Desconto do Produto (capturado do codigo da tela discount-promotions-create):
//   criar:   POST JSON /api/tiktok/promotion-activity/add {shopId (numero), activityTitle, startTime 'AAAA-MM-DD HH:mm:ss', endTime, activityType:'DIRECT_DISCOUNT',
//            productLevel:'PRODUCT', enableAutoRenew:0, products:[]} -> data.idStr (id do UpSeller) e data.activityId (TikTok). A criacao NAO inclui produto nenhum.
//   incluir: POST JSON /api/tiktok/promotion-activity/add-product {products:[{productId:<idStr do anuncio>, quantityLimit:-1, quantityPerUser:-1, discount:'8'}],
//            id:<id da atividade>, operateType: 0 na 1a inclusao de atividade nova / 1 nas seguintes}; 50 por chamada entram em ~6 s.
//   conferir: POST JSON /api/tiktok/promotion-activity/page {pageNum,pageSize} (productCount, failItemCount) e GET /api/tiktok/promotion-activity/detail?id= (productList com discount).
//   O /api/check-process dessa tarefa responde code -1 (nao serve): esperar o productCount subir.
window.__TD = (function () {
  const sl = ms => new Promise(r => setTimeout(r, ms)), KEY = 'FX_TK_DEZ', st = { run: 0, stop: 0, err: '' };
  const page = async () => { const a = await __G.pj('/api/tiktok/promotion-activity/page', { pageNum: 1, pageSize: 50 }); return ((a.data || {}).list || ((a.data || {}).page || {}).list || []); };
  // window.__TDS = {acts:[{shop, title, start, end, id:null, items:[{id, disc}], pos:0, log:[]}]}
  async function run(chunk) {
    const S = window.__TDS; st.run = 1; st.stop = 0; st.err = ''; chunk = chunk || 50;
    for (const a of S.acts) {
      if (st.stop) break;
      if (!a.id) {
        const r = await __G.pj('/api/tiktok/promotion-activity/add', { shopId: Number(a.shop), activityTitle: a.title, startTime: a.start, endTime: a.end, activityType: 'DIRECT_DISCOUNT', productLevel: 'PRODUCT', enableAutoRenew: 0, products: [] });
        const d = r.data || {}; a.id = String(d.idStr || d.id || ''); a.log.push('criar c' + r.code + ' id' + a.id); await __G.idb.set(KEY, S);
        if (r.code !== 0 || !/^\d+$/.test(a.id)) { st.err = a.title + ' criacao ' + r.code + ' ' + r.msg; a.id = null; break; }
        await sl(4000);
      }
      while (a.pos < a.items.length) {
        if (st.stop) break;
        const ch = a.items.slice(a.pos, a.pos + chunk), t0 = Date.now();
        const r = await __G.pj('/api/tiktok/promotion-activity/add-product', { products: ch.map(p => ({ productId: p.id, quantityLimit: -1, quantityPerUser: -1, discount: p.disc })), id: a.id, operateType: a.pos === 0 ? 0 : 1 });
        if (r.code !== 0) { st.err = a.title + ' add ' + r.code + ' ' + String(r.msg || '').slice(0, 80); await __G.idb.set(KEY, S); st.run = 0; return 'err'; }
        let n = -1, f = 0, same = 0, last = -1;
        for (let t = 0; t < 60; t++) { await sl(5000); const row = (await page()).find(x => String(x.idStr || x.id) === a.id); if (row) { n = row.productCount || 0; f = row.failItemCount || 0; } if (n + f >= a.pos + ch.length - (a.lost || 0)) break; if (n === last) same++; else { same = 0; last = n; } if (same >= 14) break; }
        const exp = a.pos + ch.length - (a.lost || 0); if (n + f < exp) a.lost = (a.lost || 0) + (exp - (n + f));
        a.log.push(a.pos + ' n' + n + ' f' + f + ' ' + Math.round((Date.now() - t0) / 1000) + 's'); a.pos += ch.length; a.n = n; a.f = f; await __G.idb.set(KEY, S);
      }
    }
    st.run = 0; return 'fim';
  }
  return { run, st, page };
})();

// COMPATIBILIDADE DO ML - acrescenta o carro do titulo que falta (secao 156.6). x = {id (UpSeller), itemId (MLB), shopId, add:[vehicleIds do catalogo]}
// Le AO VIVO (G3.vehiclesOf), grava a UNIAO (o add-vehicle substitui a lista), rele ao vivo e regrava 1 vez se nao pegou. FREIO: se a lista ao vivo diminuir, para tudo.
window.__CF = (function () {
  const sl = ms => new Promise(r => setTimeout(r, ms)), KEY = 'FX_COMPAT_FIX_2811', S = { run: 0, stop: 0, brake: '', n: 0 };
  async function one(x) {
    const live = await G3.vehiclesOf(x.itemId, x.shopId); if (live.err) { x.done = 'err:' + live.err; return; }
    const cur = live.ids.map(String), set = new Set(cur), need = x.add.map(String).filter(i => !set.has(i)); x.n0 = cur.length;
    if (!need.length) { x.done = 'ja'; x.n1 = cur.length; return; }
    const uni = cur.concat(need); let r = await G3.setVehicles(x.id, uni); x.code = r.code;
    const chk = async () => { const l2 = await G3.vehiclesOf(x.itemId, x.shopId); if (l2.err) return { err: l2.err }; const s2 = new Set(l2.ids.map(String)); return { n: s2.size, miss: need.filter(i => !s2.has(i)).length }; };
    await sl(3000); let c = await chk(); if (c.err || c.miss) { await sl(5000); c = await chk(); }
    if (!c.err && c.miss && r.code === 0) { r = await G3.setVehicles(x.id, uni); x.code2 = r.code; await sl(5000); c = await chk(); }
    if (c.err) { x.done = 'err2:' + c.err; return; }
    x.n1 = c.n; x.missN = c.miss; if (c.n < cur.length) { S.brake = x.id + ' ' + cur.length + '>' + c.n; S.stop = 1; }
    x.done = c.miss ? ('falta ' + c.miss) : 'ok';
  }
  async function run(max) { S.run = 1; S.stop = 0; const T = window.__CT; let k = 0; for (const x of T) { if (S.stop) break; if (x.done || !x.add || !x.add.length) continue; if (max && k >= max) break; try { await one(x); } catch (e) { x.done = 'exc:' + e.message.slice(0, 60); } k++; S.n++; await __G.idb.set(KEY, { at: new Date().toISOString(), T }); await sl(700); } S.run = 0; return sum(); }
  function sum() { const g = {}; window.__CT.forEach(x => { const k = x.b + ' ' + (x.done || (x.add && x.add.length ? 'pend' : 'fora')); g[k] = (g[k] || 0) + 1; }); return { run: S.run, brake: S.brake, n: S.n, g }; }
  return { run, sum, S, one };
})();
