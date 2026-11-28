// gerson/mp_preco.js - PRECO DA MULTIPARTS IGUAL AO DA SSS SHOPEE (secao 158 do README, 28/11/2026)
// Ordem do dono: "Deixe o preco alto da multiparts como esta mas reduza o preco dele pela promocao.
//                 E o de valor baixo vc aumenta e fica tentando com o tempo dar desconto" + preco certo = "O da SSS Shopee".
// PLANO (IndexedDB FX_MP_PRECO_PLAN = {PL, REF}):
//   REF[sku] = {ref: preco mais comum do SKU na SSS Shopee (ativos sem variacao; so vale com 60% ou mais dos anuncios nesse preco),
//               fin: preco promocional mais comum desses anuncios (sem promocao: ref x 0,92)}
//   PL = anuncios ATIVOS sem variacao da MULTIPARTS com preco diferente do ref:
//        tipo 'hi'  (acima, ate 25%)  -> preco cheio fica; preco promocional = fin na promocao em andamento e na de dezembro (editStatus 'update')
//        tipo 'lo'  (abaixo, ate 25%) -> sai das 2 promocoes, preco cheio = ref, volta para as 2 promocoes com fin (editStatus 'add')
//        'hiBig' / 'loBig' (mais de 25%) -> NAO mexe: lista para o dono (quase sempre e SKU ou tipo errado no anuncio - regra 67.11)
// ACHADOS: (a) a Shopee NAO muda o preco cheio de anuncio que esta em promocao EM ANDAMENTO nem FUTURA (o Editar em Massa responde sucesso
//   e o preco fica igual): tirar das duas antes; (b) depois de subir o preco a Shopee aceitou o desconto na hora (0 recusa em 188);
//   (c) tirar da promocao: promotionProductStr '[]' + deleteActivityProducts '[{"itemId":...}]'; (d) a aba de trabalho morre de 10 em 10 min:
//   blocos de 20, estado gravado a cada etapa e run() retoma quem ficou FORA DA PROMOCAO (del_on sem s) antes de abrir bloco novo;
//   (e) NAO usar o indice inteiro (__MG.idx) para conferir: batch-edit-index dos ids do bloco.
// Uso (aba PROPRIA, depois do gerson_lib.js + await __G.boot()): await __LO2.boot(); await __LO2.run(20);  // __LO2.sum() mostra o estado
window.__LO2 = (function () {
  const sl = ms => new Promise(r => setTimeout(r, ms)); const st = { run: 0, stop: 0, err: '', log: [], blk: 0 }; const P = () => window.__P;
  const saveSt = async () => { await __G.idb.set('FX_MP_PRECO_PLAN', { at: new Date().toISOString(), PL: window.__PL, REF: window.__REF }); };
  const updBody = (p, rows, stt) => ({ shopId: '1223200', promotionName: p.name, startTime: p.start, endTime: p.end, enableAutoRenew: 0, promotionId: p.pid, id: p.id,
    promotionProductStr: JSON.stringify(rows.map(x => ({ itemId: Number(x.item), promotionPrice: Number(x.fin).toFixed(2), purchaseLimit: 0, hasVariation: 0, editStatus: stt || 'update', totalReservedStock: '' }))), deleteActivityProducts: '[]' });
  const delBody = (p, rows) => ({ shopId: '1223200', promotionName: p.name, startTime: p.start, endTime: p.end, enableAutoRenew: 0, promotionId: p.pid, id: p.id,
    promotionProductStr: '[]', deleteActivityProducts: JSON.stringify(rows.map(z => ({ itemId: Number(z.item) }))) });
  async function boot() {
    const S = await __G.idb.get('FX_MP_PRECO_PLAN'); window.__PL = S.PL; window.__REF = S.REF;
    const li = await __G.post('/api/shopee/promotion/index', { pageNum: 1, pageSize: 50 });
    const rows = ((((li.data || {}).page || {}).list) || []).filter(x => String(x.shopId) === '1223200' && (x.status === 'ongoing' || x.status === 'upcoming'));
    const PP = {}; rows.forEach(r => { PP[r.promotionName] = { id: String(r.idStr || r.id), pid: String(r.promotionId), name: r.promotionName, st: r.status, start: r.startTime, end: r.endTime, n: r.productCount }; });
    window.__P = PP; return sum();
  }
  const promoCall = async (body, tag) => { const r = await __G.post('/api/shopee/promotion/add', body); const d = r.data || {}; const fl = (d.bar || {}).failList || []; st.log.push(tag + ' c' + r.code + ' f' + (d.failedNum || 0) + ' ' + String(d.state || r.msg || '').replace('Error.', '') + (fl.length ? ' ' + JSON.stringify(fl).slice(0, 200) : '')); return r.code === 0; };
  const syncIds = async (ids) => { for (let i = 0; i < ids.length; i += 100) { const r = await __G.post('/api/shopee/product/sync', { ids: ids.slice(i, i + 100).join(',') }); const key = typeof r.data === 'string' ? r.data : JSON.stringify(r.data); for (let t = 0; t < 60; t++) { await sl(4000); const c = await __G.get('/api/check-process?uuid=' + encodeURIComponent(key)); const pm = ((c.data || {}).processMsg) || c.data || {}; if (pm.code === 1 || (pm.totalNum && pm.num >= pm.totalNum)) break; } } };
  const readP = async (L) => { const fr = await __G.pj('/api/shopee/product/batch-edit-index', L.map(x => x.id)); const m = {}; (fr.data || []).forEach(p => m[String(p.idStr)] = p); return m; };
  const byP = (L, k) => { const m = {}; L.forEach(x => { if (x[k]) (m[x[k]] = m[x[k]] || []).push(x); }); return m; };
  // L ja esta FORA das promocoes: sobe o preco (se ainda nao subiu), sincroniza, confere e devolve para as promocoes
  async function finish(L) {
    let m = await readP(L); const items = [];
    for (const x of L) { const p = m[x.id]; if (!p) { x.s = 'sem leitura'; continue; } const cur = Number(p.price); if (Math.abs(cur - x.ref) < 0.011) continue; if (Math.abs(cur - x.price) > 0.011) { x.s = 'preco mudou ' + cur; continue; }
      const si = __G.buildSaveItem(p, { newSku: p.itemSku, newTitle: p.name, newDesc: p.description }); si.price = x.ref; items.push(si); }
    m = null; let w = { state: 'nada' };
    if (items.length) { const r = await __G.saveBatch(items); if (r.code !== 0) { st.err = 'save c' + r.code + ' ' + r.msg; return false; } w = await __G.waitTask(r.data, items.length); }
    st.log.push('save ' + items.length + ' ' + w.state); await sl(3000); await syncIds(L.map(x => x.id)); await sl(3000);
    let m2 = await readP(L); for (const x of L) { const p = m2[x.id]; x.pNow = p ? Number(p.price) : null; x.priced = p && Math.abs(Number(p.price) - x.ref) < 0.011 ? 1 : 0; } m2 = null;
    for (const k of ['on', 'up']) { const mm = byP(L, k); for (const nm in mm) {
      const good = mm[nm].filter(x => x.priced && !x['add_' + k]); const back = mm[nm].filter(x => !x.priced && !x['add_' + k] && !/sem leitura/.test(x.s || ''));
      if (good.length) { const ok = await promoCall(updBody(P()[nm], good, 'add'), 'add ' + nm + ' ' + good.length); if (ok) good.forEach(x => x['add_' + k] = 1); }
      // preco nao subiu: volta para a promocao com o preco promocional ANTIGO (nao fica sem promocao)
      if (back.length) { const ok = await promoCall(updBody(P()[nm], back.map(x => ({ item: x.item, fin: x.sale > 0 && x.sale < x.price ? x.sale : Math.floor(x.price * 92) / 100 })), 'add'), 'volta ' + nm + ' ' + back.length); if (ok) back.forEach(x => x['add_' + k] = 2); }
      await sl(1200); } }
    L.forEach(x => { if (!x.s || /^preco mudou/.test(x.s)) x.s = x.priced ? 'feito' : (x.s || 'preco nao mudou'); }); await saveSt(); return true;
  }
  async function block(L) {
    for (const k of ['on', 'up']) { const mm = byP(L, k); for (const nm in mm) { const ok = await promoCall(delBody(P()[nm], mm[nm]), 'del ' + nm + ' ' + mm[nm].length); if (!ok) { st.err = 'del ' + nm; return false; } mm[nm].forEach(x => x['del_' + k] = 1); await sl(1200); } }
    await saveSt(); await sl(5000); return finish(L);
  }
  // max = 0: so retoma quem ficou fora da promocao; sem max: vai ate o fim
  async function run(size, max) {
    st.run = 1; st.stop = 0; st.err = ''; let n = 0;
    try { const pend = window.__PL.filter(x => x.tipo === 'lo' && !x.s && x.del_on); if (pend.length) { st.blk++; await finish(pend); }
      while (!st.stop && !st.err) { const L = window.__PL.filter(x => x.tipo === 'lo' && !x.s).slice(0, size || 20); if (!L.length) break; if (max != null && n >= max) break; st.blk++; const ok = await block(L); n++; if (!ok) break; }
    } catch (e) { st.err = 'exc ' + e.message; }
    st.run = 0; return sum();
  }
  function sum() { const g = {}; window.__PL.filter(x => x.tipo === 'lo').forEach(x => { const k = (x.s || (x.del_on ? 'FORA DA PROMO' : 'pend')) + (x.add_on ? ' on' + x.add_on : '') + (x.add_up ? ' up' + x.add_up : ''); g[k] = (g[k] || 0) + 1; }); return { run: st.run, err: st.err, blk: st.blk, g, log: st.log.slice(-8) }; }
  return { boot, run, sum, st, finish, block, syncIds, readP, updBody, delBody };
})();
