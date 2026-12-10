/**
 * O DNA criativo de cada site do motor novo (projeto.criativo): a direção escolhida para a empresa e todas as decisões
 * visuais que saem dela (paleta, tipografia, fotos, elementos gráficos, primeira dobra, cabeçalho, títulos, botões,
 * seções, movimento, estratégia comercial, plano de navegação e o estilo exclusivo escrito pela IA).
 *
 * - criativoDe(projeto): a trava. Só os projetos com o DNA passam pelo motor novo; os outros (todos os sites feitos
 *   antes dele) continuam exatamente como eram;
 * - normalizar(bruto, ctx): confere a resposta da IA (no formato do pedido: campos simples) e conserta no código o que
 *   vier inválido ou fora da direção (luxo não usa botão chanfrado...), sem chamar a IA de novo. Cada troca fica
 *   registrada;
 * - reservaDe(...): a direção completa sem IA (a primeira da lista curta), escolhendo em cada campo a opção da direção
 *   menos usada nos sites recentes (sem sorteio: a mesma empresa dá sempre o mesmo resultado);
 * - paraDirecao(dna): a direção de hoje (paleta, cor da marca, fontes, cantos, abertura e identidade mais próximas),
 *   que as páginas de agendamento e do painel e o .zip continuam usando;
 * - distancia e mutar: a comparação com os sites anteriores e a troca do que mais pesa na semelhança;
 * - nos sites com as fotos reais, a composição da primeira dobra na tela (o lado da foto no computador e o arranjo do
 *   celular: src/site/criativo/composicao.js), a menos repetida nos sites recentes, escolhida aqui e trocada em mutar.
 */
const F = require('./familias');
const fontes = require('./fontes');
const cores = require('./cores');
const cssIA = require('./css-ia');
const composicao = require('./composicao');

