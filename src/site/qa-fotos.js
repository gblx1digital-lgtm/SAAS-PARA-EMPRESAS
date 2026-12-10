/**
 * As medições das fotos reais na conferência no navegador (só nos sites com a marca fotos: 2 no DNA:
 * src/site/criativo/fotos.js), depois de rolar a página inteira (as fotos carregadas e os créditos no lugar):
 * - banco: imagens de banco ou ilustrativas (nenhuma pode aparecer: o site usa só fotos da própria empresa);
 * - semCredito: as fotos do Google à vista sem o crédito (o selo "Google Maps" com quem publicou, por cima da parte da
 *   foto que aparece, ou a legenda da foto com o crédito);
 * - textoSobre: as fotos do Google com texto da página por cima (a regra de exibição do Google: a foto não pode ser
 *   coberta). Cada foto vai para o meio da tela e a conferência olha o que está por cima dela em 25 pontos; o que fica
 *   preso na tela (o cabeçalho, a barra do celular, a faixa da demonstração) não conta;
 * - repetidas: a mesma foto em mais de um lugar da página (a foto ampliada não conta);
 * - quebradas: as fotos autorizadas que não carregaram;
 * - desenhos: a regra das fotos reais (nada desenhado no lugar de foto): a ilustração da abertura e qualquer desenho
 *   grande (um SVG de 140 px ou mais nos dois lados) fora dos botões, do mapa, das janelas e do grafismo de fundo;
 * - reservados: o espaço guardado para uma foto que não existe: o quadro com as iniciais no lugar do retrato, o ícone no
 *   lugar da foto de um item (as peças do motor e as do pedido online), a moldura de foto sem foto e qualquer quadro de
 *   64 px ou mais que mostra só um ícone ou uma letra (fora dos botões, do cabeçalho, do rodapé e do mapa).
 * As fotos são reconhecidas pelo endereço: as do Google na rota /p/<código>/foto/<n>/<largura> e as autorizadas na
 * /p/<código>/a/<id>-<largura>.webp (no .zip, fotos/<id>-<largura>.webp).
 */

