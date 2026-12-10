/**
 * Barbearia no motor novo (projetos com projeto.criativo): o plano de navegação, a distribuição das fotos e a página.
 *
 * - PLANO: as seções da barbearia (servicos, sobre, equipe, galeria, agende, faixa_agenda, duvidas, localizacao e
 *   final) e, em cada uma, um desenho da família do motor (oferta, sobre, equipe...). O plano é o comum aos nichos sem a
 *   estrutura de hoje (src/site/criativo/plano.js): o conteúdo decide o que cabe (a galeria só com 3 fotos ou mais, a
 *   equipe só com o agendamento online, as abas pedem 5 serviços em 2 categorias...) e a correção automática pelas
 *   medições no navegador troca o desenho que deu problema e põe convites e fotos no meio dos trechos longos.
 * - FOTOS: só as do Google (a barbearia não tem banco de imagens ilustrativas), cada uma uma vez só (as quase iguais
 *   saem pela assinatura): a primeira dobra (a colagem leva mais duas), o Sobre, a galeria (3, 6 ou 9) e o final. Sem
 *   foto boa, a primeira dobra é a tipográfica. Os créditos citam só as fotos que aparecem.
 * - PÁGINA: tudo o que a barbearia tem hoje, nas peças do motor novo (src/site/criativo/componentes.js): serviços com a
 *   duração e o "Valor a definir" na demonstração (no oficial, os preços da agenda), o "Agendar" de cada serviço, a
 *   equipe (os profissionais de exemplo na demonstração, sem foto de pessoa), os próximos horários livres só na
 *   demonstração, as etiquetas "exemplo" e nada sobre avaliações. Sem agendamento online (site exportado sem a versão
 *   oficial ativa), os botões levam ao contato.
 */
const P = require('../pagina');
const pj = require('../projeto');
const od = require('../odontologia');
const bb = require('../barbearia');
const { icone } = require('../icones');
const M = require('../../agenda/motor');
const exemplo = require('../../agenda/exemplo');
const D = require('./dna');
const fontes = require('./fontes');
const C = require('./componentes');
const AR = require('./arte');
const TK = require('./tokens');
const CM = require('./comum');
const PL = require('./plano');

const I = od.interno;
const { esc } = P;

// ─── As seções da barbearia ───────────────────────────────────────────────────
// Seção → a família de desenhos do motor
const FAMILIA = {
  servicos: 'oferta', sobre: 'sobre', equipe: 'equipe', galeria: 'galeria', agende: 'convite', faixa_agenda: 'faixa',
  duvidas: 'duvidas', localizacao: 'local', final: 'final'
};
// Outros nomes que a IA usa para as seções
const APELIDOS = {
  oferta: 'servicos', catalogo: 'servicos', cortes: 'servicos', tratamentos: 'servicos', cardapio: 'servicos', barbearia: 'sobre',
  clinica: 'sobre', historia: 'sobre', profissionais: 'equipe', barbeiros: 'equipe', fotos: 'galeria', estrutura: 'galeria',
  ambiente: 'galeria', convite: 'agende', agendamento: 'agende', agendar: 'agende', faixa: 'faixa_agenda', perguntas: 'duvidas',
  faq: 'duvidas', local: 'localizacao', contato: 'localizacao', mapa: 'localizacao', chamada_final: 'final'
};
const NOME = {
  servicos: 'serviços', sobre: 'sobre', equipe: 'equipe', galeria: 'galeria', agende: 'agendamento', faixa_agenda: 'faixa de agendamento',
  duvidas: 'dúvidas', localizacao: 'localização', final: 'final', rodape: 'rodapé'
};
// Os desenhos da primeira dobra que pedem a foto deitada (a foto de ponta a ponta e as faixas largas)
const DOBRA_DEITADA = ['ponta', 'cartao', 'revista', 'panoramica', 'editorial'];
// As primeiras dobras com o texto sobre a foto (o cabeçalho transparente só sobre elas)
const SOBRE_FOTO = ['ponta', 'revista', 'cartao'];
// O final sem foto
const SEM_FOTO_FINAL = ['tipografico', 'faixa_cor'];

const deitada = (f) => Boolean(f) && f.w >= f.h * 1.15;
const temPreco = (s) => Boolean(s) && s.preco !== null && s.preco !== undefined && s.preco !== '' && isFinite(s.preco) && Number(s.preco) >= 0;

// ─── Serviços e fotos ─────────────────────────────────────────────────────────
/**
 * Os serviços da página: na demonstração, os do projeto com a duração estimada de cada um (os mesmos do agendamento de
 * exemplo: s1, s2...); no site oficial com a versão oficial ativa, os ativos e revisados da agenda de verdade, com o
 * preço que a barbearia cadastrou. Devolve { itens [{ id, nome, descricao, categoria, icone, origem }], dados (a
 * duração e o preço de cada um, na mesma ordem) }.
 */
function servicosDaPagina(c) {
  if (c.agendaReal) {
    const ativos = (c.demo().servicos || []).filter(s => s.ativo !== false && !s.revisar);
    return {
      itens: ativos.map(s => ({ id: s.id, nome: s.nome, descricao: s.descricao || '', categoria: s.categoria || 'Serviços', icone: s.icone || 'tesoura', origem: 'barbearia' })),
      dados: ativos
    };
  }
  const itens = ((c.t.catalogo && c.t.catalogo.itens) || []).map((i, k) => ({ ...i, id: `s${k + 1}`, categoria: i.categoria || 'Serviços', icone: i.icone || 'tesoura' }));
  return { itens, dados: exemplo.servicosDoSite(c.projeto) };
}

/** A composição das fotos (src/site/barbearia.js: fotosDoSite) para a primeira dobra: a colagem leva mais duas. */
const composicao = (dobra) => (dobra === 'colagem' ? 'mosaico' : 'recorte');
/**
 * As fotos da página para a primeira dobra: { capa (null na tipográfica: a foto fica livre para as seções), extras
 * (as da colagem), sobre, galeria, final }. As regras do site da barbearia (fotosDoSite: cada foto uma vez só, as quase
 * iguais fora, a galeria com 3, 6 ou 9 e, com 3 fotos livres, o Sobre sem foto), com o final de preferência numa foto
 * deitada (os finais com foto de ponta a ponta pedem a deitada). comGaleria: a página tem a galeria.
 */
