/**
 * Testes do envio automático só com site 100% (src/autosend.js e src/previa.js), sem internet e sem IA: a IA, o
 * avaliador, o corretor, a conferência no navegador e o WhatsApp são simulados; o servidor roda aqui mesmo, para a
 * publicação abrir o link de verdade. O robô só anda quando o teste chama (prepararAFrente e tick):
 * - a reserva à frente só conta os sites que vão sair: 5 abaixo do padrão não travam o robô (nos 2 modos);
 * - com a metodologia nova, só sai sozinho o site "Aprovado" com a avaliação nova confirmada: a nota antiga "Aprovado"
 *   não sai depois de o ciclo do robô falhar, nem com a cota zerada;
 * - a sua aprovação vale para a nota que você viu: o site avaliado de novo (a mesma página) com nota abaixo de 9 não sai
 *   com a aprovação de antes (a ficha avisa); aprovado de novo, vendo a nota, sai; no padrão, a aprovação continua;
 * - a segunda chance: quem entra e quem fica de fora, o limite do dia, a cota, as lições e a direção anterior fora da
 *   lista, o melhor para enviar (um "Aprovado" com média menor ganha do anterior parecido demais), o reinício no meio e o
 *   separado depois;
 * - os separados: não ocupam vaga, não são refeitos quando vencem e a marca sai com o seu clique;
 * - o link que falhou: conferido de novo, sem IA, 1 vez por hora;
 * - as montagens que pararam: créditos (depois de religar), limite (quando libera), outro erro (depois de 1 hora, uma
 *   vez), interrompida (até 2 vezes) e o "Reprovado" sem nota porque parou no meio, montado de novo;
 * - as fotos do Google do dia no fim: o site com elas espera e o sem elas sai;
 * - o freio de qualidade: conta só os sites novos, o envio continua e Continuar libera;
 * - o relatório da qualidade (as contas, os critérios, os exemplos, o custo e o texto) e as rotas.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORTA = 7700 + Math.floor(Math.random() * 200);
process.env.NODE_ENV = 'test';
process.env.WHATSAPP_FAKE = '1';
process.env.AUTOSEND_FAST = '1';
process.env.ANTHROPIC_API_KEY = '';
process.env.ADMIN_PASSWORD = 'senha-de-teste';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'robo-automatico-'));
process.env.PORT = String(PORTA);
process.env.PREVIA_URL = `http://127.0.0.1:${PORTA}`;
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const revisao = require('../src/site/revisao');
const AV = require('../src/site/avaliacao');
const pv3 = require('../src/site/criativo/prompt');
const motor = require('../src/site/criativo/motor');
const D = require('../src/site/criativo/dna');
const pj = require('../src/site/projeto');
const relatorio = require('../src/site/relatorio');
const fx = require('./fixtures/sites');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const BASE = process.env.PREVIA_URL;
const HORA = 3600000;

// ─── A conferência simulada (a conferência nova: 5 larguras, testes, seções, textos, demonstração e uso) ────────────
const TOPO = ['celular-topo.jpg', 'celular-390-topo.jpg', 'celular-430-topo.jpg', 'tablet-topo.jpg', 'computador-topo.jpg'];
const OUTRAS = ['celular-390-pagina.jpg', 'computador-pagina.jpg', 'secao-390-1.jpg', 'secao-1440-1.jpg', 'estado-menu.jpg'];
const TESTES = [
  { nome: 'menu', largura: 390, essencial: true, ok: true },
  { nome: 'agendamento online', largura: 390, essencial: true, ok: true },
  { nome: 'agendamento online', largura: 1440, essencial: true, ok: true }
];
function confNova(pasta) {
  fs.mkdirSync(pasta, { recursive: true });
  for (const n of [...TOPO, ...OUTRAS]) fs.writeFileSync(path.join(pasta, n), `jpg:${n}`);
  return {
    disponivel: true, ok: true, erros: [], avisos: [], tetos: {}, motivosTeto: {}, interacoes: {}, duracaoMs: 1,
    medidas: Object.fromEntries([360, 390, 430, 768, 1440].map(w => [w, { rolagemLateral: false, fora: [], cortados: [], sobrepostos: [], pequenos: [], invisiveis: 0, quebradas: [], altura: 3000, pesoKb: 700, lcpMs: 1200, cls: 0.01 }])),
    capturas: [...TOPO, ...OUTRAS], telas: [360, 390, 430, 768, 1440], testes: copia(TESTES),
    secoes: [{ id: 'servicos', c: 'oferta:tabela', titulo: 'Serviços', celular: 'secao-390-1.jpg', computador: 'secao-1440-1.jpg' }],
    demonstracao: { ok: true, falta: [] },
    textos: { suspeitos: [], nome: 2, cidade: 1, repetidas: [], genericas: [], longos: [], secoes: [{ id: 'servicos', c: 'oferta:tabela', titulo: 'Serviços', texto: 'Corte, barba e sobrancelha.' }] },
    uso: { desempenho: { nota: 10, motivos: [], nivel: 'excelente' }, carregamento: { lcpMs: 1500, cls: 0.01, tbtMs: 40, pesoKb: 800, grandes: [] } },
    escondidos: []
  };
}

/** A resposta do avaliador: 10 em tudo, menos o que o teste pede (com o problema e onde, abaixo de 9). */
function avaliacaoJson(spec = {}) {
  return {
    notas: Object.fromEntries(AV.DA_IA.map(id => {
      const nota = spec[id] ?? 10;
      return [id, { nota, justificativa: `Justificativa de ${id}.`, evidencias: ['C2 primeira tela no celular', 'M1'], problema: nota < 9 ? `Problema de ${id}.` : '', onde: nota < 9 ? 'primeira tela' : '', comparacao: '' }];
    })),
    resumo: 'Avaliação simulada.', pontosFortes: ['A abertura.'], reescrever: [], inventado: []
  };
}

