/**
 * Medições da odontologia no navegador, além das de src/site/qa.js (que só as chama quando a montagem da odontologia
 * pede: opção odonto; os outros nichos não mudam). Na página que a conferência já abre (360 e 1440 px), depois de rolar
 * tudo, pela posição dos elementos (sem análise de imagem):
 * - espaço vazio: faixa da página sem nenhum conteúdo (texto, foto, botão ou cartão) mais alta que o limite. Seções
 *   seguidas com o mesmo fundo contam como um trecho só (o espaço entre elas soma);
 * - laterais vazias (computador): trecho alto em que o conteúdo ocupa menos de 45% da largura (as linhas divisórias de
 *   uma lista, das perguntas ou de uma tabela contam até onde vão, como o texto);
 * - fotos: o maior trecho sem foto (em telas) e as seções sem foto em sequência;
 * - agendar: o maior trecho sem convite para agendar no conteúdo (sem o menu fixo e a barra do celular) e o botão de
 *   agendar na primeira dobra;
 * - foto esticada: o arquivo com menos de 75% da resolução em que aparece (sem as escondidas, as das janelas e as com
 *   parallax, que ficam maiores de propósito);
 * - textos (só aviso): parágrafos pequenos (sem as notas e legendas) e linhas longas;
 * - títulos com uma palavra partida: quebrada em duas linhas ou passando da caixa do título (coluna estreita demais);
 * - acessibilidade: imagens sem texto alternativo, botões e links sem nome e ids repetidos; títulos (um h1, sem pular
 *   nível) e foco visível (só aviso).
 * Cada problema sai com a seção onde acontece: o rótulo da estrutura (data-arte, ex.: "clinica:faixa") ou o id da seção.
 * A correção automática da montagem (src/previa.js) usa esses rótulos para trocar o módulo certo.
 *
 * Os limites nunca são mais exigentes que o padrão de qualidade: com as medições do padrão, ajustar() solta o limite
 * que ele não cumpre (o padrão passa sem aviso).
 */

// Calibrados com as prévias de odontologia de antes da estrutura própria (o nível do padrão de qualidade): as que têm
// fotos do Google passam sem problema; as só com imagens ilustrativas têm trechos longos sem foto (o que a estrutura
// própria corrige).
const LIMITES = {
  vazio: { computador: 300, celular: 240 }, // px de altura sem nenhum conteúdo
  lateral: { altura: 600, cobertura: 0.45 }, // computador: px de trecho com o conteúdo em menos de 45% da largura
  semFoto: { computador: 2.4, celular: 5 }, // telas seguidas sem foto
  convites: { computador: 2.3 }, // telas seguidas sem convite para agendar (no conteúdo)
  esticada: 0.75, // resolução do arquivo em relação ao tamanho em que aparece
  texto: { computador: 15, celular: 15 }, // px dos parágrafos, sem as notas (só aviso)
  linha: 85 // letras por linha, na média dos parágrafos com 3 linhas ou mais (só aviso)
};

// ─── Na página ────────────────────────────────────────────────────────────────
/**
 * Coleta (roda no navegador, por page.evaluate): seções, os retângulos do conteúdo, fotos, convites para agendar,
 * fotos esticadas, parágrafos e acessibilidade, em coordenadas da página. O cálculo fica em analisar().
 */
