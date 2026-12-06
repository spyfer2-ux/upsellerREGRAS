// robo/recria_lib.js - RECRIACAO DIARIA DE ANUNCIOS SEM VISITA E SEM VENDA (README secao 179)
// Regra do dono (04/12/2026): anuncio com MAIS DE 60 DIAS de criacao, 0 visita e 0 venda nao serve (o algoritmo nao pega):
//   criar outro IGUAL, com o MESMO titulo, e excluir o velho. Todo dia, em todas as plataformas.
// A lib faz sozinha so o que tem volta: sincroniza visitas, escolhe, cria a copia (mesmo titulo, SKU, preco, fotos, descricao,
//   garantia e tipo de anuncio), PAUSA o velho, publica o novo, grava a compatibilidade do velho (ML), o desconto que o velho tinha
//   e o mapeamento (mapa do velho; sem mapa -> SKU igual, sufixo de Led/Xenon cai no produto base).
// EXCLUIR O VELHO e definitivo: so com o OK do dono no chat para a lista exata (RC.pendTxt()); ai RC.del([itens]).
// SHOPEE: o UpSeller nao publica nome repetido -> a copia fica PRONTA em rascunho e o velho segue ATIVO ate o OK; RC.del exclui e publica.
// SHOPEE INTEIRA EM ESPERA desde 05/12/2026 (RC.HOLD): GERSON e MULTIPARTS por ordem do dono; SSS Shopee e JhonJhon porque a Shopee recusa
//   publicar copia identica mesmo depois de excluir o velho. So o Mercado Livre segue na rotina.
// Uso, aba PROPRIA do UpSeller (https://app.upseller.com/pt/home), depois de:
//   (0,eval)(await (await fetch('https://raw.githubusercontent.com/spyfer2-ux/upsellerREGRAS/main/gerson/gerson_lib.js')).text()); await __G.boot();
//   window.__get=k=>__G.idb.get(k); (0,eval)(await __get('G3_DAYLIB')); await __dayBoot();
//   (0,eval)(await (await fetch('https://raw.githubusercontent.com/spyfer2-ux/upsellerREGRAS/main/robo/recria_lib.js')).text());
//   RC.go()            -> segundo plano; acompanhar RC.S (st, fase, n, log); no fim RC.S.st = 'fim' e RC.txt() devolve o relatorio
//   RC.go({dry:1})     -> so le, sincroniza e conta candidatos (nao cria nada)
//   RC.go({nosync:1})  -> pula a sincronizacao de visitas do ML (ja feita no dia)
// Estado no IndexedDB do Chrome (claude_work/kv): FX_RC_STATE {items:{<item velho>:{...}}, runs:[...]}.
// IDs: usar SEMPRE __G.post / G3.get / G3.pj (protegem o numero de 17 digitos). JSON.parse direto arredonda o id.
(function () {
  const G = window.G3, GG = window.__G;
  if (!G || !GG || !G.mlItem || !G.xItem) throw new Error('RC: carregar gerson_lib (__G.boot) e G3 (__dayBoot) antes');
  const RC = window.RC = window.RC || {};
  RC.VER = '2026-12-05';
  RC.DAYS = 60;            // mais de 60 dias de criacao
  RC.CAP_ML = 40;          // por loja por dia
  RC.CAP_SP = 20;          // por loja por dia (Shopee: no maximo 20 copias prontas esperando o OK por loja; sem OK, nao cria mais)
  RC.EXCL_ATE = '2026-12-11';  // os 20 controles do piloto ficam fora ate esta data (README 179)
  RC.ML = [['SSL', '1079313', 'SS LIGHT'], ['ISA', '1104549', 'Isadora ML'], ['BEL', '1204662', 'BELLIPARTS']];
  RC.SP = [['SSP', '1108318', 'SSS Shopee'], ['JJ', '1099666', 'JhonJhon Parts'], ['GER', '1188127', 'GERSON'], ['MP', '1223200', 'MULTIPARTS']];
  RC.PAUSED = [/^SSS510TA/, /^SSS218HD/, /^SSS101FT/, /^SSS707CV/, /^SSS044VW/, /-XHB4$/];
  // LOJAS EM ESPERA (README 185). Nessas lojas a rotina NAO sincroniza, NAO cria copia e NAO oferece exclusao; as copias ja criadas em
  //   rascunho ficam paradas (RC.held()). Tirar uma loja daqui so com ordem do dono.
  //   GER e MP (dono, 05/12/2026): as lojas ficaram muito tempo pausadas e tem anuncio com venda la -> "precisamos olhar com cuidado".
  //   SSP e JJ (05/12/2026): a SHOPEE RECUSA publicar a copia identica mesmo depois de excluir o velho (product.error_busi: "esta loja ja
  //   publicou um anuncio identico" - teste com 1 anuncio da JhonJhon: velho excluido, copia em Falhou). Recriar igual na Shopee NAO funciona.
  RC.HOLD = { GER: 'dono 05/12: analisar antes (loja ficou muito tempo pausada, tem anuncio com venda)', MP: 'dono 05/12: analisar antes (loja ficou muito tempo pausada, tem anuncio com venda)', SSP: 'Shopee recusa copia identica (teste de 05/12)', JJ: 'Shopee recusa copia identica (teste de 05/12)' };
  const held = I => I.pl === 'SP' && !!RC.HOLD[I.shop];
  if (!G.SHOPS.some(s => s.id === '1204662')) G.SHOPS.push({ k: 'BEL', pl: 'ML', id: '1204662', n: 'BELLIPARTS' });
  if (!G.SHOPS.some(s => s.id === '1223200')) G.SHOPS.push({ k: 'MP', pl: 'SP', id: '1223200', n: 'MULTIPARTS' });
  const AMP = String.fromCharCode(38);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const day = off => new Date(Date.now() - 3 * 3600e3 + (off || 0) * 864e5).toISOString().slice(0, 10);
  const num = x => Number(x) || 0;
  const ageD = t => t ? (Date.now() - new Date(t).getTime()) / 864e5 : -1;
  const idOf = x => String(x.idStr || x.id);
  const S = RC.S = RC.S && RC.S.st === 'run' ? RC.S : { st: 'idle', fase: '', n: {}, log: [] };
  const L = s => { S.log.push(new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 19) + ' ' + s); if (S.log.length > 500) S.log.splice(0, 100); };
  RC.load = async () => (RC.st = (await GG.idb.get('FX_RC_STATE')) || { v: 1, items: {}, runs: [] });
  RC.save = () => GG.idb.set('FX_RC_STATE', RC.st);
  const sess = r => { if (r && (r.code === 2001 || /validated\.failed/.test(String(r.msg)))) throw new Error('SESSAO DO UPSELLER CAIU (2001): parar e avisar o dono'); return r; };
  // o servidor as vezes devolve uma pagina HTML no lugar do JSON (visto em 04/12): repetir leituras e chamadas que podem repetir
  const retry = async (fn, tries) => { let last; for (let t = 0; t < (tries || 4); t++) { try { return await fn(); } catch (e) { if (/SESSAO/.test(e.message)) throw e; last = e; await sleep(5000 * (t + 1)); } } throw last; };
  const post = async (u, b) => sess(await retry(() => GG.post(u, b)));      // leitura, sync, pausar, publicar (pode repetir)
  const post1 = async (u, b) => sess(await GG.post(u, b));                  // excluir, promocao (uma vez so)
  const pj = async (u, b) => sess(await retry(() => G.pj(u, b)));
  const get = async u => retry(() => G.get(u));
  const editML = async id => (await get('/api/mercado/user-product/edit?id=' + id + AMP + 'dataType=2')).data;
  const upOf = (d, id) => ((d && d.userProductList) || []).find(u => { const I = (u.itemList || [])[0] || {}; return String(I.idStr || I.id) === String(id); });
  const W = s => { try { return (JSON.parse(s || '[]') || []).map(z => z.id + ':' + (z.value_name || z.valueName || '')).sort().join(';'); } catch (e) { return String(s); } };
  const base = s => String(s).replace(/-(L|M|X)(H1|H3|H4|H7|H8|H11|H16|H27|HB3|HB4)$/, '');
  // espera tarefa do UpSeller (check-process); 0/0 depois de andar = terminou
  const proc = async (key, maxMs) => {
    const t0 = Date.now(); let seen = 0, last = null, zero = 0;
    while (Date.now() - t0 < maxMs) {
      await sleep(6000); let j = null;
      try { j = await G.get('/api/check-process?uuid=' + key); } catch (e) { continue; }
      const pm = j && j.data && j.data.processMsg; if (!pm) { if (seen || ++zero > 4) return last; continue; }
      last = pm; const n = num(pm.num), t = num(pm.totalNum);
      if (t > 0) seen = 1; else zero++;
      if (t > 0 && n >= t) return pm; if ((seen && t === 0) || zero > 6) return pm;
    }
    return last;
  };
  RC.proc = proc;
  RC.excl = async () => { const s = new Set(); if (day() <= RC.EXCL_ATE) { const p = await GG.idb.get('FX_TESTE_RECRIA_0412'); for (const x of (p && p.K) || []) s.add(String(x.item)); } return s; };
  const skuOk = sku => sku && !RC.PAUSED.some(r => r.test(sku));

  // ---------------- MERCADO LIVRE ----------------
  RC.syncML = async () => {
    const keys = [];
    for (const [k, id] of RC.ML) { const r = await post('/api/mercado/product/sync-visits', { shopIds: id }); if (r.code === 0 && r.data) keys.push([k, r.data]); else L('sync-visits ' + k + ' ' + JSON.stringify(r).slice(0, 100)); await sleep(1500); }
    const res = await Promise.all(keys.map(([k, key]) => proc(key, 55 * 60e3).then(pm => [k, pm])));
    for (const [k, pm] of res) L('visitas ML ' + k + ' ' + (pm ? num(pm.successNum) + ' ok / ' + num(pm.failNum) + ' falha / ' + num(pm.totalNum) : 'sem retorno'));
  };
  RC.readML = async () => {
    const rows = [];
    for (let p = 1; p <= 60; p++) { const d = await post('/api/mercado/user-product/index', { dataType: 2, hasCatalogProduct: 0, state: 'online', sortName: 3, sortValue: 0, pageNum: p, pageSize: 300 }); const Lx = (d.data && (d.data.list || (d.data.page && d.data.page.list))) || []; rows.push(...Lx); if (Lx.length < 300) break; }
    return rows;
  };
  RC.candML = (rows, ex) => {
    const out = {};
    for (const x of rows) {
      const it = String(x.itemId || ''); const sku = String(x.itemSku || '').trim();
      if (!it || x.state !== 'online' || x.productStatus !== 'active' || String(x.hasVariation) === '1') continue;
      if (!(ageD(x.platformStartTime || x.createTime) > RC.DAYS)) continue;
      if (x.visit === null || x.visit === undefined || num(x.visit) !== 0 || num(x.soldQuantity) !== 0 || num(x.questionCount) !== 0) continue;
      if (!skuOk(sku) || ex.has(it) || RC.st.items[it]) continue;
      (out[String(x.shopId)] = out[String(x.shopId)] || []).push(x);
    }
    for (const k of Object.keys(out)) out[k].sort((a, b) => new Date(a.platformStartTime) - new Date(b.platformStartTime));
    return out;
  };
  const reactML = async I => { if (!I.paused) return; await post('/api/mercado/product/one-update-unlist', { flag: 'true', productId: I.oldId }); I.paused = 0; I.react = 1; };
  RC.mlOne = async x => {
    const it = String(x.itemId), sid = String(x.shopId), code = (RC.ML.find(a => a[1] === sid) || [])[0];
    const I = RC.st.items[it] = RC.st.items[it] || { pl: 'ML', item: it, oldId: idOf(x), shop: code, shopId: sid, sku: String(x.itemSku).trim(), t: x.familyName || x.title, price: num(x.price), disc: num(x.discountPrice), discEnd: String(x.promotionFinishDate || '').slice(0, 10), oldUp: x.userProductId, age: Math.floor(ageD(x.platformStartTime)), day: day(), step: 'inicio' };
    const fail = async s => { I.step = 'ERRO ' + s; I.err = 1; await RC.save(); L('ML ' + code + ' ' + I.sku + ' ' + it + ' ' + s); return I; };
    try {
      if (!I.veh) { let v = {}; try { v = await G.vehiclesOf(it, sid); } catch (e) { v = { err: e.message }; } if (v.ids) I.veh = v.ids; else if (/without_autoparts/.test(String(v.err))) I.veh = []; else return fail('compatibilidade do velho ' + String(v.err).slice(0, 60)); await RC.save(); }
      if (!I.newId) {
        const S0 = await G.mlItem({ shop: code, shopId: sid, pl: 'ML', sku: I.sku, car: 'rc', type: 'RC|' + I.day + '|' + it, n: 1, have: 0, origin: { id: I.oldId, item: it, sku: I.sku, t: I.t }, titles: [I.t] }, { publish: false });
        if (!S0.done || S0.done.length !== 1) return fail('rascunho ' + String(S0.err || JSON.stringify(S0.fail || [])).slice(0, 100));
        I.newId = String(S0.done[0]); I.fm = String(S0.fm[I.newId]); I.step = 'rascunho'; await RC.save();
      }
      if (!I.chk) {
        const a = await editML(I.oldId), b = await editML(I.newId); const ua = upOf(a, I.oldId), ub = upOf(b, I.newId);
        if (!ua || !ub) return fail('leitura do rascunho');
        const A = ua.itemList[0], B = ub.itemList[0];
        const ok = a.familyName === b.familyName && ua.itemSku === ub.itemSku && num(A.price) === num(B.price) && A.description === B.description && ua.mainImage === ub.mainImage && A.listingTypeId === B.listingTypeId && W(A.saleTerms) === W(B.saleTerms);
        if (!ok) return fail('rascunho diferente do velho');
        I.chk = 1; await RC.save();
      }
      if (!I.paused) {
        for (let t = 0; t < 3 && !I.paused; t++) { await post('/api/mercado/product/one-update-unlist', { flag: 'false', productId: I.oldId }); await sleep(2500); const ua = upOf(await editML(I.oldId), I.oldId); if (ua && ua.itemList[0].productStatus === 'paused') I.paused = 1; }
        if (!I.paused) return fail('velho nao pausou');
        I.step = 'velho pausado'; await RC.save();
      }
      if (!I.newItem) {
        const r = await post('/api/mercado/family-product/batch-publish', { ids: I.fm });
        if (r.code !== 0) { await reactML(I); return fail('publicar ' + JSON.stringify(r).slice(0, 100)); }
        for (let t = 0; t < 20 && !I.newItem; t++) {
          await sleep(6000); let b = null; try { b = await editML(I.newId); } catch (e) { continue; }
          const ub = upOf(b, I.newId), B = ub && ub.itemList[0];
          if (B && B.itemId && B.productStatus === 'active') { I.newItem = B.itemId; I.newUp = ub.userProductId; }
          else if (b && b.state === 'fail') { await reactML(I); return fail('ML recusou: ' + String((B && B.errMsg) || b.errMsg || '').slice(0, 100)); }
        }
        if (!I.newItem) { await reactML(I); return fail('novo nao ficou ativo em 2 min (velho reativado)'); }
        I.step = 'novo no ar'; await RC.save();
      }
      if (I.veh.length && I.vset === undefined) {
        let r = null; for (let t = 0; t < 3; t++) { try { r = await G.setVehicles(I.newId, I.veh); if (r.code === 0) break; } catch (e) { r = { code: -9 }; } await sleep(3000); }
        I.vset = r && r.code === 0 ? 1 : 0; await RC.save(); await sleep(1200);
      }
      I.step = 'ok'; await RC.save(); L('ML ' + code + ' ' + I.sku + ' ' + it + ' -> ' + I.newItem); return I;
    } catch (e) { if (/SESSAO/.test(e.message)) throw e; return fail('exc ' + e.message); }
  };
  // compatibilidade AO VIVO (1 por vez, regra 100.1)
  RC.compatLive = async list => {
    const P = list.filter(I => I.newItem && I.veh && I.veh.length && !I.vok); if (!P.length) return;
    await sleep(8000);
    for (let round = 0; round < 3; round++) {
      for (const I of P) { if (I.vok) continue; let v = {}; try { v = await G.vehiclesOf(I.newItem, I.shopId); } catch (e) { } I.vn = (v.ids || []).length; if (I.vn === I.veh.length) I.vok = 1; else { try { await G.setVehicles(I.newId, I.veh); } catch (e) { } await sleep(1500); } await sleep(500); }
      if (P.every(I => I.vok)) break; await sleep(8000);
    }
    await RC.save();
  };
  // "Preco com Desconto" igual ao do velho (no maximo 8%; nunca final entre 79,00 e 85,78; BELLIPARTS sem desconto)
  RC.discML = async list => {
    const Q = [];
    for (const I of list) {
      if (!I.newItem || I.dset || I.shopId === '1204662' || !(I.disc > 0 && I.disc < I.price)) continue;
      let deal = I.disc; if ((I.price - deal) / I.price > 0.0801) deal = Math.floor(I.price * 0.92 * 100) / 100;
      if (deal >= 79 && deal <= 85.78) { I.dset = 'faixa proibida'; continue; }
      const fin = I.discEnd && I.discEnd >= day(1) ? I.discEnd : day(14);
      Q.push({ I, b: { id: I.newId, dealPrice: deal, promotionStartDate: day(), promotionFinishDate: fin } });
    }
    for (let i = 0; i < Q.length; i += 50) {
      const part = Q.slice(i, i + 50); const r = sess(await G.pj('/api/mercado/product/batch-create-promotion', part.map(q => q.b)));
      if (r.code !== 0) { L('desconto ML ' + JSON.stringify(r).slice(0, 100)); continue; }
      const pm = await proc(r.data, 20 * 60e3); const dd = (pm && pm.data) || {};
      const ok = new Set((dd.successList || []).map(z => String(z.id || z.productId || '')));
      for (const q of part) q.I.dset = ok.has(String(q.I.newId)) ? 'ok ' + q.b.dealPrice : 'falhou';
      for (const z of dd.failList || []) L('desconto recusado ' + (z.id || '') + ' ' + String(z.msg || z.errMsg || '').slice(0, 80));
    }
    await RC.save();
  };

  // ---------------- SHOPEE ----------------
  RC.readSP = async () => {
    const rows = [];
    for (let p = 1; p <= 80; p++) { const d = await post('/api/shopee/product/index', { state: 'online', sortName: 3, sortValue: 0, pageNum: p, pageSize: 300 }); const Lx = (d.data && (d.data.list || (d.data.page && d.data.page.list))) || []; rows.push(...Lx); if (Lx.length < 300) break; }
    return rows;
  };
  RC.candSP = (rows, ex) => {
    const out = {};
    for (const x of rows) {
      const it = String(x.itemId || ''); const sku = String(x.itemSku || '').trim();
      if (!it || x.productStatus !== 'NORMAL' || String(x.hasVariation) === '1') continue;
      if (!(ageD(x.platformCreateTime) > RC.DAYS)) continue;
      if (num(x.views) !== 0 || num(x.sales) !== 0 || num(x.likes) !== 0) continue;
      if (!skuOk(sku) || ex.has(it) || RC.st.items[it]) continue;
      (out[String(x.shopId)] = out[String(x.shopId)] || []).push(x);
    }
    for (const k of Object.keys(out)) out[k].sort((a, b) => new Date(a.platformCreateTime) - new Date(b.platformCreateTime));
    return out;
  };
  // sincroniza visitas/vendas por anuncio (o sync da loja inteira NAO atualiza visitas): 100 por chamada, lojas em paralelo
  RC.syncSP = async rows => {
    const by = {}; for (const x of rows) (by[String(x.shopId)] = by[String(x.shopId)] || []).push(idOf(x));
    for (const [sh, ids] of Object.entries(by)) {   // uma loja por vez (em paralelo o servidor devolveu HTML em 04/12)
      for (let i = 0; i < ids.length; i += 100) { const r = await post('/api/shopee/product/sync', { ids: ids.slice(i, i + 100).join(',') }); if (r.code === 0 && r.data) await proc(r.data, 15 * 60e3); else L('sync Shopee ' + sh + ' ' + JSON.stringify(r).slice(0, 80)); }
    }
  };
  const spEdit = async id => { try { return (await G.xEdit('SP', id)).raw || {}; } catch (e) { return {}; } };
  // SHOPEE: o UpSeller NAO publica nome repetido (batch-publish devolve duplicateList "Shopee_Listings.Duplicated", visto em 04/12),
  // nem com o velho pausado. Entao: rascunho com o mesmo nome fica PRONTO, o velho continua ATIVO ate o OK do dono;
  // no OK: exclui o velho e publica o novo na hora (RC.del -> RC.spFinish).
  RC.spOne = async x => {
    const it = String(x.itemId), sid = String(x.shopId), code = (RC.SP.find(a => a[1] === sid) || [])[0];
    const I = RC.st.items[it] = RC.st.items[it] || { pl: 'SP', item: it, oldId: idOf(x), shop: code, shopId: sid, sku: String(x.itemSku).trim(), t: x.name, price: num(x.price), sale: num(x.isPromotion) ? num(x.salePrice) : 0, promo: x.promotion ? String(x.promotion) : '', age: Math.floor(ageD(x.platformCreateTime)), day: day(), step: 'inicio' };
    const fail = async s => { I.step = 'ERRO ' + s; I.err = 1; await RC.save(); L('SP ' + code + ' ' + I.sku + ' ' + it + ' ' + s); return I; };
    try {
      if (!I.newId) {
        const S0 = await G.xItem({ pl: 'SP', shop: code, shopId: sid, sku: I.sku, type: 'RC|' + I.day + '|' + it, n: 1, origin: { id: I.oldId, item: it, sku: I.sku, t: I.t }, titles: [I.t] }, { publish: false });
        if (!S0.done || S0.done.length !== 1) return fail('rascunho ' + String(S0.err || JSON.stringify(S0.fail || [])).slice(0, 100));
        I.newId = String(S0.done[0]); I.step = 'rascunho'; await RC.save();
      }
      if (!I.chk) {
        const a = await spEdit(I.oldId), b = await spEdit(I.newId);
        const ok = a.name && a.name === b.name && String(a.itemSku || '').trim() === String(b.itemSku || '').trim() && num(a.price) === num(b.price) && a.description === b.description && a.mainImage === b.mainImage && String(a.categoryId) === String(b.categoryId);
        if (!ok) return fail('rascunho diferente do velho');
        I.chk = 1;
      }
      I.wait = 1; I.step = 'rascunho pronto: publica logo depois da exclusao do velho'; await RC.save(); L('SP ' + code + ' ' + I.sku + ' ' + it + ' rascunho pronto'); return I;
    } catch (e) { if (/SESSAO/.test(e.message)) throw e; return fail('exc ' + e.message); }
  };
  // publica o novo depois que o velho saiu (exclusao aprovada pelo dono, pela lib ou pela tela)
  RC.spFinish = async I => {
    const r = await post('/api/shopee/product/batch-publish', { ids: I.newId, anyway: 'false' }); const dd = (r && r.data) || {};
    if ((dd.duplicateList || []).some(z => String(z.id) === I.newId)) { I.step = 'ERRO novo ainda com nome repetido (o velho saiu mesmo?)'; I.err = 1; await RC.save(); return I; }
    const fl = (dd.failList || []).find(z => String(z.id) === I.newId);
    if (r.code !== 0 || fl) { I.step = 'ERRO publicar ' + JSON.stringify(fl || r).slice(0, 120); I.err = 1; await RC.save(); return I; }
    for (let t = 0; t < 40 && !I.newItem; t++) { await sleep(6000); const b = await spEdit(I.newId); if (b.itemId && b.productStatus === 'NORMAL') I.newItem = String(b.itemId); else if (b.state === 'fail') break; }
    if (!I.newItem) { const f = await post('/api/shopee/product/index', { state: 'fail', sortName: 3, sortValue: 0, pageNum: 1, pageSize: 100 }); const row = ((f.data && f.data.list) || []).find(z => idOf(z) === I.newId); I.step = 'ERRO Shopee: ' + (row ? String(row.errMsg || '').slice(0, 100) : 'nao ficou NORMAL em 4 min (conferir amanha)'); I.err = 1; await RC.save(); return I; }
    I.wait = 0; I.err = 0; I.pubDay = day(); I.step = 'novo no ar'; await RC.save();
    await RC.promoSP([I]); await RC.mapAll('shopee', [I]);
    L('SP ' + I.shop + ' ' + I.sku + ' ' + I.item + ' -> ' + I.newItem); return I;
  };
  // promocao de desconto da loja: o novo entra com o MESMO preco promocional que o velho tinha
  RC.promoSP = async list => {
    const P = list.filter(I => I.newItem && I.sale > 0 && I.sale < I.price && !I.pset); if (!P.length) return;
    const pr = await post('/api/shopee/promotion/index', { pageNum: 1, pageSize: 100 });
    const promos = ((pr.data && pr.data.page && pr.data.page.list) || []).filter(p => /ongoing/i.test(String(p.status)));
    const groups = {};
    for (const I of P) {
      let p = promos.find(q => idOf(q) === I.promo && num(q.productCount) < 990);
      if (!p) p = promos.filter(q => String(q.shopId) === I.shopId && num(q.productCount) < 990).sort((a, b) => num(a.productCount) - num(b.productCount))[0];
      if (!p) { I.pset = 'sem promocao com vaga'; continue; }
      (groups[idOf(p)] = groups[idOf(p)] || { p, L: [] }).L.push(I);
    }
    for (const { p, L: G2 } of Object.values(groups)) {
      for (let i = 0; i < G2.length; i += 50) {
        const part = G2.slice(i, i + 50);
        const body = { shopId: String(p.shopId), promotionName: p.promotionName, startTime: String(p.startTime), endTime: String(p.endTime), enableAutoRenew: String(p.enableAutoRenew || 0), promotionProductStr: JSON.stringify(part.map(I => ({ itemId: Number(I.newItem), promotionPrice: I.sale.toFixed(2), purchaseLimit: null, hasVariation: 0, editStatus: 'add', totalReservedStock: '' }))), deleteActivityProducts: '[]', promotionId: String(p.promotionId), id: idOf(p) };
        const r = await post1('/api/shopee/promotion/add', body); const ok = r.code === 0 && /success/.test(String(r.data && r.data.state));
        for (const I of part) I.pset = ok ? 'ok ' + I.sale.toFixed(2) + ' ' + p.promotionName : 'falhou'; if (!ok) L('promocao Shopee ' + p.promotionName + ' ' + JSON.stringify(r).slice(0, 100));
        await sleep(2000);
      }
    }
    await RC.save();
  };

  // ---------------- MAPEAMENTO (ML e Shopee) ----------------
  const WH = {};
  const whId = async (sku, pl) => { const k = pl + '|' + sku; if (WH[k]) return WH[k]; const s = await pj('/api/sku/search-sku', { pageNum: 1, pageSize: 50, searchType: '1', searchValue: sku, saleStatus: 0, searchGroup: null, platform: pl }); const Lx = (s.data && (s.data.list || s.data)) || []; const hit = (Array.isArray(Lx) ? Lx : []).filter(x => (x.sku || '').trim() === sku); if (hit.length !== 1) return null; return (WH[k] = String(hit[0].idStr)); };
  const mapRows = async (pl, shop) => { const out = []; for (let p = 1; p <= 80; p++) { const d = await pj('/api/product-map-sku/index', { platform: pl, shopList: [String(shop)], pageNum: p, pageSize: 100, sortName: '0', sortValue: '0' }); const Lx = (d.data && d.data.list) || []; out.push(...Lx); if (Lx.length < 100) break; } return out; };
  RC.mapAll = async (pl, list) => {
    const todo = list.filter(I => I.newItem && !I.mapOk); const shops = [...new Set(todo.map(I => I.shopId))];
    for (const sh of shops) {
      const r = await pj('/api/product-map-sku/map-detect', { platform: pl, shopList: [sh] }); if (r.code === 0) await proc(r.data, 8 * 60e3);
      const by = {}; for (const x of await mapRows(pl, sh)) by[String(x.itemId)] = x;
      for (const I of todo.filter(I => I.shopId === sh)) {
        const n = by[String(pl === 'mercado' ? I.newUp : I.newItem)], o = by[String(pl === 'mercado' ? I.oldUp : I.item)];
        if (!n) { I.map = 'linha nova nao achada'; continue; }
        const w = o && o.mapStatus && o.sku ? o.sku : base(I.sku);
        if (n.mapStatus && n.sku === w) { I.map = w; I.mapOk = 1; continue; }
        const id = await whId(w, pl); if (!id) { I.map = 'produto ' + w + ' nao achado'; continue; }
        const r2 = await pj('/api/product-map-sku/map-group-sku', { platform: pl, skuId: id, id: idOf(n) });
        if (r2.code === 0) { I.map = w; I.mapOk = 1; } else I.map = 'erro ' + JSON.stringify(r2).slice(0, 60);
        await sleep(300);
      }
    }
    await RC.save();
  };

  // ---------------- EXCLUSAO (SO COM OK DO DONO NO CHAT) ----------------
  // pendentes: ML = novo no ar e velho PAUSADO; Shopee = rascunho novo pronto e velho ainda ATIVO
  const pendAll = () => Object.values((RC.st && RC.st.items) || {}).filter(I => !I.del && !I.err && ((I.pl === 'ML' && I.paused && I.newItem) || (I.pl === 'SP' && I.wait && I.newId)));
  RC.pend = () => pendAll().filter(I => !held(I));     // so o que o dono pode aprovar (lojas em espera ficam fora)
  RC.held = () => pendAll().filter(held);              // copias em rascunho paradas nas lojas em espera
  RC.pendTxt = () => RC.pend().map(I => [I.pl === 'ML' ? 'ML' : 'Shopee', RC.ML.concat(RC.SP).find(a => a[1] === I.shopId)[2], I.sku, I.item, I.t, I.pl === 'ML' ? 'novo no ar ' + I.newItem + ' (velho pausado)' : 'velho ativo; novo pronto, publica logo depois da exclusao'].join(' | ')).join('\n');
  // velho da Shopee ja saiu? (erro de rede NAO conta como 'saiu')
  const spGone = async I => { for (let t = 0; t < 2; t++) { let e = null; try { e = await G.xEdit('SP', I.oldId); } catch (x) { await sleep(4000); continue; } const a = (e && e.raw) || {}; if (e && e.code === 0 && a.itemId) return a.state === 'deleted' || /delete/i.test(String(a.productStatus || '')); if (e && e.code !== 0) return true; } return false; };
  const mlGone = async I => !upOf(await editML(I.oldId), I.oldId);
  RC.del = async items => {
    await RC.load(); const out = { ok: 0, err: [], publicados: 0 };
    for (const it of items) {
      const I = RC.st.items[String(it)];
      if (!I || !RC.pend().includes(I)) { out.err.push(it + ' nao esta na lista de pendentes'); continue; }
      let r;
      try {
      if (I.pl === 'ML') {
        if (await mlGone(I)) { I.del = 'ja tinha saido ' + day(); out.ok++; await RC.save(); continue; }
        const ub = upOf(await editML(I.newId), I.newId);
        if (!ub || ub.itemList[0].productStatus !== 'active') { out.err.push(it + ' novo nao esta ativo: velho fica'); continue; }
        r = await post1('/api/mercado/product/one-delete', { productId: I.oldId, isOnline: 1 });
      } else {
        if (await spGone(I)) r = { code: 0 };
        else {
          r = await post1('/api/shopee/product/batch-delete', { ids: I.oldId, isOnline: 1 });
          if (r.code === 0 && typeof r.data === 'string') { const pm = await proc(r.data, 3 * 60e3); const f = (pm && pm.data && pm.data.failList) || []; if (f.length) r = { code: -5, msg: JSON.stringify(f).slice(0, 120) }; }
        }
      }
      if (r.code === 0) {
        I.del = new Date().toISOString(); I.step = 'velho excluido'; out.ok++; await RC.save();
        if (I.pl === 'SP') { await sleep(5000); await RC.spFinish(I); if (I.newItem) out.publicados++; else out.err.push(it + ' ' + I.step); }
      } else { out.err.push(it + ' ' + JSON.stringify(r).slice(0, 120)); if (r.code === 10001 || /verif|risk|codigo/i.test(JSON.stringify(r))) { out.parou = 'O UpSeller pediu codigo de verificacao por e-mail: o dono exclui pela tela (depois a rotina publica os novos sozinha)'; await RC.save(); break; } }
      } catch (e) { if (/SESSAO/.test(e.message)) { out.parou = e.message; break; } out.err.push(it + ' exc ' + e.message); }
      await RC.save(); await sleep(1500);
    }
    await RC.save(); return out;
  };
  // todo dia, antes de tudo: velho que o dono excluiu pela tela -> marca; Shopee -> publica o novo que esperava
  RC.sweep = async () => {
    let ml = 0, sp = 0;
    for (const I of RC.pend()) {
      try {
        if (I.pl === 'ML' && await mlGone(I)) { I.del = 'excluido fora da rotina ' + day(); ml++; }
        if (I.pl === 'SP' && await spGone(I)) { I.del = 'excluido fora da rotina ' + day(); await RC.spFinish(I); sp++; }
      } catch (e) { if (/SESSAO/.test(e.message)) throw e; }
    }
    await RC.save(); return { ml, sp };
  };

  // ---------------- PILOTO (04/12): 20 recriados x 20 controles ----------------
  RC.pilot = async rows => {
    const P = await GG.idb.get('FX_RC_PILOTO_0412'), T = await GG.idb.get('FX_TESTE_RECRIA_0412'); if (!P || !T) return null;
    const by = {}; for (const x of rows) by[String(x.itemId)] = x;
    const R = Object.values(P.D).map(d => by[d.newItem]), K = T.K.map(k => by[String(k.item)]);
    const sum = A => ({ lidos: A.filter(Boolean).length, visitas: A.reduce((s, x) => s + (x ? num(x.visit) : 0), 0), comVisita: A.filter(x => x && num(x.visit) > 0).length, vendas: A.reduce((s, x) => s + (x ? num(x.soldQuantity) : 0), 0) });
    return { recriados: sum(R), controles: sum(K) };
  };

  // ---------------- ROTINA ----------------
  RC.go = opt => {
    if (S.st === 'run') return 'ja esta rodando';
    S.st = 'run'; S.t0 = Date.now(); S.log = []; S.n = {}; S.fase = 'inicio';
    (async () => { try { await RC.run(opt || {}); S.st = 'fim'; } catch (e) { S.st = 'erro ' + e.message; L('ERRO ' + e.message); } S.min = Math.round((Date.now() - S.t0) / 60000); try { await RC.save(); } catch (e) { } })();
    return 'bg';
  };
  RC.run = async opt => {
    await RC.load(); const ex = await RC.excl();
    const run = RC.cur = { day: day(), at: new Date().toISOString(), dry: !!opt.dry, ml: {}, sp: {} };
    if (!opt.dry) { S.fase = 'conferindo exclusoes feitas pela tela'; run.sweep = await RC.sweep(); }
    if (opt.ml !== false) {
      if (!opt.nosync) { S.fase = 'ML: sincronizando visitas (ate ~30 min)'; await RC.syncML(); await sleep(10000); }
      S.fase = 'ML: lendo'; const rows = await RC.readML(); S.n.mlRows = rows.length;
      if (rows.length < 3000) throw new Error('ML com so ' + rows.length + ' anuncios lidos: parar e avisar');
      run.pilot = await RC.pilot(rows);
      const C = RC.candML(rows, ex);
      for (const [k, id] of RC.ML) run.ml[k] = { cand: (C[id] || []).length, feitos: 0, erros: 0 };
      if (!opt.dry) {
        for (const [k, id] of RC.ML) { const Lx = (C[id] || []).slice(0, RC.CAP_ML); let i = 0; for (const x of Lx) { S.fase = 'ML ' + k + ' ' + (++i) + '/' + Lx.length; const I = await RC.mlOne(x); if (I.newItem) run.ml[k].feitos++; if (I.err) run.ml[k].erros++; } }
        const today = Object.values(RC.st.items).filter(I => I.pl === 'ML' && I.day === day() && I.newItem);
        S.fase = 'ML: compatibilidade ao vivo'; await RC.compatLive(today);
        S.fase = 'ML: desconto'; await RC.discML(today);
        S.fase = 'ML: mapeamento'; await RC.mapAll('mercado', today);
      }
    }
    if (opt.sp !== false) {
      S.fase = 'Shopee: lendo'; let rows = await RC.readSP(); S.n.spRows = rows.length;
      if (rows.length < 5000) throw new Error('Shopee com so ' + rows.length + ' anuncios lidos: parar e avisar');
      const P = RC.candSP(rows, ex); const toSync = [];
      for (const [k, id] of RC.SP) { run.sp[k] = { antes: (P[id] || []).length, cand: 0, prontos: 0, erros: 0 }; if (RC.HOLD[k]) { run.sp[k].espera = RC.HOLD[k]; continue; } toSync.push(...(P[id] || []).slice(0, RC.CAP_SP * 2)); }
      if (toSync.length) { S.fase = 'Shopee: sincronizando ' + toSync.length + ' anuncios'; await RC.syncSP(toSync); await sleep(8000); rows = await RC.readSP(); } const P2 = RC.candSP(rows, ex); const synced = new Set(toSync.map(x => String(x.itemId)));
      for (const [k, id] of RC.SP) run.sp[k].cand = (P2[id] || []).filter(x => synced.has(String(x.itemId))).length;
      if (!opt.dry) {
        for (const [k, id] of RC.SP) { if (RC.HOLD[k]) continue; const room = Math.max(0, RC.CAP_SP - RC.pend().filter(I => I.pl === 'SP' && I.shopId === id).length); run.sp[k].vaga = room; const Lx = (P2[id] || []).filter(x => synced.has(String(x.itemId))).slice(0, room); let i = 0; for (const x of Lx) { S.fase = 'Shopee ' + k + ' ' + (++i) + '/' + Lx.length; const I = await RC.spOne(x); if (I.wait && !I.err) run.sp[k].prontos++; if (I.err) run.sp[k].erros++; } }
      }
    }
    run.pend = RC.pend().length; RC.st.runs.push(run); if (RC.st.runs.length > 90) RC.st.runs.shift(); await RC.save(); S.fase = 'fim';
  };
  // relatorio curto (portugues) para o dono
  RC.txt = () => {
    const r = RC.cur || {}; const out = ['Recriacao diaria ' + (r.day || day()) + (r.dry ? ' (so leitura)' : '')];
    for (const [k, , n] of RC.ML) if (r.ml && r.ml[k]) out.push('ML ' + n + ': ' + r.ml[k].cand + ' candidatos, ' + r.ml[k].feitos + ' recriados, ' + r.ml[k].erros + ' erros');
    for (const [k, , n] of RC.SP) if (r.sp && r.sp[k]) out.push(r.sp[k].espera ? 'Shopee ' + n + ': EM ESPERA (' + r.sp[k].espera + ') - ' + r.sp[k].antes + ' na fila, nada sincronizado nem criado' : 'Shopee ' + n + ': ' + r.sp[k].antes + ' na fila (mais de 60 dias, 0/0), ' + r.sp[k].cand + ' confirmados hoje, ' + r.sp[k].prontos + ' copias prontas, ' + r.sp[k].erros + ' erros' + (r.sp[k].vaga === 0 ? ' (sem vaga: 20 esperando o OK)' : ''));
    const today = Object.values((RC.st && RC.st.items) || {}).filter(I => I.day === (r.day || day()));
    for (const I of today.filter(I => I.err)) out.push('ERRO ' + I.pl + ' ' + I.shop + ' ' + I.sku + ' ' + I.item + ': ' + I.step);
    const ml = today.filter(I => I.pl === 'ML' && I.newItem);
    if (ml.length) out.push('ML hoje: compat ' + ml.filter(I => !I.veh.length || I.vok).length + '/' + ml.length + ', desconto ' + ml.filter(I => /^ok/.test(I.dset || '')).length + ', mapa ' + ml.filter(I => I.mapOk).length + '/' + ml.length);
    const sp = Object.values((RC.st && RC.st.items) || {}).filter(I => I.pl === 'SP' && I.pubDay === (r.day || day()));
    if (sp.length) out.push('Shopee publicados hoje (depois da exclusao): ' + sp.length + ', promocao ' + sp.filter(I => /^ok/.test(I.pset || '')).length + ', mapa ' + sp.filter(I => I.mapOk).length);
    if (r.sweep && (r.sweep.ml || r.sweep.sp)) out.push('Excluidos pela tela desde ontem: ML ' + r.sweep.ml + ', Shopee ' + r.sweep.sp + ' (novos da Shopee publicados)');
    if (r.pilot) out.push('Piloto: recriados ' + r.pilot.recriados.visitas + ' visitas (' + r.pilot.recriados.comVisita + ' com visita, ' + r.pilot.recriados.vendas + ' vendas) x controles ' + r.pilot.controles.visitas + ' visitas (' + r.pilot.controles.comVisita + ' com visita, ' + r.pilot.controles.vendas + ' vendas)');
    const pe = RC.pend(); out.push('Esperando o OK do dono para excluir o velho: ' + pe.length + ' (ML ' + pe.filter(I => I.pl === 'ML').length + ' com o novo no ar e o velho pausado; Shopee ' + pe.filter(I => I.pl === 'SP').length + ' com o velho ativo e a copia pronta)');
    const he = RC.held(); if (he.length) out.push('Lojas em espera (Shopee): ' + he.length + ' copias em rascunho paradas; os velhos seguem ativos e NAO entram na lista de exclusao');
    return out.join('\n');
  };
  RC.loaded = 'recria_lib ' + RC.VER;
})();
'recria_lib ok';
