/**
 * Odontologia no motor novo (projetos com projeto.criativo): o plano de navegação da clínica, a ligação com a
 * estrutura própria de hoje e a página.
 *
 * - PLANO: as seções da clínica com os nomes da estrutura de hoje (tratamentos, clinica, momentos, equipe, estrutura,
 *   agende, faixa_agenda, duvidas, localizacao, final) e, em cada uma, um desenho da família do motor (oferta, sobre,
 *   processo...). O conteúdo decide o que cabe: abas pedem 5 tratamentos em 2 áreas, a faixa da clínica pede uma foto
 *   deitada, a equipe só existe com profissionais...
 * - ESTRUTURA: a estrutura própria de hoje (projeto.arte, src/site/odontologia-estrutura.js) continua guardando a ordem
 *   e o módulo de cada seção, porque as fotos (Google, banco ilustrativo e autorizadas), a correção automática pelas
 *   medições e o robô dependem dela. O plano vira o pedido da estrutura (cada desenho tem o módulo de hoje mais
 *   próximo) e, depois da montagem, o plano segue a estrutura: um módulo trocado (sem a foto de que precisava) troca o
 *   desenho por um que combina com o novo módulo.
 * - PÁGINA: o conteúdo de sempre da odontologia (tratamentos com "Conhecer" e o aviso do CFO, selos nas imagens
 *   ilustrativas, etiquetas "exemplo", profissional e equipe sem foto inventada, CRO e responsável técnico no oficial,
 *   próximos horários só na demonstração) nas peças do motor novo (src/site/criativo/componentes.js).
 */
const P = require('../pagina');
const pj = require('../projeto');
const od = require('../odontologia');
const bb = require('../barbearia');
const T = require('../odontologia-tratamentos');
const TX = require('../odontologia-textos');
const il = require('../ilustrativas');
const M = require('../../agenda/motor');
const F = require('./familias');
const D = require('./dna');
const fontes = require('./fontes');
const C = require('./componentes');
const AR = require('./arte');
const TK = require('./tokens');
const BB = require('./barbearia');
const CM = require('./comum');

const I = od.interno;
const { esc } = P;
const { icone } = T;
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const chaveDe = (s) => semAcento(s).replace(/[\s-]+/g, '_');

// ─── As seções da clínica ─────────────────────────────────────────────────────
// Seção (nome da estrutura de hoje) → a família de desenhos do motor
const FAMILIA = {
  tratamentos: 'oferta', clinica: 'sobre', momentos: 'processo', equipe: 'equipe', estrutura: 'galeria', agende: 'convite',
  faixa_agenda: 'faixa', duvidas: 'duvidas', localizacao: 'local', final: 'final'
};
const APELIDOS = {
  oferta: 'tratamentos', catalogo: 'tratamentos', servicos: 'tratamentos', sobre: 'clinica', consultorio: 'clinica',
  processo: 'momentos', como_funciona: 'momentos', experiencia: 'momentos', para_cada_momento: 'momentos', profissionais: 'equipe',
  galeria: 'estrutura', fotos: 'estrutura', convite: 'agende', agendamento: 'agende', faixa: 'faixa_agenda', perguntas: 'duvidas',
  faq: 'duvidas', local: 'localizacao', contato: 'localizacao', mapa: 'localizacao', chamada_final: 'final'
};
const NOME = {
  tratamentos: 'tratamentos', clinica: 'clínica', momentos: '"Para cada momento"', equipe: 'equipe', estrutura: 'estrutura',
  agende: 'agendamento', faixa_agenda: 'faixa de agendamento', duvidas: 'dúvidas', localizacao: 'localização', final: 'final', rodape: 'rodapé'
};
// A ordem de sempre da estrutura de hoje (referência; o plano do motor novo segue a jornada da direção)
const CANONICA = ['tratamentos', 'clinica', 'momentos', 'equipe', 'estrutura', 'agende', 'faixa_agenda', 'duvidas', 'localizacao', 'final'];
// A família de cada seção → a seção da clínica (para ler a jornada das direções: familias.js NARRATIVA)
const SECAO_DA_FAMILIA = Object.fromEntries(Object.entries(FAMILIA).map(([secao, fam]) => [fam, secao]));
/** A jornada da direção com os nomes das seções da clínica (sem a faixa de agendamento, que é opcional). */
function jornada(direcao) {
  const n = F.NARRATIVA[direcao] || F.NARRATIVA.moderna;
  return n.ordem.map(fam => SECAO_DA_FAMILIA[fam]).filter(Boolean);
}
/**
 * Onde a seção entra na lista: o ponto com menos seções fora da ordem da jornada (as que ficariam antes dela e na
 * jornada vêm depois, e o contrário); no empate, o mais perto da posição dela na jornada. As seções fora da jornada
 * (a faixa de agendamento) não contam.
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

// Desenho do motor → o módulo da estrutura de hoje mais próximo (as fotos e a correção automática seguem o módulo)
const LEGADO = {
  tratamentos: { lista: 'lista', cartoes: 'cartoes', destaque: 'destaque', abas: 'abas', carrossel: 'carrossel', mosaico: 'cartoes', tabela: 'lista', indice: 'lista' },
  clinica: { lado: 'lado', faixa: 'faixa', manifesto: 'manifesto', colagem: 'lado', valores: 'manifesto', tipografico: 'manifesto' },
  momentos: { numerado: 'lista', linha_tempo: 'lista', cartoes: 'cartoes', faixa: 'cartoes' },
  equipe: { placas: 'placas', retratos: 'placas', lista: 'placas', horizontais: 'placas' },
  estrutura: { mosaico: 'galeria', carrossel: 'galeria', tira: 'galeria', grade: 'galeria' },
  agende: { destaque: 'destaque', cartao: 'destaque', dividido: 'destaque', tipografico: 'destaque' },
  faixa_agenda: { convite: 'faixa' },
  duvidas: { acordeao: 'acordeao', colunas: 'acordeao', indice: 'acordeao', cartoes: 'acordeao' },
  localizacao: { cartao: 'mapa', ponta: 'mapa', dividido: 'mapa', compacta: 'mapa' },
  // Os finais sem foto pedem a cor (a estrutura de hoje aceita 'cor' no lugar da foto)
  final: { foto: 'foto', dividido: 'dividido', cartao: 'cartao', tipografico: 'cor', faixa_cor: 'cor' }
};
const SEM_FOTO_FINAL = ['tipografico', 'faixa_cor'];
// Os desenhos mais próximos de cada um, em ordem (quando a montagem precisa trocar o módulo, por foto ou porque o
// conteúdo não comporta, fica o que mais se parece com o pedido: a lista numerada vira a faixa de passos, não cartões)
const PERTO = {
  oferta: {
    lista: ['tabela', 'indice', 'destaque', 'abas', 'cartoes', 'mosaico', 'carrossel'],
    tabela: ['lista', 'indice', 'destaque', 'abas', 'cartoes', 'mosaico', 'carrossel'],
    indice: ['lista', 'tabela', 'destaque', 'mosaico', 'cartoes', 'abas', 'carrossel'],
    cartoes: ['mosaico', 'carrossel', 'destaque', 'abas', 'lista', 'indice', 'tabela'],
    destaque: ['mosaico', 'cartoes', 'indice', 'lista', 'abas', 'carrossel', 'tabela'],
    abas: ['tabela', 'cartoes', 'destaque', 'lista', 'mosaico', 'carrossel', 'indice'],
    carrossel: ['cartoes', 'mosaico', 'destaque', 'abas', 'lista', 'indice', 'tabela'],
    mosaico: ['cartoes', 'destaque', 'carrossel', 'abas', 'indice', 'lista', 'tabela']
  },
  sobre: {
    lado: ['colagem', 'faixa', 'valores', 'manifesto', 'tipografico'],
    faixa: ['lado', 'colagem', 'manifesto', 'valores', 'tipografico'],
    manifesto: ['tipografico', 'valores', 'lado', 'colagem', 'faixa'],
    colagem: ['lado', 'faixa', 'manifesto', 'valores', 'tipografico'],
    valores: ['manifesto', 'tipografico', 'lado', 'colagem', 'faixa'],
    tipografico: ['manifesto', 'valores', 'lado', 'colagem', 'faixa']
  },
  processo: {
    numerado: ['linha_tempo', 'faixa', 'cartoes'],
    linha_tempo: ['numerado', 'faixa', 'cartoes'],
    cartoes: ['faixa', 'numerado', 'linha_tempo'],
    faixa: ['cartoes', 'linha_tempo', 'numerado']
  }
};
// Primeira dobra do motor → a abertura da estrutura de hoje (a família das fotos da abertura)
const TOPO_LEGADO = {
  ponta: 'imersiva', cartao: 'imersiva', revista: 'imersiva', dividida: 'dividida', moldura: 'dividida', assimetrica: 'dividida',
  arco: 'arco', editorial: 'editorial', panoramica: 'editorial', letreiro: 'editorial', colagem: 'mosaico', tipografica: 'painel'
};
// O cabeçalho transparente só sobre uma foto de ponta a ponta
const SOBRE_FOTO = ['ponta', 'revista', 'cartao'];

/** Os desenhos que a seção aceita. */
function desenhosDe(secao) {
  if (secao === 'faixa_agenda') return ['convite'];
  if (secao === 'agende') return F.DESENHOS.convite.filter(d => d !== 'faixa');
  if (secao === 'rodape') return F.DESENHOS.rodape;
  return F.DESENHOS[FAMILIA[secao]] || [];
}

