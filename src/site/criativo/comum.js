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
const DIRECOES_SOBRIAS = ['minimalista', 'luxo', 'editorial', 'institucional', 'classica'];
// Os desenhos com o texto por cima da foto (na primeira dobra, no Sobre e no final). Nos sites com as fotos reais (a
// marca fotos: 2), só sobre uma foto autorizada com o lado calmo (a análise: src/fotos-reais-ia.js) e nunca sobre uma
// foto do Google (a regra de exibição do Google: a foto não pode ser coberta)
const TEXTO_NA_FOTO = { dobra: ['ponta', 'revista', 'cartao', 'assimetrica'], sobre: ['faixa'], final: ['foto', 'cartao'] };
/** A foto aceita texto por cima? Sem a marca das fotos reais, a regra de antes (sim); com ela, só a autorizada com o lado calmo. */
const aceitaTexto = (fotos2, f) => !fotos2 || Boolean(f && f.real && f.lc);
/**
 * O mapa da localização nos sites com as fotos reais (o mesmo nos 3 nichos): a foto da fachada autorizada (a função
 * localizacao) no lugar do mapa desenhado; sem ela, o endereço em destaque e o botão, sem mapa desenhado. O mapa do
 * Google só carrega quando a pessoa pede (o mesmo botão de sempre: src/site/site.js).
 */
function mapaReal(c, { embed, lugar = '' }) {
  const fachada = (c.fotos || []).find(f => f.real && f.papel === 'localizacao') || null;
  const acao = `<div class="c-mapa-acao">
              <button class="btn btn-cor" id="mapa-carregar" type="button">${icone('mapa')}<span>Ver mapa</span></button>
              <p>O mapa do Google só carrega quando você pede.</p>
            </div>`;
  const miolo = fachada
    ? `${P.img(c, fachada, { cls: 'c-mapa-foto', sizes: '(min-width: 960px) 50vw, 100vw' })}
            ${lugar ? `<span class="c-mapa-rotulo">${P.esc(lugar)}</span>` : ''}`
    : `<div class="c-mapa-end"><span class="c-mapa-end-ico" aria-hidden="true">${icone('local')}</span><p>${P.esc(c.endereco || lugar || c.n)}</p></div>`;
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
  return itens;
}

/** O fundo da primeira dobra: 'foto' (o texto sobre a foto), a cor da marca ou o tom alternado (tipográfica) ou 'base'. */
const tomDaDobra = (dobra, dna) => (['ponta', 'revista'].includes(dobra) ? 'foto' : dobra === 'tipografica' ? (DIRECOES_SOBRIAS.includes(dna.direcao) ? 'alt' : 'cor') : 'base');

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
  return c.fotos2 && f.detalhe && /^e\s/i.test(f.detalhe) ? `${f.texto} ${f.detalhe}` : base(f);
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
const secoesRevistas = (html) => marcarParagrafosLongos(marcarTitulosLongos(renumerar(html)));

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

module.exports = {
  PESADOS, CONVITES, FAIXAS, DIRECOES_SOBRIAS, TEXTO_NA_FOTO, aceitaTexto, ogReal, mapaReal, tonsDaPagina, tomDaDobra, classesDoHtml, miniNoTexto, fatoLinha,
  renumerar, semAberto, marcarTitulosLongos, secoesRevistas, TITULO_LONGO, OFERTA_COM_FOTO, OFERTA_SEM_FOTO, ofertaPedeFoto, desenhoDaOferta,
  PARAGRAFO_LONGO, marcarParagrafosLongos, revisarTextos
};
