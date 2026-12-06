/**
 * O conferidor do estilo exclusivo (o CSS que a IA escreve só para aquele site, até cerca de 3 KB). Ele roda uma vez,
 * quando o projeto é conferido, e o resultado é guardado já conferido: a página nunca reprocessa o estilo (uma mudança
 * futura aqui não altera os sites já feitos). Conferir duas vezes dá o mesmo resultado.
 *
 * O que fica:
 * - regras só com as classes do motor (c-...) e elementos comuns dentro delas, sempre dentro do site (cada seletor
 *   ganha "html.v3 " na frente: as páginas de agendamento e do painel não têm essa classe);
 * - propriedades de acabamento com valores em faixas seguras: cores, gradientes, bordas, cantos, sombras, espaçamento
 *   e caixa das letras, peso, transições e animações curtas (sem repetição infinita), filtros e recortes só nas fotos,
 *   pequenas rotações e deslocamentos;
 * - @keyframes (com o nome trocado para ia-...) e @media por largura.
 * O que sai:
 * - qualquer endereço ou arquivo (url(, inclusive com escape), @import, @font-face e as outras regras @;
 * - texto escrito pelo CSS (content só vazio), para não aparecer informação inventada;
 * - o que esconde, encolhe, cobre ou apaga: display, visibility, opacity abaixo de 0,85, font-size, width e height (só
 *   nos enfeites ::before e ::after, pequenos), position, z-index, overflow, margin, cores transparentes no texto,
 *   bordas e contornos com mais de 8 px, e o texto e o fundo da mesma regra sem contraste (4,5:1);
 * - seletores com id, atributo, *, :has() ou classes que não são do motor;
 * - !important, variáveis próprias e propriedades fora da lista.
 * Os selos "Imagem ilustrativa", as etiquetas "exemplo", o aviso da demonstração, a barra de agendar, as notas, os
 * dados legais e os botões nunca são alvo: cada seletor ganha no fim uma guarda que os deixa de fora (e o que está
 * dentro deles), sem mudar a força da regra; os botões só mudam o acabamento, pelas regras que dizem que são deles. O
 * CSS do motor ainda prende o visual deles com !important, e a conferência no navegador (src/site/qa-estilo.js) tira o
 * estilo se ele quebrar alguma coisa.
 */
const MAX_ENTRADA = 9000;
const MAX_SAIDA = 3200;

const ELEMENTOS = new Set(['a', 'p', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'figure', 'figcaption', 'img', 'span', 'strong', 'em', 'b', 'i', 'small',
  'blockquote', 'section', 'header', 'footer', 'nav', 'article', 'aside', 'div', 'dl', 'dt', 'dd', 'details', 'summary', 'time', 'address', 'picture', 'hr']);
// O alvo da regra (a última parte do seletor) sem classe do motor só pode ser um destes (span, div, small... podem ser
// os selos, as etiquetas e os avisos)
const ALVOS_SOLTOS = new Set(['h1', 'h2', 'h3', 'h4', 'p', 'li', 'img', 'a', 'blockquote', 'figcaption', 'dt', 'dd', 'summary', 'hr', 'ul', 'ol', 'picture']);
const CLASSE = /^c-[a-z0-9-]{1,40}$/;
const CLASSES_SOLTAS = new Set(['btn', 'btn-cor', 'btn-linha', 'btn-claro', 'rotulo', 'secao', 'wrap', 'hero-tit', 'hero-sub', 'hero-rotulo', 'logo', 'logo-nome']);
const PSEUDO_CLASSES = new Set(['hover', 'focus', 'focus-visible', 'focus-within', 'active', 'first-child', 'last-child', 'first-of-type', 'last-of-type', 'only-child', 'visited']);
const PSEUDO_FUNCOES = new Set(['nth-child', 'nth-of-type', 'nth-last-child', 'not']);
const PSEUDO_ELEMENTOS = new Set(['before', 'after', 'first-letter', 'first-line', 'marker', 'selection']);