(async () => {
  const ia = require('../src/ia');
  const qa = require('../src/site/qa');
  const volume = require('../src/volume');
  const storage = require('../src/storage');
  const leads = require('../src/leads');
  const previa = require('../src/previa');
  const autosend = require('../src/autosend');
  const whatsapp = require('../src/whatsapp');
  const fotosGoogle = require('../src/fotos-google');

  // ─── IA simulada ────────────────────────────────────────────────────────────
  const IA = { limite: '', mensagens: 0 };
  ia.configurada = () => true;
  ia.limiteAtingido = () => IA.limite;
  // O projeto da IA: segue a lista curta (fica na direção "moderna" enquanto ela é permitida) e guarda o que recebeu
  const PROJ = [];
  const FALHA = new Map(); // empresa → { tipo, msg }: o próximo projeto dela falha assim
  ia.projetarSiteV3 = async (lead, opts = {}) => {
    const curta = (opts.contexto && opts.contexto.curta) || { lista: [], permitidas: [] };
    if (FALHA.has(lead.id)) {
      const f = FALHA.get(lead.id);
      FALHA.delete(lead.id);
      throw Object.assign(new Error(f.msg), { tipo: f.tipo });
    }
    const direcao = curta.permitidas.includes('moderna') ? 'moderna' : ((curta.lista[0] || {}).id || curta.permitidas[0]);
    PROJ.push({
      id: lead.id, direcao, licoes: opts.licoes || null, permitidas: [...curta.permitidas], lista: curta.lista.map(x => x.id),
      texto: pv3.pedidoV3(lead, { fotos: opts.fotos || [], curta, recentes: [], semImagens: true, licoes: opts.licoes || null })
    });
    const base = JSON.parse(JSON.stringify(fx.PROJETO_BARBEARIA).split('Barbearia Seu Zeca').join(lead.name));
    const PLANO = [['servicos', 'tabela'], ['equipe', 'lista'], ['agende', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'tipografico'], ['rodape', 'colunas']];
    const j = {
      analise: base.analise,
      criativo: {
        direcao, conceito: 'Corte de bairro', resumo: 'Uma casa de bairro com agenda aberta.', porque: 'Atende de terça a sábado no centro.',
        personalidade: 'direta e gentil', sensacao: 'confiança', modo: 'claro', cor_fundo: '#f7f5f2', cor_texto: '#1b1d1f', cor_marca: '#1f6f78', cor_destaque: '#e0a03a', cor_escura: '#13262a',
        tipografia: '', detalhe: '', elementos: ['geometricas', 'selos'], primeira_dobra: 'dividida', cabecalho: 'barra', barra_celular: 'dupla', titulos: 'numerado',
        botao_forma: 'pilula', botao_preenchimento: 'solido', botao_caixa: 'normal', separador: 'linha', ritmo: 'alternado', respiro: 'medio', grade: 'assimetrica', cantos: 'redondos',
        movimento: 'subir', intensidade: 'media', foto_tratamento: 'natural', foto_enquadramento: 'fechado', secundario: 'whatsapp',
        plano: PLANO.map(([secao, desenho]) => ({ secao, desenho, tom: '' })), css: ''
      },
      fotos: { capa: 0, foco: 'centro', itens: [] }, textos: base.textos, titulos_secoes: []
    };
    const c = pv3.conferirV3(j, lead, { totalFotos: (opts.fotos || []).length });
    if (c.problemas.length) throw new Error(`conferência: ${c.problemas.join(' ')}`);
    return { projeto: c.projeto, bruto: c.bruto, trocas: c.trocas, custo: 0.3 };
  };
  // O motor de antes (os sites sem a direção criativa) e a revisão de antes (a nota de cada empresa; 10 sem pedido)
  ia.projetarSite = async (lead) => ({ projeto: pj.conferir(copia(fx.PROJETO_BARBEARIA), lead, { totalFotos: 0 }).projeto, custo: 0 });
  const REV = { nota: new Map() };
  ia.revisarSite = async (lead) => {
    const nota = REV.nota.get(lead.id) ?? 10;
    return { json: { notas: Object.fromEntries(revisao.IDS.map(id => [id, { nota, motivo: '', correcao: '' }])), resumo: 'Revisão de antes.', pontosFortes: [] }, custo: 0 };
  };
  ia.preparar = async (lead) => { IA.mensagens++; lead.ia = { mensagem: `Mensagem ${IA.mensagens} para ${lead.name}: ${previa.urlDe(lead) || ''}` }; };
  ia.pronta = (lead) => (lead && lead.ia && lead.ia.mensagem) || null;
  // O avaliador e o corretor: cada chamada tira da fila da empresa (fila vazia: 10 em tudo; sem operação)
  const AVQ = { fila: new Map(), chamadas: [] };
  ia.avaliarSite = async (lead, { conf, pasta, vizinhos = [], historico = null, padrao = null } = {}) => {
    const p = AV.pedido(lead, conf, pasta, { vizinhos, historico, padrao });
    AVQ.chamadas.push(lead.id);
    const lista = AVQ.fila.get(lead.id) || [];
    const spec = lista.length ? lista.shift() : {};
    return { json: avaliacaoJson(spec), custo: 0.3, rotulos: p.rotulos, validos: p.validos };
  };
  const COQ = { fila: new Map(), chamadas: [] };
  ia.corrigirSite = async (lead) => {
    COQ.chamadas.push(lead.id);
    const lista = COQ.fila.get(lead.id) || [];
    const ops = lista.length ? lista.shift() : [];
    return {
      json: { plano: [{ criterio: 'impacto', causa: 'Causa simulada.', acao: 'Ação simulada.' }], operacoes: ops.map(([campo, valor]) => ({ tipo: 'celular', alvo: '', campo, valor, criterio: 'mobile', motivo: 'teste' })), resumo: 'Correção simulada.' },
      custo: 0.2
    };
  };
  volume.atual = () => ({ persistente: true });
  qa.disponivel = () => true;
  qa.conferir = async (url, opts = {}) => confNova(opts.pasta);
  qa.assinaturas = async (lista) => lista.map(x => ({ url: x.url, erro: 'sem navegador (teste)' }));
  autosend.start = () => {}; // o robô anda só quando o teste chama

  require('../server.js');
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { /* subindo */ } await pausa(50); }

  const ajustar = (o) => { Object.assign(storage.read('settings', {}), o); storage.save('settings'); };
  ajustar({ senderName: 'Ana', sitesPorDia: 200, aprovarAntes: true, metodologiaNova: false, rodadasQualidade: 1, refazerPorDia: 50, googleFotosPorDia: 1000 });
  autosend.saveConfig({ start: '00:00', end: '23:59', days: [0, 1, 2, 3, 4, 5, 6], hourlyLimit: 60, dailyLimit: 30 });
  const cfg = () => ({ ...autosend.config(), enabled: true });
  motor.ligar('barbearia');
  await whatsapp.start();
  whatsapp.fake.pair();

  // As rotas (com login)
  const cookies = new Map();
  const pedir = async (metodo, url, corpo) => {
    const hd = { Origin: BASE };
    if (cookies.size) hd.Cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    if (corpo !== undefined) hd['Content-Type'] = 'application/json';
    const res = await fetch(BASE + url, { method: metodo, headers: hd, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    for (const sc of res.headers.getSetCookie()) { const [par] = sc.split(';'); const i = par.indexOf('='); cookies.set(par.slice(0, i).trim(), par.slice(i + 1).trim()); }
    let dados = null;
    try { dados = await res.json(); } catch (x) { /* sem corpo */ }
    return { status: res.status, dados };
  };
  await pedir('POST', '/api/login', { password: 'senha-de-teste' });

  let tel = 0;
  const novaEmpresa = (id, nome) => {
    tel++;
    const lead = { ...copia(fx.BARBEARIA), id, name: nome, photos: [], status: 'novo', mobile: true, phone: `(43) 98777-${String(1000 + tel)}` };
    leads.all().push(lead);
    storage.save('leads');
    return lead;
  };
  // Uma montagem abaixo do padrão com a metodologia nova (1 rodada): impacto 7 na avaliação e de novo depois da correção
  const abaixo = (lead, vezes = 1) => {
    const av = AVQ.fila.get(lead.id) || [];
    const co = COQ.fila.get(lead.id) || [];
    for (let i = 0; i < vezes; i++) { av.push({ impacto: 7 }, { impacto: 7 }); co.push([['titulo', 'maior']]); }
    AVQ.fila.set(lead.id, av);
    COQ.fila.set(lead.id, co);
  };
  const avaliar = (lead, specs) => AVQ.fila.set(lead.id, [...(AVQ.fila.get(lead.id) || []), ...copia(specs)]);
  const ocioso = () => !leads.all().some(l => previa.montando(l));
  const esperar = async (cond, ms = 30000) => { const fim = Date.now() + ms; while (Date.now() < fim) { if (await cond()) return true; await pausa(20); } return false; };
  /** Um passo do robô: prepara à frente e espera a montagem que ele começou terminar. */
  const passo = async (c = cfg(), now = Date.now()) => { autosend.prepararAFrente(c, now); await pausa(15); await esperar(ocioso); await pausa(15); };
  const retrato = () => JSON.stringify(leads.all().map(l => [l.id, l.previa && l.previa.criadaEm, Boolean(l.separado), Boolean(l.ia && l.ia.mensagem), JSON.stringify(l.segundaChance || null), Boolean(l.previaFalha)]));
  /** O robô anda sozinho até parar (2 passos seguidos sem mudança). */
  const rodar = async (max = 60) => { let parado = 0; for (let i = 0; i < max && parado < 2; i++) { const a = retrato(); await passo(); parado = retrato() === a ? parado + 1 : 0; } };
  const tirarDaFila = (lista) => { for (const l of lista) l.autoSkip = true; storage.save('leads'); };
  const enviados = () => whatsapp.fake.sent.map(m => m.phone);
  const digitos = (l) => l.phone; // o WhatsApp simulado guarda o número como está na empresa
  const ligar = () => autosend.saveConfig({ enabled: true });
  const desligar = () => autosend.saveConfig({ enabled: false });
  const log = () => storage.read('qualidade-log', []);
  const direcaoDe = (l) => (D.criativoDe(l.previa.projeto) || {}).direcao;

  // ─── 1. A reserva à frente só conta os sites que vão sair ─────────────────
  // 11 empresas sem site; as 5 primeiras ficam abaixo do padrão (9 em tudo na revisão de antes: média 9, sem a 9,5)
  const ra = [];
  for (let i = 1; i <= 11; i++) ra.push(novaEmpresa(`ra-${i}`, `Barbearia Reserva ${i}`));
  for (const l of ra.slice(0, 5)) REV.nota.set(l.id, 9);
  await rodar();
  const ap1 = autosend.painelAprovar();
  check('reserva: as 5 abaixo do padrão foram separadas (não ocupam vaga) e o robô seguiu montando as próximas',
    ra.slice(0, 5).every(l => previa.statusMontado(l) === 'revisao_manual' && previa.separado(l)) && ra.slice(5, 10).every(l => previa.noPadrao(l) && !previa.separado(l)),
    JSON.stringify(ra.map(l => [l.id, l.previa && previa.statusMontado(l), Boolean(l.separado)])));
  check('reserva: com "Aprovar antes", para com 5 sites no padrão à frente (a 11ª empresa fica sem site)',
    !ra[10].previa && ap1.aFrente === 5 && ap1.prontosAFrente === 5 && ra.filter(l => autosend.contaAFrente(l)).length === 5,
    JSON.stringify({ aFrente: ap1.aFrente, prontos: ap1.prontosAFrente, sem: !ra[10].previa }));
  check('Aprovar: os separados na lista própria (fora de "esperando a sua aprovação"), com o motivo',
    ap1.separados.length === 5 && ap1.aguardando.length === 5 && ap1.aguardando.every(x => !x.separado) && ap1.separados.every(x => x.separado && x.previa.robo && x.previa.robo.separado &&
      /Não chegou ao padrão/.test(x.previa.robo.separado.motivo)), JSON.stringify({ sep: ap1.separados.map(x => x.id), ag: ap1.aguardando.map(x => x.id) }));
  check('separado: o histórico conta por quê', ra[0].previa.historico.some(h => h.tipo === 'separado' && /O robô não envia este site/.test(h.detalhe)));
  ligar();
  let st = autosend.describe();
  check('situação: 5 esperam a sua aprovação e 5 ficaram separados (o robô não envia)', st.state === 'aguardando_aprovacao' &&
    /5 empresas esperam a sua aprovação/.test(st.message) && /5 sites não chegaram ao padrão e ficaram separados/.test(st.message), JSON.stringify(st));
  desligar();

  // Sem "Aprovar antes": a reserva é o máximo por dia do envio (de 5 a 30)
  ajustar({ aprovarAntes: false });
  autosend.saveConfig({ dailyLimit: 7 });
  ra.push(novaEmpresa('ra-12', 'Barbearia Reserva 12'), novaEmpresa('ra-13', 'Barbearia Reserva 13'));
  await rodar();
  check('reserva: sem "Aprovar antes", o robô deixa prontos à frente o máximo por dia do envio (7) e para',
    autosend.aFrente(cfg()) === 7 && ra[10].previa && ra[11].previa && !ra[12].previa && ra.filter(l => autosend.contaAFrente(l)).length === 7,
    JSON.stringify({ aFrente: autosend.aFrente(cfg()), prontos: ra.filter(l => autosend.contaAFrente(l)).map(l => l.id) }));
  check('reserva: o máximo vai de 5 a 30', autosend.aFrente({ dailyLimit: 2 }) === 5 && autosend.aFrente({ dailyLimit: 200 }) === 30 && autosend.LIMITS.A_FRENTE_MAX === 30);
  ligar();
  await autosend.tick();
  check('envio sozinho: sai o primeiro site no padrão da fila; os separados nunca', enviados().length === 1 && enviados()[0] === digitos(ra[5]) &&
    !ra.slice(0, 5).some(l => enviados().includes(digitos(l))), JSON.stringify(enviados()));
  desligar();
  autosend.saveConfig({ dailyLimit: 30 });

  // ─── 2. Metodologia nova: só sai sozinho o site com a avaliação nova confirmada ──
  ajustar({ metodologiaNova: true });
  const velho = ra[6]; // "Aprovado" pela revisão de antes
  check('metodologia nova: o "Aprovado" pela nota antiga espera o ciclo do robô e não sai sozinho (nem ocupa vaga)',
    previa.statusMontado(velho) === 'aprovado' && previa.esperaQualidade(velho) && !previa.noPadrao(velho) && !autosend.podeEnviar(velho) && !autosend.contaAFrente(velho));
  velho.qualidadeRobo = { tentadoEm: new Date().toISOString(), resultado: 'erro', motivo: 'teste' };
  check('metodologia nova: depois de o ciclo do robô falhar, a nota antiga "Aprovado" continua sem sair sozinha',
    !previa.esperaQualidade(velho) && !previa.saiSozinho(velho) && !autosend.podeEnviar(velho));
  ajustar({ sitesPorDia: 1 }); // a cota de correções por dia fica em 0 (metade de 1)
  check('metodologia nova: com a cota zerada (as esperas desligadas), a nota antiga "Aprovado" também não sai sozinha',
    previa.refazerPorDia() === 0 && !previa.esperaQualidade(ra[7]) && !autosend.podeEnviar(ra[7]) && !autosend.contaAFrente(ra[7]), String(previa.refazerPorDia()));
  ajustar({ sitesPorDia: 200 });
  tirarDaFila(ra);
  const m1 = novaEmpresa('mn-1', 'Barbearia Confirmada');
  await previa.prepararPeloRobo(m1);
  check('metodologia nova: o site avaliado e confirmado ("Aprovado") sai sozinho e ocupa vaga',
    m1.previa.qualidade.metodo === 'avaliador' && m1.previa.qualidade.confirmada && previa.noPadrao(m1) && autosend.podeEnviar(m1) && autosend.contaAFrente(m1),
    JSON.stringify({ st: previa.statusMontado(m1), q: m1.previa.qualidade.metodo }));
  ajustar({ aprovarAntes: true });
  check('com "Aprovar antes": o site no padrão espera você (ocupa a vaga), e aprovado sai', !autosend.podeEnviar(m1) && autosend.contaAFrente(m1) &&
    (previa.aprovar(m1), autosend.podeEnviar(m1)));
  // A aprovação vale para a nota que você viu: o site aprovado no padrão e avaliado de novo (a mesma página, outra nota:
  // a reavaliação, o ciclo que só avalia) com um critério 8 não sai; aprovado de novo (você viu o 8), sai; avaliado de
  // novo outra vez, a aprovação deixa de valer de novo. No padrão, a aprovação continua valendo
  const qPadrao = copia(m1.previa.qualidade);
  const reavaliar = (nota, media) => {
    const q = copia(qPadrao);
    q.notas.impacto = { ...q.notas.impacto, nota };
    q.minima = Math.min(...Object.values(q.notas).map(x => x.nota));
    q.media = media;
    q.versao = (m1.previa.qualidade.versao || 1) + 1;
    m1.previa.qualidade = q;
  };
  const versaoAntes = m1.previa.versaoSite;
  reavaliar(8, 9.6);
  check('aprovado no padrão e avaliado de novo com um 8 (a mesma página): a aprovação deixa de valer, não sai, e a ficha avisa',
    m1.previa.versaoSite === versaoAntes && previa.statusMontado(m1) === 'revisao_manual' && Boolean(m1.aprovacao) && !previa.aprovada(m1) && !autosend.podeEnviar(m1) &&
      previa.info(m1).aprovacaoPerdidaPelaNota === true, JSON.stringify({ st: previa.statusMontado(m1), ap: m1.aprovacao }));
  previa.aprovar(m1);
  check('aprovado de novo, vendo o 8 ("Aprovar mesmo assim?"): a aprovação vale e sai', previa.aprovada(m1) && autosend.podeEnviar(m1) && m1.aprovacao.abaixo === true && !previa.info(m1).aprovacaoPerdidaPelaNota);
  reavaliar(8, 9.4);
  check('avaliado de novo depois da sua aprovação abaixo do padrão: a aprovação deixa de valer outra vez', !previa.aprovada(m1) && !autosend.podeEnviar(m1));
  m1.previa.qualidade = copia(qPadrao);
  previa.aprovar(m1);
  const qAprovada = copia(m1.previa.qualidade);
  m1.previa.qualidade = { ...copia(qPadrao), versao: (qPadrao.versao || 1) + 5 };
  check('no padrão, a aprovação continua valendo mesmo com outra avaliação (também no padrão)', previa.noPadrao(m1) && previa.aprovada(m1) && autosend.podeEnviar(m1));
  m1.previa.qualidade = qAprovada;
  previa.desaprovar(m1);
  check('o registro da qualidade: o site novo do robô entra como "novo", no padrão', log().some(e => e.leadId === m1.id && e.tipo === 'novo' && e.noPadrao && e.metodo === 'avaliador'));
  tirarDaFila([m1]);

  // ─── 3. A segunda chance ────────────────────────────────────────────────────
  const s1 = novaEmpresa('sc-1', 'Barbearia Segunda Um');
  abaixo(s1);
  await previa.prepararPeloRobo(s1);
  check('segunda chance: o site abaixo do padrão (com a metodologia nova) espera a segunda chance; não é separado',
    previa.statusMontado(s1) === 'revisao_manual' && previa.esperaSegundaChance(s1) && previa.pendenteDoRobo(s1) && previa.marcarSeparados() === 0 && !s1.separado &&
    previa.infoRobo(s1).segunda === 'espera', JSON.stringify({ st: previa.statusMontado(s1), info: previa.infoRobo(s1) }));
  const fora = [
    ['enviado', (l) => { l.contactedAt = new Date().toISOString(); }, (l) => { delete l.contactedAt; }],
    ['aprovado por você', (l) => { l.aprovacao = { em: new Date().toISOString() }; }, (l) => { delete l.aprovacao; }],
    ['mensagem editada por você', (l) => { l.ia.editada = true; }, (l) => { delete l.ia.editada; }],
    ['fora do envio automático', (l) => { l.autoSkip = true; }, (l) => { delete l.autoSkip; }],
    ['falha pendente', (l) => { l.previaFalha = { em: new Date().toISOString(), tipo: 'erro', motivo: 'x' }; }, (l) => { delete l.previaFalha; }],
    ['desativado', (l) => { l.previa.desativadaEm = new Date().toISOString(); }, (l) => { l.previa.desativadaEm = null; }],
    ['vencido', (l) => { l.previa.expiraEm0 = l.previa.expiraEm; l.previa.expiraEm = new Date(Date.now() - 1000).toISOString(); }, (l) => { l.previa.expiraEm = l.previa.expiraEm0; delete l.previa.expiraEm0; }],
    ['separado', (l) => { l.separado = { em: new Date().toISOString(), motivo: 'x' }; }, (l) => { delete l.separado; }],
    ['já teve a segunda chance', (l) => { l.segundaChance = { tentadoEm: new Date().toISOString(), resultado: 'mantido' }; }, (l) => { delete l.segundaChance; }],
    ['parou no meio', (l) => { l.previa.parou = { em: new Date().toISOString(), tipo: 'erro' }; }, (l) => { delete l.previa.parou; }],
    ['a metodologia nova desligada', () => ajustar({ metodologiaNova: false }), () => ajustar({ metodologiaNova: true })],
    ['a cota zerada', () => ajustar({ sitesPorDia: 1 }), () => ajustar({ sitesPorDia: 200 })]
  ];
  const furos = [];
  for (const [nome, por, tirar] of fora) {
    por(s1);
    if (previa.esperaSegundaChance(s1)) furos.push(nome);
    tirar(s1);
  }
  check('segunda chance: de fora o enviado, o aprovado ou editado por você, fora do envio, falha pendente, desativado, vencido, separado, já tentado, parado no meio, metodologia desligada e cota zerada',
    !furos.length && previa.esperaSegundaChance(s1), furos.join(', '));
  motor.ligar('barbearia', false);
  const semMotor = novaEmpresa('sc-sem-motor', 'Barbearia Sem Motor');
  try { await previa.prepararPeloRobo(semMotor); } finally { motor.ligar('barbearia', true); }
  check('segunda chance: o site sem o motor novo fica de fora', !D.criativoDe(semMotor.previa.projeto) && !previa.esperaSegundaChance(semMotor));
  tirarDaFila([semMotor]);
  // O limite de sites do dia: não começa (sem copiar e devolver a cada passo)
  ajustar({ sitesPorDia: previa.sitesHoje() });
  await passo();
  check('segunda chance: com o limite de sites do dia, o robô não começa', !s1.segundaChance && !previa.montando(s1) && previa.esperaSegundaChance(s1), JSON.stringify(s1.segundaChance));
  ajustar({ sitesPorDia: 200 });
  const cotaAntes = previa.refeitosHoje();
  const projAntes = PROJ.filter(x => x.id === s1.id).length;
  await passo(); // a 2ª tentativa fica no padrão (10 em tudo, confirmada)
  const p1 = PROJ.filter(x => x.id === s1.id);
  const licao = p1[p1.length - 1];
  check('segunda chance: o robô monta de novo, do zero, e fica o site novo (no padrão), contando na cota do dia',
    p1.length === projAntes + 1 && s1.segundaChance && s1.segundaChance.resultado === 'refeito' && previa.noPadrao(s1) && previa.refeitosHoje() === cotaAntes + 1 &&
    !fs.existsSync(path.join(storage.DATA_DIR, 'copias-segunda', s1.previa.slug)) && s1.previa.historico.some(h => h.tipo === 'segunda_chance'),
    JSON.stringify({ sc: s1.segundaChance, st: previa.statusMontado(s1), cota: previa.refeitosHoje() - cotaAntes }));
  check('segunda chance: a IA recebe as lições (a direção anterior e o critério abaixo de 9, com o problema e onde) só nesta montagem',
    !p1[0].licoes && licao.licoes && licao.licoes.criativo.direcao === 'moderna' && licao.licoes.problemas.some(t => /^Impacto visual \(nota 7\): Problema de impacto\. Onde: primeira tela\./.test(t)) &&
    /Este site já teve uma 1ª tentativa/.test(licao.texto) && /<direcao_da_1a_tentativa>/.test(licao.texto) && /não invente nada para compensar/.test(licao.texto) && !/1ª tentativa/.test(p1[0].texto),
    JSON.stringify(licao.licoes));
  check('segunda chance: a direção anterior sai da lista curta e das permitidas; o site novo tem outra direção',
    p1[0].permitidas.includes('moderna') && !licao.permitidas.includes('moderna') && !licao.lista.includes('moderna') && direcaoDe(s1) && direcaoDe(s1) !== 'moderna',
    JSON.stringify({ antes: p1[0].permitidas, depois: licao.permitidas, d: direcaoDe(s1) }));
  check('segunda chance: o registro da qualidade guarda as 2 tentativas (a 1ª abaixo, a segunda no padrão)',
    log().some(e => e.leadId === s1.id && e.tipo === 'novo' && !e.noPadrao && e.abaixo.some(a => a.id === 'impacto' && a.nota === 7)) &&
    log().some(e => e.leadId === s1.id && e.tipo === 'segunda' && e.noPadrao));
  // A cota do dia: com 1 por dia, a próxima segunda chance espera amanhã
  const s2 = novaEmpresa('sc-2', 'Barbearia Segunda Parecida');
  await previa.prepararPeloRobo(s2);
  s2.previa.semelhanca = { parecido: true, nota: 0.93, com: 'outro site' }; // 10 em tudo, mas parecido demais com um site anterior
  storage.save('leads');
  ajustar({ refazerPorDia: 1 });
  check('segunda chance: a cota do dia (Sites corrigidos ou refeitos por dia) segura a próxima', previa.esperaSegundaChance(s2) && !previa.proximaSegundaChance(autosend.queue(cfg())),
    String(previa.refeitosHoje()));
  ajustar({ refazerPorDia: 50 });
  // Fica o melhor para enviar: o "Aprovado" com média 9,8 ganha do anterior com 10 e parecido demais
  avaliar(s2, [{ impacto: 9, mobile: 9 }, { impacto: 9, mobile: 9 }]);
  const anteriorS2 = copia(s2.previa);
  await passo();
  check('segunda chance: um "Aprovado" com média menor (9,8) ganha do anterior com 10 e parecido demais',
    s2.segundaChance && s2.segundaChance.resultado === 'refeito' && previa.noPadrao(s2) && s2.previa.qualidade.media === 9.8 && anteriorS2.qualidade.media === 10 &&
    previa.melhorParaEnviar(s2.previa, anteriorS2) === '' && /não ficou melhor para enviar/.test(previa.melhorParaEnviar(anteriorS2, s2.previa)) && previa.melhorQue(s2.previa, anteriorS2) !== '',
    JSON.stringify({ sc: s2.segundaChance, media: s2.previa.qualidade.media }));
  // O reinício no meio não gasta a chance; 2 seguidos gastam
  const s3 = novaEmpresa('sc-3', 'Barbearia Segunda Reinicio');
  abaixo(s3);
  await previa.prepararPeloRobo(s3);
  const projetoS3 = JSON.stringify(s3.previa.projeto);
  const interromper = (l) => { l.segundaChance = { ...(l.segundaChance || {}), inicio: new Date().toISOString(), copia: { previa: copia(l.previa), ia: copia(l.ia) } }; l.previa.situacao = 'montando'; storage.save('leads'); };
  interromper(s3);
  previa.iniciar();
  check('segunda chance: um reinício no meio devolve o site anterior e não gasta a chance',
    s3.segundaChance && s3.segundaChance.interrupcoes === 1 && !s3.segundaChance.tentadoEm && JSON.stringify(s3.previa.projeto) === projetoS3 && s3.previa.situacao !== 'montando' &&
    previa.esperaSegundaChance(s3), JSON.stringify(s3.segundaChance));
  interromper(s3);
  previa.iniciar();
  check('segunda chance: 2 reinícios seguidos contam como tentada', s3.segundaChance && s3.segundaChance.tentadoEm && /reiniciou no meio 2 vezes/.test(s3.segundaChance.motivo) && !previa.esperaSegundaChance(s3),
    JSON.stringify(s3.segundaChance));
  previa.marcarSeparados();
  check('segunda chance gasta: o site vira separado', previa.separado(s3) && /A segunda chance também não chegou ao padrão/.test(s3.separado.motivo), JSON.stringify(s3.separado));
  // A segunda chance que também fica abaixo do padrão: fica o anterior, e o site é separado
  const s4 = novaEmpresa('sc-4', 'Barbearia Segunda Abaixo');
  abaixo(s4, 2);
  await previa.prepararPeloRobo(s4);
  const hashS4 = JSON.stringify(s4.previa.projeto);
  await passo();
  await passo();
  check('segunda chance abaixo do padrão: o site anterior continua e ele é separado (o robô não envia nem refaz)',
    s4.segundaChance && s4.segundaChance.resultado === 'mantido' && /não ficou melhor para enviar/.test(s4.segundaChance.motivo) && JSON.stringify(s4.previa.projeto) === hashS4 &&
    previa.separado(s4) && !autosend.contaAFrente(s4) && !autosend.podeEnviar(s4) && autosend.painelAprovar().separados.some(x => x.id === s4.id),
    JSON.stringify({ sc: s4.segundaChance, sep: s4.separado }));

  // ─── 4. Os separados ────────────────────────────────────────────────────────
  const expira = s4.previa.expiraEm;
  s4.previa.expiraEm = new Date(Date.now() - 1000).toISOString();
  const criadaS4 = s4.previa.criadaEm;
  check('separado vencido: o robô não monta site novo para ele', !autosend.preparada(s4) && !autosend.podeMontar(s4, cfg()));
  await passo();
  check('separado vencido: depois de um passo do robô, continua sem site novo', s4.previa.criadaEm === criadaS4 && !previa.montando(s4));
  let resp = await pedir('POST', '/api/aprovar/preparar');
  check('separado vencido: "Preparar a próxima" também passa por ele', resp.status === 409 && !previa.montando(s4), `${resp.status} ${JSON.stringify(resp.dados)}`);
  s4.previa.expiraEm = expira;
  storage.save('leads');
  previa.aprovar(s4);
  check('separado: aprovar tira a marca (e o site sai com a sua aprovação)', !previa.separado(s4) && previa.aprovada(s4) && autosend.podeEnviar(s4));
  previa.desaprovar(s4);
  previa.marcarSeparados();
  check('separado: desfeita a aprovação, ele volta para os separados', previa.separado(s4));
  avaliar(s4, [{ impacto: 8 }]);
  await previa.qualidade(s4, { acao: 'reavaliar', origem: 'manual' });
  check('separado: Avaliar e corrigir (ou Reavaliar) pela tela tira a marca', !s4.separado || s4.separado.em > new Date(Date.now() - 50).toISOString(), JSON.stringify(s4.separado));
  previa.marcarSeparados();
  const ultimoSep = s4.separado && s4.separado.em;
  await previa.refazer(s4); // o novo fica no padrão (10 em tudo)
  check('separado: Refazer site tira a marca e, no padrão, o site volta para o envio', !previa.separado(s4) && previa.noPadrao(s4) && Boolean(ultimoSep),
    JSON.stringify({ sep: s4.separado, st: previa.statusMontado(s4) }));
  tirarDaFila([s1, s2, s3, s4]);

  // ─── 5. O link que falhou: conferido de novo, sem IA, 1 vez por hora ────────
  const l1 = novaEmpresa('lk-1', 'Barbearia Link');
  await previa.prepararPeloRobo(l1);
  const fechada = `http://127.0.0.1:${PORTA + 250}`;
  process.env.PREVIA_URL = fechada;
  await previa.revalidar(l1);
  process.env.PREVIA_URL = BASE;
  check('link: com o link fora do ar, o site não sai sozinho e espera a conferência do robô (não a segunda chance nem os separados)',
    !l1.previa.validadaEm && l1.previa.linkErro && !previa.saiSozinho(l1) && previa.esperaLink(l1) && !previa.esperaSegundaChance(l1) && previa.marcarSeparados() === 0 && previa.infoRobo(l1).link,
    JSON.stringify({ e: l1.previa.linkErro }));
  const fila5 = () => autosend.queue(cfg());
  check('link: a conferência espera 1 hora depois da falha', !previa.proximaLink(fila5()) && (previa.proximaLink(fila5(), Date.now() + HORA + 1000) || {}).id === l1.id);
  const iaAntes = AVQ.chamadas.length + PROJ.length + COQ.chamadas.length;
  process.env.PREVIA_URL = fechada;
  await previa.conferirLinkDeNovo(l1);
  process.env.PREVIA_URL = BASE;
  check('link: a conferência que falha de novo espera mais 1 hora', !l1.previa.validadaEm && l1.previa.linkConferidoEm && !previa.proximaLink(fila5(), Date.now() + HORA / 2) &&
    (previa.proximaLink(fila5(), Date.now() + HORA + 1000) || {}).id === l1.id);
  autosend.prepararAFrente(cfg(), Date.now() + HORA + 1000);
  await esperar(() => Boolean(l1.previa.validadaEm), 10000);
  check('link: o robô confere de novo (no ar), o site volta a sair sozinho, sem chamar a IA',
    l1.previa.validadaEm && !l1.previa.linkErro && previa.saiSozinho(l1) && AVQ.chamadas.length + PROJ.length + COQ.chamadas.length === iaAntes &&
    l1.previa.historico.some(h => h.tipo === 'link' && /conferiu o link de novo/.test(h.detalhe)), JSON.stringify({ v: l1.previa.validadaEm, e: l1.previa.linkErro }));
  tirarDaFila([l1]);

  // ─── 6. As montagens que pararam ───────────────────────────────────────────
  // Créditos (o robô pausa): a nova tentativa depois que você liga o robô de novo
  const f1 = novaEmpresa('fa-1', 'Barbearia Sem Creditos');
  FALHA.set(f1.id, { tipo: 'pausa', msg: 'A conta da IA está sem créditos (teste).' });
  const e1 = await previa.prepararPeloRobo(f1).catch(e => e);
  const antesDeLigar = cfg();
  check('créditos: a montagem falhou, sem site, e espera você ligar o robô de novo',
    e1 && e1.tipo === 'pausa' && f1.previaFalha && f1.previaFalha.tipo === 'pausa' && !f1.previa && !previa.repeticaoDevida(f1, { ligadoEm: antesDeLigar.ligadoEm }) &&
    !autosend.podeMontar(f1, antesDeLigar) && !autosend.falhaPendente(f1), JSON.stringify(f1.previaFalha));
  await pausa(5); // você liga o robô depois da falha
  ligar();
  desligar();
  check('créditos: ligado o robô de novo, a nova tentativa já pode', previa.repeticaoDevida(f1, { ligadoEm: cfg().ligadoEm }) && autosend.podeMontar(f1, cfg()) &&
    (previa.proximaReconstrucao(autosend.queue(cfg()), { ligadoEm: cfg().ligadoEm }) || {}).id === f1.id);
  await passo();
  check('créditos: o robô montou de novo e a falha saiu', f1.previa && !f1.previaFalha && !f1.repetirFalha && previa.noPadrao(f1), JSON.stringify({ falha: f1.previaFalha, r: f1.repetirFalha }));
  tirarDaFila([f1]);
  // O limite (do dia ou do mês): quando ele libera
  const f2 = novaEmpresa('fa-2', 'Barbearia Limite');
  FALHA.set(f2.id, { tipo: 'limite', msg: 'Chegou no limite de gasto da IA deste mês (teste).' });
  await previa.prepararPeloRobo(f2).catch(e => e);
  IA.limite = 'Chegou no limite de gasto da IA deste mês (teste).';
  const comLimite = previa.repeticaoDevida(f2);
  IA.limite = '';
  check('limite: a nova tentativa espera o limite liberar', f2.previaFalha && f2.previaFalha.tipo === 'limite' && !comLimite && previa.repeticaoDevida(f2));
  tirarDaFila([f2]);
  // Outro erro: depois de 1 hora, uma vez
  const f3 = novaEmpresa('fa-3', 'Barbearia Outro Erro');
  f3.previaFalha = { em: new Date(Date.now() - 30 * 60000).toISOString(), tipo: 'erro', etapa: 'conferindo', motivo: 'O navegador não abriu (teste).' };
  check('outro erro: a nova tentativa espera 1 hora', !previa.repeticaoDevida(f3) && previa.repeticaoDevida(f3, { now: Date.now() + 31 * 60000 }) && !autosend.falhaPendente(f3));
  f3.repetirFalha = { em: new Date().toISOString(), tipo: 'erro' };
  check('outro erro: só uma nova tentativa sozinha; depois, espera o seu Tentar de novo', !previa.repeticaoPossivel(f3) && autosend.falhaPendente(f3) &&
    !autosend.podeMontar(f3, cfg(), Date.now() + 2 * HORA));
  await previa.refazer(f3);
  check('outro erro: Tentar de novo (Refazer site) monta e limpa as marcas', f3.previa && !f3.previaFalha && !f3.repetirFalha, JSON.stringify({ f: f3.previaFalha, r: f3.repetirFalha }));
  tirarDaFila([f3]);
  // Interrompida por um reinício: até 2 seguidas
  const f4 = novaEmpresa('fa-4', 'Barbearia Interrompida');
  f4.montagem = { inicio: new Date().toISOString() };
  previa.iniciar();
  check('interrompida: a nova tentativa na hora', f4.previaFalha && f4.previaFalha.tipo === 'interrompida' && f4.interrompidas === 1 && previa.repeticaoDevida(f4) && autosend.podeMontar(f4, cfg()));
  f4.montagem = { inicio: new Date().toISOString() };
  previa.iniciar();
  check('interrompida 2 vezes seguidas: o robô não tenta mais sozinho (espera o seu Tentar de novo)', f4.interrompidas === 2 && !previa.repeticaoPossivel(f4) && autosend.falhaPendente(f4));
  previa.limparMarcasDoRobo(f4);
  check('interrompida: o seu clique recomeça a contagem', !f4.interrompidas && previa.repeticaoDevida(f4));
  tirarDaFila([f4]);
  // O "Reprovado" sem nota porque a montagem parou no meio: montado de novo, uma vez
  const g1 = novaEmpresa('fa-5', 'Barbearia Parou No Meio');
  await previa.prepararPeloRobo(g1);
  g1.montagem = { inicio: new Date().toISOString() };
  g1.previa.situacao = 'montando';
  previa.iniciar();
  check('parou no meio: o site fica "Reprovado" sem nota e o robô monta de novo (não é separado)',
    previa.statusMontado(g1) === 'reprovado' && g1.previa.parou && g1.previa.parou.tipo === 'interrompida' && previa.montagemParada(g1).comSite && previa.repeticaoDevida(g1) &&
    previa.marcarSeparados() === 0 && !previa.esperaSegundaChance(g1) && previa.infoRobo(g1).parou, JSON.stringify({ st: previa.statusMontado(g1), parou: g1.previa.parou }));
  await passo();
  check('parou no meio: montado de novo, no padrão', !g1.previa.parou && previa.noPadrao(g1) && !g1.interrompidas, JSON.stringify({ st: previa.statusMontado(g1), parou: g1.previa.parou }));
  tirarDaFila([g1]);

  // ─── 7. As fotos do Google do dia no fim ───────────────────────────────────
  ajustar({ aprovarAntes: false });
  const fg1 = novaEmpresa('fg-1', 'Barbearia Com Fotos Do Google');
  const fg2 = novaEmpresa('fg-2', 'Barbearia Sem Fotos Do Google');
  await previa.prepararPeloRobo(fg1);
  await previa.prepararPeloRobo(fg2);
  fg1.previa.fotos = [{ i: 0, w: 1200, h: 800 }]; // uma foto do Google no site (sem a marca de foto autorizada)
  storage.save('leads');
  ajustar({ googleFotosPorDia: 100 });
  fotosGoogle.registrar('fotos', 90); // restam 10, menos que 15% do limite
  check('fotos: com as fotos do Google do dia no fim, o site com elas espera; o sem elas não',
    fotosGoogle.noFim() && previa.comFotosDoGoogle(fg1) && autosend.travaFotos(fg1) && !autosend.travaFotos(fg2) && autosend.podeEnviar(fg1) && autosend.podeEnviar(fg2));
  const antesFotos = enviados().length;
  ligar();
  await autosend.tick();
  check('fotos: sai o site sem fotos do Google (o com elas fica)', enviados().length === antesFotos + 1 && enviados().includes(digitos(fg2)) && !enviados().includes(digitos(fg1)), JSON.stringify(enviados()));
  await pausa(400);
  st = autosend.describe();
  await autosend.tick();
  check('fotos: a situação explica e sugere aumentar "Fotos do Google por dia"; nada mais sai', st.state === 'limite_fotos' && /Fotos do Google por dia/.test(st.message) &&
    enviados().length === antesFotos + 1, JSON.stringify(st));
  const apF = autosend.painelAprovar();
  check('fotos: a aba Aprovar avisa (no resumo e no cartão)', apF.fotosNoFim && [...apF.aguardando, ...apF.aprovadas].some(x => x.id === fg1.id && x.esperaFotosDoDia));
  ajustar({ googleFotosPorDia: 1000 });
  check('fotos: com mais fotos por dia, o site com elas pode sair', !autosend.travaFotos(fg1) && autosend.describe().state === 'pronto');
  desligar();
  tirarDaFila([fg1, fg2]);

  // ─── 8. O freio de qualidade ───────────────────────────────────────────────
  const z2 = novaEmpresa('fr-2', 'Barbearia Freio No Padrao');
  await previa.prepararPeloRobo(z2);
  previa.liberarFreio();
  await pausa(5);
  const lq = log();
  const at = (i) => new Date(Date.now() + i).toISOString();
  for (let i = 0; i < 10; i++) lq.push({ at: at(i), tipo: 'novo', leadId: `x-${i}`, segmento: 'barbearia', noPadrao: i < 2, abaixo: i < 2 ? [] : [{ id: 'impacto', nota: 7, problema: 'Sem foto na abertura.', onde: 'topo' }], semEvidencia: [], tetos: [], falhas: i < 2 ? [] : ['minima'], parada: '' });
  for (let i = 0; i < 5; i++) lq.push({ at: at(20 + i), tipo: 'segunda', leadId: `x-${i}`, segmento: 'barbearia', noPadrao: true, abaixo: [], semEvidencia: [], tetos: [], falhas: [], parada: '' });
  storage.save('qualidade-log');
  const fr = previa.freio();
  check('freio: dos últimos 10 sites novos, só 2 no padrão (as segundas chances não contam)', fr && fr.bons === 2 && fr.total === 10 && /só 2 chegaram/.test(fr.texto), JSON.stringify(fr));
  const z1 = novaEmpresa('fr-1', 'Barbearia Freio Sem Site');
  await passo();
  check('freio: o robô não monta o site novo', !z1.previa && !previa.montando(z1));
  ligar();
  const antesFreio = enviados().length;
  await autosend.tick();
  check('freio: o envio dos sites no padrão continua', enviados().length === antesFreio + 1 && enviados().includes(digitos(z2)), JSON.stringify(enviados()));
  await pausa(400);
  st = autosend.describe();
  check('freio: a situação explica e pede o relatório ou Continuar', st.state === 'freio' && /Continuar/.test(st.message) && /relatório/.test(st.message), JSON.stringify(st));
  desligar();
  check('freio: a aba Aprovar mostra o aviso', autosend.painelAprovar().freio && autosend.painelAprovar().freio.bons === 2);
  resp = await pedir('POST', '/api/qualidade/continuar');
  check('freio: Continuar (pela tela) libera', resp.status === 200 && resp.dados && resp.dados.freio === null && !previa.freio(), `${resp.status} ${JSON.stringify(resp.dados && resp.dados.freio)}`);
  await passo();
  check('freio: liberado, o robô volta a montar', z1.previa && previa.noPadrao(z1));
  tirarDaFila([z1, z2]);

  // ─── 9. O relatório da qualidade ───────────────────────────────────────────
  const agora = Date.now();
  const R = relatorio.montar({
    agora: [
      { segmento: 'barbearia', noPadrao: true, separado: false, noRobo: false, aprovadaPorVoce: false, abaixo: [], semEvidencia: [], tetos: [], falhas: [] },
      { segmento: 'barbearia', noPadrao: false, separado: true, noRobo: false, aprovadaPorVoce: false, abaixo: [{ id: 'impacto', nota: 7, problema: 'A abertura não tem foto.', onde: 'primeira tela' }],
        semEvidencia: ['mobile'], tetos: [{ id: 'mobile', teto: 8, ia: 10, problema: 'Botão pequeno no celular.' }], falhas: ['minima'], parada: 'Fez as 1 rodadas de correção (1).' },
      { segmento: 'pizzaria', noPadrao: false, separado: false, noRobo: true, aprovadaPorVoce: false, abaixo: [{ id: 'impacto', nota: 8, problema: 'Título pequeno.', onde: '' }], semEvidencia: [], tetos: [], falhas: ['minima', 'parecido'] },
      { segmento: 'barbearia', noPadrao: false, separado: false, noRobo: false, aprovadaPorVoce: true, abaixo: [], semEvidencia: [], tetos: [], falhas: ['media'] }
    ],
    log: [
      { at: new Date(agora - 86400000).toISOString(), tipo: 'novo', leadId: 'a', segmento: 'barbearia', noPadrao: false, abaixo: [{ id: 'impacto', nota: 7, problema: 'Sem foto na abertura.', onde: 'topo' }], falhas: ['minima'], parada: 'Fez as 2 rodadas de correção (2).' },
      { at: new Date(agora - 86400000).toISOString(), tipo: 'segunda', leadId: 'a', segmento: 'barbearia', noPadrao: true, abaixo: [], falhas: [] },
      { at: new Date(agora - 40 * 86400000).toISOString(), tipo: 'novo', leadId: 'b', segmento: 'barbearia', noPadrao: true, abaixo: [], falhas: [] }
    ],
    gasto30: 9, separados30: 1, metodologiaNova: true, aprovarAntes: false, now: agora
  });
  const imp = R.criterios.find(c => c.id === 'impacto');
  check('relatório: as contas de agora (no padrão, aprovados por você, com o robô e separados)',
    JSON.stringify(R.agora) === JSON.stringify({ total: 4, noPadrao: 1, aprovadasPorVoce: 1, noRobo: 1, separados: 1, outros: 0 }), JSON.stringify(R.agora));
  check('relatório: os últimos 30 dias (por tipo, sem o que passou dos 30) e o custo por site no padrão',
    R.dias30.tentativas === 2 && R.dias30.porTipo.novo.tentativas === 1 && R.dias30.porTipo.novo.noPadrao === 0 && R.dias30.porTipo.segunda.noPadrao === 1 &&
    R.dias30.sitesNoPadrao === 1 && R.dias30.custoPorSiteNoPadrao === 9 && R.dias30.separados === 1, JSON.stringify(R.dias30));
  check('relatório: por critério (agora e 30 dias), com até 3 exemplos, e as notas sem evidência',
    R.criterios[0].id === 'impacto' && imp.agora === 2 && imp.dias30 === 1 && imp.exemplos.length === 3 && imp.exemplos[0].problema === 'Sem foto na abertura.' &&
    R.criterios.find(c => c.id === 'mobile').semEvidencia.agora === 1, JSON.stringify(imp));
  check('relatório: as causas (a liberação, os tetos das medições e por que o ciclo parou)',
    R.causas.liberacao[0].id === 'minima' && R.causas.liberacao[0].agora === 2 && R.causas.liberacao[0].dias30 === 1 && R.causas.liberacao.some(x => x.id === 'parecido') &&
    R.causas.tetos[0].id === 'mobile' && /Botão pequeno/.test(R.causas.tetos[0].exemplo) && R.causas.paradas.some(p => p.texto === 'Fez as N rodadas de correção.' && p.vezes === 2),
    JSON.stringify(R.causas));
  check('relatório: o texto para copiar', /^Relatório da qualidade dos sites — /.test(R.texto) && /Impacto visual: 2 \/ 1/.test(R.texto) && /US\$ 9,00/.test(R.texto) &&
    /Separados \(não chegaram ao padrão\): 1/.test(R.texto) && /nota 7: Sem foto na abertura\./.test(R.texto), R.texto);
  const ial = storage.read('ia-log', []);
  ial.push({ at: new Date().toISOString(), custo: 7.5, motivo: 'teste' });
  storage.save('ia-log');
  const RQ = previa.relatorioQualidade();
  const doLog = log().filter(e => Date.parse(e.at) >= Date.now() - 30 * 86400000);
  check('relatório do sistema: o registro das tentativas do robô, o gasto da IA e os critérios',
    RQ.dias30.porTipo.novo.tentativas === doLog.filter(e => e.tipo === 'novo').length && RQ.dias30.porTipo.segunda.tentativas === doLog.filter(e => e.tipo === 'segunda').length &&
    RQ.dias30.gasto >= 7.5 && RQ.criterios.find(c => c.id === 'impacto').dias30 > 0 && RQ.metodologiaNova === true, JSON.stringify(RQ.dias30));
  resp = await pedir('GET', '/api/qualidade/relatorio');
  check('rota: o relatório (os dados e o texto)', resp.status === 200 && /Relatório da qualidade dos sites/.test(resp.dados.texto) && resp.dados.agora && resp.dados.dias30, resp.status);

  // ─── 10. As configurações e as rotas ───────────────────────────────────────
  resp = await pedir('PUT', '/api/settings', { refazerPorDia: 0 });
  const r51 = await pedir('PUT', '/api/settings', { refazerPorDia: 51 });
  const r12 = await pedir('PUT', '/api/settings', { refazerPorDia: 12 });
  check('Mensagens e IA: "Sites corrigidos ou refeitos por dia pelo robô" vai de 1 a 50 (vale no máximo metade dos sites por dia)',
    resp.status === 400 && r51.status === 400 && r12.status === 200 && r12.dados.refazerPorDia === 12 && r12.dados.refazerPorDiaValendo === 12 && previa.refazerPorDia() === 12,
    `${resp.status} ${r51.status} ${r12.status} ${JSON.stringify(r12.dados && [r12.dados.refazerPorDia, r12.dados.refazerPorDiaValendo])}`);
  ajustar({ sitesPorDia: 10 });
  check('Mensagens e IA: com 10 sites por dia, valem 5 refeitos', previa.refazerPorDia() === 5);
  ajustar({ sitesPorDia: 200 });
  resp = await pedir('GET', '/api/config');
  check('rota: a configuração traz o máximo (50)', resp.status === 200 && resp.dados.previa.refazerPorDiaMax === 50);
  resp = await pedir('GET', '/api/autosend');
  check('rota: o contador da aba Aprovar conta os separados', resp.status === 200 && typeof resp.dados.aprovar.separados === 'number' && resp.dados.aprovar.freio === false, JSON.stringify(resp.dados && resp.dados.aprovar));
  resp = await pedir('GET', '/api/aprovar');
  check('rota: a aba Aprovar traz os separados, a reserva e o freio', resp.status === 200 && Array.isArray(resp.dados.separados) && resp.dados.aFrente === autosend.aFrente(cfg()) &&
    'prontosAFrente' in resp.dados && resp.dados.freio === null, JSON.stringify(resp.dados && { a: resp.dados.aFrente, f: resp.dados.freio }));

  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
