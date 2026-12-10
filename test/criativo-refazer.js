/**
 * Testes do robô refazendo com o motor novo (a direção criativa) os sites feitos antes, nos nichos com o motor ligado
 * (src/previa.js e src/autosend.js), sem internet e sem IA (a IA e a conferência são simuladas; o servidor roda aqui
 * mesmo, para a publicação abrir o link de verdade):
 * - com o motor desligado, nada muda (o robô do padrão novo continua como era);
 * - quem é refeito: site feito antes do motor novo que aparece em Aprovar, não aprovado, não enviado, sem edição sua na
 *   mensagem, sem falha, que não é (nem foi) o padrão; inclui os refeitos com o padrão da semana passada (outra marca);
 * - a cota: até 5 por dia e no máximo metade do limite de sites do dia; um por vez, dentro do limite do dia;
 * - refeito: mesmo link, a direção criativa, a mensagem reescrita e o histórico (a cópia some);
 * - a cópia volta quando a montagem falha, quando a IA não monta o projeto, quando o site novo sai com erro e depois de
 *   um reinício no meio; depois de uma dessas, não tenta de novo; falta de crédito: volta e tenta depois;
 * - no modo automático, o site feito antes espera ser refeito antes de sair sozinho;
 * - a barbearia: com o motor desligado nela, nada muda; ligado, o mesmo robô, as mesmas regras e a mesma cota do dia
 *   (uma só para os nichos); refeita com a direção da barbearia, o mesmo link, o agendamento e o painel da
 *   demonstração no ar; a cópia volta quando dá errado; parecida demais com um site anterior, não sai sozinha;
 * - a pizzaria: com o motor desligado nela, nada muda; ligado, o mesmo robô, as mesmas regras e a mesma cota; refeita com
 *   a direção da pizzaria (o cardápio e o pedido no plano), o mesmo link, o formulário do pedido no ar e sem agendamento
 *   nem painel; a cópia volta quando dá errado; parecida demais com um site anterior, não sai sozinha.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORTA = 6700 + Math.floor(Math.random() * 300);
process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.ADMIN_PASSWORD = 'senha-de-teste';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'criativo-refazer-'));
process.env.PORT = String(PORTA);
process.env.PREVIA_URL = `http://127.0.0.1:${PORTA}`;
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const pj = require('../src/site/projeto');
const revisao = require('../src/site/revisao');
const QO = require('../src/site/qa-odontologia');
const D = require('../src/site/criativo/dna');
const pv3 = require('../src/site/criativo/prompt');
const motor = require('../src/site/criativo/motor');
const fx = require('./fixtures/sites');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const semHistorico = (p) => JSON.stringify({ ...p, historico: undefined });

(async () => {
  const ia = require('../src/ia');
  const qa = require('../src/site/qa');
  const volume = require('../src/volume');
  const storage = require('../src/storage');
  const leads = require('../src/leads');
  const previa = require('../src/previa');
  const fotos = require('../src/site/fotos');
  const autosend = require('../src/autosend');

  // IA simulada: o projeto de hoje (motor desligado), a direção criativa (motor novo), a revisão com 9 e a mensagem
  const IA = { velho: 0, v3: 0, mensagens: 0, erro: null };
  ia.configurada = () => true;
  ia.limiteAtingido = () => '';
  ia.projetarSite = async (lead) => {
    IA.velho++;
    if (IA.erro) throw IA.erro;
    const base = lead.segment === 'pizzaria' ? fx.PROJETO_PIZZARIA : JSON.parse(JSON.stringify(fx.PROJETO_CLINICA).replace(/Clínica Sorriso Leve|Sorriso Leve/g, lead.name));
    return { projeto: pj.conferir(copia(base), lead, { totalFotos: 0 }).projeto, custo: 0 };
  };
  ia.projetarSiteV3 = async (lead, opts = {}) => {
    IA.v3++;
    if (IA.erro) throw IA.erro;
    const bb = lead.segment === 'barbearia';
    const pz = lead.segment === 'pizzaria';
    const base = bb ? JSON.parse(JSON.stringify(fx.PROJETO_BARBEARIA).split('Barbearia Seu Zeca').join(lead.name))
      : pz ? JSON.parse(JSON.stringify(fx.PROJETO_PIZZARIA).split('Pizzaria Dom Bastião').join(lead.name))
        : JSON.parse(JSON.stringify(fx.PROJETO_CLINICA).replace(/Clínica Sorriso Leve|Sorriso Leve/g, lead.name));
    const PLANO_BB = [['servicos', 'tabela'], ['equipe', 'lista'], ['agende', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'tipografico'], ['rodape', 'colunas']];
    const PLANO_PZ = [['cardapio', 'lista'], ['como', 'numerado'], ['pedido', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'tipografico'], ['rodape', 'colunas']];
    const PLANO_OD = [['tratamentos', 'cartoes'], ['clinica', 'lado'], ['momentos', 'linha_tempo'], ['agende', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'dividido'], ['rodape', 'colunas']];
    const j = {
      analise: base.analise,
      criativo: {
        direcao: 'moderna', conceito: 'Precisão acolhedora', resumo: 'Uma clínica de bairro com agenda aberta.', porque: 'Atende de segunda a sábado no centro.',
        personalidade: 'direta e gentil', sensacao: 'confiança', modo: 'claro', cor_fundo: '#f7f5f2', cor_texto: '#1b1d1f', cor_marca: '#1f6f78', cor_destaque: '#e0a03a', cor_escura: '#13262a',
        tipografia: '', detalhe: '', elementos: ['geometricas', 'selos'], primeira_dobra: 'dividida', cabecalho: 'barra', barra_celular: 'dupla', titulos: 'numerado',
        botao_forma: 'pilula', botao_preenchimento: 'solido', botao_caixa: 'normal', separador: 'linha', ritmo: 'alternado', respiro: 'medio', grade: 'assimetrica', cantos: 'redondos',
        movimento: 'subir', intensidade: 'media', foto_tratamento: 'natural', foto_enquadramento: 'fechado', secundario: 'whatsapp',
        plano: (bb ? PLANO_BB : pz ? PLANO_PZ : PLANO_OD).map(([secao, desenho]) => ({ secao, desenho, tom: '' })),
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
  // Notas 10 e, na conferência abaixo, as evidências da conferência nova: os sites passam no padrão 9,5 (o que segura
  // um site é a regra que cada teste confere)
  const notas10 = { notas: Object.fromEntries(revisao.IDS.map(id => [id, { nota: 10, motivo: '', correcao: '' }])), resumo: 'Bom.' };
  ia.revisarSite = async () => ({ json: copia(notas10), custo: 0 });
  ia.preparar = async (lead) => { IA.mensagens++; lead.ia = { mensagem: `Mensagem ${IA.mensagens} para ${lead.name}.` }; };
  ia.pronta = (lead) => (lead && lead.ia && lead.ia.mensagem) || null; // a mensagem simulada já está pronta
  volume.atual = () => ({ persistente: true });

  // Conferência simulada: as capturas de sempre e medições sem problema (QA.erro: o site sai com erro técnico), sem
  // assinatura (a comparação com os anteriores tem os testes dela)
  const QA = { erro: '', lancar: false };
  qa.conferir = async (url, opts = {}) => {
    if (QA.lancar) throw new Error('O navegador caiu (teste).');
    fs.mkdirSync(opts.pasta, { recursive: true });
    for (const n of ['celular-topo.jpg', 'computador-topo.jpg', 'computador-parte-1.jpg', 'celular-folha-1.jpg']) fs.writeFileSync(path.join(opts.pasta, n), `jpg:${n}`);
    const medidas = opts.odonto ? { 360: { vazios: [], convites: { total: 3, dobra: true } }, 1440: { vazios: [], laterais: [], convites: { total: 3, dobra: true } } } : {};
    const av = QO.avaliar(medidas);
    return {
      disponivel: true, ok: !QA.erro, erros: QA.erro ? [QA.erro] : [], avisos: [], tetos: {}, medidas: {}, interacoes: {}, capturas: ['celular-topo.jpg', 'computador-topo.jpg'], duracaoMs: 1,
      telas: [360, 390, 430, 768, 1440], testes: [{ nome: 'menu', largura: 390, essencial: true, ok: true }], demonstracao: { ok: true, falta: [] }, textos: { suspeitos: [], secoes: [] },
      ...(opts.odonto ? { odonto: { medidas, problemas: av.problemas, avisos: av.avisos, erro: '' } } : {})
    };
  };
  qa.assinaturas = async (lista) => lista.map(x => ({ url: x.url, erro: 'sem navegador (teste)' }));

  // O servidor, aqui mesmo (a publicação abre o link público de verdade)
  require('../server.js');
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${process.env.PREVIA_URL}/api/health`)).ok) break; } catch (e) { /* subindo */ } await pausa(50); }

  const st = storage.read('settings', {});
  Object.assign(st, { senderName: 'Ana', sitesPorDia: 50, aprovarAntes: true });
  storage.save('settings');
  const cfg = () => ({ ...autosend.config(), enabled: true });

  // Sites feitos antes do motor novo (montados com o motor desligado): sem estrutura própria (antes da semana passada)
  // ou com ela (da semana passada). Os nomes são curtos: entram nos textos da IA simulada, que têm tamanho máximo
  let tel = 0;
  const criar = async (id, nome, { antiga = true, naFila = true, base = fx.CLINICA } = {}) => {
    tel++;
    const lead = { ...copia(base), id, name: nome, photos: [], status: 'novo', mobile: naFila, phone: `(31) 98888-${String(1000 + tel)}` };
    leads.all().push(lead);
    const nicho = lead.segment;
    const ligado = motor.LIGADOS.has(nicho);
    motor.ligar(nicho, false);
    try { await previa.preparar(lead, { motivo: 'manual' }); } finally { motor.ligar(nicho, ligado); }
    if (antiga && lead.previa.projeto.arte) { delete lead.previa.projeto.arte; storage.save('leads'); }
    return lead;
  };
  const historico = (lead) => (lead.previa.historico || []).map(h => `${h.tipo}: ${h.detalhe}`);
  const esperar = async (lead) => { for (let i = 0; i < 300 && (previa.montando(lead) || (lead.refazerCriativo && lead.refazerCriativo.copia)); i++) await pausa(25); };
  const marcador = (lead) => path.join(fotos.pastaDaPrevia(lead.previa.slug), 'marcador.txt');
  const ontem = () => new Date(Date.now() - 26 * 3600000).toISOString();

  const a = await criar('mot-a', 'Clínica Motor A');
  const b = await criar('mot-b', 'Clínica Motor B', { antiga: false, naFila: false });
  b.refazerPadrao = { tentadoEm: ontem(), resultado: 'refeito' }; // refeito pelo robô com o padrão da semana passada
  const aprovada = await criar('mot-aprovada', 'Clínica Motor Aprovada');
  aprovada.aprovacao = { em: new Date().toISOString(), mensagem: 'x', versaoSite: aprovada.previa.versaoSite };
  const enviada = await criar('mot-enviada', 'Clínica Motor Enviada');
  enviada.contactedAt = new Date().toISOString();
  const editada = await criar('mot-editada', 'Clínica Motor Editada');
  editada.ia = { mensagem: 'Mensagem que você editou.', editada: true };
  const foiPadrao = await criar('mot-foi-padrao', 'Clínica Motor Padrão');
  foiPadrao.previa.foiPadrao = true;
  const comFalha = await criar('mot-falha-pendente', 'Clínica Motor Pendente');
  comFalha.previaFalha = { em: new Date().toISOString(), tipo: 'erro', motivo: 'teste' };
  const vencida = await criar('mot-vencida', 'Clínica Motor Vencida');
  vencida.previa.expiraEm = ontem();
  const noMeio = await criar('mot-no-meio', 'Clínica Motor No Meio');
  noMeio.refazerPadrao = { inicio: new Date().toISOString(), copia: { previa: copia(noMeio.previa), ia: copia(noMeio.ia) } };
  const pizza = await criar('mot-pizza', 'Pizzaria Teste Motor', { base: fx.PIZZARIA });
  storage.save('leads');
  const fora = [aprovada, enviada, editada, foiPadrao, comFalha, vencida, noMeio, pizza];
  check('montagem de teste: os sites de antes estão publicados, sem a direção criativa (com e sem a estrutura da semana passada)',
    [a, b, aprovada, editada, foiPadrao].every(l => l.previa.situacao === 'publicada' && !D.criativoDe(l.previa.projeto)) && !a.previa.projeto.arte && b.previa.projeto.arte && IA.v3 === 0,
    [a, b].map(l => `${l.previa.situacao} ${l.previa.linkErro || ''}`).join(' | '));

  // 1. Motor desligado (como era antes de ligar a odontologia, e a volta atrás, se precisar): ninguém espera o motor novo
  // e o robô do padrão novo continua como era. A barbearia fica desligada até a parte dela (3)
  const barbeariaLigada = motor.LIGADOS.has('barbearia');
  const pizzariaLigada = motor.LIGADOS.has('pizzaria');
  motor.ligar('barbearia', false);
  motor.ligar('pizzaria', false);
  motor.ligar('odontologia', false);
  check('motor desligado: ninguém espera o motor novo, a aba Aprovar não mostra nada e o robô do padrão novo continua valendo',
    ![a, b, ...fora].some(l => previa.esperaMotorNovo(l)) && previa.painelMotor() === null && previa.proximaMotorNovo(autosend.queue(cfg())) === null &&
    previa.esperaPadraoNovo(a) && !previa.esperaPadraoNovo(b) && previa.info(a).esperaMotor === false);
  st.aprovarAntes = false;
  storage.save('settings');
  // A regra das fotos reais (absoluta): com o motor desligado, nenhum site do modelo de antes sai sozinho (nem o do padrão
  // da semana passada: ele não tem as fotos reais da empresa nem a marca de nada desenhado no lugar de foto)
  check('motor desligado, modo automático: pela regra das fotos reais, nenhum site do modelo de antes sai sozinho', !autosend.podeEnviar(b) && !autosend.podeEnviar(a) && previa.pronta(b) && !previa.soFotosReais(b));
  st.aprovarAntes = true;
  storage.save('settings');

  // 2. Motor ligado na odontologia
  motor.ligar('odontologia');
  check('quem espera o motor novo: os de antes, com e sem a estrutura da semana passada (inclusive o refeito pelo robô do padrão)',
    previa.esperaMotorNovo(a) && previa.esperaMotorNovo(b));
  check('não esperam: a aprovada, a enviada, a de mensagem editada, a que foi padrão, a com falha pendente, a vencida, a do padrão no meio e a pizzaria (motor desligado nela)',
    fora.every(l => !previa.esperaMotorNovo(l)), fora.filter(l => previa.esperaMotorNovo(l)).map(l => l.id).join(', '));
  check('com o motor ligado, o robô do padrão novo cede a vez (ninguém espera os dois)', !previa.esperaPadraoNovo(a) && previa.proximaPadraoNovo(autosend.queue(cfg())) === null);
  const pm0 = previa.painelMotor();
  check('aba Aprovar: quantos esperam e a cota do dia (até 5)', pm0 && pm0.esperando === 2 && pm0.hoje === 0 && pm0.porDia === 5 && pm0.nichos.join() === 'odontologia', JSON.stringify(pm0));
  check('ficha: o site marcado como "espera o motor novo" (e os outros não)', previa.info(a).esperaMotor === true && previa.info(aprovada).esperaMotor === false);
  const cota = (n) => { st.sitesPorDia = n; storage.save('settings'); return previa.refazerPorDia(); };
  check('a cota: até 5 por dia e no máximo metade do limite de sites (50 → 5, 6 → 3, 2 → 1, 1 → 0)', cota(50) === 5 && cota(6) === 3 && cota(2) === 1 && cota(1) === 0);
  check('com o limite de 1 site por dia, o robô não refaz e ninguém espera (o site segue as regras de sempre)', !previa.esperaMotorNovo(a) && previa.proximaMotorNovo(autosend.queue(cfg())) === null);
  cota(50);
  st.aprovarAntes = false;
  storage.save('settings');
  check('modo automático: o site feito antes espera ser refeito antes de sair sozinho', previa.pronta(a) && !autosend.podeEnviar(a) && !autosend.podeEnviar(b));
  st.aprovarAntes = true;
  storage.save('settings');
  check('limite do dia: com o limite atingido, o robô não começa', (() => { st.sitesPorDia = previa.sitesHoje(); storage.save('settings'); autosend.prepararAFrente(cfg()); return !previa.montando(a) && !a.refazerCriativo; })());
  cota(50);

  // a) Refeito: o da fila primeiro, mesmo link, a direção criativa, mensagem reescrita e o histórico
  fs.writeFileSync(marcador(a), 'site anterior');
  const slugA = a.previa.slug;
  const versaoA = a.previa.versaoSite;
  const msgs = IA.mensagens;
  const velhoAntes = IA.velho;
  autosend.prepararAFrente(cfg());
  check('um por vez: com um site sendo refeito, o robô não começa outro', previa.montando(a) && (() => { autosend.prepararAFrente(cfg()); return !previa.montando(b); })());
  await esperar(a);
  check('refeito: o da fila primeiro, com o mesmo link, a direção criativa e a versão nova (pelo pedido novo à IA)',
    a.previa.slug === slugA && D.criativoDe(a.previa.projeto) && a.previa.versaoSite === versaoA + 1 && a.previa.situacao === 'publicada' &&
    a.refazerCriativo && a.refazerCriativo.resultado === 'refeito' && IA.v3 === 1 && IA.velho === velhoAntes && !previa.montando(b),
    `${a.previa.slug} ${Boolean(D.criativoDe(a.previa.projeto))} ${a.previa.situacao} ${JSON.stringify(a.refazerCriativo)} v3 ${IA.v3}`);
  check('refeito: a mensagem é reescrita com o link e o histórico registra (a cópia some)',
    IA.mensagens === msgs + 1 && historico(a).some(h => /^motor_novo: Refeito com o motor novo: direção criativa própria/.test(h)) && !fs.existsSync(path.join(storage.DATA_DIR, 'copias-motor', slugA)),
    historico(a).slice(-3).join(' | '));
  check('refeito: não espera de novo, conta na cota do dia e a ficha mostra a direção criativa',
    !previa.esperaMotorNovo(a) && previa.refeitosHoje() === 1 && previa.info(a).criativo && previa.info(a).esperaMotor === false);

  // b) Depois, o que não está na fila (aparece em Aprovar), refeito na semana passada com o padrão
  autosend.prepararAFrente(cfg());
  await esperar(b);
  check('depois, o que está só em Aprovar (o refeito com o padrão da semana passada ganha a marca nova; a antiga fica)',
    b.refazerCriativo && b.refazerCriativo.resultado === 'refeito' && D.criativoDe(b.previa.projeto) && b.refazerPadrao.resultado === 'refeito',
    JSON.stringify({ c: b.refazerCriativo, p: b.refazerPadrao }));
  check('não toca em quem não espera',
    fora.every(l => !l.refazerCriativo && !D.criativoDe(l.previa.projeto)) && editada.ia.mensagem === 'Mensagem que você editou.');
  check('sem mais nenhum para refazer: a aba Aprovar não mostra espera e o robô passa para as empresas novas',
    previa.painelMotor().esperando === 0 && previa.proximaMotorNovo(autosend.queue(cfg())) === null && previa.painelMotor().hoje === 2);

  // c) A cota do dia: com a cota cheia, o robô não pega o próximo; no dia seguinte, volta a pegar
  const c1 = await criar('mot-c1', 'Clínica Motor C1');
  const c2 = await criar('mot-c2', 'Clínica Motor C2');
  cota(4); // metade de 4 = 2: os 2 de hoje já enchem a cota
  check('cota cheia (2 hoje, cota 2): o robô não pega o próximo, e a aba Aprovar mostra quantos esperam',
    previa.esperaMotorNovo(c1) && previa.proximaMotorNovo(autosend.queue(cfg())) === null && previa.painelMotor().esperando === 2 && previa.painelMotor().hoje === 2);
  const [ta, tb] = [a.refazerCriativo.tentadoEm, b.refazerCriativo.tentadoEm];
  a.refazerCriativo.tentadoEm = ontem();
  b.refazerCriativo.tentadoEm = ontem();
  const proxima = previa.proximaMotorNovo(autosend.queue(cfg()));
  check('no dia seguinte, a cota volta: o próximo é da fila', previa.refeitosHoje() === 0 && proxima && [c1.id, c2.id].includes(proxima.id), proxima && proxima.id);
  a.refazerCriativo.tentadoEm = ta;
  b.refazerCriativo.tentadoEm = tb;
  cota(50);

  // d) A cópia volta: a montagem falha, a IA não monta o projeto, o site novo sai com erro e o reinício no meio
  const restaurada = async (id, nome, prepara, desfaz, esperado, base = fx.CLINICA) => {
    const l = await criar(id, nome, { base });
    fs.writeFileSync(marcador(l), `anterior de ${id}`);
    const antes = copia(l.previa);
    const iaAntes = copia(l.ia);
    prepara();
    await previa.refazerComMotor(l).catch(() => {});
    desfaz();
    const h = historico(l);
    const mesmo = semHistorico(l.previa) === semHistorico(antes);
    check(`a cópia volta (${nome.replace(/^(Clínica|Barbearia|Pizzaria) Motor /, base === fx.BARBEARIA ? 'barbearia, ' : base === fx.PIZZARIA ? 'pizzaria, ' : '')}): o site, a mensagem e os arquivos de antes, e o histórico explica`,
      mesmo && JSON.stringify(l.ia) === JSON.stringify(iaAntes) && fs.readFileSync(marcador(l), 'utf8') === `anterior de ${id}` && !l.previaFalha &&
      l.refazerCriativo && l.refazerCriativo.resultado === 'mantido' && esperado.test(l.refazerCriativo.motivo) &&
      h.some(x => /^motor_novo: Não deu para refazer com o motor novo \(.+\); o site anterior continua\.$/.test(x)) &&
      !fs.existsSync(path.join(storage.DATA_DIR, 'copias-motor', l.previa.slug)),
      `${mesmo} ${JSON.stringify(l.refazerCriativo)} ${h.slice(-2).join(' | ')}`);
    check(`depois da falha (${nome.replace(/^(Clínica|Barbearia|Pizzaria) Motor /, base === fx.BARBEARIA ? 'barbearia, ' : base === fx.PIZZARIA ? 'pizzaria, ' : '')}), não tenta de novo`, !previa.esperaMotorNovo(l));
    return l;
  };
  await restaurada('mot-r-falha', 'Clínica Motor Falha', () => { QA.lancar = true; }, () => { QA.lancar = false; }, /O navegador caiu/);
  await restaurada('mot-r-sem-ia', 'Clínica Motor Sem IA', () => { IA.erro = Object.assign(new Error('Resposta fora do formato (teste).'), { tipo: 'formato' }); }, () => { IA.erro = null; }, /a IA não montou o projeto/);
  await restaurada('mot-r-erro', 'Clínica Motor Erro', () => { QA.erro = 'Imagem quebrada (teste).'; }, () => { QA.erro = ''; }, /o site novo saiu com erro/);

  // Falta de crédito (ou o limite): a cópia volta, o erro sobe e o robô tenta de novo depois (não conta na cota)
  const cred = await criar('mot-credito', 'Clínica Motor Crédito');
  const antesCred = copia(cred.previa);
  const hojeAntes = previa.refeitosHoje();
  IA.erro = Object.assign(new Error('Sem créditos (teste).'), { tipo: 'pausa' });
  let subiu = null;
  await previa.refazerComMotor(cred).catch(e => { subiu = e; });
  IA.erro = null;
  check('sem crédito: a cópia volta, o erro sobe para o robô pausar e o site continua esperando (não conta na cota)',
    subiu && subiu.tipo === 'pausa' && !cred.refazerCriativo && previa.esperaMotorNovo(cred) && semHistorico(cred.previa) === semHistorico(antesCred) && previa.refeitosHoje() === hojeAntes);

  // Reinício no meio: a montagem trocou o site e o sistema caiu antes de terminar
  const meio = await criar('mot-reinicio', 'Clínica Motor Reinício');
  fs.writeFileSync(marcador(meio), 'anterior de mot-reinicio');
  const antesMeio = copia(meio.previa);
  const iaMeio = copia(meio.ia);
  fs.cpSync(fotos.pastaDaPrevia(meio.previa.slug), path.join(storage.DATA_DIR, 'copias-motor', meio.previa.slug), { recursive: true });
  meio.refazerCriativo = { inicio: new Date().toISOString(), copia: { previa: copia(meio.previa), ia: copia(meio.ia) } };
  meio.previa = { ...copia(meio.previa), situacao: 'montando', versaoSite: meio.previa.versaoSite + 1, projeto: { ...meio.previa.projeto, criativo: { v: 1 } } };
  meio.ia = { mensagem: 'Mensagem nova pela metade.' };
  meio.montagem = { inicio: new Date().toISOString(), motivo: 'motor' };
  fs.writeFileSync(marcador(meio), 'site novo pela metade');
  previa.iniciar();
  check('reinício no meio: o site anterior volta (a prévia, a mensagem e os arquivos), sem "montagem interrompida", e não tenta de novo',
    semHistorico(meio.previa) === semHistorico(antesMeio) && JSON.stringify(meio.ia) === JSON.stringify(iaMeio) &&
    fs.readFileSync(marcador(meio), 'utf8') === 'anterior de mot-reinicio' && !meio.montagem && !meio.previaFalha &&
    meio.refazerCriativo.resultado === 'mantido' && /reiniciou/.test(meio.refazerCriativo.motivo) && !previa.esperaMotorNovo(meio) &&
    !fs.existsSync(path.join(storage.DATA_DIR, 'copias-motor', meio.previa.slug)),
    JSON.stringify(meio.refazerCriativo));

  // 3. A barbearia no motor novo: o mesmo robô, as mesmas regras e a mesma cota do dia (uma só para os nichos)
  const bbA = await criar('mot-bb-a', 'Barbearia Motor A', { base: fx.BARBEARIA });
  const bbEnviada = await criar('mot-bb-enviada', 'Barbearia Motor Enviada', { base: fx.BARBEARIA });
  bbEnviada.contactedAt = new Date().toISOString();
  storage.save('leads');
  check('barbearia, montagem de teste: os sites de antes estão publicados, sem a direção criativa',
    [bbA, bbEnviada].every(l => l.previa.situacao === 'publicada' && !D.criativoDe(l.previa.projeto)), [bbA, bbEnviada].map(l => `${l.previa.situacao} ${l.previa.linkErro || ''}`).join(' | '));
  check('barbearia, motor desligado nela: o site feito antes não espera o motor novo (a aba Aprovar mostra só a odontologia)',
    !previa.esperaMotorNovo(bbA) && previa.painelMotor().nichos.join() === 'odontologia');
  motor.ligar('barbearia');
  check('barbearia, motor ligado: o site feito antes espera ser refeito (a enviada não) e a aba Aprovar mostra os dois nichos',
    previa.esperaMotorNovo(bbA) && !previa.esperaMotorNovo(bbEnviada) && previa.painelMotor().nichos.join() === 'odontologia,barbearia', JSON.stringify(previa.painelMotor()));
  st.aprovarAntes = false;
  storage.save('settings');
  check('barbearia, modo automático: o site feito antes espera ser refeito antes de sair sozinho', previa.pronta(bbA) && !autosend.podeEnviar(bbA));
  st.aprovarAntes = true;
  storage.save('settings');
  cota(Math.max(2, previa.refeitosHoje() * 2));
  check('barbearia, a cota do dia é uma só para os nichos: com ela cheia, o robô não pega a barbearia',
    previa.refeitosHoje() >= previa.refazerPorDia() && previa.esperaMotorNovo(bbA) && previa.proximaMotorNovo(autosend.queue(cfg())) === null, `${previa.refeitosHoje()} de ${previa.refazerPorDia()}`);
  cota(50);
  fs.writeFileSync(marcador(bbA), 'site anterior');
  const slugBb = bbA.previa.slug;
  const versaoBb = bbA.previa.versaoSite;
  const v3Bb = IA.v3;
  const msgsBb = IA.mensagens;
  await previa.refazerComMotor(bbA);
  const dnaBb = D.criativoDe(bbA.previa.projeto);
  check('barbearia refeita: o mesmo link, a direção criativa da barbearia (os serviços e a equipe no plano, sem a estrutura da odontologia), a versão nova, a mensagem reescrita e o histórico',
    bbA.previa.slug === slugBb && dnaBb && dnaBb.nicho === 'barbearia' && dnaBb.plano.some(x => x.secao === 'servicos') && dnaBb.plano.some(x => x.secao === 'equipe') && !bbA.previa.projeto.arte
      && bbA.previa.versaoSite === versaoBb + 1 && bbA.previa.situacao === 'publicada' && bbA.refazerCriativo && bbA.refazerCriativo.resultado === 'refeito' && IA.v3 === v3Bb + 1
      && IA.mensagens === msgsBb + 1 && historico(bbA).some(h => /^motor_novo: Refeito com o motor novo/.test(h)) && !fs.existsSync(path.join(storage.DATA_DIR, 'copias-motor', slugBb)),
    `${bbA.previa.situacao} ${JSON.stringify(bbA.refazerCriativo)} ${dnaBb ? dnaBb.plano.map(x => x.secao).join('>') : 'sem dna'} | ${historico(bbA).slice(-2).join(' | ')}`);
  const abrir = async (resto) => { const r = await fetch(`${process.env.PREVIA_URL}/p/${slugBb}${resto}`, { headers: qa.cabecalhos() }); return { status: r.status, html: await r.text() }; };
  const [site, agendar, painel] = [await abrir(''), await abrir('/agendar'), await abrir('/painel')];
  check('barbearia refeita: o site novo no ar (o motor novo), com os convites para o agendamento da demonstração; o agendamento e o painel do dono abrem',
    site.status === 200 && /<html[^>]*class="[^"]*\bv3\b/.test(site.html) && site.html.includes(`href="/p/${slugBb}/agendar`) && agendar.status === 200 && painel.status === 200,
    `${site.status} ${agendar.status} ${painel.status} ${(site.html.match(/<html[^>]*>/) || [''])[0]}`);
  check('barbearia refeita: não espera de novo e a ficha mostra a direção criativa', !previa.esperaMotorNovo(bbA) && previa.info(bbA).criativo && previa.info(bbA).esperaMotor === false);
  // Parecida demais com um site anterior: não sai sozinha (nem aprovada no padrão 9,5); só com a sua aprovação
  st.aprovarAntes = false;
  storage.save('settings');
  const podiaSair = autosend.podeEnviar(bbA);
  bbA.previa.semelhanca = { ...(bbA.previa.semelhanca || {}), parecido: true };
  const parecidaSai = autosend.podeEnviar(bbA);
  previa.aprovar(bbA);
  const aprovadaSai = autosend.podeEnviar(bbA);
  previa.desaprovar(bbA);
  delete bbA.previa.semelhanca.parecido;
  st.aprovarAntes = true;
  storage.save('settings');
  check('barbearia refeita, modo automático: aprovada no padrão 9,5, sai sozinha; parecida demais com um site anterior, não sai (só com a sua aprovação)',
    podiaSair && !parecidaSai && aprovadaSai, JSON.stringify({ podiaSair, parecidaSai, aprovadaSai }));
  await restaurada('mot-bb-falha', 'Barbearia Motor Falha', () => { QA.lancar = true; }, () => { QA.lancar = false; }, /O navegador caiu/, fx.BARBEARIA);
  await restaurada('mot-bb-sem-ia', 'Barbearia Motor Sem IA', () => { IA.erro = Object.assign(new Error('Resposta fora do formato (teste).'), { tipo: 'formato' }); }, () => { IA.erro = null; }, /a IA não montou o projeto/, fx.BARBEARIA);

  // 4. A pizzaria no motor novo: o mesmo robô, as mesmas regras e a mesma cota do dia (a pizzaria do começo do teste)
  check('pizzaria, motor desligado nela: o site feito antes não espera o motor novo (a aba Aprovar mostra a odontologia e a barbearia)',
    pizza.previa.situacao === 'publicada' && !D.criativoDe(pizza.previa.projeto) && !previa.esperaMotorNovo(pizza) && previa.painelMotor().nichos.join() === 'odontologia,barbearia');
  motor.ligar('pizzaria');
  check('pizzaria, motor ligado: o site feito antes espera ser refeito e a aba Aprovar mostra os três nichos',
    previa.esperaMotorNovo(pizza) && previa.painelMotor().nichos.join() === 'odontologia,barbearia,pizzaria', JSON.stringify(previa.painelMotor()));
  st.aprovarAntes = false;
  storage.save('settings');
  check('pizzaria, modo automático: o site feito antes espera ser refeito antes de sair sozinho', previa.pronta(pizza) && !autosend.podeEnviar(pizza));
  st.aprovarAntes = true;
  storage.save('settings');
  cota(Math.max(2, previa.refeitosHoje() * 2));
  check('pizzaria, a cota do dia é uma só para os nichos: com ela cheia, o robô não pega a pizzaria',
    previa.refeitosHoje() >= previa.refazerPorDia() && previa.esperaMotorNovo(pizza) && previa.proximaMotorNovo(autosend.queue(cfg())) === null, `${previa.refeitosHoje()} de ${previa.refazerPorDia()}`);
  cota(50);
  fs.writeFileSync(marcador(pizza), 'site anterior');
  const slugPz = pizza.previa.slug;
  const versaoPz = pizza.previa.versaoSite;
  const v3Pz = IA.v3;
  const msgsPz = IA.mensagens;
  await previa.refazerComMotor(pizza);
  const dnaPz = D.criativoDe(pizza.previa.projeto);
  check('pizzaria refeita: o mesmo link, a direção criativa da pizzaria (o cardápio e o pedido no plano, sem agenda nem equipe), a versão nova, a mensagem reescrita e o histórico',
    pizza.previa.slug === slugPz && dnaPz && dnaPz.nicho === 'pizzaria' && dnaPz.plano.some(x => x.secao === 'cardapio') && dnaPz.plano.some(x => x.secao === 'pedido') && !dnaPz.plano.some(x => /agend|equipe/.test(x.secao))
      && pizza.previa.versaoSite === versaoPz + 1 && pizza.previa.situacao === 'publicada' && pizza.refazerCriativo && pizza.refazerCriativo.resultado === 'refeito' && IA.v3 === v3Pz + 1
      && IA.mensagens === msgsPz + 1 && historico(pizza).some(h => /^motor_novo: Refeito com o motor novo/.test(h)) && !fs.existsSync(path.join(storage.DATA_DIR, 'copias-motor', slugPz)),
    `${pizza.previa.situacao} ${JSON.stringify(pizza.refazerCriativo)} ${dnaPz ? dnaPz.plano.map(x => x.secao).join('>') : 'sem dna'} | ${historico(pizza).slice(-2).join(' | ')}`);
  const abrirPz = async (resto) => { const r = await fetch(`${process.env.PREVIA_URL}/p/${slugPz}${resto}`, { headers: qa.cabecalhos() }); return { status: r.status, html: await r.text() }; };
  const [sitePz, agendarPz, painelPz, cardapioPz] = [await abrirPz(''), await abrirPz('/agendar'), await abrirPz('/painel'), await abrirPz('/cardapio')];
  check('pizzaria refeita: o site novo no ar (o motor novo), com os pedidos online (os convites levam ao cardápio do pedido) e o painel de pedidos; sem agendamento (404)',
    sitePz.status === 200 && /<html[^>]*class="[^"]*\bv3\b[^"]*\bcom-pedidos\b/.test(sitePz.html) && !/<form[^>]*id="form-acao"/.test(sitePz.html) && sitePz.html.includes(`href="/p/${slugPz}/cardapio"`)
      && !sitePz.html.includes(`/p/${slugPz}/agendar`) && agendarPz.status === 404 && painelPz.status === 200 && /Painel de pedidos/.test(painelPz.html) && cardapioPz.status === 200,
    `${sitePz.status} ${agendarPz.status} ${painelPz.status} ${cardapioPz.status} ${(sitePz.html.match(/<html[^>]*>/) || [''])[0]}`);
  check('pizzaria refeita: não espera de novo e a ficha mostra a direção criativa', !previa.esperaMotorNovo(pizza) && previa.info(pizza).criativo && previa.info(pizza).esperaMotor === false);
  st.aprovarAntes = false;
  storage.save('settings');
  const podiaSairPz = autosend.podeEnviar(pizza);
  pizza.previa.semelhanca = { ...(pizza.previa.semelhanca || {}), parecido: true };
  const parecidaSaiPz = autosend.podeEnviar(pizza);
  delete pizza.previa.semelhanca.parecido;
  st.aprovarAntes = true;
  storage.save('settings');
  check('pizzaria refeita, modo automático: aprovada no padrão 9,5, sai sozinha; parecida demais com um site anterior, não sai sozinha',
    podiaSairPz && !parecidaSaiPz, JSON.stringify({ podiaSairPz, parecidaSaiPz }));
  await restaurada('mot-pz-falha', 'Pizzaria Motor Falha', () => { QA.lancar = true; }, () => { QA.lancar = false; }, /O navegador caiu/, fx.PIZZARIA);

  motor.ligar('barbearia', barbeariaLigada);
  motor.ligar('pizzaria', pizzariaLigada);
  motor.ligar('odontologia', false);
  console.log(`\n${ok} ok, ${falhas} falhas`);
  storage.flush();
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