// ─── Fatos da clínica (o que o plano e a primeira dobra comportam) ───────────
/**
 * Os fatos da estrutura de hoje (odontologia.fatosDaClinica: tratamentos, áreas, equipe, estrutura, dúvidas, fotos do
 * Google e do banco) mais o que a primeira dobra do motor precisa saber da foto de capa do Google (deitada, fotos para
 * a colagem). lead: com a prévia e o projeto (a estrutura que ele tiver é ignorada).
 */
function fatos(lead, opts = {}) {
  // A abertura do projeto ainda não está decidida: os fatos olham as fotos como se a abertura usasse a capa
  const projeto = lead.previa.projeto;
  const neutro = { ...lead, previa: { ...lead.previa, projeto: { ...projeto, direcao: { ...projeto.direcao, abertura: 'dividida' } } } };
  // opts.fotos2: o site sai com as fotos reais (ao criar, antes do DNA com a marca): sem o banco de imagens
  const o2 = opts.fotos2 ? { fotos2: true } : {};
  const f = od.fatosDaClinica(neutro, o2);
  const { c } = od.contextoOd(neutro, { ...o2, semArte: true });
  const capa = c.capa;
  const extras = capa ? bb.fotosDoSite(c, 'mosaico').hero.length : 0;
  const t = c.t;
  return {
    ...f,
    capaGoogle: Boolean(capa),
    capaDeitada: Boolean(capa && capa.w >= capa.h * 1.15),
    extrasGoogle: extras,
    nPerguntas: (t.perguntas && (t.perguntas.itens || []).length) || 0,
    // Os sites com as fotos reais: o texto por cima da capa só numa autorizada com o lado calmo. Eles saem com as peças
    // 3 (dna.js), que não usam na oferta os desenhos que pedem uma foto em cada tratamento quando nenhum tem foto
    ...(c.fotos2 ? { fotos2: true, capaTexto: CM.aceitaTexto(true, capa), pecas3: true, fotosNaOferta: c.vitrine.filter(x => x.foto).length } : {})
  };
}

/**
 * Fotos reais (a marca fotos: 2, sem o banco de imagens): quantas partes da página podem mostrar foto da própria
 * clínica (a primeira dobra com a capa, a clínica, a estrutura e o final), como na barbearia e na pizzaria. Com poucas
 * fotos não há como encurtar o trecho sem foto: a conferência solta o limite dele (src/previa.js limitesSemBanco).
 */
function partesComFoto(lead) {
  const dna = D.criativoDe(lead && lead.previa && lead.previa.projeto);
  if (!dna) return 0;
  const f = fatos(lead);
  const g = f.google || {};
  return (dna.primeira_dobra !== 'tipografica' && f.capaGoogle ? 1 : 0) + (g.sobre ? 1 : 0) + (f.estrutura ? 1 : 0) + (g.final ? 1 : 0);
}

/** A primeira dobra cabe nas fotos da clínica? (a tipográfica sempre cabe) */
function dobraCabe(v, ctx = {}) {
  const f = ctx.fatos || {};
  if (v === 'tipografica') return true;
  const fam = TOPO_LEGADO[v];
  if (!fam) return false;
  // Com as fotos reais, o texto por cima da capa só numa autorizada com o lado calmo (e nada do banco)
  if (f.fotos2 && (!f.capaGoogle || (CM.TEXTO_NA_FOTO.dobra.includes(v) && !f.capaTexto))) return false;
  if (f.capaGoogle) {
    if (fam === 'mosaico') return (f.extrasGoogle || 0) >= 2;
    if (fam === 'imersiva') return Boolean(f.capaDeitada);
    return true;
  }
  return Boolean(f.banco && f.banco.topo && f.banco.topo[fam]);
}

/** As seções que a clínica tem (com conteúdo de verdade). */
function presentes(f) {
  const s = new Set(['clinica', 'momentos', 'agende', 'localizacao', 'final']);
  if (f.nTrat) s.add('tratamentos');
  if (f.equipe) s.add('equipe');
  if (f.estrutura) s.add('estrutura');
  if (f.duvidas) s.add('duvidas');
  return s;
}

/** O desenho cabe no conteúdo da clínica? '' (cabe) ou o motivo. */
function motivoNaoCabe(secao, desenho, f) {
  const n = f.nTrat || 0;
  if (secao === 'tratamentos') {
    // Peças 3: sem foto nos tratamentos, os cartões, o mosaico e o carrossel viram caixas de texto iguais
    const semFoto = CM.ofertaPedeFoto(desenho, f);
    if (semFoto) return semFoto;
    if (desenho === 'abas') return n >= 5 && f.grupos >= 2 && f.grupos <= 6 ? '' : 'pede 5 tratamentos em 2 áreas ou mais';
    if (desenho === 'carrossel') return n >= 4 ? '' : 'pede 4 tratamentos ou mais';
    if (desenho === 'destaque' || desenho === 'mosaico') return n >= 3 ? '' : 'pede 3 tratamentos ou mais';
    if (['lista', 'tabela', 'indice'].includes(desenho)) return n >= 2 ? '' : 'pede 2 tratamentos ou mais';
    return '';
  }
  if (secao === 'clinica' && desenho === 'faixa') {
    if (f.google && f.google.sobre) return !f.google.sobre.deitada ? 'a foto real do consultório é em pé' : f.fotos2 && !f.google.sobre.texto ? 'a foto do consultório não aceita texto por cima' : '';
    return !f.pessoa && f.banco && f.banco.sobreDeitada ? '' : 'sem foto deitada do consultório';
  }
  if (secao === 'duvidas' && desenho === 'indice') return (f.nPerguntas || 0) >= 3 ? '' : 'pede 3 perguntas ou mais';
  if (secao === 'final') {
    if (SEM_FOTO_FINAL.includes(desenho)) return '';
    if (f.google && f.google.final) return f.fotos2 && CM.TEXTO_NA_FOTO.final.includes(desenho) && !f.google.final.texto ? 'a foto livre não aceita texto por cima' : '';
    if (desenho === 'dividido') return f.banco && f.banco.finalQualquer ? '' : 'sem foto livre';
    return f.banco && f.banco.final ? '' : 'sem foto livre deitada';
  }
  return '';
}
const cabeDesenho = (secao, desenho, f) => desenhosDe(secao).includes(desenho) && !motivoNaoCabe(secao, desenho, f);

/** Quantas vezes o desenho da seção apareceu nos planos recentes (os mais novos pesam mais; outro nicho, a metade). */
function usoNoPlano(secao, desenho, recentes = [], nicho = 'odontologia') {
  const fam = FAMILIA[secao] || secao;
  return recentes.slice(0, 20).reduce((s, r, i) => {
    const igual = (r.plano || []).some(x => (FAMILIA[x.secao] || x.secao) === fam && x.desenho === desenho);
    return s + (igual ? 0.9 ** i * (r.nicho === nicho ? 1 : 0.5) : 0);
  }, 0);
}

/**
 * O desenho de reserva da seção: entre os que a direção prefere e a clínica comporta, o menos usado nos sites
 * recentes (empate: a ordem da direção, girada pela clínica); sem nenhum, o primeiro que cabe.
 */
