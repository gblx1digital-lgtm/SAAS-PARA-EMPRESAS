/**
 * Pizzaria no motor novo (projetos com projeto.criativo): o plano de navegação, a distribuição das fotos e a página.
 *
 * - PLANO: as seções da pizzaria (cardapio, sobre, como, galeria, pedido, faixa_pedido, duvidas, localizacao e final)
 *   e, em cada uma, um desenho da família do motor (oferta, sobre, processo...). O plano é o comum aos nichos sem a
 *   estrutura de hoje (src/site/criativo/plano.js), como na barbearia: o conteúdo decide o que cabe (a galeria só com 3
 *   fotos ou mais, as abas pedem 5 itens em 2 categorias...) e a correção automática pelas medições no navegador troca
 *   o desenho que deu problema e põe convites e fotos no meio dos trechos longos.
 * - FOTOS: só as do Google (a pizzaria não tem banco de imagens ilustrativas), cada uma uma vez só, com as regras da
 *   barbearia (src/site/criativo/barbearia.js: fotosPara): a primeira dobra, o Sobre, a galeria e o final. Nenhuma foto
 *   ilustra um sabor do cardápio (o site não sabe qual pizza aparece em cada foto). Sem foto boa, a primeira dobra é a
 *   tipográfica. Os créditos citam só as fotos que aparecem.
 * - PÁGINA: tudo o que a pizzaria tem hoje, nas peças do motor novo (src/site/criativo/componentes.js): o cardápio com
 *   os sabores citados pela pizzaria e os de exemplo (com a etiqueta), sem preço; como pedir; o pedido pelo WhatsApp (o
 *   formulário de sempre, src/site/site.js: na demonstração, a janela mostra a mensagem e nada é enviado; no site
 *   oficial, abre o WhatsApp da pizzaria com a mensagem pronta); entrega, retirada e salão; o "Aberto agora"; a
 *   localização e nada sobre avaliações. Os convites levam ao formulário da própria página (#pedido) e levam a marca
 *   data-agendar (a medição dos convites no navegador conta por ela).
 */
const P = require('../pagina');
const pj = require('../projeto');
const od = require('../odontologia');
const bb = require('../barbearia');
const { icone } = require('../icones');
const D = require('./dna');
const fontes = require('./fontes');
const C = require('./componentes');
const AR = require('./arte');
const TK = require('./tokens');
const CM = require('./comum');
const PL = require('./plano');
const BB = require('./barbearia');

const I = od.interno;
const { esc } = P;

// ─── As seções da pizzaria ────────────────────────────────────────────────────
// Seção → a família de desenhos do motor
const FAMILIA = {
  cardapio: 'oferta', sobre: 'sobre', como: 'processo', galeria: 'galeria', pedido: 'convite', faixa_pedido: 'faixa',
  duvidas: 'duvidas', localizacao: 'local', final: 'final'
};
// Outros nomes que a IA usa para as seções
const APELIDOS = {
  oferta: 'cardapio', catalogo: 'cardapio', menu: 'cardapio', sabores: 'cardapio', pizzas: 'cardapio', servicos: 'cardapio',
  pizzaria: 'sobre', casa: 'sobre', historia: 'sobre', passos: 'como', como_pedir: 'como', como_funciona: 'como',
  processo: 'como', fotos: 'galeria', ambiente: 'galeria', convite: 'pedido', formulario: 'pedido', pedir: 'pedido',
  reserva: 'pedido', faixa: 'faixa_pedido', perguntas: 'duvidas', faq: 'duvidas', local: 'localizacao',
  contato: 'localizacao', mapa: 'localizacao', chamada_final: 'final'
};
const NOME = {
  cardapio: 'cardápio', sobre: 'sobre', como: 'como pedir', galeria: 'galeria', pedido: 'pedido', faixa_pedido: 'faixa de pedido',
  duvidas: 'dúvidas', localizacao: 'localização', final: 'final', rodape: 'rodapé'
};
// As primeiras dobras com o texto sobre a foto (o cabeçalho transparente só sobre elas)
const SOBRE_FOTO = ['ponta', 'revista', 'cartao'];
// O final sem foto
const SEM_FOTO_FINAL = BB.SEM_FOTO_FINAL;
// Palavras que não entram no monograma do logo (o nicho, artigos e preposições, inclusive os italianos)
const FORA_DO_MONOGRAMA = new Set(['pizzaria', 'pizzarias', 'pizzeria', 'pizza', 'pizzas', 'pizzaiolo', 'bar', 'delivery', 'cantina',
  'restaurante', 'the', 'and', 'by', 'de', 'da', 'do', 'das', 'dos', 'di', 'del', 'della', 'il', 'la', 'lo', 'e', 'o', 'a', 'os', 'as',
  'em', 'ltda', 'me', 'cia']);

// A ação do site (a análise da IA: pedido na pizzaria de entrega; reserva na de salão): o ícone e os textos fixos
const ACOES = {
  pedido: { ico: 'pizza', faixa: 'Pedido pelo WhatsApp', titulo: 'Monte o seu pedido em poucos toques', rotulo: 'Pedido', como: 'Como pedir' },
  reserva: { ico: 'mesa', faixa: 'Reserva pelo WhatsApp', titulo: 'Reserve a sua mesa em poucos toques', rotulo: 'Reserva', como: 'Como funciona' },
  contato: { ico: 'conversa', faixa: 'Fale com a pizzaria', titulo: 'Fale com a pizzaria em poucos toques', rotulo: 'Contato', como: 'Como funciona' }
};
const acaoDe = (c) => ACOES[c.acao] || ACOES.contato;
// A marca dos convites (os botões que levam ao formulário da página): a medição no navegador conta por ela
const MARCA = 'data-agendar';

const deitada = BB.deitada;

