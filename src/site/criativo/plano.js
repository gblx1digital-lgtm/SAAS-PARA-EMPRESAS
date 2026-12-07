/**
 * O plano de navegação dos nichos do motor novo que não têm a estrutura de hoje (a barbearia e a pizzaria):
 * a ordem das seções depois da primeira dobra e o desenho de cada uma, conferidos com o conteúdo da empresa. A
 * odontologia tem o plano dela (src/site/criativo/odontologia.js), preso à estrutura de hoje, com as mesmas regras.
 *
 * - FAMILIAS: as seções de todos os nichos (cada nicho tem os nomes dele: tratamentos na odontologia, serviços na
 *   barbearia, cardápio na pizzaria) e a família de desenhos do motor de cada uma (oferta, sobre, equipe...). Os
 *   planos de nichos diferentes se comparam pela família: o uso de cada desenho nos sites recentes e o site parecido.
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
  // pizzaria
  cardapio: 'oferta', como: 'processo', pedido: 'convite', faixa_pedido: 'faixa',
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
 *   convida(secao, desenho, f): a seção tem convite para agendar (a estimativa da correção dos convites longe),
 *   verbo: o que os convites pedem, nos textos da correção ('agendar' na barbearia; 'pedir' na pizzaria)
 * }. f: os fatos da empresa (o adaptador do nicho).
 */
