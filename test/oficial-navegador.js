/**
 * Teste no navegador da versão oficial do agendamento (barbearia ativada): npm run test:navegador
 * Usa o mesmo Chromium da conferência no navegador (CHROMIUM_PATH ou os caminhos conhecidos); sem ele, o teste é pulado.
 * Servidor de verdade com uma pasta de dados temporária. Confere:
 * - painel do dono: entrar com a senha, a lista "para abrir a agenda", revisar serviços, cadastrar a equipe,
 *   confirmar o horário e abrir a agenda; aviso de novo agendamento; mudar o preço; cancelar pelo painel;
 *   excluir os dados de um cliente; trocar a senha (o outro aparelho sai); sair;
 * - agendamento no celular (360 px, com movimento reduzido) e no computador: as etapas, a confirmação só com o
 *   agendamento gravado no servidor, recarregar, "Meus agendamentos", sem texto de demonstração, e as chaves da
 *   demonstração (gbl-agenda*) intactas no mesmo navegador;
 * - duas abas disputando o mesmo horário: a segunda volta para Horário com "acabou de ser ocupado";
 * - internet que cai depois de o servidor gravar: nada de confirmação; "Tentar de novo" devolve o mesmo código;
 * - consultar com código e WhatsApp em outro aparelho, remarcar e cancelar;
 * - em tudo: sem rolagem lateral, sem erro no console, sem bloqueio da política de segurança, sem arquivo quebrado.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const qa = require('../src/site/qa');
const M = require('../src/agenda/motor');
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
const SLUG = 'barbearia-oficial-nav-abc123';
const FUSO = 'America/Sao_Paulo';
const HOJE = M.agoraNoFuso(FUSO).data;
const ANO = Number(HOJE.slice(0, 4));
const FERIADOS = new Set([...M.feriadosNacionais(ANO), ...M.feriadosNacionais(ANO + 1)].map(f => f.data));
const diaLivre = (d) => { while (FERIADOS.has(d)) d = M.somarDias(d, 1); return d; };
const D1 = diaLivre(M.somarDias(HOJE, 2));
const D2 = diaLivre(M.somarDias(D1, 1));
const D3 = diaLivre(M.somarDias(D2, 1));
const DEMO = /demonstra|fictíci|de exemplo/i;

let BASE = '';
let ARQ = '';
const lerAgenda = () => JSON.parse(fs.readFileSync(ARQ, 'utf8'));
const doDisco = (codigo) => lerAgenda().db.agendamentos.find(a => M.codigoTexto(a.codigo) === codigo);

// ─── Servidor de teste: a barbearia ativada pela GBL ─────────────────────────
async function subirServidor() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oficial-navegador-'));
  const projeto = pj.conferir(JSON.parse(JSON.stringify(fx.PROJETO_BARBEARIA)), fx.BARBEARIA, { totalFotos: 0 }).projeto;
  const lead = {
    ...JSON.parse(JSON.stringify(fx.BARBEARIA)), id: 'teste-oficial',
    previa: { versao: 2, slug: SLUG, projeto, fotos: [], criadaEm: new Date(Date.now() - 86400000).toISOString(), expiraEm: new Date(Date.now() + 20 * 86400000).toISOString() }
  };
  fs.writeFileSync(path.join(dataDir, 'leads.json'), JSON.stringify([lead]));
  const port = 4300 + Math.floor(Math.random() * 200);
  BASE = `http://127.0.0.1:${port}`;
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('RAILWAY_')) delete env[k];
  const limites = { agendar: [600000, 500], consultar: [600000, 500], entrar: [900000, 100], alterar: [600000, 500], leitura: [60000, 9000], paginas: [60000, 9000], painel: [60000, 9000] };
  const app = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...env, ANTHROPIC_API_KEY: '', PORT: String(port), DATA_DIR: dataDir, PREVIA_URL: BASE, ADMIN_PASSWORD: 'senha-de-teste', NODE_ENV: 'test', QA_FALSO: '1', WHATSAPP_FAKE: '1',
      AGENDA_LIMITES: JSON.stringify(limites) },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('o servidor não subiu')), 20000);
    app.stdout.on('data', d => { if (String(d).includes('rodando')) { clearTimeout(t); resolve(); } });
    app.on('exit', c => reject(new Error(`servidor saiu (${c})`)));
  });
  // A GBL entra no sistema e ativa a versão oficial (a senha inicial aparece uma vez só)
  const login = await fetch(`${BASE}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'senha-de-teste' }) });
  const cookieGbl = login.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  const r = await (await fetch(`${BASE}/api/leads/teste-oficial/oficial/ativar`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookieGbl }, body: '{}' })).json();
  const codigo = r.ficha.oficial.codigo;
  ARQ = path.join(dataDir, 'barbearias', codigo, 'agenda.json');
  return {
    codigo, senha: r.senha,
    ficha: async () => (await fetch(`${BASE}/api/leads/teste-oficial/oficial`, { headers: { Cookie: cookieGbl } })).json(),
    async parar() {
      if (app.exitCode === null) await new Promise(res => { app.once('exit', res); app.kill(); });
      fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  };
}

// ─── Ajudantes do navegador ──────────────────────────────────────────────────
/**
 * Registra erros do console, bloqueios da política de segurança, arquivos que não abriram e falhas de rede.
 * As respostas de erro da API (409 de horário ocupado, 401 da sessão que terminou...) fazem parte do fluxo e
 * ficam de fora; páginas, estilos, scripts e fontes com erro entram.
 */
