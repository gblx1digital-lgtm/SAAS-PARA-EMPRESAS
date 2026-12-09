/**
 * Testes do ciclo da metodologia nova de qualidade (src/site/ciclo.js e src/previa.js), sem internet e sem IA (a IA, o
 * avaliador, o corretor e a conferência no navegador são simulados; o servidor roda aqui mesmo, para a publicação abrir
 * o link de verdade e as rotas novas responderem):
 * - um site que melhora chega a "Aprovado", com a confirmação independente;
 * - regressão é descartada e a melhor versão fica; a próxima rodada parte dela;
 * - nota empacada sobe de nível, não repete a operação que não deu resultado e termina em revisão manual;
 * - limite de rodadas, teto de gasto e o limite da IA no meio (a melhor versão fica publicada);
 * - a confirmação que não passa (ou não roda) não deixa o site "Aprovado";
 * - Reavaliar só avalia; a correção focada reaproveita a última avaliação e mantém a melhor versão;
 * - as versões guardadas (as capturas completas da inicial, da melhor e da última) e as rotas do painel;
 * - a metodologia nova dentro da montagem, o "Refazer site" que só troca se o novo ficar melhor e o robô;
 * - o que não pode: site enviado, site sem o motor novo (só Reavaliar), ação desconhecida; o reinício no meio.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORTA = 7300 + Math.floor(Math.random() * 300);
process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.ADMIN_PASSWORD = 'senha-de-teste';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'qualidade-ciclo-'));
process.env.PORT = String(PORTA);
process.env.PREVIA_URL = `http://127.0.0.1:${PORTA}`;
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const revisao = require('../src/site/revisao');
const AV = require('../src/site/avaliacao');
const pv3 = require('../src/site/criativo/prompt');
const motor = require('../src/site/criativo/motor');
const D = require('../src/site/criativo/dna');
const pj = require('../src/site/projeto');
const fx = require('./fixtures/sites');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const BASE = process.env.PREVIA_URL;

// ─── A conferência simulada (a conferência nova: 5 larguras, testes, seções, textos, demonstração e uso) ────────────
const TOPO = ['celular-topo.jpg', 'celular-390-topo.jpg', 'celular-430-topo.jpg', 'tablet-topo.jpg', 'computador-topo.jpg'];
const OUTRAS = ['celular-390-pagina.jpg', 'computador-pagina.jpg', 'secao-390-1.jpg', 'secao-1440-1.jpg', 'estado-menu.jpg', 'computador-parte-1.jpg'];
const TESTES = [
  { nome: 'menu', largura: 390, essencial: true, ok: true },
  { nome: 'agendamento online', largura: 390, essencial: true, ok: true },
  { nome: 'agendamento online', largura: 1440, essencial: true, ok: true },
  { nome: 'mapa', largura: 390, essencial: false, ok: true }
];
function confNova(pasta, { erro = '' } = {}) {
  fs.mkdirSync(pasta, { recursive: true });
  for (const n of [...TOPO, ...OUTRAS]) fs.writeFileSync(path.join(pasta, n), `jpg:${n}`);
  return {
    disponivel: true, ok: !erro, erros: erro ? [erro] : [], avisos: [], tetos: {}, motivosTeto: {}, interacoes: {}, duracaoMs: 1,
    medidas: Object.fromEntries([360, 390, 430, 768, 1440].map(w => [w, { rolagemLateral: false, fora: [], cortados: [], sobrepostos: [], pequenos: [], invisiveis: 0, quebradas: [], altura: 3000, pesoKb: 700, lcpMs: 1200, cls: 0.01 }])),
    capturas: [...TOPO, ...OUTRAS], telas: [360, 390, 430, 768, 1440], testes: copia(TESTES),
    secoes: [{ id: 'servicos', c: 'oferta:tabela', titulo: 'Serviços', celular: 'secao-390-1.jpg', computador: 'secao-1440-1.jpg' }],
    demonstracao: { ok: true, falta: [] },
    textos: { suspeitos: [], nome: 2, cidade: 1, repetidas: [], genericas: [], longos: [], secoes: [{ id: 'servicos', c: 'oferta:tabela', titulo: 'Serviços', texto: 'Corte, barba e sobrancelha.' }] },
    uso: { desempenho: { nota: 10, motivos: [], nivel: 'excelente' }, carregamento: { lcpMs: 1500, cls: 0.01, tbtMs: 40, pesoKb: 800, grandes: [] } },
    escondidos: []
  };
}

/** A resposta do avaliador: 10 em tudo, menos o que o teste pede (com evidência, salvo semEvidencia). */
function avaliacaoJson(spec = {}) {
  return {
    notas: Object.fromEntries(AV.DA_IA.map(id => {
      const nota = spec[id] ?? 10;
      return [id, { nota, justificativa: `Justificativa de ${id}.`, evidencias: spec.semEvidencia ? [] : ['C2 primeira tela no celular', 'M1'], problema: nota < 9 ? `Problema de ${id}.` : '', onde: nota < 9 ? 'primeira tela' : '', comparacao: '' }];
    })),
    resumo: 'Avaliação simulada.', pontosFortes: ['A foto da abertura.'], reescrever: [], inventado: spec.inventado || []
  };
}

