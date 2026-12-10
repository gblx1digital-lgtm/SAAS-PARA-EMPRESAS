/**
 * A composição da primeira dobra como ela aparece na tela, além do desenho escolhido (dna.primeira_dobra): o lado da
 * foto no computador (dna.dobra_lado) e o arranjo do celular (dna.dobra_celular).
 *
 * Por quê: a semelhança com os sites anteriores (src/site/criativo/semelhanca.js) compara a grade da primeira tela no
 * computador e no celular, metade cada. Com as fotos do Google (nada por cima delas), quatro das oito composições
 * possíveis punham o texto à esquerda e a foto à direita no computador, e todas abriam o celular com a foto no alto e o
 * texto embaixo (src/site/criativo-movel.css). Duas empresas com a mesma composição passavam do limite da primeira
 * dobra mesmo com direções diferentes, e o site ficava "parecido demais".
 *
 * - lado: 'direita' ou 'esquerda', a foto no computador, nas composições divididas (a dividida, a moldura, o arco, o
 *   letreiro e a colagem); sem o campo, o lado de sempre de cada uma;
 * - arranjo do celular (até 599 px), sempre com a foto e o botão principal na primeira tela: 'faixa' (a foto no alto e
 *   o texto embaixo, como era), 'meio' (o título, a foto e depois o texto e os botões) ou 'lado' (a foto em pé ao lado
 *   do rótulo e do título, do lado da foto no computador, e o resto embaixo). Só nas composições com uma foto à parte do
 *   texto (a dividida, a moldura, o arco, a editorial, a panorâmica e o letreiro). No 'lado', o título cabe na coluna
 *   pelo tamanho da maior palavra dele (a classe tl-N, sem partir palavra); com uma palavra maior que LADO_MAX letras,
 *   ele não é escolhido, e a página que ainda o tiver mostra o 'meio';
 * - escolher: o lado e o arranjo com menos sites recentes na mesma classe de primeira tela (primeiro, a mesma no
 *   computador e no celular, que passa do limite da régua; depois, a mesma numa largura só), os do mesmo nicho pesando
 *   mais (a idade quase não pesa: a régua compara com todos os vizinhos), sem sorteio (a mesma empresa dá sempre a mesma
 *   escolha). Na correção de um site parecido demais, diferente do site parecido nas duas larguras quando dá;
 * - classes e CSS (src/site/criativo-composicao.css): só nos DNAs com os campos (os sites montados com as fotos reais a
 *   partir desta mudança). Os sites feitos antes não têm os campos e ficam como estavam.
 */
const fs = require('fs');
const path = require('path');

const LADOS = ['direita', 'esquerda'];
const ARRANJOS = ['faixa', 'meio', 'lado'];
// Os arranjos que a escolha usa: o 'lado' saiu (a avaliação de verdade com a IA, três vezes: a foto estreita ao lado de
// um título espremido, sem a força do tablet e do computador). Os DNAs que já têm o 'lado' continuam com ele (o CSS e as
// classes ficam), e a correção de um deles escolhe entre os outros dois
const ARRANJOS_ESCOLHA = ['faixa', 'meio'];
// No arranjo 'lado', a maior palavra do título que cabe na coluna dele (mais longa: o 'meio')
const LADO_MAX = 11;
const LADO_MIN = 7;
// O lado da foto de cada composição dividida sem o campo (o desenho de sempre)
const LADO_PADRAO = { dividida: 'direita', arco: 'direita', letreiro: 'direita', colagem: 'direita', moldura: 'esquerda' };
// As composições com uma foto à parte do texto, que o celular pode arranjar de outro jeito
const COM_ARRANJO = ['dividida', 'moldura', 'arco', 'editorial', 'panoramica', 'letreiro'];
// As de foto de ponta a ponta (com o texto sobre ela ou num cartão): o celular delas já abre com a foto
const CHEIAS = ['ponta', 'cartao', 'revista'];
const RECENTES = 20;
// O peso de um site de outro nicho (as composições são as mesmas nos três nichos e a semelhança compara todos)
const OUTRO_NICHO = 0.6;
// Só uma das duas larguras na mesma classe: a primeira dobra mede a média das duas, longe do limite
const MEIA = 0.25;

