/**
 * Teste no navegador dos módulos da estrutura própria da odontologia (demonstração). npm run test:navegador
 * Usa o mesmo Chromium da conferência no navegador (CHROMIUM_PATH ou os caminhos conhecidos); sem ele, o teste é pulado.
 * Três consultórios (nomes fictícios, fotos do banco ilustrativo), que juntos têm os módulos novos: tratamentos em abas,
 * em carrossel e em destaque; a clínica em manifesto, em faixa e ao lado; "Para cada momento" em lista e em cartões; a
 * faixa de agendamento; os finais dividido, cartão e foto; e aberturas em arco, editorial e tela cheia. Em 360 e 1440 px:
 * - sem rolagem lateral da página (o carrossel e as abas rolam só dentro deles), antes e depois de rolar até o fim;
 * - todas as fotos carregam, toda foto ilustrativa tem o selo à vista e nada fica escondido depois de rolar;
 * - o botão de agendar na primeira dobra (as medições da conferência);
 * - abas: clique e teclado (setas, Home e End) trocam a área, só um painel aparece e, no celular, a aba escolhida fica à
 *   vista na faixa que rola de lado;
 * - carrossel: no computador, as setas avançam e voltam (apagadas no começo); com o teclado, a lista rola; no celular, o
 *   próximo cartão aparece pela metade;
 * - sem erro no console e sem requisição que falhe; com "reduzir movimento", nada se mexe (nem ao trocar de aba).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const qa = require('../src/site/qa');
const QO = require('../src/site/qa-odontologia');
const pj = require('../src/site/projeto');
const fx = require('./fixtures/sites');

const CHROMIUM = qa.caminhoChromium();
if (!CHROMIUM) {
  console.log('Teste no navegador pulado: o Chromium não foi encontrado (defina CHROMIUM_PATH).');
  process.exit(0);
}
const puppeteer = require('puppeteer-core');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const pausa = (ms) => new Promise(r => setTimeout(r, ms));

// ─── Os três consultórios ────────────────────────────────────────────────────
const IDT = {
  multidisciplinar: { estilo: 'Multidisciplinar, aqua e branco.', fontes: 'contemporaneo', paleta: 'aqua' },
  moderna: { estilo: 'Moderna, azul e branco, tipografia limpa.', fontes: 'clinico', paleta: 'oceano' },
  sofisticada: { estilo: 'Estética sofisticada, champanhe e creme, serifas finas.', fontes: 'sofisticado', paleta: 'champanhe' }
};
const S = (topo, lista) => ({ versao: 1, topo, secoes: lista.map(([tipo, modulo]) => ({ tipo, modulo })), registro: { pedido: '', trocas: [] } });
const CASOS = [
  { rotulo: 'abas', idt: 'multidisciplinar', nome: 'Clínica Horizonte Teste', slug: 'clinica-horizonte-teste-abc123',
    arte: S('arco', [['tratamentos', 'abas'], ['clinica', 'manifesto'], ['momentos', 'lista'], ['faixa_agenda', 'faixa'], ['equipe', 'placas'], ['agende', 'destaque'], ['duvidas', 'acordeao'], ['localizacao', 'mapa'], ['final', 'dividido']]),
    esperado: ['tratamentos:abas', 'clinica:manifesto', 'momentos:lista', 'faixa_agenda:faixa', 'final:dividido'] },
  { rotulo: 'carrossel', idt: 'moderna', nome: 'Odonto Prisma Teste', slug: 'odonto-prisma-teste-abc123',
    arte: S('editorial', [['tratamentos', 'carrossel'], ['momentos', 'cartoes'], ['clinica', 'faixa'], ['agende', 'destaque'], ['localizacao', 'mapa'], ['duvidas', 'acordeao'], ['final', 'cartao']]),
    esperado: ['tratamentos:carrossel', 'momentos:cartoes', 'clinica:faixa', 'final:cartao'] },
  { rotulo: 'destaque', idt: 'sofisticada', nome: 'Clínica Âmbar Teste', slug: 'clinica-ambar-teste-abc123',
    arte: S('imersiva', [['tratamentos', 'destaque'], ['clinica', 'lado'], ['momentos', 'cartoes'], ['agende', 'destaque'], ['localizacao', 'mapa'], ['final', 'foto']]),
    esperado: ['tratamentos:destaque', 'clinica:lado', 'final:foto'] }
];
const TELAS = [{ nome: 'celular', largura: 360, altura: 780, movel: true }, { nome: 'computador', largura: 1440, altura: 900, movel: false }];

function leadDe(c, i) {
  const base = { ...copia(fx.CLINICA), id: `teste-od-modulos-${i}`, name: c.nome, photos: [] };
  const p = JSON.parse(JSON.stringify(fx.PROJETO_CLINICA).replace(/Clínica Sorriso Leve|Sorriso Leve/g, c.nome));
  Object.assign(p.direcao, IDT[c.idt], { abertura: 'tipografica', capa: 0 });
  p.direcao.fotos = [];
  p.secoes = [];
  const projeto = pj.conferir(p, base, { totalFotos: 0 }).projeto;
  projeto.arte = copia(c.arte);
  return { ...base, previa: { versao: 2, slug: c.slug, projeto, fotos: [], criadaEm: new Date(Date.now() - 86400000).toISOString(), expiraEm: new Date(Date.now() + 20 * 86400000).toISOString() } };
}
async function subirServidor() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'odontologia-modulos-navegador-'));
  fs.writeFileSync(path.join(dataDir, 'leads.json'), JSON.stringify(CASOS.map(leadDe)));
  const port = 5300 + Math.floor(Math.random() * 400);
  const app = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, ADMIN_PASSWORD: 'senha-de-teste', NODE_ENV: 'test', QA_FALSO: '1', WHATSAPP_FAKE: '1', ANTHROPIC_API_KEY: '' },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('o servidor não subiu')), 20000);
    app.stdout.on('data', d => { if (String(d).includes('rodando')) { clearTimeout(t); resolve(); } });
    app.on('exit', c => reject(new Error(`servidor saiu (${c})`)));
  });
  return {
    url: (slug) => `http://127.0.0.1:${port}/p/${slug}`,
    async parar() {
      if (app.exitCode === null) await new Promise(r => { app.once('exit', r); app.kill(); });
      fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  };
}

/** Erros do console, bloqueios da política de segurança e requisições que falharam (o mapa só carrega no clique). */
async function vigiar(page, nome) {
  const v = { erros: [] };
  await page.evaluateOnNewDocument(() => {
    document.addEventListener('securitypolicyviolation', e => console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`));
  });
  page.on('pageerror', e => v.erros.push(`${nome}: erro na página: ${e.message || e}`));
  page.on('console', m => { if (/^(error|warn|warning)$/.test(m.type())) v.erros.push(`${nome}: ${m.type()}: ${m.text()}`); });
  page.on('requestfailed', r => { if (!/^(blob|data|about):/.test(r.url())) v.erros.push(`${nome}: falhou ${r.url()} ${(r.failure() || {}).errorText || ''}`); });
  page.on('response', r => { if (r.status() >= 400) v.erros.push(`${nome}: ${r.status()} ${r.url()}`); });
  return v;
}
const semRolagem = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
/** Rola a página até o fim, devagar (as fotos carregam e as seções aparecem), e volta ao topo. */
async function rolarTudo(page) {
  const altura = await page.evaluate(() => document.documentElement.scrollHeight);
  const passo = await page.evaluate(() => Math.round(innerHeight * 0.6));
  for (let y = 0; y <= altura; y += passo) { await page.evaluate(yy => window.scrollTo(0, yy), y); await pausa(90); }
  await pausa(700);
}

// ─── Cada consultório em cada tela ───────────────────────────────────────────
async function consultorio(browser, srv, c, tela) {
  const pre = `${c.rotulo} (${tela.nome})`;
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: tela.largura, height: tela.altura, isMobile: tela.movel, hasTouch: tela.movel, deviceScaleFactor: 1 });
  const v = await vigiar(page, pre);
  await page.goto(srv.url(c.slug), { waitUntil: 'load' });
  await pausa(400);
  const secoes = await page.$$eval('section[data-arte]', l => l.map(s => s.getAttribute('data-arte')));
  check(`${pre}: os módulos pedidos na página (${c.esperado.join(', ')})`, c.esperado.every(x => secoes.includes(x)), secoes.join(' > '));
  check(`${pre}: sem rolagem lateral ao abrir`, await semRolagem(page));
  // As medições da conferência: o botão de agendar na primeira dobra
  const m = await QO.medir(page, tela, { foco: false });
  check(`${pre}: o botão de agendar na primeira dobra`, Boolean(m.convites && m.convites.dobra), JSON.stringify(m.convites || {}));
  await rolarTudo(page);
  check(`${pre}: sem rolagem lateral depois de rolar até o fim`, await semRolagem(page));
  const fotos = await page.evaluate(() => {
    const dentro = (e) => e.closest('dialog');
    const imgs = [...document.querySelectorAll('main img, .od-hero img, header img')].filter(i => !dentro(i) && getComputedStyle(i).display !== 'none');
    // As do carrossel fora da vista e as dos painéis fechados das abas carregam quando aparecem (os testes deles conferem)
    const quebradas = imgs.filter(i => (i.complete ? !i.naturalWidth : !i.closest('.od-car-lista, [hidden]'))).map(i => i.getAttribute('src'));
    const ilus = imgs.filter(i => i.hasAttribute('data-ilustrativa'));
    const visivel = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0 && r.width > 0 && r.height > 0; };
    const semSelo = ilus.filter(i => {
      for (let p = i.parentElement, n = 0; p && n < 3; p = p.parentElement, n++) {
        const selo = [...p.querySelectorAll('.od-aviso-ilus')].find(s => !s.closest('dialog'));
        if (selo) return !visivel(selo) && !i.closest('[hidden]') && visivel(i);
      }
      return true;
    }).map(i => i.getAttribute('data-ilustrativa'));
    const escondidos = [...document.querySelectorAll('.rv')].filter(e => !e.closest('[hidden], dialog') && getComputedStyle(e).opacity !== '1').length;
    return { total: imgs.length, quebradas, ilus: ilus.length, semSelo, escondidos };
  });
  check(`${pre}: todas as fotos carregam (${fotos.total}), com o selo em cada ilustrativa (${fotos.ilus}), e nada escondido depois de rolar`,
    fotos.total >= 4 && !fotos.quebradas.length && fotos.ilus > 0 && !fotos.semSelo.length && !fotos.escondidos, JSON.stringify(fotos));

  if (c.rotulo === 'abas') await abas(page, pre, tela);
  if (c.rotulo === 'carrossel') await carrossel(page, pre, tela);
  check(`${pre}: sem rolagem lateral no fim`, await semRolagem(page));
  check(`${pre}: sem erros no console e nenhuma requisição falhou`, !v.erros.length, v.erros.slice(0, 4).join('\n'));
  await ctx.close();
}

async function abas(page, pre, tela) {
  const estado = () => page.evaluate(() => {
    const botoes = [...document.querySelectorAll('[data-abas] [data-aba]')];
    const lista = document.querySelector('[data-abas-lista]');
    const sel = botoes.findIndex(b => b.getAttribute('aria-selected') === 'true');
    const paineis = botoes.map(b => document.getElementById(b.getAttribute('data-aba')));
    const lr = lista.getBoundingClientRect();
    const br = sel >= 0 ? botoes[sel].getBoundingClientRect() : null;
    return {
      n: botoes.length, sel, foco: botoes.indexOf(document.activeElement), role: lista.getAttribute('role'),
      visiveis: paineis.map((p, i) => (!p.hidden && getComputedStyle(p).display !== 'none' ? i : -1)).filter(i => i >= 0),
      rolaDeLado: lista.scrollWidth > lista.clientWidth + 2, abaAVista: Boolean(br && br.left >= lr.left - 1 && br.right <= lr.right + 1)
    };
  });
  const e0 = await estado();
  check(`${pre}: abas: uma lista de abas (tablist) com a primeira escolhida e só o painel dela à vista`, e0.role === 'tablist' && e0.n >= 4 && e0.sel === 0 && e0.visiveis.join() === '0', JSON.stringify(e0));
  const sel = (i) => `[data-abas] [data-aba]:nth-of-type(${i + 1})`;
  await page.$eval(sel(2), b => b.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
  await page.click(sel(2));
  await pausa(250);
  const e1 = await estado();
  const fotoDoPainel = await page.waitForFunction(() => {
    const p = [...document.querySelectorAll('[data-abas] .od-abas-painel')].find(x => !x.hidden);
    const i = p && p.querySelector('img');
    return !i || (i.complete && i.naturalWidth > 0);
  }, { timeout: 8000, polling: 100 }).then(() => true, () => false);
  check(`${pre}: abas: o clique na terceira área mostra só o painel dela, com a foto carregada`, e1.sel === 2 && e1.visiveis.join() === '2' && fotoDoPainel, JSON.stringify(e1));
  await page.focus(sel(2));
  await page.keyboard.press('ArrowRight');
  await pausa(250);
  const e2 = await estado();
  check(`${pre}: abas: seta para a direita vai para a próxima área (com o foco nela)`, e2.sel === 3 && e2.foco === 3 && e2.visiveis.join() === '3', JSON.stringify(e2));
  await page.keyboard.press('End');
  await pausa(250);
  const e3 = await estado();
  check(`${pre}: abas: End vai para a última área${tela.movel ? ', que fica à vista na faixa que rola de lado' : ''}`,
    e3.sel === e3.n - 1 && e3.visiveis.join() === String(e3.n - 1) && (!tela.movel || (e3.rolaDeLado && e3.abaAVista)), JSON.stringify(e3));
  await page.keyboard.press('Home');
  await pausa(250);
  const e4 = await estado();
  check(`${pre}: abas: Home volta para a primeira`, e4.sel === 0 && e4.foco === 0 && e4.visiveis.join() === '0', JSON.stringify(e4));
}

async function carrossel(page, pre, tela) {
  const estado = () => page.evaluate(() => {
    const lista = document.querySelector('.od-car-lista');
    const nav = document.querySelector('[data-car-nav]');
    const itens = [...lista.querySelectorAll('.od-car-item')];
    const r2 = itens[1] ? itens[1].getBoundingClientRect() : null;
    return {
      x: Math.round(lista.scrollLeft), max: lista.scrollWidth - lista.clientWidth, itens: itens.length,
      setas: Boolean(nav && !nav.hidden && getComputedStyle(nav).display !== 'none'),
      antApagada: nav ? nav.querySelector('[data-car-ir="-1"]').getAttribute('aria-disabled') === 'true' : null,
      proxApagada: nav ? nav.querySelector('[data-car-ir="1"]').getAttribute('aria-disabled') === 'true' : null,
      segundoPelaMetade: Boolean(r2 && r2.left < innerWidth && r2.right > innerWidth)
    };
  });
  await page.$eval('.od-car-lista', l => l.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await pausa(300);
  const e0 = await estado();
  check(`${pre}: carrossel: a lista rola de lado (${e0.itens} cartões)`, e0.itens >= 4 && e0.max > 50 && e0.x === 0, JSON.stringify(e0));
  if (tela.movel) {
    check(`${pre}: carrossel: no celular, sem setas e o próximo cartão aparece pela metade`, !e0.setas && e0.segundoPelaMetade, JSON.stringify(e0));
  } else {
    check(`${pre}: carrossel: no computador, as setas à vista, a de voltar apagada no começo`, e0.setas && e0.antApagada && !e0.proxApagada, JSON.stringify(e0));
    await page.click('[data-car-ir="1"]');
    await page.waitForFunction(x => document.querySelector('.od-car-lista').scrollLeft > x + 50, { timeout: 4000 }, e0.x).catch(() => {});
    await pausa(500);
    const e1 = await estado();
    check(`${pre}: carrossel: a seta avança e a de voltar acende`, e1.x > e0.x + 50 && !e1.antApagada, JSON.stringify(e1));
    await page.click('[data-car-ir="-1"]');
    await page.waitForFunction(() => document.querySelector('.od-car-lista').scrollLeft < 5, { timeout: 4000 }).catch(() => {});
    await pausa(500);
    const e2 = await estado();
    check(`${pre}: carrossel: a seta de voltar volta ao começo`, e2.x <= 2 && e2.antApagada, JSON.stringify(e2));
  }
  // Teclado: a lista recebe o foco e rola com as setas
  await page.focus('.od-car-lista');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await pausa(700);
  const e3 = await estado();
  check(`${pre}: carrossel: com o teclado (foco na lista e setas), a lista rola`, e3.x > 20, JSON.stringify(e3));
  // Até o fim da lista: as fotos dos últimos cartões carregam
  await page.$eval('.od-car-lista', l => { l.style.scrollBehavior = 'auto'; l.scrollLeft = l.scrollWidth; });
  const carregou = await page.waitForFunction(() => [...document.querySelectorAll('.od-car-lista img')].every(i => i.complete && i.naturalWidth > 0), { timeout: 8000, polling: 100 }).then(() => true, () => false);
  await page.$eval('.od-car-lista', l => { l.scrollLeft = 0; l.style.scrollBehavior = ''; });
  check(`${pre}: carrossel: as fotos dos últimos cartões carregam quando a lista chega a eles`, carregou,
    JSON.stringify(await page.$$eval('.od-car-lista img', l => l.filter(i => !i.complete || !i.naturalWidth).map(i => i.getAttribute('src')))));
}

// ─── Movimento reduzido: nada se mexe, nem ao trocar de aba ou usar o carrossel ─
async function movimentoReduzido(browser, srv) {
  const pre = 'movimento reduzido';
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const v = await vigiar(page, pre);
  const parado = () => page.evaluate(() => !document.getAnimations().some(a => a.playState === 'running'));
  for (const c of CASOS) {
    await page.goto(srv.url(c.slug), { waitUntil: 'load' });
    await pausa(300);
    const s = await page.evaluate(() => ({ escondidos: [...document.querySelectorAll('.rv')].filter(e => getComputedStyle(e).opacity !== '1').length }));
    check(`${pre} (${c.rotulo}): parado, tudo à vista sem esperar`, (await parado()) && s.escondidos === 0, JSON.stringify(s));
    if (c.rotulo === 'abas') {
      await page.$eval('[data-abas] [data-aba]:nth-of-type(2)', b => b.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.click('[data-abas] [data-aba]:nth-of-type(2)');
      await pausa(60);
      check(`${pre}: trocar de aba sem animação`, await parado());
    }
    if (c.rotulo === 'carrossel') {
      await page.$eval('.od-car-lista', l => l.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const antes = await page.$eval('.od-car-lista', l => l.scrollLeft);
      await page.click('[data-car-ir="1"]');
      await pausa(60);
      const depois = await page.$eval('.od-car-lista', l => l.scrollLeft);
      check(`${pre}: a seta do carrossel salta direto, sem rolagem animada`, depois > antes + 50 && (await parado()), `${antes} → ${depois}`);
    }
  }
  check(`${pre}: sem erros no console`, !v.erros.length, v.erros.join('\n'));
  await ctx.close();
}

(async () => {
  const inicio = Date.now();
  const srv = await subirServidor();
  const browser = await puppeteer.launch({
    executablePath: CHROMIUM, headless: true, protocolTimeout: 30000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--no-zygote', '--hide-scrollbars', '--mute-audio', '--font-render-hinting=none', '--disable-extensions']
  });
  try {
    for (const c of CASOS) for (const tela of TELAS) await consultorio(browser, srv, c, tela);
    await movimentoReduzido(browser, srv);
  } catch (e) {
    falhas++;
    console.log(`FALHA o teste parou: ${e.stack || e}`);
  } finally {
    await browser.close().catch(() => {});
    await srv.parar();
  }
  console.log(`\n${ok} ok, ${falhas} falhas (${Math.round((Date.now() - inicio) / 1000)} s)`);
  process.exit(falhas ? 1 : 0);
})();