function reservaDesenho(secao, f, dna, { recentes = [], chave = '' } = {}, evitar = []) {
  const fam = secao === 'faixa_agenda' ? 'faixa' : secao === 'rodape' ? 'rodape' : FAMILIA[secao];
  const todas = desenhosDe(secao).filter(d => !evitar.includes(d) && (secao === 'rodape' || cabeDesenho(secao, d, f)));
  if (!todas.length) return desenhosDe(secao).find(d => secao === 'rodape' || cabeDesenho(secao, d, f)) || desenhosDe(secao)[0];
  const pref = ((F.PREFERE[dna.direcao] || {})[fam] || []).filter(d => todas.includes(d));
  const base = pref.length ? pref : todas;
  const giro = D.hash(`${chave}|${secao}`) % base.length;
  return base.map((d, i) => ({ d, u: usoNoPlano(secao, d, recentes), o: (i - giro + base.length) % base.length + i * 0.01 }))
    .sort((a, b) => a.u - b.u || a.o - b.o)[0].d;
}

// ─── Plano de navegação ───────────────────────────────────────────────────────
/**
 * O plano conferido. bruto: o plano da IA ([{ secao, desenho, tom }]); dna: o DNA em montagem (a direção); ctx:
 * { fatos (fatos()), recentes (DNAs), chave }. Seções inválidas ou repetidas saem; sem conteúdo, saem; desenho que
 * não cabe vira a reserva; as que a clínica tem e o plano não citou entram pela jornada da direção (sem plano, a ordem
 * inteira é a da jornada); o final fica por último e o rodapé depois dele. Devolve { plano, trocas }.
 */
function normalizarPlano(bruto, dna, ctx = {}) {
  const f = ctx.fatos || {};
  const op = { recentes: ctx.recentes || [], chave: ctx.chave || '' };
  const tem = presentes(f);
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
    const existe = secao === 'faixa_agenda' ? Boolean(f.agenda) : tem.has(secao);
    if (!existe) { trocas.push(`plano: ${NOME[secao]} saiu (a clínica não tem conteúdo para ela)`); continue; }
    let desenho = pedido;
    if (!cabeDesenho(secao, desenho, f)) {
      const novo = reservaDesenho(secao, f, dna, op);
      if (desenho) trocas.push(`plano: ${NOME[secao]} ${desenho} → ${novo} (${desenhosDe(secao).includes(desenho) ? motivoNaoCabe(secao, desenho, f) : 'desenho desconhecido'})`);
      desenho = novo;
    }
    lista.push({ secao, desenho, tom: D.TONS.includes(s && s.tom) ? s.tom : '' });
  }
  // As seções que a clínica tem e o plano não citou: pela jornada da direção, no ponto que menos contraria a jornada em
  // relação às que o plano já tem (a localização e as dúvidas vão para o fim, não para o meio). Sem plano, a ordem sai
  // inteira da jornada.
  const ordem = jornada(dna.direcao);
  for (const secao of ordem) {
    if (!tem.has(secao) || vistos.has(secao)) continue;
    lista.splice(posicaoNaJornada(lista, secao, ordem), 0, { secao, desenho: reservaDesenho(secao, f, dna, op), tom: '' });
    vistos.add(secao);
  }
  // O final sempre por último
  const iFinal = lista.findIndex(s => s.secao === 'final');
  if (iFinal >= 0 && iFinal !== lista.length - 1) lista.push(...lista.splice(iFinal, 1));
  return { plano: [...lista, { secao: 'rodape', desenho: rodape || reservaDesenho('rodape', f, dna, op), tom: '' }], trocas };
}

/** Troca o desenho das seções iguais às do site parecido (dentro do que a clínica comporta). Devolve { plano, trocas }. */
function variarPlano(dna, { parecido = null, recentes = [], ctx = {} } = {}) {
  const f = ctx.fatos || {};
  const deles = new Map(((parecido && parecido.plano) || []).map(s => [FAMILIA[s.secao] || s.secao, s.desenho]));
  const trocas = [];
  const plano = (dna.plano || []).map((s) => {
    const fam = FAMILIA[s.secao] || s.secao;
    if (s.secao === 'faixa_agenda' || deles.get(fam) !== s.desenho) return s;
    const novo = reservaDesenho(s.secao, f, dna, { recentes, chave: ctx.chave || '' }, [s.desenho]);
    if (novo === s.desenho) return s;
    trocas.push(`plano: ${NOME[s.secao] || s.secao} ${s.desenho} → ${novo} (igual ao site parecido)`);
    return { ...s, desenho: novo };
  });
  return { plano, trocas };
}

// ─── A estrutura de hoje ──────────────────────────────────────────────────────
/** O pedido da estrutura de hoje (projeto.secoes) a partir do DNA: a abertura e o módulo mais próximo de cada desenho. */
function pedidoDaEstrutura(dna) {
  const topo = TOPO_LEGADO[dna.primeira_dobra];
  const lista = topo && topo !== 'painel' ? [{ tipo: 'topo', variante: topo }] : [];
  for (const s of dna.plano || []) {
    if (!LEGADO[s.secao]) continue;
    const modulo = LEGADO[s.secao][s.desenho] || '';
    // O final sem foto não pede módulo (a montagem escolhe; a página o desenha sem foto)
    lista.push({ tipo: s.secao, variante: s.secao === 'final' && modulo === 'cor' ? '' : modulo });
  }
  return lista;
}

/** O desenho do motor para o módulo que a estrutura escolheu: o do plano se combina; senão, o que a direção prefere. */
function desenhoPara(secao, modulo, pedido, dna, f = null) {
  const mapa = LEGADO[secao];
  if (!mapa) return pedido;
  if (secao === 'final' && SEM_FOTO_FINAL.includes(pedido)) return pedido;
  if (pedido && mapa[pedido] === modulo) return pedido;
  const fam = FAMILIA[secao];
  const opcoes = desenhosDe(secao).filter(d => mapa[d] === modulo && (!f || cabeDesenho(secao, d, f)));
  const pref = ((F.PREFERE[dna.direcao] || {})[fam] || []).filter(d => opcoes.includes(d));
  const perto = ((PERTO[fam] || {})[pedido] || []).filter(d => opcoes.includes(d));
  return pref[0] || perto[0] || opcoes[0] || (secao === 'final' ? 'faixa_cor' : pedido || desenhosDe(secao)[0]);
}

/**
 * Para a montagem: em cada seção que ela pode trocar (tratamentos, clínica e "Para cada momento"), os módulos de hoje na
 * ordem do desenho pedido e dos mais próximos dele (PERTO). Devolve { tratamentos: ['lista', 'destaque', ...], ... }.
 */
function preferenciasDoPlano(dna) {
  const r = {};
  for (const s of dna.plano || []) {
    if (!['tratamentos', 'clinica', 'momentos'].includes(s.secao)) continue;
    const mapa = LEGADO[s.secao];
    const ordem = [s.desenho, ...((PERTO[FAMILIA[s.secao]] || {})[s.desenho] || []), ...desenhosDe(s.secao)];
    r[s.secao] = [...new Set(ordem.map(d => mapa[d]).filter(Boolean))];
  }
  return r;
}

/** A primeira dobra do motor para a abertura que as fotos permitiram. */
function dobraPara(pedida, comp, dna) {
  if (comp === 'painel' || !comp) return 'tipografica';
  const fam = comp === 'organica' ? 'arco' : comp;
  if (TOPO_LEGADO[pedida] === fam) return pedida;
  const opcoes = F.OPCOES.primeira_dobra.filter(d => TOPO_LEGADO[d] === fam);
  const pref = ((F.DIRECOES[dna.direcao] || {}).padrao || {}).primeira_dobra || [];
  return pref.find(d => opcoes.includes(d)) || opcoes[0] || 'tipografica';
}

/**
 * O plano depois da montagem: na ordem da estrutura, com o desenho que combina com o módulo de cada seção, e a
 * primeira dobra que combina com a abertura. Devolve { dna (cópia), trocas }.
 */
function reconciliar(dna, arte, f = null) {
  const trocas = [];
  const pediu = new Map((dna.plano || []).map(s => [s.secao, s]));
  const plano = arte.secoes.map((s) => {
    const p = pediu.get(s.tipo) || { desenho: '', tom: '' };
    const desenho = desenhoPara(s.tipo, s.modulo, p.desenho, dna, f);
    if (p.desenho && desenho !== p.desenho) trocas.push(`plano: ${NOME[s.tipo]} ${p.desenho} → ${desenho} (a estrutura ficou com ${s.modulo})`);
    return { secao: s.tipo, desenho, tom: p.tom || '' };
  });
  const rodape = pediu.get('rodape');
  if (rodape) plano.push(rodape);
  const dobraNova = dobraPara(dna.primeira_dobra, arte.topo, dna);
  if (dobraNova !== dna.primeira_dobra) trocas.push(`primeira dobra: ${dna.primeira_dobra} → ${dobraNova} (as fotos permitiram a abertura ${arte.topo})`);
  return { dna: { ...dna, primeira_dobra: dobraNova, plano }, trocas };
}