const NOMES_LADO = { direita: 'foto à direita', esquerda: 'foto à esquerda' };
const NOMES_ARRANJO = { faixa: 'foto no alto', meio: 'foto entre o título e o texto', lado: 'foto ao lado do título' };
// Com as peças 3, o "meio" põe o texto e os botões antes da foto (src/site/criativo-pecas3.css): a descrição que a
// avaliação lê diz o que a página mostra
const nomeDoArranjo = (arr, dna) => (arr === 'meio' && dna && Number(dna.pecas) >= 3 ? 'foto depois do texto e dos botões' : NOMES_ARRANJO[arr]);

const temLado = (dobra) => Boolean(LADO_PADRAO[dobra]);
const temArranjo = (dobra) => COM_ARRANJO.includes(dobra);
/** O DNA tem os campos da composição? (os montados com as fotos reais a partir desta mudança) */
const tem = (dna) => Boolean(dna && typeof dna.dobra_lado === 'string' && typeof dna.dobra_celular === 'string');

function hash(s) {
  let h = 2166136261;
  for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}

/** O número de letras da maior palavra do título (sem a marca do destaque e sem pontuação). */
function maiorPalavra(titulo) {
  return String(titulo || '').replace(/[*]/g, '').split(/[^\p{L}\p{N}]+/u).reduce((m, w) => Math.max(m, w.length), 0);
}
/** O título cabe ao lado da foto no celular? (sem título conhecido, cabe: a página confere de novo) */
const cabeAoLado = (titulo) => !titulo || maiorPalavra(titulo) <= LADO_MAX;

/** O lado e o arranjo que valem numa composição (os campos do DNA; sem eles ou fora dela, os de sempre). */
function valores(dobra, dna = {}) {
  return {
    lado: temLado(dobra) ? (LADOS.includes(dna.dobra_lado) ? dna.dobra_lado : LADO_PADRAO[dobra]) : '',
    celular: temArranjo(dobra) ? (ARRANJOS.includes(dna.dobra_celular) ? dna.dobra_celular : 'faixa') : ''
  };
}

/**
 * As classes da primeira tela de um DNA, como a régua de semelhança vê a grade dela (medidas com as clínicas de teste:
 * a mesma classe fica acima de 70% numa largura, classes diferentes abaixo de 60%): pc, no computador (o lado da foto
 * nas divididas; nas outras, a própria composição: a editorial e a panorâmica são diferentes entre si) e cel, no celular
 * (a foto no alto, da faixa, da moldura, do arco, da colagem e da assimétrica, é uma classe só; o meio; o lado, com a
 * foto à esquerda ou à direita; as de ponta a ponta; a tipográfica). dobra: a composição (a do DNA, sem outra).
 */
function classes(dna, dobra = dna && dna.primeira_dobra) {
  const v = valores(dobra, dna || {});
  const pc = temLado(dobra) ? `foto-${v.lado}` : CHEIAS.includes(dobra) ? 'cheia' : dobra;
  let cel;
  if (dobra === 'tipografica') cel = 'tipografica';
  else if (CHEIAS.includes(dobra)) cel = 'cheia';
  else if (v.celular === 'meio') cel = 'meio';
  // no lado, a foto fica do lado da do computador (sem lado, à esquerda)
  else if (v.celular === 'lado') cel = `lado-${v.lado || 'esquerda'}`;
  else cel = 'faixa';
  return { pc, cel };
}

/** O quanto duas primeiras telas se repetem pelas classes: 1 nas duas larguras, MEIA numa só, 0 em nenhuma. */
function colisao(a, b) {
  const pc = a.pc === b.pc;
  const cel = a.cel === b.cel;
  return pc && cel ? 1 : pc || cel ? MEIA : 0;
}

/**
 * O lado e o arranjo para o DNA (a composição dele já escolhida), com menos repetição nos DNAs recentes (do mais novo
 * ao mais velho). evitar: o DNA do site parecido (a correção): as escolhas que repetem as duas classes dele saem quando
 * sobra outra, e ele conta como o recente mais novo, em dobro. Empate: a ordem girada pela empresa (chave). titulo: o da
 * abertura (o 'lado' só quando a maior palavra cabe na coluna).
 * Devolve { lado, celular } ('' no que não se aplica à composição).
 */