async function coletarNaPagina() {
  // No topo da página, sem a rolagem suave: os elementos que grudam na tela ao rolar (position: sticky) ficam no lugar
  // deles; o resto já apareceu (a conferência rolou a página inteira antes)
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));
  const de = document.documentElement;
  const vw = de.clientWidth;
  const sy = window.scrollY;
  const main = document.querySelector('main') || document.body;
  const EXCLUIR = 'dialog, template, [hidden], .sr, .sr-only, .pular, .gbl, .barra-agendar, .flutuante, .topo, footer, #lightbox, #demo';
  const fora = (el) => Boolean(el.closest(EXCLUIR));
  const estilos = new Map();
  const cs = (el) => { let s = estilos.get(el); if (!s) { s = getComputedStyle(el); estilos.set(el, s); } return s; };
  const transparente = (cor) => !cor || cor === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(cor);
  // Recorte dos pais com overflow (carrossel, abas): o que passa da caixa deles não aparece
  const cortes = new Map();
  const SEM_CORTE = { l: -Infinity, t: -Infinity, r: Infinity, b: Infinity };
  function corteDe(el) {
    const p = el.parentElement;
    if (!p || p === de || p === document.body) return SEM_CORTE;
    if (cortes.has(p)) return cortes.get(p);
    let box = corteDe(p);
    const s = cs(p);
    const cx = s.overflowX !== 'visible';
    const cy = s.overflowY !== 'visible';
    if (cx || cy) {
      const r = p.getBoundingClientRect();
      box = { l: cx ? Math.max(box.l, r.left) : box.l, r: cx ? Math.min(box.r, r.right) : box.r, t: cy ? Math.max(box.t, r.top) : box.t, b: cy ? Math.min(box.b, r.bottom) : box.b };
    }
    cortes.set(p, box);
    return box;
  }
  const naPagina = (r, el) => {
    const c = corteDe(el);
    const l = Math.max(r.left, c.l, 0);
    const rr = Math.min(r.right, c.r, vw);
    const t = Math.max(r.top, c.t);
    const b = Math.min(r.bottom, c.b);
    if (rr - l < 2 || b - t < 2) return null;
    return { t: Math.round(t + sy), b: Math.round(b + sy), l: Math.round(l), r: Math.round(rr) };
  };
  const visivel = (el) => el.getClientRects().length > 0 && cs(el).visibility === 'visible';
  const secoesEl = [...main.querySelectorAll(':scope > section')].filter(s => s.getClientRects().length);
  const rotuloDe = (el) => {
    const s = el.closest('main > section');
    if (!s) return '';
    return s.getAttribute('data-arte') || (s.id ? `#${s.id}` : 'seção');
  };
  const secoes = secoesEl.map(s => {
    const r = s.getBoundingClientRect();
    const st = cs(s);
    const img = /url\(/.test(st.backgroundImage) ? 'foto' : st.backgroundImage !== 'none' ? st.backgroundImage.slice(0, 60) : '';
    return { rotulo: s.getAttribute('data-arte') || (s.id ? `#${s.id}` : 'seção'), t: Math.round(r.top + sy), b: Math.round(r.bottom + sy), fundo: `${st.backgroundColor}|${img}` };
  });
  const mr = main.getBoundingClientRect();
  const itens = [];
  const fotos = [];
  const add = (r, tipo, el) => { const x = naPagina(r, el); if (x) itens.push({ ...x, tipo }); return x; };
  // Texto: as linhas de verdade (o retângulo de cada linha, não o do bloco)
  const range = document.createRange();
  const tw = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (/\S/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const el = n.parentElement;
    if (!el || el.closest('svg, script, style, noscript') || fora(el) || !visivel(el)) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) add(r, 'texto', el);
  }
  // Imagens, mapas e ilustrações (as grandes contam como foto: a área de 160 × 120 px, com 96 px ou mais em cada lado,
  // como as fotos em pé dos cartões no celular; ilustrações em SVG a partir de 200 × 150 px)
  const ehFoto = (x, svg) => (svg ? (x.r - x.l) >= 200 && (x.b - x.t) >= 150 : (x.r - x.l) >= 96 && (x.b - x.t) >= 96 && (x.r - x.l) * (x.b - x.t) >= 19200);
  for (const el of main.querySelectorAll('img, video, iframe, canvas, svg')) {
    if (el.tagName.toLowerCase() === 'svg' && el.parentElement && el.parentElement.closest('svg')) continue;
    if (fora(el) || !visivel(el)) continue;
    const r = el.getBoundingClientRect();
    const x = add(r, 'midia', el);
    const svg = el.tagName.toLowerCase() === 'svg';
    if (x && ehFoto(x, svg)) fotos.push({ ...x, secao: rotuloDe(el) });
  }
  // Cartões, botões e fundos com imagem (o que tem fundo, borda ou sombra próprios)
  const secaoDoEl = new Map(secoesEl.map(s => [s, s.getBoundingClientRect().height]));
  for (const el of main.querySelectorAll('*')) {
    if (secaoDoEl.has(el) || el.closest('svg')) continue;
    const s = cs(el);
    if (s.display === 'none' || s.visibility !== 'visible' || fora(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width * r.height < 1600 && r.width < 120) continue;
    const temUrl = /url\(/.test(s.backgroundImage);
    const sec = el.closest('main > section');
    const fundoSec = sec ? cs(sec).backgroundColor : '';
    const cor = !transparente(s.backgroundColor) && s.backgroundColor !== fundoSec;
    const lados = ['Top', 'Right', 'Bottom', 'Left'].filter(k => parseFloat(s[`border${k}Width`]) > 0 && s[`border${k}Style`] !== 'none' && !transparente(s[`border${k}Color`]));
    const sombra = s.boxShadow && s.boxShadow !== 'none';
    if (r.width * r.height < 1600 || !(temUrl || cor || lados.length >= 3 || sombra)) {
      // Linhas divisórias (a borda de cima ou de baixo de uma pergunta, de uma linha de lista ou de tabela): mostram até
      // onde a coluna vai. Contam na largura ocupada (nas laterais), só na faixa da linha; não enchem um espaço vazio
      for (const k of lados) {
        if (k !== 'Top' && k !== 'Bottom') continue;
        const y = k === 'Top' ? r.top : r.bottom - parseFloat(s.borderBottomWidth);
        const x = naPagina({ left: r.left, right: r.right, top: y, bottom: y + 2 }, el);
        if (x && x.r - x.l >= 120) itens.push({ ...x, tipo: 'linha' });
      }
      continue;
    }
    // A camada de fundo da seção (larga e quase da altura dela) não é conteúdo
    if (!temUrl && sec && r.width >= vw * 0.98 && r.height >= (secaoDoEl.get(sec) || Infinity) * 0.85) continue;
    const x = add(r, temUrl ? 'midia' : 'caixa', el);
    if (x && temUrl && ehFoto(x, false)) fotos.push({ ...x, secao: rotuloDe(el) });
  }
  // O que gruda na tela ao rolar (position: sticky, como o visor ao lado do índice de tratamentos) acompanha a rolagem
  // até o fim do bloco dele: ocupa a faixa dele nesse trecho todo, não só no lugar de partida (a medição é no topo)
  for (const el of main.querySelectorAll('*')) {
    const s = cs(el);
    if (s.position !== 'sticky' || s.display === 'none' || s.visibility !== 'visible' || fora(el) || el.closest('svg') || !el.parentElement) continue;
    const r = el.getBoundingClientRect();
    const fim = el.parentElement.getBoundingClientRect().bottom;
    if (r.width * r.height < 1600 || fim <= r.bottom + 2) continue;
    add({ left: r.left, right: r.right, top: r.top, bottom: fim }, 'grudado', el);
  }
  // Convites para agendar (links e botões do agendamento) no conteúdo
  const convites = [];
  for (const a of main.querySelectorAll('a[href*="agendar"], [data-agendar]')) {
    if (fora(a) || !visivel(a)) continue;
    const x = naPagina(a.getBoundingClientRect(), a);
    if (x) convites.push({ ...x, btn: a.classList.contains('btn'), secao: rotuloDe(a) });
  }
  // Fotos esticadas: o tamanho em que aparece (sem transformações) contra os pixels do arquivo que o navegador escolheu.
  // O tamanho natural de uma imagem com srcset é o do "sizes", não o do arquivo: os pixels vêm de uma cópia sem srcset.
  const esticadas = [];
  const dpr = window.devicePixelRatio || 1;
  const reais = new Map();
  const pixels = (src) => {
    if (!reais.has(src)) {
      reais.set(src, new Promise((ok) => {
        const im = new Image();
        im.onload = () => ok(im.naturalWidth ? { w: im.naturalWidth, h: im.naturalHeight } : null);
        im.onerror = () => ok(null);
        setTimeout(() => ok(null), 3000);
        im.src = src;
      }));
    }
    return reais.get(src);
  };
  for (const img of main.querySelectorAll('img')) {
    if (fora(img) || img.closest('[data-parallax]') || !visivel(img) || !img.complete || !img.naturalWidth) continue;
    const w = img.offsetWidth;
    const h = img.offsetHeight;
    const src = img.currentSrc || img.src;
    if (w < 80 || h < 80 || !src || /\.svg(\?|$)|^data:image\/svg/i.test(src) || !naPagina(img.getBoundingClientRect(), img)) continue;
    const d = await pixels(src);
    if (!d) continue;
    const fit = cs(img).objectFit;
    const sx = w / d.w;
    const syy = h / d.h;
    const escala = fit === 'contain' ? Math.min(sx, syy) : fit === 'none' ? 1 : fit === 'scale-down' ? Math.min(1, sx, syy) : Math.max(sx, syy); // cover e fill: o eixo mais ampliado
    const res = 1 / (escala * dpr);
    if (res < 0.999) {
      esticadas.push({ res: Math.round(res * 100) / 100, secao: rotuloDe(img), topo: Boolean(img.closest('main > section.hero')), w, h, nw: d.w, nh: d.h, src: String(src).split('?')[0].split('/').slice(-2).join('/') });
    }
  }
  // Parágrafos: tamanho da letra e letras por linha (sem as notas, legendas e créditos, pequenos de propósito)
  const textos = [];
  const NOTAS = 'figcaption, small, [class*="nota"], [class*="aviso"], [class*="legenda"], [class*="credito"], [class*="mapa"]';
  for (const p of main.querySelectorAll('p')) {
    if (fora(p) || p.closest(NOTAS) || !visivel(p)) continue;
    const txt = p.textContent.replace(/\s+/g, ' ').trim();
    if (txt.length < 60) continue;
    const fs = parseFloat(cs(p).fontSize);
    range.selectNodeContents(p);
    const tops = [...range.getClientRects()].filter(r => r.width > 2).map(r => r.top).sort((a, b) => a - b);
    let linhas = 0;
    let ult = -Infinity;
    for (const t of tops) { if (t - ult > fs * 0.6) linhas++; ult = t; }
    textos.push({ fs, chars: txt.length, linhas, secao: rotuloDe(p), cls: String(p.className || '').trim().split(/\s+/)[0] || 'p' });
  }
  // Títulos com uma palavra partida: quebrada em duas linhas ou passando da caixa do título (a coluna ficou estreita
  // demais para ela). Sem o texto só para leitores de tela e o decorativo.
  const partidos = [];
  for (const h of main.querySelectorAll('h1, h2, h3')) {
    if (fora(h) || !visivel(h)) continue;
    const caixa = h.getBoundingClientRect();
    const fs = parseFloat(cs(h).fontSize) || 16;
    const solto = cs(h).overflowX === 'visible';
    const andar = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
    let palavra = '';
    for (let n = andar.nextNode(); n && !palavra; n = andar.nextNode()) {
      if (n.parentElement.closest('.sr, .sr-only, [aria-hidden="true"]')) continue;
      const re = /\S+/g;
      let m;
      while (!palavra && (m = re.exec(n.data))) {
        range.setStart(n, m.index);
        range.setEnd(n, m.index + m[0].length);
        const rs = [...range.getClientRects()].filter(r => r.width > 1);
        if (!rs.length) continue;
        const t0 = Math.min(...rs.map(r => r.top));
        if (rs.some(r => r.top - t0 > fs * 0.5) || (solto && rs.some(r => r.right > caixa.right + 2))) palavra = m[0];
      }
    }
    if (palavra) partidos.push({ titulo: h.textContent.replace(/\s+/g, ' ').trim().slice(0, 60), palavra: palavra.slice(0, 30), secao: rotuloDe(h) });
  }
  // Acessibilidade
  const nomeDe = (el) => {
    const al = (el.getAttribute('aria-label') || '').trim();
    if (al) return al;
    const lb = el.getAttribute('aria-labelledby');
    if (lb) { const t = lb.split(/\s+/).map(id => (document.getElementById(id) || {}).textContent || '').join(' ').trim(); if (t) return t; }
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (t) return t;
    const im = el.querySelector('img[alt]:not([alt=""])');
    if (im) return im.getAttribute('alt');
    const tt = el.querySelector('svg title');
    if (tt && tt.textContent.trim()) return tt.textContent.trim();
    return (el.getAttribute('title') || '').trim();
  };
  const nomeEl = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/)[0]}` : ''}`;
  const semAlt = [...document.querySelectorAll('img:not([alt])')].filter(i => !i.closest('template')).map(i => String(i.currentSrc || i.src || '').split('?')[0].split('/').pop());
  const semNome = [...document.querySelectorAll('a[href], button')].filter(el => !el.closest('template') && el.getClientRects().length && !nomeDe(el)).map(nomeEl);
  const ids = {};
  for (const el of document.querySelectorAll('[id]')) ids[el.id] = (ids[el.id] || 0) + 1;
  const repetidos = Object.entries(ids).filter(([, n]) => n > 1).map(([id]) => id);
  const hs = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter(h => !h.closest('dialog, template') && h.getClientRects().length);
  const pulos = [];
  let ant = 0;
  for (const h of hs) { const n = Number(h.tagName[1]); if (ant && n > ant + 1) pulos.push(`h${ant} → h${n}`); ant = n; }
  return {
    vw, altura: window.innerHeight, alturaPagina: de.scrollHeight, main: { t: Math.round(mr.top + sy), b: Math.round(mr.bottom + sy) },
    secoes, itens, fotos, convites, esticadas, textos, partidos,
    a11y: { semAlt: semAlt.slice(0, 6), nSemAlt: semAlt.length, semNome: semNome.slice(0, 6), nSemNome: semNome.length, repetidos: repetidos.slice(0, 6), nRepetidos: repetidos.length, h1: hs.filter(h => h.tagName === 'H1').length, pulos: [...new Set(pulos)].slice(0, 4) }
  };
}

