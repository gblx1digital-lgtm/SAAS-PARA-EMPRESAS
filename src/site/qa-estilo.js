/**
 * O estilo exclusivo de cada site (o CSS que a IA escreve, src/site/criativo/css-ia.js) conferido de novo no
 * navegador, dentro da conferência que já roda (src/site/qa.js), em 360, 768 e 1440 px. O conferidor já tira o que
 * pode esconder, cobrir ou apagar; esta é a última rede. O estilo fica num bloco próprio (@supports (--gbl-ia: 1), em
 * src/site/criativo/tokens.js), que sai e volta pela folha de estilo, sem abrir a página de novo. A página é medida com
 * e sem ele, e só conta o que estava certo sem o estilo e ficou errado com ele:
 * - rolagem lateral;
 * - peças da primeira dobra sobrepostas (o aviso da demonstração, o cabeçalho, o nome, o menu, o rótulo, o título, o
 *   texto e os botões da abertura);
 * - selos e avisos escondidos, transparentes, cortados, cobertos ou sem contraste: os selos "Imagem ilustrativa", as
 *   etiquetas "exemplo", o aviso e a nota da demonstração, as notas, o CRO, o responsável técnico, os créditos das
 *   imagens, o botão principal e a barra de agendar;
 * - textos que somem (escondidos, sem tamanho, transparentes ou cortados pela caixa em volta, como um título empurrado
 *   para fora da tela), cobertos ou com contraste abaixo do mínimo (4,5:1; 3:1 nos textos grandes). Sobre foto ou
 *   imagem, o contraste não é medido (só sobre fundos de cor e gradientes, pela ponta pior do gradiente).
 * Depois, o estilo volta e as transições e animações dele terminam na hora: o resto da conferência vê a página como
 * antes. Devolve null (a página não tem estilo exclusivo) ou { quebrou: [motivos curtos] }.
 */

// [seletor, nome] dos selos, avisos e botões que o estilo nunca pode esconder (a ordem é a das mensagens)
const SELOS = [
  ['.od-aviso-ilus', 'o selo "Imagem ilustrativa"'],
  ['.etq-ex', 'a etiqueta "exemplo"'],
  ['.gbl', 'o aviso da demonstração'],
  ['.demo-nota', 'a nota da demonstração'],
  ['.od-nota', 'a nota de aviso'],
  ['.od-cro', 'o CRO'],
  ['.od-rt, .od-rt-rodape', 'o responsável técnico'],
  ['.od-ilus-creditos', 'os créditos das imagens'],
  ['.c-btn-principal, #inicio .acoes .btn', 'o botão principal'],
  ['.barra-agendar .btn', 'a barra de agendar']
];
const MOTIVOS = {
  escondido: 'ficou escondido', 'sem tamanho': 'sumiu', transparente: 'ficou transparente', cortado: 'ficou cortado',
  coberto: 'ficou coberto', contraste: 'ficou sem contraste'
};
const MAX_POR_SELO = 24; // os primeiros de cada tipo (as fotos ilustrativas repetem o mesmo selo)
const MAX_TEXTOS = 160;

/** Quantos blocos de estilo exclusivo a página tem (na página). */
function contarNaPagina() {
  let n = 0;
  for (const sh of document.styleSheets) {
    let regras;
    try { regras = sh.cssRules; } catch (e) { continue; }
    for (const r of regras) if (r instanceof CSSSupportsRule && /--gbl-ia/.test(r.conditionText)) n++;
  }
  return n;
}

/** Na página: as transições (e as animações do estilo exclusivo, ia-...) terminam na hora. */
function terminarNaPagina() {
  void document.body.offsetHeight;
  for (const a of document.getAnimations()) {
    try {
      if (a instanceof CSSTransition) a.finish();
      else if (a instanceof CSSAnimation && /^ia-/.test(a.animationName) && a.effect.getComputedTiming().iterations !== Infinity) a.finish();
    } catch (e) { /* uma animação que não termina fica como está */ }
  }
}

/** Na página: tira os blocos do estilo exclusivo (guardados para voltar). Devolve quantos saíram. */
function tirarNaPagina() {
  const achados = [];
  for (const sh of document.styleSheets) {
    let regras;
    try { regras = sh.cssRules; } catch (e) { continue; }
    for (let i = regras.length - 1; i >= 0; i--) {
      const r = regras[i];
      if (r instanceof CSSSupportsRule && /--gbl-ia/.test(r.conditionText)) { achados.push({ sh, i, texto: r.cssText }); sh.deleteRule(i); }
    }
  }
  window.__gblEstiloIA = achados;
  return achados.length;
}

