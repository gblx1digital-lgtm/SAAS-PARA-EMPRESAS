/**
 * O que as páginas do motor novo de todos os nichos fazem igual (os adaptadores: src/site/criativo/<nicho>.js):
 * - tonsDaPagina: o fundo de cada seção pelo ritmo da direção, o tom que o plano pediu e as regras (nunca dois fundos
 *   fortes seguidos; o convite e a faixa de agendamento com fundo forte);
 * - tomDaDobra: o fundo da primeira dobra (a foto, a cor da marca ou o tom alternado nas direções sóbrias);
 * - classesDoHtml: as escolhas do DNA no <html> (o CSS fixo do motor desenha cada uma), com o lado da foto e o arranjo
 *   do celular da primeira dobra nos DNAs que os têm (src/site/criativo/composicao.js).
 * O convite e a faixa de convite têm o nome de cada nicho (agende e faixa_agenda na odontologia e na barbearia; pedido e
 * faixa_pedido na pizzaria); o final, o mesmo em todos.
 */
const P = require('../pagina');
const composicao = require('./composicao');
const { icone } = require('../icones');

const PESADOS = new Set(['escuro', 'cor']);
const CONVITES = new Set(['agende', 'pedido']);
const FAIXAS = new Set(['faixa_agenda', 'faixa_pedido']);
const { DIRECOES_SOBRIAS } = composicao;
// Os desenhos com o texto por cima da foto (na primeira dobra, no Sobre e no final). Nos sites com as fotos reais (a
// marca fotos: 2), só sobre uma foto autorizada com o lado calmo (a análise: src/fotos-reais-ia.js) e nunca sobre uma
// foto do Google (a regra de exibição do Google: a foto não pode ser coberta)
const TEXTO_NA_FOTO = { dobra: ['ponta', 'revista', 'cartao', 'assimetrica'], sobre: ['faixa'], final: ['foto', 'cartao'] };
/** A foto aceita texto por cima? Sem a marca das fotos reais, a regra de antes (sim); com ela, só a autorizada com o lado calmo. */
const aceitaTexto = (fotos2, f) => !fotos2 || Boolean(f && f.real && f.lc);
/**
 * O mapa da localização nos sites com as fotos reais (o mesmo nos 3 nichos): a foto da fachada autorizada (a função
 * localizacao) no lugar do mapa desenhado; sem ela, o endereço em destaque e o botão, sem mapa desenhado. O mapa do
 * Google só carrega quando a pessoa pede (o mesmo botão de sempre: src/site/site.js). Peças 3 (curto): no cartão, o
 * bairro e a cidade (o endereço inteiro já está nas informações ao lado: eram três vezes o mesmo endereço na seção).
 */
function mapaReal(c, { embed, lugar = '', curto = false }) {
  const fachada = (c.fotos || []).find(f => f.real && f.papel === 'localizacao') || null;
  const acao = `<div class="c-mapa-acao">
              <button class="btn btn-cor" id="mapa-carregar" type="button">${icone('mapa')}<span>Ver mapa</span></button>
              <p>O mapa do Google só carrega quando você pede.</p>
            </div>`;
  const miolo = fachada
    ? `${P.img(c, fachada, { cls: 'c-mapa-foto', sizes: '(min-width: 960px) 50vw, 100vw' })}
            ${lugar ? `<span class="c-mapa-rotulo">${P.esc(lugar)}</span>` : ''}`
    : `<div class="c-mapa-end"><span class="c-mapa-end-ico" aria-hidden="true">${icone('local')}</span><p>${P.esc((curto && lugar) || c.endereco || lugar || c.n)}</p></div>`;
  return `<div class="mapa c-mapa rv ${fachada ? 'c-mapa-fachada' : 'c-mapa-sem'}" id="mapa" data-src="${P.esc(embed)}" data-titulo="Mapa de ${P.esc(c.n)}">
          <div class="mapa-ph c-mapa-ph">
            ${miolo}
            ${acao}
          </div>
        </div>`;
}
/**
 * A imagem da prévia do link (og:image) nos sites com as fotos reais: só a da capa autorizada (a cópia link.jpg de
 * src/fotos-reais.js); com a capa do Google, nenhuma (a regra do Google não deixa a foto sair da página).
 */
const ogReal = (c, capa) => (c.base && !c.oficial && capa && capa.real && c.r.realLink ? `${c.base}${c.r.realLink(capa.real)}` : '');

