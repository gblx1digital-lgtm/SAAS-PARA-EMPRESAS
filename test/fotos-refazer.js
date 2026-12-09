/**
 * Testes do robô que refaz os sites com as fotos reais da empresa (src/previa.js refazerFotos: a marca fotos: 2) e do
 * envio automático esperando por ele (src/autosend.js), sem internet e sem IA (a IA e a conferência são simuladas; o
 * servidor roda aqui mesmo, para a publicação abrir o link de verdade). As fotos "autorizadas" são imagens geradas aqui
 * (nenhuma vai para um site real):
 * - quem espera e por quê, na ordem do robô: as fotos novas (1), a odontologia feita antes da regra, com as imagens do
 *   banco (2), e os outros sites do motor novo feitos antes da regra (3); quem não espera (aprovado, enviado, mensagem
 *   editada, fora do robô, padrão de qualidade, com falha, vencido, desativado, montando, outro "refazer" no meio, já
 *   tentado, motor desligado no nicho, cota zero e o site de antes do motor novo, que é do "refazer com o motor novo");
 * - a ordem: o grupo primeiro; em cada grupo, a fila do robô e depois os mais antigos; um site por vez;
 * - as fotos novas: a espera de 30 minutos sem novidade (e nenhuma em análise), no máximo 1 vez por dia por site e as
 *   mesmas fotos não fazem tentar de novo (nem depois de uma falha); no site já enviado, só com foto que o próprio dono
 *   mandou (a página do dono ou o Perfil da Empresa);
 * - a cota do dia dividida com os outros "refazer" (até 5);
 * - refeito: o mesmo link, a marca, a IA vendo só as autorizadas, a página com elas (a rota delas e a prévia do link),
 *   sem imagem de banco, a mensagem reescrita e o histórico; com fotos novas, o site volta para a sua aprovação (o envio
 *   automático espera; aprovar libera);
 * - a cópia volta quando a montagem falha, quando a IA não monta o projeto, quando o site novo sai com erro e depois de
 *   um reinício no meio, e o robô não tenta de novo; sem crédito, volta e tenta depois (não conta na cota);
 * - os dados do bloco "Fotos da empresa" (infoFotos e a rota da ficha) e da aba Aprovar (painelMotor).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORTA = 8000 + Math.floor(Math.random() * 300);
process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.GOOGLE_PLACES_API_KEY = ''; // nenhuma chamada ao Google
process.env.ADMIN_PASSWORD = 'senha-de-teste';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'fotos-refazer-'));
process.env.PORT = String(PORTA);
process.env.PREVIA_URL = `http://127.0.0.1:${PORTA}`;
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const sharp = require('sharp');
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
const mesmos = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

(async () => {
  const ia = require('../src/ia');
  const qa = require('../src/site/qa');
  const volume = require('../src/volume');
  const storage = require('../src/storage');
  const leads = require('../src/leads');
  const previa = require('../src/previa');
  const fotos = require('../src/site/fotos');
  const fotosReais = require('../src/fotos-reais');
  const fotosVivo = require('../src/site/fotos-vivo');
  const autosend = require('../src/autosend');

  // IA simulada: o projeto de antes (motor desligado), a direção criativa (motor novo: guarda as imagens que a IA
  // recebeu), a revisão com 10 e a mensagem
  const IA = { velho: 0, v3: 0, mensagens: 0, erro: null, imagens: [] };
  ia.configurada = () => true;
  ia.limiteAtingido = () => '';
  ia.projetarSite = async (lead) => {
    IA.velho++;
    if (IA.erro) throw IA.erro;
    const base = lead.segment === 'pizzaria' ? fx.PROJETO_PIZZARIA : lead.segment === 'barbearia' ? fx.PROJETO_BARBEARIA
      : JSON.parse(JSON.stringify(fx.PROJETO_CLINICA).replace(/Clínica Sorriso Leve|Sorriso Leve/g, lead.name));
    return { projeto: pj.conferir(copia(base), lead, { totalFotos: 0 }).projeto, custo: 0 };
  };
  ia.projetarSiteV3 = async (lead, opts = {}) => {
    IA.v3++;
    IA.imagens.push({ id: lead.id, imagens: (opts.imagens || []).map(im => ({ k: im.k, real: im.real === true })), textoFotos: opts.textoFotos || '' });
    if (IA.erro) throw IA.erro;
    const bb = lead.segment === 'barbearia';
    const pz = lead.segment === 'pizzaria';
    const base = bb ? JSON.parse(JSON.stringify(fx.PROJETO_BARBEARIA).split('Barbearia Seu Zeca').join(lead.name))
      : pz ? JSON.parse(JSON.stringify(fx.PROJETO_PIZZARIA).split('Pizzaria Dom Bastião').join(lead.name))
        : JSON.parse(JSON.stringify(fx.PROJETO_CLINICA).replace(/Clínica Sorriso Leve|Sorriso Leve/g, lead.name));
    const PLANO_BB = [['servicos', 'tabela'], ['equipe', 'lista'], ['agende', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'tipografico'], ['rodape', 'colunas']];
    const PLANO_PZ = [['cardapio', 'lista'], ['como', 'numerado'], ['pedido', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'tipografico'], ['rodape', 'colunas']];
    const PLANO_OD = [['tratamentos', 'cartoes'], ['clinica', 'lado'], ['momentos', 'linha_tempo'], ['agende', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'dividido'], ['rodape', 'colunas']];
    const n = (opts.fotos || []).length;
    const j = {
      analise: base.analise,
      criativo: {
        direcao: 'moderna', conceito: 'Precisão acolhedora', resumo: 'Uma empresa de bairro com agenda aberta.', porque: 'Atende de segunda a sábado no centro.',
        personalidade: 'direta e gentil', sensacao: 'confiança', modo: 'claro', cor_fundo: '#f7f5f2', cor_texto: '#1b1d1f', cor_marca: '#1f6f78', cor_destaque: '#e0a03a', cor_escura: '#13262a',
        tipografia: '', detalhe: '', elementos: ['geometricas', 'selos'], primeira_dobra: 'dividida', cabecalho: 'barra', barra_celular: 'dupla', titulos: 'numerado',
        botao_forma: 'pilula', botao_preenchimento: 'solido', botao_caixa: 'normal', separador: 'linha', ritmo: 'alternado', respiro: 'medio', grade: 'assimetrica', cantos: 'redondos',
        movimento: 'subir', intensidade: 'media', foto_tratamento: 'natural', foto_enquadramento: 'fechado', secundario: 'whatsapp',
        plano: (bb ? PLANO_BB : pz ? PLANO_PZ : PLANO_OD).map(([secao, desenho]) => ({ secao, desenho, tom: '' })),
        css: ''
      },
      // Com fotos, a IA pede a abertura com foto e classifica cada uma (a capa e o lugar de cada foto ficam pela regra
      // das fotos reais)
      fotos: { capa: n ? 1 : 0, foco: 'centro', itens: (opts.fotos || []).map((f, k) => ({ n: k + 1, uso: 'galeria', alt: `Foto ${k + 1} da empresa` })) },
      textos: base.textos,
      titulos_secoes: []
    };
    const c = pv3.conferirV3(j, lead, { totalFotos: n });
    if (c.problemas.length) throw new Error(`conferência: ${c.problemas.join(' ')}`);
    return { projeto: c.projeto, bruto: c.bruto, trocas: c.trocas, custo: 0 };
  };
  const notas10 = { notas: Object.fromEntries(revisao.IDS.map(id => [id, { nota: 10, motivo: '', correcao: '' }])), resumo: 'Bom.' };
  ia.revisarSite = async () => ({ json: copia(notas10), custo: 0 });
  ia.preparar = async (lead) => { IA.mensagens++; lead.ia = { mensagem: `Mensagem ${IA.mensagens} para ${lead.name}.` }; };
  ia.pronta = (lead) => (lead && lead.ia && lead.ia.mensagem) || null; // a mensagem simulada já está pronta
  volume.atual = () => ({ persistente: true });

  // Conferência simulada: as capturas de sempre e medições sem problema (QA.erro: o site sai com erro técnico; QA.lancar:
  // o navegador cai), sem assinatura (a comparação com os anteriores tem os testes dela)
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
  const fila = () => autosend.queue(cfg());
  const NICHOS = ['odontologia', 'barbearia', 'pizzaria'];
  const ligadosAntes = NICHOS.filter(n => motor.LIGADOS.has(n));
  for (const n of NICHOS) motor.ligar(n);

  // ─── Os sites e as fotos ─────────────────────────────────────────────────────
  const BASES = { odontologia: fx.CLINICA, barbearia: fx.BARBEARIA, pizzaria: fx.PIZZARIA };
  const NOMES = { odontologia: 'Clínica', barbearia: 'Barbearia', pizzaria: 'Pizzaria' };
  let tel = 0;
  /**
   * Um site do motor novo (já com a regra das fotos reais: a marca). antes: feito antes da regra (o DNA sem a marca; na
   * odontologia, com as imagens do banco). semMotor: feito antes do motor novo (sem a direção criativa).
   */
  const criar = async (id, nicho, { naFila = true, antes = false, semMotor = false } = {}) => {
    tel++;
    const lead = { ...copia(BASES[nicho]), id, name: `${NOMES[nicho]} Fotos ${tel}`, photos: [], status: 'novo', mobile: naFila, phone: `(31) 97777-${String(1000 + tel)}` };
    leads.all().push(lead);
    const ligado = motor.LIGADOS.has(nicho);
    motor.ligar(nicho, !semMotor);
    try { await previa.preparar(lead, { motivo: 'manual' }); } finally { motor.ligar(nicho, ligado); }
    if (antes) {
      delete lead.previa.projeto.criativo.fotos;
      delete lead.previa.reaisVistas;
    }
    storage.save('leads');
    return lead;
  };
  const historico = (lead) => (lead.previa.historico || []).map(h => `${h.tipo}: ${h.detalhe}`);
  const esperar = async (lead) => { for (let i = 0; i < 400 && (previa.montando(lead) || (lead.refazerFotos && lead.refazerFotos.copia)); i++) await pausa(25); };
  const marcador = (lead) => path.join(fotos.pastaDaPrevia(lead.previa.slug), 'marcador.txt');
  const ontem = () => new Date(Date.now() - 26 * 3600000).toISOString();
  const haMin = (min) => new Date(Date.now() - min * 60000).toISOString();
  const pastaCopia = (lead) => path.join(storage.DATA_DIR, 'copias-fotos', lead.previa.slug);
  const BANCO = /\/p\/arquivos\/od\//;

  // As fotos autorizadas da empresa (já analisadas), com os arquivos (cada foto numa cor). o: { origem, min (há quantos
  // minutos chegou), status, funcao }
  const dadosFR = storage.read('fotos-reais', { empresas: {}, chave: '' });
  let seq = 0;
  const empresaFR = (lead) => dadosFR.empresas[lead.id] || (dadosFR.empresas[lead.id] = { fotos: [], link: null, dono: { dia: '', n: 0 } });
  async function darFotos(lead, lista) {
    const e = empresaFR(lead);
    const pasta = fotosReais.pastaDe(lead.id);
    fs.mkdirSync(pasta, { recursive: true });
    const novas = [];
    for (const o of lista) {
      seq++;
      const id = seq.toString(16).padStart(12, '0');
      const cor = { r: 30 + (seq * 37) % 200, g: 90, b: 140 };
      const webp = await sharp({ create: { width: 480, height: 320, channels: 3, background: cor } }).webp({ quality: 50 }).toBuffer();
      for (const w of [480, 800, 1200]) fs.writeFileSync(path.join(pasta, `${id}-${w}.webp`), webp);
      const jpg = await sharp({ create: { width: 600, height: 400, channels: 3, background: cor } }).jpeg({ quality: 60 }).toBuffer();
      fs.writeFileSync(path.join(pasta, `${id}-link.jpg`), jpg);
      fs.writeFileSync(path.join(pasta, `${id}-ia.jpg`), jpg);
      const origem = o.origem || 'dono';
      const por = origem === 'painel' ? 'gbl' : origem;
      const em = haMin(o.min == null ? 120 : o.min);
      const status = o.status || 'aprovada';
      const f = {
        id, em, origem, status, w: 1600, h: 1067, larguras: [480, 800, 1200], motivo: '',
        autorizacao: { versao: 1, por, em, texto: fotosReais.AUTORIZACAO[por], pessoas: false, ...(origem === 'dono' ? { nome: 'Responsável Fictício' } : {}) },
        funcao: o.funcao || 'galeria', categoria: 'interno', alt: `Ambiente da empresa, foto ${seq}`,
        ...(status === 'analisando' ? { analise: null } : {
          analisadaEm: em,
          analise: { qualidade: { nota: o.funcao === 'abertura' ? 9 : 8 }, ladoCalmo: 'nenhum', foco: { x: 0.5, y: 0.5 }, ve: [{ item: 'ambiente interno', confianca: 'alta' }], resumo: 'Ambiente interno', pessoas: { rostos: 0 } }
        }),
        medidas: { luz: 0.5 }
      };
      e.fotos.push(f);
      novas.push(f);
    }
    storage.save('fotos-reais');
    return novas;
  }
  const tirarFotos = (lead, ids) => { const e = empresaFR(lead); e.fotos = e.fotos.filter(f => !ids.includes(f.id)); storage.save('fotos-reais'); };
  const mudarFotos = (lead, mudanca) => { for (const f of empresaFR(lead).fotos) mudanca(f); storage.save('fotos-reais'); };

  // ─── 1. Quem espera e por quê ────────────────────────────────────────────────
  console.log('\n1. Quem espera ser refeito com as fotos reais, e por quê');
  const od1 = await criar('fr-od-antes', 'odontologia', { naFila: false, antes: true }); // 2: a odontologia com o banco
  const pz1 = await criar('fr-pz-antes', 'pizzaria', { naFila: false, antes: true }); // 3: fora da fila, mais antigo
  const bb1 = await criar('fr-bb-antes', 'barbearia', { antes: true }); // 3: na fila
  const nova = await criar('fr-od-novas', 'odontologia', { naFila: false }); // 1: o dono mandou fotos depois do site
  const bbEnv = await criar('fr-bb-enviada', 'barbearia', { naFila: false }); // 1: já enviado, fotos do próprio dono
  bbEnv.contactedAt = new Date().toISOString();
  const pzEnv = await criar('fr-pz-enviada', 'pizzaria', { naFila: false }); // já enviado, fotos mandadas pela GBL
  pzEnv.contactedAt = new Date().toISOString();
  const x = await criar('fr-x-antes', 'odontologia', { naFila: false, antes: true }); // para as regras de quem não espera
  const y = await criar('fr-y-novas', 'barbearia', { naFila: false }); // idem, com fotos novas
  storage.save('leads');
  const todos = [od1, pz1, bb1, nova, bbEnv, pzEnv, x, y];
  check('montagem de teste: os sites estão publicados com a direção criativa; os de antes da regra sem a marca, os outros com ela',
    todos.every(l => l.previa.situacao === 'publicada' && D.criativoDe(l.previa.projeto)) &&
    [od1, pz1, bb1, x].every(l => !fotosVivo.comFotosReais(l.previa.projeto)) && [nova, bbEnv, pzEnv, y].every(l => fotosVivo.comFotosReais(l.previa.projeto)),
    todos.map(l => `${l.id} ${l.previa.situacao} ${l.previa.linkErro || ''}`).join(' | '));
  const htmlOd1Antes = previa.pagina(od1);
  check('montagem de teste: a odontologia feita antes da regra mostra as imagens do banco', BANCO.test(htmlOd1Antes));

  check('sem fotos novas, os sites com a marca não esperam', [nova, bbEnv, pzEnv, y].every(l => previa.esperaFotos(l) === 0));
  const fotosNova = await darFotos(nova, [{ funcao: 'abertura' }, { funcao: 'galeria' }]);
  await darFotos(bbEnv, [{ origem: 'dono', funcao: 'abertura' }]);
  const fotoPzEnv = (await darFotos(pzEnv, [{ origem: 'painel' }]))[0];
  await darFotos(y, [{ origem: 'painel', funcao: 'abertura' }]);
  const porque = (l) => previa.info(l).esperaFotos;
  check('esperam: as fotos novas (no site não enviado, de qualquer origem; no enviado, mandadas pelo dono), a odontologia de antes e os outros de antes',
    previa.esperaFotos(nova) === 1 && previa.esperaFotos(y) === 1 && previa.esperaFotos(bbEnv) === 1 && previa.esperaFotos(od1) === 2 && previa.esperaFotos(x) === 2 &&
    previa.esperaFotos(pz1) === 3 && previa.esperaFotos(bb1) === 3,
    todos.map(l => `${l.id}=${previa.esperaFotos(l)}`).join(' '));
  check('a ficha mostra por quê ("novas", "banco", "antes")', porque(nova) === 'novas' && porque(od1) === 'banco' && porque(bb1) === 'antes' && porque(pzEnv) === '');
  check('site já enviado com as fotos mandadas pela GBL (painel): não refaz sozinho', previa.esperaFotos(pzEnv) === 0);
  fotoPzEnv.origem = 'gbp';
  check('site já enviado com foto do Perfil da Empresa no Google (o dono autorizou): espera', previa.esperaFotos(pzEnv) === 1);
  fotoPzEnv.origem = 'painel';
  storage.save('fotos-reais');

  // Quem não espera: cada regra, uma de cada vez (e a volta ao normal)
  const regra = (l, nome, muda, desfaz) => {
    const antes = previa.esperaFotos(l);
    muda();
    const durante = previa.esperaFotos(l);
    desfaz();
    return { nome, ok: antes > 0 && durante === 0 && previa.esperaFotos(l) === antes, durante };
  };
  const tira = (o, k) => () => { delete o[k]; };
  const comuns = (l) => [
    regra(l, 'com falha pendente', () => { l.previaFalha = { em: new Date().toISOString(), tipo: 'erro', motivo: 'teste' }; }, tira(l, 'previaFalha')),
    regra(l, 'vencido', () => { l.previa.expiraEm0 = l.previa.expiraEm; l.previa.expiraEm = ontem(); }, () => { l.previa.expiraEm = l.previa.expiraEm0; delete l.previa.expiraEm0; }),
    regra(l, 'desativado', () => { l.previa.desativadaEm = new Date().toISOString(); }, () => { l.previa.desativadaEm = null; }),
    regra(l, 'montando', () => { l.previa.situacao = 'montando'; }, () => { l.previa.situacao = 'publicada'; }),
    regra(l, 'o motor novo refazendo (cópia)', () => { l.refazerCriativo = { inicio: new Date().toISOString(), copia: { previa: copia(l.previa), ia: copia(l.ia) } }; }, tira(l, 'refazerCriativo')),
    regra(l, 'o ciclo de qualidade', () => { l.cicloQualidade = { inicio: new Date().toISOString() }; }, tira(l, 'cicloQualidade')),
    regra(l, 'foi o padrão de qualidade', () => { l.previa.foiPadrao = true; }, tira(l.previa, 'foiPadrao')),
    regra(l, 'motor desligado no nicho', () => motor.ligar(l.segment, false), () => motor.ligar(l.segment)),
    regra(l, 'limite de 1 site por dia (cota zero)', () => { st.sitesPorDia = 1; }, () => { st.sitesPorDia = 50; })
  ];
  const deAntes = [
    ...comuns(x),
    regra(x, 'aprovado por você', () => { x.aprovacao = { em: new Date().toISOString(), mensagem: 'x', versaoSite: x.previa.versaoSite }; }, tira(x, 'aprovacao')),
    regra(x, 'já enviado', () => { x.contactedAt = new Date().toISOString(); }, tira(x, 'contactedAt')),
    regra(x, 'status além de novo', () => { x.status = 'respondeu'; }, () => { x.status = 'novo'; }),
    regra(x, 'mensagem editada por você', () => { x.ia.editada = true; }, tira(x.ia, 'editada')),
    regra(x, 'fora do robô', () => { x.autoSkip = true; }, tira(x, 'autoSkip')),
    regra(x, 'já tentado (uma tentativa só)', () => { x.refazerFotos = { tentadoEm: ontem(), resultado: 'mantido', motivo: 'teste' }; }, tira(x, 'refazerFotos')),
    regra(x, 'já com a marca', () => { x.previa.projeto.criativo.fotos = 2; }, tira(x.previa.projeto.criativo, 'fotos'))
  ];
  const ruins = deAntes.filter(r => !r.ok);
  check(`não espera, o site de antes da regra (${deAntes.length} regras): ${deAntes.map(r => r.nome).join(', ')}`, !ruins.length, ruins.map(r => `${r.nome}=${r.durante}`).join(', '));
  const comNovas = [
    ...comuns(y),
    regra(y, 'aprovado por você', () => { y.aprovacao = { em: new Date().toISOString(), mensagem: 'x', versaoSite: y.previa.versaoSite }; }, tira(y, 'aprovacao')),
    regra(y, 'mensagem editada por você', () => { y.ia.editada = true; }, tira(y.ia, 'editada')),
    regra(y, 'fora do robô', () => { y.autoSkip = true; }, tira(y, 'autoSkip')),
    regra(y, 'foto chegou há 10 minutos', () => mudarFotos(y, f => { f.em0 = f.em; f.em = haMin(10); }), () => mudarFotos(y, f => { f.em = f.em0; delete f.em0; })),
    regra(y, 'foto analisada há 10 minutos', () => mudarFotos(y, f => { f.analisadaEm = haMin(10); }), () => mudarFotos(y, f => { f.analisadaEm = f.em; })),
    regra(y, 'foto revisada por você há 10 minutos', () => mudarFotos(y, f => { f.revisada = { em: haMin(10), por: 'gbl' }; }), () => mudarFotos(y, f => { delete f.revisada; })),
    regra(y, 'outra foto ainda em análise', () => { empresaFR(y).fotos.push({ id: 'ffffffffffff', em: haMin(120), origem: 'painel', status: 'analisando', analise: null }); }, () => tirarFotos(y, ['ffffffffffff'])),
    regra(y, 'as fotos já consideradas pelo site', () => { y.previa.reaisVistas = empresaFR(y).fotos.map(f => f.id); }, () => { y.previa.reaisVistas = []; }),
    regra(y, 'as fotos já consideradas pelo robô', () => { y.refazerFotos = { tentadoEm: ontem(), resultado: 'mantido', motivo: 'teste', vistas: empresaFR(y).fotos.map(f => f.id) }; }, tira(y, 'refazerFotos')),
    regra(y, 'refeito hoje (no máximo 1 vez por dia)', () => { y.refazerFotos = { tentadoEm: new Date().toISOString(), resultado: 'refeito', vistas: [] }; }, tira(y, 'refazerFotos')),
    regra(y, 'foto desaprovada', () => mudarFotos(y, f => { f.status = 'revisar'; }), () => mudarFotos(y, f => { f.status = 'aprovada'; }))
  ];
  const ruins2 = comNovas.filter(r => !r.ok);
  check(`não espera, o site com fotos novas (${comNovas.length} regras): ${comNovas.map(r => r.nome).join(', ')}`, !ruins2.length, ruins2.map(r => `${r.nome}=${r.durante}`).join(', '));
  y.refazerFotos = { tentadoEm: ontem(), resultado: 'refeito', vistas: [] };
  check('refeito ontem e com fotos que ele ainda não considerou: espera de novo hoje', previa.esperaFotos(y) === 1);
  delete y.refazerFotos;

  // As fotos novas esperam 30 minutos sem novidade (o dono costuma mandar várias seguidas)
  mudarFotos(y, f => { f.em = haMin(29); f.analisadaEm = haMin(29); });
  const espera29 = previa.esperaFotos(y);
  const info29 = previa.infoFotos(y);
  mudarFotos(y, f => { f.em = haMin(31); f.analisadaEm = haMin(31); });
  check('fotos novas: espera 30 minutos sem novidade antes de refazer (com 29, não; com 31, sim) e a ficha mostra a espera',
    espera29 === 0 && info29.novas === 1 && info29.esperandoNovidade === true && info29.espera === '' && previa.esperaFotos(y) === 1 && previa.infoFotos(y).esperandoNovidade === false,
    JSON.stringify({ espera29, info29 }));
  y.aprovacao = { em: new Date().toISOString(), mensagem: 'x', versaoSite: y.previa.versaoSite };
  mudarFotos(y, f => { f.em = haMin(10); f.analisadaEm = haMin(10); });
  const infoAprovada = previa.infoFotos(y);
  delete y.aprovacao;
  mudarFotos(y, f => { f.em = haMin(31); f.analisadaEm = haMin(31); });
  check('aprovado por você, com foto nova: a ficha mostra a foto fora do site sem prometer o robô (refazer fica com você)',
    infoAprovada.novas === 1 && !infoAprovada.esperandoNovidade && !infoAprovada.amanha && infoAprovada.espera === '', JSON.stringify(infoAprovada));
  y.autoSkip = true; // fica de fora do resto (os outros testes contam quem espera)
  x.autoSkip = true;
  storage.save('leads');

  // O site de antes do motor novo é do "refazer com o motor novo" (que já sai com as fotos reais)
  const velho = await criar('fr-velho', 'barbearia', { naFila: false, semMotor: true });
  check('o site de antes do motor novo não espera aqui: espera o "refazer com o motor novo"', !D.criativoDe(velho.previa.projeto) && previa.esperaFotos(velho) === 0 && previa.esperaMotorNovo(velho) === true);
  velho.autoSkip = true; // fica para o fim (o robô do motor novo vem depois deste na vez)
  storage.save('leads');

  // ─── 2. A ordem, a cota e o painel ─────────────────────────────────────────
  console.log('\n2. A ordem, a cota do dia e a aba Aprovar');
  const pm = previa.painelMotor();
  check('aba Aprovar: quantos sites esperam as fotos reais e a cota do dia (a mesma do motor novo)', pm && pm.fotos === 5 && pm.hoje === 0 && pm.porDia === 5, JSON.stringify(pm));
  const ordem = previa.proximaFotos(fila());
  check('o primeiro: as fotos novas, antes da odontologia de antes e dos de antes na fila do robô', ordem === nova, ordem && ordem.id);
  const outro = await criar('fr-outro', 'pizzaria', { naFila: false });
  outro.autoSkip = true;
  outro.refazerNota = { tentadoEm: new Date().toISOString(), resultado: 'refeito' };
  outro.refazerCriativo = { tentadoEm: new Date().toISOString(), resultado: 'refeito' };
  st.sitesPorDia = 4; // metade de 4 = 2: os dois "refazer" de hoje enchem a cota
  check('a cota é uma só: os "refazer" de hoje do motor novo e da correção nova enchem a cota e o robô das fotos não pega nenhum',
    previa.refeitosHoje() === 2 && previa.refazerPorDia() === 2 && previa.proximaFotos(fila()) === null && previa.painelMotor().fotos === 5);
  st.sitesPorDia = 50;
  delete outro.refazerNota;
  delete outro.refazerCriativo;
  storage.save('leads');
  storage.save('settings');

  // a) As fotos novas: o site é refeito e volta para a sua aprovação
  st.aprovarAntes = false;
  check('modo automático: o site que espera as fotos reais não sai sozinho', previa.pronta(nova) && previa.pronta(od1) && previa.pronta(bb1) && !autosend.podeEnviar(nova) && !autosend.podeEnviar(od1) && !autosend.podeEnviar(bb1));
  st.aprovarAntes = true;
  fs.writeFileSync(marcador(nova), 'site anterior');
  const slugNova = nova.previa.slug;
  const versaoNova = nova.previa.versaoSite;
  const msgs = IA.mensagens;
  const v3 = IA.v3;
  autosend.prepararAFrente(cfg());
  check('um por vez: com um site sendo refeito, o robô não começa outro', previa.montando(nova) && (() => { autosend.prepararAFrente(cfg()); return !previa.montando(bbEnv) && !bbEnv.refazerFotos; })());
  await esperar(nova);
  const idsNova = fotosNova.map(f => f.id);
  const rf = nova.refazerFotos || {};
  check('refeito (fotos novas): o mesmo link, a marca, a versão nova e o registro do robô (por quê, as fotos consideradas e a sua aprovação)',
    nova.previa.slug === slugNova && fotosVivo.comFotosReais(nova.previa.projeto) && nova.previa.versaoSite === versaoNova + 1 && nova.previa.situacao === 'publicada' &&
    rf.resultado === 'refeito' && rf.porque === 'novas' && mesmos(rf.vistas || [], idsNova) && rf.aprovar === true && IA.v3 === v3 + 1,
    JSON.stringify({ situacao: nova.previa.situacao, erro: nova.previa.linkErro, rf }));
  const vistaIA = IA.imagens[IA.imagens.length - 1];
  check('a IA viu as 2 fotos autorizadas (e só elas) e o texto das fotos', vistaIA.id === nova.id && vistaIA.imagens.length === 2 && vistaIA.imagens.every(i => i.real) && /Foto 1/.test(vistaIA.textoFotos), JSON.stringify(vistaIA).slice(0, 300));
  const reaisNova = (nova.previa.fotos || []).filter(f => f.real).map(f => f.real);
  const htmlNova = previa.pagina(nova);
  const naPagina = [...new Set((htmlNova.match(/\/p\/[a-z0-9-]+\/a\/([a-f0-9]{12})-/g) || []).map(s => s.slice(-13, -1)))];
  check('a página leva as fotos autorizadas pela rota delas, a capa na prévia do link e nenhuma imagem de banco',
    mesmos(reaisNova, idsNova) && mesmos(nova.previa.reaisVistas || [], idsNova) && naPagina.length && naPagina.every(id => idsNova.includes(id)) &&
    htmlNova.includes(`/p/${slugNova}/a/${idsNova[0]}-link.jpg`) && !BANCO.test(htmlNova), JSON.stringify({ reaisNova, naPagina }));
  const resp = await fetch(`${process.env.PREVIA_URL}/p/${slugNova}/a/${idsNova[0]}-800.webp`);
  const lp = await previa.previaDoLinkComMiniatura(nova, `Oi! ${previa.urlPublica(nova)}`);
  check('a foto abre na rota do site (WebP) e a mensagem leva a miniatura da capa autorizada', resp.status === 200 && /image\/webp/.test(resp.headers.get('content-type') || '') && lp && Buffer.isBuffer(lp.jpegThumbnail),
    `${resp.status} ${resp.headers.get('content-type')}`);
  check('refeito: a mensagem é reescrita, o histórico explica (as fotos e o robô) e a cópia some',
    IA.mensagens === msgs + 1 && historico(nova).some(h => /^fotos_reais: Refeito com as fotos reais da empresa/.test(h)) &&
    historico(nova).some(h => /^fotos: 2 foto\(s\) autorizada\(s\) pela empresa e 0 do Google; capa: foto 1 \(autorizada\)/.test(h)) && !fs.existsSync(pastaCopia(nova)),
    historico(nova).slice(-4).join(' | '));
  const infoNova = previa.infoFotos(nova);
  check('a ficha: o site usa as 2 autorizadas, nada novo, refeito pelo robô e esperando a sua aprovação',
    infoNova.marca && infoNova.autorizadas === 2 && infoNova.google === 0 && infoNova.novas === 0 && infoNova.espera === '' && !infoNova.refazendo &&
    infoNova.robo && infoNova.robo.resultado === 'refeito' && infoNova.robo.porque === 'novas' && infoNova.robo.aprovar === true && previa.info(nova).fotosAprovar === true,
    JSON.stringify(infoNova));
  const login = await fetch(`${process.env.PREVIA_URL}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: process.env.ADMIN_PASSWORD }) });
  const cookie = String(login.headers.get('set-cookie') || '').split(';')[0];
  const rota = await fetch(`${process.env.PREVIA_URL}/api/leads/${nova.id}/fotos-reais`, { headers: { cookie } });
  const rotaJson = rota.ok ? await rota.json() : null;
  check('a rota da ficha devolve o mesmo bloco do site', rotaJson && JSON.stringify(rotaJson.site) === JSON.stringify(infoNova), rota.status);
  st.aprovarAntes = false;
  const esperaAprovacao = !autosend.podeEnviar(nova) && previa.esperaSuaAprovacao(nova) && previa.esperaFotos(nova) === 0;
  st.aprovarAntes = true;
  check('refeito com as fotos novas: nem no modo automático ele sai antes da sua aprovação', esperaAprovacao);
  previa.aprovar(nova);
  st.aprovarAntes = false;
  check('aprovado por você: a espera some e o envio segue', !previa.esperaSuaAprovacao(nova) && !('aprovar' in nova.refazerFotos) && autosend.podeEnviar(nova) && previa.info(nova).fotosAprovar === false);
  st.aprovarAntes = true;
  storage.save('settings');

  // b) As fotos novas do dono num site já enviado: refeito, sem aprovação (a mensagem já foi)
  autosend.prepararAFrente(cfg());
  await esperar(bbEnv);
  check('depois, o site já enviado com a foto do dono: refeito com a marca e sem esperar aprovação (a mensagem já foi)',
    bbEnv.refazerFotos && bbEnv.refazerFotos.resultado === 'refeito' && bbEnv.refazerFotos.porque === 'novas' && !bbEnv.refazerFotos.aprovar &&
    fotosVivo.comFotosReais(bbEnv.previa.projeto) && (bbEnv.previa.fotos || []).some(f => f.real) && !previa.esperaSuaAprovacao(bbEnv),
    JSON.stringify(bbEnv.refazerFotos));

  // c) A odontologia de antes (com o banco), antes dos de antes na fila
  check('depois, a odontologia de antes (fora da fila), antes da barbearia de antes que está na fila', previa.proximaFotos(fila()) === od1);
  autosend.prepararAFrente(cfg());
  await esperar(od1);
  const htmlOd1 = previa.pagina(od1);
  check('a odontologia refeita: a marca, sem nenhuma imagem de banco (nem no DNA), e sem esperar aprovação (as regras de sempre)',
    od1.refazerFotos && od1.refazerFotos.resultado === 'refeito' && od1.refazerFotos.porque === 'banco' && !od1.refazerFotos.aprovar &&
    fotosVivo.comFotosReais(od1.previa.projeto) && !BANCO.test(htmlOd1) && !D.criativoDe(od1.previa.projeto).banco_recentes,
    JSON.stringify(od1.refazerFotos));
  st.aprovarAntes = false;
  check('modo automático: refeita, a odontologia segue as regras de sempre (sai sozinha)', autosend.podeEnviar(od1));
  st.aprovarAntes = true;

  // d) Os de antes: o da fila primeiro, depois o mais antigo
  check('depois, a barbearia de antes que está na fila, antes da pizzaria de antes (mais antiga, fora da fila)', previa.proximaFotos(fila()) === bb1);
  autosend.prepararAFrente(cfg());
  await esperar(bb1);
  check('a barbearia de antes refeita com a marca (por quê: "antes")',
    bb1.refazerFotos && bb1.refazerFotos.resultado === 'refeito' && bb1.refazerFotos.porque === 'antes' && fotosVivo.comFotosReais(bb1.previa.projeto) && !previa.esperaFotos(bb1),
    JSON.stringify(bb1.refazerFotos));
  check('não toca em quem não espera', [pzEnv, x, y, velho, outro].every(l => !l.refazerFotos) && !fotosVivo.comFotosReais(x.previa.projeto));
  const pm2 = previa.painelMotor();
  check('a aba Aprovar: 4 refeitos hoje, 1 esperando (a pizzaria de antes)', pm2.hoje === 4 && pm2.fotos === 1 && previa.proximaFotos(fila()) === pz1, JSON.stringify(pm2));
  outro.refazerNota = { tentadoEm: new Date().toISOString(), resultado: 'mantido', motivo: 'teste' };
  check('cota cheia (4 das fotos e 1 da correção nova): o robô para até amanhã', previa.refeitosHoje() === 5 && previa.proximaFotos(fila()) === null &&
    (() => { autosend.prepararAFrente(cfg()); return !previa.montando(pz1) && !pz1.refazerFotos; })());
  // "Amanhã": as tentativas de hoje passam para ontem
  for (const l of [nova, bbEnv, od1, bb1]) l.refazerFotos.tentadoEm = ontem();
  outro.refazerNota.tentadoEm = ontem();
  check('no dia seguinte, a cota volta', previa.refeitosHoje() === 0 && previa.proximaFotos(fila()) === pz1);
  storage.save('leads');

  // e) Uma vez por dia e as mesmas fotos: o site já enviado e refeito ganha mais uma foto do dono
  const outraFoto = (await darFotos(bbEnv, [{ origem: 'dono', min: 45 }]))[0];
  bbEnv.refazerFotos.tentadoEm = new Date().toISOString();
  const hojeNao = previa.esperaFotos(bbEnv);
  const infoHoje = previa.infoFotos(bbEnv);
  bbEnv.refazerFotos.tentadoEm = ontem();
  check('mais uma foto do dono depois do site refeito: hoje não (já refeito hoje; a ficha diz "amanhã"), amanhã sim',
    hojeNao === 0 && infoHoje.novas === 1 && infoHoje.amanha === true && !infoHoje.esperandoNovidade && previa.esperaFotos(bbEnv) === 1 && previa.infoFotos(bbEnv).espera === 'novas',
    JSON.stringify(infoHoje));
  tirarFotos(bbEnv, [outraFoto.id]);
  check('sem a foto nova, as mesmas fotos não fazem o robô refazer', previa.esperaFotos(bbEnv) === 0);
  const fotoAprovada = (await darFotos(nova, [{ origem: 'dono', min: 45 }]))[0];
  const infoAprov = previa.infoFotos(nova);
  check('o site que você aprovou não é refeito sozinho com a foto nova: a ficha mostra a foto fora do site (Refazer site fica com você)',
    previa.esperaFotos(nova) === 0 && infoAprov.novas === 1 && !infoAprov.esperandoNovidade && !infoAprov.amanha && infoAprov.espera === '', JSON.stringify(infoAprov));
  tirarFotos(nova, [fotoAprovada.id]);

  // ─── 3. A cópia volta quando dá errado ─────────────────────────────────────
  console.log('\n3. A cópia volta quando dá errado (e não tenta de novo)');
  const restaurada = async (l, nome, prepara, desfaz, esperado) => {
    fs.writeFileSync(marcador(l), `anterior de ${l.id}`);
    const antes = copia(l.previa);
    const iaAntes = copia(l.ia);
    const esperaAntes = previa.esperaFotos(l);
    prepara();
    await previa.refazerComFotos(l).catch(() => {});
    desfaz();
    const h = historico(l);
    const mesmo = semHistorico(l.previa) === semHistorico(antes);
    check(`a cópia volta (${nome}): o site, a mensagem e os arquivos de antes, e o histórico explica`,
      esperaAntes > 0 && mesmo && JSON.stringify(l.ia) === JSON.stringify(iaAntes) && fs.readFileSync(marcador(l), 'utf8') === `anterior de ${l.id}` && !l.previaFalha &&
      l.refazerFotos && l.refazerFotos.resultado === 'mantido' && esperado.test(l.refazerFotos.motivo) &&
      h.some(t => /^fotos_reais: Não deu para refazer com as fotos reais \(.+\); o site anterior continua\.$/.test(t)) && !fs.existsSync(pastaCopia(l)),
      `${esperaAntes} ${mesmo} ${JSON.stringify(l.refazerFotos)} ${h.slice(-2).join(' | ')}`);
    check(`depois da falha (${nome}), não tenta de novo`, previa.esperaFotos(l) === 0 && previa.proximaFotos(fila()) !== l);
    return l;
  };
  await restaurada(pz1, 'o navegador caiu', () => { QA.lancar = true; }, () => { QA.lancar = false; }, /O navegador caiu/);
  const pz2 = await criar('fr-pz-sem-ia', 'pizzaria', { naFila: false, antes: true });
  await restaurada(pz2, 'a IA não montou o projeto', () => { IA.erro = Object.assign(new Error('Resposta fora do formato (teste).'), { tipo: 'formato' }); }, () => { IA.erro = null; }, /a IA não montou o projeto/);
  const od2 = await criar('fr-od-erro', 'odontologia', { naFila: false, antes: true });
  await restaurada(od2, 'o site novo saiu com erro', () => { QA.erro = 'Imagem quebrada (teste).'; }, () => { QA.erro = ''; }, /o site novo saiu com erro/);
  check('a odontologia que voltou continua com as imagens do banco de antes (o site anterior inteiro)', !fotosVivo.comFotosReais(od2.previa.projeto) && BANCO.test(previa.pagina(od2)));

  // Fotos novas e a falha: as mesmas fotos não fazem tentar de novo, nem amanhã; uma foto nova, sim
  const n2 = await criar('fr-bb-novas-falha', 'barbearia', { naFila: false });
  const fotosN2 = await darFotos(n2, [{ origem: 'dono', funcao: 'abertura' }]);
  await restaurada(n2, 'fotos novas, o navegador caiu', () => { QA.lancar = true; }, () => { QA.lancar = false; }, /O navegador caiu/);
  n2.refazerFotos.tentadoEm = ontem();
  const amanhaMesmas = previa.esperaFotos(n2);
  await darFotos(n2, [{ origem: 'dono', min: 40 }]);
  check('fotos novas que não deram certo: o robô guarda as fotos consideradas; amanhã, com as mesmas, não tenta; com uma foto nova, tenta',
    mesmos(n2.refazerFotos.vistas || [], fotosN2.map(f => f.id)) && n2.refazerFotos.porque === 'novas' && amanhaMesmas === 0 && previa.esperaFotos(n2) === 1,
    JSON.stringify({ rf: n2.refazerFotos, amanhaMesmas }));
  n2.autoSkip = true;

  // Sem crédito (ou o limite): a cópia volta, o erro sobe e o robô tenta de novo depois (não conta na cota)
  const cred = await criar('fr-credito', 'barbearia', { naFila: false, antes: true });
  const antesCred = copia(cred.previa);
  const hojeAntes = previa.refeitosHoje();
  IA.erro = Object.assign(new Error('Sem créditos (teste).'), { tipo: 'pausa' });
  let subiu = null;
  await previa.refazerComFotos(cred).catch(e => { subiu = e; });
  IA.erro = null;
  check('sem crédito: a cópia volta, o erro sobe para o robô pausar e o site continua esperando (não conta na cota)',
    subiu && subiu.tipo === 'pausa' && !cred.refazerFotos && previa.esperaFotos(cred) === 3 && semHistorico(cred.previa) === semHistorico(antesCred) && previa.refeitosHoje() === hojeAntes,
    JSON.stringify({ subiu: subiu && subiu.tipo, rf: cred.refazerFotos, espera: previa.esperaFotos(cred) }));
  cred.autoSkip = true;

  // Reinício no meio: a montagem trocou o site e o sistema caiu antes de terminar
  const meio = await criar('fr-reinicio', 'pizzaria', { naFila: false, antes: true });
  fs.writeFileSync(marcador(meio), 'anterior de fr-reinicio');
  const antesMeio = copia(meio.previa);
  const iaMeio = copia(meio.ia);
  fs.mkdirSync(path.dirname(pastaCopia(meio)), { recursive: true });
  fs.cpSync(fotos.pastaDaPrevia(meio.previa.slug), pastaCopia(meio), { recursive: true });
  meio.refazerFotos = { inicio: new Date().toISOString(), copia: { previa: copia(meio.previa), ia: copia(meio.ia) } };
  meio.previa = { ...copia(meio.previa), situacao: 'montando', versaoSite: meio.previa.versaoSite + 1, projeto: { ...meio.previa.projeto, criativo: { ...meio.previa.projeto.criativo, fotos: 2 } } };
  meio.ia = { mensagem: 'Mensagem nova pela metade.' };
  meio.montagem = { inicio: new Date().toISOString(), motivo: 'fotos' };
  fs.writeFileSync(marcador(meio), 'site novo pela metade');
  const infoMeio = previa.infoFotos(meio);
  check('com o robô no meio (a cópia guardada), o site não espera de novo e a ficha mostra "refazendo"', previa.esperaFotos(meio) === 0 && infoMeio && infoMeio.refazendo === true && infoMeio.robo === null);
  previa.iniciar();
  check('reinício no meio: o site anterior volta (a prévia, a mensagem e os arquivos), sem "montagem interrompida", e não tenta de novo',
    semHistorico(meio.previa) === semHistorico(antesMeio) && JSON.stringify(meio.ia) === JSON.stringify(iaMeio) &&
    fs.readFileSync(marcador(meio), 'utf8') === 'anterior de fr-reinicio' && !meio.montagem && !meio.previaFalha &&
    meio.refazerFotos.resultado === 'mantido' && /reiniciou/.test(meio.refazerFotos.motivo) && previa.esperaFotos(meio) === 0 && !fs.existsSync(pastaCopia(meio)),
    JSON.stringify(meio.refazerFotos));
  const infoMantido = previa.infoFotos(meio);
  check('a ficha: "não deu para refazer; o site anterior continua", com o motivo', infoMantido.robo && infoMantido.robo.resultado === 'mantido' && /reiniciou/.test(infoMantido.robo.motivo) && !infoMantido.refazendo);

  // ─── 4. O motor desligado e o site de antes do motor novo ────────────────────
  console.log('\n4. O motor desligado no nicho e o site de antes do motor novo');
  const pz3 = await criar('fr-pz-desligado', 'pizzaria', { naFila: false, antes: true });
  const antesDesligar = previa.painelMotor().fotos;
  motor.ligar('pizzaria', false);
  check('motor desligado na pizzaria: o site dela não espera, a ficha não mostra o bloco e a aba Aprovar não conta',
    previa.esperaFotos(pz3) === 0 && previa.infoFotos(pz3) === null && previa.painelMotor().fotos === antesDesligar - 1 && previa.info(pz3).esperaFotos === '');
  motor.ligar('pizzaria');
  pz3.autoSkip = true;
  velho.autoSkip = false;
  storage.save('leads');
  await previa.refazerComMotor(velho);
  check('o "refazer com o motor novo" já sai com as fotos reais (a marca), e o site não espera o robô das fotos depois',
    velho.refazerCriativo && velho.refazerCriativo.resultado === 'refeito' && fotosVivo.comFotosReais(velho.previa.projeto) && previa.esperaFotos(velho) === 0,
    JSON.stringify(velho.refazerCriativo));
  check('nenhuma mensagem saiu: só os testes do robô (nada foi enviado)', leads.all().every(l => !l.contactedAt || [bbEnv, pzEnv].includes(l)));

  for (const n of NICHOS) motor.ligar(n, ligadosAntes.includes(n));
  console.log(`\n${ok} ok, ${falhas} falha(s)`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
