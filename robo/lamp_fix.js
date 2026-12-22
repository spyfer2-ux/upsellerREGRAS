// robo/lamp_fix.js - POE A LINHA DE LAMPADA NA DESCRICAO DOS KITS QUE NAO FALAM DE LAMPADA (README 194)
// Dono, 08/12/2026 (prints da MULTIPARTS, kit Gol G4 com lampada H3 + pingo na foto e descricao sem lampada):
//   "Nao consta lampada na descricao, os clientes estao perguntando se tem lampada e a IA diz que nao pq ela se baseia na descricao.
//    Veja isso em todas as lojas" -> levantamento (194) -> "Sim" para a proposta: grupo A (outros anuncios do mesmo SKU ja dizem que vai
//    lampada) + os 55 desses SKUs que diziam "nao acompanha" + 4 kits cuja foto mostra lampada (SSS011VW, SSS408FD, SSS409FD,
//    SSS529TA-DLT619) + Led -M (SSS905RN-DLT622-MH8 "01 Par Super Led 6000K" -> "01 Par de Lampadas Super LED 6000K H8", SSS710CV-MHB4).
//    Magalu fora. NAO mexe em LED de fabrica, kit com foto sem lampada e grupo C (Polo, Prisma, Hilux, Celta = "nao acompanha").
// Uso (aba PROPRIA do UpSeller, depois de gerson_lib + await __G.boot() + G3 (__dayBoot) + (0,eval)(await __G.idb.get('G3_BOOT2'))):
//   (0,eval)(await (await fetch('https://raw.githubusercontent.com/spyfer2-ux/upsellerREGRAS/main/robo/lamp_fix.js')).text());
//   await LF.init();            // lista do levantamento (IndexedDB LAMP_SURVEY_0812) sem Magalu -> 1.540 anuncios
//   LF.dry();                   // simulacao: le todas as descricoes e monta o texto novo (LF.D.stat / LF.D.samp / LF.D.bad)
//   LF.bg(async () => { await LF.runTK(); await LF.runML(); await LF.runSP(); }, 'lote');   // UMA plataforma por vez
//   LF.txt();                   // andamento; estado no IndexedDB FX_LAMP_0812 (retoma: LF.init() e LF.bg de novo)
//   LF.verify();                // sync + releitura: quantos ja falam de lampada por loja (LF.V)
// ARMADILHAS (08/12): o Editar em Massa da Shopee e UMA tarefa por vez na conta - lotes de lojas diferentes em paralelo sao
//   descartados ("dropped") e voltam depois de 60 s; ~6 s por anuncio. Shopee junto com o editor do ML na mesma aba trava a aba
//   (README 87.4). Anuncio da Shopee com variacao fica de fora do lote (opt.var so depois de testar 1). A aba criada pelo Claude
//   fecha quando o turno termina: segurar o turno com sleep no Bash e conferir a cada poucos minutos.
(function () {
  const G = window.G3, GG = window.__G, F = G && G.FIX;
  if (!F || !F.mlSave2 || !F.tkSaveApi || !F.tkBuild) throw new Error('LF: carregar G3_BOOT2 antes');
  const LF = window.LF = { S: { st: 'idle', fase: '', log: [] }, stop: false, key: 'FX_LAMP_0812' };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const L = s => { LF.S.log.push(new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 19) + ' ' + s); if (LF.S.log.length > 400) LF.S.log.splice(0, 100); };
  const sess = r => { if (r && (r.code === 2001 || /validated\.failed/.test(String(r.msg)))) throw new Error('SESSAO DO UPSELLER CAIU (2001)'); return r; };
  const pj = async (u, b) => sess(await G.pj(u, b));
  const get = async u => sess(await G.get(u));
  const post = async (u, b) => sess(await GG.post(u, b));
  const num = x => Number(x) || 0;

  // ---------- texto ----------
  // linha que fala de lampada SEM prometer (encaixe, potencia, "suporta", "utilize", "danos", "super brancas") nao conta
  const CLEAN = /(encaixe|soquete|pot[êe]ncia|suport|utiliz|danos|super ?brancas?|compat[íi]ve(l|is) com l[âa]mpadas|aconselhamos|recomendamos)/i;
  const INC = /(par de l[âa]mpadas|\b\d{1,2}\s*l[âa]mpadas|acompanha[^.\n]{0,80}l[âa]mpada|l[âa]mpadas?[^.\n]{0,50}brinde|brinde[^.\n]{0,40}l[âa]mpada|com l[âa]mpadas|l[âa]mpadas? (hal[óo]gen|super ?led|led|xenon|comu))/i;
  const NEGANY = /n[ãa]o acompanha[^.\n]{0,30}l[âa]mpada|sem l[âa]mpada/i;
  const STRONG = /(par de l[âa]mpadas|\b\d{1,2}\s*l[âa]mpadas)/i;
  const toLines = (s, html) => { s = String(s || ''); if (html) s = s.replace(/<\s*br\s*\/?>/gi, '\n').replace(/<\/(p|li|div|h\d)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&'); return s.split('\n'); };
  const hasInc = (s, html) => INC.test(toLines(s, html).filter(l => !CLEAN.test(l)).join('\n'));
  const hasNeg = (s, html) => NEGANY.test(toLines(s, html).join('\n'));
  LF.hasInc = hasInc; LF.hasNeg = hasNeg;

  // frase de cada SKU = a mais usada nos anuncios do mesmo SKU que ja falam de lampada (lida em 08/12); {E} = encaixe do anuncio
  const H35 = '01 Par de Lâmpadas Halógenas {E} de 35W (Brinde sem garantia comercial adicional)', HB = '01 Par de Lâmpadas Halógenas {E} (Brinde sem garantia)', H2 = '02 Lâmpadas Halógenas {E} (brinde, sem garantia)';
  LF.LINE = { SSS240FT: HB, SSS130FT: H35, SSS603MS: H35, SSS037VW: H35, SSS1103CT: H35, SSS905RN: H35, SSS069VW: H35, SSS166FT: H35, SSS518TA: H35, SSS716CV: H2, SSS303NS: H2, SSS405FD: H2, SSS726CV: HB, SSS713CV: HB,
    SSS091VW: '01 Par de Lâmpadas Halógenas {E} Amarelas (Brinde sem garantia)', 'SSS905RN-V': '02 Lâmpadas Halógenas {E} (Brinde)', SSS414FD: '01 Par de Lâmpadas Halógenas {E} (Brinde sem garantia comercial adicional)',
    SSS313NS: '01 Par de Lâmpadas Halógenas {E} (Sem garantia comercial adicional)', SSS013VW: '02 Lâmpadas Halógenas {E} (brinde) já instaladas no farol', SSS712CV: '01 Par de Lâmpadas Halógenas {E} já instaladas nos faróis (Brinde sem garantia)',
    SSS002VW: '02 Lâmpadas Halógenas {E} (Comum - Brinde, sem garantia)', SSS907RN: '02 Lâmpadas Halógenas {E} (Comum - Brinde, sem garantia)', SSS204HD: '01 Par de Lâmpadas Halógenas {E}', SSS901RN: '01 Par de Lâmpadas Halógenas {E}', SSS743CV: '01 Par de Lâmpadas Halógenas {E}',
    SSS1306HY: '01 Par de Lâmpadas Halógenas {E} 35W (já instaladas no farol)', SSS057VW: '01 Par de Lâmpadas Halógenas Amarelas {E} (Brinde sem garantia) já instaladas no farol', SSS033HY: '02 Lâmpadas Halógenas {E}',
    SSS004VW: '01 Par de Lâmpadas Halógenas {E} (brinde, não possuem garantia)', SSS022VW: '01 Par de Lâmpadas Halógenas {E} (brinde, não possuem garantia)', SSS714CV: '01 Par de Lâmpadas Halógenas {E} 4300K Amarelas (brinde, sem garantia)', SSS202HD: '01 Par de Lâmpadas Halógenas {E} (Brinde sem garantia comercial adicional)',
    SSS137FT: '01 Par de Lâmpadas Halógenas {E} (Brinde)', SSS507TA: '01 Par de Lâmpadas Halógenas {E} Amarelas', 'SSS905RN-DLT622-MH8': '01 Par de Lâmpadas Super LED 6000K {E}', 'SSS710CV-MHB4': '01 Par de Lâmpadas Super LED 6000K {E}',
    SSS011VW: HB, SSS408FD: HB, SSS409FD: HB, 'SSS529TA-DLT619': HB };
  // encaixe padrao quando a descricao nao diz (SSS202HD e SSS529TA-DLT619 ficam sem encaixe na frase)
  LF.ENC = { SSS240FT: 'H1', SSS166FT: 'H1', SSS130FT: 'H8', SSS603MS: 'H8', SSS1103CT: 'H8', SSS905RN: 'H8', 'SSS905RN-V': 'H8', SSS069VW: 'H8', SSS518TA: 'H8', SSS313NS: 'H8', SSS002VW: 'H8', SSS907RN: 'H8', SSS204HD: 'H8', SSS901RN: 'H8', SSS1306HY: 'H8', SSS033HY: 'H8', SSS137FT: 'H8', SSS409FD: 'H8', 'SSS905RN-DLT622-MH8': 'H8',
    SSS037VW: 'HB4', SSS405FD: 'HB4', SSS414FD: 'HB4', SSS004VW: 'HB4', SSS022VW: 'HB4', SSS507TA: 'HB4', SSS408FD: 'HB4', 'SSS710CV-MHB4': 'HB4', SSS716CV: 'H27', SSS303NS: 'H3', SSS726CV: 'H3', SSS713CV: 'H3', SSS091VW: 'H3', SSS013VW: 'H3', SSS712CV: 'H3', SSS057VW: 'H3', SSS743CV: 'H3', SSS714CV: 'H3', SSS011VW: 'H3' };
  LF.lineFor = r => { const tpl = LF.LINE[r.sku] || (r.g === 'MX' ? '01 Par de Lâmpadas Super LED 6000K {E}' : HB); const e = (r.enc && /^(H\d+|HB\d)$/i.test(r.enc)) ? r.enc.toUpperCase() : (LF.ENC[r.sku] || ''); return tpl.replace('{E}', e).replace(/\s{2,}/g, ' ').trim(); };

  // onde entra: ultimo item da lista "Conteudo da Embalagem" (mesmo marcador "- " / "• "); senao na frase "Kit Contem: a, b, c.";
  //   senao uma linha "Acompanha: ..." no fim. "Nao acompanha lampada" sai (parenteses ou linha inteira).
  const HDR_STAND = /^\s*(conte[úu]do da embalagem|conte[úu]do do kit|conte[úu]do|itens inclusos|itens do kit|o kit cont[ée]m|kit cont[ée]m|o kit acompanha|o que vem no kit|vem no kit|acompanha|o que acompanha)\s*:?\s*$/i;
  const HDR_INLINE = /^\s*[-•*]?\s*(conte[úu]do da embalagem|conte[úu]do do kit|itens inclusos|o kit cont[ée]m|kit cont[ée]m|o kit acompanha)\s*:\s*\S/i;
  const ITEM = /^\s*([-•*✓✔►▪●]|\d{1,2}\s*(x\s*)?[A-Za-zÀ-ú(])/;
  const NEGP = /\s*\(\s*n[ãa]o acompanha[^)]{0,40}\)/gi;
  const NEGL = /^\s*[-•*]?\s*n[ãa]o acompanha(m)?\s+(as\s+)?l[âa]mpadas?\s*[;.!]?\s*$/i;
  const LED = /(\b0?1\s+)?par\s+(?:de\s+)?super\s*led(\s*6000\s*k)?(?!\s*l[âa]mp)/i;
  const fixPlain0 = (d, r) => {
    const line = LF.lineFor(r); let s = String(d || ''); const how = [];
    if (NEGANY.test(s)) { const s0 = s; s = s.replace(NEGP, ''); s = s.split('\n').filter(l => !NEGL.test(l)).join('\n'); if (s !== s0) how.push('neg'); }
    if (r.g === 'MX' && !hasInc(s) && LED.test(s)) { s = s.replace(LED, (m0, a) => (a || '01 ') + line.replace(/^0?1\s+/, '')); how.push('led'); }
    if (!hasInc(s)) {
      const ls = s.split('\n'); let done = false; const h = ls.findIndex(l => HDR_STAND.test(l));
      if (h >= 0) { let j = h + 1, last = -1; while (j < ls.length) { if (!ls[j].trim()) { if (last >= 0) break; j++; continue; } if (ITEM.test(ls[j])) { last = j; j++; continue; } break; }
        if (last >= 0) { const pre = (ls[last].match(/^\s*([-•*✓✔►▪●]+\s*)/) || [])[1] || ''; ls.splice(last + 1, 0, pre + line); how.push('lista'); done = true; } }
      if (!done) { const k = ls.findIndex(l => HDR_INLINE.test(l)); if (k >= 0) { ls[k] = ls[k].replace(/\s*[.;]?\s*$/, '') + ', ' + line + '.'; how.push('inline'); done = true; } }
      if (!done) { ls.push(''); ls.push('Acompanha: ' + line); how.push('fim'); }
      s = ls.join('\n');
    }
    return { d: s, how: how.join('+') || 'igual', ok: hasInc(s) && !hasNeg(s), line };
  };
  // tirou o "nao acompanha" e o texto so fala de lampada solta ("lampadas halogenas sao brinde") -> poe a linha tambem
  LF.fixPlain = (d, r) => { const f = fixPlain0(d, r); if (/neg/.test(f.how) && !/lista|inline|fim/.test(f.how) && !STRONG.test(f.d)) { const f2 = fixPlain0(f.d.replace(/l[âa]mpadas? hal[óo]genas? s[ãa]o brinde/gi, 'BRINDEX'), r); return { d: f2.d.replace(/BRINDEX/g, 'lâmpadas halógenas são brinde'), how: f.how + '+' + f2.how, ok: hasInc(f2.d) && !hasNeg(f2.d), line: f.line }; } return f; };
  LF.fixHtml = (d, r) => {   // TikTok: <p>Conteudo da Embalagem:</p><p>- 02 ...<br>- 01 ...</p>
    const line = LF.lineFor(r); let s = String(d || ''); const how = [];
    if (hasNeg(s, 1)) { const s0 = s; s = s.replace(NEGP, '');
      s = s.replace(/<br\s*\/?>\s*[-•*]?\s*n[ãa]o acompanha(m)?\s+(as\s+)?l[âa]mpadas?\s*[;.!]?\s*(?=<)/gi, '');
      s = s.replace(/<p[^>]*>\s*[-•*]?\s*n[ãa]o acompanha(m)?\s+(as\s+)?l[âa]mpadas?\s*[;.!]?\s*<\/p>/gi, '');
      s = s.replace(/(<p[^>]*>)\s*[-•*]?\s*n[ãa]o acompanha(m)?\s+(as\s+)?l[âa]mpadas?\s*[;.!]?\s*<br\s*\/?>/gi, '$1');
      if (s !== s0) how.push('neg'); }
    if (r.g === 'MX' && !hasInc(s, 1) && LED.test(s)) { s = s.replace(LED, (m0, a) => (a || '01 ') + line.replace(/^0?1\s+/, '')); how.push('led'); }
    if (!hasInc(s, 1)) {
      const U = []; const re = /(<p[^>]*>|<br\s*\/?>|<li[^>]*>|<strong>|<b>|<span[^>]*>)([^<]*)/gi; let m; while ((m = re.exec(s))) U.push({ tag: m[1].toLowerCase(), text: m[2], end: m.index + m[0].length });
      const dec = t => t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim(); let out = null;
      const h = U.findIndex(u => HDR_STAND.test(dec(u.text)));
      if (h >= 0) { let j = h + 1, last = -1; while (j < U.length) { const t = dec(U[j].text); if (!t) { if (last >= 0 && /^<(p|li)/.test(U[j].tag)) break; j++; continue; } if (ITEM.test(t)) { last = j; j++; continue; } break; }
        if (last >= 0) { const u = U[last]; const pre = (dec(u.text).match(/^\s*([-•*✓✔►▪●]+\s*)/) || [])[1] || '';
          if (u.tag.indexOf('<li') === 0) { const k = s.indexOf('</li>', u.end); const pos = k >= 0 ? k + 5 : u.end; out = s.slice(0, pos) + '<li>' + line + '</li>' + s.slice(pos); }
          else out = s.slice(0, u.end) + '<br>' + pre + line + s.slice(u.end); how.push('lista'); } }
      if (!out) { const k = U.findIndex(u => HDR_INLINE.test(dec(u.text))); if (k >= 0) { const u = U[k]; const t = u.text; out = s.slice(0, u.end - t.length) + t.replace(/\s*[.;]?\s*$/, '') + ', ' + line + '.' + s.slice(u.end); how.push('inline'); } }
      if (!out) { out = s + '<p>Acompanha: ' + line + '</p>'; how.push('fim'); }
      s = out;
    }
    return { d: s, how: how.join('+') || 'igual', ok: hasInc(s, 1) && !hasNeg(s, 1), line };
  };

  // ---------- espera / estado ----------
  const proc = async (key, maxMs) => { const t0 = Date.now(); let last = null, seen = 0, zero = 0; while (Date.now() - t0 < (maxMs || 180000)) { await sleep(5000); let j = null; try { j = await G.get('/api/check-process?uuid=' + encodeURIComponent(key)); } catch (e) { continue; } const pm = j && j.data && j.data.processMsg; if (!pm) { if (seen || ++zero > 4) return last; continue; } last = pm; const n = num(pm.num), t = num(pm.totalNum); if (t > 0) seen = 1; else zero++; if (t > 0 && n >= t) return pm; if ((seen && t === 0) || zero > 6) return pm; } return last; };
  const waitTask = async (key, n) => { let seen = false, last = null; const t0 = Date.now(); while (Date.now() - t0 < Math.max(60000, n * 9000)) { await sleep(5000); let cp = null; try { cp = await G.get('/api/check-process?uuid=' + encodeURIComponent(key)); } catch (e) { continue; } const pm = cp && cp.data && cp.data.processMsg; if (pm && pm.totalNum > 0) { seen = true; last = pm; if (pm.num >= pm.totalNum) return { state: 'done', pm }; } else if (seen) return { state: 'expired', pm: last }; else if (Date.now() - t0 > 30000) return { state: 'dropped' }; } return { state: seen ? 'timeout' : 'dropped', pm: last }; };
  LF.load = async () => { let s = await GG.idb.get(LF.key); if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { s = null; } } LF.st = s || { v: 1, sp: { done: {}, fail: {}, skip: {} }, tk: { done: {}, fail: {}, skip: {} }, ml: { done: {}, fail: {}, skip: {} }, fases: {} }; return LF.st; };
  LF.save = () => GG.idb.set(LF.key, LF.st);
  LF.init = async () => { await LF.load(); const sv = await GG.idb.get('LAMP_SURVEY_0812'); LF.rows = (sv.rows || []).filter(x => ['A', 'Aneg', 'Bfoto', 'MX'].includes(x.g) && String(x.shop) !== '1134187').map(x => Object.assign({}, x, { id: String(x.id) })); const c = {}; LF.rows.forEach(x => c[x.pl] = (c[x.pl] || 0) + 1); return 'LF rows ' + LF.rows.length + ' ' + JSON.stringify(c); };
  LF.getDesc = async x => { if (x.pl === 'ML') { const e = await get('/api/mercado/user-product/edit?id=' + x.id + '&dataType=2'); const d = e.data || {}; const ups = d.userProductList || []; const u = ups.find(z => String(z.idStr || z.id) === x.id) || ups[0] || {}; return String(((u.itemList || [])[0] || {}).description || ''); } if (x.pl === 'TK') { const e = await get('/api/tiktok/product/edit?id=' + x.id); return String((e.data || {}).description || ''); } const r = await pj('/api/shopee/product/batch-edit-index', [x.id]); return String(((r.data || [])[0] || {}).description || ''); };
  LF.sync = async (pl, ids) => { const url = pl === 'ML' ? '/api/mercado/product/sync' : pl === 'SP' ? '/api/shopee/product/sync' : '/api/tiktok/product/sync'; for (let i = 0; i < ids.length; i += 100) { const r = await post(url, { ids: ids.slice(i, i + 100).join(',') }); if (r.code === 0 && typeof r.data === 'string') await proc(r.data, 6 * 60e3); await sleep(1500); } };

  // ---------- simulacao ----------
  LF.dry = () => { if (LF.D && LF.D.st === 'run') return 'ja'; const D = LF.D = { st: 'run', n: 0, stat: {}, bad: [], samp: {}, hv: 0, long: 0 };
    const reg = (x, d0, f, hv) => { const k = x.pl + ' ' + f.how + (f.ok ? '' : ' NAO-OK'); D.stat[k] = (D.stat[k] || 0) + 1; if (!f.ok) D.bad.push(x.pl + ' ' + x.shop + ' ' + x.g + ' ' + x.sku + ' ' + x.id + ' ' + f.how); if (hv) D.hv++; if (x.pl === 'SP' && f.d.length > 3000) D.long++; const sk = x.pl + ' ' + f.how + ' ' + x.g; if (!D.samp[sk]) D.samp[sk] = { x: x.pl + ' ' + x.shop + ' ' + x.sku + ' ' + x.id, line: f.line, before: d0, after: f.d }; D.n++; };
    (async () => { try {
      const sp = LF.rows.filter(x => x.pl === 'SP'); for (let i = 0; i < sp.length; i += 20) { const part = sp.slice(i, i + 20); const by = {}; part.forEach(x => by[x.id] = x); const r = await pj('/api/shopee/product/batch-edit-index', part.map(x => x.id)); for (const p of (r.data || [])) { const x = by[String(p.idStr)]; if (!x) continue; const f = LF.fixPlain(p.description, x); reg(x, String(p.description || ''), f, p.hasVariation && (p.variations || []).length); } D.fase = 'SP ' + (i + part.length); await sleep(300); }
      for (const x of LF.rows.filter(x => x.pl !== 'SP')) { const d0 = await LF.getDesc(x); const f = x.pl === 'TK' ? LF.fixHtml(d0, x) : LF.fixPlain(d0, x); reg(x, d0, f, 0); D.fase = x.pl + ' ' + D.n; await sleep(120); }
      D.st = 'fim'; } catch (e) { D.st = 'erro ' + e.message; } })(); return 'bg'; };

  // ---------- gravacao ----------
  LF.runSP = async (list, opt) => { opt = opt || {}; const S = LF.st.sp; const want = (list || LF.rows.filter(x => x.pl === 'SP')).filter(x => !S.done[x.id] && !(S.skip[x.id] && !(opt.var && S.skip[x.id] === 'variacao'))); const byShop = {}; for (const x of want) (byShop[x.shop] = byShop[x.shop] || []).push(x);
    for (const sh of Object.keys(byShop)) { const rows = byShop[sh];
      for (let k = 0; k < rows.length && !LF.stop; k += 20) { const part = rows.slice(k, k + 20); LF.S.fase = 'Shopee ' + sh + ' ' + (k + part.length) + '/' + rows.length; const by = {}; part.forEach(x => by[x.id] = x);
        const r = await pj('/api/shopee/product/batch-edit-index', part.map(x => x.id)); const items = [];
        for (const p of (r.data || [])) { const id = String(p.idStr); const x = by[id]; if (!x) continue;
          if (p.hasVariation && (p.variations || []).length && !opt.var) { S.skip[id] = 'variacao'; continue; }
          const f = LF.fixPlain(p.description, x); if (f.how === 'igual') { S.done[id] = 'igual'; delete S.skip[id]; continue; } if (!f.ok) { S.skip[id] = 'texto ' + f.how; continue; } if (f.d.length > 3000) { S.skip[id] = 'passa de 3000'; continue; }
          const R = { newTitle: p.name, newDesc: f.d, newSku: '' }; if (!GG.needsSave(p, R)) { S.done[id] = 'igual'; continue; } items.push(GG.buildSaveItem(p, R)); }
        if (!items.length) { await LF.save(); continue; }
        let sv = null, w = null; for (let tr = 0; tr < 4; tr++) { sv = await GG.saveBatch(items); sess(sv); if (sv.code !== 0) break; w = await waitTask(sv.data, items.length); if (w.state !== 'dropped') break; L('Shopee lote descartado, esperando 60 s'); await sleep(60000); }
        if (!sv || sv.code !== 0 || !w || w.state === 'dropped') { L('Shopee save ' + JSON.stringify(sv).slice(0, 120) + ' ' + (w ? w.state : '')); for (const it of items) S.fail[it.id] = 'save ' + (w ? w.state : (sv && sv.code)); await LF.save(); continue; }
        const pm = w.pm || {}; const fl = ((pm.data || {}).failList || []).concat((pm.data || {}).duplicateList || []); const bad = {}; for (const f of fl) bad[String(f.id)] = JSON.stringify(f).slice(0, 150);
        for (const it of items) { if (bad[String(it.id)]) S.fail[it.id] = bad[String(it.id)]; else { S.done[it.id] = w.state; delete S.fail[it.id]; delete S.skip[it.id]; } }
        L('Shopee ' + sh + ' lote ' + items.length + ' ' + w.state + ' falhas ' + fl.length); await LF.save(); await sleep(1500); } } };
  LF.runTK = async list => { const S = LF.st.tk; const q = (list || LF.rows.filter(x => x.pl === 'TK')).filter(x => !S.done[x.id] && !S.skip[x.id]); let n = 0;
    for (const x of q) { if (LF.stop) break; let r = null;
      try { const b = await F.tkBuild(x.id, {}); if (!b) r = { err: 'edit vazio' }; else { const d0 = String(b.d.description || ''); const f = LF.fixHtml(d0, x); if (f.how === 'igual') r = { ok: true, same: 1 }; else if (!f.ok) r = { skip: 'texto ' + f.how }; else r = await F.tkSaveApi({ id: x.id }, { title: undefined, desc: f.d }); } }
      catch (e) { if (/SESSAO/.test(e.message)) throw e; r = { err: 'exc ' + e.message }; }
      if (r.skip) S.skip[x.id] = r.skip; else if (r.ok) { S.done[x.id] = r.same ? 'igual' : 1; delete S.fail[x.id]; } else S.fail[x.id] = String(r.err || '').slice(0, 160);
      n++; if (n % 5 === 0) await LF.save(); LF.S.fase = 'TikTok ' + n + '/' + q.length; await sleep(800); }
    await LF.save(); };
  LF.runML = async list => { const S = LF.st.ml; const q = (list || LF.rows.filter(x => x.pl === 'ML')).filter(x => !S.done[x.id] && !S.skip[x.id]); let n = 0;
    for (const x of q) { if (LF.stop) break; let r = null;
      try { const e = await get('/api/mercado/user-product/edit?id=' + x.id + '&dataType=2'); const d = e.data;
        if (!d) r = { err: 'edit vazio' }; else { const ups = d.userProductList || []; const u = ups.find(z => String(z.idStr || z.id) === x.id) || ups[0] || {}; const desc = String(((u.itemList || [])[0] || {}).description || '');
          if (!desc) r = { err: 'descricao vazia' }; else { const f = LF.fixPlain(desc, x); if (f.how === 'igual') r = { ok: true, same: 1 }; else if (!f.ok) r = { skip: 'texto ' + f.how };
            else { for (let t = 0; t < 2; t++) { try { r = await F.mlSave2({ id: x.id }, { title: undefined, desc: f.d }); } catch (er) { r = { err: 'exc ' + er.message }; } if (r && r.ok) break; const fr = document.getElementById('g3ed'); if (fr) fr.remove(); await sleep(1500); } } } } }
      catch (e) { if (/SESSAO/.test(e.message)) throw e; r = { err: 'exc ' + e.message }; }
      if (r && r.skip) S.skip[x.id] = r.skip; else if (r && r.ok) { S.done[x.id] = r.same ? 'igual' : 1; delete S.fail[x.id]; } else S.fail[x.id] = String((r && r.err) || '').slice(0, 160);
      n++; if (n % 5 === 0) await LF.save(); LF.S.fase = 'ML ' + n + '/' + q.length + ' (ok ' + Object.keys(S.done).length + ', falha ' + Object.keys(S.fail).length + ')';
      if (n % 20 === 0) { const fr = document.getElementById('g3ed'); if (fr) { fr.src = 'about:blank'; await sleep(300); fr.remove(); } } }
    await LF.save(); };
  LF.bg = (fn, label) => { if (LF.S.st === 'run') return 'ja esta rodando: ' + LF.S.fase; LF.S.st = 'run'; LF.stop = false; LF.S.t0 = Date.now(); LF.S.label = label || '';
    (async () => { try { await fn(); LF.S.st = LF.stop ? 'parado' : 'fim'; } catch (e) { LF.S.st = 'erro ' + e.message; L('ERRO ' + e.message); } LF.S.min = Math.round((Date.now() - LF.S.t0) / 60000); try { await LF.save(); } catch (e) { } })(); return 'bg'; };

  // ---------- conferencia: sync + releitura ----------
  LF.verify = () => { const V = LF.V = { st: 'run', res: {}, no: [] };
    const reg = (x, d, html) => { const ok = hasInc(d, html) && !hasNeg(d, html); const k = x.pl + ' ' + x.shop; V.res[k] = V.res[k] || { n: 0, ok: 0 }; V.res[k].n++; if (ok) V.res[k].ok++; else V.no.push(x.pl + ' ' + x.shop + ' ' + x.sku + ' ' + x.id); };
    (async () => { try { const by = pl => LF.rows.filter(x => x.pl === pl);
      for (const pl of ['TK', 'SP', 'ML']) { V.fase = 'sync ' + pl; await LF.sync(pl, by(pl).map(x => x.id)); }
      V.fase = 'releitura SP'; const sp = by('SP'); for (let i = 0; i < sp.length; i += 20) { const part = sp.slice(i, i + 20); const m = {}; part.forEach(x => m[x.id] = x); const r = await pj('/api/shopee/product/batch-edit-index', part.map(x => x.id)); for (const p of (r.data || [])) { const x = m[String(p.idStr)]; if (x) reg(x, String(p.description || ''), 0); } await sleep(300); }
      for (const x of by('TK').concat(by('ML'))) { V.fase = 'releitura ' + x.pl; const d = await LF.getDesc(x); reg(x, d, x.pl === 'TK' ? 1 : 0); await sleep(120); }
      V.st = 'fim'; } catch (e) { V.st = 'erro ' + e.message; } })(); return 'bg'; };
  LF.txt = () => { const c = o => Object.keys(o || {}).length; const s = LF.st; const grp = o => { const g = {}; for (const v of Object.values(o || {})) { const m = String(v).slice(0, 60); g[m] = (g[m] || 0) + 1; } return Object.entries(g).map(e => e[1] + 'x ' + e[0]).join(', '); };
    return ['LAMPADA ' + LF.S.st + ' (' + LF.S.label + ' / ' + LF.S.fase + ')', 'SP ok ' + c(s.sp.done) + ' falha ' + c(s.sp.fail) + ' pulado ' + c(s.sp.skip) + ' [' + grp(s.sp.skip) + '] [' + grp(s.sp.fail) + ']', 'TK ok ' + c(s.tk.done) + ' falha ' + c(s.tk.fail) + ' pulado ' + c(s.tk.skip) + ' [' + grp(s.tk.fail) + ']', 'ML ok ' + c(s.ml.done) + ' falha ' + c(s.ml.fail) + ' pulado ' + c(s.ml.skip) + ' [' + grp(s.ml.fail) + ']', 'log: ' + LF.S.log.slice(-5).join(' // ')].join('\n'); };
  return 'lamp_fix ok';
})();