// Propriedades permitidas → conferência do valor
const num = (v) => parseFloat(v);
const entre = (v, a, b) => { const n = num(v); return Number.isFinite(n) && n >= a && n <= b; };
function tamanhos(v, maxPx, { negativo = false } = {}) {
  const partes = String(v).trim().split(/\s+/);
  if (partes.length > 4) return false;
  return partes.every(p => p === '0' || p === 'auto' || (() => {
    const m = /^(-?\d*\.?\d+)(px|em|rem|%|vw|vh|ch)$/.exec(p);
    if (!m) return false;
    const n = Number(m[1]);
    if (n < 0 && !negativo) return false;
    const px = m[2] === 'px' ? Math.abs(n) : m[2] === '%' || m[2] === 'vw' || m[2] === 'vh' ? Math.abs(n) * 12 : Math.abs(n) * 16;
    return px <= maxPx;
  })());
}
const COR = /^(#[0-9a-f]{3}|#[0-9a-f]{4}|#[0-9a-f]{6}|#[0-9a-f]{8}|(rgb|rgba|hsl|hsla)\([0-9.,%\s/deg-]+\)|var\(--c-[a-z0-9-]+\)|currentcolor|inherit|white|black|transparent|color-mix\(in (srgb|oklab), [^;{}]+\))$/i;
/** Uma cor sem transparência forte (o texto nunca some). */
function corOpaca(v) {
  const s = String(v).trim().toLowerCase();
  if (s === 'transparent') return false;
  if (/^#[0-9a-f]{4}$/.test(s)) return parseInt(s[4] + s[4], 16) / 255 >= 0.85;
  if (/^#[0-9a-f]{8}$/.test(s)) return parseInt(s.slice(7, 9), 16) / 255 >= 0.85;
  const m = /^(?:rgba?|hsla?)\((.+)\)$/.exec(s);
  if (m) {
    const partes = m[1].split(/[,/]/).map(x => x.trim());
    if (partes.length >= 4) { const a = partes[3].endsWith('%') ? num(partes[3]) / 100 : num(partes[3]); return a >= 0.85; }
  }
  if (/^color-mix/.test(s)) return !/transparent/.test(s);
  return COR.test(s);
}
const cores = (v) => String(v).split(/\s+(?![^(]*\))/).every(p => COR.test(p.trim()) || /^(-?\d*\.?\d+)(px|em|rem)?$/.test(p) || ['solid', 'dashed', 'dotted', 'double', 'none', 'inset'].includes(p));
/** Borda ou contorno pela forma curta: cor, estilo e uma espessura de até 8 px (uma borda enorme cobriria a página). */
const borda = (v) => {
  const partes = String(v).trim().split(/\s+(?![^(]*\))/);
  return partes.length <= 3 && partes.filter(p => !COR.test(p) && !['solid', 'dashed', 'dotted', 'double', 'none', 'inset'].includes(p)).every(p => tamanhos(p, 8)) &&
    partes.filter(p => tamanhos(p, 8) && !COR.test(p)).length <= 1;
};
const GRADIENTE = /^(repeating-)?(linear|radial|conic)-gradient\([^;{}]+\)$/i;
function fundo(v) {
  const s = String(v).trim();
  if (COR.test(s)) return true;
  // Até 3 camadas de gradiente (e uma cor no fim)
  const camadas = s.split(/,(?![^(]*\))/).map(x => x.trim());
  return camadas.length <= 4 && camadas.every(c => GRADIENTE.test(c) || COR.test(c));
}
const sombra = (v) => String(v).split(/,(?![^(]*\))/).length <= 3 && String(v).split(/,(?![^(]*\))/).every(s => s.trim() === 'none' || s.trim().split(/\s+(?![^(]*\))/).every(p => p === 'inset' || COR.test(p) || tamanhos(p, 80, { negativo: true })));
const tempo = (v, max) => { const m = /^(\d*\.?\d+)(ms|s)$/.exec(String(v).trim()); return Boolean(m) && (m[2] === 'ms' ? Number(m[1]) / 1000 : Number(m[1])) <= max; };
const TIMING = /^(ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end|cubic-bezier\([0-9.,\s-]+\)|steps\(\d+(,\s*(start|end|jump-none|jump-both))?\))$/;
function transicao(v) {
  return String(v).split(/,(?![^(]*\))/).length <= 4 && String(v).split(/,(?![^(]*\))/).every(t => t.trim().split(/\s+(?![^(]*\))/).every(p =>
    /^[a-z-]+$/.test(p) || tempo(p, 0.8) || TIMING.test(p)));
}
const nomes = new Map(); // keyframes vistos nesta conferência
function animacao(v) {
  return String(v).split(/,(?![^(]*\))/).length <= 3 && String(v).split(/,(?![^(]*\))/).every(a => {
    const partes = a.trim().split(/\s+(?![^(]*\))/);
    let duracao = false;
    for (const p of partes) {
      if (p === 'infinite') return false;
      if (/^(\d*\.?\d+)(ms|s)$/.test(p)) { if (!duracao) { if (!tempo(p, 1.2)) return false; duracao = true; } else if (!tempo(p, 1.5)) return false; continue; }
      if (/^\d+$/.test(p)) { if (Number(p) > 3) return false; continue; }
      if (TIMING.test(p) || ['normal', 'reverse', 'alternate', 'alternate-reverse', 'none', 'forwards', 'backwards', 'both', 'running', 'paused'].includes(p)) continue;
      if (/^ia-[a-z0-9-]{1,40}$/.test(p)) continue;
      return false;
    }
    return duracao;
  });
}
function transformacao(v) {
  const s = String(v).trim();
  if (s === 'none') return true;
  const fns = s.match(/[a-z0-9]+\([^)]*\)/gi) || [];
  if (fns.join(' ').replace(/\s+/g, '') !== s.replace(/\s+/g, '')) return false;
  return fns.length <= 3 && fns.every(f => {
    const m = /^([a-z0-9]+)\(([^)]*)\)$/i.exec(f);
    const nome = m[1].toLowerCase();
    const args = m[2].split(',').map(x => x.trim());
    if (/^translate(x|y)?$/.test(nome)) return args.every(a => tamanhos(a, 24, { negativo: true }));
    if (/^rotate(z)?$/.test(nome)) return args.length === 1 && /^-?\d*\.?\d+deg$/.test(args[0]) && Math.abs(num(args[0])) <= 6;
    if (/^skew(x|y)?$/.test(nome)) return args.every(a => /^-?\d*\.?\d+deg$/.test(a) && Math.abs(num(a)) <= 6);
    if (/^scale(x|y)?$/.test(nome)) return args.every(a => entre(a, 0.94, 1.06));
    return false;
  });
}
const FILTROS = /^(grayscale|sepia|saturate|contrast|brightness|hue-rotate|drop-shadow)\(/;
function filtro(v) {
  const s = String(v).trim();
  if (s === 'none') return true;
  const fns = s.match(/[a-z-]+\((?:[^()]|\([^()]*\))*\)/gi) || [];
  if (fns.join(' ').replace(/\s+/g, '') !== s.replace(/\s+/g, '')) return false;
  return fns.length <= 4 && fns.every(f => {
    if (!FILTROS.test(f)) return false;
    const a = /\(([^)]*)/.exec(f)[1].trim();
    if (/^(brightness|contrast|saturate)/.test(f)) return entre(a, 0.6, 1.6) || (a.endsWith('%') && entre(a, 60, 160));
    if (/^(grayscale|sepia)/.test(f)) return entre(a, 0, 1) || (a.endsWith('%') && entre(a, 0, 100));
    if (/^hue-rotate/.test(f)) return /^-?\d+deg$/.test(a);
    return sombra(f.replace(/^drop-shadow\(|\)$/g, ''));
  });
}
function recorte(v) {
  const s = String(v).trim();
  if (s === 'none') return true;
  let m = /^inset\(([^)]*)\)$/.exec(s);
  if (m) return m[1].replace(/round\s+[^)]*/, '').trim().split(/\s+/).every(p => p === '0' || (p.endsWith('%') ? entre(p, 0, 12) : tamanhos(p, 40)));
  m = /^(circle|ellipse)\(([^)]*)\)$/.exec(s);
  if (m) return m[2].split(/\s+at\s+/)[0].trim().split(/\s+/).every(p => p.endsWith('%') && entre(p, 40, 100));
  return false;
}

