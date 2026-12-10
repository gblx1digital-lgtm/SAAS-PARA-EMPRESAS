/**
 * O motor de direção criativa no fluxo das prévias (src/previa.js):
 * - a chave de cada nicho: ligada na odontologia, na barbearia e na pizzaria (cada uma depois da conferência visual
 *   do nicho). Desligada, nada muda (o pedido, a estrutura e a página de sempre);
 * - o contexto do pedido: a lista curta de direções pelos dados da empresa (sinais.js) e os DNAs dos últimos sites;
 * - criar: o DNA conferido com os fatos do nicho (sem outra chamada à IA), a direção de hoje que acompanha (as páginas
 *   de agendamento e do painel e o .zip usam) e a estrutura de hoje montada pelo plano;
 * - estruturar: a estrutura de novo (a correção automática pelas medições e a melhoria);
 * - variar: a correção sem IA de um site parecido demais com um anterior (troca o que mais pesa, dentro da direção).
 * Sem IA, criar monta a primeira direção da lista curta, com as escolhas menos usadas nos sites recentes.
 * Nos nichos com banco de imagens, o DNA guarda as fotos do banco dos últimos sites (a página prefere outras).
 */
const leads = require('../../leads');
const F = require('./familias');
const D = require('./dna');
const sinais = require('./sinais');
const pv3 = require('./prompt');
const S = require('./semelhanca');
const { adaptadorDe } = require('./pagina');

// Os nichos com o motor novo ligado (cada um é ligado depois da conferência visual dele)
const LIGADOS = new Set(['odontologia', 'barbearia', 'pizzaria']);
// Os nichos com banco de imagens ilustrativas (a direção imersiva cabe mesmo sem foto da empresa)
const COM_BANCO = ['odontologia'];
const RECENTES = 20;
const BANCO_RECENTES = 6; // os últimos sites do nicho cujas fotos do banco o site novo evita

/** O motor novo vale para esta empresa? (a chave do nicho ligada, com adaptador e guia prontos) */
function ligado(lead) {
  const nicho = lead && lead.segment;
  return LIGADOS.has(nicho) && Boolean(adaptadorDe(nicho)) && Boolean(pv3.GUIAS_V3[nicho]);
}
/** Liga ou desliga o motor novo num nicho (os testes usam; em produção, a lista LIGADOS acima). */
function ligar(nicho, sim = true) {
  if (sim) LIGADOS.add(nicho); else LIGADOS.delete(nicho);
}

/** Os DNAs dos últimos sites do motor novo (todos os nichos), do mais novo ao mais velho, sem a própria empresa. */
function recentes(lead, n = RECENTES) {
  return leads.all()
    .filter(l => l !== lead && l.id !== lead.id && l.previa && l.previa.versao === 2 && D.criativoDe(l.previa.projeto))
    .sort((a, b) => String(b.previa.criadaEm).localeCompare(String(a.previa.criadaEm)))
    .slice(0, n).map(l => l.previa.projeto.criativo);
}

/**
 * Os ids das fotos do banco ilustrativo que os últimos sites do nicho mostram (do site mais novo ao mais velho), lidos
 * das páginas deles (inclusive os de antes do motor novo).
 */
function bancoRecente(lead, n = BANCO_RECENTES) {
  const il = require('../ilustrativas');
  const pagina = require('../pagina');
  const ids = [];
  const lista = leads.all()
    .filter(l => l !== lead && l.id !== lead.id && l.segment === lead.segment && l.previa && l.previa.versao === 2 && l.previa.projeto)
    .sort((a, b) => String(b.previa.criadaEm).localeCompare(String(a.previa.criadaEm)))
    .slice(0, n);
  for (const l of lista) {
    try {
      for (const f of il.fotosDosArquivos(il.usadas(pagina.pagina(l, { base: '' })))) if (!ids.includes(f.id)) ids.push(f.id);
    } catch (e) { /* um site que não monta não conta */ }
  }
  return ids.slice(0, 60);
}

/**
 * O contexto do pedido: { nicho, curta (a lista curta), recentes (DNAs), banco (as fotos do banco dos últimos sites),
 * fotos2 }. fotos: os dados das fotos da prévia. fotos2: o site sai com as fotos reais (src/site/criativo/fotos.js: a
 * marca fotos: 2, sem imagem de banco); coresMarca: as cores do logotipo da empresa.
 */
