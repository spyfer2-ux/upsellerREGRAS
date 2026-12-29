// robo/recria_lib.js - RECRIACAO DIARIA DE ANUNCIOS SEM VISITA E SEM VENDA (README secoes 179, 185 e 189)
// Regra do dono (04/12/2026): anuncio com MAIS DE 60 DIAS de criacao, 0 visita e 0 venda nao serve (o algoritmo nao pega):
//   criar outro IGUAL e excluir o velho. Todo dia.
// MERCADO LIVRE: copia com o MESMO titulo (SKU, preco, fotos, descricao, garantia e tipo iguais) -> PAUSA o velho -> publica o novo
//   -> compatibilidade do velho, desconto que o velho tinha e mapeamento.
// SHOPEE (dono, 06/12/2026: "na Shopee tente criar com outro titulo diferente nesse processo"): a Shopee recusa a copia identica
//   (product.error_busi "esta loja ja publicou um anuncio identico", 05 e 06/12), entao a copia sobe com TITULO NOVO no padrao do dono
//   (91 a 120, 5+ palavras de diferenca de TODOS os titulos da loja e sem conter / estar contido em outro titulo):
//   rascunho igual ao velho (RC.spOne) -> titulo novo (RC.spPlan; a mao: RC.spSetTitle) -> CONFERIR os titulos (RC.spTxt())
//   -> RC.spPub() regrava o rascunho com o titulo novo e SEM video (a Shopee recusa o reenvio do video do velho; dono, 07/12:
//   "Pode recriar sem video mesmo"), publica com o
//   velho ainda ATIVO, espera NORMAL, poe na promocao do velho e mapeia. 06/12: 39 de 39 copias no ar assim.
// EXCLUIR O VELHO e definitivo. Dono (06/12): "Se nao tiver vendas, nem visitas pode excluir nesse processo" -> RC.del so exclui
//   velho com 0 visita e 0 venda conferidos NA HORA (ML: indice depois do sync-visits do dia; Shopee: sync por anuncio) e com o
//   novo ATIVO; velho que ganhou visita ou venda FICA. A lista do dia (RC.pendTxt()) e mostrada ao dono antes (regra do Claude).
// GERSON e MULTIPARTS seguem EM ESPERA (RC.HOLD) por ordem do dono (05/12): nada e criado, publicado nem excluido la.
// Uso, aba PROPRIA do UpSeller (https://app.upseller.com/pt/home), depois de:
//   (0,eval)(await (await fetch('https://raw.githubusercontent.com/spyfer2-ux/upsellerREGRAS/main/gerson/gerson_lib.js')).text()); await __G.boot();
//   window.__get=k=>__G.idb.get(k); (0,eval)(await __get('G3_DAYLIB')); await __dayBoot();
//   (0,eval)(await (await fetch('https://raw.githubusercontent.com/spyfer2-ux/upsellerREGRAS/main/gerson/uniq_titles.js')).text());   // __UT (titulos da Shopee)
//   (0,eval)(await (await fetch('https://raw.githubusercontent.com/spyfer2-ux/upsellerREGRAS/main/robo/recria_lib.js')).text());
//   RC.go()            -> segundo plano; acompanhar RC.S (st, fase, n, log); no fim RC.S.st = 'fim' e RC.txt() devolve o relatorio
//   RC.go({dry:1})     -> so le, sincroniza e conta candidatos (nao cria nada)
//   RC.go({nosync:1})  -> pula a sincronizacao de visitas do ML (ja feita no dia)
//   Shopee, depois do RC.go(): RC.spTxt() (ler os titulos novos) -> RC.spPubBg() (segundo plano; RC.S.st 'fim') -> RC.txt()
//   RC.pendTxt() = lista do dia para o dono; RC.delBg([itens]) exclui os velhos (RC.S.del = resultado)
// Estado no IndexedDB do Chrome (claude_work/kv): FX_RC_STATE {items:{<item velho>:{...}}, runs:[...]}.
// IDs: usar SEMPRE __G.post / G3.get / G3.pj (protegem o numero de 17 digitos). JSON.parse direto arredonda o id.
(function () {
  const G = window.G3, GG = window.__G;
  if (!G || !GG || !G.mlItem || !G.xItem) throw new Error('RC: carregar gerson_lib (__G.boot) e G3 (__dayBoot) antes');
  const RC = window.RC = window.RC || {};
  RC.VER = '2026-12-29';
  // 29/12/2026 (README 234.13): em 22 de 34 rascunhos da Shopee o Salvar do editor nao disparou ("rascunho captura sem resposta") porque a
  // G.capture clicava 1,2 s depois de a tela ficar pronta. Aqui a captura passa a esperar 3,5 s e a clicar de novo se nada for enviado em
  // 12 s (22 de 22 na retentativa). So troca a funcao em memoria (o G3 do IndexedDB fica como esta); G.__cap0 guarda a original.
  if (!G.__cap0 && typeof G.capture === 'function' && typeof G.waitFor === 'function' && typeof G.sleep === 'function') {
    G.__cap0 = G.capture;
    G.capture = async (url, re, btnText, readyFn, ms = 40000) => {
      const ifr = document.createElement('iframe'); ifr.style.cssText = 'position:fixed;left:0;top:0;width:1400px;height:900px;opacity:0.01;pointer-events:none;z-index:-1;border:0'; ifr.src = url; document.body.appendChild(ifr);
      const res = { ok: false };
      try {
        const ready = await G.waitFor(() => { const w = ifr.contentWindow; const doc = w && w.document; if (!doc || doc.readyState !== 'complete') return null; return readyFn(doc, w); }, ms);
        if (!ready) { res.err = 'nao carregou'; return res; }
        const w = ifr.contentWindow; const P = w.XMLHttpRequest.prototype; const o0 = P.open, s0 = P.send;
        P.open = function (m, u) { this.__u = u; return o0.apply(this, arguments); };
        P.send = function (b) { if (re.test(this.__u || '')) { res.u = this.__u; res.b = b; const x = this; x.addEventListener('loadend', () => { res.resp = x.responseText; }); } return s0.apply(this, arguments); };
        await G.sleep(3500);
        const find = () => [...w.document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === btnText && !b.disabled);
        let btn = find(); if (!btn) { res.err = 'sem botao ' + btnText; return res; }
        btn.click();
        let got = await G.waitFor(() => res.resp, 12000);
        if (!got && !res.u) { btn = find(); if (btn) { btn.click(); res.click2 = 1; } }   // o Salvar nao disparou: clica de novo (nada foi enviado ainda)
        if (!got) got = await G.waitFor(() => res.resp, 25000);
        res.ok = !!got;
        if (!got) { res.err = 'sem resposta'; res.modals = [...w.document.querySelectorAll('.ant-modal-wrap')].filter(m => getComputedStyle(m).display !== 'none').map(m => m.textContent.trim().slice(0, 160)).join(' | '); }
        return res;
      } finally { await G.sleep(400); ifr.remove(); }
    };
  }
  RC.DAYS = 60;            // mais de 60 dias de criacao
  RC.CAP_ML = 40;          // por loja por dia
  RC.CAP_SP = 20;          // por loja por dia (Shopee: contando rascunhos sem publicar e velhos esperando a exclusao; sem o OK do dono, nao cria mais)
  RC.EXCL_ATE = '2026-12-11';  // os 20 controles do piloto ficam fora ate esta data (README 179)
  RC.ML = [['SSL', '1079313', 'SS LIGHT'], ['ISA', '1104549', 'Isadora ML'], ['BEL', '1204662', 'BELLIPARTS']];
  RC.SP = [['SSP', '1108318', 'SSS Shopee'], ['JJ', '1099666', 'JhonJhon Parts'], ['GER', '1188127', 'GERSON'], ['MP', '1223200', 'MULTIPARTS']];
  RC.PAUSED = [/^SSS510TA/, /^SSS218HD/, /^SSS101FT/, /^SSS044VW/, /^SSS014VW/, /^SSS714CV/, /^SSS1305HY/, /-XHB4$/, /^FUN205-206/, /^SSS013VW/, /^SSS011VW/, /^SSS036VW/, /^SSS037VW/, /^SSS1306HY/, /^SSS405FD/, /^SSS414FD/, /^PFR22/];   // PFR22 (plafon LED): dono, 28/12 "PAUSE TODOS PFR22" (README 233);   // SSS037VW e SSS1306HY e variacoes: dono, 22/12 (README 227.1 e 227.5);   // SSS405FD e SSS414FD e variacoes: dono, 19/12 (README 221);   // Gol G4 (FUN205-206, SSS013VW, SSS011VW e variacoes): dono, 16/12 (README 213); SSS014VW: dono, 07/12; SSS714CV: dono, 09/12 (SSS707CV liberado em 15/12, README 211; SSS713CV liberado em 14/12: "DESPAUSE OS 713CV E TODAS AS VARIACOES", README 210); SSS1305HY: dono, 11/12 (README 202)   // + SSS036VW (Polo 2003-2006, usa o farol do Gol G4): dono 17/12 'Pause todos 036vw TMB usa farol do gol g4'
  // LOJAS EM ESPERA (README 185). Nessas lojas a rotina NAO sincroniza, NAO cria copia, NAO publica e NAO oferece exclusao; as copias ja
  //   criadas em rascunho ficam paradas (RC.held()). Tirar uma loja daqui so com ordem do dono.
  //   GER e MP (dono, 05/12/2026): as lojas ficaram muito tempo pausadas e tem anuncio com venda la -> "precisamos olhar com cuidado".
  //   SSP e JJ sairam da espera em 06/12/2026 (dono: copia com titulo diferente; teste e lote de 39 aceitos pela Shopee).
  RC.HOLD = { GER: 'dono 05/12: analisar antes (loja ficou muito tempo pausada, tem anuncio com venda)', MP: 'dono 05/12: analisar antes (loja ficou muito tempo pausada, tem anuncio com venda)' };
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
  // termos de venda (garantia) para comparar: termo SEM valor nao conta (a copia de anuncio "Sem garantia" vem com WARRANTY_TIME vazio - 06/12)
  const W = s => { try { return (JSON.parse(s || '[]') || []).map(z => z.id + ':' + (z.value_name || z.valueName || '')).filter(z => !/:$/.test(z)).sort().join(';'); } catch (e) { return String(s); } };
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
      if (!I.newItem) {   // retomada: o novo pode ja ter subido numa rodada que caiu antes de gravar
        const u0 = upOf(await editML(I.newId), I.newId), B0 = u0 && u0.itemList[0];
        if (B0 && B0.itemId && B0.productStatus === 'active') { I.newItem = B0.itemId; I.newUp = u0.userProductId; I.step = 'novo no ar'; await RC.save(); }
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
  // nova tentativa de item do ML que parou com ERRO antes de publicar (o rascunho ja existe): so se o velho continua ativo com 0 / 0 / 0
  RC.retryML = async its => {
    await RC.load(); const by = {}; for (const x of await RC.readML()) by[String(x.itemId)] = x; const out = { ok: [], fora: [], erro: [] }; const done = [];
    for (const it of its.map(String)) {
      const I = RC.st.items[it], x = by[it];
      if (!I || I.pl !== 'ML' || !I.err || I.newItem || I.del) { out.fora.push(it + ' nao esta parado com erro'); continue; }
      if (!x || x.productStatus !== 'active' || x.visit === null || x.visit === undefined || num(x.visit) !== 0 || num(x.soldQuantity) !== 0 || num(x.questionCount) !== 0) { out.fora.push(it + ' velho nao esta mais ativo com 0 visita / 0 venda / 0 pergunta'); continue; }
      I.err = 0; I.step = 'nova tentativa ' + day(); I.day = day(); await RC.save();
      const R = await RC.mlOne(x); if (R.newItem) { out.ok.push(it + ' -> ' + R.newItem); done.push(R); } else out.erro.push(it + ' ' + R.step);
    }
    if (done.length) { await RC.compatLive(done); await RC.discML(done); await RC.mapAll('mercado', done); }
    await RC.save(); return out;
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
  // "Preco com Desconto" igual ao do velho (no maximo 8%; nunca final entre 79,00 e 85,78; BELLIPARTS com desconto desde 15/12)
  RC.discML = async list => {
    const Q = [];
    for (const I of list) {
      if (!I.newItem || I.dset || !(I.disc > 0 && I.disc < I.price)) continue;   // BELLIPARTS com desconto desde 15/12 (README 211)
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
  // SHOPEE = COPIA COM TITULO NOVO (dono, 06/12/2026). Historico: o UpSeller nao publica nome repetido (batch-publish devolve
  // duplicateList "Shopee_Listings.Duplicated", 04/12) e a Shopee recusa a copia identica mesmo com o velho excluido (05 e 06/12).
  // Com titulo diferente a copia sobe na hora. O rascunho nasce igual ao velho; o titulo novo entra no RC.spPub.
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
      I.wait = 1; I.step = 'rascunho pronto: falta o titulo novo (RC.spPlan)'; await RC.save(); L('SP ' + code + ' ' + I.sku + ' ' + it + ' rascunho pronto'); return I;
    } catch (e) { if (/SESSAO/.test(e.message)) throw e; return fail('exc ' + e.message); }
  };

  // ---------------- SHOPEE: TITULO NOVO ----------------
  // Todos os titulos da loja (ativos, pausados, rascunhos, falhou, publicando): o titulo novo e comparado com TODOS.
  RC.spStore = async shopId => {
    const all = [];
    for (const stt of ['online', 'draft', 'fail', 'publishing']) for (let p = 1; p <= 40; p++) {
      const d = await post('/api/shopee/product/index', { state: stt, sortName: 3, sortValue: 0, pageNum: p, pageSize: 300, shopIds: String(shopId) }); const Lx = (d.data && (d.data.list || (d.data.page && d.data.page.list))) || [];
      for (const z of Lx) if (String(z.shopId) === String(shopId)) all.push({ id: idOf(z), item: String(z.itemId || ''), name: String(z.name || ''), st: stt, ps: z.productStatus });
      if (Lx.length < 300) break;
    }
    return all;
  };
  const UT = () => { if (!window.__UT) throw new Error('RC: carregar gerson/uniq_titles.js (window.__UT) antes dos titulos da Shopee'); return window.__UT; };
  // ANOS do titulo. Ano cheio (19xx / 20xx) sempre conta; 2 digitos so contam ao lado de outro ano ("17 2018 2019", "2018 19",
  // "12 13 14"); 80 a 99 = 19xx. "2020 A 2024" / "2020 Ate 2024" abre a faixa. RC.y4 reescreve os de 2 digitos por extenso.
  const yTok = t => {
    const p = String(t).replace(/\s+/g, ' ').trim().split(' '); const y4 = x => /^(19|20)\d\d$/.test(x), y2 = x => /^\d\d$/.test(x) && (Number(x) <= 35 || Number(x) >= 80);
    const isY = p.map(y4); const link = x => /^(a|e|at[eé]|\/|-)$/i.test(x);
    const nb = (i, d) => { let j = i + d; while (j >= 0 && j < p.length && link(p[j])) j += d; return j; };
    for (let i = 0; i < p.length; i++) if (!isY[i] && y2(p[i])) { const a = nb(i, -1), b = nb(i, 1); if ((a >= 0 && y2(p[a])) || (b < p.length && y2(p[b]))) isY[i] = 'c'; }   // sequencia de 2 digitos
    for (let pass = 0; pass < 6; pass++) for (let i = 0; i < p.length; i++) if (isY[i] !== true && y2(p[i])) { const a = nb(i, -1), b = nb(i, 1); if ((a >= 0 && isY[a] === true) || (b < p.length && isY[b] === true)) isY[i] = true; }
    for (let i = 0; i < p.length; i++) if (isY[i] === 'c') { const a = nb(i, -1), b = nb(i, 1); isY[i] = (a >= 0 && isY[a]) || (b < p.length && isY[b]) ? true : false; }
    const val = i => (y4(p[i]) ? Number(p[i]) : Number(p[i]) >= 80 ? 1900 + Number(p[i]) : 2000 + Number(p[i]));
    return { p, isY, val, link };
  };
  RC.years = t => {
    const { p, isY, val } = yTok(t); const out = new Set();
    for (let i = 0; i < p.length; i++) if (isY[i]) { out.add(val(i)); if (i + 2 < p.length && /^(a|at[eé])$/i.test(p[i + 1]) && isY[i + 2]) for (let y = val(i); y <= val(i + 2) && y - val(i) < 40; y++) out.add(y); }
    return [...out].sort();
  };
  RC.y4 = t => { const { p, isY, val } = yTok(t); return p.map((x, i) => (isY[i] ? String(val(i)) : x)).join(' '); };
  // regras de titulo do dono (REGRAS secao 3) que da para conferir por codigo; devolve '' se passou
  const BADW = /farolete|cibie|\bh11\b|55\s?w|shopee|mercado livre|magalu|tiktok|\b3m\b|\bfita\b|frete|gr[aá]tis|promo|brinde/i;
  RC.titleRule = (c, I) => {
    const U = UT(), t = U.toks(c), old = U.toks(I.t);
    const kit = /^kit\b/i.test(I.t) || (/^SSS/.test(I.sku) && !old.has('par')), par = !kit && (old.has('par') || /^FUN/.test(I.sku));
    if (c.length < 91 || c.length > 120) return 'tamanho ' + c.length;
    if (BADW.test(c)) return 'palavra proibida';
    if (/original/i.test(c.replace(/Bot[aã]o Modelo Original/gi, ''))) return 'Original fora de "Botao Modelo Original"';
    if (kit && (!/^Kit /.test(c) || (c.match(/\bkit\b/gi) || []).length !== 1 || t.has('par'))) return 'kit: comeca com Kit, Kit so na 1a palavra, sem Par';
    if (par && (!/^Par /.test(c) || t.has('kit') || ['completo', 'completa', 'chicote', 'rele', 'botao', 'lampada', 'lampadas'].some(w => t.has(w)))) return 'par: comeca com Par, sem Kit / Completo / Chicote / Rele / Botao / Lampadas';
    const m = /-M(H1|H3|H4|H7|H8|H11|H16|H27|HB3|HB4)$/.test(I.sku), xn = /-X(H1|H3|H4|H7|H8|H11|H16|H27|HB3|HB4)$/.test(I.sku);
    if (t.has('xenon') !== xn) return 'Xenon so (e sempre) em SKU -X';
    if (m && !t.has('led')) return 'SKU -M sem Led no titulo';
    if (!m && (/super led|led 6k|led 6000k/i.test(c) || (/6000k/i.test(c) && !xn))) return 'Super LED em SKU sem -M';
    if (t.has('led') && !m && !t.has('drl') && !t.has('full')) return 'Led em SKU sem -M';
    const ya = RC.years(I.t).join(','), yb = RC.years(c).join(','); if (ya !== yb) return 'anos diferentes do velho (' + ya + ' x ' + yb + ')';
    return '';
  };
  // unico na loja: 5+ palavras de diferenca de TODOS (conjunto de palavras, sem ordem e sem acento) e sem conter / estar contido
  RC.spCheck = (c, I, taken) => {
    const U = UT(), ct = U.toks(c); const rule = RC.titleRule(c, I); if (rule) return { bad: rule };
    const dOld = U.delta(ct, U.toks(I.t)); if (dOld < 5) return { bad: 'so ' + dOld + ' palavras de diferenca do velho' };
    let dmin = 99, who = '';
    for (const z of taken) { if (z.id === I.newId) continue; const d = U.delta(ct, z.t); if (d < dmin) { dmin = d; who = z.name || ''; } if (U.contains(ct, z.t) || U.contains(z.t, ct)) return { bad: 'contem / esta contido em outro titulo da loja' }; }
    if (dmin < 5) return { bad: 'so ' + dmin + ' palavras de diferenca de "' + who + '"' };
    return { bad: '', dmin, dOld };
  };
  // MODELOS POR FAMILIA (escritos a mao em 06/12, conferidos com a descricao de cada SKU; {CAR} = carro + versao + anos do velho).
  // SKU novo na fila: escrever os modelos aqui (ler a descricao antes) ou dar o titulo a mao com RC.spSetTitle.
  const corolla = t => { const tr = []; const re = /(GLi|XEi|Altis|XRS|Upper|Sedan|1\.8|2\.0)/g; let m; while ((m = re.exec(t))) if (!tr.includes(m[1])) tr.push(m[1]); const y = RC.years(t); return y.length ? ['Toyota Corolla ' + (tr.length ? tr.join(' ') + ' ' : '') + y.join(' ')] : []; };
  const creta = t => { const y = RC.years(t); if (!y.length) return []; const tr = []; const re = /(N Line|Platinum|Limited|Comfort|Attitude|Sport|Action|Smart|Pulse|Ultimate|Prestige|1\.0|1\.6|2\.0|Turbo)/g; let m; while ((m = re.exec(t))) if (!tr.includes(m[1])) tr.push(m[1]); const h = 'Hyundai Creta ' + (tr.length ? tr.join(' ') + ' ' : ''); const a = h + y[0] + ' A ' + y[y.length - 1], b = h + y.join(' '); return (String(t).match(/\b(?:19|20)\d\d\b/g) || []).length < y.length ? [b, a] : [a, b]; };
  const golg3 = t => { const ms = []; const re = /\b(Gol|Parati|Saveiro)\b/g; let m; while ((m = re.exec(t))) if (!ms.includes(m[1])) ms.push(m[1]); const y = RC.years(t); if (!ms.length || !y.length || !/\bG3\b/i.test(t)) return []; return [ms.join(' ') + ' G3' + (/fase\s*2/i.test(t) ? ' Fase 2' : '') + ' ' + y.join(' ')]; };
  const polo1214 = t => (RC.years(t).join(',') === '2012,2013,2014' && /polo/i.test(t) ? [''] : []);
  const T_DLT = [
    'Kit Farol de Milha Neblina {CAR} com Moldura DRL Full LED e Seta Chicote Relé Botão Encaixe H8',
    'Kit Farol Auxiliar Neblina {CAR} Moldura DRL Full LED com Seta Luz Diurna Chicote Botão Lâmpadas H8',
    'Kit Completo Farol Milha {CAR} Moldura DRL Full LED Luz Diurna e Seta Lâmpadas H8 Chicote Botão',
    'Kit Farol Neblina {CAR} com Moldura Daylight DRL Full LED Seta Chicote Relé Botão Lente Policarbonato',
    'Kit Farol de Milha Auxiliar {CAR} Moldura DRL Full LED Seta Para-choque Dianteiro Chicote Relé Encaixe H8',
    'Kit Completo Farol Auxiliar {CAR} + Moldura DRL Full LED Daylight e Seta Chicote Relé Botão Lâmpadas H8',
    'Kit Farol de Neblina {CAR} Moldura DRL Full LED Seta Integrada Luz Diurna Chicote Relé Botão Encaixe H8',
    'Kit Farol Milha {CAR} com Moldura DRL Full LED Seta Integrada Lente Policarbonato Chicote Botão Encaixe H8',
    'Kit Farol de Milha Completo {CAR} Moldura DRL Full LED Seta Integrada Plug and Play Chicote Relé e Botão',
    'Kit Farol de Milha {CAR} Moldura DRL Full LED com Seta Chicote Relé Botão Encaixe H8',
    'Kit Farol Neblina {CAR} Moldura DRL Full LED Seta Integrada Chicote Botão Lâmpadas H8',
    'Kit Farol Auxiliar {CAR} + Moldura DRL Full LED e Seta Plug and Play Chicote Relé Botão',
    'Kit Completo Farol Milha {CAR} Moldura DRL Full LED Seta Lente Policarbonato Encaixe H8',
    'Kit Farol de Neblina {CAR} Moldura DRL Full LED Luz Diurna Seta Chicote Encaixe H8',
    'Kit Farol Milha Auxiliar {CAR} Moldura DRL Full LED Seta Para-choque Dianteiro Chicote',
    'Kit Farol Milha {CAR} Moldura Daylight DRL Full LED Seta Integrada Botão Encaixe H8',
    'Kit Farol Neblina Milha {CAR} Moldura DRL Full LED e Seta Chicote Relé Lâmpadas H8',
    'Kit Farol Auxiliar Neblina {CAR} Moldura DRL Full LED Seta Plug and Play Encaixe H8',
    'Kit Farol de Milha Completo {CAR} Moldura DRL Full LED com Seta Lente Policarbonato',
    'Kit Farol Milha {CAR} com Moldura DRL Full LED Seta Luz Diurna Para-choque Dianteiro',
    'Kit Completo Farol Neblina {CAR} Moldura Daylight DRL Full LED Seta Chicote Relé Encaixe H8',
    'Kit Farol Auxiliar Milha {CAR} Moldura DRL Full LED Seta Integrada Chicote Relé Lâmpadas H8'];
  const T_DLT_M = [
    'Kit Farol de Milha Neblina {CAR} Super LED 6000K com Moldura DRL Full LED e Seta Chicote Relé Encaixe H8',
    'Kit Farol Auxiliar {CAR} Lâmpadas Super LED 6000K Encaixe H8 Moldura DRL Full LED com Seta Chicote Botão',
    'Kit Completo Farol Neblina {CAR} Super LED 6000K Encaixe H8 Moldura DRL Full LED Luz Diurna e Seta',
    'Kit Farol de Milha {CAR} Super LED 6000K Moldura DRL Full LED Seta Integrada Plug and Play Chicote Relé',
    'Kit Farol Neblina Auxiliar {CAR} Moldura DRL Full LED Seta Lâmpadas Super LED 6000K Chicote Relé Botão',
    'Kit Farol de Milha {CAR} Super LED 6000K Moldura DRL Full LED com Seta Chicote Encaixe H8',
    'Kit Farol Neblina {CAR} Super LED 6000K Encaixe H8 Moldura DRL Full LED Seta Integrada',
    'Kit Farol Auxiliar {CAR} Lâmpadas Super LED 6000K Moldura DRL Full LED e Seta Chicote Relé',
    'Kit Completo Farol Milha {CAR} Super LED 6000K Moldura DRL Full LED Seta Plug and Play',
    'Kit Farol Milha Neblina {CAR} Super LED 6000K Moldura DRL Full LED Seta Chicote Botão',
    'Kit Farol de Neblina {CAR} Super LED 6000K Encaixe H8 Moldura DRL Full LED Luz Diurna e Seta',
    'Kit Farol Milha Auxiliar {CAR} Super LED 6000K Moldura DRL Full LED Seta Lente Policarbonato',
    'Kit Farol Auxiliar Neblina {CAR} Super LED 6000K Encaixe H8 Moldura DRL Full LED Seta',
    'Kit Farol de Milha Completo {CAR} Lâmpadas Super LED 6000K Moldura DRL Full LED Seta',
    'Kit Farol Milha {CAR} Super LED 6000K Moldura DRL Full LED Seta Para-choque Dianteiro',
    'Kit Completo Farol Neblina {CAR} Lâmpadas Super LED 6000K Encaixe H8 Moldura DRL Full LED e Seta',
    'Kit Farol Neblina Auxiliar {CAR} Super LED 6000K Moldura DRL Full LED Seta Integrada Chicote',
    'Kit Farol de Milha Auxiliar {CAR} Super LED 6000K Moldura DRL Full LED com Seta Chicote Botão'];
  const T_CRETA = [
    'Kit Farol de Milha {CAR} Grade Preta DRL com Pisca Lâmpada H8 35W Chicote Relé Botão Modelo Original',
    'Kit Farol Auxiliar {CAR} Moldura Preta com DRL e Pisca Lente Lisa Lâmpada H8 Chicote Relé Botão',
    'Kit Farol Neblina Milha {CAR} Grade Preta DRL Luz Diurna Pisca Lâmpadas H8 35W Chicote Botão',
    'Kit Completo Farol Auxiliar {CAR} Moldura Preta DRL Seta Lente Policarbonato Lâmpada H8 Relé',
    'Kit Farol de Neblina {CAR} com Grade Preta DRL Pisca Encaixe H8 35W Botão Modelo Original Chicote',
    'Kit Farol Milha Auxiliar {CAR} Moldura Grade Preta Luz Diurna DRL Pisca Lente Lisa Encaixe H8',
    'Kit Farol de Milha Completo {CAR} Grade Preta DRL com Seta Lâmpadas H8 35W Chicote Relé Botão',
    'Kit Farol Neblina Auxiliar {CAR} Moldura Preta DRL Pisca Lente Policarbonato Chicote Relé Encaixe H8',
    'Kit Farol Auxiliar Milha {CAR} Grade Moldura Preta DRL e Pisca Botão Modelo Original Encaixe H8 35W',
    'Kit Farol de Milha Neblina {CAR} Moldura Preta Daylight DRL Pisca Lente Lisa Chicote Relé Encaixe H8',
    'Kit Completo Farol Neblina {CAR} Grade Preta DRL Luz Diurna com Pisca Lente Lisa Policarbonato Botão',
    'Kit Farol Auxiliar Neblina {CAR} Moldura Preta DRL Seta Lâmpadas H8 35W Lente Lisa Chicote Relé'];
  const T_POLO = [
    'Par Grade Farol de Milha Volkswagen Polo 2012 2013 2014 Detalhe Cromado Encaixe Sob Medida Para-choque Dianteiro',
    'Par Moldura Farol Neblina VW Polo 2012 2013 2014 com Furo Detalhe Cromado Plástico Resistente Direito e Esquerdo',
    'Par Grade Moldura Farol Auxiliar Volkswagen Polo 2012 2013 2014 Aro Cromado com Furo Encaixe Sob Medida',
    'Par Grade Para-choque Volkswagen Polo 2012 2013 2014 Moldura Farol de Milha Detalhe Cromado Lado Direito e Esquerdo',
    'Par Moldura Grade Farol de Neblina Polo 2012 2013 2014 Volkswagen Acabamento Cromado Plástico Resistente com Furo',
    'Par Grade Farol Milha VW Polo 2012 2013 2014 Detalhe Cromado Plástico Resistente Sob Medida Para-choque Dianteiro',
    'Par Moldura Farol Auxiliar Volkswagen Polo 2012 2013 2014 com Aro Cromado Reposição Lado Direito e Esquerdo',
    'Par Grade Moldura Neblina Volkswagen Polo 2012 2013 2014 Detalhe Cromado Reposição Para-choque Direito e Esquerdo',
    'Par Moldura Grade Farol Milha Auxiliar VW Polo 2012 2013 2014 Acabamento Cromado Encaixe Sob Medida com Furo',
    'Par Grade Farol Neblina Volkswagen Polo 2012 2013 2014 Aro Cromado Plástico Resistente Reposição com Furo',
    'Par Moldura Farol de Milha Volkswagen Polo 2012 2013 2014 Detalhe Cromado com Furo Para-choque Dianteiro Novo',
    'Par Grade Farol Auxiliar Neblina VW Polo 2012 2013 2014 Acabamento Cromado Plástico Resistente Lado Direito e Esquerdo',
    'Par Moldura Grade Para-choque Dianteiro Volkswagen Polo 2012 2013 2014 Farol Milha Aro Cromado Sob Medida',
    'Par Grade Farol de Milha VW Polo 2012 2013 2014 com Furo Aro Cromado Reposição Encaixe Sob Medida Novo'];
  // Corolla + DRL com Xenon (descricao: "01 Par de Lampadas Xenon H8 Brancas + Reatores")
  const T_DLT_X = [
    'Kit Farol de Milha Neblina {CAR} Xenon H8 com Reator Moldura DRL Full LED e Seta Chicote Relé Botão',
    'Kit Farol Auxiliar {CAR} Lâmpadas Xenon H8 Brancas com Reatores Moldura DRL Full LED com Seta Chicote',
    'Kit Completo Farol Neblina {CAR} Xenon H8 Reator Moldura DRL Full LED Luz Diurna e Seta',
    'Kit Farol de Milha {CAR} Xenon H8 com Reatores Moldura DRL Full LED Seta Integrada Plug and Play',
    'Kit Farol Neblina Auxiliar {CAR} Moldura DRL Full LED Seta Lâmpadas Xenon H8 Reator Chicote Relé Botão',
    'Kit Farol de Milha {CAR} Xenon H8 Reator Moldura DRL Full LED com Seta Chicote Botão',
    'Kit Farol Neblina {CAR} Xenon H8 Branco Reatores Moldura DRL Full LED Seta Integrada',
    'Kit Farol Auxiliar {CAR} Lâmpadas Xenon H8 Moldura DRL Full LED e Seta Chicote Relé Reator',
    'Kit Completo Farol Milha {CAR} Xenon H8 com Reator Moldura DRL Full LED Seta Plug and Play',
    'Kit Farol Milha Neblina {CAR} Xenon H8 Reatores Moldura DRL Full LED Seta Chicote Botão',
    'Kit Farol de Neblina {CAR} Xenon H8 Branco com Reator Moldura DRL Full LED Luz Diurna e Seta',
    'Kit Farol Milha Auxiliar {CAR} Xenon H8 Reator Moldura DRL Full LED Seta Lente Policarbonato',
    'Kit Farol Auxiliar Neblina {CAR} Xenon H8 com Reatores Moldura DRL Full LED Seta Para-choque Dianteiro',
    'Kit Farol de Milha Completo {CAR} Lâmpadas Xenon H8 Reator Moldura DRL Full LED Seta Integrada'];
  // Creta com Super LED (descricao: "Super LED H8 6000K") e com Xenon ("Xenon H8 6000K (acompanha Reator)")
  const T_CRETA_B = [
    'Kit Farol de Milha {CAR} Grade Preta DRL com Pisca {B} Chicote Relé Botão Modelo Original',
    'Kit Farol Auxiliar {CAR} Moldura Preta com DRL e Pisca Lente Lisa {B} Chicote Relé Botão',
    'Kit Farol Neblina Milha {CAR} Grade Preta DRL Luz Diurna Pisca {B} Chicote Botão',
    'Kit Completo Farol Auxiliar {CAR} Moldura Preta DRL Seta Lente Policarbonato {B}',
    'Kit Farol de Neblina {CAR} com Grade Preta DRL Pisca {B} Botão Modelo Original',
    'Kit Farol Milha Auxiliar {CAR} Moldura Grade Preta Luz Diurna DRL Pisca Lente Lisa {B}',
    'Kit Farol de Milha Completo {CAR} Grade Preta DRL com Seta {B} Chicote Relé Botão',
    'Kit Farol Neblina Auxiliar {CAR} Moldura Preta DRL Pisca Lente Policarbonato {B}',
    'Kit Farol Auxiliar Milha {CAR} Grade Moldura Preta DRL e Pisca {B} Botão Modelo Original',
    'Kit Farol de Milha Neblina {CAR} Moldura Preta Daylight DRL Pisca {B} Lente Lisa Chicote Relé',
    'Kit Completo Farol Neblina {CAR} Grade Preta DRL Luz Diurna com Pisca {B} Lente Lisa Botão',
    'Kit Farol Auxiliar Neblina {CAR} Moldura Preta DRL Seta {B} Lente Lisa Chicote Relé'];
  const T_CRETA_S = [   // curtos, para versao com nome comprido (N Line, Platinum...)
    'Kit Farol de Milha {CAR} Grade Preta DRL Pisca {B} Chicote Relé Botão',
    'Kit Farol Neblina {CAR} Moldura Preta DRL e Seta {B} Lente Lisa',
    'Kit Farol Auxiliar {CAR} Grade Preta DRL com Pisca {B} Chicote Botão',
    'Kit Completo Farol Milha {CAR} Moldura Preta DRL Pisca {B}',
    'Kit Farol Milha Neblina {CAR} Grade Moldura Preta DRL Seta {B} Relé',
    'Kit Farol Auxiliar Neblina {CAR} Grade Preta DRL Luz Diurna {B} Botão'];
  // Gol / Parati / Saveiro G3 Fase 2 (SSS057VW; descricao: lente lisa em vidro, bloco otico, H3, par de molduras, chicote, rele, botao)
  const T_G3 = [
    'Kit Farol de Milha Volkswagen {CAR} Lente Lisa de Vidro {B} Moldura Chicote Relé Botão',
    'Kit Farol Neblina VW {CAR} Lente de Vidro Bloco Ótico {B} Molduras Chicote Botão',
    'Kit Completo Farol Auxiliar Volkswagen {CAR} Lente Lisa Vidro {B} com Moldura e Chicote',
    'Kit Farol Milha Auxiliar VW {CAR} Lente Vidro {B} Moldura Botão Relé Sob Medida',
    'Kit Farol de Neblina Volkswagen {CAR} Vidro Bloco Ótico {B} Molduras Chicote Relé e Botão',
    'Kit Farol Auxiliar Neblina VW {CAR} Lente Lisa em Vidro {B} Moldura Chicote Relé Botão',
    'Kit Farol de Milha VW {CAR} Vidro {B} Moldura Chicote Relé Botão',
    'Kit Farol Neblina Volkswagen {CAR} Lente Vidro {B} Molduras Chicote Botão Relé',
    'Kit Completo Farol Milha VW {CAR} Lente Lisa Vidro {B} Moldura',
    'Kit Farol Auxiliar Volkswagen {CAR} Bloco Ótico Vidro {B} Moldura Chicote',
    'Kit Farol Milha Neblina VW {CAR} Lente de Vidro {B} Sob Medida Moldura Botão',
    'Kit Farol de Milha Completo Volkswagen {CAR} Lente Lisa Vidro {B} Molduras',
    'Kit Farol Neblina Auxiliar Volkswagen {CAR} Lente Vidro {B} Moldura Chicote Relé Botão',
    'Kit Farol Milha VW {CAR} Lente Lisa de Vidro Bloco Ótico {B} Molduras Relé Botão'];
  const withB = (T, Bs) => [].concat(...Bs.map(b => T.map(x => x.replace('{B}', b))));
  RC.TPL = { 'SSS905RN-DLT622': [corolla, T_DLT], 'SSS905RN-DLT622-MH8': [corolla, T_DLT_M], 'SSS905RN-DLT622-XH8': [corolla, T_DLT_X], 'SSS1306HY': [creta, T_CRETA.concat(withB(T_CRETA_S, ['Lâmpada H8 35W', 'Encaixe H8']))],
    'SSS1306HY-MH8': [creta, withB(T_CRETA_B.concat(T_CRETA_S), ['Super LED 6000K H8', 'Lâmpadas Super LED 6000K', 'Super LED 6000K Encaixe H8'])], 'SSS1306HY-XH8': [creta, withB(T_CRETA_B.concat(T_CRETA_S), ['Xenon H8 com Reator', 'Xenon H8 6000K Reator', 'Lâmpadas Xenon H8 Reator'])],
    'SSS057VW': [golg3, withB(T_G3, ['Encaixe H3', 'Lâmpadas H3'])], 'SSS057VW-MH3': [golg3, withB(T_G3, ['Super LED H3 6000K', 'Lâmpadas Super LED H3'])], 'SSS057VW-XH3': [golg3, withB(T_G3, ['Xenon H3 com Reator', 'Xenon H3 Reator'])], 'MDM343-344': [polo1214, T_POLO] };
  // GENERICO (SKU sem modelo): mantem o titulo do dono (carro e anos) e troca / acrescenta so palavras verdadeiras para o produto:
  // marca, Milha / Neblina / Auxiliar, Completo, encaixe e chicote lidos da descricao (__UT.candidates) + "Lado Direito e Esquerdo",
  // "Para-choque Dianteiro" e, se a descricao disser, lente e "Sob Medida". Sai marcado 'generico': LER antes de publicar.
  RC.genCands = (I, desc) => {
    const U = UT(), d = String(desc || ''); const base = RC.y4(I.t);
    const OUT = [/\s+Lado Direito [Ee] Esquerdo\b/, /\s+Para-?choque Dianteiro\b/i, /\s+Plug and Play\b/i, /\s+Encaixe Perfeito\b/i, /\s+Sob Medida\b/i, /\s+Novo$/i];
    const tails = ['Lado Direito e Esquerdo', 'Para-choque Dianteiro'];
    if (/lente[^\n]{0,40}policarbonato/i.test(d)) tails.push('Lente Policarbonato'); else if (/lente[^\n]{0,40}vidro/i.test(d)) tails.push('Lente de Vidro');
    if (/textura da lente:\s*lisa/i.test(d)) tails.push('Lente Lisa');
    if (/sob medida/i.test(d)) tails.push('Encaixe Sob Medida');
    const has = (t, w) => U.contains(U.toks(t), U.toks(w));
    const firsts = [[base, 'anos']].concat(U.candidates(base, { newSku: I.sku }, d)); const out = [], seen = new Set();
    const push = (c, how) => { c = c.replace(/\s+/g, ' ').trim(); if (!seen.has(c)) { seen.add(c); out.push([c, 'generico: ' + how]); } };
    for (const [b, how] of firsts) {
      const stripped = OUT.reduce((t, re) => t.replace(re, ''), b);
      for (const src of (stripped !== b ? [b, stripped] : [b])) {
        push(src, how);
        for (let i = 0; i < tails.length; i++) { if (has(src, tails[i])) continue; push(src + ' ' + tails[i], how + ' + ' + tails[i]); for (let j = i + 1; j < tails.length; j++) if (!has(src, tails[j])) push(src + ' ' + tails[i] + ' ' + tails[j], how + ' + ' + tails[i] + ' + ' + tails[j]); }
      }
    }
    return out;
  };
  RC.spCands = (I, desc) => {
    const tp = RC.TPL[I.sku]; const out = [];
    if (tp) for (const car of tp[0](I.t)) for (const T of tp[1]) out.push([T.replace('{CAR}', car).replace(/\s+/g, ' ').trim(), 'modelo']);
    return out.concat(RC.genCands(I, desc));
  };
  // rascunhos da Shopee prontos, fora das lojas em espera, ainda sem anuncio novo
  RC.spWait = () => Object.values((RC.st && RC.st.items) || {}).filter(I => I.pl === 'SP' && !held(I) && I.wait && I.newId && !I.newItem && !I.err);
  // escolhe o titulo novo de cada rascunho (o melhor candidato: modelo da familia primeiro; generico se nao houver)
  RC.spPlan = async opt => {
    await RC.load(); opt = opt || {}; const U = UT(); const W = RC.spWait(); let n = 0;
    for (const sh of [...new Set(W.map(I => I.shopId))]) {
      const taken = (await RC.spStore(sh)).map(z => ({ id: z.id, t: U.toks(z.name), name: z.name }));
      const Lx = W.filter(I => I.shopId === sh);
      for (const I of Lx) if (I.t2 && !opt.redo) taken.push({ id: 'n' + I.newId, t: U.toks(I.t2), name: I.t2 });
      for (const I of Lx) {
        if (I.t2 && !opt.redo) continue;
        const b = await spEdit(I.newId); const cs = RC.spCands(I, b.description); let best = null;
        const tp = cs.filter(z => z[1] === 'modelo'), gen = cs.filter(z => z[1] !== 'modelo'); const k0 = tp.length ? (n * 5) % tp.length : 0; n++;
        for (let q = 0; q < tp.length; q++) { const [c, how] = tp[(k0 + q) % tp.length]; const v = RC.spCheck(c, I, taken); if (v.bad) continue; if (!best || v.dmin > best.dmin) best = { c, how, dmin: v.dmin, dOld: v.dOld }; if (best.dmin >= 7) break; }
        if (!best) for (const [c, how] of gen) { const v = RC.spCheck(c, I, taken); if (!v.bad) { best = { c, how, dmin: v.dmin, dOld: v.dOld }; break; } }
        if (best) { I.t2 = best.c; I.tsrc = best.how; I.step = 'rascunho pronto: titulo novo escolhido (' + best.how + ')'; taken.push({ id: 'n' + I.newId, t: U.toks(best.c), name: best.c }); }
        else { I.t2 = ''; I.tsrc = ''; I.step = 'rascunho pronto: SEM TITULO NOVO (escrever a mao: RC.spSetTitle)'; }
        await RC.save();
      }
    }
    return RC.spTxt();
  };
  // titulo escrito a mao (confere as regras e a loja inteira antes de aceitar)
  RC.spSetTitle = async (item, title) => {
    await RC.load(); const U = UT(); const I = RC.st.items[String(item)]; if (!I || !RC.spWait().includes(I)) return 'item fora da lista de rascunhos prontos';
    const taken = (await RC.spStore(I.shopId)).map(z => ({ id: z.id, t: U.toks(z.name), name: z.name }));
    for (const J of RC.spWait()) if (J !== I && J.shopId === I.shopId && J.t2) taken.push({ id: 'n' + J.newId, t: U.toks(J.t2), name: J.t2 });
    const c = String(title).replace(/\s+/g, ' ').trim(); const v = RC.spCheck(c, I, taken); if (v.bad) return 'RECUSADO: ' + v.bad;
    I.t2 = c; I.tsrc = 'mao'; I.step = 'rascunho pronto: titulo novo escolhido (mao)'; await RC.save(); return 'ok ' + c.length + ' caracteres, ' + v.dmin + ' palavras do titulo mais proximo';
  };
  // lista para ler ANTES de publicar: velho -> novo
  RC.spTxt = () => RC.spWait().map(I => [(RC.SP.find(a => a[1] === I.shopId) || [])[2], I.sku, I.item, '\n   velho: ' + I.t, '\n   novo : ' + (I.t2 ? I.t2 + '  [' + I.t2.length + ', ' + I.tsrc + ']' : 'SEM TITULO NOVO')].join(' | ')).join('\n');
  // publica 1 bloco e espera NORMAL (ate 3 min); Image_API_error -> publica de novo 1 vez
  const pubWait = async (part, out) => {
    let todo = part.slice();
    for (let round = 0; round < 2 && todo.length; round++) {
      const upd = {}; for (const I of todo) upd[I.newId] = (await spEdit(I.newId)).updateTime;
      const p = await post('/api/shopee/product/batch-publish', { ids: todo.map(I => I.newId).join(','), anyway: 'false' }); const dd = (p && p.data) || {};
      const dup = new Set((dd.duplicateList || []).map(z => String(z.id))); let open = [];
      for (const I of todo) { if (p.code !== 0) { I.err = 1; I.step = 'ERRO publicar ' + JSON.stringify(p).slice(0, 100); out.erros.push(I.item); } else if (dup.has(I.newId)) { I.err = 1; I.step = 'ERRO UpSeller: nome repetido'; out.erros.push(I.item); } else open.push(I); }
      if (!round) out.enviados += open.length; const again = [];
      for (let t = 0; t < 30 && open.length; t++) {
        await sleep(6000); const nx = [];
        for (const I of open) {
          const b = await spEdit(I.newId);
          if (b.itemId && b.productStatus === 'NORMAL') { I.newItem = String(b.itemId); I.wait = 0; I.err = 0; I.late = 0; I.pubDay = day(); I.step = 'novo no ar com titulo novo (velho ainda ativo)'; out.noAr++; L('SP ' + I.shop + ' ' + I.sku + ' ' + I.item + ' -> ' + I.newItem); }
          else if (b.state === 'fail' && b.updateTime !== upd[I.newId] && t >= 2) { const m = String(b.errMsg || ''); if (!round && /Image_API_error/.test(m)) again.push(I); else { I.err = 1; I.step = 'ERRO Shopee: ' + m.slice(0, 140); out.erros.push(I.item); L('SP ' + I.shop + ' ' + I.item + ' ' + I.step); } }
          else nx.push(I);
        }
        open = nx; await RC.save();
      }
      for (const I of open) { I.late = 1; I.step = 'publicado, ainda sem NORMAL em 3 min (rodar RC.spPub de novo mais tarde)'; }
      todo = again;
    }
    await RC.save();
  };
  // publica as copias que ja tem titulo novo. So entra o que continua 0 visita / 0 venda / 0 curtida (sync na hora).
  RC.spPub = async opt => {
    await RC.load(); opt = opt || {}; const out = { enviados: 0, noAr: 0, fora: [], erros: [] };
    let list = RC.spWait().filter(I => I.t2); if (opt.items) { const ks = opt.items.map(String); list = list.filter(I => ks.includes(I.item)); }
    if (!list.length) return out;
    // rascunho que JA virou anuncio (publicado em rodada que demorou ou caiu no meio): so confere e segue para promocao e mapa.
    // NUNCA regravar nem publicar de novo um rascunho que ja esta online / publicando.
    const lateLive = [];
    for (const I of list) {
      const b = await spEdit(I.newId);
      if (b.itemId && b.productStatus === 'NORMAL') { I.newItem = String(b.itemId); I.wait = 0; I.late = 0; I.pubDay = day(); I.t0 = I.t0 || I.t; I.step = 'novo no ar com titulo novo (velho ainda ativo)'; out.noAr++; lateLive.push(I); }
      else if (b.state === 'publishing' || (b.state === 'online' && !b.itemId)) { I.late = 1; I.step = 'publicando (rodar RC.spPub de novo mais tarde)'; }
      else if (I.late && b.state === 'fail') { I.err = 1; I.late = 0; I.step = 'ERRO Shopee: ' + String(b.errMsg || '').slice(0, 140); out.erros.push(I.item); }
      else if (I.late && !b.state) { I.step = 'rascunho nao lido (rodar RC.spPub de novo)'; }
      else I.late = 0;
    }
    await RC.save();
    list = list.filter(I => !I.newItem && !I.late && !I.err);
    S.fase = 'Shopee: conferindo os velhos (sync de ' + list.length + ')'; await RC.syncSP(list.map(I => ({ shopId: I.shopId, idStr: I.oldId }))); await sleep(3000);
    const go = [];
    for (const I of list) {
      const a = await spEdit(I.oldId);
      if (a.itemId && (a.productStatus !== 'NORMAL' || num(a.views) !== 0 || num(a.sales) !== 0 || num(a.likes) !== 0)) { I.err = 1; I.step = 'FORA: velho ' + a.productStatus + ' com ' + num(a.views) + ' visita(s), ' + num(a.sales) + ' venda(s), ' + num(a.likes) + ' curtida(s) em ' + day() + '; copia fica em rascunho'; out.fora.push(I.item); await RC.save(); continue; }
      const X = G.xs[I.shop + '|RC|' + I.day + '|' + I.item];
      if (!X || !X.tpl) { I.err = 1; I.step = 'ERRO sem modelo do rascunho (G3.xs)'; out.erros.push(I.item); continue; }
      const ps = new URLSearchParams(X.tpl); ps.set('id', I.newId); ps.set('name', I.t2); ps.set('stock', '10'); ps.set('isPromotion', '0'); ps.set('salePrice', ''); if (ps.has('salePriceDiscount')) ps.set('salePriceDiscount', '');
      if (ps.get('videoUrl')) { ps.set('videoUrl', ''); I.video = 'copia sem o video do velho (a Shopee recusa o reenvio: the_video_upload_failed)'; }
      const r = await post1('/api/shopee/product/add', Object.fromEntries(ps));
      if (r.code !== 0) { I.err = 1; I.step = 'ERRO regravar o rascunho ' + JSON.stringify(r).slice(0, 100); out.erros.push(I.item); await RC.save(); continue; }
      await sleep(800); const b = await spEdit(I.newId);
      if (b.name !== I.t2 || String(b.itemSku || '').trim() !== I.sku || num(b.price) !== num(I.price)) { I.err = 1; I.step = 'ERRO conferencia do rascunho com o titulo novo'; out.erros.push(I.item); await RC.save(); continue; }
      I.t0 = I.t0 || I.t; go.push(I); await RC.save();
    }
    for (const sh of [...new Set(go.map(I => I.shopId))]) { const Lx = go.filter(I => I.shopId === sh); for (let i = 0; i < Lx.length; i += 5) { S.fase = 'Shopee ' + Lx[0].shop + ': publicando ' + (i + 1) + ' a ' + Math.min(i + 5, Lx.length) + ' de ' + Lx.length; await pubWait(Lx.slice(i, i + 5), out); await sleep(3000); } }
    const live = go.filter(I => I.newItem).concat(lateLive);
    if (live.length) { S.fase = 'Shopee: promocao'; await RC.promoSP(live); S.fase = 'Shopee: mapeamento'; await RC.mapAll('shopee', live); }
    await RC.save(); return out;
  };
  RC.spPubBg = opt => { if (S.st === 'run') return 'ja esta rodando'; S.st = 'run'; S.t0 = Date.now(); S.fase = 'Shopee: publicar'; (async () => { try { S.pub = await RC.spPub(opt); S.st = 'fim'; } catch (e) { S.st = 'erro ' + e.message; L('ERRO ' + e.message); } S.fase = 'fim'; try { await RC.save(); } catch (e) { } })(); return 'bg'; };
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

  // ---------------- EXCLUSAO DO VELHO ----------------
  // Dono (06/12/2026): "Se nao tiver vendas, nem visitas pode excluir nesse processo". A lib confere isso NA HORA e so exclui com o
  // novo ativo. A lista do dia (RC.pendTxt()) e mostrada ao dono antes de excluir (exclusao e definitiva).
  // pendentes: ML = novo no ar e velho PAUSADO; Shopee = novo no ar (titulo novo) e velho ainda ATIVO
  const pendAll = () => Object.values((RC.st && RC.st.items) || {}).filter(I => !I.del && !I.err && !I.keep && ((I.pl === 'ML' && I.paused && I.newItem) || (I.pl === 'SP' && I.newItem)));
  RC.pend = () => pendAll().filter(I => !held(I));     // o que entra na lista de exclusao (lojas em espera ficam fora)
  RC.held = () => Object.values((RC.st && RC.st.items) || {}).filter(I => held(I) && I.wait && I.newId && !I.newItem && !I.err && !I.del);   // rascunhos parados nas lojas em espera
  RC.pendTxt = () => RC.pend().map(I => [I.pl === 'ML' ? 'ML' : 'Shopee', RC.ML.concat(RC.SP).find(a => a[1] === I.shopId)[2], I.sku, I.item, I.t, I.pl === 'ML' ? 'novo no ar ' + I.newItem + ' (velho pausado)' : 'novo no ar ' + I.newItem + ' com titulo novo: ' + I.t2 + ' (velho ainda ativo)'].join(' | ')).join('\n');
  // velho da Shopee ja saiu? Depois de excluido o edit responde code 0 com dados VAZIOS (visto em 06/12). Erro de rede NAO conta como 'saiu'.
  const spGone = async I => { let empty = 0; for (let t = 0; t < 3; t++) { let e = null; try { e = sess(await G.xEdit('SP', I.oldId)); } catch (x) { if (/SESSAO/.test(x.message)) throw x; await sleep(4000); continue; } const a = (e && e.raw) || {}; if (e && e.code === 0 && (a.itemId || a.id || a.idStr || a.name)) return a.state === 'deleted' || /delete/i.test(String(a.productStatus || '')); if (e && e.code === 0) { if (++empty >= 2) return true; await sleep(1500); continue; } return false; } return false; };
  const mlGone = async I => !upOf(await editML(I.oldId), I.oldId);
  RC.del = async items => {
    await RC.load(); const out = { ok: 0, err: [], ficou: [] };
    const Lx = items.map(it => RC.st.items[String(it)]).filter(I => I && RC.pend().includes(I));
    for (const it of items) if (!Lx.includes(RC.st.items[String(it)])) out.err.push(it + ' nao esta na lista de pendentes');
    // conferencia do "sem venda e sem visita" na hora: ML pelo indice (visitas do sync do dia; o velho esta pausado desde entao); Shopee por sync
    const mlRow = {}; if (Lx.some(I => I.pl === 'ML')) for (const x of await RC.readML()) mlRow[String(x.itemId)] = x;
    const spL = Lx.filter(I => I.pl === 'SP'); if (spL.length) { await RC.syncSP(spL.map(I => ({ shopId: I.shopId, idStr: I.oldId })).concat(spL.map(I => ({ shopId: I.shopId, idStr: I.newId })))); await sleep(3000); }
    for (const I of Lx) {
      const it = I.item; let r;
      try {
      if (I.pl === 'ML') {
        if (await mlGone(I)) { I.del = 'ja tinha saido ' + day(); out.ok++; await RC.save(); continue; }
        const ub = upOf(await editML(I.newId), I.newId);
        if (!ub || ub.itemList[0].productStatus !== 'active') { out.err.push(it + ' novo nao esta ativo: velho fica'); continue; }
        const x = mlRow[it];
        if (!x) { out.err.push(it + ' velho nao lido no indice: fica'); continue; }
        if (num(x.visit) !== 0 || num(x.soldQuantity) !== 0 || num(x.questionCount) !== 0) { I.keep = 'velho com ' + num(x.visit) + ' visita(s), ' + num(x.soldQuantity) + ' venda(s), ' + num(x.questionCount) + ' pergunta(s) em ' + day() + ': NAO excluido (esta pausado; o dono decide)'; out.ficou.push(it + ' ' + I.keep); await RC.save(); continue; }
        r = await post1('/api/mercado/product/one-delete', { productId: I.oldId, isOnline: 1 });
      } else {
        if (await spGone(I)) r = { code: 0 };
        else {
          const a = await spEdit(I.oldId), b = await spEdit(I.newId);
          if (!(b.itemId && b.productStatus === 'NORMAL')) { out.err.push(it + ' novo nao esta NORMAL: velho fica'); continue; }
          if (!a.itemId) { out.err.push(it + ' velho nao lido: fica'); continue; }
          if (num(a.views) !== 0 || num(a.sales) !== 0 || num(a.likes) !== 0) { I.keep = 'velho com ' + num(a.views) + ' visita(s), ' + num(a.sales) + ' venda(s), ' + num(a.likes) + ' curtida(s) em ' + day() + ': NAO excluido (segue ativo ao lado do novo)'; out.ficou.push(it + ' ' + I.keep); await RC.save(); continue; }
          r = await post1('/api/shopee/product/batch-delete', { ids: I.oldId, isOnline: 1 });
          if (r.code === 0 && typeof r.data === 'string') { const pm = await proc(r.data, 3 * 60e3); const f = (pm && pm.data && pm.data.failList) || []; if (f.length) r = { code: -5, msg: JSON.stringify(f).slice(0, 120) }; }
          if (r.code === 0) { await sleep(2500); if (!(await spGone(I))) r = { code: -6, msg: 'excluir respondeu ok mas o velho ainda aparece' }; }
        }
      }
      if (r.code === 0) { I.del = new Date().toISOString(); I.step = 'velho excluido'; out.ok++; await RC.save(); }
      else { out.err.push(it + ' ' + JSON.stringify(r).slice(0, 120)); if (r.code === 10001 || /verif|risk|codigo/i.test(JSON.stringify(r))) { out.parou = 'O UpSeller pediu codigo de verificacao por e-mail: PARAR. O dono exclui pela tela (a rotina marca sozinha no dia seguinte)'; await RC.save(); break; } }
      } catch (e) { if (/SESSAO/.test(e.message)) { out.parou = e.message; break; } out.err.push(it + ' exc ' + e.message); }
      await RC.save(); await sleep(1500);
    }
    await RC.save(); return out;
  };
  RC.delBg = items => { if (S.st === 'run') return 'ja esta rodando'; S.st = 'run'; S.t0 = Date.now(); S.fase = 'excluindo os velhos'; (async () => { try { S.del = await RC.del(items); S.st = 'fim'; } catch (e) { S.st = 'erro ' + e.message; L('ERRO ' + e.message); } S.fase = 'fim'; })(); return 'bg'; };
  // todo dia, antes de tudo: velho que o dono excluiu pela tela sai da lista
  RC.sweep = async () => {
    let ml = 0, sp = 0;
    for (const I of RC.pend()) {
      try {
        if (I.pl === 'ML' && await mlGone(I)) { I.del = 'excluido fora da rotina ' + day(); ml++; }
        if (I.pl === 'SP' && await spGone(I)) { I.del = 'excluido fora da rotina ' + day(); sp++; }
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

  // RETOMADA: item que ficou no meio do caminho porque a rodada caiu (aba fechada, Chrome fora do ar). ML: o velho pode ter ficado
  // PAUSADO sem o novo no ar -> RC.mlOne continua do passo gravado (se nao publicar, reativa o velho). Shopee: rascunho sem conferencia.
  RC.resume = async () => {
    const out = { ml: 0, sp: 0, erro: 0 }; const Lx = Object.values(RC.st.items).filter(I => !I.err && !I.del && !I.newItem && !I.keep);
    const mlL = Lx.filter(I => I.pl === 'ML');
    for (const I of mlL) { try { const R = await RC.mlOne({ itemId: I.item, shopId: I.shopId }); if (R.newItem) out.ml++; else out.erro++; } catch (e) { if (/SESSAO/.test(e.message)) throw e; out.erro++; } }
    const doneML = mlL.filter(I => I.newItem); if (doneML.length) { await RC.compatLive(doneML); await RC.discML(doneML); await RC.mapAll('mercado', doneML); }
    for (const I of Lx.filter(I => I.pl === 'SP' && !held(I) && !I.wait)) { try { const R = await RC.spOne({ itemId: I.item, shopId: I.shopId }); if (R.wait && !R.err) out.sp++; else out.erro++; } catch (e) { if (/SESSAO/.test(e.message)) throw e; out.erro++; } }
    await RC.save(); return out;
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
    if (!opt.dry) { S.fase = 'retomando itens que ficaram no meio'; run.retomados = await RC.resume(); }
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
        for (const [k, id] of RC.SP) {
          if (RC.HOLD[k]) continue;
          // teto por loja: rascunhos sem publicar + velhos esperando a exclusao + criados hoje
          const busy = RC.spWait().filter(I => I.shopId === id).length + RC.pend().filter(I => I.pl === 'SP' && I.shopId === id).length + Object.values(RC.st.items).filter(I => I.pl === 'SP' && I.shopId === id && I.day === day() && I.del).length;
          const room = Math.max(0, RC.CAP_SP - busy); run.sp[k].vaga = room; const Lx = (P2[id] || []).filter(x => synced.has(String(x.itemId))).slice(0, room); let i = 0;
          for (const x of Lx) { S.fase = 'Shopee ' + k + ' ' + (++i) + '/' + Lx.length; const I = await RC.spOne(x); if (I.wait && !I.err) run.sp[k].prontos++; if (I.err) run.sp[k].erros++; }
        }
        if (RC.spWait().length) { S.fase = 'Shopee: titulos novos'; await RC.spPlan(); }
        for (const [k, id] of RC.SP) if (!RC.HOLD[k]) { const W = RC.spWait().filter(I => I.shopId === id); run.sp[k].comTitulo = W.filter(I => I.t2).length; run.sp[k].semTitulo = W.filter(I => !I.t2).length; }
      }
    }
    run.pend = RC.pend().length; RC.st.runs.push(run); if (RC.st.runs.length > 90) RC.st.runs.shift(); await RC.save(); S.fase = 'fim';
  };
  // relatorio curto (portugues) para o dono
  RC.txt = () => {
    const r = RC.cur || {}; const out = ['Recriacao diaria ' + (r.day || day()) + (r.dry ? ' (so leitura)' : '')];
    for (const [k, , n] of RC.ML) if (r.ml && r.ml[k]) out.push('ML ' + n + ': ' + r.ml[k].cand + ' candidatos, ' + r.ml[k].feitos + ' recriados, ' + r.ml[k].erros + ' erros');
    for (const [k, , n] of RC.SP) if (r.sp && r.sp[k]) out.push(r.sp[k].espera ? 'Shopee ' + n + ': EM ESPERA (' + r.sp[k].espera + ') - ' + r.sp[k].antes + ' na fila, nada sincronizado nem criado' : 'Shopee ' + n + ': ' + r.sp[k].antes + ' na fila (mais de 60 dias, 0/0), ' + r.sp[k].cand + ' confirmados hoje, ' + r.sp[k].prontos + ' rascunhos novos, ' + r.sp[k].erros + ' erros' + (r.sp[k].vaga === 0 ? ' (sem vaga: teto de ' + RC.CAP_SP + ' entre rascunhos e velhos esperando a exclusao)' : '') + (r.sp[k].comTitulo || r.sp[k].semTitulo ? '; para publicar: ' + (r.sp[k].comTitulo || 0) + ' com titulo novo' + (r.sp[k].semTitulo ? ', ' + r.sp[k].semTitulo + ' SEM titulo (escrever a mao)' : '') : ''));
    const today = Object.values((RC.st && RC.st.items) || {}).filter(I => I.day === (r.day || day()));
    for (const I of today.filter(I => I.err)) out.push('ERRO ' + I.pl + ' ' + I.shop + ' ' + I.sku + ' ' + I.item + ': ' + I.step);
    const ml = today.filter(I => I.pl === 'ML' && I.newItem);
    if (ml.length) out.push('ML hoje: compat ' + ml.filter(I => !I.veh.length || I.vok).length + '/' + ml.length + ', desconto ' + ml.filter(I => /^ok/.test(I.dset || '')).length + ', mapa ' + ml.filter(I => I.mapOk).length + '/' + ml.length);
    const sp = Object.values((RC.st && RC.st.items) || {}).filter(I => I.pl === 'SP' && I.pubDay === (r.day || day()));
    if (sp.length) out.push('Shopee publicados hoje com titulo novo: ' + sp.length + ' (promocao ' + sp.filter(I => /^ok/.test(I.pset || '')).length + ', mapa ' + sp.filter(I => I.mapOk).length + ', sem video ' + sp.filter(I => I.video).length + ')');
    const wt = RC.spWait(); if (wt.length) out.push('Shopee: ' + wt.length + ' rascunhos esperando (' + wt.filter(I => I.t2).length + ' com titulo novo: ler RC.spTxt() e publicar com RC.spPubBg(); ' + wt.filter(I => !I.t2).length + ' sem titulo)');
    if (r.sweep && (r.sweep.ml || r.sweep.sp)) out.push('Excluidos pela tela desde ontem: ML ' + r.sweep.ml + ', Shopee ' + r.sweep.sp);
    if (r.retomados && (r.retomados.ml || r.retomados.sp || r.retomados.erro)) out.push('Retomados de rodada que caiu no meio: ML ' + r.retomados.ml + ', Shopee ' + r.retomados.sp + ' rascunhos, ' + r.retomados.erro + ' com erro');
    if (r.pilot) out.push('Piloto: recriados ' + r.pilot.recriados.visitas + ' visitas (' + r.pilot.recriados.comVisita + ' com visita, ' + r.pilot.recriados.vendas + ' vendas) x controles ' + r.pilot.controles.visitas + ' visitas (' + r.pilot.controles.comVisita + ' com visita, ' + r.pilot.controles.vendas + ' vendas)');
    const pe = RC.pend(); out.push('Velhos para excluir (lista do dia, RC.pendTxt()): ' + pe.length + ' (ML ' + pe.filter(I => I.pl === 'ML').length + ' com o novo no ar e o velho pausado; Shopee ' + pe.filter(I => I.pl === 'SP').length + ' com o novo no ar e o velho ainda ativo)');
    const kp = Object.values((RC.st && RC.st.items) || {}).filter(I => I.keep && !I.del); if (kp.length) out.push('Velhos que NAO saem (ganharam visita / venda): ' + kp.map(I => I.item).join(', '));
    const he = RC.held(); if (he.length) out.push('Lojas em espera (Shopee): ' + he.length + ' copias em rascunho paradas; os velhos seguem ativos e NAO entram na lista de exclusao');
    return out.join('\n');
  };
  RC.loaded = 'recria_lib ' + RC.VER;
})();
'recria_lib ok';
