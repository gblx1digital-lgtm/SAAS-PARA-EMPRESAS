/**
 * A comparação de cada site novo com os sites anteriores (as assinaturas de src/site/qa-assinatura.js):
 * - desenho (35%): as duas primeiras telas, casa a casa, no computador e no celular (uma marca deslocada para a casa
 *   vizinha conta meio);
 * - sequência (25%): as seções da página inteira, na ordem (o tipo, a grade pequena de cada uma, o fundo e o
 *   alinhamento), alinhadas como numa comparação de textos (uma seção a mais não desloca as outras);
 * - direção (20%): as fontes, o botão principal, o cabeçalho, o título das seções e as cores medidas na página; entre
 *   dois sites do motor novo, também o DNA (src/site/criativo/dna.js);
 * - imagem (10%): a primeira tela abaixo do cabeçalho (dHash e cores em 3 x 3);
 * - títulos (10%): as palavras repetidas nos títulos (sem o nome da empresa).
 * A primeira dobra tem um limite próprio (a primeira tela: o desenho e a imagem).
 * Com quem compara: os últimos 20 sites de todos os nichos e os últimos 10 do mesmo nicho que têm assinatura.
 * Os limites saíram da calibração com os sites de hoje (scripts/calibrar-semelhanca.js, 48 sites, 1.128 pares):
 * - total 0,63: cada site de hoje tem pelo menos um outro do mesmo nicho acima dele (o mais parecido de cada um ficou
 *   entre 0,64 e 0,93); das 12 clínicas do motor novo, 9 ficaram abaixo (o mais parecido de cada uma entre 0,50 e
 *   0,62) e as 3 acima são parecidas de verdade (direções vizinhas com a mesma ordem e os mesmos botões); entre nichos
 *   diferentes, o maior par ficou em 0,57;
 * - primeira dobra 0,75: nenhum par do motor novo nem de nichos diferentes chegou lá (o maior, 0,72); só as primeiras
 *   dobras de hoje quase iguais (13% dos pares do mesmo nicho);
 * - as partes (PARTES, o que aparece em "parecido em"): acima de 90% dos pares que não são de hoje do mesmo nicho.
 * Recalibrar com os primeiros sites do motor novo (o mesmo script, com --dados).
 */
const D = require('./dna');

const PESOS = { desenho: 0.35, sequencia: 0.25, direcao: 0.2, imagem: 0.1, titulos: 0.1 };
// Acima destes valores, "parecido demais" (calibrados: scripts/calibrar-semelhanca.js)
const LIMITES = { total: 0.63, dobra: 0.75 };
// Cada parte acima destes valores entra em "parecido em" (e no que a correção troca)
const PARTES = { desenho: 0.55, sequencia: 0.65, imagem: 0.6, titulos: 0.85 };
const RECENTES = 20;
const DO_NICHO = 10;
const COLUNAS = { 1440: 12, 360: 6 };
const LINHAS = 16;

// ─── As partes ───────────────────────────────────────────────────────────────
/** A marca aparece numa casa vizinha da grade? */
function naVizinha(g, i, letra, colunas) {
  const l = Math.floor(i / colunas); const c = i % colunas;
  for (let dl = -1; dl <= 1; dl++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (!dl && !dc) continue;
      const ll = l + dl; const cc = c + dc;
      if (ll < 0 || cc < 0 || cc >= colunas || ll * colunas + cc >= g.length) continue;
      if (g[ll * colunas + cc] === letra) return true;
    }
  }
  return false;
}
/**
 * Duas grades do mesmo tamanho (0 a 1): as casas com a mesma marca; a mesma marca na casa vizinha conta meio; duas
 * casas vazias contam meio (o vazio também é desenho, mas pesa menos). linhas: só as primeiras (a primeira dobra).
 */
function grade(a, b, colunas, linhas = Infinity) {
  if (!a || !b || a.length !== b.length) return null;
  const n = Math.min(a.length, linhas * colunas);
  let iguais = 0; let total = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i]; const y = b[i];
    if (x === '.' && y === '.') { iguais += 0.5; total += 0.5; continue; }
    total += 1;
    if (x === y) iguais += 1;
    else iguais += 0.25 * ((x !== '.' && naVizinha(b, i, x, colunas) ? 1 : 0) + (y !== '.' && naVizinha(a, i, y, colunas) ? 1 : 0));
  }
  return total ? iguais / total : 1;
}

