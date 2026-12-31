// robo/prem_lib.js (19/12/2026) - COPIA PREMIUM DOS ANUNCIOS CLASSICOS DO MERCADO LIVRE (README 220; REGRAS 4 e 10)
// Dono 19/12: "copiar todos os anuncios pra PREMIUM e aumentar o valor pra que eu ganhe a mesma coisa" / "Faz os 7493 e vamos fazer 1000 por dia /
// Prioriza os 432". Comissao nos pedidos dele (20/10 a 19/12): Classico 12%, Premium 17% -> preco Premium = preco do Classico x 0,88 / 0,83 (+6,02%).
// Para cada anuncio ATIVO Classico (gold_special) da SS LIGHT, Isadora e BELLIPARTS: le o anuncio (/user-product/edit), cria um rascunho IGUAL
// (mesmo familyName, atributos, fotos, descricao, SKU, garantia, frete, estoque) com listingTypeId gold_pro e preco x F, confere, publica,
// copia a compatibilidade do Classico (o ML poe o Premium num produto do usuario NOVO - MLBU proprio - entao a compatibilidade NAO vem junto),
// poe o desconto na mesma proporcao do Classico (ate 31/12 ou o fim do desconto dele, o que for depois; nunca final entre 79,00 e 85,78)
// e mapeia no armazem no mesmo produto do Classico. O Classico NAO e tocado.
// Fora: Classico com variacao, SKU pausado pelo dono, produto que ja tem Premium, final x F cruzando R$ 79 (o dono passaria a pagar o frete).
// Fila: primeiro os que ja venderam (432 em 19/12), depois os outros (SKU que mais vende primeiro). Teto: 1.000 por dia (dono) e 300 por hora.
// Uso (aba PROPRIA do UpSeller, depois do gerson_lib + __G.boot() e do G3_DAYLIB + __dayBoot()):
//   eval do arquivo; await PM.load(); await PM.plan();  -> fila em PM.st.q (estado em IndexedDB PREM_STATE)
//   PM.runBg({ max: 1000 })  -> segundo plano em lotes de 20; andamento em PM.S e no titulo da aba; PM.txt() = resumo
//   await PM.verify(dia)     -> sync dos Premium criados no dia + releitura: ativos, preco, desconto
// 22/12/2026 (2212b): o UpSeller manda a compatibilidade ao ML em pedacos de 200 e pedacos se perdem (code 0 mesmo assim; 15% das copias de 19 a 21/12
// ficaram com lista parcial - README 220.5). Agora: fila por loja com pausa (PM.setVeh), conferencia AO VIVO de cada copia no fim do lote (PM.fixVeh) e das que sobrarem no fim do dia,
// e auditoria das antigas (PM.auditVeh / PM.fixOld). Sem o G3_DAYLIB a lib usa as proprias funcoes de compatibilidade: roda em qualquer Chrome logado.
// IDs de 17 digitos: este arquivo tem o proprio parser (fx) que guarda id, skuId, fmId etc. como texto (o JSON.parse arredonda).
(() => {
  const PM = window.PM = window.PM || {};
  PM.v = '3112a';   // 31/12: PM.END = ULTIMO DIA DO MES corrente (antes a data fixa 2026-12-31; README 237.2 e REGRAS 4). 2812a (28/12): /^PFR22/ no PM.PAUSED (dono: "PAUSE TODOS PFR22"; README 233). 2412a (24/12): PM.fixMap tenta de novo tambem quem ficou "Classico sem mapa" (README 230.3). 2312d (23/12 noite): TRAVA ENTRE ABAS no PM.runBg (navigator.locks 'PM_RUN') + PM.busy / PM.info / PM.stopOther (README 229)
  const F = PM.F = 0.88 / 0.83;
  PM.SHOPS = { '1079313': 'SSL', '1104549': 'ISA', '1204662': 'BEL' };
  // fim do desconto das copias = ultimo dia do mes corrente (Brasilia). O ML recusa "Preco com Desconto" com mais de 30 dias entre o inicio e o fim
  // (OFFER_RANGE_INVALID, achado em 31/12/2026): do dia 1 ao ultimo dia do mes sempre cabe. Classico com fim mais longe leva o fim dele (I.fin).
  PM.endOfMonth = () => { const d = new Date(Date.now() - 3 * 3600e3); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10); };
  PM.END = PM.endOfMonth();
  PM.DIA_MAX = 1000; PM.HORA_MAX = 300; PM.LOTE = 20;
  // pausados por ordem do dono (REGRAS 8): nunca copiar
  PM.PAUSED = [/^SSS044VW/, /^SSS101FT/, /^SSS218HD/, /^SSS510TA/, /^SSS014VW/, /^SSS714CV/, /^SSS1305HY$/, /-XHB4$/, /^FUN205-206/, /^SSS013VW/, /^SSS011VW/, /^SSS036VW/, /^SSS037VW/, /^SSS1306HY/, /^PFR22/];
  // pausados pelo dono que PODEM ser replicados, mas a copia fica PAUSADA (dono 19/12: "Eles podem ser replicados sim, mas deixa eles pausados"; README 221):
  // o Classico pausado tambem ganha a copia Premium (com compatibilidade, desconto e mapa) e a copia e pausada logo depois de publicar
  PM.PAUSAR = [/^SSS405FD/, /^SSS414FD/];
  const A38 = String.fromCharCode(38);
  const sl = s => new Promise(z => setTimeout(z, s * 1000));
  const r2 = x => Math.round(x * 100) / 100;
  const fl2 = x => Math.floor(x * 100 + 1e-6) / 100;
  const day = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const hour = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 13);
  PM.log = PM.log || [];
  const L = m => { PM.log.push(new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 19) + ' ' + m); if (PM.log.length > 500) PM.log.splice(0, 150); };
  const fx = t => JSON.parse(String(t).replace(/"(id|idStr|skuId|shopId|puid|fmId|fmIdStr|familyId|upId|productId)":\s*(\d{15,})/g, '"$1":"$2"'));
  const sess = r => { if (r && (r.code === 2001 || /validated\.failed/.test(String(r.msg)))) throw new Error('SESSAO DO UPSELLER CAIU (2001)'); if (r && r.code === 10001) throw new Error('CODIGO DE VERIFICACAO (10001)'); return r; };
  const form = o => Object.entries(o).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join(A38);
  const post = async (u, b) => sess(fx(await (await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form(b), credentials: 'include' })).text()));
  const pj = async (u, b) => sess(fx(await (await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), credentials: 'include' })).text()));
  const get = async u => sess(fx(await (await fetch(u, { credentials: 'include' })).text()));
  PM.post = post; PM.pj = pj; PM.get = get;
  const chk = async (uuid, max) => { let pm = null; for (let w = 0; w < (max || 40); w++) { await sl(5); let j = null; try { j = await get('/api/check-process?uuid=' + encodeURIComponent(uuid)); } catch (e) { if (/SESSAO|VERIFICACAO/.test(e.message)) throw e; } pm = j && j.data && j.data.processMsg; if (pm && pm.totalNum && pm.num >= pm.totalNum) break; } return pm; };
  const edit = async id => { const e = await get('/api/mercado/user-product/edit?id=' + id + A38 + 'dataType=2'); return e && e.data; };
  const upOf = (d, id) => { for (const u of (d && d.userProductList) || []) for (const i of u.itemList || []) if (String(i.idStr || i.id) === String(id)) return { u, i }; return null; };

  // ---------- compatibilidade (leitura AO VIVO do ML e gravacao em fila) ----------
  PM.vehOf = async (item, shop) => {
    const d = await get('/api/mercado/product-vehicle/copy?itemId=' + encodeURIComponent(item) + A38 + 'shopId=' + shop + A38 + 'type=1');
    if (d.code !== 0) return { err: String(d.msg || d.code) };
    const ids = [];
    const walk = o => { if (Array.isArray(o)) return o.forEach(walk); if (o && typeof o === 'object') { if (Array.isArray(o.versionList)) o.versionList.forEach(v => { if (v.vehicleId) ids.push(String(v.vehicleId)); }); else Object.values(o).forEach(x => { if (x && typeof x === 'object') walk(x); }); } };
    walk(d.data); return { ids: [...new Set(ids)] };
  };
  // o add-vehicle SUBSTITUI a lista; UMA FILA POR LOJA (o limite do ML e por conta), com pausa de 1,5 s + 1,5 s por pedaco de 200
  // (pausa menor = mais pedacos perdidos = lista parcial). Nao trava o lote: quem espera a gravacao e o PM.fixVeh no fim
  const CH = PM.CH = PM.CH || {};
  PM.setVeh = (id, ids, shop) => {
    const s = String(shop || 0);
    const r = (CH[s] || Promise.resolve()).then(async () => { let x; try { x = await pj('/api/mercado/product/add-vehicle', { compatibilities: JSON.stringify(ids.map(v => ({ vehicleId: v, position: '[]', note: '' }))), id: String(id) }); } catch (e) { x = { code: -9, msg: String(e.message || e).slice(0, 80), sess: /SESSAO|VERIFICACAO/.test(String(e.message)) }; } await sl(1.5 + Math.ceil(ids.length / 200) * 1.5); return x; });
    CH[s] = r.catch(() => { }); return r;
  };
  // confere AO VIVO as copias com compatibilidade e regrava as parciais. No lote: 1 tentativa (o que sobrar fica para o fim do dia);
  // no fim do dia: await PM.fixVeh(Object.values(PM.st.items), 4). PM.vfix.falta = SKU + anuncio que ainda esta com lista parcial
  PM.vfix = PM.vfix || { lidos: 0, ok: 0, consertados: 0, falta: [] };
  PM.fixVeh = async (items, tries) => {
    const V = PM.vfix, T = tries || 1; await Promise.all(Object.values(CH)); await sl(3);
    const its = (items || Object.values(PM.st.items).filter(I => I.day === day())).filter(I => I && I.newItem && I.vehN > 0 && !(I.vehLive >= I.vehN)), ruim = {};
    const n0 = async I => { const v = await PM.vehOf(I.newItem, I.shop); return v.ids ? v.ids.length : 0; };
    for (const I of its) { try { V.lidos++; I.vehLive = await n0(I); if (I.vehLive >= I.vehN) V.ok++; else (ruim[I.shop] = ruim[I.shop] || []).push(I); } catch (e) { if (/SESSAO|VERIFICACAO/.test(e.message)) throw e; (ruim[I.shop] = ruim[I.shop] || []).push(I); } }
    await Promise.all(Object.values(ruim).map(async arr => {
      for (const I of arr) {
        try {
          const c = await PM.vehOf(I.item, I.shop); if (!c.ids || !c.ids.length) continue; I.vehN = c.ids.length; let n = I.vehLive || 0;
          for (let t = 0; t < T && n < c.ids.length; t++) { const r = await PM.setVeh(I.newId, c.ids, I.shop); if (r && r.sess) throw new Error('SESSAO ' + r.msg); await sl(3 + t * 6); n = await n0(I); }
          I.vehLive = n; if (n >= c.ids.length) V.consertados++;
        } catch (e) { if (/SESSAO|VERIFICACAO/.test(e.message)) throw e; }
      }
    }));
    V.falta = Object.values(PM.st.items).filter(I => I.newItem && I.vehN > 0 && I.vehLive !== undefined && !(I.vehLive >= I.vehN)).map(I => I.sku + ' ' + I.newItem + ' ' + (I.vehLive || 0) + '/' + I.vehN);
    await PM.save(); return V;
  };
  // auditoria das copias ja no ar (desde = AAAA-MM-DD): pares Classico x Premium pelo nome de familia + SKU + loja; PM.A.bad = lista parcial
  PM.auditVeh = async (desde, rows) => {
    const A = PM.A = { st: 'lendo', pares: 0, feitos: 0, ok: 0, semComp: 0, bad: [], fix: 0, naoDeu: [], err: 0 };
    rows = rows || await PM.readML();
    const kf = x => String(x.shopId) + '|' + String(x.familyName || '').trim().toLowerCase() + '|' + String(x.itemSku || '').trim(), cl = {};
    for (const x of rows) if (x.listingTypeId === 'gold_special') (cl[kf(x)] = cl[kf(x)] || []).push(x);
    const P = rows.filter(x => x.listingTypeId === 'gold_pro' && cl[kf(x)] && String(x.createTime || x.platformCreateTime || '') >= desde); A.pares = P.length; A.st = 'auditando';
    for (const x of P) {
      const c = cl[kf(x)][0]; let a = null, b = null;
      for (let t = 0; t < 3 && (!a || !b); t++) { try { a = a || await PM.vehOf(c.itemId, String(x.shopId)); b = b || await PM.vehOf(x.itemId, String(x.shopId)); } catch (e) { if (/SESSAO|VERIFICACAO/.test(e.message)) throw e; await sl(4); } }
      A.feitos++; if (!a || !b) { A.err++; continue; }
      const na = (a.ids || []).length, nb = (b.ids || []).length;
      if (!na) { if (a.err && !/without_autoparts/.test(a.err)) A.err++; else A.semComp++; } else if (nb >= na) A.ok++; else A.bad.push({ id: String(x.idStr || x.id), it: x.itemId, s: String(x.shopId), k: x.itemSku, na, nb, ids: a.ids });
      await sl(0.35);
    }
    A.st = 'fim'; return { pares: A.pares, ok: A.ok, semComp: A.semComp, bad: A.bad.length, err: A.err };
  };
  // regrava as parciais achadas pela auditoria (roda junto com ela: PM.auditVeh(...); PM.fixOld())
  PM.fixOld = async () => {
    const A = PM.A;
    while (true) {
      const b = A.bad.find(x => !x.t2); if (!b) { if (/fim|ERRO/.test(A.st)) break; await sl(5); continue; }
      b.t2 = 1; let n = b.nb;
      for (let t = 0; t < 5 && n < b.na; t++) { await PM.setVeh(b.id, b.ids, b.s); await sl(5 + t * 4); const v = await PM.vehOf(b.it, b.s); n = v.ids ? v.ids.length : 0; }
      b.fim = n; if (n >= b.na) { A.fix++; delete b.ids; } else A.naoDeu.push(b.k + ' ' + b.it + ' ' + n + '/' + b.na);
      await sl(1);
    }
    return { fix: A.fix, naoDeu: A.naoDeu };
  };

  // ---------- estado ----------
  PM.st = PM.st || { items: {}, q: [], days: {}, hours: {} };
  PM.load = async () => { try { const v = await __G.idb.get('PREM_STATE'); if (v) PM.st = JSON.parse(v); } catch (e) { } PM.st.items = PM.st.items || {}; PM.st.q = PM.st.q || []; PM.st.days = PM.st.days || {}; PM.st.hours = PM.st.hours || {}; return PM.st.q.length; };
  PM.save = async () => { try { await __G.idb.set('PREM_STATE', JSON.stringify(PM.st)); } catch (e) { L('save ' + e.message); } };
  // 23/12/2026 (2312d) - TRAVA ENTRE ABAS. Em 23/12 a aba propria SAIU DO GRUPO do Claude (o painel mudou de janela) mas CONTINUOU RODANDO o lote;
  // uma 2a aba retomou a mesma fila pelo PREM_STATE e as duas copiaram os mesmos Classicos: 868 copias Premium EM DOBRO (README 229).
  // navigator.locks vale para todas as abas do mesmo site: so 1 aba roda o PM.runBg; a outra fica com PM.S.st = 'OUTRA ABA RODANDO'.
  //   await PM.busy()      -> true se ha lote rodando em QUALQUER aba (conferir SEMPRE antes de retomar um lote numa aba nova)
  //   await PM.info()      -> andamento gravado pela aba que roda (PM_RUN_INFO: t, st, feitos, max, res, dia)
  //   await PM.stopOther() -> pede para a outra aba parar no fim do lote em andamento (ela olha o PM_STOP a cada lote)
  const LK = (typeof navigator !== 'undefined' && navigator.locks) ? navigator.locks : null;
  PM.busy = async () => { if (!LK) return false; const q = await LK.query(); return (q.held || []).some(l => l.name === 'PM_RUN'); };
  PM.info = async () => { try { return JSON.parse((await __G.idb.get('PM_RUN_INFO')) || 'null'); } catch (e) { return null; } };
  PM.stopOther = async () => { await __G.idb.set('PM_STOP', String(Date.now())); return 'pedido de parada gravado: a aba que roda para no fim do lote em andamento (conferir com PM.busy())'; };

  // ---------- leitura do ML e fila ----------
  PM.readML = async () => {
    const rows = new Map();
    for (const ps of ['active', 'paused', 'under_review']) for (const sv of [0, 1]) {
      let total = 0;
      for (let p = 1; p <= 60; p++) {
        const d = await post('/api/mercado/user-product/index', { dataType: 2, hasCatalogProduct: 0, state: 'online', productState: ps, sortName: 3, sortValue: sv, pageNum: p, pageSize: 300 });
        const l = (d.data && d.data.list) || []; total = Number((d.data && d.data.total) || 0);
        for (const x of l) rows.set(String(x.idStr || x.id), Object.assign(x, { _ps: ps }));
        if (l.length < 300) break;
      }
      if (sv === 0 && [...rows.values()].filter(x => x._ps === ps).length >= total) break;   // indice instavel: 2a passada em ordem inversa so se faltou
    }
    return [...rows.values()];
  };
  PM.fin = x => { const f = String(x.promotionFinishDate || '').slice(0, 10); const ok = Number(x.discountPrice) > 0 && Number(x.discountPrice) < Number(x.price) && (!f || f >= day()); return { ok, f, final: ok ? Number(x.discountPrice) : Number(x.price) }; };
  PM.plan = async () => {
    await PM.load();
    const rows = await PM.readML();
    const premUp = new Set(rows.filter(x => x.listingTypeId === 'gold_pro').map(x => x.userProductId));
    // o Premium copiado fica num produto do usuario NOVO: reconhecer tambem pelo mesmo nome de familia + SKU + loja
    const premKey = new Set(rows.filter(x => x.listingTypeId === 'gold_pro').map(x => String(x.shopId) + '|' + String(x.familyName || '').trim().toLowerCase() + '|' + String(x.itemSku || '').trim()));
    const premFam = new Set(Object.values(PM.st.items).map(I => I.up));   // produtos que ja ganharam Premium por esta lib
    const skuSold = {}; for (const x of rows) { const b = String(x.itemSku || '').trim().replace(/-(M|X|L)H(B)?\d+$/, ''); skuSold[b] = (skuSold[b] || 0) + Number(x.soldQuantity || 0); }
    const out = { lidos: rows.length, ativosClassico: 0, fora: {}, fila: 0, comVenda: 0 };
    const fora = k => { out.fora[k] = (out.fora[k] || 0) + 1; };
    const C = [];
    for (const x of rows) {
      const sku = String(x.itemSku || '').trim(), pausar = PM.PAUSAR.some(r => r.test(sku));
      const ativo = x._ps === 'active' && x.productStatus === 'active', pausado = x._ps === 'paused' && pausar;
      if (!(ativo || pausado) || x.listingTypeId !== 'gold_special' || !PM.SHOPS[String(x.shopId)]) continue;
      if (ativo) out.ativosClassico++; else out.pausadosParaCopiar = (out.pausadosParaCopiar || 0) + 1;
      const id = String(x.idStr || x.id);
      if (PM.st.items[id]) { fora('ja na lista desta lib'); continue; }
      if (String(x.hasVariation) === '1') { fora('com variacao'); continue; }
      if (!sku) { fora('sem SKU'); continue; }
      if (PM.PAUSED.some(r => r.test(sku))) { fora('SKU pausado pelo dono'); continue; }
      if (premUp.has(x.userProductId) || premFam.has(x.userProductId) || premKey.has(String(x.shopId) + '|' + String(x.familyName || '').trim().toLowerCase() + '|' + sku)) { fora('produto ja tem Premium'); continue; }
      const f = PM.fin(x); if (f.final < 79 && f.final * F >= 79) { fora('cruzaria R$ 79 (frete)'); continue; }
      // 20/12/2026: Classico com desconto ACIMA de 8% que acaba ANTES de 31/12 (ex.: Natal do ML na Isadora, 29-31% ate 24/12): a copia levaria
      // esse desconto ate 31/12 - fica fora ate o dono responder (REGRAS 12 item 24; README 67.18)
      if (f.ok && Number(x.discountPrice) / Number(x.price) < 0.9195 && f.f && f.f < PM.END) { fora('desconto acima de 8% que acaba antes do fim do mes (dono decide)'); continue; }
      C.push({ id, item: x.itemId, shop: String(x.shopId), sku, pausar: pausar ? 1 : 0, up: x.userProductId, price: Number(x.price), disc: f.ok ? Number(x.discountPrice) : 0, fin: f.ok ? f.f : '', sold: Number(x.soldQuantity || 0), vis: Number(x.visit || 0), ss: skuSold[sku.replace(/-(M|X|L)H(B)?\d+$/, '')] || 0 });
    }
    C.sort((a, b) => (b.sold > 0) - (a.sold > 0) || b.sold - a.sold || b.ss - a.ss || b.vis - a.vis);
    PM.st.q = C; out.fila = C.length; out.comVenda = C.filter(c => c.sold > 0).length;
    PM.st.plan = Object.assign({ dia: day() }, out); await PM.save(); L('fila ' + JSON.stringify(out));
    return out;
  };

  // ---------- 1 rascunho Premium a partir do Classico ----------
  PM.body = (d, u, i, P) => ({
    fmId: null, familyCode: null, state: 'draft', shopId: Number(d.shopId), siteId: d.siteId, categoryId: d.categoryId, familyName: d.familyName,
    sourceUrl: '', sourceVideoUrl: '', officialStoreId: d.officialStoreId || null, flexShipping: d.flexShipping,
    userProductList: [{
      id: null, attributes: u.attributes, hasVariation: 0, availableQuantity: u.quantity, itemSku: u.itemSku, sourceVideoUrl: '',
      upc: u.upc || null, noUpcReasonType: u.upc ? undefined : '17055160', noUpcReasonTxt: '', quantity: u.quantity, mainImage: u.mainImage,
      itemList: [{ id: null, channels: i.channels, price: P, mshopPrice: i.mshopPrice ? P : i.mshopPrice, listingTypeId: 'gold_pro', tags: null, conditionInfo: i.conditionInfo, saleTerms: i.saleTerms, preOrder: i.preOrder || 0, description: i.description, shipping: i.shipping, mshopShipping: i.mshopShipping, flexShipping: i.flexShipping }],
      shippingList: u.shippingList, flexShipping: u.flexShipping
    }],
    op: 1
  });
  PM.draft = async c => {
    const I = PM.st.items[c.id] = PM.st.items[c.id] || Object.assign({}, c, { day: day(), step: 'inicio' });
    const d = await edit(c.id); const a = upOf(d, c.id);
    if (!a) { I.step = 'ERRO leitura do Classico'; I.err = 1; return I; }
    if (a.i.listingTypeId !== 'gold_special' || (a.i.productStatus !== 'active' && !(c.pausar && a.i.productStatus === 'paused'))) { I.step = 'FORA: Classico mudou (' + a.i.listingTypeId + ' ' + a.i.productStatus + ')'; I.err = 1; return I; }
    I.price = Number(a.i.price); I.P = r2(I.price * F); I.fam = d.familyName;
    const r = await pj('/api/mercado/user-product/add', PM.body(d, a.u, a.i, I.P));
    if (r.code !== 0 || !r.data) { I.step = 'ERRO add ' + r.code + ' ' + String(r.msg || '').slice(0, 80); I.err = 1; return I; }
    I.newId = String(r.data);
    const dn = await edit(I.newId); const b = upOf(dn, I.newId);
    const ok = b && b.i.listingTypeId === 'gold_pro' && Math.abs(Number(b.i.price) - I.P) < 0.005 && b.u.itemSku === a.u.itemSku && b.i.description === a.i.description && b.u.mainImage === a.u.mainImage && JSON.stringify(b.i.saleTerms) === JSON.stringify(a.i.saleTerms);
    I.fm = String((dn && (dn.fmIdStr || dn.fmId)) || '');
    if (!ok || !I.fm) { I.step = 'ERRO rascunho diferente do Classico'; I.err = 1; return I; }
    I.step = 'rascunho'; return I;
  };

  // ---------- lote: rascunhos -> publicar -> no ar -> compatibilidade -> desconto -> mapa ----------
  PM.lote = async list => {
    const res = { n: list.length, rasc: 0, pub: 0, noAr: 0, veh: 0, desc: 0, mapa: 0, erro: 0 };
    const B = [];
    for (const c of list) { let I; try { I = await PM.draft(c); } catch (e) { if (/SESSAO|VERIFICACAO/.test(e.message)) throw e; I = PM.st.items[c.id]; if (I) { I.step = 'ERRO exc ' + e.message.slice(0, 60); I.err = 1; } } if (I && I.step === 'rascunho') { B.push(I); res.rasc++; } else res.erro++; await sl(0.4); }
    await PM.save();
    if (!B.length) return res;
    const pr = await post('/api/mercado/family-product/batch-publish', { ids: B.map(I => I.fm).join(',') });
    if (pr.code !== 0) { L('publicar ' + JSON.stringify(pr).slice(0, 120)); B.forEach(I => { I.step = 'ERRO publicar'; I.err = 1; }); await PM.save(); res.erro += B.length; return res; }
    res.pub = B.length; B.forEach(I => { I.step = 'publicando'; });
    for (let t = 0; t < 24 && B.some(I => !I.newItem && !I.err); t++) {
      await sl(6);
      for (const I of B) {
        if (I.newItem || I.err) continue;
        let d = null; try { d = await edit(I.newId); } catch (e) { if (/SESSAO|VERIFICACAO/.test(e.message)) throw e; continue; }
        const b = upOf(d, I.newId);
        if (b && b.i.itemId && b.i.productStatus === 'active') { I.newItem = b.i.itemId; I.newUp = b.u.userProductId; I.step = 'no ar'; }
        else if (b && (b.i.state === 'fail' || (d && d.state === 'fail'))) { I.step = 'ERRO ML recusou: ' + String(b.i.errMsg || '').slice(0, 100); I.err = 1; }
      }
    }
    for (const I of B) if (!I.newItem && !I.err) { I.step = 'ERRO nao ficou ativo em 2,5 min'; I.err = 1; }
    const on = B.filter(I => I.newItem); res.noAr = on.length; res.erro += B.length - on.length;
    await PM.save();
    // compatibilidade: o Premium sai num produto do usuario NOVO (sem compatibilidade) -> copiar a do Classico (conferida ao vivo no fim do lote)
    for (const I of on) {
      try {
        const v = await PM.vehOf(I.item, I.shop);
        if (v && v.ids && v.ids.length) { I.vehN = v.ids.length; PM.setVeh(I.newId, v.ids, I.shop).then(r => { I.vset = r && r.code === 0 ? 1 : 0; }); res.veh++; }   // na fila da loja; quem confere e o PM.fixVeh
        else I.vehN = 0;
      } catch (e) { if (/SESSAO|VERIFICACAO/.test(e.message)) throw e; I.vset = 0; I.vehErr = String(e.message).slice(0, 60); }
      await sl(0.8);
    }
    // desconto na mesma proporcao do Classico (PM.dealOf: Classico com menos de 8% = campanha do ML -> 8%)
    const Q = [];
    for (const I of on) {
      if (!(I.disc > 0 && I.disc < I.price)) { I.dset = 'sem desconto (Classico sem desconto)'; continue; }
      const deal = PM.dealOf(I.P, I.price, I.disc);
      if (deal >= 79 && deal <= 85.78) { I.dset = 'faixa proibida'; continue; }
      const fin = I.fin && I.fin > PM.END ? I.fin : PM.END;
      I.deal = deal; Q.push({ id: I.newId, dealPrice: deal, promotionStartDate: day(), promotionFinishDate: fin });
    }
    if (Q.length) {
      const r = await pj('/api/mercado/product/batch-create-promotion', Q);
      if (r.code === 0 && r.data) { const pm = await chk(r.data, 30); const dd = (pm && pm.data) || {}; const okS = new Set((dd.successList || []).map(z => String(z.id))); for (const I of on) if (I.deal && !I.dset) I.dset = okS.has(I.newId) ? 'ok ' + I.deal : 'pedido (conferir por sync)'; res.desc = okS.size; for (const z of dd.failList || []) L('desconto recusado ' + z.id + ' ' + String(z.msg || '').slice(0, 60)); }
      else L('desconto ' + JSON.stringify(r).slice(0, 120));
    }
    await PM.save();
    // mapa do armazem: mesmo produto (skuId) do produto do usuario do Classico
    res.mapa = await PM.mapItems(on);
    // SKU pausado pelo dono que pode ser replicado (PM.PAUSAR): a copia Premium fica PAUSADA
    for (const I of on.filter(I => I.pausar)) { try { const r = await post('/api/mercado/product/one-update-unlist', { flag: 'false', productId: I.newId }); I.copiaPausada = r.code === 0 ? 1 : 0; } catch (e) { if (/SESSAO|VERIFICACAO/.test(e.message)) throw e; I.copiaPausada = 0; } await sl(0.3); }
    for (const I of on) I.step = 'ok';
    await PM.save();
    await PM.fixVeh(on);
    return res;
  };
  PM.dealOf = (P, price, disc) => { let ratio = disc / price; if (1 - ratio < 0.0799) ratio = 0.92; return fl2(P * ratio); };
  PM.mapItems = async on => {
    let ok = 0;
    for (const I of on) if (!I.newUp) { try { const b = upOf(await edit(I.newId), I.newId); if (b && b.u.userProductId) I.newUp = b.u.userProductId; } catch (e) { if (/SESSAO|VERIFICACAO/.test(e.message)) throw e; } }
    for (const sh of [...new Set(on.map(I => I.shop))]) { try { const md = await pj('/api/product-map-sku/map-detect', { platform: 'mercado', shopList: [Number(sh)] }); if (md.code === 0 && md.data) await chk(md.data, 40); } catch (e) { if (/SESSAO|VERIFICACAO/.test(e.message)) throw e; } }
    const bySku = {}; for (const I of on) (bySku[I.shop + '|' + I.sku] = bySku[I.shop + '|' + I.sku] || []).push(I);
    for (const [k, arr] of Object.entries(bySku)) {
      const [sh, sku] = k.split('|'); const lines = [], seen = new Set();
      for (let p = 1; p <= 10; p++) { const dd = await pj('/api/product-map-sku/index', { platform: 'mercado', shopList: [Number(sh)], pageNum: p, pageSize: 100, sortName: '0', sortValue: '0', searchType: '2', searchValue: sku }); const LX = (dd.data && dd.data.list) || []; let nw = 0; for (const x of LX) { if (seen.has(String(x.id))) continue; seen.add(String(x.id)); lines.push(x); nw++; } const tot = Number((dd.data && dd.data.total) || 0); if (LX.length < 100 || !nw || (tot && lines.length >= tot)) break; }
      const byUp = {}; for (const x of lines) byUp[String(x.itemId)] = x;
      for (const I of arr) {
        const o = byUp[String(I.up)], n = byUp[String(I.newUp)];
        if (!o || Number(o.mapStatus) !== 1 || !o.skuId) { I.map = 'Classico sem mapa'; continue; }
        if (!I.newUp || !n) { I.map = 'linha nova nao achada'; continue; }
        if (Number(n.mapStatus) === 1) { I.map = 'ja'; ok++; continue; }
        const r = await pj('/api/product-map-sku/map-group-sku', { platform: 'mercado', skuId: String(o.skuId), id: String(n.id) });
        I.map = r.code === 0 ? 'ok' : 'erro ' + String(r.msg || '').slice(0, 40); if (r.code === 0) ok++;
        await sl(0.3);
      }
    }
    return ok;
  };
  // conserto do mapa (linha nova que ainda nao tinha aparecido). 24/12 (2412a): entra tambem quem ficou "Classico sem mapa" - a busca do mapa pode nao trazer
  // a linha do Classico na hora do lote (6 copias da SS LIGHT do FUN217-218-LH3-P em 24/12, com o Classico mapeado desde 17/12); Classico sem mapa de verdade volta com a mesma marca.
  PM.fixMap = async (dia) => {
    dia = dia || day();
    const its = Object.values(PM.st.items).filter(I => I.day === dia && I.newItem && I.map !== 'ok' && I.map !== 'ja');
    const ok = its.length ? await PM.mapItems(its) : 0; await PM.save();
    return { n: its.length, ok, falta: its.filter(I => I.map !== 'ok' && I.map !== 'ja').map(I => I.sku + ' ' + I.map).slice(0, 10) };
  };
  // conserto do desconto: Classico que estava sem desconto no indice (cache velho) ou desconto recusado -> sync dos dois e nova tentativa
  PM.fixDisc = async (dia) => {
    dia = dia || day();
    const its = Object.values(PM.st.items).filter(I => I.day === dia && I.newItem && !/^ok/.test(I.dset || '') && I.dset !== 'faixa proibida');
    const res = { n: its.length, jaTem: 0, pedidos: 0, ok: 0, semDescClassico: 0, faixa: 0 };
    if (!its.length) return res;
    for (let i = 0; i < its.length; i += 25) { const part = its.slice(i, i + 25); await post('/api/mercado/product/sync', { ids: part.map(I => I.id).concat(part.map(I => I.newId)).join(',') }); await sl(1.5); }
    await sl(90);
    const rows = await PM.readML(); const by = {}; for (const x of rows) by[String(x.idStr || x.id)] = x;
    const Q = [];
    for (const I of its) {
      const c = by[I.id], p = by[I.newId]; if (!c || !p) continue;
      const fp = PM.fin(p); if (fp.ok) { I.dset = 'ok ' + p.discountPrice + ' (sync)'; res.jaTem++; continue; }
      const fc = PM.fin(c); if (!fc.ok) { I.dset = 'sem desconto (Classico sem desconto no sync)'; res.semDescClassico++; continue; }
      I.price = Number(c.price); I.disc = Number(c.discountPrice); I.fin = fc.f;
      const deal = PM.dealOf(Number(p.price), I.price, I.disc);
      if (deal >= 79 && deal <= 85.78) { I.dset = 'faixa proibida'; res.faixa++; continue; }
      I.deal = deal; Q.push({ I, b: { id: I.newId, dealPrice: deal, promotionStartDate: day(), promotionFinishDate: I.fin && I.fin > PM.END ? I.fin : PM.END } });
    }
    for (let i = 0; i < Q.length; i += 20) {
      const part = Q.slice(i, i + 20); const r = await pj('/api/mercado/product/batch-create-promotion', part.map(q => q.b)); res.pedidos += part.length;
      if (r.code === 0 && r.data) { const pm = await chk(r.data, 30); const dd = (pm && pm.data) || {}; const okS = new Set((dd.successList || []).map(z => String(z.id))); for (const q of part) q.I.dset = okS.has(q.I.newId) ? 'ok ' + q.b.dealPrice : 'pedido (conferir por sync)'; res.ok += okS.size; for (const z of dd.failList || []) L('desconto recusado ' + z.id + ' ' + String(z.msg || '').slice(0, 60)); }
      await sl(2);
    }
    await PM.save(); return res;
  };

  // ---------- execucao em segundo plano (teto por dia e por hora) ----------
  PM.S = PM.S || { st: 'parado' };
  PM.runBg = (opt = {}) => {
    if (PM.S.st === 'rodando') return 'ja rodando';
    const max = opt.max || PM.DIA_MAX;
    PM.S = { st: 'rodando', t0: Date.now(), feitos: 0, lotes: 0, res: { rasc: 0, noAr: 0, veh: 0, desc: 0, mapa: 0, erro: 0 }, last: '' };
    const tt = () => { document.title = 'PREM ' + PM.S.st + ' ' + PM.S.feitos + '/' + max + ' no ar ' + PM.S.res.noAr + ' erro ' + PM.S.res.erro + ' | ' + (PM.log.slice(-1)[0] || '').slice(9, 120); };
    const iv = setInterval(tt, 4000);
    const info = async () => { try { await __G.idb.set('PM_RUN_INFO', JSON.stringify({ t: Date.now(), st: PM.S.st, feitos: PM.S.feitos, max, res: PM.S.res, last: PM.S.last, dia: PM.st.days[day()] || 0 })); } catch (e) { } };
    const corpo = async () => {
      try {
        let seguidos = 0;
        while (true) {
          let stop = 0; try { stop = Number((await __G.idb.get('PM_STOP')) || 0); } catch (e) { }
          if (stop > PM.S.t0) { PM.S.st = 'parado a pedido de outra aba'; L(PM.S.st); break; }
          const dHoje = PM.st.days[day()] || 0; const hAgora = PM.st.hours[hour()] || 0;
          if (dHoje >= PM.DIA_MAX || PM.S.feitos >= max) { PM.S.st = 'fim (teto do dia)'; break; }
          if (hAgora >= PM.HORA_MAX) { PM.S.last = 'teto da hora: esperando'; await sl(60); continue; }
          const pend = PM.st.q.filter(c => !PM.st.items[c.id]);
          if (!pend.length) { PM.S.st = 'fim (fila vazia)'; break; }
          const n = Math.min(PM.LOTE, PM.DIA_MAX - dHoje, max - PM.S.feitos, PM.HORA_MAX - hAgora);
          const lote = pend.slice(0, n);
          const r = await PM.lote(lote);
          PM.st.days[day()] = (PM.st.days[day()] || 0) + lote.length; PM.st.hours[hour()] = (PM.st.hours[hour()] || 0) + lote.length;
          PM.S.feitos += lote.length; PM.S.lotes++;
          for (const k of Object.keys(PM.S.res)) PM.S.res[k] += r[k] || 0;
          L('lote ' + PM.S.lotes + ' ' + JSON.stringify(r)); await PM.save(); await info();
          seguidos = r.noAr ? 0 : seguidos + 1;
          if (seguidos >= 2) { PM.S.st = 'PAROU: 2 lotes seguidos sem nenhum no ar (ver PM.log)'; break; }
        }
      } catch (e) { PM.S.st = 'PAROU: ' + String(e.message).slice(0, 100); L(PM.S.st); }
      PM.S.t1 = Date.now(); clearInterval(iv); tt(); await PM.save(); await info();
    };
    (async () => {
      if (!LK) return corpo();
      await LK.request('PM_RUN', { ifAvailable: true }, async lock => {
        if (!lock) { PM.S.st = 'OUTRA ABA RODANDO (nada iniciado aqui; ver PM.info())'; L(PM.S.st); PM.S.t1 = Date.now(); clearInterval(iv); tt(); return; }
        await corpo();
      });
    })();
    return 'iniciado (max ' + max + ')';
  };

  // ---------- conferencia por sync ----------
  PM.verify = async (dia) => {
    dia = dia || day();
    const its = Object.values(PM.st.items).filter(I => I.day === dia && I.newId && I.newItem);
    for (let i = 0; i < its.length; i += 50) { await post('/api/mercado/product/sync', { ids: its.slice(i, i + 50).map(I => I.newId).join(',') }); await sl(1.5); }
    await sl(Math.min(180, 30 + its.length / 4));
    const rows = await PM.readML(); const by = {}; for (const x of rows) by[String(x.idStr || x.id)] = x;
    const res = { criados: its.length, ativos: 0, premium: 0, precoOk: 0, comDesconto: 0, semDescontoEsperado: 0, faltou: [] };
    for (const I of its) {
      const x = by[I.newId]; if (!x) { res.faltou.push(I.newItem + ' nao achado'); continue; }
      if (x.productStatus === 'active') res.ativos++; if (x.listingTypeId === 'gold_pro') res.premium++;
      if (Math.abs(Number(x.price) - I.P) < 0.005) res.precoOk++; else res.faltou.push(I.newItem + ' preco ' + x.price + ' x ' + I.P);
      const f = PM.fin(x); if (I.deal) { if (f.ok && Math.abs(Number(x.discountPrice) - I.deal) < 0.011) res.comDesconto++; else res.faltou.push(I.newItem + ' desconto ' + x.discountPrice + ' x ' + I.deal); } else res.semDescontoEsperado++;
    }
    res.faltou = res.faltou.slice(0, 30); PM.st.ver = PM.st.ver || {}; PM.st.ver[dia] = res; await PM.save();
    return res;
  };

  PM.txt = (dia) => {
    dia = dia || day(); const its = Object.values(PM.st.items).filter(I => I.day === dia);
    const by = {}; for (const I of its) { const k = (PM.SHOPS[I.shop] || I.shop) + ' ' + (I.err ? 'erro' : I.step); by[k] = (by[k] || 0) + 1; }
    const errs = its.filter(I => I.err).slice(0, 15).map(I => (PM.SHOPS[I.shop] || I.shop) + ' ' + I.sku + ' ' + I.item + ' ' + I.step);
    const pend = PM.st.q.filter(c => !PM.st.items[c.id]).length;
    return 'Premium ' + dia + ': ' + its.length + ' | ' + Object.entries(by).sort().map(([k, n]) => k + ' ' + n).join(', ') + ' | na fila ' + pend + (errs.length ? ' | ERROS: ' + errs.join(' / ') : '');
  };
})();