function escolher(dna, opts = {}) {
  const m = melhor(dna, opts);
  return { lado: m.lado, celular: m.celular };
}

/**
 * O mesmo de escolher, com as contas: { lado, celular, pontos (a repetição, inteira e meia, pesada), repetidas (o peso
 * dos recentes com a mesma primeira tela nas duas larguras: 0 é nenhum) }.
 */
/**
 * A foto no alto do celular (a faixa) só quando os outros arranjos repetiriam mais os sites recentes: a avaliação de
 * verdade viu a foto no topo empurrar o título para o meio da tela (o meio, com o texto e os botões antes da foto, e o
 * lado, com a foto ao lado do título, deixam o título no alto). O peso é menor que uma repetição na largura do celular
 * de um site do mesmo nicho (a variedade entre os sites continua na frente).
 */
const FAIXA_PESO = 0.35;
// A foto ao lado do título, estreita no celular (a avaliação: "a foto é uma fatia estreita"): depois do meio, antes da faixa
const LADO_PESO = 0.2;
function melhor(dna, { recentes = [], nicho = (dna && dna.nicho) || '', chave = '', evitar = null, titulo = '' } = {}) {
  const dobra = dna.primeira_dobra;
  const lados = temLado(dobra) ? LADOS : [''];
  const arranjos = temArranjo(dobra) ? ARRANJOS_ESCOLHA.filter(a => a !== 'lado' || cabeAoLado(titulo)) : [''];
  const cands = [];
  for (const lado of lados) for (const celular of arranjos) cands.push({ lado, celular });
  // A régua compara com todos os vizinhos por igual (src/site/criativo/semelhanca.js: os últimos 20 e os 10 do nicho): o
  // peso cai pouco com a idade, só para desempatar a favor de repetir um mais antigo
  const outros = (recentes || []).filter(Boolean).slice(0, RECENTES).map((r, i) => ({ k: classes(r), p: 0.97 ** i * (r.nicho === nicho ? 1 : OUTRO_NICHO) }));
  const dele = evitar ? classes(evitar) : null;
  if (dele) outros.unshift({ k: dele, p: 2 });
  const giro = hash(`${chave}|composicao`) % cands.length;
  let lista = cands.map((c, i) => {
    const k = classes({ ...c, primeira_dobra: dobra, dobra_lado: c.lado, dobra_celular: c.celular });
    return {
      ...c, k, pontos: outros.reduce((s, o) => s + colisao(k, o.k) * o.p, 0) + (c.celular === 'faixa' ? FAIXA_PESO : c.celular === 'lado' ? LADO_PESO : 0),
      repetidas: outros.reduce((s, o) => s + (colisao(k, o.k) === 1 ? o.p : 0), 0), ordem: (i - giro + cands.length) % cands.length
    };
  });
  if (dele) {
    const diferentes = lista.filter(x => colisao(x.k, dele) < 1);
    if (diferentes.length) lista = diferentes;
  }
  // Primeiro, repetir a primeira tela inteira (as duas larguras) do menor número de sites: é o que passa do limite da
  // régua; depois, as repetições numa largura só (a meia)
  const m = lista.sort((a, b) => a.repetidas - b.repetidas || a.pontos - b.pontos || a.ordem - b.ordem)[0];
  return { lado: m.lado, celular: m.celular, pontos: m.pontos, repetidas: m.repetidas };
}

/** Os campos para o DNA (sempre os dois, '' no que não se aplica: a presença deles marca os sites novos). */
const campos = (v) => ({ dobra_lado: v.lado || '', dobra_celular: v.celular || '' });