// ─── Cardápio, entrega e fotos ────────────────────────────────────────────────
/** Os itens do cardápio (os do projeto: citados pela pizzaria ou de exemplo), sem preço. */
function cardapioDe(c) {
  return ((c.t.catalogo && c.t.catalogo.itens) || []).map(i => ({ ...i, categoria: i.categoria || 'Cardápio', icone: i.icone || c.seg.icone || 'pizza' }));
}
/** A pizzaria entrega? (sem a informação no Google, o pedido pergunta: o formulário de sempre faz igual) */
function entrega(c) {
  const d = pj.servico(c.l, 'Delivery');
  return !d || Boolean(d.value);
}
/** A pizzaria tem retirada? (sem a informação no Google, sim: o formulário de sempre oferece) */
function retirada(c) {
  const r = pj.servico(c.l, 'Retirada no local');
  return !r || Boolean(r.value);
}
/** Como o pedido chega (o último passo e a vantagem do pedido): só o que a ficha diz que a pizzaria faz. */
function comoChega(c) {
  if (entrega(c) && retirada(c)) return ['moto', 'Entrega ou retirada', 'Você escolhe no pedido.'];
  if (entrega(c)) return ['moto', 'Entrega', 'Informe o endereço no pedido.'];
  if (retirada(c)) return ['sacola', 'Retirada no local', 'Peça antes e passe para retirar.'];
  return ['mais', 'Dúvidas na mesma conversa', 'Pergunte o que precisar.'];
}
// Como a pizzaria atende (entrega, retirada e salão), com o rótulo curto de cada um
const COMO_ATENDE = { moto: 'Delivery', sacola: 'Retirada no local', garfo: 'Para comer no local' };
const atendimentos = (c) => pj.provasDe(c.l).filter(f => COMO_ATENDE[f.icone]).map(f => ({ icone: f.icone, texto: COMO_ATENDE[f.icone] }));
/** O "Aberto agora" / "Fechado agora · abre às..." (o navegador calcula na hora; sem JavaScript, não aparece). */
function aberto(c) {
  const f = I.funcionamentoDoSite(c);
  if (!f) return '';
  return `<li class="od-aberto" hidden data-funcionamento="${esc(JSON.stringify(f.faixas))}" data-fuso="${esc(f.fuso)}" data-feriados="${esc(f.feriados.join(','))}">${icone('relogio')}<span></span></li>`;
}

// ─── Fatos da pizzaria (o que o plano e a primeira dobra comportam) ──────────
/** Os fatos de um contexto da página (P.contexto): itens, categorias, passos, dúvidas e fotos. */
function fatosDe(c) {
  const t = c.t;
  const itens = cardapioDe(c);
  const capa = c.capa;
  const f = {
    nItens: itens.length,
    categorias: new Set(itens.map(i => i.categoria)).size,
    nPassos: ((t.passos && t.passos.itens) || []).length,
    nPerguntas: ((t.perguntas && t.perguntas.itens) || []).length,
    capaGoogle: Boolean(capa),
    capaDeitada: deitada(capa),
    extrasGoogle: capa ? bb.fotosDoSite(c, 'mosaico').hero.length : 0,
    // A distribuição das fotos depende da primeira dobra (a colagem leva duas; a tipográfica deixa a capa livre)
    fotos: {
      padrao: BB.resumoDasFotos(BB.fotosPara(c, 'dividida'), c.fotos2),
      colagem: BB.resumoDasFotos(BB.fotosPara(c, 'colagem'), c.fotos2),
      tipografica: BB.resumoDasFotos(BB.fotosPara(c, 'tipografica'), c.fotos2)
    },
    // Os sites com as fotos reais: o texto por cima da capa só numa autorizada com o lado calmo. Eles saem com as peças
    // 3 (dna.js), que não usam na oferta os desenhos que pedem uma foto em cada item do cardápio (nenhum tem foto)
    ...(c.fotos2 ? { fotos2: true, capaTexto: CM.aceitaTexto(true, capa), pecas3: true, fotosNaOferta: 0 } : {})
  };
  return { ...f, ...f.fotos.padrao };
}
/**
 * Os fatos da pizzaria na demonstração. lead: com a prévia e o projeto (o DNA, se houver, é ignorado); opts.fotos2: o
 * site sai com as fotos reais (ao criar, antes do DNA com a marca).
 */
const fatos = (lead, opts = {}) => fatosDe(P.contexto(lead, opts.fotos2 ? { fotos2: true } : {}));
const { fatosDaDobra, dobraCabe } = BB;

/** As seções que a pizzaria tem (com conteúdo de verdade; a faixa de pedido é opcional). */
function presentes(f) {
  const s = new Set(['sobre', 'pedido', 'localizacao', 'final']);
  if (f.nItens) s.add('cardapio');
  if (f.nPassos) s.add('como');
  if ((f.nGaleria || 0) >= 3) s.add('galeria');
  if (f.nPerguntas) s.add('duvidas');
  return s;
}

