/**
 * O plano de navegação dos nichos do motor novo que não têm a estrutura de hoje (a barbearia; a pizzaria em seguida):
 * a ordem das seções depois da primeira dobra e o desenho de cada uma, conferidos com o conteúdo da empresa. A
 * odontologia tem o plano dela (src/site/criativo/odontologia.js), preso à estrutura de hoje, com as mesmas regras.
 *
 * - FAMILIAS: as seções de todos os nichos (cada nicho tem os nomes dele: tratamentos na odontologia, serviços na
 *   barbearia) e a família de desenhos do motor de cada uma (oferta, sobre, equipe...). Os planos de nichos diferentes
 *   se comparam pela família: o uso de cada desenho nos sites recentes e o site parecido.
 * - criar(t): as funções do plano de um nicho. O plano da IA é conferido: seção sem conteúdo sai, desenho que não cabe
 *   vira a reserva (a direção prefere, os sites recentes usaram menos), as seções que a empresa tem e o plano não citou
 *   entram pela jornada da direção, o final fica por último e o rodapé depois dele.
 * - A correção automática pelas medições no navegador (src/site/qa-odontologia.js: espaço vazio, laterais vazias, foto
 *   esticada, trecho longo sem foto e convites para agendar longe) vira restrições do plano: o desenho que deu problema
 *   sai, a faixa de agendamento entra, o convite e a galeria vão para o meio do trecho sem eles e o final ganha foto.
 */
const F = require('./familias');
const D = require('./dna');

// A família de desenhos de cada seção, em todos os nichos
const FAMILIAS = {
  // odontologia
  tratamentos: 'oferta', clinica: 'sobre', momentos: 'processo', estrutura: 'galeria',
  // barbearia
  servicos: 'oferta', sobre: 'sobre', galeria: 'galeria',
  // comuns
  equipe: 'equipe', agende: 'convite', faixa_agenda: 'faixa', duvidas: 'duvidas', localizacao: 'local', final: 'final', rodape: 'rodape'
};
/** A família de desenhos de uma seção de qualquer nicho (a seção desconhecida conta como ela mesma). */
const familiaDe = (secao) => FAMILIAS[secao] || secao;

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const chaveDe = (s) => semAcento(s).replace(/[\s-]+/g, '_');

/**
 * Quantas vezes o desenho da família apareceu nos planos recentes (os mais novos pesam mais; outro nicho, a metade).
 * recentes: DNAs, do mais novo ao mais velho.
 */
function usoNaFamilia(fam, desenho, recentes = [], nicho = '') {
  return recentes.slice(0, 20).reduce((s, r, i) => {
    const igual = (r.plano || []).some(x => familiaDe(x.secao) === fam && x.desenho === desenho);
    return s + (igual ? 0.9 ** i * (r.nicho === nicho ? 1 : 0.5) : 0);
  }, 0);
}

/**
 * O plano de um nicho. t: {
 *   nicho, empresa ('a barbearia': o texto das trocas), FAMILIA ({ secao: família }, sem o rodapé), APELIDOS (outros nomes
 *   que a IA usa), NOME (o nome de cada seção nas trocas),
 *   presentes(f): as seções que a empresa tem (Set; sem as opcionais),
 *   opcionais: { secao: (f) => cabe } (as que só entram quando o plano pede ou a correção põe: a faixa de agendamento),
 *   motivoNaoCabe(secao, desenho, f): '' (cabe) ou o motivo,
 *   temFoto(secao, desenho, f): a seção mostra foto (a estimativa da correção do trecho sem foto),
 *   convida(secao, desenho, f): a seção tem convite para agendar (a estimativa da correção dos convites longe)
 * }. f: os fatos da empresa (o adaptador do nicho).
 */