function criar(t) {
  const { FAMILIA, APELIDOS = {}, NOME, nicho } = t;
  const verbo = t.verbo || 'agendar';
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
   * O índice para pôr uma seção no meio do trecho sem o que ela traz (foto ou convite), ou -1. tem(s): a seção da lista
   * tem; a primeira dobra conta como tendo (o trecho começa depois dela). O trecho precisa de 2 seções (a correção só
   * roda com o problema medido). alvo: as seções do trecho medido na página; ganha o trecho com mais delas e, no
   * empate, o mais longo.
   */
  function meioDoTrecho(lista, tem, alvo = []) {
    let melhor = null;
    let ini = -1;
    const nota = (a, b) => lista.slice(a, b).filter(s => alvo.includes(s.secao)).length * 100 + (b - a);
    for (let i = 0; i <= lista.length; i++) {
      const fim = i === lista.length || tem(lista[i]);
      if (!fim) { if (ini < 0) ini = i; continue; }
      if (ini >= 0 && i - ini >= 2 && (!melhor || nota(ini, i) > melhor.nota)) melhor = { ini, n: i - ini, nota: nota(ini, i) };
      ini = -1;
    }
    return melhor ? melhor.ini + Math.floor(melhor.n / 2) : -1;
  }
  // As seções do trecho medido (as restrições guardam a lista; true nas restrições sem ela)
  const alvoDe = (x) => (Array.isArray(x) ? x : []);

  /**
   * Sem o plano da IA, a ordem sai da jornada da direção, e duas empresas do nicho com a mesma direção sairiam com a
   * mesma ordem. Quando um site recente do nicho e da mesma direção já tem a ordem da jornada, duas seções vizinhas
   * trocam de lugar (depois das duas primeiras, que contam o começo da jornada, e antes do final): a troca que os sites
   * recentes usaram menos e, no empate, a que deixa menos seções seguidas sem foto e sem convite para agendar.
   * lista: o plano montado (o final por último); recentes: DNAs, do mais novo ao mais velho. Devolve null (fica a
   * jornada) ou { lista, troca }.
   */
  function variarOrdem(lista, dna, recentes, f) {
    const ordemDe = (l) => l.map(s => s.secao).filter(s => s !== 'rodape' && FAMILIA[s] !== 'faixa').join('>');
    const uso = (l) => {
      const k = ordemDe(l);
      return (recentes || []).slice(0, 20).reduce((s, r, i) => s + (r && r.nicho === nicho && r.direcao === dna.direcao && Array.isArray(r.plano) && ordemDe(r.plano) === k ? 0.9 ** i : 0), 0);
    };
    const base = uso(lista);
    if (!base) return null;
    const seguidas = (l, tem) => { let maior = 0; let n = 0; for (const s of l) { n = tem(s) ? 0 : n + 1; maior = Math.max(maior, n); } return maior; };
    const ritmo = (l) => seguidas(l, s => Boolean(t.temFoto && t.temFoto(s.secao, s.desenho, f))) + seguidas(l, s => Boolean(t.convida && t.convida(s.secao, s.desenho, f)));
    const fim = lista.findIndex(s => FAMILIA[s.secao] === 'final');
    const opcoes = [];
    for (let i = 2; i + 1 < (fim >= 0 ? fim : lista.length); i++) {
      const l = lista.slice();
      [l[i], l[i + 1]] = [l[i + 1], l[i]];
      opcoes.push({ l, i, u: uso(l), r: ritmo(l) });
    }
    const melhor = opcoes.sort((a, b) => a.u - b.u || a.r - b.r || a.i - b.i)[0];
    if (!melhor || melhor.u >= base) return null;
    return { lista: melhor.l, troca: `plano: ${NOME[lista[melhor.i].secao]} e ${NOME[lista[melhor.i + 1].secao]} trocaram de lugar (a ordem da jornada já está num site recente da mesma direção)` };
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
    // em relação às que o plano já tem. Sem plano, a ordem sai inteira da jornada (variada quando um site recente da
    // mesma direção já tem essa ordem).
    const daIA = lista.length;
    const ordem = jornada(dna.direcao);
    for (const secao of ordem) {
      if (!tem.has(secao) || vistos.has(secao)) continue;
      lista.splice(posicaoNaJornada(lista, secao, ordem), 0, { secao, desenho: reservaDesenho(secao, f, dna, op), tom: '' });
      vistos.add(secao);
    }
    // O final sempre por último
    const ultimo = () => { const i = lista.findIndex(s => FAMILIA[s.secao] === 'final'); if (i >= 0 && i !== lista.length - 1) lista.push(...lista.splice(i, 1)); };
    ultimo();
    if (!daIA) {
      const v = variarOrdem(lista, dna, op.recentes, f);
      if (v) { lista.splice(0, lista.length, ...v.lista); trocas.push(v.troca); }
    }
    // A correção automática: a faixa de agendamento no meio do trecho sem convite, o convite principal no meio dele e
    // uma seção com foto (e o final com foto) no meio do trecho sem foto
    const corpo = () => lista.filter(s => FAMILIA[s.secao] !== 'final');
    const convida = (s) => Boolean(t.convida && t.convida(s.secao, s.desenho, f));
    const temFoto = (s) => Boolean(t.temFoto && t.temFoto(s.secao, s.desenho, f));
    const faixa = Object.keys(FAMILIA).find(s => FAMILIA[s] === 'faixa');
    if (rest.faixa && faixa && !vistos.has(faixa) && opcionais[faixa] && opcionais[faixa](f)) {
      const meio = meioDoTrecho(corpo(), convida, alvoDe(rest.faixa));
      lista.splice(meio >= 0 ? meio : Math.ceil(corpo().length / 2), 0, { secao: faixa, desenho: 'convite', tom: '' });
      vistos.add(faixa);
      trocas.push(`plano: ${NOME[faixa]} entrou (convites para ${verbo} longe)`);
    }
    const apertar = rest.apertar || {};
    if (apertar.convite) {
      const convite = Object.keys(FAMILIA).find(s => FAMILIA[s] === 'convite');
      const i = lista.findIndex(s => s.secao === convite);
      const outros = corpo().filter(s => s.secao !== convite);
      const meio = meioDoTrecho(outros, convida, alvoDe(apertar.convite));
      if (i >= 0 && meio >= 0 && meio !== i) { mover(lista, i, meio); trocas.push(`plano: ${NOME[convite]} foi para o meio do trecho sem convite`); }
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
      // A seção que leva a foto para o meio do trecho: a galeria ou, sem ela, o Sobre com foto
      const galeria = Object.keys(FAMILIA).find(s => FAMILIA[s] === 'galeria');
      const sobre = Object.keys(FAMILIA).find(s => FAMILIA[s] === 'sobre');
      const leva = [galeria, sobre].find(x => lista.some(s => s.secao === x && temFoto(s)));
      const i = lista.findIndex(s => s.secao === leva);
      const outros = corpo().filter(s => s.secao !== leva);
      const meio = meioDoTrecho(outros, temFoto, alvoDe(apertar.foto));
      if (i >= 0 && meio >= 0 && meio !== i) { mover(lista, i, meio); trocas.push(`plano: ${NOME[leva]} foi para o meio do trecho sem foto`); }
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
   * problema traz a seção onde acontece pelo rótulo dela na página (data-arte: "secao:desenho"). A primeira dobra sem
   * botão na primeira tela sai (dobra: as primeiras dobras a evitar; o motor troca por outra da direção que cabe nas
   * fotos: motor.trocarDobra). Devolve null (nada a trocar) ou { restricoes: { evitar, faixa, apertar, dobra }, motivos }.
   */
  function correcoes(dna, problemas, anteriores = {}) {
    if (!dna || !Array.isArray(dna.plano)) return null;
    const evitar = new Set(anteriores.evitar || []);
    const apertar = { ...(anteriores.apertar || {}) };
    let faixa = anteriores.faixa || false;
    const dobra = [...(anteriores.dobra || [])];
    const antes = JSON.stringify({ e: [...evitar].sort(), a: apertar, faixa, d: dobra });
    const motivos = [];
    const atual = new Map(dna.plano.map(s => [s.secao, s.desenho]));
    // As seções do plano no trecho medido (pelos rótulos 'secao:desenho'), somadas às de outra largura
    const doTrecho = (secoes, antes = []) => [...new Set([...alvoDe(antes), ...secoes.map(r => String(r).split(':')[0]).filter(s => atual.has(s))])];
    const ja = { foto: Boolean(apertar.foto), faixa: Boolean(faixa), convite: Boolean(apertar.convite) };
    const faixaNoPlano = dna.plano.some(s => FAMILIA[s.secao] === 'faixa');
    const secaoDaFaixa = Object.keys(FAMILIA).find(s => FAMILIA[s] === 'faixa');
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
        if (ja.foto) continue;
        if (!apertar.foto) motivos.push(`trecho sem foto de ${String(p.valor).replace('.', ',')} telas ${onde}: uma seção com foto no meio`);
        apertar.foto = doTrecho(secoes, apertar.foto);
      } else if (p.tipo === 'convites') {
        if (!ja.faixa && !faixaNoPlano) {
          if (!faixa) motivos.push(`${NOME[secaoDaFaixa]} entra (convites para ${verbo} longe ${onde})`);
          faixa = doTrecho(secoes, faixa);
        } else if (!ja.convite) {
          if (!apertar.convite) motivos.push(`convites para ${verbo} longe ${onde}: o convite vai para o meio`);
          apertar.convite = doTrecho(secoes, apertar.convite);
        }
      } else if (p.tipo === 'dobra' && dna.primeira_dobra && !dobra.includes(dna.primeira_dobra)) {
        dobra.push(dna.primeira_dobra);
        motivos.push(`primeira dobra ${dna.primeira_dobra} sai (sem botão de ${verbo} na primeira tela ${onde})`);
      }
    }
    const depois = JSON.stringify({ e: [...evitar].sort(), a: apertar, faixa, d: dobra });
    if (depois === antes) return null;
    return { restricoes: { evitar: [...evitar], faixa, apertar, ...(dobra.length ? { dobra } : {}) }, motivos };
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
