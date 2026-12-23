// robo/titulo_export.js - TEXTO GRANDE DA PAGINA PARA O CLAUDE PELO TITULO DA ABA (22/12/2026, README 67.20)
// Para quando o resultado das ferramentas do Chrome nao chega (2 paineis respondendo: get_page_text / read_page voltam "failed").
// O titulo da aba chega inteiro ate ~4.090 caracteres pelo tabs_context_mcp. O texto vai compactado (gzip) em base64url, em pedacos de 3.900:
//   "<TAG> k/N <pedaco> FIMXP"  (base64url nao tem espaco, = & ? ; -> nada e bloqueado nem juntado pela leitura)
// Uso na aba:  (0,eval)(await (await fetch('https://raw.githubusercontent.com/spyfer2-ux/upsellerREGRAS/main/robo/titulo_export.js')).text());
//   const N = await TX.mk('XPA', texto);   // prepara; N = numero de pedacos
//   TX.sh('XPA', k)                        // mostra o pedaco k (0..N-1) no titulo; ler com tabs_context_mcp antes de pedir o proximo
// No sandbox:  python3 robo/unchunk.py XPA saida.txt   (junta os pedacos do registro da sessao, decodifica, descompacta) e conferir pelo hash
window.TX = {
  c: {},
  async mk(tag, txt) {
    const gz = new Uint8Array(await new Response(new Blob([txt]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    let b = ''; for (let i = 0; i < gz.length; i += 0x8000) b += String.fromCharCode.apply(null, gz.subarray(i, i + 0x8000));
    const b64 = btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const N = Math.ceil(b64.length / 3900); this.c[tag] = { b64, N, len: txt.length };
    return N;
  },
  sh(tag, k) { const c = this.c[tag]; document.title = tag + ' ' + k + '/' + c.N + ' ' + c.b64.slice(k * 3900, (k + 1) * 3900) + ' FIMXP'; return k + '/' + c.N; }
};