function fotosPara(c, dobra, { comGaleria = true } = {}) {
  const capa = dobra === 'tipografica' ? null : c.capa;
  const f = bb.fotosDoSite({ ...c, capa }, composicao(dobra), { comGaleria });
  // As fotos que sobraram (sem as quase iguais às que a página já usa)
  const dh = (x) => ((c.pv.fotos || [])[x.k] || {}).dh;
  const usadas = [capa, ...f.hero, f.sobre, ...f.galeria].filter(Boolean);
  const sobras = [];
  for (const x of c.usaveis) {
    if (usadas.includes(x) || [...usadas, ...sobras].some(u => bb.distancia(dh(u), dh(x)) <= bb.QUASE_IGUAIS)) continue;
    sobras.push(x);
  }
  let galeria = f.galeria;
  let final = sobras.find(deitada) || sobras[0] || null;
  // Só sobrou foto em pé: a galeria fica com ela e cede ao final a última deitada dela
  if (final && !deitada(final)) {
    const troca = [...galeria].reverse().find(deitada);
    if (troca) { galeria = galeria.map(x => (x === troca ? final : x)); final = troca; }
  }
  return { capa, extras: dobra === 'colagem' ? f.hero : [], sobre: f.sobre, galeria, final };
}
// fotos2 (os sites com as fotos reais): também se a foto do Sobre e a do final aceitam texto por cima (CM.aceitaTexto)
const fotoResumo = (x, fotos2) => (x ? { deitada: deitada(x), ...(fotos2 ? { texto: CM.aceitaTexto(true, x) } : {}) } : null);
const resumoDasFotos = (f, fotos2 = false) => ({ nGaleria: f.galeria.length, sobre: fotoResumo(f.sobre, fotos2), final: fotoResumo(f.final, fotos2) });

// ─── Fatos da barbearia (o que o plano e a primeira dobra comportam) ─────────
/** Os fatos de um contexto da página (P.contexto): serviços, categorias, agenda, equipe, dúvidas e fotos. */
function fatosDe(c) {
  const t = c.t;
  const serv = servicosDaPagina(c);
  const capa = c.capa;
  const f = {
    nServ: serv.itens.length,
    categorias: new Set(serv.itens.map(i => i.categoria)).size,
    agenda: Boolean(c.agenda),
    equipe: Boolean(c.agenda) && (c.demo().profissionais || []).some(p => p.ativo !== false),
    nPerguntas: ((t.perguntas && t.perguntas.itens) || []).length,
    capaGoogle: Boolean(capa),
    capaDeitada: deitada(capa),
    extrasGoogle: capa ? bb.fotosDoSite(c, 'mosaico').hero.length : 0,
    // A distribuição das fotos depende da primeira dobra (a colagem leva duas; a tipográfica deixa a capa livre)
    fotos: {
      padrao: resumoDasFotos(fotosPara(c, 'dividida'), c.fotos2),
      colagem: resumoDasFotos(fotosPara(c, 'colagem'), c.fotos2),
      tipografica: resumoDasFotos(fotosPara(c, 'tipografica'), c.fotos2)
    },
    // Os sites com as fotos reais: o texto por cima da capa só numa autorizada com o lado calmo. Eles saem com as peças
    // 3 (dna.js), que não usam na oferta os desenhos que pedem uma foto em cada serviço (nenhum tem foto)
    ...(c.fotos2 ? { fotos2: true, capaTexto: CM.aceitaTexto(true, capa), pecas3: true, fotosNaOferta: 0 } : {})
  };
  return { ...f, ...f.fotos.padrao };
}
/**
 * Os fatos da barbearia na demonstração. lead: com a prévia e o projeto (o DNA, se houver, é ignorado); opts.fotos2:
 * o site sai com as fotos reais (ao criar, antes do DNA com a marca).
 */
const fatos = (lead, opts = {}) => fatosDe(P.contexto(lead, opts.fotos2 ? { fotos2: true } : {}));
/** Os fatos com a distribuição das fotos da primeira dobra escolhida. */
function fatosDaDobra(f, dobra) {
  if (!f || !f.fotos) return f || {};
  return { ...f, ...f.fotos[dobra === 'colagem' ? 'colagem' : dobra === 'tipografica' ? 'tipografica' : 'padrao'] };
}

/** A primeira dobra cabe nas fotos da barbearia? (a tipográfica sempre cabe; sem banco de imagens, as outras pedem a capa) */
function dobraCabe(v, ctx = {}) {
  const f = ctx.fatos || {};
  if (v === 'tipografica') return true;
  if (!f.capaGoogle) return false;
  // Com as fotos reais, o texto por cima da capa só numa autorizada com o lado calmo (nunca sobre foto do Google)
  if (f.fotos2 && CM.TEXTO_NA_FOTO.dobra.includes(v) && !f.capaTexto) return false;
  if (v === 'colagem') return (f.extrasGoogle || 0) >= 2;
  if (DOBRA_DEITADA.includes(v)) return Boolean(f.capaDeitada);
  return true;
}

/** As seções que a barbearia tem (com conteúdo de verdade; a faixa de agendamento é opcional). */
function presentes(f) {
  const s = new Set(['sobre', 'agende', 'localizacao', 'final']);
  if (f.nServ) s.add('servicos');
  if (f.equipe) s.add('equipe');
  if ((f.nGaleria || 0) >= 3) s.add('galeria');
  if (f.nPerguntas) s.add('duvidas');
  return s;
}