/** O fundo de cada seção pelo ritmo da direção, o tom que o plano pediu e as regras: nunca dois fundos fortes seguidos. */
function tonsDaPagina(itens, dna, plano, tomDaDobra) {
  const ritmo = dna.secoes.ritmo;
  // Peças 3 (a avaliação de verdade: "fotos e equipe seguidas no mesmo fundo"): duas seções seguidas nunca no mesmo
  // fundo claro (base e alt se alternam, também no ritmo contínuo e no tom que a IA pediu)
  const alternar = Number(dna.pecas) >= 3;
  let anterior = tomDaDobra === 'foto' ? 'base' : tomDaDobra;
  let k = 0;
  const CICLO = ['base', 'alt', 'cor', 'base', 'escuro', 'alt'];
  for (const it of itens) {
    const pedido = (plano.get(it.secao) || {}).tom;
    let tom;
    if (FAIXAS.has(it.secao)) tom = 'cor';
    else if (CONVITES.has(it.secao)) tom = ritmo === 'contraste' || ritmo === 'blocos' ? 'cor' : 'escuro';
    else if (it.secao === 'final') tom = ['tipografico', 'faixa_cor', 'dividido'].includes(it.desenho) ? 'cor' : 'base';
    else if (pedido) tom = pedido;
    else if (ritmo === 'continuo') tom = 'base';
    else if (ritmo === 'blocos') tom = CICLO[k % CICLO.length];
    else if (ritmo === 'contraste') tom = k % 3 === 2 ? 'escuro' : anterior === 'base' ? 'alt' : 'base';
    else tom = anterior === 'base' ? 'alt' : 'base';
    if (alternar && tom === anterior && (tom === 'base' || tom === 'alt')) tom = tom === 'base' ? 'alt' : 'base';
    if (PESADOS.has(tom) && PESADOS.has(anterior)) tom = it.secao === 'final' || CONVITES.has(it.secao) ? (anterior === 'cor' ? 'escuro' : 'cor') : 'base';
    if (PESADOS.has(tom) && PESADOS.has(anterior)) tom = 'alt';
    it.tom = tom;
    anterior = tom;
    k++;
  }
  if (alternar) primeiraDiferenteDaDobra(itens, dna, tomDaDobra);
  return itens;
}
/**
 * Peças 3: a primeira seção com um fundo que se vê diferente do da abertura. Nos temas escuros, a base e o tom alternado
 * são dois quase-pretos (a quinta rodada, fluidez: "a abertura e o cardápio no mesmo quase-preto, separados só pela
 * faixa rolante"): com os dois escuros e quase iguais, a seção vai para o tom que mais se diferencia e combina com a
 * seção seguinte. Os convites, as faixas e o final ficam com o tom deles.
 */
function primeiraDiferenteDaDobra(itens, dna, tomDaDobra) {
  const a = itens[0];
  if (!a || tomDaDobra === 'foto' || FAIXAS.has(a.secao) || CONVITES.has(a.secao) || a.secao === 'final' || !dna.paleta) return itens;
  const tons = require('./cores').tonsDe(dna.paleta);
  const lum = (tom) => require('./cores').luminancia((tons[tom] || tons.base).fundo);
  const razao = (x, y) => (Math.max(lum(x), lum(y)) + 0.05) / (Math.min(lum(x), lum(y)) + 0.05);
  if (lum(tomDaDobra) >= 0.05 || lum(a.tom) >= 0.05 || razao(tomDaDobra, a.tom) >= 1.3) return itens;
  const prox = itens[1] ? itens[1].tom : '';
  const novo = ['escuro', 'alt', 'base', 'cor'].find(t => t !== a.tom && t !== prox && !(PESADOS.has(t) && PESADOS.has(prox)) && razao(tomDaDobra, t) >= 1.5);
  if (novo) a.tom = novo;
  return itens;
}

/**
 * O fundo da primeira dobra: 'foto' (o texto sobre a foto), a cor da marca ou o tom alternado (tipográfica) ou 'base'.
 * Com as peças 3, a dobra com o texto à parte da foto leva o tom do DNA (dna.dobra_tom: src/site/criativo/composicao.js).
 */