async function vigiar(page, nome) {
  const v = { erros: [], ignorarFalha: null };
  await page.evaluateOnNewDocument(() => {
    document.addEventListener('securitypolicyviolation', e => console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`));
  });
  page.on('pageerror', e => v.erros.push(`${nome}: erro na página: ${e.message || e}`));
  page.on('console', m => {
    if (!/^(error|warn|warning)$/.test(m.type()) || /Failed to load resource: the server responded with a status of/.test(m.text())) return;
    if (v.ignorarFalha && /net::ERR_INTERNET_DISCONNECTED/.test(m.text())) return;
    v.erros.push(`${nome}: ${m.type()}: ${m.text()}`);
  });
  page.on('response', r => { if (r.status() >= 400 && !/\/api\//.test(r.url()) && !/[?&]erro=/.test(r.url())) v.erros.push(`${nome}: ${r.status()} ${r.url()}`); });
  page.on('requestfailed', r => {
    if (/^(blob|data|about):/.test(r.url()) || (v.ignorarFalha && v.ignorarFalha.test(r.url()))) return;
    v.erros.push(`${nome}: falhou ${r.url()} ${(r.failure() || {}).errorText || ''}`);
  });
  try { await (await page.createCDPSession()).send('Page.setDownloadBehavior', { behavior: 'deny' }); } catch (e) { /* sem download de verdade */ }
  return v;
}

function ferramentas(page) {
  const t = {};
  t.texto = (sel) => page.$eval(sel, e => e.innerText).catch(() => '');
  t.qtd = (sel) => page.$$eval(sel, l => l.length);
  t.existe = async (sel) => Boolean(await page.$(sel));
  t.visivel = (sel) => page.$eval(sel, e => {
    const s = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    return !e.closest('[hidden]') && s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
  }).catch(() => false);
  t.clicar = async (sel) => {
    await page.bringToFront();
    await page.waitForSelector(sel, { visible: true, timeout: 8000 });
    await page.$eval(sel, e => e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
    await page.click(sel);
  };
  t.digitar = async (sel, v) => {
    await page.$eval(sel, e => { e.focus(); e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.type(sel, v);
  };
  t.definir = (sel, v) => page.$eval(sel, (e, x) => {
    e.value = x;
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
  }, v);
  t.escolher = async (sel, v) => (await page.select(sel, String(v))).includes(String(v));
  t.marcado = (sel) => page.$eval(sel, e => e.checked);
  t.marcar = async (sel, quer = true) => { if ((await t.marcado(sel)) !== quer) await page.$eval(sel, e => e.click()); };
  t.esperar = (fn, arg, ms = 8000) => page.waitForFunction(fn, { timeout: ms, polling: 100 }, arg).then(() => true, () => false);
  t.semRolagem = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  t.etapa = (id) => t.esperar(x => document.body.getAttribute('data-etapa') === x, id);
  return t;
}
/** Os passos do agendamento online (mesmas telas da demonstração). */
function passos(page, t, movel) {
  const p = {};
  p.continuar = () => t.clicar(movel ? '#ag-barra .ag-continuar' : '#ag-resumo .ag-continuar');
  p.dias = () => page.$$eval('.ag-dia[data-data]', l => l.map(e => ({ d: e.getAttribute('data-data'), off: e.getAttribute('aria-disabled') === 'true' })));
  p.horasLivres = () => page.$$eval('.ag-hora[data-acao="hora"]', l => l.map(e => Number(e.getAttribute('data-ini'))));
  p.irAoMes = async (data) => {
    for (let i = 0; i < 3 && !(await t.existe(`.ag-dia[data-data="${data}"]`)); i++) {
      const primeiro = (await p.dias())[0].d;
      await t.clicar(`.ag-cal-nav[data-d="${data > primeiro ? 1 : -1}"]`);
    }
    return t.existe(`.ag-dia[data-data="${data}"]`);
  };
  /** Do serviço até a revisão (o horário precisa estar livre). */
  p.ateRevisao = async ({ servico, prof, data, ini, nome, whats }) => {
    await t.clicar(`.ag-serv[data-id="${servico}"]`);
    await p.continuar();
    await t.etapa('profissional');
    await t.clicar(`.ag-prof[data-id="${prof}"]`);
    await t.etapa('data');
    await p.irAoMes(data);
    await t.clicar(`.ag-dia[data-data="${data}"]`);
    await t.etapa('horario');
    const livres = await p.horasLivres();
    await t.clicar(`.ag-hora[data-ini="${ini}"]`);
    await t.etapa('dados');
    await t.digitar('#ag-nome', nome);
    await t.digitar('#ag-whats', whats);
    await p.continuar();
    await t.etapa('revisao');
    return livres;
  };
  return p;
}

// ─── 1. Painel do dono: entrar e preparar a agenda ───────────────────────────
async function prepararPainel(browser, srv) {
  const pre = 'painel oficial';
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const v = await vigiar(page, pre);
  const t = ferramentas(page);
  const P = { ctx, page, v, t, pre };
  P.dialogo = () => page.waitForSelector('#pn-dialogo[open]');
  P.fechado = () => t.esperar(() => !document.querySelector('#pn-dialogo').open);
  P.aviso = (re) => t.esperar(x => { const e = document.querySelector('#pn-toast'); return e && !e.hidden && new RegExp(x, 'i').test(e.innerText); }, re.source);
  P.aba = async (a) => { await t.clicar(`.pn-aba[data-aba="${a}"]`); await t.esperar(x => document.body.getAttribute('data-aba') === x, a); };

  await page.goto(`${BASE}/s/${srv.codigo}/painel`, { waitUntil: 'load' });
  check(`${pre}: sem sessão, abre a página de entrar`, (await page.$eval('body', b => b.getAttribute('data-pagina'))) === 'entrar' && (await t.semRolagem()));
  await t.digitar('#of-senha', 'senha-errada-123');
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), t.clicar('form.of-form button[type=submit]')]);
  check(`${pre}: senha errada avisa`, /Senha incorreta/.test(await t.texto('.ag-alerta')), await t.texto('main'));
  await t.digitar('#of-senha', srv.senha);
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), t.clicar('form.of-form button[type=submit]')]);
  await page.waitForSelector('.of-agenda');
  check(`${pre}: entrou: a agenda começa fechada, com os 3 itens que faltam e o botão de abrir desligado`, (await t.qtd('.of-agenda.is-fechada .of-pend li.is-falta')) === 3 &&
    (await page.$eval('[data-acao="agenda-abrir"]', b => b.disabled)), await t.texto('.of-agenda'));
  check(`${pre}: nada de "fictício" ou "demonstração" no painel oficial`, !DEMO.test(await t.texto('#pn-conteudo')), (await t.texto('#pn-conteudo')).match(DEMO));

  // Serviços: vieram do site, desligados e "a revisar"
  await P.aba('servicos');
  check(`${pre}: serviços: marcados "a revisar", com a explicação`, (await t.qtd('.etq-rev')) >= 3 && /a revisar/.test(await t.texto('.of-aviso')));
  await t.clicar('[data-acao="serv-editar"][data-id="s1"]');
  await P.dialogo();
  check(`${pre}: serviço "a revisar" abre com "Ativo" marcado e o aviso`, (await t.marcado('form[data-form="serv"] input[name="ativo"]')) && /Veio do site/.test(await t.texto('#pn-dialogo')));
  await t.escolher('#pn-s-dur', 45);
  await t.digitar('#pn-s-preco', '50,00');
  await t.clicar('form[data-form="serv"] button[type=submit]');
  check(`${pre}: serviço revisado`, await P.aviso(/Serviço atualizado/));
  await P.fechado();
  await t.clicar('[data-acao="serv-editar"][data-id="s2"]');
  await P.dialogo();
  await t.escolher('#pn-s-dur', 30);
  await t.digitar('#pn-s-preco', '');
  await t.clicar('form[data-form="serv"] button[type=submit]');
  await P.aviso(/Serviço atualizado/);
  await P.fechado();
  let db = lerAgenda().db;
  check(`${pre}: no servidor: dois serviços ativos e revisados (um com preço), os outros continuam desligados`, M.servico(db, 's1').ativo && !M.servico(db, 's1').revisar && M.servico(db, 's1').preco === 50 &&
    M.servico(db, 's2').ativo && M.servico(db, 's2').preco === null && M.servico(db, 's3').revisar === true && M.servico(db, 's3').ativo === false);

  // Equipe
  await P.aba('profissionais');
  check(`${pre}: sem equipe: explica que a agenda não abre`, /a agenda não abre/.test(await t.texto('#pn-conteudo')));
  for (const nome of ['Carlos Lima', 'Diego Souza']) {
    await t.clicar('[data-acao="prof-editar"][data-id=""]');
    await P.dialogo();
    await t.digitar('#pn-p-nome', nome);
    await t.clicar('form[data-form="prof"] button[type=submit]');
    await P.aviso(/Profissional cadastrado/);
    await P.fechado();
  }
  db = lerAgenda().db;
  const pC = (db.profissionais.find(p => p.nome === 'Carlos Lima') || {}).id;
  const pD = (db.profissionais.find(p => p.nome === 'Diego Souza') || {}).id;
  check(`${pre}: equipe cadastrada, fazendo os serviços ativos`, pC && pD && ['s1', 's2'].every(s => M.profissional(db, pC).servicos.includes(s)), JSON.stringify(db.profissionais));

  // Horário: veio do Google; o teste abre todos os dias, das 0h às 23h45 (não depende da hora em que roda)
  await P.aba('funcionamento');
  check(`${pre}: funcionamento: pede para conferir o horário que veio do Google`, /veio do Google/.test(await t.texto('#pn-conteudo')));
  check(`${pre}: funcionamento: o dono escolhe se o cliente cancela e remarca pelo site`, (await t.existe('input[name="clienteCancela"]')) && (await t.existe('input[name="clienteRemarca"]')));
  for (let k = 0; k < 7; k++) {
    await t.marcar(`input[name="aberto-${k}"]`, true);
    await t.definir(`input[name="abre-${k}"]`, '00:00');
    await t.definir(`input[name="fecha-${k}"]`, '23:45');
    await t.definir(`input[name="pausaIni-${k}"]`, '');
    await t.definir(`input[name="pausaFim-${k}"]`, '');
  }
  await t.clicar('form[data-form="funcionamento"] button[type=submit]');
  check(`${pre}: funcionamento salvo`, await P.aviso(/Funcionamento salvo/));

  // Abrir a agenda
  await P.aba('inicio');
  check(`${pre}: lista completa: o botão de abrir liga`, (await t.qtd('.of-pend li.is-ok')) === 3 && !(await page.$eval('[data-acao="agenda-abrir"]', b => b.disabled)));
  await t.clicar('[data-acao="agenda-abrir"]');
  check(`${pre}: abrir a agenda: aviso e o cartão de agenda aberta`, (await P.aviso(/Agenda aberta/)) && (await t.esperar(() => Boolean(document.querySelector('.of-agenda.is-aberta')))));
  const f = await srv.ficha();
  check(`${pre}: no servidor: agenda aberta pelo dono`, f.agendaAberta === true && f.eventos.some(e => e.tipo === 'agenda-aberta' && e.por === 'dono'));
  check(`${pre}: sem rolagem lateral`, await t.semRolagem());
  Object.assign(P, { pC, pD });
  return P;
}

// ─── 2. Agendamento (celular e computador) ───────────────────────────────────
async function agendar(browser, srv, P, tela) {
  const movel = tela.largura < 600;
  const pre = `agendamento oficial (${tela.nome})`;
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: tela.largura, height: tela.altura, isMobile: movel, hasTouch: movel, deviceScaleFactor: 1 });
  if (tela.reduzido) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const v = await vigiar(page, pre);
  const t = ferramentas(page);
  const p = passos(page, t, movel);
  const rolagem = [];
  const semRolagem = async (onde) => { if (!(await t.semRolagem())) rolagem.push(onde); };

  // A demonstração aberta antes, no mesmo navegador: as chaves dela não podem mudar
  await page.goto(`${BASE}/p/${SLUG}/agendar`, { waitUntil: 'load' });
  await page.waitForSelector('.ag-serv');
  const chavesDemo = () => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('gbl-agenda')).sort().map(k => [k, localStorage.getItem(k)]));
  const demoAntes = await chavesDemo();

  await page.goto(`${BASE}/s/${srv.codigo}/agendar`, { waitUntil: 'load' });
  await page.waitForSelector('.ag-serv');
  const servs = await page.$$eval('.ag-serv', l => l.map(e => e.getAttribute('data-id')));
  check(`${pre}: só os serviços revisados e ativos`, servs.join() === 's1,s2', servs.join());
  check(`${pre}: preço cadastrado pelo dono e "valor definido" no serviço sem preço`, /R\$\s?50,00/.test(await t.texto('.ag-serv[data-id="s1"]')) &&
    /Valor definido pela barbearia/i.test(await t.texto('.ag-serv[data-id="s2"]')), await t.texto('.ag-serv[data-id="s1"]'));
  check(`${pre}: nenhum texto de demonstração`, !DEMO.test(await t.texto('body')), (await t.texto('body')).match(DEMO));
  await semRolagem('serviço');
  await t.clicar('.ag-serv[data-id="s1"]');
  await p.continuar();
  await t.etapa('profissional');
  const profs = await page.$$eval('.ag-prof', l => l.map(e => e.getAttribute('data-id')));
  check(`${pre}: profissionais: "qualquer" e a equipe cadastrada`, profs.join() === `qualquer,${P.pC},${P.pD}`, profs.join());
  await semRolagem('profissional');
  await t.clicar(`.ag-prof[data-id="${P.pC}"]`);
  await t.etapa('data');
  await p.irAoMes(tela.dia);
  await semRolagem('data');
  await t.clicar(`.ag-dia[data-data="${tela.dia}"]`);
  await t.etapa('horario');
  const horas = await p.horasLivres();
  check(`${pre}: horários do dia (a barbearia abre o dia todo no teste)`, horas.includes(tela.ini) && horas[0] === 0, horas.slice(0, 4).join());
  await semRolagem('horário');
  await t.clicar(`.ag-hora[data-ini="${tela.ini}"]`);
  await t.etapa('dados');
  await t.digitar('#ag-nome', tela.nome2);
  await t.digitar('#ag-whats', tela.whats);
  await semRolagem('dados');
  await p.continuar();
  await t.etapa('revisao');
  const rev = await t.texto('#ag-tela');
  check(`${pre}: revisão com o preço, o profissional e o cliente`, /R\$\s?50,00/.test(rev) && rev.includes('Carlos Lima') && rev.includes(tela.nome2) && rev.includes(M.hhmm(tela.ini)), rev.replace(/\n/g, ' | ').slice(0, 300));
  await semRolagem('revisão');
  await t.clicar('#ag-confirmar');
  await t.etapa('confirmado');
  const conf = await t.texto('#ag-tela');
  const codigo = (await t.texto('.ag-codigo-txt')).trim();
  check(`${pre}: confirmado com código`, /Agendamento confirmado com sucesso!/i.test(conf) && /^[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(codigo) && !DEMO.test(conf), conf.slice(0, 200));
  const gravado = doDisco(codigo);
  check(`${pre}: a confirmação só aparece com o agendamento gravado no servidor`, gravado && gravado.data === tela.dia && gravado.ini === tela.ini && gravado.profissional === P.pC &&
    gravado.origem === 'site' && gravado.status === 'confirmado' && gravado.valor === 50, JSON.stringify(gravado));
  await semRolagem('confirmado');
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.ag-codigo-txt');
  check(`${pre}: recarregar mantém a confirmação (dados vindos do servidor)`, (await t.texto('.ag-codigo-txt')).trim() === codigo);
  const meus = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), `gbl-oficial-meus:${srv.codigo}`);
  check(`${pre}: o aparelho guarda só o id, o código e a chave do agendamento`, meus.length === 1 && meus[0].id === gravado.id && /^[\w-]{32}$/.test(meus[0].chave) &&
    Object.keys(meus[0]).sort().join() === 'chave,codigo,id', JSON.stringify(meus));
  check(`${pre}: as chaves da demonstração ficaram intactas`, demoAntes.length > 0 && JSON.stringify(await chavesDemo()) === JSON.stringify(demoAntes), demoAntes.map(x => x[0]).join());
  await page.goto('about:blank');
  await page.goto(`${BASE}/s/${srv.codigo}/agendar#consultar`, { waitUntil: 'load' });
  await page.waitForSelector('#ag-busca');
  check(`${pre}: "Meus agendamentos" lista o agendamento deste aparelho`, (await t.qtd('.ag-meu')) === 1 && (await t.texto('.ag-meu')).includes(codigo), await t.texto('.ag-meus'));
  await semRolagem('consultar');
  if (tela.reduzido) {
    const mov = await page.evaluate(() => ({ trans: getComputedStyle(document.querySelector('.ag-meu')).transitionDuration, anims: document.getAnimations().length }));
    check(`${pre}: movimento reduzido: sem transições nem animações`, mov.trans === '0s' && mov.anims === 0, JSON.stringify(mov));
  }
  check(`${pre}: sem rolagem lateral em nenhuma etapa`, !rolagem.length, rolagem.join(', '));
  check(`${pre}: sem erros no console nem bloqueios da política de segurança`, !v.erros.length, v.erros.join('\n'));
  await ctx.close();
  return { codigo, id: gravado && gravado.id };
}

// ─── 3. Duas abas disputando o mesmo horário ─────────────────────────────────
async function duasAbas(browser, srv, P) {
  const pre = 'duas abas';
  const abas = [];
  for (const [nome, whats] of [['Cliente Aba Um', '43991110001'], ['Cliente Aba Dois', '43991110002']]) {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    const v = await vigiar(page, `${pre} (${nome})`);
    const t = ferramentas(page);
    const p = passos(page, t, false);
    await page.goto(`${BASE}/s/${srv.codigo}/agendar`, { waitUntil: 'load' });
    await page.waitForSelector('.ag-serv');
    await p.ateRevisao({ servico: 's2', prof: P.pD, data: D2, ini: 600, nome, whats });
    abas.push({ ctx, page, v, t, p });
  }
  const [a, b] = abas;
  await a.t.clicar('#ag-confirmar');
  check(`${pre}: a primeira confirma`, await a.t.etapa('confirmado'));
  await b.t.clicar('#ag-confirmar');
  const voltou = await b.t.etapa('horario');
  const msg = await b.t.texto('#ag-tela');
  check(`${pre}: a segunda volta para Horário com "acabou de ser ocupado"`, voltou && /acabou de ser ocupado/i.test(msg), msg.slice(0, 200));
  check(`${pre}: o horário disputado não aparece mais livre na segunda aba`, !(await b.p.horasLivres()).includes(600) && (await b.t.existe('.ag-hora.is-ocupado[aria-label="10:00, ocupado"]')));
  await b.t.clicar('.ag-hora[data-ini="660"]');
  await b.t.etapa('dados');
  check(`${pre}: os dados digitados continuam preenchidos`, (await b.page.$eval('#ag-nome', e => e.value)) === 'Cliente Aba Dois');
  await b.p.continuar();
  await b.t.etapa('revisao');
  await b.t.clicar('#ag-confirmar');
  check(`${pre}: a segunda agenda em outro horário`, await b.t.etapa('confirmado'));
  const no600 = lerAgenda().db.agendamentos.filter(x => x.data === D2 && x.ini === 600 && x.profissional === P.pD && x.status === 'confirmado');
  check(`${pre}: no servidor, um agendamento só no horário disputado (o da primeira aba)`, no600.length === 1 && no600[0].cliente.nome === 'Cliente Aba Um', JSON.stringify(no600.map(x => x.cliente.nome)));
  check(`${pre}: sem erros no console`, !a.v.erros.length && !b.v.erros.length, [...a.v.erros, ...b.v.erros].join('\n'));
  for (const x of abas) await x.ctx.close();
}

// ─── 4. A internet cai depois de o servidor gravar ───────────────────────────
async function internetCaiu(browser, srv, P) {
  const pre = 'internet caiu';
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const v = await vigiar(page, pre);
  v.ignorarFalha = /\/api\/agendamentos$/;
  const t = ferramentas(page);
  const p = passos(page, t, false);
  await page.goto(`${BASE}/s/${srv.codigo}/agendar`, { waitUntil: 'load' });
  await page.waitForSelector('.ag-serv');
  await p.ateRevisao({ servico: 's2', prof: P.pC, data: D3, ini: 600, nome: 'Cliente Rede', whats: '43992220003' });
  // O pedido chega ao servidor (que grava), mas a resposta se perde no caminho
  await page.setRequestInterception(true);
  let perdido = null;
  page.on('request', (req) => {
    if (!perdido && req.method() === 'POST' && /\/api\/agendamentos$/.test(req.url())) {
      perdido = (async () => {
        const r = await fetch(req.url(), { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: req.postData() });
        const j = await r.json();
        await req.abort('internetdisconnected');
        return { status: r.status, codigo: j.agendamento ? M.codigoTexto(j.agendamento.codigo) : '' };
      })();
      return;
    }
    req.continue().catch(() => {});
  });
  await t.clicar('#ag-confirmar');
  const avisou = await t.esperar(() => /sem conexão/i.test((document.querySelector('#ag-tela .ag-alerta') || {}).innerText || ''));
  const servidor = await perdido;
  check(`${pre}: o servidor gravou, mas a tela não confirma (avisa e oferece "Tentar de novo")`, avisou && servidor.status === 201 && (await page.$eval('body', b => b.getAttribute('data-etapa'))) === 'revisao' &&
    /Tentar de novo/.test(await t.texto('#ag-confirmar')) && !(await t.existe('.ag-codigo-txt')), JSON.stringify(servidor));
  await page.setRequestInterception(false);
  await t.clicar('#ag-confirmar');
  await t.etapa('confirmado');
  const codigo = (await t.texto('.ag-codigo-txt')).trim();
  check(`${pre}: "Tentar de novo" devolve o mesmo agendamento (mesmo código), sem marcar duas vezes`, codigo === servidor.codigo &&
    lerAgenda().db.agendamentos.filter(x => x.cliente.nome === 'Cliente Rede').length === 1, `${codigo} × ${servidor.codigo}`);
  check(`${pre}: sem erros no console (fora a falha de rede simulada)`, !v.erros.length, v.erros.join('\n'));
  await ctx.close();
}

// ─── 5. Outro aparelho: consultar, remarcar e cancelar ───────────────────────
async function consultar(browser, srv, P, ag) {
  const pre = 'consultar (outro aparelho)';
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const v = await vigiar(page, pre);
  const t = ferramentas(page);
  const p = passos(page, t, true);
  await page.goto(`${BASE}/s/${srv.codigo}/agendar#consultar`, { waitUntil: 'load' });
  await page.waitForSelector('#ag-busca');
  check(`${pre}: aparelho novo não lista nada`, (await t.qtd('.ag-meu')) === 0);
  await t.digitar('#ag-codigo', 'ZZZ999');
  await t.digitar('#ag-bwhats', ag.whats);
  await t.clicar('#ag-busca button[type=submit]');
  check(`${pre}: código errado avisa`, await t.esperar(() => /Não encontramos/.test(document.querySelector('#ag-busca-msg').innerText)), await t.texto('#ag-busca-msg'));
  await t.digitar('#ag-codigo', ag.codigo.replace('-', '').toLowerCase());
  await t.clicar('#ag-busca button[type=submit]');
  await t.etapa('detalhe');
  check(`${pre}: abre o agendamento certo`, (await t.texto('#ag-tela')).includes(ag.codigo));
  await t.clicar('[data-acao="remarcar"]');
  await t.etapa('data');
  await p.irAoMes(D3);
  await t.clicar(`.ag-dia[data-data="${D3}"]`);
  await t.etapa('horario');
  await t.clicar('.ag-hora[data-ini="900"]');
  await t.etapa('revisao');
  await t.clicar('#ag-confirmar');
  await t.etapa('confirmado');
  const x = doDisco(ag.codigo);
  check(`${pre}: remarcado no servidor (mesmo código)`, /remarcado com sucesso/i.test(await t.texto('#ag-tela')) && x.data === D3 && x.ini === 900 && x.historico.some(h => h.acao === 'remarcado' && h.por === 'cliente'),
    JSON.stringify(x && x.historico));
  await t.clicar('[data-acao="cancelar"]');
  await page.waitForSelector('#ag-dialogo[open]');
  await t.digitar('#ag-motivo', 'Não vou conseguir ir');
  await t.clicar('[data-acao="cancelar-sim"]');
  await t.etapa('detalhe');
  check(`${pre}: cancelado no servidor, com o motivo`, /Cancelado/i.test(await t.texto('#ag-tela')) && doDisco(ag.codigo).status === 'cancelado', await t.texto('#ag-tela'));
  check(`${pre}: sem rolagem lateral e sem erros no console`, (await t.semRolagem()) && !v.erros.length, v.erros.join('\n'));
  await ctx.close();
}

// ─── 6. Painel: aviso, preço, cancelar, excluir cliente, senha e sair ────────
async function painelDepois(browser, srv, P, celular) {
  const { page, t, pre } = P;
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  check(`${pre}: aviso dos agendamentos novos pelo site (sem recarregar)`, await P.aviso(/novos? agendamentos? pelo site/), await t.texto('#pn-toast'));

  // O dono muda o preço: o agendamento online mostra o novo
  await P.aba('servicos');
  await t.clicar('[data-acao="serv-editar"][data-id="s1"]');
  await P.dialogo();
  await t.digitar('#pn-s-preco', '60,00');
  await t.clicar('form[data-form="serv"] button[type=submit]');
  await P.aviso(/Serviço atualizado/);
  await P.fechado();
  const ctxC = await browser.createBrowserContext();
  const cli = await ctxC.newPage();
  await cli.goto(`${BASE}/s/${srv.codigo}/agendar`, { waitUntil: 'load' });
  await cli.waitForSelector('.ag-serv');
  check(`${pre} → agendar: o preço novo aparece para o cliente (R$ 60,00)`, /R\$\s?60,00/.test(await cli.$eval('.ag-serv[data-id="s1"]', e => e.innerText)));
  await ctxC.close();

  // Cancelar pelo painel o agendamento feito no celular
  await P.aba('agenda');
  if (await t.existe('[data-acao="visao"][data-v="dia"][aria-pressed="false"]')) await t.clicar('[data-acao="visao"][data-v="dia"]');
  await t.definir('#pn-ir-data', celular.dia);
  await t.esperar(id => Boolean(document.querySelector(`button.pn-item[data-id="${id}"]`)), celular.id);
  await t.clicar(`button.pn-item[data-id="${celular.id}"]`);
  await P.dialogo();
  const det = await t.texto('#pn-dialogo');
  check(`${pre}: detalhe do agendamento do site: cliente, WhatsApp e código`, det.includes(celular.nome) && det.includes(celular.codigo) && /R\$\s?50,00/.test(det), det.slice(0, 200));
  await t.clicar('#pn-dialogo [data-acao="cancelar"]');
  await t.esperar(() => /Cancelar o agendamento\?/i.test(document.querySelector('#pn-dialogo-tit').innerText));
  check(`${pre}: cancelar: avisa que o cliente não recebe mensagem automática`, /não recebe mensagem automática/.test(await t.texto('#pn-dialogo')));
  await t.digitar('#pn-motivo', 'Imprevisto na barbearia');
  await t.clicar('form[data-form="cancelar"] button[type=submit]');
  check(`${pre}: cancelar pelo painel`, await P.aviso(/cancelado/));
  await P.fechado();
  const c = doDisco(celular.codigo);
  check(`${pre}: no servidor: cancelado pela barbearia, com o motivo`, c.status === 'cancelado' && c.historico.some(h => h.acao === 'cancelado' && h.por === 'dono' && h.motivo === 'Imprevisto na barbearia'));

  // LGPD: excluir os dados de um cliente
  await P.aba('clientes');
  await t.digitar('#pn-busca', 'Cliente Rede');
  await t.clicar('.pn-cli');
  await P.dialogo();
  await t.clicar('[data-acao="cliente-excluir"]');
  await t.esperar(() => /Excluir os dados/i.test(document.querySelector('#pn-dialogo-tit').innerText));
  await t.clicar('[data-acao="cliente-excluir-sim"]');
  check(`${pre}: excluir os dados do cliente`, await P.aviso(/Dados do cliente excluídos/));
  const anon = lerAgenda().db.agendamentos.filter(a => a.anonimizado);
  check(`${pre}: no servidor: o horário fica como "Cliente removido", sem nome nem WhatsApp`, anon.length === 1 && anon[0].cliente.nome === 'Cliente removido' && !anon[0].cliente.whats &&
    !JSON.stringify(lerAgenda()).includes('Cliente Rede') && !JSON.stringify(lerAgenda()).includes('92220003'));

  // Outro aparelho do dono (celular): todas as abas sem rolagem lateral
  const ctxO = await browser.createBrowserContext();
  const outro = await ctxO.newPage();
  await outro.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true });
  const vo = await vigiar(outro, `${pre} (celular)`);
  const to = ferramentas(outro);
  await outro.goto(`${BASE}/s/${srv.codigo}/painel`, { waitUntil: 'load' });
  check(`${pre} (celular): página de entrar sem rolagem lateral`, await to.semRolagem());
  await to.digitar('#of-senha', srv.senha);
  await Promise.all([outro.waitForNavigation({ waitUntil: 'load' }), to.clicar('form.of-form button[type=submit]')]);
  await outro.waitForSelector('.of-agenda');
  const ruins = [];
  for (const a of ['inicio', 'agenda', 'clientes', 'profissionais', 'servicos', 'funcionamento']) {
    await outro.evaluate(x => { location.hash = x; }, a);
    await to.esperar(x => document.body.getAttribute('data-aba') === x, a);
    if (!(await to.semRolagem())) ruins.push(a);
  }
  check(`${pre} (celular): todas as abas sem rolagem lateral`, !ruins.length, ruins.join(', '));

  // Trocar a senha no computador: o celular sai do painel
  await page.bringToFront();
  await t.clicar('#pn-senha');
  await P.dialogo();
  check(`${pre}: trocar senha: lembra que a senha ainda é a inicial da GBL`, /senha que a GBL passou/.test(await t.texto('#pn-dialogo')));
  await t.digitar('#pn-se-atual', srv.senha);
  await t.digitar('#pn-se-nova', 'curta');
  await t.digitar('#pn-se-conf', 'curta');
  await t.clicar('form[data-form="senha"] button[type=submit]');
  check(`${pre}: trocar senha: senha curta avisa`, await t.esperar(() => /pelo menos 10/.test(document.querySelector('#pn-form-erro').innerText)));
  await t.digitar('#pn-se-nova', 'Nova-Senha-Barbearia-1');
  await t.digitar('#pn-se-conf', 'Nova-Senha-Barbearia-1');
  await t.clicar('form[data-form="senha"] button[type=submit]');
  check(`${pre}: trocar senha`, await P.aviso(/Senha trocada/));
  await outro.bringToFront();
  await outro.evaluate(() => window.dispatchEvent(new Event('online')));
  const saiu = await to.esperar(() => document.body.getAttribute('data-pagina') === 'entrar', null, 10000);
  check(`${pre}: o outro aparelho sai do painel e volta para a página de entrar`, saiu);
  check(`${pre} (celular): sem erros no console`, !vo.erros.length, vo.erros.join('\n'));
  await ctxO.close();
  await page.bringToFront();
  await page.reload({ waitUntil: 'load' });
  check(`${pre}: este aparelho continua dentro depois de trocar a senha`, await t.esperar(() => document.body.getAttribute('data-pagina') === 'painel' && Boolean(document.querySelector('#pn-senha'))));
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), t.clicar('form.of-sair button[type=submit]')]);
  check(`${pre}: sair volta para a página de entrar`, /Você saiu do painel neste aparelho/.test(await t.texto('main')));
  check(`${pre}: sem erros no console nem bloqueios da política de segurança`, !P.v.erros.length, P.v.erros.join('\n'));
  await P.ctx.close();
}

(async () => {
  const inicio = Date.now();
  console.log(`Datas do teste: hoje ${HOJE}, agendamentos em ${D1}, ${D2} e ${D3}`);
  const srv = await subirServidor();
  const browser = await puppeteer.launch({
    executablePath: CHROMIUM, headless: true, protocolTimeout: 30000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--no-zygote', '--hide-scrollbars', '--mute-audio', '--font-render-hinting=none', '--disable-extensions']
  });
  try {
    const P = await prepararPainel(browser, srv);
    const celular = { nome: 'celular', largura: 360, altura: 780, reduzido: true, dia: D1, ini: 540, nome2: 'Cliente Celular', whats: '43993330001' };
    const comp = { nome: 'computador', largura: 1280, altura: 900, dia: D1, ini: 600, nome2: 'Cliente Computador', whats: '43993330002' };
    const a1 = await agendar(browser, srv, P, celular);
    const a2 = await agendar(browser, srv, P, comp);
    await duasAbas(browser, srv, P);
    await internetCaiu(browser, srv, P);
    await consultar(browser, srv, P, { codigo: a2.codigo, whats: comp.whats });
    await painelDepois(browser, srv, P, { ...celular, nome: celular.nome2, codigo: a1.codigo, id: a1.id });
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