/** Na página: devolve os blocos tirados, no mesmo lugar. */
function devolverNaPagina() {
  const achados = window.__gblEstiloIA || [];
  for (const a of achados.slice().reverse()) a.sh.insertRule(a.texto, Math.min(a.i, a.sh.cssRules.length));
  window.__gblEstiloIA = null;
  return achados.length;
}

/**
 * Na página: as medidas que o estilo pode quebrar. grupos: SELOS. Devolve { rolagem, sobrepostas, selos, textos }:
 * selos por "grupo:índice" ({ ok, motivo }) e textos pelo índice na lista ({ c: contraste ou null, min, nome, coberto,
 * sumiu: '' ou o motivo }).
 */
async function medirNaPagina({ grupos, maxPorSelo, maxTextos }) {
  // A espera depois de rolar termina as transições que a rolagem começou (as seções reveladas pela rolagem entram na hora)
  const esperar = async (ms) => {
    await new Promise(r => setTimeout(r, ms));
    for (const a of document.getAnimations()) { try { if (a instanceof CSSTransition) a.finish(); } catch (e) { /* segue */ } }
  };
  const ir = (y) => window.scrollTo({ top: Math.max(0, y), left: 0, behavior: 'instant' });
  const raiz = document.documentElement;
  const vw = raiz.clientWidth;
  const vh = window.innerHeight;
  const y0 = window.scrollY;
  const nome = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : ''}`;
  // Fora da conta: o que está fechado, escondido de propósito ou ainda não revelado pela rolagem (.rv sem .visivel)
  const fechado = (el) => Boolean(el.closest('[hidden], dialog:not([open]), template, .sr, .pular, .rv:not(.visivel)')) || Boolean(el.closest('details:not([open])') && !el.closest('summary'));
  // Qualquer cor calculada (rgb, color(), oklab...) em [r, g, b, a], pelo próprio navegador
  const tela = document.createElement('canvas');
  tela.width = 1; tela.height = 1;
  const ctx = tela.getContext('2d', { willReadFrequently: true });
  const memo = new Map();
  const cor = (s) => {
    if (!s || s === 'transparent') return [0, 0, 0, 0];
    if (memo.has(s)) return memo.get(s);
    ctx.fillStyle = '#010203';
    ctx.fillStyle = s;
    let v = null;
    if (ctx.fillStyle !== '#010203' || /^#010203$/i.test(s)) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      v = [d[0], d[1], d[2], d[3] / 255];
    }
    memo.set(s, v);
    return v;
  };
  const PARADAS = /(rgba?|hsla?|color|oklab|oklch|lab|lch)\([^()]*\)|#[0-9a-f]{3,8}\b|transparent/gi;
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const sobre = (c, f) => [c[0] * c[3] + f[0] * (1 - c[3]), c[1] * c[3] + f[1] * (1 - c[3]), c[2] * c[3] + f[2] * (1 - c[3]), 1];
  const extremos = (l) => {
    if (l.length <= 2) return l;
    let a = l[0]; let b = l[0];
    for (const c of l) { if (lum(c) < lum(a)) a = c; if (lum(c) > lum(b)) b = c; }
    return [a, b];
  };
  const midia = (e) => /^(IMG|VIDEO|CANVAS|PICTURE|IFRAME|OBJECT|EMBED)$/.test(e.tagName) || e instanceof SVGElement;
  // As peças presas na tela (o cabeçalho e a barra de agendar) aparecem e somem com a rolagem: não contam como cobertura.
  // O estilo exclusivo não prende nada na tela (o conferidor tira position); o cabeçalho que cresce por cima da abertura
  // aparece na sobreposição da primeira dobra
  const presa = (e) => {
    for (let a = e; a && a !== document.body && a !== raiz; a = a.parentElement) {
      const p = getComputedStyle(a).position;
      if (p === 'fixed' || p === 'sticky') return true;
    }
    return false;
  };
  // O que está atrás do ponto (x, y) do elemento: coberto (outra peça por cima) e os fundos possíveis (as pontas de um
  // gradiente), ou fundos null (foto, imagem ou desenho atrás: o contraste não vale)
  const fundo = (el, x, y) => {
    const pilha = document.elementsFromPoint(x, y);
    const i = pilha.indexOf(el);
    if (i < 0) return { coberto: true, fundos: null };
    const coberto = pilha.slice(0, i).some(e => !el.contains(e) && !presa(e));
    const camadas = [];
    for (const e of pilha.slice(i)) {
      if (e !== el && midia(e)) return { coberto, fundos: null };
      const cs = getComputedStyle(e);
      const bc = cor(cs.backgroundColor) || [0, 0, 0, 0];
      let grad = null;
      if (cs.backgroundImage && cs.backgroundImage !== 'none') {
        if (/url\(/i.test(cs.backgroundImage)) return { coberto, fundos: null };
        grad = (cs.backgroundImage.match(PARADAS) || []).map(cor).filter(Boolean);
        if (!grad.length) return { coberto, fundos: null };
      }
      camadas.push({ bc, grad });
      if (bc[3] >= 0.999 || (grad && grad.every(p => p[3] >= 0.999))) break;
    }
    let fundos = [[255, 255, 255, 1]];
    for (const c of camadas.reverse()) {
      if (c.bc[3] > 0) fundos = fundos.map(f => sobre(c.bc, f));
      if (c.grad) fundos = extremos(fundos.flatMap(f => c.grad.map(p => sobre(p, f))));
    }
    return { coberto, fundos: extremos(fundos) };
  };
  const contraste = (el, fundos) => {
    const t = cor(getComputedStyle(el).color);
    if (!t) return null;
    let pior = Infinity;
    for (const f of fundos) {
      const a = lum(sobre(t, f)); const b = lum(f);
      pior = Math.min(pior, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
    }
    return Math.round(pior * 100) / 100;
  };
  const minimo = (el) => {
    const cs = getComputedStyle(el);
    const px = parseFloat(cs.fontSize) || 16;
    return px >= 24 || (px >= 18.66 && (parseInt(cs.fontWeight, 10) || 400) >= 700) ? 3 : 4.5;
  };
  const opacidade = (el) => { let o = 1; for (let a = el; a && a.nodeType === 1; a = a.parentElement) o *= parseFloat(getComputedStyle(a).opacity); return o; };
  // A parte do elemento que aparece: dentro da largura da tela e das caixas que cortam o que passa delas
  const parteVisivel = (el, r) => {
    let x1 = Math.max(r.left, 0); let x2 = Math.min(r.right, vw); let y1 = r.top; let y2 = r.bottom;
    for (let a = el.parentElement; a && a !== document.body && a !== raiz; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.position === 'fixed') break;
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const q = a.getBoundingClientRect();
      if (cs.overflowX !== 'visible') { x1 = Math.max(x1, q.left); x2 = Math.min(x2, q.right); }
      if (cs.overflowY !== 'visible') { y1 = Math.max(y1, q.top); y2 = Math.min(y2, q.bottom); }
    }
    const area = r.width * r.height;
    return area ? (Math.max(0, x2 - x1) * Math.max(0, y2 - y1)) / area : 0;
  };
  // Leva o elemento para o meio da tela (sem mexer nas listas que rolam de lado) e devolve a caixa da primeira linha
  const centrar = (el) => {
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > vh) ir(window.scrollY + r.top + Math.min(r.height, vh) / 2 - vh / 2);
    return el.getClientRects()[0] || el.getBoundingClientRect();
  };
  // Mede a cobertura mesmo das peças que não recebem clique (o selo sobre a foto, por exemplo)
  const folha = new CSSStyleSheet();
  folha.replaceSync('*,*::before,*::after{pointer-events:auto!important}');
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, folha];
  try {
    ir(0);
    await esperar(180);
    const rolagem = raiz.scrollWidth > vw + 1;
    const visivel = (el) => { const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && !fechado(el); };
    const pecas = ['.gbl', '#topo', '#topo .logo', '#menu-btn', '#inicio .hero-rotulo', '#inicio .hero-tit', '#inicio .hero-sub', '#inicio .acoes']
      .map(s => document.querySelector(s)).filter(el => el && visivel(el) && el.getBoundingClientRect().width);
    const sobrepostas = [];
    for (let i = 0; i < pecas.length; i++) {
      for (let j = i + 1; j < pecas.length; j++) {
        if (pecas[i].contains(pecas[j]) || pecas[j].contains(pecas[i])) continue;
        const a = pecas[i].getBoundingClientRect(); const b = pecas[j].getBoundingClientRect();
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (x > 4 && y > 4) sobrepostas.push(`${nome(pecas[i])} e ${nome(pecas[j])}`);
      }
    }
    // Do meio da página (a barra de agendar aparece depois da abertura), cada peça vai para o meio da tela
    ir((raiz.scrollHeight - vh) / 2);
    await esperar(220);
    const selos = {};
    grupos.forEach(([sel], g) => {
      [...document.querySelectorAll(sel)].slice(0, maxPorSelo).forEach((el, k) => {
        if (fechado(el)) return;
        const chave = `${g}:${k}`;
        const cs = getComputedStyle(el);
        if (cs.display === 'none') { selos[chave] = { ok: false, motivo: 'escondido' }; return; }
        const r = centrar(el);
        if (r.width < 4 || r.height < 4) { selos[chave] = { ok: false, motivo: 'sem tamanho' }; return; }
        if (cs.visibility !== 'visible') { selos[chave] = { ok: false, motivo: 'escondido' }; return; }
        if (opacidade(el) < 0.85) { selos[chave] = { ok: false, motivo: 'transparente' }; return; }
        if (parteVisivel(el, r) < 0.6) { selos[chave] = { ok: false, motivo: 'cortado' }; return; }
        const y = r.top + r.height / 2;
        const pontos = [0.5, 0.2, 0.8].map(p => r.left + r.width * p).filter(x => x >= 0 && x <= vw && y >= 0 && y <= vh);
        let f = null;
        for (const x of pontos) {
          const fx = fundo(el, x, y);
          if (fx.coberto) { selos[chave] = { ok: false, motivo: 'coberto' }; return; }
          if (!f) f = fx;
        }
        const c = f && f.fundos && /\S/.test(el.textContent) ? contraste(el, f.fundos) : null;
        selos[chave] = c !== null && c < 4.5 ? { ok: false, motivo: 'contraste' } : { ok: true, motivo: '' };
      });
    });
    // Os textos: o contraste e a cobertura de cada um, ou o motivo de ter sumido (escondido, sem tamanho, transparente
    // ou cortado pela caixa em volta; numa lista que rola de lado, o que está fora da caixa não conta)
    const rolaDeLado = (el) => {
      for (let a = el.parentElement; a && a !== document.body && a !== raiz; a = a.parentElement) {
        const ox = getComputedStyle(a).overflowX;
        if ((ox === 'auto' || ox === 'scroll') && a.scrollWidth > a.clientWidth + 1) return true;
      }
      return false;
    };
    const textos = {};
    const lista = document.querySelectorAll('main h1, main h2, main h3, main h4, main p, main li, main a, main summary, main figcaption, main dt, main dd, main blockquote, main span, main strong, main em, main small, main label, main .btn, #topo a, #topo .logo, footer p, footer a, footer li, footer span, .barra-agendar a');
    let n = 0;
    for (let k = 0; k < lista.length && n < maxTextos; k++) {
      const el = lista[k];
      if (fechado(el) || ![...el.childNodes].some(t => t.nodeType === 3 && t.textContent.trim())) continue;
      n++;
      const sumiu = (motivo) => { textos[k] = { c: null, min: 4.5, nome: nome(el), coberto: false, sumiu: motivo }; };
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility !== 'visible') { sumiu('escondido'); continue; }
      const r = centrar(el);
      if (r.width < 2 || r.height < 2) { sumiu('sem tamanho'); continue; }
      if (opacidade(el) < 0.5) { sumiu('transparente'); continue; }
      if (parteVisivel(el, r) < 0.6) { if (!rolaDeLado(el)) sumiu('cortado'); continue; }
      const x = r.left + Math.min(r.width / 2, 16);
      const y = r.top + r.height / 2;
      if (x < 0 || x > vw || y < 0 || y > vh) continue;
      const f = fundo(el, x, y);
      textos[k] = { c: f.fundos ? contraste(el, f.fundos) : null, min: minimo(el), nome: nome(el), coberto: f.coberto, sumiu: '' };
    }
    return { rolagem, sobrepostas, selos, textos };
  } finally {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== folha);
    ir(y0);
  }
}

const virgula = (n) => String(n).replace('.', ',');

/**
 * As medidas com o estilo, tiradas antes e depois da medida sem ele: só conta como errado o que deu errado nas duas
 * (o que a própria medida mexeu na página, como o carrossel e as seções reveladas pela rolagem, não vira quebra).
 */
function juntarCom(a, b) {
  const selos = {};
  for (const k of Object.keys(a.selos)) if (b.selos[k]) selos[k] = a.selos[k].ok || b.selos[k].ok ? { ok: true, motivo: '' } : a.selos[k];
  const textos = {};
  for (const k of Object.keys(a.textos)) {
    const x = a.textos[k]; const y = b.textos[k];
    if (!y) continue;
    if (x.sumiu && y.sumiu) { textos[k] = x; continue; }
    // Sumiu numa medida só: vale a outra
    const v = [x, y].filter(t => !t.sumiu);
    const cs = v.map(t => t.c).filter(c => c !== null && c !== undefined);
    textos[k] = { ...v[0], sumiu: '', c: cs.length === v.length ? Math.max(...cs) : null, coberto: v.every(t => t.coberto) };
  }
  return { rolagem: a.rolagem && b.rolagem, sobrepostas: a.sobrepostas.filter(p => b.sobrepostas.includes(p)), selos, textos };
}

/** O que estava certo sem o estilo e ficou errado com ele: [motivos curtos]. com e sem: as medidas da página. */
function comparar(com, sem) {
  const q = [];
  if (com.rolagem && !sem.rolagem) q.push('rolagem lateral');
  const novas = com.sobrepostas.filter(p => !sem.sobrepostas.includes(p));
  if (novas.length) q.push(`peças da abertura sobrepostas (${novas.slice(0, 2).join('; ')})`);
  const porSelo = new Map();
  for (const [k, v] of Object.entries(com.selos)) {
    const s = sem.selos[k];
    const g = Number(k.split(':')[0]);
    if (s && s.ok && !v.ok && !porSelo.has(g)) porSelo.set(g, v.motivo);
  }
  for (const [g, motivo] of [...porSelo].sort((a, b) => a[0] - b[0])) q.push(`${SELOS[g][1]} ${MOTIVOS[motivo] || motivo}`);
  const cobertos = new Set();
  const baixos = new Map();
  const sumidos = new Set();
  for (const [k, v] of Object.entries(com.textos)) {
    const s = sem.textos[k];
    if (!s || s.sumiu) continue;
    if (v.sumiu) { sumidos.add(v.nome); continue; }
    if (v.coberto && !s.coberto) cobertos.add(v.nome);
    if (v.c !== null && s.c !== null && s.c >= s.min && v.c < v.min && v.c < s.c - 0.1 && !baixos.has(v.nome)) baixos.set(v.nome, v.c);
  }
  if (sumidos.size) q.push(`texto sumiu (${[...sumidos].slice(0, 3).join(', ')})`);
  if (cobertos.size) q.push(`texto coberto (${[...cobertos].slice(0, 3).join(', ')})`);
  if (baixos.size) q.push(`contraste baixo (${[...baixos].slice(0, 3).map(([n, c]) => `${n} ${virgula(c)}:1`).join(', ')})`);
  return q;
}

/**
 * Confere o estilo exclusivo na página aberta (puppeteer): mede com o estilo, sem ele e com ele de novo. Devolve null
 * (a página não tem estilo exclusivo) ou { quebrou }.
 */
async function conferir(page) {
  if (!(await page.evaluate(contarNaPagina))) return null;
  const opcoes = { grupos: SELOS, maxPorSelo: MAX_POR_SELO, maxTextos: MAX_TEXTOS };
  await page.evaluate(terminarNaPagina);
  const com = await page.evaluate(medirNaPagina, opcoes);
  let sem;
  try {
    await page.evaluate(tirarNaPagina);
    await page.evaluate(terminarNaPagina);
    sem = await page.evaluate(medirNaPagina, opcoes);
  } finally {
    await page.evaluate(devolverNaPagina).catch(() => {});
    await page.evaluate(terminarNaPagina).catch(() => {});
  }
  const com2 = await page.evaluate(medirNaPagina, opcoes);
  return { quebrou: comparar(juntarCom(com, com2), sem) };
}

module.exports = { SELOS, conferir, comparar, juntarCom, medirNaPagina, tirarNaPagina, devolverNaPagina, terminarNaPagina, contarNaPagina };