/**
 * A estrutura de hoje montada a partir do plano (sem a comparação de hoje com os sites anteriores: a do motor novo
 * compara a página inteira) e o DNA reconciliado com ela. lead: com projeto.criativo; restricoes: as da correção
 * automática (odontologia.estruturaDaClinica). Devolve { arte, criativo, trocas }.
 */
function estrutura(lead, { restricoes = {}, fatosDaClinica = null } = {}) {
  const projeto = lead.previa.projeto;
  const dna = D.criativoDe(projeto);
  const comPedido = { ...lead, previa: { ...lead.previa, projeto: { ...projeto, secoes: pedidoDaEstrutura(dna) } } };
  const semFoto = dna.primeira_dobra === 'tipografica' ? { topoPainel: true } : {};
  const arte = od.estruturaDaClinica(comPedido, { recentes: [], restricoes: { ...restricoes, ...semFoto, preferencias: preferenciasDoPlano(dna) }, livre: true });
  const finalPedido = ((dna.plano || []).find(s => s.secao === 'final') || {}).desenho;
  if (SEM_FOTO_FINAL.includes(finalPedido)) arte.secoes = arte.secoes.map(s => (s.tipo === 'final' ? { ...s, modulo: 'cor' } : s));
  const r = reconciliar(dna, arte, fatosDaClinica);
  return { arte, criativo: r.dna, trocas: r.trocas };
}

// ─── A página ─────────────────────────────────────────────────────────────────
/** Uma foto da página para as peças (Google, banco com o selo, ou autorizada), ou null. */
function fotoDe(c, f, { legenda = '' } = {}) {
  if (!f) return null;
  const banco = I.ehBanco(f);
  return {
    img: (o = {}) => I.imagem(c, f, o),
    selo: (cls = '') => I.seloDe(f, cls),
    seloPlural: () => (banco ? il.selo('', { plural: true }) : ''),
    legenda, banco, foco: I.focoDe(c, f), deitada: f.w >= f.h * 1.15, prop: f.w > 0 && f.h > 0 ? f.w / f.h : 0
  };
}
/** O véu sobre a foto (texto claro em cima): 1 a 3, pela claridade da foto. */
function veuDaFoto(c, f) {
  if (!f) return '';
  if (I.ehBanco(f)) return `veu-${Math.max(1, Math.min(3, Number(f.veu) || 2))}`;
  const luz = I.ehAut(f) ? f.luz : ((c.pv.fotos || [])[f.k] || {}).luz;
  return `veu-${I.veuDe(luz)}`;
}
// O fundo de cada seção e da primeira dobra e as classes do <html>: iguais em todos os nichos (src/site/criativo/comum.js)
const { tonsDaPagina } = CM;

/** O convite secundário da primeira dobra (a estratégia comercial do DNA); o principal é sempre agendar. */
function secundario(c, dna, { sobreFoto = false } = {}) {
  const cls = `btn btn-linha btn-lg c-btn-sec${sobreFoto ? ' c-btn-foto' : ''}`;
  switch (dna.comercial.secundario) {
    case 'whatsapp': return P.botaoWhats(c, { cls, texto: 'Dúvidas no WhatsApp' });
    case 'ligar': return P.botaoLigar(c, { cls });
    case 'mapa': return P.botaoMapa(c, cls);
    case 'nenhum': return '';
    default: {
      const [ancora, rotulo] = c.vitrine.length ? ['#catalogo', 'Conhecer tratamentos'] : ['#sobre', 'Conhecer o consultório'];
      return `<a class="${cls}" href="${ancora}"><span>${rotulo}</span></a>`;
    }
  }
}

/** As peças de cada seção, com o conteúdo da clínica. */
/**
 * A ficha confirma o atendimento infantil? O Google marca "Bom para crianças", um tratamento infantil que veio da ficha
 * (não o de exemplo) ou o nome e a categoria falam de criança (odontopediatria, infantil, kids).
 */
function criancasNaFicha(c) {
  const sem = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return (c.l.services || []).some(x => x && /crianc/.test(sem(x.label)) && x.value === true) ||
    c.vitrine.some(x => x.info.id === 'infantil' && x.i.origem !== 'exemplo') ||
    /odontopediatr|infantil|\bkids?\b|crianc/.test(sem(`${c.l.name} ${c.l.category || ''}`));
}

/**
 * Peças 3: os links dos cartões de "Para cada momento" só quando levam a um lugar novo (a quarta clínica da terceira
 * rodada: "os quatro cartões levam para destinos já oferecidos acima"). Nada de subir para uma seção que já passou (os
 * tratamentos e as dúvidas acima de "Para cada momento"), e o agendamento sem atendimento próprio uma vez só (com o
 * botão da seção, nenhuma vez). O agendamento da urgência ou da consulta infantil, quando a clínica tem esse
 * atendimento, fica. itens: [{ id (da situação), href, rotulo... }]; acima: as seções antes desta.
 */
const RECEIO_P3 = 'Muita gente sente o mesmo. Conte o que preocupa você ao agendar, e tire as dúvidas antes pelo WhatsApp.';
function linksQueAvancam(c, itens, { acima = [], comBotao = false } = {}) {
  const SECAO_DO_LINK = { '#catalogo': 'tratamentos', '#duvidas': 'duvidas' };
  const proprio = (id) => c.vitrine.some(v => v.info.id === id && v.agendavel);
  const especifico = { dor: proprio('urgencia'), crianca: proprio('infantil') };
  let jaAgenda = comBotao;
  return itens.map((x) => {
    if (!x.href) return x;
    const secao = SECAO_DO_LINK[x.href];
    if (secao) return acima.includes(secao) ? { ...x, href: '' } : x;
    if (especifico[x.id]) return x;
    if (jaAgenda) return { ...x, href: '' };
    jaAgenda = true;
    return x;
  });
}