const VERSAO = 1;
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const texto = (v, max) => String(v == null ? '' : v).replace(/[*<>{}[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

// Os campos de escolha simples (os mesmos nomes no pedido da IA, em familias.OPCOES e no padrão de cada direção)
const CAMPOS = ['primeira_dobra', 'cabecalho', 'barra_celular', 'titulos', 'botao_forma', 'botao_preenchimento', 'botao_caixa',
  'separador', 'ritmo', 'respiro', 'grade', 'cantos', 'movimento', 'intensidade', 'foto_tratamento', 'foto_enquadramento'];
const TONS = ['base', 'alt', 'escuro', 'cor'];

/** O DNA de um projeto (só os do motor novo; null nos outros). */
function criativoDe(projeto) {
  const k = projeto && projeto.criativo;
  return k && k.versao === VERSAO && F.DIRECOES[k.direcao] ? k : null;
}

// ─── Escolhas sem sorteio ────────────────────────────────────────────────────
function hash(s) {
  let h = 2166136261;
  for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
/** O valor de um campo num DNA (os campos simples e os aninhados). */
function valorDe(dna, campo) {
  if (!dna) return undefined;
  switch (campo) {
    case 'botao_forma': return dna.botoes && dna.botoes.forma;
    case 'botao_preenchimento': return dna.botoes && dna.botoes.preenchimento;
    case 'botao_caixa': return dna.botoes && dna.botoes.caixa;
    case 'separador': case 'ritmo': case 'respiro': case 'grade': case 'cantos': return dna.secoes && dna.secoes[campo];
    case 'movimento': return dna.movimento && dna.movimento.estilo;
    case 'intensidade': return dna.movimento && dna.movimento.intensidade;
    case 'foto_tratamento': return dna.foto && dna.foto.tratamento;
    case 'foto_enquadramento': return dna.foto && dna.foto.enquadramento;
    default: return dna[campo];
  }
}
/**
 * Entre as opções (em ordem de preferência da direção), a menos usada nos DNAs recentes (os do mesmo nicho pesam o
 * dobro e os mais novos, mais). Empate: a ordem da direção, girada pela empresa.
 */
function menosUsada(opcoes, campo, { recentes = [], nicho = '', chave = '', evitar = [] } = {}) {
  const lista = opcoes.filter(v => !evitar.includes(v));
  const base = lista.length ? lista : opcoes;
  if (base.length <= 1) return base[0];
  const uso = (v) => recentes.slice(0, 20).reduce((s, r, i) => {
    const rv = valorDe(r, campo);
    const igual = Array.isArray(rv) ? JSON.stringify(rv) === JSON.stringify(v) : rv === v;
    return s + (igual ? 0.9 ** i * (r.nicho === nicho ? 1 : 0.5) : 0);
  }, 0);
  const giro = hash(`${chave}|${campo}`) % base.length;
  return base.map((v, i) => ({ v, u: uso(v), o: (i - giro + base.length) % base.length + i * 0.01 }))
    .sort((a, b) => a.u - b.u || a.o - b.o)[0].v;
}

/** As opções de um campo que a direção aceita (o padrão dela primeiro, depois as outras que não são proibidas). */
function opcoesDaDirecao(direcao, campo) {
  const d = F.DIRECOES[direcao];
  const padrao = (d.padrao[campo] || []).filter(v => F.permitido(direcao, campo, v));
  return { padrao, todas: [...padrao, ...(F.OPCOES[campo] || []).filter(v => !padrao.includes(v) && F.permitido(direcao, campo, v))] };
}

// ─── Reserva (sem IA) ─────────────────────────────────────────────────────────
/**
 * A direção completa sem IA, no formato do pedido (campos simples): o padrão da direção, campo a campo, com a opção
 * menos usada nos sites recentes. A paleta: a da direção (no modo escuro quando as fotos são escuras e a direção tem
 * um), com a cor da marca tirada das fotos reais quando uma delas tem uma cor forte.
 * ctx: { nicho, chave, recentes (DNAs, do mais novo ao mais velho), fotos (sinais.leituraDasFotos) }.
 */
/** A paleta da direção num modo; fora do colorido, a cor forte das fotos da empresa vira a cor da marca. */
function paletaDaDirecao(d, modo, fotos = {}) {
  const p = { modo, ...d.padrao.paleta[modo] };
  // A cor da marca: a do logotipo da empresa (fotos.marca: as cores da análise da foto do logotipo, nos sites com as
  // fotos reais) e, sem ela, a cor forte das fotos
  const candidatas = [...(fotos.marca || []), ...(fotos.cores || [])];
  const forte = modo === 'colorido' ? null : candidatas.map(hex => ({ hex, ...cores.hsl(hex) })).find(x => x.s >= 0.38 && x.l >= 0.2 && x.l <= 0.65);
  if (forte) p.marca = forte.hex;
  return p;
}

function reservaDe(direcao, ctx = {}) {
  const d = F.DIRECOES[direcao] || F.DIRECOES.moderna;
  const op = { recentes: ctx.recentes || [], nicho: ctx.nicho || '', chave: ctx.chave || '' };
  const r = { direcao };
  for (const campo of CAMPOS) r[campo] = menosUsada(opcoesDaDirecao(direcao, campo).padrao, campo, op);
  // A primeira dobra precisa caber nas fotos da empresa (o adaptador do nicho sabe; a tipográfica sempre cabe)
  const cabe = dobraCabeDe(ctx);
  if (!cabe(r.primeira_dobra)) {
    const { padrao, todas } = opcoesDaDirecao(direcao, 'primeira_dobra');
    const lista = padrao.filter(cabe).length ? padrao.filter(cabe) : todas.filter(cabe);
    r.primeira_dobra = menosUsada(lista.length ? lista : ['tipografica'], 'primeira_dobra', op);
  }
  r.tipografia = menosUsada(d.padrao.tipografia.filter(t => fontes.TIPOGRAFIAS[t]), 'tipografia', op);
  r.detalhe = menosUsada(d.padrao.detalhe.filter(x => !x || fontes.detalheCabe(r.tipografia, x)), 'detalhe', op) || '';
  r.elementos = menosUsada(d.padrao.elementos, 'elementos', op);
  const modos = Object.keys(d.padrao.paleta);
  const f = ctx.fotos || {};
  const modo = f.total && f.luz && f.luz < 0.22 && modos.includes('escuro') ? 'escuro' : modos[0];
  const p = paletaDaDirecao(d, modo, f);
  Object.assign(r, { modo: p.modo, cor_fundo: p.fundo, cor_texto: p.tinta, cor_marca: p.marca, cor_destaque: p.acento, cor_escura: p.escuro });
  r.secundario = '';
  r.plano = [];
  r.css = '';
  return r;
}

/** A primeira dobra cabe nas fotos da empresa? (pelo adaptador do nicho; sem ele, todas cabem) */
const dobraCabeDe = (ctx = {}) => (ctx.adaptador && ctx.adaptador.dobraCabe ? (v) => ctx.adaptador.dobraCabe(v, ctx) : () => true);

// ─── Conferência ──────────────────────────────────────────────────────────────
/**
 * O DNA conferido. bruto: a resposta da IA (campos simples, como no pedido); ctx: { nicho, chave, curta (a lista curta
 * de sinais.js), permitidas (as direções que a empresa comporta), recentes, fotos, adaptador (o do nicho: o plano de
 * navegação), fatos (o que o adaptador precisa saber da empresa), origem, fotos2 (o site foi montado com as fotos reais:
 * src/site/criativo/fotos.js; ganha a marca fotos: 2 e a composição da primeira dobra na tela), titulo (o da abertura:
 * a composição só põe a foto ao lado dele no celular quando a maior palavra cabe) }.
 * Devolve { dna, trocas } (cada troca: o que veio, o que ficou e por quê).
 */
function normalizar(bruto = {}, ctx = {}) {
  const trocas = [];
  const b = bruto || {};
  const curta = (ctx.curta && ctx.curta.lista) || [];
  const permitidas = ctx.permitidas || Object.keys(F.DIRECOES);
  let direcao = F.DIRECOES[b.direcao] && permitidas.includes(b.direcao) ? b.direcao : '';
  if (!direcao) {
    direcao = (curta[0] && curta[0].id) || 'moderna';
    if (b.direcao) trocas.push(`direção: ${texto(b.direcao, 30)} → ${direcao} (${F.DIRECOES[b.direcao] ? 'a empresa não comporta essa direção (fotos)' : 'não existe no catálogo'})`);
  }
  const d = F.DIRECOES[direcao];
  const reserva = reservaDe(direcao, ctx);
  const escolha = {};
  for (const campo of CAMPOS) {
    const v = b[campo];
    const valido = (F.OPCOES[campo] || []).includes(v);
    if (valido && F.permitido(direcao, campo, v)) { escolha[campo] = v; continue; }
    escolha[campo] = reserva[campo];
    if (v) trocas.push(`${campo}: ${texto(v, 30)} → ${reserva[campo]} (${valido ? `não combina com ${d.nome.toLowerCase()}` : 'opção desconhecida'})`);
  }
  if (!dobraCabeDe(ctx)(escolha.primeira_dobra)) {
    trocas.push(`primeira_dobra: ${escolha.primeira_dobra} → ${reserva.primeira_dobra} (as fotos da empresa não comportam essa composição)`);
    escolha.primeira_dobra = reserva.primeira_dobra;
  }
  // Tipografia: da direção (ou do padrão dela) e não proibida; o detalhe só quando combina e cabe
  let tipografia = fontes.TIPOGRAFIAS[b.tipografia] ? b.tipografia : '';
  const tipCombina = (t) => (fontes.TIPOGRAFIAS[t].estilos.includes(direcao) || d.padrao.tipografia.includes(t)) && F.permitido(direcao, 'tipografia', t);
  if (!tipografia || !tipCombina(tipografia)) {
    if (b.tipografia) trocas.push(`tipografia: ${texto(b.tipografia, 30)} → ${reserva.tipografia} (${tipografia ? `não combina com ${d.nome.toLowerCase()}` : 'não existe no catálogo'})`);
    tipografia = reserva.tipografia;
  }
  let detalhe = b.detalhe && b.detalhe !== 'nenhum' ? String(b.detalhe) : '';
  if (detalhe && (!fontes.DETALHES[detalhe] || !fontes.DETALHES[detalhe].estilos.includes(direcao) || !F.permitido(direcao, 'detalhe', detalhe) || !fontes.detalheCabe(tipografia, detalhe))) {
    trocas.push(`detalhe: ${texto(detalhe, 20)} → nenhum (não combina ou não cabe na tipografia)`);
    detalhe = '';
  }
  // Elementos gráficos: até 3, da lista e permitidos
  let elementos = [...new Set((Array.isArray(b.elementos) ? b.elementos : []).filter(e => F.OPCOES.elementos.includes(e)))];
  const fora = elementos.filter(e => !F.permitido(direcao, 'elementos', e));
  if (fora.length) trocas.push(`elementos: ${fora.join(', ')} saíram (não combinam com ${d.nome.toLowerCase()})`);
  elementos = elementos.filter(e => F.permitido(direcao, 'elementos', e)).slice(0, 3);
  if (!elementos.length) elementos = [...reserva.elementos];
  // Paleta: as 5 cores conferidas (o contraste é garantido nos tons: cores.js)
  const pedida = { modo: b.modo, fundo: b.cor_fundo, tinta: b.cor_texto, marca: b.cor_marca, acento: b.cor_destaque, escuro: b.cor_escura };
  // A IA pediu outro modo que a direção tem (escuro, colorido): a reserva passa a ser a paleta da direção nesse modo
  const outroModo = b.modo && b.modo !== reserva.modo && d.padrao.paleta[b.modo];
  const reservaPaleta = outroModo
    ? paletaDaDirecao(d, b.modo, ctx.fotos || {})
    : { modo: reserva.modo, fundo: reserva.cor_fundo, tinta: reserva.cor_texto, marca: reserva.cor_marca, acento: reserva.cor_destaque, escuro: reserva.cor_escura };
  const paleta = cores.normalizar(pedida, reservaPaleta);
  if (b.modo && paleta.modo !== b.modo) trocas.push(`paleta: modo ${texto(b.modo, 12)} → ${paleta.modo} (o fundo não tinha cor para o modo colorido ou o modo não existe)`);
  const secundario = F.OPCOES.secundario.includes(b.secundario) ? b.secundario : '';
  const conceito = {
    nome: texto(b.conceito, 60) || d.nome,
    resumo: texto(b.resumo, 240) || d.resumo,
    porque: texto(b.porque, 320) || ((curta.find(x => x.id === direcao) || {}).motivos || []).join('; ')
  };
  // A composição da primeira dobra na tela: o lado da foto no computador e o arranjo do celular, os menos repetidos nos
  // sites recentes (src/site/criativo/composicao.js). Só nos sites com as fotos reais; os outros ficam como estavam
  const comp = ctx.fotos2 ? composicao.campos(composicao.escolher({ primeira_dobra: escolha.primeira_dobra, nicho: ctx.nicho || '' }, { recentes: ctx.recentes || [], nicho: ctx.nicho || '', chave: ctx.chave || '', titulo: ctx.titulo || '' })) : {};
  // E o tom do lado do texto (o claro, a cor da marca ou o escuro), o menos usado nos sites recentes: a primeira tela de
  // um site deixa de parecer a do outro (a avaliação de verdade: "a mesma composição em espelho")
  if (ctx.fotos2) {
    const tom = composicao.escolherTom({ primeira_dobra: escolha.primeira_dobra, paleta, direcao, nicho: ctx.nicho || '' }, { recentes: ctx.recentes || [], nicho: ctx.nicho || '', chave: ctx.chave || '' });
    if (tom) comp.dobra_tom = tom;
    // E a peça ao lado do texto (os próximos horários ou os serviços da casa), a menos usada nos sites recentes: a coluna
    // do texto deixa de repetir a do site anterior (a avaliação de verdade: "o mesmo cartão de próximos horários")
    const peca = composicao.escolherPeca({ nicho: ctx.nicho || '' }, { recentes: ctx.recentes || [], nicho: ctx.nicho || '', chave: ctx.chave || '' });
    if (peca) comp.dobra_peca = peca;
    // E o destaque da palavra dos títulos (o da direção, reto, com traço ou liso), o menos usado nos sites recentes: o
    // itálico colorido deixa de se repetir em todo site (a avaliação de verdade, a quinta rodada)
    comp.dobra_destaque = composicao.escolherDestaque({ nicho: ctx.nicho || '' }, { recentes: ctx.recentes || [], chave: ctx.chave || '' });
  }
  const dna = {
    versao: VERSAO, nicho: ctx.nicho || '', direcao, origem: ctx.origem || 'ia',
    conceito, personalidade: texto(b.personalidade, 140), sensacao: texto(b.sensacao, 140),
    paleta, tipografia, detalhe,
    foto: { tratamento: escolha.foto_tratamento, enquadramento: escolha.foto_enquadramento },
    elementos,
    primeira_dobra: escolha.primeira_dobra, ...comp, cabecalho: escolha.cabecalho, barra_celular: escolha.barra_celular, titulos: escolha.titulos,
    // No celular, a foto da primeira dobra antes do texto (src/site/criativo-movel.css). Os sites feitos antes não têm a
    // marca e ficam como estavam
    movel: 'foto',
    // As peças revistas na metodologia nova de qualidade (src/site/criativo-pecas.css e a ilustração da abertura
    // tipográfica: src/site/criativo/arte.js; tokens.VERSAO_PECAS). Os sites feitos antes não têm a marca e ficam como estavam
    // Com as fotos reais, as peças revistas pela avaliação de verdade com a IA (tokens.comPecas3: a numeração das seções,
    // os próximos horários uma vez só, a abertura sem o horário de funcionamento e a abertura editorial)
    pecas: ctx.fotos2 ? 3 : 2,
    // As fotos reais da empresa (src/site/criativo/fotos.js: as autorizadas e as do Google ao vivo, sem imagem de banco
    // e sem texto por cima de foto do Google; src/site/fotos-vivo.js comFotosReais). Só nos sites montados com a escolha
    // nova; os feitos antes não têm a marca e ficam como estavam
    ...(ctx.fotos2 ? { fotos: 2 } : {}),
    // Só fotos reais (a regra absoluta da GBL): nada desenhado no lugar de foto. Sem a ilustração da abertura
    // tipográfica, sem quadro com iniciais no lugar do retrato e sem ícone grande no lugar da foto de um item; a seção
    // sem foto é redesenhada só com tipografia (src/site/criativo-reais.css; tokens.comReais). Vem com as fotos reais;
    // os sites feitos antes ganham a marca na mudança de previa.marcarSoFotosReais
    ...(ctx.fotos2 ? { reais: 1 } : {}),
    // Pizzaria: os pedidos online (src/pedidos: o cardápio com o carrinho, a finalização, o acompanhamento e o painel de
    // pedidos). Os sites feitos antes não têm a marca e ficam como estavam (a correção da metodologia nova põe a marca)
    ...(ctx.nicho === 'pizzaria' ? { pedidos: 1 } : {}),
    botoes: { forma: escolha.botao_forma, preenchimento: escolha.botao_preenchimento, caixa: escolha.botao_caixa },
    secoes: { separador: escolha.separador, ritmo: escolha.ritmo, respiro: escolha.respiro, grade: escolha.grade, cantos: escolha.cantos },
    movimento: { estilo: escolha.movimento, intensidade: escolha.intensidade },
    comercial: { secundario },
    plano: [],
    lista: curta.map(x => x.id),
    css: ''
  };
  // Plano de navegação: o adaptador do nicho (as seções e os desenhos que o conteúdo comporta)
  if (ctx.adaptador) {
    const r = ctx.adaptador.normalizarPlano(b.plano, dna, ctx);
    dna.plano = r.plano;
    trocas.push(...r.trocas);
  }
  // O estilo exclusivo: conferido aqui, uma vez, e guardado já conferido
  const c = cssIA.conferir(b.css);
  dna.css = c.css;
  if (c.removidos.length) trocas.push(`estilo exclusivo: ${c.removidos.length} ${c.removidos.length > 1 ? 'regras fora do permitido saíram' : 'regra fora do permitido saiu'} (${c.removidos.slice(0, 3).join('; ')})`);
  dna.trocas = trocas.slice(0, 20);
  return { dna, trocas };
}

// ─── A direção de hoje (agendamento, painel e .zip) ──────────────────────────
// A abertura de hoje mais próxima de cada primeira dobra (as páginas de hoje e as fotos escolhidas por composição)
const ABERTURA = {
  ponta: 'imersiva', cartao: 'imersiva', revista: 'imersiva', dividida: 'dividida', moldura: 'dividida', assimetrica: 'dividida', arco: 'dividida',
  editorial: 'editorial', panoramica: 'editorial', letreiro: 'editorial', colagem: 'mosaico', tipografica: 'tipografica'
};
// Odontologia: a identidade de hoje que acompanha cada direção (as fotos do banco e os textos de orientação dependem dela)
const IDENTIDADE_OD = {
  luxo: 'altopadrao', minimalista: 'sofisticada', editorial: 'sofisticada', moderna: 'moderna', classica: 'especializada', urbana: 'moderna',
  tecnologica: 'moderna', humanizada: 'familiar', organica: 'familiar', industrial: 'moderna', artesanal: 'familiar', imersiva: 'altopadrao',
  fotografica: 'moderna', institucional: 'multidisciplinar'
};
// A palavra que abre o estilo de hoje e leva a essa identidade (src/site/odontologia.js: identidadeDe)
const PALAVRA_OD = { altopadrao: 'Premium', sofisticada: 'Elegante', moderna: 'Moderna', familiar: 'Acolhedora', especializada: 'Especializada', multidisciplinar: 'Integrada', infantil: 'Infantil' };

/** A identidade de hoje da clínica (odontologia), pela direção e pelos dados (crianças e especialidade no nome). */
function identidadeOd(dna, lead = {}) {
  const nome = semAcento(lead.name);
  if (/kids|crianc|infantil|odontopediat|baby|bebe/.test(nome)) return 'infantil';
  if (dna.direcao === 'humanizada' && (lead.services || []).some(x => x && x.label === 'Bom para crianças' && x.value === true)) return 'infantil';
  if (/ortodon|\borto\b|implant|endodon/.test(nome) && ['classica', 'tecnologica', 'institucional', 'minimalista'].includes(dna.direcao)) return 'especializada';
  return IDENTIDADE_OD[dna.direcao] || 'moderna';
}

/**
 * O estilo da direção de hoje: o nome da direção e o conceito; na odontologia, a palavra da identidade de hoje vem
 * primeiro (ela escolhe as fotos do banco e os textos de orientação).
 */
function estiloLegado(direcao, nicho, lead = {}, conceito = '') {
  const dir = F.DIRECOES[direcao] || F.DIRECOES.moderna;
  // O conceito só entra quando diz algo além do nome da direção (sem IA, os dois são iguais)
  const extra = conceito && conceito.trim().toLowerCase() !== dir.nome.toLowerCase() ? `: ${conceito.trim()}` : '';
  let estilo = `${dir.nome}${extra}`;
  if (nicho === 'odontologia') estilo = `${PALAVRA_OD[identidadeOd({ direcao }, lead)]} · ${estilo}`;
  return estilo.slice(0, 140);
}

/**
 * A direção de hoje que acompanha o DNA (o que as páginas de agendamento, do painel e o .zip leem: paleta, cor da
 * marca, fontes, cantos, abertura e o estilo, que leva à identidade de hoje). fotos: { capa, foco, fotos } do pedido.
 */
function paraDirecao(dna, nicho, { capa = 0, foco = 'centro', fotos = [], lead = {} } = {}) {
  let abertura = ABERTURA[dna.primeira_dobra] || 'dividida';
  if (!capa && abertura !== 'tipografica') abertura = 'tipografica';
  return {
    estilo: estiloLegado(dna.direcao, nicho, lead, dna.conceito.nome),
    fontes: fontes.parLegado(dna.tipografia, nicho),
    paleta: cores.paletaLegada(dna.paleta, nicho),
    corMarca: dna.paleta.marca,
    cantos: dna.secoes.cantos === 'retos' ? 'retos' : 'suaves',
    abertura,
    topo: dna.cabecalho === 'transparente' && abertura === 'imersiva' ? 'transparente' : 'solido',
    capa: abertura === 'tipografica' ? 0 : capa,
    foco,
    fotos
  };
}

// ─── Resumos ──────────────────────────────────────────────────────────────────
const NOMES_CAMPO = {
  primeira_dobra: 'primeira dobra', cabecalho: 'cabeçalho', barra_celular: 'barra do celular', titulos: 'títulos', botao_forma: 'botões',
  separador: 'separadores', ritmo: 'ritmo dos fundos', respiro: 'respiro', grade: 'grade', cantos: 'cantos', movimento: 'movimento',
  foto_tratamento: 'tratamento das fotos', foto_enquadramento: 'enquadramento', tipografia: 'tipografia', paleta: 'paleta', elementos: 'elementos gráficos',
  plano: 'ordem e desenho das seções', direcao: 'direção'
};
/** O resumo do DNA em texto (a ficha, a revisão e a melhoria da IA; sem o CSS). */
function resumo(dna) {
  if (!dna) return '';
  const d = F.DIRECOES[dna.direcao];
  const tip = fontes.TIPOGRAFIAS[dna.tipografia];
  return [
    `Direção: ${d.nome} — ${dna.conceito.nome}. ${dna.conceito.resumo}`,
    dna.conceito.porque ? `Por que combina: ${dna.conceito.porque}` : '',
    `Paleta: ${cores.resumo(dna.paleta)}. Tipografia: ${tip ? tip.nome : dna.tipografia}${dna.detalhe ? ` + detalhe ${fontes.DETALHES[dna.detalhe].nome}` : ''}.`,
    `Primeira dobra: ${dna.primeira_dobra}. Cabeçalho: ${dna.cabecalho}. Títulos: ${dna.titulos}. Botões: ${dna.botoes.forma}, ${dna.botoes.preenchimento}${dna.botoes.caixa === 'alta' ? ', em maiúsculas' : ''}.`,
    `Seções: separador ${dna.secoes.separador}, ritmo ${dna.secoes.ritmo}, respiro ${dna.secoes.respiro}, grade ${dna.secoes.grade}, cantos ${dna.secoes.cantos}. Movimento: ${dna.movimento.estilo} (${dna.movimento.intensidade}).`,
    `Fotos: ${dna.foto.tratamento}, ${dna.foto.enquadramento}. Elementos: ${dna.elementos.join(', ')}.`,
    dna.plano.length ? `Plano: ${dna.plano.map(s => `${s.secao} (${s.desenho}${s.tom && s.tom !== 'base' ? `, fundo ${s.tom}` : ''})`).join(' > ')}.` : ''
  ].filter(Boolean).join('\n');
}

/** O DNA numa linha (o pedido da IA lista assim as direções dos últimos sites). */
function resumoCurto(dna) {
  if (!dna) return '';
  const d = F.DIRECOES[dna.direcao];
  const plano = (dna.plano || []).filter(s => s.secao !== 'rodape').slice(0, 6).map(s => `${s.secao} ${s.desenho}`).join(' > ');
  return `${dna.direcao} (${d ? d.nome : dna.direcao}, ${dna.nicho || 'outro nicho'}): primeira dobra ${dna.primeira_dobra}, cabeçalho ${dna.cabecalho}, paleta ${dna.paleta.modo} com a marca ${dna.paleta.marca}, tipografia ${dna.tipografia}, títulos ${dna.titulos}, botões ${dna.botoes.forma} ${dna.botoes.preenchimento}${plano ? `; plano: ${plano}` : ''}`;
}

// ─── Comparação e troca ──────────────────────────────────────────────────────
// Pesos de cada campo na distância entre dois DNAs (a primeira dobra e o plano pesam mais: são o que mais se vê)
const PESOS = {
  direcao: 1.5, primeira_dobra: 3, cabecalho: 1.5, barra_celular: 0.5, titulos: 1.5, botao_forma: 1, botao_preenchimento: 1, botao_caixa: 0.5,
  separador: 1, ritmo: 1, respiro: 0.5, grade: 1, cantos: 0.5, movimento: 0.5, intensidade: 0.25, foto_tratamento: 0.75, foto_enquadramento: 0.5,
  elementos: 1, tipografia: 2, detalhe: 0.25, paleta: 2.5, plano: 3
};
const TOTAL_PESOS = Object.values(PESOS).reduce((a, b) => a + b, 0);
/** A parte de cada campo na distância (0 = igual, 1 = diferente). */
function diferencas(a, b) {
  const r = {};
  for (const k of [...CAMPOS, 'direcao', 'detalhe']) r[k] = valorDe(a, k) === valorDe(b, k) ? 0 : 1;
  const ea = new Set(a.elementos); const eb = new Set(b.elementos);
  const inter = [...ea].filter(x => eb.has(x)).length;
  r.elementos = 1 - inter / Math.max(1, new Set([...ea, ...eb]).size);
  const ta = fontes.TIPOGRAFIAS[a.tipografia]; const tb = fontes.TIPOGRAFIAS[b.tipografia];
  r.tipografia = a.tipografia === b.tipografia ? 0 : ta && tb && ta.tit[0] === tb.tit[0] ? 0.5 : ta && tb && ta.txt[0] === tb.txt[0] ? 0.8 : 1;
  const pa = a.paleta; const pb = b.paleta;
  r.paleta = Math.min(1, (pa.modo === pb.modo ? 0 : 0.4) + 1.6 * cores.distancia(pa.marca, pb.marca) + 0.8 * cores.distancia(pa.fundo, pb.fundo));
  // Plano: o desenho de cada tipo de seção que os dois têm e a ordem
  const da = new Map((a.plano || []).map(s => [s.secao, s.desenho])); const db = new Map((b.plano || []).map(s => [s.secao, s.desenho]));
  const comuns = [...da.keys()].filter(k => db.has(k));
  const desenhos = comuns.length ? comuns.filter(k => da.get(k) !== db.get(k)).length / comuns.length : 1;
  const ordemA = (a.plano || []).map(s => s.secao).filter(k => db.has(k)).join('>');
  const ordemB = (b.plano || []).map(s => s.secao).filter(k => da.has(k)).join('>');
  r.plano = 0.7 * desenhos + 0.3 * (ordemA === ordemB ? 0 : 1);
  return r;
}
/** Distância entre dois DNAs (0 = iguais, 1 = nada em comum). */
function distancia(a, b) {
  if (!a || !b) return 1;
  const r = diferencas(a, b);
  return Object.entries(PESOS).reduce((s, [k, p]) => s + p * (r[k] || 0), 0) / TOTAL_PESOS;
}
/** Os campos em que dois DNAs são iguais, do que mais pesa para o que menos pesa (para o aviso e a correção). */
function iguaisEm(a, b) {
  const r = diferencas(a, b);
  return Object.keys(PESOS).filter(k => r[k] <= 0.25).sort((x, y) => PESOS[y] - PESOS[x]);
}

/**
 * Troca os campos pedidos por outra opção da mesma direção (a correção da semelhança, sem IA): em cada campo, uma
 * opção do padrão da direção (o que mais combina com ela) e, sem opção nova nele, uma das outras que ela aceita;
 * sempre diferente da atual e da do site parecido, e a menos usada nos recentes. campos: nomes de CAMPOS e
 * 'tipografia', 'paleta' (gira a cor da marca para o destaque e troca o modo quando a direção tem outro), 'elementos'
 * e 'plano' (o adaptador troca o desenho das seções iguais). parecido: o DNA do site parecido.
 * Nos DNAs com a composição da primeira dobra na tela (src/site/criativo/composicao.js), 'composicao' olha primeiro o
 * lado da foto no computador e o arranjo do celular: quando eles repetiam os do site parecido e outros deixam a primeira
 * tela diferente nas duas larguras, sem repetir a de outro site recente, só eles trocam e a primeira dobra escolhida
 * fica (a troca dela no mesmo pedido é pulada). Senão, a primeira dobra troca pela que deixa a primeira tela menos
 * repetida nos sites recentes (as da direção primeiro; as outras que ela aceita só quando repetem bem menos), e a
 * composição é escolhida de novo para ela.
 * Devolve { dna, trocas }.
 */
function mutar(dna, campos, { parecido = null, recentes = [], adaptador = null, ctx = {} } = {}) {
  const novo = JSON.parse(JSON.stringify(dna));
  const trocas = [];
  const op = { recentes, nicho: dna.nicho, chave: `${ctx.chave || ''}|mutar` };
  const d = F.DIRECOES[dna.direcao];
  const comComp = composicao.tem(novo);
  const daComp = { recentes, nicho: dna.nicho, chave: `${ctx.chave || ''}|mutar`, evitar: parecido, titulo: ctx.titulo || '' };
  // O tom da abertura junto com a composição (os sites com as peças 3): o menos usado, diferente do site parecido quando dá
  const comTom = comComp && Number(novo.pecas) >= 3;
  const tomNovo = (alvo) => {
    if (!comTom) return alvo;
    const tom = composicao.escolherTom(alvo, { recentes, nicho: dna.nicho, chave: `${ctx.chave || ''}|mutar`, evitar: parecido });
    if (tom) alvo.dobra_tom = tom;
    else delete alvo.dobra_tom;
    // A peça ao lado do texto também (só nos DNAs que já têm o campo: os sites de antes ficam com os horários)
    if ('dobra_peca' in dna) {
      const peca = composicao.escolherPeca(alvo, { recentes, nicho: dna.nicho, chave: `${ctx.chave || ''}|mutar`, evitar: parecido });
      if (peca) alvo.dobra_peca = peca;
    }
    // E o destaque da palavra dos títulos (só nos DNAs que já têm o campo)
    if ('dobra_destaque' in dna) alvo.dobra_destaque = composicao.escolherDestaque(alvo, { recentes, chave: `${ctx.chave || ''}|mutar`, evitar: parecido });
    return alvo;
  };
  // A composição na tela primeiro: ela repetia a do site parecido e a troca deixa as duas larguras diferentes, então só
  // ela troca e a primeira dobra fica
  let compResolveu = false;
  if (comComp && campos.includes('composicao') && parecido) {
    const m = composicao.melhor(novo, daComp);
    const escolha = composicao.campos(m);
    const dele = composicao.classes(parecido);
    compResolveu = composicao.colisao(composicao.classes(novo), dele) > 0 && composicao.colisao(composicao.classes({ ...novo, ...escolha }), dele) === 0 && m.repetidas === 0;
    if (compResolveu) {
      const depois = tomNovo({ ...novo, ...escolha });
      const t = composicao.troca(novo, depois, novo.primeira_dobra);
      Object.assign(novo, depois);
      if (!('dobra_tom' in depois)) delete novo.dobra_tom;
      if (t) trocas.push(t);
    }
  }
  let dobraMudou = false;
  for (const campo of campos) {
    if (campo === 'composicao' || (campo === 'primeira_dobra' && compResolveu)) continue;
    if (CAMPOS.includes(campo)) {
      const atual = valorDe(novo, campo);
      const { padrao, todas } = opcoesDaDirecao(dna.direcao, campo);
      const evitar = [atual, valorDe(parecido, campo)].filter(Boolean);
      // A primeira dobra só troca entre as que a empresa comporta (o adaptador sabe das fotos)
      const cabe = (v) => campo !== 'primeira_dobra' || !adaptador || adaptador.dobraCabe(v, ctx);
      const daDirecao = padrao.filter(v => cabe(v) && !evitar.includes(v));
      const outras = todas.filter(v => cabe(v) && !evitar.includes(v));
      const v = comComp && campo === 'primeira_dobra' ? dobraMenosRepetida(novo, daDirecao, outras, daComp, () => menosUsada(daDirecao.length ? daDirecao : outras, campo, op))
        : daDirecao.length ? menosUsada(daDirecao, campo, op) : outras.length ? menosUsada(outras, campo, op) : null;
      if (!v || v === atual) continue;
      aplicar(novo, campo, v);
      trocas.push(`${NOMES_CAMPO[campo] || campo}: ${atual} → ${v}`);
      if (campo === 'primeira_dobra') dobraMudou = true;
    } else if (campo === 'tipografia') {
      const opcoes = Object.keys(fontes.TIPOGRAFIAS).filter(t => (fontes.TIPOGRAFIAS[t].estilos.includes(dna.direcao) || d.padrao.tipografia.includes(t)) && F.permitido(dna.direcao, 'tipografia', t));
      const tit = (t) => fontes.TIPOGRAFIAS[t].tit[0];
      const v = menosUsada(opcoes.filter(t => t !== dna.tipografia && (!parecido || tit(t) !== tit(parecido.tipografia))), 'tipografia', op);
      if (!v) continue;
      trocas.push(`tipografia: ${dna.tipografia} → ${v}`);
      novo.tipografia = v;
      if (novo.detalhe && !fontes.detalheCabe(v, novo.detalhe)) novo.detalhe = '';
    } else if (campo === 'paleta') {
      const p = novo.paleta;
      const modos = Object.keys(d.padrao.paleta).filter(m => m !== p.modo);
      if (parecido && parecido.paleta.modo === p.modo && modos.length) {
        const r = d.padrao.paleta[modos[0]];
        novo.paleta = cores.normalizar({ modo: modos[0], ...r, marca: p.marca }, { modo: modos[0], ...r });
        trocas.push(`paleta: modo ${p.modo} → ${novo.paleta.modo}`);
      } else {
        novo.paleta = cores.normalizar({ ...p, marca: p.acento, acento: p.marca }, p);
        trocas.push(`paleta: a cor de destaque passou a ser a da marca (${p.acento})`);
      }
    } else if (campo === 'elementos') {
      const outros = (d.padrao.elementos.find(e => JSON.stringify(e) !== JSON.stringify(dna.elementos) && (!parecido || JSON.stringify(e) !== JSON.stringify(parecido.elementos)))) || null;
      if (!outros) continue;
      trocas.push(`elementos: ${dna.elementos.join(', ')} → ${outros.join(', ')}`);
      novo.elementos = [...outros];
    } else if (campo === 'plano' && adaptador) {
      const r = adaptador.variarPlano(novo, { parecido, recentes, ctx });
      novo.plano = r.plano;
      trocas.push(...r.trocas);
    }
  }
  // A primeira dobra nova (ou a composição pedida sem resolver sozinha): o lado e o arranjo escolhidos de novo para ela
  if (comComp && !compResolveu && (dobraMudou || campos.includes('composicao'))) {
    const antes = { ...novo };
    Object.assign(novo, composicao.campos(composicao.escolher(novo, daComp)));
    tomNovo(novo);
    const t = composicao.troca(antes, novo, novo.primeira_dobra);
    if (t) trocas.push(t);
  }
  return { dna: novo, trocas };
}
/**
 * Com a composição da primeira dobra no DNA: entre as primeiras dobras possíveis, a que, com o melhor lado e arranjo,
 * deixa a primeira tela menos repetida nos sites recentes (composicao.melhor). As da direção primeiro; uma das outras
 * que a direção aceita só quando repete pelo menos meio site a menos. A abertura com foto não vira a tipográfica
 * enquanto houver outra com foto (a regra das fotos reais: com foto da empresa, a abertura usa a foto). Empate: a de
 * sempre (a menos usada, preferida()).
 */
const OUTRA_DIRECAO = 0.5;
function dobraMenosRepetida(dna, daDirecao, outras, opts, preferida) {
  let lista = [...daDirecao.map(v => ({ v, extra: 0 })), ...outras.filter(v => !daDirecao.includes(v)).map(v => ({ v, extra: OUTRA_DIRECAO }))];
  const comFoto = lista.filter(x => x.v !== 'tipografica');
  if (dna.primeira_dobra !== 'tipografica' && comFoto.length) lista = comFoto;
  if (!lista.length) return null;
  const pref = preferida();
  const conta = lista.map((x) => {
    const m = composicao.melhor({ ...dna, primeira_dobra: x.v }, opts);
    return { ...x, p: m.repetidas + 0.2 * m.pontos + x.extra, pref: x.v === pref ? 0 : 1 };
  });
  return conta.sort((a, b) => a.p - b.p || a.pref - b.pref)[0].v;
}
function aplicar(dna, campo, v) {
  switch (campo) {
    case 'botao_forma': dna.botoes.forma = v; break;
    case 'botao_preenchimento': dna.botoes.preenchimento = v; break;
    case 'botao_caixa': dna.botoes.caixa = v; break;
    case 'separador': case 'ritmo': case 'respiro': case 'grade': case 'cantos': dna.secoes[campo] = v; break;
    case 'movimento': dna.movimento.estilo = v; break;
    case 'intensidade': dna.movimento.intensidade = v; break;
    case 'foto_tratamento': dna.foto.tratamento = v; break;
    case 'foto_enquadramento': dna.foto.enquadramento = v; break;
    default: dna[campo] = v;
  }
}

module.exports = {
  VERSAO, CAMPOS, TONS, NOMES_CAMPO, PESOS, ABERTURA, IDENTIDADE_OD, PALAVRA_OD, criativoDe, normalizar, reservaDe, paraDirecao, estiloLegado, identidadeOd, resumo, resumoCurto,
  distancia, diferencas, iguaisEm, mutar, aplicar, menosUsada, valorDe, opcoesDaDirecao, hash
};