/** O desenho cabe no conteúdo da pizzaria? '' (cabe) ou o motivo. */
function motivoNaoCabe(secao, desenho, f) {
  const n = f.nItens || 0;
  if (secao === 'cardapio') {
    // Peças 3: sem foto nos itens, os cartões, o mosaico e o carrossel viram caixas de texto iguais
    const semFoto = CM.ofertaPedeFoto(desenho, f);
    if (semFoto) return semFoto;
    if (desenho === 'abas') return n >= 5 && f.categorias >= 2 && f.categorias <= 6 ? '' : 'pede 5 itens em 2 categorias ou mais';
    if (desenho === 'carrossel') return n >= 4 ? '' : 'pede 4 itens ou mais';
    if (desenho === 'destaque' || desenho === 'mosaico') return n >= 3 ? '' : 'pede 3 itens ou mais';
    if (['lista', 'tabela', 'indice'].includes(desenho)) return n >= 2 ? '' : 'pede 2 itens ou mais';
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
/** A seção tem convite para pedir? (a estimativa da correção dos convites longe; o "como pedir" em cartões não tem) */
function convida(secao, desenho) {
  if (secao === 'como') return desenho !== 'cartoes';
  return ['pedido', 'faixa_pedido', 'final', 'sobre', 'cardapio', 'localizacao'].includes(secao);
}

const plano = PL.criar({
  nicho: 'pizzaria', empresa: 'a pizzaria', FAMILIA, APELIDOS, NOME, verbo: 'pedir',
  presentes, opcionais: { faixa_pedido: () => true }, motivoNaoCabe, temFoto, convida
});

/**
 * Quantas partes da página podem mostrar foto da própria pizzaria (a primeira dobra com a capa, o Sobre, a galeria e o
 * final), pelas fotos que ela tem e pela primeira dobra do DNA; o mapa não conta (toda página tem). Sem banco de
 * imagens, a pizzaria com poucas fotos não tem como encurtar o trecho sem foto: a conferência solta o limite dele
 * (src/previa.js), como na barbearia.
 */
function partesComFoto(lead) {
  const dna = D.criativoDe(lead && lead.previa && lead.previa.projeto);
  if (!dna) return 0;
  const f = fatosDaDobra(fatos(lead), dna.primeira_dobra);
  return (dna.primeira_dobra !== 'tipografica' && f.capaGoogle ? 1 : 0) + (f.sobre ? 1 : 0) + ((f.nGaleria || 0) >= 3 ? 1 : 0) + (f.final ? 1 : 0);
}

/** O plano conferido (plano.js), com as fotos da primeira dobra que o DNA escolheu. */
const normalizarPlano = (bruto, dna, ctx = {}) => plano.normalizarPlano(bruto, dna, { ...ctx, fatos: fatosDaDobra(ctx.fatos, dna.primeira_dobra) });
/** Troca o desenho das seções iguais às do site parecido (dentro do que a pizzaria comporta). */
const variarPlano = (dna, { parecido = null, recentes = [], ctx = {} } = {}) => plano.variarPlano(dna, { parecido, recentes, ctx: { ...ctx, fatos: fatosDaDobra(ctx.fatos, dna.primeira_dobra) } });

/**
 * O plano de novo (a pizzaria não tem a estrutura de hoje: arte é sempre null): na criação, depois de uma troca da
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
/** Uma foto do Google para as peças (sem selo: é da própria pizzaria ou de um cliente dela), ou null. */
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

/**
 * O convite para pedir, com a marca de convite: com os pedidos online, o cardápio com o carrinho (outra página); sem
 * eles, o formulário da própria página (montar o pedido, reservar...).
 */
const destinoDoPedido = (c) => (c.pedidos ? c.urlCardapio : `#${c.idForm}`);
const convite = (c, texto, cls) => `<a class="${cls}" href="${esc(destinoDoPedido(c))}" ${MARCA}><span>${esc(textoDoConvite(c, texto || c.t.abertura.cta))}</span>${icone('seta')}</a>`;
/**
 * Peças 3: o rótulo da barra do celular curto, numa linha só ao lado do WhatsApp (a quinta rodada, mobile: "'VER O
 * CARDÁPIO E PEDIR' quebra em duas linhas"). Até 13 letras, o do convite.
 */
const textoDaBarra = (c, texto) => (String(texto || '').length <= 13 ? texto : c.pedidos ? 'Ver cardápio' : c.acao === 'reserva' ? 'Reservar mesa' : 'Fazer pedido');
/** Com os pedidos online, o botão não fala em WhatsApp (o pedido é feito no site; o WhatsApp fica para dúvidas). */
function textoDoConvite(c, texto) {
  if (!c.pedidos || !/whats|zap/i.test(String(texto || ''))) return texto;
  return 'Fazer meu pedido';
}

/** O convite secundário da primeira dobra (a estratégia comercial do DNA); o principal é sempre o pedido. */
function secundario(c, dna, { sobreFoto = false, itens = 0 } = {}) {
  const cls = `btn btn-linha btn-lg c-btn-sec${sobreFoto ? ' c-btn-foto' : ''}`;
  switch (dna.comercial.secundario) {
    case 'whatsapp': return P.botaoWhats(c, { cls, texto: 'Chamar no WhatsApp' });
    case 'ligar': return P.botaoLigar(c, { cls });
    case 'mapa': return P.botaoMapa(c, cls);
    case 'nenhum': return '';
    default: {
      const [ancora, rotulo] = itens ? ['#catalogo', `Ver ${String(c.t.catalogo.rotulo || 'cardápio').toLowerCase()}`] : ['#sobre', 'Conhecer a pizzaria'];
      return `<a class="${cls}" href="${ancora}"><span>${esc(rotulo)}</span></a>`;
    }
  }
}

/** Categorias clicáveis (listas e cartões): com mais de 6 itens em 2 categorias ou mais. */
function filtroDe(itens) {
  const cats = [...new Set(itens.map(x => x.cat))];
  if (itens.length <= 6 || cats.length < 2) return '';
  return `<div class="filtro rv" role="group" aria-label="Filtrar por categoria"><button type="button" class="filtro-btn" aria-pressed="true" data-cat="*">Tudo</button>${cats.map(cat => `<button type="button" class="filtro-btn" aria-pressed="false" data-cat="${esc(cat)}">${esc(cat)}</button>`).join('')}</div>`;
}
const setasDoCarrossel = (oque) => `<div class="od-car-nav c-car-nav" role="group" aria-label="Ver mais ${oque}" data-car-nav hidden><button type="button" class="od-car-btn" data-car-ir="-1" aria-label="${oque === 'fotos' ? 'Fotos anteriores' : 'Itens anteriores'}">${icone('anterior')}</button><button type="button" class="od-car-btn" data-car-ir="1" aria-label="${oque === 'fotos' ? 'Próximas fotos' : 'Próximos itens'}">${icone('proxima')}</button></div>`;

/**
 * O formulário do pedido (o de sempre: src/site/pagina.js monta os campos e src/site/site.js valida e monta a
 * mensagem). Na demonstração, a janela mostra a mensagem e nada é enviado; no site oficial, abre o WhatsApp.
 */
function formulario(c) {
  const t = c.t.formulario || {};
  const nota = c.oficial ? 'Ao enviar, o WhatsApp abre com a mensagem pronta.' : 'Demonstração: ao enviar, você vê como a mensagem chega. Nada é enviado.';
  return `<form class="form c-form" id="form-acao" novalidate aria-labelledby="form-tit" data-acao="${esc(c.acao)}">
          ${P.camposDoFormulario(c)}
          <button class="btn btn-cor btn-lg btn-bloco c-form-btn" type="submit" ${MARCA}>${icone('whatsapp')}<span>${esc(t.botao || 'Enviar pelo WhatsApp')}</span></button>
          <p class="form-nota c-form-nota">${icone(c.oficial ? 'cadeado' : 'info')}<span>${esc(nota)}</span></p>
          <p class="form-ok c-form-ok" id="form-ok" role="status" hidden>Abrimos o WhatsApp com a sua mensagem: é só tocar em enviar. Se não abriu, <a id="form-link" href="#" target="_blank" rel="noopener">toque aqui</a>.</p>
        </form>`;
}
/**
 * Os pedidos online na página (com a marca dos pedidos): os passos do pedido pelo cardápio e, ao lado, como o cliente
 * acompanha cada etapa (as etapas de exemplo, marcadas). Nada de preço aqui: os preços ficam no cardápio do pedido.
 */
function passosDoPedidoOnline(c) {
  const ent = entrega(c);
  const ret = retirada(c);
  const dividir = '(meio a meio)';
  const fim = ent && ret ? ['moto', 'Entrega ou retirada', 'Você escolhe ao finalizar e acompanha pelo código.'] : ent ? ['moto', 'Receba em casa', 'Informe o endereço ao finalizar e acompanhe pelo código.']
    : ret ? ['sacola', 'Retire na pizzaria', 'Finalize e acompanhe pelo código até ficar pronto.'] : ['garfo', 'Para comer no local', 'Finalize e acompanhe pelo código.'];
  return [['pizza', 'Escolha no cardápio', 'Busque o sabor ou navegue pelas categorias.'], ['ajustes', 'Monte do seu jeito', `Tamanho, sabores ${dividir}, borda e adicionais.`], fim];
}
function acompanhamentoDeExemplo(c) {
  const ent = entrega(c);
  const etapas = ['Pedido recebido', 'Confirmado', 'Em preparação', ent ? 'Saiu para entrega' : 'Pronto para retirada', ent ? 'Entregue' : 'Retirado'];
  return `<div class="c-pz-acomp">
          <p class="c-pz-acomp-tit">${icone('recibo')}<span>Acompanhe cada etapa</span><span class="etq etq-ex">exemplo</span></p>
          <ol class="c-pz-etapas">${etapas.map((e, i) => `<li class="${i < 2 ? 'is-feito' : i === 2 ? 'is-atual' : ''}"><span class="c-pz-et-marca" aria-hidden="true">${i < 2 ? icone('check') : ''}</span><span>${esc(e)}</span></li>`).join('')}</ol>
          <p class="c-pz-acomp-nota">Cada pedido ganha um código. O cliente vê cada etapa que a pizzaria marca no painel, sem precisar ligar.</p>
        </div>`;
}
/** O título da seção do pedido (o da IA, sem falar em WhatsApp: com os pedidos online, o pedido é feito no site). */
function tituloDoPedidoOnline(c) {
  const t = String((c.t.formulario || {}).titulo || '');
  return t && !/whats|zap|mensagem/i.test(t) ? t : 'Monte o seu pedido em poucos toques';
}
// ─── Os textos com os pedidos online ──────────────────────────────────────────
// O pedido é feito no site: as frases dos textos (da IA ou do projeto padrão) que mandam pedir pelo WhatsApp viram as
// do pedido online; as dúvidas no WhatsApp continuam. Cada campo tem a sua frase (a conferência aponta frase repetida)
const semAcentoPz = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const PEDE_PELO_WHATS = /\b(peca|pecam|pedir|pede|pedido|pedidos|mande|manda|mandar|envie|envia|enviar|monte|monta|montar|reserv\w*)\b[^.!?]*\b(whats ?app|zap)\b|\b(whats ?app|zap)\b[^.!?]*\b(pedido|pedidos|pedir|peca|reserva)\b/;
const pedePeloWhats = (s) => PEDE_PELO_WHATS.test(semAcentoPz(s));
/** Troca as frases que mandam pedir pelo WhatsApp pela frase do campo (sem repetir a mesma frase seguida). */
function semPedidoPeloWhats(texto, troca) {
  const s = String(texto || '');
  if (!pedePeloWhats(s)) return s;
  const frases = s.match(/[^.!?]+[.!?]*\s*/g) || [s];
  const novas = [];
  for (const f of frases) {
    const nova = pedePeloWhats(f) ? troca : f.trim();
    if (nova && novas[novas.length - 1] !== nova) novas.push(nova);
  }
  return novas.join(' ').replace(/\s+/g, ' ').trim();
}
const TROCAS = {
  subtitulo: 'Monte o pedido aqui no site, sem aplicativo no meio.',
  catalogo: 'Escolha os sabores e monte o pedido aqui no site.',
  beneficio: 'O pedido vai direto para a pizzaria, sem aplicativo no meio.',
  beneficioTitulo: 'Pedido pelo site',
  resposta: 'Faça o pedido pelo cardápio do site: você escolhe os sabores e finaliza em poucos toques.',
  final: 'Monte o seu pedido pelo site em poucos toques.',
  seo: 'Veja o cardápio e faça o pedido pelo site.',
  sobre: 'O pedido é feito aqui no site, direto com a pizzaria.',
  passo: 'Finalize o pedido aqui no site.'
};
/** Os textos da página com os pedidos online (uma cópia: o projeto guardado não muda). */
function textosDoPedidoOnline(t) {
  const n = JSON.parse(JSON.stringify(t || {}));
  if (n.abertura) n.abertura.subtitulo = semPedidoPeloWhats(n.abertura.subtitulo, TROCAS.subtitulo);
  if (n.catalogo) n.catalogo.texto = semPedidoPeloWhats(n.catalogo.texto, TROCAS.catalogo);
  if (n.beneficios && Array.isArray(n.beneficios.itens)) {
    n.beneficios.itens = n.beneficios.itens.map(b => ({ ...b, titulo: pedePeloWhats(b.titulo) ? TROCAS.beneficioTitulo : b.titulo, texto: semPedidoPeloWhats(b.texto, TROCAS.beneficio) }));
  }
  if (n.perguntas && Array.isArray(n.perguntas.itens)) n.perguntas.itens = n.perguntas.itens.map(q => ({ ...q, resposta: semPedidoPeloWhats(q.resposta, TROCAS.resposta) }));
  if (n.final) n.final.texto = semPedidoPeloWhats(n.final.texto, TROCAS.final);
  if (n.seo) n.seo.descricao = semPedidoPeloWhats(n.seo.descricao, TROCAS.seo);
  if (n.sobre) { n.sobre.texto = semPedidoPeloWhats(n.sobre.texto, TROCAS.sobre); if (n.sobre.destaque) n.sobre.destaque = semPedidoPeloWhats(n.sobre.destaque, TROCAS.sobre); }
  if (n.passos && Array.isArray(n.passos.itens)) n.passos.itens = n.passos.itens.map(p => ({ ...p, titulo: pedePeloWhats(p.titulo) ? 'Finalize no site' : p.titulo, texto: semPedidoPeloWhats(p.texto, TROCAS.passo) }));
  return n;
}
/** As linhas de fatos da localização com os pedidos online (o delivery pede pelo site; "Aceita cartão e Pix"). */
function fatoDoPedidoOnline(c, f) {
  if (f.icone === 'moto') return 'Delivery: peça pelo site';
  return f.detalhe && /^e\s/i.test(f.detalhe) ? `${f.texto} ${f.detalhe}` : CM.fatoLinha(c, f, I.fatoLinha);
}

/** O botão "Pedir" de cada item do cardápio do site: abre o cardápio do pedido já nele. */
const pedirItem = (c, k, nome) => `<div class="od-trat-acoes c-pz-pedir"><a class="od-agendar" href="${esc(`${c.urlCardapio}?item=p${k + 1}`)}" aria-label="${esc(`Pedir: ${nome}`)}"><span>Pedir</span>${icone('seta')}</a></div>`;

/** O que o pedido pelo site tem de bom (fatos do canal, sem promessa sobre a pizzaria). */
function vantagens(c) {
  const pronta = ['check', 'Mensagem pronta', 'É só conferir e tocar em enviar.'];
  if (c.acao === 'pedido') return [['conversa', 'Direto com a pizzaria', 'Sem taxa de aplicativo no pedido.'], pronta, comoChega(c)];
  return [['conversa', 'Direto com a pizzaria', 'Sem aplicativo no meio.'], pronta, ['mais', 'Dúvidas na mesma conversa', 'Pergunte o que precisar.']];
}

/** As peças de cada seção, com o conteúdo da pizzaria. x: { fotos, cardapio } da página. */
const SECOES = {
  cardapio(c, m, it, dna, x) {
    const t = c.t.catalogo;
    const itens = x.cardapio;
    if (!itens.length) return '';
    // O destaque: o primeiro item citado pela pizzaria (nunca um de exemplo, quando há outro)
    const iDestaque = Math.max(0, itens.findIndex(i => i.origem !== 'exemplo'));
    const lista = itens.map((i, k) => ({
      nome: i.nome, etq: etiqueta(i.origem), desc: i.descricao, ico: icone(i.icone), foto: null, acoes: c.pedidos ? pedirItem(c, k, i.nome) : '', cat: i.categoria,
      destaque: k === iDestaque, mais: ''
    }));
    const comExemplo = itens.some(i => i.origem === 'exemplo');
    const nota = !comExemplo ? '' : c.oficial
      ? I.nota('Os itens marcados como <strong>exemplo</strong> podem não estar no cardápio do dia: confirme os sabores no pedido.', 'rv')
      : c.pedidos
        ? I.nota('Os itens marcados como <strong>exemplo</strong> mostram como o cardápio vai ficar. Toque em <strong>Pedir</strong> para montar a pizza e ver o carrinho (preços de exemplo nesta demonstração).', 'rv')
        : I.nota('Os itens marcados como <strong>exemplo</strong> mostram como o cardápio vai ficar. No site oficial entram os sabores, as fotos e os preços da pizzaria.', 'rv');
    return C.oferta(m, {
      id: 'catalogo', titId: 'cat-tit', arte: it.arte, tom: it.tom, n: it.n,
      cab: { rotulo: t.rotulo || 'Cardápio', titulo: t.titulo, texto: t.texto },
      itens: lista, filtro: filtroDe(lista), nota, setas: setasDoCarrossel('itens'), rotuloCarrossel: 'Cardápio: role para o lado para ver todos',
      cta: convite(c, c.t.abertura.cta, 'btn btn-cor btn-lg')
    }, it.desenho);
  },
  como(c, m, it) {
    const t = c.t.passos || {};
    const passos = t.itens || [];
    if (!passos.length) return '';
    const icones = [c.seg.icone || 'pizza', 'conversa', c.acao === 'pedido' && comoChega(c)[0] !== 'mais' ? comoChega(c)[0] : 'check'];
    // Com os pedidos online, os passos são os do pedido pelo cardápio (os mesmos da página do pedido)
    const itens = c.pedidos
      ? passosDoPedidoOnline(c).map(([ico, titulo, texto]) => ({ ico: icone(ico), titulo, texto }))
      : passos.slice(0, 4).map((p, i) => ({ ico: icone(icones[i] || 'check'), titulo: p.titulo, texto: p.texto }));
    return C.processo(m, {
      id: 'como-funciona', titId: 'passos-tit', arte: it.arte, tom: it.tom, n: it.n,
      cab: { rotulo: t.rotulo || acaoDe(c).como, titulo: t.titulo || acaoDe(c).como, texto: c.pedidos ? semPedidoPeloWhats(t.texto || '', TROCAS.passo) : t.texto || '' },
      itens,
      foto: null, cta: convite(c, c.t.abertura.cta, 'btn btn-cor btn-lg')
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
      cta: convite(c, c.t.abertura.cta, 'btn btn-cor'),
      paralaxe: dna.movimento.estilo === 'nenhum' ? 0 : 0.06,
      pecas: TK.comPecas(dna), ctaNoFim: TK.comPecas3(dna)
    }, it.desenho);
  },
  galeria(c, m, it, dna, x) {
    const fotos = x.fotos.galeria;
    if (fotos.length < 3) return '';
    // O tamanho de cada foto pela moldura dela (o mesmo cálculo da barbearia), no lugar do tamanho comum da peça
    const botao = (f, i) => () => `<button class="foto c-gal-foto" type="button" data-k="${f.k}" data-full="${esc(c.r.foto(f.k, 1200))}" data-leg="${esc(f.autor ? `Foto: ${f.autor} · Google Maps` : '')}" aria-label="Ampliar: ${esc(f.alt)}">${P.img(c, f, { sizes: BB.sizesDaGaleria(it.desenho, i, fotos.length, f) })}<span class="foto-lupa" aria-hidden="true">${icone('ampliar')}</span></button>`;
    const autores = [...new Set(fotos.map(f => f.autor).filter(Boolean))];
    return C.galeria(m, {
      id: 'fotos', titId: 'fotos-tit', arte: it.arte, tom: it.tom, n: it.n,
      cab: { rotulo: c.t.galeria.rotulo || 'Galeria', titulo: c.t.galeria.titulo || 'Fotos da pizzaria' },
      fotos: fotos.map((f, i) => ({ botao: botao(f, i) })),
      creditos: autores.length ? `<p class="creditos c-creditos">Fotos do Google Maps, publicadas por: ${esc(autores.join(', '))}.</p>` : '',
      setas: setasDoCarrossel('fotos'),
      acao: TK.comPecas3(dna) ? convite(c, c.t.abertura.cta, 'btn btn-linha') : ''
    }, it.desenho);
  },
  pedido(c, m, it, dna, x) {
    const t = c.t.formulario || {};
    const a = acaoDe(c);
    if (c.pedidos) {
      return C.convite(m, {
        id: c.idForm, titId: 'form-tit', arte: it.arte, tom: it.tom, n: it.n, numero: TK.comPecas3(dna),
        cab: { rotulo: 'Pedido online', titulo: tituloDoPedidoOnline(c), texto: 'Escolha os sabores, monte a pizza do seu jeito e finalize no site, sem aplicativo no meio. A pizzaria recebe o pedido num painel próprio e confirma cada etapa.' },
        // Os passos aparecem uma vez só: no "como pedir", quando a página tem; senão, aqui
        passos: x && x.comComo ? [] : passosDoPedidoOnline(c),
        horas: acompanhamentoDeExemplo(c),
        acoes: `${convite(c, c.t.abertura.cta, 'btn btn-cor btn-lg')}<a class="btn btn-linha btn-lg" href="${esc(c.urlAcompanhar)}"><span>Acompanhar meu pedido</span></a>`
      }, it.desenho);
    }
    return C.convite(m, {
      id: c.idForm, titId: 'form-tit', arte: it.arte, tom: it.tom, n: it.n, numero: TK.comPecas3(dna),
      cab: { rotulo: t.rotulo || a.rotulo, titulo: t.titulo || a.titulo, texto: t.texto || '' },
      passos: vantagens(c),
      horas: `<div class="c-pz-form t-base">${formulario(c)}</div>`,
      acoes: P.botaoLigar(c, { cls: 'btn btn-linha btn-lg' })
    }, it.desenho);
  },
  faixa_pedido(c, m, it, dna) {
    const a = acaoDe(c);
    // (peças 3: sem o "aberto agora": o horário só no cartão de localização)
    const chips = [...atendimentos(c).map(f => `<li>${icone(f.icone)}<span>${esc(f.texto)}</span></li>`), TK.comPecas3(dna) ? '' : aberto(c)].filter(Boolean);
    const tituloFaixa = (c.t.titulos || {}).faixa_pedido || a.titulo;
    return C.faixaConvite(m, {
      id: 'pedido-faixa', titId: 'fpedido-tit', arte: it.arte, tom: it.tom,
      rotulo: `${icone(a.ico)}<span>${esc(c.pedidos ? 'Pedido online' : a.faixa)}</span>`, titulo: c.pedidos && /whats|zap/i.test(tituloFaixa) ? a.titulo : tituloFaixa,
      horas: chips.length ? `<ul class="od-selos c-pz-chips">${chips.join('')}</ul>` : '',
      acao: convite(c, c.t.abertura.cta, 'btn btn-cor btn-lg')
    });
  },
  duvidas(c, m, it, dna) {
    const t = c.t.perguntas;
    if (!t || !(t.itens || []).length) return '';
    return C.duvidas(m, {
      id: 'duvidas', titId: 'faq-tit', arte: it.arte, tom: it.tom, n: it.n,
      cab: { rotulo: t.rotulo || 'Dúvidas', titulo: t.titulo || 'Perguntas frequentes', texto: t.texto || '' },
      itens: t.itens,
      mais: `<div class="faq-mais c-faq-mais rv"><p>Ficou com outra dúvida?</p>${P.botaoWhats(c, { cls: 'btn btn-linha', texto: 'Chamar no WhatsApp' })}</div>`,
      maisDepois: TK.comPecas3(dna)
    }, it.desenho);
  },
  localizacao(c, m, it, dna) {
    const t = c.t.localizacao;
    const enderecoMapa = c.l.address || [c.n, c.l.bairro, c.l.city, c.l.uf].filter(Boolean).join(', ');
    const embed = `https://www.google.com/maps?q=${encodeURIComponent(enderecoMapa)}&output=embed`;
    const google = c.mapa || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoMapa)}`;
    const waze = `https://waze.com/ul?q=${encodeURIComponent(enderecoMapa)}&navigate=yes`;
    // O que interessa a quem pede ou vai à pizzaria: entrega, retirada, salão, reservas, pagamento, acessibilidade e estacionamento
    const provas = pj.provasDe(c.l).filter(f => ['moto', 'sacola', 'garfo', 'mesa', 'cartao', 'acessivel', 'carro'].includes(f.icone));
    const horas = c.horario.length
      ? `<table class="horarios c-horarios"><caption>Horário de atendimento</caption><tbody>${c.horario.map((h) => { const hoje = c.hoje && h.dia.toLowerCase().startsWith(c.hoje); return `<tr${hoje ? ' class="hoje"' : ''}><th scope="row">${esc(P.maiuscula(h.dia))}</th><td>${esc(h.horas)}${hoje ? ' <span class="hoje-tag">hoje</span>' : ''}</td></tr>`; }).join('')}</tbody></table>`
      : '<p class="c-suave">Consulte o horário com a pizzaria.</p>';
    const lugar = [c.l.bairro, c.l.city].filter(Boolean).join(', ');
    return C.local(m, {
      id: 'contato', titId: 'loc-tit', arte: it.arte, tom: it.tom, n: it.n, horasAoLado: TK.comPecas3(dna),
      cab: { rotulo: t.rotulo || 'Localização', titulo: t.titulo || 'Como chegar' },
      linhas: `<div class="c-local-linha">${icone('local')}<address>${esc(c.endereco || 'Endereço não informado')}</address></div>
          ${c.telefone ? `<div class="c-local-linha">${icone('telefone')}<span>${esc(c.telefone)}</span></div>` : ''}
          ${provas.map(f => `<div class="c-local-linha">${icone(f.icone)}<span>${esc(c.pedidos ? fatoDoPedidoOnline(c, f) : CM.fatoLinha(c, f, I.fatoLinha))}</span></div>`).join('')}`,
      horas,
      acoes: `${convite(c, c.t.abertura.cta, 'btn btn-cor')}${P.botaoWhats(c, { cls: 'btn btn-linha', texto: 'Dúvidas no WhatsApp' })}${P.botaoLigar(c, { cls: 'btn btn-linha' })}`,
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
    const sobreFoto = it.desenho === 'foto';
    // Peças 3, na pizzaria que entrega: o WhatsApp no lugar do "Como chegar" (a quinta rodada, comercial: "o atendimento
    // pelo WhatsApp é elogiado na ficha e o forte da casa é o delivery"; o caminho continua na localização)
    const segundo = it.desenho === 'cartao' ? P.botaoWhats(c, { cls: 'btn btn-linha btn-lg', texto: 'Chamar no WhatsApp' })
      : TK.comPecas3(dna) && entrega(c) ? P.botaoWhats(c, { cls: `btn btn-linha btn-lg${sobreFoto ? ' c-btn-foto' : ''}`, texto: 'Chamar no WhatsApp' })
        : P.botaoMapa(c, `btn btn-linha btn-lg${sobreFoto ? ' c-btn-foto' : ''}`);
    return C.final(m, {
      arte: it.arte, tom: it.tom, titulo: t.titulo, texto: t.texto, foto: fotoDe(c, foto), veu: veuDaFoto(c, foto), horas: '',
      acoes: `${convite(c, t.botao, 'btn btn-cor btn-lg')}${segundo}`
    }, foto || semFoto ? it.desenho : 'faixa_cor');
  }
};
// O id de cada seção na página e o nome dela no menu
const ID = { cardapio: 'catalogo', sobre: 'sobre', como: 'como-funciona', galeria: 'fotos', faixa_pedido: 'pedido-faixa', duvidas: 'duvidas', localizacao: 'contato', final: 'final' };
const NAV = { cardapio: (c) => c.t.catalogo.rotulo || 'Cardápio', sobre: () => 'Sobre', como: (c) => acaoDe(c).como, galeria: () => 'Fotos', localizacao: () => 'Contato' };

/** A página da pizzaria no motor novo. lead: com projeto.criativo; opts: os de pagina.pagina (base, agora, modo, rotas). */
function pagina(lead, opts = {}) {
  const c = P.contexto(lead, opts);
  if (c.pedidos) c.t = textosDoPedidoOnline(c.t);
  const dna = D.criativoDe(c.projeto);
  const t = c.t;
  const plan = new Map((dna.plano || []).map(s => [s.secao, s]));
  const f0 = fatosDe(c);
  const dobra = dobraDaPagina(dna, f0);
  const fotos = BB.fotosPara(c, dobra, { comGaleria: plan.has('galeria') });
  const cardapio = cardapioDe(c);
  // Os fatos desta página: o desenho que não couber vira a reserva (as peças 3 pelo DNA: os sites
  // feitos antes da marca continuam com a oferta de sempre)
  const fp = { ...f0, ...BB.resumoDasFotos(fotos, c.fotos2), pecas3: TK.comPecas3(dna) };
  const x = { fotos, cardapio, comComo: false };
  // Só as seções com conteúdo nesta página
  const vai = {
    cardapio: () => cardapio.length > 0,
    // Peças 3: com o pedido online, a seção do pedido já mostra os passos e as etapas; o "como pedir" repetia o passo a
    // passo (a avaliação de verdade: "o passo a passo do pedido é explicado duas vezes")
    como: () => ((t.passos && t.passos.itens) || []).length > 0 && !(TK.comPecas3(dna) && c.pedidos),
    galeria: () => fotos.galeria.length >= 3,
    duvidas: () => ((t.perguntas && t.perguntas.itens) || []).length > 0
  };
  const doPlano = (dna.plano || []).filter(s => s.secao !== 'rodape' && FAMILIA[s.secao] && (!vai[s.secao] || vai[s.secao]())).map((s, i) => {
    const desenho = plano.cabeDesenho(s.secao, s.desenho, fp) ? s.desenho : plano.reservaDesenho(s.secao, fp, dna, { chave: c.pv.slug || c.l.id });
    return { secao: s.secao, desenho, arte: `${s.secao}:${desenho}`, id: s.secao === 'pedido' ? c.idForm : ID[s.secao], nav: NAV[s.secao] ? NAV[s.secao](c) : '', n: i + 1 };
  });
  // Peças 3: a faixa de convite longe do fim (src/site/criativo/comum.js)
  const itens = TK.comPecas3(dna) ? CM.faixaLongeDoFinal(doPlano) : doPlano;
  x.comComo = itens.some(i => i.secao === 'como');
  const tomDaDobra = CM.tomDaDobra(dobra, dna);
  CM.tonsDaPagina(itens, dna, plan, tomDaDobra);
  const cabecalho = dna.cabecalho === 'transparente' && !SOBRE_FOTO.includes(dobra) ? 'barra' : dna.cabecalho;
  const barraCel = dna.barra_celular;
  const lugar = [c.l.bairro, c.l.city].filter(Boolean).join(', ');
  const capa = fotos.capa;
  const mono = bb.monograma(c.n, { fora: FORA_DO_MONOGRAMA, reserva: 'P' });
  const a = acaoDe(c);
  const atende = atendimentos(c);
  const comoAtende = atende.map((f, i) => (i ? f.texto.toLowerCase() : f.texto)).join(', ').replace(/, ([^,]*)$/, ' e $1');
  const infoDobra = [lugar ? `${icone('local')}<span>${esc(lugar)}</span>` : '', c.telefone ? `${icone('telefone')}<span>${esc(c.telefone)}</span>` : '', comoAtende ? `${icone(a.ico)}<span>${esc(comoAtende)}</span>` : ''].filter(Boolean);
  // Peças revistas pela avaliação de verdade: o horário de funcionamento só no cartão de localização (sem o "Aberto agora")
  // Peças 3: sem a etiqueta do lugar quando a abertura já fala do bairro ou da cidade (src/site/criativo/comum.js)
  // (peças 3: sem o lugar quando a abertura já fala dele ou quando a faixa de cima do cabeçalho já o mostra)
  const lugarNoSelo = lugar && !(TK.comPecas3(dna) && (cabecalho === 'faixa_info' || CM.aberturaFalaDoLugar(c, t.abertura)));
  const selos = [lugarNoSelo ? `<li>${icone('local')}<span>${esc(lugar)}</span></li>` : '', ...atende.slice(0, 2).map(f => `<li>${icone(f.icone)}<span>${esc(f.texto)}</span></li>`), TK.comPecas3(dna) ? '' : aberto(c)].filter(Boolean);
  const m = {
    ic: icone,
    // A regra das fotos reais (dna.reais): nada desenhado no lugar de foto nas peças (src/site/criativo/componentes.js)
    reais: TK.comReais(dna),
    cta: { href: destinoDoPedido(c), texto: textoDoConvite(c, t.abertura.cta), marca: MARCA, ico: a.ico },
    abertura: { rotulo: t.abertura.rotulo, titulo: t.abertura.titulo, subtitulo: t.abertura.subtitulo },
    secundario: secundario(c, dna, { sobreFoto: ['ponta', 'revista'].includes(dobra), itens: cardapio.length }),
    selos: selos.length ? `<ul class="od-selos">${selos.join('')}</ul>` : '',
    topo: { nome: c.n, marca: I.logoMono(mono), links: [], info: [lugar ? `${icone('local')}${esc(lugar)}` : '', c.telefone ? `${icone('telefone')}${esc(c.telefone)}` : '', comoAtende ? `${icone(a.ico)}${esc(comoAtende)}` : ''].filter(Boolean), contato: c.telefone ? `${icone('telefone')}<span>${esc(c.telefone)}</span>` : '' },
    dobra: {
      capa: fotoDe(c, capa), extras: fotos.extras.map(f => fotoDe(c, f)), veu: veuDaFoto(c, capa), tom: tomDaDobra === 'foto' ? 'base' : tomDaDobra,
      fotos2: Boolean(c.fotos2),
      mini: () => '',
      nome: c.n, lugar, info: infoDobra,
      // Na tipográfica, o lado mostra onde fica, o telefone e como a pizzaria atende
      cartao: infoDobra.length ? `<ul class="c-dobra-info c-dobra-info-cartao">${infoDobra.map(i => `<li>${i}</li>`).join('')}</ul>` : '',
      letreiro: [c.n, ...cardapio.filter(i => i.origem !== 'exemplo').slice(0, 3).map(i => i.nome), lugar].filter(Boolean),
      // A ilustração da abertura tipográfica (só com a marca das peças revistas)
      arte: AR.daDobra(dna, c.pv.slug || c.l.id, dobra)
    },
    // A barra do celular sempre (o pedido é o caminho principal): o convite e, conforme o DNA, o WhatsApp ou ligar e mapa
    barra: { texto: TK.comPecas3(dna) ? textoDaBarra(c, textoDoConvite(c, t.abertura.cta)) : '', secundario: barraCel === 'icones' ? `${P.botaoLigar(c, { cls: 'btn btn-linha c-barra-ico' })}${P.botaoMapa(c, 'btn btn-linha c-barra-ico')}` : P.botaoWhats(c, { cls: 'btn btn-linha c-barra-sec', texto: 'WhatsApp' }) }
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
    links: [`<a href="${esc(destinoDoPedido(c))}">${esc(textoDoConvite(c, t.abertura.cta))}</a>`, c.mapa ? `<a href="${esc(c.mapa)}" target="_blank" rel="noopener">Como chegar</a>` : '', c.insta ? `<a href="${esc(c.insta)}" target="_blank" rel="noopener">Instagram</a>` : ''].filter(Boolean),
    base: [
      `<p>© ${ano} ${esc(pj.comPonto(c.n))}${c.oficial ? ' Site criado pela GBL.' : ' Demonstração não oficial criada pela GBL, ainda não publicada pela empresa.'}</p>`,
      creditos.length ? `<p>Fotos do Google Maps, publicadas por: ${esc(creditos.join(', '))}.</p>` : ''
    ].filter(Boolean)
  };
  const rodapeDesenho = (plan.get('rodape') || {}).desenho || 'escuro';
  // Com os pedidos online, o WhatsApp fica para dúvidas: a janela da demonstração mostra como "a sua mensagem" chega
  const janelas = P.janelas({ ...c, ...(c.pedidos ? { at: { ...c.at, chega: 'a sua mensagem' } } : {}), galeria: fotos.galeria, tem: (tipo) => (tipo === 'galeria' ? temGaleria : c.tem(tipo)) });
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
  const cssNicho = c.r.criativoPz || pacotes.rota('criativo-pizzaria.css');
  const cssPedidos = c.pedidos ? pacotes.rota('criativo-pedidos.css') : '';
  const jsMotor = c.r.criativoJs || pacotes.rota('criativo.js');
  const tons = require('./cores').tonsDe(dna.paleta);
  const html = `<!doctype html>
<html lang="pt-BR" class="${CM.classesDoHtml(dna, { nicho: 'pizzaria', dobra, cabecalho, barra: barraCel, c, capa })}">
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
${preFontes.map(arq => `<link rel="preload" href="${esc(c.r.fonteHtml(arq))}" as="font" type="font/woff2" crossorigin>`).join('\n')}
${capaPreload}
<link rel="icon" href="${esc(c.r.icone)}" type="image/svg+xml">
<link rel="stylesheet" href="${esc(cssMotor)}">
<link rel="stylesheet" href="${esc(cssNicho)}">
${cssPedidos ? `<link rel="stylesheet" href="${esc(cssPedidos)}">
` : ''}<link rel="stylesheet" href="${esc(c.r.tema)}">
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

/** O monograma do logo do site (o agendamento e os pedidos usam o mesmo: src/agenda/paginas.js logoComoNoSite) */
const monograma = (nome) => bb.monograma(nome, { fora: FORA_DO_MONOGRAMA, reserva: 'P' });

module.exports = {
  FAMILIA, NOME, APELIDOS, SEM_FOTO_FINAL, monograma, desenhosDe: plano.desenhosDe, jornada: plano.jornada, cabeDesenho: plano.cabeDesenho,
  reservaDesenho: plano.reservaDesenho, correcoes: plano.correcoes, diferencas: plano.diferencas,
  fatos, fatosDe, fatosDaDobra, cardapioDe, dobraCabe, presentes, motivoNaoCabe, temFoto, convida,
  partesComFoto, normalizarPlano, variarPlano, estrutura, pagina, textosDoPedidoOnline, pedePeloWhats
};