const SECOES = {
  tratamentos(c, m, it, dna) {
    const t = c.t.catalogo;
    // Peças 3: o desenho que pede uma foto em cada tratamento, sem nenhum com foto, vira o mais próximo feito para texto
    const fo = { nTrat: c.vitrine.length, grupos: new Set(c.vitrine.map(x => x.grupo)).size };
    const desenho = CM.desenhoDaOferta(it.desenho, { pecas3: TK.comPecas3(dna), fotosNaOferta: c.vitrine.filter(x => x.foto).length }, (o) => !motivoNaoCabe('tratamentos', o, fo));
    const d = desenho === 'destaque' ? I.destaqueDe(c, c.vitrine) : null;
    // Peças 3: os tratamentos de verdade (da ficha) antes dos de exemplo (a quarta rodada, para 10 na personalização:
    // os reais se perdiam entre os exemplos); o destaque continua o mesmo
    const vitrine = TK.comPecas3(dna) ? [...c.vitrine.filter(x => x.i.origem !== 'exemplo'), ...c.vitrine.filter(x => x.i.origem === 'exemplo')] : c.vitrine;
    const itens = vitrine.map(x => ({
      nome: x.i.nome, etq: I.comEtiqueta(c, x), desc: x.i.descricao, ico: I.iconeDo(x), foto: fotoDe(c, x.foto), acoes: I.acoesDoItem(c, x),
      cat: x.grupo, destaque: x === d, mais: x.info.reconhecido && x.info.oQueE !== x.i.descricao ? x.info.oQueE : ''
    }));
    const comExemplo = c.vitrine.some(x => x.i.origem === 'exemplo');
    const nota = c.oficial ? '' : I.nota(`Toque em <strong>Conhecer</strong> para ver o que é cada tratamento e como ele começa.${comExemplo ? ' Os itens marcados como <strong>exemplo</strong> mostram como a lista vai ficar: no site oficial entram só os tratamentos que o consultório faz.' : ''}`, 'rv');
    return C.oferta(m, {
      id: 'catalogo', titId: 'cat-tit', arte: it.arte, tom: it.tom, n: it.n,
      cab: { rotulo: t.rotulo || 'Tratamentos', titulo: t.titulo, texto: t.texto },
      itens, filtro: I.filtroDe(c.vitrine), nota, setas: I.setasDoCarrossel(), rotuloCarrossel: 'Tratamentos: role para o lado para ver todos',
      cta: I.cta(c, c.t.abertura.cta, 'btn btn-cor btn-lg'),
      pecas: TK.comPecas(dna)
    }, desenho);
  },
  clinica(c, m, it, dna) {
    const t = c.t.sobre;
    const p = c.od.pessoa;
    const b = c.t.beneficios;
    return C.sobre(m, {
      id: 'sobre', titId: 'sobre-tit', arte: it.arte, tom: it.tom, n: it.n, numero: TK.comPecas3(dna),
      cab: { rotulo: t.rotulo, titulo: t.titulo }, texto: t.texto,
      destaque: t.destaque ? `<p class="c-fato rv">${icone('check')}<span>${esc(t.destaque)}</span></p>` : '',
      extras: `${I.blocoRt(c)}${p && !c.oficial ? I.nota('Na versão oficial entram o CRO, a formação e as especialidades confirmadas pelo consultório.', 'rv') : ''}`,
      foto: fotoDe(c, I.fotoDoSobre(c), { legenda: I.legendaDoSobre(c) }),
      lado: p ? I.cartaoProfissional(c) : '',
      valores: b && b.itens.length ? { titulo: b.titulo, itens: b.itens.map(x => ({ ico: icone(x.icone), titulo: x.titulo, texto: x.texto })) } : null,
      cta: I.cta(c, c.t.abertura.cta, 'btn btn-cor'),
      paralaxe: dna.movimento.estilo === 'nenhum' ? 0 : 0.06,
      pecas: TK.comPecas(dna)
    }, it.desenho);
  },
  momentos(c, m, it, dna) {
    const cab = TX.cabecaDaExperiencia(c.od.chave, c.od.id);
    // Peças 3: a primeira consulta da criança só quando a ficha confirma o atendimento infantil (a avaliação de verdade:
    // "oferece consulta infantil, que a ficha não confirma"), e os cartões sem número (são situações, não passos)
    const p3 = TK.comPecas3(dna);
    const situacoes = I.situacoesDaPagina(c, p3 ? { criancas: criancasNaFicha(c) } : {});
    const foto = LEGADO.momentos[it.desenho] === 'cartoes' && c.od.banco ? c.od.banco.experiencia : null;
    // O título na voz da marca (titulos_secoes da IA, já conferido), ou o do sistema
    const tt = c.t.titulos || {};
    const cta = it.desenho === 'cartoes' ? '' : I.cta(c, c.t.abertura.cta, 'btn btn-cor');
    // Peças 3: o receio sem descrever a consulta por dentro (a avaliação de verdade: "'entende cada etapa antes de
    // qualquer procedimento' promete o que a ficha não diz"): o que o site deixa fazer, contar o receio e tirar as dúvidas
    const textoDe = (s) => (p3 && s.id === 'receio' ? RECEIO_P3 : s.texto);
    const itens = situacoes.map(s => ({ id: s.id, ico: icone(s.icone), titulo: s.titulo, texto: textoDe(s), href: s.href, rotulo: s.rotulo }));
    return C.processo(m, {
      id: 'experiencia', titId: 'exp-tit', arte: it.arte, tom: it.tom, n: it.n,
      cab: { rotulo: cab.rotulo, titulo: tt.momentos || cab.titulo, texto: cab.texto },
      itens: p3 ? linksQueAvancam(c, itens, { acima: it.acima || [], comBotao: Boolean(cta) }) : itens,
      foto: fotoDe(c, foto), paralaxe: dna.movimento.estilo === 'nenhum' ? 0 : 0.06,
      cta,
      semNumero: p3
    }, it.desenho);
  },
  equipe(c, m, it) {
    const profs = c.demo().profissionais.filter(p => p.ativo !== false);
    if (!profs.length) return '';
    const tt = c.t.titulos || {};
    const retratoDe = (p) => (c.od.aut && c.od.aut.equipe[p.id]) || null;
    return C.equipe(m, {
      id: 'equipe', titId: 'equipe-tit', arte: it.arte, tom: it.tom, n: it.n,
      cab: { rotulo: 'Equipe', titulo: tt.equipe || 'Quem atende', texto: 'Agende com o profissional da sua preferência ou com o primeiro horário livre.' },
      membros: profs.map(p => ({
        nome: p.nome, etq: p.exemplo ? ' <span class="etq etq-ex">exemplo</span>' : '',
        cargo: `Dentista${p.cro ? ` · <span class="od-cro">${esc(p.cro)}</span>` : ''}`, desc: p.descricao || '',
        foto: fotoDe(c, retratoDe(p)), iniciais: I.iniciaisDe(p.nome),
        acao: `<a class="btn btn-linha c-membro-btn" href="${esc(I.agendarDe(c, `?profissional=${p.id}`))}"><span>${esc(`Agendar com ${p.nome}`)}</span>${icone('seta')}</a>`
      })),
      nota: profs.some(p => p.exemplo) ? I.nota('Profissionais de exemplo, só para a demonstração. No site oficial entram os dentistas do consultório, com o CRO, e os horários de cada um.', 'rv') : ''
    }, it.desenho);
  },
  estrutura(c, m, it, dna) {
    const fotos = c.od.fotos.galeria;
    if (fotos.length < 3) return '';
    // Peças revistas: o tamanho de cada foto pela moldura dela (como na barbearia e na pizzaria), no lugar do tamanho
    // comum da peça, que deixava a foto em pé da faixa e a grande do mosaico esticadas no computador
    const pecas = TK.comPecas(dna);
    const botao = (f, i) => (comum) => { const sizes = pecas ? BB.sizesDaGaleria(it.desenho, i, fotos.length, f) : comum; return (I.ehAut(f)
      ? `<button class="foto c-gal-foto" type="button" data-k="${esc(f.id)}" data-full="${esc(c.r.odFoto(f.id, 1200))}" data-leg="${esc(f.alt)}" aria-label="Ampliar: ${esc(f.alt)}">${I.imgAut(c, f, { sizes })}<span class="foto-lupa" aria-hidden="true">${icone('ampliar')}</span></button>`
      : `<button class="foto c-gal-foto" type="button" data-k="${f.k}" data-full="${esc(c.r.foto(f.k, 1200))}" data-leg="${esc(f.autor ? `Foto: ${f.autor} · Google Maps` : '')}" aria-label="Ampliar: ${esc(f.alt)}">${P.img(c, f, { sizes })}<span class="foto-lupa" aria-hidden="true">${icone('ampliar')}</span></button>`); };
    return C.galeria(m, {
      id: 'estrutura', titId: 'fotos-tit', arte: it.arte, tom: it.tom, n: it.n,
      cab: { rotulo: c.t.galeria.rotulo || 'Estrutura', titulo: c.t.galeria.titulo || 'Conheça o consultório' },
      fotos: fotos.map((f, i) => ({ botao: botao(f, i) })),
      creditos: c.creditos.length ? `<p class="creditos c-creditos">Fotos do Google Maps, publicadas por: ${esc(c.creditos.join(', '))}.</p>` : '',
      setas: `<div class="od-car-nav c-car-nav" role="group" aria-label="Ver mais fotos" data-car-nav hidden><button type="button" class="od-car-btn" data-car-ir="-1" aria-label="Fotos anteriores">${icone('anterior')}</button><button type="button" class="od-car-btn" data-car-ir="1" aria-label="Próximas fotos">${icone('proxima')}</button></div>`
    }, it.desenho);
  },
  agende(c, m, it, dna) {
    // Peças 3: os próximos horários só na abertura (a avaliação de verdade: três blocos de agendamento parecidos, e
    // os horários desta seção sem cara de botão no fundo claro): aqui, o texto, os passos e os botões
    const px = TK.comPecas3(dna) ? null : I.proximos(c, 8);
    const tipo = I.confirmacoes(c);
    const tt = c.t.titulos || {};
    const texto = tipo === 'mista' ? 'Escolha o atendimento, o dia e um horário livre. Alguns atendimentos são confirmados na hora; outros, depois que o consultório confirma.'
      : tipo === 'consultorio' ? 'Escolha o atendimento, o dia e um horário livre. O consultório confirma o seu horário.'
      : c.agenda ? 'Escolha o atendimento, o dia e um horário livre. A confirmação aparece na hora.'
      : 'Fale com o consultório para escolher o melhor dia e horário.';
    const passos = [
      ['calendario', 'Escolha o atendimento e o horário', c.agenda ? 'Aqui no site, em poucos toques.' : 'Pelo telefone ou pelo WhatsApp.'],
      ['check', 'Receba a confirmação', tipo === 'mista' ? 'Na hora ou, em alguns atendimentos, depois que o consultório confirmar.' : tipo === 'consultorio' ? 'Assim que o consultório confirmar o seu horário.' : 'Na hora, com o código do agendamento.'],
      ['local', 'Venha ao consultório', 'No dia e no horário marcados.']
    ];
    const horas = px && px.horarios.length ? `<div class="od-horas c-horas">
          <p class="od-horas-tit">${icone('relogio')}<span>Próximos horários livres</span></p>
          <p class="od-horas-sub">${esc(px.servico.nome)} · ${esc(M.textoDuracao(px.servico.duracao))} · ${esc(I.quandoDe(px))}</p>
          <ul class="agende-horas">${I.linksDeHora(c, px)}</ul>
          ${I.nota('Horários de exemplo: a agenda desta demonstração tem consultas fictícias e nenhum horário é reservado de verdade.')}
        </div>` : '';
    return C.convite(m, {
      id: c.idForm, titId: 'agende-tit', arte: it.arte, tom: it.tom, n: it.n, numero: TK.comPecas3(dna),
      // Peças 3: o título do sistema sobre o que a seção mostra, os passos para marcar ("Sua primeira consulta" levava a
      // IA a escrever sobre o exame e o plano, que a seção não mostra)
      cab: { rotulo: c.agenda ? 'Agendamento online' : 'Agendamento', titulo: tt.agende || (TK.comPecas3(dna) ? (c.agenda ? 'Marque em três passos' : 'Como marcar a consulta') : 'Sua primeira consulta'), texto },
      passos, horas,
      acoes: `${I.cta(c, c.t.abertura.cta, 'btn btn-cor btn-lg')}${c.agenda ? `<a class="btn btn-linha btn-lg" href="${esc(`${c.urlAgendar}#consultar`)}"><span>Consultar meu agendamento</span></a>` : ''}`
    }, it.desenho);
  },
  faixa_agenda(c, m, it, dna) {
    if (!c.agenda) return '';
    // Peças revistas pela avaliação de verdade: os próximos horários uma vez só, na abertura (aqui, o convite), e o rótulo
    // e a frase diferentes dos do agendamento (eram iguais: "duas seções de agendamento online quase iguais")
    const p3 = TK.comPecas3(dna);
    const px = p3 ? null : I.proximos(c, 4);
    const fx = p3 ? TX.FAIXA_REVISTA : TX.FAIXA;
    return C.faixaConvite(m, {
      id: 'agenda-faixa', titId: 'fagenda-tit', arte: it.arte, tom: it.tom,
      rotulo: `${icone('calendario')}<span>${esc(fx.rotulo)}</span>`,
      titulo: p3 ? TX.tituloDaFaixaRevista(c.od.chave, (c.t.titulos || {}).faixa_agenda) : (c.t.titulos || {}).faixa_agenda || TX.tituloDaFaixa(c.od.chave),
      horas: px && px.horarios.length ? `<div class="od-fa-horas c-faixa-horas"><p class="od-fa-sub">${esc(px.servico.nome)} · ${esc(I.quandoDe(px))} <span class="etq etq-ex">exemplo</span></p><ul class="od-mini-horas od-fa-lista">${I.linksDeHora(c, px)}</ul></div>` : `<p class="od-fa-sub od-fa-convite">${esc(fx.texto)}</p>`,
      acao: I.cta(c, c.t.abertura.cta, 'btn btn-cor btn-lg')
    });
  },
  duvidas(c, m, it, dna) {
    const t = c.t.perguntas;
    // Peças 3: o agendar ao lado do WhatsApp (a avaliação de verdade: "3,1 telas sem convite para agendar")
    const agendar = TK.comPecas3(dna) && c.agenda ? I.cta(c, c.t.abertura.cta, 'btn btn-cor') : '';
    return C.duvidas(m, {
      id: 'duvidas', titId: 'faq-tit', arte: it.arte, tom: it.tom, n: it.n,
      cab: { rotulo: t.rotulo || 'Dúvidas', titulo: t.titulo || 'Perguntas frequentes', texto: t.texto || '' },
      itens: t.itens,
      mais: `<div class="faq-mais c-faq-mais rv"><p>Ficou com outra dúvida?</p>${agendar ? `<div class="acoes">${agendar}${P.botaoWhats(c, { cls: 'btn btn-linha', texto: 'Chamar no WhatsApp' })}</div>` : P.botaoWhats(c, { cls: 'btn btn-linha', texto: 'Chamar no WhatsApp' })}</div>`
    }, it.desenho);
  },
  localizacao(c, m, it, dna) {
    const t = c.t.localizacao;
    const enderecoMapa = c.l.address || [c.n, c.l.bairro, c.l.city, c.l.uf].filter(Boolean).join(', ');
    const embed = `https://www.google.com/maps?q=${encodeURIComponent(enderecoMapa)}&output=embed`;
    const google = c.mapa || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoMapa)}`;
    const waze = `https://waze.com/ul?q=${encodeURIComponent(enderecoMapa)}&navigate=yes`;
    const provas = pj.provasDe(c.l).filter(f => ['acessivel', 'carro'].includes(f.icone));
    const horas = c.horario.length
      ? `<table class="horarios c-horarios"><caption>Horário de atendimento</caption><tbody>${c.horario.map((h) => { const hoje = c.hoje && h.dia.toLowerCase().startsWith(c.hoje); return `<tr${hoje ? ' class="hoje"' : ''}><th scope="row">${esc(P.maiuscula(h.dia))}</th><td>${esc(h.horas)}${hoje ? ' <span class="hoje-tag">hoje</span>' : ''}</td></tr>`; }).join('')}</tbody></table>`
      : '<p class="c-suave">Consulte o horário com o consultório.</p>';
    const lugar = [c.l.bairro, c.l.city].filter(Boolean).join(', ');
    return C.local(m, {
      id: 'contato', titId: 'loc-tit', arte: it.arte, tom: it.tom, n: it.n, horasAoLado: TK.comPecas3(dna),
      cab: { rotulo: t.rotulo || 'Localização', titulo: t.titulo || 'Como chegar' },
      linhas: `<div class="c-local-linha">${icone('local')}<address>${esc(c.endereco || 'Endereço não informado')}</address></div>
          ${c.telefone ? `<div class="c-local-linha">${icone('telefone')}<span>${esc(c.telefone)}</span></div>` : ''}
          ${provas.map(f => `<div class="c-local-linha">${icone(f.icone)}<span>${esc(CM.fatoLinha(c, f, I.fatoLinha))}</span></div>`).join('')}`,
      horas,
      acoes: `${c.agenda ? I.cta(c, c.t.abertura.cta, 'btn btn-cor') : ''}${P.botaoWhats(c, { cls: 'btn btn-linha', texto: c.agenda ? 'Dúvidas no WhatsApp' : 'Conversar no WhatsApp' })}${P.botaoLigar(c, { cls: 'btn btn-linha' })}`,
      rotas: `<div class="od-rotas c-rotas"><span class="od-rotas-tit">${icone('navegar')}Como chegar</span><a class="od-rota" href="${esc(google)}" target="_blank" rel="noopener">Google Maps</a><a class="od-rota" href="${esc(waze)}" target="_blank" rel="noopener">Waze</a></div>`,
      mapa: c.fotos2 ? CM.mapaReal(c, { embed, lugar, curto: TK.comPecas3(dna) }) : `<div class="mapa c-mapa rv" id="mapa" data-src="${esc(embed)}" data-titulo="Mapa de ${esc(c.n)}">
          <div class="mapa-ph c-mapa-ph">
            ${I.mapaIlustrado(c)}
            <span class="od-pino c-pino" aria-hidden="true">${icone('local')}</span>
            ${lugar ? `<span class="c-mapa-rotulo">${esc(lugar)}</span>` : ''}
            <div class="c-mapa-acao">
              <button class="btn btn-cor" id="mapa-carregar" type="button">${icone('mapa')}<span>Ver mapa</span></button>
              <p>Mapa ilustrativo. O mapa do Google só carrega quando você pede.</p>
            </div>
          </div>
        </div>`
    }, it.desenho);
  },
  final(c, m, it, dna) {
    const t = I.textoDoFinal(c);
    const semFoto = SEM_FOTO_FINAL.includes(it.desenho);
    const foto = semFoto ? null : I.fotoDoFinal(c);
    // Peças revistas pela avaliação de verdade: os próximos horários uma vez só, na abertura
    const px = it.desenho === 'dividido' && !TK.comPecas3(dna) ? I.proximos(c, 4) : null;
    const horas = px && px.horarios.length ? `<div class="od-fd-horas c-final-horas rv">
          <p class="od-mini-tit">${icone('relogio')}<span>${esc(TX.MINI.titulo)}</span><span class="etq etq-ex">exemplo</span></p>
          <p class="od-mini-sub">${esc(px.servico.nome)} · ${esc(I.quandoDe(px))}</p>
          <ul class="od-mini-horas">${I.linksDeHora(c, px)}</ul>
        </div>` : '';
    const sobreFoto = ['foto'].includes(it.desenho);
    const segundo = it.desenho === 'cartao' ? P.botaoWhats(c, { cls: 'btn btn-linha btn-lg', texto: 'Dúvidas no WhatsApp' }) : P.botaoMapa(c, `btn btn-linha btn-lg${sobreFoto ? ' c-btn-foto' : ''}`);
    return C.final(m, {
      arte: it.arte, tom: it.tom, titulo: t.titulo, texto: t.texto, foto: fotoDe(c, foto), veu: veuDaFoto(c, foto), horas,
      acoes: `${I.cta(c, t.botao, 'btn btn-cor btn-lg')}${segundo}`
    }, foto || semFoto ? it.desenho : 'faixa_cor');
  }
};

