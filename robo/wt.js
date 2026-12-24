// robo/wt.js (23/12/2026) - TIMER EM WEB WORKER para a aba propria do Claude quando ela fica escondida (README 210.3, 67.21 e 229.4)
// Com a aba escondida o Chrome limita os timers da pagina a ~1 por minuto (intensive throttling): cada sleep de um lote vira ~1 minuto.
// O timer dentro de um Worker nao sofre esse limite. Este arquivo troca window.setTimeout / clearTimeout por um timer de Worker (blob;
// o app.upseller.com nao tem CSP). O setInterval NAO e trocado (as libs so usam para o titulo da aba).
// Uso (aba PROPRIA, antes de qualquer lote):
//   (0,eval)(await (await fetch('https://raw.githubusercontent.com/spyfer2-ux/upsellerREGRAS/main/robo/wt.js')).text());   // window.__WT === 1
(() => {
  if (window.__WT) return;
  const src = "const T={};onmessage=e=>{const d=e.data;if(d.c==='s'){T[d.id]=setTimeout(()=>{delete T[d.id];postMessage(d.id)},d.ms)}else{clearTimeout(T[d.id]);delete T[d.id]}}";
  const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  const cb = {}; let seq = 1e9;
  w.onmessage = e => { const f = cb[e.data]; if (f) { delete cb[e.data]; try { f(); } catch (err) { console.error(err); } } };
  const oST = window.setTimeout.bind(window), oCT = window.clearTimeout.bind(window);
  window.setTimeout = (fn, ms, ...a) => { if (typeof fn !== 'function') return oST(fn, ms, ...a); const id = ++seq; cb[id] = () => fn(...a); w.postMessage({ c: 's', id, ms: ms || 0 }); return id; };
  window.clearTimeout = id => { if (cb[id]) { delete cb[id]; w.postMessage({ c: 'c', id }); } else oCT(id); };
  window.__WT = 1;
})();