/**
 * O tom da primeira dobra com foto (dna.dobra_tom, nos sites com as peças 3): o lado do texto no fundo claro de sempre
 * ('base'), na cor da marca ('cor') ou no escuro da paleta ('escuro'). A avaliação de verdade com a IA via "um arranjo
 * padrão", "sem gesto visual próprio" e "a mesma composição do site anterior em espelho": com o fundo claro em todo site,
 * a primeira tela de um parecia a do outro. O tom dá peso à abertura e muda a primeira tela de um site para o outro.
 * - só nas composições com o texto à parte da foto (as de ponta a ponta abrem sobre a foto; a tipográfica tem o dela);
 * - a paleta escura já abre no escuro: 'base' ou 'cor'; as direções sóbrias: 'base' ou 'escuro' (sem a cor chapada);
 * - o menos usado nos sites recentes (os mais novos pesam mais; os de outro nicho, menos), com os tons de cor um pouco
 *   na frente do claro; empate: a ordem girada pela empresa (a mesma empresa dá sempre o mesmo tom). evitar: o DNA do
 *   site parecido (a correção), como o recente mais novo, em dobro.
 * Sem o campo (os sites feitos antes), o claro de sempre.
 */
const TONS_DOBRA = ['base', 'cor', 'escuro'];
// As direções sóbrias: a abertura sem a cor chapada (a tipográfica delas vai no fundo alternado: src/site/criativo/comum.js)
const DIRECOES_SOBRIAS = ['minimalista', 'luxo', 'editorial', 'institucional', 'classica'];
const COM_TOM = ['dividida', 'moldura', 'arco', 'editorial', 'panoramica', 'letreiro', 'colagem', 'assimetrica'];
const NOMES_TOM = { base: 'texto no fundo claro', cor: 'texto na cor da marca', escuro: 'texto no fundo escuro' };
// O claro de sempre pesa um pouco mais (a abertura de cor marca mais), menos que um site recente com o mesmo tom
const BASE_PESO = 0.3;
const RECENTES_TOM = 6;
const temTom = (dobra) => COM_TOM.includes(dobra);
/** Os tons possíveis para o DNA (a composição, a paleta e a direção); [] nas composições sem tom. */
function tonsPara(dna) {
  if (!temTom(dna && dna.primeira_dobra)) return [];
  if (dna.paleta && dna.paleta.modo === 'escuro') return ['base', 'cor'];
  return DIRECOES_SOBRIAS.includes(dna.direcao) ? ['base', 'escuro'] : TONS_DOBRA;
}
/** O tom de um DNA (sem o campo, o claro de sempre nas composições com tom; '' nas outras). */
const tomDe = (dna) => (dna && temTom(dna.primeira_dobra) ? (TONS_DOBRA.includes(dna.dobra_tom) ? dna.dobra_tom : 'base') : '');
/** O tom para o DNA (a composição e a paleta já escolhidas), ou '' quando a composição não tem tom. */
function escolherTom(dna, { recentes = [], nicho = (dna && dna.nicho) || '', chave = '', evitar = null } = {}) {
  const opcoes = tonsPara(dna);
  if (!opcoes.length) return '';
  const outros = (recentes || []).filter(Boolean).slice(0, RECENTES_TOM).map((r, i) => ({ t: tomDe(r), p: 0.8 ** i * (r.nicho === nicho ? 1 : OUTRO_NICHO) }));
  if (evitar) outros.unshift({ t: tomDe(evitar), p: 2 });
  const giro = hash(`${chave}|tom`) % opcoes.length;
  return opcoes.map((t, i) => ({
    t, o: (i - giro + opcoes.length) % opcoes.length,
    p: outros.reduce((s, x) => s + (x.t === t ? x.p : 0), 0) + (t === 'base' ? BASE_PESO : 0)
  })).sort((a, b) => a.p - b.p || a.o - b.o)[0].t;
}

/**
 * A peça ao lado do texto da abertura (dna.dobra_peca, nos sites com as peças 3 dos nichos com agendamento): os
 * próximos horários ('horarios', o quadro de sempre) ou os serviços da casa ('servicos': os de verdade da ficha, cada um
 * com o agendar). A avaliação de verdade: "o cartão 'Próximos horários' da abertura repete o do site anterior; troque
 * por uma peça própria, com os serviços da casa e o agendar de cada um" (a quarta rodada) e "a coluna de texto repete a
 * de um site anterior, com o mesmo cartão de horários" (a terceira). A menos usada nos sites recentes (os mais novos
 * pesam mais; os de outro nicho, menos); empate: a ordem girada pela empresa. Sem o campo (os sites feitos antes), os
 * horários de sempre. A página volta aos horários quando a ficha não tem 2 serviços de verdade que se agendam.
 */