/** O desenho cabe no conteúdo da barbearia? '' (cabe) ou o motivo. */
function motivoNaoCabe(secao, desenho, f) {
  const n = f.nServ || 0;
  if (secao === 'servicos') {
    // Peças 3: sem foto nos itens, os cartões, o mosaico e o carrossel viram caixas de texto iguais
    const semFoto = CM.ofertaPedeFoto(desenho, f);
    if (semFoto) return semFoto;
    if (desenho === 'abas') return n >= 5 && f.categorias >= 2 && f.categorias <= 6 ? '' : 'pede 5 serviços em 2 categorias ou mais';
    if (desenho === 'carrossel') return n >= 4 ? '' : 'pede 4 serviços ou mais';
    if (desenho === 'destaque' || desenho === 'mosaico') return n >= 3 ? '' : 'pede 3 serviços ou mais';
    if (['lista', 'tabela', 'indice'].includes(desenho)) return n >= 2 ? '' : 'pede 2 serviços ou mais';
    return '';
  }
  if (secao === 'sobre') {
    if (desenho === 'faixa') return !(f.sobre && f.sobre.deitada) ? 'sem foto deitada para o Sobre' : f.fotos2 && !f.sobre.texto ? 'a foto do Sobre não aceita texto por cima' : '';
    if (desenho === 'colagem') return f.sobre ? '' : 'sem foto para o Sobre';
    return '';
  }
  if (secao === 'duvidas' && desenho === 'indice') return (f.nPerguntas || 0) >= 3 ? '' : 'pede 3 perguntas ou mais';
  if (secao === 'final') {
    if (SEM_FOTO_FINAL.includes(desenho)) return '';
    if (desenho === 'dividido') return f.final ? '' : 'sem foto livre';
    if (!(f.final && f.final.deitada)) return 'sem foto livre deitada';
    return f.fotos2 && !f.final.texto ? 'a foto livre não aceita texto por cima' : '';
  }
  return '';
}
/** A seção mostra foto? (a estimativa da correção do trecho sem foto; o mapa ilustrado conta, como na medição) */
function temFoto(secao, desenho, f) {
  if (secao === 'galeria' || secao === 'localizacao') return true;
  if (secao === 'sobre') return Boolean(f.sobre);
  if (secao === 'final') return !SEM_FOTO_FINAL.includes(desenho) && Boolean(f.final);
  return false;
}
/** A seção tem convite para agendar? (a estimativa da correção dos convites longe) */
function convida(secao, desenho, f) {
  if (['agende', 'faixa_agenda', 'final', 'sobre', 'servicos'].includes(secao)) return true;
  if (secao === 'equipe' || secao === 'localizacao') return Boolean(f.agenda);
  return false;
}

const plano = PL.criar({
  nicho: 'barbearia', empresa: 'a barbearia', FAMILIA, APELIDOS, NOME,
  presentes, opcionais: { faixa_agenda: (f) => Boolean(f.agenda) }, motivoNaoCabe, temFoto, convida
});

/**
 * Quantas partes da página podem mostrar foto da própria barbearia (a primeira dobra com a capa, o Sobre, a galeria e
 * o final), pelas fotos que ela tem e pela primeira dobra do DNA; o mapa não conta (toda página tem). Sem banco de
 * imagens, a barbearia com poucas fotos não tem como encurtar o trecho sem foto: a conferência solta o limite dele
 * (src/previa.js), para um teto de nota que não se corrige não tirar o site do envio automático.
 */
function partesComFoto(lead) {
  const dna = D.criativoDe(lead && lead.previa && lead.previa.projeto);
  if (!dna) return 0;
  const f = fatosDaDobra(fatos(lead), dna.primeira_dobra);
  return (dna.primeira_dobra !== 'tipografica' && f.capaGoogle ? 1 : 0) + (f.sobre ? 1 : 0) + ((f.nGaleria || 0) >= 3 ? 1 : 0) + (f.final ? 1 : 0);
}

/** O plano conferido (plano.js), com as fotos da primeira dobra que o DNA escolheu. */
const normalizarPlano = (bruto, dna, ctx = {}) => plano.normalizarPlano(bruto, dna, { ...ctx, fatos: fatosDaDobra(ctx.fatos, dna.primeira_dobra) });
/** Troca o desenho das seções iguais às do site parecido (dentro do que a barbearia comporta). */
const variarPlano = (dna, { parecido = null, recentes = [], ctx = {} } = {}) => plano.variarPlano(dna, { parecido, recentes, ctx: { ...ctx, fatos: fatosDaDobra(ctx.fatos, dna.primeira_dobra) } });

/**
 * O plano de novo (a barbearia não tem a estrutura de hoje: arte é sempre null): na criação, depois de uma troca da
 * primeira dobra e na correção automática (restricoes: plano.correcoes). lead: com projeto.criativo. Devolve
 * { arte: null, criativo, trocas }.
 */
function estrutura(lead, { restricoes = {}, fatosDaClinica = null } = {}) {
  const dna = D.criativoDe(lead.previa.projeto);
  const f = fatosDaDobra(fatosDaClinica || fatos(lead), dna.primeira_dobra);
  const r = plano.normalizarPlano(dna.plano, dna, { fatos: f, recentes: [], chave: lead.previa.slug || lead.id, restricoes });
  return { arte: null, criativo: { ...dna, plano: r.plano }, trocas: r.trocas };
}

// ─── A página ─────────────────────────────────────────────────────────────────
const FOCO = { centro: 'foco-centro', topo: 'foco-topo', baixo: 'foco-baixo', esquerda: 'foco-esquerda', direita: 'foco-direita' };
/** Uma foto do Google para as peças (sem selo: é da própria barbearia ou de um cliente dela), ou null. */
function fotoDe(c, f, { legenda = '' } = {}) {
  if (!f) return null;
  return { img: (o = {}) => P.img(c, f, o), selo: () => '', seloPlural: () => '', legenda, banco: false, foco: FOCO[c.d.foco] || 'foco-centro', deitada: deitada(f), prop: f.w > 0 && f.h > 0 ? f.w / f.h : 0 };
}
/** O véu sobre a foto (texto claro em cima): 1 a 3, pela claridade da foto. */
const veuDaFoto = (c, f) => (f ? `veu-${I.veuDe(((c.pv.fotos || [])[f.k] || {}).luz)}` : '');
const legendaDe = (f) => (f && f.autor ? `<figcaption>Foto: ${esc(f.autor)} · Google Maps</figcaption>` : '');
const etiqueta = (origem) => (origem === 'exemplo' ? ' <span class="etq etq-ex">exemplo</span>' : '');

/** A primeira dobra da página: a do DNA quando as fotos permitem; senão, a dividida (com capa) ou a tipográfica. */
function dobraDaPagina(dna, f) {
  if (dobraCabe(dna.primeira_dobra, { fatos: f })) return dna.primeira_dobra;
  return f.capaGoogle ? 'dividida' : 'tipografica';
}

/** O convite secundário da primeira dobra (a estratégia comercial do DNA); o principal é sempre agendar. */
function secundario(c, dna, { sobreFoto = false, servicos = 0 } = {}) {
  const cls = `btn btn-linha btn-lg c-btn-sec${sobreFoto ? ' c-btn-foto' : ''}`;
  switch (dna.comercial.secundario) {
    case 'whatsapp': return P.botaoWhats(c, { cls, texto: 'Dúvidas no WhatsApp' });
    case 'ligar': return P.botaoLigar(c, { cls });
    case 'mapa': return P.botaoMapa(c, cls);
    case 'nenhum': return '';
    default: {
      const [ancora, rotulo] = servicos ? ['#catalogo', `Ver ${String(c.t.catalogo.rotulo || 'serviços').toLowerCase()}`] : ['#sobre', 'Conhecer a barbearia'];
      return `<a class="${cls}" href="${ancora}"><span>${esc(rotulo)}</span></a>`;
    }
  }
}

