/**
 * As fotos do Google de cada site, ao vivo (src/fotos-google.js). O site guarda só a posição de cada foto na lista do
 * Google e a orientação: previa.fotos = [{ i, o }] (o: h deitada, v em pé, q quase quadrada). A cada visita, a lista é
 * pedida de novo e cada foto é achada pela posição; se a lista mudou, pela orientação, entre as que sobraram. A foto
 * que não aparece mais sai da página (as outras são renumeradas), e a página nunca mostra imagem quebrada.
 *
 * Os dados ao vivo (tamanho, autores, link para denunciar) entram numa cópia da empresa só para montar a página:
 * nada volta para o disco.
 *
 * Sites novos (a marca fotos: 2 no DNA): a mesma lista leva também as fotos autorizadas pela empresa
 * (src/site/criativo/fotos.js), guardadas como { real: <id>, ... }. Elas não dependem do Google: ficam como estão e só
 * saem da página quando deixam de estar aprovadas (removidas ou recusadas depois).
 */
const regras = require('../ia-regras');
const { orientacao } = require('../fotos-google');

// Sem medir a foto (a regra do Google não permite analisar as fotos), o véu sobre ela é o mais forte: o texto por
// cima continua legível em qualquer foto
const LUZ_DESCONHECIDA = 0.8;
// Tamanhos de reserva pela orientação (a conferência sem a lista do Google desenha a página do mesmo jeito)
const RESERVA = { h: [1600, 1067], v: [1067, 1600], q: [1200, 1200] };

// O texto alternativo das fotos do Google: neutro, sem descrever a foto (a IA não vê as fotos do Google)
const ALT_NEUTRO = /^Foto \d+ de /;
const altNeutro = (n, nome) => `Foto ${n} de ${nome}`;
// Na conferência do sistema, no lugar do nome de quem publicou a foto (o mesmo espaço na página, nada do Google)
const AUTOR_NA_CONFERENCIA = 'Autor da foto';

const oDe = (f) => (f && ['h', 'v', 'q'].includes(f.o) ? f.o : f && f.w > 0 && f.h > 0 ? orientacao(f.w, f.h) : '');
// As fotos autorizadas na lista do site: no mapa da lista do Google, a posição delas é REAL (não vêm do Google)
const REAL = -2;
const ehReal = (f) => Boolean(f && f.real);
/** Os DNAs dos sites com fotos reais (a marca fotos: 2): sem ela, as regras de sempre. */
const comFotosReais = (projeto) => Boolean(projeto && projeto.criativo && projeto.criativo.fotos === 2);

/** A foto foi publicada pela própria empresa? (o nome de um dos autores é o nome da empresa) */
function daEmpresa(foto, lead) {
  const nomes = [regras.semAcento(lead && lead.name), regras.semAcento(regras.nomeCurto(lead && lead.name))].filter(Boolean);
  return (foto && foto.autores ? foto.autores : []).some(a => a.nome && nomes.includes(regras.semAcento(a.nome)));
}

/**
 * Para cada foto do site (na ordem de previa.fotos), a posição dela na lista ao vivo (ou -1, indisponível):
 * primeiro a mesma posição com a mesma orientação; depois, a primeira que sobrou com a mesma orientação. As fotos
 * autorizadas não vêm do Google: ficam com REAL.
 */
function resolver(doSite, vivas) {
  const usadas = new Set();
  const lista = doSite || [];
  const mapa = lista.map(f => (ehReal(f) ? REAL : -1));
  lista.forEach((f, k) => {
    if (ehReal(f)) return;
    const g = vivas[f && f.i];
    if (g && !usadas.has(f.i) && (!oDe(f) || oDe(f) === g.o)) { mapa[k] = f.i; usadas.add(f.i); }
  });
  lista.forEach((f, k) => {
    if (mapa[k] !== -1) return;
    const j = vivas.findIndex((g, x) => !usadas.has(x) && (!oDe(f) || oDe(f) === g.o));
    if (j >= 0) { mapa[k] = j; usadas.add(j); }
  });
  return mapa;
}

