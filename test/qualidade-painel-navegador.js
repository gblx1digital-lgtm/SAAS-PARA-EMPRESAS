/**
 * Teste no navegador do painel da metodologia nova de qualidade (public/app.js e public/app.css). npm run test:navegador
 * O sistema sobe neste processo com a IA simulada (o avaliador e o corretor) e uma conferência simulada que fotografa o
 * site de verdade (as primeiras telas em 360, 390, 430, 768 e 1440 px e as seções em 390 e 1440 px): assim o antes e
 * depois mostra a mudança que o corretor fez. Sem o Chromium, o teste é pulado.
 * - Aba Aprovar: o site que chegou ao padrão ("Aprovado", a nota confirmada, os critérios medidos marcados, o último
 *   ciclo com a nota inicial e a melhor, os 8 botões, as rodadas com as correções aceitas, a tabela de notas, o antes e
 *   depois com as imagens carregadas e as evidências de cada teste); o site empacado ("Aguardando revisão manual", as
 *   correções recusadas com o motivo).
 * - Um botão de correção focada: confirma, acompanha as etapas do ciclo no cartão e mostra o resultado no fim.
 * - A ficha (o mesmo painel) e as configurações em Mensagens e IA (a metodologia nova, as rodadas e os sites corrigidos
 *   ou refeitos por dia).
 * - Envio automático só com site 100%: o site que não chegou ao padrão fica em "Não chegaram ao padrão (o robô não
 *   envia)", o bloco "Qualidade dos sites" com o resumo e o Copiar relatório, e o freio com o Continuar.
 * - Celular (390 px): sem rolagem lateral, com os quadros abertos. Nenhum erro no console.
 * PRINTS=<pasta>: guarda as telas do painel (2x) para conferir a olho.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'qualidade-painel-'));
const PORTA = 6700 + Math.floor(Math.random() * 250);
Object.assign(process.env, {
  DATA_DIR: DATA, PORT: String(PORTA), NODE_ENV: 'test', ADMIN_PASSWORD: 'senha-de-teste', WHATSAPP_FAKE: '1', ANTHROPIC_API_KEY: '',
  PREVIA_URL: `http://127.0.0.1:${PORTA}`
});
delete process.env.QA_FALSO;
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const qa = require('../src/site/qa');
const CHROMIUM = qa.caminhoChromium();
if (!CHROMIUM) {
  console.log('Teste no navegador pulado: o Chromium não foi encontrado (defina CHROMIUM_PATH).');
  fs.rmSync(DATA, { recursive: true, force: true });
  process.exit(0);
}
const puppeteer = require('puppeteer-core');
const AV = require('../src/site/avaliacao');
const pv3 = require('../src/site/criativo/prompt');
const revisao = require('../src/site/revisao');
const fx = require('./fixtures/sites');

const PRINTS = process.env.PRINTS ? path.resolve(process.env.PRINTS) : '';
if (PRINTS) fs.mkdirSync(PRINTS, { recursive: true });
let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const BASE = `http://127.0.0.1:${PORTA}`;
let browser = null;

// ─── A conferência simulada: fotografa o site de verdade (sem contar como abertura) ────────────────────────────────
const TELAS = [['celular-topo.jpg', 360, 740], ['celular-390-topo.jpg', 390, 844], ['celular-430-topo.jpg', 430, 932], ['tablet-topo.jpg', 768, 1024], ['computador-topo.jpg', 1440, 900]];
const TESTES = [
  { nome: 'menu', largura: 390, essencial: true, ok: true },
  { nome: 'agendamento online', largura: 390, essencial: true, ok: true, detalhe: 'serviço, horário e confirmação em 3 passos' },
  { nome: 'agendamento online', largura: 1440, essencial: true, ok: true },
  { nome: 'mapa', largura: 390, essencial: false, ok: true }
];
async function conferirFotografando(url, pasta) {
  fs.rmSync(pasta, { recursive: true, force: true });
  fs.mkdirSync(pasta, { recursive: true });
  const page = await browser.newPage();
  const capturas = [];
  const secoes = [];
  try {
    await page.setExtraHTTPHeaders(qa.cabecalhos());
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    for (const [nome, w, h] of TELAS) {
      await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: w < 768, hasTouch: w < 768 });
      await page.goto(url, { waitUntil: 'load' });
      await pausa(100);
      fs.writeFileSync(path.join(pasta, nome), Buffer.from(await page.screenshot({ type: 'jpeg', quality: 72 })));
      capturas.push(nome);
      if (w !== 390 && w !== 1440) continue;
      // As 2 primeiras seções depois da abertura (o topo fixo escondido), como a conferência de verdade
      await page.evaluate(() => document.querySelectorAll('header, .barra-agendar, .barra-celular').forEach(el => { el.style.visibility = 'hidden'; }));
      const els = await page.$$('main section[id]:not(#inicio)');
      for (let i = 0; i < Math.min(2, els.length); i++) {
        const arq = `secao-${w}-${i + 1}.jpg`;
        const info = await els[i].evaluate(el => ({ id: el.id, c: el.dataset.c || '', titulo: ((el.querySelector('h2') || {}).textContent || '').trim().slice(0, 60) }));
        fs.writeFileSync(path.join(pasta, arq), Buffer.from(await els[i].screenshot({ type: 'jpeg', quality: 72 })));
        capturas.push(arq);
        let s = secoes.find(x => x.id === info.id);
        if (!s) secoes.push(s = { ...info });
        s[w === 390 ? 'celular' : 'computador'] = arq;
      }
    }
  } finally { await page.close(); }
  return {
    disponivel: true, ok: true, erros: [], avisos: [], tetos: {}, motivosTeto: {}, interacoes: {}, duracaoMs: 1,
    medidas: Object.fromEntries([360, 390, 430, 768, 1440].map(w => [w, { rolagemLateral: false, fora: [], cortados: [], sobrepostos: [], pequenos: [], invisiveis: 0, quebradas: [], altura: 3000, pesoKb: 700, lcpMs: 1200, cls: 0.01 }])),
    capturas, telas: [360, 390, 430, 768, 1440], testes: copia(TESTES), secoes,
    demonstracao: { ok: true, falta: [] },
    textos: { suspeitos: [], nome: 3, cidade: 1, repetidas: [], genericas: [], longos: [], secoes: secoes.map(s => ({ id: s.id, c: s.c, titulo: s.titulo, texto: s.titulo })) },
    uso: {
      desempenho: { nota: 10, motivos: [], nivel: 'excelente' },
      carregamento: { lcpMs: 1500, fcpMs: 900, cls: 0.01, tbtMs: 40, pesoKb: 820, carregamentoMs: 1400, capaSobDemanda: false, grandes: [] },
      rolagem: { quadros: 240, duracaoMs: 4100, atrasados: 3, maiorQuadroMs: 70, quadroTipicoMs: 16, clsRolagem: 0, tarefasLongas: 1, bloqueioMs: 20, revelacao: { blocos: 8, medidos: 8, nunca: 0, mediaMs: 420, maiorMs: 700 }, semDemanda: [] }
    },
    escondidos: []
  };
}

function avaliacaoJson(spec = {}) {
  return {
    notas: Object.fromEntries(AV.DA_IA.map(id => {
      const nota = spec[id] ?? 10;
      return [id, {
        nota, justificativa: nota < 9 ? `O critério ${id} ficou abaixo do padrão na primeira tela do celular.` : `A primeira tela do celular mostra o nome, a ação e o convite para agendar (critério ${id}).`,
        evidencias: ['C2 primeira tela no celular (390 px)', 'M1'], problema: nota < 9 ? 'O título da abertura fica pequeno no celular e perde força.' : '', onde: nota < 9 ? 'primeira tela no celular' : '', comparacao: ''
      }];
    })),
    resumo: spec.resumo || 'Site claro, com o agendamento à vista e a identidade da barbearia.', pontosFortes: ['A paleta e as fontes combinam com a barbearia.', 'O agendamento aparece logo na primeira tela.'],
    reescrever: spec.reescrever || [], inventado: []
  };
}

(async () => {
  const inicio = Date.now();
  try {
    browser = await puppeteer.launch({
      executablePath: CHROMIUM, headless: true, protocolTimeout: 60000,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--no-zygote', '--hide-scrollbars', '--mute-audio', '--font-render-hinting=none', '--disable-extensions']
    });
    const ia = require('../src/ia');
    const volume = require('../src/volume');
    const storage = require('../src/storage');
    const leads = require('../src/leads');
    const previa = require('../src/previa');
    const ciclo = require('../src/site/ciclo');
    const motor = require('../src/site/criativo/motor');

    // ─── IA simulada ──────────────────────────────────────────────────────────
    ia.configurada = () => true;
    ia.limiteAtingido = () => '';
    ia.projetarSiteV3 = async (lead, opts = {}) => {
      const base = JSON.parse(JSON.stringify(fx.PROJETO_BARBEARIA).split('Barbearia Seu Zeca').join(lead.name));
      const PLANO = [['servicos', 'tabela'], ['equipe', 'lista'], ['agende', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'cartao'], ['final', 'tipografico'], ['rodape', 'colunas']];
      const j = {
        analise: base.analise,
        criativo: {
          direcao: 'moderna', conceito: 'Corte de bairro', resumo: 'Uma casa de bairro com agenda aberta.', porque: 'Atende de terça a sábado no centro.',
          personalidade: 'direta e gentil', sensacao: 'confiança', modo: 'claro', cor_fundo: '#f7f5f2', cor_texto: '#1b1d1f', cor_marca: '#1f6f78', cor_destaque: '#e0a03a', cor_escura: '#13262a',
          tipografia: '', detalhe: '', elementos: ['geometricas', 'selos'], primeira_dobra: 'tipografica', cabecalho: 'barra', barra_celular: 'dupla', titulos: 'numerado',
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
    ia.revisarSite = async () => ({ json: { notas: Object.fromEntries(revisao.IDS.map(id => [id, { nota: 9, motivo: '', correcao: '' }])), resumo: 'Revisão de antes.', pontosFortes: [] }, custo: 0 });
    ia.preparar = async (lead) => { lead.ia = { mensagem: `Olá! Montei um site de demonstração para a ${lead.name}.` }; };
    ia.pronta = (lead) => (lead && lead.ia && lead.ia.mensagem) || null;
    const AVQ = new Map();
    ia.avaliarSite = async (lead, { conf, pasta, vizinhos = [], historico = null, padrao = null } = {}) => {
      const p = AV.pedido(lead, conf, pasta, { vizinhos, historico, padrao });
      await pausa(300);
      const lista = AVQ.get(lead.id) || [];
      const spec = lista.length ? lista.shift() : {};
      return { json: avaliacaoJson(spec), custo: 0.3, rotulos: p.rotulos, validos: p.validos };
    };
    const COQ = new Map();
    ia.corrigirSite = async (lead) => {
      await pausa(300);
      const lista = COQ.get(lead.id) || [];
      const ops = lista.length ? lista.shift() : [];
      return {
        json: {
          plano: [{ criterio: 'impacto', causa: 'O título da abertura fica pequeno no celular.', acao: 'Aumentar o título só no celular.' }],
          operacoes: ops.map(([campo, valor]) => ({ tipo: 'celular', alvo: '', campo, valor, criterio: 'mobile', motivo: 'o título perde força no celular' })),
          resumo: 'Só o celular muda.'
        },
        custo: 0.2
      };
    };
    volume.atual = () => ({ persistente: true });
    qa.disponivel = () => true;
    qa.conferir = async (url, opts = {}) => conferirFotografando(url, opts.pasta);
    qa.assinaturas = async (lista) => lista.map(x => ({ url: x.url, erro: 'sem assinatura (teste)' }));

    require('../server.js');
    for (let i = 0; i < 100; i++) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { /* subindo */ } await pausa(50); }
    Object.assign(storage.read('settings', {}), { senderName: 'Ana', sitesPorDia: 200, aprovarAntes: true });
    storage.save('settings');
    motor.ligar('barbearia');

    let tel = 0;
    const criar = async (id, nome) => {
      tel++;
      const lead = { ...copia(fx.BARBEARIA), id, name: nome, photos: [], status: 'novo', mobile: true, phone: `(43) 98777-${String(1000 + tel)}` };
      leads.all().push(lead);
      await previa.preparar(lead, { motivo: 'manual' });
      return lead;
    };
    console.log('Preparando os sites (com as capturas de verdade)...');
    const a = await criar('qp-a', 'Barbearia Navalha Dourada');
    const b = await criar('qp-b', 'Barbearia Corte Certo');
    const c = await criar('qp-c', 'Barbearia Bigode Fino');
    AVQ.set(a.id, [{ impacto: 8 }, {}, {}]);
    COQ.set(a.id, [[['titulo', 'maior'], ['espaco', 'amplo']]]);
    await previa.qualidade(a, { acao: 'ciclo' });
    AVQ.set(b.id, [{ impacto: 8, personalizacao: 8 }, { impacto: 8, personalizacao: 8 }, { impacto: 8, personalizacao: 8 }, { impacto: 8, personalizacao: 8 }]);
    COQ.set(b.id, [[['titulo', 'maior']], [['titulo', 'maior']], [['espaco', 'amplo']], [['espaco', 'compacto']]]);
    await previa.qualidade(b, { acao: 'ciclo' });
    check('preparo: um site chegou ao padrão e o outro empacou', previa.status(a) === 'aprovado' && previa.status(b) === 'revisao_manual' && previa.status(c) === 'revisao_manual',
      `${previa.status(a)} ${previa.status(b)} ${previa.status(c)}`);

    // ─── A tela ───────────────────────────────────────────────────────────────
    const page = await browser.newPage();
    // Os erros do console a partir do painel (a página de login, fora do https, não conta; o painel não tem ícone de aba)
    const erros = [];
    let registrar = false;
    page.on('console', m => { if (registrar && m.type() === 'error' && !/favicon\.ico/.test((m.location() || {}).url || '')) erros.push(m.text()); });
    page.on('pageerror', e => erros.push(e.message));
    page.on('dialog', d => d.accept());
    const escala = PRINTS ? 2 : 1;
    await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: escala });
    await page.goto(`${BASE}/login`, { waitUntil: 'load' });
    await page.type('#password', 'senha-de-teste');
    await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.click('#login-form button[type="submit"]')]);
    registrar = true;
    // As telas para conferir a olho (a barra do alto, que fica presa no topo, sai da frente durante a captura)
    const print = async (nome, sel) => {
      if (!PRINTS) return;
      const el = await page.$(sel);
      if (!el) return;
      await page.evaluate(() => { document.querySelector('.topbar').style.position = 'static'; });
      await el.screenshot({ path: path.join(PRINTS, `${nome}.png`) });
      await page.evaluate(() => { document.querySelector('.topbar').style.position = ''; });
    };
    const abrirAprovar = async () => {
      await page.click('.tab[data-tab="whatsapp"]');
      await page.click('.subtab[data-sub="aprovar"]');
      await page.waitForSelector('#ap-lista .ap-card[data-id="qp-a"] .ciclo-box', { timeout: 20000 });
    };
    await abrirAprovar();
    const card = (id) => `#ap-lista .ap-card[data-id="${id}"]`;

    // O site que chegou ao padrão
    const ia1 = await page.$eval(card('qp-a'), el => ({
      pill: (el.querySelector('.pill') || {}).className || '',
      confirmada: (el.querySelector('.notas-resumo .conf-ok') || {}).textContent || '',
      medidos: [...el.querySelectorAll('.notas-lista li')].filter(li => li.querySelector('.tag-medido')).map(li => li.querySelector('span').textContent),
      cicloBox: (el.querySelector('.ciclo-box') || {}).textContent || '',
      botoes: [...el.querySelectorAll('.qualidade-acoes button[data-qualidade]')].map(b => [b.dataset.qualidade, b.textContent.trim(), b.disabled]),
      liberacao: (el.querySelector('.lib-ok') || {}).textContent || ''
    }));
    check('Aprovar: o site no padrão aparece "Aprovado", com a nota confirmada por uma segunda avaliação e a liberação',
      /st-aprovado/.test(ia1.pill) && /confirmada por uma segunda avaliação/.test(ia1.confirmada) && /passou em todas as condições/.test(ia1.liberacao), JSON.stringify(ia1));
    check('Aprovar: os critérios técnicos (desempenho e funcionalidades) com a marca "medido"', ia1.medidos.length === 2 && ia1.medidos.some(t => /Desempenho/.test(t)) && ia1.medidos.some(t => /Funcionalidades/.test(t)), JSON.stringify(ia1.medidos));
    check('Aprovar: o último ciclo com a nota inicial e a melhor (no ar), as rodadas e o motivo da parada',
      /Avaliar e corrigir/.test(ia1.cicloBox) && /1 de 5 rodadas/.test(ia1.cicloBox) && /Inicial\s*9,8/.test(ia1.cicloBox) && /Melhor \(no ar\)\s*10/.test(ia1.cicloBox) && /confirmad/.test(ia1.cicloBox), ia1.cicloBox.replace(/\s+/g, ' '));
    const nomes = ['Avaliar e corrigir', 'Melhorar impacto visual', 'Corrigir versão mobile', 'Melhorar personalização', 'Aprimorar textos', 'Corrigir fluidez', 'Refazer só a primeira dobra', 'Reavaliar projeto'];
    check('Aprovar: os 8 botões da metodologia nova, na ordem, ligados', ia1.botoes.map(x => x[1]).join('|') === nomes.join('|') && ia1.botoes.every(x => !x[2]), JSON.stringify(ia1.botoes));

    // As rodadas, a tabela de notas e o antes e depois (carregados ao abrir)
    await page.click(`${card('qp-a')} details.versoes > summary`);
    await page.waitForSelector(`${card('qp-a')} details.versoes .notas-tabela`, { timeout: 10000 });
    const ia2 = await page.$eval(card('qp-a'), el => {
      const v = el.querySelector('details.versoes');
      const tab = v.querySelector('.notas-tabela');
      return {
        colunas: [...tab.querySelectorAll('thead th')].map(th => th.textContent.replace(/\s+/g, ' ').trim()),
        linhas: tab.querySelectorAll('tbody tr').length,
        impacto: [...tab.querySelectorAll('tbody tr')].map(tr => tr.textContent.replace(/\s+/g, ' ').trim()).find(t => /^Impacto/.test(t)) || '',
        rodadas: [...v.querySelectorAll('.rodadas > li')].map(li => li.textContent.replace(/\s+/g, ' ').trim()),
        aceitas: v.querySelectorAll('.ops-sim li').length,
        pares: [...v.querySelectorAll('.antes-depois')].map(f => f.querySelector('figcaption').textContent),
        imagens: [...v.querySelectorAll('.antes-depois img')].map(i => i.getAttribute('src'))
      };
    });
    check('Aprovar: a tabela de notas (a inicial e a última, que é a melhor) com os 10 critérios e a média', ia2.colunas.length === 3 && /^Inicial\s*versão 1$/.test(ia2.colunas[1]) && /^Última e melhor\s*versão 2$/.test(ia2.colunas[2]) && ia2.linhas === 11 && /Impacto.*8.*10/.test(ia2.impacto),
      JSON.stringify([ia2.colunas, ia2.linhas, ia2.impacto]));
    check('Aprovar: a rodada com o nível, o plano, as correções aceitas e o efeito',
      ia2.rodadas.length === 1 && /Rodada 1/.test(ia2.rodadas[0]) && /nível 1/.test(ia2.rodadas[0]) && /Plano:/.test(ia2.rodadas[0]) && /Melhorou: média 9,8 → 10/.test(ia2.rodadas[0]) && ia2.aceitas === 2, JSON.stringify(ia2.rodadas));
    check('Aprovar: o antes e depois da primeira tela no celular e no computador, das versões guardadas', ia2.pares.slice(0, 2).join('|') === 'Primeira tela no celular|Primeira tela no computador' && ia2.imagens.every(s => /\/previa\/versoes\/\d+\/captura\/[a-z0-9-]+\.jpg\?e=\d+$/.test(s)),
      JSON.stringify([ia2.pares, ia2.imagens]));
    await page.$eval(`${card('qp-a')} .antes-depois`, el => el.scrollIntoView());
    await page.waitForFunction((sel) => [...document.querySelectorAll(`${sel} .antes-depois img`)].slice(0, 4).every(i => i.complete && i.naturalWidth > 0), { timeout: 15000 }, card('qp-a')).catch(() => {});
    const carregadas = await page.$$eval(`${card('qp-a')} .antes-depois img`, l => l.slice(0, 4).map(i => [i.complete, i.naturalWidth]));
    check('Aprovar: as imagens de antes e de depois carregam', carregadas.length === 4 && carregadas.every(([c2, w]) => c2 && w > 300), JSON.stringify(carregadas));
    const diferentes = await page.evaluate(async (sel) => {
      const [antes, depois] = [...document.querySelectorAll(`${sel} .antes-depois`)][0].querySelectorAll('img');
      const bytes = async (u) => new Uint8Array(await (await fetch(u)).arrayBuffer()).length;
      return [await bytes(antes.src), await bytes(depois.src)];
    }, card('qp-a'));
    check('Aprovar: a primeira tela do celular mudou entre o antes e o depois (o título maior)', diferentes[0] !== diferentes[1], JSON.stringify(diferentes));

    // As evidências dos testes
    await page.click(`${card('qp-a')} details.evidencias > summary`);
    const ev = await page.$eval(`${card('qp-a')} details.evidencias`, el => ({
      resumo: el.querySelector('summary').textContent.replace(/\s+/g, ' ').trim(),
      testes: [...el.querySelectorAll('.lib-lista li')].map(li => li.textContent.replace(/\s+/g, ' ').trim()),
      texto: el.textContent.replace(/\s+/g, ' ')
    }));
    check('Aprovar: as evidências (cada teste com a largura e o detalhe, o celular lento, a rolagem e os textos)',
      /4 passaram, 0 falharam · larguras 360, 390, 430, 768, 1440 px/.test(ev.resumo) && ev.testes.length === 4 && ev.testes.some(t => /agendamento online \(390 px\): serviço, horário/.test(t)) &&
      ev.testes.some(t => /mapa \(390 px, secundário\)/.test(t)) && /nota 10 · maior elemento \(LCP\) 1,5 s/.test(ev.texto) && /3 de 240 quadros atrasados/.test(ev.texto) && /o nome aparece 3 vez/.test(ev.texto),
      JSON.stringify(ev));
    await page.$eval(card('qp-a'), el => el.scrollIntoView());
    await print('1-aprovar-site-aprovado', card('qp-a'));

    // O site empacado: revisão manual, com as correções recusadas
    await page.click(`${card('qp-b')} details.versoes > summary`);
    await page.waitForSelector(`${card('qp-b')} details.versoes .notas-tabela`, { timeout: 10000 });
    const ib = await page.$eval(card('qp-b'), el => ({
      pill: (el.querySelector('.pill') || {}).className || '',
      cicloBox: (el.querySelector('.ciclo-box') || {}).textContent.replace(/\s+/g, ' '),
      recusadas: [...el.querySelectorAll('.ops-nao li')].map(li => li.textContent.trim()),
      rodadas: el.querySelectorAll('details.versoes .rodadas > li').length,
      falhas: [...el.querySelectorAll('.liberacao .lib-nao')].map(li => li.textContent.replace(/\s+/g, ' ').trim()),
      motivos: (el.querySelector('.notas-motivos') || {}).textContent || ''
    }));
    check('Aprovar: o site empacado fica em "Aguardando revisão manual", com o motivo da parada e o que ficou abaixo de 9',
      /st-revisao_manual/.test(ib.pill) && /2 rodadas seguidas sem melhora no nível 3/.test(ib.cicloBox) && /Precisa da sua revisão/.test(ib.cicloBox) && /Impacto visual \(8\)/.test(ib.motivos) &&
      ib.falhas.length === 1 && /Nenhum critério abaixo de 9: Abaixo de 9: Impacto visual \(8\), Personalização \(8\)/.test(ib.falhas[0]),
      JSON.stringify(ib));
    check('Aprovar: as 4 rodadas, com a correção repetida recusada e o motivo', ib.rodadas === 4 && ib.recusadas.some(t => /Recusada: celular titulo = maior: já foi tentada numa rodada que não melhorou/.test(t)), JSON.stringify(ib.recusadas));
    await print('2-aprovar-site-empacado', card('qp-b'));

    // Um botão de correção focada, acompanhado até o fim
    AVQ.set(c.id, [{ mobile: 8 }, {}, {}]);
    COQ.set(c.id, [[['titulo', 'menor']]]);
    await page.click(`${card('qp-c')} button[data-qualidade="mobile"]`);
    await page.waitForSelector('#ap-montando .ap-card[data-id="qp-c"] .passos', { timeout: 15000 });
    const mont = await page.$eval('#ap-montando .ap-card[data-id="qp-c"]', el => ({ passos: [...el.querySelectorAll('.passos li')].map(li => li.textContent), texto: el.textContent.replace(/\s+/g, ' ') }));
    check('Corrigir versão mobile: o cartão acompanha as etapas do ciclo (fila, conferência, avaliação, correção, confirmação e publicação)',
      mont.passos.join('|') === 'Fila|Conferência|Avaliação|Correção|Confirmação|Publicação' && /Avaliando e corrigindo/.test(mont.texto), JSON.stringify(mont));
    const msg1 = await page.$eval('#ap-msg', el => el.textContent);
    check('Corrigir versão mobile: o aviso no alto da aba', /Corrigir versão mobile: Barbearia Bigode Fino\. Acompanhe aqui/.test(msg1), msg1);
    await print('3-aprovar-em-correcao', '#ap-montando .ap-card[data-id="qp-c"]');
    await page.waitForSelector(`${card('qp-c')} .ciclo-box`, { timeout: 180000 });
    await page.waitForFunction(() => /terminou/.test(document.querySelector('#ap-msg').textContent), { timeout: 15000 }).catch(() => {});
    const fim = await page.$eval(card('qp-c'), el => ({ pill: (el.querySelector('.pill') || {}).className || '', cicloBox: el.querySelector('.ciclo-box').textContent.replace(/\s+/g, ' ') }));
    const msg2 = await page.$eval('#ap-msg', el => el.textContent);
    check('Corrigir versão mobile: no fim, o cartão mostra o resultado (aprovado, a correção focada e a reavaliação) e o aviso',
      /st-aprovado/.test(fim.pill) && /Corrigir versão mobile/.test(fim.cicloBox) && /Fez a correção focada e a reavaliação/.test(fim.cicloBox) && /terminou/.test(msg2), JSON.stringify([fim, msg2]));

    // A ficha: o mesmo painel
    await page.click(`${card('qp-a')} button[data-ver="qp-a"]`);
    await page.waitForSelector('#detail[open] #d-previa .ciclo-box', { timeout: 10000 });
    const ficha = await page.$eval('#d-previa', el => ({
      botoes: el.querySelectorAll('.qualidade-acoes button[data-qualidade]').length,
      versoes: Boolean(el.querySelector('details.versoes')), evidencias: Boolean(el.querySelector('details.evidencias')),
      just: Boolean(el.querySelector('details.notas-just'))
    }));
    await page.click('#d-previa details.versoes > summary');
    await page.waitForSelector('#d-previa details.versoes .notas-tabela', { timeout: 10000 });
    check('Ficha: o painel com o ciclo, os 8 botões, as rodadas, as evidências e as justificativas de cada nota', ficha.botoes === 8 && ficha.versoes && ficha.evidencias && ficha.just, JSON.stringify(ficha));
    await page.click('#d-previa details.notas-just > summary');
    const just = await page.$eval('#d-previa details.notas-just', el => el.textContent.replace(/\s+/g, ' '));
    check('Ficha: a justificativa e as evidências de cada nota', /Evidências: C2 primeira tela no celular \(390 px\) · M1/.test(just) && /Desempenho \(10\)/.test(just), just.slice(0, 300));
    await print('4-ficha', '#detail');
    await page.evaluate(() => document.querySelector('#detail').close());

    // Envio automático só com site 100%: o robô separa o site que não chegou ao padrão (com a metodologia nova desligada não
    // há segunda chance); os "Aprovado" ficam. 10 sites novos seguidos abaixo do padrão acionam o freio.
    const separadosAgora = previa.marcarSeparados();
    check('Separados: o robô separa só o site que não chegou ao padrão (os "Aprovado" ficam)', separadosAgora === 1 && Boolean(b.separado) && !a.separado && !c.separado,
      JSON.stringify({ n: separadosAgora, a: Boolean(a.separado), b: Boolean(b.separado), c: Boolean(c.separado) }));
    for (let i = 0; i < 10; i++) previa.registrarTentativa(b, 'novo');
    await page.goto(`${BASE}/`, { waitUntil: 'load' });
    await abrirAprovar();
    await page.waitForSelector('#ap-separados .ap-card[data-id="qp-b"]', { timeout: 10000 });
    const sep = await page.evaluate(() => ({
      box: !document.querySelector('#ap-separados-box').hidden,
      n: document.querySelector('#ap-separados-n').textContent,
      titulo: document.querySelector('#ap-separados-box > summary').textContent.replace(/\s+/g, ' '),
      robo: (document.querySelector('#ap-separados .ap-card[data-id="qp-b"] .ap-robo.separado') || {}).textContent || '',
      naEspera: Boolean(document.querySelector('#ap-lista .ap-card[data-id="qp-b"]')),
      noPadrao: (document.querySelector('#ap-lista .ap-card[data-id="qp-a"] .ap-robo.no-padrao') || {}).textContent || ''
    }));
    check('Aprovar: o separado fica em "Não chegaram ao padrão (o robô não envia)", com o motivo, fora da espera; o "Aprovado" diz quando sai',
      sep.box && sep.n === '1' && /Não chegaram ao padrão \(o robô não envia\)/.test(sep.titulo) && /^Não chegou ao padrão: o robô não envia\./.test(sep.robo) &&
      /segunda chance vale com a metodologia nova ligada/.test(sep.robo) && /Impacto visual \(8\)/.test(sep.robo) && !sep.naEspera && /^No padrão\. Sai quando você aprovar\./.test(sep.noPadrao),
      JSON.stringify(sep));
    const fr = await page.evaluate(() => ({ visivel: !document.querySelector('#ap-freio').hidden, texto: document.querySelector('#ap-freio-texto').textContent }));
    check('Freio: dos últimos 10 sites novos nenhum chegou ao padrão: o aviso no alto da aba, com o relatório e o Continuar',
      fr.visivel && /dos últimos 10 sites novos, nenhum chegou/.test(fr.texto) && /O robô parou de montar e corrigir \(o envio dos aprovados continua\)/.test(fr.texto), JSON.stringify(fr));
    const resumoQ = await page.$eval('#ap-qualidade-resumo', el => el.textContent);
    check('Qualidade dos sites: o resumo de agora e dos últimos 30 dias, com o gasto da IA', /^Agora: 3 sites em Aprovar \(2 no padrão, 0 aprovados por você, \d+ com o robô, 1 separado\)\./.test(resumoQ) &&
      /Últimos 30 dias: 10 sites novos \(0 no padrão na 1ª\), 0 segundas chances/.test(resumoQ) && /gasto da IA US\$ /.test(resumoQ), resumoQ);
    await print('7-aprovar-freio-e-qualidade', '.subpanel[data-sub="aprovar"]');
    await page.click('#ap-qualidade button[data-copiar-relatorio]');
    await page.waitForFunction(() => /Copiado|Selecione o texto/.test(document.querySelector('#ap-relatorio-msg').textContent), { timeout: 10000 });
    const rel = await page.evaluate(() => ({ msg: document.querySelector('#ap-relatorio-msg').textContent, texto: document.querySelector('#ap-relatorio-texto').value }));
    check('Qualidade dos sites: Copiar relatório leva o texto (agora, 30 dias, critérios abaixo de 9 e o que segura a liberação)',
      /^Relatório da qualidade dos sites — /.test(rel.texto) && /Separados \(não chegaram ao padrão\): 1/.test(rel.texto) && /Sites novos: 10; no padrão na 1ª: 0/.test(rel.texto) &&
      /- Impacto visual: 1 \/ 10/.test(rel.texto) && /O que segura a liberação \(agora \/ 30 dias\):/.test(rel.texto), JSON.stringify({ msg: rel.msg, texto: rel.texto.slice(0, 700) }));
    await page.click('#btn-ap-continuar');
    await page.waitForFunction(() => document.querySelector('#ap-freio').hidden, { timeout: 10000 });
    const msgContinuar = await page.$eval('#ap-msg', el => el.textContent);
    check('Freio: Continuar libera (o aviso some e a contagem recomeça)', previa.freio() === null && /O robô volta a montar e corrigir/.test(msgContinuar), msgContinuar);

    // As configurações: a metodologia nova e as rodadas (Mensagens e IA)
    await page.click('.subtab[data-sub="mensagens"]');
    await page.waitForSelector('#m-metodologia', { visible: true });
    const cfg1 = await page.evaluate(() => ({ marcada: document.querySelector('#m-metodologia').checked, rodadas: document.querySelector('#m-rodadas').value, max: document.querySelector('#m-rodadas').max, info: document.querySelector('#m-qualidade-info').textContent }));
    check('Mensagens e IA: a metodologia nova desligada, 5 rodadas (de 1 a 8) e o que cada opção faz', !cfg1.marcada && cfg1.rodadas === '5' && cfg1.max === '8' && /Desligada: os sites novos seguem o processo de hoje/.test(cfg1.info), JSON.stringify(cfg1));
    const rz1 = await page.evaluate(() => ({ v: document.querySelector('#m-refazer-dia').value, max: document.querySelector('#m-refazer-dia').max, info: document.querySelector('#m-refazer-info').textContent }));
    check('Mensagens e IA: sites corrigidos ou refeitos por dia pelo robô (padrão 5, de 1 a 50) e o que vale', rz1.v === '5' && rz1.max === '50' && /até 5 sites por dia, um por vez\./.test(rz1.info), JSON.stringify(rz1));
    await page.click('#m-metodologia');
    await page.$eval('#m-rodadas', el => { el.value = '3'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.$eval('#m-refazer-dia', el => { el.value = '12'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.click('#btn-save-msgs');
    await page.waitForFunction(() => /Salvo/.test(document.querySelector('#m-save-msg').textContent), { timeout: 10000 });
    const cfg2 = await page.evaluate(() => document.querySelector('#m-qualidade-info').textContent);
    check('Mensagens e IA: salvar liga a metodologia nova e muda as rodadas', ciclo.opcoes().metodologiaNova === true && ciclo.opcoes().rodadas === 3 && /Ligada: cada site novo passa pelo ciclo/.test(cfg2) && /Até 3 rodadas/.test(cfg2),
      JSON.stringify([ciclo.opcoes(), cfg2]));
    const rz2 = await page.$eval('#m-refazer-info', el => el.textContent);
    check('Mensagens e IA: salvar muda os sites corrigidos ou refeitos por dia', previa.refazerPorDiaEscolhido() === 12 && previa.refazerPorDia() === 12 && /até 12 sites por dia/.test(rz2),
      JSON.stringify([previa.refazerPorDiaEscolhido(), previa.refazerPorDia(), rz2]));
    await print('5-mensagens-e-ia', '#card-mensagens');
    await page.click('#m-metodologia');
    await page.$eval('#m-rodadas', el => { el.value = '5'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.$eval('#m-refazer-dia', el => { el.value = '5'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.click('#btn-save-msgs');
    await page.waitForFunction(() => /Salvo/.test(document.querySelector('#m-save-msg').textContent), { timeout: 10000 });
    check('Mensagens e IA: e desliga de novo', ciclo.opcoes().metodologiaNova === false && ciclo.opcoes().rodadas === 5 && previa.refazerPorDiaEscolhido() === 5, JSON.stringify(ciclo.opcoes()));

    // Celular (390 px): sem rolagem lateral, com os quadros abertos
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: escala, isMobile: true, hasTouch: true });
    await page.goto(`${BASE}/`, { waitUntil: 'load' });
    await abrirAprovar();
    await page.click(`${card('qp-a')} details.versoes > summary`);
    await page.waitForSelector(`${card('qp-a')} details.versoes .notas-tabela`, { timeout: 10000 });
    await page.click(`${card('qp-a')} details.evidencias > summary`);
    await pausa(300);
    const largura = await page.evaluate(() => ({
      pagina: document.documentElement.scrollWidth,
      cartoes: [...document.querySelectorAll('#ap-lista .ap-card')].map(el => el.scrollWidth - el.clientWidth),
      botoes: [...document.querySelectorAll('.qualidade-acoes button')].every(b => b.getBoundingClientRect().right <= window.innerWidth + 1)
    }));
    check('Celular (390 px): a aba Aprovar sem rolagem lateral, com o painel aberto', largura.pagina <= 390 && largura.cartoes.every(x => x <= 1) && largura.botoes, JSON.stringify(largura));
    await print('6-celular-aprovar', card('qp-a'));
    check('nenhum erro no console', !erros.length, erros.join(' | '));
  } catch (e) {
    falhas++;
    console.log(`FALHA o teste parou: ${e.stack || e}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    fs.rmSync(DATA, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
  console.log(`\n${ok} ok, ${falhas} falhas (${Math.round((Date.now() - inicio) / 1000)} s)`);
  process.exit(falhas ? 1 : 0);
})();