/** A duração, o valor e o "Agendar" de um serviço (sem agendamento online, nada: o site não inventa tempo nem preço). */
function acoesDoServico(c, i, s) {
  if (!c.agenda) return '';
  const dur = s ? `<span class="c-serv-dur">${icone('relogio')}<span>${esc(M.textoDuracao(s.duracao))}</span></span>` : '';
  // Site oficial: o preço que a barbearia cadastrou (sem preço, "Consulte"); demonstração: a definir
  const valor = c.agendaReal ? `<span class="c-serv-valor">${esc(temPreco(s) ? M.moeda(Number(s.preco)) : 'Consulte')}</span>` : '<span class="c-serv-valor">Valor a definir</span>';
  const agendar = `<a class="od-agendar" href="${esc(`${c.urlAgendar}?servico=${i.id}`)}" aria-label="${esc(`Agendar: ${i.nome}`)}"><span>Agendar</span>${icone('seta')}</a>`;
  return `<div class="od-trat-acoes c-serv-acoes"><span class="c-serv-meta">${dur}${valor}</span>${agendar}</div>`;
}
/** Categorias clicáveis (listas e cartões): com mais de 6 serviços em 2 categorias ou mais. */
function filtroDe(itens) {
  const cats = [...new Set(itens.map(x => x.cat))];
  if (itens.length <= 6 || cats.length < 2) return '';
  return `<div class="filtro rv" role="group" aria-label="Filtrar por categoria"><button type="button" class="filtro-btn" aria-pressed="true" data-cat="*">Todos</button>${cats.map(cat => `<button type="button" class="filtro-btn" aria-pressed="false" data-cat="${esc(cat)}">${esc(cat)}</button>`).join('')}</div>`;
}
/**
 * O "sizes" de uma foto da galeria: a largura da moldura dela em cada tela (criativo.css e criativo-barbearia.css), maior
 * quando a foto é mais deitada que a moldura (ela cobre a moldura pela altura e aparece mais larga que ela). Assim o
 * navegador escolhe um arquivo que não fica esticado. desenho: o da galeria; i: a posição; n: quantas fotos.
 */
function sizesDaGaleria(desenho, i, n, f) {
  const prop = f && f.w > 0 && f.h > 0 ? f.w / f.h : 1.5;
  const vw = (largura, moldura) => `${Math.min(300, Math.ceil(largura * Math.max(1, prop / moldura)))}vw`;
  if (desenho === 'tira') return `(min-width: 960px) ${vw(n === 3 ? 34 : 24, 3 / 4)}, ${vw(72, 3 / 4)}`;
  if (desenho === 'carrossel') return `(min-width: 960px) ${vw(46, 4 / 3)}, ${vw(86, 4 / 3)}`;
  if (desenho === 'mosaico') {
    // Computador: 4 colunas de 210 px de altura; a 1ª de cada 6 ocupa 2 × 2 (2 × 1 entre as 3 últimas), a 4ª, a 5ª e
    // a 6ª ocupam 2 colunas. Celular: 2 colunas de 150 px; a primeira ocupa 2 × 2 e a última, quando sobra sozinha, 2.
    const k = i % 6;
    const dupla = k === 0 || k >= 3;
    const pc = k === 0 ? (n - i <= 3 ? vw(46, 3) : vw(46, 1.45)) : dupla ? vw(46, 3) : vw(23, 1.45);
    const cel = i === 0 ? vw(100, 1) : (i === n - 1 && i % 2 === 1) ? vw(100, 2) : vw(50, 1);
    return `(min-width: 960px) ${pc}, ${cel}`;
  }
  return `(min-width: 960px) ${vw(33, 4 / 3)}, ${vw(50, 4 / 3)}`;
}

const setasDoCarrossel = (oque) => `<div class="od-car-nav c-car-nav" role="group" aria-label="Ver mais ${oque}" data-car-nav hidden><button type="button" class="od-car-btn" data-car-ir="-1" aria-label="${oque === 'fotos' ? 'Fotos anteriores' : 'Serviços anteriores'}">${icone('anterior')}</button><button type="button" class="od-car-btn" data-car-ir="1" aria-label="${oque === 'fotos' ? 'Próximas fotos' : 'Próximos serviços'}">${icone('proxima')}</button></div>`;