/**
 * Tira fotos do site (quais: 'todas', 'google' (só as do Google; as autorizadas ficam) ou as posições em previa.fotos)
 * e renumera: previa.fotos, direcao.fotos (n) e a capa. Sem a capa, a próxima foto boa vira a capa; sem nenhuma, a
 * abertura fica tipográfica. Nos sites com fotos reais, a capa nova segue a regra deles: a próxima autorizada que
 * serve de capa, senão a do Google pela regra fixa (capaPelaRegra), senão nenhuma. Devolve uma cópia.
 */
function semFotos(lead, quais = 'todas') {
  const pv = lead && lead.previa;
  if (!pv || !Array.isArray(pv.fotos) || !pv.fotos.length) return lead;
  const total = pv.fotos.length;
  const indices = quais === 'todas' ? pv.fotos.map((_, k) => k)
    : quais === 'google' ? pv.fotos.map((f, k) => (ehReal(f) ? -1 : k)).filter(k => k >= 0)
      : (quais || []).filter(k => Number.isInteger(k) && k >= 0 && k < total);
  const sair = new Set(indices);
  if (!sair.size) return lead;
  const novoN = new Map();
  for (let k = 0; k < total; k++) if (!sair.has(k)) novoN.set(k + 1, novoN.size + 1);
  const fotos = pv.fotos.filter((_, k) => !sair.has(k));
  const copia = { ...lead, previa: { ...pv, fotos } };
  const pj = pv.projeto;
  if (pj && pj.direcao) {
    const d = pj.direcao;
    const dFotos = (Array.isArray(d.fotos) ? d.fotos : []).filter(f => novoN.has(f.n)).map(f => {
      const n = novoN.get(f.n);
      // O texto alternativo neutro acompanha o número novo ("Foto 3 de X" virou a foto 2)
      return { ...f, n, ...(ALT_NEUTRO.test(String(f.alt || '')) ? { alt: String(f.alt).replace(ALT_NEUTRO, `Foto ${n} de `) } : {}) };
    });
    let capa = d.capa && novoN.has(d.capa) ? novoN.get(d.capa) : 0;
    if (!capa && d.capa) {
      const boas = dFotos.filter(f => f.uso !== 'nao_usar').map(f => f.n);
      if (comFotosReais(pj)) {
        const real = boas.find(n => ehReal(fotos[n - 1]) && fotos[n - 1].serveCapa);
        capa = real || capaPelaRegra(fotos.map((f, i) => (ehReal(f) || !boas.includes(i + 1) ? null : f)));
      } else capa = boas.find(n => oDe(fotos[n - 1]) === 'h') || boas[0] || 0;
    }
    const direcao = { ...d, fotos: dFotos, capa };
    if (!capa && d.abertura && d.abertura !== 'tipografica') direcao.abertura = 'tipografica';
    copia.previa.projeto = { ...pj, direcao };
  }
  return copia;
}

/**
 * A cópia da empresa com as fotos do Google ao vivo (lista: o que src/fotos-google.js vivo() devolveu, ou null). Cada
 * foto do site ganha o tamanho, os autores, o link para denunciar e se é da própria empresa; as que não estão mais no
 * Google saem. conferencia: sem a lista do Google, as fotos ficam com o tamanho de reserva pela orientação (a
 * conferência vê o mesmo desenho; as fotos dela são blocos neutros). aprovadas: os ids das fotos autorizadas que
 * continuam aprovadas (um Set; sem ele, todas ficam): as outras saem da página.
 * Devolve { lead, mapa }: mapa[k] = a posição na lista do Google da foto k da página (depois de renumerar), ou REAL.
 */
