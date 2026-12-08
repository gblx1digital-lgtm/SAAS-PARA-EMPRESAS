/**
 * As fotos do Google de cada site, ao vivo (src/fotos-google.js). O site guarda só a posição de cada foto na lista do
 * Google e a orientação: previa.fotos = [{ i, o }] (o: h deitada, v em pé, q quase quadrada). A cada visita, a lista é
 * pedida de novo e cada foto é achada pela posição; se a lista mudou, pela orientação, entre as que sobraram. A foto
 * que não aparece mais sai da página (as outras são renumeradas), e a página nunca mostra imagem quebrada.
 *
 * Os dados ao vivo (tamanho, autores, link para denunciar) entram numa cópia da empresa só para montar a página:
 * nada volta para o disco.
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

/** A foto foi publicada pela própria empresa? (o nome de um dos autores é o nome da empresa) */
function daEmpresa(foto, lead) {
  const nomes = [regras.semAcento(lead && lead.name), regras.semAcento(regras.nomeCurto(lead && lead.name))].filter(Boolean);
  return (foto && foto.autores ? foto.autores : []).some(a => a.nome && nomes.includes(regras.semAcento(a.nome)));
}

/**
 * Para cada foto do site (na ordem de previa.fotos), a posição dela na lista ao vivo (ou -1, indisponível):
 * primeiro a mesma posição com a mesma orientação; depois, a primeira que sobrou com a mesma orientação.
 */
function resolver(doSite, vivas) {
  const usadas = new Set();
  const mapa = (doSite || []).map(() => -1);
  (doSite || []).forEach((f, k) => {
    const g = vivas[f && f.i];
    if (g && !usadas.has(f.i) && (!oDe(f) || oDe(f) === g.o)) { mapa[k] = f.i; usadas.add(f.i); }
  });
  (doSite || []).forEach((f, k) => {
    if (mapa[k] >= 0) return;
    const j = vivas.findIndex((g, x) => !usadas.has(x) && (!oDe(f) || oDe(f) === g.o));
    if (j >= 0) { mapa[k] = j; usadas.add(j); }
  });
  return mapa;
}

/**
 * Tira fotos do site (quais: 'todas' ou as posições em previa.fotos) e renumera: previa.fotos, direcao.fotos (n) e a
 * capa. Sem a capa, a próxima foto boa vira a capa; sem nenhuma, a abertura fica tipográfica. Devolve uma cópia.
 */
function semFotos(lead, quais = 'todas') {
  const pv = lead && lead.previa;
  if (!pv || !Array.isArray(pv.fotos) || !pv.fotos.length) return lead;
  const total = pv.fotos.length;
  const sair = new Set(quais === 'todas' ? pv.fotos.map((_, k) => k) : (quais || []).filter(k => Number.isInteger(k) && k >= 0 && k < total));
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
      capa = boas.find(n => oDe(fotos[n - 1]) === 'h') || boas[0] || 0;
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
 * conferência vê o mesmo desenho; as fotos dela são blocos neutros).
 * Devolve { lead, mapa }: mapa[k] = a posição na lista do Google da foto k da página (depois de renumerar).
 */
function hidratar(lead, lista, { conferencia = false } = {}) {
  const pv = lead && lead.previa;
  const doSite = pv && Array.isArray(pv.fotos) ? pv.fotos : [];
  if (!doSite.length) return { lead, mapa: [] };
  const vivas = lista && Array.isArray(lista.fotos) ? lista.fotos : null;
  if (!vivas) {
    if (!conferencia) return { lead: semFotos(lead, 'todas'), mapa: [] };
    const fotos = doSite.map((f) => {
      const [w, h] = f.w > 0 && f.h > 0 ? [f.w, f.h] : RESERVA[oDe(f) || 'h'];
      return { ...f, w, h, autor: AUTOR_NA_CONFERENCIA, ...(f.luz == null ? { luz: LUZ_DESCONHECIDA } : {}) };
    });
    return { lead: { ...lead, previa: { ...pv, fotos } }, mapa: fotos.map(() => -1) };
  }
  const mapa = resolver(doSite, vivas);
  const fotos = doSite.map((f, k) => {
    const g = vivas[mapa[k]];
    if (!g) return f;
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
  const fora = mapa.map((j, k) => (j < 0 ? k : -1)).filter(k => k >= 0);
  const copia = { ...lead, previa: { ...pv, fotos } };
  return { lead: fora.length ? semFotos(copia, fora) : copia, mapa: mapa.filter(j => j >= 0) };
}

/**
 * As fotos da lista ao vivo, para escolher as de um site novo, só com o que a escolha usa (nada do Google além do
 * tamanho): [{ j, w, h, o, daEmpresa }].
 */
function daLista(lista, lead) {
  return (lista && Array.isArray(lista.fotos) ? lista.fotos : []).map((g, j) => ({ j, w: g.w, h: g.h, o: g.o, daEmpresa: daEmpresa(g, lead) }));
}

/**
 * A capa pela regra fixa (a IA não vê as fotos do Google): a primeira foto publicada pela própria empresa, deitada e com
 * 1200 px ou mais de largura; depois, deitada com 1000 px ou mais; depois, quase quadrada com 1200 px ou mais. Foto de
 * cliente nunca vai para a capa. fotos: [{ o, w, h, daEmpresa }] na ordem do site. Devolve o número (1 a n) ou 0.
 */
function capaPelaRegra(fotos) {
  const lista = Array.isArray(fotos) ? fotos : [];
  const passos = [(f) => f.o === 'h' && f.w >= 1200, (f) => f.o === 'h' && f.w >= 1000, (f) => f.o === 'q' && f.w >= 1200];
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
  const direcao = { ...d, capa, fotos: lista.map((_, k) => ({ n: k + 1, uso: 'galeria', alt: altNeutro(k + 1, nome) })) };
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

/** As fotos do Google que um site usa (as guardadas, só posição e orientação). */
const doSite = (lead) => (lead && lead.previa && Array.isArray(lead.previa.fotos) ? lead.previa.fotos : []);

module.exports = {
  resolver, semFotos, hidratar, daLista, daEmpresa, svgEspera, doSite, orientacao, capaPelaRegra, fotosNaRegra, altNeutro,
  LUZ_DESCONHECIDA, RESERVA, AUTOR_NA_CONFERENCIA
};
