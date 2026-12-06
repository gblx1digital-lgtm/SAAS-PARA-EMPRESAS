/**
 * Cores do motor de direção criativa: a paleta de cada empresa é gerada a partir de 5 cores (fundo, texto, marca,
 * destaque e escuro) e do modo (claro, escuro ou colorido), escolhidos pela IA a partir das cores reais da marca quando
 * aparecem nas fotos. Aqui o sistema confere tudo e calcula o resto com contraste garantido (WCAG): texto comum 4,5:1 ou
 * mais (o principal 12:1), títulos grandes e destaques 3:1 ou mais. Cor inválida ou fora do modo é consertada aqui,
 * sem chamar a IA de novo.
 *
 * As variáveis de sempre (--fundo, --tinta, --cor...) continuam valendo: as páginas de agendamento e do painel e o
 * .zip usam o mesmo tema. As seções do motor novo ganham tons (base, alt, escuro e cor), cada um com as suas cores.
 */
const temas = require('../temas');

const { HEX, contraste, misturar } = temas;
const hexOk = (x) => (HEX.test(String(x || '')) ? String(x).toUpperCase() : '');
const rgb = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function luminancia(hex) {
  const [r, g, b] = rgb(hex).map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Saturação (0 a 1) e tom (0 a 360) de uma cor, para comparar paletas. */
function hsl(hex) {
  const [r, g, b] = rgb(hex).map(v => v / 255);
  const max = Math.max(r, g, b); const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return { h, s, l };
}
/**
 * A cor mais perto da pedida que lê sobre todos os fundos da lista (contraste alvo): ela vai para o preto ou para o
 * branco, o lado que chega com menos mistura; se nenhum chega, o extremo que lê melhor. temas.comContraste escolhe o
 * lado pelo fundo (acima de 0,4 de luminância, o preto) e, em fundos de luminância média (de 0,18 a 0,4, como um
 * terracota ou um cinza médio), ia para o branco, que não chega a 4,5:1. Os sites de antes continuam com ele.
 */
function legivel(cor, fundos, alvo) {
  const lista = [].concat(fundos);
  const pior = (c) => Math.min(...lista.map(f => contraste(c, f)));
  const c0 = String(cor).toUpperCase();
  if (pior(c0) >= alvo) return c0;
  let melhor = null;
  for (const destino of ['#000000', '#FFFFFF']) {
    for (let p = 0.04; p <= 1.001; p += 0.04) {
      const m = misturar(c0, destino, Math.min(1, p));
      if (pior(m) >= alvo) { if (!melhor || p < melhor.p) melhor = { p, m }; break; }
    }
  }
  if (melhor) return melhor.m;
  return pior('#000000') >= pior('#FFFFFF') ? '#000000' : '#FFFFFF';
}

/** Os textos de um conjunto de cores com o contraste garantido sobre os fundos onde aparecem (o lado certo). */
function garantir(v, { tinta2 = 4.6 } = {}) {
  const r = { ...v };
  r.tinta = legivel(r.tinta, [r.fundo, r.alt, r.superficie], 7);
  r.sobrePrimaria = legivel(r.sobrePrimaria, r.primaria, 4.5);
  r.tinta2 = legivel(r.tinta2, [r.fundo, r.alt, r.superficie], tinta2);
  r.suave = legivel(r.suave, [r.fundo, r.alt, r.superficie], 4.6);
  r.primariaTexto = legivel(r.primariaTexto, [r.fundo, r.alt, r.superficie, r.primariaSuave], 4.6);
  r.acentoTexto = legivel(r.acentoTexto, [r.fundo, r.alt], 3.2);
  return r;
}

/** Leva a cor na direção do branco (ou do preto) até a luminância pedida, sem mudar o tom. */
function ate(cor, alvo, destino) {
  let c = cor;
  for (let p = 0.04; p <= 1.001; p += 0.04) {
    if (destino === '#FFFFFF' ? luminancia(c) >= alvo : luminancia(c) <= alvo) return c;
    c = misturar(cor, destino, p);
  }
  return destino;
}

const MODOS = ['claro', 'escuro', 'colorido'];
// Faixas de luminância do fundo de cada modo: o claro bem claro, o escuro bem escuro e o colorido um tom de cor que
// ainda aceita texto escuro com folga (o texto vai a 12:1)
const FAIXA = { claro: [0.82, 1], escuro: [0, 0.03], colorido: [0.42, 0.8] };

/**
 * A paleta conferida: { modo, fundo, tinta, marca, acento, escuro } com cores válidas e o fundo dentro da faixa do modo.
 * reserva: a paleta da direção (familias.js) para o que vier inválido.
 */
function normalizar(p = {}, reserva = {}) {
  const modo = MODOS.includes(p.modo) ? p.modo : (MODOS.includes(reserva.modo) ? reserva.modo : 'claro');
  const pick = (k, padrao) => hexOk(p[k]) || hexOk(reserva[k]) || padrao;
  let fundo = pick('fundo', modo === 'escuro' ? '#121212' : '#FAFAF8');
  const [lo, hi] = FAIXA[modo];
  const lf = luminancia(fundo);
  if (lf < lo) fundo = ate(fundo, lo, '#FFFFFF');
  else if (lf > hi) fundo = ate(fundo, hi, modo === 'colorido' ? '#000000' : '#000000');
  // No colorido, um fundo sem cor nenhuma (cinza) não é colorido: vira o claro
  const modoFinal = modo === 'colorido' && hsl(fundo).s < 0.12 ? 'claro' : modo;
  if (modoFinal !== modo && luminancia(fundo) < FAIXA.claro[0]) fundo = ate(fundo, FAIXA.claro[0], '#FFFFFF');
  let tinta = pick('tinta', modoFinal === 'escuro' ? '#F2EFEA' : '#1A1A1A');
  // O texto precisa ler sobre o fundo (o fundo pode ter mudado de faixa ou de modo): o da reserva ou o padrão do modo
  if (contraste(tinta, fundo) < 4.5) {
    const padrao = modoFinal === 'escuro' ? '#F2EFEA' : '#1A1A1A';
    tinta = [hexOk(reserva.tinta), padrao].find(x => x && contraste(x, fundo) >= 4.5) || (luminancia(fundo) > 0.18 ? '#111111' : '#FFFFFF');
  }
  const marca = pick('marca', '#1F5F8B');
  const acento = pick('acento', marca);
  let escuro = pick('escuro', modoFinal === 'escuro' ? '#000000' : '#16181B');
  if (luminancia(escuro) > 0.06) escuro = ate(escuro, 0.06, '#000000');
  // No modo escuro, a faixa "escura" precisa se distinguir do fundo: fica um pouco mais escura que ele
  if (modoFinal === 'escuro' && contraste(escuro, fundo) < 1.08) escuro = misturar(fundo, '#000000', 0.45);
  return { modo: modoFinal, fundo, tinta, marca, acento, escuro };
}

/** As cores completas (as mesmas variáveis de src/site/temas.js), com contraste garantido. */
function coresDe(p) {
  const base = p.modo === 'escuro' ? 'escuro' : 'claro';
  const c = temas.coresDe({ base, fundo: p.fundo, tinta: p.tinta, primaria: p.marca, acento: p.acento, escuro: p.escuro }, p.marca);
  const v = { ...c.v };
  // No colorido, o cartão e a seção alternada acompanham o tom do fundo (o cartão branco e as faixas com 5% de cor
  // deixam de ser regra)
  if (p.modo === 'colorido') {
    v.superficie = misturar(p.fundo, '#FFFFFF', 0.55);
    v.alt = misturar(p.fundo, p.marca, 0.12);
  }
  // Os textos leem sobre todos os fundos onde aparecem, do lado certo (preto ou branco)
  return { ...c, v: garantir(v, { tinta2: p.modo === 'colorido' ? 7 : 4.6 }) };
}

/**
 * As cores da seção invertida: no modo escuro, uma seção clara (creme tirado do texto); nos outros, a faixa escura.
 * A cor da marca escurece ou clareia até se destacar do fundo novo (3:1). Mesma regra de src/site/temas.js
 * (coresInvertidas), para uma paleta qualquer.
 */
function invertidasDe(p) {
  const inv = p.modo === 'escuro'
    ? { base: 'claro', fundo: misturar(p.tinta, '#FFFFFF', 0.35), tinta: p.fundo, acento: p.acento, escuro: p.escuro }
    : { base: 'escuro', fundo: p.escuro, tinta: p.fundo, acento: p.acento, escuro: misturar(p.escuro, '#000000', 0.4) };
  inv.primaria = legivel(p.marca, inv.fundo, 3);
  // Marca sem cor (preto ou cinza): clareada até ler sobre a faixa escura, ela vira um cinza médio, com cara de botão
  // desligado. Aí o botão principal da faixa é o próprio texto dela (o claro; na faixa clara do modo escuro, o escuro)
  if (hsl(inv.primaria).s < 0.12) inv.primaria = inv.tinta;
  const c = temas.coresDe(inv, inv.primaria);
  return { ...c, v: garantir(c.v) };
}

/**
 * Os tons das seções (fundo, texto, texto suave, linha, botão e destaque), todos com contraste conferido:
 * base (o fundo), alt (o alternado), escuro (a faixa invertida) e cor (a seção na cor da marca).
 */
function tonsDe(p) {
  const c = coresDe(p).v;
  const inv = invertidasDe(p).v;
  const sobreCor = c.sobrePrimaria;
  // Na seção da cor da marca: o texto é o que já contrasta com o botão; o botão vira o fundo da página (ou o extremo
  // do lado do texto)
  const corTxt2 = legivel(misturar(sobreCor, c.primaria, 0.22), c.primaria, 4.6);
  const btnNaCor = contraste(c.fundo, c.primaria) >= 3 ? c.fundo : (luminancia(sobreCor) > 0.5 ? '#FFFFFF' : '#111111');
  const txtBtnNaCor = contraste(c.primaria, btnNaCor) >= 4.5 ? c.primaria : legivel(c.tinta, btnNaCor, 4.5);
  return {
    base: { fundo: c.fundo, tinta: c.tinta, tinta2: c.tinta2, suave: c.suave, linha: c.linha, btn: c.primaria, sobreBtn: c.sobrePrimaria, destaque: c.primariaTexto, acento: c.acentoTexto, cartao: c.superficie },
    alt: { fundo: c.alt, tinta: c.tinta, tinta2: c.tinta2, suave: c.suave, linha: c.linhaForte, btn: c.primaria, sobreBtn: c.sobrePrimaria, destaque: c.primariaTexto, acento: c.acentoTexto, cartao: c.superficie },
    escuro: { fundo: inv.fundo, tinta: inv.tinta, tinta2: inv.tinta2, suave: inv.suave, linha: inv.linha, btn: inv.primaria, sobreBtn: inv.sobrePrimaria, destaque: inv.primariaTexto, acento: inv.acentoTexto, cartao: inv.superficie },
    cor: { fundo: c.primaria, tinta: sobreCor, tinta2: corTxt2, suave: corTxt2, linha: misturar(c.primaria, sobreCor, 0.3), btn: btnNaCor, sobreBtn: txtBtnNaCor, destaque: sobreCor, acento: sobreCor, cartao: misturar(c.primaria, sobreCor, 0.1) }
  };
}

/** Pares que precisam de contraste em cada tom (para os testes e para conferir a paleta). */
function paresDosTons(t) {
  const pares = [];
  for (const [nome, x] of Object.entries(t)) {
    // Na seção da cor da marca, o texto segue o botão da marca (4,5:1, o mínimo do WCAG para texto comum)
    pares.push([`${nome}: texto`, x.tinta, x.fundo, nome === 'cor' ? 4.5 : 7], [`${nome}: texto secundário`, x.tinta2, x.fundo, 4.5], [`${nome}: texto suave`, x.suave, x.fundo, 4.5],
      [`${nome}: botão`, x.sobreBtn, x.btn, 4.5], [`${nome}: destaque`, x.destaque, x.fundo, 4.5], [`${nome}: detalhe grande`, x.acento, x.fundo, 3]);
  }
  return pares;
}

/** Distância entre duas cores (0 a ~1), em RGB com o peso da percepção. */
function distancia(a, b) {
  const [r1, g1, b1] = rgb(a); const [r2, g2, b2] = rgb(b);
  const rm = (r1 + r2) / 2;
  return Math.sqrt((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2) / 765;
}

/**
 * A paleta de src/site/temas.js mais parecida (para a direção de hoje), entre as que o nicho pode usar e com a mesma
 * base (claro ou escuro): as páginas de agendamento e do painel usam a classe da base dela.
 */
function paletaLegada(p, nicho) {
  const base = p.modo === 'escuro' ? 'escuro' : 'claro';
  let melhor = null;
  for (const [id, x] of Object.entries(temas.PALETAS)) {
    if (!temas.paletaDoNicho(id, nicho) || x.base !== base) continue;
    const d = distancia(x.fundo, p.fundo) + 2 * distancia(x.primaria, p.marca) + distancia(x.acento, p.acento) + 0.5 * distancia(x.tinta, p.tinta);
    if (!melhor || d < melhor.d) melhor = { id, d };
  }
  return melhor ? melhor.id : (base === 'escuro' ? 'noite' : 'areia');
}

/** O resumo da paleta (para a ficha e a comparação): modo e as 5 cores. */
const resumo = (p) => `${p.modo} · fundo ${p.fundo} · texto ${p.tinta} · marca ${p.marca} · destaque ${p.acento} · escuro ${p.escuro}`;

module.exports = { MODOS, normalizar, coresDe, invertidasDe, tonsDe, paresDosTons, paletaLegada, distancia, luminancia, hsl, resumo };