/** As peças de cada seção, com o conteúdo da barbearia. x: { fotos, servicos } da página. */
const SECOES = {
  servicos(c, m, it, dna, x) {
    const t = c.t.catalogo;
    const { itens, dados } = x.servicos;
    if (!itens.length) return '';
    // O destaque: o primeiro serviço citado pela barbearia (nunca um de exemplo, quando há outro)
    const iDestaque = Math.max(0, itens.findIndex(i => i.origem !== 'exemplo'));
    const lista = itens.map((i, k) => ({
      nome: i.nome, etq: etiqueta(i.origem), desc: i.descricao, ico: icone(i.icone), foto: null, acoes: acoesDoServico(c, i, dados[k]),
      cat: i.categoria, destaque: k === iDestaque, mais: ''
    }));
    const comExemplo = itens.some(i => i.origem === 'exemplo');
    const nota = c.agendaReal
      ? I.nota('Valores e horários podem mudar: o agendamento online mostra sempre os atuais.', 'rv')
      : c.agenda
        ? I.nota(`Demonstração: as durações são estimadas e os valores ficam a definir pela barbearia.${comExemplo ? ' Os itens marcados como <strong>exemplo</strong> mostram como a lista vai ficar.' : ''} No site oficial entram os serviços, os tempos e os preços da barbearia.`, 'rv')
        : comExemplo ? I.nota('Os itens marcados como <strong>exemplo</strong> mostram como a lista vai ficar. No site oficial entram os serviços reais da barbearia.', 'rv') : '';
    return C.oferta(m, {
      id: 'catalogo', titId: 'cat-tit', arte: it.arte, tom: it.tom, n: it.n,
      cab: { rotulo: t.rotulo || 'Serviços', titulo: t.titulo, texto: t.texto },
      itens: lista, filtro: filtroDe(lista), nota, setas: setasDoCarrossel('serviços'), rotuloCarrossel: 'Serviços: role para o lado para ver todos',
      cta: I.cta(c, c.t.abertura.cta, 'btn btn-cor btn-lg')
    }, it.desenho);
  },
  sobre(c, m, it, dna, x) {
    const t = c.t.sobre;
    const b = c.t.beneficios || { itens: [] };
    const foto = x.fotos.sobre;
    return C.sobre(m, {
      id: 'sobre', titId: 'sobre-tit', arte: it.arte, tom: it.tom, n: it.n, numero: TK.comPecas3(dna),
      cab: { rotulo: t.rotulo, titulo: t.titulo }, texto: t.texto,
      destaque: t.destaque ? `<p class="c-fato rv">${icone('check')}<span>${esc(t.destaque)}</span></p>` : '',
      extras: '', foto: fotoDe(c, foto, { legenda: legendaDe(foto) }), lado: '',
      valores: b.itens.length ? { titulo: b.titulo, itens: b.itens.map(v => ({ ico: icone(v.icone), titulo: v.titulo, texto: v.texto })) } : null,
      cta: I.cta(c, c.t.abertura.cta, 'btn btn-cor'),
      paralaxe: dna.movimento.estilo === 'nenhum' ? 0 : 0.06,
      pecas: TK.comPecas(dna), ctaNoFim: TK.comPecas3(dna)
    }, it.desenho);
  },
  equipe(c, m, it) {
    // Sem agendamento online (site exportado sem a versão oficial), a equipe de exemplo não aparece
    if (!c.agenda) return '';
    const profs = c.demo().profissionais.filter(p => p.ativo !== false);
    if (!profs.length) return '';
    const tt = c.t.titulos || {};
    return C.equipe(m, {
      id: 'equipe', titId: 'equipe-tit', arte: it.arte, tom: it.tom, n: it.n,
      cab: { rotulo: 'Equipe', titulo: tt.equipe || 'Escolha quem vai te atender', texto: 'Agende com o profissional da sua preferência ou com o primeiro disponível.' },
      membros: profs.map(p => ({
        nome: p.nome, etq: p.exemplo ? ' <span class="etq etq-ex">exemplo</span>' : '',
        cargo: esc((p.especialidades || []).join(' · ')), desc: p.descricao || '', foto: null, iniciais: I.iniciaisDe(p.nome),
        acao: `<a class="btn btn-linha c-membro-btn" href="${esc(`${c.urlAgendar}?profissional=${p.id}`)}"><span>${esc(`Agendar com ${p.nome}`)}</span>${icone('seta')}</a>`
      })),
      nota: profs.some(p => p.exemplo) ? I.nota('Profissionais de exemplo, só para a demonstração. No site oficial entram a equipe da barbearia e os horários de cada um.', 'rv') : ''
    }, it.desenho);
  },
  galeria(c, m, it, dna, x) {
    const fotos = x.fotos.galeria;
    if (fotos.length < 3) return '';
    // O tamanho de cada foto pela moldura dela (sizesDaGaleria), no lugar do tamanho comum da peça
    const botao = (f, i) => () => `<button class="foto c-gal-foto" type="button" data-k="${f.k}" data-full="${esc(c.r.foto(f.k, 1200))}" data-leg="${esc(f.autor ? `Foto: ${f.autor} · Google Maps` : '')}" aria-label="Ampliar: ${esc(f.alt)}">${P.img(c, f, { sizes: sizesDaGaleria(it.desenho, i, fotos.length, f) })}<span class="foto-lupa" aria-hidden="true">${icone('ampliar')}</span></button>`;
    const autores = [...new Set(fotos.map(f => f.autor).filter(Boolean))];
    return C.galeria(m, {
      id: 'fotos', titId: 'fotos-tit', arte: it.arte, tom: it.tom, n: it.n,
      cab: { rotulo: c.t.galeria.rotulo || 'Galeria', titulo: c.t.galeria.titulo || 'Fotos da barbearia' },
      fotos: fotos.map((f, i) => ({ botao: botao(f, i) })),
      creditos: autores.length ? `<p class="creditos c-creditos">Fotos do Google Maps, publicadas por: ${esc(autores.join(', '))}.</p>` : '',
      setas: setasDoCarrossel('fotos'),
      acao: TK.comPecas3(dna) && c.agenda ? I.cta(c, c.t.abertura.cta, 'btn btn-linha') : ''
    }, it.desenho);
  },
  agende(c, m, it, dna) {
    // Peças 3: os próximos horários só na abertura (a avaliação de verdade: três blocos de agendamento parecidos, e
    // os horários desta seção sem cara de botão no fundo claro): aqui, o texto, os passos e os botões
    const px = TK.comPecas3(dna) ? null : I.proximos(c, 8);
    const tt = c.t.titulos || {};
    const texto = c.agenda
      ? 'Escolha o serviço, o profissional, o dia e um horário livre. A confirmação aparece na hora, sem esperar resposta.'
      : 'Fale com a barbearia para escolher o melhor dia e horário.';
    const passos = c.agenda
      ? [['tesoura', 'Serviço e profissional', 'Escolha o que vai fazer e com quem.'], ['calendario', 'Dia e horário livre', 'Só aparecem os horários livres.'], ['check', 'Confirmação na hora', 'Com o código do agendamento.']]
      : [['telefone', 'Fale com a barbearia', 'Pelo telefone ou pelo WhatsApp.'], ['calendario', 'Escolha o dia e o horário', 'Entre os horários livres da barbearia.'], ['local', 'Venha à barbearia', 'No dia e no horário marcados.']];
    const horas = px && px.horarios.length ? `<div class="od-horas c-horas">
          <p class="od-horas-tit">${icone('relogio')}<span>Próximos horários livres</span></p>
          <p class="od-horas-sub">${esc(px.servico.nome)} · ${esc(M.textoDuracao(px.servico.duracao))} · ${esc(I.quandoDe(px))}</p>
          <ul class="agende-horas">${I.linksDeHora(c, px)}</ul>
          ${I.nota('Horários de exemplo: a agenda desta demonstração tem atendimentos fictícios e nenhum horário é reservado de verdade.')}
        </div>` : '';
    return C.convite(m, {
      id: c.idForm, titId: 'agende-tit', arte: it.arte, tom: it.tom, n: it.n, numero: TK.comPecas3(dna),
      cab: { rotulo: c.agenda ? 'Agendamento online' : 'Agendamento', titulo: tt.agende || 'Agende em poucos toques', texto },
      passos, horas,
      acoes: `${I.cta(c, c.t.abertura.cta, 'btn btn-cor btn-lg')}${c.agenda ? `<a class="btn btn-linha btn-lg" href="${esc(`${c.urlAgendar}#consultar`)}"><span>Consultar meu agendamento</span></a>` : ''}`
    }, it.desenho);
  },
  faixa_agenda(c, m, it, dna) {
    if (!c.agenda) return '';
    // Peças revistas pela avaliação de verdade: os próximos horários uma vez só, na abertura (aqui, o convite)
    const px = TK.comPecas3(dna) ? null : I.proximos(c, 4);
    return C.faixaConvite(m, {
      id: 'agenda-faixa', titId: 'fagenda-tit', arte: it.arte, tom: it.tom,
      rotulo: `${icone('calendario')}<span>Agendamento online</span>`, titulo: (c.t.titulos || {}).faixa_agenda || 'Escolha um horário livre',
      horas: px && px.horarios.length
        ? `<div class="od-fa-horas c-faixa-horas"><p class="od-fa-sub">${esc(px.servico.nome)} · ${esc(I.quandoDe(px))} <span class="etq etq-ex">exemplo</span></p><ul class="od-mini-horas od-fa-lista">${I.linksDeHora(c, px)}</ul></div>`
        : '<p class="od-fa-sub od-fa-convite">Escolha o serviço, o profissional e um horário livre.</p>',
      acao: I.cta(c, c.t.abertura.cta, 'btn btn-cor btn-lg')
    });
  },
  duvidas(c, m, it, dna) {
    const t = c.t.perguntas;
    if (!t || !(t.itens || []).length) return '';
    // Peças 3: o agendar ao lado do WhatsApp, como na odontologia (a dúvida que sobrou pode virar o horário marcado)
    const agendar = TK.comPecas3(dna) && c.agenda ? I.cta(c, c.t.abertura.cta, 'btn btn-cor') : '';
    const whats = P.botaoWhats(c, { cls: 'btn btn-linha', texto: 'Chamar no WhatsApp' });
    return C.duvidas(m, {
      id: 'duvidas', titId: 'faq-tit', arte: it.arte, tom: it.tom, n: it.n,
      cab: { rotulo: t.rotulo || 'Dúvidas', titulo: t.titulo || 'Perguntas frequentes', texto: t.texto || '' },
      itens: t.itens,
      mais: `<div class="faq-mais c-faq-mais rv"><p>Ficou com outra dúvida?</p>${agendar ? `<div class="acoes">${agendar}${whats}</div>` : whats}</div>`,
      maisDepois: TK.comPecas3(dna)
    }, it.desenho);
  },
  localizacao(c, m, it, dna) {
    const t = c.t.localizacao;
    const enderecoMapa = c.l.address || [c.n, c.l.bairro, c.l.city, c.l.uf].filter(Boolean).join(', ');
    const embed = `https://www.google.com/maps?q=${encodeURIComponent(enderecoMapa)}&output=embed`;
    const google = c.mapa || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoMapa)}`;
    const waze = `https://waze.com/ul?q=${encodeURIComponent(enderecoMapa)}&navigate=yes`;
    // O que interessa ao cliente da barbearia: pagamento, acessibilidade e estacionamento
    const provas = pj.provasDe(c.l).filter(f => ['cartao', 'acessivel', 'carro'].includes(f.icone));
    const horas = c.horario.length
      ? `<table class="horarios c-horarios"><caption>Horário de atendimento</caption><tbody>${c.horario.map((h) => { const hoje = c.hoje && h.dia.toLowerCase().startsWith(c.hoje); return `<tr${hoje ? ' class="hoje"' : ''}><th scope="row">${esc(P.maiuscula(h.dia))}</th><td>${esc(h.horas)}${hoje ? ' <span class="hoje-tag">hoje</span>' : ''}</td></tr>`; }).join('')}</tbody></table>`
      : '<p class="c-suave">Consulte o horário com a barbearia.</p>';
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
  final(c, m, it, dna, x) {
    const t = I.textoDoFinal(c);
    const semFoto = SEM_FOTO_FINAL.includes(it.desenho);
    const foto = semFoto ? null : x.fotos.final;
    // Peças revistas pela avaliação de verdade: os próximos horários uma vez só, na abertura
    const px = it.desenho === 'dividido' && !TK.comPecas3(dna) ? I.proximos(c, 4) : null;
    const horas = px && px.horarios.length ? `<div class="od-fd-horas c-final-horas rv">
          <p class="od-mini-tit">${icone('relogio')}<span>Próximos horários</span><span class="etq etq-ex">exemplo</span></p>
          <p class="od-mini-sub">${esc(px.servico.nome)} · ${esc(I.quandoDe(px))}</p>
          <ul class="od-mini-horas">${I.linksDeHora(c, px)}</ul>
        </div>` : '';
    const sobreFoto = it.desenho === 'foto';
    const segundo = it.desenho === 'cartao' ? P.botaoWhats(c, { cls: 'btn btn-linha btn-lg', texto: 'Dúvidas no WhatsApp' }) : P.botaoMapa(c, `btn btn-linha btn-lg${sobreFoto ? ' c-btn-foto' : ''}`);
    return C.final(m, {
      arte: it.arte, tom: it.tom, titulo: t.titulo, texto: t.texto, foto: fotoDe(c, foto), veu: veuDaFoto(c, foto), horas,
      acoes: `${I.cta(c, t.botao, 'btn btn-cor btn-lg')}${segundo}`
    }, foto || semFoto ? it.desenho : 'faixa_cor');
  }
};
// O id de cada seção na página e o nome dela no menu
const ID = { servicos: 'catalogo', sobre: 'sobre', equipe: 'equipe', galeria: 'fotos', faixa_agenda: 'agenda-faixa', duvidas: 'duvidas', localizacao: 'contato', final: 'final' };
const NAV = { servicos: (c) => c.t.catalogo.rotulo || 'Serviços', sobre: () => 'Sobre', equipe: () => 'Equipe', galeria: () => 'Fotos', localizacao: () => 'Contato' };