/** Na página (page.evaluate): devolve { banco, semCredito, textoSobre, repetidas, quebradas, desenhos, reservados, google, autorizadas }. */
async function fotosNaPagina() {
  const RE_G = /\/p\/[^/?#]+\/foto\/(\d+)\/\d+$/;
  const RE_A = /(?:\/a\/|^fotos\/)([a-f0-9]{12})-(?:\d+\.webp|link\.jpg)$/;
  const caminho = (img) => {
    const s = img.getAttribute('src') || '';
    try { return new URL(s, location.href).pathname; } catch (e) { return s; }
  };
  const chaveDe = (img) => {
    const p = caminho(img);
    const g = RE_G.exec(p);
    if (g) return `Google ${Number(g[1]) + 1}`;
    const a = RE_A.exec(p) || RE_A.exec(img.getAttribute('src') || '');
    return a ? `autorizada ${a[1]}` : '';
  };
  const nome = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList.length ? `.${[...el.classList].slice(0, 2).join('.')}` : ''}`;
  const visivel = (el) => {
    if (el.closest('[hidden], dialog:not([open]), #lightbox, .sr')) return false;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 1 && r.height > 1;
  };
  // Preso na tela (fixed ou sticky): o cabeçalho, a barra do celular e a faixa da demonstração passam por cima de tudo
  // ao rolar, e não são texto sobre a foto
  const preso = (el) => {
    for (let x = el; x && x !== document.body; x = x.parentElement) {
      const p = getComputedStyle(x).position;
      if (p === 'fixed' || p === 'sticky') return true;
    }
    return false;
  };
  const temTexto = (el) => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) ||
    (/^(A|BUTTON|LABEL|SUMMARY)$/.test(el.tagName) && el.textContent.trim() !== '');
  const imgs = [...document.images].filter(i => i.id !== 'lb-img' && visivel(i));

  const banco = imgs.filter(i => i.hasAttribute('data-ilustrativa') || /\/p\/arquivos\/od\/|assets\/ilustrativas\//.test(i.getAttribute('src') || ''))
    .map(i => i.getAttribute('src')).slice(0, 6);
  const selosBanco = [...document.querySelectorAll('.od-aviso-ilus')].filter(visivel).length;
  if (selosBanco && !banco.length) banco.push('o selo "Imagem ilustrativa"');

  const vistas = new Set();
  const repetidas = [];
  for (const i of imgs) {
    const k = chaveDe(i);
    if (!k) continue;
    if (vistas.has(k)) { if (!repetidas.includes(k)) repetidas.push(k); } else vistas.add(k);
  }
  const quebradas = imgs.filter(i => RE_A.test(caminho(i)) && i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src')).slice(0, 4);

  // A regra das fotos reais: nada desenhado no lugar de foto e nenhum espaço guardado para foto que não existe
  const secaoDe = (el) => { const sec = el.closest('section, header, footer, dialog'); return sec ? (sec.getAttribute('data-c') || sec.id || sec.tagName.toLowerCase()) : 'página'; };
  const ehControle = (el) => Boolean(el.closest('button, a, label, summary, input, select, textarea, [role="button"], [role="tab"]'));
  const deFundo = (el) => Boolean(el.closest('.hero-deco, .c-deco, [class*="c-deco-"]'));
  const foraDoConteudo = (el) => Boolean(el.closest('header, footer, .gbl, #lightbox, dialog, [role="dialog"], .mapa, [class*="mapa"], iframe'));
  const desenhos = [];
  for (const el of document.querySelectorAll('.c-dobra-arte, [class*="c-arte-"]')) {
    if (visivel(el) && !el.parentElement.closest('.c-dobra-arte')) desenhos.push(`a ilustração da abertura (${secaoDe(el)})`);
  }
  for (const svg of document.querySelectorAll('svg')) {
    if (!visivel(svg) || svg.closest('.c-dobra-arte') || ehControle(svg) || deFundo(svg) || foraDoConteudo(svg)) continue;
    const r = svg.getBoundingClientRect();
    if (r.width >= 140 && r.height >= 140) desenhos.push(`um desenho de ${Math.round(r.width)} x ${Math.round(r.height)} px (${secaoDe(svg)})`);
  }
  const reservados = [];
  const PECAS = '.c-membro-tipo, .c-ofl-ico, .c-ofc-ico, .c-ofc-mini, .c-ofd-ico, .c-ofd-mini, .c-aba-sem, .c-aba-ico, .c-car-sem, .c-ofm-ico, .c-oft-ico, .c-ico-tile, .pd-item-ico, .pd-dlg-ico';
  for (const el of document.querySelectorAll(PECAS)) {
    if (!visivel(el)) continue;
    const r = el.getBoundingClientRect();
    reservados.push(`${el.classList.contains('c-membro-tipo') ? 'o quadro com as iniciais no lugar do retrato' : 'um ícone no lugar da foto'} de ${Math.round(r.width)} x ${Math.round(r.height)} px (${secaoDe(el)})`);
  }
  // Moldura de foto sem foto (a figura vazia ou com a imagem que não carregou)
  for (const fig of document.querySelectorAll('figure, .c-foto')) {
    if (!visivel(fig) || fig.closest('#lightbox, dialog')) continue;
    const r = fig.getBoundingClientRect();
    if (r.width < 64 || r.height < 64) continue;
    const img = fig.querySelector('img, picture, video');
    if (!img || (img.tagName === 'IMG' && img.complete && img.naturalWidth === 0)) reservados.push(`uma moldura de foto ${img ? 'com a foto que não carregou' : 'sem foto'} de ${Math.round(r.width)} x ${Math.round(r.height)} px (${secaoDe(fig)})`);
  }
  // Qualquer quadro de 64 px ou mais que só mostra um ícone ou uma letra (sem foto e quase sem texto)
  const vistosR = new Set();
  for (const el of document.querySelectorAll('main div, main span, main figure, main i, main li')) {
    if (!visivel(el) || ehControle(el) || deFundo(el) || foraDoConteudo(el) || el.closest(PECAS)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 64 || r.height < 64 || r.width > 900) continue;
    if (el.querySelector('img, picture, video, iframe, canvas, input, button, a')) continue;
    const texto = (el.innerText || '').replace(/\s+/g, '');
    const icone = el.querySelector('svg');
    if (texto.length > 3 || (!icone && !texto.length)) continue;
    if (!icone && !/^[A-ZÀ-Ú]{1,3}$/.test(texto)) continue; // números (passos, diferenciais) são tipografia
    const cs = getComputedStyle(el);
    const caixa = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(cs.borderTopWidth) > 0 || cs.backgroundImage !== 'none';
    if (!caixa) continue;
    if ([...vistosR].some(v => v.contains(el))) continue;
    vistosR.add(el);
    reservados.push(`um quadro de ${Math.round(r.width)} x ${Math.round(r.height)} px só com ${icone ? 'um ícone' : `a letra "${texto}"`} (${secaoDe(el)})`);
  }

  const doGoogle = imgs.filter(i => RE_G.test(caminho(i)));
  const semCredito = [];
  const textoSobre = [];
  const y0 = window.scrollY;
  for (const img of doGoogle) {
    const k = chaveDe(img);
    img.scrollIntoView({ block: 'center', inline: 'nearest' });
    await new Promise(r => setTimeout(r, 180)); // o crédito se ajeita depois da rolagem
    const r = img.getBoundingClientRect();
    let vistos = 0;
    const cobrem = new Set();
    for (let a = 1; a <= 5; a++) {
      for (let b = 1; b <= 5; b++) {
        const x = r.left + (r.width * a) / 6;
        const y = r.top + (r.height * b) / 6;
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        const pilha = document.elementsFromPoint(x, y);
        const i = pilha.indexOf(img);
        if (i < 0) continue; // a moldura corta a foto aqui
        vistos++;
        for (const el of pilha.slice(0, i)) {
          if (el.closest('gbl-selo, .gbl-gm, .gbl-abrir') || preso(el)) continue;
          if (temTexto(el)) { cobrem.add(nome(el)); break; }
        }
      }
    }
    if (cobrem.size) textoSobre.push(`${k} (${[...cobrem].slice(0, 2).join(', ')})`);
    if (!vistos) continue; // fora da tela (um carrossel, por exemplo): o crédito não dá para conferir aqui
    const selo = [...document.querySelectorAll('.gbl-gm.gbl-pronto')].some(s => {
      if (!visivel(s)) return false;
      const q = s.getBoundingClientRect();
      return q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top;
    });
    const fig = img.closest('figure');
    const legenda = fig && [...fig.querySelectorAll('figcaption')].some(c => visivel(c) && /Google Maps/.test(c.textContent || ''));
    if (!selo && !legenda) semCredito.push(k);
  }
  window.scrollTo(0, y0);
  return { banco, semCredito, textoSobre, repetidas, quebradas, desenhos: [...new Set(desenhos)].slice(0, 6), reservados: [...new Set(reservados)].slice(0, 8), google: doGoogle.length, autorizadas: imgs.filter(i => RE_A.test(caminho(i))).length };
}

/** As medições numa página aberta (puppeteer). */
const medir = (page) => page.evaluate(fotosNaPagina);

module.exports = { medir, fotosNaPagina };