function hidratar(lead, lista, { conferencia = false, aprovadas = null } = {}) {
  const pv = lead && lead.previa;
  const doSite = pv && Array.isArray(pv.fotos) ? pv.fotos : [];
  if (!doSite.length) return { lead, mapa: [] };
  const vivas = lista && Array.isArray(lista.fotos) ? lista.fotos : null;
  const mapa = vivas ? resolver(doSite, vivas) : doSite.map(f => (ehReal(f) ? REAL : -1));
  const fotos = doSite.map((f, k) => {
    if (ehReal(f)) return f;
    const g = vivas ? vivas[mapa[k]] : null;
    if (!g) {
      if (vivas || !conferencia) return f;
      const [w, h] = f.w > 0 && f.h > 0 ? [f.w, f.h] : RESERVA[oDe(f) || 'h'];
      return { ...f, w, h, autor: AUTOR_NA_CONFERENCIA, ...(f.luz == null ? { luz: LUZ_DESCONHECIDA } : {}) };
    }
    // A conferência (as capturas vão para a IA avaliar) não recebe nada do Google: nem a foto (bloco neutro, na rota
    // da foto) nem o nome de quem publicou (um texto do mesmo tamanho no lugar)
    if (conferencia) return { ...f, w: g.w, h: g.h, o: g.o, autor: AUTOR_NA_CONFERENCIA, ...(f.luz == null ? { luz: LUZ_DESCONHECIDA } : {}) };
    return {
      ...f, w: g.w, h: g.h, o: g.o,
      autor: g.autores.map(a => a.nome).join(', '), autores: g.autores, denunciar: g.denunciar || '', maps: g.maps || '',
      daEmpresa: daEmpresa(g, lead),
      ...(f.luz == null ? { luz: LUZ_DESCONHECIDA } : {})
    };
  });
  // Saem: as do Google que não estão mais lá (ou todas, sem a lista e fora da conferência), as da própria empresa com o
  // formato de arte (pareceArte: também nos sites montados antes da regra; a capa passa para a próxima foto boa ou a
  // abertura fica tipográfica, em semFotos) e as autorizadas que deixaram de estar aprovadas
  const fora = doSite.map((f, k) => {
    if (ehReal(f)) return aprovadas && !aprovadas.has(f.real) ? k : -1;
    if (!vivas) return conferencia ? -1 : k;
    if (mapa[k] < 0) return k;
    const g = vivas[mapa[k]];
    return pareceArte({ w: g.w, h: g.h, daEmpresa: daEmpresa(g, lead) }) ? k : -1;
  }).filter(k => k >= 0);
  const copia = { ...lead, previa: { ...pv, fotos } };
  const sair = new Set(fora);
  return { lead: fora.length ? semFotos(copia, fora) : copia, mapa: mapa.filter((_, k) => !sair.has(k)) };
}

/**
 * As fotos da lista ao vivo, para escolher as de um site novo, só com o que a escolha usa (nada do Google além do
 * tamanho): [{ j, w, h, o, daEmpresa }].
 */
function daLista(lista, lead) {
  return (lista && Array.isArray(lista.fotos) ? lista.fotos : []).map((g, j) => ({ j, w: g.w, h: g.h, o: g.o, daEmpresa: daEmpresa(g, lead) }));
}

/**
 * A capa pela regra fixa (a IA não vê as fotos do Google, e a regra do Google não deixa analisar a foto): a primeira foto
 * publicada pela própria empresa no formato de foto de câmera ou de celular, deitada de 4:3 a 3:2 (FORMATO_DE_FOTO), com
 * 1600 px ou mais de largura; depois, no mesmo formato, com 1200 px ou mais. O quadrado (o logotipo, o post de rede
 * social) e o muito largo (16:9 ou mais: a arte de divulgação, a capa de rede social, o banner) não vão para a capa: um
 * site de verdade abriu com a arte de divulgação do consultório (o nome, o telefone e o CRO escritos nela), cortada.
 * Foto de cliente nunca vai para a capa. Sem nenhuma, a abertura fica só tipográfica. fotos: [{ o, w, h, daEmpresa }] na
 * ordem do site. Devolve o número (1 a n) ou 0.
 */
const FORMATO_DE_FOTO = [1.28, 1.6];
/**
 * A foto do Google publicada pela própria empresa com o formato de arte, não de foto: 16:9 ou mais larga (a arte de
 * divulgação, a capa de rede social, o banner) ou um tamanho exato de post ou de capa de rede social (1080 x 1080,
 * 1080 x 1350, 1200 x 628...). Ela fica fora do site inteiro (o mesmo caso da capa: a arte de divulgação com o nome, o
 * telefone e o CRO escritos). A foto de cliente fica: quem visita publica foto do lugar, não arte.
 */
const TAMANHOS_DE_ARTE = new Set(['1080x1080', '1080x1350', '1080x1920', '1200x628', '1200x630', '1080x566', '940x788', '1640x924', '1640x856', '820x312',
  '851x315', '1584x396', '1500x500', '1280x720', '1920x1080', '2560x1440', '1366x768', '1200x1200', '1024x1024', '1000x1000', '800x800', '500x500']);