const PECAS_DOBRA = ['horarios', 'servicos'];
const NICHOS_PECA = ['odontologia', 'barbearia'];
const NOMES_PECA = { horarios: 'os próximos horários ao lado do texto', servicos: 'os serviços da casa ao lado do texto' };
const pecaDe = (dna) => (dna && PECAS_DOBRA.includes(dna.dobra_peca) ? dna.dobra_peca : 'horarios');
/** A peça para o DNA, ou '' fora dos nichos com agendamento. */
function escolherPeca(dna, { recentes = [], nicho = (dna && dna.nicho) || '', chave = '', evitar = null } = {}) {
  if (!NICHOS_PECA.includes(nicho)) return '';
  const outros = (recentes || []).filter(Boolean).slice(0, RECENTES_TOM).map((r, i) => ({ t: pecaDe(r), p: 0.8 ** i * (r.nicho === nicho ? 1 : OUTRO_NICHO) }));
  if (evitar) outros.unshift({ t: pecaDe(evitar), p: 2 });
  const giro = hash(`${chave}|peca`) % PECAS_DOBRA.length;
  return PECAS_DOBRA.map((t, i) => ({
    t, o: (i - giro + PECAS_DOBRA.length) % PECAS_DOBRA.length,
    p: outros.reduce((s, x) => s + (x.t === t ? x.p : 0), 0)
  })).sort((a, b) => a.p - b.p || a.o - b.o)[0].t;
}

/**
 * O destaque da palavra marcada nos títulos (dna.dobra_destaque, nos sites com as peças 3): 'padrao' (o da direção: o
 * itálico ou o marca-texto, na cor de destaque), 'reto' (só a cor, sem itálico), 'traco' (a tinta do título com um traço
 * na cor de destaque embaixo) ou 'liso' (o título numa cor só). A avaliação de verdade (a quinta rodada, personalização
 * 8: "a palavra em itálico colorido no título e o cartão logo abaixo dos botões, o mesmo par do site anterior"): o mesmo
 * itálico colorido em todo site. O menos usado nos sites recentes, de qualquer nicho (a avaliação compara com os mais
 * parecidos, de qualquer um), os mais novos pesando mais; empate: a ordem girada pela empresa. Sem o campo (os sites
 * feitos antes), o da direção.
 */
const DESTAQUES = ['padrao', 'reto', 'traco', 'liso'];
const NOMES_DESTAQUE = {
  padrao: 'a palavra destacada do título no estilo da direção', reto: 'a palavra destacada do título só na cor, sem itálico',
  traco: 'a palavra destacada do título com um traço embaixo', liso: 'o título numa cor só, sem palavra destacada'
};
const destaqueDe = (dna) => (dna && DESTAQUES.includes(dna.dobra_destaque) ? dna.dobra_destaque : 'padrao');
function escolherDestaque(dna, { recentes = [], chave = '', evitar = null } = {}) {
  const outros = (recentes || []).filter(Boolean).slice(0, RECENTES_TOM).map((r, i) => ({ t: destaqueDe(r), p: 0.8 ** i }));
  if (evitar) outros.unshift({ t: destaqueDe(evitar), p: 2 });
  const giro = hash(`${chave}|destaque`) % DESTAQUES.length;
  return DESTAQUES.map((t, i) => ({
    t, o: (i - giro + DESTAQUES.length) % DESTAQUES.length,
    p: outros.reduce((s, x) => s + (x.t === t ? x.p : 0), 0)
  })).sort((a, b) => a.p - b.p || a.o - b.o)[0].t;
}