function criar(t) {
  const { FAMILIA, APELIDOS = {}, NOME, nicho } = t;
  const opcionais = t.opcionais || {};
  // A seção do nicho de cada família (para ler a jornada das direções: familias.js NARRATIVA)
  const SECAO_DA_FAMILIA = Object.fromEntries(Object.entries(FAMILIA).filter(([s]) => !opcionais[s]).map(([secao, fam]) => [fam, secao]));

  /** Os desenhos que a seção aceita. */
  function desenhosDe(secao) {
    if (FAMILIA[secao] === 'faixa') return ['convite'];
    if (FAMILIA[secao] === 'convite') return F.DESENHOS.convite.filter(d => d !== 'faixa');
    if (secao === 'rodape') return F.DESENHOS.rodape;
    return F.DESENHOS[FAMILIA[secao]] || [];
  }

  /** A jornada da direção com os nomes das seções do nicho (sem as opcionais). */
  function jornada(direcao) {
    const n = F.NARRATIVA[direcao] || F.NARRATIVA.moderna;
    return n.ordem.map(fam => SECAO_DA_FAMILIA[fam]).filter(Boolean);
  }

  /**
   * Onde a seção entra na lista: o ponto com menos seções fora da ordem da jornada (as que ficariam antes dela e na
   * jornada vêm depois, e o contrário); no empate, o mais perto da posição dela na jornada.
   */
  function posicaoNaJornada(lista, secao, ordem) {
    const k = ordem.indexOf(secao);
    const alvo = Math.round((k / Math.max(1, ordem.length - 1)) * lista.length);
    let melhor = 0;
    let menor = Infinity;
    for (let i = 0; i <= lista.length; i++) {
      let fora = 0;
      lista.forEach((s, j) => {
        const p = ordem.indexOf(s.secao);
        if (p >= 0 && ((j < i && p > k) || (j >= i && p < k))) fora++;
      });
      if (fora < menor || (fora === menor && Math.abs(i - alvo) < Math.abs(melhor - alvo))) { menor = fora; melhor = i; }
    }
    return melhor;
  }

  const evitados = (ctx) => new Set(((ctx && ctx.restricoes) || {}).evitar || []);
  /** O desenho cabe no conteúdo da empresa (e a correção automática não o tirou)? */
  const cabeDesenho = (secao, desenho, f, evitar = new Set()) => desenhosDe(secao).includes(desenho) && !t.motivoNaoCabe(secao, desenho, f) && !evitar.has(`${secao}:${desenho}`);

  /** Quantas vezes o desenho da seção apareceu nos planos recentes (de todos os nichos, pela família). */
  const usoNoPlano = (secao, desenho, recentes = []) => usoNaFamilia(familiaDe(secao), desenho, recentes, nicho);

  /**
   * O desenho de reserva da seção: entre os que a direção prefere e a empresa comporta, o menos usado nos sites
   * recentes (empate: a ordem da direção, girada pela empresa); sem nenhum, o primeiro que cabe.
   * op: { recentes, chave, evitar (Set 'secao:desenho'), preferir (desenhos, na ordem) }.
   */
  function reservaDesenho(secao, f, dna, { recentes = [], chave = '', evitar = new Set(), preferir = [] } = {}, fora = []) {
    const fam = secao === 'rodape' ? 'rodape' : FAMILIA[secao];
    const cabe = (d) => secao === 'rodape' || cabeDesenho(secao, d, f, evitar);
    const todas = desenhosDe(secao).filter(d => !fora.includes(d) && cabe(d));
    if (!todas.length) return desenhosDe(secao).find(cabe) || desenhosDe(secao).find(d => secao === 'rodape' || !t.motivoNaoCabe(secao, d, f)) || desenhosDe(secao)[0];
    const pedidos = preferir.filter(d => todas.includes(d));
    if (pedidos.length) return pedidos[0];
    const pref = ((F.PREFERE[dna.direcao] || {})[fam] || []).filter(d => todas.includes(d));
    const base = pref.length ? pref : todas;
    const giro = D.hash(`${chave}|${secao}`) % base.length;
    return base.map((d, i) => ({ d, u: usoNoPlano(secao, d, recentes), o: (i - giro + base.length) % base.length + i * 0.01 }))
      .sort((a, b) => a.u - b.u || a.o - b.o)[0].d;
  }

  /**
   * O índice para pôr uma seção no meio do trecho mais longo sem o que ela traz (foto ou convite), ou -1. tem(s): a
   * seção da lista tem; a primeira dobra conta como tendo (o trecho começa depois dela). O trecho precisa de 3 seções.
   */
  function meioDoTrecho(lista, tem) {
    let melhor = null;
    let ini = -1;
    for (let i = 0; i <= lista.length; i++) {
      const fim = i === lista.length || tem(lista[i]);
      if (!fim) { if (ini < 0) ini = i; continue; }
      if (ini >= 0 && (!melhor || i - ini > melhor.n)) melhor = { ini, n: i - ini };
      ini = -1;
    }
    return melhor && melhor.n >= 3 ? melhor.ini + Math.floor(melhor.n / 2) : -1;
  }
  /** Leva a seção da posição de para o índice para (contado na lista sem ela). */
  const mover = (lista, de, para) => { const [s] = lista.splice(de, 1); lista.splice(Math.max(0, Math.min(lista.length, para)), 0, s); };

  /**
   * O plano conferido. bruto: o plano da IA ([{ secao, desenho, tom }]); dna: o DNA em montagem (a direção); ctx:
   * { fatos, recentes (DNAs), chave, restricoes (as da correção automática: { evitar, faixa, apertar: { foto, convite } }) }.
   * Seções inválidas ou repetidas saem; sem conteúdo, saem; desenho que não cabe vira a reserva; as que a empresa tem e
   * o plano não citou entram pela jornada da direção (sem plano, a ordem inteira é a da jornada); o final fica por último
   * e o rodapé depois dele. Devolve { plano, trocas }.
   */
  function normalizarPlano(bruto, dna, ctx = {}) {
    const f = ctx.fatos || {};
    const rest = ctx.restricoes || {};
    const evitar = evitados(ctx);
    const op = { recentes: ctx.recentes || [], chave: ctx.chave || '', evitar };
    const tem = t.presentes(f);
    const trocas = [];
    const vistos = new Set();
    const lista = [];
    let rodape = '';
    for (const s of Array.isArray(bruto) ? bruto.slice(0, 16) : []) {
      let secao = chaveDe(s && s.secao);
      if (Object.prototype.hasOwnProperty.call(APELIDOS, secao)) secao = APELIDOS[secao];
      const pedido = chaveDe(s && s.desenho);
      if (secao === 'rodape') {
        if (desenhosDe('rodape').includes(pedido)) rodape = pedido;
        continue;
      }
      if (!FAMILIA[secao] || vistos.has(secao)) continue;
      vistos.add(secao);
      const existe = opcionais[secao] ? opcionais[secao](f) : tem.has(secao);
      if (!existe) { trocas.push(`plano: ${NOME[secao]} saiu (${t.empresa} não tem conteúdo para ela)`); continue; }
      let desenho = pedido;
      if (!cabeDesenho(secao, desenho, f, evitar)) {
        const novo = reservaDesenho(secao, f, dna, op);
        if (desenho) {
          const motivo = !desenhosDe(secao).includes(desenho) ? 'desenho desconhecido' : t.motivoNaoCabe(secao, desenho, f) || 'a correção pelas medições tirou';
          trocas.push(`plano: ${NOME[secao]} ${desenho} → ${novo} (${motivo})`);
        }
        desenho = novo;
      }
      lista.push({ secao, desenho, tom: D.TONS.includes(s && s.tom) ? s.tom : '' });
    }
    // As seções que a empresa tem e o plano não citou: pela jornada da direção, no ponto que menos contraria a jornada
    // em relação às que o plano já tem. Sem plano, a ordem sai inteira da jornada.
    const ordem = jornada(dna.direcao);
    for (const secao of ordem) {
      if (!tem.has(secao) || vistos.has(secao)) continue;
      lista.splice(posicaoNaJornada(lista, secao, ordem), 0, { secao, desenho: reservaDesenho(secao, f, dna, op), tom: '' });
      vistos.add(secao);
    }
    // O final sempre por último
    const ultimo = () => { const i = lista.findIndex(s => FAMILIA[s.secao] === 'final'); if (i >= 0 && i !== lista.length - 1) lista.push(...lista.splice(i, 1)); };
    ultimo();
    // A correção automática: a faixa de agendamento no meio do trecho sem convite, o convite principal no meio dele e
    // uma seção com foto (e o final com foto) no meio do trecho sem foto
    const corpo = () => lista.filter(s => FAMILIA[s.secao] !== 'final');
    const convida = (s) => Boolean(t.convida && t.convida(s.secao, s.desenho, f));
    const temFoto = (s) => Boolean(t.temFoto && t.temFoto(s.secao, s.desenho, f));
    const faixa = Object.keys(FAMILIA).find(s => FAMILIA[s] === 'faixa');
    if (rest.faixa && faixa && !vistos.has(faixa) && opcionais[faixa] && opcionais[faixa](f)) {
      const meio = meioDoTrecho(corpo(), convida);
      lista.splice(meio >= 0 ? meio : Math.ceil(corpo().length / 2), 0, { secao: faixa, desenho: 'convite', tom: '' });
      vistos.add(faixa);
      trocas.push(`plano: ${NOME[faixa]} entrou (convites para agendar longe)`);
    }
    const apertar = rest.apertar || {};
    if (apertar.convite) {
      const convite = Object.keys(FAMILIA).find(s => FAMILIA[s] === 'convite');
      const i = lista.findIndex(s => s.secao === convite);
      const outros = corpo().filter(s => s.secao !== convite);
      const meio = meioDoTrecho(outros, convida);
      if (i >= 0 && meio >= 0) { mover(lista, i, meio); trocas.push(`plano: ${NOME[convite]} foi para o meio do trecho sem convite`); }
    }
    if (apertar.foto) {
      const fin = lista.find(s => FAMILIA[s.secao] === 'final');
      if (fin && !temFoto(fin)) {
        const comFoto = desenhosDe(fin.secao).filter(d => cabeDesenho(fin.secao, d, f, evitar) && temFoto({ secao: fin.secao, desenho: d }));
        if (comFoto.length) {
          const novo = reservaDesenho(fin.secao, f, dna, { ...op, preferir: [...((F.PREFERE[dna.direcao] || {}).final || []), ...comFoto].filter(d => comFoto.includes(d)) });
          if (novo !== fin.desenho) { trocas.push(`plano: ${NOME[fin.secao]} ${fin.desenho} → ${novo} (trecho sem foto)`); fin.desenho = novo; }
        }
      }
      const galeria = Object.keys(FAMILIA).find(s => FAMILIA[s] === 'galeria');
      const i = lista.findIndex(s => s.secao === galeria);
      const outros = corpo().filter(s => s.secao !== galeria);
      const meio = meioDoTrecho(outros, temFoto);
      if (i >= 0 && meio >= 0) { mover(lista, i, meio); trocas.push(`plano: ${NOME[galeria]} foi para o meio do trecho sem foto`); }
    }
    ultimo();
    return { plano: [...lista, { secao: 'rodape', desenho: rodape || reservaDesenho('rodape', f, dna, op), tom: '' }], trocas };
  }

  /** Troca o desenho das seções iguais às do site parecido (pela família; dentro do que a empresa comporta). */
  function variarPlano(dna, { parecido = null, recentes = [], ctx = {} } = {}) {
    const f = ctx.fatos || {};
    const deles = new Map(((parecido && parecido.plano) || []).map(s => [familiaDe(s.secao), s.desenho]));
    const trocas = [];
    const plano = (dna.plano || []).map((s) => {
      if (FAMILIA[s.secao] === 'faixa' || deles.get(familiaDe(s.secao)) !== s.desenho) return s;
      const novo = reservaDesenho(s.secao, f, dna, { recentes, chave: ctx.chave || '' }, [s.desenho]);
      if (novo === s.desenho) return s;
      trocas.push(`plano: ${NOME[s.secao] || s.secao} ${s.desenho} → ${novo} (igual ao site parecido)`);
      return { ...s, desenho: novo };
    });
    return { plano, trocas };
  }

  /**
   * As restrições da correção automática pelas medições (src/site/qa-odontologia.js), somadas às anteriores. Cada
   * problema traz a seção onde acontece pelo rótulo dela na página (data-arte: "secao:desenho"). Devolve null (nada a
   * trocar) ou { restricoes: { evitar, faixa, apertar }, motivos }.
   */
  function correcoes(dna, problemas, anteriores = {}) {
    if (!dna || !Array.isArray(dna.plano)) return null;
    const evitar = new Set(anteriores.evitar || []);
    const apertar = { ...(anteriores.apertar || {}) };
    let faixa = Boolean(anteriores.faixa);
    const antes = JSON.stringify({ e: [...evitar].sort(), a: apertar, faixa });
    const motivos = [];
    const atual = new Map(dna.plano.map(s => [s.secao, s.desenho]));
    const faixaNoPlano = dna.plano.some(s => FAMILIA[s.secao] === 'faixa');
    // A seção da página que o plano pode trocar (o rótulo 'secao:desenho' de uma seção com outro desenho possível)
    const trocavel = (rotulo) => {
      const [secao, desenho] = String(rotulo || '').split(':');
      if (!FAMILIA[secao] || FAMILIA[secao] === 'faixa' || atual.get(secao) !== desenho || desenhosDe(secao).length < 2) return null;
      return `${secao}:${desenho}`;
    };
    const tirar = (chave, motivo) => {
      if (!chave || evitar.has(chave)) return;
      evitar.add(chave);
      const [secao, desenho] = chave.split(':');
      motivos.push(`${NOME[secao]} ${desenho} sai (${motivo})`);
    };
    for (const p of problemas || []) {
      const onde = p.largura < 700 ? 'no celular' : 'no computador';
      const secoes = (p.secoes && p.secoes.length ? p.secoes : [p.secao]).filter(Boolean);
      if (p.tipo === 'vazio' || p.tipo === 'lateral') tirar(secoes.map(trocavel).find(Boolean), `${p.tipo === 'vazio' ? 'espaço vazio' : 'laterais vazias'} de ${p.valor} px ${onde}`);
      else if (p.tipo === 'esticada') tirar(trocavel(secoes[0]), `foto esticada ${onde}`);
      else if (p.tipo === 'sem_foto') {
        if (!apertar.foto) { apertar.foto = true; motivos.push(`trecho sem foto de ${String(p.valor).replace('.', ',')} telas ${onde}: uma seção com foto no meio`); }
      } else if (p.tipo === 'convites') {
        if (!faixa && !faixaNoPlano) { faixa = true; motivos.push(`faixa de agendamento entra (convites para agendar longe ${onde})`); }
        else if (!apertar.convite) { apertar.convite = true; motivos.push(`convites para agendar longe ${onde}: o convite vai para o meio`); }
      }
    }
    const depois = JSON.stringify({ e: [...evitar].sort(), a: apertar, faixa });
    if (depois === antes) return null;
    return { restricoes: { evitar: [...evitar], faixa, apertar }, motivos };
  }

  /** O que mudou de um plano para o outro (o histórico da correção automática). */
  function diferencas(a, b) {
    if (!a || !b) return [];
    const lista = [];
    const desenhoEm = (dna, secao) => ((dna.plano || []).find(s => s.secao === secao) || {}).desenho || '';
    for (const s of b.plano || []) {
      const x = desenhoEm(a, s.secao);
      if (x && x !== s.desenho) lista.push(`${NOME[s.secao]}: ${x} → ${s.desenho}`);
      if (!x && s.secao !== 'rodape') lista.push(`${NOME[s.secao]} entrou`);
    }
    for (const s of a.plano || []) if (s.secao !== 'rodape' && !desenhoEm(b, s.secao)) lista.push(`${NOME[s.secao]} saiu`);
    const ordem = (dna) => (dna.plano || []).map(s => s.secao).filter(s => FAMILIA[s] !== 'faixa' && s !== 'rodape');
    if (ordem(a).join('>') !== ordem(b).join('>')) lista.push(`ordem: ${ordem(b).map(s => NOME[s]).join(' > ')}`);
    if (a.primeira_dobra !== b.primeira_dobra) lista.push(`primeira dobra: ${a.primeira_dobra} → ${b.primeira_dobra}`);
    return lista;
  }

  return { FAMILIA, NOME, desenhosDe, jornada, cabeDesenho, usoNoPlano, reservaDesenho, normalizarPlano, variarPlano, correcoes, diferencas };
}

module.exports = { FAMILIAS, familiaDe, usoNaFamilia, criar };