/**
 * As propriedades e a conferência de cada uma. onde: 'img' (só em seletores que terminam em img) ou 'pseudo' (só em
 * ::before e ::after).
 */
const PROPS = {
  color: { ok: corOpaca }, 'background-color': { ok: (v) => COR.test(String(v).trim()) }, background: { ok: fundo }, 'background-image': { ok: (v) => String(v).split(/,(?![^(]*\))/).every(c => GRADIENTE.test(c.trim())) },
  'border-color': { ok: cores }, border: { ok: borda }, 'border-top': { ok: borda }, 'border-bottom': { ok: borda }, 'border-left': { ok: borda }, 'border-right': { ok: borda },
  'border-width': { ok: (v) => tamanhos(v, 8) }, 'border-style': { ok: (v) => /^(solid|dashed|dotted|double|none)(\s+(solid|dashed|dotted|double|none)){0,3}$/.test(v) },
  'border-radius': { ok: (v) => String(v).split('/').every(p => tamanhos(p.trim(), 999)) },
  'border-top-left-radius': { ok: (v) => tamanhos(v, 999) }, 'border-top-right-radius': { ok: (v) => tamanhos(v, 999) }, 'border-bottom-left-radius': { ok: (v) => tamanhos(v, 999) }, 'border-bottom-right-radius': { ok: (v) => tamanhos(v, 999) },
  outline: { ok: borda }, 'outline-offset': { ok: (v) => tamanhos(v, 8, { negativo: true }) },
  'box-shadow': { ok: sombra }, 'text-shadow': { ok: sombra },
  'letter-spacing': { ok: (v) => v === 'normal' || (/^-?\d*\.?\d+em$/.test(v) && entre(v, -0.04, 0.32)) || (/^-?\d*\.?\d+px$/.test(v) && entre(v, -1, 5)) },
  'word-spacing': { ok: (v) => v === 'normal' || (/em$/.test(v) && entre(v, -0.05, 0.4)) },
  'line-height': { ok: (v) => v === 'normal' || (/^\d*\.?\d+$/.test(v) && entre(v, 0.95, 2)) },
  'font-style': { ok: (v) => ['normal', 'italic'].includes(v) }, 'font-weight': { ok: (v) => ['normal', 'bold'].includes(v) || (/^\d{3}$/.test(v) && entre(v, 300, 900)) },
  'font-variant-numeric': { ok: (v) => /^[a-z-]+(\s+[a-z-]+)*$/.test(v) }, 'font-variant-caps': { ok: (v) => /^[a-z-]+$/.test(v) },
  'text-transform': { ok: (v) => ['none', 'uppercase', 'lowercase', 'capitalize'].includes(v) }, 'text-align': { ok: (v) => ['left', 'right', 'center', 'start', 'end'].includes(v) },
  'text-decoration': { ok: (v) => /^[a-z0-9#(),.%\s-]+$/i.test(v) }, 'text-decoration-color': { ok: (v) => COR.test(v) }, 'text-decoration-thickness': { ok: (v) => tamanhos(v, 8) },
  'text-underline-offset': { ok: (v) => tamanhos(v, 12) }, 'text-decoration-style': { ok: (v) => /^(solid|double|dotted|dashed|wavy)$/.test(v) },
  'text-wrap': { ok: (v) => ['balance', 'pretty', 'wrap'].includes(v) },
  padding: { ok: (v) => tamanhos(v, 120) }, 'padding-top': { ok: (v) => tamanhos(v, 120) }, 'padding-bottom': { ok: (v) => tamanhos(v, 120) },
  'padding-left': { ok: (v) => tamanhos(v, 120) }, 'padding-right': { ok: (v) => tamanhos(v, 120) }, 'padding-inline': { ok: (v) => tamanhos(v, 120) }, 'padding-block': { ok: (v) => tamanhos(v, 120) },
  gap: { ok: (v) => tamanhos(v, 64) }, 'row-gap': { ok: (v) => tamanhos(v, 64) }, 'column-gap': { ok: (v) => tamanhos(v, 64) },
  opacity: { ok: (v) => entre(v, 0.85, 1) },
  transition: { ok: transicao }, 'transition-duration': { ok: (v) => String(v).split(',').every(t => tempo(t.trim(), 0.8)) }, 'transition-timing-function': { ok: (v) => TIMING.test(v) },
  'transition-property': { ok: (v) => /^[a-z-]+(,\s*[a-z-]+)*$/.test(v) }, 'transition-delay': { ok: (v) => tempo(v, 0.4) },
  animation: { ok: animacao }, 'animation-name': { ok: (v) => /^ia-[a-z0-9-]{1,40}$/.test(v) }, 'animation-duration': { ok: (v) => tempo(v, 1.2) },
  'animation-timing-function': { ok: (v) => TIMING.test(v) }, 'animation-delay': { ok: (v) => tempo(v, 1.5) }, 'animation-fill-mode': { ok: (v) => /^(none|forwards|backwards|both)$/.test(v) },
  'animation-iteration-count': { ok: (v) => /^[1-3]$/.test(v) },
  transform: { ok: transformacao }, 'transform-origin': { ok: (v) => /^[a-z0-9.%\s-]+$/.test(v) },
  'backdrop-filter': { ok: (v) => /^blur\(\d*\.?\d+px\)$/.test(v) && entre(/\(([^)]*)/.exec(v)[1], 0, 20) },
  filter: { ok: filtro, onde: 'img' }, 'clip-path': { ok: recorte, onde: 'img' }, 'mix-blend-mode': { ok: (v) => /^(normal|multiply|screen|overlay|luminosity|soft-light)$/.test(v), onde: 'img' },
  'object-fit': { ok: (v) => /^(cover|contain)$/.test(v), onde: 'img' }, 'object-position': { ok: (v) => /^[a-z0-9.%\s-]+$/.test(v), onde: 'img' },
  content: { ok: (v) => /^(""|''|none)$/.test(String(v).trim()), onde: 'pseudo' },
  display: { ok: (v) => /^(block|inline-block|none)$/.test(v), onde: 'pseudo' },
  width: { ok: (v) => tamanhos(v, 240), onde: 'pseudo' }, height: { ok: (v) => tamanhos(v, 16), onde: 'pseudo' },
  'margin-top': { ok: (v) => tamanhos(v, 24), onde: 'pseudo' }, 'margin-bottom': { ok: (v) => tamanhos(v, 24), onde: 'pseudo' },
  'margin-inline': { ok: (v) => tamanhos(v, 24), onde: 'pseudo' }, 'list-style': { ok: (v) => /^(none|disc|decimal|square|circle)$/.test(v) },
  cursor: { ok: (v) => /^(pointer|default)$/.test(v) }, 'accent-color': { ok: (v) => COR.test(v) }, 'caret-color': { ok: (v) => COR.test(v) },
  'text-underline-position': { ok: (v) => /^(auto|under)$/.test(v) }, 'font-feature-settings': { ok: (v) => /^("[a-z0-9]{4}"(\s+(on|off|\d))?)(,\s*"[a-z0-9]{4}"(\s+(on|off|\d))?)*$/.test(v) }
};
// O botão (.btn) só muda o acabamento (o tamanho e a cor de fundo do motor garantem a área de toque e o contraste)
const PROPS_BOTAO = new Set(['box-shadow', 'border-color', 'border', 'border-width', 'border-style', 'border-radius', 'letter-spacing', 'text-transform', 'transition', 'transition-duration', 'transition-timing-function', 'transition-property', 'transform', 'font-weight', 'text-decoration', 'text-underline-offset', 'outline', 'outline-offset']);

// ─── Leitura do CSS ───────────────────────────────────────────────────────────
/** Divide o CSS em itens: { tipo: 'regra', seletor, corpo } ou { tipo: 'arroba', nome, prelude, corpo }. */
function itens(css) {
  const lista = [];
  let i = 0;
  const n = css.length;
  while (i < n) {
    while (i < n && /[\s;]/.test(css[i])) i++;
    if (i >= n) break;
    // o cabeçalho até { (ou ; numa regra @ sem bloco)
    let j = i; let aspas = '';
    while (j < n) {
      const ch = css[j];
      if (aspas) { if (ch === aspas) aspas = ''; j++; continue; }
      if (ch === '"' || ch === "'") { aspas = ch; j++; continue; }
      if (ch === '{' || ch === ';' || ch === '}') break;
      j++;
    }
    const cabeca = css.slice(i, j).trim();
    if (j >= n || css[j] === '}') { i = j + 1; continue; }
    if (css[j] === ';') { if (cabeca.startsWith('@')) lista.push({ tipo: 'arroba', nome: cabeca.slice(1).split(/[\s(]/)[0].toLowerCase(), prelude: cabeca, corpo: null }); i = j + 1; continue; }
    // o bloco: até a chave que fecha
    let k = j + 1; let nivel = 1; aspas = '';
    while (k < n && nivel) {
      const ch = css[k];
      if (aspas) { if (ch === aspas) aspas = ''; } else if (ch === '"' || ch === "'") aspas = ch; else if (ch === '{') nivel++; else if (ch === '}') nivel--;
      k++;
    }
    const corpo = css.slice(j + 1, nivel ? k : k - 1);
    if (cabeca.startsWith('@')) lista.push({ tipo: 'arroba', nome: cabeca.slice(1).split(/[\s(]/)[0].toLowerCase(), prelude: cabeca, corpo });
    else lista.push({ tipo: 'regra', seletor: cabeca, corpo });
    i = k;
  }
  return lista;
}
/** As declarações de um bloco: [[propriedade, valor]] (sem as que têm !important, escape ou quebra de linha). */
function declaracoes(corpo, removidos, onde) {
  const out = [];
  for (const parte of corpo.split(/;(?=(?:[^"']|"[^"]*"|'[^']*')*$)/)) {
    const s = parte.trim();
    if (!s) continue;
    const i = s.indexOf(':');
    if (i < 1) { removidos.push(`declaração inválida em ${onde}`); continue; }
    const prop = s.slice(0, i).trim().toLowerCase();
    const valor = s.slice(i + 1).trim().replace(/\s+/g, ' ');
    if (/!\s*important/i.test(valor)) { removidos.push(`${prop} com !important`); continue; }
    if (/\\|url\s*\(|image\s*\(|image-set|element\(|expression|javascript:|attr\s*\(|@|<|>/i.test(valor)) { removidos.push(`${prop}: endereço, escape ou função proibida`); continue; }
    out.push([prop, valor]);
  }
  return out;
}

// ─── Seletores ────────────────────────────────────────────────────────────────
// Os selos "Imagem ilustrativa", as etiquetas "exemplo", o aviso e a nota da demonstração, a barra de agendar, as
// notas, os dados legais (responsável técnico e CRO), os créditos das imagens e os botões: as regras do estilo nunca
// chegam neles nem no que está dentro deles (a guarda vai no fim de cada seletor, sem mudar a força da regra). Os
// botões só mudam o acabamento, pelas regras que dizem que são deles.
const PROTEGIDOS = ['btn', 'gbl', 'barra-agendar', 'od-aviso-ilus', 'etq', 'od-nota', 'od-cro', 'od-rt', 'od-rt-rodape', 'od-ilus-creditos', 'demo-nota'];
const GUARDA = `:where(:not(${PROTEGIDOS.map(c => `.${c},.${c} *`).join(',')}))`;
const PSEUDO_FIM = /(::?(before|after|first-letter|first-line|marker|selection))$/;
const comGuarda = (sel) => { const m = PSEUDO_FIM.exec(sel); return m ? `${sel.slice(0, m.index)}${GUARDA}${m[1]}` : `${sel}${GUARDA}`; };
const ehBotao = (c) => c === 'btn' || c.startsWith('btn-') || /^c-(.+-)?(btn|cta)(-.+)?$/.test(c) || c === 'c-barra-sec';
/**
 * Confere um seletor e devolve a versão dentro do site ("html.v3 ..."), ou { erro }. Também diz se o alvo é uma
 * imagem, um enfeite (::before/::after) ou um botão (.btn).
 */
function seletor(sel) {
  // A guarda que este conferidor escreveu sai e volta do jeito certo (conferir de novo dá o mesmo resultado)
  let s = sel.split(GUARDA).join('').trim().replace(/\s+/g, ' ').replace(/\s*([>+~])\s*/g, ' $1 ');
  // Quem já escreveu "html.v3 " (ou html/body) na frente: sai e volta do jeito certo
  s = s.replace(/^(html(\.v3)?|:root)(\s+|$)/, '').replace(/^body(\s+|$)/, '');
  if (!s) return { erro: 'seletor vazio (o site inteiro)' };
  if (/[#[*\\]|::?has\(|:is\(|:where\(|:root|\bhtml\b|\bbody\b|[{}]/.test(s)) return { erro: `seletor proibido: ${sel.slice(0, 40)}` };
  const partes = s.split(' ').filter(Boolean);
  let alvo = null;
  for (const p of partes) {
    if (['>', '+', '~'].includes(p)) continue;
    const m = /^([a-z][a-z0-9]*)?((?:\.[a-z0-9-]+)*)((?::{1,2}[a-z-]+(?:\([^)]*\))?)*)$/.exec(p);
    if (!m) return { erro: `seletor proibido: ${p.slice(0, 30)}` };
    const [, el, classes, pseudos] = m;
    if (el && !ELEMENTOS.has(el)) return { erro: `elemento fora do site: ${el}` };
    const cls = classes ? classes.slice(1).split('.') : [];
    for (const c of cls) if (!CLASSE.test(c) && !CLASSES_SOLTAS.has(c)) return { erro: `classe que não é do motor: ${c}` };
    let pseudoEl = '';
    for (const ps of pseudos.match(/::?[a-z-]+(?:\([^)]*\))?/g) || []) {
      const duplo = ps.startsWith('::');
      const nome = ps.replace(/^::?/, '').replace(/\(.*$/, '');
      const arg = /\(([^)]*)\)/.exec(ps);
      if (duplo || ['before', 'after', 'first-letter', 'first-line'].includes(nome)) {
        if (!PSEUDO_ELEMENTOS.has(nome)) return { erro: `pseudo-elemento proibido: ${nome}` };
        pseudoEl = nome;
      } else if (arg) {
        if (!PSEUDO_FUNCOES.has(nome)) return { erro: `pseudo-classe proibida: ${nome}` };
        if (nome === 'not' ? !/^(\.c-[a-z0-9-]+|[a-z][a-z0-9]*)$/.test(arg[1].trim()) : !/^(\d*n?(\s*[+-]\s*\d+)?|odd|even)$/.test(arg[1].trim())) return { erro: `argumento proibido em :${nome}` };
      } else if (!PSEUDO_CLASSES.has(nome)) return { erro: `pseudo-classe proibida: ${nome}` };
    }
    alvo = { el: el || '', cls, pseudoEl };
  }
  if (!alvo) return { erro: 'seletor vazio' };
  if (!partes.some(p => /\.c-[a-z0-9-]+/.test(p))) return { erro: `seletor sem classe do motor: ${sel.slice(0, 40)}` };
  if (!alvo.cls.some(c => CLASSE.test(c) || CLASSES_SOLTAS.has(c)) && !(alvo.el && ALVOS_SOLTOS.has(alvo.el)) && !alvo.pseudoEl) return { erro: `alvo solto proibido: ${alvo.el || '?'}` };
  return {
    sel: `html.v3 ${partes.join(' ').replace(/ ([>+~]) /g, ' $1 ')}`,
    img: alvo.el === 'img' && !alvo.pseudoEl,
    pseudo: ['before', 'after'].includes(alvo.pseudoEl),
    botao: alvo.cls.some(ehBotao)
  };
}

/** Confere uma regra: { texto, removidos } (texto vazio se nada sobrou). */
function regra(r, removidos, keyframes) {
  const sels = r.seletor.split(/,(?![^(]*\))/).map(seletor);
  const bons = sels.filter(x => !x.erro);
  for (const x of sels) if (x.erro) removidos.push(x.erro);
  if (!bons.length) return '';
  const img = bons.every(x => x.img);
  const pseudo = bons.every(x => x.pseudo);
  const botao = bons.some(x => x.botao);
  const decls = declaracoes(r.corpo, removidos, r.seletor.slice(0, 30)).filter(([prop, valor]) => {
    const p = PROPS[prop];
    if (!p) { removidos.push(`propriedade fora da lista: ${prop}`); return false; }
    if (p.onde === 'img' && !img) { removidos.push(`${prop} só vale nas fotos`); return false; }
    if (p.onde === 'pseudo' && !pseudo) { removidos.push(`${prop} só vale nos enfeites ::before/::after`); return false; }
    if (botao && !PROPS_BOTAO.has(prop)) { removidos.push(`${prop} não vale nos botões`); return false; }
    if (!p.ok(valor)) { removidos.push(`${prop}: valor fora da faixa (${valor.slice(0, 30)})`); return false; }
    if (/^animation(-name)?$/.test(prop)) {
      const nome = (valor.match(/\bia-[a-z0-9-]+/) || [])[0];
      if (nome && !keyframes.has(nome)) { removidos.push(`${prop}: animação sem @keyframes no mesmo estilo`); return false; }
    }
    return true;
  });
  // O texto e o fundo na mesma regra, com cores escritas: sem contraste (4,5:1), os dois saem
  const cor = decls.find(([p]) => p === 'color');
  const fundoDecl = decls.find(([p]) => p === 'background-color' || p === 'background');
  let final = decls;
  if (cor && fundoDecl) {
    const a = rgbLiteral(cor[1]); const b = rgbLiteral(fundoDecl[1]);
    if (a && b && contrasteRgb(a, b) < 4.5) { removidos.push('cor do texto sem contraste com o fundo da mesma regra'); final = decls.filter(d => d !== cor && d !== fundoDecl); }
  }
  if (!final.length) return '';
  return `${bons.map(x => (x.botao ? x.sel : comGuarda(x.sel))).join(',')}{${final.map(([p, v]) => `${p}:${v}`).join(';')}}`;
}

/** Uma cor escrita por extenso em [r, g, b] (hex, rgb, hsl, white e black), ou null (variável, mistura, transparência). */
function rgbLiteral(v) {
  const s = String(v).trim().toLowerCase();
  if (s === 'white') return [255, 255, 255];
  if (s === 'black') return [0, 0, 0];
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(s);
  if (m) { const h = m[1].length === 3 ? m[1].split('').map(x => x + x).join('') : m[1]; return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*([\d.]+%?))?\s*\)$/.exec(s);
  if (m) { if (m[4] && (m[4].endsWith('%') ? num(m[4]) / 100 : num(m[4])) < 0.9) return null; return [m[1], m[2], m[3]].map(Number); }
  m = /^hsla?\(\s*(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%\s*(?:[,/]\s*([\d.]+%?))?\s*\)$/.exec(s);
  if (m) {
    if (m[4] && (m[4].endsWith('%') ? num(m[4]) / 100 : num(m[4])) < 0.9) return null;
    const h = ((Number(m[1]) % 360) + 360) % 360 / 360; const sat = Number(m[2]) / 100; const l = Number(m[3]) / 100;
    const q = l < 0.5 ? l * (1 + sat) : l + sat - l * sat; const p = 2 * l - q;
    const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(x => Math.round(x * 255));
  }
  return null;
}
function contrasteRgb(a, b) {
  const lum = (c) => c.map(v => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** @keyframes: o nome vira ia-... e os quadros só com propriedades de movimento e cor. */
function quadros(item, removidos) {
  const nomeOriginal = item.prelude.replace(/^@(-webkit-)?keyframes\s+/i, '').trim();
  if (!/^[a-z][a-z0-9-]{0,40}$/i.test(nomeOriginal)) { removidos.push('@keyframes com nome inválido'); return null; }
  const nome = nomeOriginal.toLowerCase().startsWith('ia-') ? nomeOriginal.toLowerCase() : `ia-${nomeOriginal.toLowerCase()}`;
  const PERMITIDAS = new Set(['transform', 'opacity', 'color', 'background-color', 'background', 'border-color', 'box-shadow', 'letter-spacing', 'clip-path', 'filter', 'text-shadow', 'outline-color']);
  const partes = [];
  for (const q of itens(item.corpo)) {
    if (q.tipo !== 'regra' || !/^((from|to|\d{1,3}%)(\s*,\s*(from|to|\d{1,3}%))*)$/.test(q.seletor.trim())) { removidos.push('quadro inválido em @keyframes'); continue; }
    const decls = declaracoes(q.corpo, removidos, nome).filter(([p, v]) => {
      if (!PERMITIDAS.has(p)) { removidos.push(`${p} não vale em @keyframes`); return false; }
      // No movimento, a transparência pode passar por perto de zero só no começo (a revelação): o fim é sempre visível
      if (p === 'opacity') return entre(v, 0, 1);
      if (p === 'clip-path' || p === 'filter') return p === 'clip-path' ? recorte(v) : filtro(v);
      return PROPS[p] ? PROPS[p].ok(v) : COR.test(v);
    });
    if (decls.length) partes.push(`${q.seletor.trim()}{${decls.map(([p, v]) => `${p}:${v}`).join(';')}}`);
  }
  // O último quadro (to / 100%) precisa deixar tudo visível
  const fim = partes.find(p => /^(to|100%)/.test(p));
  if (fim && /opacity:(0(\.\d+)?|\.\d+)(;|})/.test(fim) && !/opacity:1(;|})/.test(fim)) { removidos.push('@keyframes que termina escondendo'); return null; }
  if (!partes.length) return null;
  return { nome, texto: `@keyframes ${nome}{${partes.join('')}}` };
}

/**
 * Confere o estilo exclusivo. Devolve { css, removidos } (css vazio quando nada sobra). Idempotente: conferir o
 * resultado de novo dá o mesmo resultado.
 */
function conferir(entrada) {
  const removidos = [];
  // A guarda que este conferidor escreveu sai antes de medir e volta no fim (conferir de novo dá o mesmo resultado)
  let css = String(entrada || '').split(GUARDA).join('');
  if (!css.trim()) return { css: '', removidos };
  if (css.length > MAX_ENTRADA) { css = css.slice(0, MAX_ENTRADA); removidos.push('estilo grande demais (cortado)'); }
  css = css.replace(/\/\*[\s\S]*?(\*\/|$)/g, ' ').replace(/<!--|-->/g, ' ');
  // Os nomes das animações deste estilo: ia-...
  const lista = itens(css);
  const keyframes = new Map();
  const blocos = [];
  for (const it of lista) {
    if (it.tipo === 'arroba' && /^(-webkit-)?keyframes$/.test(it.nome) && it.corpo != null) {
      const k = quadros(it, removidos);
      if (k) keyframes.set(k.nome, k.texto);
    }
  }
  // As referências às animações: o nome antigo vira ia-...
  const renomear = (s) => s.replace(/(animation(?:-name)?\s*:)([^;{}]*)/gi, (m, prop, valor) => prop + valor.replace(/(^|[\s,])([a-z][a-z0-9-]*)(?=$|[\s,])/gi, (todo, antes, nome) => {
    const n = nome.toLowerCase();
    return !n.startsWith('ia-') && keyframes.has(`ia-${n}`) ? `${antes}ia-${n}` : todo;
  }));
  let tamanho = 0;
  // O tamanho conta o que a IA escreveu (a guarda dos selos e dos botões não conta)
  const caber = (t) => {
    if (!t) return false;
    const n = t.split(GUARDA).join('').length + 1;
    if (tamanho + n > MAX_SAIDA) { removidos.push('estilo acima do tamanho máximo (o resto saiu)'); return false; }
    tamanho += n;
    return true;
  };
  const usados = new Set();
  const corpoRegras = (lst) => {
    const out = [];
    for (const it of lst) {
      if (it.tipo === 'regra') {
        const t = regra({ ...it, corpo: renomear(it.corpo) }, removidos, keyframes);
        if (t) { out.push(t); (t.match(/\bia-[a-z0-9-]+/g) || []).forEach(n => usados.add(n)); }
      } else if (it.tipo === 'arroba' && !/^(-webkit-)?keyframes$/.test(it.nome)) removidos.push(`@${it.nome} não é permitido`);
    }
    return out;
  };
  for (const it of lista) {
    if (it.tipo === 'regra') {
      const t = corpoRegras([it]).join('');
      if (t && caber(t)) blocos.push(t);
    } else if (it.nome === 'media' && it.corpo != null) {
      const cond = it.prelude.replace(/^@media\s*/i, '').trim().replace(/\s+/g, ' ');
      if (!/^(screen and )?\((min|max)-width: ?\d{3,4}px\)( and \((min|max)-width: ?\d{3,4}px\))?$/i.test(cond)) { removidos.push('@media só por largura'); continue; }
      const dentro = corpoRegras(itens(it.corpo));
      const t = dentro.length ? `@media ${cond.replace(/: ?/g, ':')}{${dentro.join('')}}` : '';
      if (t && caber(t)) blocos.push(t);
    } else if (!/^(-webkit-)?keyframes$/.test(it.nome)) removidos.push(`@${it.nome} não é permitido`);
  }
  // Só os @keyframes usados (no começo, como a página espera)
  const ks = [...keyframes.entries()].filter(([n]) => usados.has(n)).map(([, t]) => t).filter(caber);
  const saida = [...ks, ...blocos].join('\n');
  return { css: saida, removidos: [...new Set(removidos)].slice(0, 30) };
}

module.exports = { conferir, seletor, MAX_SAIDA, GUARDA, PROTEGIDOS };