const secaoDe = (s) => { const [tipo, g, fundo, alinha] = String(s).split('|'); return { tipo, g, fundo, alinha }; };
/** Duas seções (0 a 1): o tipo, a grade pequena, o fundo e o alinhamento do título. */
function secao(a, b) {
  const g = grade(a.g, b.g, 12) ?? 0;
  return 0.3 * (a.tipo === b.tipo ? 1 : 0) + 0.5 * g + 0.1 * (a.fundo === b.fundo ? 1 : 0) + 0.1 * (a.alinha === b.alinha ? 1 : 0);
}
/** Duas sequências de seções (0 a 1), alinhadas na ordem (como uma comparação de textos) e divididas pela maior. */
function sequencia(sa, sb) {
  if (!sa || !sb || !sa.length || !sb.length) return null;
  const a = sa.map(secaoDe); const b = sb.map(secaoDe);
  const m = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) m[i][j] = Math.max(m[i - 1][j], m[i][j - 1], m[i - 1][j - 1] + secao(a[i - 1], b[j - 1]));
  }
  return m[a.length][b.length] / Math.max(a.length, b.length);
}

const rgb = (h) => (/^#[0-9a-f]{6}$/i.test(h || '') ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : null);
/** Duas cores (0 a 1): 1 iguais, 0 bem diferentes. */
function cor(a, b) {
  const x = rgb(a); const y = rgb(b);
  if (!x || !y) return null;
  return Math.max(0, 1 - Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) / 120);
}
const media = (lista) => { const v = lista.filter(x => x !== null && x !== undefined && !Number.isNaN(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const igual = (a, b) => (a === undefined || b === undefined || a === '' || b === '' ? null : a === b ? 1 : 0);
/** A direção medida numa largura (0 a 1) e o que deu igual. */
function direcaoMedida(a, b) {
  if (!a || !b) return { v: null, iguais: [] };
  const partes = {
    fontes: media([igual(a.ft, b.ft), igual(a.fx, b.fx)]),
    botoes: media([igual(a.bc, b.bc), igual(a.bp, b.bp), igual(a.bx, b.bx)]),
    cabecalho: media([igual(a.cp, b.cp), igual(a.ct, b.ct), igual(a.cc, b.cc), igual(a.cm, b.cm), igual(a.ch, b.ch)]),
    titulos: media([igual(a.hx, b.hx), igual(a.ha, b.ha), igual(a.ht, b.ht)]),
    cores: media([cor(a.marca, b.marca), cor(a.fundo, b.fundo)])
  };
  const NOMES = { fontes: 'fontes', botoes: 'botões', cabecalho: 'cabeçalho', titulos: 'títulos das seções', cores: 'cores' };
  return { v: media(Object.values(partes)), iguais: Object.entries(partes).filter(([, v]) => v !== null && v >= 0.85).map(([k]) => NOMES[k]) };
}

/** Distância de Hamming entre dois dHash (16 letras hexadecimais). */
function hamming(a, b) {
  if (!/^[0-9a-f]{16}$/.test(a || '') || !/^[0-9a-f]{16}$/.test(b || '')) return null;
  let d = 0;
  for (let i = 0; i < 16; i++) { let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (x) { d += x & 1; x >>= 1; } }
  return d;
}
/** Duas imagens da primeira tela (0 a 1): o dHash e as cores em 3 x 3. */
function imagem(a, b) {
  if (!a || !b) return null;
  const h = hamming(a.h, b.h);
  const cores = [];
  for (let i = 0; i < 9; i++) cores.push(cor(`#${String(a.c || '').slice(i * 6, i * 6 + 6)}`, `#${String(b.c || '').slice(i * 6, i * 6 + 6)}`));
  return media([h === null ? null : Math.max(0, 1 - h / 32), media(cores)]);
}
/** As palavras dos títulos (0 a 1): as repetidas sobre todas. */
function titulos(a, b) {
  if (!a || !b || (!a.length && !b.length)) return null;
  const x = new Set(a); const y = new Set(b);
  const comuns = [...x].filter(w => y.has(w)).length;
  return comuns / new Set([...x, ...y]).size;
}

// ─── A comparação ────────────────────────────────────────────────────────────
/**
 * Dois sites: as assinaturas (e os DNAs, quando os dois são do motor novo). Devolve { total, pagina, dobra, partes:
 * {desenho, sequencia, direcao, imagem, titulos}, iguais: [o que é igual, em palavras], campos: [os campos do DNA
 * iguais] }. pagina: o total só com o que foi medido na página (sem o DNA): a correção sem IA só conta como melhora o
 * que muda na tela.
 */
function comparar(a, b, { dnaA = null, dnaB = null } = {}) {
  const larguras = ['1440', '360'].filter(w => a && b && a[w] && b[w]);
  const desenho = media(larguras.map(w => grade(a[w].g, b[w].g, COLUNAS[w])));
  const dobraGrade = media(larguras.map(w => grade(a[w].g, b[w].g, COLUNAS[w], LINHAS / 2)));
  const seq = a && b && a['1440'] && b['1440'] ? sequencia(a['1440'].s, b['1440'].s) : null;
  const medidas = larguras.map(w => direcaoMedida(a[w].d, b[w].d));
  const direcaoNaPagina = media(medidas.map(m => m.v));
  const campos = dnaA && dnaB ? D.iguaisEm(dnaA, dnaB) : [];
  const direcao = dnaA && dnaB ? media([direcaoNaPagina, 1 - D.distancia(dnaA, dnaB)]) : direcaoNaPagina;
  const img = media(larguras.map(w => imagem(a[w].i, b[w].i)));
  const tit = a && b && a['1440'] && b['1440'] ? titulos(a['1440'].w, b['1440'].w) : null;
  const partes = { desenho, sequencia: seq, direcao, imagem: img, titulos: tit };
  // O total só com as partes que os dois têm (os pesos das outras se repartem)
  const ponderar = (p) => {
    const presentes = Object.entries(PESOS).filter(([k]) => p[k] !== null && p[k] !== undefined);
    const soma = presentes.reduce((s, [, x]) => s + x, 0);
    return soma ? presentes.reduce((s, [k, x]) => s + x * p[k], 0) / soma : 0;
  };
  const total = ponderar(partes);
  const pagina = ponderar({ ...partes, direcao: direcaoNaPagina });
  const dobraFinal = dobraGrade === null ? 0 : img === null ? dobraGrade : 0.7 * dobraGrade + 0.3 * img;
  const iguais = [];
  if (dobraFinal >= LIMITES.dobra) iguais.push('primeira dobra');
  if (desenho !== null && desenho >= PARTES.desenho) iguais.push('desenho das primeiras telas');
  if (seq !== null && seq >= PARTES.sequencia) iguais.push('ordem e desenho das seções');
  for (const m of medidas[0] ? medidas[0].iguais : []) if (!iguais.includes(m)) iguais.push(m);
  if (img !== null && img >= PARTES.imagem) iguais.push('imagem da abertura');
  if (tit !== null && tit >= PARTES.titulos) iguais.push('palavras dos títulos');
  return { total: arred(total), pagina: arred(pagina), dobra: arred(dobraFinal), partes: Object.fromEntries(Object.entries(partes).map(([k, v]) => [k, v === null ? null : arred(v)])), iguais, campos };
}
const arred = (v) => Math.round(v * 1000) / 1000;

/** Passou do limite? (o total ou a primeira dobra) */
const parecidoDemais = (r) => Boolean(r && (r.total >= LIMITES.total || r.dobra >= LIMITES.dobra));

/**
 * Os sites para comparar: os últimos 20 de todos os nichos e os últimos 10 do mesmo nicho com assinatura (do mais novo
 * ao mais velho), sem a própria empresa. todos: os leads (leads.all()).
 */
function vizinhos(lead, todos) {
  const com = todos
    .filter(l => l !== lead && l.id !== lead.id && l.previa && l.previa.versao === 2 && l.previa.assinatura && l.previa.assinatura.v === 1)
    .sort((a, b) => String(b.previa.criadaEm).localeCompare(String(a.previa.criadaEm)));
  const lista = com.slice(0, RECENTES);
  for (const l of com.filter(x => x.segment === lead.segment).slice(0, DO_NICHO)) if (!lista.includes(l)) lista.push(l);
  return lista;
}

/**
 * Os n sites mais parecidos entre os vizinhos, do mais parecido ao menos (pelo total ou pela primeira dobra, o que
 * chegar mais perto do limite). assinatura: a do site novo; dna: o DNA dele (ou null).
 * Devolve [{ id, nome, slug, total, pagina, dobra, partes, iguais, campos, parecido, dnaDele }].
 */
function maisParecidos(assinatura, dna, lista, n = 2) {
  const r = lista.map((l) => {
    const dnaDele = D.criativoDe(l.previa.projeto);
    const c = comparar(assinatura, l.previa.assinatura, { dnaA: dna, dnaB: dnaDele });
    return { chave: Math.max(c.total, c.dobra * LIMITES.total / LIMITES.dobra), l, c, dnaDele };
  });
  // sort estável: no empate, fica o mais novo (a lista vem do mais novo ao mais velho)
  return r.sort((a, b) => b.chave - a.chave).slice(0, n)
    .map(({ l, c, dnaDele }) => ({ id: l.id, nome: l.name, slug: l.previa.slug, ...c, parecido: parecidoDemais(c), dnaDele }));
}
/** O site mais parecido entre os vizinhos (maisParecidos), ou null sem vizinhos. */
const maisParecido = (assinatura, dna, lista) => maisParecidos(assinatura, dna, lista, 1)[0] || null;

/** O resumo para guardar no site (sem o DNA do outro). */
function paraGuardar(m) {
  if (!m) return null;
  return { id: m.id, nome: m.nome, slug: m.slug, total: m.total, dobra: m.dobra, partes: m.partes, iguais: m.iguais, parecido: m.parecido, limites: { ...LIMITES }, em: new Date().toISOString() };
}

const pct = (m) => Math.round(Math.max(m.total, m.dobra) * 100);
/**
 * "parecido demais com o site de X (72%) em: primeira dobra, botões" (parecido) ou "mais parecido com o site de X
 * (58%)". semNome: "um site anterior da GBL" no lugar do nome (o que vai para a IA).
 */
function texto(m, { semNome = false } = {}) {
  if (!m) return '';
  const quem = semNome ? 'um site anterior da GBL' : `o site de ${m.nome}`;
  if (!m.parecido) return `mais parecido com ${quem} (${pct(m)}%)`;
  return `parecido demais com ${quem} (${pct(m)}%)${m.iguais.length ? ` em: ${m.iguais.slice(0, 5).join(', ')}` : ''}`;
}

/** O aviso para a melhoria da IA (sem o nome da outra empresa): em quê ficou parecido e a direção do site anterior. */
function paraIA(m) {
  if (!m || !m.parecido) return '';
  const dele = m.dnaDele ? `\nA direção desse site anterior: ${D.resumoCurto(m.dnaDele)}.` : '';
  return `<semelhanca>\nO site ficou ${texto(m, { semNome: true })}.${dele}\nMude o que deixa os dois parecidos (a primeira dobra, o cabeçalho, a ordem e o desenho das seções principais, os botões e o ritmo dos fundos), sem sair do que combina com esta empresa.\n</semelhanca>`;
}

/**
 * Para a melhoria da IA quando a personalização ficou abaixo de 9: a direção dos sites anteriores mais parecidos
 * (maisParecidos, de outras empresas), para a composição nova se afastar deles. '' sem nenhum com o DNA.
 */
function paraIAPersonalizacao(lista) {
  const com = (lista || []).filter(m => m && m.dnaDele);
  if (!com.length) return '';
  const linhas = com.map((m, i) => `- Site anterior ${i + 1} (${pct(m)}% parecido): ${D.resumoCurto(m.dnaDele)}.`);
  return `<sites_parecidos>\nA personalização ficou abaixo de 9. Os sites anteriores da GBL mais parecidos com este (de outras empresas):\n${linhas.join('\n')}\nMude a composição da primeira dobra e a ordem e o desenho das seções principais em relação a eles, sem sair do que combina com esta empresa.\n</sites_parecidos>`;
}

/**
 * Os campos do DNA para trocar na correção sem IA: os iguais ao do site parecido, do que mais pesa para o que menos
 * pesa (com o DNA dele), ou pelas partes parecidas (sem o DNA dele: um site de antes do motor novo). Com a primeira
 * tela parecida, 'composicao' vem primeiro (o lado da foto no computador e o arranjo do celular, nos DNAs que os têm:
 * src/site/criativo/composicao.js; nos outros, D.mutar ignora).
 */
function camposParaTrocar(m) {
  if (!m) return [];
  const campos = [];
  const por = (cond, lista) => { if (cond) for (const c of lista) if (!campos.includes(c)) campos.push(c); };
  por(m.dobra >= LIMITES.dobra || (m.partes.desenho || 0) >= PARTES.desenho, ['composicao', 'primeira_dobra', 'cabecalho']);
  por((m.partes.sequencia || 0) >= PARTES.sequencia, ['plano', 'ritmo']);
  if (m.campos && m.campos.length) por(true, m.campos.filter(c => c !== 'direcao').slice(0, 4));
  por(m.iguais.includes('botões'), ['botao_forma', 'botao_preenchimento']);
  por(m.iguais.includes('títulos das seções'), ['titulos']);
  por(m.iguais.includes('fontes'), ['tipografia']);
  por(m.iguais.includes('cores') || (m.partes.imagem || 0) >= PARTES.imagem, ['paleta', 'foto_tratamento']);
  return campos.slice(0, campos.includes('composicao') ? 7 : 6);
}

module.exports = { PESOS, LIMITES, PARTES, RECENTES, DO_NICHO, grade, sequencia, secao, imagem, titulos, direcaoMedida, comparar, parecidoDemais, vizinhos, maisParecidos, maisParecido, paraGuardar, texto, paraIA, paraIAPersonalizacao, camposParaTrocar, hamming, pct };
