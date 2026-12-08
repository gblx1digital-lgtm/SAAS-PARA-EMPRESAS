/**
 * A assinatura visual de cada site (a comparação com os sites anteriores, src/site/criativo/semelhanca.js). Sai da
 * conferência que já roda (src/site/qa.js, opção assinatura), em 360 e 1440 px, com a página de volta ao topo depois de
 * rolada (tudo já revelado), sem a faixa da demonstração:
 * 1. g: o desenho das duas primeiras telas numa grade (12 x 16 no computador, 6 x 16 no celular). Cada casa diz o que
 *    mais aparece nela: F foto, T título, X texto, B botão, C cartão ou . vazio. O mesmo desenho dá a mesma grade, mesmo
 *    com cores, fontes e textos diferentes;
 * 2. s (só no computador): a sequência da página inteira. Para cada seção: o tipo (pelo id), uma grade pequena dela
 *    (12 x 3: as colunas, a parte com foto e o alinhamento), o fundo (c claro, m médio, e escuro, f foto) e o
 *    alinhamento do título (e esquerda, c centro, d direita);
 * 3. d: a direção medida na página: as fontes do título e do texto, o botão principal (cantos, preenchimento e caixa),
 *    o cabeçalho (preso, transparente, nome no centro, menu aberto), o título das seções (caixa, alinhamento e tamanho),
 *    a cor do fundo e a da marca;
 * 4. i: a imagem da primeira tela abaixo do cabeçalho: o dHash (as mesmas 64 marcas das fotos) e as cores em 3 x 3
 *    (fica de fora quando a primeira tela tem foto do Google: a regra do Google não permite analisar a foto);
 * 5. w (só no computador): as palavras dos títulos (sem acento, sem as palavras curtas e sem o nome da empresa).
 * Tudo junto fica em cerca de 2 KB por site (as imagens não são guardadas).
 */
const { Jimp, ResizeStrategy } = require('jimp');

const VERSAO = 1;
const GRADE = { 1440: [12, 16], 360: [6, 16] };
const TELAS = 2; // a grade cobre as duas primeiras telas
const SEQ = [12, 3]; // a grade pequena de cada seção

// O id de cada seção → o tipo (os nomes dos sites de hoje e os do motor novo)
const TIPOS = {
  inicio: 'dobra', hero: 'dobra', abertura: 'dobra',
  catalogo: 'oferta', cardapio: 'oferta', servicos: 'oferta', tratamentos: 'oferta', menu: 'oferta', precos: 'oferta',
  sobre: 'sobre', historia: 'sobre', clinica: 'sobre', barbearia: 'sobre',
  experiencia: 'processo', momentos: 'processo', passos: 'processo', 'como-funciona': 'processo', processo: 'processo',
  equipe: 'equipe', time: 'equipe', profissionais: 'equipe',
  estrutura: 'galeria', galeria: 'galeria', fotos: 'galeria', ambiente: 'galeria',
  agendar: 'convite', agende: 'convite', agendamento: 'convite', pedido: 'convite', pedir: 'convite', reservar: 'convite', 'form-acao': 'convite', acao: 'convite',
  'agenda-faixa': 'faixa', faixa: 'faixa',
  contato: 'local', localizacao: 'local', mapa: 'local', endereco: 'local',
  duvidas: 'duvidas', faq: 'duvidas', perguntas: 'duvidas',
  final: 'final', cta: 'final',
  diferenciais: 'provas', provas: 'provas', beneficios: 'provas', destaques: 'provas'
};

/**
 * Roda na página (page.evaluate): a grade, a sequência, a direção medida, as palavras dos títulos e onde o cabeçalho
 * termina (para cortar a imagem). opts: { colunas, linhas, telas, seq: [colunas, linhas], nome, tipos, comSequencia }.
 */