const tomDaDobra = (dobra, dna) => (['ponta', 'revista'].includes(dobra) ? 'foto' : dobra === 'tipografica' ? (DIRECOES_SOBRIAS.includes(dna.direcao) ? 'alt' : 'cor')
  : Number(dna.pecas) >= 3 && composicao.temTom(dobra) && composicao.TONS_DOBRA.includes(dna.dobra_tom) ? dna.dobra_tom : 'base');

/** O que vai no <html>: as escolhas do DNA (o CSS fixo do motor desenha cada uma). */
function classesDoHtml(dna, { nicho, dobra, cabecalho, barra, c, capa = null }) {
  return [
    'v3', `nicho-${nicho}`, `d-${dna.direcao}`, `dobra-${dobra}`, `cab-${cabecalho}`, `bc-${barra}`, `st-${dna.titulos}`,
    `bf-${dna.botoes.forma}`, `bp-${dna.botoes.preenchimento}`, `bx-${dna.botoes.caixa}`, `sep-${dna.secoes.separador}`,
    `ritmo-${dna.secoes.ritmo}`, `resp-${dna.secoes.respiro}`, `grade-${dna.secoes.grade}`, `cantos-${dna.secoes.cantos}`,
    `mov-${dna.movimento.estilo}`, `int-${dna.movimento.intensidade}`, `ft-${dna.foto.tratamento}`, `fe-${dna.foto.enquadramento}`,
    `modo-${dna.paleta.modo}`, ...dna.elementos.map(e => `el-${e}`), dna.detalhe ? `det-${dna.detalhe}` : '',
    c.agenda ? 'com-agenda' : '', c.pedidos ? 'com-pedidos' : '', c.oficial ? 'oficial' : 'demo',
    // As fotos reais: o lado calmo da capa autorizada (src/site/criativo-fotos.css põe o texto da abertura desse lado)
    c.fotos2 && capa && capa.real && TEXTO_NA_FOTO.dobra.includes(dobra) && ['direita', 'topo'].includes(capa.lc) ? `capa-lc-${capa.lc}` : '',
    // A composição da primeira dobra (só nos DNAs com os campos: src/site/criativo/composicao.js): o lado da foto no
    // computador e o arranjo do celular, no que se aplica à composição que a página montou
    ...composicao.classesDoHtml(dna, dobra, { titulo: c && c.t && c.t.abertura ? c.t.abertura.titulo : '' })
  ].filter(Boolean).join(' ');
}

/**
 * Sites com as fotos reais: o quadro do nicho na abertura (os próximos horários) vai para o bloco do texto quando
 * ficaria por cima de uma foto do Google (a regra de exibição do Google: nada por cima da foto). Na colagem, ele cobre
 * uma das fotos menores; nas outras composições, a capa. capa e extras: as fotos da abertura (as do contexto da página).
 */
function miniNoTexto(c, dobra, capa, extras = []) {
  if (!c.fotos2) return false;
  const doGoogle = (f) => Boolean(f) && !f.real;
  return dobra === 'colagem' ? [capa, ...extras.slice(0, 2)].some(doGoogle) : doGoogle(capa);
}

/**
 * A linha de um fato do endereço (base: src/site/odontologia.js fatoLinha). Nos sites com as fotos reais, o detalhe que
 * continua a frase vem sem os dois-pontos: "Aceita cartão e Pix", e não "Aceita cartão: e Pix". Nos outros sites, a
 * linha de sempre (as travas).
 */
function fatoLinha(c, f, base) {
  if (c.fotos2 && f.detalhe && /^e\s/i.test(f.detalhe)) return `${f.texto} ${f.detalhe}`;
  const linha = base(f);
  // Peças 3: depois dos dois-pontos, a frase continua em minúscula ("Retirada no local: peça antes e retire"; a avaliação
  // de verdade: "maiúscula errada depois dos dois-pontos"). O lugar (bairro e cidade) fica como é: são nomes próprios
  const p3 = Number(((c.projeto || {}).criativo || {}).pecas) >= 3;
  return p3 && f.icone !== 'local' ? linha.replace(/: (\p{Lu})(?=\p{Ll})/u, (m, a) => `: ${a.toLowerCase()}`) : linha;
}

