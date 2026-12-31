// robo/virada_ml.js (31/12/2026) - VIRADA DO MES NO MERCADO LIVRE: recria o "Preco com Desconto" de cada anuncio quando o do mes anterior vence.
// Por que existe: o ML so aceita 1 "Preco com Desconto" por anuncio (nao da para deixar o do mes seguinte criado antes) e recusa janela com mais de
// 30 dias entre o inicio e o fim (OFFER_RANGE_INVALID). Em 31/12/2026 venciam 14.852 descontos das 3 lojas (README 237.2 e 237.3; REGRAS 4).
// Precisa do gerson_lib (__G) carregado numa aba PROPRIA do UpSeller (PC principal). Nao mexe em preco cheio; nao cria nada na loja nova (regra das 10 vendas).
//
// FOTO (tirada no ultimo dia do mes, com os descontos ainda valendo): IndexedDB FX_ML_SNAP_<ddmm> = string JSON {ts, cols, n, rows}
//   rows = [id, item, shop, sku, price, deal, tipo 'C'|'P', fin, started 1|0, hv]   (started 0 = desconto de CAMPANHA: quando ela acaba, entra nos 8%)
//   Tirar a foto: await VM.snap('FX_ML_SNAP_3101')   (le o indice de ativos; quem esta "IGUAL" no indice e lido pelo edit)
//
// USO (quando o desconto venceu):
//   await VM.load('FX_ML_SNAP_3112');       // carrega a foto
//   await VM.plan();                         // sync de todos + leitura do indice -> fila = ativo, SEM desconto valido, fora das excecoes
//   VM.runBg();                              // 1 fila por loja (3 em paralelo), lotes de 20, check-process; estado em FX_VM_STATE; titulo da aba "VM ..."
//   await VM.verify();                       // sync + releitura: quantos ficaram com desconto, quem ficou sem
// ADIANTAR (so com ordem do dono; cada anuncio fica alguns segundos sem desconto): await VM.plan({adiantar: true}); VM.runBg();
//   -> a fila pega quem TEM desconto vencendo hoje; em cada lote: POST form delete-promotion {id} 1 a 1 e, em seguida, batch-create-promotion.
// Parar: VM.S.stop = 1 (para no fim do lote em andamento). So 1 aba roda (navigator.locks 'VM_RUN'): await VM.busy() antes de comecar ou retomar.
(() => {
  const VM = window.VM = window.VM || {};
  VM.v = '3112f';   // 3112f: desconto SEM data de fim, status candidate e SEM nome de campanha = estado velho do indice (31/12: 6 de 14.836 estavam sem desconto e contavam como "com"): nao vale como desconto no plan, e o verify confere cada um pelo edit; VM.refazer() recria so quem ficou sem (depois do verify). 3112e: "bad_request" tambem e passageiro (31/12: com 2 filas por loja ~2% das criacoes voltaram bad_request ou Network_error e passaram na tentativa seguinte); 2 tentativas imediatas (8 s e 20 s); apagar com 3 tentativas; a 2a volta refaz tambem quem ficou em "del falhou". 3112d: VM.FILAS filas por loja ao mesmo tempo (a criacao e o gargalo: ~1,7 s por anuncio dentro de cada tarefa) e parada por loja contada so com os lotes dela. 3112c: apagar com VM.PAR pedidos ao mesmo tempo (o apagar 1 a 1 levava metade do lote: 20 anuncios = 58 s medidos em 31/12). 3112b: tentativa imediata (no proprio lote) para erro passageiro e para "No candidates" logo depois de apagar; VM.NAO; para a loja se o apagar falhar 8 vezes seguidas
  const G = window.__G;
  const sl = ms => new Promise(r => setTimeout(r, ms));
  const day = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const hms = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 19);
  const addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const eom = () => { const d = new Date(Date.now() - 3 * 3600e3); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10); };
  const fl2 = x => Math.floor(x * 100 + 1e-6) / 100;
  const TRANS = /Network|sem resposta|envio|rate|limit|timeout|bad_request|Internal|temporar|50\d/i;   // erro passageiro: tentar de novo
  VM.SHOPS = { '1079313': 'SSL', '1104549': 'ISA', '1204662': 'BEL' };
  VM.FORA = [/^SSS137FT/];            // dono 29/12: no ML o desconto so entra junto com os 8% a mais (REGRAS 4) - fica fora daqui
  VM.OITO = [];                       // ids (texto) que voltam com 8% em vez do preco da foto (ex.: quem estava numa campanha do ML com desconto maior)
  VM.NAO = [];                        // ids (texto) em que NAO mexer (ex.: os 9 da SS LIGHT na campanha do ML a 10,76% - REGRAS 12 item 57)
  VM.LOTE = 20; VM.PAR = 2; VM.FILAS = 2; VM.KEY = 'FX_VM_STATE'; VM.MAXDIAS = 30;
  VM.S = VM.S || { st: 'parado' }; VM.log = VM.log || [];
  const L = s => { VM.log.push(hms() + ' ' + s); if (VM.log.length > 500) VM.log.shift(); };
  const sess = r => { if (r && (r.code === 2001 || r.code === 10001 || /validated\.failed/i.test(String(r.msg || '')))) throw new Error('SESSAO ' + r.code + ' ' + String(r.msg).slice(0, 60)); return r; };
  const title = () => { try { const q = VM.st && VM.st.q ? VM.st.q : {}; const p = Object.keys(VM.SHOPS).map(s => VM.SHOPS[s] + ' ' + ((VM.S.pos || {})[s] || 0) + '/' + ((q[s] || []).length)).join(' '); document.title = 'VM ' + VM.S.st + ' ' + p + ' ok ' + (VM.S.ok || 0) + ' falha ' + (VM.S.fail || 0) + ' ' + hms(); } catch (e) {} };
  // fim do desconto: ultimo dia do mes; no ultimo dia do mes (adiantando) = hoje + 30 dias (o maximo que o ML aceita)
  VM.fin = () => { const t = day(), e = eom(); return e === t ? addDays(t, VM.MAXDIAS) : e; };
  VM.busy = async () => { const q = await navigator.locks.query(); return (q.held || []).some(l => l.name === 'VM_RUN'); };
  VM.save = async () => { await G.idb.set(VM.KEY, JSON.stringify(VM.st)); };
  VM.load = async (snapKey) => {
    const s = await G.idb.get(VM.KEY); VM.st = s ? JSON.parse(s) : { dia: '', q: {}, it: {} };
    if (snapKey) { const js = await G.idb.get(snapKey); if (!js) throw new Error('foto ' + snapKey + ' nao existe neste perfil do Chrome'); const o = JSON.parse(js); VM.snapRows = o.rows; VM.snapKey = snapKey; }
    return { foto: VM.snapRows ? VM.snapRows.length : 0, dia: VM.st.dia, itens: Object.keys(VM.st.it || {}).length };
  };
  // leitura do indice de ATIVOS do ML (todas as lojas); 2a passada em ordem inversa se faltar (indice instavel)
  VM.readML = async () => {
    const rows = new Map();
    for (const sv of [0, 1]) {
      let total = 0;
      for (let p = 1; p <= 80; p++) {
        let d = null; for (let t = 0; t < 3; t++) { try { d = sess(await G.post('/api/mercado/user-product/index', { dataType: 2, hasCatalogProduct: 0, state: 'online', productState: 'active', sortName: 3, sortValue: sv, pageNum: p, pageSize: 300 })); if (d.code === 0) break; } catch (e) { if (/SESSAO/.test(e.message)) throw e; } await sl(1500); }
        if (!d || d.code !== 0) throw new Error('indice p' + p + ' ' + (d && d.code));
        const l = (d.data && d.data.list) || []; total = Number((d.data && d.data.total) || 0);
        for (const x of l) rows.set(String(x.idStr || x.id), x);
        if (l.length < 300) break;
      }
      if (rows.size >= total) break;
    }
    return rows;
  };
  const st1 = x => { const p = Number(x.price), d = Number(x.discountPrice || 0), f = String(x.promotionFinishDate || '').slice(0, 10), ps = String(x.promotionStatus || ''); const velho = d > 0 && !f && ps === 'candidate' && !String((x.priceInfoVo || {}).promotionName || ''); const has = d > 0 && d < p - 0.004 && (!f || f >= day()) && !velho; const igual = d > 0 && Math.abs(d - p) < 0.005 && ps === 'started' && f >= day(); return { p, d, f, ps, has, igual, velho }; };
  VM.syncIds = async (ids, pause) => { let n = 0; for (let i = 0; i < ids.length; i += 100) { try { sess(await G.post('/api/mercado/product/sync', { ids: ids.slice(i, i + 100).join(',') })); } catch (e) { if (/SESSAO/.test(e.message)) throw e; } n += Math.min(100, ids.length - i); VM.S.sync = n + '/' + ids.length; if (i % 1000 === 0) title(); await sl(pause || 1200); } return n; };
  VM.edit = async (id, item) => { const e = await G.get('/api/mercado/user-product/edit?id=' + id + '&dataType=2'); if (e.code !== 0) return null; for (const u of (e.data.userProductList || [])) for (const i of (u.itemList || [])) if (String(i.itemId) === String(item)) return { p: Number(i.price), d: Number(i.discountPrice || 0) }; return null; };

  // FOTO: todo ativo das 3 lojas com desconto valido hoje
  VM.snap = async (key) => {
    const rows = await VM.readML(); const out = []; let ig = 0;
    for (const x of rows.values()) {
      if (!VM.SHOPS[String(x.shopId)]) continue; const s = st1(x); let d = s.d;
      if (s.igual) { const e = await VM.edit(String(x.idStr || x.id), x.itemId); if (e && e.d > 0 && e.d < e.p - 0.004) { d = e.d; ig++; } else continue; } else if (!s.has) continue;
      out.push([String(x.idStr || x.id), x.itemId, String(x.shopId), String(x.itemSku || '').trim(), s.p, d, x.listingTypeId === 'gold_pro' ? 'P' : 'C', s.f, s.ps === 'started' ? 1 : 0, Number(x.hasVariation || 0)]);
    }
    const o = { ts: new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 19), cols: 'id,item,shop,sku,price,deal,tipo,fin,started,hv', n: out.length, rows: out };
    await G.idb.set(key, JSON.stringify(o)); return { key, n: out.length, igual: ig };
  };

  // FILA. Normal: ativo, na foto, SEM desconto valido agora. Adiantar: ativo, na foto, COM desconto que acaba hoje (started).
  VM.plan = async (opt) => {
    opt = opt || {}; if (!VM.snapRows) throw new Error('carregar a foto antes: await VM.load(chave)');
    if (await VM.busy()) throw new Error('OUTRA ABA RODANDO');
    const hoje = day(), fin = opt.fin || VM.fin(); const oito = new Set(VM.OITO.map(String)), nao = new Set(VM.NAO.map(String));
    const cand = VM.snapRows.filter(r => VM.SHOPS[r[2]] && !VM.FORA.some(rx => rx.test(r[3])) && !r[9] && !nao.has(String(r[0])));
    VM.S = { st: 'sync', pos: {}, ok: 0, fail: 0 }; title();
    if (!opt.semSync) { await VM.syncIds(cand.map(r => r[0])); await sl(60000); }
    VM.S.st = 'lendo'; title();
    const cur = await VM.readML();
    const out = { dia: hoje, fin, adiantar: opt.adiantar ? 1 : 0, foto: VM.snapRows.length, cand: cand.length, lidos: cur.size, naoAtivo: 0, jaTem: 0, igual: 0, faixa: 0, semDescontoHoje: 0, fila: {}, precoMudou: 0, oito: 0 };
    const q = {}; const it = (VM.st.dia === hoje && VM.st.it) ? VM.st.it : {};
    for (const r of cand) {
      const [id, item, shop, sku, p0, d0, tipo, f0, started] = r; const x = cur.get(id);
      if (!x || x.productStatus !== 'active') { out.naoAtivo++; continue; }
      const s = st1(x);
      if (it[id] && it[id].s === 'ok') { out.jaTem++; continue; }
      if (opt.adiantar) {
        if (!started) continue;                                  // estava em campanha: nao mexer
        if ((s.has || s.igual) && s.f !== hoje) { out.jaTem++; continue; }   // desconto sem data (campanha) ou que ja vai alem de hoje: nao mexer
        if (!s.has && !s.igual) out.semDescontoHoje++;           // perdeu o desconto: so cria (del 0)
      } else {
        if (s.igual) { out.igual++; continue; }                  // indice atrasado: tem desconto (conferir no verify)
        if (s.has) { out.jaTem++; continue; }
      }
      let deal = Math.abs(s.p - p0) < 0.005 ? d0 : fl2(s.p * (d0 / p0)); if (Math.abs(s.p - p0) >= 0.005) out.precoMudou++;
      if (!started || oito.has(id)) { deal = fl2(s.p * 0.92); out.oito++; }
      if (deal >= 79 && deal <= 85.78) { out.faixa++; continue; }
      if (!(deal > 0 && deal < s.p)) continue;
      (q[shop] = q[shop] || []).push({ id, item, sku, p: s.p, deal, del: opt.adiantar && (s.has || s.igual) ? 1 : 0 });
    }
    for (const s of Object.keys(q)) out.fila[VM.SHOPS[s]] = q[s].length;
    VM.st = { dia: hoje, fin, adiantar: out.adiantar, q, it, plan: out }; await VM.save();
    VM.S = { st: 'planejado', pos: {}, ok: 0, fail: 0 }; title(); L('plano ' + JSON.stringify(out)); return out;
  };

  const chk = async (uuid, max) => { let pm = null; for (let w = 0; w < (max || 40); w++) { await sl(3000); let j = null; try { j = sess(await G.get('/api/check-process?uuid=' + encodeURIComponent(uuid))); } catch (e) { if (/SESSAO/.test(e.message)) throw e; } pm = j && j.data && j.data.processMsg; if (pm && pm.totalNum && pm.num >= pm.totalNum) break; } return pm; };
  const lote = async (shop, part) => {
    const it = VM.st.it, fin = VM.st.fin; let vivos = part;
    if (VM.st.adiantar) {
      vivos = part.filter(c => !c.del); VM.S.delF = VM.S.delF || {};
      const apagar = async (c) => { let r = null; for (let t = 0; t < 3; t++) { try { r = sess(await G.post('/api/mercado/product/delete-promotion', { id: c.id })); } catch (e) { if (/SESSAO/.test(e.message)) throw e; r = { code: -9, msg: String(e) }; } if (r.code === 0) break; await sl(1500 + 2500 * t); } return r; };
      const dels = part.filter(c => c.del);
      for (let k = 0; k < dels.length; k += VM.PAR) {
        const grp = dels.slice(k, k + VM.PAR); const rs = await Promise.all(grp.map(apagar));
        grp.forEach((c, x) => { const r = rs[x]; if (r.code === 0) { it[c.id] = { s: 'apagado', d: c.deal }; vivos.push(c); VM.S.delF[shop] = 0; } else { it[c.id] = { s: 'del falhou', m: String(r.msg || '').slice(0, 60) }; VM.S.fail++; VM.S.delF[shop] = (VM.S.delF[shop] || 0) + 1; } });
        if (VM.S.delF[shop] >= 8) break;
        await sl(200);
      }
      await VM.save(); await sl(3000);
    }
    if (!vivos.length) return 0;
    const criar = async (list) => {
      let r = null; try { r = sess(await G.pj('/api/mercado/product/batch-create-promotion', list.map(c => ({ id: c.id, dealPrice: c.deal, promotionStartDate: day(), promotionFinishDate: fin })))); } catch (e) { if (/SESSAO/.test(e.message)) throw e; r = { code: -9, msg: String(e) }; }
      const okS = new Set(), fm = {};
      if (!(r.code === 0 && r.data)) { for (const c of list) fm[c.id] = ('envio ' + r.code + ' ' + String(r.msg || '')).slice(0, 80); return { okS, fm }; }
      const pm = await chk(r.data, 70); const dd = (pm && pm.data) || {};
      for (const z of (dd.successList || [])) okS.add(String(z.id));
      for (const z of (dd.failList || [])) fm[String(z.id)] = String(z.msg || '').replace('[Mercado] Errors: ', '').slice(0, 90);
      for (const c of list) if (!okS.has(c.id) && !fm[c.id]) fm[c.id] = 'sem resposta da tarefa';
      return { okS, fm };
    };
    const res = await criar(vivos);
    // tentativa imediata: erro passageiro (rede / limite / sem resposta) e, adiantando, "No candidates" logo depois de apagar (o ML ainda nao tirou o desconto)
    for (const espera of [8000, 20000]) {
      const again = vivos.filter(c => !res.okS.has(c.id) && (TRANS.test(res.fm[c.id] || '') || (VM.st.adiantar && c.del && /No candidates/i.test(res.fm[c.id] || ''))));
      if (!again.length) break;
      await sl(espera); const r2 = await criar(again); VM.S.retry = (VM.S.retry || 0) + again.length; for (const c of again) { if (r2.okS.has(c.id)) { res.okS.add(c.id); delete res.fm[c.id]; } else if (r2.fm[c.id]) res.fm[c.id] = r2.fm[c.id]; }
    }
    for (const c of vivos) { const m = res.fm[c.id] || ''; if (res.okS.has(c.id)) { it[c.id] = { s: 'ok', d: c.deal }; VM.S.ok++; } else if (/No candidates found/i.test(m)) { it[c.id] = { s: 'ja tinha?', m, d: c.deal }; VM.S.jt = (VM.S.jt || 0) + 1; } else { it[c.id] = { s: 'falhou', m: m || 'sem resposta da tarefa', d: c.deal }; VM.S.fail++; } }
    return vivos.filter(c => res.okS.has(c.id)).length;
  };
  const fila = async (shop, k, n) => {
    const q = VM.st.q[shop] || []; let seguidos = 0; k = k || 0; n = n || 1;
    for (let i = k * VM.LOTE; i < q.length; i += VM.LOTE * n) {
      if (VM.S.stop || (VM.S.parou || '').indexOf(VM.SHOPS[shop]) >= 0) break;
      const part = q.slice(i, i + VM.LOTE).filter(c => !(VM.st.it[c.id] && VM.st.it[c.id].s === 'ok'));
      if (part.length) { const nOk = await lote(shop, part); await VM.save(); seguidos = nOk === 0 ? seguidos + 1 : 0; }
      VM.S.pos[shop] = (VM.S.pos[shop] || 0) + Math.min(VM.LOTE, q.length - i); title();
      if (seguidos >= 4) { L('PAROU ' + VM.SHOPS[shop] + ': 4 lotes seguidos sem nenhum aceito'); VM.S.parou = (VM.S.parou || '') + VM.SHOPS[shop] + ' '; break; }
      if (VM.S.delF && VM.S.delF[shop] >= 8) { L('PAROU ' + VM.SHOPS[shop] + ': apagar falhou 8 vezes seguidas'); VM.S.parou = (VM.S.parou || '') + VM.SHOPS[shop] + ' '; break; }
      if (part.length) await sl(1500);
    }
  };
  // 2a volta: so os que falharam por erro passageiro (rede / sem resposta) - 1 vez
  const segunda = async (so) => {
    for (const shop of Object.keys(VM.st.q)) {
      const again = (VM.st.q[shop] || []).filter(c => { const s = VM.st.it[c.id]; if (so && !so.has(c.id)) return false; return s && ((s.s === 'falhou' && TRANS.test(String(s.m || ''))) || s.s === 'apagado' || s.s === 'del falhou'); }).map(c => Object.assign({}, c, { del: VM.st.it[c.id].s === 'del falhou' ? 1 : 0 }));
      for (let i = 0; i < again.length && !VM.S.stop; i += VM.LOTE) { const part = again.slice(i, i + VM.LOTE); VM.S.fail = Math.max(0, VM.S.fail - part.filter(c => /falhou/.test(VM.st.it[c.id].s)).length); await lote(shop, part); await VM.save(); title(); await sl(1500); }
    }
  };
  VM.runBg = () => {
    if (!VM.st || !VM.st.q) throw new Error('rodar VM.plan antes');
    navigator.locks.request('VM_RUN', { ifAvailable: true }, async lock => {
      if (!lock) { VM.S.st = 'OUTRA ABA RODANDO'; title(); return; }
      VM.S = { st: 'rodando', pos: {}, ok: 0, fail: 0, t0: Date.now() }; title(); L('inicio fim=' + VM.st.fin + ' adiantar=' + VM.st.adiantar);
      try { const jobs = []; for (const s of Object.keys(VM.st.q)) for (let k = 0; k < VM.FILAS; k++) jobs.push(fila(s, k, VM.FILAS)); await Promise.all(jobs); if (!VM.S.stop) await segunda(); VM.S.st = VM.S.stop ? 'parado a pedido' : (VM.S.parou ? 'PAROU ' + VM.S.parou : 'fim'); }
      catch (e) { VM.S.st = 'PAROU ' + String(e && e.message || e).slice(0, 120); L(VM.S.st); }
      VM.S.t1 = Date.now(); await VM.save(); title(); L('fim ok ' + VM.S.ok + ' falha ' + VM.S.fail);
    });
    return 'lancado';
  };
  // recria (sem apagar) so quem o verify achou sem desconto; "No candidates found" logo depois de apagar = o ML ainda nao liberou o anuncio: esperar 15 a 60 min e chamar de novo
  VM.refazer = (ids) => {
    const l = (ids || VM.semIds || []).map(String); if (!l.length) return 'nada';
    navigator.locks.request('VM_RUN', { ifAvailable: true }, async lock => {
      if (!lock) { VM.S.st = 'OUTRA ABA RODANDO'; title(); return; }
      VM.S = Object.assign({}, VM.S, { st: 'refazendo', stop: 0, ok: 0, fail: 0, jt: 0 }); title(); const S0 = new Set(l);
      for (const s of Object.keys(VM.st.q)) for (const c of VM.st.q[s]) if (S0.has(c.id)) VM.st.it[c.id] = { s: 'apagado', d: c.deal };
      try { await segunda(S0); VM.S.st = 'fim'; } catch (e) { VM.S.st = 'PAROU ' + String(e && e.message || e).slice(0, 120); }
      await VM.save(); title(); L('refeitos ' + l.length + ' ok ' + VM.S.ok + ' No candidates ' + (VM.S.jt || 0) + ' falha ' + VM.S.fail);
    });
    return 'lancado';
  };
  VM.resumo = () => { const c = {}, m = {}; for (const v of Object.values((VM.st || {}).it || {})) { c[v.s] = (c[v.s] || 0) + 1; if (v.s !== 'ok') { const k = String(v.m || '').slice(0, 50); m[k] = (m[k] || 0) + 1; } } return { S: VM.S, c, m }; };
  // conferencia por sync + releitura do indice ("IGUAL" conta como com desconto; amostra pelo edit se quiser certeza)
  VM.verify = async () => {
    const ids = Object.keys(VM.st.it || {}); if (!ids.length) return { n: 0 };
    VM.S.st = 'conferindo'; title(); await VM.syncIds(ids); await sl(75000);
    const cur = await VM.readML(); const res = { n: ids.length, com: 0, igual: 0, sem: 0, naoAtivo: 0, fimErrado: 0, velho: 0, semLista: [] }; VM.semIds = [];
    for (const id of ids) { const x = cur.get(id); if (!x) { res.naoAtivo++; continue; } const s = st1(x); if (s.has) { res.com++; if (s.f && s.f !== VM.st.fin) res.fimErrado++; } else if (s.igual) res.igual++; else { if (s.velho) { res.velho++; const e = await VM.edit(id, x.itemId); if (e && e.d > 0 && e.d < e.p - 0.004) { res.com++; continue; } } res.sem++; VM.semIds.push(id); if (res.semLista.length < 60) res.semLista.push(VM.SHOPS[String(x.shopId)] + ' ' + String(x.itemSku || '') + ' ' + x.itemId + ' ' + (VM.st.it[id].s || '') + ' ' + String(VM.st.it[id].m || '').slice(0, 40)); } }
    VM.S.st = 'conferido'; VM.ver = res; title(); L('conferido ' + JSON.stringify(res).slice(0, 300)); return res;
  };
})();
