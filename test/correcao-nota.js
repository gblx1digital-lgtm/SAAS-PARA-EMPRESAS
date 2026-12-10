/**
 * Testes dos sites que paravam em 8 (src/previa.js, src/site/revisao.js, src/site/qa-odontologia.js, src/site/criativo),
 * sem internet e sem IA (a IA e a conferência no navegador são simuladas; o servidor roda aqui mesmo, para a publicação
 * abrir o link de verdade):
 * - a lista do que corrigir: as notas da revisão primeiro, em todos os nichos, depois os avisos que elas não citam;
 * - a 3ª rodada: só para quem ficou com menor nota 8, sem erro e dentro do limite de gasto, a partir da melhor rodada;
 *   com 7, param as 2;
 * - personalização abaixo de 9: a melhoria recebe a direção dos sites anteriores mais parecidos;
 * - a revisão: compara a composição (sem as peças que todo site da GBL tem) e não desconta de novo o que já tem teto;
 * - a medição sem correção possível (trecho sem foto, convites longe e primeira dobra sem botão): sai do teto e vai para
 *   a revisão decidir pelas capturas; espaço vazio e foto esticada continuam limitando;
 * - a primeira dobra sem botão: a correção automática troca o desenho da abertura;
 * - o robô refaz os sites do motor novo que ficaram com 8 na revisão de antes: quem entra, a cota dividida com o motor
 *   novo, a versão nova só fica se for melhor (senão, o site anterior volta) e o reinício no meio;
 * - a página inteira que a revisão vê é capturada antes do teste que abre o mapa (o mapa do Google não carrega na
 *   conferência e aparecia em branco nela).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORTA = 7000 + Math.floor(Math.random() * 300);
process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.ADMIN_PASSWORD = 'senha-de-teste';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'correcao-nota-'));
process.env.PORT = String(PORTA);
process.env.PREVIA_URL = `http://127.0.0.1:${PORTA}`;
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const pj = require('../src/site/projeto');
const revisao = require('../src/site/revisao');
const QO = require('../src/site/qa-odontologia');
const D = require('../src/site/criativo/dna');
const SEM = require('../src/site/criativo/semelhanca');
const pv3 = require('../src/site/criativo/prompt');
const motor = require('../src/site/criativo/motor');
const { adaptadorDe } = require('../src/site/criativo/pagina');
const fx = require('./fixtures/sites');
const ASS = require('./fixtures/assinaturas.json');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const semHistorico = (p) => JSON.stringify({ ...p, historico: undefined });
const sig = (slug) => copia(ASS.sites.find(s => s.slug === slug).assinatura);

// ─── Medições simuladas (como src/site/qa.js junta: os tetos gerais, depois os destas medições) ───────────────
const SEM_PROBLEMA = { 360: { vazios: [], convites: { total: 3, dobra: true } }, 1440: { vazios: [], laterais: [], convites: { total: 3, dobra: true } } };
const SEM_FOTO = { 360: { vazios: [], convites: { total: 3, dobra: true } }, 1440: { vazios: [], laterais: [], semFoto: { maior: { telas: 3.1, secoes: ['servicos:tabela', 'equipe:lista'], inteiras: [] }, seguidas: 2 }, convites: { total: 3, dobra: true } } };
const comVazioEEsticada = (m) => {
  const x = copia(m);
  x[1440].vazios = [{ altura: 420, secoes: ['equipe:lista'] }];
  x[1440].esticadas = [{ res: 0.5, secao: 'sobre:lado' }];
  return x;
};
const SEM_DOBRA = { 360: { vazios: [], alturaTela: 780, convites: { total: 3, dobra: false, dobraBaixo: 900 } }, 1440: { vazios: [], laterais: [], convites: { total: 3, dobra: true } } };
function confDe(medidas, { avisos = [], erro = '', assinatura = null } = {}) {
  const tetos = { mobile: 10, funcionalidades: 10, animacoes: 10, desempenho: 10, fluidez: 10 };
  const motivosTeto = {};
  const lista = new Set(avisos);
  const base = {
    disponivel: true, ok: !erro, erros: erro ? [erro] : [], medidas: {}, interacoes: {}, capturas: ['celular-topo.jpg', 'computador-topo.jpg'], duracaoMs: 1,
    ...(assinatura ? { assinatura } : {})
  };
  if (!medidas) return { ...base, avisos: [...lista], tetos, motivosTeto };
  const gerais = { tetos: { ...tetos }, motivosTeto: {} };
  const av = QO.avaliar(medidas);
  for (const t of av.tetos) {
    tetos[t.criterio] = Math.min(tetos[t.criterio] ?? 10, t.nota);
    lista.add(t.motivo);
    const m = motivosTeto[t.criterio] || (motivosTeto[t.criterio] = []);
    if (!m.includes(t.motivo) && m.length < 4) m.push(t.motivo);
  }
  for (const x of av.avisos) lista.add(x);
  return { ...base, avisos: [...lista], tetos, motivosTeto, odonto: { medidas, problemas: av.problemas, avisos: av.avisos, tetos: av.tetos, gerais, erro: '' } };
}
const notasDe = (baixas = {}) => ({
  notas: Object.fromEntries(revisao.IDS.map(id => [id, { nota: baixas[id] ?? 9, motivo: baixas[id] < 9 ? `Motivo de ${id}.` : '', correcao: baixas[id] < 9 ? `Correção de ${id}.` : '' }])),
  resumo: 'Revisão simulada.', pontosFortes: []
});

// ─── 1. Sem servidor: a lista do que corrigir, a medição sem correção possível, a revisão e a primeira dobra ──
{
  const conf = confDe(SEM_FOTO, { avisos: ['Texto pequeno no celular: sobre (p, 13 px).'] });
  const q = revisao.combinar(notasDe({ personalizacao: 8, textos: 8 }), conf);
  const lista = revisao.problemasParaRefazer(q, { ...conf, erros: ['Imagem quebrada.'] });
  const iMed = lista.findIndex(x => x.startsWith('Medição:'));
  check('lista do que corrigir: o erro técnico, as notas da revisão (todas, em qualquer nicho) e só então as medições',
    lista[0] === 'Erro técnico: Imagem quebrada.' && /^Impacto visual \(nota 8\)/.test(lista[1]) && lista.slice(1, iMed).length === 4 && iMed === 5, lista.join(' | '));
  const semFotoTxt = conf.odonto.tetos.find(t => t.tipo === 'sem_foto').motivo;
  check('lista do que corrigir: a medição que a nota já cita (o teto) não se repete; as outras entram',
    !lista.includes(`Medição: ${semFotoTxt}`) && lista.includes('Medição: Texto pequeno no celular: sobre (p, 13 px).'), lista.join(' | '));
  const muitos = revisao.problemasParaRefazer(q, { ...conf, avisos: Array.from({ length: 40 }, (_, i) => `Aviso ${i}.`) });
  check('lista do que corrigir: até 20 itens', muitos.length === 20 && revisao.MAX_PROBLEMAS === 20);

  // Os tetos das medições guardam o tipo do problema
  check('medições: cada teto diz o tipo do problema (trecho sem foto limita impacto e identidade)',
    conf.odonto.tetos.length === 2 && conf.odonto.tetos.every(t => t.tipo === 'sem_foto') && conf.tetos.impacto === 8 && conf.tetos.identidade === 8);
  // Sem correção possível: o trecho sem foto sai do teto e vai para a revisão decidir pelas capturas
  const sc = QO.semTetos(conf, new Set(['sem_foto']));
  const r = revisao.resumoDaConferencia(sc);
  check('sem correção possível: o trecho sem foto deixa de limitar impacto e identidade, sai dos avisos e vai para a revisão',
    (sc.tetos.impacto ?? 10) === 10 && (sc.tetos.identidade ?? 10) === 10 && !sc.avisos.includes(semFotoTxt) && sc.semCorrecao.includes(semFotoTxt) &&
    r.includes(`Medido, sem correção possível com o conteúdo desta empresa (avalie pelas capturas): ${semFotoTxt}`) && /Nenhum teto pelas medições\./.test(r) &&
    sc.avisos.includes('Texto pequeno no celular: sobre (p, 13 px).'), r);
  const q2 = revisao.combinar(notasDe(), sc);
  check('sem correção possível: com 9 da revisão em tudo, o site passa (antes, ficava preso em 8)',
    q2.minima === 9 && !q2.abaixo.length && revisao.combinar(notasDe(), conf).minima === 8);
  const ve = confDe(comVazioEEsticada(SEM_FOTO));
  const ve2 = QO.semTetos(ve, new Set(['sem_foto', 'vazio', 'esticada']));
  check('sem correção possível: espaço vazio e foto esticada continuam limitando (fluidez 7 e identidade 8); só o trecho sem foto sai',
    ve2.tetos.fluidez === 7 && ve2.tetos.identidade === 8 && (ve2.tetos.impacto ?? 10) === 10 && ve2.semCorrecao.length === 1 &&
    ve2.motivosTeto.identidade.length === 1 && /Foto esticada/.test(ve2.motivosTeto.identidade[0]), JSON.stringify({ t: ve2.tetos, m: ve2.motivosTeto }));
  check('sem correção possível: sem nada a tirar (ou sem as medições), a conferência fica a mesma',
    QO.semTetos(conf, new Set(['vazio'])) === conf && QO.semTetos(conf, new Set()) === conf && QO.semTetos(confDe(null), new Set(['sem_foto'])).semCorrecao === undefined);
  const dobra = confDe(SEM_DOBRA);
  const dobra2 = QO.semTetos(dobra, ['dobra']);
  check('sem correção possível: a primeira dobra sem botão deixa de limitar o potencial comercial',
    dobra.tetos.comercial === 8 && (dobra2.tetos.comercial ?? 10) === 10 && dobra2.semCorrecao.length === 1 && QO.SEM_CORRECAO.join() === 'sem_foto,convites,dobra');

  // A revisão: os tetos não descontam de novo, os avisos sem teto só pelas capturas e a régua nova
  check('revisão: os tetos das medições entram sozinhos na nota (sem descontar de novo) e os avisos sem teto só contam se aparecerem nas capturas',
    revisao.SISTEMA.includes('Os tetos das medições já entram sozinhos na nota final') && revisao.SISTEMA.includes('não desconte de novo pelo mesmo problema medido') &&
    revisao.SISTEMA.includes('Os avisos sem teto só contam se o problema aparecer nas capturas') && revisao.SISTEMA.includes('9: nível de agência') && revisao.REGUA === 2);

  // Personalização abaixo de 9: a direção dos sites anteriores mais parecidos (só os do motor novo têm a direção)
  check('personalização: sem sites anteriores do motor novo, nada vai para a melhoria', SEM.paraIAPersonalizacao([{ total: 0.5, dobra: 0.4 }]) === '' && SEM.paraIAPersonalizacao([]) === '');
}

(async () => {
  const ia = require('../src/ia');
  const qa = require('../src/site/qa');
  const volume = require('../src/volume');
  const storage = require('../src/storage');
  const leads = require('../src/leads');
  const previa = require('../src/previa');
  const fotos = require('../src/site/fotos');
  const autosend = require('../src/autosend');

  // IA simulada: a direção criativa (o motor novo), a revisão pela fila de notas e a mensagem. Cada pedido de projeto
  // fica guardado (os problemas, o aviso dos sites parecidos e o projeto anterior)
  const IA = { pedidos: [], mensagens: 0, limite: '' };
  ia.configurada = () => true;
  ia.limiteAtingido = () => IA.limite;
  ia.projetarSite = async (lead) => ({ projeto: pj.conferir(copia(lead.segment === 'pizzaria' ? fx.PROJETO_PIZZARIA : fx.PROJETO_BARBEARIA), lead, { totalFotos: 0 }).projeto, custo: 0 });
  ia.projetarSiteV3 = async (lead, opts = {}) => {
    IA.pedidos.push({ id: lead.id, motivo: opts.motivo, problemas: opts.problemas || [], parecido: opts.parecido || '', anterior: opts.anterior ? copia(opts.anterior) : null });
    const pz = lead.segment === 'pizzaria';
    const base = pz ? JSON.parse(JSON.stringify(fx.PROJETO_PIZZARIA).split('Pizzaria Dom Bastião').join(lead.name))
      : JSON.parse(JSON.stringify(fx.PROJETO_BARBEARIA).split('Barbearia Seu Zeca').join(lead.name));
    const PLANO_BB = [['servicos', 'tabela'], ['equipe', 'lista'], ['agende', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'tipografico'], ['rodape', 'colunas']];
    const PLANO_PZ = [['cardapio', 'lista'], ['como', 'numerado'], ['pedido', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'tipografico'], ['rodape', 'colunas']];
    const j = {
      analise: base.analise,
      criativo: {
        direcao: 'moderna', conceito: 'Corte de bairro', resumo: 'Uma casa de bairro com agenda aberta.', porque: 'Atende de terça a sábado no centro.',
        personalidade: 'direta e gentil', sensacao: 'confiança', modo: 'claro', cor_fundo: '#f7f5f2', cor_texto: '#1b1d1f', cor_marca: '#1f6f78', cor_destaque: '#e0a03a', cor_escura: '#13262a',
        tipografia: '', detalhe: '', elementos: ['geometricas', 'selos'], primeira_dobra: 'dividida', cabecalho: 'barra', barra_celular: 'dupla', titulos: 'numerado',
        botao_forma: 'pilula', botao_preenchimento: 'solido', botao_caixa: 'normal', separador: 'linha', ritmo: 'alternado', respiro: 'medio', grade: 'assimetrica', cantos: 'redondos',
        movimento: 'subir', intensidade: 'media', foto_tratamento: 'natural', foto_enquadramento: 'fechado', secundario: 'whatsapp',
        plano: (pz ? PLANO_PZ : PLANO_BB).map(([secao, desenho]) => ({ secao, desenho, tom: '' })),
        css: ''
      },
      fotos: { capa: 0, foco: 'centro', itens: [] },
      textos: base.textos,
      titulos_secoes: []
    };
    const c = pv3.conferirV3(j, lead, { totalFotos: (opts.fotos || []).length });
    if (c.problemas.length) throw new Error(`conferência: ${c.problemas.join(' ')}`);
    return { projeto: c.projeto, bruto: c.bruto, trocas: c.trocas, custo: 0 };
  };
  // A revisão: cada chamada tira da fila as notas abaixo de 9 (fila vazia: 9 em tudo); a conferência que ela recebeu fica guardada
  const REV = { fila: [], chamadas: [] };
  ia.revisarSite = async (lead, { qa: conf }) => {
    REV.chamadas.push({ id: lead.id, qa: copia(conf) });
    return { json: notasDe(REV.fila.length ? REV.fila.shift() : {}), custo: 0 };
  };
  ia.preparar = async (lead) => { IA.mensagens++; lead.ia = { mensagem: `Mensagem ${IA.mensagens} para ${lead.name}.` }; };
  ia.pronta = (lead) => (lead && lead.ia && lead.ia.mensagem) || null;
  volume.atual = () => ({ persistente: true });

  // Conferência simulada: as capturas de sempre, as medições que o teste escolhe (com os limites de sempre), os avisos e a assinatura
  const QA = { medidas: null, avisos: [], assinatura: null, lancar: false };
  qa.conferir = async (url, opts = {}) => {
    if (QA.lancar) throw new Error('O navegador caiu (teste).');
    fs.mkdirSync(opts.pasta, { recursive: true });
    for (const n of ['celular-topo.jpg', 'computador-topo.jpg', 'computador-parte-1.jpg', 'celular-folha-1.jpg']) fs.writeFileSync(path.join(opts.pasta, n), `jpg:${n}`);
    return confDe(opts.odonto ? copia(QA.medidas || SEM_PROBLEMA) : null, { avisos: QA.avisos, assinatura: QA.assinatura });
  };
  qa.assinaturas = async (lista) => lista.map(x => ({ url: x.url, erro: 'sem navegador (teste)' }));

  require('../server.js');
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${process.env.PREVIA_URL}/api/health`)).ok) break; } catch (e) { /* subindo */ } await pausa(50); }

  const st = storage.read('settings', {});
  Object.assign(st, { senderName: 'Ana', sitesPorDia: 200, aprovarAntes: true });
  storage.save('settings');
  const cfg = () => ({ ...autosend.config(), enabled: true });
  const ligados = [...motor.LIGADOS];
  motor.ligar('barbearia');
  motor.ligar('pizzaria');

  let tel = 0;
  const criar = async (id, nome, { base = fx.BARBEARIA, naFila = true, notas = [], semMotor = false } = {}) => {
    tel++;
    const lead = { ...copia(base), id, name: nome, photos: [], status: 'novo', mobile: naFila, phone: `(43) 98777-${String(1000 + tel)}` };
    leads.all().push(lead);
    REV.fila = copia(notas);
    const ligado = motor.LIGADOS.has(lead.segment);
    if (semMotor) motor.ligar(lead.segment, false);
    try { await previa.preparar(lead, { motivo: 'manual' }); } finally { motor.ligar(lead.segment, ligado); }
    REV.fila = [];
    return lead;
  };
  const historico = (lead) => (lead.previa.historico || []).map(h => `${h.tipo}: ${h.detalhe}`);
  const pedidosDe = (lead) => IA.pedidos.filter(p => p.id === lead.id);
  const revisoesDe = (lead) => REV.chamadas.filter(c => c.id === lead.id);

  // ─── 2. As rodadas ──────────────────────────────────────────────────────────
  // a) Menor nota 8 nas 2 primeiras rodadas e 9 na 3ª: 3 rodadas e publicada
  const r3 = await criar('cn-r3', 'Barbearia Rodada Tres', { notas: [{ personalizacao: 8 }, { personalizacao: 8 }, {}] });
  check('3ª rodada: com 8 nas 2 primeiras e 9 na 3ª, o site fica com 3 rodadas, publicado (com a régua nova)',
    r3.previa.situacao === 'publicada' && r3.previa.qualidade.rodadas === 3 && r3.previa.qualidade.rodada === 3 && r3.previa.qualidade.minima === 9 && r3.previa.qualidade.regua === 2,
    `${r3.previa.situacao} ${JSON.stringify(r3.previa.qualidade && { r: r3.previa.qualidade.rodadas, m: r3.previa.qualidade.minima })}`);
  check('3ª rodada: 2 melhorias da IA (3 projetos no total) e o histórico explica',
    pedidosDe(r3).length === 3 && pedidosDe(r3).slice(1).every(p => p.motivo === 'melhoria') && revisoesDe(r3).length === 3 &&
    historico(r3).some(h => /^rodada_extra: Menor nota 8 \(rodada 2\): mais uma rodada de melhoria e revisão, a partir dela\.$/.test(h)), historico(r3).filter(h => /rodada_extra|nota:/.test(h)).join(' | '));

  // b) Com 7: param as 2 rodadas
  const r7 = await criar('cn-r7', 'Barbearia Rodada Sete', { notas: [{ impacto: 7 }, { impacto: 7 }] });
  check('com 7, param as 2 rodadas (sem a 3ª)',
    r7.previa.situacao === 'abaixo_do_padrao' && r7.previa.qualidade.rodadas === 2 && r7.previa.qualidade.minima === 7 && pedidosDe(r7).length === 2 && !historico(r7).some(h => /^rodada_extra/.test(h)),
    `${r7.previa.qualidade.rodadas} ${pedidosDe(r7).length}`);

  // c) Com o limite de gasto da IA atingido: param as 2 rodadas
  IA.limite = 'Chegou no limite de gasto da IA deste mês (teste).';
  const rl = await criar('cn-rl', 'Barbearia Rodada Limite', { notas: [{ personalizacao: 8 }, { personalizacao: 8 }] });
  IA.limite = '';
  check('com o limite de gasto atingido, param as 2 rodadas (mesmo com 8)',
    rl.previa.qualidade.rodadas === 2 && rl.previa.qualidade.minima === 8 && pedidosDe(rl).length === 2, `${rl.previa.qualidade.rodadas}`);

  // d) A 3ª rodada parte da melhor rodada: a 1ª (8) e não a 2ª (7)
  const rm = await criar('cn-rm', 'Barbearia Rodada Melhor', { notas: [{ personalizacao: 8 }, { impacto: 7 }, { personalizacao: 8 }] });
  const terceiro = pedidosDe(rm)[2];
  check('3ª rodada a partir da melhor: a 1ª (menor nota 8) e não a 2ª (7); a melhoria leva o que a revisão da 1ª pediu',
    rm.previa.qualidade.rodadas === 3 && terceiro && terceiro.problemas.some(p => /^Personalização \(nota 8\): Motivo de personalizacao\./.test(p)) && !terceiro.problemas.some(p => /^Impacto visual/.test(p)) &&
    historico(rm).some(h => /^rodada_extra: Menor nota 8 \(rodada 1\)/.test(h)), terceiro && terceiro.problemas.join(' | '));
  check('a melhor rodada fica (a 1ª ou a 3ª, ambas com 8; nunca a de 7)', rm.previa.qualidade.minima === 8 && rm.previa.qualidade.rodada !== 2, `${rm.previa.qualidade.rodada}`);

  // e) A ordem da lista na barbearia e na pizzaria: as notas antes dos avisos
  QA.avisos = ['Aviso de teste A.', 'Aviso de teste B.'];
  const ob = await criar('cn-ordem-bb', 'Barbearia Ordem', { notas: [{ personalizacao: 8, textos: 7 }, {}] });
  const op = await criar('cn-ordem-pz', 'Pizzaria Ordem', { base: fx.PIZZARIA, notas: [{ personalizacao: 8, textos: 7 }, {}] });
  QA.avisos = [];
  const ordem = (l) => { const p = (pedidosDe(l)[1] || {}).problemas || []; return { p, ok: /^Personalização \(nota 8\)/.test(p[0] || '') && /^Textos \(nota 7\)/.test(p[1] || '') && p[2] === 'Medição: Aviso de teste A.' && p[3] === 'Medição: Aviso de teste B.' }; };
  check('barbearia: o pedido de melhoria leva as notas da revisão antes dos avisos das medições', ordem(ob).ok, ordem(ob).p.join(' | '));
  check('pizzaria: o pedido de melhoria leva as notas da revisão antes dos avisos das medições', ordem(op).ok, ordem(op).p.join(' | '));

  // f) Personalização abaixo de 9: a melhoria recebe a direção dos 2 sites anteriores mais parecidos (motor novo)
  const v1 = await criar('cn-viz-1', 'Barbearia Vizinha Um');
  const v2 = await criar('cn-viz-2', 'Pizzaria Vizinha Dois', { base: fx.PIZZARIA });
  v1.previa.assinatura = sig('bb-editorial');
  v2.previa.assinatura = sig('pz-dividida');
  QA.assinatura = sig('pz-imersiva');
  const pz = await criar('cn-pers', 'Barbearia Personalizada', { notas: [{ personalizacao: 8 }, {}] });
  QA.assinatura = null;
  const pedPers = pedidosDe(pz)[1] || {};
  check('personalização abaixo de 9: a melhoria recebe a direção dos sites anteriores mais parecidos e o pedido de mudar a composição',
    /<sites_parecidos>/.test(pedPers.parecido) && pedPers.parecido.includes(D.resumoCurto(D.criativoDe(v1.previa.projeto))) && pedPers.parecido.includes(D.resumoCurto(D.criativoDe(v2.previa.projeto))) &&
    pedPers.parecido.includes('Mude a composição da primeira dobra e a ordem e o desenho das seções principais'), (pedPers.parecido || '').slice(0, 400));
  const semPers = pedidosDe(r7)[1] || {};
  check('personalização com 9: a melhoria não recebe os sites parecidos', !/<sites_parecidos>/.test(semPers.parecido || ''));
  for (const l of [v1, v2, pz]) delete l.previa.assinatura; // as próximas montagens não comparam com eles

  // ─── 3. A medição sem correção possível, no fluxo ───────────────────────────
  QA.medidas = SEM_FOTO;
  const sf = await criar('cn-sem-foto', 'Barbearia Sem Foto');
  const revSf = revisoesDe(sf)[0];
  check('trecho sem foto sem correção possível: a revisão decide pelas capturas (sem o teto), e com 9 o site é publicado',
    sf.previa.situacao === 'publicada' && revSf && (revSf.qa.tetos.impacto ?? 10) === 10 && (revSf.qa.semCorrecao || []).some(t => /^Trecho sem foto de 3,1 telas no computador/.test(t)) &&
    revisao.resumoDaConferencia(revSf.qa).includes('Medido, sem correção possível com o conteúdo desta empresa'), `${sf.previa.situacao} ${JSON.stringify(revSf && revSf.qa.tetos)}`);
  check('trecho sem foto: o histórico explica e a conferência guardada mostra o que ficou para a revisão',
    historico(sf).some(h => /^estrutura: .*Sem correção possível pela estrutura \(trecho sem foto\): a revisão da IA decide pelas capturas, sem teto de nota\./.test(h)) &&
    (sf.previa.conferencia.semCorrecao || []).length === 1, historico(sf).filter(h => /^estrutura/.test(h)).join(' | '));
  QA.medidas = comVazioEEsticada(SEM_FOTO);
  const ve = await criar('cn-vazio', 'Barbearia Espaco Vazio');
  const nve = ve.previa.qualidade.notas;
  check('espaço vazio e foto esticada continuam limitando (fluidez 7, identidade 8), nas 2 rodadas; o trecho sem foto não',
    ve.previa.situacao === 'abaixo_do_padrao' && nve.fluidez.nota === 7 && nve.identidade.nota === 8 && nve.impacto.nota === 9 && ve.previa.qualidade.rodadas === 2 &&
    revisoesDe(ve).every(r => (r.qa.semCorrecao || []).length === 1 && r.qa.tetos.fluidez === 7), JSON.stringify({ f: nve.fluidez.nota, i: nve.identidade.nota, im: nve.impacto.nota, r: ve.previa.qualidade.rodadas }));
  QA.medidas = SEM_DOBRA;
  const sd = await criar('cn-sem-dobra', 'Barbearia Sem Dobra');
  check('primeira dobra sem botão e sem outra primeira dobra possível (sem fotos): a revisão decide, sem o teto do potencial comercial',
    sd.previa.situacao === 'publicada' && (revisoesDe(sd)[0].qa.tetos.comercial ?? 10) === 10 && historico(sd).some(h => /primeira dobra sem botão/.test(h)), historico(sd).filter(h => /^estrutura/.test(h)).join(' | '));
  QA.medidas = null;

  // ─── 4. A primeira dobra sem botão: a correção troca o desenho da abertura ──
  const A = adaptadorDe('barbearia');
  const dna = D.criativoDe(sf.previa.projeto);
  const prob = { tipo: 'dobra', largura: 360, secao: '', secoes: [], valor: 900, limite: 780, texto: 'Sem botão de agendar na primeira dobra no celular.' };
  const cor = A.correcoes(dna, [prob], {});
  check('correção da primeira dobra: a abertura de agora sai (restrição nova) e o motivo vai para o histórico',
    cor && cor.restricoes.dobra && cor.restricoes.dobra.join() === dna.primeira_dobra && cor.motivos.some(m => m === `primeira dobra ${dna.primeira_dobra} sai (sem botão de agendar na primeira tela no celular)`),
    JSON.stringify(cor));
  check('correção da primeira dobra: pedida de novo, nada muda (null)', A.correcoes(dna, [prob], cor.restricoes) === null);
  const Apz = adaptadorDe('pizzaria');
  const corPz = Apz.correcoes(D.criativoDe(op.previa.projeto), [prob], {});
  check('correção da primeira dobra (pizzaria): o convite é para pedir', corPz && corPz.motivos.some(m => /sem botão de pedir na primeira tela/.test(m)), JSON.stringify(corPz && corPz.motivos));
  const livre = { dobraCabe: () => true, fatos: A.fatos };
  const td = motor.trocarDobra(sf, sf.previa.projeto, [dna.primeira_dobra], livre);
  check('troca da abertura: outra primeira dobra da mesma direção, fora das que saíram, com a direção de hoje refeita',
    td && D.criativoDe(td.projeto).primeira_dobra !== dna.primeira_dobra && td.troca === `primeira dobra: ${dna.primeira_dobra} → ${D.criativoDe(td.projeto).primeira_dobra} (sem botão na primeira dobra)` &&
    td.projeto.direcao.abertura === D.paraDirecao(D.criativoDe(td.projeto), 'barbearia', { capa: sf.previa.projeto.direcao.capa }).abertura, td && td.troca);
  check('troca da abertura: sem a de agora entre as que saíram, ou sem outra que caiba nas fotos, nada muda',
    motor.trocarDobra(sf, sf.previa.projeto, [], livre) === null && motor.trocarDobra(sf, sf.previa.projeto, ['outra'], livre) === null &&
    motor.trocarDobra(sf, sf.previa.projeto, [dna.primeira_dobra], { dobraCabe: (v) => v === dna.primeira_dobra, fatos: A.fatos }) === null);
  const original = A.dobraCabe;
  A.dobraCabe = () => true;
  let est;
  try { est = motor.estruturar(sf, sf.previa.projeto, { restricoes: cor.restricoes }); } finally { A.dobraCabe = original; }
  check('na estrutura (a correção automática e a melhoria): a primeira dobra que saiu é trocada e o registro diz por quê',
    D.criativoDe(est.projeto).primeira_dobra !== dna.primeira_dobra && /\(sem botão na primeira dobra\)/.test(est.evento[1]), est.evento[1]);

  // ─── 5. O robô refaz os sites do motor novo que ficaram com 8 ───────────────
  const OITO = [{ personalizacao: 8 }, { personalizacao: 8 }, { personalizacao: 8 }];
  const antigo = (l) => { delete l.previa.qualidade.regua; return l; }; // revisado antes da régua de hoje
  const n8 = antigo(await criar('cn-n8', 'Barbearia Oito A', { notas: OITO }));
  const n8b = antigo(await criar('cn-n8b', 'Barbearia Oito B', { naFila: false, notas: OITO }));
  const r2 = await criar('cn-regua2', 'Barbearia Regua Nova', { notas: OITO });
  const s7 = antigo(await criar('cn-sete', 'Barbearia Sete', { notas: [{ impacto: 7 }, { impacto: 7 }] }));
  const pub = antigo(await criar('cn-publicada', 'Barbearia Publicada'));
  const aprov = antigo(await criar('cn-aprovada', 'Barbearia Oito Aprovada', { notas: OITO }));
  aprov.aprovacao = { em: new Date().toISOString(), mensagem: 'x', versaoSite: aprov.previa.versaoSite };
  const env = antigo(await criar('cn-enviada', 'Barbearia Oito Enviada', { notas: OITO }));
  env.contactedAt = new Date().toISOString();
  const edit = antigo(await criar('cn-editada', 'Barbearia Oito Editada', { notas: OITO }));
  edit.ia = { mensagem: 'Mensagem que você editou.', editada: true };
  const foi = antigo(await criar('cn-foi-padrao', 'Barbearia Oito Padrao', { notas: OITO }));
  foi.previa.foiPadrao = true;
  const legado = await criar('cn-legado', 'Barbearia Oito Legado', { notas: OITO, semMotor: true });
  delete legado.previa.qualidade.regua;
  legado.refazerCriativo = { tentadoEm: new Date(Date.now() - 26 * 3600000).toISOString(), resultado: 'mantido', motivo: 'teste' }; // o motor novo já tentou
  storage.save('leads');
  check('montagem de teste: os sites com 8 do motor novo, abaixo do padrão, e o de antes do motor sem a direção criativa',
    [n8, n8b, aprov, env, edit, foi].every(l => l.previa.situacao === 'abaixo_do_padrao' && l.previa.qualidade.minima === 8 && D.criativoDe(l.previa.projeto)) &&
    legado.previa.qualidade.minima === 8 && !D.criativoDe(legado.previa.projeto) && s7.previa.qualidade.minima === 7 && pub.previa.situacao === 'publicada',
    [n8, n8b, aprov, env, edit, foi, legado, s7, pub].map(l => `${l.id} ${l.previa.situacao} ${l.previa.qualidade.minima} ${Boolean(D.criativoDe(l.previa.projeto))}`).join(' | '));
  check('quem espera a correção nova: os sites do motor novo com 8, revisados antes da régua de hoje (na fila ou só em Aprovar)',
    previa.esperaNota(n8) && previa.esperaNota(n8b));
  const fora = [r2, s7, pub, aprov, env, edit, foi, legado];
  check('não esperam: o revisado com a régua de hoje, o de 7, o publicado, o aprovado, o enviado, o de mensagem editada, o que foi padrão e o de antes do motor novo',
    fora.every(l => !previa.esperaNota(l)), fora.filter(l => previa.esperaNota(l)).map(l => l.id).join(', '));
  const pm = previa.painelMotor();
  check('aba Aprovar: quantos sites com 8 esperam a correção nova', pm && pm.nota === 2 && pm.esperando === 0, JSON.stringify(pm));

  // A cota do dia é a mesma do motor novo: as duas marcas contam
  const cota = (n) => { st.sitesPorDia = n; storage.save('settings'); return previa.refazerPorDia(); };
  cota(4);
  pub.refazerCriativo = { tentadoEm: new Date().toISOString(), resultado: 'refeito' };
  s7.refazerNota = { tentadoEm: new Date().toISOString(), resultado: 'mantido', motivo: 'teste' };
  check('a cota do dia é dividida: o motor novo e a correção nova somam (2 de 2: o robô não pega o próximo com 8)',
    previa.refeitosHoje() === 2 && previa.proximaNota(autosend.queue(cfg())) === null && previa.esperaNota(n8), `${previa.refeitosHoje()} de ${previa.refazerPorDia()}`);
  delete pub.refazerCriativo;
  delete s7.refazerNota;
  cota(200);
  check('com a cota livre, o próximo é o da fila', (previa.proximaNota(autosend.queue(cfg())) || {}).id === n8.id);

  // a) A versão nova ficou melhor (9 em tudo): fica, com a régua de hoje
  const marcador = (l) => path.join(fotos.pastaDaPrevia(l.previa.slug), 'marcador.txt');
  fs.writeFileSync(marcador(n8), 'site anterior');
  const slug8 = n8.previa.slug;
  const versao8 = n8.previa.versaoSite;
  REV.fila = [{}];
  await previa.refazerComNota(n8);
  check('refeito e melhor (9 em tudo): fica o novo, com o mesmo link, a régua de hoje e o histórico (a cópia some)',
    n8.previa.slug === slug8 && n8.previa.versaoSite === versao8 + 1 && n8.previa.situacao === 'publicada' && n8.previa.qualidade.regua === 2 &&
    n8.refazerNota && n8.refazerNota.resultado === 'refeito' && historico(n8).some(h => /^nota_nova: Refeito com a correção nova/.test(h)) &&
    !fs.existsSync(path.join(storage.DATA_DIR, 'copias-nota', slug8)) && !previa.esperaNota(n8) && previa.refeitosHoje() === 1,
    `${n8.previa.situacao} ${JSON.stringify(n8.refazerNota)}`);

  // b) A versão nova não ficou melhor: o site anterior volta (a prévia, a mensagem e os arquivos)
  fs.writeFileSync(marcador(n8b), 'anterior de cn-n8b');
  const antesB = copia(n8b.previa);
  const iaB = copia(n8b.ia);
  REV.fila = [{ personalizacao: 8, textos: 8 }, { personalizacao: 8, textos: 8 }, { personalizacao: 8, textos: 8 }];
  await previa.refazerComNota(n8b);
  REV.fila = [];
  check('refeito e não melhor (8 de novo, com média menor): o site anterior volta, com a mensagem e os arquivos, e o histórico explica',
    semHistorico(n8b.previa) === semHistorico(antesB) && JSON.stringify(n8b.ia) === JSON.stringify(iaB) && fs.readFileSync(marcador(n8b), 'utf8') === 'anterior de cn-n8b' &&
    n8b.refazerNota && n8b.refazerNota.resultado === 'mantido' && /^o site novo não ficou melhor: menor nota 8 e média 8,8, contra 8 e 8,9 do anterior$/.test(n8b.refazerNota.motivo) &&
    historico(n8b).some(h => /^nota_nova: Não deu para refazer com a correção nova \(o site novo não ficou melhor: .+\); o site anterior continua\.$/.test(h)) &&
    !fs.existsSync(path.join(storage.DATA_DIR, 'copias-nota', n8b.previa.slug)) && !previa.esperaNota(n8b),
    `${JSON.stringify(n8b.refazerNota)} ${historico(n8b).slice(-1)}`);
  const pior = { situacao: 'abaixo_do_padrao', qualidade: { minima: 8, media: 8.8 } };
  check('melhor que o anterior: 9 em tudo, ou menor nota maior, ou a mesma menor nota com média maior',
    previa.melhorQue({ situacao: 'publicada', qualidade: { minima: 9, media: 9.1 } }, pior) === '' && previa.melhorQue({ situacao: 'abaixo_do_padrao', qualidade: { minima: 8, media: 8.9 } }, pior) === '' &&
    /não ficou melhor/.test(previa.melhorQue({ situacao: 'abaixo_do_padrao', qualidade: { minima: 8, media: 8.8 } }, pior)) &&
    /não ficou melhor/.test(previa.melhorQue({ situacao: 'abaixo_do_padrao', qualidade: { minima: 7, media: 9.5 } }, pior)));

  // c) No robô: depois do motor novo, um por vez e dentro da cota
  const n8c = antigo(await criar('cn-n8c', 'Barbearia Oito C', { notas: OITO }));
  delete legado.refazerCriativo; // agora o motor novo também tem um para refazer: ele vem primeiro
  storage.save('leads');
  check('no robô: o site de antes do motor novo vem antes do site com 8', previa.esperaMotorNovo(legado) && previa.esperaNota(n8c));
  autosend.prepararAFrente(cfg());
  const primeiroMotor = previa.montando(legado) && !previa.montando(n8c);
  for (let i = 0; i < 400 && (previa.montando(legado) || (legado.refazerCriativo && legado.refazerCriativo.copia)); i++) await pausa(25);
  REV.fila = [{}];
  autosend.prepararAFrente(cfg());
  const depoisNota = previa.montando(n8c) || Boolean(n8c.refazerNota);
  for (let i = 0; i < 400 && (previa.montando(n8c) || (n8c.refazerNota && n8c.refazerNota.copia)); i++) await pausa(25);
  check('no robô: primeiro o motor novo, depois o site com 8 (refeito e melhor), e a cota conta os dois',
    primeiroMotor && depoisNota && legado.refazerCriativo && legado.refazerCriativo.resultado === 'refeito' && n8c.refazerNota && n8c.refazerNota.resultado === 'refeito' &&
    n8c.previa.situacao === 'publicada' && previa.refeitosHoje() === 4,
    `${primeiroMotor} ${depoisNota} ${JSON.stringify(legado.refazerCriativo)} ${JSON.stringify(n8c.refazerNota)} ${previa.refeitosHoje()}`);

  // d) Reinício no meio da correção nova: o site anterior volta
  const meio = antigo(await criar('cn-reinicio', 'Barbearia Oito Reinicio', { notas: OITO }));
  fs.writeFileSync(marcador(meio), 'anterior de cn-reinicio');
  const antesMeio = copia(meio.previa);
  const iaMeio = copia(meio.ia);
  fs.cpSync(fotos.pastaDaPrevia(meio.previa.slug), path.join(storage.DATA_DIR, 'copias-nota', meio.previa.slug), { recursive: true });
  meio.refazerNota = { inicio: new Date().toISOString(), copia: { previa: copia(meio.previa), ia: copia(meio.ia) } };
  meio.previa = { ...copia(meio.previa), situacao: 'montando', versaoSite: meio.previa.versaoSite + 1 };
  meio.ia = { mensagem: 'Mensagem nova pela metade.' };
  meio.montagem = { inicio: new Date().toISOString(), motivo: 'nota' };
  fs.writeFileSync(marcador(meio), 'site novo pela metade');
  previa.iniciar();
  check('reinício no meio da correção nova: o site anterior volta (a prévia, a mensagem e os arquivos) e não tenta de novo',
    semHistorico(meio.previa) === semHistorico(antesMeio) && JSON.stringify(meio.ia) === JSON.stringify(iaMeio) && fs.readFileSync(marcador(meio), 'utf8') === 'anterior de cn-reinicio' &&
    !meio.montagem && !meio.previaFalha && meio.refazerNota.resultado === 'mantido' && /reiniciou/.test(meio.refazerNota.motivo) && !previa.esperaNota(meio),
    JSON.stringify(meio.refazerNota));

  // A página inteira que a revisão da IA vê: o mapa do Google não carrega na conferência (só o próprio sistema), e o
  // mapa aberto pelo teste aparecia em branco nela. Em cada largura, as capturas da página inteira vêm antes do teste
  // do mapa (o teste continua, depois delas)
  {
    const codigo = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'qa.js'), 'utf8');
    const antesDoMapa = (captura, mapa) => { const c = codigo.indexOf(captura); const m = codigo.indexOf(mapa); return c > 0 && m > 0 && c < m; };
    check('conferência: a página inteira é capturada antes do teste que abre o mapa (360, 390 e 1440 px)',
      antesDoMapa("folha(page, 'celular-pagina.jpg'", "tentar('mapa', () => testeMapa(page));") &&
      antesDoMapa("capturasOdonto(page, paginaEmFolhas)", "tentar('mapa', () => testeMapa(page));") &&
      antesDoMapa("folha(page, 'celular-390-pagina.jpg'", "tentar('mapa', () => testeMapa(page), { largura: 390 })") &&
      antesDoMapa("folha(page, 'computador-pagina.jpg'", "tentar('mapa', () => testeMapa(page), { largura: 1440 })"));
  }

  for (const n of ['odontologia', 'barbearia', 'pizzaria']) motor.ligar(n, ligados.includes(n));
  console.log(`\n${ok} ok, ${falhas} falhas`);
  storage.flush();
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
