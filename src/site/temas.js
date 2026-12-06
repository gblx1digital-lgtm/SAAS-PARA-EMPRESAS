/**
 * Temas dos sites das prévias: pares de fontes (servidas pelo próprio sistema, só o alfabeto latino)
 * e paletas de cores. A IA escolhe um par e uma paleta para cada empresa (e pode trazer a cor da
 * marca, vista nas fotos). As cores secundárias são calculadas aqui, sempre com contraste suficiente
 * para leitura (WCAG): texto comum 4,5:1 ou mais; títulos grandes e ícones 3:1 ou mais.
 */

// ─── Fontes ───────────────────────────────────────────────────────────────────
// pacote: nome em @fontsource; arquivos: [peso, 'normal' | 'italic']
const FAMILIAS = {
  fraunces: { css: 'Fraunces', pacote: 'fraunces', reserva: 'Georgia, "Times New Roman", serif' },
  jakarta: { css: 'Plus Jakarta Sans', pacote: 'plus-jakarta-sans', reserva: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  playfair: { css: 'Playfair Display', pacote: 'playfair-display', reserva: 'Georgia, "Times New Roman", serif' },
  sourcesans: { css: 'Source Sans 3', pacote: 'source-sans-3', reserva: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  cormorant: { css: 'Cormorant Garamond', pacote: 'cormorant-garamond', reserva: 'Garamond, Georgia, serif' },
  manrope: { css: 'Manrope', pacote: 'manrope', reserva: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  dmserif: { css: 'DM Serif Display', pacote: 'dm-serif-display', reserva: 'Georgia, "Times New Roman", serif' },
  dmsans: { css: 'DM Sans', pacote: 'dm-sans', reserva: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  bricolage: { css: 'Bricolage Grotesque', pacote: 'bricolage-grotesque', reserva: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  figtree: { css: 'Figtree', pacote: 'figtree', reserva: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  oswald: { css: 'Oswald', pacote: 'oswald', reserva: 'Impact, "Arial Narrow", sans-serif' },
  barlow: { css: 'Barlow', pacote: 'barlow', reserva: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  outfit: { css: 'Outfit', pacote: 'outfit', reserva: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  youngserif: { css: 'Young Serif', pacote: 'young-serif', reserva: 'Georgia, "Times New Roman", serif' },
  instrumentsans: { css: 'Instrument Sans', pacote: 'instrument-sans', reserva: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }
};

/**
 * Pares de fontes. tit: família e arquivos do título; txt: do texto (o peso 700 serve para botões e
 * destaques). italico: o destaque do título sai em itálico (senão, só na cor de destaque).
 * caixa: títulos em maiúsculas. escala: ajuste do tamanho dos títulos para a fonte parecer do mesmo porte.
 */
const PARES = {
  editorial: {
    nome: 'Editorial quente', resumo: 'serifada calorosa e expressiva (Fraunces) + texto moderno (Plus Jakarta Sans); artesanal, acolhedor',
    tit: ['fraunces', [[600, 'normal'], [600, 'italic']]], txt: ['jakarta', [[400, 'normal'], [700, 'normal']]],
    peso: 600, espaco: '-0.02em', altura: 1.06, italico: true, caixa: false, escala: 1
  },
  trattoria: {
    nome: 'Clássico italiano', resumo: 'serifada de alto contraste (Playfair Display) + texto limpo (Source Sans 3); tradicional, sofisticado, cantina',
    tit: ['playfair', [[700, 'normal'], [700, 'italic']]], txt: ['sourcesans', [[400, 'normal'], [700, 'normal']]],
    peso: 700, espaco: '-0.01em', altura: 1.08, italico: true, caixa: false, escala: 1
  },
  sofisticado: {
    nome: 'Sofisticado', resumo: 'serifada elegante e fina (Cormorant Garamond) + texto geométrico (Manrope); luxo discreto, estética, clínica premium',
    tit: ['cormorant', [[600, 'normal'], [600, 'italic']]], txt: ['manrope', [[400, 'normal'], [700, 'normal']]],
    peso: 600, espaco: '-0.01em', altura: 1.02, italico: true, caixa: false, escala: 1.14
  },
  classico: {
    nome: 'Clássico moderno', resumo: 'serifada de vitrine (DM Serif Display) + texto neutro (DM Sans); confiança, consultório, café',
    tit: ['dmserif', [[400, 'normal'], [400, 'italic']]], txt: ['dmsans', [[400, 'normal'], [700, 'normal']]],
    peso: 400, espaco: '-0.015em', altura: 1.06, italico: true, caixa: false, escala: 1.02
  },
  contemporaneo: {
    nome: 'Contemporâneo', resumo: 'grotesca com personalidade (Bricolage Grotesque) + texto amigável (Figtree); moderno, jovem, hamburgueria, açaí',
    tit: ['bricolage', [[800, 'normal']]], txt: ['figtree', [[400, 'normal'], [700, 'normal']]],
    peso: 800, espaco: '-0.035em', altura: 1.0, italico: false, caixa: false, escala: 0.96
  },
  urbano: {
    nome: 'Urbano', resumo: 'condensada em maiúsculas (Oswald) + texto robusto (Barlow); ousado, de rua, hamburgueria, barbearia, oficina',
    tit: ['oswald', [[600, 'normal']]], txt: ['barlow', [[400, 'normal'], [700, 'normal']]],
    peso: 600, espaco: '0.005em', altura: 1.04, italico: false, caixa: true, escala: 0.98
  },
  clinico: {
    nome: 'Limpo e preciso', resumo: 'geométrica arredondada (Outfit) em tudo; limpo, preciso, clínica, saúde, tecnologia',
    tit: ['outfit', [[600, 'normal']]], txt: ['outfit', [[400, 'normal'], [600, 'normal']]],
    peso: 600, espaco: '-0.03em', altura: 1.05, italico: false, caixa: false, escala: 1
  },
  artesanal: {
    nome: 'Artesanal', resumo: 'serifada gorducha e simpática (Young Serif) + texto contemporâneo (Instrument Sans); padaria, empório, comida caseira',
    tit: ['youngserif', [[400, 'normal']]], txt: ['instrumentsans', [[400, 'normal'], [600, 'normal']]],
    peso: 400, espaco: '-0.02em', altura: 1.08, italico: false, caixa: false, escala: 0.98
  },
  // Só para os nichos indicados (não entram nas instruções gerais da IA: os outros nichos continuam com a mesma lista).
  // Usam arquivos de fonte que o sistema já serve.
  acolhedor: {
    nome: 'Acolhedor', resumo: 'serifada calorosa (Fraunces) + texto amigável e redondo (Figtree); consultório familiar, de bairro, acolhedor',
    tit: ['fraunces', [[600, 'normal'], [600, 'italic']]], txt: ['figtree', [[400, 'normal'], [700, 'normal']]],
    peso: 600, espaco: '-0.015em', altura: 1.08, italico: true, caixa: false, escala: 0.98, nichos: ['odontologia']
  },
  infantil: {
    nome: 'Infantil', resumo: 'grotesca divertida (Bricolage Grotesque) + texto amigável (Figtree), com mais respiro; odontopediatria, crianças e famílias',
    tit: ['bricolage', [[800, 'normal']]], txt: ['figtree', [[400, 'normal'], [700, 'normal']]],
    peso: 800, espaco: '-0.02em', altura: 1.04, italico: false, caixa: false, escala: 0.94, nichos: ['odontologia']
  }
};
/** O par de fontes pode ser usado neste nicho? (os gerais servem para todos) */
const parDoNicho = (id, nicho) => Boolean(PARES[id]) && (!PARES[id].nichos || PARES[id].nichos.includes(nicho));

const arquivoFonte = (fam, peso, estilo) => `fontes/${fam}-${peso}${estilo === 'italic' ? '-italico' : ''}.woff2`;

/** Todos os arquivos de fonte que o sistema serve: { 'fontes/x-600.woff2': caminho no disco }. */
function arquivosDeFontes() {
  const mapa = {};
  for (const par of Object.values(PARES)) {
    for (const [fam, arqs] of [par.tit, par.txt]) {
      const f = FAMILIAS[fam];
      for (const [peso, estilo] of arqs) {
        mapa[arquivoFonte(fam, peso, estilo)] = require.resolve(`@fontsource/${f.pacote}/files/${f.pacote}-latin-${peso}-${estilo}.woff2`);
      }
    }
  }
  return mapa;
}

/** @font-face do par (só os arquivos dele) e a fonte que vale a pena pré-carregar (a do título). */
function fontesDoPar(id, prefixo = '/p/arquivos/') {
  const par = PARES[id] || PARES.editorial;
  const faces = [];
  const arquivos = [];
  for (const [fam, arqs] of [par.tit, par.txt]) {
    const f = FAMILIAS[fam];
    for (const [peso, estilo] of arqs) {
      const a = arquivoFonte(fam, peso, estilo);
      if (arquivos.includes(a)) continue; // o mesmo arquivo no título e no texto (par de uma família só)
      arquivos.push(a);
      faces.push(`@font-face{font-family:"${f.css}";src:url("${prefixo}${a}") format("woff2");font-weight:${peso};font-style:${estilo};font-display:swap}`);
    }
  }
  const [famTit, arqsTit] = par.tit;
  return { faces: faces.join('\n'), preload: `${prefixo}${arquivoFonte(famTit, arqsTit[0][0], arqsTit[0][1])}`, par, arquivos };
}

// ─── Cores ────────────────────────────────────────────────────────────────────
const HEX = /^#[0-9a-f]{6}$/i;
const hexParaRgb = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgbParaHex = (c) => `#${c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
function luminancia(hex) {
  const [r, g, b] = hexParaRgb(hex).map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contraste(a, b) {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
/** Mistura duas cores (p = quanto da segunda, de 0 a 1). */
function misturar(a, b, p) {
  const ca = hexParaRgb(a), cb = hexParaRgb(b);
  return rgbParaHex(ca.map((v, i) => v + (cb[i] - v) * p));
}
/**
 * Leva a cor na direção do preto ou do branco (o que der mais contraste com o fundo) até chegar no
 * contraste pedido. Mantém o tom: só muda a luminosidade, aos poucos.
 */
function comContraste(cor, fundo, alvo) {
  if (contraste(cor, fundo) >= alvo) return cor.toUpperCase();
  const destino = luminancia(fundo) > 0.4 ? '#000000' : '#FFFFFF';
  for (let p = 0.04; p <= 1.001; p += 0.04) {
    const c = misturar(cor, destino, p);
    if (contraste(c, fundo) >= alvo) return c;
  }
  return destino;
}
/** Contraste suficiente com todos os fundos da lista. */
function comContrasteEm(cor, fundos, alvo) {
  let c = cor;
  for (let i = 0; i < 3; i++) for (const f of fundos) c = comContraste(c, f, alvo);
  return c;
}

/**
 * Paletas: só as cores principais são escolhidas à mão (fundo, texto, principal, destaque, escuro);
 * o resto é calculado com contraste garantido.
 */
const PALETAS = {
  brasa: { nome: 'Brasa', base: 'claro', clima: 'vermelho tomate, creme e carvão; pizzaria tradicional, calor do forno', fundo: '#FFFAF3', tinta: '#2A1913', primaria: '#B3261E', acento: '#D98E04', escuro: '#24130F' },
  trattoria: { nome: 'Trattoria', base: 'claro', clima: 'verde manjericão, vermelho e creme; cantina italiana, receita de família', fundo: '#FAF6EC', tinta: '#22261D', primaria: '#2F5D3A', acento: '#C0392B', escuro: '#1B2A1E' },
  forno: { nome: 'Forno a lenha', base: 'claro', clima: 'terracota, areia e café; artesanal, rústico, forno a lenha', fundo: '#F6EEE3', tinta: '#2B2019', primaria: '#9C3D1C', acento: '#B7791F', escuro: '#2A1E17' },
  ketchup: { nome: 'Ketchup e mostarda', base: 'claro', clima: 'vermelho vivo, amarelo e branco; lanchonete popular, alegre, rápido', fundo: '#FFFFFF', tinta: '#1C1917', primaria: '#C8102E', acento: '#F4B400', escuro: '#1C1917' },
  oceano: { nome: 'Oceano', base: 'claro', clima: 'azul-petróleo, branco e areia; clínica leve, litoral, frescor', fundo: '#F6FAFB', tinta: '#11292F', primaria: '#0B6E79', acento: '#E2A33B', escuro: '#0B252C' },
  marinho: { nome: 'Marinho', base: 'claro', clima: 'azul-marinho e azul-céu; confiança, tradição, consultório', fundo: '#F7F9FC', tinta: '#111A33', primaria: '#1F3A8A', acento: '#2E9BD6', escuro: '#0E1733' },
  rose: { nome: 'Rosé', base: 'claro', clima: 'vinho rosado, nude e grafite; estética, delicadeza, cuidado', fundo: '#FCF7F5', tinta: '#2A1C20', primaria: '#8E3B4A', acento: '#C58A7E', escuro: '#25181C' },
  salvia: { nome: 'Sálvia', base: 'claro', clima: 'verde sálvia, creme e dourado; natural, saudável, calmo', fundo: '#F4F6F0', tinta: '#1E2A21', primaria: '#3E5C44', acento: '#B08A3E', escuro: '#1B261E' },
  menta: { nome: 'Menta', base: 'claro', clima: 'verde menta, branco e laranja; fresco, alegre, família, crianças', fundo: '#F3FBF8', tinta: '#0F2A24', primaria: '#0E7A5C', acento: '#F29E38', escuro: '#0D2721' },
  ameixa: { nome: 'Ameixa', base: 'claro', clima: 'roxo ameixa e ouro; marcante, feminino, sofisticado', fundo: '#FAF7FB', tinta: '#221530', primaria: '#5B2A86', acento: '#C99A2E', escuro: '#1F1430' },
  areia: { nome: 'Areia', base: 'claro', clima: 'off-white, preto e dourado; minimalista, premium, editorial', fundo: '#F6F3EE', tinta: '#161513', primaria: '#1E1D1B', acento: '#A07C45', escuro: '#151412' },
  noite: { nome: 'Noite', base: 'escuro', clima: 'preto, âmbar e creme; premium noturno, gourmet, barbearia', fundo: '#121110', tinta: '#F3EEE6', primaria: '#E3A62B', acento: '#E3A62B', escuro: '#0A0908' },
  carvao: { nome: 'Carvão', base: 'escuro', clima: 'carvão e vermelho-brasa; hamburgueria artesanal, chapa, fogo', fundo: '#151211', tinta: '#F5EFEA', primaria: '#F05A3C', acento: '#FFB347', escuro: '#0C0A09' },
  mostarda: { nome: 'Mostarda', base: 'escuro', clima: 'preto e amarelo mostarda; urbano, vibrante, smash burger', fundo: '#141412', tinta: '#F7F3E8', primaria: '#F2C230', acento: '#F28C28', escuro: '#0B0B0A' },
  grafite: { nome: 'Grafite', base: 'escuro', clima: 'grafite e laranja de segurança; oficina, técnico, robusto', fundo: '#15181B', tinta: '#EEF1F4', primaria: '#F47A20', acento: '#F47A20', escuro: '#0C0E10' },
  vinho: { nome: 'Vinho', base: 'escuro', clima: 'vinho profundo e dourado; elegante, noturno, especial', fundo: '#1A0F13', tinta: '#F6ECE8', primaria: '#D6A65C', acento: '#D6A65C', escuro: '#100A0C' },
  // Só para os nichos indicados (não entram nas instruções gerais da IA: os outros nichos continuam com a mesma lista)
  couro: { nome: 'Couro', base: 'claro', clima: 'couro, creme e grafite; barbearia clássica e tradicional, cadeira de couro', fundo: '#F7F1E8', tinta: '#231A14', primaria: '#7B4A2A', acento: '#A86B32', escuro: '#1E1611', nichos: ['barbearia'] },
  ingles: { nome: 'Verde inglês', base: 'escuro', clima: 'verde inglês profundo, latão e creme; barbearia de luxo, clube de cavalheiros', fundo: '#0F1A16', tinta: '#EEF2EC', primaria: '#D4AF6A', acento: '#8CC7A6', escuro: '#08110E', nichos: ['barbearia'] },
  champanhe: { nome: 'Champanhe', base: 'claro', clima: 'champanhe, off-white e cacau; estética sofisticada, delicada, lentes e clareamento', fundo: '#FBF7F2', tinta: '#2A2220', primaria: '#7E5E45', acento: '#C29B6C', escuro: '#251C18', nichos: ['odontologia'] },
  aqua: { nome: 'Água', base: 'claro', clima: 'azul-água, branco e coral suave; moderna, fresca, consultório com estrutura nova', fundo: '#F4F9FB', tinta: '#0D2330', primaria: '#0A6F94', acento: '#F08A5D', escuro: '#0B2230', nichos: ['odontologia'] },
  mel: { nome: 'Mel', base: 'claro', clima: 'mel, creme e verde-oliva; familiar e acolhedora, consultório de bairro', fundo: '#FBF6EE', tinta: '#2B2318', primaria: '#8A5410', acento: '#6E8B3D', escuro: '#281F15', nichos: ['odontologia'] },
  petroleo: { nome: 'Petróleo', base: 'claro', clima: 'verde-petróleo profundo, gelo e cobre; especializada, técnica e confiável', fundo: '#F3F7F7', tinta: '#0F2326', primaria: '#0E4D52', acento: '#B9733F', escuro: '#0B1E21', nichos: ['odontologia'] },
  onix: { nome: 'Ônix', base: 'escuro', clima: 'ônix, marfim e dourado suave; alto padrão, discreto e sofisticado', fundo: '#121315', tinta: '#F2EEE7', primaria: '#D8B98C', acento: '#D8B98C', escuro: '#09090B', nichos: ['odontologia'] },
  coral: { nome: 'Coral', base: 'claro', clima: 'coral, menta e amarelo-sol; odontopediatria, alegre e acolhedora', fundo: '#FFF8F2', tinta: '#2A1A17', primaria: '#C9452C', acento: '#1E9C8C', escuro: '#2A1A17', nichos: ['odontologia'] }
};
/** A paleta pode ser usada neste nicho? (as gerais servem para todos) */
const paletaDoNicho = (id, nicho) => Boolean(PALETAS[id]) && (!PALETAS[id].nichos || PALETAS[id].nichos.includes(nicho));

/**
 * Todas as cores de uma paleta (com a cor da marca no lugar da principal, se vier uma válida).
 * Devolve variáveis prontas para o CSS e as cores usadas na conferência de contraste.
 */
function cores(idPaleta, corMarca = '') {
  return coresDe(PALETAS[idPaleta] || PALETAS.brasa, corMarca);
}

/** As cores de uma paleta qualquer (as da lista ou a invertida, abaixo). */
function coresDe(p, corMarca = '') {
  const escuroBase = p.base === 'escuro';
  const fundo = p.fundo;
  const tinta = comContraste(p.tinta, fundo, 12);
  const principalBruta = HEX.test(String(corMarca || '')) ? String(corMarca).toUpperCase() : p.primaria;
  const superficie = escuroBase ? misturar(fundo, '#FFFFFF', 0.05) : '#FFFFFF';
  const alt = escuroBase ? misturar(fundo, '#FFFFFF', 0.035) : misturar(fundo, principalBruta, 0.05);
  const linha = misturar(fundo, tinta, escuroBase ? 0.16 : 0.13);
  const linhaForte = misturar(fundo, tinta, escuroBase ? 0.3 : 0.24);
  const tinta2 = comContrasteEm(misturar(tinta, fundo, 0.18), [fundo, alt, superficie], 7);
  const suave = comContrasteEm(misturar(tinta, fundo, 0.38), [fundo, alt, superficie], 4.6);
  // Principal: botões com texto branco ou escuro (o que der contraste); se nenhum der, ajusta a cor
  let primaria = principalBruta;
  const claroTxt = '#FFFFFF', escuroTxt = misturar('#000000', principalBruta, 0.12);
  let sobrePrimaria = contraste(primaria, claroTxt) >= contraste(primaria, escuroTxt) ? claroTxt : escuroTxt;
  if (contraste(primaria, sobrePrimaria) < 4.5) {
    primaria = comContraste(primaria, sobrePrimaria, 4.5);
  }
  const primariaHover = sobrePrimaria === claroTxt ? misturar(primaria, '#000000', 0.14) : misturar(primaria, '#FFFFFF', 0.16);
  // Principal como texto pequeno (rótulos, links, etiquetas) sobre o fundo, as seções alternadas e o tom suave dela
  const primariaSuave = misturar(fundo, primaria, escuroBase ? 0.16 : 0.1);
  const primariaTexto = comContrasteEm(primaria, [fundo, alt, superficie, primariaSuave], 4.6);
  const acentoTexto = comContrasteEm(p.acento, [fundo, alt], 3.2);
  const escuro = p.escuro;
  const sobreEscuro = comContraste('#FFFFFF', escuro, 12);
  const sobreEscuro2 = comContraste(misturar(sobreEscuro, escuro, 0.25), escuro, 7);
  const acentoEscuro = comContraste(p.acento, escuro, 4.6);
  const linhaEscuro = misturar(escuro, '#FFFFFF', 0.16);
  const v = {
    fundo, superficie, alt, tinta, tinta2, suave, linha, linhaForte, primaria, sobrePrimaria, primariaHover, primariaTexto,
    primariaSuave, acento: p.acento, acentoTexto, escuro, sobreEscuro, sobreEscuro2, acentoEscuro, linhaEscuro
  };
  return { base: p.base, v, paleta: p };
}

/**
 * Cores da seção invertida (barbearias e odontologia): na paleta escura, uma seção clara (creme tirado da cor
 * do texto); na clara, uma faixa escura (o escuro da paleta). Mesmas regras de contraste da paleta;
 * a cor principal escurece ou clareia até se destacar do fundo novo (3:1).
 */
function coresInvertidas(idPaleta, corMarca = '') {
  const p = PALETAS[idPaleta] || PALETAS.brasa;
  const principal = HEX.test(String(corMarca || '')) ? String(corMarca).toUpperCase() : p.primaria;
  const inv = p.base === 'escuro'
    ? { base: 'claro', fundo: misturar(p.tinta, '#FFFFFF', 0.35), tinta: p.fundo, acento: p.acento, escuro: p.escuro }
    : { base: 'escuro', fundo: p.escuro, tinta: p.fundo, acento: p.acento, escuro: misturar(p.escuro, '#000000', 0.4) };
  inv.primaria = comContraste(principal, inv.fundo, 3);
  return coresDe(inv, inv.primaria);
}

/** CSS das variáveis de cor (no :root da página). */
function cssCores(c) {
  const nomes = {
    fundo: 'fundo', superficie: 'superficie', alt: 'alt', tinta: 'tinta', tinta2: 'tinta-2', suave: 'suave', linha: 'linha', linhaForte: 'linha-forte',
    primaria: 'cor', sobrePrimaria: 'sobre-cor', primariaHover: 'cor-hover', primariaTexto: 'cor-texto', primariaSuave: 'cor-suave',
    acento: 'acento', acentoTexto: 'acento-texto', escuro: 'escuro', sobreEscuro: 'sobre-escuro', sobreEscuro2: 'sobre-escuro-2',
    acentoEscuro: 'acento-escuro', linhaEscuro: 'linha-escuro'
  };
  return Object.entries(nomes).map(([k, n]) => `--${n}:${c.v[k]}`).join(';');
}

/** Pares de cor que precisam de contraste (para os testes e para a conferência). */
function paresDeContraste(c) {
  const v = c.v;
  return [
    ['texto no fundo', v.tinta, v.fundo, 7], ['texto secundário no fundo', v.tinta2, v.fundo, 4.5], ['texto suave no fundo', v.suave, v.fundo, 4.5],
    ['texto suave nas seções alternadas', v.suave, v.alt, 4.5], ['texto nos cartões', v.tinta2, v.superficie, 4.5],
    ['texto dos botões', v.sobrePrimaria, v.primaria, 4.5], ['rótulos e links', v.primariaTexto, v.fundo, 4.5], ['rótulos nas seções alternadas', v.primariaTexto, v.alt, 4.5], ['etiquetas no tom suave', v.primariaTexto, v.primariaSuave, 4.5],
    ['texto comum nos campos', v.tinta, v.superficie, 7], ['texto no tom suave', v.tinta, v.primariaSuave, 7],
    ['destaque dos títulos', v.acentoTexto, v.fundo, 3], ['texto nas faixas escuras', v.sobreEscuro, v.escuro, 7], ['texto secundário nas faixas escuras', v.sobreEscuro2, v.escuro, 4.5],
    ['destaque nas faixas escuras', v.acentoEscuro, v.escuro, 4.5]
  ];
}

module.exports = {
  PARES, PALETAS, FAMILIAS, arquivosDeFontes, fontesDoPar, cores, coresInvertidas, cssCores, paresDeContraste, contraste, misturar, comContraste, HEX, paletaDoNicho, parDoNicho,
  // Para o motor de direção criativa (src/site/criativo/cores.js): as mesmas contas, com uma paleta gerada
  coresDe, comContrasteEm
};