/* eslint-disable no-undef */
function naPagina(opts) {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const sy = window.scrollY;
  const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const corDe = (s) => { const m = String(s || '').match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const hex = (c) => (c ? `#${[c.r, c.g, c.b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}` : '');
  const lum = (c) => { const l = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * l(c.r) + 0.7152 * l(c.g) + 0.0722 * l(c.b); };
  const t0 = performance.now();
  const FORA = '.gbl, .sr, .pular, dialog, [hidden], template, script, style, noscript, .barra-agendar, .flutuante, .c-barra';
  const raiz = (el) => !el || el === document.body || el === document.documentElement;
  const fora = (el) => Boolean(el.closest(FORA));
  // Tudo com memória por elemento: o estilo, se aparece (ele e os pais) e onde os pais deixam aparecer
  const estilos = new Map();
  const cs = (el) => { let x = estilos.get(el); if (!x) { x = getComputedStyle(el); estilos.set(el, x); } return x; };
  const vis = new Map();
  const visivel = (el) => {
    if (raiz(el)) return true;
    if (vis.has(el)) return vis.get(el);
    const x = cs(el);
    const ok = x.display !== 'none' && x.visibility !== 'hidden' && Number(x.opacity) >= 0.15 && !el.matches(FORA) && visivel(el.parentElement);
    vis.set(el, ok);
    return ok;
  };
  const TUDO = { x1: 0, y1: -1e9, x2: vw, y2: 1e9 };
  const clips = new Map();
  // A área em que os filhos de um elemento aparecem (os pais com overflow cortam: carrossel, abas, molduras)
  const clipFilhos = (el) => {
    if (raiz(el)) return TUDO;
    if (clips.has(el)) return clips.get(el);
    const pai = clipFilhos(el.parentElement);
    let r = pai;
    if (pai) {
      const x = cs(el);
      if (x.overflowX !== 'visible' || x.overflowY !== 'visible') {
        const q = el.getBoundingClientRect();
        r = { x1: Math.max(pai.x1, q.left), y1: Math.max(pai.y1, q.top), x2: Math.min(pai.x2, q.right), y2: Math.min(pai.y2, q.bottom) };
        if (r.x2 <= r.x1 || r.y2 <= r.y1) r = null;
      }
    }
    clips.set(el, r);
    return r;
  };
  // O retângulo na página (com a rolagem), cortado pelo que os pais deixam aparecer
  const caixaDe = (pai, r) => {
    const c = clipFilhos(pai);
    if (!c) return null;
    const x1 = Math.max(c.x1, r.left); const y1 = Math.max(c.y1, r.top); const x2 = Math.min(c.x2, r.right); const y2 = Math.min(c.y2, r.bottom);
    if (x2 <= x1 || y2 <= y1) return null;
    return { x: x1, y: y1 + sy, w: x2 - x1, h: y2 - y1 };
  };
  const BRANCO = { r: 255, g: 255, b: 255, a: 1 };
  const fundos = new Map();
  // O fundo que aparece atrás de um elemento (o dele ou o do primeiro pai com fundo)
  const fundoDe = (el) => {
    if (!el) return BRANCO;
    if (fundos.has(el)) return fundos.get(el);
    const c = corDe(cs(el).backgroundColor);
    const r = c && c.a >= 0.5 ? c : fundoDe(el.parentElement);
    fundos.set(el, r);
    return r;
  };

  // ── As marcas da página: fotos, títulos, textos, botões e cartões ──
  const marcas = [];
  const SEL_BOTAO = '.btn, button, [role="button"], input[type="submit"]';
  const CARTAO = /^(DIV|ARTICLE|LI|A|FIGURE|ASIDE|FORM|DETAILS|DL|BLOCKQUOTE)$/;
  for (const el of document.body.querySelectorAll('*')) {
    const tag = el.tagName.toUpperCase();
    if (el instanceof SVGElement && tag !== 'SVG') continue; // as partes de um desenho
    if (!visivel(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 16 || r.height < 16) continue;
    if (/^(IMG|VIDEO|IFRAME|CANVAS|SVG)$/.test(tag)) {
      if (tag === 'SVG' && (r.width < 100 || r.height < 60)) continue; // ícones
      const c = caixaDe(el.parentElement, r);
      if (c && c.w >= 24 && c.h >= 24) marcas.push({ k: 'F', ...c });
      continue;
    }
    const x = cs(el);
    if (x.backgroundImage && x.backgroundImage !== 'none' && /url\(/.test(x.backgroundImage) && r.width >= 60 && r.height >= 60) {
      const c = caixaDe(el.parentElement, r);
      if (c) marcas.push({ k: 'F', ...c });
    }
    if (el.matches(SEL_BOTAO)) {
      const c = caixaDe(el.parentElement, r);
      if (c) marcas.push({ k: 'B', ...c });
      continue;
    }
    // Cartões: um bloco com fundo próprio (diferente do fundo atrás dele), com borda ou com sombra, menor que a tela
    if (!CARTAO.test(tag) || r.width < 80 || r.height < 40 || r.width > vw * 0.92 || !el.closest('main, footer')) continue;
    const bg = corDe(x.backgroundColor);
    let cartao = false;
    if (bg && bg.a >= 0.5) {
      const atras = fundoDe(el.parentElement);
      cartao = Math.hypot(bg.r - atras.r, bg.g - atras.g, bg.b - atras.b) > 18 || (x.boxShadow && x.boxShadow !== 'none');
    }
    if (!cartao) cartao = ['Top', 'Right', 'Bottom', 'Left'].filter(l => parseFloat(x[`border${l}Width`]) >= 1 && (corDe(x[`border${l}Color`]) || { a: 0 }).a > 0.3).length >= 3;
    if (!cartao) continue;
    const c = caixaDe(el.parentElement, r);
    if (c) marcas.push({ k: 'C', ...c });
  }
  const t1 = performance.now();
  const andar = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const faixa = document.createRange();
  const titulos = new Map();
  const ehTitulo = (el) => { if (!titulos.has(el)) titulos.set(el, Boolean(el.closest('h1, h2, h3, [role="heading"]'))); return titulos.get(el); };
  for (let n = andar.nextNode(); n; n = andar.nextNode()) {
    if (!n.nodeValue || !n.nodeValue.trim()) continue;
    const pai = n.parentElement;
    if (!pai || pai instanceof SVGElement || !visivel(pai) || pai.closest(SEL_BOTAO)) continue;
    const k = ehTitulo(pai) ? 'T' : 'X';
    faixa.selectNodeContents(n);
    for (const r of faixa.getClientRects()) {
      if (r.width < 2 || r.height < 2) continue;
      const c = caixaDe(pai, r);
      if (c) marcas.push({ k, ...c });
    }
  }
  const t2 = performance.now();

  // ── Uma grade sobre um retângulo da página: a marca que mais cobre cada casa ──
  const MIN = { F: 0.35, T: 0.1, X: 0.08, B: 0.1, C: 0.35 };
  function grade(x0, y0, w, h, colunas, linhas) {
    const cw = w / colunas; const ch = h / linhas;
    const cobre = Array.from({ length: colunas * linhas }, () => ({ F: 0, T: 0, X: 0, B: 0, C: 0 }));
    for (const m of marcas) {
      const mx2 = m.x + m.w; const my2 = m.y + m.h;
      if (mx2 <= x0 || m.x >= x0 + w || my2 <= y0 || m.y >= y0 + h) continue;
      const c1 = Math.max(0, Math.floor((m.x - x0) / cw)); const c2 = Math.min(colunas - 1, Math.floor((mx2 - x0 - 0.01) / cw));
      const l1 = Math.max(0, Math.floor((m.y - y0) / ch)); const l2 = Math.min(linhas - 1, Math.floor((my2 - y0 - 0.01) / ch));
      for (let l = l1; l <= l2; l++) {
        for (let c = c1; c <= c2; c++) {
          const ox = Math.min(mx2, x0 + (c + 1) * cw) - Math.max(m.x, x0 + c * cw);
          const oy = Math.min(my2, y0 + (l + 1) * ch) - Math.max(m.y, y0 + l * ch);
          if (ox > 0 && oy > 0) cobre[l * colunas + c][m.k] += (ox * oy) / (cw * ch);
        }
      }
    }
    return cobre.map((k) => {
      let melhor = '.'; let nota = 1;
      for (const [letra, min] of Object.entries(MIN)) {
        const v = Math.min(1, k[letra]) / min;
        if (v >= nota && (melhor === '.' || v > nota)) { melhor = letra; nota = v; }
      }
      return melhor;
    }).join('');
  }

  // ── 1. As duas primeiras telas (abaixo da faixa da demonstração) ──
  const gbl = document.querySelector('.gbl');
  const y0 = gbl ? Math.max(0, gbl.getBoundingClientRect().bottom + sy) : 0;
  const g = grade(0, y0, vw, vh * opts.telas, opts.colunas, opts.linhas);

  // ── 2. A sequência da página inteira ──
  const fundoSecao = (el) => {
    const x = cs(el);
    if (/url\(/.test(x.backgroundImage)) return 'f';
    const r = el.getBoundingClientRect();
    const fotoGrande = [...el.querySelectorAll('img, picture, video')].some((i) => {
      const x = i.getBoundingClientRect();
      return x.width * x.height > r.width * r.height * 0.55 && visivel(i);
    });
    if (fotoGrande) return 'f';
    const l = lum(fundoDe(el));
    return l < 0.18 ? 'e' : l < 0.6 ? 'm' : 'c';
  };
  const alinhamento = (el) => {
    const h = el.querySelector('h1, h2, h3');
    if (!h || !visivel(h)) return '';
    const a = getComputedStyle(h).textAlign;
    if (a === 'center') return 'c';
    if (a === 'right' || a === 'end') return 'd';
    return 'e';
  };
  const tipoDe = (el) => {
    const id = semAcento(el.id || '');
    if (opts.tipos[id]) return opts.tipos[id];
    if (el.tagName === 'FOOTER') return 'rodape';
    const c = String(el.getAttribute('data-c') || '').split(':')[0];
    return c || id || el.tagName.toLowerCase();
  };
  const s = [];
  if (opts.comSequencia) {
    const main = document.querySelector('main');
    const secoes = [...(main ? main.children : []), ...document.querySelectorAll('body > footer, footer.rodape, footer.c-rodape')]
      .filter((el, i, todos) => todos.indexOf(el) === i && !fora(el) && visivel(el) && el.getBoundingClientRect().height >= 80);
    for (const el of secoes.slice(0, 24)) {
      const r = el.getBoundingClientRect();
      s.push(`${tipoDe(el)}|${grade(0, r.top + sy, vw, r.height, opts.seq[0], opts.seq[1])}|${fundoSecao(el)}|${alinhamento(el)}`);
    }
  }

  // ── 3. A direção medida ──
  const familia = (el) => (el ? semAcento(getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim()) : '');
  const h1 = document.querySelector('main h1, h1');
  const p = [...document.querySelectorAll('main p')].find(x => visivel(x) && !fora(x) && x.textContent.trim().length > 30);
  const topo = [...document.querySelectorAll('header, .topo, .c-topo')].find(x => !fora(x) && visivel(x));
  const rTopo = topo ? topo.getBoundingClientRect() : null;
  const corte = rTopo && rTopo.top + sy < vh * 0.5 ? Math.max(y0, Math.round(rTopo.bottom + sy)) : y0;
  const botao = [...document.querySelectorAll('main .btn, main a.btn, main button')].find((b) => {
    const r = b.getBoundingClientRect();
    return visivel(b) && !fora(b) && r.top + sy < y0 + vh && r.width > 40 && !(topo && topo.contains(b));
  });
  const d = { ft: familia(h1), fx: familia(p) };
  if (botao) {
    const cs = getComputedStyle(botao);
    const r = botao.getBoundingClientRect();
    const raio = parseFloat(cs.borderTopLeftRadius) || 0;
    const bg = corDe(cs.backgroundColor);
    const borda = parseFloat(cs.borderTopWidth) >= 1 && (corDe(cs.borderTopColor) || { a: 0 }).a > 0.3;
    d.bc = raio >= r.height / 2 - 1 ? 'p' : raio > 3 ? 's' : 'r';
    d.bp = bg && bg.a >= 0.5 ? 's' : borda ? 'c' : 'l';
    d.bx = cs.textTransform === 'uppercase' ? 'a' : 'n';
    d.marca = hex(bg && bg.a >= 0.5 ? bg : corDe(cs.borderTopColor) || corDe(cs.color));
  }
  if (topo) {
    const cs = getComputedStyle(topo);
    const bg = corDe(cs.backgroundColor);
    const logo = topo.querySelector('.logo, .c-logo, [class*="logo"]');
    const rl = logo ? logo.getBoundingClientRect() : null;
    const menu = [...topo.querySelectorAll('nav a')].filter(a => visivel(a) && a.getBoundingClientRect().width > 0).length;
    d.cp = /fixed|sticky/.test(cs.position) ? 'f' : 's';
    d.ct = !bg || bg.a < 0.15 ? 't' : 's';
    d.cc = rl && Math.abs(rl.left + rl.width / 2 - vw / 2) < vw * 0.08 ? 'c' : 'l';
    d.cm = menu >= 2 ? 'a' : 'b';
    d.ch = rTopo.height < 60 ? 1 : rTopo.height < 90 ? 2 : 3;
  }
  const h2 = [...document.querySelectorAll('main h2')].find(x => visivel(x) && !fora(x) && !x.closest('.hero, .c-dobra'));
  if (h2) {
    const cs = getComputedStyle(h2);
    const base = p ? parseFloat(getComputedStyle(p).fontSize) : 16;
    const t = parseFloat(cs.fontSize) / (base || 16);
    d.hx = cs.textTransform === 'uppercase' ? 'a' : 'n';
    d.ha = cs.textAlign === 'center' ? 'c' : 'e';
    d.ht = t < 1.8 ? 1 : t < 2.6 ? 2 : 3;
  }
  const primeira = document.querySelector('main > *:nth-child(2)') || document.body;
  d.fundo = hex(fundoDe(primeira));

  // ── 5. As palavras dos títulos ──
  const nome = new Set(semAcento(opts.nome).split(/[^a-z0-9]+/).filter(Boolean));
  const palavras = new Set();
  for (const h of document.querySelectorAll('main h1, main h2, main h3')) {
    if (fora(h) || !visivel(h)) continue;
    for (const w of semAcento(h.textContent).split(/[^a-z0-9]+/)) if (w.length >= 4 && !nome.has(w)) palavras.add(w);
  }
  return { g, s, d, w: [...palavras].slice(0, 40), corte, vh, vw, ms: [t1 - t0, t2 - t1, performance.now() - t2].map(Math.round) };
}
/* eslint-enable no-undef */

// ─── A imagem da primeira tela ────────────────────────────────────────────────
/** dHash (64 bits) + a cor média, como nas fotos (fotos-worker.js), e as cores numa grade 3 x 3 (RRGGBB cada). */
async function imagem(buf, { corte = 0, escala = 1 } = {}) {
  const img = await Jimp.read(buf);
  const { width, height } = img.bitmap;
  const topo = Math.min(height - 40, Math.max(0, Math.round(corte * escala)));
  img.crop({ x: 0, y: topo, w: width, h: height - topo });
  const c = img.clone();
  c.resize({ w: 144, h: 128, mode: ResizeStrategy.BILINEAR });
  c.resize({ w: 9, h: 8, mode: ResizeStrategy.BILINEAR });
  const b = c.bitmap;
  const cinza = (x, y) => { const i = (y * b.width + x) * 4; return 0.299 * b.data[i] + 0.587 * b.data[i + 1] + 0.114 * b.data[i + 2]; };
  let h = '';
  for (let y = 0; y < 8; y++) {
    let byte = 0;
    for (let x = 0; x < 8; x++) byte = (byte << 1) | (cinza(x, y) > cinza(x + 1, y) ? 1 : 0);
    h += byte.toString(16).padStart(2, '0');
  }
  const m = img.clone();
  m.resize({ w: 3, h: 3, mode: ResizeStrategy.BILINEAR });
  const cores = [];
  for (let i = 0; i < 9; i++) cores.push([0, 1, 2].map(j => m.bitmap.data[i * 4 + j].toString(16).padStart(2, '0')).join(''));
  return { h, c: cores.join('') };
}

/**
 * A assinatura numa largura (page: a página aberta e já rolada até o fim, ou com "reduzir movimento", para tudo estar
 * revelado). Volta ao topo, mede e fotografa a primeira tela. nome: o da empresa (fica fora das palavras).
 * Devolve { g, d, i?, s?, w? }.
 */
async function medir(page, largura, { nome = '' } = {}) {
  const [colunas, linhas] = GRADE[largura] || GRADE[1440];
  await page.evaluate(() => window.scrollTo(0, 0));
  await new Promise(r => setTimeout(r, 350));
  const r = await page.evaluate(naPagina, { colunas, linhas, telas: TELAS, seq: SEQ, nome, tipos: TIPOS, comSequencia: largura >= 1000 });
  // Primeira tela com foto do Google (na conferência, um bloco neutro no lugar dela): a imagem fica fora da assinatura
  // (a regra do Google não permite analisar a foto, e o bloco neutro deixaria esses sites parecidos entre si)
  const comFotoDoGoogle = await page.evaluate(() => [...document.querySelectorAll('img')].some((im) => {
    if (!/^\/p\/[^/]+\/foto\/\d+\//.test(im.getAttribute('src') || '')) return false;
    const x = im.getBoundingClientRect();
    return x.width > 0 && x.height > 0 && x.bottom > 0 && x.top < innerHeight;
  })).catch(() => false);
  const saida = { g: r.g, d: r.d };
  if (!comFotoDoGoogle) {
    const buf = Buffer.from(await page.screenshot({ type: 'jpeg', quality: 70 }));
    const vp = page.viewport() || { deviceScaleFactor: 1 };
    saida.i = await imagem(buf, { corte: r.corte, escala: vp.deviceScaleFactor || 1 });
  }
  // A sequência e as palavras dos títulos só no computador (a comparação usa as de lá)
  if (largura >= 1000) saida.w = r.w;
  if (r.s.length) saida.s = r.s;
  return saida;
}

/** Junta as medidas das duas larguras na assinatura guardada no site. */
function juntar(porLargura, extra = {}) {
  const a = { v: VERSAO, em: new Date().toISOString(), ...extra };
  for (const [w, m] of Object.entries(porLargura)) if (m) a[w] = m;
  return a;
}

/**
 * As assinaturas de vários sites de uma vez (os sites anteriores ainda sem assinatura e a calibração): abre cada
 * endereço do próprio sistema em 360 e 1440 px, com "reduzir movimento" (tudo revelado sem rolar), e mede.
 * lista: [{ url, nome }].
 * Devolve [{ url, assinatura | erro }].
 */
async function assinaturas(lista, { executavel, tempoMax = 120000 } = {}) {
  const puppeteer = require('puppeteer-core');
  const exe = executavel || require('./qa').caminhoChromium();
  if (!exe) return lista.map(x => ({ url: x.url, erro: 'sem navegador' }));
  const browser = await puppeteer.launch({
    executablePath: exe, headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--no-zygote', '--hide-scrollbars', '--mute-audio', '--font-render-hinting=none', '--disable-extensions']
  });
  const tempo = setTimeout(() => { browser.close().catch(() => {}); }, tempoMax);
  const cab = require('./qa').cabecalhos();
  const saida = [];
  try {
    for (const x of lista) {
      const porLargura = {};
      try {
        for (const [largura, altura, movel] of [[360, 780, true], [1440, 900, false]]) {
          const page = await browser.newPage();
          try {
            await page.setViewport({ width: largura, height: altura, deviceScaleFactor: 1, isMobile: movel, hasTouch: movel });
            // Com "reduzir movimento", tudo já aparece sem rolar (o mesmo estado da página rolada até o fim)
            await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
            // Só o próprio sistema, com a marca da conferência (não conta como abertura nem entra no limite de acessos)
            const origem = new URL(x.url).origin;
            await page.setRequestInterception(true);
            page.on('request', (req) => {
              const u = req.url();
              if (u.startsWith(origem)) return req.continue({ headers: { ...req.headers(), ...cab } });
              return /^(data|about|blob):/.test(u) ? req.continue() : req.abort('blockedbyclient');
            });
            const res = await page.goto(x.url, { waitUntil: 'networkidle0', timeout: 30000 });
            if (!res || res.status() !== 200) throw new Error(`a página respondeu ${res ? res.status() : 'nada'}`);
            await new Promise(r => setTimeout(r, 600));
            porLargura[largura] = await medir(page, largura, { nome: x.nome || '' });
          } finally { await page.close().catch(() => {}); }
        }
        saida.push({ url: x.url, assinatura: juntar(porLargura) });
      } catch (e) {
        saida.push({ url: x.url, erro: String(e && e.message || e).slice(0, 160) });
      }
    }
  } finally {
    clearTimeout(tempo);
    await browser.close().catch(() => {});
  }
  return saida;
}

module.exports = { VERSAO, GRADE, TELAS, SEQ, TIPOS, naPagina, imagem, medir, juntar, assinaturas };