const espera = (ms) => new Promise(r => setTimeout(r, ms));
/**
 * Foco visível: a tecla Tab nos primeiros elementos da página. Com o foco, algo no elemento precisa mudar (contorno,
 * sombra, sublinhado, cores, posição ou transparência); sem o foco, a comparação é feita sem as transições.
 */
async function focoVisivel(page, vezes = 4) {
  await page.evaluate(() => { window.scrollTo(0, 0); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); });
  let testados = 0;
  let comFoco = 0;
  const sem = [];
  for (let i = 0; i < vezes; i++) {
    await page.keyboard.press('Tab');
    await espera(320); // as transições do foco
    const r = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement) return null;
      const marca = (s) => [s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 ? `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}` : '', s.boxShadow, s.textDecorationLine, s.backgroundColor, s.color, s.borderColor, s.transform, s.top, s.left, s.opacity, s.clipPath].join('|');
      const com = marca(getComputedStyle(el));
      const nome = `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/)[0]}` : ''}`;
      const tr = el.style.transition;
      el.style.transition = 'none';
      el.blur();
      const semFoco = marca(getComputedStyle(el));
      el.style.transition = tr;
      return { visivel: com !== semFoco, nome };
    });
    if (!r) continue;
    testados++;
    if (r.visivel) comFoco++; else sem.push(r.nome);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  return { testados, comFoco, sem: sem.slice(0, 3) };
}

/**
 * Mede a página aberta e já rolada até o fim (tela: { largura, altura, movel }). foco: testa também o foco pelo
 * teclado (a conferência testa só no computador). Devolve as medições de analisar(), com foco e ms.
 */
async function medir(page, tela, { foco: testarFoco = true } = {}) {
  const inicio = Date.now();
  const bruto = await page.evaluate(coletarNaPagina);
  let foco = null;
  if (testarFoco) { try { foco = await focoVisivel(page); } catch (e) { foco = null; } }
  return { ...analisar(bruto, tela), foco, ms: Date.now() - inicio };
}

// ─── Cálculo ──────────────────────────────────────────────────────────────────
/** União de intervalos [a, b] (ordenados pelo começo). */
function uniao(lista) {
  const ord = lista.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const r = [];
  for (const [a, b] of ord) {
    const u = r[r.length - 1];
    if (u && a <= u[1]) u[1] = Math.max(u[1], b); else r.push([a, b]);
  }
  return r;
}
const soma = (lista) => lista.reduce((s, [a, b]) => s + (b - a), 0);
/** As seções que um trecho [t, b] atravessa (a que mais ocupa primeiro). */
function secoesDoTrecho(secoes, t, b) {
  return secoes.map(s => ({ s, dentro: Math.min(b, s.b) - Math.max(t, s.t) })).filter(x => x.dentro > Math.min(80, (b - t) / 4))
    .sort((x, y) => y.dentro - x.dentro).map(x => x.s.rotulo);
}

/**
 * As medições de uma largura, pelo que coletarNaPagina() devolveu. tela: { largura, altura, movel }.
 * Devolve { largura, alturaTela, vazios, laterais, semFoto, convites, esticadas, textos, a11y }.
 */
function analisar(bruto, tela) {
  const movel = Boolean(tela && tela.movel);
  const alturaTela = (tela && tela.altura) || bruto.altura || (movel ? 780 : 900);
  const { secoes, itens, main } = bruto;
  const ocupado = uniao(itens.filter(i => i.tipo !== 'linha').map(i => [i.t, i.b])); // uma linha divisória não enche um vazio
  // Espaço vazio: dentro de cada trecho de fundo igual (seções seguidas com o mesmo fundo)
  const blocos = [];
  for (const s of secoes) {
    const u = blocos[blocos.length - 1];
    if (u && u.fundo === s.fundo && s.t - u.b < 4) u.b = Math.max(u.b, s.b); else blocos.push({ t: s.t, b: s.b, fundo: s.fundo });
  }
  const vazios = [];
  for (const bl of blocos) {
    let y = bl.t;
    const achar = (a) => { if (a - y >= 120) vazios.push({ t: y, b: a, altura: a - y }); };
    for (const [a, b] of ocupado) {
      if (b <= bl.t) continue;
      if (a >= bl.b) break;
      if (a > y) achar(a);
      y = Math.max(y, b);
    }
    if (bl.b > y) achar(bl.b);
  }
  for (const v of vazios) v.secoes = secoesDoTrecho(secoes, v.t, v.b);
  vazios.sort((a, b) => b.altura - a.altura);
  // Laterais vazias: faixas de 50 px com o conteúdo em menos da cobertura pedida (as faixas sem nada não somam altura,
  // mas também não quebram o trecho)
  const laterais = [];
  if (!movel) {
    const passo = 50;
    let atual = null;
    const fechar = () => { if (atual && atual.altura > 0) laterais.push(atual); atual = null; };
    for (let y = main.t; y < main.b; y += passo) {
      const xs = uniao(itens.filter(i => i.b > y && i.t < y + passo).map(i => [i.l, i.r]));
      const cob = soma(xs) / bruto.vw;
      if (cob >= LIMITES.lateral.cobertura) { fechar(); continue; }
      if (!atual) atual = { t: y, b: y + passo, altura: 0, cobertura: 0 };
      atual.b = y + passo;
      if (cob > 0) { atual.altura += passo; atual.cobertura = Math.max(atual.cobertura, cob); }
    }
    fechar();
    for (const l of laterais) { l.secoes = secoesDoTrecho(secoes, l.t, l.b); l.cobertura = Math.round(l.cobertura * 100) / 100; }
    laterais.sort((a, b) => b.altura - a.altura);
  }
  // Trechos sem foto (do começo do conteúdo até o fim, entre as fotos)
  const trechos = (marcas) => {
    const u = uniao(marcas.map(m => [m.t, m.b]));
    const lista = [];
    let y = main.t;
    for (const [a, b] of u) { if (a > y) lista.push({ t: y, b: a }); y = Math.max(y, b); }
    if (main.b > y) lista.push({ t: y, b: main.b });
    // secoes: as que o trecho pega (da que ele pega mais para a que pega menos); inteiras: as que ficam todas nele
    return lista.map(x => ({
      ...x, altura: x.b - x.t, telas: Math.round((x.b - x.t) / alturaTela * 100) / 100, secoes: secoesDoTrecho(secoes, x.t, x.b),
      inteiras: secoes.filter(s => s.t >= x.t - 24 && s.b <= x.b + 24).map(s => s.rotulo)
    })).sort((a, b) => b.altura - a.altura);
  };
  const tFoto = trechos(bruto.fotos);
  const comFoto = (s) => bruto.fotos.some(f => Math.min(f.b, s.b) - Math.max(f.t, s.t) >= Math.min(120, (f.b - f.t) * 0.4));
  let seguidas = 0;
  let run = [];
  let pior = [];
  for (const s of secoes) {
    if (comFoto(s)) { run = []; continue; }
    run.push(s.rotulo);
    if (run.length > seguidas) { seguidas = run.length; pior = [...run]; }
  }
  // Convites para agendar
  const convites = bruto.convites || [];
  const tConv = convites.length ? trechos(convites) : [];
  const dobra = convites.filter(c => c.btn && c.b <= alturaTela);
  // Fotos esticadas (a pior de cada seção)
  const esticadas = [];
  for (const e of [...(bruto.esticadas || [])].sort((a, b) => a.res - b.res)) if (!esticadas.some(x => x.secao === e.secao)) esticadas.push(e);
  // Textos
  const ts = bruto.textos || [];
  const menor = ts.reduce((m, t) => Math.min(m, t.fs), Infinity);
  const porLinha = ts.filter(t => t.linhas >= 3).map(t => ({ ...t, media: Math.round(t.chars / t.linhas) }));
  const maisLonga = porLinha.reduce((m, t) => (!m || t.media > m.media ? t : m), null);
  return {
    largura: bruto.vw, alturaTela, alturaPagina: bruto.alturaPagina,
    vazios: vazios.slice(0, 6),
    laterais: laterais.slice(0, 4),
    semFoto: { maior: tFoto[0] || null, seguidas, secoesSeguidas: pior, fotos: bruto.fotos.length },
    convites: { total: convites.length, maior: tConv[0] || null, dobra: dobra.length > 0, dobraBaixo: convites.filter(c => c.btn).reduce((m, c) => Math.min(m, c.b), Infinity) },
    esticadas: esticadas.slice(0, 5),
    partidos: (bruto.partidos || []).slice(0, 4),
    textos: {
      menor: Number.isFinite(menor) ? menor : null,
      pequenos: [...new Set(ts.filter(t => t.fs < LIMITES.texto[movel ? 'celular' : 'computador']).map(t => `${t.secao || 'página'} (${t.cls}, ${t.fs} px)`))].slice(0, 4),
      maisLonga: maisLonga ? { media: maisLonga.media, secao: maisLonga.secao, cls: maisLonga.cls } : null
    },
    a11y: bruto.a11y
  };
}

// ─── Avaliação ────────────────────────────────────────────────────────────────
const fmt = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const ondeTxt = (movel) => (movel ? 'no celular' : 'no computador');
const lista = (secoes) => (secoes && secoes.length ? ` (${secoes.slice(0, 3).join(', ')})` : '');

/**
 * Os limites com o padrão de qualidade: o que o padrão não cumpre vira o limite (com 5% de folga), para ele passar sem
 * aviso. padrao: as medições do padrão por largura ({ 360: {...}, 1440: {...} }), como medir() devolve.
 */
function ajustar(padrao) {
  const L = JSON.parse(JSON.stringify(LIMITES));
  if (!padrao) return L;
  const folga = (v) => Math.ceil(v * 1.05 * 100) / 100;
  for (const [largura, m] of Object.entries(padrao)) {
    if (!m) continue;
    const chave = Number(largura) < 700 ? 'celular' : 'computador';
    const vazio = m.vazios && m.vazios[0] ? m.vazios[0].altura : 0;
    if (vazio >= L.vazio[chave]) L.vazio[chave] = Math.ceil(vazio * 1.05);
    if (chave === 'computador' && m.laterais && m.laterais[0] && m.laterais[0].altura >= L.lateral.altura) L.lateral.altura = Math.ceil(m.laterais[0].altura * 1.05);
    const sf = m.semFoto && m.semFoto.maior ? m.semFoto.maior.telas : 0;
    if (sf > L.semFoto[chave]) L.semFoto[chave] = folga(sf);
    const cv = m.convites && m.convites.maior ? m.convites.maior.telas : 0;
    if (chave === 'computador' && cv > L.convites.computador) L.convites.computador = folga(cv);
    const est = (m.esticadas || []).reduce((x, e) => Math.min(x, e.res), 1);
    if (est < L.esticada) L.esticada = Math.floor(est * 0.95 * 100) / 100;
  }
  return L;
}

/**
 * Problemas, tetos de nota e avisos pelas medições (por largura). limites: LIMITES ou ajustar(padrao).
 * Devolve { problemas: [{ tipo, largura, secao, secoes, valor, limite, texto }], tetos: [{ criterio, nota, motivo, tipo }], avisos }.
 * Tetos: vazio e laterais vazias → fluidez 7; trecho sem foto → impacto e identidade 8; convites longe e sem botão na
 * primeira dobra → potencial comercial 8; foto esticada → identidade 8; título com uma palavra partida → celular 8 (no
 * celular) ou fluidez 8 (no computador); imagem sem texto alternativo, botão sem nome e id repetido → funcionalidades
 * 8. Texto pequeno, linha longa, títulos fora de ordem e foco: só aviso.
 */
function avaliar(medidas, limites = LIMITES) {
  const L = limites || LIMITES;
  const problemas = [];
  const tetos = [];
  const avisos = [];
  const teto = (criterio, nota, motivo, tipo) => tetos.push({ criterio, nota, motivo, tipo });
  const a11yFeita = new Set();
  for (const [largura, m] of Object.entries(medidas || {})) {
    if (!m) continue;
    const movel = Number(largura) < 700;
    const chave = movel ? 'celular' : 'computador';
    const onde = ondeTxt(movel);
    const prob = (tipo, secoes, valor, limite, texto, extra = {}) => { problemas.push({ tipo, largura: Number(largura), secao: (secoes && secoes[0]) || '', secoes: secoes || [], valor, limite, texto, ...extra }); return texto; };
    const v = (m.vazios || []).find(x => x.altura >= L.vazio[chave]);
    if (v) teto('fluidez', 7, prob('vazio', v.secoes, v.altura, L.vazio[chave], `Espaço vazio de ${v.altura} px ${onde}${lista(v.secoes)}.`), 'vazio');
    if (!movel) {
      const l = (m.laterais || []).find(x => x.altura >= L.lateral.altura);
      if (l) teto('fluidez', 7, prob('lateral', l.secoes, l.altura, L.lateral.altura, `Laterais vazias ${onde}: ${l.altura} px de conteúdo em ${Math.round(l.cobertura * 100)}% da largura${lista(l.secoes)}.`), 'lateral');
    }
    const sf = m.semFoto && m.semFoto.maior;
    if (sf && sf.telas > L.semFoto[chave]) {
      const txt = prob('sem_foto', sf.secoes, sf.telas, L.semFoto[chave], `Trecho sem foto de ${fmt(sf.telas)} telas ${onde}${lista(sf.secoes)}.`, { inteiras: sf.inteiras || [] });
      teto('impacto', 8, txt, 'sem_foto');
      teto('identidade', 8, txt, 'sem_foto');
    }
    const cv = m.convites || {};
    if (cv.total) {
      if (!movel && cv.maior && cv.maior.telas > L.convites.computador) teto('comercial', 8, prob('convites', cv.maior.secoes, cv.maior.telas, L.convites.computador, `Convites para agendar longe: ${fmt(cv.maior.telas)} telas sem botão de agendar ${onde}${lista(cv.maior.secoes)}.`), 'convites');
      if (!cv.dobra) teto('comercial', 8, prob('dobra', [], cv.dobraBaixo, m.alturaTela, `Sem botão de agendar na primeira dobra ${onde}.`), 'dobra');
    }
    for (const e of m.esticadas || []) {
      if (e.res >= L.esticada) continue;
      teto('identidade', 8, prob('esticada', [e.secao], e.res, L.esticada, `Foto esticada ${onde}${lista([e.secao])}: o arquivo tem ${Math.round(e.res * 100)}% da resolução em que aparece.`), 'esticada');
      break;
    }
    const tp = (m.partidos || [])[0];
    if (tp) teto(movel ? 'mobile' : 'fluidez', 8, prob('titulo', [tp.secao], (m.partidos || []).length, 0, `Título com palavra partida ${onde}${lista([tp.secao])}: "${tp.palavra}" não cabe na coluna de "${tp.titulo}".`), 'titulo');
    const t = m.textos || {};
    if (t.pequenos && t.pequenos.length) avisos.push(`Texto pequeno ${onde}: ${t.pequenos.slice(0, 2).join(', ')}.`);
    if (t.maisLonga && t.maisLonga.media > L.linha) avisos.push(`Linhas longas ${onde}: cerca de ${t.maisLonga.media} letras por linha${lista([t.maisLonga.secao])}.`);
    if (m.foco && m.foco.testados && m.foco.comFoco < m.foco.testados) avisos.push(`Foco pouco visível ${onde} no teclado: ${m.foco.sem.join(', ')}.`);
    // A acessibilidade não muda com a largura: uma vez só
    const a = m.a11y || {};
    if (!a11yFeita.size) {
      a11yFeita.add(largura);
      const falhas = [];
      if (a.nSemAlt) falhas.push(`${a.nSemAlt} imagem(ns) sem texto alternativo`);
      if (a.nSemNome) falhas.push(`${a.nSemNome} botão(ões) ou link(s) sem nome (${a.semNome.slice(0, 2).join(', ')})`);
      if (a.nRepetidos) falhas.push(`${a.nRepetidos} id(s) repetido(s) (${a.repetidos.slice(0, 2).join(', ')})`);
      if (falhas.length) teto('funcionalidades', 8, prob('acessibilidade', [], falhas.length, 0, `Acessibilidade: ${falhas.join('; ')}.`), 'acessibilidade');
      if (a.h1 !== undefined && a.h1 !== 1) avisos.push(`Títulos: ${a.h1} título(s) principal(is) (h1) na página; o certo é um.`);
      if (a.pulos && a.pulos.length) avisos.push(`Títulos pulando nível: ${a.pulos.join(', ')}.`);
    }
  }
  return { problemas, tetos, avisos };
}

/** As medições numa linha curta por largura (para a revisão da IA e o histórico). */
function resumo(medidas, nicho = 'odontologia') {
  const linhas = [];
  for (const [largura, m] of Object.entries(medidas || {})) {
    if (!m) continue;
    const movel = Number(largura) < 700;
    const sf = m.semFoto && m.semFoto.maior;
    const cv = m.convites && m.convites.maior;
    linhas.push(`${largura} px (${nicho}): maior espaço vazio ${m.vazios && m.vazios[0] ? `${m.vazios[0].altura} px` : 'nenhum'}${movel ? '' : `; laterais vazias ${m.laterais && m.laterais[0] ? `${m.laterais[0].altura} px` : 'nenhuma'}`}; maior trecho sem foto ${sf ? `${fmt(sf.telas)} telas` : '0'}; seções sem foto seguidas ${m.semFoto ? m.semFoto.seguidas : 0}; maior trecho sem convite para agendar ${cv ? `${fmt(cv.telas)} telas` : '—'}; botão de agendar na primeira dobra ${m.convites && m.convites.dobra ? 'sim' : 'não'}; fotos esticadas ${(m.esticadas || []).filter(e => e.res < LIMITES.esticada).length}; títulos com palavra partida ${(m.partidos || []).length}.`);
  }
  return linhas.join('\n');
}

/** O que fica guardado na prévia (lead.previa.conferencia.odonto): os problemas e os números principais. */
function compacto(od) {
  if (!od) return null;
  const medidas = {};
  for (const [largura, m] of Object.entries(od.medidas || {})) {
    if (!m) continue;
    medidas[largura] = {
      alturaPagina: m.alturaPagina,
      vazio: m.vazios && m.vazios[0] ? m.vazios[0].altura : 0,
      ...(Number(largura) >= 700 ? { lateral: m.laterais && m.laterais[0] ? m.laterais[0].altura : 0 } : {}),
      semFoto: m.semFoto && m.semFoto.maior ? m.semFoto.maior.telas : 0,
      secoesSemFoto: m.semFoto ? m.semFoto.seguidas : 0,
      convites: m.convites && m.convites.maior ? m.convites.maior.telas : null,
      dobra: Boolean(m.convites && m.convites.dobra),
      esticadas: (m.esticadas || []).filter(e => e.res < LIMITES.esticada).length
    };
  }
  return {
    problemas: (od.problemas || []).slice(0, 12).map(p => ({ tipo: p.tipo, largura: p.largura, secao: p.secao, valor: p.valor, limite: p.limite, texto: p.texto })),
    medidas,
    ...(od.erro ? { erro: od.erro } : {})
  };
}

// ─── Correção automática da estrutura (src/previa.js) ─────────────────────────
// Peso de cada problema de estrutura (o que a montagem corrige sozinha trocando módulos, a ordem ou a faixa)
const PESO_ESTRUTURA = { vazio: 3, lateral: 3, sem_foto: 2, convites: 2, dobra: 2, esticada: 1 };
const deEstrutura = (p) => Boolean(PESO_ESTRUTURA[p.tipo]);
/**
 * O peso dos problemas de estrutura de uma conferência (odonto: o resultado de avaliar; 0 = nenhum): cada problema
 * pelo tipo e por quanto passou do limite (até 3 vezes). A correção automática fica com a versão de menor peso.
 */
function gravidade(odonto) {
  let peso = 0;
  for (const p of (odonto && odonto.problemas) || []) {
    if (!deEstrutura(p)) continue;
    const excesso = p.tipo === 'esticada' ? p.limite / Math.max(p.valor, 0.05) : p.tipo === 'dobra' || !p.limite ? 1 : p.valor / p.limite;
    peso += PESO_ESTRUTURA[p.tipo] * Math.min(3, Math.max(1, excesso));
  }
  return Math.round(peso * 100) / 100;
}
/** O problema em poucas palavras, sem as seções (para o histórico). */
function curto(p) {
  const onde = ondeTxt(p.largura < 700);
  switch (p.tipo) {
    case 'vazio': return `espaço vazio de ${p.valor} px ${onde}`;
    case 'lateral': return `laterais vazias (${p.valor} px) ${onde}`;
    case 'sem_foto': return `trecho sem foto de ${fmt(p.valor)} telas ${onde}`;
    case 'convites': return `convites para agendar longe (${fmt(p.valor)} telas) ${onde}`;
    case 'dobra': return `sem botão de agendar na primeira dobra ${onde}`;
    case 'esticada': return `foto esticada ${onde}`;
    default: return String(p.texto || '').replace(/\.$/, '');
  }
}

// ─── Medição sem correção possível (src/previa.js) ─────────────────────────────
/**
 * Os problemas de estrutura que a revisão da IA decide pelas capturas quando a correção automática não acha outra
 * estrutura (ou a ajustada não mede melhor): o trecho sem foto, os convites longe e a primeira dobra sem botão. O espaço
 * vazio, as laterais vazias e a foto esticada continuam limitando a nota.
 */
const SEM_CORRECAO = ['sem_foto', 'convites', 'dobra'];
/**
 * A conferência sem os tetos dos tipos de problema sem correção possível (tipos: Set ou lista de SEM_CORRECAO): os tetos
 * e os motivos são refeitos a partir dos de antes das medições daqui (odonto.gerais, guardados em src/site/qa.js) e
 * dos que ficam; os textos dos que saem passam dos avisos para semCorrecao (a revisão avalia pelas capturas). Sem as
 * medições daqui ou sem nada a tirar, devolve a mesma conferência.
 */
function semTetos(conf, tipos) {
  const od = conf && conf.odonto;
  const fora = new Set([...(tipos || [])].filter(t => SEM_CORRECAO.includes(t)));
  if (!od || !od.gerais || !Array.isArray(od.tetos) || !fora.size) return conf;
  const sai = od.tetos.filter(t => fora.has(t.tipo));
  if (!sai.length) return conf;
  const ficam = od.tetos.filter(t => !fora.has(t.tipo));
  const tetos = { ...od.gerais.tetos };
  const motivosTeto = JSON.parse(JSON.stringify(od.gerais.motivosTeto || {}));
  for (const t of ficam) {
    tetos[t.criterio] = Math.min(tetos[t.criterio] ?? 10, t.nota);
    const m = motivosTeto[t.criterio] || (motivosTeto[t.criterio] = []);
    if (!m.includes(t.motivo) && m.length < 4) m.push(t.motivo);
  }
  const textosQueFicam = new Set(ficam.map(t => t.motivo));
  const textos = [...new Set(sai.map(t => t.motivo))].filter(t => !textosQueFicam.has(t));
  return {
    ...conf, tetos, motivosTeto,
    avisos: (conf.avisos || []).filter(a => !textos.includes(a)),
    semCorrecao: [...new Set([...(conf.semCorrecao || []), ...textos])]
  };
}

module.exports = { LIMITES, SEM_CORRECAO, coletarNaPagina, focoVisivel, medir, analisar, avaliar, ajustar, resumo, compacto, uniao, gravidade, deEstrutura, curto, semTetos };