/** A troca em palavras (o registro da correção), ou '' quando nada mudou. */
function troca(antes, depois, dobra) {
  const a = valores(dobra, antes);
  const d = valores(dobra, depois);
  const partes = [];
  if (a.lado !== d.lado) partes.push(`no computador, ${NOMES_LADO[a.lado]} → ${NOMES_LADO[d.lado]}`);
  if (a.celular !== d.celular) partes.push(`no celular, ${nomeDoArranjo(a.celular, depois)} → ${nomeDoArranjo(d.celular, depois)}`);
  // O tom (só nos DNAs com o campo: os sites feitos antes ficam com o texto de sempre)
  if (depois && TONS_DOBRA.includes(depois.dobra_tom) && temTom(dobra) && tomDe({ ...antes, primeira_dobra: dobra }) !== depois.dobra_tom) {
    partes.push(`${NOMES_TOM[tomDe({ ...antes, primeira_dobra: dobra })]} → ${NOMES_TOM[depois.dobra_tom]}`);
  }
  // A peça ao lado do texto (só nos DNAs com o campo)
  if (depois && PECAS_DOBRA.includes(depois.dobra_peca) && pecaDe(antes) !== depois.dobra_peca) partes.push(`${NOMES_PECA[pecaDe(antes)]} → ${NOMES_PECA[depois.dobra_peca]}`);
  // O destaque da palavra dos títulos (só nos DNAs com o campo)
  if (depois && DESTAQUES.includes(depois.dobra_destaque) && destaqueDe(antes) !== depois.dobra_destaque) partes.push(`${NOMES_DESTAQUE[destaqueDe(antes)]} → ${NOMES_DESTAQUE[depois.dobra_destaque]}`);
  return partes.length ? `composição da primeira dobra: ${partes.join('; ')}` : '';
}

/** Em palavras, para a ficha da empresa ('' sem os campos): "foto à direita no computador; no celular, foto no alto". */
function descricao(dna) {
  if (!tem(dna)) return '';
  const v = valores(dna.primeira_dobra, dna);
  const tom = TONS_DOBRA.includes(dna.dobra_tom) && temTom(dna.primeira_dobra) ? NOMES_TOM[dna.dobra_tom] : '';
  const peca = PECAS_DOBRA.includes(dna.dobra_peca) ? NOMES_PECA[dna.dobra_peca] : '';
  const destaque = DESTAQUES.includes(dna.dobra_destaque) ? NOMES_DESTAQUE[dna.dobra_destaque] : '';
  return [v.lado ? `${NOMES_LADO[v.lado]} no computador` : '', v.celular ? `no celular, ${nomeDoArranjo(v.celular, dna)}` : '', tom, peca, destaque].filter(Boolean).join('; ');
}

/**
 * As classes do <html> (só nos DNAs com os campos e no que se aplica à composição que a página montou). titulo: o da
 * abertura, para o 'lado': a classe tl-N (a maior palavra, entre LADO_MIN e LADO_MAX letras) e, com uma palavra maior,
 * o 'meio' no lugar dele.
 */
function classesDoHtml(dna, dobra, { titulo = '' } = {}) {
  if (!tem(dna)) return [];
  const v = valores(dobra, dna);
  let cel = v.celular;
  const n = maiorPalavra(titulo);
  if (cel === 'lado' && n > LADO_MAX) cel = 'meio';
  return [v.lado ? `dl-${v.lado}` : '', cel ? `dc-${cel}` : '', cel === 'lado' ? `tl-${Math.max(LADO_MIN, n)}` : '',
    DESTAQUES.includes(dna.dobra_destaque) && dna.dobra_destaque !== 'padrao' ? `dd-${dna.dobra_destaque}` : ''].filter(Boolean);
}

// O desenho de cada lado e arranjo, lido uma vez (entra no CSS do site só nos DNAs com os campos)
const CSS = fs.readFileSync(path.join(__dirname, '..', 'criativo-composicao.css'), 'utf8');

module.exports = {
  LADOS, ARRANJOS, LADO_PADRAO, COM_ARRANJO, CHEIAS, NOMES_LADO, NOMES_ARRANJO, MEIA, LADO_MAX, LADO_MIN,
  temLado, temArranjo, tem, valores, classes, colisao, escolher, melhor, campos, troca, descricao, classesDoHtml, maiorPalavra, cabeAoLado, CSS, FAIXA_PESO, LADO_PESO,
  TONS_DOBRA, COM_TOM, NOMES_TOM, BASE_PESO, DIRECOES_SOBRIAS, temTom, tonsPara, tomDe, escolherTom, ARRANJOS_ESCOLHA,
  PECAS_DOBRA, NICHOS_PECA, NOMES_PECA, pecaDe, escolherPeca, DESTAQUES, NOMES_DESTAQUE, destaqueDe, escolherDestaque
};
