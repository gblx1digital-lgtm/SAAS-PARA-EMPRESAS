/**
 * Tipografia do motor de direção criativa (só os sites com projeto.criativo; os de antes continuam com os pares de
 * src/site/temas.js, que fazem parte das instruções travadas da IA).
 *
 * - FAMILIAS: as 15 famílias de sempre e 8 novas, todas livres (OFL) e servidas pelo próprio sistema (@fontsource, só o
 *   alfabeto latino): monoespaçada, serifa grossa, didone, condensada de impacto, grotesca técnica, arredondada, serifa
 *   de texto editorial e uma letra manual (só para detalhes pequenos);
 * - TIPOGRAFIAS: combinações de título e texto que funcionam juntas, cada uma com as direções em que faz sentido;
 * - DETALHES: a fonte de detalhe opcional (rótulos, números e destaques curtos). Só entra quando a página continua com
 *   no máximo 2 famílias e 4 arquivos de fonte (senão, fica de fora).
 * A IA escolhe pelo id; um id desconhecido vira a tipografia que mais combina com a direção (sem chamar a IA de novo).
 */
const temas = require('../temas');

const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const NOVAS = {
  plexmono: { css: 'IBM Plex Mono', pacote: 'ibm-plex-mono', reserva: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace' },
  zilla: { css: 'Zilla Slab', pacote: 'zilla-slab', reserva: 'Rockwell, Georgia, serif' },
  bodoni: { css: 'Bodoni Moda', pacote: 'bodoni-moda', reserva: 'Didot, "Bodoni 72", Georgia, serif' },
  anton: { css: 'Anton', pacote: 'anton', reserva: 'Impact, "Arial Narrow", sans-serif' },
  spacegrotesk: { css: 'Space Grotesk', pacote: 'space-grotesk', reserva: SANS },
  nunito: { css: 'Nunito', pacote: 'nunito', reserva: SANS },
  newsreader: { css: 'Newsreader', pacote: 'newsreader', reserva: SERIF },
  caveat: { css: 'Caveat', pacote: 'caveat', reserva: '"Segoe Print", "Bradley Hand", cursive' }
};
const FAMILIAS = { ...temas.FAMILIAS, ...NOVAS };

const N = 'normal';
const I = 'italic';
/**
 * tit/txt: [família, [[peso, estilo]...]] (o primeiro arquivo do título é o que a página pré-carrega; o peso forte do
 * texto serve para botões e destaques). peso/espaco/altura/caixa/escala: o acabamento do título. italico: o destaque
 * do título sai em itálico. estilos: as direções (src/site/criativo/familias.js) em que a combinação faz sentido.
 * legado: os pares de src/site/temas.js mais parecidos (o primeiro que o nicho pode usar vai para a direção de hoje:
 * páginas de agendamento e painel).
 */
const TIPOGRAFIAS = {
  didone_manrope: {
    nome: 'Didone e grotesca', resumo: 'didone de alto contraste (Bodoni Moda) + texto geométrico (Manrope): luxo, moda, editorial',
    tit: ['bodoni', [[500, N], [500, I]]], txt: ['manrope', [[400, N], [700, N]]],
    peso: 500, espaco: '-0.015em', altura: 1.04, caixa: false, escala: 1.06, italico: true,
    estilos: ['luxo', 'editorial', 'minimalista', 'fotografica'], legado: ['sofisticado', 'classico']
  },
  didone_newsreader: {
    nome: 'Revista', resumo: 'didone (Bodoni Moda) + serifa de leitura (Newsreader): revista, clássico refinado',
    tit: ['bodoni', [[600, N], [600, I]]], txt: ['newsreader', [[400, N], [600, N]]],
    peso: 600, espaco: '-0.02em', altura: 1.02, caixa: false, escala: 1.04, italico: true,
    estilos: ['editorial', 'classica', 'luxo'], legado: ['trattoria', 'classico']
  },
  cormorant_manrope: {
    nome: 'Sofisticado', resumo: 'serifada fina (Cormorant Garamond) + texto geométrico (Manrope): luxo discreto, delicado',
    tit: ['cormorant', [[600, N], [600, I]]], txt: ['manrope', [[400, N], [700, N]]],
    peso: 600, espaco: '-0.01em', altura: 1.02, caixa: false, escala: 1.14, italico: true,
    estilos: ['luxo', 'minimalista', 'organica', 'institucional'], legado: ['sofisticado']
  },
  cormorant_dmsans: {
    nome: 'Elegante e direto', resumo: 'serifada fina (Cormorant Garamond) + texto neutro (DM Sans): elegante sem frescura',
    tit: ['cormorant', [[600, N], [600, I]]], txt: ['dmsans', [[400, N], [700, N]]],
    peso: 600, espaco: '-0.01em', altura: 1.02, caixa: false, escala: 1.14, italico: true,
    estilos: ['luxo', 'institucional', 'fotografica'], legado: ['sofisticado', 'classico']
  },
  fraunces_jakarta: {
    nome: 'Editorial quente', resumo: 'serifada calorosa (Fraunces) + texto moderno (Plus Jakarta Sans): artesanal, acolhedor',
    tit: ['fraunces', [[600, N], [600, I]]], txt: ['jakarta', [[400, N], [700, N]]],
    peso: 600, espaco: '-0.02em', altura: 1.06, caixa: false, escala: 1, italico: true,
    estilos: ['editorial', 'artesanal', 'humanizada', 'organica'], legado: ['editorial']
  },
  fraunces_figtree: {
    nome: 'Acolhedor', resumo: 'serifada calorosa (Fraunces) + texto redondo (Figtree): família, bairro, cuidado',
    tit: ['fraunces', [[600, N], [600, I]]], txt: ['figtree', [[400, N], [700, N]]],
    peso: 600, espaco: '-0.015em', altura: 1.08, caixa: false, escala: 0.98, italico: true,
    estilos: ['humanizada', 'organica', 'artesanal'], legado: ['acolhedor', 'editorial']
  },
  fraunces_nunito: {
    nome: 'Afetivo', resumo: 'serifada calorosa (Fraunces) + texto arredondado (Nunito): afetivo, leve, crianças',
    tit: ['fraunces', [[700, N], [700, I]]], txt: ['nunito', [[400, N], [700, N]]],
    peso: 700, espaco: '-0.02em', altura: 1.06, caixa: false, escala: 0.98, italico: true,
    estilos: ['humanizada', 'organica', 'artesanal'], legado: ['acolhedor', 'editorial']
  },
  playfair_sourcesans: {
    nome: 'Clássico', resumo: 'serifada de alto contraste (Playfair Display) + texto limpo (Source Sans 3): tradicional, sólido',
    tit: ['playfair', [[700, N], [700, I]]], txt: ['sourcesans', [[400, N], [700, N]]],
    peso: 700, espaco: '-0.01em', altura: 1.08, caixa: false, escala: 1, italico: true,
    estilos: ['classica', 'editorial', 'institucional'], legado: ['trattoria']
  },
  dmserif_dmsans: {
    nome: 'Clássico moderno', resumo: 'serifada de vitrine (DM Serif Display) + texto neutro (DM Sans): confiança, tradição atual',
    tit: ['dmserif', [[400, N], [400, I]]], txt: ['dmsans', [[400, N], [700, N]]],
    peso: 400, espaco: '-0.015em', altura: 1.06, caixa: false, escala: 1.02, italico: true,
    estilos: ['classica', 'institucional', 'editorial'], legado: ['classico']
  },
  youngserif_instrument: {
    nome: 'Artesanal', resumo: 'serifada gorducha (Young Serif) + texto contemporâneo (Instrument Sans): feito à mão, caseiro',
    tit: ['youngserif', [[400, N]]], txt: ['instrumentsans', [[400, N], [600, N]]],
    peso: 400, espaco: '-0.02em', altura: 1.08, caixa: false, escala: 0.98, italico: false,
    estilos: ['artesanal', 'humanizada', 'organica'], legado: ['artesanal']
  },
  newsreader_instrument: {
    nome: 'Editorial limpo', resumo: 'serifada editorial (Newsreader) + texto contemporâneo (Instrument Sans): jornal, ensaio',
    tit: ['newsreader', [[500, N], [500, I]]], txt: ['instrumentsans', [[400, N], [600, N]]],
    peso: 500, espaco: '-0.02em', altura: 1.04, caixa: false, escala: 1.04, italico: true,
    estilos: ['editorial', 'minimalista', 'institucional', 'fotografica'], legado: ['classico', 'editorial']
  },
  newsreader_solo: {
    nome: 'Livro', resumo: 'serifada editorial em tudo (Newsreader): leitura calma, clássico e culto',
    tit: ['newsreader', [[600, N], [600, I]]], txt: ['newsreader', [[400, N], [700, N]]],
    peso: 600, espaco: '-0.02em', altura: 1.04, caixa: false, escala: 1.02, italico: true,
    estilos: ['editorial', 'classica'], legado: ['classico', 'trattoria']
  },
  zilla_barlow: {
    nome: 'Oficina', resumo: 'serifa grossa (Zilla Slab) + texto robusto (Barlow): oficina, madeira, feito para durar',
    tit: ['zilla', [[700, N]]], txt: ['barlow', [[400, N], [700, N]]],
    peso: 700, espaco: '-0.01em', altura: 1.04, caixa: false, escala: 1, italico: false,
    estilos: ['industrial', 'artesanal', 'urbana'], legado: ['urbano', 'artesanal']
  },
  zilla_sourcesans: {
    nome: 'Sólido', resumo: 'serifa grossa (Zilla Slab) + texto limpo (Source Sans 3): sério, tradicional, confiável',
    tit: ['zilla', [[600, N], [600, I]]], txt: ['sourcesans', [[400, N], [700, N]]],
    peso: 600, espaco: '-0.01em', altura: 1.06, caixa: false, escala: 1, italico: true,
    estilos: ['institucional', 'artesanal', 'classica'], legado: ['classico', 'artesanal']
  },
  anton_barlow: {
    nome: 'Cartaz', resumo: 'condensada de impacto em maiúsculas (Anton) + texto robusto (Barlow): rua, energia, cartaz',
    tit: ['anton', [[400, N]]], txt: ['barlow', [[400, N], [700, N]]],
    peso: 400, espaco: '0.01em', altura: 1.0, caixa: true, escala: 1.02, italico: false,
    estilos: ['urbana', 'industrial', 'imersiva'], legado: ['urbano']
  },
  anton_spacegrotesk: {
    nome: 'Impacto técnico', resumo: 'condensada de impacto (Anton) + grotesca técnica (Space Grotesk): urbano e preciso',
    tit: ['anton', [[400, N]]], txt: ['spacegrotesk', [[400, N], [600, N]]],
    peso: 400, espaco: '0.01em', altura: 1.0, caixa: true, escala: 1.02, italico: false,
    estilos: ['urbana', 'tecnologica', 'imersiva'], legado: ['urbano', 'contemporaneo']
  },
  oswald_barlow: {
    nome: 'Urbano', resumo: 'condensada (Oswald) + texto robusto (Barlow): ousado, de rua',
    tit: ['oswald', [[600, N]]], txt: ['barlow', [[400, N], [700, N]]],
    peso: 600, espaco: '0.005em', altura: 1.04, caixa: true, escala: 0.98, italico: false,
    estilos: ['urbana', 'industrial'], legado: ['urbano']
  },
  spacegrotesk_solo: {
    nome: 'Técnico', resumo: 'grotesca técnica em tudo (Space Grotesk): tecnologia, precisão, laboratório',
    tit: ['spacegrotesk', [[700, N]]], txt: ['spacegrotesk', [[400, N], [600, N]]],
    peso: 700, espaco: '-0.03em', altura: 1.02, caixa: false, escala: 0.98, italico: false,
    estilos: ['tecnologica', 'moderna', 'industrial'], legado: ['clinico', 'contemporaneo']
  },
  plexmono_instrument: {
    nome: 'Laboratório', resumo: 'monoespaçada nos títulos (IBM Plex Mono) + texto contemporâneo (Instrument Sans): técnico e exato',
    tit: ['plexmono', [[500, N]]], txt: ['instrumentsans', [[400, N], [600, N]]],
    peso: 500, espaco: '-0.03em', altura: 1.08, caixa: false, escala: 0.92, italico: false,
    estilos: ['tecnologica', 'industrial', 'minimalista'], legado: ['clinico']
  },
  bricolage_figtree: {
    nome: 'Contemporâneo', resumo: 'grotesca com personalidade (Bricolage Grotesque) + texto amigável (Figtree): jovem, atual',
    tit: ['bricolage', [[800, N]]], txt: ['figtree', [[400, N], [700, N]]],
    peso: 800, espaco: '-0.035em', altura: 1.0, caixa: false, escala: 0.96, italico: false,
    estilos: ['moderna', 'urbana', 'humanizada'], legado: ['contemporaneo']
  },
  outfit_solo: {
    nome: 'Limpo e preciso', resumo: 'geométrica arredondada em tudo (Outfit): limpo, claro, saúde',
    tit: ['outfit', [[600, N]]], txt: ['outfit', [[400, N], [600, N]]],
    peso: 600, espaco: '-0.03em', altura: 1.05, caixa: false, escala: 1, italico: false,
    estilos: ['moderna', 'tecnologica', 'institucional', 'humanizada'], legado: ['clinico']
  },
  nunito_solo: {
    nome: 'Arredondado', resumo: 'arredondada em tudo (Nunito): gentil, próximo, crianças e famílias',
    tit: ['nunito', [[800, N]]], txt: ['nunito', [[400, N], [700, N]]],
    peso: 800, espaco: '-0.02em', altura: 1.06, caixa: false, escala: 0.98, italico: false,
    estilos: ['humanizada', 'organica'], legado: ['infantil', 'contemporaneo']
  },
  manrope_solo: {
    nome: 'Minimalista', resumo: 'geométrica em tudo (Manrope): poucos elementos, muito respiro',
    tit: ['manrope', [[700, N]]], txt: ['manrope', [[400, N], [700, N]]],
    peso: 700, espaco: '-0.035em', altura: 1.04, caixa: false, escala: 0.98, italico: false,
    estilos: ['minimalista', 'institucional', 'moderna'], legado: ['clinico', 'sofisticado']
  },
  instrument_solo: {
    nome: 'Neutro contemporâneo', resumo: 'grotesca contemporânea em tudo (Instrument Sans): neutra, deixa a foto falar',
    tit: ['instrumentsans', [[600, N]]], txt: ['instrumentsans', [[400, N], [600, N]]],
    peso: 600, espaco: '-0.03em', altura: 1.04, caixa: false, escala: 1, italico: false,
    estilos: ['minimalista', 'moderna', 'fotografica', 'imersiva'], legado: ['clinico', 'contemporaneo']
  },
  jakarta_solo: {
    nome: 'Institucional', resumo: 'grotesca firme em tudo (Plus Jakarta Sans): institucional, organizado, confiável',
    tit: ['jakarta', [[700, N]]], txt: ['jakarta', [[400, N], [700, N]]],
    peso: 700, espaco: '-0.03em', altura: 1.04, caixa: false, escala: 0.98, italico: false,
    estilos: ['institucional', 'moderna', 'tecnologica'], legado: ['clinico', 'contemporaneo']
  },
  dmsans_solo: {
    nome: 'Discreto', resumo: 'grotesca discreta em tudo (DM Sans): leve, silencioso, fotográfico',
    tit: ['dmsans', [[700, N]]], txt: ['dmsans', [[400, N], [700, N]]],
    peso: 700, espaco: '-0.035em', altura: 1.02, caixa: false, escala: 1, italico: false,
    estilos: ['minimalista', 'fotografica', 'moderna', 'imersiva'], legado: ['classico', 'clinico']
  }
};

/**
 * Fonte de detalhe (rótulos, números grandes e destaques curtos, nunca texto corrido): só nas combinações em que a
 * página continua com no máximo 2 famílias e 4 arquivos.
 */
const DETALHES = {
  manual: { nome: 'letra manual', fam: 'caveat', arquivos: [[600, N]], estilos: ['humanizada', 'organica', 'artesanal'] },
  mono: { nome: 'monoespaçada', fam: 'plexmono', arquivos: [[500, N]], estilos: ['tecnologica', 'industrial', 'minimalista', 'urbana', 'moderna'] },
  serifa: { nome: 'serifa itálica', fam: 'newsreader', arquivos: [[500, I]], estilos: ['minimalista', 'editorial', 'fotografica', 'organica', 'institucional'] },
  didone: { nome: 'didone itálica', fam: 'bodoni', arquivos: [[500, I]], estilos: ['luxo', 'minimalista', 'editorial', 'fotografica'] }
};
const MAX_FAMILIAS = 2;
const MAX_ARQUIVOS = 4;

const arquivoFonte = (fam, peso, estilo) => `fontes/${fam}-${peso}${estilo === I ? '-italico' : ''}.woff2`;
const caminhoFonte = (fam, peso, estilo) => {
  const f = FAMILIAS[fam];
  return require.resolve(`@fontsource/${f.pacote}/files/${f.pacote}-latin-${peso}-${estilo}.woff2`);
};

/** Os arquivos (únicos, na ordem) de uma tipografia e de um detalhe, com a família de cada um. */
function listaDe(tip, det) {
  const lista = [];
  const add = (fam, peso, estilo) => { const a = arquivoFonte(fam, peso, estilo); if (!lista.some(x => x.a === a)) lista.push({ a, fam, peso, estilo }); };
  for (const [fam, arqs] of [tip.tit, tip.txt]) for (const [peso, estilo] of arqs) add(fam, peso, estilo);
  if (det) for (const [peso, estilo] of det.arquivos) add(det.fam, peso, estilo);
  return lista;
}
/** O detalhe cabe nesta tipografia (no máximo 2 famílias e 4 arquivos na página)? */
function detalheCabe(idTip, idDet) {
  const tip = TIPOGRAFIAS[idTip];
  const det = DETALHES[idDet];
  if (!tip || !det) return false;
  const lista = listaDe(tip, det);
  return new Set(lista.map(x => x.fam)).size <= MAX_FAMILIAS && lista.length <= MAX_ARQUIVOS;
}

/**
 * A tipografia e o detalhe que valem: os pedidos, quando existem e combinam com a direção (o detalhe também precisa
 * caber); senão, a primeira tipografia da direção na ordem do catálogo, e o detalhe sai.
 */
function normalizar(idTip, idDet, direcao = '') {
  let tip = TIPOGRAFIAS[idTip] ? idTip : '';
  if (!tip) tip = Object.keys(TIPOGRAFIAS).find(k => TIPOGRAFIAS[k].estilos.includes(direcao)) || 'manrope_solo';
  const det = idDet && idDet !== 'nenhum' && detalheCabe(tip, idDet) ? idDet : '';
  return { tipografia: tip, detalhe: det };
}

/** Todos os arquivos que o motor usa: { 'fontes/x-600.woff2': caminho no disco } (o servidor e o .zip). */
function arquivosDeFontes() {
  const mapa = {};
  for (const tip of Object.values(TIPOGRAFIAS)) for (const x of listaDe(tip, null)) mapa[x.a] = caminhoFonte(x.fam, x.peso, x.estilo);
  for (const det of Object.values(DETALHES)) for (const [peso, estilo] of det.arquivos) mapa[arquivoFonte(det.fam, peso, estilo)] = caminhoFonte(det.fam, peso, estilo);
  return mapa;
}
/** Só os arquivos que o sistema ainda não servia (os de sempre continuam como estão em src/site/temas.js). */
function arquivosNovos() {
  const antigos = temas.arquivosDeFontes();
  return Object.fromEntries(Object.entries(arquivosDeFontes()).filter(([a]) => !antigos[a]));
}

const pilha = (fam) => `"${FAMILIAS[fam].css}",${FAMILIAS[fam].reserva}`;
/**
 * @font-face (só os arquivos da página), o arquivo para pré-carregar (o do título), o do texto corrido, as variáveis
 * de fonte do CSS e a lista de arquivos (para o .zip). prefixo: onde ficam os arquivos (o caminho do arquivo vai depois dele).
 */
function fontesDe(idTip, idDet = '', prefixo = '/p/arquivos/') {
  const { tipografia, detalhe } = normalizar(idTip, idDet);
  const tip = TIPOGRAFIAS[tipografia];
  const det = detalhe ? DETALHES[detalhe] : null;
  const lista = listaDe(tip, det);
  const faces = lista.map(x => `@font-face{font-family:"${FAMILIAS[x.fam].css}";src:url("${prefixo}${x.a}") format("woff2");font-weight:${x.peso};font-style:${x.estilo};font-display:swap}`).join('\n');
  const forte = (tip.txt[1].find(([p, e]) => p >= 600 && e === N) || [700])[0];
  const vars = {
    'f-tit': pilha(tip.tit[0]), 'f-txt': pilha(tip.txt[0]), 'f-det': det ? pilha(det.fam) : pilha(tip.txt[0]),
    'tit-peso': String(tip.peso), 'tit-espaco': tip.espaco, 'tit-altura': String(tip.altura), 'tit-caixa': tip.caixa ? 'uppercase' : 'none',
    'tit-escala': String(tip.escala), 'em-estilo': tip.italico ? 'italic' : 'normal', 'txt-forte': String(forte),
    'det-estilo': det && det.arquivos[0][1] === I ? 'italic' : 'normal', 'det-peso': String(det ? det.arquivos[0][0] : forte)
  };
  // O arquivo do texto corrido (o peso normal da fonte do texto): os selos, o subtítulo e os botões da primeira dobra
  const texto = (lista.find(x => x.fam === tip.txt[0] && x.estilo === N && x.peso < 600) || lista.find(x => x.fam === tip.txt[0]) || lista[0]).a;
  return { faces, preload: lista[0].a, arquivos: lista.map(x => x.a), texto, tipografia, detalhe, tip, det, vars };
}

/** O par de src/site/temas.js mais parecido (para a direção de hoje: agendamento, painel e .zip), que o nicho pode usar. */
function parLegado(idTip, nicho) {
  const tip = TIPOGRAFIAS[idTip] || TIPOGRAFIAS.manrope_solo;
  return tip.legado.find(id => temas.parDoNicho(id, nicho)) || 'editorial';
}

/** O resumo das tipografias para as instruções da IA (id: o que é; direções). */
function catalogoParaIA() {
  const tips = Object.entries(TIPOGRAFIAS).map(([id, t]) => `- ${id}: ${t.resumo} (${t.estilos.join(', ')})`).join('\n');
  const dets = Object.entries(DETALHES).map(([id, d]) => `- ${id}: ${d.nome} (${d.estilos.join(', ')})`).join('\n');
  return { tips, dets };
}

module.exports = { FAMILIAS, NOVAS, TIPOGRAFIAS, DETALHES, MAX_FAMILIAS, MAX_ARQUIVOS, normalizar, detalheCabe, arquivosDeFontes, arquivosNovos, fontesDe, parLegado, catalogoParaIA, arquivoFonte };
