// robo/enc_fix.js - CORRIGE O ENCAIXE DE UMA FAMILIA DE SKU EM TODAS AS LOJAS (README 186)
// Dono, 05/12/2026: "Corrija o sss303ns para SSS303NS-XH3 para Xenon E MH3 para Led o encaixe esta como H8 e ele usa H3" +
//   "Veja o encaixe na descricao e corrija TMB". Vale para qualquer familia: base + encaixe errado -> encaixe certo.
// O que faz: SKU <base>-M<de> -> <base>-M<para> (idem -X, -L); troca "<de>" por "<para>" no TITULO e na DESCRICAO de toda a familia
//   (base, Led e Xenon) no Mercado Livre, Shopee e TikTok. Magalu fica fora (dono: "Magalu esquece por enquanto").
// Uso (aba PROPRIA do UpSeller, depois de gerson_lib + await __G.boot() + G3 (__dayBoot) + await (0,eval)(await __G.idb.get('G3_BOOT2'))):
//   (0,eval)(await (await fetch('https://raw.githubusercontent.com/spyfer2-ux/upsellerREGRAS/main/robo/enc_fix.js')).text());
//   await EF.init({ base: 'SSS303NS', from: 'H8', to: 'H3', cars: 'frontier|xterra' });   // le tudo (G3.pullAud) e monta o plano -> EF.planTxt()
//   EF.go();                 // segundo plano; acompanhar EF.S.st / EF.S.fase / EF.S.log; no fim EF.S.st = 'fim'
//   await EF.verify();       // sync + releitura: o que ainda sobrou com o encaixe antigo (EF.txt())
// Ordem (UMA coisa por vez - Shopee em lote junto com o editor do ML trava a aba, README 87.4):
//   1) SKU do ML (batch-online-sku)  2) SKU do TikTok (batch-online-sku)  3) Shopee: titulo + descricao + SKU + Part Number (Editar em Massa)
//   4) TikTok: titulo + descricao (product/add op 2)  5) ML: titulo + descricao (editor em iframe, F.mlSave2)  6) sync
// Estado no IndexedDB: FX_ENC_<base> (retoma de onde parou; chamar EF.init de novo e EF.go()).
// ATENCAO (06/12/2026): a aba criada pelo Claude e fechada pouco depois que o turno termina - o lote so anda enquanto o turno esta vivo
//   (conferir a cada 1 a 10 min; um "sleep" no Bash segura o turno). Nunca rodar a Shopee junto com outra fase.
(function () {
  const G = window.G3, GG = window.__G, F = G && G.FIX;
  if (!G || !GG || !F || !F.mlSave2 || !F.tkSaveApi || !F.tkBuild) throw new Error('EF: carregar gerson_lib (__G.boot), G3 (__dayBoot) e o G3_BOOT2 antes');
  const EF = window.EF = { S: { st: 'idle', fase: '', log: [] }, stop: false };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const L = s => { EF.S.log.push(new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 19) + ' ' + s); if (EF.S.log.length > 400) EF.S.log.splice(0, 100); };
  const sess = r => { if (r && (r.code === 2001 || /validated\.failed/.test(String(r.msg)))) throw new Error('SESSAO DO UPSELLER CAIU (2001)'); return r; };
  const post = async (u, b) => sess(await GG.post(u, b));
  const pj = async (u, b) => sess(await G.pj(u, b));
  const get = async u => sess(await G.get(u));
  const num = x => Number(x) || 0;
  const proc = async (key, maxMs) => {
    const t0 = Date.now(); let last = null, seen = 0, zero = 0;
    while (Date.now() - t0 < (maxMs || 180000)) {
      await sleep(5000); let j = null;
      try { j = await G.get('/api/check-process?uuid=' + encodeURIComponent(key)); } catch (e) { continue; }
      const pm = j && j.data && j.data.processMsg; if (!pm) { if (seen || ++zero > 4) return last; continue; }
      last = pm; const n = num(pm.num), t = num(pm.totalNum);
      if (t > 0) seen = 1; else zero++;
      if (t > 0 && n >= t) return pm; if ((seen && t === 0) || zero > 6) return pm;
    }
    return last;
  };
  // espera do Editar em Massa da Shopee com setTimeout: o __G.waitTask usa sleepF (fetch em laco, ~5 requisicoes por segundo) e isso
  //   derruba a extensao do Chrome ("failed in the extension") no meio do lote - visto 2 vezes em 06/12
  const waitTask = async (key, n) => {
    let seen = false, last = null; const t0 = Date.now();
    while (Date.now() - t0 < Math.max(60000, n * 9000)) {
      await sleep(5000); let cp = null; try { cp = await G.get('/api/check-process?uuid=' + encodeURIComponent(key)); } catch (e) { continue; }
      const pm = cp && cp.data && cp.data.processMsg;
      if (pm && pm.totalNum > 0) { seen = true; last = pm; if (pm.num >= pm.totalNum) return { state: 'done', pm }; }
      else if (seen) return { state: 'expired', pm: last };
      else if (Date.now() - t0 > 30000) return { state: 'dropped' };
    }
    return { state: seen ? 'timeout' : 'dropped', pm: last };
  };
  const shopId = (pl, shop) => { if (/^\d+$/.test(String(shop))) return String(shop); const s = (G.SHOPS || []).find(a => a.k === shop && (!a.pl || a.pl === pl)) || (G.SHOPS || []).find(a => a.k === shop); return s ? String(s.id) : ''; };
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  EF.load = async () => { let s = await GG.idb.get(EF.key); if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { s = null; } } EF.st = s || { v: 1, cfg: EF.cfg, mlSku: {}, tkSku: {}, sp: { done: {}, fail: {} }, tk: { done: {}, fail: {} }, ml: { done: {}, fail: {} }, fases: {} }; return EF.st; };
  EF.save = () => GG.idb.set(EF.key, EF.st);

  EF.init = async cfg => {
    EF.cfg = cfg; EF.key = 'FX_ENC_' + cfg.base; await EF.load();
    const m = String(cfg.from).match(/^(HB|H)(\d+)$/); if (!m) throw new Error('encaixe de origem invalido');
    const reG = new RegExp('\\b' + m[1] + '\\s?' + m[2] + '\\b', 'gi'), reT = new RegExp('\\b' + m[1] + '\\s?' + m[2] + '\\b', 'i');
    // o SKU antigo escrito no texto ("Codigo do Produto: SSS303NS-MH8") tambem muda; "\\bH8\\b" sozinho nao pega o H8 colado no M/X
    const reSkuG = new RegExp('(' + esc(cfg.base) + '-[MXLU])' + cfg.from + '\\b', 'gi'), reSkuT = new RegExp(esc(cfg.base) + '-[MXLU]' + cfg.from + '\\b', 'i');
    EF.fix = s => String(s == null ? '' : s).replace(reSkuG, (m0, a) => a.toUpperCase() + cfg.to).replace(reG, cfg.to);
    EF.hasEnc = s => reT.test(String(s || '')) || reSkuT.test(String(s || ''));
    const skuRe = new RegExp('^' + esc(cfg.base) + '-([MXLU])' + cfg.from + '$', 'i'), famRe = new RegExp('^' + esc(cfg.base) + '-[MXLU](HB|H)\\d+$', 'i');
    EF.newSku = sku => { const k = String(sku || '').trim().match(skuRe); return k ? cfg.base + '-' + k[1].toUpperCase() + cfg.to : ''; };
    EF.inFam = sku => { const s = String(sku || '').trim(); return s.toUpperCase() === cfg.base.toUpperCase() || famRe.test(s); };
    EF.S.fase = 'lendo todos os anuncios'; const all = await G.pullAud(); EF.nAll = all.length;
    const mk = x => ({ pl: x.pl, shop: x.shop, shopId: shopId(x.pl, x.shop), sku: String(x.sku || '').trim(), t: x.t, d: x.d, id: String(x.id), item: String(x.item || ''), st: x.st, ns: EF.newSku(x.sku), tH: EF.hasEnc(x.t), dH: EF.hasEnc(x.d) });
    EF.rows = all.filter(x => EF.inFam(x.sku)).map(mk);
    // sem SKU no indice e com o carro da familia no titulo (cfg.cars = regex): TikTok com variacao guarda o SKU na variacao -> ler o edit;
    //   ML e Shopee sem SKU ficam so na lista EF.noSku (nao mexo sem SKU)
    const cars = cfg.cars ? new RegExp(cfg.cars, 'i') : null; EF.noSku = [];
    const cand = cars ? all.filter(x => !String(x.sku || '').trim() && cars.test(String(x.t || ''))).map(mk) : [];
    // TikTok: o SKU pode estar na variacao (anuncio com 1 variacao "default")
    const tk = EF.rows.filter(x => x.pl === 'TK').concat(cand.filter(x => x.pl === 'TK')); let i = 0;
    for (const x of tk) { EF.S.fase = 'lendo TikTok ' + (++i) + '/' + tk.length; try { const e = await get('/api/tiktok/product/edit?id=' + x.id); const d = e.data || {}; x.hv = d.hasVariation ? 1 : 0; x.vn = (d.variationList || []).length; const vs = ((d.variationList || [])[0] || {}).variationSku; if (x.hv && vs) { x.skuVar = String(vs).trim(); x.ns = EF.newSku(x.skuVar) || x.ns; } } catch (e) { if (/SESSAO/.test(e.message)) throw e; x.hv = 0; } await sleep(150); }
    for (const x of cand) { if (x.pl === 'TK' && x.skuVar && EF.inFam(x.skuVar)) { x.sku = x.skuVar; EF.rows.push(x); } else EF.noSku.push(x.pl + ' ' + x.shop + ' ' + x.item + ' ' + String(x.t).slice(0, 70)); }
    EF.S.fase = 'plano pronto'; return EF.planTxt();
  };
  EF.planTxt = () => {
    const g = {}; for (const x of EF.rows) { const k = x.pl + ' ' + x.shop; g[k] = g[k] || { n: 0, sku: 0, tit: 0, desc: 0 }; g[k].n++; if (x.ns) g[k].sku++; if (x.tH) g[k].tit++; if (x.dH) g[k].desc++; }
    return ['PLANO ' + EF.cfg.base + ': ' + EF.cfg.from + ' -> ' + EF.cfg.to + ' | ' + EF.rows.length + ' anuncios da familia (de ' + EF.nAll + ' lidos)'].concat(Object.keys(g).sort().map(k => k + ': ' + g[k].n + ' anuncios | SKU a trocar ' + g[k].sku + ' | titulo com ' + EF.cfg.from + ' ' + g[k].tit + ' | descricao com ' + EF.cfg.from + ' ' + g[k].desc)).concat((EF.noSku || []).length ? ['SEM SKU com o carro no titulo (nao mexo): ' + EF.noSku.length + ' - ' + EF.noSku.slice(0, 8).join(' ; ')] : []).join('\n');
  };

  // ---------- SKU em massa (ML e TikTok) ----------
  EF.skuBatch = async pl => {
    const url = pl === 'ML' ? '/api/mercado/user-product/batch-online-sku' : '/api/tiktok/product/batch-online-sku', K = pl === 'ML' ? 'mlSku' : 'tkSku';
    const groups = {}; for (const x of EF.rows) { if (x.pl !== pl || !x.ns || EF.st[K][x.id]) continue; const k = x.shop + '|' + (x.skuVar || x.sku) + '|' + (x.hv ? 1 : 0); (groups[k] = groups[k] || []).push(x); }
    for (const k of Object.keys(groups)) {
      const Lx = groups[k], old = Lx[0].skuVar || Lx[0].sku, ns = Lx[0].ns, hv = Lx[0].hv ? 1 : 0;
      for (let i = 0; i < Lx.length; i += 50) {
        if (EF.stop) return; const part = Lx.slice(i, i + 50); EF.S.fase = pl + ' SKU ' + k + ' ' + (i + part.length) + '/' + Lx.length;
        const r = await pj(url, { type: 1, startNumber: '', isVariantSku: hv, prefixType: 0, suffixType: 0, idList: part.map(x => x.id), oldReplaceStr: old, newReplaceStr: ns });
        if (r.code !== 0) { L(pl + ' sku ' + k + ' ERRO ' + JSON.stringify(r).slice(0, 140)); continue; }
        const pm = typeof r.data === 'string' ? await proc(r.data, 5 * 60e3) : null;
        for (const x of part) EF.st[K][x.id] = ns;
        L(pl + ' sku ' + k + ' -> ' + ns + ' ' + part.length + ' enviados' + (pm ? ' (' + num(pm.successNum) + ' ok / ' + num(pm.failNum) + ' falha)' : '')); await EF.save(); await sleep(1500);
      }
    }
  };
  EF.sync = async (pl, ids) => {
    const url = pl === 'ML' ? '/api/mercado/product/sync' : pl === 'SP' ? '/api/shopee/product/sync' : '/api/tiktok/product/sync';
    for (let i = 0; i < ids.length; i += 100) { const r = await post(url, { ids: ids.slice(i, i + 100).join(',') }); if (r.code === 0 && typeof r.data === 'string') await proc(r.data, 6 * 60e3); await sleep(1500); }
  };

  // ---------- SHOPEE: titulo + descricao + SKU (Part Number vai junto) pelo Editar em Massa ----------
  EF.runSP = async (chunk = 20) => {
    const S = EF.st.sp; const want = EF.rows.filter(x => x.pl === 'SP' && !S.done[x.id]); const byShop = {}; for (const x of want) (byShop[x.shop] = byShop[x.shop] || []).push(x);
    for (const sh of Object.keys(byShop)) {
      const ids = byShop[sh].map(x => x.id);
      for (let k = 0; k < ids.length && !EF.stop; k += chunk) {
        const part = ids.slice(k, k + chunk); EF.S.fase = 'Shopee ' + sh + ' ' + (k + part.length) + '/' + ids.length;
        const r = await pj('/api/shopee/product/batch-edit-index', part); const items = [];
        for (const p of (r.data || [])) {
          const id = String(p.idStr); if (p.hasVariation && (p.variations || []).length) { S.fail[id] = 'tem variacao - nao mexi'; continue; }
          const R = { newTitle: EF.fix(p.name), newDesc: EF.fix(p.description), newSku: EF.newSku(p.itemSku) || '' };
          if (!GG.needsSave(p, R)) { S.done[id] = 'igual'; continue; }
          items.push(GG.buildSaveItem(p, R));
        }
        if (!items.length) { await EF.save(); continue; }
        let sv = null, w = null;
        for (let tr = 0; tr < 4; tr++) { sv = await GG.saveBatch(items); sess(sv); if (sv.code !== 0) break; w = await waitTask(sv.data, items.length); if (w.state !== 'dropped') break; L('Shopee lote descartado, esperando 60 s'); await sleep(60000); }
        if (!sv || sv.code !== 0 || !w || w.state === 'dropped') { L('Shopee save ' + JSON.stringify(sv).slice(0, 120) + ' ' + (w ? w.state : '')); for (const it of items) S.fail[it.id] = 'save ' + (w ? w.state : (sv && sv.code)); await EF.save(); continue; }
        const pm = w.pm || {}; const fl = ((pm.data || {}).failList || []).concat((pm.data || {}).duplicateList || []); const bad = {}; for (const f of fl) bad[String(f.id)] = JSON.stringify(f).slice(0, 150);
        for (const it of items) { if (bad[String(it.id)]) S.fail[it.id] = bad[String(it.id)]; else { S.done[it.id] = w.state; delete S.fail[it.id]; } }
        L('Shopee ' + sh + ' lote ' + items.length + ' ' + w.state + ' falhas ' + fl.length); await EF.save();
      }
    }
  };

  // ---------- TIKTOK: titulo + descricao (HTML) ----------
  EF.runTK = async () => {
    const S = EF.st.tk; const q = EF.rows.filter(x => x.pl === 'TK' && !S.done[x.id]); let n = 0;
    for (const x of q) {
      if (EF.stop) break; let r = null;
      if (x.st !== 'active') { S.fail[x.id] = 'status ' + x.st + ' - texto nao mexido'; n++; continue; }
      try {
        const b = await F.tkBuild(x.id, {}); if (!b) r = { err: 'edit vazio' };
        else { const t0 = String(b.d.itemTitle || ''), d0 = String(b.d.description || ''); const nt = EF.fix(t0), nd = EF.fix(d0); const ch = { title: nt !== t0 ? nt : undefined, desc: nd !== d0 ? nd : null };
          if (!ch.title && ch.desc == null) r = { ok: true, same: 1 }; else r = await F.tkSaveApi({ id: x.id }, ch); }
      } catch (e) { if (/SESSAO/.test(e.message)) throw e; r = { err: 'exc ' + e.message }; }
      if (r.ok) { S.done[x.id] = r.same ? 'igual' : 1; delete S.fail[x.id]; } else S.fail[x.id] = String(r.err || '').slice(0, 160);
      n++; if (n % 5 === 0) await EF.save(); EF.S.fase = 'TikTok texto ' + n + '/' + q.length + ' (ok ' + Object.keys(S.done).length + ', falha ' + Object.keys(S.fail).length + ')'; await sleep(800);
    }
    await EF.save();
  };

  // ---------- MERCADO LIVRE: titulo (familyName) + descricao pelo editor em iframe ----------
  EF.runML = async () => {
    const S = EF.st.ml; const q = EF.rows.filter(x => x.pl === 'ML' && !S.done[x.id]); let n = 0;
    for (const x of q) {
      if (EF.stop) break; let r = null, note = '';
      try {
        const e = await get('/api/mercado/user-product/edit?id=' + x.id + '&dataType=2'); const d = e.data;
        if (!d) r = { err: 'edit vazio' };
        else {
          // a descricao do ML fica em userProductList[i].itemList[0].description (NAO existe data.itemList - erro da 1a rodada de 06/12)
          const ups = d.userProductList || []; const u = ups.find(z => String(z.idStr || z.id) === x.id) || ups[0] || {};
          const fam = String(d.familyName || ''), desc = String(((u.itemList || [])[0] || {}).description || ''); const nt = EF.fix(fam), nd = EF.fix(desc);
          const ch = { title: nt !== fam ? nt : undefined, desc: nd !== desc ? nd : null };
          if (!desc) r = { err: 'descricao vazia no edit - nao mexi' };
          else if (!ch.title && ch.desc == null) r = { ok: true, same: 1 };
          else {
            const tryIt = async c => { let rr = null; for (let t = 0; t < 2; t++) { try { rr = await F.mlSave2({ id: x.id }, c); } catch (er) { rr = { err: 'exc ' + er.message }; } if (rr.ok) break; const f = document.getElementById('g3ed'); if (f) f.remove(); await sleep(1500); } return rr; };
            r = await tryIt(ch);
            if (!r.ok && ch.title && ch.desc != null) { const r2 = await tryIt({ title: undefined, desc: ch.desc }); if (r2.ok) { note = 'so a descricao (titulo recusado: ' + String(r.err || '').slice(0, 60) + ')'; r = r2; } }
            else if (!r.ok && ch.title && ch.desc == null) note = 'titulo recusado';
          }
        }
      } catch (e) { if (/SESSAO/.test(e.message)) throw e; r = { err: 'exc ' + e.message }; }
      if (r.ok) { S.done[x.id] = r.same ? 'igual' : (note || 1); delete S.fail[x.id]; } else S.fail[x.id] = String(r.err || '').slice(0, 160);
      n++; if (n % 5 === 0) await EF.save(); EF.S.fase = 'ML texto ' + n + '/' + q.length + ' (ok ' + Object.keys(S.done).length + ', falha ' + Object.keys(S.fail).length + ')';
      if (n % 20 === 0) { const f = document.getElementById('g3ed'); if (f) { f.src = 'about:blank'; await sleep(300); f.remove(); } }
    }
    await EF.save();
  };

  EF.go = opt => {
    if (EF.S.st === 'run') return 'ja esta rodando'; opt = opt || {}; EF.S.st = 'run'; EF.stop = false; EF.S.t0 = Date.now();
    (async () => {
      try {
        const ph = EF.st.fases; const ids = pl => EF.rows.filter(x => x.pl === pl).map(x => x.id);
        if (!ph.mlSku) { await EF.skuBatch('ML'); EF.S.fase = 'ML: sync'; await EF.sync('ML', ids('ML')); ph.mlSku = 1; await EF.save(); }
        if (!ph.tkSku) { await EF.skuBatch('TK'); EF.S.fase = 'TikTok: sync'; await EF.sync('TK', ids('TK')); ph.tkSku = 1; await EF.save(); }
        if (!ph.sp && opt.sp !== false) { await EF.runSP(); if (!EF.stop) { EF.S.fase = 'Shopee: sync'; await EF.sync('SP', ids('SP')); ph.sp = 1; await EF.save(); } }
        if (!ph.tk && opt.tk !== false && !EF.stop) { await EF.runTK(); if (!EF.stop) { ph.tk = 1; await EF.save(); } }
        if (!ph.ml && opt.ml !== false && !EF.stop) { await EF.runML(); if (!EF.stop) { EF.S.fase = 'ML: sync final'; await EF.sync('ML', ids('ML')); ph.ml = 1; await EF.save(); } }
        EF.S.st = EF.stop ? 'parado' : 'fim'; EF.S.fase = EF.S.st;
      } catch (e) { EF.S.st = 'erro ' + e.message; L('ERRO ' + e.message); }
      EF.S.min = Math.round((Date.now() - EF.S.t0) / 60000); try { await EF.save(); } catch (e) { }
    })();
    return 'bg';
  };

  // releitura: o que ainda tem o encaixe antigo (rodar alguns minutos depois do fim; o ML demora para refletir o titulo no index)
  EF.verify = async () => {
    const all = await G.pullAud(); const idset = {}; for (const x of EF.rows) idset[x.pl + '|' + x.id] = x; const out = {};
    for (const y of all) { const x = idset[y.pl + '|' + String(y.id)]; if (!x) continue; const k = y.pl + ' ' + y.shop; out[k] = out[k] || { n: 0, skuVelho: 0, titulo: 0, desc: 0 }; out[k].n++; if (x.ns && String(y.sku).trim() !== x.ns && !(x.hv && !String(y.sku).trim())) out[k].skuVelho++; if (EF.hasEnc(y.t)) out[k].titulo++; if (EF.hasEnc(y.d)) out[k].desc++; }
    EF.ver = out; return out;
  };
  EF.txt = () => {
    const c = o => Object.keys(o || {}).length; const s = EF.st || {}; const out = ['ENCAIXE ' + EF.cfg.base + ' ' + EF.cfg.from + ' -> ' + EF.cfg.to + ' - ' + EF.S.st + ' (' + EF.S.fase + ')'];
    out.push('SKU: ML ' + c(s.mlSku) + ' | TikTok ' + c(s.tkSku)); out.push('Shopee (titulo+descricao+SKU): ok ' + c(s.sp.done) + ' | falha ' + c(s.sp.fail));
    out.push('TikTok (titulo+descricao): ok ' + c(s.tk.done) + ' | falha ' + c(s.tk.fail)); out.push('ML (titulo+descricao): ok ' + c(s.ml.done) + ' | falha ' + c(s.ml.fail));
    const fails = []; for (const k of ['sp', 'tk', 'ml']) { const g = {}; for (const v of Object.values(s[k].fail)) { const m = String(v).slice(0, 70); g[m] = (g[m] || 0) + 1; } for (const m of Object.keys(g)) fails.push(k.toUpperCase() + ' ' + g[m] + 'x ' + m); }
    if (fails.length) out.push('FALHAS: ' + fails.slice(0, 12).join(' | '));
    if (EF.ver) out.push('SOBROU (releitura): ' + Object.keys(EF.ver).sort().map(k => k + ' sku ' + EF.ver[k].skuVelho + ' tit ' + EF.ver[k].titulo + ' desc ' + EF.ver[k].desc + ' de ' + EF.ver[k].n).join(' | '));
    out.push('log: ' + EF.S.log.slice(-6).join(' // ')); return out.join('\n');
  };
  return 'enc_fix ok';
})();