/** A página da barbearia no motor novo. lead: com projeto.criativo; opts: os de pagina.pagina (base, agora, modo, rotas, agendaOficial). */
function pagina(lead, opts = {}) {
  const c = P.contexto(lead, opts);
  const dna = D.criativoDe(c.projeto);
  const t = c.t;
  const plan = new Map((dna.plano || []).map(s => [s.secao, s]));
  const f0 = fatosDe(c);
  const dobra = dobraDaPagina(dna, f0);
  const fotos = fotosPara(c, dobra, { comGaleria: plan.has('galeria') });
  const servicos = servicosDaPagina(c);
  // Os fatos desta página (no oficial, os serviços e a agenda de verdade): o desenho que não couber vira a reserva (as peças 3 pelo DNA: os sites
  // feitos antes da marca continuam com a oferta de sempre)
  const fp = { ...f0, ...resumoDasFotos(fotos, c.fotos2), pecas3: TK.comPecas3(dna) };
  const x = { fotos, servicos };
  // Só as seções com conteúdo nesta página (no oficial sem agendamento online, a equipe de exemplo e a faixa saem)
  const vai = {
    servicos: () => servicos.itens.length > 0,
    equipe: () => c.agenda && c.demo().profissionais.some(p => p.ativo !== false),
    galeria: () => fotos.galeria.length >= 3,
    faixa_agenda: () => c.agenda,
    duvidas: () => ((t.perguntas && t.perguntas.itens) || []).length > 0
  };
  const doPlano = (dna.plano || []).filter(s => s.secao !== 'rodape' && FAMILIA[s.secao] && (!vai[s.secao] || vai[s.secao]())).map((s, i) => {
    const desenho = plano.cabeDesenho(s.secao, s.desenho, fp) ? s.desenho : plano.reservaDesenho(s.secao, fp, dna, { chave: c.pv.slug || c.l.id });
    return { secao: s.secao, desenho, arte: `${s.secao}:${desenho}`, id: s.secao === 'agende' ? c.idForm : ID[s.secao], nav: NAV[s.secao] ? NAV[s.secao](c) : '', n: i + 1 };
  });
  // Peças 3: a faixa de convite longe do fim (src/site/criativo/comum.js)
  const itens = TK.comPecas3(dna) ? CM.faixaLongeDoFinal(doPlano) : doPlano;
  const tomDaDobra = CM.tomDaDobra(dobra, dna);
  CM.tonsDaPagina(itens, dna, plan, tomDaDobra);
  const cabecalho = dna.cabecalho === 'transparente' && !SOBRE_FOTO.includes(dobra) ? 'barra' : dna.cabecalho;
  const barraCel = dna.barra_celular;
  const lugar = [c.l.bairro, c.l.city].filter(Boolean).join(', ');
  const capa = fotos.capa;
  const mono = bb.monograma(c.n);
  const infoDobra = [lugar ? `${icone('local')}<span>${esc(lugar)}</span>` : '', c.telefone ? `${icone('telefone')}<span>${esc(c.telefone)}</span>` : '', c.agenda ? `${icone('calendario')}<span>Agendamento online, a qualquer hora</span>` : ''].filter(Boolean);
  const m = {
    ic: icone,
    // A regra das fotos reais (dna.reais): nada desenhado no lugar de foto nas peças (src/site/criativo/componentes.js)
    reais: TK.comReais(dna),
    cta: { href: c.urlAgendar || '#contato', texto: t.abertura.cta },
    abertura: { rotulo: t.abertura.rotulo, titulo: t.abertura.titulo, subtitulo: t.abertura.subtitulo },
    secundario: secundario(c, dna, { sobreFoto: ['ponta', 'revista'].includes(dobra), servicos: servicos.itens.length }),
    // Peças revistas pela avaliação de verdade: o horário de funcionamento só no cartão de localização
    selos: TK.comPecas3(dna) ? CM.selosDaAbertura(c, { rotulo: t.abertura.rotulo, titulo: t.abertura.titulo, subtitulo: t.abertura.subtitulo, comQuadro: Boolean(c.agenda), noTopo: cabecalho === 'faixa_info' }) : I.selos(c),
    topo: { nome: c.n, marca: I.logoMono(mono), links: [], info: [lugar ? `${icone('local')}${esc(lugar)}` : '', c.telefone ? `${icone('telefone')}${esc(c.telefone)}` : '', c.agenda ? `${icone('calendario')}Agendamento online` : ''].filter(Boolean), contato: c.telefone ? `${icone('telefone')}<span>${esc(c.telefone)}</span>` : '' },
    dobra: {
      capa: fotoDe(c, capa), extras: fotos.extras.map(f => fotoDe(c, f)), veu: veuDaFoto(c, capa), tom: tomDaDobra === 'foto' ? 'base' : tomDaDobra,
      fotos2: Boolean(c.fotos2),
      // Peças 3: os serviços da casa no lugar dos próximos horários quando o DNA pede (dna.dobra_peca) e a ficha tem 2
      // serviços de verdade (a quarta rodada: "uma faixa com os serviços da casa e o botão de agendar cada um")
      mini: (onde) => (c.agenda ? (TK.comPecas3(dna) && dna.dobra_peca === 'servicos' && CM.pecaDosServicos(servicos.itens.filter(i => i.origem !== 'exemplo').map(i => ({ nome: i.nome, href: `${c.urlAgendar}?servico=${i.id}` })), { onde, sub: 'Escolha o serviço e veja os horários livres.' })) || I.miniAgenda(c, onde).replace('class="od-mini', 'class="c-mini od-mini') : ''),
      // Com as fotos reais, o quadro dos horários sai de cima da foto do Google (vai para o bloco do texto)
      miniNoTexto: CM.miniNoTexto(c, dobra, capa, fotos.extras),
      nome: c.n, lugar, info: infoDobra,
      // Na tipográfica sem agendamento online, o lado mostra onde fica e como falar com a barbearia
      cartao: c.agenda || !infoDobra.length ? '' : `<ul class="c-dobra-info c-dobra-info-cartao">${infoDobra.map(i => `<li>${i}</li>`).join('')}</ul>`,
      letreiro: [c.n, ...servicos.itens.filter(i => i.origem !== 'exemplo').slice(0, 3).map(i => i.nome), lugar].filter(Boolean),
      // A ilustração da abertura tipográfica (só com a marca das peças revistas)
      arte: AR.daDobra(dna, c.pv.slug || c.l.id, dobra)
    },
    barra: c.agenda ? { secundario: barraCel === 'icones' ? `${P.botaoLigar(c, { cls: 'btn btn-linha c-barra-ico' })}${P.botaoMapa(c, 'btn btn-linha c-barra-ico')}` : P.botaoWhats(c, { cls: 'btn btn-linha c-barra-sec', texto: 'WhatsApp' }) } : null
  };
  // Cada seção leva o fundo da anterior (de-<tom>): os separadores desenham a borda dela sem cobrir o conteúdo
  const feitos = itens.map(it => ({ it, html: SECOES[it.secao] ? SECOES[it.secao](c, m, it, dna, x) : '' })).filter(s => s.html);
  const secoesHtml = feitos.map(({ html }, i) => html.replace('class="c-sec ', `class="c-sec de-${i === 0 ? tomDaDobra : feitos[i - 1].it.tom} `)).join('\n  ');
  // Peças revistas pela avaliação de verdade: a numeração das seções em sequência e os títulos longos menores no celular
  const corpoSecoes = TK.comPecas3(dna) ? CM.secoesRevistas(secoesHtml) : secoesHtml;
  m.topo.links = feitos.filter(s => s.it.nav).map(s => [`#${s.it.id}`, s.it.nav]).slice(0, 5);
  const corpoDobra = C.dobra(m, dobra);
  // As fotos que aparecem (os créditos citam só elas)
  const temGaleria = feitos.some(s => s.it.secao === 'galeria');
  const temSobre = feitos.some(s => s.it.secao === 'sobre');
  const fimComFoto = feitos.some(s => s.it.secao === 'final' && !SEM_FOTO_FINAL.includes(s.it.desenho));
  const mostradas = [capa, ...fotos.extras, temSobre ? fotos.sobre : null, ...(temGaleria ? fotos.galeria : []), fimComFoto ? fotos.final : null].filter(Boolean);
  const creditos = [...new Set(mostradas.map(f => f.autor).filter(Boolean))];
  const ano = new Date(c.agora.getTime() - 3 * 3600000).getUTCFullYear();
  m.rodape = {
    marca: I.logoMono(mono), nome: c.n, descricao: t.seo.descricao,
    contato: [c.endereco ? `<p>${esc(c.endereco)}</p>` : '', c.telefone ? `<p>${esc(c.telefone)}</p>` : ''].filter(Boolean),
    links: [c.agenda ? `<a href="${esc(c.urlAgendar)}">${esc(t.abertura.cta)}</a>` : '', c.mapa ? `<a href="${esc(c.mapa)}" target="_blank" rel="noopener">Como chegar</a>` : '', c.insta ? `<a href="${esc(c.insta)}" target="_blank" rel="noopener">Instagram</a>` : ''].filter(Boolean),
    base: [
      `<p>© ${ano} ${esc(pj.comPonto(c.n))}${c.oficial ? ' Site criado pela GBL.' : ' Demonstração não oficial criada pela GBL, ainda não publicada pela empresa.'}</p>`,
      creditos.length ? `<p>Fotos do Google Maps, publicadas por: ${esc(creditos.join(', '))}.</p>` : ''
    ].filter(Boolean)
  };
  const rodapeDesenho = (plan.get('rodape') || {}).desenho || 'escuro';
  const janelas = P.janelas({ ...c, galeria: fotos.galeria, tem: (tipo) => (tipo === 'galeria' ? temGaleria : c.tem(tipo)) });
  // Cabeça: as fontes da tipografia (no máximo 2 famílias e 4 arquivos), a foto da primeira dobra e os arquivos do motor
  const ft = fontes.fontesDe(dna.tipografia, dna.detalhe, '');
  // Com as peças revistas, também a fonte do texto: os selos e os botões da primeira dobra aparecem nela desde o começo
  // (chegando depois, o texto na fonte reserva, mais larga, quebrava a linha e a abertura pulava ao carregar)
  const preFontes = [...new Set([ft.preload, ft.arquivos[1], TK.comPecas(dna) ? ft.texto : ''].filter(Boolean))].slice(0, TK.comPecas(dna) ? 3 : 2);
  const capaPreload = capa
    ? `<link rel="preload" as="image" href="${esc(c.r.foto(capa.k, 800))}" imagesrcset="${P.LARGURAS.map(w => `${esc(c.r.foto(capa.k, w))} ${w}w`).join(', ')}" imagesizes="${C.tamanhoDaDobra(dobra, c.fotos2)}" fetchpriority="high">`
    : '';
  const url = c.base && !c.oficial ? `${c.base}/p/${c.pv.slug}` : '';
  const ogImg = c.fotos2 ? CM.ogReal(c, capa) : c.base && !c.oficial && capa ? `${c.base}/p/${c.pv.slug}/foto/${capa.k}/1200` : '';
  const pacotes = require('../../agenda/paginas');
  const cssMotor = c.r.criativo || pacotes.rota('criativo.css');
  const cssNicho = c.r.criativoBb || pacotes.rota('criativo-barbearia.css');
  const jsMotor = c.r.criativoJs || pacotes.rota('criativo.js');
  const tons = require('./cores').tonsDe(dna.paleta);
  const html = `<!doctype html>
<html lang="pt-BR" class="${CM.classesDoHtml(dna, { nicho: 'barbearia', dobra, cabecalho, barra: barraCel, c, capa })}">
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
<link rel="stylesheet" href="${esc(cssNicho)}">
<link rel="stylesheet" href="${esc(c.r.tema)}">
<script src="${esc(c.r.js)}" defer></script>
<script src="${esc(jsMotor)}" defer></script>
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
${janelas}
</body>
</html>`;
  // Peças 3: o nome com o artigo certo ("do Studio", "da Barbearia"; a janela do WhatsApp usava sempre "a")
  return TK.comPecas3(dna) ? CM.nomeRevisto(html, c.n) : html;
}

module.exports = {
  FAMILIA, NOME, APELIDOS, SEM_FOTO_FINAL, desenhosDe: plano.desenhosDe, jornada: plano.jornada, cabeDesenho: plano.cabeDesenho,
  reservaDesenho: plano.reservaDesenho, correcoes: plano.correcoes, diferencas: plano.diferencas,
  fatos, fatosDe, fatosDaDobra, fotosPara, resumoDasFotos, deitada, servicosDaPagina, dobraCabe, presentes, motivoNaoCabe, temFoto,
  convida, partesComFoto, sizesDaGaleria, normalizarPlano, variarPlano, estrutura, pagina
};