const pareceArte = (f) => Boolean(f && f.daEmpresa && f.w && f.h) && (f.w / f.h >= 1.7 || TAMANHOS_DE_ARTE.has(`${f.w}x${f.h}`));
const formatoDeFoto = (f) => Boolean(f && f.w && f.h) && f.w / f.h >= FORMATO_DE_FOTO[0] && f.w / f.h <= FORMATO_DE_FOTO[1];
function capaPelaRegra(fotos) {
  const lista = Array.isArray(fotos) ? fotos : [];
  const passos = [(f) => formatoDeFoto(f) && f.w >= 1600, (f) => formatoDeFoto(f) && f.w >= 1200];
  for (const passo of passos) {
    const k = lista.findIndex(f => f && f.daEmpresa && passo(f));
    if (k >= 0) return k + 1;
  }
  return 0;
}

/**
 * Depois da IA (que não vê as fotos do Google): a capa pela regra fixa, todas as fotos na galeria (o lugar de cada uma
 * vem só do tamanho e da orientação) e o texto alternativo neutro ("Foto N de <empresa>"), sem descrever a foto. A
 * abertura sem foto que a IA escolheu fica; sem capa pela regra, a abertura fica tipográfica. fotos: as do site, na
 * ordem ([{ o, w, h, daEmpresa }]). Devolve o projeto novo (o de entrada não muda).
 */
function fotosNaRegra(projeto, lead, fotos) {
  if (!projeto || !projeto.direcao) return projeto;
  const d = projeto.direcao;
  const lista = Array.isArray(fotos) ? fotos : [];
  const nome = regras.nomeCurto(lead && lead.name);
  const capa = d.capa ? capaPelaRegra(lista) : 0;
  // (as da empresa com o formato de arte ficam fora: pareceArte)
  const direcao = { ...d, capa, fotos: lista.map((f, k) => ({ n: k + 1, uso: pareceArte(f) ? 'nao_usar' : 'galeria', alt: altNeutro(k + 1, nome) })) };
  if (!capa && direcao.abertura && direcao.abertura !== 'tipografica') direcao.abertura = 'tipografica';
  return { ...projeto, direcao };
}

/**
 * O bloco neutro no lugar de uma foto do Google (só na conferência do sistema e quando o limite do dia acabou): a
 * mesma proporção, um cinza com um ícone de foto. Nada do Google é pedido.
 */
function svgEspera(w, h) {
  const W = Math.max(1, Math.round(Number(w) || 1600));
  const H = Math.max(1, Math.round(Number(h) || 1067));
  const s = Math.round(Math.min(W, H) * 0.12);
  const x = Math.round((W - s) / 2);
  const y = Math.round((H - s * 0.8) / 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#8b9099"/><g fill="none" stroke="#c9ccd1" stroke-width="${Math.max(2, Math.round(s / 14))}" stroke-linejoin="round"><rect x="${x}" y="${y}" width="${s}" height="${Math.round(s * 0.8)}" rx="${Math.round(s / 8)}"/><circle cx="${x + s / 2}" cy="${y + s * 0.42}" r="${Math.round(s * 0.2)}"/></g></svg>`;
}

/** As fotos que um site usa (as guardadas: as do Google só com a posição e a orientação; as autorizadas, { real }). */
const doSite = (lead) => (lead && lead.previa && Array.isArray(lead.previa.fotos) ? lead.previa.fotos : []);
/** O site tem fotos do Google? (sem nenhuma, a página não consulta o Google) */
const temGoogle = (lead) => doSite(lead).some(f => !ehReal(f));

module.exports = {
  resolver, semFotos, hidratar, daLista, daEmpresa, svgEspera, doSite, temGoogle, orientacao, capaPelaRegra, FORMATO_DE_FOTO, formatoDeFoto, TAMANHOS_DE_ARTE, pareceArte, fotosNaRegra, altNeutro,
  ehReal, comFotosReais, REAL, LUZ_DESCONHECIDA, RESERVA, AUTOR_NA_CONFERENCIA
};