/**
 * Peças revistas pela avaliação de verdade (tokens.comPecas3): os números dos títulos das seções em sequência, na ordem da
 * página (01, 02, 03...). Só as seções com o título numerado contam: a faixa de convite, o final e o rodapé não têm
 * número, e a numeração pela posição da seção pulava (03, 06, 08), o que parecia erro. Com as peças 3, a seção da
 * clínica (ou o Sobre) e a do agendamento também têm o número (c-num-solto: o título delas não é o comum): sem ele, a
 * avaliação via a numeração pular a clínica.
 */
function renumerar(html) {
  let n = 0;
  return String(html).replace(/<span class="(c-num(?: c-num-solto)?)" aria-hidden="true">\d+<\/span>/g, (todo, cls) => `<span class="${cls}" aria-hidden="true">${String(++n).padStart(2, '0')}</span>`);
}
/**
 * Peças revistas pela avaliação de verdade: a abertura sem o "Aberto agora" / "Fechado agora · abre às..." (o horário de
 * funcionamento fica só no cartão de localização; repetido na abertura, a avaliação desconta). selos: o HTML da lista.
 */
function semAberto(selos) {
  const r = String(selos || '').replace(/<li class="od-aberto"[\s\S]*?<\/li>/g, '');
  return /<ul class="od-selos">\s*<\/ul>/.test(r) ? '' : r;
}