(async () => {
  const ia = require('../src/ia');
  const qa = require('../src/site/qa');
  const volume = require('../src/volume');
  const storage = require('../src/storage');
  const leads = require('../src/leads');
  const previa = require('../src/previa');
  const ciclo = require('../src/site/ciclo');
  const fotos = require('../src/site/fotos');
  const autosend = require('../src/autosend');

  // ─── IA simulada ────────────────────────────────────────────────────────────
  const IA = { limite: '', mensagens: 0 };
  ia.configurada = () => true;
  ia.limiteAtingido = () => IA.limite;
  ia.projetarSiteV3 = async (lead, opts = {}) => {
    const base = JSON.parse(JSON.stringify(fx.PROJETO_BARBEARIA).split('Barbearia Seu Zeca').join(lead.name));
    const PLANO = [['servicos', 'tabela'], ['equipe', 'lista'], ['agende', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'tipografico'], ['rodape', 'colunas']];
    const j = {
      analise: base.analise,
      criativo: {
        direcao: 'moderna', conceito: 'Corte de bairro', resumo: 'Uma casa de bairro com agenda aberta.', porque: 'Atende de terça a sábado no centro.',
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
  // O motor de antes (os sites sem a direção criativa)
  ia.projetarSite = async (lead) => ({ projeto: pj.conferir(copia(fx.PROJETO_BARBEARIA), lead, { totalFotos: 0 }).projeto, custo: 0 });
  const REV = { chamadas: [] };
  ia.revisarSite = async (lead) => {
    REV.chamadas.push(lead.id);
    return { json: { notas: Object.fromEntries(revisao.IDS.map(id => [id, { nota: 9, motivo: '', correcao: '' }])), resumo: 'Revisão de antes.', pontosFortes: [] }, custo: 0 };
  };
  ia.preparar = async (lead) => { IA.mensagens++; lead.ia = { mensagem: `Mensagem ${IA.mensagens} para ${lead.name}.` }; };
  ia.pronta = (lead) => (lead && lead.ia && lead.ia.mensagem) || null;
  // O avaliador: cada chamada tira da fila da empresa o que dar (fila vazia: 10 em tudo); o pedido é o de verdade
  const AVQ = { fila: new Map(), chamadas: [] };
  ia.avaliarSite = async (lead, { conf, pasta, vizinhos = [], historico = null, padrao = null } = {}) => {
    const p = AV.pedido(lead, conf, pasta, { vizinhos, historico, padrao });
    AVQ.chamadas.push({ id: lead.id, pasta, historico: historico ? { rodada: historico.rodada, mudancas: historico.mudancas, antes: (historico.antes || []).map(a => a.arquivo) } : null, rotulos: p.rotulos });
    const lista = AVQ.fila.get(lead.id) || [];
    const spec = lista.length ? lista.shift() : {};
    if (spec.erro) throw Object.assign(new Error(spec.erro), { tipo: spec.tipo || 'empresa' });
    return { json: avaliacaoJson(spec), custo: spec.custo ?? 0.3, rotulos: p.rotulos, validos: p.validos };
  };
  // O corretor: cada chamada tira da fila da empresa as operações do celular ([campo, valor])
  const COQ = { fila: new Map(), chamadas: [] };
  ia.corrigirSite = async (lead, dados) => {
    COQ.chamadas.push({ id: lead.id, nivel: dados.nivel, foco: dados.foco ? dados.foco.nome : null, problemas: dados.problemas, tentativas: copia(dados.tentativas || []), hash: ciclo.hashDe(dados.projeto), pasta: dados.pasta, rotulos: Object.keys(dados.rotulos || {}).length });
    const lista = COQ.fila.get(lead.id) || [];
    const ops = lista.length ? lista.shift() : [];
    return {
      json: { plano: [{ criterio: 'impacto', causa: 'Causa simulada.', acao: 'Ação simulada.' }], operacoes: ops.map(([campo, valor]) => ({ tipo: 'celular', alvo: '', campo, valor, criterio: 'mobile', motivo: 'teste' })), resumo: 'Correção simulada.' },
      custo: 0.2
    };
  };
  volume.atual = () => ({ persistente: true });
  const QA = { chamadas: 0, erro: '' };
  qa.disponivel = () => true;
  qa.conferir = async (url, opts = {}) => { QA.chamadas++; return confNova(opts.pasta, { erro: QA.erro }); };
  qa.assinaturas = async (lista) => lista.map(x => ({ url: x.url, erro: 'sem navegador (teste)' }));

  require('../server.js');
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { /* subindo */ } await pausa(50); }

  const st = storage.read('settings', {});
  Object.assign(st, { senderName: 'Ana', sitesPorDia: 200, aprovarAntes: true });
  storage.save('settings');
  const ajustar = (o) => { Object.assign(storage.read('settings', {}), o); storage.save('settings'); };
  const cfg = () => ({ ...autosend.config(), enabled: true });
  motor.ligar('barbearia');

  let tel = 0;
  const criar = async (id, nome, { semMotor = false } = {}) => {
    tel++;
    const lead = { ...copia(fx.BARBEARIA), id, name: nome, photos: [], status: 'novo', mobile: true, phone: `(43) 98666-${String(1000 + tel)}` };
    leads.all().push(lead);
    if (semMotor) motor.ligar('barbearia', false);
    try { await previa.preparar(lead, { motivo: 'manual' }); } finally { motor.ligar('barbearia', true); }
    return lead;
  };
  const fila = (lead, av = [], co = []) => { AVQ.fila.set(lead.id, copia(av)); COQ.fila.set(lead.id, copia(co)); };
  const chamadasAv = (lead) => AVQ.chamadas.filter(c => c.id === lead.id);
  const chamadasCo = (lead) => COQ.chamadas.filter(c => c.id === lead.id);
  const arq = (lead) => ciclo.lerVersoes(lead.previa.slug);
  const hist = (lead) => (lead.previa.historico || []).map(h => `${h.tipo}: ${h.detalhe}`);
  const ultimoCiclo = (lead) => { const a = arq(lead); return a.ciclos[a.ciclos.length - 1]; };

  // ─── 1. Um site que melhora chega a "Aprovado" (com a confirmação) ─────────
  const a = await criar('qc-a', 'Barbearia Ciclo Bom');
  check('base: o site de antes (revisão de antes, 9 em tudo) fica em "Aguardando revisão manual"', previa.status(a) === 'revisao_manual' && a.previa.qualidade.metodo === undefined, previa.status(a));
  previa.aprovar(a);
  const versaoAntes = a.previa.versaoSite;
  const hashAntes = ciclo.hashDe(a.previa.projeto);
  fila(a, [{ impacto: 8 }, {}, {}], [[['titulo', 'maior']]]);
  const ra = await previa.qualidade(a, { acao: 'ciclo' });
  const qa1 = a.previa.qualidade;
  check('melhora: 1 rodada de correção, a versão corrigida fica, confirmada, e o site fica "Aprovado"',
    ra && ra.versao === 2 && previa.status(a) === 'aprovado' && qa1.metodo === 'avaliador' && qa1.confirmada === true && qa1.media === 10 && qa1.versao === 2,
    `${JSON.stringify(ra)} ${previa.status(a)} ${JSON.stringify(previa.liberacao(a).falhas)}`);
  check('melhora: o avaliador foi chamado 3 vezes (inicial, depois da correção e a confirmação) e o corretor 1, no nível 1',
    chamadasAv(a).length === 3 && chamadasCo(a).length === 1 && chamadasCo(a)[0].nivel === 1 && chamadasCo(a)[0].problemas.join() === 'impacto' && chamadasCo(a)[0].rotulos > 0,
    `${chamadasAv(a).length} ${JSON.stringify(chamadasCo(a))}`);
  const av2 = chamadasAv(a)[1];
  const av3 = chamadasAv(a)[2];
  check('melhora: a reavaliação recebe o histórico (o que mudou e as capturas de antes da abertura do celular) e a confirmação não',
    av2.historico && av2.historico.rodada === 2 && av2.historico.mudancas.some(m => /título/i.test(m) || /titulo/i.test(m)) && av2.historico.antes.includes('celular-390-topo.jpg') && av3.historico === null,
    JSON.stringify([av2.historico, av3.historico]));
  check('melhora: o site mudou (versão do site +1, a dobra do celular no DNA) e a sua aprovação saiu, com o aviso no histórico',
    a.previa.versaoSite === versaoAntes + 1 && ciclo.hashDe(a.previa.projeto) !== hashAntes && D.criativoDe(a.previa.projeto).celular && D.criativoDe(a.previa.projeto).celular.titulo === 'maior' &&
    !a.aprovacao && hist(a).some(h => /a aprovação que você tinha dado saiu/.test(h)), `${a.previa.versaoSite} ${JSON.stringify(D.criativoDe(a.previa.projeto).celular)}`);
  const ca = ultimoCiclo(a);
  check('melhora: o ciclo guardado (nota inicial 9,8 com impacto 8, a melhor 10, 1 rodada, parada pela confirmação)',
    ca && ca.inicial.media === 9.8 && ca.inicial.minima === 8 && ca.melhor.n === 2 && ca.melhor.media === 10 && ca.rodadas === 1 && /confirmado/.test(ca.parada) && ca.resultado === 'aprovado' && ca.confirmada === true &&
    qa1.ciclo && qa1.ciclo.rodadas === 1 && qa1.ciclo.inicial.media === 9.8, JSON.stringify(ca));
  check('melhora: as capturas publicadas são as da versão corrigida (sem a página legível da odontologia) e as versões ficam no arquivo próprio',
    fs.existsSync(path.join(fotos.pastaDaPrevia(a.previa.slug), 'capturas', 'celular-390-topo.jpg')) && !fs.existsSync(path.join(fotos.pastaDaPrevia(a.previa.slug), 'capturas', 'computador-parte-1.jpg')) &&
    arq(a).versoes.length === 2 && arq(a).versoes[1].publicada && !arq(a).versoes[0].publicada && !/"versoes":\[/.test(JSON.stringify(leads.all())),
    JSON.stringify(arq(a).versoes.map(v => [v.n, v.publicada])));
  check('melhora: o custo do ciclo soma no site (avaliações e correção) e o histórico conta as rodadas',
    a.previa.custo >= 1.1 && hist(a).some(h => /^qualidade: Rodada 1 \(nível 1\): 1 correção\(ões\) feita\(s\)\. Melhorou: média 9,8 → 10/.test(h)) &&
    hist(a).some(h => /^qualidade: Avaliar e corrigir: nota inicial 9,8 \(menor 8\) → fica a versão 2, média 10 \(menor 10\), confirmada, em 1 rodada/.test(h)) && !a.cicloQualidade,
    `${a.previa.custo} ${hist(a).filter(h => /^qualidade/.test(h)).join(' | ')}`);

  // ─── 2. Regressão descartada; a próxima rodada parte da melhor versão ──────
  const b = await criar('qc-b', 'Barbearia Ciclo Regressao');
  fila(b, [{ impacto: 8 }, { impacto: 9, mobile: 8 }, {}, {}], [[['titulo', 'maior']], [['espaco', 'amplo']]]);
  await previa.qualidade(b, { acao: 'ciclo' });
  const vb = arq(b).versoes;
  check('regressão: a versão que derrubou o celular (10 → 8) foi descartada, com o motivo',
    vb.length === 3 && vb[1].descartada && /^piorou: Celular caiu de 10 para 8/.test(vb[1].motivo) && vb[1].regressoes.length === 1, JSON.stringify(vb.map(v => [v.n, v.descartada, v.motivo])));
  check('regressão: a rodada seguinte partiu da versão 1 (não da descartada), no nível 2, sabendo o que piorou',
    chamadasCo(b).length === 2 && chamadasCo(b)[1].hash === vb[0].hash && chamadasCo(b)[1].nivel === 2 && /^piorou/.test(chamadasCo(b)[1].tentativas[0].efeito),
    JSON.stringify(chamadasCo(b).map(c => [c.nivel, c.hash, c.tentativas.map(t => t.efeito)])));
  check('regressão: no fim, a versão 3 (sem a mudança que piorou) fica, aprovada; a descartada guarda só as primeiras telas',
    b.previa.qualidade.versao === 3 && previa.status(b) === 'aprovado' && !D.criativoDe(b.previa.projeto).celular.titulo && D.criativoDe(b.previa.projeto).celular.espaco === 'amplo' &&
    vb[1].capturas.every(c => TOPO.includes(c)) && !fs.existsSync(path.join(fotos.pastaDaPrevia(b.previa.slug), 'versoes', 'v2', 'celular-390-pagina.jpg')) &&
    fs.existsSync(path.join(fotos.pastaDaPrevia(b.previa.slug), 'versoes', 'v1', 'celular-390-pagina.jpg')) && fs.existsSync(path.join(fotos.pastaDaPrevia(b.previa.slug), 'versoes', 'v3', 'celular-390-pagina.jpg')),
    `${b.previa.qualidade.versao} ${previa.status(b)} ${JSON.stringify(D.criativoDe(b.previa.projeto).celular)} ${JSON.stringify(vb[1].capturas)}`);

  // ─── 3. Nota empacada: sobe de nível, não repete a operação e para em revisão manual ──
  const c = await criar('qc-c', 'Barbearia Ciclo Empacado');
  const hashC = ciclo.hashDe(c.previa.projeto);
  const versaoC = c.previa.versaoSite;
  previa.aprovar(c);
  fila(c, [{ impacto: 8 }, { impacto: 8 }, { impacto: 8 }, { impacto: 8 }], [[['titulo', 'maior']], [['titulo', 'maior']], [['espaco', 'amplo']], [['espaco', 'compacto']]]);
  await previa.qualidade(c, { acao: 'ciclo' });
  const cc = ultimoCiclo(c);
  check('empacado: os níveis sobem (1, 2, 3, 3) e, com 2 rodadas seguidas sem melhora no nível 3, o ciclo para',
    chamadasCo(c).map(x => x.nivel).join() === '1,2,3,3' && cc.empacou && cc.rodadas === 4 && /2 rodadas seguidas sem melhora no nível 3/.test(cc.parada), `${chamadasCo(c).map(x => x.nivel)} ${JSON.stringify(cc)}`);
  const t2 = cc.tentativas.find(t => t.rodada === 2);
  check('empacado: a operação que não deu resultado não se repete (recusada na rodada 2, sem versão nova)',
    t2 && t2.versao === null && t2.operacoes.recusadas.some(r => /já foi tentada numa rodada que não melhorou/.test(r)) && t2.efeito === 'nenhuma operação passou nas regras',
    JSON.stringify(t2));
  check('empacado: fica a versão inicial (o site não muda: a mesma versão e a sua aprovação continuam), em "Aguardando revisão manual"',
    previa.status(c) === 'revisao_manual' && ciclo.hashDe(c.previa.projeto) === hashC && c.previa.versaoSite === versaoC && Boolean(c.aprovacao) && c.previa.qualidade.versao === 1 &&
    chamadasAv(c).length === 4, `${previa.status(c)} ${c.previa.qualidade.versao} ${chamadasAv(c).length}`);
  const libC = previa.liberacao(c);
  check('empacado: a liberação aponta só os critérios abaixo de 9 (a confirmação só roda com as notas no padrão)',
    libC.falhas.length === 1 && libC.falhas[0].id === 'minima' && /Impacto visual \(8\)/.test(libC.falhas[0].motivo), JSON.stringify(libC.falhas));
  previa.desaprovar(c);

  // ─── 4. Limite de rodadas, teto de gasto e o limite da IA no meio ──────────
  ajustar({ rodadasQualidade: 2 });
  const d = await criar('qc-d', 'Barbearia Ciclo Rodadas');
  fila(d, [{ impacto: 8 }, { impacto: 8 }, { impacto: 8 }], [[['titulo', 'maior']], [['espaco', 'amplo']]]);
  await previa.qualidade(d, { acao: 'ciclo' });
  check('limite de rodadas: com 2 rodadas em Mensagens e IA, o ciclo faz 2 e para', ultimoCiclo(d).rodadas === 2 && /Fez as 2 rodadas de correção/.test(ultimoCiclo(d).parada) && chamadasCo(d).length === 2, JSON.stringify(ultimoCiclo(d)));
  ajustar({ rodadasQualidade: 5 });
  const e = await criar('qc-e', 'Barbearia Ciclo Gasto');
  fila(e, [{ impacto: 8, custo: 5.9 }, { impacto: 8 }], [[['titulo', 'maior']], [['espaco', 'amplo']]]);
  await previa.qualidade(e, { acao: 'ciclo' });
  check('teto de gasto: passou de US$ 6 no site, o ciclo para (1 rodada)', ultimoCiclo(e).rodadas === 1 && /teto de gasto por site/.test(ultimoCiclo(e).parada) && chamadasCo(e).length === 1, JSON.stringify(ultimoCiclo(e)));
  const f = await criar('qc-f', 'Barbearia Ciclo Limite');
  fila(f, [{ impacto: 8 }, { erro: 'Chegou no limite de gasto da IA deste mês (teste).', tipo: 'limite' }], [[['titulo', 'maior']]]);
  let erroF = null;
  try { await previa.qualidade(f, { acao: 'ciclo' }); } catch (x) { erroF = x; }
  check('limite da IA no meio: o erro sobe (para o robô esperar), mas a melhor versão até ali fica publicada com a avaliação nova',
    erroF && erroF.tipo === 'limite' && f.previa.qualidade.metodo === 'avaliador' && f.previa.qualidade.versao === 1 && !f.cicloQualidade && !previa.montando(f) && /^Parou:/.test(ultimoCiclo(f).parada),
    `${erroF && erroF.tipo} ${JSON.stringify(f.previa.qualidade && f.previa.qualidade.versao)} ${ultimoCiclo(f).parada}`);

  // ─── 5. A confirmação independente ─────────────────────────────────────────
  const g = await criar('qc-g', 'Barbearia Ciclo Confirma');
  fila(g, [{}, { impacto: 8 }, {}, {}], [[['titulo', 'maior']]]);
  await previa.qualidade(g, { acao: 'ciclo' });
  const vg = arq(g).versoes;
  check('confirmação: a 1ª versão (10 em tudo) não foi confirmada pela segunda avaliação (impacto 8) e ficou com a avaliação que não passou',
    vg[0].confirmacao && vg[0].confirmacao.passou === false && vg[0].confirmada === false && vg[0].qualidade.notas.impacto.nota === 8, JSON.stringify(vg[0].confirmacao));
  check('confirmação: o ciclo continuou, corrigiu e a versão 2 foi confirmada; as confirmações não recebem o histórico',
    previa.status(g) === 'aprovado' && g.previa.qualidade.versao === 2 && g.previa.qualidade.confirmada && chamadasAv(g)[1].historico === null && chamadasAv(g)[3].historico === null && chamadasAv(g)[2].historico.rodada === 2,
    `${previa.status(g)} ${JSON.stringify(chamadasAv(g).map(x => x.historico && x.historico.rodada))}`);
  const h = await criar('qc-h', 'Barbearia Ciclo Sem Confirmar');
  fila(h, [{}, { erro: 'A avaliação da IA veio fora do formato combinado.' }]);
  await previa.qualidade(h, { acao: 'ciclo' });
  const libH = previa.liberacao(h);
  check('confirmação que não roda: o site não fica "Aprovado"; a liberação diz que a nota não foi confirmada',
    previa.status(h) === 'revisao_manual' && h.previa.qualidade.media === 10 && !h.previa.qualidade.confirmada &&
    libH.falhas.length === 1 && libH.falhas[0].id === 'media' && /não foi confirmada/.test(libH.falhas[0].motivo) && /A confirmação não rodou/.test(ultimoCiclo(h).parada),
    `${previa.status(h)} ${JSON.stringify(libH.falhas)}`);

  // ─── 6. Reavaliar (só avalia) e a correção focada (reaproveita e mantém a melhor) ──
  const r = await criar('qc-r', 'Barbearia Ciclo Foco');
  const hashR = ciclo.hashDe(r.previa.projeto);
  const versaoR = r.previa.versaoSite;
  fila(r, [{ mobile: 8 }]);
  await previa.qualidade(r, { acao: 'reavaliar' });
  check('reavaliar: só avalia (sem o corretor), o site não muda e fica com a avaliação nova (celular 8: revisão manual)',
    chamadasCo(r).length === 0 && chamadasAv(r).length === 1 && ciclo.hashDe(r.previa.projeto) === hashR && r.previa.versaoSite === versaoR &&
    r.previa.qualidade.metodo === 'avaliador' && r.previa.qualidade.notas.mobile.nota === 8 && previa.status(r) === 'revisao_manual' && ultimoCiclo(r).acao === 'reavaliar',
    `${chamadasCo(r).length} ${chamadasAv(r).length} ${previa.status(r)}`);
  const qaAntes = QA.chamadas;
  fila(r, [{}, {}], [[['titulo', 'menor']]]);
  await previa.qualidade(r, { acao: 'mobile' });
  const cr = chamadasCo(r)[0];
  check('foco: a correção focada reaproveita a última avaliação (sem conferir a versão de agora de novo) e o corretor recebe só o critério do botão',
    QA.chamadas === qaAntes + 1 && ultimoCiclo(r).reaproveitada === 1 && cr && cr.foco === 'Corrigir versão mobile' && cr.problemas.join() === 'mobile' && cr.hash === hashR &&
    /capturas$/.test(cr.pasta) && cr.rotulos > 0, `${QA.chamadas - qaAntes} ${JSON.stringify(cr)}`);
  check('foco: uma correção e uma reavaliação; melhorou, a versão nova fica, confirmada no fim',
    chamadasCo(r).length === 1 && chamadasAv(r).length === 3 && r.previa.qualidade.versao === 2 && r.previa.qualidade.confirmada && previa.status(r) === 'aprovado' &&
    D.criativoDe(r.previa.projeto).celular.titulo === 'menor' && /Fez a correção focada e a reavaliação/.test(ultimoCiclo(r).parada),
    `${chamadasAv(r).length} ${r.previa.qualidade.versao} ${previa.status(r)} ${ultimoCiclo(r).parada}`);
  const hashR2 = ciclo.hashDe(r.previa.projeto);
  fila(r, [{ impacto: 9 }], [[['espaco', 'amplo']]]);
  await previa.qualidade(r, { acao: 'impacto' });
  check('foco que não melhora: a versão de antes (a melhor) continua publicada',
    ciclo.hashDe(r.previa.projeto) === hashR2 && r.previa.qualidade.versao === 2 && previa.status(r) === 'aprovado' && arq(r).versoes.find(v => v.n === 3).motivo.startsWith('não melhorou'),
    `${r.previa.qualidade.versao} ${JSON.stringify(arq(r).versoes.map(v => [v.n, v.motivo]))}`);

  // ─── 7. O que não pode ─────────────────────────────────────────────────────
  const env = await criar('qc-env', 'Barbearia Ciclo Enviada');
  env.contactedAt = new Date().toISOString();
  let erroEnv = null;
  try { await previa.qualidade(env, { acao: 'ciclo' }); } catch (x) { erroEnv = x; }
  check('site já enviado: nenhuma ação (409)', erroEnv && erroEnv.status === 409 && /já foi enviado/.test(erroEnv.message), erroEnv && erroEnv.message);
  const sm = await criar('qc-sm', 'Barbearia Ciclo Sem Motor', { semMotor: true });
  let erroSm = null;
  try { await previa.qualidade(sm, { acao: 'textos' }); } catch (x) { erroSm = x; }
  check('site sem o motor novo: a correção pontual não vale (409), Reavaliar vale',
    !D.criativoDe(sm.previa.projeto) && erroSm && erroSm.status === 409 && /motor novo/.test(erroSm.message) && !ciclo.motivoParaNao(sm, 'reavaliar'), erroSm && erroSm.message);
  fila(sm, [{}, {}]);
  await previa.qualidade(sm, { acao: 'reavaliar' });
  check('site sem o motor novo: Reavaliar avalia e confirma', sm.previa.qualidade.metodo === 'avaliador' && sm.previa.qualidade.confirmada && chamadasAv(sm).length === 2, JSON.stringify(sm.previa.qualidade.ciclo));
  let erroAcao = null;
  try { await previa.qualidade(a, { acao: 'refazer-tudo' }); } catch (x) { erroAcao = x; }
  check('ação desconhecida: 400', erroAcao && erroAcao.status === 400);

  // ─── 8. As rotas do painel ─────────────────────────────────────────────────
  const cookies = new Map();
  const pedir = async (metodo, url, corpo) => {
    const hd = { Origin: BASE };
    if (cookies.size) hd.Cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    if (corpo !== undefined) hd['Content-Type'] = 'application/json';
    const res = await fetch(BASE + url, { method: metodo, headers: hd, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    for (const sc of res.headers.getSetCookie()) { const [par] = sc.split(';'); const i = par.indexOf('='); cookies.set(par.slice(0, i).trim(), par.slice(i + 1).trim()); }
    const buf = Buffer.from(await res.arrayBuffer());
    let dados = null;
    try { dados = JSON.parse(buf.toString('utf8')); } catch (x) { /* imagem */ }
    return { status: res.status, dados, tipo: res.headers.get('content-type') || '', buf };
  };
  await pedir('POST', '/api/login', { password: 'senha-de-teste' });
  let resp = await pedir('GET', `/api/leads/${a.id}/previa/versoes`);
  const cap = resp.dados && resp.dados.versoes && resp.dados.versoes[1] && resp.dados.versoes[1].capturas.find(x => x.nome === 'celular-390-topo.jpg');
  check('rota: as versões do site (os ciclos e as versões, sem o projeto, com as notas e as capturas)',
    resp.status === 200 && resp.dados.ciclos[0].acao === 'ciclo' && resp.dados.versoes.length === 2 && !resp.dados.versoes[0].projeto && resp.dados.versoes[0].notas.length === 10 && cap,
    resp.status);
  resp = await pedir('GET', cap.url);
  check('rota: a captura de uma versão abre (imagem)', resp.status === 200 && /image\/jpeg/.test(resp.tipo) && resp.buf.toString() === 'jpg:celular-390-topo.jpg', resp.status);
  resp = await pedir('GET', `/api/leads/${a.id}/previa/versoes/99/captura/celular-topo.jpg`);
  const resp2 = await pedir('GET', `/api/leads/${a.id}/previa/versoes/1/captura/..%2F..%2Fversoes.json`);
  check('rota: versão que não existe e nome fora do padrão: 404', resp.status === 404 && resp2.status === 404, `${resp.status} ${resp2.status}`);
  resp = await pedir('GET', `/api/leads/${a.id}`);
  const pf = resp.dados && (resp.dados.previa || (resp.dados.lead && resp.dados.lead.previa));
  check('rota: a ficha traz a avaliação nova (método, confirmação, ciclo e as notas medidas) e os botões',
    pf && pf.qualidade.metodo === 'avaliador' && pf.qualidade.confirmada && pf.qualidade.ciclo.rodadas === 1 && pf.qualidade.notas.find(n => n.id === 'desempenho').medido &&
    pf.metodologia && pf.metodologia.corrigir === '' && pf.conferencia.testes.length === 4, JSON.stringify(pf && pf.metodologia));
  resp = await pedir('POST', `/api/leads/${env.id}/qualidade/ciclo`);
  const resp3 = await pedir('POST', `/api/leads/${a.id}/qualidade/inventada`);
  check('rota: Avaliar e corrigir num site enviado dá 409; ação desconhecida, 400', resp.status === 409 && resp3.status === 400, `${resp.status} ${resp3.status}`);
  resp = await pedir('PUT', '/api/settings', { rodadasQualidade: 9 });
  const resp4 = await pedir('PUT', '/api/settings', { rodadasQualidade: 3, metodologiaNova: false });
  check('rota: as rodadas vão de 1 a 8; a metodologia nova liga e desliga em Mensagens e IA',
    resp.status === 400 && resp4.status === 200 && resp4.dados.rodadasQualidade === 3 && resp4.dados.metodologiaNova === false, `${resp.status} ${resp4.status} ${JSON.stringify(resp4.dados)}`);
  ajustar({ rodadasQualidade: 5 });
  fila(r, [{}]);
  resp = await pedir('POST', `/api/leads/${r.id}/qualidade/reavaliar`);
  for (let i = 0; i < 200 && previa.montando(r); i++) await pausa(25);
  check('rota: Reavaliar pela tela começa em segundo plano e termina', resp.status === 200 && !previa.montando(r) && ultimoCiclo(r).acao === 'reavaliar', resp.status);

  // ─── 9. Reinício no meio: o site volta a ser o de antes do ciclo ───────────
  const antesDoCiclo = copia(c.previa.projeto);
  c.cicloQualidade = { inicio: new Date().toISOString(), acao: 'ciclo', projeto: antesDoCiclo };
  c.previa.projeto = { ...c.previa.projeto, textos: { ...c.previa.projeto.textos, hero: { ...(c.previa.projeto.textos.hero || {}), titulo: 'Versão em teste' } } };
  previa.iniciar();
  check('reinício no meio do ciclo: o site volta a ser o de antes, com o aviso no histórico',
    !c.cicloQualidade && ciclo.hashDe(c.previa.projeto) === ciclo.hashDe(antesDoCiclo) && hist(c).some(h => /o sistema reiniciou no meio/.test(h)));

  // ─── 10. A metodologia nova dentro da montagem, o Refazer site e o robô ────
  // Um site do motor novo ainda com a revisão de antes (para o robô) e os outros fora do robô
  const m = await criar('qc-m', 'Barbearia Ciclo Robo');
  ajustar({ metodologiaNova: true });
  const k = await criar('qc-k', 'Barbearia Ciclo Montagem');
  check('montagem com a metodologia nova: o ciclo no lugar da revisão de antes (avaliação nova, confirmada, aprovada) e a mensagem escrita',
    !REV.chamadas.includes(k.id) && k.previa.qualidade.metodo === 'avaliador' && k.previa.qualidade.confirmada && previa.status(k) === 'aprovado' &&
    arq(k).versoes.length === 1 && arq(k).versoes[0].publicada && Boolean(k.ia && k.ia.mensagem) && k.previa.custo >= 0.9,
    `${REV.chamadas.includes(k.id)} ${previa.status(k)} ${JSON.stringify(k.previa.qualidade.ciclo)} ${k.previa.custo}`);
  const hashK = ciclo.hashDe(k.previa.projeto);
  ajustar({ rodadasQualidade: 1 });
  fila(k, [{ impacto: 7 }, { impacto: 7 }], [[['titulo', 'maior']]]);
  await previa.refazer(k);
  check('Refazer site com a metodologia nova: o site novo ficou pior (impacto 7), então o anterior continua (com a cópia apagada)',
    ciclo.hashDe(k.previa.projeto) === hashK && previa.status(k) === 'aprovado' && k.refazerQualidade && k.refazerQualidade.resultado === 'mantido' &&
    /não ficou melhor/.test(k.refazerQualidade.motivo) && !fs.existsSync(path.join(storage.DATA_DIR, 'copias-qualidade', k.previa.slug)),
    `${previa.status(k)} ${JSON.stringify(k.refazerQualidade)}`);
  ajustar({ rodadasQualidade: 5 });
  for (const l of leads.all()) if (l !== m) l.autoSkip = true;
  check('robô: com a metodologia nova, o site do motor novo ainda com a revisão de antes espera o ciclo (e não sai sozinho antes); o refazer dos sites com 8 sai',
    previa.esperaQualidade(m) && !previa.esperaNota(m) && !autosend.podeEnviar(m) && !previa.esperaQualidade(a) && previa.painelMotor().qualidade === 1, previa.painelMotor().qualidade);
  check('robô: o próximo da fila para o ciclo é ele', (previa.proximaQualidade(autosend.queue(cfg())) || {}).id === m.id);
  const hoje = previa.refeitosHoje();
  fila(m, [{}, {}]);
  autosend.prepararAFrente(cfg());
  for (let i = 0; i < 400 && (previa.montando(m) || !m.qualidadeRobo || !m.qualidadeRobo.tentadoEm); i++) await pausa(25);
  check('robô: passou o site pelo ciclo (aprovado), uma vez só, contando na cota do dia',
    m.qualidadeRobo && m.qualidadeRobo.resultado === 'aprovado' && m.previa.qualidade.metodo === 'avaliador' && previa.refeitosHoje() === hoje + 1 && !previa.esperaQualidade(m) && ultimoCiclo(m).origem === 'robo',
    JSON.stringify(m.qualidadeRobo));

  // ─── 11. A conferência errada (reconferir): o robô avalia de novo, uma vez, sem reaproveitar a avaliação guardada ───
  const ERRADA = 'Elementos saindo da tela no celular: gbl-txt.gbl-txt.';
  const marcar = (l, avisos) => { l.previa.situacao = 'abaixo_do_padrao'; l.previa.conferencia.avisos = [...avisos]; };
  marcar(m, [ERRADA]);
  m.qualidadeRobo.tentadoEm = new Date(Date.now() - 86400000).toISOString(); // o robô tinha avaliado o site ontem
  const enviado = await criar('qc-rec-env', 'Barbearia Reconferir Enviada');
  marcar(enviado, ['Frases repetidas na página: google maps foto autor da foto (2 vezes).']);
  enviado.contactedAt = new Date().toISOString();
  const aprovado = await criar('qc-rec-apr', 'Barbearia Reconferir Aprovada');
  marcar(aprovado, ['Laterais vazias no computador: 600 px de conteúdo em 37% da largura (localizacao:dividido, duvidas:acordeao).']);
  aprovado.aprovacao = { em: new Date().toISOString() };
  const certo = await criar('qc-rec-ok', 'Barbearia Reconferir Certa');
  marcar(certo, ['Trecho sem foto de 3,2 telas no computador (sobre:tipografico).', 'Laterais vazias no computador: 600 px de conteúdo em 37% da largura (duvidas:acordeao).']);
  for (const l of [enviado, aprovado, certo]) l.autoSkip = true;
  check('reconferir: acha a avaliação feita com a conferência errada (o crédito saindo da tela, a frase repetida do crédito, as laterais do endereço) e só ela',
    previa.conferenciaErrada(m) && previa.conferenciaErrada(enviado) && previa.conferenciaErrada(aprovado) && !previa.conferenciaErrada(certo));
  delete storage.read('settings', {}).migracoes[previa.RECONFERIR]; // o início do teste 9 já marcou a migração (sem nenhum site)
  const marcados = previa.marcarReconferir();
  check('reconferir: ao iniciar, a marca vai só no site abaixo do padrão, não enviado e sem a sua aprovação; uma vez só',
    marcados === 1 && Boolean(m.previa.reconferir) && !enviado.previa.reconferir && !aprovado.previa.reconferir && !certo.previa.reconferir &&
    previa.marcarReconferir() === 0 && storage.read('settings', {}).migracoes[previa.RECONFERIR].empresas === 1, marcados);
  const infoM = await pedir('GET', `/api/leads/${m.id}`);
  const pm = infoM.dados && (infoM.dados.previa || (infoM.dados.lead && infoM.dados.lead.previa));
  check('reconferir: o robô espera passar o site pelo ciclo de novo (mesmo já avaliado e tentado), e a tela avisa',
    previa.esperaQualidade(m) && previa.reconferirPeloRobo(m) && (previa.proximaReconferir(autosend.queue(cfg())) || {}).id === m.id &&
    pm && pm.metodologia && pm.metodologia.reconferir === true, JSON.stringify(pm && pm.metodologia));
  const hoje2 = previa.refeitosHoje();
  const ciclosAntes = arq(m).ciclos.length;
  fila(m, [{}, {}]);
  autosend.prepararAFrente(cfg());
  for (let i = 0; i < 400 && (previa.montando(m) || m.previa.reconferir || !(Date.parse(m.qualidadeRobo.tentadoEm || '') >= Date.parse(storage.read('settings', {}).migracoes[previa.RECONFERIR].em))); i++) await pausa(25);
  const novo = ultimoCiclo(m);
  check('reconferir: o robô conferiu e avaliou de novo (sem reaproveitar a avaliação guardada), a marca saiu e contou na cota do dia',
    arq(m).ciclos.length === ciclosAntes + 1 && novo.origem === 'robo' && !novo.reaproveitada && !m.previa.reconferir &&
    m.qualidadeRobo.resultado === 'aprovado' && previa.refeitosHoje() === hoje2 + 1 && !previa.esperaQualidade(m) && !previa.reconferirPeloRobo(m),
    `${JSON.stringify(m.qualidadeRobo)} ${arq(m).ciclos.length - ciclosAntes} ${previa.refeitosHoje() - hoje2} ${Boolean(m.previa.reconferir)} ${JSON.stringify(novo && { origem: novo.origem, reaproveitada: novo.reaproveitada })}`);
  ajustar({ metodologiaNova: false });
  check('metodologia nova desligada: ninguém espera o ciclo do robô', !leads.all().some(l => previa.esperaQualidade(l)));

  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
