// robo/capa_lib.js - TROCA DE FOTO (capa ou outra posicao) de todos os anuncios de um SKU por imagens do Banco de Midias.
// README 235 (29/12/2026, BFM489: capa as 16h33, fotos 2 e 3 as 18h07). Precisa de: wt.js, gerson_lib.js + __G.boot(), G3_DAYLIB + __dayBoot()
// (G3, G3.FIX), pv_lib.js (PV).
// Uso (aba propria do PC principal):
//   await CP.start({ sku: 'BFM489', key: 'FX_489_CAPA_2912', nome: 'BFM489' })                      // capa = imagem com esse NOME no banco
//   await CP.start({ sku: 'BFM489', key: 'FX_489_FOTOS23_2912', trocas: [{ pos: 1, id: '<id no banco>' }, { pos: 2, id: '...' }] })   // pos 0 = capa
//     (acha as imagens, le os anuncios nas 3 plataformas e guarda as fotos de antes; com a mesma key RETOMA o estado salvo)
//   CP.resumo()  /  await CP.antesIguais()                                         // contagem por loja / as fotos que vao sair sao as mesmas em todos?
//   await CP.spStore('SSS Shopee')  /  await CP.tkOne(id)  /  await CP.mlFam(fm, { so: [itemId] })   // 1 de teste por plataforma
//   CP.runBg({ sp: true, tk: true })  -> CP.S                                      // Shopee (uma loja por vez) e TikTok em segundo plano
//   CP.runBg({ ml: true, fase: 1, mlMax: 12 }) -> await CP.mlVerAll() -> CP.runBg({ ml: true, fase: 2, mlMax: 12 }) -> await CP.mlVerAll()
//   await CP.spVer(loja) / await CP.tkVer()                                        // sync + releitura: foto nova na posicao, contagem igual, estado igual
// O editor do ML vaza memoria (45 a 80 MB por abertura): no maximo 12 gravacoes por aba (mlMax), fechar a aba e seguir em outra (o estado fica no IndexedDB).
// Regras: so troca as posicoes pedidas; confere SKU, numero de fotos e que a foto atual de cada posicao e a do backup ANTES de enviar; nao mexe em preco,
// titulo, descricao nem promocao; pausado continua pausado.
// MERCADO LIVRE: o MESMO arquivo nao entra nos 2 anuncios da mesma familia (Classico + Premium) - o UpSeller responde sucesso e o 2o fica com a foto
// velha. Por isso 2 gravacoes: fase 1 = 1 anuncio com a imagem do banco; fase 2 = o irmao com o ENDERECO da foto nova que o 1o ja tem no ML.
// 31/12/2026 (README 238, SSS208HD): SEM O EDITOR. CP.mlBody(edit) monta o corpo do batch-update igual ao da tela (conferir antes com CP.mlConf(fm): captura o
// corpo do editor, bloqueia o envio e compara) e CP.mlDir(fm) grava os 2 anuncios da familia de uma vez: o Classico com a imagem A (troca.url) e o Premium
// com a imagem B (troca.url2 = a MESMA arte em outro arquivo). Trocar linha da descricao junto: st.desc = [{de, para}] (linha exata, 1 vez em cada anuncio).
// st.nao = [ids] fica fora. CP.runBg({ mlDir: true, mlShops, mlMax }) -> CP.mlVer2(shops).
window.CP = (() => {
  const G = window.G3, F = G.FIX, GL = window.__G;
  const CP = { VER: '2026-12-31a', S: { st: 'parado', log: [] }, st: null };
  const split = s => String(s || '').split('|').filter(Boolean);
  const pj = s => { if (Array.isArray(s)) return s; try { return JSON.parse(s || '[]') || []; } catch (e) { return []; } };
  const say = t => { CP.S.log.push(new Date().toTimeString().slice(0, 8) + ' ' + t); if (CP.S.log.length > 60) CP.S.log.shift(); };
  CP.save = async () => { await GL.idb.set(CP.st.key, CP.st); };
  CP.load = async (key) => { CP.st = await GL.idb.get(key); return CP.st ? Object.keys(CP.st.exec || {}).length : null; };
  // trocas do trabalho atual: [{ pos, url }] (estado antigo, so da capa, tinha so st.nova)
  const T = () => (CP.st.trocas && CP.st.trocas.length ? CP.st.trocas : [{ pos: 0, url: CP.st.nova }]);
  CP.trocas = T;

  // ---------- troca de linha da descricao (texto puro ou HTML do TikTok): a linha tem que existir 1 vez; {t, err}
  CP.descNova = (txt) => {
    const L = (CP.st && CP.st.desc) || []; let s = String(txt == null ? '' : txt); const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const cont = (x, y) => (x.match(new RegExp('(^|[\\n>])\\s*' + esc(y) + '\\s*(?=$|[\\n<])', 'g')) || []).length;
    if (L.length && L.every(r => cont(s, r.de) === 0 && cont(s, r.para) === 1)) return { t: s, ja: true };
    for (const r of L) { const n = cont(s, r.de); if (n !== 1) return { t: s, err: 'descricao: "' + r.de.slice(0, 30) + '" ' + n + 'x' }; s = s.replace(new RegExp('(^|[\\n>])(\\s*)' + esc(r.de) + '(\\s*)(?=$|[\\n<])'), (m, a, b, c) => a + b + r.para + c); }
    return { t: s };
  };
  const NAO = id => ((CP.st && CP.st.nao) || []).map(String).includes(String(id));

  // ---------- imagem do Banco de Midias: pelo nome exato (texto) ou pelo id ({ id })
  CP.midia = async (sel) => {
    const nome = typeof sel === 'string' ? sel : (sel.nome || ''); const mid = typeof sel === 'string' ? '' : String(sel.id || '');
    const all = [];
    for (let p = 1; p <= 30; p++) { const m = await PV.postJson('/api/media/space/resource/page', { pageNum: p, pageSize: 100, spaceCode: 'ListingImage' }); const pi = m.data && m.data.pageInfo; if (!pi) break; (pi.list || []).forEach(x => all.push(x)); if ((pi.list || []).length < 100) break; }
    const hit = all.filter(x => x.resourceType === 'file' && (mid ? String(x.id) === mid : String(x.name || '').trim().toLowerCase() === String(nome).trim().toLowerCase())).sort((a, b) => String(b.createTime).localeCompare(String(a.createTime)));
    return { n: hit.length, total: all.length, f: hit[0] || null };
  };

  // ---------- leitura dos anuncios do SKU (exato) nas 3 plataformas
  CP.scan = async (sku) => {
    const out = { ml: [], sp: [], tk: [] }; const P = PV.post;
    for (const ps of ['active', 'paused', 'under_review']) for (let p = 1; p <= 10; p++) {
      const d = await P('/api/mercado/user-product/index', { dataType: 2, hasCatalogProduct: 0, state: 'online', productState: ps, sortName: 3, sortValue: 0, pageNum: p, pageSize: 300, searchType: 5, searchValue: sku, vagueSearchType: 0 });
      if (d.code !== 0) throw new Error('ML index ' + ps + ': ' + d.msg);
      for (const it of d.data.list) if ((it.itemSku || '').trim() === sku) out.ml.push({ id: String(it.id), item: it.itemId, shop: it.shopName, shopId: String(it.shopId), price: it.price, disc: it.discountPrice, st: it.productStatus, title: it.title });
      if (d.data.list.length < 300) break;
    }
    for (const ps of ['NORMAL', 'UNLIST', 'BANNED', 'REVIEWING']) for (let p = 1; p <= 10; p++) {
      const d = await P('/api/shopee/product/index', { state: 'online', productState: ps, sortName: 3, sortValue: 0, pageNum: p, pageSize: 300, searchType: 4, searchValue: sku, vagueSearchType: 0 });
      if (d.code !== 0) throw new Error('Shopee index ' + ps + ': ' + d.msg);
      const L = (d.data && d.data.list) || [];
      for (const it of L) if ((it.itemSku || '').trim() === sku) out.sp.push({ id: String(it.idStr || it.id), item: String(it.itemId), shop: it.shopName, shopId: String(it.shopId), price: it.price, sale: it.salePrice, promo: it.isPromotion, st: it.productStatus, title: it.name, hasVar: it.hasVariation });
      if (L.length < 300) break;
    }
    for (let p = 1; p <= 30; p++) {
      const d = await P('/api/tiktok/product/index', { state: 'online', sortName: 3, sortValue: 0, pageNum: p, pageSize: 300 });
      if (d.code !== 0) throw new Error('TikTok index: ' + d.msg);
      for (const it of d.data.list) if ((it.itemSku || '').trim() === sku) out.tk.push({ id: String(it.idStr || it.id), item: String(it.itemId), shop: it.shopName, shopId: String(it.shopId), price: it.price, st: it.productStatus, review: it.reviewStatus, promo: it.joinPromotionFlag, title: it.itemTitle });
      if (d.data.list.length < 300) break;
    }
    return out;
  };

  // ---------- fotos de antes. ML por FAMILIA (o editor grava a familia inteira; Classico e Premium do mesmo titulo ficam juntos)
  CP.mlFams = async (rows, sku) => {
    const fams = {}; const seen = new Set();
    for (const x of rows) {
      if (seen.has(x.id)) continue;
      const e = await G.get('/api/mercado/user-product/edit?id=' + x.id + '&dataType=2'); const d = e.data; if (!d) throw new Error('edit vazio ' + x.id);
      const fm = String(d.fmIdStr || d.fmId);
      const Fm = fams[fm] = { fm, shop: x.shop, shopId: x.shopId, fam: d.familyName, off: d.officialStoreId, state: d.state, openId: x.id, ups: [] };
      for (const u of (d.userProductList || [])) {
        const its = u.itemList || []; const it = its[0] || {}; const iid = String(it.idStr || it.id); seen.add(iid);
        Fm.ups.push({ upId: String(u.idStr || u.id), mlbu: u.userProductId, sku: (u.itemSku || '').trim(), nIt: its.length, itemId: iid, mlb: it.itemId, lt: it.listingTypeId, price: it.price, disc: it.discountPrice, st: it.productStatus, imgs: split(u.mainImage), pics: pj(u.pictures).map(p => ({ id: p.id, url: p.url })) });
      }
      Fm.ok = Fm.state === 'online' && Fm.ups.length > 0 && Fm.ups.every(u => u.sku === sku && u.nIt === 1 && u.imgs.length > 0 && u.imgs.length === u.pics.length && u.imgs.every((x, k) => u.pics[k] && u.pics[k].url === x));
    }
    return fams;
  };
  CP.spAntes = async (rows) => {
    const out = []; if (!rows.length) return out;
    const d = await PV.postJson('/api/shopee/product/batch-edit-index', rows.map(x => x.id));
    for (const p of (d.data || [])) { const x = rows.find(y => y.id === String(p.idStr || p.id)) || {}; out.push(Object.assign({}, x, { sku: (p.itemSku || '').trim(), hasVar: p.hasVariation, imgs: split(p.mainImage), cat: p.categoryId })); }
    return out;
  };
  CP.tkAntes = async (rows) => {
    const out = [];
    for (const x of rows) { const d = (await G.get('/api/tiktok/product/edit?id=' + x.id)).data || {}; out.push(Object.assign({}, x, { sku: (d.itemSku || '').trim(), hasVar: d.hasVariation, nVar: (d.variationList || []).length, imgs: split(d.imgUrl), state: d.state })); }
    return out;
  };

  CP.start = async (c) => {
    const old = await GL.idb.get(c.key); if (old && old.antes && !c.force) { CP.st = old; return { retomado: true, exec: Object.keys(old.exec.ml || {}).length + Object.keys(old.exec.sp || {}).length + Object.keys(old.exec.tk || {}).length }; }
    const trocas = [];
    for (const t of (c.trocas || [{ pos: 0, nome: c.nome }])) { const m = await CP.midia(t); if (m.n !== 1) throw new Error('imagem ' + JSON.stringify(t) + ' no banco: ' + m.n); trocas.push({ pos: t.pos, url: m.f.fileUrl, id: String(m.f.id), nome: m.f.name }); }
    if (new Set(trocas.map(t => t.pos)).size !== trocas.length || new Set(trocas.map(t => t.url)).size !== trocas.length) throw new Error('trocas repetidas');
    const sc = await CP.scan(c.sku); const maxPos = Math.max.apply(null, trocas.map(t => t.pos));
    const st = { key: c.key, sku: c.sku, ts: new Date().toISOString(), trocas, nova: trocas[0].url, novaId: trocas[0].id, novaNome: trocas[0].nome, idx: sc, antes: { ml: await CP.mlFams(sc.ml, c.sku), sp: await CP.spAntes(sc.sp), tk: await CP.tkAntes(sc.tk) }, exec: { ml: {}, sp: {}, tk: {} }, ver: {} };
    for (const f of Object.values(st.antes.ml)) if (f.ups.some(u => u.imgs.length <= maxPos)) f.ok = false;   // anuncio sem a posicao pedida fica fora
    CP.st = st; await CP.save(); return CP.resumo();
  };
  CP.resumo = () => {
    const st = CP.st, by = (a, f) => { const o = {}; a.forEach(x => { const k = f(x); o[k] = (o[k] || 0) + 1; }); return o; };
    const fams = Object.values(st.antes.ml);
    return { trocas: T().map(t => t.pos + ':' + t.url.split('/').pop()).join(' '), ml: by(fams, f => f.shop + '|ups ' + f.ups.length + '|fotos ' + f.ups.map(u => u.imgs.length).join('+') + (f.ok ? '' : '|FORA')), mlItens: fams.reduce((s, f) => s + f.ups.length, 0), mlIdx: st.idx.ml.length,
      sp: by(st.antes.sp, x => x.shop + '|' + x.st + '|fotos ' + x.imgs.length + (x.hasVar ? '|VAR' : '')), tk: by(st.antes.tk, x => x.shop + '|' + x.st + '|fotos ' + x.imgs.length + (x.hasVar ? '|VAR' : '')),
      feito: { ml: Object.values(st.exec.ml).filter(r => r.ok).length, sp: Object.values(st.exec.sp).filter(r => r.ok).length, tk: Object.values(st.exec.tk).filter(r => r.ok).length } };
  };

  // ---------- MERCADO LIVRE: editor em iframe + gancho no corpo do check-edit-price / batch-update
  CP.hook = (w) => {
    if (w.__cpHook) return; w.__cpHook = 1;
    const P = w.XMLHttpRequest.prototype; const o1 = P.open, s1 = P.send;
    P.open = function (m, u) { this.__cu = u; return o1.apply(this, arguments); };
    P.send = function (b) {
      const ch = w.__cpch;
      if (ch && /check-edit-price|user-product\/batch-update/.test(this.__cu || '') && typeof b === 'string') {
        const upd = /batch-update/.test(this.__cu);
        try {
          if (/":\s*\d{16,}/.test(b)) throw new Error('numero grande no corpo');
          const o = JSON.parse(b); if (Array.isArray(o)) throw new Error('corpo em lista');
          if (String(o.fmId) !== String(ch.fmId)) throw new Error('familia diferente ' + o.fmId);
          if (o.state !== 'online') throw new Error('state ' + o.state);
          if (upd && o.op !== 2) throw new Error('op ' + o.op);
          const ups = o.userProductList || []; if (ups.length !== Object.keys(ch.exp).length) throw new Error('user products ' + ups.length);
          const ids = [], pul = [];
          for (const up of ups) {
            const its = up.itemList || []; if (its.length !== 1) throw new Error('itens ' + its.length);
            const ex = ch.exp[String(its[0].id)]; if (!ex) throw new Error('item fora do plano ' + its[0].id);
            if ((up.itemSku || '').trim() !== ch.sku) throw new Error('sku ' + up.itemSku);
            if (typeof up.mainImage !== 'string' || typeof up.pictures !== 'string') throw new Error('formato das fotos');
            const m = up.mainImage.split('|').filter(Boolean); const p = JSON.parse(up.pictures);
            if (m.length !== ex.n || p.length !== ex.n) throw new Error('fotos ' + m.length + '/' + p.length + ', esperado ' + ex.n);
            if (ch.trocas.some(t => m.indexOf(t.url) >= 0)) throw new Error('ja tem a nova');
            if (ch.trocas.some(t => t.pos >= m.length)) throw new Error('sem a posicao pedida');
            if (ch.so && ch.so.indexOf(String(its[0].id)) < 0) { pul.push(String(its[0].id)); continue; }
            if (ch.teste45) { const k = m.length; if (k < 3) throw new Error('poucas fotos'); const a = m[k - 2]; m[k - 2] = m[k - 1]; m[k - 1] = a; const b2 = p[k - 2]; p[k - 2] = p[k - 1]; p[k - 1] = b2; up.mainImage = m.join('|'); up.pictures = JSON.stringify(p); ids.push(String(its[0].id)); continue; }
            if (!ch.trocas.every(t => m[t.pos] === ex.imgs[t.pos] && p[t.pos].url === ex.imgs[t.pos])) { if (ex.feito && ch.trocas.every(t => m[t.pos] === p[t.pos].url)) { pul.push(String(its[0].id)); continue; } throw new Error('foto atual diferente do backup'); }
            let sib = null;
            if (ch.irmao) {   // usa a foto nova que o irmao (outro anuncio da mesma familia, ja trocado) tem no ML
              sib = ups.find(v => v !== up && ch.exp[String(v.itemList[0].id)] && ch.exp[String(v.itemList[0].id)].feito); if (!sib) throw new Error('sem irmao trocado');
            }
            for (const t of ch.trocas) {
              let np = { url: (ch.url && ch.trocas.length === 1) ? ch.url : t.url, id: null };
              if (sib) {
                const sp = JSON.parse(sib.pictures)[t.pos], sm = sib.mainImage.split('|')[t.pos];
                if (!sp || !sp.id || sp.url !== sm || sm === ch.exp[String(sib.itemList[0].id)].imgs[t.pos]) throw new Error('irmao sem foto nova');
                np = { url: sp.url, id: ch.irmao === 'url' ? null : sp.id };   // 'url': manda so o endereco (o ML baixa a copia dele e cria OUTRA foto)
              }
              m[t.pos] = np.url; p[t.pos] = np;
            }
            up.mainImage = m.join('|'); up.pictures = JSON.stringify(p); ids.push(String(its[0].id));
          }
          if (!ids.length) throw new Error('nada a trocar');
          // 29/12: em familia com 2 anuncios (Classico + Premium) so o 1o user product do corpo pegou a foto nova; quem vai ser trocado sobe para a frente
          if (ch.primeiro) o.userProductList = ups.slice().sort((a, c) => (ids.indexOf(String(c.itemList[0].id)) >= 0 ? 1 : 0) - (ids.indexOf(String(a.itemList[0].id)) >= 0 ? 1 : 0));
          b = JSON.stringify(o); if (upd) { ch.items = ids; ch.pulados = pul; ch.len = b.length; ch.ordem = o.userProductList.map(u => String(u.itemList[0].id)); }
        } catch (e) { ch.err = 'corpo: ' + e.message; this.abort(); return; }
        if (upd) { const x = this; x.addEventListener('loadend', () => { ch.resp = x.responseText; ch.http = x.status; }); }
      }
      return s1.call(this, b);
    };
  };
  // espera tarefa do UpSeller (check-process); sumir depois de andar = terminou
  CP.proc = async (key, ms) => {
    const t0 = Date.now(); let last = null, seen = false, miss = 0;
    while (Date.now() - t0 < (ms || 90000)) {
      await G.sleep(2500);
      let pm = null; try { const cp = await G.get('/api/check-process?uuid=' + encodeURIComponent(key)); pm = cp.data && cp.data.processMsg; } catch (e) { continue; }
      if (pm && Number(pm.totalNum) > 0) { seen = true; last = pm; if (Number(pm.num) >= Number(pm.totalNum)) return { done: true, pm }; }
      else if (seen || ++miss > 8) return { done: seen, pm: last };
    }
    return { done: false, pm: last };
  };
  // opt.so = [itemId...] troca so esses nesta gravacao; opt.url = endereco da imagem nova a usar (ex.: com "?v=2" para o UpSeller subir de novo)
  CP.mlFam = async (fm, opt) => {
    opt = opt || {}; const st = CP.st, Fm = st.antes.ml[fm]; const res = { ok: false, at: Date.now() };
    if (!Fm || !Fm.ok) { res.err = 'familia fora do plano'; return res; }
    const ed = await F.edOpen(Fm.openId, Fm.fam); if (!ed) { res.err = 'editor nao carregou'; return res; }
    const w = ed.ifr.contentWindow, d = w.document;
    try {
      for (const c of d.querySelectorAll('.ant-modal-wrap .ant-modal-close')) { if (getComputedStyle(c.closest('.ant-modal-wrap')).display !== 'none') c.click(); }
      await G.sleep(3000);
      CP.hook(w);
      const exp = {}; Fm.ups.forEach(u => { const v = st.ver['ml' + u.itemId]; exp[u.itemId] = { imgs: u.imgs.slice(), n: u.imgs.length, feito: !!(v && v.ok) }; });
      const ch = w.__cpch = { fmId: fm, sku: st.sku, trocas: T().map(t => ({ pos: t.pos, url: t.url })), exp, primeiro: true, so: opt.so || null, url: opt.url || null, irmao: opt.irmao || false, teste45: !!opt.teste45 };
      ed.btn.click();
      const got = await G.waitFor(() => ch.resp || ch.err, 45000, 300);
      w.__cpch = null;
      if (!got || ch.err) { const he = [...d.querySelectorAll('.has-error,.ant-form-item-has-error,.ant-form-item-explain-error')].filter(x => x.offsetParent !== null).map(x => x.textContent.trim().slice(0, 60)).slice(0, 3).join(' / '); res.err = ch.err || ('sem resposta do batch-update' + (he ? ' - campo: ' + he : '')); return res; }
      res.items = ch.items; res.pulados = ch.pulados; res.ordem = ch.ordem; res.resp = String(ch.resp).slice(0, 200);
      const j = JSON.parse(G.fix(ch.resp)); if (j.code !== 0) { res.err = 'batch-update ' + String(ch.resp).slice(0, 160); return res; }
      const key = typeof j.data === 'string' ? j.data : (j.data && (j.data.uuid || j.data.key || j.data.processKey)); res.key = key || null;
      if (key) { const pr = await CP.proc(key, 90000); const pm = pr.pm || {}; const dd = pm.data || {}; const fails = dd.failList || [];
        res.pm = { done: pr.done, total: pm.totalNum, num: pm.num, ok: (dd.successList || []).length, fail: fails.length, msg: fails.map(x => String(x.msg || '') + ' ' + JSON.stringify(x.data || '').slice(0, 120)).join(' | ').slice(0, 300) }; res.pmRaw = JSON.stringify(pm).slice(0, 500);
        res.ok = pr.done && !fails.length && !(Number(pm.failNum) > 0); if (!res.ok) res.err = 'processo ' + JSON.stringify(res.pm).slice(0, 260); }
      else { res.ok = true; res.semChave = true; }
      return res;
    } finally { await G.sleep(300); const f = document.getElementById('g3ed'); if (f) { f.src = 'about:blank'; await G.sleep(200); f.remove(); } }
  };

  // ---------- MERCADO LIVRE SEM O EDITOR (31/12/2026)
  // corpo do batch-update montado do GET edit, igual ao que a tela manda (conferido campo a campo em 9 combinacoes loja x SKU)
  CP.ML_FORA = ['HAS_COMPATIBILITIES', 'ITEM_CONDITION', 'GTIN', 'SELLER_SKU'];   // a tela tira (o GTIN vai no upc, o SKU no itemSku)
  CP.ML_SIM = ['BRAND', 'PART_NUMBER', 'VEHICLE_TYPE', 'BULB_CONNECTOR_TYPE', 'FOG_LIGHT_MATERIAL', 'LIGHT_TYPE', 'ORIGIN', 'SELLER_PACKAGE_HEIGHT', 'SELLER_PACKAGE_LENGTH', 'SELLER_PACKAGE_WEIGHT', 'SELLER_PACKAGE_WIDTH'];   // conferidos com a tela; outro atributo = recusa (olhar o que a tela faz com ele antes)
  CP.ML_SEMID = ['FOG_LIGHT_MATERIAL', 'LIGHT_TYPE'];                         // a tela manda so o texto (value_id null)
  CP.mlBody = (e) => {
    const conv = arr => arr.filter(a => !CP.ML_FORA.includes(a.id)).map(a => {
      if (!CP.ML_SIM.includes(a.id)) throw new Error('atributo nao conferido com a tela: ' + a.id);
      if (/^SELLER_PACKAGE_/.test(a.id)) {   // vem "30" + "cm" ou "30 cm" + values[0].struct {number, unit}
        const s0 = (a.values && a.values[0] && a.values[0].struct) || {}, m = String(a.value_name == null ? '' : a.value_name).match(/^([\d.,]+)\s*([a-zA-Z]+)?$/) || [];
        const num = s0.number != null ? Number(s0.number) : Number(String(m[1] || '').replace(',', '.')), un = (typeof a.value_struct === 'string' && a.value_struct) || s0.unit || m[2] || null;
        if (!(num > 0) || !un) throw new Error('medida da embalagem ' + a.id + ' ' + a.value_name);
        return { id: a.id, name: a.name, value_name: num, value_struct: un, value_id: '' };
      }
      const vid = CP.ML_SEMID.includes(a.id) ? null : (a.value_id == null ? null : a.value_id);
      return { id: a.id, name: a.name, values: [{ id: vid, name: a.value_name, struct: null }], value_id: vid, value_name: a.value_name, value_struct: null };
    });
    const terms = arr => { const o = arr.map(t => t.id === 'WARRANTY_TIME' ? Object.assign({}, t, { value_id: (t.value_struct && t.value_struct.unit) || t.value_id }) : t); if (!o.some(t => t.id === 'MANUFACTURING_TIME')) o.push({ id: 'MANUFACTURING_TIME', name: 'Disponibilidad de stock', value_id: null, value_name: null, value_struct: null, values: null }); return o; };
    const obj = s => typeof s === 'string' ? JSON.parse(s || '{}') : (s || {});
    const ship = s => ({ mode: s.mode, logistic_type: s.logistic_type, free_shipping: s.free_shipping, free_methods: [], local_pick_up: s.local_pick_up, costs: s.costs });
    const b = { fmId: e.fmIdStr || String(e.fmId), familyCode: e.familyCode, state: e.state, shopId: String(e.shopId), siteId: e.siteId, categoryId: e.categoryId, familyName: e.familyName, sourceUrl: e.sourceUrl, sourceVideoUrl: '' };
    if (e.officialStoreId != null) b.officialStoreId = e.officialStoreId;
    b.userProductList = (e.userProductList || []).map(u => ({ id: u.idStr || String(u.id), userProductId: u.userProductId, itemSku: u.itemSku, upc: u.upc, mainImage: u.mainImage, attributes: JSON.stringify(conv(pj(u.attributes))), pictures: JSON.stringify(pj(u.pictures).map(p => ({ url: p.url, id: p.id }))),
      quantity: u.quantity, inventoryItem: u.inventoryItem, isLocationStock: u.isLocationStock, fullQuantity: u.fullQuantity,
      itemList: (u.itemList || []).map(i => ({ id: i.idStr || String(i.id), channels: i.channels, price: i.price, listingTypeId: i.listingTypeId, tags: i.tags, conditionInfo: i.conditionInfo, saleTerms: JSON.stringify(terms(pj(i.saleTerms))), preOrder: i.preOrder, description: i.description, shipping: JSON.stringify(ship(obj(i.shipping))), flexShipping: u.flexShipping != null ? u.flexShipping : e.flexShipping })),
      logisticTypeList: u.logisticTypeList, shippingList: u.shippingList }));
    return b;
  };
  const canon = v => {
    if (typeof v === 'string' && /^[\[{]/.test(v.trim())) { try { v = JSON.parse(v); } catch (e) {} }
    if (Array.isArray(v)) { const a = v.map(canon); if (a.length && a.every(x => x && typeof x === 'object' && /^[A-Z_0-9]+$/.test(String(x.id || '')) && /[A-Z]/.test(String(x.id || '')))) a.sort((p, q) => String(p.id).localeCompare(String(q.id))); return a; }
    if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v).sort()) if (v[k] !== undefined) o[k] = canon(v[k]); return o; }
    return v;
  };
  const difs = (a, b, p, o) => { if (o.length > 25) return o; if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) difs(a[k], b[k], p + '.' + k, o); } else if (JSON.stringify(a) !== JSON.stringify(b)) o.push(p + ' tela ' + JSON.stringify(a === undefined ? '(nada)' : a).slice(0, 60) + ' x lib ' + JSON.stringify(b === undefined ? '(nada)' : b).slice(0, 60)); return o; };
  // captura o corpo que a TELA mandaria (o envio e cancelado: nada e gravado) e compara com o CP.mlBody
  CP.mlConf = async (fm) => {
    const st = CP.st, Fm = st.antes.ml[fm]; const ed = await F.edOpen(Fm.openId, Fm.fam); if (!ed) return { fm, err: 'editor nao carregou' };
    const w = ed.ifr.contentWindow, d = w.document; let body = null;
    try {
      for (const c of d.querySelectorAll('.ant-modal-wrap .ant-modal-close')) { if (getComputedStyle(c.closest('.ant-modal-wrap')).display !== 'none') c.click(); }
      await G.sleep(3000); const P = w.XMLHttpRequest.prototype, o1 = P.open, s1 = P.send;
      P.open = function (m, u) { this.__cu = u; return o1.apply(this, arguments); };
      P.send = function (b) { if (/check-edit-price|batch-update/.test(this.__cu || '')) { body = b; this.abort(); return; } return s1.call(this, b); };
      ed.btn.click(); await G.waitFor(() => body, 30000, 300);
    } finally { await G.sleep(300); const f = document.getElementById('g3ed'); if (f) { f.src = 'about:blank'; await G.sleep(200); f.remove(); } }
    if (!body) return { fm, err: 'sem corpo' };
    const e = (await G.get('/api/mercado/user-product/edit?id=' + Fm.openId + '&dataType=2')).data; const df = difs(canon(JSON.parse(body)), canon(CP.mlBody(e)), '', []);
    st.conf = st.conf || {}; st.conf[Fm.shop] = st.conf[Fm.shop] || { ok: 0, dif: 0 }; st.conf[Fm.shop][df.length ? 'dif' : 'ok']++; await CP.save();
    return { fm, shop: Fm.shop, n: df.length, dif: df.slice(0, 6) };
  };
  // grava a familia inteira de uma vez. opt.ensaio = so monta o corpo (nao envia)
  CP.mlDir = async (fm, opt) => {
    opt = opt || {}; const st = CP.st, Fm = st.antes.ml[fm]; const res = { ok: false, at: Date.now(), dir: 1 };
    if (!Fm || !Fm.ok) { res.err = 'familia fora do plano'; return res; }
    if (!(st.conf && st.conf[Fm.shop] && st.conf[Fm.shop].ok > 0 && !st.conf[Fm.shop].dif)) { res.err = 'rodar CP.mlConf 1 vez nesta loja antes'; return res; }
    const e = (await G.get('/api/mercado/user-product/edit?id=' + Fm.openId + '&dataType=2')).data; if (!e) { res.err = 'edit vazio'; return res; }
    if (String(e.fmIdStr || e.fmId) !== String(fm) || e.state !== 'online') { res.err = 'familia / estado ' + e.state; return res; }
    const b = CP.mlBody(e); b.op = 2; const ups = b.userProductList; if (ups.length !== Fm.ups.length) { res.err = 'user products ' + ups.length; return res; }
    const usados = new Set(); const items = [], pulados = [];
    const ord = ups.slice().sort((x, y) => (x.itemList[0].listingTypeId === 'gold_pro' ? 1 : 0) - (y.itemList[0].listingTypeId === 'gold_pro' ? 1 : 0));
    for (const up of ord) {
      const it = up.itemList[0]; const bk = Fm.ups.find(x => x.itemId === String(it.id)); if (!bk || up.itemList.length !== 1) { res.err = 'item fora do plano ' + it.id; return res; }
      if ((up.itemSku || '').trim() !== st.sku) { res.err = 'sku ' + up.itemSku; return res; }
      const m = split(up.mainImage), p = JSON.parse(up.pictures); if (m.length !== bk.imgs.length || p.length !== m.length) { res.err = 'fotos ' + m.length + '/' + p.length; return res; }
      const dn = CP.descNova(it.description); if (dn.err) { res.err = dn.err; return res; }
      const velha = T().every(t => m[t.pos] === bk.imgs[t.pos]); const nova = T().every(t => m[t.pos] !== bk.imgs[t.pos]);
      if (nova && dn.ja) { pulados.push(String(it.id)); continue; }
      if (!velha && !nova) { res.err = 'foto atual diferente do backup'; return res; }
      it.description = dn.t;
      if (velha) for (const t of T()) { let u = it.listingTypeId === 'gold_pro' && t.url2 ? t.url2 : t.url; if (usados.has(u)) u = u === t.url ? t.url2 : t.url; if (!u || usados.has(u)) { res.err = 'falta a imagem B da posicao ' + t.pos; return res; } usados.add(u); m[t.pos] = u; p[t.pos] = { url: u, id: null }; }
      up.mainImage = m.join('|'); up.pictures = JSON.stringify(p); items.push(String(it.id));
    }
    res.items = items; res.pulados = pulados; if (!items.length) { res.ok = true; res.nada = true; return res; }
    if (opt.ensaio) { res.corpo = b; res.err = 'ensaio'; return res; }
    const j = await PV.postJson('/api/mercado/user-product/batch-update', b); res.resp = JSON.stringify(j).slice(0, 200); if (!j || j.code !== 0) { res.err = 'batch-update ' + res.resp; return res; }
    const key = typeof j.data === 'string' ? j.data : (j.data && (j.data.uuid || j.data.key || j.data.processKey)); res.key = key || null; if (!key) { res.err = 'sem chave'; return res; }
    const pr = await CP.proc(key, 90000); const pm = pr.pm || {}; const dd = pm.data || {}; const fails = dd.failList || [];
    res.pm = { done: pr.done, total: pm.totalNum, num: pm.num, ok: (dd.successList || []).length, fail: fails.length, msg: fails.map(x => String(x.msg || '')).join(' | ').slice(0, 300) };
    res.ok = pr.done && !fails.length && !(Number(pm.failNum) > 0); if (!res.ok) res.err = 'processo ' + JSON.stringify(res.pm).slice(0, 260); return res;
  };
  // conferencia depois do sync: 2 fotos com id novo, as outras com o mesmo id, descricao nova, preco, tipo e estado iguais; nova = assinatura perto da referencia
  CP.mlVer2 = async (shops, waitMs) => {
    const st = CP.st; const fams = Object.values(st.antes.ml).filter(f => st.exec.ml[f.fm] && st.exec.ml[f.fm].dir && (!shops || shops.includes(f.shop))); const pend = fams.filter(f => !f.ups.every(u => st.ver['ml' + u.itemId] && st.ver['ml' + u.itemId].ok));
    const ids = []; pend.forEach(f => f.ups.forEach(u => ids.push(u.itemId))); for (let i = 0; i < ids.length; i += 40) await PV.post('/api/mercado/product/sync', { ids: ids.slice(i, i + 40).join(',') }); if (ids.length) await G.sleep(waitMs || 30000);
    const out = { familias: fams.length, relidas: pend.length, itensOk: 0, falta: [] };
    for (const f of pend) {
      const d = (await G.get('/api/mercado/user-product/edit?id=' + f.openId + '&dataType=2')).data || {};
      for (const u of (d.userProductList || [])) {
        const it = (u.itemList || [])[0] || {}; const iid = String(it.idStr || it.id); const bk = f.ups.find(x => x.itemId === iid); if (!bk) continue; const pics = pj(u.pictures);
        const r = { iid, mlb: it.itemId, lt: it.listingTypeId, n: pics.length, st: it.productStatus, price: it.price, disc: it.discountPrice, pos: {} };
        for (const t of T()) { const p = pics[t.pos] || {}; r.pos[t.pos] = { id: p.id, url: p.url, idNovo: !!p.id && p.id !== (bk.pics[t.pos] || {}).id }; }
        r.idNovo = T().every(t => r.pos[t.pos].idNovo); r.resto = pics.every((p, k) => T().some(t => t.pos === k) || (bk.pics[k] && p.id === bk.pics[k].id)); r.descOk = !(st.desc || []).length || !!CP.descNova(it.description).ja;
        r.ok = r.n === bk.imgs.length && r.idNovo && r.resto && r.descOk && r.st === bk.st && r.price === bk.price; st.ver['ml' + iid] = r;
      }
    }
    for (const f of fams) for (const u of f.ups) { const v = st.ver['ml' + u.itemId]; if (v && v.ok) out.itensOk++; else out.falta.push(f.shop.slice(0, 3) + ' ' + u.mlb + ' ' + (v ? ('n' + v.n + ' foto' + (v.idNovo ? 1 : 0) + ' resto' + (v.resto ? 1 : 0) + ' desc' + (v.descOk ? 1 : 0) + ' ' + v.st + ' ' + v.price) : 'sem leitura')); }
    await CP.save(); return out;
  };

  // ---------- SHOPEE: Editar em Massa (batch-edit-index -> buildSaveItem -> save-batch-edit), uma loja por vez
  CP.spStore = async (shop, onlyIds) => {
    const st = CP.st; const rows = st.antes.sp.filter(x => x.shop === shop && !NAO(x.id) && !(st.exec.sp[x.id] && st.exec.sp[x.id].ok) && (!onlyIds || onlyIds.includes(x.id)));
    if (!rows.length) return { n: 0 };
    const d = await PV.postJson('/api/shopee/product/batch-edit-index', rows.map(x => x.id)); const items = [], skip = {};
    for (const p of (d.data || [])) {
      const id = String(p.idStr || p.id); const bk = rows.find(y => y.id === id); const imgs = split(p.mainImage);
      const why = !bk ? 'fora do plano' : (p.itemSku || '').trim() !== st.sku ? 'sku ' + p.itemSku : p.hasVariation ? 'variacao' : imgs.length !== bk.imgs.length ? 'fotos ' + imgs.length : T().some(t => t.pos >= imgs.length) ? 'sem a posicao pedida' : !T().every(t => imgs[t.pos] === bk.imgs[t.pos]) ? 'foto atual diferente do backup' : T().some(t => imgs.indexOf(t.url) >= 0) ? 'ja tem a nova' : '';
      if (why) { skip[id] = why; continue; }
      const dn = CP.descNova(p.description); if (dn.err) { skip[id] = dn.err; continue; }
      const it = GL.buildSaveItem(p, { newTitle: p.name, newDesc: dn.t, newSku: '' }); T().forEach(t => { imgs[t.pos] = t.url; }); it.mainImage = imgs.join('|'); items.push(it);
    }
    const res = { n: items.length, skip };
    if (!items.length) return res;
    // O servidor so roda UMA tarefa de Editar em Massa por vez: a descartada ("dropped") e reenviada.
    // 29/12: a aba MORREU 2 vezes logo depois de enviar a 4a loja seguida (os envios tinham chegado ao servidor). Por isso o estado e gravado ANTES de
    // esperar a tarefa, e a espera passou a ser a CP.proc (1 consulta a cada 2,5 s) no lugar da __G.waitTask (varias requisicoes por segundo).
    // Este trecho ainda nao rodou depois da troca; a CP.proc rodou o dia todo no ML.
    let r = null, w = { state: 'dropped' };
    for (let t = 0; t < 3; t++) {
      r = await GL.saveBatch(items); if (r.code !== 0) break;
      for (const it of items) st.exec.sp[it.id] = { sent: Date.now(), task: 'enviado', ok: false }; await CP.save();
      const pr = await CP.proc(r.data, Math.max(60000, items.length * 9000)); w = { state: pr.done ? 'done' : (pr.pm ? 'timeout' : 'dropped'), pm: pr.pm };
      if (w.state !== 'dropped') break; await G.sleep(8000);
    }
    res.code = r.code; res.msg = r.msg; res.key = r.data;
    if (r.code !== 0) { res.err = 'save-batch-edit ' + JSON.stringify(r).slice(0, 200); return res; }
    res.task = w.state; const pm = w.pm || {}; const dd = pm.data || {}; res.pm = { total: pm.totalNum, num: pm.num, ok: (dd.successList || []).length, fail: (dd.failList || []).map(x => String(x.id) + ' ' + String(x.msg || '').slice(0, 120)).join(' | ').slice(0, 400) };
    for (const it of items) st.exec.sp[it.id] = { sent: Date.now(), task: w.state, ok: false };   // ok so depois da conferencia (CP.spVer)
    await CP.save(); return res;
  };
  // conferencia da Shopee: sync + releitura; trocou = foto das posicoes pedidas com arquivo diferente do de antes e contagem igual
  // (a Shopee da arquivo novo tambem para as fotos que ficaram: a prova de QUAL foto entrou e a assinatura - CP.fotoNova)
  CP.spVer = async (shop, waitMs) => {
    const st = CP.st; const rows = st.antes.sp.filter(x => x.shop === shop && !NAO(x.id) && (!st.soVer || st.soVer.includes(x.id)));
    const s = await PV.post('/api/shopee/product/sync', { ids: rows.map(x => x.id).join(',') }); await G.sleep(waitMs || 20000);
    const d = await PV.postJson('/api/shopee/product/batch-edit-index', rows.map(x => x.id)); const idx = {};
    for (const ps of ['NORMAL', 'UNLIST', 'BANNED', 'REVIEWING']) { const q = await PV.post('/api/shopee/product/index', { state: 'online', productState: ps, sortName: 3, sortValue: 0, pageNum: 1, pageSize: 300, searchType: 4, searchValue: st.sku, vagueSearchType: 0 }); ((q.data && q.data.list) || []).forEach(it => { idx[String(it.idStr || it.id)] = { st: it.productStatus, price: it.price, sale: it.salePrice, promo: it.isPromotion }; }); }
    const out = { sync: s.code, ok: 0, falta: [], estado: [] };
    for (const p of (d.data || [])) {
      const id = String(p.idStr || p.id); const bk = rows.find(y => y.id === id); const imgs = split(p.mainImage); const now = idx[id] || {};
      const trocou = imgs.length === bk.imgs.length && T().every(t => imgs[t.pos] !== bk.imgs[t.pos]); const igual = now.st === bk.st && now.price === bk.price && now.sale === bk.sale; const dv = CP.descNova(p.description), descOk = !(st.desc || []).length || !!dv.ja;
      st.ver['sp' + id] = { imgs, st: now.st, price: now.price, sale: now.sale, trocou, igual, descOk };
      if (trocou && descOk) { out.ok++; st.exec.sp[id] = Object.assign(st.exec.sp[id] || {}, { ok: true }); } else out.falta.push(id);
      if (!igual) out.estado.push(id + ' ' + now.st + ' ' + now.price + ' ' + now.sale);
    }
    await CP.save(); return out;
  };

  // ---------- TIKTOK: corpo do proprio anuncio (G3.FIX.tkBuild) com imgUrl[0] = nova -> product/add op 2
  // a chave da foto no TikTok e o hash de 32 letras do endereco (o resto do endereco muda de uma leitura para a outra)
  const tkKey = u => { const m = String(u).match(/\/([0-9a-f]{32})~/); return m ? m[1] : String(u).split('/').pop().split('~')[0]; };
  CP.tkOne = async (id) => {
    const st = CP.st, bk = st.antes.tk.find(x => x.id === id); const res = { ok: false, at: Date.now() };
    const b = await F.tkBuild(id, {}); if (!b) { res.err = 'edit vazio'; return res; }
    const imgs = split(b.d.imgUrl);
    const why = !bk ? 'fora do plano' : (b.d.itemSku || '').trim() !== st.sku ? 'sku ' + b.d.itemSku : b.d.hasVariation ? 'variacao' : imgs.length !== bk.imgs.length ? 'fotos ' + imgs.length : T().some(t => t.pos >= imgs.length) ? 'sem a posicao pedida' : !T().every(t => imgs[t.pos] === bk.imgs[t.pos]) ? 'foto atual diferente do backup' : T().some(t => imgs.indexOf(t.url) >= 0) ? 'ja tem a nova' : '';
    if (why) { res.err = why; return res; }
    const dn = CP.descNova(b.o.description); if (dn.err) { res.err = dn.err; return res; } b.o.description = dn.t;
    T().forEach(t => { imgs[t.pos] = t.url; }); b.o.imgUrl = imgs.join('|');
    const r = await G.post('/api/tiktok/product/add', b.o); res.code = r.code;
    if (r.code !== 0) { res.err = 'add ' + JSON.stringify(r).slice(0, 180); return res; }
    await G.sleep(5000);
    const v = (await G.get('/api/tiktok/product/edit?id=' + id)).data || {}; const im2 = split(v.imgUrl);
    res.n = im2.length; res.f1 = (im2[0] || '').slice(0, 120); res.stNow = v.state + '/' + v.productStatus; res.ok = im2.length === bk.imgs.length && T().every(t => tkKey(im2[t.pos]) !== tkKey(bk.imgs[t.pos]));
    return res;
  };

  // ---------- segundo plano
  CP.runBg = (o) => {
    const S = CP.S; if (S.st === 'rodando') return 'ja rodando'; S.st = 'rodando'; S.stop = false; S.t0 = Date.now(); S.fase = '';
    (async () => {
      const st = CP.st;
      try {
        if (o.sp) for (const shop of [...new Set(st.antes.sp.map(x => x.shop))]) { if (S.stop) break; if (o.spSkip && o.spSkip.includes(shop)) continue; S.fase = 'Shopee ' + shop; const r = await CP.spStore(shop); say(S.fase + ' ' + JSON.stringify(r).slice(0, 260)); }
        if (o.tk) for (const x of st.antes.tk) { if (S.stop) break; if (NAO(x.id) || (st.exec.tk[x.id] && st.exec.tk[x.id].ok)) continue; S.fase = 'TikTok ' + x.id; let r; try { r = await CP.tkOne(x.id); } catch (e) { r = { ok: false, err: 'exc ' + e.message }; } st.exec.tk[x.id] = r; await CP.save(); say(S.fase + ' ' + (r.ok ? 'ok' : r.err)); }
        if (o.mlDir) {
          const jobs = Object.values(st.antes.ml).filter(f => f.ok && (!o.mlShops || o.mlShops.includes(f.shop)) && !(st.exec.ml[f.fm] && st.exec.ml[f.fm].ok) && !f.ups.every(u => st.ver['ml' + u.itemId] && st.ver['ml' + u.itemId].ok));
          S.mlTot = jobs.length; S.mlN = 0; let seguidas = 0;
          for (const f of jobs) { if (S.stop) break; if (o.mlMax && S.mlN >= o.mlMax) { S.limite = true; break; } S.fase = 'ML ' + f.shop + ' ' + f.ups[0].mlb; let r; try { r = await CP.mlDir(f.fm); } catch (e) { r = { ok: false, dir: 1, err: 'exc ' + e.message }; } delete r.corpo; st.exec.ml[f.fm] = r; await CP.save(); S.mlN++; say(S.fase + ' ' + (r.ok ? 'ok' : r.err)); seguidas = r.ok ? 0 : seguidas + 1; if (seguidas >= 3) throw new Error('3 falhas seguidas: ' + r.err); await G.sleep(o.pausa || 700); }
        }
        // MERCADO LIVRE em 2 fases (29/12): o ML nao aceita o MESMO arquivo nos 2 anuncios da mesma familia (Classico + Premium) - a 2a troca nao pega.
        //   fase 1 = 1 anuncio por familia com a imagem do banco (o Classico, se houver); conferir com CP.mlVerAll();
        //   fase 2 = o irmao recebe o ENDERECO da foto nova que o 1o ja tem no ML (o ML baixa a copia dele e cria outra foto).
        if (o.ml) {
          st.execIt = st.execIt || {}; const okU = u => { const v = st.ver['ml' + u.itemId]; return !!(v && v.ok); };
          const fams = Object.values(st.antes.ml).filter(f => f.ok && (!o.mlShops || o.mlShops.includes(f.shop))); const jobs = [];
          for (const f of fams) {
            const feitos = f.ups.filter(okU), falta = f.ups.filter(u => !okU(u)); if (!falta.length) continue;
            if (o.fase === 1 && !feitos.length) { if (f.ups.some(u => st.execIt[u.itemId] && st.execIt[u.itemId].ok && !o.refazer)) continue; const alvo = falta.find(u => u.lt === 'gold_special') || falta[0]; jobs.push({ f, alvo, opt: { so: [alvo.itemId] } }); }
            if (o.fase === 2 && feitos.length) for (const alvo of falta) { const e = st.execIt[alvo.itemId]; if (e && e.ok && e.fase === 2 && !o.refazer) continue; jobs.push({ f, alvo, opt: { so: [alvo.itemId], irmao: 'url' } }); }
          }
          S.mlTot = jobs.length; S.mlN = 0;
          for (const jb of jobs) { if (S.stop) break; if (o.mlMax && S.mlN >= o.mlMax) { S.limite = true; break; } S.fase = 'ML f' + o.fase + ' ' + jb.f.shop + ' ' + jb.alvo.mlb; let r = null;
            for (let t = 0; t < 2; t++) { try { r = await CP.mlFam(jb.f.fm, jb.opt); } catch (e) { r = { ok: false, err: 'exc ' + e.message }; } if (r.ok || /atual diferente|ja tem a nova|irmao|nada a trocar|posicao/.test(r.err || '')) break; await G.sleep(2000); }
            st.exec.ml[jb.f.fm] = Object.assign({}, r, { fase: o.fase, alvo: jb.alvo.mlb }); st.execIt[jb.alvo.itemId] = { fase: o.fase, ok: !!r.ok, err: r.err || '', at: Date.now() }; await CP.save();
            S.mlN++; S.mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : 0; say(S.fase + ' ' + (r.ok ? 'ok' : r.err) + ' mem ' + S.mem); }
        }
        S.st = S.stop ? 'parado a pedido' : 'fim';
      } catch (e) { S.st = 'ERRO ' + String(e && e.message || e).slice(0, 200); }
      S.t1 = Date.now();
    })();
    return 'ok';
  };

  // assinatura da foto (G3.sig, 256 valores) com cache; a capa velha fica a ~50 da nova e a nova re-hospedada a ~25
  const hs = u => String(u || '').replace(/^http:\/\//, 'https://');
  // (o host cf.shopee.com.br leva ~2 s por foto; a miniatura do susercontent leva ~0,2 s)
  const fast = u => { const m = hs(u).match(/^https:\/\/cf\.shopee\.com\.br\/file\/([^/?_]+)$/); return m ? 'https://down-br.img.susercontent.com/file/' + m[1] + '_tn' : hs(u); };
  CP.sigc = {}; CP.sig = async (u) => { u = fast(u); if (!CP.sigc[u]) CP.sigc[u] = await G.sig(u); return CP.sigc[u]; };
  // a foto de agora esta mais perto da nova do que da velha? (dN = distancia ate a nova, dV = ate a velha)
  CP.fotoNova = async (agora, antes, nova) => { const a = await CP.sig(agora), v = await CP.sig(antes), n = await CP.sig(nova); if (!a || !v || !n) return { ok: false, dN: null, dV: null }; const dN = Math.round(G.dist(a, n)), dV = Math.round(G.dist(a, v)); return { ok: dN < dV, dN, dV }; };
  CP.capaNova = (agora, antes) => CP.fotoNova(agora, antes, T()[0].url);
  // No ML a foto re-hospedada fica a ~35 a 45 do arquivo do banco (corte da borda, tamanho, JPEG). Quando a arte nova PARECE com a velha (distancia ~30),
  // a comparacao com o arquivo do banco engana: OLHAR 1 anuncio ja trocado e usar as fotos dele no ML como referencia da nova - CP.refDe(itemId).
  CP.refDe = async (itemId) => { const st = CP.st, v = st.ver['ml' + itemId]; if (!v || !v.pos) throw new Error('sem leitura do item'); st.ref = st.ref || {}; for (const t of T()) { const q = v.pos[t.pos]; if (!q || !q.idNovo) throw new Error('posicao ' + t.pos + ' sem foto nova'); st.ref['ml' + t.pos] = 'http://http2.mlstatic.com/D_NQ_NP_' + q.id + '-F.jpg'; } await CP.save(); return st.ref; };
  // antes de trocar: a foto de cada posicao pedida e a mesma em todos os anuncios da plataforma? (distancia ate a do 1o anuncio; fora = acima de lim)
  CP.antesIguais = async (lim) => {
    const st = CP.st, out = {}; lim = lim || 15;
    const grupos = { ml: [], sp: st.antes.sp.map(x => ({ k: x.shop + ' ' + x.item, imgs: x.imgs })), tk: st.antes.tk.map(x => ({ k: x.shop + ' ' + x.item, imgs: x.imgs })) };
    Object.values(st.antes.ml).forEach(f => f.ups.forEach(u => grupos.ml.push({ k: f.shop + ' ' + u.mlb, imgs: u.imgs })));
    for (const pl of Object.keys(grupos)) for (const t of T()) {
      const L = grupos[pl]; if (!L.length) continue; const ref = await CP.sig(L[0].imgs[t.pos]); let max = 0; const fora = [];
      for (const x of L) { const s2 = await CP.sig(x.imgs[t.pos]); const d = s2 && ref ? Math.round(G.dist(s2, ref)) : 999; if (d > max) max = d; if (d > lim) fora.push(x.k + ' d' + d); }
      out[pl + ' pos' + t.pos] = { n: L.length, max, fora };
    }
    return out;
  };
  // ---------- conferencia do ML e do TikTok (depois de sincronizar): contagem igual, foto de cada posicao pedida com id novo e mais perto da imagem
  // nova do que da velha (assinatura); r.resto = as outras posicoes com os mesmos ids
  CP.mlVer = async (fm) => {
    const st = CP.st, Fm = st.antes.ml[fm]; const d = (await G.get('/api/mercado/user-product/edit?id=' + Fm.openId + '&dataType=2')).data || {}; const out = [];
    for (const u of (d.userProductList || [])) {
      const it = (u.itemList || [])[0] || {}; const iid = String(it.idStr || it.id); const bk = Fm.ups.find(x => x.itemId === iid); if (!bk) { out.push({ iid, err: 'item novo na familia' }); continue; }
      const imgs = split(u.mainImage), pics = pj(u.pictures); let src = it.sourcePictures; try { src = typeof src === 'string' ? JSON.parse(src) : (src || {}); } catch (e) { src = {}; }
      const f1 = pics[0] || {};
      const r = { iid, mlb: it.itemId, n: imgs.length, f1: f1.id, st: it.productStatus, price: it.price, disc: it.discountPrice, lt: it.listingTypeId, pos: {} };
      let todas = r.n === bk.imgs.length;
      for (const t of T()) { const f = pics[t.pos] || {}; const idNovo = !!f.id && f.id !== bk.pics[t.pos].id; let c = { ok: false }; if (idNovo) c = await CP.fotoNova(f.url, bk.imgs[t.pos], (st.ref && st.ref['ml' + t.pos]) || t.url); r.pos[t.pos] = { id: f.id, idNovo, dN: c.dN, dV: c.dV, nova: !!c.ok }; todas = todas && idNovo && !!c.ok; }
      const p0 = r.pos[T()[0].pos] || {}; r.idNovo = T().every(t => r.pos[t.pos].idNovo); r.capaNova = T().every(t => r.pos[t.pos].nova); r.dN = p0.dN; r.dV = p0.dV;
      r.resto = pics.every((p, k) => T().some(t => t.pos === k) || (bk.pics[k] && p.id === bk.pics[k].id));
      r.ok = todas && r.st === bk.st && r.price === bk.price;
      st.ver['ml' + iid] = r; out.push(r);
    }
    return out;
  };
  // sync + releitura de todas as familias do ML ja enviadas (o indice do UpSeller demora: chamar de novo depois de 1 a 2 min para quem faltar)
  CP.mlVerAll = async (waitMs, shops) => {
    const st = CP.st; const fams = Object.values(st.antes.ml).filter(f => st.exec.ml[f.fm] && (!shops || shops.includes(f.shop)));
    const pend = fams.filter(f => !f.ups.every(u => st.ver['ml' + u.itemId] && st.ver['ml' + u.itemId].ok));
    const ids = []; pend.forEach(f => f.ups.forEach(u => ids.push(u.itemId)));
    for (let i = 0; i < ids.length; i += 40) await PV.post('/api/mercado/product/sync', { ids: ids.slice(i, i + 40).join(',') });
    if (ids.length) await G.sleep(waitMs || 30000);
    const out = { familias: fams.length, relidas: pend.length, itensOk: 0, falta: [] };
    for (const f of pend) await CP.mlVer(f.fm);
    for (const f of fams) for (const u of f.ups) { const v = st.ver['ml' + u.itemId]; if (v && v.ok) out.itensOk++; else out.falta.push(f.shop.slice(0, 3) + ' ' + u.mlb + ' ' + (v ? ('n' + v.n + ' novo' + (v.idNovo ? 1 : 0) + ' foto' + (v.capaNova ? 1 : 0) + ' ' + v.st + ' ' + v.price) : 'sem leitura')); }
    await CP.save(); return out;
  };
  CP.tkVer = async () => {
    const st = CP.st; const out = { ok: 0, falta: [] };
    await PV.post('/api/tiktok/product/sync', { ids: st.antes.tk.map(x => x.id).join(',') }); await G.sleep(15000);
    for (const x of st.antes.tk) { const v = (await G.get('/api/tiktok/product/edit?id=' + x.id)).data || {}; const im = split(v.imgUrl); const r = { imgs: im, st: v.productStatus, state: v.state, price: v.price, trocou: im.length === x.imgs.length && im.every((u, k) => T().some(t => t.pos === k) ? tkKey(u) !== tkKey(x.imgs[k]) : tkKey(u) === tkKey(x.imgs[k])) }; r.descOk = !(st.desc || []).length || !!CP.descNova(v.description).ja; st.ver['tk' + x.id] = r; if (r.trocou && r.descOk) out.ok++; else out.falta.push(x.id + ' n' + im.length + ' ' + v.state + '/' + v.productStatus); }
    await CP.save(); return out;
  };
  return CP;
})();
