/**
 * Testes do robô refazendo com o padrão novo os sites de odontologia do modelo anterior (src/previa.js e
 * src/autosend.js), sem internet e sem IA (a IA e a conferência são simuladas; o servidor roda aqui mesmo, para a
 * publicação abrir o link de verdade):
 * - quem é refeito: site antigo (sem estrutura própria) em Aprovar, não aprovado, não enviado, sem edição sua na
 *   mensagem, que não é o padrão; as da fila primeiro; um por vez, só com o padrão guardado e dentro do limite do dia;
 * - refeito: mesmo link, estrutura própria, mensagem reescrita e o histórico registra;
 * - a cópia volta quando a montagem falha, quando a IA não monta o projeto, quando o site novo sai com erro e depois de
 *   um reinício no meio; depois de uma dessas, não tenta de novo; falta de crédito ou limite: volta e tenta depois;
 * - no modo automático, o site antigo espera ser refeito antes de sair sozinho (e, pela regra das fotos reais, nenhum
 *   site do modelo de antes sai sozinho).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORTA = 6300 + Math.floor(Math.random() * 300);
process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.ADMIN_PASSWORD = 'senha-de-teste';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'odontologia-refazer-'));
process.env.PORT = String(PORTA);
process.env.PREVIA_URL = `http://127.0.0.1:${PORTA}`;
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const pj = require('../src/site/projeto');
const revisao = require('../src/site/revisao');
const QO = require('../src/site/qa-odontologia');
const fx = require('./fixtures/sites');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const pausa = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const ia = require('../src/ia');
  const qa = require('../src/site/qa');
  const volume = require('../src/volume');
  const storage = require('../src/storage');
  const leads = require('../src/leads');
  const previa = require('../src/previa');
  // O caminho de antes do motor de direção criativa, com a chave da odontologia desligada (os sites feitos antes
  // dele e a volta atrás, se precisar). A pizzaria daqui também segue o caminho de antes. O motor novo tem os testes
  // dele (criativo-*.js)
  for (const nicho of ['odontologia', 'pizzaria']) require('../src/site/criativo/motor').ligar(nicho, false);
  const fotos = require('../src/site/fotos');
  const autosend = require('../src/autosend');
  const padraoQ = require('../src/site/padrao');

  // IA simulada: o projeto da clínica, a revisão com 9 em tudo e a mensagem (conta as chamadas)
  const IA = { projetos: 0, mensagens: 0, erro: null };
  ia.configurada = () => true;
  ia.limiteAtingido = () => '';
  ia.projetarSite = async (lead) => {
    IA.projetos++;
    if (IA.erro) throw IA.erro;
    return { projeto: pj.conferir(JSON.parse(JSON.stringify(fx.PROJETO_CLINICA).replace(/Clínica Sorriso Leve|Sorriso Leve/g, lead.name)), lead, { totalFotos: 0 }).projeto, custo: 0 };
  };
  // Notas 10 e as evidências da conferência nova: os sites passam no padrão 9,5 (o que segura o site antigo é só
  // esperar ser refeito)
  const notas10 = { notas: Object.fromEntries(revisao.IDS.map(id => [id, { nota: 10, motivo: '', correcao: '' }])), resumo: 'Bom.' };
  ia.revisarSite = async () => ({ json: copia(notas10), custo: 0 });
  ia.preparar = async (lead) => { IA.mensagens++; lead.ia = { mensagem: `Mensagem ${IA.mensagens} para ${lead.name}.` }; };
  ia.pronta = (lead) => (lead && lead.ia && lead.ia.mensagem) || null; // a mensagem simulada já está pronta
  volume.atual = () => ({ persistente: true });

  // Conferência simulada: as capturas de sempre e medições sem problema (QA.erro: o site sai com erro técnico)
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

  // O servidor, aqui mesmo (a publicação abre o link público de verdade)
  require('../server.js');
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${process.env.PREVIA_URL}/api/health`)).ok) break; } catch (e) { /* subindo */ } await pausa(50); }

  const st = storage.read('settings', {});
  Object.assign(st, { senderName: 'Ana', sitesPorDia: 50 });
  storage.save('settings');
  const cfg = () => ({ ...autosend.config(), enabled: true });

  // Sites de odontologia "do modelo anterior": montados agora e sem a estrutura própria (como as prévias de antes)
  let tel = 0;
  const criar = async (id, nome, { antiga = true, naFila = true, base = fx.CLINICA } = {}) => {
    tel++;
    const lead = { ...copia(base), id, name: nome, photos: [], status: 'novo', mobile: naFila, phone: `(31) 99999-${String(1000 + tel)}` };
    leads.all().push(lead);
    await previa.preparar(lead, { motivo: 'manual' });
    if (antiga && lead.previa.projeto.arte) { delete lead.previa.projeto.arte; storage.save('leads'); }
    return lead;
  };
  const historico = (lead) => (lead.previa.historico || []).map(h => `${h.tipo}: ${h.detalhe}`);
  const esperar = async (lead) => { for (let i = 0; i < 200 && (previa.montando(lead) || (lead.refazerPadrao && lead.refazerPadrao.copia)); i++) await pausa(25); };
  const marcador = (lead) => path.join(fotos.pastaDaPrevia(lead.previa.slug), 'marcador.txt');

  const a = await criar('ref-a', 'Clínica Teste Antiga A');
  const b = await criar('ref-b', 'Clínica Teste Antiga B (fora da fila)', { naFila: false });
  const aprovada = await criar('ref-aprovada', 'Clínica Teste Aprovada');
  aprovada.aprovacao = { em: new Date().toISOString(), mensagem: 'x', versaoSite: aprovada.previa.versaoSite };
  const enviada = await criar('ref-enviada', 'Clínica Teste Enviada');
  enviada.contactedAt = new Date().toISOString();
  const editada = await criar('ref-editada', 'Clínica Teste Mensagem Editada');
  editada.ia = { mensagem: 'Mensagem que você editou.', editada: true };
  const nova = await criar('ref-nova', 'Clínica Teste Já No Padrão Novo', { antiga: false });
  const pizza = await criar('ref-pizza', 'Pizzaria Teste Refazer', { base: fx.PIZZARIA });
  const referencia = await criar('ref-padrao', 'Clínica Teste Referência');
  check('montagem de teste: os sites "antigos" estão publicados e sem estrutura própria',
    [a, b, aprovada, enviada, editada, referencia].every(l => l.previa.situacao === 'publicada' && !l.previa.projeto.arte) && nova.previa.projeto.arte,
    [a, b].map(l => `${l.previa.situacao} ${l.previa.linkErro}`).join(' | '));

  // 1. Sem o padrão guardado: ninguém é refeito, a aba Aprovar avisa e o modo automático espera
  check('quem espera o padrão novo: só os antigos não aprovados, não enviados, sem mensagem editada (e não os outros nichos)',
    [a, b].every(l => previa.esperaPadraoNovo(l)) && ![aprovada, enviada, editada, nova, pizza].some(l => previa.esperaPadraoNovo(l)));
  const projetosAntes = IA.projetos;
  autosend.prepararAFrente(cfg());
  await pausa(100);
  check('sem o padrão guardado: o robô não refaz nada', IA.projetos === projetosAntes && !a.refazerPadrao && !previa.proximaPadraoNovo(autosend.queue(cfg())));
  const painel0 = previa.painelPadrao();
  check('sem o padrão: a aba Aprovar mostra quantos esperam (os 3 antigos, contando o que vai ser o padrão)', painel0.atual === null && painel0.esperando === 3, JSON.stringify(painel0));
  st.aprovarAntes = false;
  storage.save('settings');
  // A regra das fotos reais (absoluta): nenhum site do modelo de antes sai sozinho, nem o do padrão novo da
  // estrutura própria (ele não tem as fotos reais da empresa nem a marca de nada desenhado no lugar de foto)
  check('modo automático: o site antigo espera ser refeito antes de sair sozinho; o do padrão novo, sem as fotos reais, também não sai', !autosend.podeEnviar(a) && previa.pronta(a) && previa.pronta(nova) && !previa.soFotosReais(nova) && !autosend.podeEnviar(nova),
    `${autosend.podeEnviar(a)} ${previa.pronta(a)} ${previa.pronta(nova)} ${autosend.podeEnviar(nova)}`);
  st.aprovarAntes = true;
  storage.save('settings');

  // 2. Com o padrão (a clínica de referência, que nunca é refeita)
  await previa.marcarPadrao(referencia);
  check('o padrão nunca é refeito', !previa.esperaPadraoNovo(referencia) && padraoQ.atual().leadId === 'ref-padrao');
  check('limite do dia: com o limite atingido, o robô não começa', (() => { st.sitesPorDia = previa.sitesHoje(); storage.save('settings'); autosend.prepararAFrente(cfg()); return !previa.montando(a) && !a.refazerPadrao; })());
  st.sitesPorDia = 50;
  storage.save('settings');

  // a) Refeito: o da fila primeiro, mesmo link, estrutura própria, mensagem reescrita e o histórico
  fs.writeFileSync(marcador(a), 'site anterior');
  const slugA = a.previa.slug;
  const versaoA = a.previa.versaoSite;
  const msgs = IA.mensagens;
  autosend.prepararAFrente(cfg());
  check('um por vez: com um site sendo refeito, o robô não começa outro', previa.montando(a) && (() => { autosend.prepararAFrente(cfg()); return !previa.montando(b); })());
  await esperar(a);
  check('refeito: o da fila primeiro, com o mesmo link, a estrutura própria e a versão nova',
    a.previa.slug === slugA && a.previa.projeto.arte && a.previa.versaoSite === versaoA + 1 && a.previa.situacao === 'publicada' && a.refazerPadrao.resultado === 'refeito' && !previa.montando(b),
    `${a.previa.slug} ${Boolean(a.previa.projeto.arte)} ${a.previa.situacao} ${JSON.stringify(a.refazerPadrao)}`);
  check('refeito: a mensagem é reescrita com o link e o histórico registra (a cópia some)',
    IA.mensagens === msgs + 1 && historico(a).some(h => /^padrao_novo: Refeito com o padrão novo/.test(h)) && !fs.existsSync(path.join(storage.DATA_DIR, 'copias-padrao', slugA)),
    historico(a).slice(-3).join(' | '));
  check('refeito: não entra de novo na fila do padrão novo', !previa.esperaPadraoNovo(a));

  // b) Depois, o que não está na fila (aparece em Aprovar)
  autosend.prepararAFrente(cfg());
  await esperar(b);
  check('depois, o que está só em Aprovar (fora da fila do robô)', b.refazerPadrao && b.refazerPadrao.resultado === 'refeito' && b.previa.projeto.arte, JSON.stringify(b.refazerPadrao));
  check('não toca na aprovada, na enviada, na de mensagem editada, na que já está no padrão novo nem na pizzaria',
    [aprovada, enviada, editada, nova, pizza].every(l => !l.refazerPadrao) && !aprovada.previa.projeto.arte && !enviada.previa.projeto.arte && !editada.previa.projeto.arte && editada.ia.mensagem === 'Mensagem que você editou.');
  check('sem mais nenhum para refazer, a aba Aprovar não mostra espera', previa.painelPadrao().esperando === 0 && previa.proximaPadraoNovo(autosend.queue(cfg())) === null);

  // c) A cópia volta: a montagem falha, a IA não monta o projeto, o site novo sai com erro e o reinício no meio
  const restaurada = async (id, nome, prepara, desfaz, esperado) => {
    const l = await criar(id, nome);
    fs.writeFileSync(marcador(l), `anterior de ${id}`);
    const antes = copia(l.previa);
    const iaAntes = copia(l.ia);
    prepara();
    await previa.refazerComPadrao(l).catch(() => {});
    desfaz();
    const h = historico(l);
    const mesmo = JSON.stringify({ ...l.previa, historico: undefined }) === JSON.stringify({ ...antes, historico: undefined });
    check(`a cópia volta (${nome.replace('Clínica Teste ', '')}): o site, a mensagem e os arquivos de antes, e o histórico explica`,
      mesmo && JSON.stringify(l.ia) === JSON.stringify(iaAntes) && fs.readFileSync(marcador(l), 'utf8') === `anterior de ${id}` && !l.previaFalha &&
      l.refazerPadrao && l.refazerPadrao.resultado === 'mantido' && esperado.test(l.refazerPadrao.motivo) &&
      h.some(x => /^padrao_novo: Não deu para refazer com o padrão novo \(.+\); o site anterior continua\.$/.test(x)),
      `${mesmo} ${JSON.stringify(l.refazerPadrao)} ${h.slice(-2).join(' | ')}`);
    check(`depois da falha (${nome.replace('Clínica Teste ', '')}), não tenta de novo`, !previa.esperaPadraoNovo(l));
    return l;
  };
  await restaurada('ref-falha', 'Clínica Teste Montagem Falha', () => { QA.lancar = true; }, () => { QA.lancar = false; }, /O navegador caiu/);
  await restaurada('ref-sem-ia', 'Clínica Teste Sem Projeto da IA', () => { IA.erro = Object.assign(new Error('Resposta fora do formato (teste).'), { tipo: 'formato' }); }, () => { IA.erro = null; }, /a IA não montou o projeto/);
  await restaurada('ref-erro', 'Clínica Teste Site Com Erro', () => { QA.erro = 'Imagem quebrada (teste).'; }, () => { QA.erro = ''; }, /o site novo saiu com erro/);

  // Falta de crédito (ou o limite): a cópia volta e o robô tenta de novo depois
  const cred = await criar('ref-credito', 'Clínica Teste Sem Crédito');
  const antesCred = copia(cred.previa);
  IA.erro = Object.assign(new Error('Sem créditos (teste).'), { tipo: 'pausa' });
  let subiu = null;
  await previa.refazerComPadrao(cred).catch(e => { subiu = e; });
  IA.erro = null;
  check('sem crédito: a cópia volta, o erro sobe para o robô pausar e o site continua esperando (tenta de novo depois)',
    subiu && subiu.tipo === 'pausa' && !cred.refazerPadrao && previa.esperaPadraoNovo(cred) && JSON.stringify({ ...cred.previa, historico: undefined }) === JSON.stringify({ ...antesCred, historico: undefined }));

  // Reinício no meio: a montagem trocou o site e o sistema caiu antes de terminar
  const meio = await criar('ref-reinicio', 'Clínica Teste Reinício');
  fs.writeFileSync(marcador(meio), 'anterior de ref-reinicio');
  const antesMeio = copia(meio.previa);
  const iaMeio = copia(meio.ia);
  fs.cpSync(fotos.pastaDaPrevia(meio.previa.slug), path.join(storage.DATA_DIR, 'copias-padrao', meio.previa.slug), { recursive: true });
  meio.refazerPadrao = { inicio: new Date().toISOString(), copia: { previa: copia(meio.previa), ia: copia(meio.ia) } };
  meio.previa = { ...copia(meio.previa), situacao: 'montando', versaoSite: meio.previa.versaoSite + 1, projeto: { ...meio.previa.projeto, arte: { topo: 'x' } } };
  meio.ia = { mensagem: 'Mensagem nova pela metade.' };
  meio.montagem = { inicio: new Date().toISOString(), motivo: 'padrao' };
  fs.writeFileSync(marcador(meio), 'site novo pela metade');
  previa.iniciar();
  check('reinício no meio: o site anterior volta (a prévia, a mensagem e os arquivos), sem "montagem interrompida", e não tenta de novo',
    JSON.stringify({ ...meio.previa, historico: undefined }) === JSON.stringify({ ...antesMeio, historico: undefined }) && JSON.stringify(meio.ia) === JSON.stringify(iaMeio) &&
    fs.readFileSync(marcador(meio), 'utf8') === 'anterior de ref-reinicio' && !meio.montagem && !meio.previaFalha &&
    meio.refazerPadrao.resultado === 'mantido' && /reiniciou/.test(meio.refazerPadrao.motivo) && !previa.esperaPadraoNovo(meio),
    JSON.stringify(meio.refazerPadrao));

  console.log(`\n${ok} ok, ${falhas} falhas`);
  storage.flush();
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