function contexto(lead, { fotos = [], fotos2 = false, coresMarca = [], evitar = [] } = {}) {
  const nicho = lead.segment;
  const rec = recentes(lead);
  const comBanco = COM_BANCO.includes(nicho) && !fotos2;
  // evitar (a segunda chance): a direção da 1ª tentativa sai da lista curta e das permitidas
  const curta = sinais.listaCurta(lead, { fotos, nicho, recentes: rec, fotosDoBanco: comBanco, coresMarca: fotos2 ? coresMarca : [], evitar });
  return { nicho, curta, recentes: rec, banco: comBanco ? bancoRecente(lead) : [], ...(fotos2 ? { fotos2: true } : {}) };
}

const comProjeto = (lead, projeto) => ({ ...lead, previa: { ...lead.previa, projeto } });
/** O título da abertura do projeto ('' sem ele): a composição da primeira dobra confere se ele cabe ao lado da foto. */
const tituloDe = (projeto) => (projeto && projeto.textos && projeto.textos.abertura && projeto.textos.abertura.titulo) || '';

/**
 * A estrutura de hoje montada pelo plano do DNA (adaptador.estrutura) e o DNA reconciliado com ela (o desenho de cada
 * seção combina com o módulo que coube nas fotos). restricoes: as da correção automática. Se o montador falhar, o
 * projeto volta sem o DNA (a página de sempre, com a direção de hoje que o DNA preencheu) e o registro é o erro.
 * Devolve { projeto, evento: [tipo, detalhe] }.
 */
function estruturar(lead, projeto, { restricoes = {} } = {}) {
  const A = adaptadorDe(lead.segment);
  let semArte = { ...projeto };
  delete semArte.arte;
  try {
    // A primeira dobra que a correção pelas medições tirou (sem botão na primeira tela) troca antes do plano
    const td = trocarDobra(lead, semArte, (restricoes || {}).dobra, A);
    if (td) semArte = td.projeto;
    const alvo = comProjeto(lead, semArte);
    const r = A.estrutura(alvo, { restricoes, fatosDaClinica: A.fatos(alvo) });
    if (td) r.trocas = [td.troca, ...r.trocas];
    const plano = `Plano: ${r.criativo.plano.map(s => `${s.secao} ${s.desenho}`).join(' > ')}.`;
    // Os nichos sem a estrutura de hoje (a barbearia e a pizzaria): só o plano
    if (!r.arte) return { projeto: { ...semArte, criativo: r.criativo }, evento: ['estrutura', `${plano}${r.trocas.length ? ` Trocas: ${r.trocas.join('; ')}.` : ''}`] };
    const E = require('../odontologia-estrutura');
    const tr = r.trocas.concat(r.arte.registro ? r.arte.registro.trocas : []);
    return {
      projeto: { ...semArte, arte: r.arte, criativo: r.criativo },
      evento: ['estrutura', `${plano} Estrutura: ${E.resumo(r.arte)}.${tr.length ? ` Trocas: ${tr.join('; ')}.` : ''}`]
    };
  } catch (e) {
    const sem = { ...semArte };
    delete sem.criativo;
    return { projeto: sem, evento: ['erro', `A estrutura do motor novo não foi montada (${String(e.message || e).slice(0, 160)}). O site saiu com a página de sempre.`] };
  }
}

/**
 * A correção da primeira dobra sem botão na primeira tela (plano.correcoes: restricoes.dobra, as primeiras dobras que
 * saíram): outra da mesma direção que cabe nas fotos da empresa e não está entre as que saíram, a menos usada nos sites
 * recentes (D.mutar), com a direção de hoje refeita para ela. Devolve null (nada a trocar) ou { projeto, troca }.
 */
function trocarDobra(lead, projeto, evitar, A) {
  const dna = D.criativoDe(projeto);
  if (!dna || !A || !A.dobraCabe || !Array.isArray(evitar) || !evitar.includes(dna.primeira_dobra)) return null;
  const fatos = A.fatos(comProjeto(lead, projeto));
  const cabe = { dobraCabe: (v, ctx) => !evitar.includes(v) && A.dobraCabe(v, ctx) };
  const { dna: novo, trocas } = D.mutar(dna, ['primeira_dobra'], { recentes: recentes(lead), adaptador: cabe, ctx: { chave: lead.previa.slug || lead.id, fatos, titulo: tituloDe(projeto) } });
  if (!trocas.length) return null;
  const d = projeto.direcao || {};
  return {
    projeto: { ...projeto, criativo: novo, direcao: { ...d, ...D.paraDirecao(novo, lead.segment, { capa: d.capa, foco: d.foco, fotos: d.fotos, lead }) } },
    troca: `${trocas[0]} (sem botão na primeira dobra)`
  };
}

