/**
 * O que as páginas do motor novo de todos os nichos fazem igual (os adaptadores: src/site/criativo/<nicho>.js):
 * - tonsDaPagina: o fundo de cada seção pelo ritmo da direção, o tom que o plano pediu e as regras (nunca dois fundos
 *   fortes seguidos; o convite e a faixa de agendamento com fundo forte);
 * - tomDaDobra: o fundo da primeira dobra (a foto, a cor da marca ou o tom alternado nas direções sóbrias);
 * - classesDoHtml: as escolhas do DNA no <html> (o CSS fixo do motor desenha cada uma).
 * O convite e a faixa de convite têm o nome de cada nicho (agende e faixa_agenda na odontologia e na barbearia; pedido e
 * faixa_pedido na pizzaria); o final, o mesmo em todos.
 */
const PESADOS = new Set(['escuro', 'cor']);
const CONVITES = new Set(['agende', 'pedido']);
const FAIXAS = new Set(['faixa_agenda', 'faixa_pedido']);
const DIRECOES_SOBRIAS = ['minimalista', 'luxo', 'editorial', 'institucional', 'classica'];

/** O fundo de cada seção pelo ritmo da direção, o tom que o plano pediu e as regras: nunca dois fundos fortes seguidos. */
function tonsDaPagina(itens, dna, plano, tomDaDobra) {
  const ritmo = dna.secoes.ritmo;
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
function classesDoHtml(dna, { nicho, dobra, cabecalho, barra, c }) {
  return [
    'v3', `nicho-${nicho}`, `d-${dna.direcao}`, `dobra-${dobra}`, `cab-${cabecalho}`, `bc-${barra}`, `st-${dna.titulos}`,
    `bf-${dna.botoes.forma}`, `bp-${dna.botoes.preenchimento}`, `bx-${dna.botoes.caixa}`, `sep-${dna.secoes.separador}`,
    `ritmo-${dna.secoes.ritmo}`, `resp-${dna.secoes.respiro}`, `grade-${dna.secoes.grade}`, `cantos-${dna.secoes.cantos}`,
    `mov-${dna.movimento.estilo}`, `int-${dna.movimento.intensidade}`, `ft-${dna.foto.tratamento}`, `fe-${dna.foto.enquadramento}`,
    `modo-${dna.paleta.modo}`, ...dna.elementos.map(e => `el-${e}`), dna.detalhe ? `det-${dna.detalhe}` : '',
    c.agenda ? 'com-agenda' : '', c.oficial ? 'oficial' : 'demo'
  ].filter(Boolean).join(' ');
}

module.exports = { PESADOS, CONVITES, FAIXAS, DIRECOES_SOBRIAS, tonsDaPagina, tomDaDobra, classesDoHtml };