/** Sem acento e em minúsculas, para comparar textos (o rótulo com o bairro). */
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** O texto fala do nome (a palavra inteira, sem acento e sem diferença de maiúsculas: "Sé" não está em "sessão")? */
const fala = (texto, nome) => {
  const n = semAcento(nome).trim();
  return Boolean(n) && new RegExp(`(^|[^a-z0-9])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(semAcento(texto));
};
/** A abertura já fala do bairro ou da cidade (o rótulo, o título ou o texto dela)? */
function aberturaFalaDoLugar(c, { rotulo = '', titulo = '', subtitulo = '' } = {}) {
  const dito = `${rotulo || ''} ${String(titulo || '').replace(/\*/g, '')} ${subtitulo || ''}`;
  return [c.l.bairro, c.l.city].filter(Boolean).some(x => fala(dito, x));
}
/**
 * Peças 3: as etiquetas da abertura sem repetir o que ela já diz. A avaliação de verdade via as mesmas peças em todo
 * site ("sobretítulo com bairro", "etiquetas de local"). O lugar sai quando o rótulo, o título ou o texto da abertura já
 * falam do bairro ou da cidade; o "Agendamento online", quando o quadro dos próximos horários está na abertura
 * (comQuadro). O CRO fica. Sem o horário de funcionamento (só no cartão de localização). Sem nada para mostrar: ''.
 * noTopo: o cabeçalho com a faixa de informações (faixa_info) já mostra o bairro e a cidade em cima, em todo tamanho de
 * tela; repetido embaixo dos botões, o lugar só empurrava a foto para baixo (a quinta rodada: "a foto começa em 590 px").
 */
function selosDaAbertura(c, { rotulo = '', titulo = '', subtitulo = '', comQuadro = false, noTopo = false } = {}) {
  const lugar = [c.l.bairro, c.l.city].filter(Boolean);
  const itens = [];
  if (lugar.length && !noTopo && !aberturaFalaDoLugar(c, { rotulo, titulo, subtitulo })) itens.push(`<li>${icone('local')}<span>${P.esc(lugar.join(', '))}</span></li>`);
  if (c.agenda && !comQuadro) itens.push(`<li>${icone('calendario')}<span>Agendamento online</span></li>`);
  if (c.rt && c.rt.cro) itens.push(`<li>${icone('escudo')}<span>${P.esc(c.rt.cro)}</span></li>`);
  return itens.length ? `<ul class="od-selos">${itens.join('')}</ul>` : '';
}

/**
 * Peças revistas pela avaliação de verdade: os títulos de seção longos (TITULO_LONGO letras ou mais, sem as marcas do
 * destaque) ganham a classe c-h2-longo (src/site/criativo-pecas3.css: um pouco menores no celular, para não ocuparem 5
 * linhas).
 */
const TITULO_LONGO = 38;
function marcarTitulosLongos(html) {
  return String(html).replace(/<h2 id="([^"]*)" class="(c-h2(?: [^"]*)?)">([\s\S]*?)<\/h2>/g, (todo, id, cls, dentro) => {
    if (/\bc-h2-longo\b/.test(cls)) return todo;
    const letras = dentro.replace(/<[^>]*>/g, '').replace(/&[a-z#0-9]+;/gi, 'x').trim().length;
    return letras >= TITULO_LONGO ? `<h2 id="${id}" class="${cls} c-h2-longo">${dentro}</h2>` : todo;
  });
}
/**
 * Peças 3: o parágrafo em letra grande (o manifesto e o tipográfico do Sobre) com PARAGRAFO_LONGO letras ou mais ganha a
 * classe c-sobre-longo (src/site/criativo-pecas3.css: no celular, a letra de texto; um parágrafo assim ocupava 11 linhas
 * em letra grande, e a avaliação achou cansativo).
 */
const PARAGRAFO_LONGO = 260;
function marcarParagrafosLongos(html) {
  return String(html).replace(/<p class="(c-sobre-p c-sobre-grande)( rv)?">([\s\S]*?)<\/p>/g, (todo, cls, rv, dentro) => {
    const letras = dentro.replace(/<[^>]*>/g, '').replace(/&[a-z#0-9]+;/gi, 'x').trim().length;
    return letras >= PARAGRAFO_LONGO ? `<p class="${cls} c-sobre-longo${rv || ''}">${dentro}</p>` : todo;
  });
}
/**
 * As seções da página com as peças revistas pela avaliação de verdade: a numeração em sequência, os títulos longos e os
 * parágrafos longos em letra grande.
 */
/**
 * Peças 3: os cabeçalhos das seções num alinhamento só. A linha do tempo e as dúvidas em colunas centralizavam o
 * cabeçalho, e a avaliação de verdade viu o acabamento inconsistente ("diferente das outras"). Na direção de títulos
 * centralizados, todos continuam centralizados.
 */
const cabecalhosAlinhados = (html) => String(html).split('class="c-cab c-cab-centro ').join('class="c-cab ');
const secoesRevistas = (html) => marcarParagrafosLongos(marcarTitulosLongos(renumerar(cabecalhosAlinhados(html))));

/**
 * Peças 3: as frases fixas do nicho trocadas pelas revistas na página pronta (pares [de, para], na ordem: as mais longas
 * antes das que estão dentro delas). Os sites sem a marca ficam com as frases de sempre.
 */
const revisarTextos = (html, pares) => (pares || []).reduce((h, [de, para]) => h.split(de).join(para), String(html));

/**
 * A oferta sem foto (peças 3). Os desenhos da oferta (tratamentos, serviços, cardápio) que pedem uma foto em cada item:
 * com as fotos reais, os itens não têm foto, e esses desenhos viravam caixas de texto iguais lado a lado (a avaliação:
 * "três cartões iguais"). Com a marca pecas 3 e nenhum item com foto, eles não cabem: na criação, o plano fica com a
 * reserva (o desenho que a direção prefere e os sites recentes usaram menos); num site que ganhou a marca depois, a
 * página usa o desenho para texto mais próximo do pedido (OFERTA_SEM_FOTO) que cabe no conteúdo.
 */
const OFERTA_COM_FOTO = ['cartoes', 'mosaico', 'carrossel'];
const OFERTA_SEM_FOTO = {
  cartoes: ['abas', 'tabela', 'indice', 'lista', 'destaque'],
  mosaico: ['indice', 'destaque', 'abas', 'tabela', 'lista'],
  carrossel: ['tabela', 'abas', 'lista', 'indice', 'destaque']
};
/** '' (cabe) ou o motivo de o desenho da oferta não caber sem foto nos itens. f: { pecas3, fotosNaOferta }. */
const ofertaPedeFoto = (desenho, f) => (f && f.pecas3 && !f.fotosNaOferta && OFERTA_COM_FOTO.includes(desenho) ? 'pede uma foto em cada item (os itens não têm foto)' : '');
/** O desenho da oferta na página: o pedido ou, se ele pede foto que os itens não têm, o mais próximo feito para texto. */
function desenhoDaOferta(desenho, f, cabe = () => true) {
  if (!ofertaPedeFoto(desenho, f)) return desenho;
  return OFERTA_SEM_FOTO[desenho].find(d => cabe(d)) || 'lista';
}

/**
 * Peças 3: duas seções que não devem ficar seguidas (a e b, pelo campo secao). Seguidas, a de baixo desce uma posição
 * (trocando com a seção depois dela, se não é o final) ou, sem como, a de cima sobe uma. Devolve a lista nova (ou a mesma).
 */
/**
 * Peças 3: a faixa de convite (agendar ou pedir) no lugar dela. A avaliação de verdade viu o fim da página virar uma
 * sequência de convites (a faixa, a localização com o botão e o final) e, depois, dois blocos de convite parecidos na
 * segunda metade (a faixa e a seção do agendamento). Regras: pelo menos 3 seções entre ela e o final, sem encostar no
 * convite e, com a seção do convite na página, na outra metade dela (convite na segunda metade: a faixa na primeira).
 * Fora das regras, ela vai para o lugar certo mais perto do preferido (logo no começo, com o convite na segunda
 * metade; o meio, sem ele). Sem lugar certo: com o convite na página, ela sai (ele e o final já convidam); sem ele, fica.
 */
function faixaLongeDoFinal(itens) {
  const i = itens.findIndex(x => FAIXAS.has(x.secao));
  if (i < 0) return itens;
  const fimDe = (l) => { const f = l.findIndex(x => x.secao === 'final'); return f >= 0 ? f : l.length; };
  const convDe = (l) => l.findIndex(x => CONVITES.has(x.secao));
  const encosta = (l, j) => CONVITES.has((l[j - 1] || {}).secao) || CONVITES.has((l[j + 1] || {}).secao);
  const certo = (l, j) => {
    const fim = fimDe(l);
    const c = convDe(l);
    if (j < 1 || fim - j - 1 < 3 || encosta(l, j)) return false;
    return c < 0 || (c >= fim / 2) !== (j >= fim / 2);
  };
  if (certo(itens, i)) return itens;
  const lista = itens.slice();
  const [faixa] = lista.splice(i, 1);
  const fim = fimDe(lista);
  const c = convDe(lista);
  const alvo = c >= 0 && c >= fim / 2 ? 1 : Math.floor(fim / 2);
  const lugares = Array.from({ length: fim + 1 }, (_, j) => j).sort((a, b) => Math.abs(a - alvo) - Math.abs(b - alvo) || a - b);
  for (const j of lugares) {
    const l = lista.slice();
    l.splice(j, 0, faixa);
    if (certo(l, j)) return l;
  }
  return c >= 0 ? lista : itens;
}

function separarVizinhas(itens, a, b) {
  const ia = itens.findIndex(x => x.secao === a);
  const ib = itens.findIndex(x => x.secao === b);
  if (ia < 0 || ib < 0 || Math.abs(ia - ib) !== 1) return itens;
  const lista = itens.slice();
  const lo = Math.min(ia, ib);
  const hi = lo + 1;
  const fim = (x) => !x || ['final', 'rodape'].includes(x.secao);
  if (!fim(lista[hi + 1])) [lista[hi], lista[hi + 1]] = [lista[hi + 1], lista[hi]];
  else if (lo > 0) [lista[lo - 1], lista[lo]] = [lista[lo], lista[lo - 1]];
  else return itens;
  return lista;
}

/**
 * Peças 3: a seção longe das proibidas (nenhuma delas como vizinha): ela vai para o lugar livre mais perto de onde
 * estava, antes do final. Sem lugar livre (a página curta), fica onde estava.
 */
function afastar(itens, secao, proibidas) {
  const i = itens.findIndex(x => x.secao === secao);
  if (i < 0) return itens;
  const ruim = (l, j) => [l[j - 1], l[j + 1]].some(x => x && proibidas.includes(x.secao));
  if (!ruim(itens, i)) return itens;
  const resto = itens.slice();
  const [ela] = resto.splice(i, 1);
  const f = resto.findIndex(x => x.secao === 'final');
  const fim = f >= 0 ? f : resto.length;
  const lugares = Array.from({ length: fim + 1 }, (_, j) => j).sort((a, b) => Math.abs(a - i) - Math.abs(b - i) || a - b);
  for (const j of lugares) {
    const l = resto.slice();
    l.splice(j, 0, ela);
    if (!ruim(l, j)) return l;
  }
  return itens;
}

// ─── O nome da empresa com o artigo certo (peças 3) ─────────────────────────
/**
 * A primeira palavra do nome decide o artigo: "do Consultório Aroeira", "da Clínica Ipê"; sem saber (um nome de marca
 * ou de pessoa), sem artigo: "de Sorriso Leve". As frases fixas do sistema usavam sempre "da" e "a", e a avaliação de
 * verdade viu "a Consultório" e "da Consultório" na janela do WhatsApp.
 */
const NOMES_MASCULINOS = new Set(('consultorio consultorios instituto centro espaco studio estudio nucleo grupo atelie atelier salao restaurante bar ' +
  'emporio ponto recanto forno rancho clube complexo hospital laboratorio escritorio dr doutor box boteco buteco armazem galpao cantinho mundo').split(' '));
const NOMES_FEMININOS = new Set(('clinica clinicas policlinica barbearia pizzaria odontologia odonto casa cantina padaria oficina dra doutora estetica ' +
  'academia companhia cia sorveteria lanchonete hamburgueria churrascaria esmalteria').split(' '));
function artigoDoNome(nome) {
  const w = String(nome || '').trim().split(/\s+/)[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  if (NOMES_MASCULINOS.has(w)) return { a: 'o', de: 'do' };
  if (NOMES_FEMININOS.has(w)) return { a: 'a', de: 'da' };
  return { a: '', de: 'de' };
}
/**
 * Peças 3: na página pronta, "da <nome>" vira "do <nome>" ou "de <nome>" (no texto e nos links do WhatsApp), e os
 * botões de demonstração do WhatsApp e de ligar levam o título da janela com o artigo certo e com quem fala com a
 * empresa (quem: "o paciente" na odontologia). O script comum usava "a <nome>" e "o cliente" (src/site/site.js lê o
 * data-demo-tit; sem ele, como antes).
 */
// As contrações com o artigo antes do nome, no masculino e no feminino ("no Aroeira" e "na Aroeira")
const CONTRACOES = { no: 'na', do: 'da', ao: 'à', pelo: 'pela', num: 'numa' };
const CONTRACOES_F = Object.fromEntries(Object.entries(CONTRACOES).map(([m, f]) => [f, m]));
/**
 * Peças 3: o nome sem o tipo ("Aroeira", de "Consultório Aroeira") com o artigo do tipo em toda a página: a IA escrevia
 * "Primeira vez no Aroeira?" numa seção e "Na Aroeira, a consulta começa" em outra (a avaliação de verdade: "o nome
 * muda de gênero"). Só quando os dois gêneros aparecem na página, só as contrações logo antes do nome (no/na, do/da,
 * ao/à, pelo/pela, num/numa) e com a maiúscula de começo de frase preservada.
 */
function artigoDoTipo(html, nome) {
  const ar = artigoDoNome(nome);
  const palavras = String(nome || '').trim().split(/\s+/).filter(w => !/^fict[íi]ci[oa]$/i.test(w));
  if (!ar.a || palavras.length < 2) return String(html);
  const resto = palavras.slice(1).join(' ');
  const formas = [...new Set([resto, palavras[1]])].filter(x => /^\p{Lu}/u.test(x) && x.length >= 3);
  const certa = (c) => (ar.a === 'o' ? (CONTRACOES_F[c] || c) : (CONTRACOES[c] || c));
  let h = String(html);
  for (const f of formas) {
    const re = new RegExp(`(^|[\\s>(\"'“])(no|na|do|da|ao|à|pelo|pela|num|numa|No|Na|Do|Da|Ao|À|Pelo|Pela|Num|Numa) (${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?![\\p{L}])`, 'gu');
    // Só quando os dois gêneros aparecem: com o nome sempre no mesmo gênero ("no Ipê" em todo o site), fica como está
    const usados = [...h.matchAll(re)].map(m => m[2].toLowerCase());
    if (!(usados.some(c => c in CONTRACOES) && usados.some(c => c in CONTRACOES_F))) continue;
    h = h.replace(re, (m, antes, c, n) => {
      const nova = certa(c.toLowerCase());
      return `${antes}${c[0] === c[0].toUpperCase() ? nova.charAt(0).toUpperCase() + nova.slice(1) : nova} ${n}`;
    });
  }
  return h;
}
function nomeRevisto(html, nome, { quem = 'o cliente' } = {}) {
  const ar = artigoDoNome(nome);
  let h = artigoDoTipo(String(html), nome);
  if (nome && ar.de !== 'da') {
    h = h.split(`da ${P.esc(nome)}`).join(`${ar.de} ${P.esc(nome)}`);
    h = h.split(`da%20${encodeURIComponent(nome)}`).join(`${ar.de}%20${encodeURIComponent(nome)}`);
  }
  const com = ar.a ? `${ar.a} ${nome}` : nome;
  h = h.split('data-demo="whatsapp" ').join(`data-demo="whatsapp" data-demo-tit="${P.esc(`Assim ${quem} fala com ${com} pelo WhatsApp`)}" `);
  return h.split('data-demo="ligar" ').join(`data-demo="ligar" data-demo-tit="${P.esc(`No site oficial, este botão liga para ${com}`)}" `);
}

/**
 * A peça dos serviços da casa ao lado do texto da abertura (dna.dobra_peca 'servicos', nos sites com as peças 3:
 * src/site/criativo/composicao.js escolherPeca), no lugar dos próximos horários: os serviços de verdade da ficha (nunca
 * os de exemplo), cada um com o link que abre o agendamento já com ele escolhido, e o link para a lista toda. itens:
 * [{ nome, href }] (os de verdade que se agendam, na ordem da página); com menos de 2, '' (a página fica com os
 * próximos horários). onde: o lugar do quadro (a mesma classe od-mini-<onde> dos horários). todos: o link para a lista
 * inteira (a abertura já tem o botão para os serviços e os tratamentos: sem ele, a peça tem a altura dos horários).
 */
function pecaDosServicos(itens, { onde = '', sub = '', todos = null } = {}) {
  const lista = (itens || []).filter(x => x && x.nome && x.href).slice(0, 3);
  if (lista.length < 2) return '';
  return `<div class="c-mini od-mini od-mini-servicos od-mini-${P.esc(onde)}">
        <p class="od-mini-tit">${icone('calendario')}<span>Agende direto</span></p>
        ${sub ? `<p class="od-mini-sub">${P.esc(sub)}</p>` : ''}
        <ul class="od-ms-lista">${lista.map(x => `<li><a class="od-ms-item" href="${P.esc(x.href)}" aria-label="${P.esc(`Agendar: ${x.nome}`)}"><span class="od-ms-nome">${P.esc(x.nome)}</span><span class="od-ms-acao" aria-hidden="true">Agendar${icone('seta')}</span></a></li>`).join('')}</ul>
        ${todos ? `<a class="od-mini-todos" href="${P.esc(todos.href)}"><span>${P.esc(todos.texto)}</span>${icone('seta')}</a>` : ''}
      </div>`;
}

/**
 * Peças 3: a faixa de convite do meio (faixa) com outro fundo que o da faixa final de cor (final:faixa_cor) quando os
 * dois são iguais: o claro que não repete o fundo das seções vizinhas (a quinta rodada: "as duas parecem o mesmo bloco
 * repetido"). itens: as seções na ordem, com o tom de cada uma (tonsDaPagina); tomDaDobra: o da abertura.
 */
function faixaDiferenteDoFinal(itens, faixa, tomDaDobra = 'base') {
  const i = itens.findIndex(x => x.secao === faixa);
  const fin = itens.find(x => x.secao === 'final');
  if (i < 0 || !fin || fin.desenho !== 'faixa_cor' || itens[i].tom !== fin.tom) return itens;
  const antes = i === 0 ? tomDaDobra : itens[i - 1].tom;
  const depois = itens[i + 1] ? itens[i + 1].tom : '';
  const novo = ['alt', 'base', 'escuro'].find(t => t !== antes && t !== depois && t !== fin.tom);
  if (novo) itens[i].tom = novo;
  return itens;
}

module.exports = {
  PESADOS, CONVITES, FAIXAS, DIRECOES_SOBRIAS, TEXTO_NA_FOTO, aceitaTexto, ogReal, mapaReal, tonsDaPagina, tomDaDobra, classesDoHtml, miniNoTexto, fatoLinha,
  renumerar, semAberto, marcarTitulosLongos, secoesRevistas, TITULO_LONGO, OFERTA_COM_FOTO, OFERTA_SEM_FOTO, ofertaPedeFoto, desenhoDaOferta,
  PARAGRAFO_LONGO, marcarParagrafosLongos, revisarTextos, artigoDoNome, artigoDoTipo, nomeRevisto, separarVizinhas, selosDaAbertura, aberturaFalaDoLugar,
  faixaLongeDoFinal, cabecalhosAlinhados, afastar, pecaDosServicos, faixaDiferenteDoFinal, primeiraDiferenteDaDobra
};