/**
 * O projeto no motor novo. lead: com a prévia nova (as fotos e o slug); projeto: o conferido (textos, fotos e análise:
 * prompt.conferirV3, ou o projeto padrão sem IA); bruto: a direção criativa da IA ({} sem IA); ctx: contexto(); origem:
 * 'ia' ou 'padrao'; restricoes: as da correção automática.
 * Devolve { projeto (com criativo, a direção de hoje e a estrutura), eventos: [[tipo, detalhe]...], trocas }.
 */
function criar(lead, projeto, { bruto = {}, ctx, origem = 'ia', restricoes = {} } = {}) {
  const A = adaptadorDe(lead.segment);
  const nicho = lead.segment;
  const curta = ctx.curta;
  const b = bruto && typeof bruto === 'object' ? bruto : {};
  // A identidade de hoje (e as fotos do banco que vêm com ela) depende da direção: os fatos olham a que vai ficar
  const provavel = F.DIRECOES[b.direcao] && curta.permitidas.includes(b.direcao) ? b.direcao : ((curta.lista[0] || {}).id || 'moderna');
  let p = { ...projeto, direcao: { ...projeto.direcao, estilo: D.estiloLegado(provavel, nicho, lead) } };
  delete p.arte;
  delete p.criativo;
  // Com as fotos reais (ctx.fotos2), os fatos já seguem a regra nova (o DNA com a marca ainda não existe)
  const fotos2 = Boolean(ctx.fotos2);
  const fatos = A.fatos(comProjeto(lead, p), fotos2 ? { fotos2 } : {});
  const { dna, trocas } = D.normalizar(b, {
    nicho, adaptador: A, fatos, curta, permitidas: curta.permitidas, recentes: ctx.recentes, fotos: curta.fotos,
    chave: lead.previa.slug || lead.id, origem, fotos2, titulo: tituloDe(p)
  });
  if (COM_BANCO.includes(nicho) && !fotos2) dna.banco_recentes = (ctx.banco || []).slice(0, 60);
  const d = p.direcao;
  p = { ...p, criativo: dna, direcao: { ...d, ...D.paraDirecao(dna, nicho, { capa: d.capa, foco: d.foco, fotos: d.fotos, lead }) } };
  const est = estruturar(lead, p, { restricoes });
  const nomes = curta.lista.map(x => x.id).join(', ');
  const eventos = [
    ['estrutura', `Direção criativa${origem === 'ia' ? '' : ' (sem IA)'}: ${F.DIRECOES[dna.direcao].nome}${dna.conceito.nome && dna.conceito.nome !== F.DIRECOES[dna.direcao].nome ? ` — ${dna.conceito.nome}` : ''}. Lista curta: ${nomes}.${trocas.length ? ` Ajustes: ${trocas.slice(0, 8).join('; ')}.` : ''}`],
    est.evento
  ];
  return { projeto: est.projeto, eventos, trocas };
}

/**
 * A correção sem IA de um site parecido demais com um anterior (m: semelhanca.maisParecido): troca, dentro da direção
 * escolhida, o que mais pesa na semelhança (a primeira dobra e o cabeçalho, o plano, os botões, os títulos, as fontes ou
 * as cores), com as escolhas menos usadas nos sites recentes e diferentes das do site parecido, e monta a estrutura de
 * novo (restricoes: as da correção da estrutura, na mesma reconferência). Devolve null (nada a trocar) ou
 * { projeto, trocas, evento }.
 */
function variar(lead, projeto, m, { restricoes = {} } = {}) {
  const dna0 = D.criativoDe(projeto);
  const A = adaptadorDe(lead.segment);
  if (!dna0 || !A || !m) return null;
  const campos = S.camposParaTrocar(m);
  if (!campos.length) return null;
  const semArte = { ...projeto };
  delete semArte.arte;
  const fatos = A.fatos(comProjeto(lead, semArte));
  const { dna, trocas } = D.mutar(dna0, campos, { parecido: m.dnaDele || null, recentes: recentes(lead), adaptador: A, ctx: { chave: lead.previa.slug || lead.id, fatos, titulo: tituloDe(semArte) } });
  if (!trocas.length) return null;
  const d = semArte.direcao;
  const p = { ...semArte, criativo: dna, direcao: { ...d, ...D.paraDirecao(dna, lead.segment, { capa: d.capa, foco: d.foco, fotos: d.fotos, lead }) } };
  const est = estruturar(lead, p, { restricoes });
  if (!D.criativoDe(est.projeto)) return null; // a estrutura nova não montou: fica a anterior
  return { projeto: est.projeto, trocas, evento: est.evento };
}

module.exports = { LIGADOS, COM_BANCO, ligado, ligar, recentes, bancoRecente, contexto, criar, estruturar, variar, trocarDobra };
