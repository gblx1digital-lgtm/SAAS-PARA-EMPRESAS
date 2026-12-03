/**
 * Nichos atendidos e os termos usados na busca do Google Maps.
 * Cada termo é buscado em cada cidade/bairro ("pizzaria em Joinville, SC").
 */
const SEGMENTS = [
  { id: 'odontologia', label: 'Odontologia', terms: ['dentista', 'clínica odontológica'] },
  { id: 'pizzaria', label: 'Pizzaria', terms: ['pizzaria'] },
  { id: 'barbearia', label: 'Barbearia', terms: ['barbearia'] }
];

/**
 * Nichos que não são mais buscados. As empresas que já tiveram contato continuam salvas
 * (histórico e respostas): o nome aparece na tela e dá para filtrar por ele na aba Empresas.
 */
const ANTIGOS = [
  { id: 'lanchonete', label: 'Lanchonete' }
];

/** Só os nichos ativos: busca, filtro do robô e empresas novas. */
const BY_ID = Object.fromEntries(SEGMENTS.map(s => [s.id, s]));
const ANTIGO_ID = Object.fromEntries(ANTIGOS.map(s => [s.id, s]));

/** Nome do nicho para mostrar (ativo ou antigo). */
function rotulo(id) {
  return (BY_ID[id] || ANTIGO_ID[id])?.label || id;
}

/** Áreas sugeridas na primeira vez: cidades grandes de SC, RS e SP. */
const DEFAULT_AREAS = [
  'Joinville, SC', 'Florianópolis, SC', 'Blumenau, SC',
  'Porto Alegre, RS', 'Caxias do Sul, RS',
  'Campinas, SP', 'Ribeirão Preto, SP'
];

module.exports = { SEGMENTS, BY_ID, ANTIGOS, rotulo, DEFAULT_AREAS };