/** O que vai no <html>: as escolhas do DNA (o CSS fixo do motor desenha cada uma). */
const classesDoHtml = (dna, o) => CM.classesDoHtml(dna, { ...o, nicho: 'odontologia' });

/** A página da odontologia no motor novo. lead: com projeto.criativo e projeto.arte; opts: os de odontologia.pagina. */
function pagina(lead, opts = {}) {
  const { c } = od.contextoOd(lead, opts);
  const dna = D.criativoDe(c.projeto);
  const t = c.t;
  const plano = new Map((dna.plano || []).map(s => [s.secao, s]));
  const blocos = I.blocosDaArte(c);
  // O desenho de cada seção: o do plano, quando combina com o módulo que a página conseguiu montar
  const montados = blocos.map((b, i) => {
    const secao = b.arte.split(':')[0];
    const pedido = (plano.get(secao) || {}).desenho || '';
    return { secao, arte: b.arte, modulo: b.modulo, id: b.id, nav: b.nav, n: i + 1, desenho: desenhoPara(secao, b.modulo, pedido, dna) };
  });
  // Peças 3: "Para cada momento" e as dúvidas nunca seguidas (a avaliação de verdade: os mesmos assuntos, uma depois da outra)
  // Peças 3: momentos e dúvidas nunca seguidos (os mesmos assuntos), nem momentos e tratamentos (duas listas só de texto
  // em sequência, que a avaliação viu como o meio repetitivo), e a faixa de convite longe do fim
  const itens = TK.comPecas3(dna) ? CM.afastar(CM.faixaLongeDoFinal(montados), 'momentos', ['duvidas', 'tratamentos']) : montados;
  // Peças 3: as seções acima de cada uma (os links de "Para cada momento" não sobem para uma seção que já passou)
  if (TK.comPecas3(dna)) itens.forEach((it, i) => { it.acima = itens.slice(0, i).map(x => x.secao); });
  // A primeira dobra: a do DNA quando as fotos permitiram a abertura dela
  const dobra = dobraPara(dna.primeira_dobra, c.od.comp, dna);
  const tomDaDobra = CM.tomDaDobra(dobra, dna);
  // A peça ao lado do texto da abertura: os tratamentos de verdade da ficha que se agendam (nunca os de exemplo)
  const pecaServicos = TK.comPecas3(dna) && dna.dobra_peca === 'servicos';
  const servicosDaPeca = pecaServicos ? c.vitrine.filter(x => x.i.origem !== 'exemplo' && x.agendavel && x.servico).map(x => ({ nome: x.i.nome, href: I.agendarDe(c, `?servico=${x.servico}`) })) : [];
  tonsDaPagina(itens, dna, plano, tomDaDobra);
  const cabecalho = dna.cabecalho === 'transparente' && !SOBRE_FOTO.includes(dobra) ? 'barra' : dna.cabecalho;
  const barraCel = dna.barra_celular;
  const ctaHref = I.destino(c);
  const lugar = [c.l.bairro, c.l.city].filter(Boolean).join(', ');
  const capa = c.od.capa;
  const infoDobra = [lugar ? `${icone('local')}<span>${esc(lugar)}</span>` : '', c.telefone ? `${icone('telefone')}<span>${esc(c.telefone)}</span>` : '', c.agenda ? `${icone('calendario')}<span>Agendamento online, a qualquer hora</span>` : ''].filter(Boolean);
  const m = {
    ic: icone,
    // A regra das fotos reais (dna.reais): nada desenhado no lugar de foto nas peças (src/site/criativo/componentes.js)
    reais: TK.comReais(dna),
    cta: { href: ctaHref, texto: t.abertura.cta },
    abertura: { rotulo: t.abertura.rotulo, titulo: t.abertura.titulo, subtitulo: t.abertura.subtitulo },
    secundario: secundario(c, dna, { sobreFoto: ['ponta', 'revista'].includes(dobra) }),
    // Peças revistas pela avaliação de verdade: o horário de funcionamento só no cartão de localização
    selos: TK.comPecas3(dna) ? CM.selosDaAbertura(c, { rotulo: t.abertura.rotulo, titulo: t.abertura.titulo, subtitulo: t.abertura.subtitulo, comQuadro: Boolean(c.agenda) }) : I.selos(c),
    topo: {
      nome: c.n, marca: I.logoMono(c.od.mono),
      links: (() => { let l = itens.filter(x => x.nav).map(x => [`#${x.id}`, x.nav]); if (l.length > 5) l = l.filter(([h]) => h !== '#estrutura'); return l; })(),
      info: [lugar ? `${icone('local')}${esc(lugar)}` : '', c.telefone ? `${icone('telefone')}${esc(c.telefone)}` : '', c.agenda ? `${icone('calendario')}Agendamento online` : ''].filter(Boolean),
      contato: c.telefone ? `${icone('telefone')}<span>${esc(c.telefone)}</span>` : ''
    },
    dobra: {
      capa: fotoDe(c, dobra === 'tipografica' ? null : capa), extras: (c.od.extrasTopo || []).map(f => fotoDe(c, f)),
      veu: veuDaFoto(c, capa), tom: tomDaDobra === 'foto' ? 'base' : tomDaDobra,
      fotos2: Boolean(c.fotos2),
      // Peças 3: os serviços da casa no lugar dos próximos horários quando o DNA pede (dna.dobra_peca) e a ficha tem 2
      // tratamentos de verdade que se agendam
      mini: (onde) => (c.agenda ? (pecaServicos && CM.pecaDosServicos(servicosDaPeca, { onde, sub: 'Escolha o atendimento e veja os horários livres.' })) || I.miniAgenda(c, onde).replace('class="od-mini', 'class="c-mini od-mini') : ''),
      // Com as fotos reais, o quadro dos horários sai de cima da foto do Google (vai para o bloco do texto)
      miniNoTexto: CM.miniNoTexto(c, dobra, dobra === 'tipografica' ? null : capa, c.od.extrasTopo || []),
      nome: c.n, lugar, info: infoDobra,
      // Na tipográfica sem agendamento online, o lado mostra onde fica e como falar com o consultório
      cartao: c.agenda || !infoDobra.length ? '' : `<ul class="c-dobra-info c-dobra-info-cartao">${infoDobra.map(x => `<li>${x}</li>`).join('')}</ul>`,
      letreiro: [c.n, ...c.vitrine.filter(x => x.i.origem !== 'exemplo').slice(0, 3).map(x => x.i.nome), lugar].filter(Boolean),
      // A ilustração da abertura tipográfica (só com a marca das peças revistas)
      arte: AR.daDobra(dna, c.pv.slug || c.l.id, dobra)
    },
    barra: c.agenda ? { secundario: barraCel === 'icones' ? `${P.botaoLigar(c, { cls: 'btn btn-linha c-barra-ico' })}${P.botaoMapa(c, 'btn btn-linha c-barra-ico')}` : P.botaoWhats(c, { cls: 'btn btn-linha c-barra-sec', texto: 'WhatsApp' }) } : null
  };
  // Cada seção leva o fundo da anterior (de-<tom>): os separadores desenham a borda dela sem cobrir o conteúdo
  const secoesHtml = itens.map((it, i) => {
    const html = SECOES[it.secao] ? SECOES[it.secao](c, m, it, dna) : '';
    const de = i === 0 ? tomDaDobra : itens[i - 1].tom;
    return html.replace('class="c-sec ', `class="c-sec de-${de} `);
  }).filter(Boolean).join('\n  ');
  // Peças revistas pela avaliação de verdade: a numeração das seções em sequência e os títulos longos menores no celular
  const corpoSecoes = TK.comPecas3(dna) ? CM.secoesRevistas(secoesHtml) : secoesHtml;
  const corpoDobra = C.dobra(m, dobra);
  const janelasTr = I.janelasDosTratamentos(c);
  const comIlustrativas = /data-ilustrativa="/.test(corpoDobra + corpoSecoes + janelasTr);
  const ano = new Date(c.agora.getTime() - 3 * 3600000).getUTCFullYear();
  m.rodape = {
    marca: I.logoMono(c.od.mono), nome: c.n, descricao: t.seo.descricao,
    contato: [c.endereco ? `<p>${esc(c.endereco)}</p>` : '', c.telefone ? `<p>${esc(c.telefone)}</p>` : ''].filter(Boolean),
    links: [c.agenda ? `<a href="${esc(c.urlAgendar)}">${esc(t.abertura.cta)}</a>` : '', c.mapa ? `<a href="${esc(c.mapa)}" target="_blank" rel="noopener">Como chegar</a>` : '', c.insta ? `<a href="${esc(c.insta)}" target="_blank" rel="noopener">Instagram</a>` : ''].filter(Boolean),
    base: [
      `<p>© ${ano} ${esc(pj.comPonto(c.n))}${c.oficial ? ' Site criado pela GBL.' : ' Demonstração não oficial criada pela GBL, ainda não publicada pela empresa.'}</p>`,
      c.rt ? `<p class="od-rt-rodape">Responsável técnico: ${esc(c.rt.responsavel)} · <span class="od-cro">${esc(c.rt.cro)}</span></p>` : '',
      c.creditos.length ? `<p>Fotos do Google Maps, publicadas por: ${esc(c.creditos.join(', '))}.</p>` : '',
      comIlustrativas ? '<p class="od-ilus-creditos">Imagens ilustrativas: banco Pexels. Elas não mostram o consultório, a equipe nem resultados de tratamento.</p>' : ''
    ].filter(Boolean)
  };
  const rodapeDesenho = (plano.get('rodape') || {}).desenho || 'escuro';
  const janelas = P.janelas({ ...c, galeria: c.od.fotos.galeria, tem: (tipo) => (tipo === 'galeria' ? itens.some(x => x.secao === 'estrutura') && c.od.fotos.galeria.length >= 3 : c.tem(tipo)) });
  // Cabeça: as fontes da tipografia (no máximo 2 famílias e 4 arquivos), a foto da primeira dobra e os arquivos do motor
  const f = fontes.fontesDe(dna.tipografia, dna.detalhe, '');
  // Com as peças revistas, também a fonte do texto: os selos e os botões da primeira dobra aparecem nela desde o começo
  // (chegando depois, o texto na fonte reserva, mais larga, quebrava a linha e a abertura pulava ao carregar)
  const preFontes = [...new Set([f.preload, f.arquivos[1], TK.comPecas(dna) ? f.texto : ''].filter(Boolean))].slice(0, TK.comPecas(dna) ? 3 : 2);
  let capaPreload = '';
  const fotoCapa = m.dobra.capa ? capa : null;
  if (fotoCapa) {
    const sizes = C.tamanhoDaDobra(dobra, c.fotos2);
    capaPreload = I.ehBanco(fotoCapa)
      ? il.preload(c.r, fotoCapa, sizes)
      : I.ehAut(fotoCapa)
        ? `<link rel="preload" as="image" href="${esc(c.r.odFoto(fotoCapa.id, 800))}" imagesrcset="${I.srcsetAut(c, fotoCapa)}" imagesizes="${sizes}" fetchpriority="high">`
        : `<link rel="preload" as="image" href="${esc(c.r.foto(fotoCapa.k, 800))}" imagesrcset="${P.LARGURAS.map(w => `${esc(c.r.foto(fotoCapa.k, w))} ${w}w`).join(', ')}" imagesizes="${sizes}" fetchpriority="high">`;
  }
  const url = c.base && !c.oficial ? `${c.base}/p/${c.pv.slug}` : '';
  let ogImg = '';
  if (c.fotos2) ogImg = CM.ogReal(c, capa);
  else if (c.base && !c.oficial && capa) ogImg = I.ehBanco(capa) ? (capa.arquivos.og ? `${c.base}${il.url(c.r, capa.arquivos.og)}` : '') : I.ehAut(capa) ? '' : `${c.base}/p/${c.pv.slug}/foto/${capa.k}/1200`;
  const pacotes = require('../../agenda/paginas');
  const cssMotor = c.r.criativo || pacotes.rota('criativo.css');
  const jsOd = c.r.odJs || pacotes.rota('odontologia.js');
  const tons = require('./cores').tonsDe(dna.paleta);
  const html = `<!doctype html>
<html lang="pt-BR" class="${classesDoHtml(dna, { dobra, cabecalho, barra: barraCel, c, capa })}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${c.oficial ? '<meta name="robots" content="index, follow">' : '<meta name="robots" content="noindex, nofollow, noarchive">'}
<title>${esc(t.seo.titulo || c.n)}</title>
<meta name="description" content="${esc(t.seo.descricao)}">
<meta name="theme-color" content="${esc(tons.base.fundo)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(c.oficial ? t.seo.titulo : `Demonstração do site — ${c.n}`)}">
<meta property="og:description" content="${esc(t.abertura.titulo.replace(/\*/g, ''))}. ${esc(t.abertura.subtitulo)}">
${url ? `<meta property="og:url" content="${esc(url)}">` : ''}
${ogImg ? `<meta property="og:image" content="${esc(ogImg)}">` : ''}
${preFontes.map(a => `<link rel="preload" href="${esc(c.r.fonteHtml(a))}" as="font" type="font/woff2" crossorigin>`).join('\n')}
${capaPreload}
<link rel="icon" href="${esc(c.r.icone)}" type="image/svg+xml">
<link rel="stylesheet" href="${esc(cssMotor)}">
<link rel="stylesheet" href="${esc(c.r.tema)}">
<script src="${esc(c.r.js)}" defer></script>
<script src="${esc(jsOd)}" defer></script>
</head>
<body data-modo="${c.oficial ? 'oficial' : 'demo'}" data-nome="${esc(c.n)}"${c.oficial && c.wa ? ` data-wa="${esc(c.wa)}"` : ''}${c.oficial ? '' : ` data-previa="${esc(c.pv.slug || '')}"`}>
<a class="pular" href="#conteudo">Pular para o conteúdo</a>
${P.faixaGbl(c)}
${C.topo(m, cabecalho)}
<main id="conteudo">
  ${corpoDobra}
  ${corpoSecoes}
</main>
${C.rodape(m, rodapeDesenho)}
${C.barra(m, barraCel)}
${janelasTr}
${janelas}
</body>
</html>`;
  // Peças 3: as frases fixas revistas pela avaliação de verdade (src/site/odontologia-textos.js REVISTAS) e o nome da
  // clínica com o artigo certo (a janela do WhatsApp com "o paciente")
  return TK.comPecas3(dna) ? CM.nomeRevisto(CM.revisarTextos(html, TX.REVISTAS), c.n, { quem: 'o paciente' }) : html;
}

module.exports = {
  FAMILIA, NOME, LEGADO, TOPO_LEGADO, CANONICA, SEM_FOTO_FINAL, PERTO, jornada, preferenciasDoPlano, desenhosDe, fatos, partesComFoto, dobraCabe, presentes, motivoNaoCabe, cabeDesenho,
  reservaDesenho, normalizarPlano, variarPlano, pedidoDaEstrutura, desenhoPara, dobraPara, reconciliar, estrutura, tonsDaPagina, pagina
};
