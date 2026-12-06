/**
 * Testes da estrutura própria da odontologia (src/site/odontologia-estrutura.js) e da correção automática da montagem
 * (src/previa.js), sem internet, sem IA e sem navegador (a IA e a conferência são simuladas aqui):
 * - as medições da conferência viram restrições para o montador: espaço vazio e laterais vazias tiram o módulo da
 *   seção; trecho sem foto tira os módulos só de texto e conta as seções dele como sem foto; convites longe põem a
 *   faixa de agendamento; foto esticada troca o módulo (ou a composição da abertura); o resto fica para a revisão;
 * - o montador obedece às restrições (e conta o motivo), e a diferença entre as estruturas sai em palavras;
 * - na montagem: o problema medido troca o módulo certo e o site é conferido de novo, sem chamar a IA; fica a versão
 *   que mediu melhor (a outra volta, com a conferência dela); a origem do projeto (IA ou padrão) não muda com o ajuste;
 *   e as restrições continuam valendo na rodada de melhoria.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'odontologia-estrutura-'));
process.env.PREVIA_URL = 'http://127.0.0.1:9'; // ninguém atende: a publicação falha (aqui só importa a montagem)
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const E = require('../src/site/odontologia-estrutura');
const QO = require('../src/site/qa-odontologia');
const od = require('../src/site/odontologia');
const pj = require('../src/site/projeto');
const revisao = require('../src/site/revisao');
const fx = require('./fixtures/sites');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const mod = (arte, tipo) => (tipo === 'topo' ? arte.topo : (arte.secoes.find(s => s.tipo === tipo) || {}).modulo || '');

// Clínica fictícia de identidade sofisticada, sem fotos do Google (só as ilustrativas do banco)
const ESTILO = { estilo: 'Estética sofisticada, champanhe e creme, serifas finas.', fontes: 'sofisticado', paleta: 'champanhe', abertura: 'dividida' };
const PEDIDO = [
  { tipo: 'topo', variante: 'arco' }, { tipo: 'tratamentos', variante: 'lista' }, { tipo: 'clinica', variante: 'manifesto' }, { tipo: 'momentos', variante: 'lista' },
  { tipo: 'agende', variante: '' }, { tipo: 'duvidas', variante: '' }, { tipo: 'localizacao', variante: '' }, { tipo: 'final', variante: 'dividido' }
];
function projetoDe(lead, secoes = PEDIDO) {
  const p = copia(fx.PROJETO_CLINICA);
  p.direcao = { ...p.direcao, ...ESTILO, capa: 0, fotos: [] };
  p.secoes = copia(secoes);
  return pj.conferir(JSON.parse(JSON.stringify(p).replace(/Clínica Sorriso Leve|Sorriso Leve/g, lead.name)), lead, { totalFotos: 0 }).projeto;
}
function leadDe(id, nome) {
  const lead = { ...copia(fx.CLINICA), id, name: nome, photos: [] };
  lead.previa = { versao: 2, slug: `${id}-abc123`, fotos: [], projeto: projetoDe(lead), criadaEm: new Date().toISOString() };
  return lead;
}
// O que a conferência mediu (o formato de qa-odontologia.avaliar), por largura
const problemasDe = (medidas) => QO.avaliar(medidas).problemas;

// ─── 1. Das medições às restrições ───────────────────────────────────────────
{
  const lead = leadDe('teste-restricoes', 'Clínica Teste Restrições');
  const montada = od.estruturaDaClinica(lead);
  check('ponto de partida: o pedido fica (abertura arco, tratamentos em lista, clínica em manifesto), menos "Para cada momento" em lista, que deixaria um trecho longo sem foto (vira cartões)',
    mod(montada, 'topo') === 'arco' && mod(montada, 'tratamentos') === 'lista' && mod(montada, 'clinica') === 'manifesto' && mod(montada, 'momentos') === 'cartoes' &&
    montada.registro.trocas.some(t => /"Para cada momento": lista → cartões \(um trecho longo ficava sem foto\)/.test(t)), `${E.resumo(montada)} | ${montada.registro.trocas.join(' | ')}`);
  // A página medida: a estrutura exatamente como a IA pediu (só texto nos tratamentos e em "Para cada momento")
  const arte = { ...montada, secoes: montada.secoes.map(s => (s.tipo === 'momentos' ? { ...s, modulo: 'lista' } : s)) };

  const vazio = problemasDe({ 1440: { vazios: [{ altura: 520, secoes: ['clinica:manifesto', 'momentos:lista'] }] } });
  const cv = E.correcoes(arte, vazio);
  check('espaço vazio: sai o módulo da seção onde ele mais aparece (só ela)', cv && cv.restricoes.evitar.join() === 'clinica:manifesto' && !cv.restricoes.faixa &&
    /clínica manifesto sai \(espaço vazio de 520 px no computador\)/.test(cv.motivos.join()), JSON.stringify(cv));
  const lat = problemasDe({ 1440: { laterais: [{ altura: 700, cobertura: 0.4, secoes: ['momentos:lista', 'tratamentos:lista'] }] } });
  check('laterais vazias: sai o módulo da seção onde elas mais aparecem', E.correcoes(arte, lat).restricoes.evitar.join() === 'momentos:lista');

  const sf = problemasDe({ 360: { semFoto: { maior: { telas: 8, secoes: ['tratamentos:lista', 'momentos:lista', 'agende:destaque'], inteiras: ['momentos:lista', 'agende:destaque'] } } } });
  const cs = E.correcoes(arte, sf);
  check('trecho sem foto: saem os módulos só de texto do trecho, as seções inteiras nele contam sem foto e o padrão mínimo aperta',
    cs && cs.restricoes.evitar.slice().sort().join() === 'momentos:lista,tratamentos:lista' && cs.restricoes.semFoto.slice().sort().join() === 'agende:destaque,momentos:lista' &&
    cs.restricoes.apertar.foto === true && cs.motivos.some(m => /trecho sem foto de 8 telas no celular/.test(m)), JSON.stringify(cs));

  const conv = problemasDe({ 1440: { convites: { total: 4, maior: { telas: 3.1, secoes: ['clinica:manifesto'] }, dobra: true } } });
  const cc = E.correcoes(arte, conv);
  check('convites longe: entra a faixa de agendamento', cc && cc.restricoes.faixa === true && !cc.restricoes.evitar.length && /faixa de agendamento entra/.test(cc.motivos.join()), JSON.stringify(cc));
  const comFaixa = { ...arte, secoes: [...arte.secoes.slice(0, 2), { tipo: 'faixa_agenda', modulo: 'faixa' }, ...arte.secoes.slice(2)] };
  const cc2 = E.correcoes(comFaixa, conv);
  check('convites longe com a faixa já na página: o padrão mínimo dos convites aperta', cc2 && cc2.restricoes.apertar.convite === true && !cc2.restricoes.faixa, JSON.stringify(cc2));

  const est = problemasDe({ 360: { esticadas: [{ res: 0.45, secao: 'topo:arco' }] } });
  check('foto esticada na abertura: sai a composição', E.correcoes(arte, est).restricoes.evitar.join() === 'topo:arco');

  const fora = [
    ...problemasDe({ 360: { convites: { total: 3, maior: { telas: 1, secoes: [] }, dobra: false, dobraBaixo: 900 } } }),
    ...problemasDe({ 1440: { a11y: { nSemAlt: 2, semNome: [], repetidos: [] } } })
  ];
  check('sem botão na primeira dobra e acessibilidade: não são de estrutura (ficam para a revisão)', fora.length === 2 && E.correcoes(arte, fora) === null, JSON.stringify(fora.map(p => p.tipo)));
  check('seções que não trocam de desenho (agende, localização) e rótulos das páginas antigas (#sobre): nada a fazer',
    E.correcoes(arte, problemasDe({ 1440: { vazios: [{ altura: 600, secoes: ['agende:destaque', '#sobre'] }] } })) === null);
  check('as mesmas medições de novo, com as restrições já em uso: nada novo a tentar', E.correcoes(arte, [...vazio, ...sf], E.correcoes(arte, [...vazio, ...sf]).restricoes) === null);
  check('sem estrutura própria (prévia antiga): nada a fazer', E.correcoes(null, vazio) === null);

  // O montador obedece às restrições
  const a1 = od.estruturaDaClinica(lead, { restricoes: cv.restricoes });
  check('montador: a clínica sai do manifesto (o resto do pedido fica) e o motivo aparece no registro',
    mod(a1, 'clinica') !== 'manifesto' && mod(a1, 'tratamentos') === 'lista' && mod(a1, 'topo') === 'arco' && a1.registro.trocas.some(t => /clínica: manifesto → .*mediu mal na conferência/.test(t)),
    `${E.resumo(a1)} | ${a1.registro.trocas.join(' | ')}`);
  const a2 = od.estruturaDaClinica(lead, { restricoes: cs.restricoes });
  check('montador: com trecho sem foto, tratamentos e "Para cada momento" ganham desenhos com foto', mod(a2, 'tratamentos') !== 'lista' && mod(a2, 'momentos') === 'cartoes', E.resumo(a2));
  const a3 = od.estruturaDaClinica(lead, { restricoes: cc.restricoes });
  check('montador: a faixa de agendamento entra no meio da página', a3.secoes.some(s => s.tipo === 'faixa_agenda'), E.resumo(a3));
  const a4 = od.estruturaDaClinica(lead, { restricoes: E.correcoes(arte, est).restricoes });
  check('montador: outra composição na abertura', mod(a4, 'topo') !== 'arco' && mod(a4, 'topo') !== 'painel', E.resumo(a4));

  const d = E.diferencas(arte, a2);
  check('diferenças em palavras: os desenhos que mudaram (e a ordem, quando muda)', d.some(x => /^tratamentos: lista → /.test(x)) && d.some(x => /^"Para cada momento": lista → cartões$/.test(x)) &&
    E.diferencas(arte, arte).length === 0 && E.diferencas(arte, a3).includes('faixa de agendamento entrou'), d.join(' | '));
  check('a mesma clínica com as mesmas restrições dá sempre a mesma estrutura', JSON.stringify(od.estruturaDaClinica(lead, { restricoes: cs.restricoes })) === JSON.stringify(a2));

  // Peso dos problemas de estrutura (a correção fica com a versão de menor peso) e o texto curto do histórico
  check('peso: sem problema de estrutura = 0; acessibilidade não conta; quanto mais longe do limite, mais pesa',
    QO.gravidade({ problemas: [] }) === 0 && QO.gravidade({ problemas: fora }) === 2 && QO.gravidade({ problemas: problemasDe({ 1440: { a11y: { nSemAlt: 1, semNome: [], repetidos: [] } } }) }) === 0 &&
    QO.gravidade({ problemas: sf }) > QO.gravidade({ problemas: problemasDe({ 360: { semFoto: { maior: { telas: 5.5, secoes: [] } } } }) }),
    `${QO.gravidade({ problemas: fora })}`);
  check('texto curto: "trecho sem foto de 8 telas no celular", "espaço vazio de 520 px no computador"',
    QO.curto(sf[0]) === 'trecho sem foto de 8 telas no celular' && QO.curto(vazio[0]) === 'espaço vazio de 520 px no computador', `${QO.curto(sf[0])} | ${QO.curto(vazio[0])}`);
}

// Padrão mínimo das fotos no montador: uma dentista sem fotos próprias (a clínica dela não leva foto do banco) que pede
// "Para cada momento" em lista ficaria com um trecho longo sem foto: a lista dá lugar aos cartões com foto
{
  const ANTIGA = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'odontologia-antiga.json'), 'utf8'));
  const caso = ANTIGA.casos.find(x => x.rotulo === 'dentista/sofisticada-tipografica-0');
  const lead = copia(caso.lead);
  lead.previa.projeto.secoes = [['tratamentos', 'carrossel'], ['clinica', 'manifesto'], ['momentos', 'lista'], ['agende', ''], ['localizacao', ''], ['final', 'dividido']]
    .map(([tipo, variante]) => ({ tipo, variante }));
  const arte = od.estruturaDaClinica(lead);
  check('padrão mínimo das fotos: a lista só de texto que deixaria um trecho longo sem foto vira cartões com foto (o registro conta o motivo)',
    mod(arte, 'momentos') === 'cartoes' && mod(arte, 'clinica') === 'manifesto' && arte.registro.trocas.some(t => /"Para cada momento": lista → cartões \(um trecho longo ficava sem foto\)/.test(t)),
    `${E.resumo(arte)} | ${arte.registro.trocas.join(' | ')}`);
  const lead2 = leadDe('teste-sem-trecho', 'Clínica Teste Sem Trecho');
  lead2.previa.projeto = projetoDe(lead2, [{ tipo: 'topo', variante: 'arco' }, { tipo: 'tratamentos', variante: 'carrossel' }, { tipo: 'momentos', variante: 'lista' },
    { tipo: 'clinica', variante: 'lado' }, { tipo: 'agende', variante: '' }, { tipo: 'localizacao', variante: '' }, { tipo: 'final', variante: 'dividido' }]);
  const a5 = od.estruturaDaClinica(lead2);
  check('padrão mínimo das fotos: entre seções com foto, a lista pedida fica', mod(a5, 'momentos') === 'lista' && !a5.registro.trocas.some(t => /trecho longo/.test(t)),
    `${E.resumo(a5)} | ${a5.registro.trocas.join(' | ')}`);
}

// ─── 2. Na montagem: corrige sozinho, confere de novo e fica a versão melhor ──
(async () => {
  const ia = require('../src/ia');
  const qa = require('../src/site/qa');
  const leads = require('../src/leads');
  const previa = require('../src/previa');
  // O caminho de antes do motor de direção criativa, com a chave da odontologia desligada (os sites feitos antes
  // dele e a volta atrás, se precisar). A pizzaria daqui também segue o caminho de antes. O motor novo tem os testes
  // dele (criativo-*.js)
  for (const nicho of ['odontologia', 'pizzaria']) require('../src/site/criativo/motor').ligar(nicho, false);
  const fotos = require('../src/site/fotos');

  // IA simulada: o projeto pedido (ou um erro, para entrar o projeto padrão) e a revisão com nota 9 em tudo
  const IA = { projetos: 0, revisoes: 0, melhorias: 0, falhar: false, pedido: PEDIDO };
  ia.configurada = () => true;
  ia.projetarSite = async (lead, opts = {}) => {
    if (opts.anterior) IA.melhorias++; else IA.projetos++;
    if (IA.falhar) throw Object.assign(new Error('Resposta fora do formato (teste).'), { tipo: 'formato' });
    return { projeto: projetoDe(lead, IA.pedido), custo: 0 };
  };
  const notas9 = { notas: Object.fromEntries(revisao.IDS.map(id => [id, { nota: 9, motivo: 'Atende ao padrão.', correcao: '' }])), resumo: 'Bom.' };
  ia.revisarSite = async () => { IA.revisoes++; return { json: copia(notas9), custo: 0 }; };
  ia.preparar = async () => {};

  // Conferência simulada: mede o problema pedido na seção pedida e guarda, na pasta da rodada, o que conferiu
  const QA = { vistos: [], ruim: () => false };
  qa.conferir = async (url, { pasta, odonto }) => {
    const lead = previa.porSlug(url.split('/p/')[1]);
    const arte = lead.previa.projeto.arte;
    const clin = `clinica:${mod(arte, 'clinica')}`;
    QA.vistos.push(clin);
    fs.mkdirSync(pasta, { recursive: true });
    fs.writeFileSync(path.join(pasta, 'conferiu.txt'), clin);
    const medidas = QA.ruim(clin) ? { 1440: { vazios: [{ altura: 520, secoes: [clin] }] } } : {};
    const av = QO.avaliar(medidas);
    const tetos = { mobile: 10, funcionalidades: 10, animacoes: 10, desempenho: 10, fluidez: 10 };
    const motivosTeto = {};
    for (const t of av.tetos) { tetos[t.criterio] = Math.min(tetos[t.criterio] ?? 10, t.nota); (motivosTeto[t.criterio] = motivosTeto[t.criterio] || []).push(t.motivo); }
    return { disponivel: true, ok: true, erros: [], avisos: av.problemas.map(p => p.texto), tetos, motivosTeto, medidas: {}, interacoes: {}, capturas: [], duracaoMs: 1, ...(odonto ? { odonto: { medidas, problemas: av.problemas, avisos: av.avisos, erro: '' } } : {}) };
  };
  const conferiu = (lead) => fs.readFileSync(path.join(fotos.pastaDaPrevia(lead.previa.slug), 'capturas', 'conferiu.txt'), 'utf8');
  const novo = (id, nome) => {
    const lead = { ...copia(fx.CLINICA), id, name: nome, photos: [] };
    leads.all().push(lead);
    return lead;
  };
  const reiniciar = (ruim) => { Object.assign(IA, { projetos: 0, revisoes: 0, melhorias: 0, falhar: false, pedido: PEDIDO }); QA.vistos = []; QA.ruim = ruim; };
  const historico = (lead) => (lead.previa.historico || []).map(h => `${h.tipo}: ${h.detalhe}`);

  // a) A clínica em manifesto mede espaço vazio; em outro desenho, não: ajusta, confere de novo e fica o ajuste
  reiniciar((clin) => clin === 'clinica:manifesto');
  const a = novo('teste-ajuste-a', 'Clínica Teste Ajuste');
  await previa.preparar(a, { motivo: 'manual' });
  const ha = historico(a);
  check('montagem: o espaço vazio medido troca a clínica (manifesto → outro desenho) e o site é conferido de novo, sem chamar a IA de novo',
    QA.vistos.length === 2 && QA.vistos[0] === 'clinica:manifesto' && QA.vistos[1] !== 'clinica:manifesto' && IA.projetos === 1 && IA.revisoes === 1 && IA.melhorias === 0,
    `${QA.vistos.join(', ')}; projetos ${IA.projetos}, revisões ${IA.revisoes}, melhorias ${IA.melhorias}`);
  check('montagem: fica a estrutura ajustada, com a conferência dela (a pasta da rodada é a do ajuste) e a nota sem o teto das medições',
    mod(a.previa.projeto.arte, 'clinica') !== 'manifesto' && conferiu(a) === QA.vistos[1] && a.previa.qualidade.minima === 9 && a.previa.conferencia.odonto && !a.previa.conferencia.odonto.problemas.length,
    `${E.resumo(a.previa.projeto.arte)}; ${conferiu(a)}; mínima ${a.previa.qualidade.minima}; ${JSON.stringify(a.previa.conferencia.odonto)}`);
  check('montagem: o histórico diz o que mudou e por quê ("Estrutura ajustada pelas medições")',
    ha.some(h => /^estrutura: Estrutura ajustada pelas medições \(espaço vazio de 520 px no computador\): clínica: manifesto → .+\. Depois do ajuste, as medições de estrutura passaram\.$/.test(h)), ha.join('\n'));
  check('montagem: a origem continua a do projeto (IA)', a.previa.origem === 'ia', a.previa.origem);
  check('montagem: nenhuma pasta de conferência sobrando', !fs.readdirSync(fotos.pastaDaPrevia(a.previa.slug)).some(n => /^rodada-/.test(n)), fs.readdirSync(fotos.pastaDaPrevia(a.previa.slug)).join(', '));

  // b) Qualquer desenho da clínica mede espaço vazio: o ajuste não melhora, volta a estrutura anterior (com a conferência
  // dela) e a melhoria da IA continua sem as restrições
  reiniciar(() => true);
  const b = novo('teste-ajuste-b', 'Clínica Teste Sem Melhora');
  await previa.preparar(b, { motivo: 'manual' });
  const hb = historico(b);
  check('montagem: o ajuste que não mede melhor volta atrás (fica a estrutura pedida)',
    QA.vistos[0] === 'clinica:manifesto' && QA.vistos[1] !== 'clinica:manifesto' && hb.some(h => /^estrutura: Medições: espaço vazio de 520 px no computador\. A estrutura ajustada \((?:[^()]*; )?clínica: manifesto → [^();]+(?:; [^()]*)?\) não mediu melhor; ficou a anterior\.$/.test(h)),
    `${QA.vistos.join(', ')}\n${hb.join('\n')}`);
  check('montagem: depois, a revisão e a melhoria da IA seguem como sempre (a melhoria pede de novo o manifesto, e ele fica)',
    IA.revisoes === 2 && IA.melhorias === 1 && QA.vistos.length === 3 && QA.vistos[2] === 'clinica:manifesto' && mod(b.previa.projeto.arte, 'clinica') === 'manifesto' && conferiu(b) === 'clinica:manifesto',
    `${QA.vistos.join(', ')}; revisões ${IA.revisoes}, melhorias ${IA.melhorias}; ${E.resumo(b.previa.projeto.arte)}`);

  // c) Na melhoria, o que mediu mal continua de fora (a IA pede o manifesto de novo; o montador não deixa)
  reiniciar((clin) => clin === 'clinica:manifesto');
  const notasOriginais = ia.revisarSite;
  let primeira = true;
  ia.revisarSite = async () => { IA.revisoes++; const j = copia(notas9); if (primeira) { primeira = false; j.notas.impacto = { nota: 7, motivo: 'Abertura fraca.', correcao: 'Fortalecer a abertura.' }; } return { json: j, custo: 0 }; };
  const c = novo('teste-ajuste-c', 'Clínica Teste Melhoria');
  await previa.preparar(c, { motivo: 'manual' });
  ia.revisarSite = notasOriginais;
  check('melhoria: a estrutura nova da IA continua sem o módulo que mediu mal (o registro diz o motivo)',
    IA.melhorias === 1 && QA.vistos.length === 3 && QA.vistos[2] !== 'clinica:manifesto' && mod(c.previa.projeto.arte, 'clinica') !== 'manifesto' &&
    c.previa.projeto.arte.registro.trocas.some(t => /mediu mal na conferência/.test(t)), `${QA.vistos.join(', ')}; ${c.previa.projeto.arte.registro.trocas.join(' | ')}`);

  // d) Projeto padrão (a IA não montou): o ajuste não muda a origem
  reiniciar((clin) => clin === QA.vistos[0]);
  IA.falhar = true;
  const d = novo('teste-ajuste-d', 'Clínica Teste Padrão');
  await previa.preparar(d, { motivo: 'manual' });
  check('projeto padrão ajustado: a origem continua "padrão" (antes, um projeto ajustado seria marcado como da IA)',
    QA.vistos.length === 2 && QA.vistos[1] !== QA.vistos[0] && d.previa.origem === 'padrao' && historico(d).some(h => /^estrutura: Estrutura ajustada pelas medições/.test(h)),
    `${QA.vistos.join(', ')}; origem ${d.previa.origem}`);

  // e) Os outros nichos não passam pela correção (nem medem): uma conferência por rodada
  reiniciar(() => true);
  const pz = { ...copia(fx.PIZZARIA), id: 'teste-ajuste-pizza', name: 'Pizzaria Teste Ajuste', photos: [] };
  leads.all().push(pz);
  let pedidosOdonto = 0;
  const conferirOd = qa.conferir;
  qa.conferir = async (url, opts) => { if (opts.odonto) pedidosOdonto++; fs.mkdirSync(opts.pasta, { recursive: true }); return { disponivel: true, ok: true, erros: [], avisos: [], tetos: {}, medidas: {}, interacoes: {}, capturas: [], duracaoMs: 1 }; };
  ia.projetarSite = async () => ({ projeto: pj.conferir(copia(fx.PROJETO_PIZZARIA), pz, { totalFotos: 0 }).projeto, custo: 0 });
  await previa.preparar(pz, { motivo: 'manual' });
  qa.conferir = conferirOd;
  check('outros nichos: sem medições da odontologia e sem correção da estrutura', pedidosOdonto === 0 && !pz.previa.projeto.arte && !historico(pz).some(h => /^estrutura:/.test(h)), historico(pz).join('\n'));

  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
